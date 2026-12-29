import { ConsultStreamSchema } from '@augur/shared'
import { sendStream, setResponseHeaders } from 'h3'
import { apiFail, readValidatedJson } from '../../utils/response'

/**
 * AI 流式会诊代理（v1.5.0）。
 *
 * 把浏览器请求转发到 apps/agent 的 /api/consult/stream（NDJSON 流式响应），
 * 原样透传增量文本与状态事件；不缓存、不压缩缓冲。Agent 未配置或上游失败时
 * 返回标准 JSON 错误包，由页面保留两位先生的确定性会诊。
 */
export default defineEventHandler(async (event) => {
  const agentUrl = (process.env.AUGUR_AGENT_URL || '').replace(/\/$/, '')
  if (!agentUrl) {
    apiFail(503, 'AGENT_UNAVAILABLE', '尚未配置 AI 会诊服务（apps/agent），当前使用本地规则模式', { mode: 'local' })
  }
  const data = await readValidatedJson(event, ConsultStreamSchema, '问题内容不完整')

  const controller = new AbortController()
  const configured = Number(process.env.AUGUR_AGENT_TIMEOUT_MS)
  const timeoutMs = Number.isFinite(configured) && configured > 0 ? Math.min(configured + 60_000, 180_000) : 150_000
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let response: Response
  try {
    response = await fetch(`${agentUrl}/api/consult/stream`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' },
      body: JSON.stringify(data),
      signal: controller.signal,
    })
  } catch (error) {
    clearTimeout(timer)
    if ((error as { name?: string })?.name === 'AbortError') {
      apiFail(504, 'AGENT_TIMEOUT', 'AI 会诊服务响应超时，请稍后重试或继续阅读两师会诊')
    }
    apiFail(503, 'AGENT_UNAVAILABLE', '无法连接 AI 会诊服务，当前使用本地规则模式')
  }

  if (!response.ok || !response.body) {
    clearTimeout(timer)
    const payload = (await response.json().catch(() => null)) as { code?: string; message?: string } | null
    apiFail(response.status >= 400 ? response.status : 502, payload?.code || 'AGENT_FAILED', payload?.message || 'AI 会诊服务返回异常')
  }

  setResponseHeaders(event, {
    'content-type': response.headers.get('content-type') || 'application/x-ndjson; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    'x-accel-buffering': 'no',
  })
  event.node.res.on('close', () => {
    clearTimeout(timer)
    controller.abort()
  })
  return sendStream(event, response.body)
})

import { ConsultUiRequestSchema } from '@augur/shared'
import { sendStream, setResponseHeaders } from 'h3'
import { apiFail, readValidatedJson } from '../../utils/response'

/**
 * AI 会诊 → AI SDK UIMessage Stream 代理（v1.6.0）。
 *
 * 前端 `useChat` + `DefaultChatTransport` 向本路由发送标准聊天请求体
 * （messages / trigger / id + 自定义 question/domain/birth/context）；
 * 这里校验会诊参数后转发到 apps/agent 的 `/api/consult/ui`，原样透传
 * `text/event-stream`（含 `x-vercel-ai-ui-message-stream: v1` 与 SSE 心跳）。
 * 旧 `/api/consult/stream`（NDJSON）保留作回退与旧客户端兼容。
 */
export default defineEventHandler(async (event) => {
  const agentUrl = (process.env.AUGUR_AGENT_URL || '').replace(/\/$/, '')
  if (!agentUrl) {
    apiFail(503, 'AGENT_UNAVAILABLE', '尚未配置 AI 会诊服务（apps/agent），当前使用本地规则模式', { mode: 'local' })
  }
  const data = await readValidatedJson(event, ConsultUiRequestSchema, '问题内容不完整')

  const controller = new AbortController()
  const configured = Number(process.env.AUGUR_AGENT_TIMEOUT_MS)
  const timeoutMs = Number.isFinite(configured) && configured > 0 ? Math.min(configured + 60_000, 180_000) : 150_000
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let response: Response
  try {
    response = await fetch(`${agentUrl}/api/consult/ui`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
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
    'content-type': response.headers.get('content-type') || 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    'x-accel-buffering': 'no',
    'x-vercel-ai-ui-message-stream': response.headers.get('x-vercel-ai-ui-message-stream') || 'v1',
  })
  event.node.res.on('close', () => {
    clearTimeout(timer)
    controller.abort()
  })
  return sendStream(event, response.body)
})

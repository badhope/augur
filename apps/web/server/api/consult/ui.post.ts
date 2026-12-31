import { ConsultUiRequestSchema } from '@augur/shared'
import { getHeader, getQuery, sendStream, setResponseHeader, setResponseHeaders } from 'h3'
import { apiFail, readValidatedJson } from '../../utils/response'
import { getSessionUser } from '../../utils/auth'
import {
  buildConsultIdempotencyKey,
  consultIdempotencyGuard,
  consultRateLimitKey,
  consultRateLimiter,
} from '../../utils/consult-guard'

/**
 * AI 会诊 → AI SDK UIMessage Stream 代理（v1.6.0）。
 *
 * 前端 `useChat` + `DefaultChatTransport` 向本路由发送标准聊天请求体
 * （messages / trigger / id + 自定义 question/domain/birth/context）；
 * 这里校验会诊参数后转发到 apps/agent 的 `/api/consult/ui`，原样透传
 * `text/event-stream`（含 `x-vercel-ai-ui-message-stream: v1` 与 SSE 心跳）。
 * 旧 `/api/consult/stream`、`/api/consult` 代理已于 v2.3.0 移除，只保留本流式入口。
 */
export default defineEventHandler(async (event) => {
  const agentUrl = (process.env.AUGUR_AGENT_URL || '').replace(/\/$/, '')
  if (!agentUrl) {
    apiFail(503, 'AGENT_UNAVAILABLE', '尚未配置 AI 会诊服务（apps/agent），当前使用本地规则模式', { mode: 'local' })
  }
  const data = await readValidatedJson(event, ConsultUiRequestSchema, '问题内容不完整')

  // 软限流：按登录账号或匿名访客 Cookie 10 秒窗口（默认 6 次，可用环境变量调整）
  const user = await getSessionUser(event).catch(() => null)
  const rateKey = consultRateLimitKey(event, user?.id)
  const rate = consultRateLimiter.check(rateKey)
  if (!rate.allowed) {
    setResponseHeader(event, 'retry-after', Math.max(1, Math.ceil(rate.retryAfterMs / 1000)))
    apiFail(429, 'RATE_LIMITED', `会诊请求过于频繁，请 ${Math.max(1, Math.ceil(rate.retryAfterMs / 1000))} 秒后再试`, {
      retryAfterMs: rate.retryAfterMs,
    })
  }

  // 幂等：同一 messageId/幂等键在并发或刚完成窗口内只允许一次请求，避免重复消息与重复计费
  const idempotencyKey = buildConsultIdempotencyKey(data, getHeader(event, 'x-idempotency-key'))
  if (idempotencyKey) {
    const acquired = consultIdempotencyGuard.acquire(idempotencyKey)
    if (!acquired.acquired) {
      apiFail(409, 'DUPLICATE_REQUEST', '这一轮会诊正在处理或刚刚完成，请勿重复提交', {
        retryAfterMs: acquired.retryAfterMs,
      })
    }
  }
  const releaseIdempotency = () => {
    if (idempotencyKey) consultIdempotencyGuard.release(idempotencyKey)
  }

  const controller = new AbortController()
  const configured = Number(process.env.AUGUR_AGENT_TIMEOUT_MS)
  const timeoutMs = Number.isFinite(configured) && configured > 0 ? Math.min(configured + 60_000, 180_000) : 150_000
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  // M1-01 官方 handleChatStream PoC 通道：仅显式 ?protocol=mastra 时透传（默认 adapter）
  const protocolParam = getQuery(event).protocol
  const protocolQuery = protocolParam === 'mastra' || protocolParam === 'adapter' ? `?protocol=${protocolParam}` : ''
  let response: Response
  try {
    response = await fetch(`${agentUrl}/api/consult/ui${protocolQuery}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify(data),
      signal: controller.signal,
    })
  } catch (error) {
    clearTimeout(timer)
    releaseIdempotency()
    if ((error as { name?: string })?.name === 'AbortError') {
      apiFail(504, 'AGENT_TIMEOUT', 'AI 会诊服务响应超时，请稍后重试或继续阅读两师会诊')
    }
    apiFail(503, 'AGENT_UNAVAILABLE', '无法连接 AI 会诊服务，当前使用本地规则模式')
  }

  if (!response.ok || !response.body) {
    clearTimeout(timer)
    releaseIdempotency()
    const payload = (await response.json().catch(() => null)) as { code?: string; message?: string } | null
    apiFail(response.status >= 400 ? response.status : 502, payload?.code || 'AGENT_FAILED', payload?.message || 'AI 会诊服务返回异常')
  }

  setResponseHeaders(event, {
    'content-type': response.headers.get('content-type') || 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    'x-accel-buffering': 'no',
    'x-vercel-ai-ui-message-stream': response.headers.get('x-vercel-ai-ui-message-stream') || 'v1',
  })
  if (protocolQuery) setResponseHeader(event, 'x-augur-consult-protocol', protocolParam === 'mastra' ? 'mastra' : 'adapter')
  event.node.res.on('close', () => {
    clearTimeout(timer)
    controller.abort()
    releaseIdempotency()
  })
  return sendStream(event, response.body)
})

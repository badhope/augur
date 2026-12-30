import { setResponseHeader } from 'h3'
import { apiOk } from '../../utils/response'

/**
 * 可选的 AI 会诊模型候选（只读代理 apps/agent 的 /health）。
 * agent 不可用时返回空列表而不是 503，前端据此隐藏模型选择器、保持默认主备回退。
 */
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'cache-control', 'private, max-age=30')
  const agentUrl = (process.env.AUGUR_AGENT_URL || '').replace(/\/$/, '')
  if (!agentUrl) return apiOk({ available: false, models: [] as string[], defaultModel: null as string | null, modelStates: [], protocol: 'adapter' })
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 3000)
  try {
    const response = await fetch(`${agentUrl}/health`, { signal: controller.signal, headers: { accept: 'application/json' } })
    if (!response.ok) return apiOk({ available: false, models: [] as string[], defaultModel: null as string | null, modelStates: [], protocol: 'adapter' })
    const payload = (await response.json().catch(() => null)) as {
      models?: unknown
      model?: unknown
      mode?: unknown
      modelHealth?: unknown
      protocol?: unknown
    } | null
    const models = Array.isArray(payload?.models) ? payload.models.filter((item): item is string => typeof item === 'string' && item.length > 0).slice(0, 12) : []
    const defaultModel = typeof payload?.model === 'string' && payload.model ? payload.model : models[0] ?? null
    const modelStates = Array.isArray(payload?.modelHealth)
      ? payload.modelHealth
          .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
          .map((item) => ({
            model: String(item.model ?? ''),
            status: item.status === 'cooldown' ? 'cooldown' : item.status === 'ready' ? 'ready' : 'unknown',
            cooldownUntil: typeof item.cooldownUntil === 'number' ? item.cooldownUntil : null,
            failures: typeof item.failures === 'number' ? item.failures : 0,
            stats: (() => {
              const rawStats = item.stats && typeof item.stats === 'object' ? (item.stats as Record<string, unknown>) : null
              if (!rawStats) return null
              const attempts = Number(rawStats.attempts ?? 0)
              if (!Number.isFinite(attempts) || attempts <= 0) return null
              return {
                attempts: Math.round(attempts),
                successes: Math.max(0, Math.round(Number(rawStats.successes ?? 0))),
                failures: Math.max(0, Math.round(Number(rawStats.failures ?? 0))),
                avgDurationMs: Math.max(0, Math.round(Number(rawStats.avgDurationMs ?? 0))),
                successRate: Math.min(1, Math.max(0, Number(rawStats.successRate ?? 0))),
              }
            })(),
          }))
          .filter((item) => item.model)
      : []
    const protocol = payload?.protocol === 'mastra' ? 'mastra' : 'adapter'
    return apiOk({ available: payload?.mode === 'mastra' && models.length > 0, models, defaultModel, modelStates, protocol })
  } catch {
    return apiOk({ available: false, models: [] as string[], defaultModel: null as string | null, modelStates: [], protocol: 'adapter' })
  } finally {
    clearTimeout(timer)
  }
})

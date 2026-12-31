import type { H3Event } from 'h3'

/**
 * AI 会诊发送幂等与软限流（M1-02）。
 * 纯内存单机实现：按访客/账号滑动窗口限流 + 按消息 id / 幂等键阻止并发重复提交。
 */
export interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfterMs: number
}

export interface SlidingWindowLimiter {
  check(key: string, now?: number): RateLimitResult
  reset(): void
  size(): number
}

export function createSlidingWindowLimiter(options: { limit: number; windowMs: number; maxKeys?: number }): SlidingWindowLimiter {
  const limit = Math.max(1, Math.round(options.limit))
  const windowMs = Math.max(1000, Math.round(options.windowMs))
  const maxKeys = Math.max(100, Math.round(options.maxKeys ?? 5000))
  const buckets = new Map<string, number[]>()

  function prune(now: number) {
    if (buckets.size <= maxKeys) return
    // 先清过期桶；若仍超上限，按插入顺序淘汰最老的活跃桶，保证内存有硬上限
    for (const [key, times] of buckets) {
      if (!times.length || now - times[times.length - 1]! > windowMs) buckets.delete(key)
    }
    while (buckets.size > maxKeys) {
      const oldestKey = buckets.keys().next().value
      if (oldestKey === undefined) break
      buckets.delete(oldestKey)
    }
  }

  return {
    check(key: string, now = Date.now()): RateLimitResult {
      const times = (buckets.get(key) ?? []).filter((at) => now - at < windowMs)
      if (times.length >= limit) {
        buckets.set(key, times)
        const oldest = times[0] ?? now
        return { allowed: false, remaining: 0, retryAfterMs: Math.max(1000, windowMs - (now - oldest)) }
      }
      times.push(now)
      buckets.set(key, times)
      prune(now)
      return { allowed: true, remaining: Math.max(0, limit - times.length), retryAfterMs: 0 }
    },
    reset() {
      buckets.clear()
    },
    size() {
      return buckets.size
    },
  }
}

export interface IdempotencyResult {
  acquired: boolean
  retryAfterMs: number
}

export interface IdempotencyGuard {
  acquire(key: string, now?: number): IdempotencyResult
  release(key: string, now?: number): void
  isActive(key: string): boolean
  reset(): void
}

export function createIdempotencyGuard(options: { recentTtlMs?: number } = {}): IdempotencyGuard {
  const recentTtlMs = Math.max(0, Math.round(options.recentTtlMs ?? 2500))
  const active = new Set<string>()
  const recent = new Map<string, number>()

  function prune(now: number) {
    for (const [key, expiresAt] of recent) {
      if (expiresAt <= now) recent.delete(key)
    }
  }

  return {
    acquire(key: string, now = Date.now()): IdempotencyResult {
      prune(now)
      if (active.has(key)) return { acquired: false, retryAfterMs: 1000 }
      const recentUntil = recent.get(key)
      if (recentUntil && recentUntil > now) return { acquired: false, retryAfterMs: recentUntil - now }
      active.add(key)
      return { acquired: true, retryAfterMs: 0 }
    },
    release(key: string, now = Date.now()) {
      if (!active.delete(key)) return
      if (recentTtlMs > 0) recent.set(key, now + recentTtlMs)
    },
    isActive(key: string) {
      return active.has(key)
    },
    reset() {
      active.clear()
      recent.clear()
    },
  }
}

function parsePositiveInt(value: string | undefined, fallback: number, min: number, max: number): number {
  const raw = Number(value)
  if (!Number.isFinite(raw) || raw <= 0) return fallback
  return Math.min(Math.max(Math.round(raw), min), max)
}

export const consultRateLimiter = createSlidingWindowLimiter({
  limit: parsePositiveInt(process.env.AUGUR_CONSULT_RATE_LIMIT, 6, 1, 100),
  windowMs: parsePositiveInt(process.env.AUGUR_CONSULT_RATE_WINDOW_MS, 10_000, 1000, 600_000),
})

export const consultIdempotencyGuard = createIdempotencyGuard()

export function buildConsultIdempotencyKey(
  data: { messageId?: string; id?: string; trigger?: string; messages?: Array<{ role?: string; id?: string; parts?: unknown }> },
  headerValue?: string | null,
): string {
  const header = String(headerValue ?? '').trim().slice(0, 160)
  if (header) return `h:${header}`
  const lastUser = [...(data.messages ?? [])].reverse().find((message) => message.role === 'user')
  const messageId = String(data.messageId ?? lastUser?.id ?? '').trim()
  if (messageId) return `m:${messageId}:${data.trigger ?? 'submit'}`
  return ''
}

export function consultRateLimitKey(event: H3Event, userId?: string | null): string {
  if (userId) return `user:${userId}`
  return `visitor:${getVisitorId(event)}`
}

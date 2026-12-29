import type { H3Event } from 'h3'
import { randomUUID } from 'node:crypto'
import { createError, readValidatedBody } from 'h3'
import type { ZodType } from 'zod'

const VISITOR_COOKIE = 'tj_vid'

/** 匿名访客标识：只用来把本机的问事、应验簿串起来，不含身份信息 */
export function getVisitorId(event: H3Event): string {
  const context = event.context as { tjVisitorId?: string }
  if (context.tjVisitorId) return context.tjVisitorId
  const existing = getCookie(event, VISITOR_COOKIE)
  if (existing && /^v_[a-f0-9-]{8,64}$/.test(existing)) {
    context.tjVisitorId = existing
    return existing
  }
  const next = `v_${randomUUID()}`
  context.tjVisitorId = next
  setCookie(event, VISITOR_COOKIE, next, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    secure: getRequestProtocol(event) === 'https',
  })
  return next
}

/** 有账号按账号聚合，匿名按 cookie 聚合；避免同一浏览器登录前后记录断裂 */
export function voterKeyOf(event: H3Event, userId?: string | null): string {
  return userId ? `user:${userId}` : `visitor:${getVisitorId(event)}`
}

export function apiFail(statusCode: number, code: string, message: string, detail?: Record<string, unknown>): never {
  throw createError({
    statusCode,
    message,
    data: { ok: false, code, message, ...(detail ? { detail } : {}) },
  })
}

export function apiOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data }
}

/** 读取 JSON 请求体并用 Zod 校验；校验/解析失败统一走 apiFail 错误包 */
export async function readValidatedJson<T>(
  event: H3Event,
  schema: ZodType<T>,
  fallback = '请求内容不完整',
  code = 'INVALID_INPUT',
): Promise<T> {
  // validate 返回 Zod 的 SafeParseReturnType 而不是直接抛错：h3 的 validateData 会把抛出的异常包成通用
  // Validation Error，导致自定义错误码丢失；这样非法 JSON 与字段校验失败也能分别给出清晰错误包。
  const parsed = await readValidatedBody(event, (body) => schema.safeParse(body ?? {})).catch(() => null)
  if (!parsed) apiFail(400, 'INVALID_BODY', '请求内容不是合法的 JSON')
  if (!parsed.success) apiFail(400, code, parsed.error.issues[0]?.message ?? fallback)
  return parsed.data as T
}
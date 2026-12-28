/**
 * 基础安全与 API 缓存默认值：
 * - 全站补基础安全响应头；
 * - API 默认 private, no-store，公开只读接口在各自处理器里显式覆盖为可缓存。
 */
export default defineEventHandler((event) => {
  const url = getRequestURL(event)
  const { pathname } = url
  setResponseHeader(event, 'x-content-type-options', 'nosniff')
  setResponseHeader(event, 'referrer-policy', 'strict-origin-when-cross-origin')
  setResponseHeader(event, 'permissions-policy', 'camera=(), microphone=(), geolocation=()')
  setResponseHeader(event, 'x-frame-options', 'SAMEORIGIN')
  setResponseHeader(event, 'cross-origin-opener-policy', 'same-origin')
  setResponseHeader(event, 'cross-origin-resource-policy', 'same-origin')
  const forwardedProto = String(getRequestHeader(event, 'x-forwarded-proto') ?? '').split(',')[0]?.trim()
  if (url.protocol === 'https:' || forwardedProto === 'https') {
    setResponseHeader(event, 'strict-transport-security', 'max-age=31536000; includeSubDomains')
  }
  if (pathname.startsWith('/api/')) {
    setResponseHeader(event, 'cache-control', 'private, no-store')
    if (['POST', 'PUT', 'PATCH'].includes(event.method)) {
      const length = Number(getRequestHeader(event, 'content-length') || 0)
      if (Number.isFinite(length) && length > 512 * 1024) {
        throw createError({ statusCode: 413, statusMessage: 'Payload Too Large', message: '请求内容过大' })
      }
    }
  }
})

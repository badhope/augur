import { setResponseHeader } from 'h3'
import { apiFail, apiOk } from '../../../utils/response'
import { getPublicAiConsultShare } from '../../../utils/ai-consult-share'

/** 公开只读会诊快照：随机令牌访问，不暴露账号/出生信息，禁止索引与任何缓存 */
export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(404, 'SHARE_NOT_FOUND', '分享不存在或已撤销')
  setResponseHeader(event, 'cache-control', 'private, no-store')
  setResponseHeader(event, 'x-robots-tag', 'noindex, nofollow, noarchive')
  const data = getPublicAiConsultShare(id)
  return apiOk(data)
})

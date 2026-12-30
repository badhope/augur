import { apiFail, apiOk } from '../../../../utils/response'
import { getReadingAiConsultShare } from '../../../../utils/ai-consult-share'

/** 查询当前报告的只读会诊快照分享状态（仅本人账号/当前访客可读） */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(400, 'MISSING_ID', '缺少报告编号')
  const share = await getReadingAiConsultShare(event, id)
  return apiOk({ share })
})

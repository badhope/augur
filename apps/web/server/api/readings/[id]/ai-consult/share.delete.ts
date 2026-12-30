import { apiFail, apiOk } from '../../../../utils/response'
import { revokeReadingAiConsultShare } from '../../../../utils/ai-consult-share'

/** 撤销当前报告的只读会诊快照分享（仅本人账号/当前访客可撤销） */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(400, 'MISSING_ID', '缺少报告编号')
  const result = await revokeReadingAiConsultShare(event, id)
  return apiOk(result)
})

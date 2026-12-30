import { apiFail, apiOk } from '../../../utils/response'
import { deleteReadingAiConsult } from '../../../utils/ai-consult'

/** 清空当前报告的 AI 会诊记录（消息/反馈/分支，并撤销其只读快照）；仅本人/当前访客可写 */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(400, 'MISSING_ID', '缺少报告编号')
  const result = await deleteReadingAiConsult(event, id)
  return apiOk(result)
})

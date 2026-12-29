import { apiFail, apiOk } from '../../../utils/response'
import { getReadingAiConsult } from '../../../utils/ai-consult'

/** 读取当前报告保存的 AI 会诊多轮对话（仅本人账号 / 当前访客 / 管理员可读） */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(400, 'MISSING_ID', '缺少报告编号')
  const data = await getReadingAiConsult(event, id)
  return apiOk(data)
})

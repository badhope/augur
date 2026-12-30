import { ReadingAiConsultSaveSchema } from '@augur/shared'
import { apiFail, apiOk, readValidatedJson } from '../../../utils/response'
import { saveReadingAiConsult } from '../../../utils/ai-consult'

/** 保存当前报告的 AI 会诊多轮对话与反馈（加密落库；仅本人账号 / 当前访客可写） */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(400, 'MISSING_ID', '缺少报告编号')
  const data = await readValidatedJson(event, ReadingAiConsultSaveSchema, 'AI 会诊记录格式不正确')
  const result = await saveReadingAiConsult(event, id, { messages: data.messages, feedback: data.feedback, branches: data.branches })
  return apiOk(result)
})

import { ReadingAiConsultShareCreateSchema } from '@augur/shared'
import { apiFail, apiOk, readValidatedJson } from '../../../../utils/response'
import { createReadingAiConsultShare } from '../../../../utils/ai-consult-share'

/** 生成只读会诊快照（显式 confirm=true；仅本人账号/当前访客可生成，会替换旧快照） */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(400, 'MISSING_ID', '缺少报告编号')
  const data = await readValidatedJson(event, ReadingAiConsultShareCreateSchema, '分享参数不正确')
  const share = await createReadingAiConsultShare(event, id, {
    ttlHours: data.ttlHours,
    includeEvidence: data.includeEvidence,
  })
  return apiOk({ share })
})

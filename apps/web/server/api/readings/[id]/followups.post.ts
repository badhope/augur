import { FollowUpCreateSchema } from '@augur/shared'
import { apiFail, apiOk, readJsonBody } from '../../../utils/response'
import { createReadingFollowup } from '../../../utils/readings'

/** 同一盘追问：沿用原报告生辰与两位先生，最多 3 次，完整问答加密入库 */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(400, 'MISSING_ID', '缺少报告编号')
  const body = await readJsonBody<unknown>(event)
  const parsed = FollowUpCreateSchema.safeParse(body)
  if (!parsed.success) apiFail(400, 'INVALID_INPUT', parsed.error.issues[0]?.message ?? '追问内容不完整')
  const data = await createReadingFollowup(event, id, parsed.data)
  return apiOk(data)
})

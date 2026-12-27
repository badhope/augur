import { apiFail, apiOk } from '../../../utils/response'
import { listReadingFollowups } from '../../../utils/readings'

/** 读取当前报告下的同一盘追问（仅本人账号 / 当前访客 / 管理员可读） */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(400, 'MISSING_ID', '缺少报告编号')
  const data = await listReadingFollowups(event, id)
  return apiOk(data)
})

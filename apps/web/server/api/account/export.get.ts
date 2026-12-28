import { requireUser } from '../../utils/auth'
import { buildAccountExport, logAccountAudit } from '../../utils/account'
import { apiOk } from '../../utils/response'

/** 导出登录账号名下的个人数据（档案、报告与追问、应验记录、票选、已存盘面） */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const payload = await buildAccountExport(user)
  try {
    logAccountAudit(user.id, 'account.export', { counts: payload.counts })
  } catch (error) {
    console.error('[account] 导出审计日志写入失败：', error)
  }
  return apiOk(payload)
})

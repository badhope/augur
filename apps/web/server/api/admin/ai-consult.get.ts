import { requireAdmin } from '../../utils/auth'
import { apiOk } from '../../utils/response'
import { getAiConsultAdminSnapshot } from '../../utils/ai-consult-admin'

/** 管理后台 AI 会诊观测 + 脱敏反馈复盘队列（不返回原文/出生信息/用户标识） */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const snapshot = getAiConsultAdminSnapshot()
  return apiOk(snapshot)
})

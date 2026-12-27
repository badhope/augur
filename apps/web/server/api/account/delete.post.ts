import { ACCOUNT_DELETE_CONFIRM, AccountDeleteSchema } from '@augur/shared'
import { requireUser } from '../../utils/auth'
import { deleteAccountData } from '../../utils/account'
import { apiFail, apiOk, readJsonBody } from '../../utils/response'

/** 账号注销：需输入确认口令二次确认，事务内删除账号名下数据并写审计日志 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readJsonBody<unknown>(event)
  const parsed = AccountDeleteSchema.safeParse(body)
  if (!parsed.success) {
    apiFail(400, 'CONFIRM_REQUIRED', `请输入「${ACCOUNT_DELETE_CONFIRM}」完成二次确认后再注销`)
  }
  const result = deleteAccountData(user)
  return apiOk({
    deleted: true,
    removed: result.counts,
    deletedAt: result.deletedAt,
    message: '账号与名下数据已注销',
  })
})

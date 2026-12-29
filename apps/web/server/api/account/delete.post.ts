import { ACCOUNT_DELETE_CONFIRM, AccountDeleteSchema } from '@augur/shared'
import { requireUser } from '../../utils/auth'
import { deleteAccountData } from '../../utils/account'
import { apiOk, readValidatedJson } from '../../utils/response'

/** 账号注销：需输入确认口令二次确认，事务内删除账号名下数据并写审计日志 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await readValidatedJson(event, AccountDeleteSchema, `请输入「${ACCOUNT_DELETE_CONFIRM}」完成二次确认后再注销`, 'CONFIRM_REQUIRED')
  const result = deleteAccountData(user)
  return apiOk({
    deleted: true,
    removed: result.counts,
    deletedAt: result.deletedAt,
    message: '账号与名下数据已注销',
  })
})

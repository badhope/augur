import { ClaimUpdateSchema } from '@augur/shared'
import { getDb, claims, eq } from '@augur/db'
import { getSessionUser, isAdminRole } from '../../utils/auth'
import { apiFail, apiOk, readValidatedJson, voterKeyOf } from '../../utils/response'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(400, 'MISSING_ID', '缺少断言编号')
  const parsed = await readValidatedJson(event, ClaimUpdateSchema, '回填状态不合法')

  const user = await getSessionUser(event)
  const key = voterKeyOf(event, user?.id)
  const visitorKey = voterKeyOf(event, null)
  const db = getDb()
  const row = db.select().from(claims).where(eq(claims.id, id)).get()
  // 与其他后台接口保持同一角色口径：admin / owner / operator 都可回填
  if (!row || (row.voterKey !== key && row.voterKey !== visitorKey && !isAdminRole(user?.role))) {
    apiFail(404, 'CLAIM_NOT_FOUND', '没有找到这条应验记录')
  }
  const resolvedAt = parsed.status === 'pending' ? null : new Date()
  db.update(claims)
    .set({ status: parsed.status, resolvedAt })
    .where(eq(claims.id, id))
    .run()
  return apiOk({ id, status: parsed.status, resolvedAt: resolvedAt?.toISOString() ?? null })
})
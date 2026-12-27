import { getDb, claims, eq, or } from '@augur/db'
import { getSessionUser } from '../../utils/auth'
import { apiOk, voterKeyOf } from '../../utils/response'

/** 导航角标用的轻量应验提醒：只返回近 7 天到期与已逾期数量，不返回断言原文 */
export default defineEventHandler(async (event) => {
  const user = await getSessionUser(event)
  const key = voterKeyOf(event, user?.id)
  const visitorKey = voterKeyOf(event, null)
  const db = getDb()
  const rows = db
    .select({ status: claims.status, dueAt: claims.dueAt })
    .from(claims)
    .where(or(eq(claims.voterKey, key), eq(claims.voterKey, visitorKey)))
    .all()
  const now = Date.now()
  const soonLimit = now + 7 * 86_400_000
  let dueSoon = 0
  let overdue = 0
  for (const row of rows) {
    if (row.status !== 'pending') continue
    const due = row.dueAt.getTime()
    if (due < now) overdue += 1
    else if (due <= soonLimit) dueSoon += 1
  }
  return apiOk({ dueSoon, overdue, total: dueSoon + overdue })
})

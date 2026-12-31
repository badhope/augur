import { getDb, readingShares, eq } from '@augur/db'
import { newId } from '../../../utils/crypto'
import { apiFail, apiOk, getVisitorId } from '../../../utils/response'
import { canShareReading, getOwnedReading } from '../../../utils/readings'

/** 生成（或取回）这份报告的只读分享令牌；一份报告只保留一个有效链接 */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(400, 'MISSING_ID', '缺少报告编号')
  const { row, user } = await getOwnedReading(event, id)
  if (!canShareReading(row, user, getVisitorId(event))) {
    apiFail(403, 'SHARE_FORBIDDEN', '只有填写这份报告的人可以生成分享链接')
  }

  const db = getDb()
  let share = db.select().from(readingShares).where(eq(readingShares.readingId, id)).get()
  if (!share) {
    const candidate = { token: newId('sh'), readingId: id, createdAt: new Date() }
    // reading_id 有唯一约束：并发生成时只有一个插入成功，其余请求取回同一条令牌
    db.insert(readingShares).values(candidate).onConflictDoNothing({ target: readingShares.readingId }).run()
    share = db.select().from(readingShares).where(eq(readingShares.readingId, id)).get()
  }
  if (!share) apiFail(500, 'SHARE_FAILED', '分享链接生成失败，请稍后再试')
  return apiOk({ token: share.token, path: `/s/${share.token}` })
})

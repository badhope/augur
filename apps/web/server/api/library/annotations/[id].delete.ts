import { getDb, chapterAnnotations, and, eq } from '@augur/db'
import { requireUser } from '../../../utils/auth'
import { apiFail, apiOk } from '../../../utils/response'

/** 删除当前账号名下的一条划线笔记 */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(400, 'MISSING_ID', '缺少划线编号')
  const user = await requireUser(event)
  const db = getDb()
  const row = db
    .select({ id: chapterAnnotations.id })
    .from(chapterAnnotations)
    .where(and(eq(chapterAnnotations.id, id), eq(chapterAnnotations.userId, user.id)))
    .get()
  if (!row) apiFail(404, 'NOT_FOUND', '没有找到这条划线')
  db.delete(chapterAnnotations).where(eq(chapterAnnotations.id, row.id)).run()
  return apiOk({ id: row.id, deleted: true })
})

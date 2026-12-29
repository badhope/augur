import { LibraryShelfSchema } from '@augur/shared'
import { getDb, libraryShelves, eq } from '@augur/db'
import { requireUser } from '../../utils/auth'
import { encryptJson } from '../../utils/crypto'
import { apiOk, readValidatedJson } from '../../utils/response'

/** 保存当前账号的云端书架（收藏 + 最近阅读进度） */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const shelf = await readValidatedJson(event, LibraryShelfSchema, '书架数据不合法', 'INVALID_SHELF')
  const db = getDb()
  const now = new Date()
  const payloadEnc = encryptJson(shelf)
  const existing = db
    .select({ userId: libraryShelves.userId })
    .from(libraryShelves)
    .where(eq(libraryShelves.userId, user.id))
    .get()
  if (existing) {
    db.update(libraryShelves).set({ payloadEnc, updatedAt: now }).where(eq(libraryShelves.userId, user.id)).run()
  } else {
    db.insert(libraryShelves).values({ userId: user.id, payloadEnc, updatedAt: now }).run()
  }
  return apiOk({ shelf, updatedAt: now.toISOString() })
})

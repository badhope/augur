import { LibraryShelfSchema } from '@augur/shared'
import { getDb, libraryShelves } from '@augur/db'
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
  // 以 userId 主键做原子 upsert，多个标签页同时同步也不会撞主键
  db.insert(libraryShelves)
    .values({ userId: user.id, payloadEnc, updatedAt: now })
    .onConflictDoUpdate({
      target: libraryShelves.userId,
      set: { payloadEnc, updatedAt: now },
    })
    .run()
  return apiOk({ shelf, updatedAt: now.toISOString() })
})

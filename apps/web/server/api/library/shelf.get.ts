import { LibraryShelfSchema } from '@augur/shared'
import { getDb, libraryShelves, eq } from '@augur/db'
import { requireUser } from '../../utils/auth'
import { decryptJson } from '../../utils/crypto'
import { apiOk } from '../../utils/response'

/** 读取当前账号的云端书架；没有记录时返回 exists:false */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const row = getDb().select().from(libraryShelves).where(eq(libraryShelves.userId, user.id)).get()
  if (!row) return apiOk({ exist: false, shelf: { favorites: [], progress: {} }, updatedAt: null })
  let shelf = { favorites: [] as string[], progress: {} as Record<string, { chapterId: string; chapterTitle: string; updatedAt: number }> }
  try {
    const parsed = LibraryShelfSchema.safeParse(decryptJson(row.payloadEnc))
    if (parsed.success) shelf = parsed.data
  } catch {
    /* 密文损坏或密钥变更时按空书架处理，不阻断登录 */
  }
  return apiOk({ exist: true, shelf, updatedAt: row.updatedAt.toISOString() })
})

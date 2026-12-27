import { ChapterAnnotationUpdateSchema, type AnnotationColor } from '@augur/shared'
import { getDb, chapterAnnotations, and, eq } from '@augur/db'
import { requireUser } from '../../../utils/auth'
import { decryptJson, encryptJson } from '../../../utils/crypto'
import { apiFail, apiOk, readJsonBody } from '../../../utils/response'

interface StoredAnnotation {
  quote: string
  note: string
  startOffset: number
  endOffset: number
  color: AnnotationColor
}

/** 修改某条划线笔记的笔记正文或颜色 */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) apiFail(400, 'MISSING_ID', '缺少划线编号')
  const user = await requireUser(event)
  const body = await readJsonBody<unknown>(event)
  const parsed = ChapterAnnotationUpdateSchema.safeParse(body)
  if (!parsed.success) apiFail(400, 'INVALID_INPUT', parsed.error.issues[0]?.message ?? '笔记内容不合法')

  const db = getDb()
  const row = db
    .select()
    .from(chapterAnnotations)
    .where(and(eq(chapterAnnotations.id, id), eq(chapterAnnotations.userId, user.id)))
    .get()
  if (!row) apiFail(404, 'NOT_FOUND', '没有找到这条划线')

  let existing: StoredAnnotation
  try {
    existing = decryptJson<StoredAnnotation>(row.payloadEnc)
  } catch {
    apiFail(500, 'DECRYPT_FAILED', '这条划线无法解密，请删除后重新划')
  }
  const next: StoredAnnotation = {
    ...existing,
    note: parsed.data.note ?? existing.note,
    color: parsed.data.color ?? existing.color,
  }
  const now = new Date()
  db.update(chapterAnnotations)
    .set({ payloadEnc: encryptJson(next), updatedAt: now })
    .where(eq(chapterAnnotations.id, row.id))
    .run()
  return apiOk({
    id: row.id,
    bookId: row.bookId,
    chapterId: row.chapterId,
    ...next,
    createdAt: row.createdAt.toISOString(),
    updatedAt: now.toISOString(),
  })
})

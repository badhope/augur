import { ChapterAnnotationCreateSchema, type AnnotationColor } from '@augur/shared'
import { getDb, chapterAnnotations, and, eq } from '@augur/db'
import { requireUser } from '../../../utils/auth'
import { decryptJson, encryptJson, newId } from '../../../utils/crypto'
import { loadChapterCanonicalText } from '../../../utils/library-reader'
import { apiFail, apiOk, readJsonBody } from '../../../utils/response'

const MAX_CHAPTER_ANNOTATIONS = 100

interface StoredAnnotation {
  quote: string
  note: string
  startOffset: number
  endOffset: number
  color: AnnotationColor
}

/** 新建章节划线或笔记：服务端校验偏移与原文一致、且不与已有划线重叠 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readJsonBody<unknown>(event)
  const parsed = ChapterAnnotationCreateSchema.safeParse(body)
  if (!parsed.success) {
    apiFail(400, 'INVALID_INPUT', parsed.error.issues[0]?.message ?? '划线内容不完整')
  }
  const { bookId, chapterId, quote, startOffset, endOffset, note, color } = parsed.data
  const canonical = await loadChapterCanonicalText(bookId, chapterId)
  if (canonical === null) apiFail(404, 'CHAPTER_NOT_FOUND', '书目或章节不存在')
  if (endOffset > canonical.length || canonical.slice(startOffset, endOffset) !== quote) {
    apiFail(400, 'INVALID_RANGE', '划线与原文位置不一致，请重新选择文字')
  }

  const db = getDb()
  const existingRows = db
    .select()
    .from(chapterAnnotations)
    .where(
      and(
        eq(chapterAnnotations.userId, user.id),
        eq(chapterAnnotations.bookId, bookId),
        eq(chapterAnnotations.chapterId, chapterId),
      ),
    )
    .all()
  if (existingRows.length >= MAX_CHAPTER_ANNOTATIONS) {
    apiFail(400, 'ANNOTATION_LIMIT', '本章划线已达 100 条上限，请先整理或删除旧笔记')
  }
  for (const row of existingRows) {
    let payload: StoredAnnotation | null = null
    try {
      payload = decryptJson<StoredAnnotation>(row.payloadEnc)
    } catch {
      payload = null
    }
    if (payload && payload.startOffset < endOffset && payload.endOffset > startOffset) {
      apiFail(409, 'ANNOTATION_OVERLAP', '这段文字与已有划线重叠，请调整选择范围或先删除旧划线')
    }
  }

  const now = new Date()
  const id = newId('an')
  const payload: StoredAnnotation = { quote, note, startOffset, endOffset, color }
  db.insert(chapterAnnotations)
    .values({
      id,
      userId: user.id,
      bookId,
      chapterId,
      payloadEnc: encryptJson(payload),
      createdAt: now,
      updatedAt: now,
    })
    .run()
  return apiOk({
    id,
    bookId,
    chapterId,
    ...payload,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  })
})

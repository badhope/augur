import { ANNOTATION_COLORS, type AnnotationColor } from '@augur/shared'
import { getDb, chapterAnnotations, and, eq, asc } from '@augur/db'
import { requireUser } from '../../../utils/auth'
import { decryptJson } from '../../../utils/crypto'
import { apiFail, apiOk } from '../../../utils/response'

interface StoredAnnotation {
  quote: string
  note: string
  startOffset: number
  endOffset: number
  color: string
}

function normalizeColor(value: unknown): AnnotationColor {
  return typeof value === 'string' && (ANNOTATION_COLORS as readonly string[]).includes(value) ? (value as AnnotationColor) : 'gold'
}

/** 读取当前账号在某章的全部划线笔记 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const query = getQuery(event)
  const bookId = String(query.book ?? '').trim()
  const chapterId = String(query.chapter ?? '').trim()
  if (!bookId || !chapterId) apiFail(400, 'MISSING_PARAM', '缺少书目或章节参数')
  const rows = getDb()
    .select()
    .from(chapterAnnotations)
    .where(
      and(
        eq(chapterAnnotations.userId, user.id),
        eq(chapterAnnotations.bookId, bookId),
        eq(chapterAnnotations.chapterId, chapterId),
      ),
    )
    .orderBy(asc(chapterAnnotations.createdAt))
    .all()
  const list = rows
    .map((row) => {
      try {
        const payload = decryptJson<StoredAnnotation>(row.payloadEnc)
        return {
          id: row.id,
          bookId: row.bookId,
          chapterId: row.chapterId,
          quote: payload.quote,
          note: payload.note ?? '',
          startOffset: payload.startOffset,
          endOffset: payload.endOffset,
          color: normalizeColor(payload.color),
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString(),
        }
      } catch {
        return null
      }
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
  return apiOk({ annotations: list })
})

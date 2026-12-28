import { ANNOTATION_COLORS, type AnnotationColor } from '@augur/shared'
import { getDb, chapterAnnotations, and, eq, desc } from '@augur/db'
import { requireUser } from '../../../utils/auth'
import { decryptJson } from '../../../utils/crypto'
import { loadChapterTitleMap } from '../../../utils/library-reader'
import { apiFail, apiOk } from '../../../utils/response'

const MAX_LIST_ITEMS = 1000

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

/**
 * 读取当前账号的划线笔记：
 * - 同时传 book + chapter：本章笔记（章节页使用）
 * - 只传 book：该书全部笔记
 * - 都不传：跨书全部笔记（我的笔记总览使用，按最近更新倒序，最多 1000 条）
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const query = getQuery(event)
  const bookId = String(query.book ?? '').trim()
  const chapterId = String(query.chapter ?? '').trim()
  if (chapterId && !bookId) apiFail(400, 'MISSING_PARAM', '缺少书目参数')

  const db = getDb()
  const where =
    bookId && chapterId
      ? and(
          eq(chapterAnnotations.userId, user.id),
          eq(chapterAnnotations.bookId, bookId),
          eq(chapterAnnotations.chapterId, chapterId),
        )
      : bookId
        ? and(eq(chapterAnnotations.userId, user.id), eq(chapterAnnotations.bookId, bookId))
        : eq(chapterAnnotations.userId, user.id)
  const rows = db
    .select()
    .from(chapterAnnotations)
    .where(where)
    .orderBy(desc(chapterAnnotations.updatedAt), desc(chapterAnnotations.createdAt))
    .limit(MAX_LIST_ITEMS + 1)
    .all()
  const truncated = rows.length > MAX_LIST_ITEMS
  const visibleRows = truncated ? rows.slice(0, MAX_LIST_ITEMS) : rows
  const titleMap = await loadChapterTitleMap(bookId || undefined)

  const list = visibleRows
    .map((row) => {
      try {
        const payload = decryptJson<StoredAnnotation>(row.payloadEnc)
        return {
          id: row.id,
          bookId: row.bookId,
          chapterId: row.chapterId,
          chapterTitle: titleMap.get(`${row.bookId}/${row.chapterId}`) ?? row.chapterId,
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
  return apiOk({ annotations: list, total: list.length, truncated })
})

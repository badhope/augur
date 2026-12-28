import type { ChapterAnnotation } from './libraryAnnotations'

export type NotesKindFilter = 'all' | 'noted' | 'highlight'
export type NotesSort = 'recent' | 'book'

export interface NoteBookMeta {
  id: string
  title: string
  author?: string
  dynasty?: string
  firstChapter?: string | null
}

export interface NotesFilterOptions {
  query?: string
  bookId?: string
  kind?: NotesKindFilter
  /** 用于让关键词也能匹配书名 / 作者 / 朝代 */
  books?: NoteBookMeta[]
}

export interface NotesStats {
  total: number
  noted: number
  highlightOnly: number
  books: number
  chapters: number
}

export interface NotesBookGroup {
  bookId: string
  bookTitle: string
  author: string
  firstChapterId: string | null
  /** 最近一次划线所在章节，用于「继续读」直接回到上次落笔处 */
  latestChapterId: string | null
  latestUpdatedAt: number
  items: ChapterAnnotation[]
}

/** 多关键词（空格分隔）在原文摘录 / 笔记 / 章节标题 / 书名作者中做不区分大小写过滤 */
export function filterNotes(notes: ChapterAnnotation[], options: NotesFilterOptions = {}): ChapterAnnotation[] {
  const query = (options.query ?? '').trim().toLowerCase()
  const tokens = query.split(/\s+/).filter(Boolean)
  const kind = options.kind ?? 'all'
  const bookText = new Map(
    (options.books ?? []).map((book) => [book.id, `${book.title}\n${book.author ?? ''}\n${book.dynasty ?? ''}`]),
  )
  return notes.filter((item) => {
    if (options.bookId && item.bookId !== options.bookId) return false
    const hasNote = Boolean(item.note.trim())
    if (kind === 'noted' && !hasNote) return false
    if (kind === 'highlight' && hasNote) return false
    if (!tokens.length) return true
    const haystack = `${item.quote}\n${item.note}\n${item.chapterTitle ?? ''}\n${bookText.get(item.bookId) ?? item.bookId}`.toLowerCase()
    return tokens.every((token) => haystack.includes(token))
  })
}

export function notesStats(notes: ChapterAnnotation[]): NotesStats {
  const books = new Set<string>()
  const chapters = new Set<string>()
  let noted = 0
  for (const item of notes) {
    books.add(item.bookId)
    chapters.add(`${item.bookId}/${item.chapterId}`)
    if (item.note.trim()) noted += 1
  }
  return { total: notes.length, noted, highlightOnly: notes.length - noted, books: books.size, chapters: chapters.size }
}

/** 章节 id 中的数字序号（ch1、ch10…），用于按书目视图排在同书同章节的先后 */
export function chapterSortKey(chapterId: string): number {
  const matched = chapterId.match(/\d+/)
  return matched ? Number(matched[0]) : Number.MAX_SAFE_INTEGER
}

function updatedTime(iso: string): number {
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : 0
}

/**
 * 按书目分组：
 * - sort=recent：书目按最近更新时间倒序，组内笔记按更新时间倒序；
 * - sort=book：书目按馆藏顺序（books 数组顺序）排列，组内按章节序号 + 原文偏移升序。
 */
export function groupNotesByBook(
  notes: ChapterAnnotation[],
  books: NoteBookMeta[],
  sort: NotesSort = 'recent',
): NotesBookGroup[] {
  const bookMap = new Map(books.map((book, index) => [book.id, { book, index }]))
  const groups = new Map<string, NotesBookGroup>()
  for (const item of notes) {
    const meta = bookMap.get(item.bookId)
    const existing = groups.get(item.bookId)
    const latest = updatedTime(item.updatedAt)
    if (!existing) {
      groups.set(item.bookId, {
        bookId: item.bookId,
        bookTitle: meta?.book.title ?? item.bookId,
        author: meta?.book.author || '佚名',
        firstChapterId: meta?.book.firstChapter ?? item.chapterId,
        latestChapterId: item.chapterId,
        latestUpdatedAt: latest,
        items: [item],
      })
    } else {
      existing.items.push(item)
      if (latest > existing.latestUpdatedAt) {
        existing.latestUpdatedAt = latest
        existing.latestChapterId = item.chapterId
      }
      if (!existing.firstChapterId) existing.firstChapterId = item.chapterId
    }
  }
  const list = [...groups.values()]
  for (const group of list) {
    group.items.sort((a, b) => {
      if (sort === 'recent') return updatedTime(b.updatedAt) - updatedTime(a.updatedAt) || a.startOffset - b.startOffset
      const chapterDiff = chapterSortKey(a.chapterId) - chapterSortKey(b.chapterId)
      return chapterDiff || a.startOffset - b.startOffset || a.id.localeCompare(b.id)
    })
  }
  list.sort((a, b) => {
    if (sort === 'recent') return b.latestUpdatedAt - a.latestUpdatedAt || a.bookTitle.localeCompare(b.bookTitle)
    const ai = bookMap.get(a.bookId)?.index ?? Number.MAX_SAFE_INTEGER
    const bi = bookMap.get(b.bookId)?.index ?? Number.MAX_SAFE_INTEGER
    return ai - bi || a.bookTitle.localeCompare(b.bookTitle)
  })
  return list
}

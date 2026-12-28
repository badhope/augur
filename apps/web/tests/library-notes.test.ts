import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  chapterSortKey,
  filterNotes,
  groupNotesByBook,
  notesStats,
} from '../app/utils/libraryNotes'
import type { ChapterAnnotation } from '../app/utils/libraryAnnotations'

function note(partial: Partial<ChapterAnnotation> & Pick<ChapterAnnotation, 'id' | 'bookId' | 'chapterId' | 'quote'>): ChapterAnnotation {
  return {
    note: '',
    startOffset: 0,
    endOffset: 4,
    color: 'gold',
    createdAt: '2026-12-28T00:00:00.000Z',
    updatedAt: '2026-12-28T00:00:00.000Z',
    chapterTitle: '篇名',
    ...partial,
  }
}

const notes: ChapterAnnotation[] = [
  note({ id: 'n1', bookId: 'suwen', chapterId: 'ch2', quote: '春三月，此謂發陳', note: '順時而養', color: 'jade', startOffset: 10, updatedAt: '2026-12-28T01:00:00.000Z' }),
  note({ id: 'n2', bookId: 'suwen', chapterId: 'ch1', quote: '昔在黃帝', note: '', color: 'cinnabar', startOffset: 9, updatedAt: '2026-12-27T10:00:00.000Z' }),
  note({ id: 'n3', bookId: 'meihua-yishu', chapterId: 'ch1', quote: '體用生剋', note: '先看體用', color: 'gold', startOffset: 3, updatedAt: '2026-12-28T03:00:00.000Z' }),
]
const books = [
  { id: 'suwen', title: '素问', author: '佚名', dynasty: '唐', firstChapter: 'ch1' },
  { id: 'meihua-yishu', title: '梅花易数', author: '邵雍', dynasty: '宋', firstChapter: 'ch1' },
]

describe('我的笔记：筛选、统计与分组', () => {
  it('按书目、类型与多关键词过滤', () => {
    expect(filterNotes(notes, { bookId: 'suwen' }).map((n) => n.id)).toEqual(['n1', 'n2'])
    expect(filterNotes(notes, { kind: 'noted' }).map((n) => n.id)).toEqual(['n1', 'n3'])
    expect(filterNotes(notes, { kind: 'highlight' }).map((n) => n.id)).toEqual(['n2'])
    expect(filterNotes(notes, { query: '順時' }).map((n) => n.id)).toEqual(['n1'])
    expect(filterNotes(notes, { query: '體用 生剋' }).map((n) => n.id)).toEqual(['n3'])
    expect(filterNotes(notes, { query: '篇名 黃帝' }).map((n) => n.id)).toEqual(['n2'])
    // 关键词同时匹配书名、作者与朝代
    expect(filterNotes(notes, { query: '素问 昔在', books }).map((n) => n.id)).toEqual(['n2'])
    expect(filterNotes(notes, { query: '邵雍', books }).map((n) => n.id)).toEqual(['n3'])
    expect(filterNotes(notes, { query: '宋 體用', books }).map((n) => n.id)).toEqual(['n3'])
    expect(filterNotes(notes, { query: '不存在' })).toEqual([])
  })

  it('统计总数、有笔记、仅划线、书目与章节覆盖数', () => {
    expect(notesStats(notes)).toEqual({ total: 3, noted: 2, highlightOnly: 1, books: 2, chapters: 3 })
    expect(notesStats([])).toEqual({ total: 0, noted: 0, highlightOnly: 0, books: 0, chapters: 0 })
  })

  it('章节序号解析与按书目 / 最近更新两种分组排序', () => {
    expect(chapterSortKey('ch10')).toBe(10)
    expect(chapterSortKey('ch2')).toBe(2)
    expect(chapterSortKey('volume-1')).toBe(1)
    expect(chapterSortKey('intro')).toBe(Number.MAX_SAFE_INTEGER)
    const recent = groupNotesByBook(notes, books, 'recent')
    expect(recent.map((g) => g.bookId)).toEqual(['meihua-yishu', 'suwen'])
    expect(recent[1]!.items.map((n) => n.id)).toEqual(['n1', 'n2'])
    expect(recent[1]!.latestChapterId).toBe('ch2')
    const byBook = groupNotesByBook(notes, books, 'book')
    expect(byBook.map((g) => g.bookTitle)).toEqual(['素问', '梅花易数'])
    expect(byBook[0]!.items.map((n) => n.id)).toEqual(['n2', 'n1'])
    expect(byBook[0]!.firstChapterId).toBe('ch1')
    expect(byBook[0]!.latestChapterId).toBe('ch2')
    // 不在书目列表里的 bookId 也能兜底显示
    const unknown = groupNotesByBook([note({ id: 'x', bookId: 'lost-book', chapterId: 'ch1', quote: '佚文' })], books)
    expect(unknown[0]).toMatchObject({ bookTitle: 'lost-book', author: '佚名', firstChapterId: 'ch1', latestChapterId: 'ch1' })
  })
})

describe('我的笔记：私密页面缓存边界', () => {
  it('/library/notes 显式关闭公共 SWR 并声明 private, no-store', () => {
    const source = readFileSync(new URL('../nuxt.config.ts', import.meta.url), 'utf8')
    const rule = source.match(/'\/library\/notes':\s*\{([^}]*)\}/s)
    expect(rule).not.toBeNull()
    expect(rule?.[1]).toContain('swr: false')
    expect(rule?.[1]).toContain('private, no-store')
  })
})

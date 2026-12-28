import { describe, expect, it } from 'vitest'
import type { ChapterAnnotation } from '../app/utils/libraryAnnotations'
import { groupNotesByBook, type NoteBookMeta } from '../app/utils/libraryNotes'
import {
  buildNotesMarkdown,
  buildNotesPosterModel,
  notesDateParts,
  notesMarkdownFilename,
  notesPosterFilename,
} from '../app/utils/notesExport'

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

const books: NoteBookMeta[] = [
  { id: 'suwen', title: '素问', author: '佚名', dynasty: '唐', firstChapter: 'ch1' },
  { id: 'meihua-yishu', title: '梅花易数', author: '邵雍', dynasty: '宋', firstChapter: 'ch1' },
]

const notes: ChapterAnnotation[] = [
  note({
    id: 'n1',
    bookId: 'suwen',
    chapterId: 'ch2',
    chapterTitle: '上古天真論第一',
    quote: '春三月，此謂發陳\n萬物以榮',
    note: '順時而養\n勿伐其本',
    color: 'jade',
    updatedAt: '2026-12-28T01:00:00.000Z',
  }),
  note({
    id: 'n2',
    bookId: 'suwen',
    chapterId: 'ch1',
    chapterTitle: '篇名',
    quote: '昔在黃帝',
    note: '',
    color: 'cinnabar',
    updatedAt: '2026-12-27T10:00:00.000Z',
  }),
  note({
    id: 'n3',
    bookId: 'meihua-yishu',
    chapterId: 'ch1',
    chapterTitle: '序（黃宗羲）',
    quote: '心在於《易》',
    note: '先看體用',
    color: 'gold',
    updatedAt: '2026-12-28T03:00:00.000Z',
  }),
]

describe('我的笔记：Markdown 导出与北京时间', () => {
  it('导出时间与文件名统一换算为北京时间（跨 UTC 日期）', () => {
    const when = new Date('2026-12-28T16:30:00.000Z')
    const parts = notesDateParts(when)
    expect(parts).toMatchObject({ date: '2026-12-29', time: '00:30', stamp: '2026-12-29 00:30' })
    expect(notesMarkdownFilename(when)).toBe('augur-notes-2026-12-29.md')
    expect(notesPosterFilename(when)).toBe('augur-notes-2026-12-29.png')
  })

  it('按分组生成完整 Markdown：保留多行原文与批注、颜色、筛选范围与回原文链接', () => {
    const groups = groupNotesByBook(notes, books, 'book')
    const markdown = buildNotesMarkdown(groups, {
      origin: 'https://example.test/',
      exportedAt: '2026-12-28T06:00:00.000Z',
      filterSummary: '关键词「順時」 · 《素问》',
    })
    expect(markdown).toContain('# Augur 读书笔记')
    expect(markdown).toContain('导出时间：2026-12-28 14:00（北京时间） · 共 3 条（有批注 2 / 仅划线 1） · 覆盖 2 部书、3 个章节')
    expect(markdown).toContain('当前范围：关键词「順時」 · 《素问》')
    expect(markdown).toContain('在线回看：https://example.test/library/notes')
    expect(markdown.indexOf('## 《素问》')).toBeLessThan(markdown.indexOf('## 《梅花易数》'))
    expect(markdown).toContain('### 上古天真論第一')
    expect(markdown).toContain('> 春三月，此謂發陳\n> 萬物以榮')
    expect(markdown).toContain('- **标记**：青玉 · 可对照')
    expect(markdown).toContain('- **批注**：順時而養\n  勿伐其本')
    expect(markdown).toContain('- **标记**：朱砂 · 存疑')
    expect(markdown).toContain('- **批注**：（仅划线，未写批注）')
    expect(markdown).toContain('[上古天真論第一 · 回原文定位](https://example.test/library/suwen/ch2?note=n1)')
    expect(markdown.trimEnd().endsWith('_由 Augur · 典籍阅览室「我的笔记」导出 · https://example.test_')).toBe(true)
  })
})

describe('我的笔记：摘录长图模型', () => {
  it('按分组顺序最多取 12 条并标记剩余数量，保留统计与回看地址', () => {
    const many: ChapterAnnotation[] = Array.from({ length: 15 }, (_, index) =>
      note({
        id: `x${index + 1}`,
        bookId: index < 9 ? 'suwen' : 'meihua-yishu',
        chapterId: `ch${index + 1}`,
        chapterTitle: `第 ${index + 1} 节`,
        quote: `原文 ${index + 1}`,
        note: index % 2 ? '' : `批注 ${index + 1}`,
        color: index % 3 === 0 ? 'jade' : index % 3 === 1 ? 'cinnabar' : 'gold',
        updatedAt: `2026-12-28T${String(index).padStart(2, '0')}:00:00.000Z`,
      }),
    )
    const groups = groupNotesByBook(many, books, 'book')
    const model = buildNotesPosterModel(groups, {
      origin: 'https://augur.badhope.top/',
      exportedAt: '2026-12-28T06:00:00.000Z',
    })
    expect(model.origin).toBe('https://augur.badhope.top')
    expect(model.exportedAtText).toBe('2026-12-28 14:00')
    expect(model.total).toBe(15)
    expect(model.shown).toBe(12)
    expect(model.remaining).toBe(3)
    expect(model.groups.map((group) => group.bookTitle)).toEqual(['素问', '梅花易数'])
    expect(model.groups[0]!.cards).toHaveLength(9)
    expect(model.groups[1]!.cards).toHaveLength(3)
    expect(model.groups[0]!.cards[0]).toMatchObject({ id: 'x1', chapterTitle: '第 1 节', color: 'jade', note: '批注 1' })
    expect(model.stats).toMatchObject({ total: 15, noted: 8, highlightOnly: 7, books: 2, chapters: 15 })

    const custom = buildNotesPosterModel(groups, { exportedAt: '2026-12-28T06:00:00.000Z', maxNotes: 2 })
    expect(custom.shown).toBe(2)
    expect(custom.remaining).toBe(13)
    expect(custom.groups).toHaveLength(1)
    expect(custom.groups[0]!.cards.map((card) => card.id)).toEqual(['x1', 'x2'])
  })

  it('空笔记返回安全空模型', () => {
    const model = buildNotesPosterModel([], { exportedAt: '2026-12-28T06:00:00.000Z' })
    expect(model).toMatchObject({ total: 0, shown: 0, remaining: 0, groups: [] })
    expect(model.stats).toMatchObject({ total: 0, noted: 0, highlightOnly: 0, books: 0, chapters: 0 })
  })
})

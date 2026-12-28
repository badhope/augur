import { ANNOTATION_COLOR_META, type ChapterAnnotation } from './libraryAnnotations'
import { notesStats, type NotesBookGroup } from './libraryNotes'

export const NOTES_PUBLIC_ORIGIN = 'https://augur.badhope.top'
export const NOTES_POSTER_MAX_NOTES = 12
export const NOTES_POSTER_MAX_LINES = 4

const SHANGHAI_PARTS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export interface NotesDateParts {
  date: string
  time: string
  stamp: string
  isoDate: string
}

/** 统一按北京时间生成导出时间戳与文件名，避免跨时区导出出现日期漂移 */
export function notesDateParts(input: Date | string | number = new Date()): NotesDateParts {
  const date = input instanceof Date ? input : new Date(input)
  if (Number.isNaN(date.getTime())) return { date: '', time: '', stamp: '', isoDate: 'unknown-date' }
  const parts = SHANGHAI_PARTS.formatToParts(date)
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ''
  const y = pick('year')
  const m = pick('month')
  const d = pick('day')
  const hh = pick('hour')
  const mm = pick('minute')
  const dateText = `${y}-${m}-${d}`
  const timeText = `${hh}:${mm}`
  return { date: dateText, time: timeText, stamp: `${dateText} ${timeText}`, isoDate: dateText }
}

export function notesMarkdownFilename(exportedAt: Date | string | number = new Date()): string {
  return `augur-notes-${notesDateParts(exportedAt).isoDate}.md`
}

export function notesPosterFilename(exportedAt: Date | string | number = new Date()): string {
  return `augur-notes-${notesDateParts(exportedAt).isoDate}.png`
}

export function normalizeNotesOrigin(origin?: string): string {
  const value = (origin ?? NOTES_PUBLIC_ORIGIN).trim().replace(/\/+$/, '')
  return value || NOTES_PUBLIC_ORIGIN
}

export function notesOriginalLink(item: Pick<ChapterAnnotation, 'id' | 'bookId' | 'chapterId'>, origin = NOTES_PUBLIC_ORIGIN): string {
  return `${normalizeNotesOrigin(origin)}/library/${encodeURIComponent(item.bookId)}/${encodeURIComponent(item.chapterId)}?note=${encodeURIComponent(item.id)}`
}

export interface NotesMarkdownOptions {
  origin?: string
  exportedAt?: Date | string | number
  /** 例如：关键词「開篇」· 素问 · 有批注 */
  filterSummary?: string
}

function escapeMarkdownLine(value: string): string {
  return value.replace(/\r/g, '').trim()
}

function blockquote(text: string): string[] {
  const lines = escapeMarkdownLine(text).split('\n')
  return lines.map((line) => (line.trim() ? `> ${line}` : '>'))
}

/** 把当前筛选与排序后的分组笔记导出为完整 Markdown（不截断原文与批注） */
export function buildNotesMarkdown(groups: NotesBookGroup[], options: NotesMarkdownOptions = {}): string {
  const origin = normalizeNotesOrigin(options.origin)
  const exportedAt = options.exportedAt ?? new Date()
  const all = groups.flatMap((group) => group.items)
  const stats = notesStats(all)
  const date = notesDateParts(exportedAt)
  const lines: string[] = [
    '# Augur 读书笔记',
    '',
    `> 导出时间：${date.stamp}（北京时间） · 共 ${stats.total} 条（有批注 ${stats.noted} / 仅划线 ${stats.highlightOnly}） · 覆盖 ${stats.books} 部书、${stats.chapters} 个章节`,
  ]
  if (options.filterSummary?.trim()) lines.push(`> 当前范围：${options.filterSummary.trim()}`)
  lines.push(`> 在线回看：${origin}/library/notes`, '', '---', '')

  for (const group of groups) {
    lines.push(`## 《${group.bookTitle}》`, '')
    lines.push(`${group.author || '佚名'} · ${group.items.length} 条`, '')
    for (const item of group.items) {
      const chapter = (item.chapterTitle || item.chapterId).replace(/\s+/g, ' ').trim()
      const color = ANNOTATION_COLOR_META[item.color]
      lines.push(`### ${chapter}`, '')
      lines.push(...blockquote(item.quote), '')
      lines.push(`- **标记**：${color.label} · ${color.hint}`)
      const note = item.note.trim()
      if (note) {
        const noteLines = note.replace(/\r/g, '').split('\n')
        lines.push(`- **批注**：${noteLines[0]}`)
        for (const extra of noteLines.slice(1)) lines.push(`  ${extra}`)
      } else {
        lines.push('- **批注**：（仅划线，未写批注）')
      }
      lines.push(`- **原处**：[${chapter} · 回原文定位](${notesOriginalLink(item, origin)})`, '')
    }
    lines.push('---', '')
  }

  lines.push(`_由 Augur · 典籍阅览室「我的笔记」导出 · ${origin}_`, '')
  return lines.join('\n')
}

export interface NotesPosterCardModel {
  id: string
  bookId: string
  chapterId: string
  chapterTitle: string
  quote: string
  note: string
  color: ChapterAnnotation['color']
  updatedAt: string
}

export interface NotesPosterGroupModel {
  bookId: string
  bookTitle: string
  author: string
  cards: NotesPosterCardModel[]
}

export interface NotesPosterModel {
  origin: string
  exportedAtText: string
  exportedDate: string
  total: number
  shown: number
  remaining: number
  stats: ReturnType<typeof notesStats>
  groups: NotesPosterGroupModel[]
}

export interface NotesPosterModelOptions {
  origin?: string
  exportedAt?: Date | string | number
  maxNotes?: number
}

/** 摘录长图模型：按当前分组顺序最多取 12 条，避免长图过长；完整内容走 Markdown */
export function buildNotesPosterModel(groups: NotesBookGroup[], options: NotesPosterModelOptions = {}): NotesPosterModel {
  const exportedAt = options.exportedAt ?? new Date()
  const date = notesDateParts(exportedAt)
  const all = groups.flatMap((group) => group.items)
  const maxNotes = Math.max(1, Math.min(24, Math.floor(options.maxNotes ?? NOTES_POSTER_MAX_NOTES)))
  const pickedGroups: NotesPosterGroupModel[] = []
  let budget = maxNotes
  for (const group of groups) {
    if (budget <= 0) break
    const items = group.items.slice(0, budget)
    if (!items.length) continue
    budget -= items.length
    pickedGroups.push({
      bookId: group.bookId,
      bookTitle: group.bookTitle || group.bookId,
      author: group.author || '佚名',
      cards: items.map((item) => ({
        id: item.id,
        bookId: item.bookId,
        chapterId: item.chapterId,
        chapterTitle: (item.chapterTitle || item.chapterId).replace(/\s+/g, ' ').trim(),
        quote: item.quote.trim(),
        note: item.note.trim(),
        color: item.color,
        updatedAt: item.updatedAt,
      })),
    })
  }
  const shown = pickedGroups.reduce((total, group) => total + group.cards.length, 0)
  return {
    origin: normalizeNotesOrigin(options.origin),
    exportedAtText: date.stamp,
    exportedDate: date.date,
    total: all.length,
    shown,
    remaining: Math.max(0, all.length - shown),
    stats: notesStats(all),
    groups: pickedGroups,
  }
}

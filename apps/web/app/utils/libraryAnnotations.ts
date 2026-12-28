import { ANNOTATION_COLORS, LIBRARY_SHELF_LIMITS, type AnnotationColor } from '@augur/shared'

export { ANNOTATION_COLORS, type AnnotationColor }

export interface ChapterAnnotation {
  id: string
  bookId: string
  chapterId: string
  /** 服务端按 manifest 补全的章节展示标题（章节页局部列表可不带） */
  chapterTitle?: string
  quote: string
  note: string
  startOffset: number
  endOffset: number
  color: AnnotationColor
  createdAt: string
  updatedAt: string
}

export interface AnnotationRange {
  id: string
  startOffset: number
  endOffset: number
  color: AnnotationColor
  hasNote: boolean
}

export interface ReaderSegment {
  text: string
  annotationId?: string
  color?: AnnotationColor
  hasNote?: boolean
  search?: boolean
}

export const ANNOTATION_COLOR_META: Record<AnnotationColor, { label: string; hint: string }> = {
  gold: { label: '鎏金', hint: '重点' },
  jade: { label: '青玉', hint: '可对照' },
  cinnabar: { label: '朱砂', hint: '存疑' },
}

/** 与 server/utils/library-reader.ts 的 normalizeChapterTextForOffsets 完全一致 */
export function normalizeChapterParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
}

export function chapterCanonicalText(paragraphs: string[]): string {
  return paragraphs.join('\n')
}

export function chapterParagraphStarts(paragraphs: string[]): number[] {
  const starts: number[] = []
  let cursor = 0
  paragraphs.forEach((paragraph, index) => {
    starts.push(cursor)
    cursor += paragraph.length + (index < paragraphs.length - 1 ? 1 : 0)
  })
  return starts
}

export function normalizeAnnotationColor(value: unknown): AnnotationColor {
  return typeof value === 'string' && (ANNOTATION_COLORS as readonly string[]).includes(value)
    ? (value as AnnotationColor)
    : 'gold'
}

export type SelectionValidation =
  | { ok: true; startOffset: number; endOffset: number; quote: string }
  | { ok: false; reason: string }

/** 校验选区：去首尾空白、至少 2 字、最多 500 字 */
export function validateAnnotationSelection(text: string, rawStart: number, rawEnd: number): SelectionValidation {
  if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) return { ok: false, reason: '选区位置无效' }
  let start = Math.max(0, Math.min(text.length, Math.trunc(rawStart)))
  let end = Math.max(0, Math.min(text.length, Math.trunc(rawEnd)))
  if (start > end) [start, end] = [end, start]
  while (start < end && /\s/.test(text[start] ?? '')) start += 1
  while (end > start && /\s/.test(text[end - 1] ?? '')) end -= 1
  if (end - start < 2) return { ok: false, reason: '划线至少选择两个字' }
  if (end - start > LIBRARY_SHELF_LIMITS.quoteChars) {
    return { ok: false, reason: `单条划线最长 ${LIBRARY_SHELF_LIMITS.quoteChars} 字，请缩短范围` }
  }
  return { ok: true, startOffset: start, endOffset: end, quote: text.slice(start, end) }
}

/** 优先按偏移定位；语料若有微调则按 quote 首次出现兜底，缺失则跳过 */
export function resolveAnnotationRange(text: string, annotation: Pick<ChapterAnnotation, 'id' | 'quote' | 'startOffset' | 'endOffset' | 'color' | 'note'>): AnnotationRange | null {
  const color = normalizeAnnotationColor(annotation.color)
  const hasNote = Boolean(annotation.note?.trim())
  const quote = annotation.quote ?? ''
  if (
    Number.isInteger(annotation.startOffset) &&
    Number.isInteger(annotation.endOffset) &&
    annotation.startOffset >= 0 &&
    annotation.endOffset > annotation.startOffset &&
    annotation.endOffset <= text.length &&
    text.slice(annotation.startOffset, annotation.endOffset) === quote
  ) {
    return { id: annotation.id, startOffset: annotation.startOffset, endOffset: annotation.endOffset, color, hasNote }
  }
  if (quote.length >= 2) {
    const index = text.indexOf(quote)
    if (index >= 0) {
      return { id: annotation.id, startOffset: index, endOffset: index + quote.length, color, hasNote }
    }
  }
  return null
}

export function rangesOverlap(
  a: { startOffset: number; endOffset: number },
  b: { startOffset: number; endOffset: number },
): boolean {
  return a.startOffset < b.endOffset && a.endOffset > b.startOffset
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function keywordRanges(text: string, keyword: string): Array<{ start: number; end: number }> {
  const clean = keyword.trim()
  if (!clean) return []
  const ranges: Array<{ start: number; end: number }> = []
  try {
    const regex = new RegExp(escapeRegExp(clean), 'gi')
    let match: RegExpExecArray | null
    while ((match = regex.exec(text)) !== null) {
      if (!match[0].length) break
      ranges.push({ start: match.index, end: match.index + match[0].length })
    }
  } catch {
    return []
  }
  return ranges
}

/**
 * 为一章中的某一段生成渲染片段：同时承载搜索高亮与划线笔记，
 * 用所有边界点切分，保证两种标记可以嵌套/合并而文字不丢不重。
 */
export function buildReaderSegments(
  paragraph: string,
  paragraphStart: number,
  ranges: AnnotationRange[],
  keyword = '',
): ReaderSegment[] {
  if (!paragraph) return []
  const localRanges = ranges
    .map((range) => ({
      ...range,
      start: Math.max(0, range.startOffset - paragraphStart),
      end: Math.min(paragraph.length, range.endOffset - paragraphStart),
    }))
    .filter((range) => range.start < range.end)
    .sort((a, b) => a.start - b.start || b.end - a.end)
  const searches = keywordRanges(paragraph, keyword)
  const points = new Set<number>([0, paragraph.length])
  for (const range of localRanges) {
    points.add(range.start)
    points.add(range.end)
  }
  for (const range of searches) {
    points.add(range.start)
    points.add(range.end)
  }
  const sorted = [...points].sort((a, b) => a - b)
  const segments: ReaderSegment[] = []
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const start = sorted[i]!
    const end = sorted[i + 1]!
    if (end <= start) continue
    const absStart = paragraphStart + start
    const absEnd = paragraphStart + end
    const annotation = localRanges.find((range) => absStart < range.endOffset && absEnd > range.startOffset)
    const search = searches.some((range) => start < range.end && end > range.start)
    const last = segments[segments.length - 1]
    if (
      last &&
      last.annotationId === annotation?.id &&
      last.color === annotation?.color &&
      Boolean(last.hasNote) === Boolean(annotation?.hasNote) &&
      Boolean(last.search) === search
    ) {
      last.text += paragraph.slice(start, end)
    } else {
      segments.push({
        text: paragraph.slice(start, end),
        ...(annotation
          ? { annotationId: annotation.id, color: annotation.color, hasNote: annotation.hasNote }
          : {}),
        ...(search ? { search: true } : {}),
      })
    }
  }
  return segments
}

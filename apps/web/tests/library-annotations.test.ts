import { describe, expect, it } from 'vitest'
import {
  buildReaderSegments,
  chapterCanonicalText,
  chapterParagraphStarts,
  normalizeChapterParagraphs,
  rangesOverlap,
  resolveAnnotationRange,
  validateAnnotationSelection,
} from '../app/utils/libraryAnnotations'
import { normalizeChapterTextForOffsets } from '../server/utils/library-reader'

const paragraphs = normalizeChapterParagraphs('  道可道，非常道。\r\n\r\n名可名，非常名。 \n 无名天地之始；有名万物之母。 ')
const canonical = chapterCanonicalText(paragraphs)

describe('章节划线偏移与选区校验', () => {
  it('前端分段与服务端规范文本完全一致', () => {
    expect(paragraphs).toEqual(['道可道，非常道。', '名可名，非常名。', '无名天地之始；有名万物之母。'])
    expect(canonical).toBe('道可道，非常道。\n名可名，非常名。\n无名天地之始；有名万物之母。')
    expect(normalizeChapterTextForOffsets('  道可道，非常道。\r\n\r\n名可名，非常名。 \n 无名天地之始；有名万物之母。 ')).toBe(canonical)
    expect(chapterParagraphStarts(paragraphs)).toEqual([0, 9, 18])
  })

  it('选区去首尾空白、过短拒绝、超过 500 字拒绝', () => {
    const idx = canonical.indexOf('名可名')
    const ok = validateAnnotationSelection(canonical, idx - 1, idx + 3)
    expect(ok).toEqual({ ok: true, startOffset: idx, endOffset: idx + 3, quote: '名可名' })
    expect(validateAnnotationSelection(canonical, 0, 1)).toEqual({ ok: false, reason: '划线至少选择两个字' })
    expect(validateAnnotationSelection(canonical, 0, 1.5).ok).toBe(false)
    const longText = '甲'.repeat(600)
    const tooLong = validateAnnotationSelection(longText, 0, 600)
    expect(tooLong.ok).toBe(false)
    if (!tooLong.ok) expect(tooLong.reason).toContain('500')
  })

  it('偏移对得上优先用偏移，语料微调后按 quote 兜底，找不到则忽略', () => {
    const start = canonical.indexOf('名可名')
    const exact = resolveAnnotationRange(canonical, {
      id: 'an_1',
      quote: '名可名',
      startOffset: start,
      endOffset: start + 3,
      color: 'jade',
      note: '可对照',
    })
    expect(exact).toEqual({ id: 'an_1', startOffset: start, endOffset: start + 3, color: 'jade', hasNote: true })

    const shifted = resolveAnnotationRange(`增补一句。${canonical}`, {
      id: 'an_2',
      quote: '名可名',
      startOffset: start,
      endOffset: start + 3,
      color: 'gold',
      note: '',
    })
    expect(shifted).toMatchObject({ id: 'an_2', startOffset: `增补一句。${canonical}`.indexOf('名可名'), color: 'gold', hasNote: false })

    expect(
      resolveAnnotationRange(canonical, {
        id: 'an_3',
        quote: '不存在的文字',
        startOffset: 0,
        endOffset: 2,
        color: 'cinnabar',
        note: '',
      }),
    ).toBeNull()
  })

  it('重叠判断按半开区间计算', () => {
    expect(rangesOverlap({ startOffset: 0, endOffset: 5 }, { startOffset: 4, endOffset: 8 })).toBe(true)
    expect(rangesOverlap({ startOffset: 0, endOffset: 5 }, { startOffset: 5, endOffset: 8 })).toBe(false)
  })
})

describe('正文渲染片段：搜索高亮与划线共存', () => {
  const paragraph = paragraphs[2]!
  const paraStart = chapterParagraphStarts(paragraphs)[2]!
  const start = paraStart + paragraph.indexOf('天地')
  const ranges = [
    { id: 'an_a', startOffset: start, endOffset: start + 4, color: 'jade' as const, hasNote: true },
    { id: 'an_b', startOffset: paraStart + 8, endOffset: paraStart + 10, color: 'cinnabar' as const, hasNote: false },
  ]

  it('无标记时整段输出，文字不丢', () => {
    const segments = buildReaderSegments(paragraph, paraStart, [], '')
    expect(segments).toEqual([{ text: paragraph }])
  })

  it('同时切出划线片段与搜索片段，并允许同一段既是划线又是搜索命中', () => {
    const segments = buildReaderSegments(paragraph, paraStart, ranges, '天地')
    expect(segments.map((seg) => seg.text).join('')).toBe(paragraph)
    const hl = segments.find((seg) => seg.text.includes('天地'))
    expect(hl).toMatchObject({ annotationId: 'an_a', color: 'jade', hasNote: true, search: true })
    const other = segments.find((seg) => seg.annotationId === 'an_b')
    expect(other).toMatchObject({ color: 'cinnabar', hasNote: false })
    expect(Boolean(other?.search)).toBe(false)
  })

  it('相邻文字如果属性相同会合并为一个片段', () => {
    const segments = buildReaderSegments('天地玄黄宇宙洪荒', 0, [
      { id: 'an_c', startOffset: 0, endOffset: 2, color: 'gold', hasNote: false },
      { id: 'an_c', startOffset: 2, endOffset: 4, color: 'gold', hasNote: false },
    ])
    expect(segments[0]).toEqual({ text: '天地玄黄', annotationId: 'an_c', color: 'gold', hasNote: false })
    expect(segments.map((seg) => seg.text).join('')).toBe('天地玄黄宇宙洪荒')
  })
})

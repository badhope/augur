import { ANNOTATION_COLOR_META, type AnnotationColor } from './libraryAnnotations'
import {
  NOTES_POSTER_MAX_LINES,
  notesDateParts,
  type NotesPosterCardModel,
  type NotesPosterGroupModel,
  type NotesPosterModel,
} from './notesExport'
import { wrapPosterText } from './reportPoster'

export const NOTES_POSTER_WIDTH = 1080
const MAX_CANVAS_HEIGHT = 10000
const MARGIN = 72
const CONTENT_WIDTH = NOTES_POSTER_WIDTH - MARGIN * 2
const CARD_PAD_X = 28
const CARD_RADIUS = 18
const QUOTE_PAD_X = 18
const QUOTE_PAD_Y = 13
const QUOTE_FONT = 28
const QUOTE_LINE_HEIGHT = 43
const NOTE_FONT = 23
const NOTE_LINE_HEIGHT = 36
const META_FONT = 25
const PILL_FONT = 17
const DATE_FONT = 17

const FONT_SANS = '"Noto Sans SC", "Noto Sans CJK SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
const FONT_SERIF = '"Augur Kai", "Songti SC", "STSong", "Noto Serif CJK SC", "Noto Serif SC", serif'

const COLOR_STYLES: Record<AnnotationColor, { accent: string; soft: string; tint: string }> = {
  gold: { accent: '#d8b36b', soft: '#f0d39a', tint: 'rgba(216, 179, 107, 0.075)' },
  jade: { accent: '#7fd6c2', soft: '#a9ecdf', tint: 'rgba(98, 194, 174, 0.08)' },
  cinnabar: { accent: '#f08a6b', soft: '#ffb8a2', tint: 'rgba(226, 91, 63, 0.09)' },
}

export interface RenderedNotesPoster {
  blob: Blob
  width: number
  height: number
}

interface LayoutCard {
  card: NotesPosterCardModel
  y: number
  height: number
  quoteLines: string[]
  noteLines: string[]
  quoteHeight: number
  chapterLine: string
  pillText: string
  pillWidth: number
  updatedDate: string
}

interface LayoutGroup {
  group: NotesPosterGroupModel
  y: number
  cards: LayoutCard[]
}

interface NotesPosterLayout {
  headerBottom: number
  groups: LayoutGroup[]
  footerY: number
  height: number
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

function createMeasureContext(): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = NOTES_POSTER_WIDTH
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器不支持 Canvas 导出，请换用现代浏览器')
  return ctx
}

function computeLayout(model: NotesPosterModel): NotesPosterLayout {
  const measureCtx = createMeasureContext()
  const innerWidth = CONTENT_WIDTH - CARD_PAD_X * 2
  const quoteMaxWidth = innerWidth - QUOTE_PAD_X * 2 - 8
  const headerBottom = 356
  let y = headerBottom + 32
  const groups: LayoutGroup[] = []

  for (const group of model.groups) {
    const groupY = y
    y += 72
    const cards: LayoutCard[] = []
    for (const card of group.cards) {
      const meta = ANNOTATION_COLOR_META[card.color] ?? ANNOTATION_COLOR_META.gold
      const pillText = `${meta.label} · ${meta.hint}`
      measureCtx.font = `500 ${PILL_FONT}px ${FONT_SANS}`
      const pillWidth = Math.ceil(measureCtx.measureText(pillText).width) + 28

      measureCtx.font = `500 ${META_FONT}px ${FONT_SERIF}`
      const chapterLine = wrapPosterText(card.chapterTitle || card.chapterId, innerWidth - pillWidth - 18, (text) => measureCtx.measureText(text).width, 1)[0] ?? ''

      measureCtx.font = `400 ${QUOTE_FONT}px ${FONT_SERIF}`
      const quoteLines = wrapPosterText(card.quote, quoteMaxWidth, (text) => measureCtx.measureText(text).width, NOTES_POSTER_MAX_LINES)
      const quoteHeight = Math.max(1, quoteLines.length) * QUOTE_LINE_HEIGHT + QUOTE_PAD_Y * 2

      measureCtx.font = `400 ${NOTE_FONT}px ${FONT_SANS}`
      const noteLines = card.note
        ? wrapPosterText(card.note, innerWidth, (text) => measureCtx.measureText(text).width, NOTES_POSTER_MAX_LINES)
        : []
      const noteAreaHeight = Math.max(1, noteLines.length) * NOTE_LINE_HEIGHT

      const height = 22 + 34 + 12 + quoteHeight + 12 + 22 + 4 + noteAreaHeight + 10 + 22 + 20
      const cardLayout: LayoutCard = {
        card,
        y,
        height,
        quoteLines,
        noteLines,
        quoteHeight,
        chapterLine,
        pillText,
        pillWidth,
        updatedDate: notesDateParts(card.updatedAt).date,
      }
      cards.push(cardLayout)
      y += height + 16
    }
    groups.push({ group, y: groupY, cards })
    y += 12
  }

  const footerY = y + 4
  const height = footerY + 18 + 30 + 8 + 30 + 46
  return { headerBottom, groups, footerY, height }
}

function drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const base = ctx.createLinearGradient(0, 0, 0, height)
  base.addColorStop(0, '#050812')
  base.addColorStop(0.42, '#0a1326')
  base.addColorStop(1, '#060b17')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, width, height)

  const warm = ctx.createRadialGradient(width - 120, 40, 0, width - 120, 40, Math.min(620, height * 0.7))
  warm.addColorStop(0, 'rgba(216, 179, 107, 0.14)')
  warm.addColorStop(0.55, 'rgba(216, 179, 107, 0.035)')
  warm.addColorStop(1, 'rgba(216, 179, 107, 0)')
  ctx.fillStyle = warm
  ctx.fillRect(0, 0, width, height)

  const cool = ctx.createRadialGradient(40, height * 0.72, 0, 40, height * 0.72, Math.min(680, height * 0.75))
  cool.addColorStop(0, 'rgba(98, 194, 174, 0.1)')
  cool.addColorStop(0.55, 'rgba(98, 194, 174, 0.025)')
  cool.addColorStop(1, 'rgba(98, 194, 174, 0)')
  ctx.fillStyle = cool
  ctx.fillRect(0, 0, width, height)

  // 天球弧线
  ctx.save()
  ctx.strokeStyle = 'rgba(216, 179, 107, 0.075)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.arc(width - 40, 80, 390, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(width - 40, 80, 540, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(127, 214, 194, 0.06)'
  ctx.beginPath()
  ctx.arc(60, height - 160, 460, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()

  // 确定性星点
  let seed = 20261228
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
  for (let i = 0; i < 170; i += 1) {
    const x = rand() * width
    const y = rand() * height
    // 标题、副标题与统计行区域留白，避免星点压住文字
    if (y > 126 && y < 346) continue
    const r = 0.6 + rand() * 1.5
    const alpha = 0.12 + rand() * 0.34
    const warmStar = rand() > 0.72
    ctx.fillStyle = warmStar ? `rgba(240, 211, 154, ${alpha})` : `rgba(220, 235, 255, ${alpha})`
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  // 少量亮星与十字星芒：只落在标题右侧的留白区，避免压住标题与统计
  for (let i = 0; i < 5; i += 1) {
    const x = 770 + rand() * 225
    const y = 122 + rand() * 132
    const alpha = 0.32 + rand() * 0.22
    ctx.strokeStyle = `rgba(240, 211, 154, ${alpha})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x - 6, y)
    ctx.lineTo(x + 6, y)
    ctx.moveTo(x, y - 6)
    ctx.lineTo(x, y + 6)
    ctx.stroke()
    ctx.fillStyle = `rgba(255, 240, 210, ${alpha + 0.12})`
    ctx.beginPath()
    ctx.arc(x, y, 1.6, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawPill(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, active = false) {
  ctx.save()
  ctx.font = `500 19px ${FONT_SANS}`
  const width = Math.ceil(ctx.measureText(text).width) + 28
  roundRectPath(ctx, x, y, width, 38, 19)
  ctx.fillStyle = active ? 'rgba(216, 179, 107, 0.14)' : 'rgba(8, 14, 28, 0.62)'
  ctx.fill()
  ctx.strokeStyle = active ? 'rgba(240, 211, 154, 0.46)' : 'rgba(216, 179, 107, 0.2)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = active ? '#f6e2bd' : 'rgba(238, 226, 204, 0.78)'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + 14, y + 20)
  ctx.restore()
  return width
}

function drawHeader(ctx: CanvasRenderingContext2D, model: NotesPosterModel) {
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'

  // 朱砂印章
  const sealX = MARGIN
  const sealY = 62
  const sealSize = 46
  roundRectPath(ctx, sealX, sealY, sealSize, sealSize, 13)
  const sealGrad = ctx.createLinearGradient(sealX, sealY, sealX + sealSize, sealY + sealSize)
  sealGrad.addColorStop(0, '#c35438')
  sealGrad.addColorStop(1, '#7f2a20')
  ctx.fillStyle = sealGrad
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 227, 173, 0.45)'
  ctx.lineWidth = 1.2
  ctx.stroke()
  ctx.fillStyle = '#fff0d4'
  ctx.font = `600 25px ${FONT_SERIF}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('A', sealX + sealSize / 2, sealY + sealSize / 2 + 1)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'

  ctx.fillStyle = '#e8cf9d'
  ctx.font = `600 20px ${FONT_SANS}`
  ctx.fillText('AUGUR · 观星读书笔记', sealX + sealSize + 16, sealY + 13)

  ctx.fillStyle = 'rgba(232, 220, 200, 0.48)'
  ctx.font = `400 18px ${FONT_SANS}`
  ctx.textAlign = 'right'
  ctx.fillText(model.exportedAtText, NOTES_POSTER_WIDTH - MARGIN, sealY + 15)
  ctx.textAlign = 'left'

  // 主标题（象牙 → 鎏金 渐变）
  const titleGrad = ctx.createLinearGradient(0, 132, 0, 232)
  titleGrad.addColorStop(0, '#fff6e8')
  titleGrad.addColorStop(0.55, '#f4dcad')
  titleGrad.addColorStop(1, '#d0a45d')
  ctx.fillStyle = titleGrad
  ctx.font = `600 78px ${FONT_SERIF}`
  ctx.fillText('我的笔记', MARGIN - 4, 132)

  ctx.fillStyle = 'rgba(232, 220, 200, 0.78)'
  ctx.font = `400 26px ${FONT_SERIF}`
  ctx.fillText('把散落在古籍里的划线，汇成一卷', MARGIN, 236)

  let pillX = MARGIN
  const pillY = 296
  pillX += drawPill(ctx, `${model.stats.total} 条划线`, pillX, pillY, true) + 10
  pillX += drawPill(ctx, `${model.stats.books} 部书`, pillX, pillY) + 10
  pillX += drawPill(ctx, `${model.stats.chapters} 个章节`, pillX, pillY) + 10

  ctx.fillStyle = 'rgba(225, 214, 194, 0.5)'
  ctx.font = `400 19px ${FONT_SANS}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillText(`有批注 ${model.stats.noted} · 仅划线 ${model.stats.highlightOnly}`, NOTES_POSTER_WIDTH - MARGIN, pillY + 20)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'

  // 细线
  ctx.strokeStyle = 'rgba(216, 179, 107, 0.18)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(MARGIN, 352)
  ctx.lineTo(NOTES_POSTER_WIDTH - MARGIN, 352)
  ctx.stroke()
}

function drawGroup(ctx: CanvasRenderingContext2D, layout: LayoutGroup) {
  const { group, y } = layout
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#e7c98f'
  ctx.font = `500 38px ${FONT_SERIF}`
  ctx.fillText(`《${group.bookTitle}》`, MARGIN, y + 2)

  ctx.fillStyle = 'rgba(225, 214, 194, 0.56)'
  ctx.font = `400 21px ${FONT_SANS}`
  ctx.textAlign = 'right'
  ctx.fillText(`${group.author || '佚名'} · ${group.cards.length} 条`, NOTES_POSTER_WIDTH - MARGIN, y + 16)
  ctx.textAlign = 'left'

  ctx.strokeStyle = 'rgba(216, 179, 107, 0.15)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(MARGIN, y + 56)
  ctx.lineTo(NOTES_POSTER_WIDTH - MARGIN, y + 56)
  ctx.stroke()
}

function drawCard(ctx: CanvasRenderingContext2D, item: LayoutCard) {
  const style = COLOR_STYLES[item.card.color] ?? COLOR_STYLES.gold
  const cardX = MARGIN
  const cardY = item.y
  const cardWidth = CONTENT_WIDTH
  const cardHeight = item.height
  const innerX = cardX + CARD_PAD_X
  const innerWidth = cardWidth - CARD_PAD_X * 2

  ctx.save()
  roundRectPath(ctx, cardX, cardY, cardWidth, cardHeight, CARD_RADIUS)
  const cardGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardWidth, cardY + cardHeight)
  cardGrad.addColorStop(0, 'rgba(17, 29, 52, 0.9)')
  cardGrad.addColorStop(0.55, 'rgba(11, 19, 36, 0.88)')
  cardGrad.addColorStop(1, 'rgba(7, 12, 24, 0.9)')
  ctx.fillStyle = cardGrad
  ctx.fill()
  ctx.strokeStyle = 'rgba(216, 179, 107, 0.18)'
  ctx.lineWidth = 1
  ctx.stroke()

  // 左侧三色强调线
  roundRectPath(ctx, cardX + 1, cardY + 16, 5, cardHeight - 32, 2.5)
  ctx.fillStyle = style.accent
  ctx.shadowColor = style.accent
  ctx.shadowBlur = 10
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.restore()

  // 章节标题 + 颜色标签
  const metaTop = cardY + 22
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#f0d39a'
  ctx.font = `500 ${META_FONT}px ${FONT_SERIF}`
  ctx.fillText(item.chapterLine, innerX, metaTop + 3)

  const pillX = cardX + cardWidth - CARD_PAD_X - item.pillWidth
  const pillY = metaTop + 2
  ctx.save()
  roundRectPath(ctx, pillX, pillY, item.pillWidth, 28, 14)
  ctx.fillStyle = style.tint
  ctx.fill()
  ctx.strokeStyle = style.accent
  ctx.globalAlpha = 0.46
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.fillStyle = style.soft
  ctx.font = `500 ${PILL_FONT}px ${FONT_SANS}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(item.pillText, pillX + item.pillWidth / 2, pillY + 14.5)
  ctx.restore()

  // 原文摘录块
  const quoteTop = cardY + 68
  const quoteX = innerX
  const quoteWidth = innerWidth
  ctx.save()
  roundRectPath(ctx, quoteX, quoteTop, quoteWidth, item.quoteHeight, 10)
  ctx.fillStyle = style.tint
  ctx.fill()
  roundRectPath(ctx, quoteX, quoteTop + 8, 3, item.quoteHeight - 16, 1.5)
  ctx.fillStyle = style.accent
  ctx.globalAlpha = 0.82
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.fillStyle = '#f4e7d2'
  ctx.font = `400 ${QUOTE_FONT}px ${FONT_SERIF}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  item.quoteLines.forEach((line, index) => {
    ctx.fillText(line, quoteX + QUOTE_PAD_X + 6, quoteTop + QUOTE_PAD_Y + index * QUOTE_LINE_HEIGHT)
  })
  ctx.restore()

  // 批注
  const noteTop = quoteTop + item.quoteHeight + 12
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillStyle = style.soft
  ctx.font = `600 17px ${FONT_SANS}`
  ctx.fillText('批 注', innerX, noteTop + 1)

  if (item.noteLines.length) {
    ctx.fillStyle = '#dfd3c1'
    ctx.font = `400 ${NOTE_FONT}px ${FONT_SANS}`
    item.noteLines.forEach((line, index) => {
      ctx.fillText(line, innerX, noteTop + 26 + index * NOTE_LINE_HEIGHT)
    })
  } else {
    ctx.fillStyle = 'rgba(225, 214, 194, 0.44)'
    ctx.font = `400 22px ${FONT_SANS}`
    ctx.fillText('仅划线，未写批注', innerX, noteTop + 27)
  }

  // 日期
  if (item.updatedDate) {
    ctx.fillStyle = 'rgba(225, 214, 194, 0.4)'
    ctx.font = `400 ${DATE_FONT}px ${FONT_SANS}`
    ctx.textAlign = 'right'
    ctx.fillText(item.updatedDate, cardX + cardWidth - CARD_PAD_X, cardY + cardHeight - 42)
    ctx.textAlign = 'left'
  }
}

function drawFooter(ctx: CanvasRenderingContext2D, model: NotesPosterModel, footerY: number) {
  ctx.strokeStyle = 'rgba(216, 179, 107, 0.18)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(MARGIN, footerY)
  ctx.lineTo(NOTES_POSTER_WIDTH - MARGIN, footerY)
  ctx.stroke()

  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  ctx.fillStyle = 'rgba(225, 214, 194, 0.58)'
  ctx.font = `400 19px ${FONT_SANS}`
  const summary = model.remaining
    ? `共展示 ${model.shown} 条（全部 ${model.total} 条，其余请导出 Markdown 查看） · 每段最多节选 ${NOTES_POSTER_MAX_LINES} 行`
    : `共展示 ${model.shown} 条 · 每段最多节选 ${NOTES_POSTER_MAX_LINES} 行，完整笔记以 Markdown 导出为准`
  ctx.fillText(summary, MARGIN, footerY + 18)

  ctx.fillStyle = 'rgba(240, 211, 154, 0.7)'
  ctx.font = `500 19px ${FONT_SANS}`
  const host = model.origin.replace(/^https?:\/\//, '')
  ctx.fillText(`${host}/library/notes`, MARGIN, footerY + 56)

  ctx.fillStyle = 'rgba(225, 214, 194, 0.46)'
  ctx.font = `400 18px ${FONT_SANS}`
  ctx.textAlign = 'right'
  ctx.fillText('Augur · 先算事实，再谈选择', NOTES_POSTER_WIDTH - MARGIN, footerY + 57)
  ctx.textAlign = 'left'
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('长图生成失败：浏览器未能输出 PNG，请稍后重试'))
    }, 'image/png')
  })
}

/** 在浏览器端把「我的笔记」当前分组渲染为 1080px 宽摘录长图；完整内容请走 Markdown 导出 */
export async function renderNotesPoster(model: NotesPosterModel): Promise<RenderedNotesPoster> {
  if (typeof document === 'undefined') throw new Error('长图导出仅在浏览器端可用')
  if (!model.groups.some((group) => group.cards.length)) throw new Error('当前没有可导出的笔记')

  try {
    if (document.fonts?.ready) await document.fonts.ready
    await document.fonts?.load('500 38px "Augur Kai"')
  } catch {
    /* 字体加载失败时使用系统回退字体 */
  }

  const layout = computeLayout(model)
  if (layout.height > MAX_CANVAS_HEIGHT) {
    throw new Error('当前筛选下的笔记过长，请缩小范围后再生成长图，或直接导出 Markdown')
  }

  const canvas = document.createElement('canvas')
  const width = NOTES_POSTER_WIDTH
  const height = Math.ceil(layout.height)
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器不支持 Canvas 导出，请换用现代浏览器')

  drawBackground(ctx, width, height)
  drawHeader(ctx, model)
  for (const group of layout.groups) {
    drawGroup(ctx, group)
    for (const card of group.cards) drawCard(ctx, card)
  }
  drawFooter(ctx, model, layout.footerY)

  const blob = await canvasToPngBlob(canvas)
  return { blob, width, height }
}

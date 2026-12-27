import { domainLabel, formatDate, formatDateTime, masterMeta } from './format'

/**
 * 报告分享长图：数据模型 + 纯 Canvas 绘制。
 * 导出只包含问题、盘面摘要、两师公开解读、引文与断言；
 * 出生日期、出生时刻、经度与档案姓名不进入模型。
 */

export interface PosterReadingInput {
  question: string
  domain: string
  createdAt: string | number
  askedGanzhi?: {
    pillars: { year: string; month: string; day: string; hour: string }
    dayGan: string
    dayWuxing: string
  } | null
  notice?: string
  facts: Array<{ kind: string; title: string; summary: string }>
  answers: Array<{
    id: string
    masterId: string
    sections: Array<{ key: string; title: string; lines: string[] }>
    fallbackReason?: string
  }>
  citations: Array<{ book: string; loc?: string; text: string; masterId: string }>
  claims: Array<{ id: string; masterId: string; text: string; dueAt: string; status: 'pending' | 'hit' | 'miss' | 'unknown' }>
  shareUrl?: string
}

export interface PosterFact {
  label: string
  summary: string
}

export interface PosterMaster {
  id: string
  orderLabel: string
  masterId: string
  name: string
  school: string
  title: string
  glyph: string
  classKey: string
  duan: string[]
  xing: string[]
  fallbackReason: string
}

export interface PosterCitation {
  book: string
  loc: string
  text: string
  masterName: string
}

export interface PosterClaim {
  id: string
  text: string
  masterName: string
  school: string
  due: string
  status: 'pending' | 'hit' | 'miss' | 'unknown'
  statusLabel: string
}

export interface ReportPosterModel {
  question: string
  domain: string
  domainText: string
  dateText: string
  ganzhiText: string
  notice: string
  facts: PosterFact[]
  masters: PosterMaster[]
  citations: PosterCitation[]
  claims: PosterClaim[]
  shareLine: string
  siteHost: string
  tagline: string
  disclaimer: string
  sanitizedNote: string
}

const FACT_LABEL: Record<string, string> = {
  bazi: '四柱八字',
  ziwei: '紫微斗数',
  meihua: '梅花易数',
}

const CLAIM_STATUS: Record<PosterClaim['status'], string> = {
  pending: '待回填',
  hit: '已应验',
  miss: '未应验',
  unknown: '说不清',
}

export function cleanPosterLine(line: string): string {
  return line
    .replace(/^>\s*/, '')
    .replace(/^-\s*/, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^\s*[*•-]\s+/, '· ')
    .replace(/\s+/g, ' ')
    .trim()
}

function sectionLines(
  answer: PosterReadingInput['answers'][number],
  key: string,
): string[] {
  const section = answer.sections.find((item) => item.key === key)
  return (section?.lines ?? []).map(cleanPosterLine).filter((line) => line.length > 0)
}

function shareLineOf(url?: string): string {
  if (!url) return ''
  try {
    const normalized = /^https?:\/\//i.test(url) ? url : `https://${url}`
    const parsed = new URL(normalized)
    return `只读分享：${parsed.host}${parsed.pathname}`.slice(0, 110)
  } catch {
    return ''
  }
}

/** 组装脱敏长图模型；只读取白名单字段，birth / longitude 等从未进入 */
export function buildReportPosterModel(input: PosterReadingInput): ReportPosterModel {
  const domainText = domainLabel(input.domain)
  const ganzhiText = input.askedGanzhi
    ? `问时 ${input.askedGanzhi.pillars.year}年 ${input.askedGanzhi.pillars.month}月 ${input.askedGanzhi.pillars.day}日 · ${input.askedGanzhi.dayGan}${input.askedGanzhi.dayWuxing}日主`
    : ''

  const facts: PosterFact[] = input.facts.slice(0, 3).map((fact) => ({
    label: FACT_LABEL[fact.kind] ?? cleanPosterLine(fact.title).slice(0, 12) ?? '盘面',
    summary: cleanPosterLine(fact.summary).slice(0, 180),
  }))

  const masters: PosterMaster[] = input.answers.slice(0, 2).map((answer, index) => {
    const meta = masterMeta(answer.masterId)
    return {
      id: answer.id,
      orderLabel: index === 0 ? '甲' : '乙',
      masterId: answer.masterId,
      name: meta.name,
      school: meta.school,
      title: meta.title,
      glyph: meta.glyph,
      classKey: meta.classKey,
      duan: sectionLines(answer, 'duan'),
      xing: sectionLines(answer, 'xing'),
      fallbackReason: answer.fallbackReason ? cleanPosterLine(answer.fallbackReason).slice(0, 160) : '',
    }
  })

  const seenCitations = new Set<string>()
  const citations: PosterCitation[] = []
  for (const citation of input.citations) {
    const key = `${citation.book}|${citation.loc ?? ''}|${citation.text}`
    if (seenCitations.has(key)) continue
    seenCitations.add(key)
    citations.push({
      book: cleanPosterLine(citation.book),
      loc: cleanPosterLine(citation.loc ?? ''),
      text: cleanPosterLine(citation.text).slice(0, 260),
      masterName: masterMeta(citation.masterId).name,
    })
    if (citations.length >= 5) break
  }

  const claims: PosterClaim[] = input.claims.slice(0, 6).map((claim) => {
    const meta = masterMeta(claim.masterId)
    const status = claim.status in CLAIM_STATUS ? claim.status : 'pending'
    return {
      id: claim.id,
      text: cleanPosterLine(claim.text).slice(0, 180),
      masterName: meta.name,
      school: meta.school,
      due: formatDate(claim.dueAt),
      status,
      statusLabel: CLAIM_STATUS[status],
    }
  })

  return {
    question: cleanPosterLine(input.question).slice(0, 160) || '问事报告',
    domain: input.domain,
    domainText,
    dateText: `生成于 ${formatDateTime(input.createdAt)}`,
    ganzhiText,
    notice: cleanPosterLine(input.notice ?? '').slice(0, 160),
    facts,
    masters,
    citations,
    claims,
    shareLine: shareLineOf(input.shareUrl),
    siteHost: 'augur.badhope.top',
    tagline: '先算事实，再谈选择。',
    disclaimer: '传统文化研究与自省工具，不构成医疗、法律或投资建议。',
    sanitizedNote: '本图已脱敏 · 不含出生日期与时刻',
  }
}

const NO_LINE_START = '，。！？；：、）》】」』”’…,.!?;:)]}'

function fitWithEllipsis(line: string, maxWidth: number, measure: (text: string) => number): string {
  let trimmed = line
  while (trimmed.length > 1 && measure(`${trimmed}…`) > maxWidth) trimmed = trimmed.slice(0, -1)
  return `${trimmed}…`
}

/** 按像素宽度逐字换行（适配中文与英文混排），可限制行数并自动省略 */
export function wrapPosterText(
  text: string,
  maxWidth: number,
  measure: (text: string) => number,
  maxLines = 0,
): string[] {
  const normalized = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim()
  if (!normalized) return []
  const allLines: string[] = []
  for (const paragraph of normalized.split('\n')) {
    if (!paragraph.trim()) continue
    let line = ''
    for (const char of paragraph) {
      if (line && measure(line + char) > maxWidth && !NO_LINE_START.includes(char)) {
        allLines.push(line.trimEnd())
        line = char
      } else {
        line += char
      }
    }
    if (line.trim()) allLines.push(line.trimEnd())
  }
  if (maxLines > 0 && allLines.length > maxLines) {
    const clipped = allLines.slice(0, maxLines)
    clipped[maxLines - 1] = fitWithEllipsis(clipped[maxLines - 1] ?? '', maxWidth, measure)
    return clipped
  }
  return allLines
}

/* ── Canvas 绘制 ───────────────────────────────────────────── */

export const POSTER_WIDTH = 1080
const MAX_CANVAS_HEIGHT = 10000
const MARGIN = 72
const CONTENT_WIDTH = POSTER_WIDTH - MARGIN * 2
const FONT_SANS = '"Noto Sans SC", "Noto Sans CJK SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
const FONT_SERIF = '"Augur Kai", "Songti SC", "STSong", "Noto Serif CJK SC", "Noto Serif SC", serif'

const COLOR = {
  gold: '#d8b36b',
  goldSoft: '#ecd3a1',
  goldBright: '#ffe3ad',
  red: '#e25b3f',
  redSoft: '#f08a6b',
  jade: '#7fd6c2',
  ivory: '#f8efe2',
  text: '#e9dfce',
  muted: '#a9a698',
  dim: 'rgba(226, 214, 191, 0.55)',
  line: 'rgba(216, 179, 107, 0.22)',
  card: 'rgba(12, 20, 40, 0.78)',
}

const MASTER_ACCENT: Record<string, string> = {
  ziping: '#e2a576',
  meihua: '#7fd6c2',
  ziwei: '#b9a6e0',
  other: '#d8b36b',
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a += 0x6d2b79f5
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function drawTextSpaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  let cursor = x
  for (const char of text) {
    ctx.fillText(char, cursor, y)
    cursor += ctx.measureText(char).width + spacing
  }
}

function drawParagraphs(
  ctx: CanvasRenderingContext2D,
  paragraphs: string[],
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLinesPerParagraph: number,
  maxParagraphs: number,
): number {
  let y = startY
  for (const paragraph of paragraphs.slice(0, maxParagraphs)) {
    const lines = wrapPosterText(paragraph, maxWidth, (text) => ctx.measureText(text).width, maxLinesPerParagraph)
    for (const line of lines) {
      ctx.fillText(line, x, y)
      y += lineHeight
    }
    y += 8
  }
  return y
}

function drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const base = ctx.createLinearGradient(0, 0, 0, height)
  base.addColorStop(0, '#050a16')
  base.addColorStop(0.35, '#0a1329')
  base.addColorStop(0.72, '#070e20')
  base.addColorStop(1, '#050912')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, width, height)

  const glowTop = ctx.createRadialGradient(width * 0.88, 120, 0, width * 0.88, 120, 520)
  glowTop.addColorStop(0, 'rgba(216, 179, 107, 0.18)')
  glowTop.addColorStop(0.45, 'rgba(84, 106, 178, 0.12)')
  glowTop.addColorStop(1, 'rgba(5, 10, 22, 0)')
  ctx.fillStyle = glowTop
  ctx.fillRect(0, 0, width, 700)

  const glowMid = ctx.createRadialGradient(80, height * 0.5, 0, 80, height * 0.5, 540)
  glowMid.addColorStop(0, 'rgba(98, 194, 174, 0.1)')
  glowMid.addColorStop(1, 'rgba(5, 10, 22, 0)')
  ctx.fillStyle = glowMid
  ctx.fillRect(0, height * 0.2, 700, 800)

  // 星点：固定种子，保证同一份报告导出的星图一致
  const rand = mulberry32(20261227)
  const colors = ['rgba(248,239,226,0.42)', 'rgba(216,179,107,0.5)', 'rgba(127,214,194,0.4)']
  for (let i = 0; i < 210; i += 1) {
    const x = rand() * width
    const y = rand() * height
    const r = 0.7 + rand() * 1.5
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)] ?? colors[0]!
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  // 右上角星盘线稿
  const cx = 984
  const cy = 122
  ctx.save()
  ctx.strokeStyle = 'rgba(216, 179, 107, 0.16)'
  ctx.lineWidth = 1.2
  for (const radius of [132, 104, 76]) {
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.stroke()
  }
  for (let i = 0; i < 24; i += 1) {
    const angle = (Math.PI * 2 * i) / 24
    const inner = i % 3 === 0 ? 92 : 112
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner)
    ctx.lineTo(cx + Math.cos(angle) * 132, cy + Math.sin(angle) * 132)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(216, 179, 107, 0.22)'
  ctx.beginPath()
  ctx.ellipse(cx, cy, 124, 42, -0.5, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(cx, cy, 124, 42, 0.65, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = 'rgba(226, 91, 63, 0.8)'
  ctx.beginPath()
  ctx.arc(cx, cy, 11, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  border: string,
  bg = 'rgba(8, 14, 28, 0.56)',
  fontSize = 21,
): { width: number; height: number } {
  ctx.font = `500 ${fontSize}px ${FONT_SANS}`
  const paddingX = 16
  const width = Math.ceil(ctx.measureText(text).width) + paddingX * 2
  const height = fontSize + 18
  roundRectPath(ctx, x, y, width, height, 999)
  ctx.fillStyle = bg
  ctx.fill()
  ctx.strokeStyle = border
  ctx.lineWidth = 1.2
  ctx.stroke()
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText(text, x + paddingX, y + height / 2 + 1)
  ctx.textBaseline = 'alphabetic'
  return { width, height }
}

function drawSectionHeading(ctx: CanvasRenderingContext2D, index: number, title: string, subtitle: string, y: number): number {
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = COLOR.gold
  ctx.font = `500 22px ${FONT_SANS}`
  ctx.fillText(String(index).padStart(2, '0'), MARGIN, y + 2)
  ctx.fillStyle = 'rgba(216, 179, 107, 0.55)'
  ctx.fillRect(MARGIN + 40, y - 24, 1.5, 28)
  ctx.fillStyle = COLOR.ivory
  ctx.font = `500 36px ${FONT_SERIF}`
  ctx.fillText(title, MARGIN + 58, y + 2)
  let next = y + 42
  if (subtitle) {
    ctx.font = `400 21px ${FONT_SANS}`
    ctx.fillStyle = COLOR.muted
    const lines = wrapPosterText(subtitle, CONTENT_WIDTH, (text) => ctx.measureText(text).width, 2)
    for (const line of lines) {
      ctx.fillText(line, MARGIN, next)
      next += 31
    }
  }
  const lineY = next + 10
  ctx.strokeStyle = COLOR.line
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(MARGIN, lineY)
  ctx.lineTo(POSTER_WIDTH - MARGIN, lineY)
  ctx.stroke()
  return lineY + 28
}

function measureMasterCard(ctx: CanvasRenderingContext2D, master: PosterMaster): {
  height: number
  duanBlocks: string[][]
  xingBlocks: string[][]
  fallbackLines: string[]
} {
  const pad = 30
  const innerW = CONTENT_WIDTH - pad * 2
  ctx.font = `400 26px ${FONT_SANS}`
  const duanBlocks = master.duan.slice(0, 5).map((text) =>
    wrapPosterText(text, innerW, (value) => ctx.measureText(value).width, 4),
  )
  ctx.font = `400 25px ${FONT_SANS}`
  const xingBlocks = master.xing.slice(0, 3).map((text) =>
    wrapPosterText(text, innerW - 36, (value) => ctx.measureText(value).width, 3),
  )
  const fallbackLines = master.fallbackReason
    ? wrapPosterText(master.fallbackReason, innerW, (value) => ctx.measureText(value).width, 2)
    : []
  let height = pad + 66 + 18
  if (fallbackLines.length) height += fallbackLines.length * 32 + 14
  height += 30
  for (const block of duanBlocks) height += block.length * 46 + 12
  if (xingBlocks.length) {
    height += 24
    for (const block of xingBlocks) height += block.length * 43 + 8
    height += 26
  }
  height += pad - 8
  return { height, duanBlocks, xingBlocks, fallbackLines }
}

function drawMasterCard(ctx: CanvasRenderingContext2D, master: PosterMaster, startY: number): number {
  const pad = 30
  const innerW = CONTENT_WIDTH - pad * 2
  const measured = measureMasterCard(ctx, master)
  const accent = MASTER_ACCENT[master.classKey] ?? COLOR.gold

  roundRectPath(ctx, MARGIN, startY, CONTENT_WIDTH, measured.height, 22)
  ctx.fillStyle = COLOR.card
  ctx.fill()
  ctx.strokeStyle = 'rgba(216, 179, 107, 0.24)'
  ctx.lineWidth = 1.3
  ctx.stroke()
  // 左侧门派色条
  ctx.save()
  roundRectPath(ctx, MARGIN, startY, 6, measured.height, 3)
  ctx.fillStyle = accent
  ctx.fill()
  ctx.restore()

  let cursorY = startY + pad
  // 头像徽记
  roundRectPath(ctx, MARGIN + pad, cursorY, 54, 54, 16)
  ctx.fillStyle = 'rgba(8, 14, 30, 0.85)'
  ctx.fill()
  ctx.strokeStyle = accent
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.fillStyle = accent
  ctx.font = `600 28px ${FONT_SERIF}`
  ctx.textAlign = 'center'
  ctx.fillText(master.glyph, MARGIN + pad + 27, cursorY + 37)

  ctx.textAlign = 'left'
  ctx.fillStyle = COLOR.ivory
  ctx.font = `500 31px ${FONT_SERIF}`
  ctx.fillText(master.name, MARGIN + pad + 72, cursorY + 28)
  ctx.font = `400 20px ${FONT_SANS}`
  ctx.fillStyle = COLOR.muted
  ctx.fillText(`${master.orderLabel} · ${master.school}`, MARGIN + pad + 72, cursorY + 55)

  // 右侧标签
  const tagText = '本门独立解读'
  ctx.font = `500 19px ${FONT_SANS}`
  const tagW = Math.ceil(ctx.measureText(tagText).width) + 26
  roundRectPath(ctx, MARGIN + CONTENT_WIDTH - pad - tagW, cursorY + 14, tagW, 34, 999)
  ctx.strokeStyle = 'rgba(216, 179, 107, 0.26)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = 'rgba(216, 179, 107, 0.72)'
  ctx.textAlign = 'center'
  ctx.fillText(tagText, MARGIN + CONTENT_WIDTH - pad - tagW / 2, cursorY + 38)
  ctx.textAlign = 'left'

  cursorY += 66 + 18
  if (measured.fallbackLines.length) {
    ctx.font = `400 21px ${FONT_SANS}`
    ctx.fillStyle = 'rgba(236, 211, 161, 0.72)'
    for (const line of measured.fallbackLines) {
      ctx.fillText(line, MARGIN + pad, cursorY + 8)
      cursorY += 32
    }
    cursorY += 14
  }

  // 断语
  ctx.fillStyle = COLOR.gold
  ctx.font = `500 20px ${FONT_SANS}`
  ctx.fillText('断 语', MARGIN + pad, cursorY + 12)
  cursorY += 30
  ctx.font = `400 26px ${FONT_SANS}`
  measured.duanBlocks.forEach((block, blockIndex) => {
    block.forEach((line, lineIndex) => {
      ctx.fillStyle = blockIndex === 0 && lineIndex === 0 ? COLOR.ivory : COLOR.text
      ctx.fillText(line, MARGIN + pad, cursorY + 31)
      cursorY += 46
    })
    cursorY += 12
  })

  // 行动建议
  if (measured.xingBlocks.length) {
    cursorY += 2
    const boxX = MARGIN + pad
    const boxW = innerW
    const boxStart = cursorY
    const linesHeight = measured.xingBlocks.reduce((sum, block) => sum + block.length * 43 + 8, 0)
    const boxH = 48 + linesHeight
    roundRectPath(ctx, boxX, boxStart, boxW, boxH, 16)
    ctx.fillStyle = 'rgba(127, 214, 194, 0.075)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(127, 214, 194, 0.24)'
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.fillStyle = COLOR.jade
    ctx.font = `500 20px ${FONT_SANS}`
    ctx.fillText('行动建议', boxX + 18, boxStart + 34)
    let y = boxStart + 68
    ctx.font = `400 25px ${FONT_SANS}`
    for (const block of measured.xingBlocks) {
      for (const line of block) {
        ctx.fillStyle = '#e6dfd1'
        ctx.fillText(line, boxX + 18, y)
        y += 43
      }
      y += 8
    }
    cursorY = boxStart + boxH
  }

  return startY + measured.height + 18
}

function drawFactCards(ctx: CanvasRenderingContext2D, facts: PosterFact[], startY: number): number {
  let y = startY
  const padX = 24
  const padY = 18
  for (const fact of facts) {
    ctx.font = `500 20px ${FONT_SANS}`
    const labelW = Math.ceil(ctx.measureText(fact.label).width) + 28
    ctx.font = `400 25px ${FONT_SANS}`
    const lines = wrapPosterText(fact.summary, CONTENT_WIDTH - padX * 2 - labelW - 18, (text) => ctx.measureText(text).width, 2)
    const cardH = Math.max(76, padY * 2 + lines.length * 40 + (lines.length > 1 ? 0 : 4))
    roundRectPath(ctx, MARGIN, y, CONTENT_WIDTH, cardH, 16)
    ctx.fillStyle = 'rgba(12, 20, 40, 0.72)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(216, 179, 107, 0.18)'
    ctx.lineWidth = 1.2
    ctx.stroke()
    roundRectPath(ctx, MARGIN + padX, y + (cardH - 36) / 2, labelW, 36, 10)
    ctx.fillStyle = 'rgba(216, 179, 107, 0.12)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(216, 179, 107, 0.3)'
    ctx.stroke()
    ctx.fillStyle = COLOR.goldSoft
    ctx.font = `500 20px ${FONT_SANS}`
    ctx.textAlign = 'center'
    ctx.fillText(fact.label, MARGIN + padX + labelW / 2, y + cardH / 2 + 7)
    ctx.textAlign = 'left'
    ctx.font = `400 25px ${FONT_SANS}`
    ctx.fillStyle = COLOR.ivory
    const textX = MARGIN + padX + labelW + 18
    const textStart = y + (cardH - lines.length * 40) / 2 + 28
    lines.forEach((line, index) => ctx.fillText(line, textX, textStart + index * 40))
    y += cardH + 12
  }
  return y + 12
}

function drawClaims(ctx: CanvasRenderingContext2D, claims: PosterClaim[], startY: number): number {
  let y = startY
  const statusColor: Record<PosterClaim['status'], string> = {
    pending: '#e7c88f',
    hit: '#8fe0cf',
    miss: '#f09a82',
    unknown: '#b9b4c8',
  }
  for (const claim of claims) {
    ctx.font = `400 25px ${FONT_SANS}`
    const lines = wrapPosterText(claim.text, CONTENT_WIDTH - 34, (text) => ctx.measureText(text).width, 3)
    const cardH = 24 + 36 + 12 + lines.length * 40 + 8 + 30
    roundRectPath(ctx, MARGIN, y, CONTENT_WIDTH, cardH, 16)
    ctx.fillStyle = 'rgba(10, 17, 34, 0.62)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(216, 179, 107, 0.15)'
    ctx.lineWidth = 1.1
    ctx.stroke()
    // 状态标签
    const color = statusColor[claim.status]
    const pillW = Math.ceil(ctx.measureText(claim.statusLabel).width) + 46
    roundRectPath(ctx, MARGIN + 22, y + 18, pillW, 32, 999)
    ctx.fillStyle = 'rgba(8, 14, 28, 0.6)'
    ctx.fill()
    ctx.strokeStyle = color
    ctx.stroke()
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(MARGIN + 37, y + 34, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.font = `500 18px ${FONT_SANS}`
    ctx.fillText(claim.statusLabel, MARGIN + 48, y + 41)
    // 大师/截止
    ctx.font = `400 19px ${FONT_SANS}`
    ctx.fillStyle = COLOR.dim
    ctx.textAlign = 'right'
    ctx.fillText(`${claim.masterName} · ${claim.school} · 截止 ${claim.due}`, MARGIN + CONTENT_WIDTH - 22, y + 40)
    ctx.textAlign = 'left'
    // 断言正文
    ctx.font = `400 25px ${FONT_SANS}`
    ctx.fillStyle = COLOR.text
    let ty = y + 82
    for (const line of lines) {
      ctx.fillText(line, MARGIN + 22, ty + 18)
      ty += 40
    }
    y += cardH + 12
  }
  return y + 12
}

function drawCitations(ctx: CanvasRenderingContext2D, citations: PosterCitation[], startY: number): number {
  let y = startY
  for (const citation of citations) {
    const pad = 22
    ctx.font = `400 25px ${FONT_SANS}`
    const lines = wrapPosterText(citation.text, CONTENT_WIDTH - pad * 2 - 18, (text) => ctx.measureText(text).width, 4)
    const cardH = pad + 34 + 12 + lines.length * 42 + pad - 8
    roundRectPath(ctx, MARGIN, y, CONTENT_WIDTH, cardH, 16)
    ctx.fillStyle = 'rgba(12, 20, 40, 0.66)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(216, 179, 107, 0.16)'
    ctx.lineWidth = 1.1
    ctx.stroke()
    // 引文左侧金线
    roundRectPath(ctx, MARGIN + 12, y + 20, 3, cardH - 40, 2)
    ctx.fillStyle = 'rgba(216, 179, 107, 0.6)'
    ctx.fill()
    const textX = MARGIN + pad + 12
    ctx.font = `500 22px ${FONT_SERIF}`
    ctx.fillStyle = COLOR.goldSoft
    ctx.fillText(`《${citation.book}》${citation.loc ? ` · ${citation.loc}` : ''}`, textX, y + pad + 18)
    ctx.font = `400 18px ${FONT_SANS}`
    ctx.fillStyle = COLOR.dim
    ctx.textAlign = 'right'
    ctx.fillText(`${citation.masterName}引 · 原文已核`, MARGIN + CONTENT_WIDTH - pad, y + pad + 16)
    ctx.textAlign = 'left'
    ctx.font = `400 25px ${FONT_SANS}`
    ctx.fillStyle = '#efe6d6'
    let ty = y + pad + 38
    for (const line of lines) {
      ctx.fillText(line, textX, ty + 18)
      ty += 42
    }
    y += cardH + 12
  }
  return y + 12
}

export interface RenderedPoster {
  blob: Blob
  width: number
  height: number
}

/** 在浏览器端绘制并返回 PNG Blob；调用前保证在用户点击后执行 */
export async function renderReportPoster(model: ReportPosterModel): Promise<RenderedPoster> {
  if (typeof document === 'undefined') throw new Error('长图导出仅在浏览器端可用')
  try {
    if (document.fonts?.ready) await document.fonts.ready
    await document.fonts?.load('500 36px "Augur Kai"')
  } catch {
    /* 字体加载失败则使用系统回退字体 */
  }

  const work = document.createElement('canvas')
  work.width = POSTER_WIDTH
  work.height = MAX_CANVAS_HEIGHT
  const ctx = work.getContext('2d')
  if (!ctx) throw new Error('当前浏览器不支持 Canvas 导出，请换用现代浏览器')
  drawBackground(ctx, POSTER_WIDTH, MAX_CANVAS_HEIGHT)

  const textLeft = MARGIN
  let y = 72

  // 品牌栏
  roundRectPath(ctx, textLeft, y, 48, 48, 14)
  const sealGrad = ctx.createLinearGradient(textLeft, y, textLeft + 48, y + 48)
  sealGrad.addColorStop(0, '#c35438')
  sealGrad.addColorStop(1, '#7f2a20')
  ctx.fillStyle = sealGrad
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 227, 173, 0.45)'
  ctx.lineWidth = 1.2
  ctx.stroke()
  ctx.fillStyle = '#fff0d4'
  ctx.font = `600 27px ${FONT_SERIF}`
  ctx.textAlign = 'center'
  ctx.fillText('A', textLeft + 24, y + 35)
  ctx.textAlign = 'left'
  ctx.font = `500 27px ${FONT_SERIF}`
  ctx.fillStyle = COLOR.ivory
  drawTextSpaced(ctx, 'AUGUR', textLeft + 64, y + 27, 4)
  ctx.font = `400 18px ${FONT_SANS}`
  ctx.fillStyle = COLOR.gold
  drawTextSpaced(ctx, '观象问事', textLeft + 66, y + 50, 3)

  // 右上角小标签
  ctx.font = `500 19px ${FONT_SANS}`
  const topTag = '脱敏长图 · 问事报告'
  const topTagW = Math.ceil(ctx.measureText(topTag).width) + 30
  roundRectPath(ctx, POSTER_WIDTH - MARGIN - topTagW, y + 8, topTagW, 36, 999)
  ctx.fillStyle = 'rgba(8, 14, 28, 0.55)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(216, 179, 107, 0.32)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = COLOR.goldSoft
  ctx.textAlign = 'center'
  ctx.fillText(topTag, POSTER_WIDTH - MARGIN - topTagW / 2, y + 32)
  ctx.textAlign = 'left'

  y += 92
  ctx.strokeStyle = COLOR.line
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(MARGIN, y)
  ctx.lineTo(POSTER_WIDTH - MARGIN, y)
  ctx.stroke()

  // 问题标签行
  y += 34
  let pillX = MARGIN
  const pills = [
    { text: model.domainText, color: '#ffb69e', border: 'rgba(226, 91, 63, 0.55)', bg: 'rgba(226, 91, 63, 0.13)' },
    { text: '两师会诊', color: '#9be0d0', border: 'rgba(127, 214, 194, 0.45)', bg: 'rgba(127, 214, 194, 0.1)' },
    { text: '本地确定性计算', color: COLOR.goldSoft, border: 'rgba(216, 179, 107, 0.4)', bg: 'rgba(216, 179, 107, 0.09)' },
  ]
  for (const pill of pills) {
    const box = drawPill(ctx, pill.text, pillX, y, pill.color, pill.border, pill.bg)
    pillX += box.width + 10
  }

  // 问题标题
  y += 98
  ctx.fillStyle = COLOR.ivory
  ctx.font = `500 52px ${FONT_SERIF}`
  const qLines = wrapPosterText(model.question, CONTENT_WIDTH, (text) => ctx.measureText(text).width, 3)
  for (const line of qLines) {
    ctx.fillText(line, MARGIN, y)
    y += 72
  }
  y += 10
  ctx.font = `400 21px ${FONT_SANS}`
  ctx.fillStyle = COLOR.muted
  const metaText = [model.dateText, model.ganzhiText].filter(Boolean).join('  ·  ')
  const metaLines = wrapPosterText(metaText, CONTENT_WIDTH, (text) => ctx.measureText(text).width, 2)
  for (const line of metaLines) {
    ctx.fillText(line, MARGIN, y)
    y += 31
  }
  y += 14

  // 边界提醒
  if (model.notice) {
    ctx.font = `400 21px ${FONT_SANS}`
    const noticeLines = wrapPosterText(`边界提醒：${model.notice}`, CONTENT_WIDTH - 36, (text) => ctx.measureText(text).width, 2)
    const boxH = noticeLines.length * 32 + 26
    roundRectPath(ctx, MARGIN, y, CONTENT_WIDTH, boxH, 14)
    ctx.fillStyle = 'rgba(216, 179, 107, 0.07)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(216, 179, 107, 0.2)'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.fillStyle = 'rgba(236, 211, 161, 0.86)'
    let ny = y + 30
    for (const line of noticeLines) {
      ctx.fillText(line, MARGIN + 18, ny)
      ny += 32
    }
    y += boxH + 26
  }

  let sectionIndex = 1

  if (model.facts.length) {
    y = drawSectionHeading(ctx, sectionIndex, '盘面速览', '先把盘面画出来，不急着看断语；摘要由确定性内核计算。', y)
    y = drawFactCards(ctx, model.facts, y)
    sectionIndex += 1
  }

  if (model.masters.length) {
    y = drawSectionHeading(ctx, sectionIndex, '两师会诊', '两位不同门派各自解读，保留分歧，不强行合成唯一答案。', y)
    for (const master of model.masters) y = drawMasterCard(ctx, master, y)
    y += 8
    sectionIndex += 1
  }

  if (model.claims.length) {
    y = drawSectionHeading(ctx, sectionIndex, '可验证断言', '到期后由本人回填应验簿，系统不替你判定。', y)
    y = drawClaims(ctx, model.claims, y)
    sectionIndex += 1
  }

  if (model.citations.length) {
    y = drawSectionHeading(ctx, sectionIndex, '古籍引文与核验', '“原文已核”表示该句在站内语料中逐字命中；只列本次实际用到的引文。', y)
    y = drawCitations(ctx, model.citations, y)
  }

  // 页脚
  y += 18
  ctx.strokeStyle = 'rgba(216, 179, 107, 0.28)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(MARGIN, y)
  ctx.lineTo(POSTER_WIDTH - MARGIN, y)
  ctx.stroke()
  y += 56
  ctx.textAlign = 'center'
  ctx.fillStyle = COLOR.goldBright
  ctx.font = `500 34px ${FONT_SERIF}`
  ctx.fillText(model.tagline, POSTER_WIDTH / 2, y)
  y += 46
  ctx.font = `500 21px ${FONT_SANS}`
  ctx.fillStyle = COLOR.goldSoft
  ctx.textAlign = 'center'
  ctx.fillText(`AUGUR · 观象问事 · ${model.siteHost}`, POSTER_WIDTH / 2, y)
  y += 34
  const footerNote = model.shareLine
    ? `${model.shareLine} · 古籍原文可在站内典籍阅览室回查`
    : `古籍原文与完整报告回查：${model.siteHost}`
  ctx.font = `400 19px ${FONT_SANS}`
  const footerLines = wrapPosterText(footerNote, CONTENT_WIDTH, (text) => ctx.measureText(text).width, 2)
  ctx.fillStyle = 'rgba(127, 214, 194, 0.72)'
  for (const line of footerLines) {
    ctx.fillText(line, POSTER_WIDTH / 2, y)
    y += 30
  }
  y += 4
  ctx.fillStyle = COLOR.muted
  ctx.font = `400 19px ${FONT_SANS}`
  ctx.fillText(model.disclaimer, POSTER_WIDTH / 2, y)
  y += 32
  ctx.fillStyle = COLOR.dim
  ctx.font = `400 18px ${FONT_SANS}`
  ctx.fillText(model.sanitizedNote, POSTER_WIDTH / 2, y)
  y += 64
  ctx.textAlign = 'left'

  const finalHeight = Math.min(MAX_CANVAS_HEIGHT, Math.ceil(y))
  if (finalHeight >= MAX_CANVAS_HEIGHT) throw new Error('报告内容过长，无法生成单张长图')

  const output = document.createElement('canvas')
  output.width = POSTER_WIDTH
  output.height = finalHeight
  const outCtx = output.getContext('2d')
  if (!outCtx) throw new Error('当前浏览器不支持 Canvas 导出')
  outCtx.drawImage(work, 0, 0, POSTER_WIDTH, finalHeight, 0, 0, POSTER_WIDTH, finalHeight)

  const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('生成图片失败，请稍后重试')
  return { blob, width: POSTER_WIDTH, height: finalHeight }
}

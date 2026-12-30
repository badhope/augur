import { domainLabel, formatDate, formatDateTime, masterMeta } from './format'
/**
 * 报告分享长图数据模型。
 * 视图由 ReportPosterDocument.vue 以 HTML/CSS 排版，经 modern-screenshot 导出 PNG。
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
  qimen: '奇门遁甲',
  liuren: '大六壬',
  xiangfa: '相法观察',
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

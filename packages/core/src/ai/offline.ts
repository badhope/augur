import type { Master } from '../contract/master'
import type { AskRequest, ChartFact, MasterAnswer } from '../contract/reading'
import type { Passage } from '../knowledge/retrieve'
import { readQuestion } from '../engine/understand'
import { citationFor, echoQuestion, readBazi, readMeihua, readZiwei, type ReadingLine } from '../engine/voices'
import { adviceFor } from '../engine/advice'
import type { BaziChart } from '../core/bazi'
import type { Cast } from '../core/meihua'
import type { ZiweiChart } from '../core/ziwei'
import { parseAnswer } from './parse'

/**
 * 盘面字段的中文标签。
 *
 * ChartFact.fields 的键是给代码看的（dayMaster、currentDecadal…），直接拼进正文
 * 会让界面出现「- currentDecadal：田宅宫 35–44 岁」。未登记的键保留原样，
 * 宁可露出英文键让人发现，也不静默吞掉盘面事实。
 */
const FIELD_LABEL: Record<string, string> = {
  date: '公历',
  time: '出生时间',
  dayMaster: '日主',
  dayMasterWuxing: '日主五行',
  pillars: '四柱',
  wuxing: '五行统计',
  luckDirection: '大运方向',
  luckStart: '起运',
  luckCurrent: '当前大运',
  liuNian: '流年',
  solarDate: '公历',
  lunarDate: '农历',
  fourPillars: '四柱',
  timeName: '时辰',
  trueSolarTime: '真太阳时',
  fiveElementsClass: '五行局',
  soul: '命主',
  body: '身主',
  mutagen: '四化',
  currentDecadal: '当前大限',
  palaces: '十二宫',
  majorStars: '主星分布',
  /* 梅花易数：字段名全部要映射，否则界面会露出 ben / hu / bian / moving 这类键 */
  lunar: '农历',
  numbers: '起卦数',
  ben: '本卦',
  hu: '互卦',
  bian: '变卦',
  moving: '动爻',
  ti: '体卦',
  yong: '用卦',
  relation: '体用关系',
  gua: '卦象',
  movingLine: '动爻',
  bodyUse: '体用',
  castAt: '起卦时刻',
}

/** 每个内核保留多少条字段：紫微宫位数组长，多留几条才看得到命宫与四化 */
const FIELD_LIMIT: Record<string, number> = { ziwei: 11, bazi: 9, meihua: 9 }

const NEUTRAL_LEAD = '先看可核对的部分，再谈还能调整的部分。'

function labelOf(key: string): string {
  return FIELD_LABEL[key] ?? key
}

export interface ComposeOptions {
  /** 完整盘面：由会诊流程按问题与生辰排出后传入；缺哪一门，哪一门就明确说明无法排盘 */
  charts?: { bazi?: BaziChart; meihua?: Cast; ziwei?: ZiweiChart }
}

/** 盘面事实只保留与本门内核匹配的项；没有对应事实时返回空数组，由页面隐藏整节 */
function factsForMaster(master: Master, facts: ChartFact[]): ChartFact[] {
  if (master.kernel === 'none') return []
  return facts.filter((fact) => fact.kind === master.kernel)
}

/**
 * 未提供排盘所需信息时的本门回应。
 *
 * 不假装看盘，也不拿无关通用句凑数：先回指问题，再说明本门缺什么信息，
 * 最后只给这一门的方法论提醒。
 */
function noChartVoice(master: Master, q: ReturnType<typeof readQuestion>): ReadingLine[] {
  const out: ReadingLine[] = []
  const echo = echoQuestion(q)
  if (echo) out.push(echo)
  if (master.kernel === 'bazi') {
    out.push({
      basis: '未排盘说明',
      text: '未填写出生信息，子平无法排四柱；这里不假装看盘，也不会编造日主与十神。要看问时卦象的倾向，请看梅花席；要子平盘面，需补充出生日期与时刻。',
    })
    out.push({
      basis: '子平方法论',
      text: '按子平的方法，只能先看长期结构：你手里稳定的条件（能力、资源、关系、时间）和外部环境给的题是否同向。要具体盘面，需补充出生日期与时刻。',
    })
  } else if (master.kernel === 'ziwei') {
    out.push({
      basis: '未排盘说明',
      text: '未填写出生信息，紫微无法安十二宫；这里不假装排盘，也不会编造星曜与四化。要看问时卦象的倾向，请看梅花席；要紫微十二宫，需补充出生日期与时刻。',
    })
    out.push({
      basis: '紫微方法论',
      text: '按紫微的方法，只能先看长期主题：这件事落在位置、关系、资源、身心还是迁移，你正处在哪个阶段。要具体宫位，需补充出生日期与时刻。',
    })
  } else {
    out.push({
      basis: '未排盘说明',
      text: '这次盘面没有排出来，这里不假装出盘，也不拿通用句代替回答。',
    })
  }
  return out
}

/**
 * 本地规则回答生成器。
 *
 * 只走门派读象层：有盘按本门结构解读，缺盘就说明缺什么并回指问题。
 * 引文的 verification 只反映“这句话是否来自站内分发语料”，静态总纲由门禁逐字校验。
 */
export function localAnswer(
  master: Master,
  request: AskRequest,
  facts: ChartFact[],
  now = Date.now(),
  matchId?: string,
  passages: Passage[] = [],
  options: ComposeOptions = {},
): MasterAnswer {
  const relevantFacts = factsForMaster(master, facts)
  const q = readQuestion(request.question)
  const voice: ReadingLine[] = []
  if (master.kernel === 'bazi' && options.charts?.bazi) {
    voice.push(...readBazi(options.charts.bazi, q))
  } else if (master.kernel === 'meihua' && options.charts?.meihua) {
    voice.push(...readMeihua(options.charts.meihua, q))
  } else if (master.kernel === 'ziwei' && options.charts?.ziwei) {
    voice.push(...readZiwei(options.charts.ziwei, q))
  }

  let noChartCitation: ReturnType<typeof citationFor> = null
  if (voice.length === 0) {
    voice.push(...noChartVoice(master, q))
    noChartCitation = citationFor(master.kernel)
  }

  const lines = voice.map((v) => `- ${v.text}`)
  const localQuotes = passages.slice(0, 3).map((passage) => `> 《${passage.book}》${passage.loc}：「${passage.text}」`)
  const staticQuotes = noChartCitation
    ? [`> 《${noChartCitation.book}》${noChartCitation.loc}：「${noChartCitation.quote}」`]
    : []
  const quotes = [...localQuotes, ...staticQuotes].slice(0, 3)

  // 断言绑定用户问题本身，不同问题的应验簿条目可分辨、可复盘
  const anchorRaw = q.target || q.raw || '这次的问题'
  const anchor =
    (anchorRaw.length > 26 ? `${anchorRaw.slice(0, 26)}…` : anchorRaw).replace(/[。！？!?，,、；;：:\s]+$/, '') ||
    '这次的问题'
  const due = new Date(now)
  due.setDate(due.getDate() + 7)
  const dueDate = due.toISOString().slice(0, 10)

  const text = [
    '## 盘',
    ...relevantFacts.flatMap((fact) => [
      `盘面事实：${fact.summary}`,
      ...Object.entries(fact.fields)
        .slice(0, FIELD_LIMIT[fact.kind] ?? 4)
        .map(([key, value]) => `- ${labelOf(key)}：${Array.isArray(value) ? value.join('、') : String(value)}`),
    ]),
    '## 断',
    NEUTRAL_LEAD,
    ...lines,
    '## 据',
    ...(quotes.length ? quotes : []),
    '## 验',
    `- [截止 ${dueDate}] 针对「${anchor}」，记录你这一周实际采取的一个动作及其结果，而不是只记“感觉准不准”。`,
    '## 行',
    adviceFor(request.domain, q, hashString(`${master.id}|${request.question}`)),
    '',
    '本站内容仅供自省与文化娱乐，不构成医疗、法律或投资建议。',
  ].join('\n')

  const answer = parseAnswer(text, master.id, relevantFacts, 'local', matchId, now)
  const sections = answer.sections.filter((section) => section.lines.length > 0)
  const corpusCount = Math.min(localQuotes.length, quotes.length)
  return {
    ...answer,
    sections,
    citations: answer.citations.map((citation, index) => ({
      ...citation,
      origin: index < corpusCount ? ('corpus' as const) : ('canon' as const),
      verification: 'verified' as const,
    })),
    fallbackReason: '本地规则模式：问题、生辰、盘面与反馈只在本机处理，不上传。',
  }
}

/** 确定性字符串散列（FNV-1a），用于按问题稳定地轮换同领域行动建议 */
function hashString(input: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

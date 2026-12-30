/**
 * Augur v2 · 相法与现代观察（文字自述）确定性内核
 *
 * 产品边界（硬约束）：
 *  - 只读用户主动写下的文字自述，不接图像、不做人脸识别、不推断外貌或健康；
 *  - 不从「长相」判断性格、命运、贵贱、婚姻或疾病；
 *  - 只抽取可复核的结构信号：时间限定、现实约束、已有资源、已做动作、关系主体、信息缺口与压力词。
 * 《神相铁关刀·相行动秘诀》说「行乃一身之举动，形为之所流露也」——本模块看的是行动与处境的自述。
 */
import type { ChartFact } from '../contract/reading'

export interface XiangfaObservation {
  horizon: string[]
  constraints: string[]
  resources: string[]
  actions: string[]
  relations: string[]
  gaps: string[]
  pressure: string[]
}

export interface XiangfaChart {
  at: number
  text: string
  length: number
  signals: XiangfaObservation
  counts: Record<keyof XiangfaObservation, number>
  materials: '条件较齐' | '部分清楚' | '仍待补充'
  appearanceMentioned: boolean
  fact: ChartFact
  notes: string[]
}

export interface XiangfaOptions {
  text: string
  at?: Date | number
}

const KEYWORDS: Record<keyof XiangfaObservation, string[]> = {
  horizon: ['未来', '接下来', '最近', '今年', '明年', '月底', '年底', '之前', '以前', '这周', '下周', '本月', '下个月', '三个月', '半年', '一年', '开学前', '毕业前'],
  constraints: ['必须', '只能', '不能', '不得不', '需要', '要先', '得先', '预算', '期限', '截止', '至少', '最多', '没法', '无法', '上限', '下限', '只够', '不够', '只剩', '有限', '紧张'],
  resources: ['已有', '现有', '手里', '存款', '积蓄', '作品', '经验', '技能', '证书', '人脉', 'offer', '客户', '预算', '资金', '项目', '存款', '作品集', '实习', 'offer'],
  actions: ['已经', '试过', '做了', '投了', '申请了', '约了', '发了', '写了', '问了', '谈过', '练了', '准备了', '完成了', '开始了', '正在', '在投', '投简历', '面试', '备考', '找', '换工作', '打算', '计划'],
  relations: ['家人', '父母', '妈妈', '爸爸', '伴侣', '对象', '朋友', '同事', '领导', '老板', '客户', '团队', '同学', '老师', '孩子', '家里', '长辈'],
  gaps: ['不知道', '不确定', '不清楚', '没想好', '还没', '没有', '缺', '信息不够', '不了解'],
  pressure: ['焦虑', '担心', '害怕', '着急', '压力', '纠结', '犹豫', '太累', '很累', '好累', '累了', '疲惫', '不安', '紧张', '慌', '拖着'],
}

const APPEARANCE_WORDS = ['长相', '面相', '看脸', '五官', '身高', '体重', '胖', '瘦', '很丑', '好看', '皮肤', '痣', '手相', '照片']

function uniqueStrings(list: string[], max = 6): string[] {
  const out: string[] = []
  for (const item of list) {
    const cleaned = item.replace(/\s+/g, ' ').trim().slice(0, 24)
    if (cleaned && !out.includes(cleaned)) out.push(cleaned)
    if (out.length >= max) break
  }
  return out
}

/** 逐句扫关键词，返回含关键词的短句作为可复核出处（不截取关键词本身之外的东西） */
function snippetsFor(text: string, keywords: string[], max = 6): string[] {
  const clauses = text
    .split(/[，。；;！!？?\n]+/u)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2)
  const hits: string[] = []
  for (const clause of clauses) {
    if (keywords.some((word) => clause.includes(word))) {
      hits.push(clause.length > 26 ? `${clause.slice(0, 26)}…` : clause)
    }
  }
  return uniqueStrings(hits, max)
}

function extractPeriods(text: string): string[] {
  const patterns = [
    /(?:未来|接下来|最近)[^，。；\n]{0,12}/gu,
    /[0-9一二两三四五六七八九十半]+(?:个)?(?:天|日|周|星期|礼拜|季度|月|年)(?:内|以内|之内|前|之前)?/gu,
  ]
  const hits: string[] = []
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) hits.push(match[0])
  }
  return uniqueStrings(hits, 6)
}

export function calculateXiangfa(options: XiangfaOptions): XiangfaChart | { error: string } {
  const text = String(options.text ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return { error: '相法观察需要一段文字自述。' }
  const date = options.at === undefined ? new Date() : typeof options.at === 'number' ? new Date(options.at) : options.at
  if (Number.isNaN(date.getTime())) return { error: '时间不合法。' }

  const signals: XiangfaObservation = {
    horizon: uniqueStrings([...extractPeriods(text), ...snippetsFor(text, KEYWORDS.horizon)], 6),
    constraints: snippetsFor(text, KEYWORDS.constraints),
    resources: snippetsFor(text, KEYWORDS.resources),
    actions: snippetsFor(text, KEYWORDS.actions),
    relations: snippetsFor(text, KEYWORDS.relations),
    gaps: snippetsFor(text, KEYWORDS.gaps),
    pressure: snippetsFor(text, KEYWORDS.pressure),
  }
  const counts: Record<keyof XiangfaObservation, number> = {
    horizon: signals.horizon.length,
    constraints: signals.constraints.length,
    resources: signals.resources.length,
    actions: signals.actions.length,
    relations: signals.relations.length,
    gaps: signals.gaps.length,
    pressure: signals.pressure.length,
  }
  const length = (text.match(/[\u3400-\u9fff]/g) ?? []).length
  const filled = [counts.horizon, counts.constraints, counts.resources, counts.actions].filter((n) => n > 0).length
  const materials = counts.horizon > 0 && counts.constraints > 0 && (counts.actions > 0 || counts.resources > 0)
    ? '条件较齐'
    : filled >= 2 || length >= 60
      ? '部分清楚'
      : '仍待补充'
  const appearanceMentioned = APPEARANCE_WORDS.some((word) => text.includes(word))
  const listOr = (list: string[], fallback = '未提及') => (list.length ? list : [fallback])

  const summary = `文字自述 ${length} 字：时间限定 ${counts.horizon} · 现实约束 ${counts.constraints} · 已有资源 ${counts.resources} · 已做动作 ${counts.actions} · 信息缺口 ${counts.gaps}；只读文字，观行不观相。`
  const notes = [
    '只读取你主动写下的文字自述，不读取照片、不做人脸识别，不判断外貌、健康或婚姻吉凶。',
    '只抽取可复核的时间、约束、资源、动作、关系与信息缺口，不替代现实核验或专业意见。',
  ]
  if (appearanceMentioned) notes.push('你提到了外貌相关词，但本模块不会据此推断任何性格、命运或健康结论，只把它视为自述的一部分。')

  const fact: ChartFact = {
    kind: 'xiangfa',
    title: '相法与现代观察（文字自述）事实层',
    summary,
    fields: {
      length,
      horizon: listOr(signals.horizon),
      constraints: listOr(signals.constraints),
      resources: listOr(signals.resources),
      actions: listOr(signals.actions),
      relations: listOr(signals.relations),
      gaps: listOr(signals.gaps),
      pressure: listOr(signals.pressure),
      materials,
      boundary: '只读文字自述；不接图像、不做人脸识别、不判外貌或健康；不构成医疗、心理或法律建议。',
    },
  }

  return {
    at: date.getTime(),
    text,
    length,
    signals,
    counts,
    materials,
    appearanceMentioned,
    fact,
    notes,
  }
}

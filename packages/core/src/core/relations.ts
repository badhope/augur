/**
 * 干支关系 · 确定性结构层
 *
 * 只提供传统子平体系里可核对的基础关系：五行生克、天干十神、天干五合、
 * 地支六合 / 六冲 / 相害 / 同支。不在这里给吉凶或关系结论。
 */

export const WUXING_ORDER = ['金', '木', '水', '火', '土'] as const
export type StemWuxing = (typeof WUXING_ORDER)[number]

type StemInfo = { wuxing: StemWuxing; yang: boolean }

const STEM_INFO: Record<string, StemInfo> = {
  甲: { wuxing: '木', yang: true },
  乙: { wuxing: '木', yang: false },
  丙: { wuxing: '火', yang: true },
  丁: { wuxing: '火', yang: false },
  戊: { wuxing: '土', yang: true },
  己: { wuxing: '土', yang: false },
  庚: { wuxing: '金', yang: true },
  辛: { wuxing: '金', yang: false },
  壬: { wuxing: '水', yang: true },
  癸: { wuxing: '水', yang: false },
}

const SHENG: Record<StemWuxing, StemWuxing> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' }
const KE: Record<StemWuxing, StemWuxing> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' }

const STEM_COMBINE_PAIRS: Array<[string, string]> = [
  ['甲', '己'],
  ['乙', '庚'],
  ['丙', '辛'],
  ['丁', '壬'],
  ['戊', '癸'],
]
const BRANCH_COMBINE_PAIRS: Array<[string, string]> = [
  ['子', '丑'],
  ['寅', '亥'],
  ['卯', '戌'],
  ['辰', '酉'],
  ['巳', '申'],
  ['午', '未'],
]
const BRANCH_CLASH_PAIRS: Array<[string, string]> = [
  ['子', '午'],
  ['丑', '未'],
  ['寅', '申'],
  ['卯', '酉'],
  ['辰', '戌'],
  ['巳', '亥'],
]
const BRANCH_HARM_PAIRS: Array<[string, string]> = [
  ['子', '未'],
  ['丑', '午'],
  ['寅', '巳'],
  ['卯', '辰'],
  ['申', '亥'],
  ['酉', '戌'],
]

function hasPair(pairs: Array<[string, string]>, a: string, b: string): boolean {
  return pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a))
}

export function ganWuxing(gan: string): StemWuxing | '' {
  return STEM_INFO[gan]?.wuxing ?? ''
}

export function ganIsYang(gan: string): boolean {
  return STEM_INFO[gan]?.yang === true
}

/** 以日主天干为「我」，求另一个天干的十神（同我、我生、生我、我克、克我五类） */
export function tenGodOf(dayMaster: string, otherGan: string): string {
  const self = STEM_INFO[dayMaster]
  const other = STEM_INFO[otherGan]
  if (!self || !other) return ''
  const samePolarity = self.yang === other.yang
  if (self.wuxing === other.wuxing) return samePolarity ? '比肩' : '劫财'
  if (SHENG[self.wuxing] === other.wuxing) return samePolarity ? '食神' : '伤官'
  if (SHENG[other.wuxing] === self.wuxing) return samePolarity ? '偏印' : '正印'
  if (KE[self.wuxing] === other.wuxing) return samePolarity ? '偏财' : '正财'
  if (KE[other.wuxing] === self.wuxing) return samePolarity ? '七杀' : '正官'
  return ''
}

export interface DayMasterRelation {
  key: 'same' | 'a-generates-b' | 'b-generates-a' | 'a-controls-b' | 'b-controls-a' | 'none'
  label: string
}

/** 甲方日主 vs 乙方日主 的五行生克关系（结构化描述，不是合婚判词） */
export function dayMasterRelation(aGan: string, bGan: string): DayMasterRelation {
  const a = STEM_INFO[aGan]
  const b = STEM_INFO[bGan]
  if (!a || !b) return { key: 'none', label: '无法判断' }
  if (a.wuxing === b.wuxing) return { key: 'same', label: `比和（同属${a.wuxing}）` }
  if (SHENG[a.wuxing] === b.wuxing) return { key: 'a-generates-b', label: `${a.wuxing}生${b.wuxing}（甲方生乙方）` }
  if (SHENG[b.wuxing] === a.wuxing) return { key: 'b-generates-a', label: `${b.wuxing}生${a.wuxing}（乙方生甲方）` }
  if (KE[a.wuxing] === b.wuxing) return { key: 'a-controls-b', label: `${a.wuxing}克${b.wuxing}（甲方克乙方）` }
  if (KE[b.wuxing] === a.wuxing) return { key: 'b-controls-a', label: `${b.wuxing}克${a.wuxing}（乙方克甲方）` }
  return { key: 'none', label: '无法判断' }
}

/** 天干五合：甲己、乙庚、丙辛、丁壬、戊癸 */
export function stemCombine(aGan: string, bGan: string): string {
  if (!aGan || !bGan || aGan === bGan) return ''
  return hasPair(STEM_COMBINE_PAIRS, aGan, bGan) ? `${aGan}${bGan}合` : ''
}

export interface BranchRelation {
  key: 'combine' | 'clash' | 'harm' | 'same' | 'none'
  label: string
}

/** 同柱地支关系：六合 > 六冲 > 相害 > 同支 > 无 */
export function branchRelation(aZhi: string, bZhi: string): BranchRelation {
  if (!aZhi || !bZhi) return { key: 'none', label: '无合冲' }
  if (aZhi === bZhi) return { key: 'same', label: '同支' }
  if (hasPair(BRANCH_COMBINE_PAIRS, aZhi, bZhi)) return { key: 'combine', label: '六合' }
  if (hasPair(BRANCH_CLASH_PAIRS, aZhi, bZhi)) return { key: 'clash', label: '六冲' }
  if (hasPair(BRANCH_HARM_PAIRS, aZhi, bZhi)) return { key: 'harm', label: '相害' }
  return { key: 'none', label: '无合冲' }
}

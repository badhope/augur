export type GenderValue = 'female' | 'male' | 'unknown'

export interface BaziPillar {
  label: string
  value: string
  gan: string
  zhi: string
  wuxing: string
  nayin: string
  hideGan: string[]
  shiShenGan: string
  shiShenZhi: string[]
}

export interface BaziLuckPillar {
  index: number
  ganZhi: string
  startYear: number
  endYear: number
  startAge: number
  endAge: number
}

export interface BaziLuck {
  forward: boolean
  startYear: number
  startMonth: number
  startDay: number
  current: BaziLuckPillar | null
  pillars: BaziLuckPillar[]
}

export interface BaziTimelineYear {
  year: number
  ganZhi: string
  gan: string
  zhi: string
  age: number
  shiShen: string
  isCurrent: boolean
}

export interface BaziTimelineStep extends BaziLuckPillar {
  isCurrent: boolean
  years: BaziTimelineYear[]
}

export interface BaziTimeline {
  currentYear: number
  currentYearGanZhi: string
  currentStepIndex: number | null
  steps: BaziTimelineStep[]
}

export interface BaziChart {
  date: string
  time: string
  dayMaster: string
  dayMasterWuxing: string
  pillars: BaziPillar[]
  wuxing: Record<string, number>
  luck?: BaziLuck
  year?: { year: number; age: number; ganZhi: string }
  timeline?: BaziTimeline | null
  fact: { kind: string; title: string; summary: string; fields: Record<string, string | number | string[]> }
}

export interface ZiweiStar {
  name: string
  type: string
  brightness?: string
  mutagen?: string
}

export interface ZiweiPalace {
  name: string
  heavenlyStem: string
  earthlyBranch: string
  isBodyPalace: boolean
  majorStars: ZiweiStar[]
  minorStars: ZiweiStar[]
  decadal?: { range: [number, number] }
}

export interface ZiweiChart {
  solarDate: string
  lunarDate: string
  chineseDate: string
  timeName: string
  timeRange: string
  fiveElementsClass: string
  soul: string
  body: string
  palaces: ZiweiPalace[]
  currentDecadal?: { palace: string; range: [number, number]; age: number } | null
  fact: { kind: string; title: string; summary: string; fields: Record<string, string | number | string[]> }
}

export interface ZiweiDecadalStep {
  palace: string
  start: number
  end: number
  majorStars: string[]
  mutagenStars: Array<{ name: string; mutagen: string }>
  isCurrent: boolean
  isBodyPalace: boolean
  oppositePalace: string
  oppositeMajorStars: string[]
}

export interface BaziCompareDayMaster {
  a: { gan: string; wuxing: string }
  b: { gan: string; wuxing: string }
  relation: string
  relationKey: string
  combine: string
}

export interface BaziCompareRow {
  label: string
  aValue: string
  aShiShen: string
  aHide: string
  bValue: string
  bShiShen: string
  bHide: string
  branchRelation: string
  branchRelationKind: 'combine' | 'clash' | 'harm' | 'same' | 'none'
}

export interface BaziCompareTenGod {
  label: string
  value: string
}

export interface BaziCompareWuxing {
  order: string[]
  a: Record<string, number>
  b: Record<string, number>
  diff: Record<string, number>
  max: number
  topA: string
  topB: string
}

export interface BaziCompareResult {
  dayMaster: BaziCompareDayMaster
  rows: BaziCompareRow[]
  wuxing: BaziCompareWuxing
  tenGods: { a: BaziCompareTenGod[]; b: BaziCompareTenGod[] }
  summary: string[]
  disclaimer: string
}

export interface ZiweiMutagen {
  type: string
  star: string
  palace: string
}

export interface ZiweiCompareSide {
  solarDate: string
  lunarDate: string
  chineseDate: string
  fiveElementsClass: string
  soul: string
  body: string
  soulPalace: {
    name: string
    earthlyBranch: string
    majorStars: string[]
    mutagenStars: Array<{ name: string; mutagen: string }>
  } | null
  bodyPalace: { name: string; earthlyBranch: string; majorStars: string[] } | null
  mutagens: ZiweiMutagen[]
}

export interface ZiweiComparePalaceSide {
  ganZhi: string
  earthlyBranch: string
  majorStars: string[]
  mutagenStars: Array<{ name: string; mutagen: string }>
  isBodyPalace: boolean
}

export interface ZiweiCompareRow {
  palace: string
  isSoul: boolean
  sameMajorStars: boolean
  a: ZiweiComparePalaceSide
  b: ZiweiComparePalaceSide
}

export interface ZiweiCompareResult {
  head: { a: ZiweiCompareSide; b: ZiweiCompareSide; sameSoulStars: boolean }
  rows: ZiweiCompareRow[]
  summary: string[]
  disclaimer: string
}

export interface BaziCompareResponse {
  mode: 'bazi'
  a: BaziChart
  b: BaziChart
  compare: BaziCompareResult
}

export interface ZiweiCompareResponse {
  mode: 'ziwei'
  a: ZiweiChart
  b: ZiweiChart
  compare: ZiweiCompareResult
}

export type CompareResponse = BaziCompareResponse | ZiweiCompareResponse

export interface QimenPalace {
  palace: string
  number: number
  diPan: string
  tianPan: string
  door: string
  star: string
  deity: string
}

export interface QimenResult {
  at: number
  beijing: string
  hourInput: string
  pillars: { year: string; month: string; day: string; hour: string; hourStem: string }
  dun: '阳遁' | '阴遁'
  ju: number
  jieQi: string
  yuan: string
  dingJu: string
  xunShou: string
  fuShou: string
  zhiFu: string
  zhiFuPalace: string
  zhiShi: string
  zhiShiPalace: string
  kongWang: string
  yiMa: string
  palaces: QimenPalace[]
  tianQinPalace: string
  bases: { time: string; calendar: string }
  fact: { kind: string; title: string; summary: string; fields: Record<string, string | number | string[]> }
}

export interface LiurenSiKe {
  name: string
  lower: string
  upper: string
  general: string
  line: string
}

export interface LiurenSanChuan {
  stage: '初传' | '中传' | '末传'
  branch: string
  general: string
  relation: string
  dunGan: string
  line: string
}

export interface LiurenResult {
  at: number
  beijing: string
  dateInfo: { bazi: string; date: string; kong: string[]; yima: string; yuejiang: string; xun: string; dingma: string; tianma: string }
  pillars: { year: string; month: string; day: string; hour: string }
  zhanShi: string
  tianDiPan: { diPan: Record<string, string>; tianPan: Record<string, string>; tianJiang: Record<string, string> }
  siKe: LiurenSiKe[]
  sanChuan: LiurenSanChuan[]
  keTi: string
  fact: { kind: string; title: string; summary: string; fields: Record<string, string | number | string[]> }
}

export interface XiangfaResult {
  at: number
  text: string
  length: number
  signals: { horizon: string[]; constraints: string[]; resources: string[]; actions: string[]; relations: string[]; gaps: string[]; pressure: string[] }
  counts: Record<string, number>
  materials: '条件较齐' | '部分清楚' | '仍待补充'
  appearanceMentioned: boolean
  fact: { kind: string; title: string; summary: string; fields: Record<string, string | number | string[]> }
  notes: string[]
}

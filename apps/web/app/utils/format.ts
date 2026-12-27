import { DOMAIN_LABEL, DOMAIN_OPTIONS as SHARED_DOMAIN_OPTIONS } from '@augur/shared'

export const DOMAIN_OPTIONS = SHARED_DOMAIN_OPTIONS

export interface MasterMeta {
  name: string
  school: string
  glyph: string
  title: string
  classKey: string
}

export const MASTER_META: Record<string, MasterMeta> = {
  ziping: { name: '沈砚舟', school: '子平八字', glyph: '命', title: '以四柱看结构，不以一句话定命', classKey: 'ziping' },
  meihua: { name: '梅叟', school: '梅花易数', glyph: '卦', title: '以一时一念观变化', classKey: 'meihua' },
  ziwei: { name: '观星女史', school: '紫微斗数', glyph: '星', title: '十二宫位只谈主题，不替人下判词', classKey: 'ziwei' },
}

export function domainLabel(domain: string): string {
  return DOMAIN_LABEL[domain as keyof typeof DOMAIN_LABEL] ?? '整体'
}

export function masterMeta(id: string): MasterMeta {
  return MASTER_META[id] ?? { name: id, school: '未知门派', glyph: '师', title: '', classKey: 'other' }
}

export function formatDateTime(input: string | number | Date): string {
  const date = new Date(input)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function formatDate(input: string | number | Date): string {
  const date = new Date(input)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

function daysFromNow(input: string | number | Date): number {
  const target = new Date(input).getTime()
  return Math.ceil((target - Date.now()) / 86_400_000)
}

export function dueLabel(input: string | number | Date): string {
  const days = daysFromNow(input)
  if (days < 0) return `已到期 ${Math.abs(days)} 天`
  if (days === 0) return '今天到期'
  return `还有 ${days} 天到期`
}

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
}

export function fieldLabel(key: string): string {
  return FIELD_LABEL[key] ?? key
}

export function factValueText(value: string | number | string[]): string {
  if (Array.isArray(value)) return value.join(' · ')
  return String(value)
}

export function kindLabel(kind: string): string {
  return ({ bazi: '子平八字', ziwei: '紫微斗数', meihua: '梅花易数' } as Record<string, string>)[kind] ?? kind
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('zh-CN').format(n)
}

export function claimStatusLabel(status: string): string {
  return ({ pending: '待应验', hit: '已应验', miss: '未应验', unknown: '说不清' } as Record<string, string>)[status] ?? status
}

export function claimStatusClass(status: string): string {
  return (
    { pending: 'tag-warn', hit: 'tag-good', miss: 'tag-bad', unknown: '' } as Record<string, string>
  )[status] ?? ''
}

export function errorMessage(error: unknown, fallback = '操作失败，请稍后再试'): string {
  const e = error as {
    data?: { data?: { message?: string }; message?: string }
    message?: string
  }
  return e?.data?.data?.message || e?.data?.message || e?.message || fallback
}
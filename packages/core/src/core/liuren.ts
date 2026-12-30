/**
 * Augur v2 · 大六壬（月将加时 · 四课三传）确定性内核
 *
 * 排盘委托给 liuren-ts-lib@3.1.0（Apache-2.0），本文件负责：
 *  - 把毫秒时间戳换算为北京时间墙钟，再构造本地字段相同的 Date，保证跨时区一致；
 *  - 把天地盘、四课、三传、天将整理成稳定结构；
 *  - 生成 ChartFact 事实层。
 * 不做绝对吉凶与课格评判，只呈现可复核的盘面结构。
 */
import { getLiuRenByDate } from 'liuren-ts-lib'
import type { ChartFact } from '../contract/reading'
import { formatBeijingWallClock, toBeijingWallClockDate } from './beijingTime'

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

export interface LiurenChart {
  at: number
  beijing: string
  dateInfo: {
    bazi: string
    date: string
    kong: string[]
    yima: string
    yuejiang: string
    xun: string
    dingma: string
    tianma: string
  }
  pillars: { year: string; month: string; day: string; hour: string }
  zhanShi: string
  tianDiPan: { diPan: Record<string, string>; tianPan: Record<string, string>; tianJiang: Record<string, string> }
  siKe: LiurenSiKe[]
  sanChuan: LiurenSanChuan[]
  keTi: string
  fact: ChartFact
}

export interface LiurenOptions {
  at?: Date | number
}

const BRANCH_ORDER = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const
const PINYIN_ORDER = ['zi', 'chou', 'yin', 'mao', 'chen', 'si', 'wu', 'wei', 'shen', 'you', 'xu', 'hai'] as const

/** liuren-ts-lib 的十二宫对象用拼音作键，这里转成地支键并固定子→亥顺序 */
function orderedZodiac(source: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (let i = 0; i < BRANCH_ORDER.length; i++) {
    out[BRANCH_ORDER[i]!] = source[PINYIN_ORDER[i]!] ?? ''
  }
  return out
}

export function calculateLiuren(options: LiurenOptions = {}): LiurenChart | { error: string } {
  const input = options.at ?? Date.now()
  const date = typeof input === 'number' ? new Date(input) : input
  if (Number.isNaN(date.getTime())) return { error: '排盘时间不合法。' }
  try {
    const raw = getLiuRenByDate(toBeijingWallClockDate(date))
    const pillarsList = raw.dateInfo.bazi.trim().split(/\s+/)
    const pillars = {
      year: pillarsList[0] ?? '',
      month: pillarsList[1] ?? '',
      day: pillarsList[2] ?? '',
      hour: pillarsList[3] ?? '',
    }
    const zhanShi = pillars.hour.slice(-1)
    const keNames = ['第一课', '第二课', '第三课', '第四课']
    const keKeys = ['ke1', 'ke2', 'ke3', 'ke4'] as const
    const siKe: LiurenSiKe[] = keKeys.map((key, index) => {
      const item = raw.siKe[key]
      const combined = item[0] ?? ''
      const upper = combined.slice(0, 1)
      const lower = combined.slice(1)
      const general = item[1] ?? ''
      return {
        name: keNames[index]!,
        lower,
        upper,
        general,
        line: `${keNames[index]}：下神${lower}，上神${upper} · 天将${general}`,
      }
    })
    const sc = raw.sanChuan
    const scenarios: Array<[LiurenSanChuan['stage'], string[]]> = [
      ['初传', sc.chuChuan],
      ['中传', sc.zhongChuan],
      ['末传', sc.moChuan],
    ]
    const sanChuan: LiurenSanChuan[] = scenarios.map(([stage, item]) => ({
      stage,
      branch: item[0] ?? '',
      general: item[1] ?? '',
      relation: item[2] ?? '',
      dunGan: item[3] ?? '',
      line: `${stage} ${item[0] ?? ''} · 天将${item[1] ?? ''} · 六亲${item[2] ?? ''} · 旬遁${item[3] ?? ''}`,
    }))

    const dateInfo = {
      bazi: raw.dateInfo.bazi,
      date: raw.dateInfo.date,
      kong: raw.dateInfo.kong,
      yima: raw.dateInfo.yima,
      yuejiang: raw.dateInfo.yuejiang,
      xun: raw.dateInfo.xun,
      dingma: raw.dateInfo.dingma,
      tianma: raw.dateInfo.tianma,
    }
    const tianDiPan = {
      diPan: orderedZodiac(raw.tianDiPan.diPan as unknown as Record<string, string>),
      tianPan: orderedZodiac(raw.tianDiPan.tianPan as unknown as Record<string, string>),
      tianJiang: orderedZodiac(raw.tianDiPan.tianJiang as unknown as Record<string, string>),
    }

    const summary = `${pillars.year}年 ${pillars.month}月 ${pillars.day}日 ${pillars.hour}时（${zhanShi}时）· 月将${dateInfo.yuejiang} · ${sc.keTi || '课体未定'} · 三传 ${sanChuan.map((item) => item.branch).join('→')}`
    const fact: ChartFact = {
      kind: 'liuren',
      title: '大六壬（四课三传）盘面事实',
      summary,
      fields: {
        pillars: `${pillars.year} ${pillars.month} ${pillars.day} ${pillars.hour}`,
        yueJiang: `${dateInfo.yuejiang}（占时${zhanShi}）`,
        xun: `${dateInfo.xun} · 旬空${dateInfo.kong.join('')}`,
        yiMa: `${dateInfo.yima} · 天马${dateInfo.tianma} · 丁马${dateInfo.dingma}`,
        siKe: siKe.map((item) => item.line),
        sanChuan: sanChuan.map((item) => item.line),
        keTi: sc.keTi || '未取课体',
        basis: '月将加占时，顺布十二天将；四课取上下神生克，三传依九宗门取用；只列盘面事实，不做吉凶判词。',
      },
    }

    return {
      at: date.getTime(),
      beijing: formatBeijingWallClock(date),
      dateInfo,
      pillars,
      zhanShi,
      tianDiPan,
      siKe,
      sanChuan,
      keTi: sc.keTi,
      fact,
    }
  } catch (error) {
    return { error: error instanceof Error ? `六壬排盘失败：${error.message}` : '六壬排盘失败。' }
  }
}

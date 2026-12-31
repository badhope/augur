// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="../types/qimen-dunjia.d.ts" />
/**
 * Augur v2 · 奇门遁甲（时家转盘 · 拆补法）确定性内核
 *
 * 算法委托给 qimen-dunjia@3.1.0（MIT，内置 qimen-dunjia README 的校验例），
 * 本文件只做入口收口、北京时间墙钟换算、繁简归一与事实层组装。
 * 不做吉凶格局判断：只输出盘面事实，解读交给 engine/voices.ts。
 */
import { chartToObject, generateChartByDatetime } from 'qimen-dunjia'
import type { ChartFact } from '../contract/reading'
import { beijingWallClock, formatBeijingWallClock } from './beijingTime'

export interface QimenPalace {
  palace: string
  number: number
  diPan: string
  tianPan: string
  door: string
  star: string
  deity: string
}

export interface QimenChart {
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
  fact: ChartFact
}

export interface QimenOptions {
  /** 指定时刻；默认当前时间。按北京时间墙钟取到小时，分钟不参与定局。 */
  at?: Date | number
}

const PALACE_NUMBER: Record<string, number> = {
  坎: 1, 坤: 2, 震: 3, 巽: 4, 中: 5, 乾: 6, 兑: 7, 艮: 8, 离: 9,
}

const JU_NUMERAL = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']

/** qimen-dunjia 输出为繁体；固定术语逐字归一，避免引入额外运行时转换 */
const T2CN: Record<string, string> = {
  門: '门', 離: '离', 兌: '兑', 騰: '腾', 陳: '陈', 陰: '阴', 陽: '阳',
  傷: '伤', 開: '开', 驚: '惊', 輔: '辅', 沖: '冲', 節: '节', 氣: '气',
  時: '时', 間: '间', 與: '与', 後: '后', 復: '复', 儀: '仪', 盤: '盘',
  飛: '飞', 補: '补', 蟄: '蛰', 穀: '谷', 滿: '满', 種: '种', 處: '处',
  來: '来', 為: '为', 於: '于', 虛: '虚', 歲: '岁', 擊: '击',
  龍: '龙', 麗: '丽', 閉: '闭', 產: '产',
}

export function toSimplifiedTerm(text: string): string {
  return Array.from(text, (ch) => T2CN[ch] ?? ch).join('')
}

const XUN_KONG: Record<string, string> = {
  甲子: '戌亥', 甲戌: '申酉', 甲申: '午未', 甲午: '辰巳', 甲辰: '寅卯', 甲寅: '子丑',
}

/** 时支三合局 → 驿马 */
const YI_MA: Record<string, string> = {
  申: '寅', 子: '寅', 辰: '寅',
  寅: '申', 午: '申', 戌: '申',
  巳: '亥', 酉: '亥', 丑: '亥',
  亥: '巳', 卯: '巳', 未: '巳',
}

export function calculateQimen(options: QimenOptions = {}): QimenChart | { error: string } {
  const input = options.at ?? Date.now()
  const date = typeof input === 'number' ? new Date(input) : input
  if (Number.isNaN(date.getTime())) return { error: '起局时间不合法。' }
  try {
    const clock = beijingWallClock(date)
    const pad = (n: number) => String(n).padStart(2, '0')
    const hourInput = `${clock.year}${pad(clock.month)}${pad(clock.day)}${pad(clock.hour)}`
    const raw = chartToObject(generateChartByDatetime(hourInput))
    const s = toSimplifiedTerm

    const rawDi = raw.地盤.map((item) => s(item))
    const rawTian = raw.天盤.map((item) => s(item))
    const rawDoor = raw.天門.map((item) => s(item))
    const rawStar = raw.九星.map((item) => s(item))
    const rawGod = raw.八神.map((item) => s(item))
    const directions = raw.方位.map((item) => s(item))

    const palaces: QimenPalace[] = directions.map((palace, index) => ({
      palace,
      number: PALACE_NUMBER[palace] ?? 0,
      diPan: rawDi[index] ?? '',
      tianPan: rawTian[index] ?? '',
      door: rawDoor[index] || '—',
      star: rawStar[index] ?? '',
      deity: rawGod[index] || '—',
    }))

    const pillars = {
      year: s(raw.年柱),
      month: s(raw.月柱),
      day: s(raw.日柱),
      hour: s(raw.時柱),
      hourStem: s(raw.時干),
    }
    const dun: '阳遁' | '阴遁' = s(raw.陰陽) === '阴' ? '阴遁' : '阳遁'
    const ju = raw.局數
    const juName = `${dun}${JU_NUMERAL[ju] ?? ju}局`
    const jieQi = s(raw.節氣)
    const yuan = s(raw.三元)
    const dingJu = s(raw.定局法)
    const xunShou = s(raw.旬首)
    const zhiFu = s(raw.值符)
    const zhiFuPalace = s(raw.值符落宮)
    const zhiShi = s(raw.值使)
    const zhiShiPalace = s(raw.值使落宮)
    const tianQinPalace = s(raw.天禽落宮)
    const kongWang = XUN_KONG[xunShou] ?? '—'
    const hourBranch = pillars.hour.slice(-1)
    const yiMa = YI_MA[hourBranch] ?? '—'
    const timeBasis =
      '北京时间墙钟（UTC+8），按小时起局，分钟不参与定局；未做真太阳时与夏令时校正（qimen-dunjia 基准声明）'
    const calendarBasis = '节气按定气（时宪历法），定局采用拆补法，日界按夜子时归次日'

    const palaceLines = palaces.map((p) => {
      const center = p.palace === '中'
      return `${p.palace}${p.number}宫：地盘${p.diPan} · 天盘${p.tianPan} · ${center ? `天禽（寄${tianQinPalace}宫）` : `${p.star} · ${p.door} · ${p.deity}`}`
    })

    const summary = `${pillars.year}年 ${pillars.month}月 ${pillars.day}日 ${pillars.hour}时 · ${juName}（${jieQi}·${yuan}·${dingJu}）· 值符${zhiFu}落${zhiFuPalace}宫 · 值使${zhiShi}落${zhiShiPalace}宫`

    const fact: ChartFact = {
      kind: 'qimen',
      title: '奇门遁甲（时家转盘）盘面事实',
      summary,
      fields: {
        pillars: `${pillars.year} ${pillars.month} ${pillars.day} ${pillars.hour}`,
        dunJu: `${juName}（${jieQi} · ${yuan} · ${dingJu}）`,
        xunShou: `${xunShou}（符首${s(raw.符首)}）`,
        zhiFu: `${zhiFu} · 落${zhiFuPalace}宫`,
        zhiShi: `${zhiShi} · 落${zhiShiPalace}宫`,
        kongWang,
        yiMa: `${yiMa}（时支${hourBranch}）`,
        ninePalaces: palaceLines,
        basis: `${timeBasis}；${calendarBasis}`,
      },
    }

    return {
      at: date.getTime(),
      beijing: formatBeijingWallClock(date),
      hourInput,
      pillars,
      dun,
      ju,
      jieQi,
      yuan,
      dingJu,
      xunShou,
      fuShou: s(raw.符首),
      zhiFu,
      zhiFuPalace,
      zhiShi,
      zhiShiPalace,
      kongWang,
      yiMa,
      palaces,
      tianQinPalace,
      bases: { time: timeBasis, calendar: calendarBasis },
      fact,
    }
  } catch (error) {
    return { error: error instanceof Error ? `奇门起局失败：${error.message}` : '奇门起局失败。' }
  }
}

/**
 * 双盘结构对照
 *
 * 仅并排列出两盘可核对的结构事实：日主五行、四柱十神、同柱地支关系、
 * 五行计数、紫微命身/十二宫主星与四化落宫。
 * 不给合婚评分、吉凶判断或关系预测。
 */
import type { BaziChart } from './bazi'
import type { ZiweiChart, ZiweiPalace, ZiweiStar } from './ziwei'
import { WUXING_ORDER, branchRelation, dayMasterRelation, stemCombine } from './relations'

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
  /** 差值 = 甲方计数 − 乙方计数 */
  diff: Record<string, number>
  max: number
  topA: string
  topB: string
}

export interface BaziCompare {
  dayMaster: BaziCompareDayMaster
  rows: BaziCompareRow[]
  wuxing: BaziCompareWuxing
  tenGods: { a: BaziCompareTenGod[]; b: BaziCompareTenGod[] }
  summary: string[]
  disclaimer: string
}

function maxWuxingNames(counts: Record<string, number>): string {
  const max = Math.max(...WUXING_ORDER.map((name) => counts[name] ?? 0))
  const names = WUXING_ORDER.filter((name) => (counts[name] ?? 0) === max)
  return names.join('、') || '—'
}

export function compareBazi(a: BaziChart, b: BaziChart): BaziCompare {
  const dm = dayMasterRelation(a.dayMaster, b.dayMaster)
  const combine = stemCombine(a.dayMaster, b.dayMaster)

  const rows: BaziCompareRow[] = a.pillars.map((pillar, index) => {
    const other = b.pillars[index]
    const rel = branchRelation(pillar.zhi, other?.zhi ?? '')
    return {
      label: pillar.label,
      aValue: pillar.value,
      aShiShen: pillar.shiShenGan,
      aHide: pillar.hideGan.join(' '),
      bValue: other?.value ?? '—',
      bShiShen: other?.shiShenGan ?? '—',
      bHide: (other?.hideGan ?? []).join(' '),
      branchRelation: rel.label,
      branchRelationKind: rel.key,
    }
  })

  const count = (chart: BaziChart) =>
    Object.fromEntries(WUXING_ORDER.map((name) => [name, Number(chart.wuxing[name] ?? 0)])) as Record<string, number>
  const countA = count(a)
  const countB = count(b)
  const diff = Object.fromEntries(WUXING_ORDER.map((name) => [name, (countA[name] ?? 0) - (countB[name] ?? 0)])) as Record<string, number>
  const max = Math.max(1, ...Object.values(countA), ...Object.values(countB))
  const wuxing: BaziCompareWuxing = {
    order: [...WUXING_ORDER],
    a: countA,
    b: countB,
    diff,
    max,
    topA: maxWuxingNames(countA),
    topB: maxWuxingNames(countB),
  }

  const tenGods = {
    a: a.pillars.map((pillar) => ({ label: pillar.label, value: pillar.shiShenGan })),
    b: b.pillars.map((pillar) => ({ label: pillar.label, value: pillar.shiShenGan })),
  }

  const counts = rows.reduce(
    (acc, row) => {
      acc[row.branchRelationKind] += 1
      return acc
    },
    { combine: 0, clash: 0, harm: 0, same: 0, none: 0 } as Record<BaziCompareRow['branchRelationKind'], number>,
  )
  const diffText =
    WUXING_ORDER.map((name) => ({ name, value: diff[name] ?? 0 }))
      .filter((item) => item.value !== 0)
      .map((item) => `${item.name}${item.value > 0 ? '+' : ''}${item.value}`)
      .join('、') || '五项差值均为 0'

  const summary: string[] = [
    `甲方日主${a.dayMaster}${a.dayMasterWuxing}，乙方日主${b.dayMaster}${b.dayMasterWuxing}：${dm.label}。`,
    combine ? `双方日主天干成五合：${combine}。` : '双方日主天干未见五合。',
    `四柱同柱地支对照：${counts.combine} 处六合、${counts.clash} 处六冲、${counts.harm} 处相害、${counts.same} 处同支${counts.none ? `、${counts.none} 处无合冲` : ''}。`,
    `五行计数：甲方最高为${wuxing.topA}，乙方最高为${wuxing.topB}；差值（甲−乙）${diffText}。`,
    `天干十神：甲方 ${tenGods.a.map((item) => `${item.label}${item.value}`).join(' / ')}；乙方 ${tenGods.b.map((item) => `${item.label}${item.value}`).join(' / ')}。`,
  ]

  return {
    dayMaster: {
      a: { gan: a.dayMaster, wuxing: a.dayMasterWuxing },
      b: { gan: b.dayMaster, wuxing: b.dayMasterWuxing },
      relation: dm.label,
      relationKey: dm.key,
      combine,
    },
    rows,
    wuxing,
    tenGods,
    summary,
    disclaimer: '以上只列四柱干支与十神结构，不做合婚评分、吉凶判断或关系预测。',
  }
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
  soulPalace: { name: string; earthlyBranch: string; majorStars: string[]; mutagenStars: Array<{ name: string; mutagen: string }> } | null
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

export interface ZiweiCompare {
  head: { a: ZiweiCompareSide; b: ZiweiCompareSide; sameSoulStars: boolean }
  rows: ZiweiCompareRow[]
  summary: string[]
  disclaimer: string
}

const MUTAGEN_ORDER = ['禄', '权', '科', '忌']
const ZIWEI_PALACE_ORDER = ['命宫', '兄弟', '夫妻', '子女', '财帛', '疾厄', '迁移', '仆役', '交友', '官禄', '田宅', '福德', '父母']

function ziweiOrderIndex(name: string): number {
  const index = ZIWEI_PALACE_ORDER.indexOf(name)
  return index < 0 ? ZIWEI_PALACE_ORDER.length : index
}

function isSoulPalaceName(name: string): boolean {
  return name === '命宫' || name === '命'
}

function starNames(stars: ZiweiStar[]): string[] {
  return stars.map((star) => star.name)
}

function mutagenStarsOf(palace: ZiweiPalace): Array<{ name: string; mutagen: string }> {
  return [...palace.majorStars, ...palace.minorStars]
    .filter((star) => Boolean(star.mutagen))
    .map((star) => ({ name: star.name, mutagen: star.mutagen as string }))
}

function mutagensOf(palaces: ZiweiPalace[]): ZiweiMutagen[] {
  const list: ZiweiMutagen[] = []
  for (const palace of palaces) {
    for (const star of [...palace.majorStars, ...palace.minorStars]) {
      if (star.mutagen) list.push({ type: star.mutagen, star: star.name, palace: palace.name })
    }
  }
  return list.sort((x, y) => MUTAGEN_ORDER.indexOf(x.type) - MUTAGEN_ORDER.indexOf(y.type))
}

function sideOf(chart: ZiweiChart): ZiweiCompareSide {
  const soul = chart.palaces.find((palace) => isSoulPalaceName(palace.name)) ?? null
  const body = chart.palaces.find((palace) => palace.isBodyPalace) ?? null
  return {
    solarDate: chart.solarDate,
    lunarDate: chart.lunarDate,
    chineseDate: chart.chineseDate,
    fiveElementsClass: chart.fiveElementsClass,
    soul: chart.soul,
    body: chart.body,
    soulPalace: soul
      ? {
          name: soul.name,
          earthlyBranch: soul.earthlyBranch,
          majorStars: starNames(soul.majorStars),
          mutagenStars: mutagenStarsOf(soul),
        }
      : null,
    bodyPalace: body
      ? { name: body.name, earthlyBranch: body.earthlyBranch, majorStars: starNames(body.majorStars) }
      : null,
    mutagens: mutagensOf(chart.palaces),
  }
}

function sameStarSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const left = [...a].sort().join('|')
  const right = [...b].sort().join('|')
  return left === right
}

function describeMutagens(side: ZiweiCompareSide): string {
  if (!side.mutagens.length) return '未见四化星'
  return side.mutagens.map((item) => `${item.type}在${item.star}（${item.palace}）`).join('、')
}

export function compareZiwei(a: ZiweiChart, b: ZiweiChart): ZiweiCompare {
  const headA = sideOf(a)
  const headB = sideOf(b)
  const bByName = new Map(b.palaces.map((palace) => [palace.name, palace]))
  // iztro 的十二宫数组起点随命宫位置旋转；对照表固定按传统顺序从命宫顺排，读者更好核对
  const orderedA = [...a.palaces].sort((x, y) => ziweiOrderIndex(x.name) - ziweiOrderIndex(y.name))
  const orderedB = [...b.palaces].sort((x, y) => ziweiOrderIndex(x.name) - ziweiOrderIndex(y.name))
  const rows: ZiweiCompareRow[] = orderedA.map((palaceA, index) => {
    const palaceB = bByName.get(palaceA.name) ?? orderedB[index] ?? palaceA
    const starsA = starNames(palaceA.majorStars)
    const starsB = starNames(palaceB.majorStars)
    return {
      palace: palaceA.name,
      isSoul: isSoulPalaceName(palaceA.name) || isSoulPalaceName(palaceB.name),
      sameMajorStars: starsA.length > 0 && sameStarSet(starsA, starsB),
      a: {
        ganZhi: `${palaceA.heavenlyStem}${palaceA.earthlyBranch}`,
        earthlyBranch: palaceA.earthlyBranch,
        majorStars: starsA,
        mutagenStars: mutagenStarsOf(palaceA),
        isBodyPalace: palaceA.isBodyPalace,
      },
      b: {
        ganZhi: `${palaceB.heavenlyStem}${palaceB.earthlyBranch}`,
        earthlyBranch: palaceB.earthlyBranch,
        majorStars: starsB,
        mutagenStars: mutagenStarsOf(palaceB),
        isBodyPalace: palaceB.isBodyPalace,
      },
    }
  })

  const soulStarsA = headA.soulPalace?.majorStars ?? []
  const soulStarsB = headB.soulPalace?.majorStars ?? []
  const sameSoulStars = (soulStarsA.length > 0 || soulStarsB.length > 0) && sameStarSet(soulStarsA, soulStarsB)
  const soulStarsText = (side: ZiweiCompareSide) =>
    side.soulPalace
      ? `${side.soulPalace.earthlyBranch}${side.soulPalace.majorStars.length ? `（${side.soulPalace.majorStars.join('、')}）` : '（无主星）'}`
      : '—'

  const summary: string[] = [
    `甲方五行局${headA.fiveElementsClass}，命宫在${soulStarsText(headA)}；乙方五行局${headB.fiveElementsClass}，命宫在${soulStarsText(headB)}。`,
    `甲方命主${headA.soul}、身主${headA.body}；乙方命主${headB.soul}、身主${headB.body}。`,
    `命宫主星${sameSoulStars ? '相同' : '不同'}：甲方 ${headA.soulPalace?.majorStars.join('、') || '无主星'}；乙方 ${headB.soulPalace?.majorStars.join('、') || '无主星'}。`,
    `四化落宫：甲方 ${describeMutagens(headA)}；乙方 ${describeMutagens(headB)}。`,
  ]

  return {
    head: { a: headA, b: headB, sameSoulStars },
    rows,
    summary,
    disclaimer: '以上只列命身宫、十二宫主星与四化结构，不做合婚评分、关系结论或吉凶判断。',
  }
}

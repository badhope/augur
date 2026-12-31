import type { BaziChart } from './bazi'
import { tenGodOf } from './relations'
import { beijingWallClock } from './beijingTime'

export interface BaziTimelineYear {
  year: number
  ganZhi: string
  gan: string
  zhi: string
  /** 虚岁，口径同年份推算的流年 */
  age: number
  /** 流年天干相对本盘日主的十神 */
  shiShen: string
  isCurrent: boolean
}

export interface BaziTimelineStep {
  index: number
  ganZhi: string
  startYear: number
  endYear: number
  startAge: number
  endAge: number
  isCurrent: boolean
  years: BaziTimelineYear[]
}

export interface BaziTimeline {
  currentYear: number
  currentYearGanZhi: string
  currentStepIndex: number | null
  steps: BaziTimelineStep[]
}

/**
 * 把八字盘的大运展开成「大运 → 十年流年」时间轴。
 * 流年干支沿用 lunar-typescript 的 LunarYear（不手推六十甲子）；
 * 十神只算天干对日主的关系，属于结构标注。
 */
export async function buildBaziTimeline(chart: BaziChart, nowYear = beijingWallClock(Date.now()).year): Promise<BaziTimeline | null> {
  const pillars = chart.luck?.pillars
  if (!pillars || pillars.length === 0 || !chart.dayMaster) return null

  const { LunarYear } = await import('lunar-typescript')
  const currentStepIndex =
    chart.luck?.current?.index ?? pillars.find((step) => nowYear >= step.startYear && nowYear <= step.endYear)?.index ?? null

  const steps: BaziTimelineStep[] = pillars.map((step) => {
    const years: BaziTimelineYear[] = []
    for (let year = step.startYear; year <= step.endYear; year += 1) {
      const ganZhi = LunarYear.fromYear(year).getGanZhi()
      const gan = ganZhi.charAt(0)
      const zhi = ganZhi.charAt(1)
      years.push({
        year,
        ganZhi,
        gan,
        zhi,
        age: step.startAge + (year - step.startYear),
        shiShen: tenGodOf(chart.dayMaster, gan),
        isCurrent: year === nowYear,
      })
    }
    return {
      index: step.index,
      ganZhi: step.ganZhi,
      startYear: step.startYear,
      endYear: step.endYear,
      startAge: step.startAge,
      endAge: step.endAge,
      isCurrent: step.index === currentStepIndex,
      years,
    }
  })

  return {
    currentYear: nowYear,
    currentYearGanZhi: LunarYear.fromYear(nowYear).getGanZhi(),
    currentStepIndex,
    steps,
  }
}

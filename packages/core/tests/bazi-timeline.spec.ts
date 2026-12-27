import { describe, expect, it } from 'vitest'
import type { BaziChart } from '@/core/bazi'
import { buildBaziTimeline } from '@/core/baziTimeline'

const sampleChart = {
  date: '1995-08-16',
  time: '14:30',
  dayMaster: '己',
  dayMasterWuxing: '土',
  pillars: [],
  wuxing: {},
  luck: {
    forward: true,
    startYear: 7,
    startMonth: 7,
    startDay: 10,
    current: { index: 3, ganZhi: '丁亥', startYear: 2023, endYear: 2032, startAge: 29, endAge: 38 },
    pillars: [
      { index: 1, ganZhi: '乙酉', startYear: 2003, endYear: 2012, startAge: 9, endAge: 18 },
      { index: 2, ganZhi: '丙戌', startYear: 2013, endYear: 2022, startAge: 19, endAge: 28 },
      { index: 3, ganZhi: '丁亥', startYear: 2023, endYear: 2032, startAge: 29, endAge: 38 },
    ],
  },
  fact: { kind: 'bazi', title: 'stub', summary: '', fields: {} },
} as unknown as BaziChart

describe('八字大运流年时间轴', () => {
  it('展开每步大运十年，标出当前大运与当前流年', async () => {
    const timeline = await buildBaziTimeline(sampleChart, 2026)
    expect(timeline).not.toBeNull()
    expect(timeline!.currentYear).toBe(2026)
    expect(timeline!.currentYearGanZhi).toBe('丙午')
    expect(timeline!.currentStepIndex).toBe(3)
    expect(timeline!.steps).toHaveLength(3)
    const current = timeline!.steps.find((step) => step.index === 3)!
    expect(current.isCurrent).toBe(true)
    expect(current.years).toHaveLength(10)
    expect(current.years[0]).toMatchObject({ year: 2023, ganZhi: '癸卯', age: 29, isCurrent: false })
    const now = current.years.find((year) => year.year === 2026)!
    expect(now).toMatchObject({ ganZhi: '丙午', gan: '丙', zhi: '午', age: 32, shiShen: '正印', isCurrent: true })
    expect(timeline!.steps.filter((step) => step.isCurrent)).toHaveLength(1)
  })

  it('没有大运时返回 null，不编造时间轴', async () => {
    expect(await buildBaziTimeline({ ...sampleChart, luck: undefined } as unknown as BaziChart, 2026)).toBeNull()
  })
})

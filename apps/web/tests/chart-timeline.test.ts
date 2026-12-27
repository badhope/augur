import { describe, expect, it } from 'vitest'
import type { ZiweiChart } from '../app/utils/chartTypes'
import { buildZiweiDecadalTimeline, defaultZiweiStepPalace, formatWuxingDiff } from '../app/utils/chartTimeline'

function palace(name: string, branch: string, start: number, end: number, major = '紫微', body = false) {
  return {
    name,
    heavenlyStem: '甲',
    earthlyBranch: branch,
    isBodyPalace: body,
    majorStars: major ? [{ name: major, type: 'major' }] : [],
    minorStars: [],
    decadal: { range: [start, end] as [number, number] },
  }
}

const chart = {
  solarDate: '1995-08-16',
  lunarDate: '',
  chineseDate: '',
  timeName: '',
  timeRange: '',
  fiveElementsClass: '木三局',
  soul: '廉贞',
  body: '文曲',
  palaces: [
    palace('命宫', '子', 3, 12, '紫微'),
    palace('兄弟', '丑', 13, 22, '天机'),
    palace('夫妻', '寅', 23, 32, '太阳'),
    palace('子女', '卯', 33, 42, '武曲'),
    palace('财帛', '辰', 43, 52, '天同'),
    palace('疾厄', '巳', 53, 62, ''),
    palace('迁移', '午', 63, 72, '七杀'),
    palace('仆役', '未', 73, 82, '天梁'),
    palace('官禄', '申', 83, 92, '巨门'),
    palace('田宅', '酉', 93, 102, '贪狼', true),
    palace('福德', '戌', 103, 112, '太阴'),
    palace('父母', '亥', 113, 122, '天府'),
  ],
  currentDecadal: { palace: '夫妻', range: [23, 32] as [number, number], age: 31 },
  fact: { kind: 'ziwei', title: '', summary: '', fields: {} },
} as unknown as ZiweiChart

describe('紫微大限时间轴', () => {
  it('按年龄升序排列十二宫大限，并标出当前大限', () => {
    const steps = buildZiweiDecadalTimeline(chart)
    expect(steps).toHaveLength(12)
    expect(steps[0]).toMatchObject({ palace: '命宫', start: 3, end: 12, isCurrent: false })
    expect(steps[2]).toMatchObject({ palace: '夫妻', start: 23, end: 32, isCurrent: true })
    expect(steps.filter((step) => step.isCurrent)).toHaveLength(1)
    expect(defaultZiweiStepPalace(steps)).toBe('夫妻')
  })

  it('空宫给出对宫名称与对宫主星', () => {
    const steps = buildZiweiDecadalTimeline(chart)
    const empty = steps.find((step) => step.palace === '疾厄')!
    expect(empty.majorStars).toEqual([])
    expect(empty.oppositePalace).toBe('父母')
    expect(empty.oppositeMajorStars).toEqual(['天府'])
  })

  it('没有大限数据时返回空数组，不硬造', () => {
    expect(buildZiweiDecadalTimeline({ ...chart, palaces: [] } as ZiweiChart)).toEqual([])
    expect(defaultZiweiStepPalace([])).toBe('')
  })

  it('五行差值格式带正负号', () => {
    expect(formatWuxingDiff(2)).toBe('+2')
    expect(formatWuxingDiff(-1)).toBe('-1')
    expect(formatWuxingDiff(0)).toBe('0')
  })
})

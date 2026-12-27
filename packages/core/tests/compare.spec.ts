import { describe, expect, it } from 'vitest'
import { calculateBazi } from '@/core/bazi'
import { calculateZiwei } from '@/core/ziwei'
import { compareBazi, compareZiwei } from '@/core/compare'

describe('八字双盘结构对照', () => {
  it('并排输出日主生克、四柱十神、同柱地支关系与五行计数差', async () => {
    const a = await calculateBazi({ date: '1995-08-16', time: '14:30', gender: 'female' })
    const b = await calculateBazi({ date: '1992-11-03', time: '19:00', gender: 'male' })
    if ('error' in a || 'error' in b) throw new Error('sample chart failed')
    const result = compareBazi(a, b)
    expect(result.rows).toHaveLength(4)
    expect(result.rows[2]).toMatchObject({ label: '日柱', aValue: '己卯', bValue: '癸未' })
    expect(result.dayMaster.a).toEqual({ gan: '己', wuxing: '土' })
    expect(result.dayMaster.b).toEqual({ gan: '癸', wuxing: '水' })
    expect(result.dayMaster.relation).toContain('克')
    expect(result.wuxing.order).toEqual(['金', '木', '水', '火', '土'])
    expect(result.wuxing.diff['土']).toBe((result.wuxing.a['土'] ?? 0) - (result.wuxing.b['土'] ?? 0))
    expect(result.wuxing.max).toBeGreaterThan(0)
    expect(result.tenGods.a[0]?.value).toBe('七杀')
    expect(result.summary.join('')).toContain('甲方日主己土')
    expect(result.summary.join('')).toContain('差值（甲−乙）')
    expect(result.disclaimer).toContain('不做合婚评分')
  })
})

describe('紫微双盘结构对照', () => {
  it('并排输出十二宫主星、命身宫与四化落宫', async () => {
    const a = await calculateZiwei({ date: '1995-08-16', time: '14:30', gender: 'female' })
    const b = await calculateZiwei({ date: '1992-11-03', time: '19:00', gender: 'male' })
    if ('error' in a || 'error' in b) throw new Error('sample chart failed')
    const result = compareZiwei(a, b)
    expect(result.rows).toHaveLength(12)
    expect(result.rows[0]?.palace).toBe('命宫')
    expect(result.rows[0]?.isSoul).toBe(true)
    expect(result.rows.some((row) => row.isSoul)).toBe(true)
    expect(result.head.a.soulPalace).not.toBeNull()
    expect(result.head.b.soulPalace).not.toBeNull()
    expect(result.head.a.mutagens.length).toBeGreaterThanOrEqual(4)
    expect(result.head.b.mutagens.length).toBeGreaterThanOrEqual(4)
    expect(result.summary[0]).toContain('甲方五行局')
    expect(result.summary.join('')).toContain('四化落宫')
    expect(result.disclaimer).toContain('不做合婚评分')
  })
})

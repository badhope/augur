import { describe, expect, it } from 'vitest'
import { ACTIVE_MASTERS, MASTERS, masterById } from '@/masters/registry'

describe('大师方法卡', () => {
  it('id 唯一、每位大师有典籍、方法和安全边界', () => {
    expect(new Set(MASTERS.map((master) => master.id)).size).toBe(MASTERS.length)
    for (const master of MASTERS) {
      expect(master.books.length).toBeGreaterThan(0)
      expect(master.method.length).toBeGreaterThan(10)
      expect(master.safety.length).toBeGreaterThan(0)
      expect(masterById(master.id)?.id).toBe(master.id)
    }
  })

  it('六位大师全部启用，没有任何 planned 占位', () => {
    expect(ACTIVE_MASTERS.length).toBeGreaterThanOrEqual(2)
    for (const master of ACTIVE_MASTERS) expect(master.kernel).not.toBe('none')
    expect(MASTERS.filter((master) => master.status === 'planned').every((master) => master.kernel === 'none')).toBe(true)
    expect(ACTIVE_MASTERS.map((master) => master.id).sort()).toEqual(['liuren', 'meihua', 'qimen', 'xiangfa', 'ziping', 'ziwei'])
    expect(MASTERS.filter((master) => master.status === 'planned')).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import { clampScrollTarget, easeOutCubic } from '../app/utils/motion'

describe('滚动动效工具', () => {
  it('缓出曲线从 0 平滑到 1，并钳制越界进度', () => {
    expect(easeOutCubic(0)).toBe(0)
    expect(easeOutCubic(1)).toBe(1)
    expect(easeOutCubic(-0.5)).toBe(0)
    expect(easeOutCubic(2)).toBe(1)
    let prev = 0
    for (let i = 1; i <= 10; i += 1) {
      const value = easeOutCubic(i / 10)
      expect(value).toBeGreaterThan(prev)
      prev = value
    }
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875)
  })

  it('目标位置钳制在可滚动区间，非法输入回到顶部', () => {
    expect(clampScrollTarget(-80, 500)).toBe(0)
    expect(clampScrollTarget(120, 500)).toBe(120)
    expect(clampScrollTarget(900, 500)).toBe(500)
    expect(clampScrollTarget(Number.NaN, 500)).toBe(0)
    expect(clampScrollTarget(100, -20)).toBe(0)
  })
})

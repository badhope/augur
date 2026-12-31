import { describe, expect, it } from 'vitest'
import { dateKeyBeijing, formatDate, formatDateTime } from '../app/utils/format'

describe('日期展示格式化', () => {
  it('导出文件名日期固定按北京时间换日，不受 UTC 影响', () => {
    expect(dateKeyBeijing('2026-12-30T16:30:00Z')).toBe('2026-12-31')
    expect(dateKeyBeijing('2026-12-31T15:59:59Z')).toBe('2026-12-31')
    expect(dateKeyBeijing('2026-12-31T16:00:00Z')).toBe('2027-01-01')
    expect(dateKeyBeijing('invalid')).toBe('')
  })

  it('非法时间显示占位符，午夜使用 00 点而非 24 点', () => {
    expect(formatDateTime('invalid')).toBe('—')
    expect(formatDate('invalid')).toBe('—')
    const midnight = new Date(2026, 0, 1, 0, 30)
    expect(formatDateTime(midnight)).toContain('00:30')
    expect(formatDateTime(midnight)).not.toContain('24:30')
  })
})

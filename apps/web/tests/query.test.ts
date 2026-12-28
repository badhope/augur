import { describe, expect, it } from 'vitest'
import { parseBoundedInt } from '../server/utils/query'

describe('服务端查询参数：parseBoundedInt', () => {
  it('合法整数按上下界夹取', () => {
    expect(parseBoundedInt('30', 30, 1, 60)).toBe(30)
    expect(parseBoundedInt('0', 30, 1, 60)).toBe(1)
    expect(parseBoundedInt('999', 30, 1, 60)).toBe(60)
    expect(parseBoundedInt('12.9', 30, 1, 60)).toBe(12)
  })

  it('空值、非数字与无穷值回退默认值', () => {
    expect(parseBoundedInt(undefined, 30, 1, 60)).toBe(30)
    expect(parseBoundedInt('', 30, 1, 60)).toBe(30)
    expect(parseBoundedInt('abc', 30, 1, 60)).toBe(30)
    expect(parseBoundedInt('NaN', 30, 1, 60)).toBe(30)
    expect(parseBoundedInt('Infinity', 30, 1, 60)).toBe(30)
    expect(parseBoundedInt(null, 30, 1, 60)).toBe(30)
  })
})
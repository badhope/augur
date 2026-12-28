import { describe, expect, it } from 'vitest'
import { roundRectPath, wrapPosterText } from '../app/utils/posterCanvas'

describe('长图 Canvas 共享工具', () => {
  it('优先使用原生 roundRect 并夹取圆角半径', () => {
    const calls: string[] = []
    let radiusArg = -1
    const ctx = {
      beginPath: () => calls.push('beginPath'),
      roundRect: (_x: number, _y: number, _w: number, _h: number, r: number) => {
        calls.push('roundRect')
        radiusArg = r
      },
      moveTo: () => calls.push('moveTo'),
      arcTo: () => calls.push('arcTo'),
      closePath: () => calls.push('closePath'),
    } as unknown as CanvasRenderingContext2D
    roundRectPath(ctx, 0, 0, 100, 40, 999)
    expect(calls).toEqual(['beginPath', 'roundRect'])
    expect(radiusArg).toBe(20)
  })

  it('旧浏览器没有 roundRect 时回退到 arcTo 路径', () => {
    const calls: string[] = []
    const ctx = {
      beginPath: () => calls.push('beginPath'),
      moveTo: () => calls.push('moveTo'),
      arcTo: () => calls.push('arcTo'),
      closePath: () => calls.push('closePath'),
    } as unknown as CanvasRenderingContext2D
    roundRectPath(ctx, 0, 0, 100, 40, 10)
    expect(calls).toEqual(['beginPath', 'moveTo', 'arcTo', 'arcTo', 'arcTo', 'arcTo', 'closePath'])
  })

  it('换行保持既有规则：限制行数并在末行加省略号', () => {
    const measure = (text: string) => [...text].length * 10
    expect(wrapPosterText('一二三四五六七八九十', 50, measure, 1)).toEqual(['一二三四…'])
    expect(wrapPosterText('  ', 50, measure)).toEqual([])
  })
})
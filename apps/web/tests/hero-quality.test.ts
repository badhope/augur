import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import {
  HERO_LITE_FPS_SAMPLE,
  HERO_LITE_FPS_THRESHOLD_MS,
  resolveHeroQualityTier,
  shouldEnableRuntimeLite,
} from '../app/utils/heroQuality'

const root = fileURLToPath(new URL('..', import.meta.url))

describe('观星台轻量 WebGL 档（v0.12.0）', () => {
  it('按设备内存 / CPU 核心 / 省流模式选择初始画质档', () => {
    expect(resolveHeroQualityTier({ deviceMemory: 8, hardwareConcurrency: 8, coarsePointer: false, viewportWidth: 1440 })).toBe('high')
    expect(resolveHeroQualityTier({ deviceMemory: 4, hardwareConcurrency: 8 })).toBe('lite')
    expect(resolveHeroQualityTier({ deviceMemory: 8, hardwareConcurrency: 4 })).toBe('lite')
    expect(resolveHeroQualityTier({ deviceMemory: 8, hardwareConcurrency: 8, saveData: true })).toBe('lite')
    // 未知内存的触屏小屏设备：核心数不高时保守走轻量档
    expect(resolveHeroQualityTier({ coarsePointer: true, viewportWidth: 390, hardwareConcurrency: 6 })).toBe('lite')
    // 小屏但核心数很高（旗舰机）先走高画质，再由帧率探针决定
    expect(resolveHeroQualityTier({ coarsePointer: true, viewportWidth: 390, hardwareConcurrency: 8 })).toBe('high')
    // 未知内存的桌面宽屏不因缺少字段被误判
    expect(resolveHeroQualityTier({ coarsePointer: false, viewportWidth: 1440, hardwareConcurrency: 8 })).toBe('high')
  })

  it('帧率探针：样本不足不降档，连续 30 帧平均慢于阈值才降档', () => {
    expect(shouldEnableRuntimeLite(20, 60)).toBe(false)
    expect(shouldEnableRuntimeLite(HERO_LITE_FPS_SAMPLE, 30)).toBe(false)
    expect(shouldEnableRuntimeLite(HERO_LITE_FPS_SAMPLE, HERO_LITE_FPS_THRESHOLD_MS)).toBe(false)
    expect(shouldEnableRuntimeLite(HERO_LITE_FPS_SAMPLE, HERO_LITE_FPS_THRESHOLD_MS + 1)).toBe(true)
    expect(shouldEnableRuntimeLite(HERO_LITE_FPS_SAMPLE, Number.NaN)).toBe(false)
  })

  it('HeroCosmos3D 接入轻量档与运行期帧率降档', () => {
    const source = readFileSync(resolve(root, 'app/components/HeroCosmos3D.vue'), 'utf8')
    for (const token of ['resolveHeroQualityTier', 'readHeroDeviceProfile', 'qualityTier', 'runtimeLite', 'shouldEnableRuntimeLite', 'applyRuntimeLite', 'dataset.quality', 'HERO_LITE_FRAME_INTERVAL']) {
      expect(source, token).toContain(token)
    }
    const compose = readFileSync(resolve(root, 'app/components/HeroCosmos.vue'), 'utf8')
    // reduce-motion 仍然在进入 3D 前优先回退静态图
    expect(compose).toContain('prefers-reduced-motion: reduce')
    expect(compose.indexOf('prefers-reduced-motion: reduce')).toBeLessThan(compose.indexOf("import('./HeroCosmos3D.vue')"))
  })
})

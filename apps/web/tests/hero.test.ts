import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))

describe('首页主视觉只保留新 3D 场景（v0.3.1）', () => {
  it('旧版静态海报资源与隐藏的旧星盘节点已清理', () => {
    for (const file of ['xuanqiong-hero.webp', 'xuanqiong-hero.avif', 'xuanqiong-hero-960.webp', 'xuanqiong-hero-1600.avif']) {
      expect(existsSync(resolve(root, 'public/images', file)), file).toBe(false)
    }
    expect(existsSync(resolve(root, 'app/components/OrbitalSeal.vue'))).toBe(false)
  })

  it('HeroCosmos 不再引用旧海报与旧 CSS 星轨层，仅保留新 3D 与其实拍回退图', () => {
    const source = readFileSync(resolve(root, 'app/components/HeroCosmos.vue'), 'utf8')
    expect(source).not.toContain('xuanqiong-hero')
    expect(source).not.toContain('hero-cosmos__art')
    expect(source).not.toContain('hero-cosmos__orbit')
    expect(source).not.toContain('hero-cosmos__halo')
    expect(source).not.toContain('hero-cosmos__dust')
    expect(source).toContain("import('./HeroCosmos3D.vue')")
    expect(source).toContain('/images/hero-3d-fallback')
    for (const file of ['hero-3d-fallback.avif', 'hero-3d-fallback.webp', 'hero-3d-fallback-960.avif', 'hero-3d-fallback-960.webp']) {
      expect(existsSync(resolve(root, 'public/images', file)), file).toBe(true)
    }
  })

  it('首页 DOM 与样式不再携带旧版星盘/海报残留', () => {
    const page = readFileSync(resolve(root, 'app/pages/index.vue'), 'utf8')
    expect(page).not.toContain('home-hero-visual')
    expect(page).not.toContain('OrbitalSeal')
    const css = readFileSync(resolve(root, 'app/assets/css/xuanqiong.css'), 'utf8')
    expect(css).not.toContain('xuanqiong-hero')
    expect(css).not.toContain('hero-cosmos__art')
    expect(css).not.toContain('hero-cosmos__orbit')
    expect(css).not.toContain('hero-cosmos__halo')
    expect(css).not.toContain('hero-cosmos__dust')
  })
})
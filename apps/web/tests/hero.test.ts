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
    // v1.3.1：亮暗双主题都走实时 3D，不再有亮色 2D 插画分支
    expect(source).not.toContain('hero-light')
    expect(source).not.toContain('hero-cosmos__light')
    expect(existsSync(resolve(root, 'public/images/hero/hero-light.webp'))).toBe(false)
    expect(existsSync(resolve(root, 'public/images/hero/hero-light-960.webp'))).toBe(false)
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

describe('观星台高清材质、背景与物理交互（v0.5.0）', () => {
  const sceneSource = () => readFileSync(resolve(root, 'app/components/HeroCosmos3D.vue'), 'utf8')

  it('高清 PBR 贴图与星云全景资源存在且被 3D 场景引用', () => {
    const files = [
      'bronze-albedo.webp',
      'bronze-bump.webp',
      'bronze-rough.webp',
      'bronze-normal.webp',
      'gold-albedo.webp',
      'gold-rough.webp',
      'stone-albedo.webp',
      'stone-bump.webp',
      'wood-albedo.webp',
      'wood-bump.webp',
      'roof-tile-albedo.webp',
      'roof-tile-bump.webp',
      'paving-albedo.webp',
      'paving-bump.webp',
      'lantern-paper.webp',
      'cloud-sea.webp',
      'sky-nebula.webp',
    ]
    const source = sceneSource()
    for (const file of files) {
      expect(existsSync(resolve(root, 'public/images/hero', file)), file).toBe(true)
      expect(source, file).toContain(file)
    }
  })

  it('星云背景接入环境反射，避免金属只剩塑料高光', () => {
    const source = sceneSource()
    expect(source).toContain('PMREMGenerator')
    expect(source).toContain('scene.environment')
    expect(source).toContain('buildNebulaDome')
  })

  it('场景包含单摆悬灯、引力微粒、能量带波动与点击共振等物理/交互实现', () => {
    const source = sceneSource()
    for (const token of ['hangingLanterns', 'orbitMotes', 'ribbonWaves', 'triggerPulse', 'onHeroPointerDown', 'updateMeteors', 'qualityReduced']) {
      expect(source, token).toContain(token)
    }
    const page = readFileSync(resolve(root, 'app/pages/index.vue'), 'utf8')
    expect(page).toContain('hero-sky-rail')
    expect(page).toContain('today.ganzhi.solarTerm')
    expect(source).toContain('WUXING_RIM_ACCENT')
    // v1.3.1：cannon-es 物理世界、HDR 后处理与实时阴影
    for (const token of ['CANNON.World', 'PointToPointConstraint', 'EffectComposer', 'UnrealBloomPass', 'PCFSoftShadowMap', 'applyRuntimeReduced']) {
      expect(source, token).toContain(token)
    }
    // v1.4.0：铜风铃链条物理、仿真云海/孔明灯/萤火/天穹大气与移动端偏右相机
    for (const token of ['DistanceConstraint', 'windChimeAnchors', 'chimePhysics', 'buildCloudSea', 'buildSkyLanterns', 'buildEmbers', 'skyMatRef', 'swayWindChimes']) {
      expect(source, token).toContain(token)
    }
    expect(source).toContain('camBase.x = -1.45')
    const css = readFileSync(resolve(root, 'app/assets/css/xuanqiong.css'), 'utf8')
    expect(css).toContain('.hero-sky-rail')
    expect(css).toContain('prefers-reduced-motion')
  })

  it('亮色响应式 Hero 不再把标题推到独立舞台下方（v1.3.2）', () => {
    const css = readFileSync(resolve(root, 'app/assets/css/light.css'), 'utf8')
    expect(css).not.toContain('padding-top: 382px')
    expect(css).not.toContain('padding-top: 338px')
    const tablet = css.slice(css.indexOf('@media (max-width: 980px)'), css.indexOf('@media (max-width: 720px)'))
    expect(tablet).toContain('padding-top: 0')
    expect(tablet).toContain('left: 14%')
    expect(tablet).toContain('hero-cosmos__veil')
    const mobile = css.slice(css.indexOf('@media (max-width: 720px)'))
    expect(mobile).toContain('height: 430px')
    expect(mobile).toContain('radial-gradient')
  })
})

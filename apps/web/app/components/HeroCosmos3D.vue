<template>
  <div ref="hostRef" class="hero-cosmos3d" :class="{ 'is-ready': ready }" aria-hidden="true"></div>
</template>

<script setup lang="ts">
import * as THREE from 'three'
import * as CANNON from 'cannon-es'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import {
  HERO_LITE_FRAME_INTERVAL,
  readHeroDeviceProfile,
  resolveHeroQualityTier,
  shouldEnableRuntimeLite,
  type HeroQualityTier,
} from '~/utils/heroQuality'

const props = defineProps<{ wuxing?: string }>()
const emit = defineEmits<{ ready: []; unavailable: [] }>()
const hostRef = ref<HTMLDivElement | null>(null)
/** 今日日主五行 → 轮廓光色：让观星台与当天历法轻微联动，不破坏玄夜主色 */
const WUXING_RIM_ACCENT: Record<string, number> = {
  木: 0x8fd6a7,
  火: 0xf08a5b,
  土: 0xe0b56a,
  金: 0xe9e2cf,
  水: 0x7fbfe8,
}

const ready = ref(false)

let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let armillary: THREE.Group | null = null
let spinGroups: Array<{ group: THREE.Group; speed: number }> = []
let eclipseOrb: THREE.Mesh | null = null
let eclipseMat: THREE.ShaderMaterial | null = null
let eclipseGlow: THREE.Sprite | null = null
let eclipseCorona: THREE.Sprite[] = []
let spinCoronaSpeeds: number[] = []
let eclipseLight: THREE.PointLight | null = null
let starField: THREE.Points | null = null
let orbitDust: THREE.Points | null = null
let mistSprites: THREE.Sprite[] = []
let pavilionLights: THREE.Sprite[] = []
let cloudSprites: THREE.Sprite[] = []
let energyRibbons: THREE.Group | null = null
let energyRibbonMats: Array<{ mat: THREE.MeshBasicMaterial; base: number; phase: number }> = []
let galaxySprite: THREE.Sprite | null = null
let heroEl: HTMLElement | null = null
let resizeObserver: ResizeObserver | null = null
let intersectionObserver: IntersectionObserver | null = null
let raf = 0
let lastTime = 0
let visible = true
let isNarrow = false
let lowPower = false
let pointerTarget = { x: 0, y: 0 }
let pointer = { x: 0, y: 0 }
let pendingPointer: PointerEvent | null = null
let pointerRaf = 0
let disposed = false
let sceneMaterials: ReturnType<typeof createMaterials> | null = null
let nebulaDome: THREE.Mesh | null = null
let nebulaMat: THREE.MeshBasicMaterial | null = null
let envTarget: THREE.WebGLRenderTarget | null = null
let highResRequested = false
let orbitMotes: { points: THREE.Points; positions: Float32Array; velocities: Float32Array; count: number } | null = null
interface HangingLantern {
  arm: THREE.Group
  angle: number
  vel: number
  length: number
  phase: number
  glow: THREE.SpriteMaterial | null
}
let hangingLanterns: HangingLantern[] = []
interface RibbonWave {
  mesh: THREE.Mesh
  base: Float32Array
  normals: Float32Array
  uvs: Float32Array
  phase: number
  speed: number
  amp: number
}
let ribbonWaves: RibbonWave[] = []
let pulseRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = []
interface Meteor {
  line: THREE.Line
  mat: THREE.LineBasicMaterial
  positions: Float32Array
  active: boolean
  t: number
  dur: number
  start: THREE.Vector3
  dir: THREE.Vector3
  speed: number
  next: number
}
let meteors: Meteor[] = []
let pulseState = { active: false, t: 0, energy: 0 }
let armSpring = { x: 0, z: 0, vx: 0, vz: 0 }
let spinBoost = 0
let pointerVel = { x: 0, y: 0 }
let orbitState = { yaw: 0, pitch: 0, vyaw: 0, vpitch: 0, targetYaw: 0, targetPitch: 0 }
let dragState = { active: false, moved: false, touch: false, startX: 0, startY: 0, lastX: 0, lastY: 0, lastT: 0, velX: 0 }
let qualityReduced = false
let qualityTier: HeroQualityTier = 'ultra'
let runtimeLite = false
let runtimeReduced = false
let composer: EffectComposer | null = null
let bloomPass: UnrealBloomPass | null = null
let keyLightRef: THREE.DirectionalLight | null = null
let physicsWorld: CANNON.World | null = null
let physicsEnabled = false
let flywheelBody: CANNON.Body | null = null
interface LanternPhysics {
  lantern: HangingLantern
  body: CANNON.Body
  anchor: { x: number; y: number; z: number }
  length: number
}
let lanternPhysics: LanternPhysics[] = []
let constellationGroup: THREE.Group | null = null
let skyMatRef: THREE.ShaderMaterial | null = null
let cloudSeaLayers: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseOpacity: number; baseX: number; speed: number; phase: number }[] = []
let skyLanterns: { sprite: THREE.Sprite; baseX: number; baseY: number; baseZ: number; phase: number; speed: number; sway: number; baseOpacity: number }[] = []
let emberField: { points: THREE.Points; positions: Float32Array; seeds: Float32Array; count: number } | null = null
interface WindChimeAnchor {
  anchor: { x: number; y: number; z: number }
  meshes: THREE.Mesh[]
  phase: number
  linkLength: number
}
let windChimeAnchors: WindChimeAnchor[] = []
interface ChimePhysics {
  item: WindChimeAnchor
  bodies: CANNON.Body[]
}
let chimePhysics: ChimePhysics[] = []
let frameIndex = 0
let perfProbeRaf = 0
let perfProbeLast = 0
let perfProbeSamples = 0
let perfProbeTotal = 0
let perfProbeGraceUntil = 0
const camBase = { x: -0.95, y: 2.62, z: 10.3, lx: -0.95, ly: 2.18, lz: 0 }
const disposables: Array<{ dispose: () => void }> = []

function track<T extends { dispose: () => void }>(item: T): T {
  disposables.push(item)
  return item
}

/** 画质档几何分段：轻量档使用低面数，保留轮廓与构图 */
function seg(high: number, lite: number): number {
  return qualityTier === 'lite' ? lite : high
}

function isUltraActive() {
  return qualityTier === 'ultra' && !runtimeReduced && !runtimeLite && !qualityReduced
}

/** 三档 DPR 上限：轻量 1x；高画质桌面 1.65x / 窄屏 1.15x；超清 2x（运行期降档依次回落） */
function pixelRatioCap(): number {
  if (qualityTier === 'lite' || runtimeLite || qualityReduced) return 1
  if (isUltraActive()) return isNarrow ? 1.35 : 2
  if (runtimeReduced) return isNarrow ? 1.1 : 1.45
  return isNarrow ? 1.15 : 1.65
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const lite = qualityTier === 'lite'
  const scale = lite ? 0.5 : 1
  const canvas = document.createElement('canvas')
  // 轻量档：程序化底纹统一半分辨率（绘制坐标保持逻辑尺寸），降低显存与上传开销
  canvas.width = Math.max(16, Math.round(width * scale))
  canvas.height = Math.max(16, Math.round(height * scale))
  const ctx = canvas.getContext('2d')!
  if (scale !== 1) ctx.scale(canvas.width / width, canvas.height / height)
  draw(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = lite ? 1 : 4
  return track(texture)
}

function makeGlowTexture(inner: string, outer: string) {
  return canvasTexture(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
    g.addColorStop(0, inner)
    g.addColorStop(0.35, outer)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
  })
}

function makeStarTexture() {
  return canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,247,230,1)')
    g.addColorStop(0.25, 'rgba(255,236,196,0.95)')
    g.addColorStop(0.55, 'rgba(216,179,107,0.3)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })
}

/** 古铜环带底纹：铜锈、磨亮划痕、暗雕线与铆钉 */
function makeBronzeTexture() {
  return canvasTexture(1024, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 128)
    g.addColorStop(0, '#6f4e2c')
    g.addColorStop(0.16, '#8b6639')
    g.addColorStop(0.34, '#5a4024')
    g.addColorStop(0.52, '#7d5a32')
    g.addColorStop(0.72, '#4f381f')
    g.addColorStop(0.88, '#87623a')
    g.addColorStop(1, '#543b21')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 1024, 128)
    const rand = mulberry32(73)
    // 铜绿与暗斑
    for (let i = 0; i < 90; i += 1) {
      const x = rand() * 1024
      const y = rand() * 128
      const rx = 8 + rand() * 46
      const ry = 3 + rand() * 13
      const green = rand() > 0.45
      const rg = ctx.createRadialGradient(x, y, 0, x, y, rx)
      rg.addColorStop(0, green ? 'rgba(64,112,96,0.17)' : 'rgba(20,12,6,0.22)')
      rg.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(1, ry / rx)
      ctx.fillStyle = rg
      ctx.beginPath()
      ctx.arc(0, 0, rx, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    // 横向打磨纹
    for (let i = 0; i < 190; i += 1) {
      const y = rand() * 128
      const x1 = rand() * 1024
      const len = 20 + rand() * 220
      const bright = rand() > 0.46
      ctx.strokeStyle = bright ? `rgba(244,212,150,${0.05 + rand() * 0.16})` : `rgba(24,14,6,${0.08 + rand() * 0.18})`
      ctx.lineWidth = 0.6 + rand() * 1.4
      ctx.beginPath()
      ctx.moveTo(x1, y)
      ctx.lineTo(x1 + len, y + (rand() - 0.5) * 2.4)
      ctx.stroke()
    }
    // 卷云暗纹（沿环带上下缘）
    ctx.strokeStyle = 'rgba(28,17,8,0.42)'
    ctx.lineWidth = 2
    for (const yy of [10, 118]) {
      ctx.beginPath()
      ctx.moveTo(0, yy)
      ctx.lineTo(1024, yy)
      ctx.stroke()
    }
    for (let x = 16; x < 1024; x += 32) {
      ctx.strokeStyle = 'rgba(240,204,138,0.18)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.arc(x, 18, 4.6, 0.15 * Math.PI, 0.9 * Math.PI)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x + 12, 110, 4.6, 1.15 * Math.PI, 1.9 * Math.PI)
      ctx.stroke()
    }
    // 金色铆钉
    for (let x = 32; x < 1024; x += 64) {
      const r = 3.3
      const rg = ctx.createRadialGradient(x - 1, 61, 0, x, 64, r)
      rg.addColorStop(0, 'rgba(255,232,180,0.85)')
      rg.addColorStop(0.55, 'rgba(190,142,72,0.75)')
      rg.addColorStop(1, 'rgba(34,20,8,0.9)')
      ctx.fillStyle = rg
      ctx.beginPath()
      ctx.arc(x, 64, r, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

function makeMetalBump() {
  const tex = canvasTexture(256, 64, (ctx) => {
    const img = ctx.createImageData(256, 64)
    const rand = mulberry32(909)
    for (let y = 0; y < 64; y += 1) {
      for (let x = 0; x < 256; x += 1) {
        const i = (y * 256 + x) * 4
        const streak = Math.sin(y * 0.7 + Math.sin(x * 0.08) * 2) * 14
        const v = Math.max(0, Math.min(255, 128 + streak + (rand() - 0.5) * 52))
        img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
  })
  tex.colorSpace = THREE.NoColorSpace
  return tex
}

/** 观星台青石：错缝石砖、凿痕、青苔与金线 */
function makeStoneTexture() {
  return canvasTexture(512, 256, (ctx) => {
    const rand = mulberry32(211)
    ctx.fillStyle = '#24333f'
    ctx.fillRect(0, 0, 512, 256)
    const rows = 4
    const rowH = 256 / rows
    for (let r = 0; r < rows; r += 1) {
      const offset = r % 2 === 0 ? 0 : 44
      for (let x = -128 + offset; x < 512; x += 128) {
        const shade = 0.84 + rand() * 0.36
        const c = Math.round(36 * shade)
        ctx.fillStyle = `rgb(${c}, ${Math.round(c * 1.34)}, ${Math.round(c * 1.58)})`
        ctx.fillRect(x + 2, r * rowH + 2, 124, rowH - 4)
      }
    }
    // 凿痕
    for (let i = 0; i < 380; i += 1) {
      const x = rand() * 512
      const y = rand() * 256
      const len = 4 + rand() * 20
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(170,198,210,0.08)' : 'rgba(4,8,12,0.22)'
      ctx.lineWidth = 0.8 + rand() * 1.2
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + len, y + (rand() - 0.5) * 3)
      ctx.stroke()
    }
    // 石缝
    ctx.strokeStyle = 'rgba(6, 12, 18, 0.72)'
    ctx.lineWidth = 3
    for (let r = 0; r <= rows; r += 1) {
      ctx.beginPath()
      ctx.moveTo(0, r * rowH)
      ctx.lineTo(512, r * rowH)
      ctx.stroke()
    }
    for (let r = 0; r < rows; r += 1) {
      const offset = r % 2 === 0 ? 0 : 44
      for (let x = offset; x < 512; x += 128) {
        ctx.beginPath()
        ctx.moveTo(x, r * rowH)
        ctx.lineTo(x, (r + 1) * rowH)
        ctx.stroke()
      }
    }
    // 青苔/水渍
    for (let i = 0; i < 26; i += 1) {
      const x = rand() * 512
      const y = rand() * 256
      const rad = 16 + rand() * 40
      const rg = ctx.createRadialGradient(x, y, 0, x, y, rad)
      rg.addColorStop(0, 'rgba(38, 84, 74, 0.2)')
      rg.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = rg
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
    }
  })
}

/** 云带：多团柔雾叠加，用于山腰流动云海 */
function makeCloudTexture() {
  return canvasTexture(512, 256, (ctx) => {
    const rand = mulberry32(41)
    ctx.clearRect(0, 0, 512, 256)
    for (let i = 0; i < 34; i += 1) {
      const x = 40 + rand() * 432
      const y = 90 + rand() * 90
      const rx = 40 + rand() * 90
      const ry = 18 + rand() * 42
      const g = ctx.createRadialGradient(x, y, 0, x, y, rx)
      const warm = rand() > 0.72
      g.addColorStop(0, warm ? 'rgba(255, 198, 150, 0.22)' : 'rgba(165, 214, 224, 0.26)')
      g.addColorStop(0.55, 'rgba(110, 168, 186, 0.11)')
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(1, ry / rx)
      ctx.translate(-x, -y)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, rx, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  })
}

/** 日食日冕射线：金色/朱砂放射光 */
function makeCoronaTexture() {
  return canvasTexture(512, 512, (ctx) => {
    ctx.clearRect(0, 0, 512, 512)
    ctx.translate(256, 256)
    const rand = mulberry32(57)
    for (let i = 0; i < 72; i += 1) {
      const angle = (i / 72) * Math.PI * 2 + (rand() - 0.5) * 0.08
      const len = 120 + rand() * 116
      const width = 1 + rand() * 3.4
      const g = ctx.createLinearGradient(56, 0, len, 0)
      const alpha = 0.12 + rand() * 0.2
      g.addColorStop(0, 'rgba(255, 160, 90, 0.0)')
      g.addColorStop(0.18, `rgba(255, 158, 82, ${alpha})`)
      g.addColorStop(0.6, `rgba(232, 84, 42, ${alpha * 0.65})`)
      g.addColorStop(1, 'rgba(190, 46, 26, 0)')
      ctx.save()
      ctx.rotate(angle)
      ctx.strokeStyle = g
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(56, 0)
      ctx.lineTo(len, 0)
      ctx.stroke()
      ctx.restore()
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const core = ctx.createRadialGradient(256, 256, 20, 256, 256, 120)
    core.addColorStop(0, 'rgba(255, 170, 100, 0.26)')
    core.addColorStop(0.5, 'rgba(238, 100, 58, 0.12)')
    core.addColorStop(1, 'rgba(200, 60, 36, 0)')
    ctx.fillStyle = core
    ctx.fillRect(0, 0, 512, 512)
  })
}

/** 铜环铭文：二十八宿、十二地支/八卦、道德经句，做成古铜刻字贴图 */
function makeInscriptionTexture(text: string) {
  return canvasTexture(2048, 128, (ctx) => {
    ctx.clearRect(0, 0, 2048, 128)
    // 上下缘刻度线
    ctx.strokeStyle = 'rgba(240, 210, 150, 0.46)'
    ctx.lineWidth = 2
    for (const y of [9, 119]) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(2048, y); ctx.stroke()
    }
    for (let i = 0; i < 128; i += 1) {
      const x = (i / 128) * 2048
      ctx.beginPath(); ctx.moveTo(x, 9); ctx.lineTo(x, i % 8 === 0 ? 24 : 17); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(x, 119); ctx.lineTo(x, i % 8 === 0 ? 104 : 111); ctx.stroke()
    }
    const chars = Array.from(text)
    const cell = 2048 / chars.length
    const size = Math.min(92, cell * 1.28)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `600 ${size}px "Noto Serif CJK SC", "LXGW WenKai", "Songti SC", "STSong", "SimSun", serif`
    const grad = ctx.createLinearGradient(0, 22, 0, 106)
    grad.addColorStop(0, '#f8e4bb')
    grad.addColorStop(0.5, '#e8c07b')
    grad.addColorStop(1, '#b08142')
    for (let i = 0; i < chars.length; i += 1) {
      const x = (i + 0.5) * cell
      const y = 64
      // 环带周长约是环高的 32 倍，贴图 16:1 会被横向拉伸约 2 倍；字形预先横向压窄以保持端正
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(0.5, 1)
      ctx.fillStyle = 'rgba(16, 9, 4, 0.82)'
      ctx.fillText(chars[i]!, 2.2, 2.4)
      ctx.fillStyle = grad
      ctx.fillText(chars[i]!, 0, 0)
      ctx.restore()
      if (i < chars.length - 1) {
        ctx.save()
        ctx.translate((i + 1) * cell, 64)
        ctx.rotate(Math.PI / 4)
        ctx.fillStyle = 'rgba(226, 91, 63, 0.44)'
        ctx.fillRect(-3.2, -3.2, 6.4, 6.4)
        ctx.restore()
      }
    }
  })
}

/** 旋涡星系：概念图右上角星云旋臂 */
function makeGalaxyTexture() {
  return canvasTexture(512, 512, (ctx) => {
    ctx.clearRect(0, 0, 512, 512)
    ctx.save()
    ctx.translate(256, 256)
    const rand = mulberry32(881)
    // 核球
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 96)
    core.addColorStop(0, 'rgba(255, 240, 214, 0.85)')
    core.addColorStop(0.28, 'rgba(255, 194, 142, 0.42)')
    core.addColorStop(0.62, 'rgba(128, 112, 190, 0.16)')
    core.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = core
    ctx.beginPath(); ctx.arc(0, 0, 96, 0, Math.PI * 2); ctx.fill()
    // 弥散旋臂（大量低透明度柔团叠加，避免颗粒成环）
    for (let arm = 0; arm < 2; arm += 1) {
      for (let i = 0; i < 420; i += 1) {
        const t = i / 420
        const angle = arm * Math.PI + t * 4.9 + (rand() - 0.5) * 0.42
        const r = 8 + t * 204
        const spread = 10 + t * 26
        const x = Math.cos(angle) * r + (rand() - 0.5) * spread
        const y = Math.sin(angle) * r * 0.88 + (rand() - 0.5) * spread
        const rad = 6 + rand() * 14 * (0.7 + t * 0.5)
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
        const warm = t < 0.24
        g.addColorStop(0, warm ? 'rgba(255, 220, 176, 0.16)' : 'rgba(154, 182, 255, 0.12)')
        g.addColorStop(0.5, warm ? 'rgba(224, 150, 110, 0.06)' : 'rgba(100, 124, 214, 0.055)')
        g.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = g
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill()
      }
      // 旋臂上的亮星与星团
      for (let i = 0; i < 90; i += 1) {
        const t = 0.12 + (i / 90) * 0.88
        const angle = arm * Math.PI + t * 4.9 + (rand() - 0.5) * 0.25
        const r = 8 + t * 204
        const x = Math.cos(angle) * r + (rand() - 0.5) * 16
        const y = Math.sin(angle) * r * 0.88 + (rand() - 0.5) * 16
        const rad = 1.2 + rand() * 2.2
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad * 3)
        g.addColorStop(0, 'rgba(255, 242, 218, 0.65)')
        g.addColorStop(0.4, 'rgba(170, 196, 255, 0.28)')
        g.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = g
        ctx.beginPath(); ctx.arc(x, y, rad * 3, 0, Math.PI * 2); ctx.fill()
      }
    }
    // 细星
    for (let i = 0; i < 60; i += 1) {
      const a = rand() * Math.PI * 2
      const r = 12 + rand() * 210
      ctx.fillStyle = `rgba(230, 238, 255, ${0.18 + rand() * 0.3})`
      ctx.fillRect(Math.cos(a) * r, Math.sin(a) * r, 1.5, 1.5)
    }
    ctx.restore()
  })
}

/** 八卦铜环刻纹：透明画布上画卦符与刻度，作为环带发光贴图 */
function makeGlyphTexture(seed: number) {
  return canvasTexture(2048, 128, (ctx) => {
    ctx.clearRect(0, 0, 2048, 128)
    const rand = mulberry32(seed)
    ctx.strokeStyle = 'rgba(240, 211, 154, 0.5)'
    ctx.fillStyle = 'rgba(240, 211, 154, 0.6)'
    ctx.lineWidth = 3
    // 环绕刻度
    for (let i = 0; i < 144; i += 1) {
      const x = (i / 144) * 2048
      const tall = i % 6 === 0
      ctx.globalAlpha = tall ? 0.48 : 0.22
      ctx.beginPath()
      ctx.moveTo(x, tall ? 22 : 34)
      ctx.lineTo(x, tall ? 106 : 94)
      ctx.stroke()
    }
    ctx.globalAlpha = 0.9
    const trigrams = [
      [1, 1, 1],
      [0, 1, 1],
      [1, 0, 1],
      [0, 0, 1],
      [1, 1, 0],
      [0, 1, 0],
      [1, 0, 0],
      [0, 0, 0],
    ]
    const startOffset = Math.floor(rand() * 8)
    for (let i = 0; i < 8; i += 1) {
      const cx = ((i + 0.5) / 8) * 2048
      const pattern = trigrams[(i + startOffset) % 8]!
      for (let row = 0; row < 3; row += 1) {
        const y = 30 + row * 25
        const solid = pattern[row] === 1
        ctx.fillStyle = 'rgba(246, 220, 170, 0.68)'
        if (solid) {
          ctx.fillRect(cx - 56, y, 112, 12)
        } else {
          ctx.fillRect(cx - 56, y, 46, 12)
          ctx.fillRect(cx + 10, y, 46, 12)
        }
      }
      // 卦符之间的小菱形
      ctx.save()
      ctx.translate(cx + 128, 64)
      ctx.rotate(Math.PI / 4)
      ctx.fillStyle = 'rgba(226, 91, 63, 0.5)'
      ctx.fillRect(-4, -4, 8, 8)
      ctx.restore()
    }
  })
}

/** 太极图圆盘贴图（透明外圈 + 金边） */
function makeYinYangTexture() {
  return canvasTexture(512, 512, (ctx) => {
    ctx.clearRect(0, 0, 512, 512)
    const cx = 256
    const cy = 256
    const r = 236

    // 外圈暗金环
    ctx.beginPath()
    ctx.arc(cx, cy, r + 14, 0, Math.PI * 2)
    const ringGrad = ctx.createRadialGradient(cx, cy, r - 4, cx, cy, r + 18)
    ringGrad.addColorStop(0, 'rgba(216,179,107,0)')
    ringGrad.addColorStop(0.45, 'rgba(240,211,154,0.85)')
    ringGrad.addColorStop(0.75, 'rgba(216,179,107,0.38)')
    ringGrad.addColorStop(1, 'rgba(216,179,107,0)')
    ctx.fillStyle = ringGrad
    ctx.fill()

    // 底：象牙白
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    const ivoryGrad = ctx.createRadialGradient(cx - 60, cy - 70, 20, cx, cy, r)
    ivoryGrad.addColorStop(0, '#fff7e8')
    ivoryGrad.addColorStop(0.75, '#efe0c6')
    ivoryGrad.addColorStop(1, '#d6b98d')
    ctx.fillStyle = ivoryGrad
    ctx.fill()

    // 阴鱼（深墨色）：右半大弧 + 上下两个半圆 S 曲线
    ctx.beginPath()
    ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, false)
    ctx.arc(cx, cy + r / 2, r / 2, Math.PI / 2, -Math.PI / 2, true)
    ctx.arc(cx, cy - r / 2, r / 2, Math.PI / 2, -Math.PI / 2, false)
    ctx.closePath()
    const darkGrad = ctx.createRadialGradient(cx + 50, cy + 40, 10, cx, cy, r)
    darkGrad.addColorStop(0, '#251216')
    darkGrad.addColorStop(0.7, '#10080c')
    darkGrad.addColorStop(1, '#050407')
    ctx.fillStyle = darkGrad
    ctx.fill()

    // 鱼眼
    ctx.beginPath()
    ctx.arc(cx, cy - r / 2, r * 0.105, 0, Math.PI * 2)
    ctx.fillStyle = '#1a0b0d'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(cx, cy + r / 2, r * 0.105, 0, Math.PI * 2)
    ctx.fillStyle = '#f7ecd8'
    ctx.fill()

    // 中央小高光
    const shine = ctx.createRadialGradient(cx - 86, cy - 96, 0, cx - 86, cy - 96, 180)
    shine.addColorStop(0, 'rgba(255,255,255,0.34)')
    shine.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = shine
    ctx.fillRect(0, 0, 512, 512)
  })
}

function heroAsset(name: string): string {
  return `/images/hero/${name}`
}

function loadHeroTexture(name: string, srgb: boolean): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
      heroAsset(name),
      (texture) => {
        if (disposed) {
          texture.dispose()
          reject(new Error('disposed'))
          return
        }
        texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
        texture.wrapS = THREE.RepeatWrapping
        texture.wrapT = THREE.RepeatWrapping
        texture.anisotropy = Math.min(qualityTier === 'ultra' ? 16 : 8, renderer?.capabilities.getMaxAnisotropy() ?? 4)
        resolve(texture)
      },
      undefined,
      () => reject(new Error(`hero texture failed: ${name}`)),
    )
  })
}

/**
 * 首帧后再异步换成高清 PBR 贴图与环境反射（v1.4.0 起共 16 张）：
 * - 浑天仪古铜：albedo + bump + roughness + normal 法线贴图；金饰/铭文：albedo + roughness + 共享法线；
 * - 青石台/石阶：albedo + bump；铺地石板：albedo + bump（青苔石板纹）；
 * - 双阁：木柱木纹 albedo+bump、琉璃瓦顶 albedo+bump；
 * - 灯火：宣纸灯笼纹；云海/雾气：云海 alpha 贴图；背景：2048×1024 星云全景 + PMREM 环境。
 * 加载失败时保留现有程序化底纹，不阻塞首屏与交互。
 */
async function upgradeHeroTextures(materials: ReturnType<typeof createMaterials>) {
  if (highResRequested || disposed) return
  highResRequested = true
  const safe = async (name: string, srgb = true) => {
    try {
      const texture = await loadHeroTexture(name, srgb)
      if (disposed) {
        texture.dispose()
        return null
      }
      return track(texture)
    } catch {
      return null
    }
  }
  const [
    bronzeMap, bronzeBump, bronzeRough, bronzeNormal,
    stoneMap, stoneBump, skyMap,
    goldMap, goldRough, woodMap, woodBump, roofMap, roofBump,
    pavingMap, pavingBump, lanternMap, cloudMap,
  ] = await Promise.all([
    safe('bronze-albedo.webp', true),
    safe('bronze-bump.webp', false),
    safe('bronze-rough.webp', false),
    safe('bronze-normal.webp', false),
    safe('stone-albedo.webp', true),
    safe('stone-bump.webp', false),
    safe('sky-nebula.webp', true),
    safe('gold-albedo.webp', true),
    safe('gold-rough.webp', false),
    safe('wood-albedo.webp', true),
    safe('wood-bump.webp', false),
    safe('roof-tile-albedo.webp', true),
    safe('roof-tile-bump.webp', false),
    safe('paving-albedo.webp', true),
    safe('paving-bump.webp', false),
    safe('lantern-paper.webp', true),
    safe('cloud-sea.webp', true),
  ])
  if (disposed || !scene) return
  if (bronzeMap) {
    for (const material of [materials.bronze, materials.bronzeDark]) {
      material.map = bronzeMap
      if (bronzeBump) {
        material.bumpMap = bronzeBump
        material.bumpScale = material === materials.bronze ? 0.058 : 0.05
      }
      if (bronzeNormal) {
        material.normalMap = bronzeNormal
        material.normalScale.set(1.15, 1.15)
        material.bumpScale = material === materials.bronze ? 0.03 : 0.026
      }
      if (bronzeRough) material.roughnessMap = bronzeRough
      material.roughness = material === materials.bronze ? 0.6 : 0.66
      material.metalness = 0.94
      material.envMapIntensity = material === materials.bronze ? 1.35 : 1.15
      material.needsUpdate = true
    }
  }
  materials.gold.roughness = goldRough ? 0.56 : 0.28
  materials.gold.metalness = 0.96
  materials.gold.envMapIntensity = 1.55
  if (goldMap) {
    materials.gold.map = goldMap
    materials.gold.color.setHex(0xfff5e0)
  }
  if (goldRough) materials.gold.roughnessMap = goldRough
  if (bronzeNormal) {
    materials.gold.normalMap = bronzeNormal
    materials.gold.normalScale.set(0.65, 0.65)
  }
  materials.gold.needsUpdate = true
  if (stoneMap) {
    for (const material of [materials.stone, materials.stoneDark]) {
      material.map = stoneMap
      if (stoneBump) {
        material.bumpMap = stoneBump
        material.bumpScale = material === materials.stone ? 0.075 : 0.065
      }
      material.roughness = material === materials.stone ? 0.84 : 0.9
      material.metalness = 0.08
      material.envMapIntensity = material === materials.stone ? 0.48 : 0.42
      material.needsUpdate = true
    }
  }
  if (pavingMap) {
    materials.paving.map = pavingMap
    materials.paving.color.setHex(0xf2f6f4)
    if (pavingBump) {
      materials.paving.bumpMap = pavingBump
      materials.paving.bumpScale = 0.075
    }
    materials.paving.roughness = 0.84
    materials.paving.metalness = 0.12
    materials.paving.envMapIntensity = 0.8
    materials.paving.needsUpdate = true
  }
  if (woodMap) {
    materials.wood.map = woodMap
    materials.wood.color.setHex(0xffffff)
    if (woodBump) {
      materials.wood.bumpMap = woodBump
      materials.wood.bumpScale = 0.055
    }
    materials.wood.roughness = 0.68
    materials.wood.metalness = 0.12
    materials.wood.envMapIntensity = 0.55
    materials.wood.needsUpdate = true
  }
  if (roofMap) {
    materials.roof.map = roofMap
    materials.roof.color.setHex(0xffffff)
    if (roofBump) {
      materials.roof.bumpMap = roofBump
      materials.roof.bumpScale = 0.05
    }
    materials.roof.roughness = 0.5
    materials.roof.metalness = 0.32
    materials.roof.envMapIntensity = 0.62
    materials.roof.needsUpdate = true
  }
  if (lanternMap) {
    materials.lantern.map = lanternMap
    materials.lantern.color.setHex(0xffe8c6)
    materials.lantern.needsUpdate = true
  }
  if (cloudMap) {
    cloudMap.wrapS = THREE.RepeatWrapping
    cloudMap.wrapT = THREE.RepeatWrapping
    for (const cloud of cloudSprites) {
      const mat = cloud.material as THREE.SpriteMaterial
      mat.map = cloudMap
      mat.color.setHex(0x9cc7d9)
      mat.needsUpdate = true
    }
    for (const layer of cloudSeaLayers) {
      layer.mat.map = cloudMap
      layer.mat.needsUpdate = true
    }
  }
  if (skyMap) {
    if (nebulaMat) {
      nebulaMat.map = skyMap
      nebulaMat.needsUpdate = true
    }
    try {
      const pmrem = new THREE.PMREMGenerator(renderer!)
      envTarget = pmrem.fromEquirectangular(skyMap)
      track(envTarget)
      scene.environment = envTarget.texture
      ;(scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = 0.9
      pmrem.dispose()
    } catch {
      /* 环境反射失败不影响主场景 */
    }
  }
}

function createMaterials() {
  const lite = qualityTier === 'lite'
  const bronzeTex = makeBronzeTexture()
  // 轻量档：不生成/绑定凹凸贴图，降低片元与纹理采样成本；保留古铜底纹与弱环境反射
  const metalBump = lite ? null : makeMetalBump()
  const stoneTex = makeStoneTexture()
  const stone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: stoneTex,
    roughness: lite ? 0.9 : 0.86,
    metalness: lite ? 0.06 : 0.12,
    envMapIntensity: lite ? 0.3 : 1,
  })
  const stoneDark = new THREE.MeshStandardMaterial({
    color: 0xbac8d1,
    map: stoneTex,
    roughness: lite ? 0.96 : 0.95,
    metalness: lite ? 0.04 : 0.06,
    envMapIntensity: lite ? 0.26 : 1,
  })
  const bronze = new THREE.MeshStandardMaterial({
    color: 0xbda382,
    map: bronzeTex,
    bumpMap: metalBump,
    bumpScale: lite ? 0 : 0.045,
    roughness: lite ? 0.62 : 0.5,
    metalness: lite ? 0.72 : 0.86,
    emissive: 0x120904,
    emissiveIntensity: 0.2,
    envMapIntensity: lite ? 0.6 : 1,
    side: THREE.DoubleSide,
  })
  const bronzeDark = new THREE.MeshStandardMaterial({
    color: 0x8f7b64,
    map: bronzeTex,
    bumpMap: metalBump,
    bumpScale: lite ? 0 : 0.04,
    roughness: lite ? 0.66 : 0.52,
    metalness: lite ? 0.76 : 0.9,
    emissive: 0x120904,
    emissiveIntensity: 0.24,
    envMapIntensity: lite ? 0.55 : 1,
    side: THREE.DoubleSide,
  })
  const gold = new THREE.MeshStandardMaterial({
    color: 0xa57a42,
    bumpMap: metalBump,
    bumpScale: lite ? 0 : 0.018,
    roughness: lite ? 0.44 : 0.34,
    metalness: lite ? 0.8 : 0.9,
    emissive: 0x241607,
    emissiveIntensity: 0.28,
    envMapIntensity: lite ? 0.7 : 1,
    side: THREE.DoubleSide,
  })
  const roof = new THREE.MeshStandardMaterial({ color: 0x0b1820, roughness: 0.62, metalness: lite ? 0.16 : 0.32, envMapIntensity: lite ? 0.15 : 0.35 })
  const wood = new THREE.MeshStandardMaterial({ color: 0x26170f, roughness: 0.78, metalness: 0.15, envMapIntensity: lite ? 0.12 : 0.3 })
  const lantern = new THREE.MeshBasicMaterial({ color: 0xff8a55 })
  const paving = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: stoneTex,
    bumpMap: metalBump,
    bumpScale: lite ? 0 : 0.06,
    roughness: lite ? 0.9 : 0.84,
    metalness: lite ? 0.05 : 0.1,
    envMapIntensity: lite ? 0.25 : 0.9,
  })
  const rock = new THREE.MeshStandardMaterial({ color: 0x070d13, roughness: 1, metalness: 0, envMapIntensity: 0.12 })
  for (const m of [stone, stoneDark, bronze, bronzeDark, gold, roof, wood, lantern, paving, rock]) track(m)
  return { stone, stoneDark, bronze, bronzeDark, gold, roof, wood, lantern, paving, rock, bronzeTex }
}
function buildRing(
  radius: number,
  width: number,
  orientation: [number, number, number],
  speed: number,
  glyphMap: THREE.Texture | null,
  tickCount: number,
  materials: ReturnType<typeof createMaterials>,
) {
  const orient = new THREE.Group()
  orient.rotation.set(orientation[0], orientation[1], orientation[2])
  const spin = new THREE.Group()
  orient.add(spin)

  const bandGeo = track(new THREE.CylinderGeometry(radius, radius, width, seg(128, 48), 1, true))
  const band = new THREE.Mesh(bandGeo, materials.bronze)
  spin.add(band)

  const rimGeo = track(new THREE.TorusGeometry(radius, Math.max(0.022, width * 0.1), seg(8, 5), seg(128, 48)))
  for (const y of [-width / 2, width / 2]) {
    const rim = new THREE.Mesh(rimGeo, materials.gold)
    rim.rotation.x = Math.PI / 2
    rim.position.y = y
    spin.add(rim)
  }

  if (glyphMap) {
    const glyphGeo = track(new THREE.CylinderGeometry(radius + 0.012, radius + 0.012, width * 0.9, seg(128, 48), 1, true))
    const glyphMat = track(
      new THREE.MeshBasicMaterial({
        map: glyphMap,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    )
    const glyphMesh = new THREE.Mesh(glyphGeo, glyphMat)
    glyphMesh.rotation.y = 0.15
    spin.add(glyphMesh)
  }

  // 环面刻度：轻量 InstancedMesh，增加“真实仪器”的细节
  if (tickCount > 0) {
  const tickGeo = track(new THREE.BoxGeometry(0.032, width * 0.42, 0.028))
  const ticks = new THREE.InstancedMesh(tickGeo, materials.gold, tickCount)
  const dummy = new THREE.Object3D()
  for (let i = 0; i < tickCount; i += 1) {
    const angle = (i / tickCount) * Math.PI * 2
    const major = i % 6 === 0
    dummy.position.set(Math.cos(angle) * (radius + 0.018), 0, Math.sin(angle) * (radius + 0.018))
    dummy.rotation.set(0, -angle, 0)
    dummy.scale.set(major ? 1.5 : 0.8, major ? 1.15 : 0.75, major ? 1.4 : 0.8)
    dummy.updateMatrix()
    ticks.setMatrixAt(i, dummy.matrix)
  }
  ticks.instanceMatrix.needsUpdate = true
  spin.add(ticks)
  }

  spinGroups.push({ group: spin, speed })
  return orient
}

function buildPlatform(materials: ReturnType<typeof createMaterials>, lanternGlowTex: THREE.Texture) {
  const group = new THREE.Group()

  // 三层圆台
  const tiers = [
    { rTop: 2.38, rBottom: 2.46, h: 0.16, y: 0, mat: materials.stone },
    { rTop: 2.72, rBottom: 2.82, h: 0.22, y: -0.19, mat: materials.stoneDark },
    { rTop: 3.12, rBottom: 3.24, h: 0.28, y: -0.44, mat: materials.paving },
    { rTop: 3.62, rBottom: 3.8, h: 0.34, y: -0.75, mat: materials.paving },
  ]
  for (const tier of tiers) {
    const geo = track(new THREE.CylinderGeometry(tier.rTop, tier.rBottom, tier.h, seg(72, 32), 1))
    const mesh = new THREE.Mesh(geo, tier.mat)
    mesh.position.y = tier.y
    group.add(mesh)
    const trim = new THREE.Mesh(track(new THREE.TorusGeometry(tier.rTop - 0.01, 0.026, seg(6, 4), seg(96, 44))), materials.gold)
    trim.rotation.x = Math.PI / 2
    trim.position.y = tier.y + tier.h / 2
    trim.material = materials.bronzeDark
    group.add(trim)
    const belt = new THREE.Mesh(track(new THREE.TorusGeometry(tier.rBottom * 0.992, 0.018, seg(6, 4), seg(96, 44))), materials.gold)
    belt.rotation.x = Math.PI / 2
    belt.position.y = tier.y - tier.h * 0.2
    group.add(belt)
  }

  // 台面同心刻环
  for (const r of [0.72, 1.28, 1.84, 2.25]) {
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(r, 0.018, seg(6, 4), seg(96, 44))), materials.bronzeDark)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.086
    group.add(ring)
  }

  // 栏杆：留出正面台阶缺口
  const postCount = qualityTier === 'lite' ? 14 : 22
  const postGeo = track(new THREE.BoxGeometry(0.11, 0.44, 0.11))
  const capGeo = track(new THREE.SphereGeometry(0.075, seg(10, 6), seg(8, 5)))
  for (let i = 0; i < postCount; i += 1) {
    const angle = (i / postCount) * Math.PI * 2
    // 正面（+Z）留出约 40 度缺口给台阶
    const frontGap = Math.abs(Math.atan2(Math.cos(angle), Math.sin(angle))) < 0.36
    if (frontGap) continue
    const r = 2.32
    const x = Math.sin(angle) * r
    const z = Math.cos(angle) * r
    const post = new THREE.Mesh(postGeo, materials.stoneDark)
    post.position.set(x, 0.28, z)
    post.rotation.y = angle
    group.add(post)
    const cap = new THREE.Mesh(capGeo, materials.bronzeDark)
    cap.position.set(x, 0.53, z)
    group.add(cap)
    if (i % 5 === 0) {
      const postGlow = new THREE.Sprite(
        track(new THREE.SpriteMaterial({ map: lanternGlowTex, color: 0xffa268, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })),
      )
      postGlow.position.set(x, 0.56, z)
      postGlow.scale.setScalar(0.46)
      group.add(postGlow)
      pavilionLights.push(postGlow)
    }
  }
  // 弧形栏杆分段
  for (const side of [-1, 1]) {
    const railGeo = track(new THREE.TorusGeometry(2.32, 0.032, seg(6, 4), seg(60, 28), Math.PI * 0.72))
    const rail = new THREE.Mesh(railGeo, materials.bronzeDark)
    rail.rotation.x = Math.PI / 2
    rail.rotation.z = side > 0 ? Math.PI * 0.16 : Math.PI * 0.16 + Math.PI * 1.28
    rail.position.y = 0.44
    group.add(rail)
  }

  // 正面台阶
  const stepCount = 8
  for (let i = 0; i < stepCount; i += 1) {
    const w = 1.55 + i * 0.12
    const geo = track(new THREE.BoxGeometry(w, 0.12, 0.44))
    const step = new THREE.Mesh(geo, materials.paving)
    step.position.set(0, -i * 0.105, 2.18 + i * 0.32)
    group.add(step)
    const edge = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.022, 0.045)), materials.bronzeDark)
    edge.position.set(0, -i * 0.105 + 0.068, 2.38 + i * 0.32)
    group.add(edge)
  }
  // 台阶两侧矮栏
  for (const x of [-0.95, 0.95]) {
    const wall = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.26, 2.65)), materials.stoneDark)
    wall.position.set(x, -0.38, 3.05)
    wall.rotation.x = 0.06
    group.add(wall)
  }

  // 中央基座（浑天仪托座）
  const pedestalParts = [
    { rTop: 1.05, rBottom: 1.22, h: 0.22, y: 0.17 },
    { rTop: 0.84, rBottom: 0.98, h: 0.2, y: 0.38 },
    { rTop: 0.58, rBottom: 0.7, h: 0.62, y: 0.8 },
    { rTop: 0.78, rBottom: 0.6, h: 0.18, y: 1.22 },
  ]
  for (const part of pedestalParts) {
    const geo = track(new THREE.CylinderGeometry(part.rTop, part.rBottom, part.h, seg(24, 12), 1))
    const mesh = new THREE.Mesh(geo, materials.stone)
    mesh.position.y = part.y
    group.add(mesh)
  }
  for (const y of [0.28, 0.5, 0.9, 1.12, 1.32]) {
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.86 - Math.abs(y - 0.5) * 0.36, 0.035, seg(8, 5), seg(48, 24))), materials.gold)
    ring.rotation.x = Math.PI / 2
    ring.position.y = y
    group.add(ring)
  }
  // 基座竖向铜肋
  const ribCount = qualityTier === 'lite' ? 6 : 10
  for (let i = 0; i < ribCount; i += 1) {
    const angle = (i / ribCount) * Math.PI * 2
    const rib = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.56, 0.075)), materials.bronzeDark)
    rib.position.set(Math.cos(angle) * 0.61, 0.8, Math.sin(angle) * 0.61)
    rib.rotation.y = -angle
    group.add(rib)
  }
  // 顶部承托盘
  const dish = new THREE.Mesh(track(new THREE.CylinderGeometry(0.95, 0.72, 0.14, seg(32, 16), 1)), materials.bronzeDark)
  dish.position.y = 1.38
  group.add(dish)
  const dishRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.95, 0.038, seg(8, 5), seg(64, 28))), materials.gold)
  dishRim.rotation.x = Math.PI / 2
  dishRim.position.y = 1.44
  group.add(dishRim)

  // 托住浑天仪的两条弧形铜臂
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.58, 1.26, 0.02),
      new THREE.Vector3(side * 1.08, 1.48, 0.04),
      new THREE.Vector3(side * 1.58, 1.98, 0.04),
      new THREE.Vector3(side * 1.68, 2.62, 0.02),
    ])
    const tube = new THREE.Mesh(track(new THREE.TubeGeometry(curve, seg(36, 16), 0.052, seg(8, 4), false)), materials.bronze)
    group.add(tube)
    const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.095, seg(12, 8), seg(10, 6))), materials.gold)
    finial.position.set(side * 1.68, 2.62, 0.02)
    group.add(finial)
  }

  // 平台灯柱
  for (const [x, z] of [[-1.85, 1.25], [1.55, 1.45]] as const) {
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.05, 0.72, 8)), materials.bronzeDark)
    pole.position.set(x, 0.44, z)
    group.add(pole)
    const lamp = new THREE.Mesh(track(new THREE.SphereGeometry(0.075, seg(12, 8), seg(10, 6))), materials.lantern)
    lamp.position.set(x, 0.84, z)
    group.add(lamp)
    const lampGlow = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: lanternGlowTex, color: 0xff8d5a, transparent: true, opacity: 0.62, depthWrite: false, blending: THREE.AdditiveBlending })),
    )
    lampGlow.position.set(x, 0.85, z)
    lampGlow.scale.setScalar(0.62)
    group.add(lampGlow)
    pavilionLights.push(lampGlow)
    if (qualityTier !== 'lite') {
      const light = new THREE.PointLight(0xff8b4d, 3.2, 3.2, 2)
      light.position.set(x, 0.92, z)
      group.add(light)
    }
  }

  return group
}

function makePagodaRoof(radius: number, height: number) {
  // 攒尖顶：用 LatheGeometry 4 等分得到四角攒尖，并在檐口做上翘曲线
  const pts = [
    new THREE.Vector2(0.012, height),
    new THREE.Vector2(radius * 0.16, height * 0.8),
    new THREE.Vector2(radius * 0.36, height * 0.58),
    new THREE.Vector2(radius * 0.55, height * 0.38),
    new THREE.Vector2(radius * 0.74, height * 0.2),
    new THREE.Vector2(radius * 0.9, height * 0.07),
    new THREE.Vector2(radius * 1.03, height * 0.11),
    new THREE.Vector2(radius * 0.98, height * 0.015),
  ]
  return track(new THREE.LatheGeometry(pts, 4))
}

function buildPavilion(materials: ReturnType<typeof createMaterials>, lanternGlowTex: THREE.Texture, scale: number) {
  const pavilion = new THREE.Group()

  const base = new THREE.Mesh(track(new THREE.CylinderGeometry(1.0, 1.12, 0.26, seg(20, 12))), materials.stoneDark)
  base.position.y = 0.13
  pavilion.add(base)
  const baseTrim = new THREE.Mesh(track(new THREE.TorusGeometry(1.02, 0.03, seg(6, 4), seg(30, 16))), materials.bronzeDark)
  baseTrim.rotation.x = Math.PI / 2
  baseTrim.position.y = 0.27
  pavilion.add(baseTrim)

  // 四根立柱
  const colGeo = track(new THREE.CylinderGeometry(0.075, 0.09, 1.15, seg(10, 6)))
  for (const [x, z] of [[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]] as const) {
    const col = new THREE.Mesh(colGeo, materials.wood)
    col.position.set(x, 0.82, z)
    pavilion.add(col)
  }

  // 两重四角攒尖顶（檐口微翘）
  const lowerRoofGeo = makePagodaRoof(1.22, 0.46)
  const roofLower = new THREE.Mesh(lowerRoofGeo, materials.roof)
  roofLower.rotation.y = Math.PI / 4
  roofLower.position.y = 1.32
  pavilion.add(roofLower)
  for (let i = 0; i < 4; i += 1) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2
    const tip = new THREE.Mesh(track(new THREE.SphereGeometry(0.045, seg(8, 5), seg(6, 4))), materials.gold)
    tip.position.set(Math.cos(angle) * 1.2, 1.38, Math.sin(angle) * 1.2)
    pavilion.add(tip)
  }
  const roofTrim = new THREE.Mesh(track(new THREE.TorusGeometry(0.76, 0.026, 6, 4)), materials.bronzeDark)
  roofTrim.rotation.x = Math.PI / 2
  roofTrim.rotation.z = Math.PI / 4
  roofTrim.position.y = 1.88
  pavilion.add(roofTrim)
  const upperRoofGeo = makePagodaRoof(0.72, 0.44)
  const roofUpper = new THREE.Mesh(upperRoofGeo, materials.roof)
  roofUpper.rotation.y = Math.PI / 4
  roofUpper.position.y = 1.76
  pavilion.add(roofUpper)
  const spire = new THREE.Mesh(track(new THREE.SphereGeometry(0.08, seg(10, 6), seg(8, 5))), materials.gold)
  spire.position.y = 2.22
  pavilion.add(spire)
  const spireTip = new THREE.Mesh(track(new THREE.ConeGeometry(0.035, 0.22, 8)), materials.gold)
  spireTip.position.y = 2.38
  pavilion.add(spireTip)

  // 暖光窗棂：四面透出灯火
  const winMat = track(new THREE.MeshBasicMaterial({ color: 0xc45a24, transparent: true, opacity: 0.55, side: THREE.DoubleSide }))
  const winGeo = track(new THREE.PlaneGeometry(0.26, 0.32))
  for (const [x, z, ry] of [[0, 0.57, 0], [0, -0.57, Math.PI], [0.57, 0, Math.PI / 2], [-0.57, 0, -Math.PI / 2]] as const) {
    const win = new THREE.Mesh(winGeo, winMat)
    win.position.set(x, 0.78, z)
    win.rotation.y = ry
    pavilion.add(win)
  }
  const mullionMat = materials.wood
  const mullionV = track(new THREE.BoxGeometry(0.022, 0.34, 0.03))
  const mullionH = track(new THREE.BoxGeometry(0.26, 0.022, 0.03))
  for (const [x, z, ry] of [[0, 0.585, 0], [0.585, 0, Math.PI / 2]] as const) {
    const v = new THREE.Mesh(mullionV, mullionMat)
    v.position.set(x, 0.78, z)
    v.rotation.y = ry
    pavilion.add(v)
    const h = new THREE.Mesh(mullionH, mullionMat)
    h.position.set(x, 0.78, z)
    h.rotation.y = ry
    pavilion.add(h)
  }

  // 檐下灯火
  const lamp = new THREE.Mesh(track(new THREE.SphereGeometry(0.075, 12, 10)), materials.lantern)
  lamp.position.set(0, 1.06, 0)
  pavilion.add(lamp)
  const glowMat = track(
    new THREE.SpriteMaterial({ map: lanternGlowTex, color: 0xff8750, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
  )
  const glow = new THREE.Sprite(glowMat)
  glow.position.set(0, 1.06, 0)
  glow.scale.setScalar(1.25)
  pavilion.add(glow)
  pavilionLights.push(glow)

  // 檐角悬灯：由简化的单摆方程驱动，随微风轻摆，点击星盘时受到共振冲击
  const hangSpots: Array<[number, number]> = [[-0.86, 0.86], [0.86, 0.86]]
  for (const [hx, hz] of hangSpots) {
    const pivot = new THREE.Group()
    pivot.position.set(hx, 1.27, hz)
    const arm = new THREE.Group()
    const chain = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.008, 0.3, seg(5, 4))), materials.bronzeDark)
    chain.position.y = -0.15
    arm.add(chain)
    const lampBall = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, seg(10, 6), seg(8, 5))), materials.lantern)
    lampBall.position.y = -0.31
    arm.add(lampBall)
    const glowMat = track(
      new THREE.SpriteMaterial({ map: lanternGlowTex, color: 0xffa060, transparent: true, opacity: 0.62, depthWrite: false, blending: THREE.AdditiveBlending }),
    )
    const lampGlow = new THREE.Sprite(glowMat)
    lampGlow.position.y = -0.31
    lampGlow.scale.setScalar(0.62)
    arm.add(lampGlow)
    pivot.add(arm)
    pavilion.add(pivot)
    hangingLanterns.push({ arm, angle: hx > 0 ? 0.09 : -0.07, vel: 0, length: 0.31, phase: scale * 3.1 + hx * 2.3 + hz, glow: glowMat })
  }

  pavilion.scale.setScalar(scale)
  return pavilion
}

/** 青玉灵气带：绕浑天仪旋行的青碧光带，呼应概念图的灵光流转 */
function buildEnergyRibbons() {
  const group = new THREE.Group()
  ribbonWaves = []
  const defs: Array<{ pts: number[][]; radius: number; color: number; opacity: number }> = [
    {
      radius: 0.048,
      color: 0x45cdbf,
      opacity: 0.36,
      pts: [[-2.55, 0.5, -0.4], [-2.45, 1.15, 0.55], [-1.55, 1.35, 1.35], [0.0, 0.95, 1.55], [1.7, 0.85, 0.95], [2.45, 0.55, 0.0], [2.05, 0.15, -1.15], [0.4, -0.15, -1.8], [-1.35, 0.0, -1.35]],
    },
    {
      radius: 0.034,
      color: 0x6ee2d2,
      opacity: 0.32,
      pts: [[-2.15, 1.3, -0.95], [-1.0, 1.75, -1.15], [0.6, 1.5, -1.35], [1.85, 1.1, -0.75], [2.3, 0.75, 0.2], [1.45, 0.35, 1.15], [-0.3, 0.45, 1.45], [-1.85, 0.85, 0.75], [-2.3, 0.95, -0.2]],
    },
    {
      radius: 0.026,
      color: 0x8ceae0,
      opacity: 0.26,
      pts: [[-1.75, 1.75, 0.35], [-0.4, 2.05, 0.85], [1.15, 1.85, 0.75], [2.1, 1.45, 0.0], [1.8, 1.25, -0.95], [0.5, 1.2, -1.5], [-1.05, 1.4, -1.1], [-1.85, 1.55, -0.3]],
    },
  ]
  defs.forEach((def, i) => {
    const curve = new THREE.CatmullRomCurve3(def.pts.map((p) => new THREE.Vector3(p[0]!, p[1]!, p[2]!)), true, 'catmullrom', 0.5)
    const geo = track(new THREE.TubeGeometry(curve, seg(160, 64), def.radius, seg(6, 4), true))
    const mat = track(new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: def.opacity, depthWrite: false, blending: THREE.AdditiveBlending }))
    const mesh = new THREE.Mesh(geo, mat)
    group.add(mesh)
    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute
    const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute
    const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute
    ribbonWaves.push({
      mesh,
      base: new Float32Array(posAttr.array as Float32Array),
      normals: new Float32Array(normAttr.array as Float32Array),
      uvs: new Float32Array(uvAttr.array as Float32Array),
      phase: i * 1.7,
      speed: 1.05 + i * 0.26,
      amp: 0.052 - i * 0.012,
    })
    energyRibbonMats.push({ mat, base: def.opacity, phase: i * 1.9 })
    // 光带上的两点灵光（轻量档省略附加 Sprite，减少透明叠绘）
    if (qualityTier !== 'lite') {
      for (const t of [0.18 + i * 0.1, 0.66 + i * 0.07]) {
        const p = curve.getPointAt(t % 1)
        const glowTex = makeGlowTexture('rgba(160,244,230,0.85)', 'rgba(70,190,190,0.35)')
        const glow = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: glowTex, color: 0x8ef0e2, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })))
        glow.position.copy(p)
        glow.scale.setScalar(0.34)
        group.add(glow)
      }
    }
  })
  return group
}

function buildMountains() {
  const group = new THREE.Group()
  const layers = [
    { z: -28, base: -1.8, peak: 6.4, color: 0x0e2639, seed: 5, opacity: 0.5 },
    { z: -22, base: -2.4, peak: 5.4, color: 0x112b40, seed: 11, opacity: 0.85 },
    { z: -16, base: -2.6, peak: 4.1, color: 0x0c2032, seed: 23, opacity: 0.95 },
    { z: -11, base: -2.8, peak: 2.9, color: 0x071521, seed: 37, opacity: 1 },
  ]
  for (const layer of layers) {
    const rand = mulberry32(layer.seed)
    const phases = Array.from({ length: 5 }, () => rand() * Math.PI * 2)
    const shape = new THREE.Shape()
    const width = 44
    const steps = seg(88, 40)
    shape.moveTo(-width / 2, -4)
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps
      const x = -width / 2 + t * width
      const ridge =
        0.4 * Math.sin(t * 8.2 + phases[0]!) +
        0.25 * Math.sin(t * 18.5 + phases[1]!) +
        0.2 * Math.sin(t * 36 + phases[2]!) +
        0.12 * Math.sin(t * 71 + phases[3]!) +
        0.07 * Math.abs(Math.sin(t * 118 + phases[4]!)) +
        0.34 * Math.pow(Math.abs(Math.sin(t * 12.6 + phases[1]!)), 2.4)
      // 让中间偏右形成高峰，呼应观星台后方山势
      const peakCenter = layer.z < -24 ? 0.84 : 0.72
      const bell = Math.exp(-Math.pow((t - peakCenter) / 0.2, 2)) * 0.78
      const y = layer.base + (layer.peak * 0.55 + layer.peak * 0.45 * Math.max(0, ridge + 0.55)) * (0.55 + 0.45 * bell)
      shape.lineTo(x, y)
    }
    shape.lineTo(width / 2, -4)
    shape.closePath()
    const geo = track(new THREE.ShapeGeometry(shape))
    const pos = geo.getAttribute('position')
    const colors = new Float32Array(pos.count * 3)
    const baseColor = new THREE.Color(layer.color)
    const topColor = baseColor.clone().offsetHSL(0.015, 0.05, 0.065)
    const bottomColor = baseColor.clone().multiplyScalar(0.42)
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i)
      const t = Math.max(0, Math.min(1, (y - (layer.base - 1)) / (layer.peak + 1.5)))
      const c = bottomColor.clone().lerp(baseColor, Math.min(1, t * 1.8)).lerp(topColor, Math.max(0, t - 0.55) * 1.6)
      colors[i * 3] = c.r
      colors[i * 3 + 1] = c.g
      colors[i * 3 + 2] = c.b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const mat = track(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: layer.opacity < 1, opacity: layer.opacity, depthWrite: false }))
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.z = layer.z
    mesh.renderOrder = -5
    group.add(mesh)
  }
  return group
}

/** 仿真云海：山腰/台基周围多层水平流动云层（高清 cloud-sea 纹理首帧后替换） */
function buildCloudSea() {
  const group = new THREE.Group()
  cloudSeaLayers = []
  const baseTex = makeCloudTexture()
  const defs = [
    { y: -1.12, z: -11.5, w: 62, d: 22, o: qualityTier === 'lite' ? 0.18 : 0.34, color: 0x7fb5c7, speed: 0.18, phase: 0.2 },
    { y: -1.42, z: -7.4, w: 52, d: 17, o: qualityTier === 'lite' ? 0.14 : 0.25, color: 0x5b93ad, speed: -0.14, phase: 1.6 },
    { y: -0.92, z: -17, w: 76, d: 26, o: qualityTier === 'lite' ? 0.1 : 0.2, color: 0x8cc2d2, speed: 0.1, phase: 3.1 },
  ]
  for (const d of defs) {
    const geo = track(new THREE.PlaneGeometry(d.w, d.d))
    const mat = track(
      new THREE.MeshBasicMaterial({
        map: baseTex,
        color: d.color,
        transparent: true,
        opacity: d.o,
        depthWrite: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
      }),
    )
    const mesh = new THREE.Mesh(geo, mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, d.y, d.z)
    mesh.renderOrder = -4
    group.add(mesh)
    cloudSeaLayers.push({ mesh, mat, baseOpacity: d.o, baseX: 0, speed: d.speed, phase: d.phase })
  }
  return group
}

/** 远景孔明灯：缓慢升空的暖色天灯，增强夜景环境的生活气与纵深感 */
function buildSkyLanterns() {
  const group = new THREE.Group()
  skyLanterns = []
  const glowTex = makeGlowTexture('rgba(255,196,118,0.98)', 'rgba(255,116,52,0.28)')
  const count = qualityTier === 'lite' ? 4 : 8
  const rand = mulberry32(417)
  for (let i = 0; i < count; i += 1) {
    const mat = track(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffa763,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    const sprite = new THREE.Sprite(mat)
    const baseX = -8.5 + rand() * 18
    const baseY = 1.6 + rand() * 4.8
    const baseZ = -19 + rand() * 11
    const s = 0.42 + rand() * 0.5
    sprite.position.set(baseX, baseY, baseZ)
    sprite.scale.set(s * 0.72, s, 1)
    group.add(sprite)
    skyLanterns.push({ sprite, baseX, baseY, baseZ, phase: rand() * 6.28, speed: 0.055 + rand() * 0.045, sway: 0.45 + rand() * 0.45, baseOpacity: 0.45 + rand() * 0.35 })
  }
  return group
}

/** 山腰萤火/浮尘粒子：环绕观星台与林间缓慢游走 */
function buildEmbers() {
  const count = qualityTier === 'lite' ? 34 : 110
  const rand = mulberry32(733)
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < count; i += 1) {
    const x = -7.5 + rand() * 15
    const y = -0.4 + rand() * 6.6
    const z = -9 + rand() * 10.5
    positions[i * 3] = x
    positions[i * 3 + 1] = y
    positions[i * 3 + 2] = z
    seeds[i * 4] = x
    seeds[i * 4 + 1] = y
    seeds[i * 4 + 2] = z
    seeds[i * 4 + 3] = rand() * Math.PI * 2
  }
  const geo = track(new THREE.BufferGeometry())
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const tex = makeGlowTexture('rgba(255,220,158,0.95)', 'rgba(255,160,82,0.18)')
  const mat = track(
    new THREE.PointsMaterial({
      map: tex,
      color: 0xffc987,
      size: 0.115,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  )
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  emberField = { points, positions, seeds, count }
  return points
}

/** 檐角铜风铃：每串 3 节小铜铃，由 cannon-es 的 DistanceConstraint 链驱动（轻量档解析摆动） */
function buildWindChimes(materials: ReturnType<typeof createMaterials>, anchors: Array<{ pos: THREE.Vector3; phase: number }>) {
  const group = new THREE.Group()
  windChimeAnchors = []
  const links = qualityTier === 'lite' ? 2 : 3
  const linkLength = 0.235
  for (const def of anchors) {
    const meshes: THREE.Mesh[] = []
    for (let j = 0; j < links; j += 1) {
      const r = 0.044 - j * 0.007
      const bell = new THREE.Mesh(
        track(new THREE.CylinderGeometry(r * 0.62, r, 0.082 - j * 0.008, seg(10, 6), 1)),
        materials.gold,
      )
      bell.position.set(def.pos.x, def.pos.y - linkLength * (j + 1), def.pos.z)
      group.add(bell)
      meshes.push(bell)
    }
    windChimeAnchors.push({
      anchor: { x: def.pos.x, y: def.pos.y, z: def.pos.z },
      meshes,
      phase: def.phase,
      linkLength,
    })
  }
  return group
}

function buildStars(starTex: THREE.Texture) {
  const count = qualityTier === 'lite' ? 420 : lowPower ? 900 : isUltraActive() ? 3600 : 2400
  const rand = mulberry32(99)
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const palette = [new THREE.Color('#fff6df'), new THREE.Color('#ffe6ae'), new THREE.Color('#d8b36b'), new THREE.Color('#8fe0cf'), new THREE.Color('#f08a6d'), new THREE.Color('#cfe4ff')]
  for (let i = 0; i < count; i += 1) {
    const theta = rand() * Math.PI * 2
    const phi = Math.acos(0.15 + rand() * 0.85)
    const radius = 24 + rand() * 18
    positions[i * 3] = Math.sin(phi) * Math.cos(theta) * radius
    positions[i * 3 + 1] = Math.cos(phi) * radius * 0.9 + 3
    positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius - 8
    const color = palette[Math.floor(rand() * palette.length)]!
    colors[i * 3] = color.r
    colors[i * 3 + 1] = color.g
    colors[i * 3 + 2] = color.b
  }
  const geo = track(new THREE.BufferGeometry())
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const mat = track(
    new THREE.PointsMaterial({
      size: qualityTier === 'lite' ? 0.27 : lowPower ? 0.24 : 0.21,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  )
  const points = new THREE.Points(geo, mat)
  return points
}

function buildBrightStars(starTex: THREE.Texture) {
  const count = qualityTier === 'lite' ? 10 : lowPower ? 16 : isUltraActive() ? 46 : 34
  const rand = mulberry32(733)
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const palette = [new THREE.Color('#fff2d4'), new THREE.Color('#ffdca0'), new THREE.Color('#f3b07a'), new THREE.Color('#bfe6ff')]
  for (let i = 0; i < count; i += 1) {
    const theta = -0.35 + rand() * Math.PI * 1.25
    const radius = 20 + rand() * 11
    positions[i * 3] = Math.cos(theta) * radius * (0.55 + rand() * 0.45)
    positions[i * 3 + 1] = 2.6 + rand() * 8.4
    positions[i * 3 + 2] = -Math.abs(Math.sin(theta)) * radius - 5
    const color = palette[Math.floor(rand() * palette.length)]!
    colors[i * 3] = color.r
    colors[i * 3 + 1] = color.g
    colors[i * 3 + 2] = color.b
  }
  const geo = track(new THREE.BufferGeometry())
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const mat = track(
    new THREE.PointsMaterial({
      size: qualityTier === 'lite' ? 0.58 : lowPower ? 0.55 : 0.48,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  )
  return new THREE.Points(geo, mat)
}

function buildConstellations() {
  if (qualityTier === 'lite') return new THREE.Group()
  const rand = mulberry32(521)
  const group = new THREE.Group()
  const mat = track(
    new THREE.LineBasicMaterial({ color: 0xd8b36b, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }),
  )
  for (let cluster = 0; cluster < 4; cluster += 1) {
    const cx = -12 + rand() * 24
    const cy = 5 + rand() * 6
    const cz = -26 - rand() * 5
    let px = cx
    let py = cy
    const points: number[] = []
    for (let i = 0; i < 5; i += 1) {
      const nx = px + (rand() - 0.5) * 3.6
      const ny = py + (rand() - 0.5) * 2.6
      if (i > 0) points.push(px, py, cz, nx, ny, cz)
      px = nx
      py = ny
    }
    const geo = track(new THREE.BufferGeometry())
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    const lines = new THREE.LineSegments(geo, mat)
    group.add(lines)
  }
  return group
}

function buildOrbitDust(starTex: THREE.Texture) {
  const count = qualityTier === 'lite' ? 32 : lowPower ? 68 : isUltraActive() ? 230 : 165
  const rand = mulberry32(311)
  const positions = new Float32Array(count * 3)
  const velocities = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const palette = [new THREE.Color('#ffe6ae'), new THREE.Color('#f08a6d'), new THREE.Color('#d8b36b'), new THREE.Color('#8fe0cf')]
  const orbitalMu = 0.58
  for (let i = 0; i < count; i += 1) {
    const angle = rand() * Math.PI * 2
    const radius = 1.38 + rand() * 1.18
    const height = (rand() - 0.5) * 1.5
    const r = Math.sqrt(radius * radius + height * height)
    const speed = Math.sqrt(orbitalMu / Math.max(0.8, r)) * (0.86 + rand() * 0.22)
    positions[i * 3] = Math.cos(angle) * radius
    positions[i * 3 + 1] = height
    positions[i * 3 + 2] = Math.sin(angle) * radius
    // 近圆轨道初速度：切向为主，加一点径向和垂直扰动，随后由中心引力逐步积分
    velocities[i * 3] = -Math.sin(angle) * speed + (rand() - 0.5) * 0.04
    velocities[i * 3 + 1] = (rand() - 0.5) * 0.07
    velocities[i * 3 + 2] = Math.cos(angle) * speed + (rand() - 0.5) * 0.04
    const color = palette[Math.floor(rand() * palette.length)]!
    colors[i * 3] = color.r
    colors[i * 3 + 1] = color.g
    colors[i * 3 + 2] = color.b
  }
  const geo = track(new THREE.BufferGeometry())
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const mat = track(
    new THREE.PointsMaterial({
      size: qualityTier === 'lite' ? 0.14 : lowPower ? 0.125 : 0.095,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  )
  const points = new THREE.Points(geo, mat)
  orbitMotes = { points, positions, velocities, count }
  return points
}

/** 星云穹顶：先透明，高清贴图就绪后渐显并极慢旋转 */
function buildNebulaDome() {
  const geo = track(new THREE.SphereGeometry(45.2, seg(64, 32), seg(32, 16)))
  nebulaMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    }),
  )
  const mesh = new THREE.Mesh(geo, nebulaMat)
  mesh.renderOrder = -9
  return mesh
}

/** 轻量档专用低分辨率星云天穹：不加载 2048×1024 高清全景，也不生成 PMREM 环境反射 */
function makeLiteNebulaTexture() {
  return canvasTexture(512, 256, (ctx) => {
    const base = ctx.createLinearGradient(0, 0, 512, 256)
    base.addColorStop(0, '#040819')
    base.addColorStop(0.5, '#0c1e3a')
    base.addColorStop(1, '#14354a')
    ctx.fillStyle = base
    ctx.fillRect(0, 0, 512, 256)
    const blobs: Array<[string, number, number, number, number]> = [
      ['rgba(70,96,196,0.44)', 300, 88, 160, 68],
      ['rgba(44,150,150,0.30)', 140, 152, 150, 62],
      ['rgba(190,96,56,0.22)', 402, 182, 132, 54],
      ['rgba(110,84,176,0.30)', 210, 58, 124, 50],
    ]
    for (const [color, cx, cy, rx, ry] of blobs) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(1, ry / rx)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
      g.addColorStop(0, color)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(0, 0, rx, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  })
}

/** 偶发流星：两条顶点的加色线段，沿背景斜划而过 */
function buildMeteors() {
  const group = new THREE.Group()
  meteors = []
  const count = qualityTier === 'lite' ? 1 : lowPower ? 2 : isUltraActive() ? 4 : 3
  const nowSec = performance.now() * 0.001
  for (let i = 0; i < count; i += 1) {
    const geo = track(new THREE.BufferGeometry())
    const positions = new Float32Array(6)
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const mat = track(
      new THREE.LineBasicMaterial({ color: 0xffe3b0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    )
    const line = new THREE.Line(geo, mat)
    line.frustumCulled = false
    line.visible = false
    group.add(line)
    meteors.push({
      line,
      mat,
      positions,
      active: false,
      t: 0,
      dur: 1,
      start: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      speed: 18,
      next: nowSec + 2.4 + i * 3.6 + Math.random() * 2,
    })
  }
  return group
}

function updateMeteors(dt: number, nowSec: number) {
  for (const meteor of meteors) {
    if (!meteor.active) {
      if (nowSec > meteor.next) {
        meteor.active = true
        meteor.t = 0
        meteor.dur = 0.85 + Math.random() * 0.45
        meteor.start.set(8 + Math.random() * 8, 5.2 + Math.random() * 3.6, -16 - Math.random() * 7)
        meteor.dir.set(-0.72 - Math.random() * 0.26, -0.34 - Math.random() * 0.14, 0.1 + Math.random() * 0.1).normalize()
        meteor.speed = 17 + Math.random() * 9
        meteor.line.visible = true
        meteor.next = nowSec + 6.5 + Math.random() * 8
      }
      continue
    }
    meteor.t += dt
    const progress = meteor.t / meteor.dur
    if (progress >= 1) {
      meteor.active = false
      meteor.line.visible = false
      meteor.mat.opacity = 0
      continue
    }
    const travel = meteor.speed * meteor.t
    const headX = meteor.start.x + meteor.dir.x * travel
    const headY = meteor.start.y + meteor.dir.y * travel
    const headZ = meteor.start.z + meteor.dir.z * travel
    const tailLen = 1.15 + progress * 0.9
    meteor.positions[0] = headX - meteor.dir.x * tailLen
    meteor.positions[1] = headY - meteor.dir.y * tailLen
    meteor.positions[2] = headZ - meteor.dir.z * tailLen
    meteor.positions[3] = headX
    meteor.positions[4] = headY
    meteor.positions[5] = headZ
    meteor.line.geometry.attributes.position!.needsUpdate = true
    meteor.mat.opacity = Math.sin(progress * Math.PI) * 0.7
  }
}

function buildSky() {
  const geo = track(new THREE.SphereGeometry(46, seg(32, 16), seg(20, 10)))
  const mat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#030615') },
        midColor: { value: new THREE.Color('#0c1f3b') },
        bottomColor: { value: new THREE.Color('#14354a') },
        glowColor: { value: new THREE.Color('#6a3020') },
        glowDir: { value: new THREE.Vector3(0.45, 0.25, 0.85).normalize() },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        uniform vec3 glowColor;
        uniform vec3 glowDir;
        uniform float uTime;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(bottomColor, midColor, smoothstep(0.25, 0.52, h));
          col = mix(col, topColor, smoothstep(0.52, 0.92, h));
          float glow = pow(max(0.0, dot(normalize(vDir), normalize(vec3(-0.25, 0.18, 0.55)))), 3.0);
          col += glowColor * glow * 0.42;
          float horizon = pow(1.0 - abs(vDir.y), 6.0);
          col += vec3(0.08, 0.25, 0.28) * horizon * 0.28;
          float milky = pow(max(0.0, dot(normalize(vDir), normalize(vec3(0.5, 0.34, -0.78)))), 7.0);
          col += vec3(0.1, 0.15, 0.26) * milky * (0.24 + 0.05 * sin(uTime * 0.22));
          // 仿真大气：缓慢流动的极光/高层云带
          float auroraBand = sin(vDir.x * 5.5 + vDir.y * 8.5 + uTime * 0.11) * 0.5 + 0.5;
          float auroraDir = pow(max(0.0, dot(normalize(vDir), normalize(vec3(0.16, 0.42, -0.7)))), 3.6);
          col += vec3(0.045, 0.21, 0.19) * auroraDir * auroraBand * 0.36;
          float wisp = sin(vDir.x * 12.0 - uTime * 0.07 + vDir.y * 6.0) * 0.5 + 0.5;
          col += vec3(0.05, 0.09, 0.16) * wisp * smoothstep(0.1, 0.7, vDir.y) * 0.12;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  )
  const skyMesh = new THREE.Mesh(geo, mat)
  skyMesh.renderOrder = -10
  skyMatRef = mat
  return skyMesh
}

function buildEclipseOrb(materials: ReturnType<typeof createMaterials>) {
  const group = new THREE.Group()

  const glowTex = makeGlowTexture('rgba(255,168,100,0.95)', 'rgba(196,58,32,0.5)')
  const glow = new THREE.Sprite(
    track(new THREE.SpriteMaterial({ map: glowTex, color: 0xff5a32, transparent: true, opacity: 0.56, depthWrite: false, blending: THREE.AdditiveBlending })),
  )
  glow.scale.set(3.8, 3.8, 1)
  glow.position.z = -0.35
  group.add(glow)
  eclipseGlow = glow

  // 远层朱砂辉光
  const outerGlow = new THREE.Sprite(
    track(new THREE.SpriteMaterial({ map: glowTex, color: 0xe63a1c, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending })),
  )
  outerGlow.scale.set(5.0, 5.0, 1)
  outerGlow.position.z = -0.7
  group.add(outerGlow)

  // 日冕射线两层，反向缓转
  const coronaTex = makeCoronaTexture()
  const coronaDefs = [
    { scale: 4.7, opacity: 0.32, z: -0.3, speed: 0.035, color: 0xff8a52 },
    { scale: 3.4, opacity: 0.2, z: -0.22, speed: -0.05, color: 0xff522e },
  ]
  for (const def of coronaDefs) {
    const mat = track(new THREE.SpriteMaterial({ map: coronaTex, color: def.color, transparent: true, opacity: def.opacity, depthWrite: false, blending: THREE.AdditiveBlending }))
    const corona = new THREE.Sprite(mat)
    corona.scale.set(def.scale, def.scale, 1)
    corona.position.z = def.z
    group.add(corona)
    eclipseCorona.push(corona)
    spinCoronaSpeeds.push(def.speed)
  }

  const coreGeo = track(new THREE.SphereGeometry(0.56, seg(48, 24), seg(36, 16)))
  eclipseMat = track(
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vPos;
        float noise(vec3 p) {
          return sin(p.x * 3.2 + uTime * 0.7) * sin(p.y * 4.1 - uTime * 0.5) * sin(p.z * 3.6 + uTime * 0.6);
        }
        void main() {
          float n = noise(normalize(vPos) * 2.0) * 0.5 + 0.5;
          vec3 deep = vec3(0.22, 0.02, 0.03);
          vec3 mid = vec3(0.84, 0.22, 0.08);
          vec3 bright = vec3(1.0, 0.74, 0.44);
          vec3 col = mix(deep, mid, smoothstep(0.25, 0.72, n));
          col = mix(col, bright, smoothstep(0.68, 0.98, n) * 0.65);
          float rim = pow(1.0 - max(dot(normalize(vNormal), vec3(0.0, 0.0, 1.0)), 0.0), 2.2);
          col += vec3(1.0, 0.42, 0.2) * rim * 0.95;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  )
  eclipseOrb = new THREE.Mesh(coreGeo, eclipseMat)
  group.add(eclipseOrb)

  // 太极图圆盘正对镜头
  const yinYangTex = makeYinYangTexture()
  const yinYangMat = track(new THREE.MeshBasicMaterial({ map: yinYangTex, transparent: true, depthWrite: false, toneMapped: false }))
  const yinYang = new THREE.Mesh(track(new THREE.CircleGeometry(0.335, seg(64, 32))), yinYangMat)
  yinYang.position.z = 0.545
  group.add(yinYang)

  // 内层小铜环
  const innerRing = buildRing(0.78, 0.075, [1.28, 0.2, 0.35], -0.1, null, seg(24, 12), materials)
  group.add(innerRing)

  // 点击共振时的两道脉冲环（初始隐藏，由 triggerPulse 唤醒）
  pulseRings = []
  for (let i = 0; i < 2; i += 1) {
    const ringGeo = track(new THREE.TorusGeometry(1.06 + i * 0.16, 0.011, seg(6, 4), seg(96, 40)))
    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xf3c87d : 0x6fe8d8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    const ringMesh = new THREE.Mesh(ringGeo, ringMat)
    ringMesh.position.z = 0.25
    ringMesh.visible = false
    ringMesh.renderOrder = 8
    group.add(ringMesh)
    pulseRings.push({ mesh: ringMesh, mat: ringMat })
  }

  const light = new THREE.PointLight(0xff6b3d, 12, 6, 2)
  light.position.z = 0.2
  group.add(light)
  eclipseLight = light

  group.scale.setScalar(1.1)
  return group
}


/* ── 真实渲染增强：阴影 / HDR Bloom / 物理引擎（按三档画质启停） ───────── */

function disposeComposer() {
  try {
    composer?.dispose()
  } catch {
    /* ignore */
  }
  composer = null
  bloomPass = null
}

/** 超清档：HDR 选择性 Bloom（高阈值只提亮日食、灯火与金饰高光，不把整屏洗白） */
function setupComposer(width: number, height: number) {
  if (qualityTier !== 'ultra' || !renderer || !scene || !camera) return
  disposeComposer()
  try {
    const instance = new EffectComposer(renderer)
    instance.setPixelRatio(renderer.getPixelRatio())
    instance.setSize(width, height)
    instance.addPass(new RenderPass(scene, camera))
    const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.14, 0.42, 1.15)
    instance.addPass(bloom)
    instance.addPass(new OutputPass())
    composer = instance
    bloomPass = bloom
  } catch {
    composer = null
    bloomPass = null
  }
}

function renderSceneNow() {
  if (!renderer || !scene || !camera) return
  if (composer && isUltraActive() && !runtimeLite) {
    // 线性 HDR 管线用较低曝光配合 OutputPass（与直渲染的逐材质 ACES 观感对齐，避免过曝泛白）
    renderer.toneMappingExposure = 0.38
    composer.render()
  } else {
    renderer.toneMappingExposure = 1.12
    renderer.render(scene, camera)
  }
}

/** 高画质与超清档：开启实时软阴影；轻量档与运行期降档关闭 */
function configureShadows(
  platform: THREE.Object3D,
  pavRight: THREE.Object3D,
  pavLeft: THREE.Object3D,
  ground: THREE.Mesh,
) {
  const enabled = qualityTier !== 'lite'
  if (renderer) {
    renderer.shadowMap.enabled = enabled
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
  }
  if (!keyLightRef) return
  keyLightRef.castShadow = enabled
  if (!enabled) return
  const size = qualityTier === 'ultra' ? 2048 : 1024
  keyLightRef.shadow.mapSize.set(size, size)
  const cam = keyLightRef.shadow.camera
  cam.left = -6
  cam.right = 6
  cam.top = 7.5
  cam.bottom = -3
  cam.near = 0.5
  cam.far = 24
  cam.updateProjectionMatrix()
  keyLightRef.shadow.bias = -0.0006
  keyLightRef.shadow.normalBias = 0.025
  const mark = (root: THREE.Object3D) => {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      const mat = mesh.material as THREE.MeshStandardMaterial | undefined
      if (mat && mat.isMeshStandardMaterial) {
        mesh.castShadow = true
        mesh.receiveShadow = true
      }
    })
  }
  if (armillary) mark(armillary)
  mark(platform)
  mark(pavRight)
  mark(pavLeft)
  ground.receiveShadow = true
}

/** 引入 cannon-es 物理世界：悬灯为真实单摆刚体约束，浑天仪为带角惯量的飞轮刚体 */
function setupPhysics() {
  physicsEnabled = qualityTier !== 'lite'
  if (!physicsEnabled || !scene) return
  try {
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.4, 0) })
    world.broadphase = new CANNON.SAPBroadphase(world)
    world.allowSleep = false
    physicsWorld = world
    scene.updateMatrixWorld(true)
    const pos = new THREE.Vector3()
    const scl = new THREE.Vector3()
    lanternPhysics = []
    for (const lantern of hangingLanterns) {
      lantern.arm.getWorldPosition(pos)
      lantern.arm.getWorldScale(scl)
      const worldLength = Math.max(0.14, lantern.length * Math.abs(scl.y))
      const anchor = new CANNON.Body({ mass: 0 })
      anchor.position.set(pos.x, pos.y, pos.z)
      world.addBody(anchor)
      const body = new CANNON.Body({
        mass: 0.46,
        shape: new CANNON.Sphere(0.072),
        position: new CANNON.Vec3(pos.x + lantern.angle * worldLength, pos.y - worldLength, pos.z),
        linearDamping: 0.05,
        angularDamping: 0.24,
      })
      body.fixedRotation = true
      body.updateMassProperties()
      world.addBody(body)
      const constraint = new CANNON.PointToPointConstraint(
        anchor,
        new CANNON.Vec3(0, 0, 0),
        body,
        new CANNON.Vec3(0, worldLength, 0),
      )
      world.addConstraint(constraint)
      lanternPhysics.push({ lantern, body, anchor: { x: pos.x, y: pos.y, z: pos.z }, length: worldLength })
    }
    flywheelBody = new CANNON.Body({
      mass: 1.4,
      shape: new CANNON.Sphere(0.3),
      position: new CANNON.Vec3(0, 3.4, 0),
      linearDamping: 0.9,
      angularDamping: 0.46,
    })
    world.addBody(flywheelBody)
    // 檐角铜风铃：静态锚点 + 3 节小铃刚体用 DistanceConstraint 串成真实链条
    chimePhysics = []
    for (const item of windChimeAnchors) {
      const anchorBody = new CANNON.Body({ mass: 0 })
      anchorBody.position.set(item.anchor.x, item.anchor.y, item.anchor.z)
      world.addBody(anchorBody)
      let prev: CANNON.Body = anchorBody
      const bodies: CANNON.Body[] = []
      for (let j = 0; j < item.meshes.length; j += 1) {
        const body = new CANNON.Body({
          mass: 0.12 - j * 0.02,
          shape: new CANNON.Sphere(0.036),
          position: new CANNON.Vec3(item.anchor.x, item.anchor.y - item.linkLength * (j + 1), item.anchor.z),
          linearDamping: 0.12,
          angularDamping: 0.4,
        })
        body.fixedRotation = true
        body.collisionFilterMask = 0
        body.updateMassProperties()
        world.addBody(body)
        world.addConstraint(new CANNON.DistanceConstraint(prev, body, item.linkLength, 1e6))
        bodies.push(body)
        prev = body
      }
      chimePhysics.push({ item, bodies })
    }
  } catch (error) {
    console.warn('[Augur] 物理引擎初始化失败，回退简化单摆', error)
    physicsEnabled = false
    physicsWorld = null
    lanternPhysics = []
    flywheelBody = null
    chimePhysics = []
  }
}

function disablePhysics() {
  physicsEnabled = false
  physicsWorld = null
  lanternPhysics = []
  flywheelBody = null
  chimePhysics = []
}

/** 施加浑天仪角冲量：超清/高画质走飞轮刚体角动量，轻量档退回阻尼增益 */
function addSpinImpulse(amount: number) {
  if (physicsEnabled && flywheelBody) {
    flywheelBody.angularVelocity.y = Math.max(-24, Math.min(24, flywheelBody.angularVelocity.y + amount * 6.4))
    spinBoost = Math.max(-1.2, Math.min(1.5, flywheelBody.angularVelocity.y * 0.062))
  } else {
    spinBoost = Math.max(-1.1, Math.min(1.1, spinBoost + amount))
  }
}

function stepPhysics(dt: number, t: number, pulseEnergy: number) {
  if (!physicsWorld || !physicsEnabled) return
  for (const item of lanternPhysics) {
    const windX =
      (Math.sin(t * 0.65 + item.lantern.phase) * 0.5 + Math.sin(t * 1.1 + item.lantern.phase * 2.3) * 0.18 + pulseEnergy * 1.25) * 0.8
    const windZ = Math.cos(t * 0.48 + item.lantern.phase * 1.4) * 0.22
    item.body.applyForce(new CANNON.Vec3(windX, 0, windZ), item.body.position)
  }
  for (const chime of chimePhysics) {
    for (let j = 0; j < chime.bodies.length; j += 1) {
      const body = chime.bodies[j]!
      const windX =
        Math.sin(t * 1.35 + chime.item.phase + j * 0.55) * 0.085 +
        Math.sin(t * 2.3 + chime.item.phase * 1.7 + j) * 0.032 +
        pulseEnergy * 0.24
      const windZ = Math.cos(t * 0.92 + chime.item.phase + j * 0.4) * 0.05
      body.applyForce(new CANNON.Vec3(windX, 0, windZ), body.position)
    }
  }
  physicsWorld.step(1 / 60, dt, 3)
  for (const item of lanternPhysics) {
    const dx = item.body.position.x - item.anchor.x
    const dz = item.body.position.z - item.anchor.z
    const dy = Math.max(0.05, item.anchor.y - item.body.position.y)
    const angleZ = Math.max(-0.62, Math.min(0.62, Math.atan2(dx, dy)))
    const angleX = Math.max(-0.46, Math.min(0.46, Math.atan2(-dz, dy)))
    item.lantern.arm.rotation.z = angleZ
    item.lantern.arm.rotation.x = angleX
    item.lantern.angle = angleZ
    item.lantern.vel = 0
    if (item.lantern.glow) item.lantern.glow.opacity = 0.48 + Math.sin(t * 2.1 + item.lantern.phase) * 0.12 + pulseEnergy * 0.12
  }
  if (flywheelBody) {
    flywheelBody.angularVelocity.y = Math.max(-24, Math.min(24, flywheelBody.angularVelocity.y))
    spinBoost = Math.max(-1.2, Math.min(1.5, flywheelBody.angularVelocity.y * 0.062))
  }
  // 把刚体链位置同步回铜铃网格，并按相对锚点的偏移给一点铃身倾斜
  for (const chime of chimePhysics) {
    for (let j = 0; j < chime.bodies.length; j += 1) {
      const body = chime.bodies[j]!
      const mesh = chime.item.meshes[j]
      if (!mesh) continue
      const p = body.position
      mesh.position.set(p.x, p.y, p.z)
      mesh.rotation.z = Math.max(-0.55, Math.min(0.55, (p.x - chime.item.anchor.x) * 1.9))
      mesh.rotation.x = Math.max(-0.45, Math.min(0.45, -(p.z - chime.item.anchor.z) * 1.9))
    }
  }
}

/** 轻量档/物理关闭时：铜铃解析风摆，保持画面仍有物理感 */
function swayWindChimes(t: number, pulseEnergy: number) {
  if (physicsEnabled && physicsWorld) return
  for (const item of windChimeAnchors) {
    for (let j = 0; j < item.meshes.length; j += 1) {
      const mesh = item.meshes[j]!
      const depth = item.linkLength * (j + 1)
      const a = 0.055 + 0.032 * j + pulseEnergy * 0.16
      const sx = Math.sin(t * 1.25 + item.phase + j * 0.55) * a
      const sz = Math.cos(t * 0.86 + item.phase * 1.3 + j * 0.4) * a * 0.55
      mesh.position.set(item.anchor.x + sx * depth * 3.2, item.anchor.y - depth, item.anchor.z + sz * depth * 3.2)
      mesh.rotation.z = sx * 2.6
      mesh.rotation.x = -sz * 1.8
    }
  }
}

function setupScene(host: HTMLElement) {
  // 先按设备能力选初始画质档：低端手机/省流模式直接走轻量 WebGL 档，高配设备走完整档再由帧率探针决定是否降档
  const profile = readHeroDeviceProfile()
  qualityTier = resolveHeroQualityTier(profile)
  runtimeLite = false
  qualityReduced = false
  host.dataset.quality = qualityTier
  host.dataset.qualityReason = 'device'
  host.classList.toggle('is-lite', qualityTier === 'lite')
  host.classList.toggle('is-ultra', qualityTier === 'ultra')

  scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0x081522, 0.014)

  const width = host.clientWidth || window.innerWidth
  const height = host.clientHeight || 800
  isNarrow = width < 900
  lowPower = qualityTier === 'lite' || isNarrow || window.devicePixelRatio < 1 || window.innerWidth < 1200

  camera = new THREE.PerspectiveCamera(isNarrow ? 44 : 35, width / height, 0.1, 90)

  renderer = new THREE.WebGLRenderer({
    antialias: qualityTier !== 'lite' && !lowPower,
    alpha: false,
    powerPreference: qualityTier === 'lite' ? 'default' : 'high-performance',
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap()))
  renderer.setSize(width, height, false)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.shadowMap.enabled = qualityTier !== 'lite'
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.domElement.className = 'hero-cosmos3d__canvas'
  host.appendChild(renderer.domElement)

  const materials = createMaterials()
  sceneMaterials = materials
  hangingLanterns = []
  pulseRings = []
  meteors = []

  // 天空、星云、远山
  scene.add(buildSky())
  nebulaDome = buildNebulaDome()
  scene.add(nebulaDome)
  if (qualityTier === 'lite' && nebulaMat) {
    // 轻量档用半分辨率程序化星云代替高清全景与 PMREM，保留夜色层次而不加载大图
    nebulaMat.map = makeLiteNebulaTexture()
    nebulaMat.opacity = 0.58
    nebulaMat.needsUpdate = true
  }
  const starTex = makeStarTexture()
  starField = buildStars(starTex)
  scene.add(starField)
  scene.add(buildBrightStars(starTex))
  constellationGroup = buildConstellations()
  scene.add(constellationGroup)
  scene.add(buildMeteors())

  // 右上角旋涡星系
  const galaxyTex = makeGalaxyTexture()
  const galaxyMat = track(new THREE.SpriteMaterial({ map: galaxyTex, color: 0xc2d2f4, transparent: true, opacity: 0.68, depthWrite: false, blending: THREE.AdditiveBlending, rotation: -0.3 }))
  galaxySprite = new THREE.Sprite(galaxyMat)
  galaxySprite.position.set(9.2, 6.8, -24)
  galaxySprite.scale.set(7.4, 7.4, 1)
  scene.add(galaxySprite)

  const nebulaDefs = [
    { color: 'rgba(54,78,170,0.55)', x: 4.2, y: 4.6, z: -15, scale: 17, opacity: 0.68 },
    { color: 'rgba(34,130,128,0.5)', x: -5, y: 3.4, z: -17, scale: 14, opacity: 0.5 },
    { color: 'rgba(168,80,44,0.5)', x: 3.8, y: 2.2, z: -12, scale: 11, opacity: 0.46 },
    { color: 'rgba(96,74,160,0.32)', x: 7.6, y: 5.4, z: -19, scale: 16, opacity: 0.36 },
    { color: 'rgba(58,120,150,0.3)', x: -7.2, y: 5.8, z: -20, scale: 15, opacity: 0.32 },
    { color: 'rgba(46,88,164,0.34)', x: 5.6, y: 5.8, z: -18, scale: 19, opacity: 0.5 },
    { color: 'rgba(156,74,52,0.3)', x: 8.2, y: 3.0, z: -15, scale: 11, opacity: 0.34 },
  ]
  for (const n of nebulaDefs) {
    const tex = makeGlowTexture(n.color, n.color.replace(/0\.\d+\)$/, '0.18)'))
    const sprite = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: n.opacity, depthWrite: false, blending: THREE.AdditiveBlending })),
    )
    sprite.position.set(n.x, n.y, n.z)
    sprite.scale.set(n.scale, n.scale * 0.62, 1)
    scene.add(sprite)
  }

  scene.add(buildMountains())
  scene.add(buildCloudSea())
  scene.add(buildSkyLanterns())
  scene.add(buildEmbers())

  // 山腰流动云海
  const cloudTex = makeCloudTexture()
  const cloudDefs = [
    { x: -4.6, y: 1.3, z: -14.5, sx: 12, sy: 2.2, o: 0.22, phase: 0.2 },
    { x: 3.2, y: 1.5, z: -13.2, sx: 14, sy: 2.5, o: 0.24, phase: 1.7 },
    { x: 0.4, y: 0.5, z: -10.2, sx: 10, sy: 1.8, o: 0.16, phase: 3.1 },
    { x: -1.6, y: 2.2, z: -17.5, sx: 16, sy: 2.8, o: 0.18, phase: 4.4 },
    { x: 5.6, y: 0.6, z: -8.8, sx: 9, sy: 1.6, o: 0.16, phase: 5.2 },
  ]
  for (const c of cloudDefs) {
    const sprite = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: cloudTex, color: 0x6f9fb4, transparent: true, opacity: c.o, depthWrite: false, blending: THREE.AdditiveBlending })),
    )
    sprite.position.set(c.x, c.y, c.z)
    sprite.scale.set(c.sx, c.sy, 1)
    scene.add(sprite)
    cloudSprites.push(sprite)
  }

  // 雾气
  const mistTex = makeGlowTexture('rgba(96,168,178,0.24)', 'rgba(56,120,140,0.12)')
  const mistDefs = [
    { x: -3.4, y: 0.4, z: -4.4, s: 9, o: 0.46 },
    { x: 3.8, y: 0.6, z: -5.2, s: 10, o: 0.4 },
    { x: 0.2, y: -0.6, z: -1.6, s: 9.5, o: 0.22 },
    { x: 1.5, y: 0.2, z: -7.5, s: 12, o: 0.34 },
  ]
  for (const m of mistDefs) {
    const sprite = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: m.o, depthWrite: false, blending: THREE.AdditiveBlending })),
    )
    sprite.position.set(m.x, m.y, m.z)
    sprite.scale.set(m.s, 1.8, 1)
    scene.add(sprite)
    mistSprites.push(sprite)
  }

  // 地面与平台
  const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(60, 60)), materials.rock)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -1.25
  scene.add(ground)

  const lanternTex = makeGlowTexture('rgba(255,196,130,0.95)', 'rgba(255,110,60,0.5)')
  const platform = buildPlatform(materials, lanternTex)
  scene.add(platform)

  // 两侧楼阁
  const pavRight = buildPavilion(materials, lanternTex, 0.62)
  pavRight.position.set(1.95, 0.08, 0.45)
  scene.add(pavRight)
  const pavLeft = buildPavilion(materials, lanternTex, 0.45)
  pavLeft.position.set(-3.1, -0.58, -2.4)
  scene.add(pavLeft)

  // 檐角铜风铃：锚点直接取双阁檐角世界坐标（跟随楼阁缩放与位移）
  scene.updateMatrixWorld(true)
  const chimeAnchors = [
    { pos: pavRight.localToWorld(new THREE.Vector3(-0.86, 1.27, 0.86)), phase: 0.4 },
    { pos: pavRight.localToWorld(new THREE.Vector3(0.86, 1.27, 0.86)), phase: 2.3 },
    { pos: pavLeft.localToWorld(new THREE.Vector3(-0.86, 1.27, 0.86)), phase: 3.7 },
  ]
  scene.add(buildWindChimes(materials, chimeAnchors))

  // 浑天仪
  armillary = new THREE.Group()
  armillary.position.set(0, 2.72, 0)
  armillary.scale.setScalar(0.86)
  scene.add(armillary)

  const glyphTextures = [
    makeInscriptionTexture('角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸'),
    makeInscriptionTexture('子丑寅卯辰巳午未申酉戌亥乾坤震巽坎离艮兑'),
    makeInscriptionTexture('道生一一生二二生三三生万物人法地地法天'),
    makeGlyphTexture(7),
    makeGlyphTexture(19),
  ]
  const ringDefs: Array<{ radius: number; width: number; orientation: [number, number, number]; speed: number; glyph: number; ticks: number }> = [
    { radius: 1.74, width: 0.34, orientation: [Math.PI / 2, 0, 0.05], speed: 0.04, glyph: 0, ticks: 72 },
    { radius: 1.92, width: 0.27, orientation: [0.26, 0, 0.1], speed: -0.025, glyph: 1, ticks: 84 },
    { radius: 1.64, width: 0.25, orientation: [1.22, 0.3, 0.52], speed: -0.032, glyph: 2, ticks: 60 },
    { radius: 1.56, width: 0.22, orientation: [1.02, -0.38, -0.58], speed: 0.05, glyph: 3, ticks: 54 },
    { radius: 1.34, width: 0.17, orientation: [1.42, 0.35, -0.32], speed: 0.075, glyph: 2, ticks: 40 },
    { radius: 1.14, width: 0.13, orientation: [0.78, 0.22, 0.6], speed: -0.09, glyph: 4, ticks: 32 },
    { radius: 2.02, width: 0.085, orientation: [0.62, -0.28, 0.32], speed: 0.024, glyph: 1, ticks: 96 },
  ]
  for (const def of ringDefs) {
    const ticks = qualityTier === 'lite' ? Math.ceil(def.ticks / 2) : def.ticks
    const ring = buildRing(def.radius, def.width, def.orientation, def.speed, glyphTextures[def.glyph] ?? glyphTextures[0]!, ticks, materials)
    armillary.add(ring)
  }

  // 青玉灵气带
  energyRibbons = buildEnergyRibbons()
  armillary.add(energyRibbons)

  // 细轨道环 + 轨道光珠
  const orbitDefs: Array<{ radius: number; orientation: [number, number, number]; speed: number; bead: boolean }> = [
    { radius: 1.95, orientation: [1.28, 0.35, 0.55], speed: -0.12, bead: true },
    { radius: 1.86, orientation: [0.86, 0.1, -0.75], speed: 0.1, bead: false },
  ]
  for (const def of orbitDefs) {
    const orient = new THREE.Group()
    orient.rotation.set(def.orientation[0], def.orientation[1], def.orientation[2])
    const spin = new THREE.Group()
    orient.add(spin)
    const torus = new THREE.Mesh(track(new THREE.TorusGeometry(def.radius, 0.018, seg(6, 4), seg(128, 56))), materials.gold)
    torus.rotation.x = Math.PI / 2
    spin.add(torus)
    if (def.bead) {
      const bead = new THREE.Mesh(track(new THREE.SphereGeometry(0.07, seg(12, 8), seg(10, 6))), materials.lantern)
      bead.position.set(def.radius, 0, 0)
      spin.add(bead)
      const beadGlow = new THREE.Sprite(
        track(new THREE.SpriteMaterial({ map: lanternTex, color: 0xffa060, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })),
      )
      beadGlow.position.copy(bead.position)
      beadGlow.scale.setScalar(0.7)
      spin.add(beadGlow)
    }
    spinGroups.push({ group: spin, speed: def.speed })
    armillary.add(orient)
  }

  // 太极日食核心
  const eclipse = buildEclipseOrb(materials)
  armillary.add(eclipse)

  // 环绕星尘
  orbitDust = buildOrbitDust(starTex)
  armillary.add(orbitDust)

  // 灯光
  scene.add(new THREE.HemisphereLight(0x8aa8d2, 0x0c1017, 1.55))
  const keyLight = new THREE.DirectionalLight(0xc2d8f5, 3.1)
  keyLight.position.set(-5, 7, 6)
  scene.add(keyLight)
  keyLightRef = keyLight
  const rimLight = new THREE.DirectionalLight(0xe5a25f, 2.2)
  const accent = props.wuxing ? WUXING_RIM_ACCENT[props.wuxing] : undefined
  if (accent) rimLight.color.setHex(accent)
  rimLight.position.set(5, 3, -4)
  scene.add(rimLight)
  if (qualityTier !== 'lite') {
    // 轻量档减少实时点光源，保留环境光 + 主光 + 轮廓光与日食核心光
    const frontWarm = new THREE.PointLight(0xffb070, 5, 7, 2)
    frontWarm.position.set(1.2, 2.6, 3.2)
    scene.add(frontWarm)
  }

  layoutCamera(width, height)
  configureShadows(platform, pavRight, pavLeft, ground)
  setupPhysics()
  setupComposer(width, height)
}

function layoutCamera(width: number, height: number) {
  if (!camera) return
  isNarrow = width < 900
  if (width < 700) {
    // 手机：观星台放大并偏右上方，让浑天仪从文字右侧凸显、避免被宣纸遮罩洗淡（v1.4.0）
    camera.fov = 40
    camBase.x = -1.45; camBase.y = 2.95; camBase.z = 8.6
    camBase.lx = -1.45; camBase.ly = 2.4; camBase.lz = 0
  } else if (isNarrow) {
    camera.fov = 44
    camBase.x = -0.35; camBase.y = 2.8; camBase.z = 11.6
    camBase.lx = -0.35; camBase.ly = 2.65; camBase.lz = 0
  } else {
    camera.fov = 35
    camBase.x = -0.95; camBase.y = 2.62; camBase.z = 10.3
    camBase.lx = -0.95; camBase.ly = 2.18; camBase.lz = 0
  }
  camera.position.set(camBase.x, camBase.y, camBase.z)
  camera.lookAt(camBase.lx, camBase.ly, camBase.lz)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
}

function applyPointer(event: PointerEvent) {
  if (!heroEl) return
  if (event.pointerType === 'touch') return
  const rect = heroEl.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  pointerTarget.x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2))
  pointerTarget.y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2))
}

function onPointerMove(event: PointerEvent) {
  pendingPointer = event
  if (pointerRaf) return
  pointerRaf = window.requestAnimationFrame(() => {
    pointerRaf = 0
    if (pendingPointer) {
      const next = pendingPointer
      pendingPointer = null
      applyPointer(next)
    }
  })
}

function resetPointer() {
  if (pointerRaf) {
    window.cancelAnimationFrame(pointerRaf)
    pointerRaf = 0
  }
  pendingPointer = null
  pointerTarget.x = 0
  pointerTarget.y = 0
}

function isHeroControl(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return Boolean(el && typeof el.closest === 'function' && el.closest('a, button, input, textarea, select, label, form, [contenteditable="true"]'))
}

function triggerPulse() {
  pulseState.active = true
  pulseState.t = 0
  pulseState.energy = 1
  addSpinImpulse(0.34 + Math.random() * 0.1)
  armSpring.vx += (Math.random() - 0.5) * 0.38
  armSpring.vz += (Math.random() - 0.5) * 0.28
  if (physicsEnabled && lanternPhysics.length) {
    for (const item of lanternPhysics) {
      item.body.wakeUp()
      item.body.applyImpulse(
        new CANNON.Vec3((Math.random() - 0.5) * 0.95 + 0.14, 0.04, (Math.random() - 0.5) * 0.36),
        item.body.position,
      )
    }
    for (const chime of chimePhysics) {
      for (const body of chime.bodies) {
        body.wakeUp()
        body.applyImpulse(
          new CANNON.Vec3((Math.random() - 0.5) * 0.085 + 0.02, 0.012, (Math.random() - 0.5) * 0.04),
          body.position,
        )
      }
    }
  } else {
    for (const lantern of hangingLanterns) lantern.vel += (Math.random() - 0.5) * 1.25
  }
  if (orbitMotes) {
    const { positions, velocities, count } = orbitMotes
    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3
      const x = positions[i3]!
      const y = positions[i3 + 1]!
      const z = positions[i3 + 2]!
      const r = Math.max(0.4, Math.sqrt(x * x + y * y + z * z))
      const kick = 0.2 + Math.random() * 0.12
      velocities[i3] = velocities[i3]! + (x / r) * kick
      velocities[i3 + 1] = velocities[i3 + 1]! + (y / r) * kick
      velocities[i3 + 2] = velocities[i3 + 2]! + (z / r) * kick
    }
  }
  for (const ring of pulseRings) ring.mesh.visible = true
}

function onHeroPointerDown(event: PointerEvent) {
  if (!heroEl || event.button !== 0 || isHeroControl(event.target)) return
  const rect = heroEl.getBoundingClientRect()
  if (!rect.width) return
  // 只在右侧观星区域接管拖拽，不干扰左侧标题、输入框与文字选择
  if (event.clientX < rect.left + rect.width * (isNarrow ? 0.36 : 0.46)) return
  dragState.active = true
  dragState.moved = false
  dragState.touch = event.pointerType === 'touch'
  dragState.startX = dragState.lastX = event.clientX
  dragState.startY = dragState.lastY = event.clientY
  dragState.lastT = performance.now()
  dragState.velX = 0
}

function onDragPointerMove(event: PointerEvent) {
  if (!dragState.active || dragState.touch) return
  const dx = event.clientX - dragState.lastX
  const dy = event.clientY - dragState.lastY
  if (Math.hypot(event.clientX - dragState.startX, event.clientY - dragState.startY) > 6) dragState.moved = true
  if (dragState.moved) {
    const elapsed = Math.max(8, performance.now() - dragState.lastT) / 1000
    dragState.velX = dx / elapsed
    orbitState.targetYaw = Math.max(-0.42, Math.min(0.42, orbitState.targetYaw - dx * 0.0022))
    orbitState.targetPitch = Math.max(-0.16, Math.min(0.16, orbitState.targetPitch + dy * 0.0012))
  }
  dragState.lastX = event.clientX
  dragState.lastY = event.clientY
  dragState.lastT = performance.now()
}

function onDragPointerUp(event: PointerEvent) {
  if (!dragState.active) return
  const moved = dragState.moved
  dragState.active = false
  if (!moved) {
    if (!isHeroControl(event.target)) triggerPulse()
    return
  }
  addSpinImpulse(Math.max(-0.6, Math.min(0.6, -dragState.velX * 0.0011)))
  orbitState.targetYaw = 0
  orbitState.targetPitch = 0
}

function onDragPointerCancel() {
  if (!dragState.active) return
  dragState.active = false
  orbitState.targetYaw = 0
  orbitState.targetPitch = 0
}

function renderFrame(now: number) {
  raf = 0
  if (disposed || !renderer || !scene || !camera) return
  if (!visible || document.hidden) return
  const rawDt = Math.max(0.001, (now - (lastTime || now)) / 1000)
  const dt = Math.min(0.05, rawDt)
  lastTime = now
  const t = now * 0.001

  frameIndex += 1
  const liteActive = qualityTier === 'lite' || runtimeLite
  // 运行期降档由独立的帧率探针触发（见 perfProbe / applyRuntimeLite），优先保帧率与交互手感

  // 指针视差：弹簧阻尼代替简单插值，带一点惯性与回弹
  pointerVel.x += ((pointerTarget.x - pointer.x) * 26 - pointerVel.x * 9.5) * dt
  pointerVel.y += ((pointerTarget.y - pointer.y) * 26 - pointerVel.y * 9.5) * dt
  pointer.x += pointerVel.x * dt
  pointer.y += pointerVel.y * dt

  // 拖拽轨道：按住有跟随刚度，松手后弹性回正
  const orbitK = dragState.active ? 18 : 5.4
  const orbitDamp = dragState.active ? 6.5 : 4.2
  orbitState.vyaw += ((orbitState.targetYaw - orbitState.yaw) * orbitK - orbitState.vyaw * orbitDamp) * dt
  orbitState.vpitch += ((orbitState.targetPitch - orbitState.pitch) * orbitK - orbitState.vpitch * orbitDamp) * dt
  orbitState.yaw += orbitState.vyaw * dt
  orbitState.pitch += orbitState.vpitch * dt

  if (pulseState.active) {
    pulseState.t += dt
    if (pulseState.t > 2.2) pulseState.active = false
  }
  pulseState.energy *= Math.exp(-dt * 2.2)
  const pulseEnergy = pulseState.active ? pulseState.energy : 0
  stepPhysics(dt, t, pulseEnergy)

  // 浑天仪：阻尼弹簧倾斜 + 惯性自转
  const targetTiltX = pointer.y * 0.035 + orbitState.pitch * 0.16 + Math.sin(t * 0.11) * 0.004
  const targetTiltZ = -pointer.x * 0.035 - orbitState.yaw * 0.12
  armSpring.vx += ((targetTiltX - armSpring.x) * 22 - armSpring.vx * 6.5) * dt
  armSpring.vz += ((targetTiltZ - armSpring.z) * 22 - armSpring.vz * 6.5) * dt
  armSpring.x += armSpring.vx * dt
  armSpring.z += armSpring.vz * dt
  if (!(physicsEnabled && flywheelBody)) spinBoost *= Math.exp(-dt * 1.15)
  if (armillary) {
    armillary.rotation.y += dt * (0.055 + spinBoost)
    armillary.rotation.x = armSpring.x
    armillary.rotation.z = armSpring.z
  }
  for (const item of spinGroups) {
    item.group.rotation.y += dt * item.speed * (1 + pulseEnergy * 0.8)
  }
  if (eclipseMat) eclipseMat.uniforms.uTime!.value = t
  if (eclipseGlow) {
    const pulse = 1 + Math.sin(t * 1.4) * 0.06 + pulseEnergy * 0.22
    eclipseGlow.scale.set(3.8 * pulse, 3.8 * pulse, 1)
  }
  if (eclipseLight) eclipseLight.intensity = 11 + Math.sin(t * 1.7) * 2.2 + pulseEnergy * 10
  if (eclipseOrb) {
    eclipseOrb.scale.setScalar(1 + Math.sin(t * 1.2) * 0.015 + pulseEnergy * 0.03)
  }
  for (let i = 0; i < pulseRings.length; i += 1) {
    const ring = pulseRings[i]!
    const progress = (pulseState.t - i * 0.13) / 1.08
    if (pulseState.active && progress >= 0 && progress < 1) {
      ring.mesh.visible = true
      ring.mesh.scale.setScalar(0.72 + progress * 2.25)
      ring.mat.opacity = Math.sin(progress * Math.PI) * (1 - progress * 0.25) * 0.78
    } else {
      ring.mesh.visible = false
      ring.mat.opacity = 0
    }
  }

  // 星空背景与星云穹顶：缓慢自转，高清星云就绪后渐显
  if (starField) starField.rotation.y = t * 0.006
  if (nebulaDome) nebulaDome.rotation.y = t * 0.0028
  if (nebulaMat?.map) nebulaMat.opacity += ((qualityTier === 'lite' ? 0.62 : 0.92) - nebulaMat.opacity) * Math.min(1, dt * 1.8)

  // 环绕微粒：中心引力 + 粘滞阻尼实时积分，点击时获得径向冲量（轻量档隔帧积分）
  if (orbitMotes && (!liteActive || frameIndex % 2 === 0)) {
    const { positions, velocities, count, points } = orbitMotes
    const mu = 0.58
    const damp = 1 - 0.006 * dt
    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3
      const px = positions[i3]!
      const py = positions[i3 + 1]!
      const pz = positions[i3 + 2]!
      const r2 = px * px + py * py + pz * pz + 0.34
      const f = mu / (r2 * Math.sqrt(r2))
      const vx = (velocities[i3]! - px * f * dt) * damp
      const vy = (velocities[i3 + 1]! - py * f * dt) * damp
      const vz = (velocities[i3 + 2]! - pz * f * dt) * damp
      velocities[i3] = vx
      velocities[i3 + 1] = vy
      velocities[i3 + 2] = vz
      positions[i3] = px + vx * dt
      positions[i3 + 1] = py + vy * dt
      positions[i3 + 2] = pz + vz * dt
    }
    points.geometry.getAttribute('position').needsUpdate = true
  }

  for (let i = 0; i < mistSprites.length; i += 1) {
    const mist = mistSprites[i]!
    mist.position.x += Math.sin(t * 0.12 + i * 1.8) * dt * 0.035
  }
  for (let i = 0; i < pavilionLights.length; i += 1) {
    const glow = pavilionLights[i]!
    const mat = glow.material as THREE.SpriteMaterial
    mat.opacity = 0.44 + Math.sin(t * 2 + i * 1.3) * 0.12
  }
  for (let i = 0; i < eclipseCorona.length; i += 1) {
    const corona = eclipseCorona[i]!
    const mat = corona.material as THREE.SpriteMaterial
    mat.rotation += dt * (spinCoronaSpeeds[i] ?? 0.03)
    const s = (i === 0 ? 4.7 : 3.4) * (1 + Math.sin(t * 1.1 + i * 1.6) * 0.045 + pulseEnergy * 0.1)
    corona.scale.set(s, s, 1)
  }
  for (let i = 0; i < cloudSprites.length; i += 1) {
    const cloud = cloudSprites[i]!
    cloud.position.x += Math.sin(t * 0.09 + i * 1.3) * dt * 0.12
    const cm = cloud.material as THREE.SpriteMaterial
    cm.opacity = (i >= 5 ? 0.18 : 0.24) * (0.85 + 0.15 * Math.sin(t * 0.3 + i * 1.1))
  }
  // 仿真大气：天穹极光/高层云流动
  if (skyMatRef && (!liteActive || frameIndex % 2 === 0)) {
    const uTime = skyMatRef.uniforms.uTime
    if (uTime) uTime.value = t
  }
  // 仿真云海：多层平面云缓慢漂移，出界后回卷
  if (cloudSeaLayers.length && (!liteActive || frameIndex % 2 === 0)) {
    for (let i = 0; i < cloudSeaLayers.length; i += 1) {
      const layer = cloudSeaLayers[i]!
      const drift = layer.baseX + ((t * layer.speed + layer.phase * 3.2) % 9) - 4.5
      layer.mesh.position.x = drift
      layer.mat.opacity = layer.baseOpacity * (0.86 + 0.14 * Math.sin(t * 0.26 + layer.phase))
    }
  }
  // 远景孔明灯：缓慢升空，循环回到底部
  if (skyLanterns.length && (!liteActive || frameIndex % 2 === 0)) {
    for (let i = 0; i < skyLanterns.length; i += 1) {
      const l = skyLanterns[i]!
      const life = (t * l.speed * 0.055 + l.phase / 6.283) % 1
      l.sprite.position.set(
        l.baseX + Math.sin(t * 0.33 + l.phase) * l.sway + life * 0.9,
        l.baseY + life * 5.6,
        l.baseZ,
      )
      const m = l.sprite.material as THREE.SpriteMaterial
      m.opacity = l.baseOpacity * Math.pow(Math.sin(Math.min(1, life * 1.12) * Math.PI), 0.55) * (0.86 + 0.14 * Math.sin(t * 2.4 + l.phase))
    }
  }
  // 山腰萤火/浮尘：缓慢游走
  if (emberField && (!liteActive || frameIndex % 2 === 0)) {
    const { positions, seeds, count, points } = emberField
    for (let i = 0; i < count; i += 1) {
      const i4 = i * 4
      const ph = seeds[i4 + 3]!
      const sx = seeds[i4]!
      const sy = seeds[i4 + 1]!
      const sz = seeds[i4 + 2]!
      positions[i * 3] = sx + Math.sin(t * 0.32 + ph) * 0.34
      positions[i * 3 + 1] = sy + Math.sin(t * 0.45 + ph * 1.9) * 0.26
      positions[i * 3 + 2] = sz + Math.cos(t * 0.27 + ph * 0.7) * 0.24
    }
    points.geometry.getAttribute('position').needsUpdate = true
  }
  if (energyRibbons) {
    energyRibbons.rotation.y += dt * 0.11
    energyRibbons.rotation.z = Math.sin(t * 0.17) * 0.06
  }
  if (!liteActive || frameIndex % 2 === 0) {
  for (const wave of ribbonWaves) {
    const attr = wave.mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    const amp = wave.amp * (1 + pulseEnergy * 0.6)
    for (let i = 0; i < arr.length; i += 3) {
      const vi = i / 3
      const u = wave.uvs[vi * 2] ?? 0
      const value =
        (Math.sin(u * Math.PI * 2 * 3 - t * wave.speed + wave.phase) * 0.72 +
          Math.sin(u * Math.PI * 2 * 5 + t * wave.speed * 0.6 + wave.phase * 1.7) * 0.28) *
        amp
      arr[i] = wave.base[i]! + wave.normals[i]! * value
      arr[i + 1] = wave.base[i + 1]! + wave.normals[i + 1]! * value
      arr[i + 2] = wave.base[i + 2]! + wave.normals[i + 2]! * value
    }
    attr.needsUpdate = true
  }
  }
  for (let i = 0; i < energyRibbonMats.length; i += 1) {
    const item = energyRibbonMats[i]!
    item.mat.opacity = item.base * (0.72 + 0.28 * Math.sin(t * 1.3 + item.phase) + pulseEnergy * 0.5)
  }
  // 檐角悬灯：高画质/超清档由 cannon-es 刚体单摆驱动（stepPhysics 已同步）；轻量档用简化单摆方程
  if (!(physicsEnabled && physicsWorld)) {
    for (const lantern of hangingLanterns) {
      const wind =
        Math.sin(t * 0.65 + lantern.phase) * 0.45 +
        Math.sin(t * 1.1 + lantern.phase * 2.3) * 0.16 +
        pulseEnergy * 0.9
      const acc = -(5.8 / lantern.length) * Math.sin(lantern.angle) - 0.7 * lantern.vel + wind
      lantern.vel += acc * dt
      lantern.angle = Math.max(-0.55, Math.min(0.55, lantern.angle + lantern.vel * dt))
      lantern.arm.rotation.z = lantern.angle
      lantern.arm.rotation.x = lantern.angle * 0.4
      if (lantern.glow) lantern.glow.opacity = 0.48 + Math.sin(t * 2.1 + lantern.phase) * 0.12
    }
  }
  swayWindChimes(t, pulseEnergy)
  updateMeteors(dt, t)
  if (galaxySprite) {
    const gm = galaxySprite.material as THREE.SpriteMaterial
    gm.rotation = -0.3 + t * 0.0035
  }

  // 相机：拖拽轨道 + 指针视差
  const camDepth = camBase.z - camBase.lz
  camera.position.x = camBase.lx + Math.sin(orbitState.yaw) * camDepth + pointer.x * 0.28
  camera.position.z = camBase.lz + Math.cos(orbitState.yaw) * camDepth
  camera.position.y = camBase.y + orbitState.pitch * 1.7 - pointer.y * 0.16
  camera.lookAt(camBase.lx + pointer.x * 0.08, camBase.ly - pointer.y * 0.04 + orbitState.pitch * 0.15, camBase.lz)

  renderSceneNow()

  if (lowPower || runtimeLite) {
    // 移动端 / 轻量档 / 运行期降档约 30fps，给低端机留出主线程与合成余量
    setTimeout(() => {
      if (!disposed) raf = window.requestAnimationFrame(renderFrame)
    }, HERO_LITE_FRAME_INTERVAL)
  } else {
    raf = window.requestAnimationFrame(renderFrame)
  }
}

function startLoop() {
  if (raf || disposed) return
  lastTime = 0
  raf = window.requestAnimationFrame(renderFrame)
}

function stopLoop() {
  if (raf) window.cancelAnimationFrame(raf)
  raf = 0
}

function onResize() {
  const host = hostRef.value
  if (!host || !renderer || !camera) return
  const width = host.clientWidth || window.innerWidth
  const height = host.clientHeight || 800
  renderer.setSize(width, height, false)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap()))
  composer?.setPixelRatio(renderer.getPixelRatio())
  composer?.setSize(width, height)
  layoutCamera(width, height)
  if (visible && !document.hidden) renderSceneNow()
}

function resetPerfProbeWindow() {
  perfProbeLast = 0
  perfProbeSamples = 0
  perfProbeTotal = 0
}

function stopPerfProbe() {
  if (perfProbeRaf) window.cancelAnimationFrame(perfProbeRaf)
  perfProbeRaf = 0
  perfProbeLast = 0
}

/** 帧率探针：高画质档启动 2.2s 后连续采样 60 帧，平均帧间隔超过 38ms 自动降至轻量渲染档 */
function perfProbe(now: number) {
  perfProbeRaf = 0
  if (disposed || runtimeLite || qualityReduced || qualityTier === 'lite') return
  if (!visible || document.hidden) {
    perfProbeLast = 0
    perfProbeRaf = window.requestAnimationFrame(perfProbe)
    return
  }
  if (!perfProbeLast) {
    perfProbeLast = now
  } else {
    const delta = now - perfProbeLast
    perfProbeLast = now
    // 忽略切后台/休眠造成的超长间隔（≥2s）；持续重帧仍纳入统计并触发降档
    if (now >= perfProbeGraceUntil && delta > 0 && delta < 2000) {
      perfProbeTotal += delta
      perfProbeSamples += 1
      if (perfProbeSamples >= 30) {
        if (shouldEnableRuntimeLite(perfProbeSamples, perfProbeTotal / perfProbeSamples)) {
          if (qualityTier === 'ultra' && !runtimeReduced) {
            applyRuntimeReduced('fps')
            perfProbeGraceUntil = performance.now() + 1200
          } else {
            applyRuntimeLite('fps')
            return
          }
        }
        // 未超阈值（或刚降到高画质档）则开启下一个 30 帧观测窗口，避免旧样本稀释新的卡顿
        perfProbeSamples = 0
        perfProbeTotal = 0
      }
    }
  }
  perfProbeRaf = window.requestAnimationFrame(perfProbe)
}

function startPerfProbe() {
  if (disposed || qualityTier === 'lite' || runtimeLite || perfProbeRaf) return
  resetPerfProbeWindow()
  perfProbeGraceUntil = performance.now() + 2200
  perfProbeRaf = window.requestAnimationFrame(perfProbe)
}

/** 超清档帧率不足时先降到高画质档：关闭 Bloom、阴影降为 1024、DPR 回落到 1.45x，保留物理与 PBR */
function applyRuntimeReduced(reason: 'fps' = 'fps') {
  if (runtimeReduced || runtimeLite || disposed) return
  runtimeReduced = true
  disposeComposer()
  const host = hostRef.value
  if (host) {
    host.dataset.quality = 'high'
    host.dataset.qualityReason = reason
    host.classList.add('is-runtime-reduced')
  }
  if (renderer && host) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap()))
    renderer.setSize(host.clientWidth || window.innerWidth, host.clientHeight || 800, false)
    if (keyLightRef?.shadow) {
      keyLightRef.shadow.mapSize.set(1024, 1024)
      keyLightRef.shadow.map?.dispose()
      keyLightRef.shadow.map = null
      keyLightRef.shadow.needsUpdate = true
    }
    renderer.shadowMap.needsUpdate = true
  }
  resetPerfProbeWindow()
}

/** 运行期自动降档：像素比降至 1x、约 30fps、关闭环境反射/阴影/物理/后处理与次级特效 */
function applyRuntimeLite(reason: 'fps' | 'device' = 'fps') {
  if (runtimeLite || disposed) return
  runtimeLite = true
  qualityReduced = true
  stopPerfProbe()
  disposeComposer()
  disablePhysics()
  const host = hostRef.value
  if (host) {
    host.dataset.quality = 'lite'
    host.dataset.qualityReason = reason
    host.classList.add('is-runtime-lite')
  }
  if (renderer && host) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1))
    renderer.setSize(host.clientWidth || window.innerWidth, host.clientHeight || 800, false)
    renderer.shadowMap.enabled = false
  }
  if (keyLightRef) keyLightRef.castShadow = false
  if (scene) scene.environment = null
  if (galaxySprite) galaxySprite.visible = false
  if (nebulaDome) nebulaDome.visible = false
  if (constellationGroup) constellationGroup.visible = false
  for (let i = 0; i < cloudSprites.length; i += 1) {
    if (i % 2 === 1) cloudSprites[i]!.visible = false
  }
  for (let i = 0; i < mistSprites.length; i += 1) {
    if (i % 2 === 1) mistSprites[i]!.visible = false
  }
  for (const meteor of meteors) {
    meteor.line.visible = false
    meteor.active = false
  }
  for (let i = 0; i < cloudSeaLayers.length; i += 1) {
    if (i % 2 === 1) cloudSeaLayers[i]!.mesh.visible = false
  }
  for (let i = 0; i < skyLanterns.length; i += 1) {
    if (i % 2 === 1) skyLanterns[i]!.sprite.visible = false
  }
}

function onVisibilityChange() {
  if (document.hidden) {
    stopLoop()
    resetPerfProbeWindow()
  } else if (visible) {
    startLoop()
    if (qualityTier !== 'lite' && !runtimeLite && !perfProbeRaf) startPerfProbe()
  }
}

onMounted(() => {
  const host = hostRef.value
  if (!host) return
  heroEl = host.closest('.home-hero') as HTMLElement | null
  try {
    setupScene(host)
  } catch (error) {
    console.warn('[Augur] 3D 主视觉初始化失败，回退 3D 场景实拍图', error)
    host.remove()
    emit('unavailable')
    return
  }
  if (!renderer || !scene || !camera) return

  const canvas = renderer.domElement
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    ready.value = false
    stopLoop()
    emit('unavailable')
  })

  heroEl?.addEventListener('pointermove', onPointerMove, { passive: true })
  heroEl?.addEventListener('pointerleave', resetPointer, { passive: true })
  heroEl?.addEventListener('pointerdown', onHeroPointerDown, { passive: true })
  window.addEventListener('pointermove', onDragPointerMove, { passive: true })
  window.addEventListener('pointerup', onDragPointerUp, { passive: true })
  window.addEventListener('pointercancel', onDragPointerCancel, { passive: true })
  window.addEventListener('resize', onResize, { passive: true })
  document.addEventListener('visibilitychange', onVisibilityChange)

  if (host.clientWidth && host.clientHeight) {
    resizeObserver = new ResizeObserver(() => onResize())
    resizeObserver.observe(host)
  }
  if ('IntersectionObserver' in window) {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting)
        if (visible && !document.hidden) startLoop()
        else stopLoop()
      },
      { threshold: 0.02 },
    )
    intersectionObserver.observe(host)
  }

  // 先渲染一帧再淡入，避免首帧闪烁；高清贴图与星云背景随后异步升级
  renderSceneNow()
  if (sceneMaterials && qualityTier !== 'lite') void upgradeHeroTextures(sceneMaterials)
  requestAnimationFrame(() => {
    ready.value = true
    emit('ready')
    startLoop()
    if (qualityTier !== 'lite') startPerfProbe()
  })
})

onBeforeUnmount(() => {
  disposed = true
  stopLoop()
  stopPerfProbe()
  disposeComposer()
  disablePhysics()
  runtimeLite = false
  runtimeReduced = false
  keyLightRef = null
  qualityTier = 'high'
  constellationGroup = null
  frameIndex = 0
  if (pointerRaf) window.cancelAnimationFrame(pointerRaf)
  heroEl?.removeEventListener('pointermove', onPointerMove)
  heroEl?.removeEventListener('pointerleave', resetPointer)
  heroEl?.removeEventListener('pointerdown', onHeroPointerDown)
  window.removeEventListener('pointermove', onDragPointerMove)
  window.removeEventListener('pointerup', onDragPointerUp)
  window.removeEventListener('pointercancel', onDragPointerCancel)
  window.removeEventListener('resize', onResize)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  resizeObserver?.disconnect()
  intersectionObserver?.disconnect()
  for (const item of disposables) {
    try {
      item.dispose()
    } catch {
      /* ignore */
    }
  }
  disposables.length = 0
  renderer?.dispose()
  renderer?.domElement?.remove()
  renderer = null
  scene = null
  camera = null
  armillary = null
  spinGroups = []
  mistSprites = []
  pavilionLights = []
  eclipseCorona = []
  spinCoronaSpeeds = []
  cloudSprites = []
  cloudSeaLayers = []
  skyLanterns = []
  emberField = null
  windChimeAnchors = []
  chimePhysics = []
  skyMatRef = null
  energyRibbons = null
  energyRibbonMats = []
  galaxySprite = null
  sceneMaterials = null
  nebulaDome = null
  nebulaMat = null
  envTarget = null
  orbitMotes = null
  hangingLanterns = []
  ribbonWaves = []
  pulseRings = []
  meteors = []
  dragState.active = false
})
</script>

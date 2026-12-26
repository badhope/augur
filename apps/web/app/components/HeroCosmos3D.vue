<template>
  <div ref="hostRef" class="hero-cosmos3d" :class="{ 'is-ready': ready }" aria-hidden="true"></div>
</template>

<script setup lang="ts">
import * as THREE from 'three'

const emit = defineEmits<{ ready: []; unavailable: [] }>()
const hostRef = ref<HTMLDivElement | null>(null)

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
const camBase = { x: -0.95, y: 2.42, z: 10.3, lx: -0.95, ly: 2.32, lz: 0 }
const disposables: Array<{ dispose: () => void }> = []

function track<T extends { dispose: () => void }>(item: T): T {
  disposables.push(item)
  return item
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
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  draw(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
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
    ctx.font = `600 ${size}px "Noto Serif CJK SC", "Augur Kai", "Songti SC", "STSong", "SimSun", serif`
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

function createMaterials() {
  const bronzeTex = makeBronzeTexture()
  const metalBump = makeMetalBump()
  const stoneTex = makeStoneTexture()
  const stone = new THREE.MeshStandardMaterial({ color: 0xffffff, map: stoneTex, roughness: 0.86, metalness: 0.12 })
  const stoneDark = new THREE.MeshStandardMaterial({ color: 0x9ca9b1, map: stoneTex, roughness: 0.95, metalness: 0.06 })
  const bronze = new THREE.MeshStandardMaterial({
    color: 0xbda382,
    map: bronzeTex,
    bumpMap: metalBump,
    bumpScale: 0.045,
    roughness: 0.5,
    metalness: 0.86,
    emissive: 0x120904,
    emissiveIntensity: 0.2,
    side: THREE.DoubleSide,
  })
  const bronzeDark = new THREE.MeshStandardMaterial({
    color: 0x8f7b64,
    map: bronzeTex,
    bumpMap: metalBump,
    bumpScale: 0.04,
    roughness: 0.52,
    metalness: 0.9,
    emissive: 0x120904,
    emissiveIntensity: 0.24,
    side: THREE.DoubleSide,
  })
  const gold = new THREE.MeshStandardMaterial({
    color: 0xa57a42,
    bumpMap: metalBump,
    bumpScale: 0.018,
    roughness: 0.34,
    metalness: 0.9,
    emissive: 0x241607,
    emissiveIntensity: 0.28,
    side: THREE.DoubleSide,
  })
  const roof = new THREE.MeshStandardMaterial({ color: 0x0b1820, roughness: 0.62, metalness: 0.32 })
  const wood = new THREE.MeshStandardMaterial({ color: 0x26170f, roughness: 0.78, metalness: 0.15 })
  const lantern = new THREE.MeshBasicMaterial({ color: 0xff8a55 })
  const rock = new THREE.MeshStandardMaterial({ color: 0x070d13, roughness: 1, metalness: 0 })
  for (const m of [stone, stoneDark, bronze, bronzeDark, gold, roof, wood, lantern, rock]) track(m)
  return { stone, stoneDark, bronze, bronzeDark, gold, roof, wood, lantern, rock, bronzeTex }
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

  const bandGeo = track(new THREE.CylinderGeometry(radius, radius, width, 128, 1, true))
  const band = new THREE.Mesh(bandGeo, materials.bronze)
  spin.add(band)

  const rimGeo = track(new THREE.TorusGeometry(radius, Math.max(0.022, width * 0.1), 8, 128))
  for (const y of [-width / 2, width / 2]) {
    const rim = new THREE.Mesh(rimGeo, materials.gold)
    rim.rotation.x = Math.PI / 2
    rim.position.y = y
    spin.add(rim)
  }

  if (glyphMap) {
    const glyphGeo = track(new THREE.CylinderGeometry(radius + 0.012, radius + 0.012, width * 0.9, 128, 1, true))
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
    { rTop: 3.12, rBottom: 3.24, h: 0.28, y: -0.44, mat: materials.stone },
    { rTop: 3.62, rBottom: 3.8, h: 0.34, y: -0.75, mat: materials.stoneDark },
  ]
  for (const tier of tiers) {
    const geo = track(new THREE.CylinderGeometry(tier.rTop, tier.rBottom, tier.h, 72, 1))
    const mesh = new THREE.Mesh(geo, tier.mat)
    mesh.position.y = tier.y
    group.add(mesh)
    const trim = new THREE.Mesh(track(new THREE.TorusGeometry(tier.rTop - 0.01, 0.026, 6, 96)), materials.gold)
    trim.rotation.x = Math.PI / 2
    trim.position.y = tier.y + tier.h / 2
    trim.material = materials.bronzeDark
    group.add(trim)
    const belt = new THREE.Mesh(track(new THREE.TorusGeometry(tier.rBottom * 0.992, 0.018, 6, 96)), materials.gold)
    belt.rotation.x = Math.PI / 2
    belt.position.y = tier.y - tier.h * 0.2
    group.add(belt)
  }

  // 台面同心刻环
  for (const r of [0.72, 1.28, 1.84, 2.25]) {
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(r, 0.018, 6, 96)), materials.bronzeDark)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.086
    group.add(ring)
  }

  // 栏杆：留出正面台阶缺口
  const postCount = 22
  const postGeo = track(new THREE.BoxGeometry(0.11, 0.44, 0.11))
  const capGeo = track(new THREE.SphereGeometry(0.075, 10, 8))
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
    const railGeo = track(new THREE.TorusGeometry(2.32, 0.032, 6, 60, Math.PI * 0.72))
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
    const step = new THREE.Mesh(geo, materials.stone)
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
    const geo = track(new THREE.CylinderGeometry(part.rTop, part.rBottom, part.h, 24, 1))
    const mesh = new THREE.Mesh(geo, materials.stone)
    mesh.position.y = part.y
    group.add(mesh)
  }
  for (const y of [0.28, 0.5, 0.9, 1.12, 1.32]) {
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.86 - Math.abs(y - 0.5) * 0.36, 0.035, 8, 48)), materials.gold)
    ring.rotation.x = Math.PI / 2
    ring.position.y = y
    group.add(ring)
  }
  // 基座竖向铜肋
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2
    const rib = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.56, 0.075)), materials.bronzeDark)
    rib.position.set(Math.cos(angle) * 0.61, 0.8, Math.sin(angle) * 0.61)
    rib.rotation.y = -angle
    group.add(rib)
  }
  // 顶部承托盘
  const dish = new THREE.Mesh(track(new THREE.CylinderGeometry(0.95, 0.72, 0.14, 32, 1)), materials.bronzeDark)
  dish.position.y = 1.38
  group.add(dish)
  const dishRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.95, 0.038, 8, 64)), materials.gold)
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
    const tube = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 36, 0.052, 8, false)), materials.bronze)
    group.add(tube)
    const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.095, 12, 10)), materials.gold)
    finial.position.set(side * 1.68, 2.62, 0.02)
    group.add(finial)
  }

  // 平台灯柱
  for (const [x, z] of [[-1.85, 1.25], [1.55, 1.45]] as const) {
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.05, 0.72, 8)), materials.bronzeDark)
    pole.position.set(x, 0.44, z)
    group.add(pole)
    const lamp = new THREE.Mesh(track(new THREE.SphereGeometry(0.075, 12, 10)), materials.lantern)
    lamp.position.set(x, 0.84, z)
    group.add(lamp)
    const lampGlow = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: lanternGlowTex, color: 0xff8d5a, transparent: true, opacity: 0.62, depthWrite: false, blending: THREE.AdditiveBlending })),
    )
    lampGlow.position.set(x, 0.85, z)
    lampGlow.scale.setScalar(0.62)
    group.add(lampGlow)
    pavilionLights.push(lampGlow)
    const light = new THREE.PointLight(0xff8b4d, 3.2, 3.2, 2)
    light.position.set(x, 0.92, z)
    group.add(light)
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

  const base = new THREE.Mesh(track(new THREE.CylinderGeometry(1.0, 1.12, 0.26, 20)), materials.stoneDark)
  base.position.y = 0.13
  pavilion.add(base)
  const baseTrim = new THREE.Mesh(track(new THREE.TorusGeometry(1.02, 0.03, 6, 30)), materials.bronzeDark)
  baseTrim.rotation.x = Math.PI / 2
  baseTrim.position.y = 0.27
  pavilion.add(baseTrim)

  // 四根立柱
  const colGeo = track(new THREE.CylinderGeometry(0.075, 0.09, 1.15, 10))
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
    const tip = new THREE.Mesh(track(new THREE.SphereGeometry(0.045, 8, 6)), materials.gold)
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
  const spire = new THREE.Mesh(track(new THREE.SphereGeometry(0.08, 10, 8)), materials.gold)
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

  pavilion.scale.setScalar(scale)
  return pavilion
}

/** 青玉灵气带：绕浑天仪旋行的青碧光带，呼应概念图的灵光流转 */
function buildEnergyRibbons() {
  const group = new THREE.Group()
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
    const geo = track(new THREE.TubeGeometry(curve, 160, def.radius, 6, true))
    const mat = track(new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: def.opacity, depthWrite: false, blending: THREE.AdditiveBlending }))
    group.add(new THREE.Mesh(geo, mat))
    energyRibbonMats.push({ mat, base: def.opacity, phase: i * 1.9 })
    // 光带上的两点灵光
    for (const t of [0.18 + i * 0.1, 0.66 + i * 0.07]) {
      const p = curve.getPointAt(t % 1)
      const glowTex = makeGlowTexture('rgba(160,244,230,0.85)', 'rgba(70,190,190,0.35)')
      const glow = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: glowTex, color: 0x8ef0e2, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })))
      glow.position.copy(p)
      glow.scale.setScalar(0.34)
      group.add(glow)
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
    const steps = 88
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

function buildStars(starTex: THREE.Texture) {
  const count = lowPower ? 900 : 2400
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
      size: lowPower ? 0.24 : 0.21,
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
  const count = lowPower ? 16 : 34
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
      size: lowPower ? 0.55 : 0.48,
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
  const count = lowPower ? 60 : 120
  const rand = mulberry32(311)
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const palette = [new THREE.Color('#ffe6ae'), new THREE.Color('#f08a6d'), new THREE.Color('#d8b36b'), new THREE.Color('#8fe0cf')]
  for (let i = 0; i < count; i += 1) {
    const angle = rand() * Math.PI * 2
    const radius = 1.65 + rand() * 0.85
    const height = (rand() - 0.5) * 1.7
    positions[i * 3] = Math.cos(angle) * radius
    positions[i * 3 + 1] = height
    positions[i * 3 + 2] = Math.sin(angle) * radius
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
      size: lowPower ? 0.12 : 0.09,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  )
  return new THREE.Points(geo, mat)
}

function buildSky() {
  const geo = track(new THREE.SphereGeometry(46, 32, 20))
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
          col += vec3(0.1, 0.15, 0.26) * milky * 0.26;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  )
  return new THREE.Mesh(geo, mat)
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

  const coreGeo = track(new THREE.SphereGeometry(0.56, 48, 36))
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
  const yinYang = new THREE.Mesh(track(new THREE.CircleGeometry(0.335, 64)), yinYangMat)
  yinYang.position.z = 0.545
  group.add(yinYang)

  // 内层小铜环
  const innerRing = buildRing(0.78, 0.075, [1.28, 0.2, 0.35], -0.1, null, 24, materials)
  group.add(innerRing)

  const light = new THREE.PointLight(0xff6b3d, 12, 6, 2)
  light.position.z = 0.2
  group.add(light)
  eclipseLight = light

  group.scale.setScalar(1.1)
  return group
}


function setupScene(host: HTMLElement) {
  scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0x081522, 0.014)

  const width = host.clientWidth || window.innerWidth
  const height = host.clientHeight || 800
  isNarrow = width < 900
  lowPower = isNarrow || window.devicePixelRatio < 1 || window.innerWidth < 1200

  camera = new THREE.PerspectiveCamera(isNarrow ? 44 : 35, width / height, 0.1, 90)

  renderer = new THREE.WebGLRenderer({ antialias: !lowPower, alpha: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isNarrow ? 1.15 : 1.65))
  renderer.setSize(width, height, false)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.domElement.className = 'hero-cosmos3d__canvas'
  host.appendChild(renderer.domElement)

  const materials = createMaterials()

  // 天空、星云、远山
  scene.add(buildSky())
  const starTex = makeStarTexture()
  starField = buildStars(starTex)
  scene.add(starField)
  scene.add(buildBrightStars(starTex))
  scene.add(buildConstellations())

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
    const ring = buildRing(def.radius, def.width, def.orientation, def.speed, glyphTextures[def.glyph] ?? glyphTextures[0]!, def.ticks, materials)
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
    const torus = new THREE.Mesh(track(new THREE.TorusGeometry(def.radius, 0.018, 6, 128)), materials.gold)
    torus.rotation.x = Math.PI / 2
    spin.add(torus)
    if (def.bead) {
      const bead = new THREE.Mesh(track(new THREE.SphereGeometry(0.07, 12, 10)), materials.lantern)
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
  const rimLight = new THREE.DirectionalLight(0xe5a25f, 2.2)
  rimLight.position.set(5, 3, -4)
  scene.add(rimLight)
  const frontWarm = new THREE.PointLight(0xffb070, 5, 7, 2)
  frontWarm.position.set(1.2, 2.6, 3.2)
  scene.add(frontWarm)

  layoutCamera(width, height)
}

function layoutCamera(width: number, height: number) {
  if (!camera) return
  isNarrow = width < 900
  if (width < 700) {
    // 手机：主视觉成为顶部约 470px 的舞台，浑天仪居中偏右在标题后方
    camera.fov = 42
    camBase.x = -0.8; camBase.y = 3.05; camBase.z = 9.6
    camBase.lx = -0.8; camBase.ly = 2.95; camBase.lz = 0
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

function renderFrame(now: number) {
  raf = 0
  if (disposed || !renderer || !scene || !camera) return
  if (!visible || document.hidden) return
  const dt = Math.min(0.05, (now - (lastTime || now)) / 1000)
  lastTime = now

  pointer.x += (pointerTarget.x - pointer.x) * Math.min(1, dt * 3.5)
  pointer.y += (pointerTarget.y - pointer.y) * Math.min(1, dt * 3.5)

  if (armillary) {
    armillary.rotation.y += dt * 0.055
    armillary.rotation.x = pointer.y * 0.035
    armillary.rotation.z = -pointer.x * 0.035
  }
  for (const item of spinGroups) {
    item.group.rotation.y += dt * item.speed
  }
  if (eclipseMat) eclipseMat.uniforms.uTime!.value = now * 0.001
  if (eclipseGlow) {
    const pulse = 1 + Math.sin(now * 0.0014) * 0.06
    eclipseGlow.scale.set(3.8 * pulse, 3.8 * pulse, 1)
  }
  if (eclipseLight) eclipseLight.intensity = 11 + Math.sin(now * 0.0017) * 2.2
  if (eclipseOrb) {
    const s = 1 + Math.sin(now * 0.0012) * 0.015
    eclipseOrb.scale.setScalar(s)
  }
  if (starField) starField.rotation.y = now * 0.000006
  if (orbitDust) {
    orbitDust.rotation.y = -now * 0.00007
    orbitDust.rotation.x = Math.sin(now * 0.0002) * 0.1
  }
  for (let i = 0; i < mistSprites.length; i += 1) {
    const mist = mistSprites[i]!
    mist.position.x += Math.sin(now * 0.00012 + i * 1.8) * dt * 0.035
  }
  for (let i = 0; i < pavilionLights.length; i += 1) {
    const glow = pavilionLights[i]!
    const mat = glow.material as THREE.SpriteMaterial
    mat.opacity = 0.44 + Math.sin(now * 0.002 + i * 1.3) * 0.12
  }
  for (let i = 0; i < eclipseCorona.length; i += 1) {
    const corona = eclipseCorona[i]!
    const mat = corona.material as THREE.SpriteMaterial
    mat.rotation += dt * (spinCoronaSpeeds[i] ?? 0.03)
    const s = (i === 0 ? 4.7 : 3.4) * (1 + Math.sin(now * 0.0011 + i * 1.6) * 0.045)
    corona.scale.set(s, s, 1)
  }
  for (let i = 0; i < cloudSprites.length; i += 1) {
    const cloud = cloudSprites[i]!
    cloud.position.x += Math.sin(now * 0.00009 + i * 1.3) * dt * 0.12
  }
  if (energyRibbons) {
    energyRibbons.rotation.y = now * 0.00011
    energyRibbons.rotation.z = Math.sin(now * 0.00017) * 0.06
  }
  for (let i = 0; i < energyRibbonMats.length; i += 1) {
    const item = energyRibbonMats[i]!
    item.mat.opacity = item.base * (0.72 + 0.28 * Math.sin(now * 0.0013 + item.phase))
  }
  if (galaxySprite) {
    const gm = galaxySprite.material as THREE.SpriteMaterial
    gm.rotation = -0.3 + now * 0.0000035
  }

  camera.position.x = camBase.x + pointer.x * 0.28
  camera.position.y = camBase.y - pointer.y * 0.16
  camera.position.z = camBase.z
  camera.lookAt(camBase.lx + pointer.x * 0.08, camBase.ly - pointer.y * 0.04, camBase.lz)

  renderer.render(scene, camera)

  if (lowPower) {
    // 移动端限制约 30fps
    setTimeout(() => {
      if (!disposed) raf = window.requestAnimationFrame(renderFrame)
    }, 28)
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 900 ? 1.15 : 1.65))
  layoutCamera(width, height)
  if (visible && !document.hidden) renderer.render(scene!, camera)
}

function onVisibilityChange() {
  if (document.hidden) stopLoop()
  else if (visible) startLoop()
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

  // 先渲染一帧再淡入，避免首帧闪烁
  renderer.render(scene, camera)
  requestAnimationFrame(() => {
    ready.value = true
    emit('ready')
    startLoop()
  })
})

onBeforeUnmount(() => {
  disposed = true
  stopLoop()
  if (pointerRaf) window.cancelAnimationFrame(pointerRaf)
  heroEl?.removeEventListener('pointermove', onPointerMove)
  heroEl?.removeEventListener('pointerleave', resetPointer)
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
  energyRibbons = null
  energyRibbonMats = []
  galaxySprite = null
})
</script>

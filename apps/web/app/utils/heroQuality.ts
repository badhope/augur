export type HeroQualityTier = 'ultra' | 'high' | 'lite'
export type HeroGpuClass = 'discrete' | 'integrated' | 'software' | 'unknown'

export interface HeroDeviceProfile {
  /** navigator.deviceMemory（近似 GB），部分浏览器不提供 */
  deviceMemory?: number
  /** navigator.hardwareConcurrency，0 或缺失视为未知 */
  hardwareConcurrency?: number
  /** 浏览器数据节省模式 */
  saveData?: boolean
  /** 触屏/粗指针（多为手机、平板） */
  coarsePointer?: boolean
  viewportWidth?: number
  devicePixelRatio?: number
  /** WebGL 调试渲染器字符串归类：独显 / 核显 / 软件渲染 / 未知 */
  gpuClass?: HeroGpuClass
  prefersReducedMotion?: boolean
}

/**
 * 决定观星台初始画质档（三档，强设备跑得更好、弱设备自然降级）：
 * - `prefers-reduced-motion` 由外层 HeroCosmos 优先处理（直接回退静态实拍图），不进入 3D；
 * - 省流模式、内存 ≤ 4GB、CPU 线程 ≤ 4、软件渲染（SwiftShader / llvmpipe 等）：轻量档；
 * - 无法读取内存的触屏小屏设备（iOS Safari 等）且核心数 ≤ 6：轻量档；
 * - 宽屏桌面、8GB+ 内存、8 线程以上且独显（或未知 GPU 但高分屏）：超清档（物理引擎 + 实时阴影 + HDR Bloom + 2x DPR）；
 * - 其余设备：高画质档（PBR 贴图 / 环境反射 / 物理引擎 / 1.65x DPR），运行期由帧率探针先降到高画质、再降到轻量档。
 */
export function resolveHeroQualityTier(profile: HeroDeviceProfile): HeroQualityTier {
  if (profile.saveData) return 'lite'
  const gpu = profile.gpuClass ?? 'unknown'
  if (gpu === 'software') return 'lite'
  const memory = profile.deviceMemory
  if (typeof memory === 'number' && Number.isFinite(memory) && memory > 0 && memory <= 4) return 'lite'
  const cores = profile.hardwareConcurrency
  if (typeof cores === 'number' && Number.isFinite(cores) && cores > 0 && cores <= 4) return 'lite'
  const smallTouch = Boolean(profile.coarsePointer) && (profile.viewportWidth ?? 9999) <= 480
  if (smallTouch && memory === undefined && (cores === undefined || cores <= 6)) return 'lite'

  const wide = !profile.coarsePointer && (profile.viewportWidth ?? 0) >= 1280
  const memoryOk = memory === undefined || memory >= 8
  const coresOk = cores === undefined || cores >= 8
  const dpr = profile.devicePixelRatio ?? 1
  const gpuStrong = gpu === 'discrete' || (gpu === 'unknown' && dpr >= 1.5)
  if (wide && memoryOk && coresOk && gpuStrong) return 'ultra'
  return 'high'
}

/** 读取 WebGL 渲染器字符串并粗略分类；隐私浏览器拿不到 unmasked renderer 时返回 unknown */
export function detectHeroGpuClass(): HeroGpuClass {
  if (typeof document === 'undefined') return 'unknown'
  try {
    const canvas = document.createElement('canvas')
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null
    if (!gl) return 'software'
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const raw = String(
      ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    ).toLowerCase()
    if (/swiftshader|llvmpipe|softpipe|software|basic render|swangle/.test(raw)) return 'software'
    if (/nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|firepro|arc a\d|apple m[1-9]|apple gpu/.test(raw)) return 'discrete'
    if (/intel|uhd|iris|vega|radeon|mali|adreno|powervr|angle/.test(raw)) return 'integrated'
    return 'unknown'
  } catch {
    return 'unknown'
  }
}

/** 读取浏览器设备能力（仅在客户端调用） */
export function readHeroDeviceProfile(): HeroDeviceProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return {}
  const nav = navigator as Navigator & {
    deviceMemory?: number
    connection?: { saveData?: boolean }
  }
  return {
    deviceMemory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    hardwareConcurrency: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined,
    saveData: Boolean(nav.connection?.saveData),
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    viewportWidth: window.innerWidth,
    devicePixelRatio: window.devicePixelRatio || 1,
    gpuClass: detectHeroGpuClass(),
    prefersReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  }
}

/** 轻量档与运行期降档的节流间隔（约 30fps） */
export const HERO_LITE_FRAME_INTERVAL = 28
/** 运行期帧率探针：连续 30 帧平均帧间隔超过 38ms（低于约 26fps）则自动降档 */
export const HERO_LITE_FPS_SAMPLE = 30
export const HERO_LITE_FPS_THRESHOLD_MS = 38

export function shouldEnableRuntimeLite(samples: number, averageFrameMs: number): boolean {
  return samples >= HERO_LITE_FPS_SAMPLE && Number.isFinite(averageFrameMs) && averageFrameMs > HERO_LITE_FPS_THRESHOLD_MS
}

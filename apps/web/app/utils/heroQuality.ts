export type HeroQualityTier = 'high' | 'lite'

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
  prefersReducedMotion?: boolean
}

/**
 * 决定观星台初始画质档：
 * - `prefers-reduced-motion` 由外层 HeroCosmos 优先处理（直接回退静态实拍图），不进入 3D；
 * - 数据节省模式、设备内存 ≤ 4GB、CPU 线程 ≤ 4：直接进入轻量档（低面数 / 半分辨率程序化贴图 / 1x DPR / 30fps）；
 * - 无法读取内存的触屏小屏设备（iOS Safari 等）且核心数 ≤ 6：也按轻量档处理；
 * - 其余设备先走高画质，运行期由帧率探针决定是否自动降档。
 */
export function resolveHeroQualityTier(profile: HeroDeviceProfile): HeroQualityTier {
  if (profile.saveData) return 'lite'
  const memory = profile.deviceMemory
  if (typeof memory === 'number' && Number.isFinite(memory) && memory > 0 && memory <= 4) return 'lite'
  const cores = profile.hardwareConcurrency
  if (typeof cores === 'number' && Number.isFinite(cores) && cores > 0 && cores <= 4) return 'lite'
  const smallTouch = Boolean(profile.coarsePointer) && (profile.viewportWidth ?? 9999) <= 480
  if (smallTouch && memory === undefined && (cores === undefined || cores <= 6)) return 'lite'
  return 'high'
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

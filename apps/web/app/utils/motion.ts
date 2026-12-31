/**
 * 站内滚动与动态偏好工具。
 *
 * 页面跳转的滚动归零/锚点定位由 Vue Router 即时完成，不依赖全局 CSS `scroll-behavior`，
 * 否则从长页底部换页时会先停在旧滚动位置、再缓慢滑回顶部。
 * 只有用户主动触发的「回到顶部」「目录跳转」「定位到最新回答」才走这里的短时平滑动画。
 */

/** 是否处于系统「减少动态效果」偏好 */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** 三次缓出：起步快、收尾稳，适合短距离页面滚动 */
export function easeOutCubic(progress: number): number {
  const t = Math.min(1, Math.max(0, progress))
  return 1 - Math.pow(1 - t, 3)
}

/** 目标位置钳制在可滚动范围内 */
export function clampScrollTarget(targetY: number, maxScroll: number): number {
  if (!Number.isFinite(targetY)) return 0
  return Math.min(Math.max(0, maxScroll), Math.max(0, targetY))
}

let cancelActiveScroll: (() => void) | null = null

/**
 * 以固定时长平滑滚到目标 Y（默认 460ms），不随页面高度拖成两三秒。
 * - 减少动态偏好 / 非法目标 / 已经在目标位置：即时定位；
 * - 过程中用户主动滚轮或触摸：立即让出控制权，不跟用户抢滚动。
 */
export function smoothScrollToY(targetY: number, duration = 460): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  cancelActiveScroll?.()
  cancelActiveScroll = null

  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  const endY = clampScrollTarget(targetY, maxScroll)
  const startY = window.scrollY
  const distance = endY - startY
  if (prefersReducedMotion() || duration <= 0 || Math.abs(distance) < 1) {
    window.scrollTo({ top: endY, behavior: 'instant' })
    return
  }

  const startAt = performance.now()
  let frame = 0
  let finished = false

  function cleanup() {
    if (finished) return
    finished = true
    cancelAnimationFrame(frame)
    window.removeEventListener('wheel', cancel)
    window.removeEventListener('touchstart', cancel)
    if (cancelActiveScroll === cancel) cancelActiveScroll = null
  }
  function cancel() {
    cleanup()
  }

  window.addEventListener('wheel', cancel, { passive: true, once: true })
  window.addEventListener('touchstart', cancel, { passive: true, once: true })
  cancelActiveScroll = cancel

  const step = (now: number) => {
    if (finished) return
    const progress = Math.min(1, (now - startAt) / duration)
    const nextY = startY + distance * easeOutCubic(progress)
    window.scrollTo({ top: nextY, behavior: 'instant' })
    if (progress < 1) {
      frame = requestAnimationFrame(step)
    } else {
      window.scrollTo({ top: endY, behavior: 'instant' })
      cleanup()
    }
  }
  frame = requestAnimationFrame(step)
}

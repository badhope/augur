export type ThemeMode = 'dark' | 'light'

const THEME_STORAGE_KEY = 'augur-theme'

/**
 * 全站明暗主题：
 * - 默认亮色「宣纸青岚」，可切换到暗色「玄穹观星台」（含 3D 观星台首页）；
 * - 初始主题在 index.html 内联脚本里同步到 <html data-theme>，避免刷新闪烁；
 * - 偏好持久化到 localStorage，CelestialBackdrop 会监听 data-theme 切换浅色/暗色背景。
 */
export function useTheme() {
  const theme = useState<ThemeMode>('augur-theme', () => 'light')
  const isLight = computed(() => theme.value === 'light')

  function applyTheme(next: ThemeMode, persist = true) {
    theme.value = next
    if (typeof document === 'undefined') return
    document.documentElement.dataset.theme = next
    document.documentElement.style.colorScheme = next
    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next)
      } catch {
        /* 隐私模式或存储被禁用时只本次生效 */
      }
    }
  }

  function initTheme() {
    if (typeof document === 'undefined') return
    const current = document.documentElement.dataset.theme
    if (current === 'light' || current === 'dark') theme.value = current
    else applyTheme('light', false)
  }

  function setTheme(next: ThemeMode) {
    applyTheme(next)
  }

  function toggleTheme() {
    applyTheme(theme.value === 'dark' ? 'light' : 'dark')
  }

  return { theme, isLight, setTheme, toggleTheme, initTheme }
}

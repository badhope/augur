import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'

/**
 * 弹窗焦点陷阱（M4-05）：打开时记住触发元素并把焦点移入弹窗，Tab 循环，关闭后归还焦点。
 * 仅处理键盘可达性，不改变弹窗业务事件。
 */
const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

export function useDialogFocusTrap(container: Ref<HTMLElement | null>, active: () => boolean) {
  let previous: HTMLElement | null = null
  let listening = false

  function focusables(): HTMLElement[] {
    const root = container.value
    if (!root) return []
    return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.offsetParent !== null || el === document.activeElement,
    )
  }

  function onKeydown(event: KeyboardEvent) {
    if (!active() || event.key !== 'Tab') return
    const items = focusables()
    if (!items.length) return
    const first = items[0]!
    const last = items[items.length - 1]!
    const current = document.activeElement as HTMLElement | null
    if (event.shiftKey) {
      if (!current || current === first || !container.value?.contains(current)) {
        event.preventDefault()
        last.focus()
      }
    } else if (!current || current === last || !container.value?.contains(current)) {
      event.preventDefault()
      first.focus()
    }
  }

  function attach() {
    if (listening || typeof window === 'undefined') return
    listening = true
    window.addEventListener('keydown', onKeydown, true)
  }

  function detach() {
    if (!listening || typeof window === 'undefined') return
    listening = false
    window.removeEventListener('keydown', onKeydown, true)
  }

  function restoreFocus() {
    const restore = previous
    previous = null
    if (!restore || typeof document === 'undefined' || typeof restore.focus !== 'function') return
    // 等父组件的 v-if 补丁完成后再还焦点；触发按钮若仍在文档里就归还，否则不抢焦点。
    nextTick(() => {
      if (document.contains(restore) && restore.isConnected) restore.focus({ preventScroll: true })
    })
  }

  watch(
    active,
    async (open) => {
      if (open) {
        if (typeof document !== 'undefined' && !previous) {
          previous = (document.activeElement as HTMLElement | null) ?? null
        }
        attach()
        await nextTick()
        // 打开后立刻又被 v-if 卸载：不再往已卸载的弹窗里塞焦点。
        if (!active()) return
        const root = container.value
        if (!root) return
        const items = focusables()
        const target = items.find((el) => !el.hasAttribute('data-focus-skip')) ?? items[0] ?? root
        target?.focus?.({ preventScroll: true })
      } else {
        detach()
        restoreFocus()
      }
    },
    { immediate: true },
  )

  // 组件被父级 v-if 直接卸载（而不是 open 变 false）时，同样归还焦点。
  onBeforeUnmount(() => {
    detach()
    restoreFocus()
  })
}

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Quote } from 'lucide-vue-next'

/**
 * 选中 AI 会诊回答中的文字后，在选区附近浮出「引用」按钮（思路参考 taibu QuoteSelection，
 * 按 Augur 的会诊结构用 Vue 重写）。只接受完全落在同一条助手回答内的选区。
 */
const props = withDefaults(
  defineProps<{
    disabled?: boolean
    containerSelector?: string
    targetSelector?: string
  }>(),
  {
    disabled: false,
    containerSelector: '#ai-consult',
    targetSelector: '.ai-consult-answer, .ai-past-answer, .ai-evidence, .ai-tool-card',
  },
)

const emit = defineEmits<{ quote: [text: string, source: string] }>()

const visible = ref(false)
const buttonStyle = ref<Record<string, string>>({})
const below = ref(false)
let quoteText = ''
let quoteSource = ''
let pressedAt = 0
let accepted = false
let rafId = 0

function hostElement(node: Node | null): Element | null {
  return node instanceof Element ? node : (node?.parentElement ?? null)
}

function hide() {
  visible.value = false
  quoteText = ''
  quoteSource = ''
}

/** 引用来源标签（M2-04）：区分当前回答 / 历史回答 / 证据与古籍 / 工具复核卡 */
function sourceLabelOf(host: Element | null): string {
  if (!host) return 'AI 回答'
  if (host.matches('.ai-evidence')) {
    const title = host.closest('.ai-evidence-section')?.querySelector('h4')?.textContent?.trim()
    return title ? `证据 · ${title}` : '证据与上下文'
  }
  if (host.matches('.ai-tool-card')) {
    const name = host.querySelector('.ai-tool-name')?.textContent?.trim()
    return name ? `工具复核 · ${name}` : '工具复核'
  }
  if (host.closest('.ai-past-turn')) return '历史 AI 回答'
  return '当前 AI 回答'
}

function readSelection() {
  if (props.disabled || typeof window === 'undefined') {
    hide()
    return
  }
  const selection = window.getSelection()
  // 点击浮钮会让选区先折叠，600ms 内保留浮钮以便 click/touchend 落地
  if (performance.now() - pressedAt < 600 && (!selection || selection.isCollapsed)) return
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    hide()
    return
  }
  const range = selection.getRangeAt(0)
  const container = document.querySelector(props.containerSelector)
  if (!container || !container.contains(range.commonAncestorContainer)) {
    hide()
    return
  }
  const startHost = hostElement(selection.anchorNode)?.closest(props.targetSelector)
  const endHost = hostElement(selection.focusNode)?.closest(props.targetSelector)
  if (!startHost || startHost !== endHost) {
    hide()
    return
  }
  const text = selection.toString().trim()
  if (text.length < 2) {
    hide()
    return
  }
  const rect = range.getBoundingClientRect()
  if (!rect || (rect.width === 0 && rect.height === 0)) {
    hide()
    return
  }
  const viewportWidth = Math.max(320, window.innerWidth)
  const viewportHeight = Math.max(320, window.innerHeight)
  // 选区完全在视口外（如脚本/键盘跨屏选择）不浮出，避免按钮跑到屏幕外或盖住无关内容
  if (rect.bottom < 8 || rect.top > viewportHeight - 8) {
    hide()
    return
  }
  const left = Math.min(Math.max(rect.left + rect.width / 2, 64), viewportWidth - 64)
  const isBelow = rect.top < 80
  const rawTop = isBelow ? rect.bottom + 10 : rect.top - 10
  const top = Math.min(Math.max(rawTop, 54), viewportHeight - 54)
  below.value = isBelow
  buttonStyle.value = { left: `${Math.round(left)}px`, top: `${Math.round(top)}px` }
  quoteText = text
  quoteSource = sourceLabelOf(startHost)
  accepted = false
  visible.value = true
}

function scheduleRead() {
  if (rafId) return
  rafId = requestAnimationFrame(() => {
    rafId = 0
    readSelection()
  })
}

function onPressStart() {
  pressedAt = performance.now()
}

function accept() {
  if (props.disabled || !quoteText || accepted) return
  accepted = true
  const text = quoteText
  const source = quoteSource
  window.getSelection()?.removeAllRanges()
  hide()
  emit('quote', text, source)
}

onMounted(() => {
  document.addEventListener('selectionchange', readSelection)
  document.addEventListener('pointerup', scheduleRead)
  document.addEventListener('touchend', scheduleRead, { passive: true })
  document.addEventListener('keyup', readSelection)
  window.addEventListener('scroll', hide, true)
  window.addEventListener('resize', hide)
})

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
  document.removeEventListener('selectionchange', readSelection)
  document.removeEventListener('pointerup', scheduleRead)
  document.removeEventListener('touchend', scheduleRead)
  document.removeEventListener('keyup', readSelection)
  window.removeEventListener('scroll', hide, true)
  window.removeEventListener('resize', hide)
})

watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) hide()
  },
)
</script>

<template>
  <Teleport to="body">
    <button
      v-if="visible"
      type="button"
      class="ai-quote-select no-print"
      :class="{ 'is-below': below }"
      :style="buttonStyle"
      aria-label="引用所选文字到追问"
      @pointerdown="onPressStart"
      @mousedown.prevent
      @touchend.prevent="accept"
      @click="accept"
    >
      <Quote :size="13" aria-hidden="true" /> 引用追问
    </button>
  </Teleport>
</template>

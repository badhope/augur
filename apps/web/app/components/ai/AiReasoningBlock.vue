<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ChevronDown } from 'lucide-vue-next'

/**
 * 隐藏思考状态块（借鉴 vercel/chatbot ai-elements/reasoning.tsx 与 assistant-ui
 * ChainOfThought 的交互）：流式/准备阶段自动展开并计时，结束后延迟 1 秒自动收起；
 * 原始推理文本永不展示，只显示隐藏字数与耗时。
 */
const props = withDefaults(
  defineProps<{
    active: boolean
    hiddenChars?: number
    durationSeconds?: number
    phase?: string
    toolCount?: number
  }>(),
  { hiddenChars: 0, durationSeconds: 0, phase: '', toolCount: 0 },
)

const open = ref(props.active)
let closeTimer: ReturnType<typeof setTimeout> | null = null
let ticker: ReturnType<typeof setInterval> | null = null
let startedAt: number | null = props.active ? Date.now() : null
const elapsed = ref(0)

function startTicker() {
  if (ticker) return
  if (startedAt === null) startedAt = Date.now()
  ticker = setInterval(() => {
    elapsed.value = Math.floor((Date.now() - (startedAt ?? Date.now())) / 1000)
  }, 1000)
}
function stopTicker() {
  if (ticker) {
    clearInterval(ticker)
    ticker = null
  }
}
watch(
  () => props.active,
  (active) => {
    if (closeTimer) {
      clearTimeout(closeTimer)
      closeTimer = null
    }
    if (active) {
      open.value = true
      startTicker()
    } else {
      stopTicker()
      if (open.value) {
        closeTimer = setTimeout(() => {
          open.value = false
          closeTimer = null
        }, 1000)
      }
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  stopTicker()
  if (closeTimer) clearTimeout(closeTimer)
})

const seconds = computed(() => {
  if (!props.active && props.durationSeconds > 0) return props.durationSeconds
  return props.durationSeconds > 0 && !props.active ? props.durationSeconds : elapsed.value
})
const title = computed(() => {
  if (props.active) return props.phase === 'preparing' ? '正在准备会诊…' : '正在深度思考并核对盘面…'
  return '思考过程已隐藏'
})
const summary = computed(() => {
  const parts: string[] = []
  if (!props.active && seconds.value > 0) parts.push(`用时 ${seconds.value}s`)
  if (props.hiddenChars > 0) parts.push(`已隐藏 ${props.hiddenChars.toLocaleString()} 字推理`)
  else if (!props.active) parts.push('模型在内部完成思考，不展示原始推理')
  return parts.join(' · ')
})
</script>

<template>
  <div class="ai-thinking-block" :class="{ 'is-active': active, 'is-open': open }">
    <button type="button" class="ai-thinking-trigger" :aria-expanded="open" @click="open = !open">
      <span class="ai-thinking-dot" aria-hidden="true"></span>
      <span class="ai-thinking-title">
        <AiShimmer v-if="active">{{ title }}</AiShimmer>
        <template v-else>{{ title }}</template>
      </span>
      <span v-if="summary" class="ai-thinking-meta">{{ summary }}</span>
      <ChevronDown class="ai-thinking-chevron" :size="16" aria-hidden="true" />
    </button>
    <div v-show="open" class="ai-thinking-body">
      <p>
        模型在内部阅读你的完整问题、追问上下文、确定性盘面、两师摘要与古籍片段后完成思考；按产品约定不展示原始推理文本，只展示结论与可核对的工具步骤。
      </p>
      <p v-if="toolCount > 0" class="ai-thinking-tools-note">本次已调用 {{ toolCount }} 次只读工具复核盘面或古籍。</p>
    </div>
  </div>
</template>

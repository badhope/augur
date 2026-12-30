<script setup lang="ts">
import { ChevronLeft, ChevronRight, History } from 'lucide-vue-next'

/**
 * 回答版本切换（参考 assistant-ui branch picker 思路，按 Augur 会诊结构重写）。
 * 同一追问多次「重新会诊」后保留历史版本，可前后切换并随对话持久化。
 */
const props = withDefaults(
  defineProps<{
    total: number
    index: number
    disabled?: boolean
  }>(),
  { disabled: false },
)
const emit = defineEmits<{ select: [index: number] }>()

function step(delta: number) {
  if (props.total <= 1) return
  emit('select', (props.index + delta + props.total) % props.total)
}
</script>

<template>
  <div v-if="total > 1" class="ai-branch-picker no-print" role="group" aria-label="回答版本切换">
    <History :size="13" aria-hidden="true" />
    <button
      type="button"
      class="ai-branch-btn"
      :disabled="disabled"
      aria-label="上一版回答"
      title="上一版回答"
      @click="step(-1)"
    >
      <ChevronLeft :size="14" aria-hidden="true" />
    </button>
    <span class="ai-branch-label">第 {{ index + 1 }} / {{ total }} 版</span>
    <button
      type="button"
      class="ai-branch-btn"
      :disabled="disabled"
      aria-label="下一版回答"
      title="下一版回答"
      @click="step(1)"
    >
      <ChevronRight :size="14" aria-hidden="true" />
    </button>
  </div>
</template>

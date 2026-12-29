<script setup lang="ts">
import { computed } from 'vue'
import { useWindowScroll, useWindowSize } from '@vueuse/core'
import { ArrowUp } from 'lucide-vue-next'

const { y } = useWindowScroll()
const { height } = useWindowSize()
const visible = computed(() => y.value > 520)

const progress = computed(() => {
  if (typeof document === 'undefined') return 0
  const scrollable = document.documentElement.scrollHeight - height.value
  if (scrollable <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((y.value / scrollable) * 100)))
})

const ringLength = 2 * Math.PI * 16

function scrollTop() {
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}
</script>

<template>
  <Transition name="btt-fade">
    <button
      v-if="visible"
      type="button"
      class="back-to-top"
      aria-label="回到顶部"
      :title="`回到顶部 · 已读 ${progress}%`"
      @click="scrollTop"
    >
      <svg class="back-to-top-ring" viewBox="0 0 36 36" aria-hidden="true">
        <circle class="back-to-top-track" cx="18" cy="18" r="16" />
        <circle
          class="back-to-top-progress"
          cx="18"
          cy="18"
          r="16"
          :stroke-dasharray="ringLength"
          :stroke-dashoffset="ringLength * (1 - progress / 100)"
        />
      </svg>
      <ArrowUp :size="17" :stroke-width="1.8" aria-hidden="true" />
    </button>
  </Transition>
</template>

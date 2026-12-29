<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useWindowScroll, useWindowSize } from '@vueuse/core'

const route = useRoute()
const { y } = useWindowScroll()
const { height } = useWindowSize()

const isReadingPage = computed(() => {
  const path = route.path
  if (/^\/articles\/[^/]+$/.test(path)) return true
  return /^\/library\/[^/]+\/[^/]+$/.test(path) && !path.startsWith('/library/notes')
})

const progress = computed(() => {
  if (!isReadingPage.value || typeof document === 'undefined') return 0
  const scrollable = document.documentElement.scrollHeight - height.value
  if (scrollable <= 0) return 0
  return Math.min(100, Math.max(0, (y.value / scrollable) * 100))
})
</script>

<template>
  <div
    v-if="isReadingPage"
    class="reading-progress"
    role="progressbar"
    aria-label="阅读进度"
    :aria-valuenow="Math.round(progress)"
    aria-valuemin="0"
    aria-valuemax="100"
  >
    <span class="reading-progress-fill" :style="{ width: `${progress}%` }" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import { Check, Link2 } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    label?: string
    path?: string
    variant?: 'btn' | 'tool' | 'ghost'
    title?: string
  }>(),
  { label: '复制链接', variant: 'btn', title: '复制当前页面链接' },
)

const route = useRoute()
const toast = useAppToast()
const copied = ref(false)
let resetTimer: ReturnType<typeof setTimeout> | null = null

async function copy() {
  if (typeof window === 'undefined') return
  const url = new URL(props.path || route.fullPath, window.location.origin).href
  let ok = false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url)
      ok = true
    }
  } catch {
    ok = false
  }
  if (!ok) {
    const helper = document.createElement('textarea')
    helper.value = url
    helper.style.position = 'fixed'
    helper.style.opacity = '0'
    document.body.appendChild(helper)
    helper.select()
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    document.body.removeChild(helper)
  }
  if (!ok) {
    toast.error('复制失败，请手动复制地址栏链接')
    return
  }
  copied.value = true
  toast.success('链接已复制')
  if (resetTimer) clearTimeout(resetTimer)
  resetTimer = setTimeout(() => {
    copied.value = false
  }, 1800)
}
</script>

<template>
  <button
    type="button"
    :class="variant === 'tool' ? 'kg-tool-btn' : variant === 'ghost' ? 'btn btn-ghost btn-sm copy-link-btn' : 'btn btn-outline btn-sm copy-link-btn'"
    :title="title"
    :aria-label="copied ? '已复制链接' : title"
    @click="copy"
  >
    <Check v-if="copied" :size="variant === 'tool' ? 17 : 15" aria-hidden="true" />
    <Link2 v-else :size="variant === 'tool' ? 17 : 15" aria-hidden="true" />
    <span v-if="variant !== 'tool'">{{ copied ? '链接已复制' : label }}</span>
  </button>
</template>

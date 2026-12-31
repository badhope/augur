<script setup lang="ts">
import { findNavGroupForPath, isNavItemActive } from '~/utils/navigation'

const route = useRoute()
const linksRef = ref<HTMLElement | null>(null)
const rawGroup = computed(() => findNavGroupForPath(route.path, route.query))
// 排盘页内部已有同步 URL 的六套体系与合盘页签，不再叠加第二条频道栏，避免两排相同入口同时出现。
const group = computed(() => (rawGroup.value?.id === 'chart' ? null : rawGroup.value))

/** 窄屏二级频道栏可横向滚动：把当前激活项滚到可视区中央，避免「知识图谱」等靠右入口被裁掉 */
function revealActiveLink() {
  const box = linksRef.value
  if (!box) return
  const active = box.querySelector<HTMLElement>('.channel-link.active')
  if (!active) return
  const target = active.offsetLeft - (box.clientWidth - active.offsetWidth) / 2
  box.scrollTo({ left: Math.max(0, target), behavior: 'auto' })
}

onMounted(() => {
  requestAnimationFrame(revealActiveLink)
  window.addEventListener('resize', revealActiveLink, { passive: true })
  // 霞鹜文楷字形加载完后频道宽度可能变化，再校准一次激活项位置
  if (document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      if (linksRef.value) revealActiveLink()
    })
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', revealActiveLink)
})

watch(
  () => route.fullPath,
  () => {
    nextTick(() => requestAnimationFrame(revealActiveLink))
  },
)
</script>

<template>
  <nav v-if="group" class="channel-bar" :aria-label="`${group.label}频道导航`">
    <div class="container channel-inner">
      <div class="channel-brand">
        <span class="channel-glyph">{{ group.glyph }}</span>
        <div>
          <strong>{{ group.label }}</strong>
          <span>{{ group.tagline }}</span>
        </div>
      </div>
      <div ref="linksRef" class="channel-links">
        <NuxtLink
          v-for="item in group.items"
          :key="item.id"
          :to="item.to"
          class="channel-link"
          :class="{ active: isNavItemActive(item, route.path, route.query) }"
          :aria-current="isNavItemActive(item, route.path, route.query) ? 'page' : undefined"
        >
          <span class="channel-link-glyph">{{ item.glyph }}</span>
          {{ item.label }}
        </NuxtLink>
      </div>
    </div>
  </nav>
</template>

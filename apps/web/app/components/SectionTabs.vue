<script setup lang="ts">
import { nextTick, ref } from 'vue'

interface SectionTabItem {
  id: string
  label: string
  glyph?: string
  meta?: string
  count?: number
}

const props = withDefaults(
  defineProps<{
    items: SectionTabItem[]
    modelValue: string
    ariaLabel?: string
    idPrefix?: string
  }>(),
  { ariaLabel: '视图切换', idPrefix: 'section' },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const tablistRef = ref<HTMLElement | null>(null)

/** WAI-ARIA tablist 键盘约定：方向键循环，Home/End 到首尾；仅激活页签进入 Tab 顺序 */
function onTabKeydown(event: KeyboardEvent, index: number) {
  const count = props.items.length
  if (!count) return
  let next = -1
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % count
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + count) % count
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = count - 1
  const item = next >= 0 ? props.items[next] : undefined
  if (!item) return
  event.preventDefault()
  emit('update:modelValue', item.id)
  nextTick(() => {
    tablistRef.value?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  })
}
</script>

<template>
  <div ref="tablistRef" class="section-tabs" role="tablist" :aria-label="ariaLabel">
    <button
      v-for="(item, index) in items"
      :id="`${idPrefix}-tab-${item.id}`"
      :key="item.id"
      type="button"
      class="section-tab"
      :aria-controls="`${idPrefix}-panel-${item.id}`"
      :class="{ active: modelValue === item.id }"
      role="tab"
      :aria-selected="modelValue === item.id"
      :tabindex="modelValue === item.id ? 0 : -1"
      @click="emit('update:modelValue', item.id)"
      @keydown="onTabKeydown($event, index)"
    >
      <span v-if="item.glyph" class="section-tab-glyph">{{ item.glyph }}</span>
      <span class="section-tab-copy">
        <strong>{{ item.label }}</strong>
        <small v-if="item.meta">{{ item.meta }}</small>
      </span>
      <span v-if="typeof item.count === 'number'" class="section-tab-count">{{ item.count }}</span>
    </button>
  </div>
</template>
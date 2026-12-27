<script setup lang="ts">
import type { ZiweiDecadalStep } from '~/utils/chartTypes'

const props = defineProps<{ steps: ZiweiDecadalStep[]; selected?: string }>()
const emit = defineEmits<{ select: [palace: string] }>()

const selectedStep = computed<ZiweiDecadalStep | null>(() => {
  return props.steps.find((step) => step.palace === props.selected) ?? props.steps.find((step) => step.isCurrent) ?? props.steps[0] ?? null
})

function choose(step: ZiweiDecadalStep) {
  emit('select', step.palace)
}
</script>

<template>
  <section v-if="steps.length" class="chart-timeline ziwei-timeline" aria-label="紫微大限时间轴">
    <div class="timeline-head">
      <div>
        <p class="eyebrow">时间轴 · 十二宫大限</p>
        <h4>十年一限，按岁而迁</h4>
      </div>
      <span class="tag tag-jade">{{ steps.length }} 步大限</span>
    </div>

    <div class="timeline-steps" role="listbox" aria-label="选择大限宫位">
      <button
        v-for="(step, index) in steps"
        :key="`${step.palace}-${step.start}`"
        type="button"
        class="timeline-step ziwei-step"
        :class="{ active: step.palace === selectedStep?.palace, current: step.isCurrent }"
        role="option"
        :aria-selected="step.palace === selectedStep?.palace"
        @click="choose(step)"
      >
        <span class="timeline-step-index">{{ step.isCurrent ? '当前大限' : `第${index + 1}限` }}</span>
        <strong>{{ step.palace }}</strong>
        <span>{{ step.start }}–{{ step.end }} 岁</span>
        <em>{{ step.majorStars.join(' · ') || '无主星' }}</em>
      </button>
    </div>

    <div v-if="selectedStep" class="timeline-decade ziwei-decade-focus">
      <div class="timeline-decade-head">
        <span class="timeline-decade-title">
          <strong>{{ selectedStep.palace }}</strong> 大限 · {{ selectedStep.start }}–{{ selectedStep.end }} 岁
        </span>
        <span v-if="selectedStep.isBodyPalace" class="tag tag-gold">身宫在此</span>
      </div>
      <div class="ziwei-decadal-stars">
        <span class="ziwei-decadal-label">主星</span>
        <span v-if="selectedStep.majorStars.length">{{ selectedStep.majorStars.join(' · ') }}</span>
        <span v-else>
          本宫无主星 · 对宫{{ selectedStep.oppositePalace }}：{{ selectedStep.oppositeMajorStars.join('、') || '亦无主星' }}
        </span>
      </div>
      <div v-if="selectedStep.mutagenStars.length" class="ziwei-decadal-mutagen">
        <span class="ziwei-decadal-label">四化</span>
        <span v-for="item in selectedStep.mutagenStars" :key="`${item.name}-${item.mutagen}`" class="compare-mutagen-badge">
          {{ item.name }}化{{ item.mutagen }}
        </span>
      </div>
      <p class="form-hint">大限按年龄由小到大排列；点击节点可联动上方命盘宫位高亮，仅作结构查看。</p>
    </div>
  </section>
</template>

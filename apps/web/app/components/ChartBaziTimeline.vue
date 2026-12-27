<script setup lang="ts">
import type { BaziTimeline, BaziTimelineStep } from '~/utils/chartTypes'

const props = defineProps<{ timeline: BaziTimeline }>()

const orderedSteps = computed(() => [...props.timeline.steps].sort((a, b) => a.startYear - b.startYear || a.index - b.index))
const selectedStepIndex = ref<number>(-1)
const selectedYear = ref<number>(-1)

const currentStep = computed<BaziTimelineStep | null>(() => {
  return orderedSteps.value.find((step) => step.index === selectedStepIndex.value) ?? orderedSteps.value[0] ?? null
})
const currentStepOrdinal = computed(() => {
  if (!currentStep.value) return 0
  return orderedSteps.value.findIndex((step) => step.index === currentStep.value!.index) + 1
})
const selectedYearView = computed(() => {
  const step = currentStep.value
  if (!step) return null
  return step.years.find((year) => year.year === selectedYear.value) ?? step.years.find((year) => year.isCurrent) ?? step.years[0] ?? null
})

function initSelection() {
  const steps = orderedSteps.value
  if (!steps.length) {
    selectedStepIndex.value = -1
    selectedYear.value = -1
    return
  }
  const current = steps.find((step) => step.isCurrent) ?? steps[0]!
  selectedStepIndex.value = current.index
  selectedYear.value = current.years.find((year) => year.isCurrent)?.year ?? current.years[0]?.year ?? props.timeline.currentYear
}

function selectStep(step: BaziTimelineStep) {
  if (selectedStepIndex.value === step.index) return
  selectedStepIndex.value = step.index
  selectedYear.value = step.years.find((year) => year.isCurrent)?.year ?? step.years[0]?.year ?? props.timeline.currentYear
}

watch(
  () => props.timeline,
  () => initSelection(),
  { immediate: true },
)
</script>

<template>
  <section v-if="orderedSteps.length" class="chart-timeline" aria-label="大运与流年时间轴">
    <div class="timeline-head">
      <div>
        <p class="eyebrow">时间轴 · 大运与流年</p>
        <h4>九步大运，十年一景</h4>
      </div>
      <span class="tag tag-gold">当前 {{ timeline.currentYear }} {{ timeline.currentYearGanZhi }}</span>
    </div>

    <div class="timeline-steps" role="listbox" aria-label="选择大运步骤">
      <button
        v-for="(step, index) in orderedSteps"
        :key="step.index"
        type="button"
        class="timeline-step"
        :class="{ active: step.index === selectedStepIndex, current: step.isCurrent }"
        role="option"
        :aria-selected="step.index === selectedStepIndex"
        @click="selectStep(step)"
      >
        <span class="timeline-step-index">{{ step.isCurrent ? '当前大运' : `第${index + 1}运` }}</span>
        <strong>{{ step.ganZhi }}</strong>
        <span>{{ step.startAge }}–{{ step.endAge }} 岁</span>
        <em>{{ step.startYear }}–{{ step.endYear }}</em>
      </button>
    </div>

    <div v-if="currentStep" class="timeline-decade">
      <div class="timeline-decade-head">
        <span class="timeline-decade-title">
          第 {{ currentStepOrdinal }} 步 · <strong>{{ currentStep.ganZhi }}</strong> 大运
        </span>
        <span>{{ currentStep.startYear }}–{{ currentStep.endYear }} · 虚岁 {{ currentStep.startAge }}–{{ currentStep.endAge }}</span>
      </div>
      <div class="timeline-years" aria-label="所选大运的十年流年">
        <button
          v-for="year in currentStep.years"
          :key="year.year"
          type="button"
          class="timeline-year"
          :class="{ active: year.year === selectedYearView?.year, current: year.isCurrent }"
          :aria-pressed="year.year === selectedYearView?.year"
          @click="selectedYear = year.year"
        >
          <span class="timeline-year-num">{{ year.year }}</span>
          <strong>{{ year.ganZhi }}</strong>
          <span class="timeline-year-god">{{ year.shiShen || '—' }}</span>
          <em>虚岁 {{ year.age }}</em>
          <i v-if="year.isCurrent" class="timeline-now">今</i>
        </button>
      </div>
      <div v-if="selectedYearView" class="timeline-year-note">
        <span>
          <strong>{{ selectedYearView.year }} {{ selectedYearView.ganZhi }}</strong>
          · 天干十神「{{ selectedYearView.shiShen || '—' }}」 · 虚岁 {{ selectedYearView.age }}
        </span>
        <span>流年只标干支与日主十神结构，不单独断吉凶。</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown, Database, Gauge } from 'lucide-vue-next'

/**
 * 本次送入模型的证据清单与上下文预算（借鉴 mingyu prompt-evidence 的「先算后提示、证据可见」
 * 与 taibu prompt-builder/model-context 的预算思路，按 Augur 数据结构重写）。
 */
interface EvidenceData {
  mode?: string
  evidence?: {
    mode?: string
    facts?: Array<{ kind?: string; title?: string; summary?: string }>
    masters?: Array<{ masterId?: string; name?: string; excerpt?: string }>
    passages?: Array<{ book?: string; loc?: string; text?: string }>
    context?: string
    historyCount?: number
    question?: string
    followUpQuestion?: string
  }
  budget?: {
    questionChars?: number
    contextChars?: number
    masterChars?: number
    passageChars?: number
    historyChars?: number
    totalChars?: number
    estimatedTokens?: number
  }
}

const props = defineProps<{ data: EvidenceData }>()
const open = ref(false)
const evidence = computed(() => props.data?.evidence ?? {})
const budget = computed(() => props.data?.budget ?? {})
const segments = computed(() => {
  const b = budget.value
  return [
    { key: 'question', label: '问题/追问', value: b.questionChars ?? 0 },
    { key: 'context', label: '补充上下文', value: b.contextChars ?? 0 },
    { key: 'masters', label: '两师摘要', value: b.masterChars ?? 0 },
    { key: 'passages', label: '古籍片段', value: b.passageChars ?? 0 },
    { key: 'history', label: '对话历史', value: b.historyChars ?? 0 },
  ]
})
const totalChars = computed(() => {
  const sum = segments.value.reduce((total, item) => total + item.value, 0)
  return Math.max(1, budget.value.totalChars ?? sum)
})
const summary = computed(() => {
  const parts: string[] = []
  if (budget.value.estimatedTokens) parts.push(`约 ${budget.value.estimatedTokens.toLocaleString()} tokens`)
  if ((evidence.value.passages?.length ?? 0) > 0) parts.push(`古籍 ${evidence.value.passages?.length} 则`)
  if ((evidence.value.masters?.length ?? 0) > 0) parts.push(`两师 ${evidence.value.masters?.length} 位`)
  if (evidence.value.historyCount) parts.push(`历史 ${evidence.value.historyCount} 条`)
  return parts.join(' · ')
})
const isFollowUp = computed(() => (props.data?.mode ?? evidence.value.mode) === 'followup')
</script>

<template>
  <section class="ai-evidence" :class="{ 'is-open': open }">
    <button type="button" class="ai-evidence-head" :aria-expanded="open" @click="open = !open">
      <Database :size="14" aria-hidden="true" />
      <strong>本次证据与上下文</strong>
      <span v-if="isFollowUp" class="ai-evidence-tag">追问轮</span>
      <span class="ai-evidence-summary">{{ summary }}</span>
      <ChevronDown class="ai-evidence-chevron" :size="15" aria-hidden="true" />
    </button>
    <div v-show="open" class="ai-evidence-body">
      <div class="ai-budget">
        <div class="ai-budget-title">
          <Gauge :size="13" aria-hidden="true" />
          <span>上下文预算</span>
          <em>约 {{ (budget.estimatedTokens ?? 0).toLocaleString() }} tokens（按字符估算，非计费口径）</em>
        </div>
        <div class="ai-budget-bar" aria-hidden="true">
          <span
            v-for="seg in segments"
            v-show="seg.value > 0"
            :key="seg.key"
            :class="`is-${seg.key}`"
            :style="{ width: `${Math.max(2, (seg.value / totalChars) * 100)}%` }"
            :title="`${seg.label} ${seg.value} 字`"
          />
        </div>
        <ul class="ai-budget-legend">
          <li v-for="seg in segments" :key="seg.key">
            <i :class="`is-${seg.key}`" aria-hidden="true" />{{ seg.label }} {{ seg.value }} 字
          </li>
        </ul>
      </div>

      <div v-if="evidence.question" class="ai-evidence-section">
        <h4>送入模型的问题</h4>
        <p>{{ evidence.question }}</p>
        <p v-if="evidence.followUpQuestion" class="ai-evidence-follow">本轮追问：{{ evidence.followUpQuestion }}</p>
      </div>
      <div v-if="evidence.context" class="ai-evidence-section">
        <h4>补充上下文</h4>
        <p>{{ evidence.context }}</p>
      </div>
      <div v-if="evidence.facts?.length" class="ai-evidence-section">
        <h4>盘面事实（确定性内核）</h4>
        <ul class="ai-evidence-list">
          <li v-for="(fact, index) in evidence.facts" :key="index">
            <strong>{{ fact.title || fact.kind }}</strong>
            <span>{{ fact.summary }}</span>
          </li>
        </ul>
      </div>
      <div v-if="evidence.masters?.length" class="ai-evidence-section">
        <h4>两师摘要</h4>
        <blockquote v-for="(master, index) in evidence.masters" :key="index">
          <strong>{{ master.name || master.masterId }}</strong>
          <span>{{ master.excerpt }}</span>
        </blockquote>
      </div>
      <div v-if="evidence.passages?.length" class="ai-evidence-section">
        <h4>古籍片段（可用工具再核对）</h4>
        <ul class="ai-evidence-list is-passages">
          <li v-for="(passage, index) in evidence.passages" :key="index">
            <strong>《{{ passage.book }}》{{ passage.loc }}</strong>
            <span>{{ passage.text }}</span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { getToolName } from 'ai'
import { BookOpen, Calculator, CheckCircle2, ChevronDown, CircleAlert, LoaderCircle, Sparkles, Wrench, XCircle } from 'lucide-vue-next'

/**
 * 工具步骤卡（借鉴 vercel/chatbot ai-elements/tool.tsx 状态徽章 + 参数/结果折叠，
 * 参考 nuxt-chat-vue/MessageContent.vue 的 tool part 分发与 augur 主题重写为 Vue）。
 */
const props = defineProps<{ part: Record<string, unknown> }>()
const open = ref(false)

const rawName = computed(() => {
  try {
    return getToolName(props.part as never) || String(props.part.toolName ?? '')
  } catch {
    return String(props.part.toolName ?? '')
  }
})
const state = computed(() => String(props.part.state ?? 'input-available'))
const running = computed(() => ['input-streaming', 'input-available', 'approval-requested'].includes(state.value))
const failed = computed(() => state.value === 'output-error' || state.value === 'output-denied')
const done = computed(() => state.value === 'output-available')

const meta = computed(() => {
  switch (rawName.value) {
    case 'calculate-bazi':
    case 'baziTool':
      return { label: '复核子平八字', icon: Calculator, kind: 'chart' }
    case 'calculate-ziwei':
    case 'ziweiTool':
      return { label: '复核紫微斗数', icon: Sparkles, kind: 'chart' }
    case 'calculate-meihua':
    case 'meihuaTool':
      return { label: '复核梅花卦', icon: Calculator, kind: 'chart' }
    case 'search-classics':
    case 'corpusTool':
      return { label: '查阅古籍原文', icon: BookOpen, kind: 'classics' }
    default:
      return { label: rawName.value ? `调用 ${rawName.value}` : '调用工具', icon: Wrench, kind: 'other' }
  }
})
const statusLabel = computed(() => (running.value ? '进行中' : failed.value ? (state.value === 'output-denied' ? '未允许' : '失败') : done.value ? '完成' : '等待'))
const input = computed<Record<string, unknown>>(() => {
  const value = props.part.input
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
})
const inputEntries = computed(() => {
  const labels: Record<string, string> = {
    date: '日期',
    time: '时间',
    gender: '性别',
    longitude: '经度',
    at: '起卦时间',
    question: '问题',
    query: '检索词',
    books: '书目',
    limit: '条数',
  }
  return Object.entries(input.value)
    .filter(([key]) => key in labels)
    .map(([key, value]) => {
      let text = String(value ?? '')
      if (key === 'gender') text = value === 'male' ? '男' : value === 'female' ? '女' : '未知'
      else if (key === 'at' && typeof value === 'number') text = new Date(value).toLocaleString('zh-CN', { hour12: false })
      else if (Array.isArray(value)) text = value.length ? value.join('、') : '全部'
      return { key, label: labels[key]!, text }
    })
})
const output = computed(() => {
  const value = props.part.output
  if (!value || typeof value !== 'object') return null
  return value as { ok?: boolean; summary?: string; count?: number; passages?: Array<{ book?: string; loc?: string; text?: string }>; preview?: string }
})
const errorText = computed(() => String(props.part.errorText ?? (failed.value ? '工具执行失败' : '')))
const prettyInput = computed(() => {
  try {
    return JSON.stringify(props.part.input ?? {}, null, 2)
  } catch {
    return '{}'
  }
})
</script>

<template>
  <article class="ai-tool-card" :class="{ 'is-running': running, 'is-done': done, 'is-error': failed, 'is-open': open }">
    <button type="button" class="ai-tool-head" :aria-expanded="open" @click="open = !open">
      <span class="ai-tool-icon" aria-hidden="true">
        <component :is="meta.icon" :size="15" />
      </span>
      <span class="ai-tool-name">{{ meta.label }}</span>
      <span class="ai-tool-id">{{ rawName }}</span>
      <span class="ai-tool-status">
        <LoaderCircle v-if="running" class="ai-spin" :size="13" aria-hidden="true" />
        <CheckCircle2 v-else-if="done" :size="13" aria-hidden="true" />
        <XCircle v-else-if="failed" :size="13" aria-hidden="true" />
        <CircleAlert v-else :size="13" aria-hidden="true" />
        {{ statusLabel }}
      </span>
      <ChevronDown class="ai-tool-chevron" :size="15" aria-hidden="true" />
    </button>
    <div v-show="open" class="ai-tool-body">
      <div v-if="inputEntries.length" class="ai-tool-section">
        <h4>传入参数</h4>
        <dl class="ai-tool-kv">
          <template v-for="entry in inputEntries" :key="entry.key">
            <dt>{{ entry.label }}</dt>
            <dd>{{ entry.text }}</dd>
          </template>
        </dl>
      </div>
      <pre v-else class="ai-tool-code">{{ prettyInput }}</pre>
      <div v-if="output" class="ai-tool-section">
        <h4>复核结果</h4>
        <p v-if="output.summary" class="ai-tool-summary">{{ output.summary }}</p>
        <ul v-else-if="output.passages?.length" class="ai-tool-passages">
          <li v-for="(item, i) in output.passages" :key="i">
            <strong>《{{ item.book }}》{{ item.loc }}</strong>
            <span>{{ item.text }}</span>
          </li>
        </ul>
        <pre v-else class="ai-tool-code">{{ output.preview || JSON.stringify(output, null, 2) }}</pre>
      </div>
      <p v-if="failed && errorText" class="ai-tool-error">{{ errorText }}</p>
      <p v-if="running" class="ai-tool-running-note">工具正在复核，请稍候…</p>
    </div>
  </article>
</template>

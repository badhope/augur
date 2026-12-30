<script setup lang="ts">
import { computed } from 'vue'
import { renderArticleMarkdown } from '~/utils/markdown'
import { extractQuotedFollowup } from '~/utils/aiConsult'

interface SnapshotTool {
  name: string
  label: string
  state: string
}
interface SnapshotTurn {
  role: 'user' | 'assistant'
  text: string
  meta?: { mode?: string; model?: string | null; durationMs?: number; passageCount?: number; fallbackUsed?: boolean }
  tools?: SnapshotTool[]
  evidence?: { mode?: string; evidence?: any; budget?: any }
}
interface SnapshotView {
  version: number
  question: string
  createdAt: string
  includeEvidence: boolean
  summary?: { title: string; tags: string[] }
  turns: SnapshotTurn[]
}
interface SharePayload {
  snapshot: SnapshotView
  createdAt: string
  expiresAt: string | null
}

const route = useRoute()
const token = String(route.params.token ?? '')
const { data: res, error } = await useFetch<{ ok: boolean; data: SharePayload }>(
  `/api/consult/shares/${encodeURIComponent(token)}`,
  { key: `consult-share-${token}` },
)
const payload = computed(() => res.value?.data ?? null)
const snapshot = computed(() => payload.value?.snapshot ?? null)
const status = computed(() => (error.value ? Number(error.value.statusCode ?? 404) : 200))
if (import.meta.server) setResponseStatus(status.value === 404 ? 404 : 200)

useHead({
  title: computed(() =>
    snapshot.value ? `${snapshot.value.question.slice(0, 24)} · 只读 AI 会诊快照` : '只读 AI 会诊快照',
  ),
  meta: [
    { name: 'robots', content: 'noindex, nofollow, noarchive' },
    { name: 'description', content: 'Augur AI 会诊只读快照：当前选中的问答正文，已脱敏，不含出生日期与账号信息。' },
  ],
})

function quotesOf(text: string): string[] {
  return extractQuotedFollowup(text).quotes
}
function bodyOf(text: string): string {
  return extractQuotedFollowup(text).body
}
function toolStateLabel(state: string): string {
  const value = state.toLowerCase()
  if (value.includes('error') || value === 'output-error') return '未完成'
  if (value === 'output-available' || value === 'result') return '已复核'
  if (value.includes('streaming') || value.includes('available')) return '调用中'
  return state || '已调用'
}
function expiryText(value: string | null): string {
  if (!value) return '永久有效'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '有效期未知'
  return `有效期至 ${date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}`
}
</script>

<template>
  <div class="container reading-wrap consult-snapshot-page">
    <div v-if="error || !snapshot" class="empty-state" style="margin-top: 60px">
      <strong>这份会诊快照已撤销、过期或链接有误</strong>
      <p>只读链接可能已被提问者停止分享，或超过了有效期。</p>
      <div style="margin-top: 18px">
        <NuxtLink to="/divine" class="btn btn-primary">我也问一件事</NuxtLink>
      </div>
    </div>

    <template v-else>
      <header class="reading-head consult-snapshot-head">
        <div class="reading-meta-row">
          <span class="tag tag-red">只读 AI 会诊快照</span>
          <span class="tag">AI 辅助 · 仅供传统文化研究与个人反思</span>
          <span v-for="tag in snapshot.summary?.tags ?? []" :key="tag" class="tag tag-jade">{{ tag }}</span>
        </div>
        <h1 class="reading-question">{{ snapshot.question }}</h1>
        <div class="reading-submeta">
          <span>生成于 {{ new Date(snapshot.createdAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) }}</span>
          <span>{{ expiryText(payload?.expiresAt ?? null) }}</span>
          <span>公开只读 · 不含出生日期、账号与反馈</span>
        </div>
      </header>

      <section class="report-section">
        <div class="agent-box ai-consult-box consult-snapshot-box">
          <div class="agent-head">
            <div>
              <span class="agent-kicker">AI 会诊快照</span>
              <h2 class="agent-title">会诊记录</h2>
              <p class="agent-sub">以下为提问者主动公开的只读快照，仅包含当前选中的会诊回答版本；页面不可编辑、不写入任何数据。</p>
            </div>
          </div>
          <div class="ai-consult-body consult-snapshot-body">
            <template v-for="(turn, index) in snapshot.turns" :key="`${turn.role}-${index}`">
              <div v-if="turn.role === 'user'" class="ai-followup-bubble consult-snapshot-user">
                <div class="ai-followup-head"><strong>追问</strong></div>
                <blockquote v-for="(quote, qi) in quotesOf(turn.text)" :key="qi" class="ai-followup-quote">{{ quote }}</blockquote>
                <p class="ai-followup-text">{{ bodyOf(turn.text) }}</p>
              </div>
              <div v-else class="ai-past-turn consult-snapshot-turn">
                <span class="ai-past-kicker">AI 会诊</span>
                <div class="ai-past-answer" v-html="renderArticleMarkdown(turn.text)" />
                <div v-if="turn.tools?.length" class="ai-snapshot-tools">
                  <span v-for="(tool, ti) in turn.tools" :key="ti" class="ai-snapshot-tool">
                    {{ tool.label }}<em>{{ toolStateLabel(tool.state) }}</em>
                  </span>
                </div>
                <AiEvidencePanel v-if="turn.evidence" :data="turn.evidence" />
                <div v-if="turn.meta" class="ai-past-meta">
                  <span>{{ turn.meta.mode === 'local' ? '本地规则整理' : (turn.meta.model ?? 'Mastra 模型').split('/').pop() }}</span>
                  <span v-if="turn.meta.durationMs">用时 {{ ((turn.meta.durationMs ?? 0) / 1000).toFixed(1) }}s</span>
                  <span v-if="turn.meta.passageCount">参考古籍 {{ turn.meta.passageCount }} 则</span>
                  <span v-if="turn.meta.fallbackUsed" class="ai-past-fallback">模型不可用，已降级为本地规则整理</span>
                </div>
              </div>
            </template>
          </div>
        </div>
      </section>

      <p class="consult-snapshot-foot">
        本快照由提问者主动公开，内容仅供传统文化研究与个人反思，不构成医疗、法律或投资建议。
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import { copyText } from '~/utils/browser'
import { citationBookMap, citationHref } from '~/utils/citation'
import type { PosterReadingInput } from '~/utils/reportPoster'
import { renderArticleMarkdown, renderArticleMarkdownCached } from '~/utils/markdown'
import {
  MAX_CONSULT_QUEUE,
  appendConsultQuote,
  consultToolLabel,
  dequeueConsultQueue,
  enqueueConsultQueue,
  extractQuotedFollowup,
  mergeConsultBranchVersion,
  removeConsultQueueItem,
  parseConsultError,
  replaceConsultBranchMessage,
  sliceConsultPartsAfterReset,
  stripMarkdownForSpeech,
} from '~/utils/aiConsult'
import {
  buildAiConsultExportJson,
  buildAiConsultExportMarkdown,
  type ConsultExportBranchVersion,
  type ConsultExportMessage,
} from '~/utils/aiConsultExport'
import { DefaultChatTransport, getToolName, isTextUIPart, isToolUIPart, type UIMessage } from 'ai'
import { useChat } from '@ai-sdk/vue'
import {
  CONSULT_REWRITE_PRESETS,
  CONSULT_REWRITE_LABEL,
  buildConsultSummary,
  extractMarkdownHeadings,
  normalizeConsultSearchQuery,
  parseConsultQuotesWithSource,
  validateConsultAttachment,
  formatConsultModelStats,
  buildConsultContextNotesText,
  consultContextNotesStorageKey,
  consultDraftStorageKey,
  sanitizeConsultContextNotes,
  type ConsultContextNote,
  type ConsultAttachment,
  type ConsultRewriteMode,
  type MarkdownHeading,
} from '~/utils/aiConsultExtras'
import { useEventListener } from '@vueuse/core'
import { onBeforeRouteLeave } from 'vue-router'
import { ArrowDown, ChevronDown, ChevronUp, Columns2, ListOrdered, NotebookPen, Paperclip, RotateCcw, Search, Undo2, X } from 'lucide-vue-next'

interface ChartFactView {
  kind: string
  title: string
  summary: string
  fields: Record<string, string | number | string[]>
}

interface SectionView {
  key: string
  title: string
  lines: string[]
}

interface CitationView {
  book: string
  loc?: string
  text: string
  origin: string
  verification: string
}

interface AnswerView {
  id: string
  masterId: string
  mode: string
  text: string
  sections: SectionView[]
  facts: ChartFactView[]
  citations: CitationView[]
  notice?: string
  fallbackReason?: string
}

interface FollowUpItem {
  id: string
  question: string
  domain: string
  createdAt: string
  match: {
    id: string
    request: { question: string; domain: string; askedAt: number }
    masterIds: string[]
    answers: AnswerView[]
  }
}

interface ClaimView {
  id: string
  readingId: string
  masterId: string
  text: string
  dueAt: string
  createdAt: string
  status: 'pending' | 'hit' | 'miss' | 'unknown'
  resolvedAt: string | null
}

interface DetailView {
  id: string
  question: string
  domain: string
  createdAt: string
  askedGanzhi?: {
    pillars: { year: string; month: string; day: string; hour: string }
    dayGan: string
    dayWuxing: string
  } | null
  match: {
    id: string
    request: {
      question: string
      domain: string
      askedAt: number
      birth?: { date: string; time: string; gender?: string; longitude?: number }
    }
    masterIds: string[]
    answers: AnswerView[]
  }
  claims: ClaimView[]
  vote: { choice: 'a' | 'b' | 'draw' | null; counts: { a: number; b: number; draw: number } }
  owner: boolean
  canShare: boolean
  share: { token: string; path: string } | null
}

const route = useRoute()
const id = String(route.params.id ?? '')
const { data: res, error, refresh } = await useFetch<{ ok: boolean; data: DetailView }>(`/api/readings/${id}`, {
  key: `reading-${id}`,
})
const detail = computed(() => res.value?.data ?? null)
if ((error.value || !detail.value) && useRequestEvent()) setResponseStatus(useRequestEvent()!, 404)
const { data: followUpRes, refresh: refreshFollowUps } = await useFetch<{
  ok: boolean
  data: { items: FollowUpItem[]; remaining: number; limit: number }
}>(`/api/readings/${id}/followups`, { key: `reading-followups-${id}` })
const followUps = computed(() => followUpRes.value?.data.items ?? [])
const followUpRemaining = computed(() => followUpRes.value?.data.remaining ?? 3)
const followUpLimit = computed(() => followUpRes.value?.data.limit ?? 3)
const followUpQuestion = ref('')
const followUpBusy = ref(false)
const followUpError = ref('')
const { data: libraryBooks } = await useFetch<{ ok: boolean; data: { books: Array<{ id: string; title: string }> } }>('/api/library/books')
const citationBookIds = computed(() => citationBookMap(libraryBooks.value?.data.books ?? []))

// 两师改为页签切换：一次只展开一位先生，字号和行距才能真正放大
const activeMasterIndex = ref(0)
const activeAnswer = computed(() => detail.value?.match.answers[activeMasterIndex.value] ?? null)
const activeSections = computed(() => {
  const answer = activeAnswer.value
  const pick = (key: string) => answer?.sections.find((section) => section.key === key) ?? null
  return {
    duan: pick('duan'),
    pan: pick('pan'),
    ju: pick('ju'),
    yan: pick('yan'),
    xing: pick('xing'),
  }
})
watch(() => detail.value?.id, () => {
  activeMasterIndex.value = 0
})

useHead({
  title: computed(() => (detail.value ? `${detail.value.question.slice(0, 24)} · 问事报告` : '问事报告')),
  meta: computed(() => [
    { name: 'robots', content: 'noindex' },
    ...(detail.value ? [{ name: 'description', content: `${domainLabel(detail.value.domain)}问事报告：盘面事实、两师会诊、古籍引文与应验簿。` }] : []),
  ]),
})

const notice = computed(() => detail.value?.match.answers.find((a) => a.notice)?.notice ?? '')
const uniqueFacts = computed(() => {
  const map = new Map<string, ChartFactView>()
  for (const answer of detail.value?.match.answers ?? []) {
    for (const fact of answer.facts) if (!map.has(fact.kind)) map.set(fact.kind, fact)
  }
  return [...map.values()]
})

const allCitations = computed(() => {
  const seen = new Set<string>()
  const list: Array<CitationView & { masterId: string }> = []
  for (const answer of detail.value?.match.answers ?? []) {
    for (const citation of answer.citations) {
      const key = `${citation.book}|${citation.loc ?? ''}|${citation.text}`
      if (seen.has(key)) continue
      seen.add(key)
      list.push({ ...citation, masterId: answer.masterId })
    }
  }
  return list
})

const tocItems = computed(() => {
  const items: Array<{ id: string; label: string }> = []
  if (uniqueFacts.value.length) items.push({ id: 'facts', label: '盘面速览' })
  items.push({ id: 'ai-consult', label: 'AI 会诊' })
  items.push({ id: 'masters', label: '两师会诊' })
  items.push({ id: 'followups', label: '同一盘追问' })
  if (allCitations.value.length) items.push({ id: 'citations', label: '古籍引文' })
  items.push({ id: 'claims', label: '可验证断言' })
  items.push({ id: 'vote', label: '投票' })
  return items
})

const activeToc = ref('')
let tocObserver: IntersectionObserver | null = null

function setupTocObserver() {
  tocObserver?.disconnect()
  const sections = tocItems.value
    .map((item) => document.getElementById(item.id))
    .filter((el): el is HTMLElement => Boolean(el))
  if (!sections.length) return
  activeToc.value = sections[0]!.id
  tocObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (visible[0]?.target.id) activeToc.value = visible[0].target.id
    },
    { rootMargin: '-32% 0px -55% 0px', threshold: 0 },
  )
  sections.forEach((section) => tocObserver!.observe(section))
}

onMounted(async () => {
  nextTick(setupTocObserver)
  // 客户端挂载后再恢复：优先服务端加密保存的多轮对话与反馈，其次本机 sessionStorage；避免 SSR hydration mismatch
  try {
    const savedModel = localStorage.getItem('augur-ai-consult-model')
    if (savedModel) aiConsultModel.value = savedModel
  } catch {
    /* 隐私模式忽略 */
  }
  try {
    const savedDraft = sessionStorage.getItem(consultDraftStorageKey(id))
    if (savedDraft && !aiConsultFollowupInput.value) aiConsultFollowupInput.value = savedDraft.slice(0, 1000)
  } catch {
    /* 隐私模式忽略 */
  }
  try {
    const rawNotes = localStorage.getItem(consultContextNotesStorageKey())
    if (rawNotes) aiConsultContextNotes.value = sanitizeConsultContextNotes(JSON.parse(rawNotes))
  } catch {
    /* 本机背景速记损坏时忽略 */
  }
  if (detail.value && aiConsultMessages.value.length === 0) {
    let restored: ConsultUiMessage[] = []
    let restoredFeedback: Record<string, 'up' | 'down'> = {}
    let restoredBranches: Record<string, ConsultUiMessage[]> = {}
    try {
      const remote = await $fetch<{
        ok: boolean
        data?: {
          messages?: ConsultUiMessage[]
          feedback?: Record<string, string>
          branches?: Record<string, ConsultUiMessage[]>
        }
      }>(`/api/readings/${id}/ai-consult`)
      if (Array.isArray(remote?.data?.messages) && remote.data.messages.length > 0) {
        restored = remote.data.messages
        restoredFeedback = sanitizeAiConsultFeedback(remote.data.feedback)
        restoredBranches = sanitizeAiConsultBranches(remote.data.branches)
      }
    } catch {
      /* 匿名/离线或接口失败时回退本机缓存 */
    }
    if (!restored.length) {
      const cached = readAiConsultCache()
      restored = cached.messages
      restoredFeedback = cached.feedback
      restoredBranches = cached.branches
    }
    if (restored.length) {
      aiConsultMessages.value = restored
      aiConsultFeedback.value = restoredFeedback
      aiConsultBranches.value = restoredBranches
      nextTick(scheduleAiJumpLatestUpdate)
    }
  }
  aiSpeakSupported.value =
    typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
  setupAiConsultChannel()
  void loadAiConsultModels()
  scheduleAiJumpLatestUpdate()
  // 报告就绪后自动发起一次流式 AI 会诊（同一标签页会话内缓存结果，刷新不重复消耗模型）
  setTimeout(() => {
    if (detail.value && aiConsultState.value === 'idle' && !aiConsultStreaming.value) void runAiConsult(false)
  }, 180)
})
watch(tocItems, () => nextTick(setupTocObserver), { deep: true })
onBeforeUnmount(() => {
  tocObserver?.disconnect()
  stopAiConsultTimer()
  if (aiConsultCopiedTimer) {
    clearTimeout(aiConsultCopiedTimer)
    aiConsultCopiedTimer = null
  }
  if (aiConsultSyncTimer) {
    clearTimeout(aiConsultSyncTimer)
    aiConsultSyncTimer = null
  }
  if (aiConsultTranscriptTimer) {
    clearTimeout(aiConsultTranscriptTimer)
    aiConsultTranscriptTimer = null
  }
  if (aiJumpRaf) {
    cancelAnimationFrame(aiJumpRaf)
    aiJumpRaf = 0
  }
  stopAiSpeak()
  dismissAiConsultUndo()
  clearAiConsultRecovery()
  clearAiConsultSearchHighlights()
  if (aiConsultChannel) {
    try {
      aiConsultChannel.close()
    } catch {
      /* ignore */
    }
    aiConsultChannel = null
  }
  try {
    aiConsultStop()
  } catch {
    /* chat 未启动时忽略 */
  }
})

const copied = ref(false)
const sharing = ref(false)
const shareError = ref('')
const requestOrigin = useRequestURL().origin
const shareUrl = computed(() => (detail.value?.share?.path ? new URL(detail.value.share.path, requestOrigin).href : ''))

const posterReading = computed<PosterReadingInput | null>(() => {
  const d = detail.value
  if (!d) return null
  return {
    question: d.question,
    domain: d.domain,
    createdAt: d.createdAt,
    askedGanzhi: d.askedGanzhi ?? null,
    notice: notice.value,
    facts: uniqueFacts.value.map((fact) => ({ kind: fact.kind, title: fact.title, summary: fact.summary })),
    answers: d.match.answers.map((answer) => ({
      id: answer.id,
      masterId: answer.masterId,
      sections: answer.sections,
      ...(answer.fallbackReason ? { fallbackReason: answer.fallbackReason } : {}),
    })),
    citations: allCitations.value.map((citation) => ({
      book: citation.book,
      ...(citation.loc ? { loc: citation.loc } : {}),
      text: citation.text,
      masterId: citation.masterId,
    })),
    claims: d.claims.map((claim) => ({
      id: claim.id,
      masterId: claim.masterId,
      text: claim.text,
      dueAt: claim.dueAt,
      status: claim.status,
    })),
    ...(shareUrl.value ? { shareUrl: shareUrl.value } : {}),
  }
})

function selectShareInput(event: Event) {
  const input = event.target as HTMLInputElement | null
  input?.select()
}
async function copyShareLink() {
  if (!detail.value || sharing.value) return
  sharing.value = true
  shareError.value = ''
  try {
    let path = detail.value.share?.path
    if (!path) {
      const payload = await $fetch<{ ok: boolean; data: { token: string; path: string } }>(`/api/readings/${id}/share`, {
        method: 'POST',
      })
      detail.value.share = { token: payload.data.token, path: payload.data.path }
      path = payload.data.path
    }
    const url = new URL(path, window.location.origin).href
    if (await copyText(url)) {
      copied.value = true
      setTimeout(() => (copied.value = false), 1800)
    } else {
      window.prompt('请复制这份只读分享链接', url)
    }
  } catch (error) {
    shareError.value = errorMessage(error, '生成分享链接失败，请稍后再试')
  } finally {
    sharing.value = false
  }
}

async function revokeShare() {
  if (!detail.value || sharing.value) return
  sharing.value = true
  shareError.value = ''
  try {
    await $fetch(`/api/readings/${id}/share`, { method: 'DELETE' })
    detail.value.share = null
    copied.value = false
  } catch (error) {
    shareError.value = errorMessage(error, '停止分享失败，请稍后再试')
  } finally {
    sharing.value = false
  }
}

function printReport() {
  window.print()
}

const updatingClaim = ref<string | null>(null)
const claimError = ref('')
async function updateClaim(claim: ClaimView, status: ClaimView['status']) {
  if (updatingClaim.value || claim.status === status) return
  updatingClaim.value = claim.id
  claimError.value = ''
  try {
    await $fetch(`/api/ledger/${claim.id}`, { method: 'PATCH', body: { status } })
    claim.status = status
    claim.resolvedAt = status === 'pending' ? null : new Date().toISOString()
  } catch (error) {
    claimError.value = errorMessage(error, '回填失败，请稍后再试')
  } finally {
    updatingClaim.value = null
  }
}

const voting = ref(false)
const voteError = ref('')
async function vote(choice: 'a' | 'b' | 'draw') {
  if (voting.value || !detail.value) return
  voting.value = true
  voteError.value = ''
  try {
    await $fetch(`/api/readings/${id}/vote`, { method: 'POST', body: { choice } })
    await refresh()
  } catch (error) {
    voteError.value = errorMessage(error, '投票失败，请稍后再试')
  } finally {
    voting.value = false
  }
}

interface ConsultDoneMeta {
  traceId?: string
  mode?: 'mastra' | 'local' | string
  model?: string | null
  durationMs?: number
  hiddenReasoningChars?: number
  toolCalls?: string[]
  toolErrors?: number
  steps?: number
  tokens?: number | null
  passageCount?: number
  fallbackUsed?: boolean
  promptVersion?: string
  rewriteMode?: string
  coolingSkipped?: string[]
  protocol?: string
}

interface ConsultModelState {
  model: string
  status: 'ready' | 'cooldown' | 'unknown'
  cooldownUntil: number | null
  failures?: number
  stats?: { attempts: number; successes: number; failures: number; avgDurationMs: number; successRate: number } | null
}

type ConsultUiData = {
  'consult-status': { stage: string; message: string; model?: string | null }
  'consult-thinking': { chars: number }
  'consult-meta': {
    traceId?: string
    masterA?: string
    masterB?: string
    passageCount?: number
    configuredModels?: string[]
    preferredModel?: string | null
    promptVersion?: string
    rewriteMode?: string
    coolingSkipped?: string[]
    forcedModel?: string | null
  }
  'consult-reset': { message: string }
  'consult-done': ConsultDoneMeta
  'consult-error': { message: string }
  'consult-evidence': {
    mode?: string
    evidence?: {
      mode?: string
      facts?: Array<{ kind?: string; title?: string; summary?: string }>
      masters?: Array<{ masterId?: string; name?: string; excerpt?: string }>
      passages?: Array<{ book?: string; loc?: string; text?: string }>
      context?: string
      historyCount?: number
      historyCompressed?: boolean
      question?: string
      followUpQuestion?: string
      attachments?: Array<{ name?: string; chars?: number }>
      rewriteMode?: string
      promptVersion?: string
    }
    budget?: {
      questionChars?: number
      contextChars?: number
      masterChars?: number
      passageChars?: number
      historyChars?: number
      attachmentChars?: number
      totalChars?: number
      estimatedTokens?: number
      historyRawCount?: number
      historyRawChars?: number
      historyCompressed?: boolean
      truncated?: boolean
    }
    promptVersion?: string
    rewriteMode?: string
  }
}
type ConsultUiMessage = UIMessage<unknown, ConsultUiData>

const aiConsultCacheKey = computed(() => `augur-ai-consult-v2:${id}`)
const aiConsultStatusStage = ref('')
const aiConsultStatusMessage = ref('')
const aiConsultApiError = ref('')
const aiConsultThinkingChars = ref(0)
const aiConsultElapsed = ref(0)
const aiConsultCopiedId = ref('')
const aiConsultTranscriptCopied = ref(false)
const appToast = useAppToast()
const AsyncAiConsultExportDialog = defineAsyncComponent(() => import('~/components/ai/AiConsultExportDialog.vue'))
const AsyncAiConsultShareDialog = defineAsyncComponent(() => import('~/components/ai/AiConsultShareDialog.vue'))
const AsyncAiConsultCompareDialog = defineAsyncComponent(() => import('~/components/ai/AiConsultCompareDialog.vue'))
const aiConsultFeedback = ref<Record<string, 'up' | 'down'>>({})
const aiConsultBranches = ref<Record<string, ConsultUiMessage[]>>({})
const aiSpeakSupported = ref(false)
const aiSpeakingId = ref('')
let speechUtterance: SpeechSynthesisUtterance | null = null
const aiConsultModels = ref<string[]>([])
const aiConsultModel = ref('')
const aiConsultModelStates = ref<ConsultModelState[]>([])
const aiConsultExportOpen = ref(false)
const aiConsultShareOpen = ref(false)
const aiConsultCompareOpen = ref(false)
const aiConsultFollowupInput = ref('')
const aiConsultContextNotes = ref<ConsultContextNote[]>([])
const aiConsultContextOpen = ref(false)
const aiConsultContextDraft = ref('')
const aiConsultContextError = ref('')
const aiConsultContextActiveCount = computed(() => aiConsultContextNotes.value.filter((item) => item.enabled !== false).length)
const aiConsultExportIncludeDetails = ref(false)
const aiConsultExportIncludeAllVersions = ref(false)
// M2-05 纯文本附件（TXT/MD ≤20KB）
const aiConsultAttachments = ref<ConsultAttachment[]>([])
const aiConsultAttachmentError = ref('')
const aiConsultFileInputRef = ref<HTMLInputElement | null>(null)
// M2-03 受控改写预设
const aiConsultRewriteMode = ref<ConsultRewriteMode | null>(null)
const aiConsultRewriteSource = ref('')
// M2-01 会话内查找 / M2-02 大纲
const aiConsultSearchOpen = ref(false)
const aiConsultSearchQuery = ref('')
const aiConsultSearchIndex = ref(0)
const aiConsultSearchTotal = ref(0)
const aiConsultSearchInputRef = ref<HTMLInputElement | null>(null)
let aiConsultSearchRanges: Range[] = []
// M3-04 重新会诊 8 秒撤销
const aiConsultUndoSnapshot = ref<{
  messages: ConsultUiMessage[]
  feedback: Record<string, 'up' | 'down'>
  branches: Record<string, ConsultUiMessage[]>
} | null>(null)
const aiConsultUndoSeconds = ref(0)
let aiConsultUndoTimer: ReturnType<typeof setInterval> | null = null
let aiConsultUndoClearTimer: ReturnType<typeof setTimeout> | null = null
// M2-07 多标签页同步
const aiConsultTabId = `tab-${Math.random().toString(36).slice(2, 10)}`
let aiConsultChannel: BroadcastChannel | null = null
let aiConsultSuppressBroadcast = false
let aiConsultApplyingRemote = false
// M4-05 屏幕阅读器节流播报
const aiConsultA11yAnnouncement = ref('')
// M1-07 重新生成失败回滚 / M1-03 断线恢复
const aiConsultRecoveryDraft = ref('')
const aiConsultRecoveryAvailable = ref(false)
const aiConsultLastFailedTurn = ref<{ userId: string; text: string; assistantId?: string } | null>(null)
let aiConsultRecoveryTimer: ReturnType<typeof setTimeout> | null = null
const aiFollowupInputRef = ref<HTMLTextAreaElement | null>(null)
const aiConsultQueue = ref<Array<{ id: string; text: string }>>([])
let aiQueueSeq = 0
const aiJumpLatestVisible = ref(false)
let aiJumpRaf = 0
let aiConsultTranscriptTimer: ReturnType<typeof setTimeout> | null = null
let aiConsultTimer: ReturnType<typeof setInterval> | null = null
let aiConsultCopiedTimer: ReturnType<typeof setTimeout> | null = null

function startAiConsultTimer() {
  if (aiConsultTimer) return
  aiConsultTimer = setInterval(() => {
    aiConsultElapsed.value += 1
  }, 1000)
}
function stopAiConsultTimer() {
  if (aiConsultTimer) {
    clearInterval(aiConsultTimer)
    aiConsultTimer = null
  }
}

function sanitizeAiConsultFeedback(raw: unknown): Record<string, 'up' | 'down'> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, 'up' | 'down'> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || key.length > 160) continue
    if (value === 'up' || value === 'down') out[key] = value
    if (Object.keys(out).length >= 80) break
  }
  return out
}

function sanitizeAiConsultBranches(raw: unknown): Record<string, ConsultUiMessage[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, ConsultUiMessage[]> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || key.length > 160 || !Array.isArray(value)) continue
    const versions = value
      .filter(
        (item): item is ConsultUiMessage =>
          Boolean(item) &&
          typeof item === 'object' &&
          (item as { role?: string }).role === 'assistant' &&
          Array.isArray((item as { parts?: unknown }).parts),
      )
      .slice(-8)
    if (!versions.length) continue
    out[key] = versions
    if (Object.keys(out).length >= 16) break
  }
  return out
}

function readAiConsultCache(): {
  messages: ConsultUiMessage[]
  feedback: Record<string, 'up' | 'down'>
  branches: Record<string, ConsultUiMessage[]>
} {
  if (!import.meta.client) return { messages: [], feedback: {}, branches: {} }
  try {
    const raw = sessionStorage.getItem(aiConsultCacheKey.value)
    if (!raw) return { messages: [], feedback: {}, branches: {} }
    const parsed = JSON.parse(raw) as { messages?: ConsultUiMessage[]; feedback?: unknown; branches?: unknown }
    if (!Array.isArray(parsed.messages)) return { messages: [], feedback: {}, branches: {} }
    const assistant = parsed.messages.find((message) => message?.role === 'assistant')
    if (!assistant?.parts?.length) return { messages: [], feedback: {}, branches: {} }
    return {
      messages: parsed.messages.filter((message) => message?.role === 'user' || message?.role === 'assistant'),
      feedback: sanitizeAiConsultFeedback(parsed.feedback),
      branches: sanitizeAiConsultBranches(parsed.branches),
    }
  } catch {
    return { messages: [], feedback: {}, branches: {} }
  }
}

async function loadAiConsultModels() {
  try {
    const res = await $fetch<{
      ok: boolean
      data?: { available?: boolean; models?: string[]; modelStates?: ConsultModelState[] }
    }>('/api/consult/models')
    const models = Array.isArray(res?.data?.models) ? res.data.models : []
    aiConsultModels.value = models
    aiConsultModelStates.value = Array.isArray(res?.data?.modelStates) ? res.data.modelStates : []
    if (aiConsultModel.value && !models.includes(aiConsultModel.value)) aiConsultModel.value = ''
  } catch {
    /* agent 不可用时隐藏模型选择器，保持本地/默认主备回退 */
  }
}

function aiConsultModelState(model: string): ConsultModelState | null {
  return aiConsultModelStates.value.find((item) => item.model === model || item.model.split('/').pop() === model.split('/').pop()) ?? null
}

function aiConsultModelOptionLabel(model: string): string {
  const short = model.split('/').pop() || model
  const state = aiConsultModelState(model)
  if (state?.status === 'cooldown') return `${short}（冷却中 · 可选强制重试）`
  const stats = formatConsultModelStats(state)
  return stats ? `${short}（${stats}）` : short
}

watch(aiConsultModel, (value) => {
  if (!import.meta.client) return
  try {
    if (value) localStorage.setItem('augur-ai-consult-model', value)
    else localStorage.removeItem('augur-ai-consult-model')
  } catch {
    /* ignore */
  }
})

function buildConsultBody(): Record<string, unknown> {
  const current = detail.value
  if (!current) return {}
  const followUpContext = followUps.value
    .slice(0, 3)
    .map((item, index) => `此前追问${index + 1}：${item.question}`)
    .join('\n')
  const body: Record<string, unknown> = { question: current.question, domain: current.domain }
  if (current.match.request.birth) body.birth = current.match.request.birth
  const contextParts: string[] = []
  if (followUpContext) contextParts.push(followUpContext)
  const notesText = buildConsultContextNotesText(aiConsultContextNotes.value)
  if (notesText) contextParts.push(`用户长期背景（本机备忘）：\n${notesText}`)
  if (contextParts.length) body.context = contextParts.join('\n')
  if (aiConsultModel.value) body.model = aiConsultModel.value
  if (aiConsultAttachments.value.length) body.attachments = aiConsultAttachments.value.map((item) => ({ name: item.name, text: item.text }))
  if (aiConsultRewriteMode.value) {
    body.rewriteMode = aiConsultRewriteMode.value
    if (aiConsultRewriteSource.value) body.rewriteSource = aiConsultRewriteSource.value
  }
  return body
}

const aiConsultCompareBaseBody = computed(() => {
  const body = buildConsultBody()
  delete body.model
  delete body.attachments
  delete body.rewriteMode
  delete body.rewriteSource
  return body
})

watch(aiConsultFollowupInput, (value) => {
  if (!import.meta.client) return
  try {
    const key = consultDraftStorageKey(id)
    if (value && value.trim()) sessionStorage.setItem(key, value.slice(0, 1000))
    else sessionStorage.removeItem(key)
  } catch {
    /* 隐私模式忽略 */
  }
})

function persistAiConsultContextNotes() {
  if (!import.meta.client) return
  try {
    localStorage.setItem(consultContextNotesStorageKey(), JSON.stringify(aiConsultContextNotes.value))
  } catch {
    /* 隐私模式忽略 */
  }
}

function addAiConsultContextNote() {
  const text = aiConsultContextDraft.value.replace(/\s+/g, ' ').trim()
  if (!text) {
    aiConsultContextError.value = '请先写一条背景速记'
    return
  }
  if (text.length > 500) {
    aiConsultContextError.value = '单条背景速记最多 500 字'
    return
  }
  if (aiConsultContextNotes.value.length >= 8) {
    aiConsultContextError.value = '最多保存 8 条背景速记，可先删除不用的条目'
    return
  }
  if (aiConsultContextNotes.value.some((item) => item.text === text)) {
    aiConsultContextError.value = '这条背景速记已经存在'
    return
  }
  aiConsultContextNotes.value = [
    ...aiConsultContextNotes.value,
    { id: `note-${Date.now()}-${aiConsultContextNotes.value.length}`, text, enabled: true },
  ]
  aiConsultContextDraft.value = ''
  aiConsultContextError.value = ''
  persistAiConsultContextNotes()
  appToast.success('已保存本机背景速记，启用后下一次追问生效')
}

function toggleAiConsultContextNote(index: number) {
  const target = aiConsultContextNotes.value[index]
  if (!target) return
  aiConsultContextNotes.value = aiConsultContextNotes.value.map((item, i) => (i === index ? { ...item, enabled: item.enabled === false } : item))
  persistAiConsultContextNotes()
}

function removeAiConsultContextNote(index: number) {
  aiConsultContextNotes.value = aiConsultContextNotes.value.filter((_, i) => i !== index)
  aiConsultContextError.value = ''
  persistAiConsultContextNotes()
}

function handleConsultBeforeUnload(event: BeforeUnloadEvent) {
  if (!aiConsultStreaming.value) return
  event.preventDefault()
  event.returnValue = ''
}

useEventListener(window, 'beforeunload', handleConsultBeforeUnload)
onBeforeRouteLeave(() => {
  if (!aiConsultStreaming.value) return true
  return window.confirm('AI 会诊正在生成，离开后本轮可能中断，确定离开吗？')
})

function handleAiConsultData(part: { type?: string; data?: unknown }) {
  const type = String(part?.type ?? '')
  const data = (part?.data ?? {}) as Record<string, unknown>
  if (type === 'data-consult-status') {
    aiConsultStatusStage.value = String(data.stage ?? '')
    aiConsultStatusMessage.value = String(data.message ?? '')
  } else if (type === 'data-consult-thinking') {
    const chars = Number(data.chars ?? 0)
    if (Number.isFinite(chars)) aiConsultThinkingChars.value = Math.max(aiConsultThinkingChars.value, Math.round(chars))
  } else if (type === 'data-consult-reset') {
    aiConsultStatusStage.value = 'thinking'
    aiConsultStatusMessage.value = String(data.message ?? '正在切换备用模型…')
  } else if (type === 'data-consult-error') {
    aiConsultApiError.value = parseConsultError(String(data.message ?? ''))
    prepareAiConsultRecovery(true)
  } else if (type === 'data-consult-done') {
    clearAiConsultRecovery()
  }
}

function handleAiConsultError(error: Error) {
  stopAiConsultTimer()
  aiConsultApiError.value = parseConsultError(error?.message)
  prepareAiConsultRecovery(true)
}

const {
  messages: aiConsultMessages,
  status: aiConsultChatStatus,
  error: aiConsultChatError,
  sendMessage: aiConsultSendMessage,
  regenerate: aiConsultRegenerate,
  stop: aiConsultStop,
} = useChat<ConsultUiMessage>({
  id: `reading-ai-${id}`,
  messages: [],
  transport: new DefaultChatTransport({
    api: '/api/consult/ui',
    body: () => buildConsultBody(),
  }),
  onData: handleAiConsultData,
  onError: handleAiConsultError,
})

const aiConsultStreaming = computed(() => aiConsultChatStatus.value === 'submitted' || aiConsultChatStatus.value === 'streaming')
const aiConsultInitialQuestion = computed(() => detail.value?.question?.trim() ?? '')
const aiConsultFollowupError = ref('')
const aiConsultEditingId = ref<string | null>(null)
const aiConsultEditingDraft = ref('')
const aiConsultEditingError = ref('')
const aiConsultSyncing = ref(false)
let aiConsultSyncTimer: ReturnType<typeof setTimeout> | null = null
const AI_FOLLOWUP_SUGGESTIONS = ['接下来最该先验证什么？', '如果两师判断冲突，你更倾向谁？', '把建议排成未来三个月的行动表']

function aiConsultMessageText(message: ConsultUiMessage): string {
  return (message?.parts ?? [])
    .filter((part): part is { type: 'text'; text: string } => (part as { type?: string }).type === 'text' && typeof (part as { text?: unknown }).text === 'string')
    .map((part) => part.text)
    .join('\n')
    .trim()
}
function aiConsultMessageParts(message: ConsultUiMessage | undefined): Array<Record<string, unknown>> {
  if (!message?.parts) return []
  const parts = sliceConsultPartsAfterReset(message.parts as Array<{ type: string }>)
  return parts.filter((part) => {
    const type = String((part as { type?: string }).type ?? '')
    return !type.startsWith('data-consult-') && type !== 'step-start'
  }) as Array<Record<string, unknown>>
}
function aiConsultMessageData<T>(message: ConsultUiMessage | undefined, type: string): T | null {
  if (!message?.parts) return null
  for (let index = message.parts.length - 1; index >= 0; index -= 1) {
    const part = message.parts[index] as { type?: string; data?: unknown }
    if (part.type === type) return (part.data as T) ?? null
  }
  return null
}

const aiConsultLatestAssistant = computed(() => [...aiConsultMessages.value].reverse().find((message) => message.role === 'assistant'))
const aiConsultPending = computed(() => aiConsultStreaming.value && aiConsultMessages.value.at(-1)?.role === 'user')
const aiConsultLatestAssistantId = computed(() => aiConsultLatestAssistant.value?.id ?? '')
const aiConsultCopied = computed(() => Boolean(aiConsultCopiedId.value && aiConsultCopiedId.value === aiConsultAssistant.value?.id))
const aiConsultBranchByAssistantId = computed(() => {
  const map = new Map<string, { anchorId: string; versions: ConsultUiMessage[]; index: number }>()
  let currentUser = ''
  for (const message of aiConsultMessages.value) {
    if (message.role === 'user') {
      currentUser = message.id
      continue
    }
    if (message.role !== 'assistant' || !currentUser) continue
    const versions = aiConsultBranches.value[currentUser]
    if (!versions || versions.length < 2) continue
    const index = versions.findIndex((version) => version.id === message.id)
    if (index >= 0) map.set(message.id, { anchorId: currentUser, versions, index })
  }
  return map
})
/** 正在生成或最新一条回复：流式等待新 assistant 时返回 undefined，避免把上一轮结果当本轮状态 */
// 只有最后一条消息是 assistant 时它才是当前回复；用户刚发出追问/等待中则回到 pending 状态显示
const aiConsultAssistant = computed(() =>
  aiConsultMessages.value.at(-1)?.role === 'assistant' ? aiConsultLatestAssistant.value : undefined,
)
const aiConsultThreadMessages = computed(() =>
  aiConsultMessages.value.filter((message, index) => {
    if (index === 0 && message.role === 'user' && aiConsultMessageText(message) === aiConsultInitialQuestion.value) return false
    return message.role === 'user' || message.role === 'assistant'
  }),
)
const aiConsultTranscriptText = computed(() => {
  const lines: string[] = [`# AI 会诊记录`, '', `原问题：${aiConsultInitialQuestion.value}`]
  for (const message of aiConsultThreadMessages.value) {
    const text = aiConsultMessageText(message)
    if (!text) continue
    lines.push('', message.role === 'user' ? `## 你的追问` : '## AI 会诊', '', text)
  }
  return lines.join('\n').trim()
})
function aiConsultMessageToolViews(message: ConsultUiMessage) {
  return aiConsultMessageParts(message)
    .filter((part) => isToolUIPart(part as never))
    .map((part) => {
      let name = String((part as { toolName?: string }).toolName ?? '')
      try {
        name = getToolName(part as never) || name
      } catch {
        /* ignore */
      }
      if (!name) name = String((part as { type?: string }).type ?? '').replace(/^tool-/, '') || 'tool'
      const state = String((part as { state?: string }).state ?? '')
      return {
        name,
        label: consultToolLabel(name),
        state,
        ...(part.input !== undefined ? { input: part.input } : {}),
        ...(part.output !== undefined ? { output: part.output } : {}),
        ...((part as { errorText?: string }).errorText ? { errorText: String((part as { errorText?: string }).errorText) } : {}),
      }
    })
}

const aiConsultExportMessages = computed<ConsultExportMessage[]>(() =>
  aiConsultMessages.value
    .filter((message) => message.role === 'user' || message.role === 'assistant')
    .map((message) => {
      const role = message.role as 'user' | 'assistant'
      const text = aiConsultMessageText(message)
      if (role === 'user') return { role, text }
      return {
        role,
        text,
        meta: aiConsultMessageDoneMeta(message),
        tools: aiConsultMessageToolViews(message),
        evidence: aiConsultMessageEvidence(message),
        feedback: aiConsultFeedbackFor(message),
      }
    }),
)
const aiConsultOtherBranches = computed<ConsultExportBranchVersion[]>(() => {
  const currentIds = new Set(aiConsultMessages.value.filter((message) => message.role === 'assistant').map((message) => message.id))
  const out: ConsultExportBranchVersion[] = []
  for (const [anchorId, versions] of Object.entries(aiConsultBranches.value)) {
    if (!Array.isArray(versions) || versions.length < 2) continue
    const userMessage = aiConsultMessages.value.find((message) => message.id === anchorId)
    const question = userMessage ? aiConsultMessageText(userMessage) : detail.value?.question ?? ''
    versions.forEach((version, index) => {
      if (currentIds.has(version.id)) return
      out.push({
        question: question.slice(0, 60),
        label: `第 ${index + 1} / ${versions.length} 版`,
        message: {
          role: 'assistant',
          text: aiConsultMessageText(version),
          meta: aiConsultMessageDoneMeta(version),
          tools: aiConsultMessageToolViews(version),
          evidence: aiConsultMessageEvidence(version),
          feedback: aiConsultFeedbackFor(version),
        },
      })
    })
  }
  return out
})
const aiConsultExportMarkdown = computed(() =>
  buildAiConsultExportMarkdown(aiConsultExportMessages.value, {
    question: detail.value?.question ?? aiConsultInitialQuestion.value,
    feedback: aiConsultFeedback.value,
    includeDetails: aiConsultExportIncludeDetails.value,
    includeAllVersions: aiConsultExportIncludeAllVersions.value,
    branches: aiConsultOtherBranches.value,
  }),
)
const aiConsultExportJson = computed(() =>
  buildAiConsultExportJson(aiConsultExportMessages.value, {
    question: detail.value?.question ?? aiConsultInitialQuestion.value,
    feedback: aiConsultFeedback.value,
    includeDetails: aiConsultExportIncludeDetails.value,
    includeAllVersions: aiConsultExportIncludeAllVersions.value,
    branches: aiConsultOtherBranches.value,
  }),
)
const aiConsultSummary = computed(() =>
  buildConsultSummary(
    detail.value?.question ?? aiConsultInitialQuestion.value,
    aiConsultMessages.value.filter((message) => message.role === 'assistant').map(aiConsultMessageText),
    detail.value?.domain,
  ),
)
const aiConsultOutlineOpen = ref(false)
const aiConsultHeadings = computed<MarkdownHeading[]>(() => extractMarkdownHeadings(aiConsultAnswerText.value))
const aiConsultOutlineVisible = computed(() => aiConsultHeadings.value.length >= 2 && aiConsultAnswerText.value.length >= 600)
const aiConsultVisibleParts = computed(() => aiConsultMessageParts(aiConsultAssistant.value))
const aiConsultMeta = computed<ConsultDoneMeta | null>(() => aiConsultMessageData<ConsultDoneMeta>(aiConsultAssistant.value, 'data-consult-done'))
const aiConsultEvidenceData = computed(() =>
  aiConsultMessageData<{
    mode?: string
    evidence?: Record<string, unknown>
    budget?: Record<string, unknown>
  }>(aiConsultAssistant.value, 'data-consult-evidence'),
)
const aiConsultDataError = computed(() => {
  const part = aiConsultMessageData<{ message?: string }>(aiConsultAssistant.value, 'data-consult-error')
  return String(part?.message ?? '')
})
const aiConsultErrorText = computed(
  () => aiConsultDataError.value || aiConsultApiError.value || (aiConsultChatError.value ? parseConsultError(aiConsultChatError.value.message) : ''),
)
const aiConsultToolParts = computed(() => aiConsultVisibleParts.value.filter((part) => isToolUIPart(part as never)))
const aiConsultAnswerText = computed(() =>
  aiConsultVisibleParts.value
    .filter((part) => isTextUIPart(part as never))
    .map((part) => String((part as { text?: string }).text ?? ''))
    .join('\n')
    .trim(),
)
const aiConsultRunningTool = computed(() =>
  [...aiConsultToolParts.value]
    .reverse()
    .find((part) => ['input-streaming', 'input-available', 'approval-requested'].includes(String((part as { state?: string }).state ?? ''))),
)
const aiConsultState = computed<'idle' | 'preparing' | 'thinking' | 'answering' | 'done' | 'error' | 'stopped'>(() => {
  if (aiConsultStreaming.value) {
    if (aiConsultStatusStage.value === 'answer' || aiConsultAnswerText.value) return 'answering'
    if (aiConsultStatusStage.value === 'thinking' || aiConsultToolParts.value.length > 0) return 'thinking'
    return 'preparing'
  }
  if (aiConsultErrorText.value) return 'error'
  if (aiConsultMeta.value) return 'done'
  if (aiConsultAssistant.value && aiConsultVisibleParts.value.length) return 'stopped'
  return 'idle'
})
const aiConsultModelLabel = computed(() => {
  const model = aiConsultMeta.value?.model ?? ''
  const parts = model.split('/')
  return parts[parts.length - 1] || model
})
const aiConsultDoneSeconds = computed(() => ((aiConsultMeta.value?.durationMs ?? 0) / 1000).toFixed(1))
const aiConsultHiddenChars = computed(() => aiConsultMeta.value?.hiddenReasoningChars ?? aiConsultThinkingChars.value)
const aiConsultToolCalls = computed(() => {
  if (aiConsultMeta.value?.toolCalls?.length) return aiConsultMeta.value.toolCalls
  return aiConsultToolParts.value.map((part) => {
    try {
      return getToolName(part as never)
    } catch {
      return String((part as { toolName?: string }).toolName ?? '')
    }
  })
})
const aiConsultReasoningLabel = computed(() => {
  const chars = aiConsultHiddenChars.value
  return chars > 0 ? `思考过程已隐藏（${chars.toLocaleString()} 字推理）` : '思考过程已隐藏'
})
const aiConsultLiveTitle = computed(() => {
  if (aiConsultState.value === 'preparing') return '正在准备会诊…'
  if (aiConsultState.value === 'thinking') return '正在深度思考…'
  return '正在流式输出会诊意见…'
})
const aiConsultStatusLine = computed(() => {
  if (aiConsultState.value === 'preparing') return aiConsultStatusMessage.value || '正在排盘、核对盘面并检索古籍…'
  if (aiConsultState.value === 'thinking') {
    const running = aiConsultRunningTool.value as { type?: string; toolName?: string } | undefined
    if (running) {
      let name = running.toolName ?? ''
      try {
        name = getToolName(running as never) || name
      } catch {
        /* ignore */
      }
      return `正在${consultToolLabel(name)}…`
    }
    return aiConsultStatusMessage.value || '已完成排盘，正在深度思考并核对古籍…'
  }
  return aiConsultStatusMessage.value || '正在流式输出会诊意见…'
})
/** 允许编辑最后一条用户 AI 追问（不含首条自动发送的报告原问题），编辑后截断该轮之后的回复并重发 */
const aiConsultEditableUserId = computed(() => {
  if (aiConsultStreaming.value) return null
  const messages = aiConsultMessages.value
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]!
    if (message.role !== 'user') continue
    if (index === 0 && aiConsultMessageText(message) === aiConsultInitialQuestion.value) return null
    return message.id
  }
  return null
})

function aiConsultMessageDoneMeta(message: ConsultUiMessage): ConsultDoneMeta | null {
  return aiConsultMessageData<ConsultDoneMeta>(message, 'data-consult-done')
}
function aiConsultMessageEvidence(message: ConsultUiMessage) {
  return aiConsultMessageData<{ mode?: string; evidence?: any; budget?: any }>(message, 'data-consult-evidence')
}

function activeAiConsultFeedback(): Record<string, 'up' | 'down'> {
  const assistantIds = new Set(aiConsultMessages.value.filter((message) => message.role === 'assistant').map((message) => message.id))
  // 分支里未被当前选中的历史版本也保留其反馈，切回该版本时赞/踩状态仍在
  for (const versions of Object.values(aiConsultBranches.value)) {
    for (const version of versions) assistantIds.add(version.id)
  }
  return Object.fromEntries(Object.entries(aiConsultFeedback.value).filter(([key]) => assistantIds.has(key)))
}

function activeAiConsultBranches(): Record<string, ConsultUiMessage[]> {
  const userIds = new Set(aiConsultMessages.value.filter((message) => message.role === 'user').map((message) => message.id))
  return Object.fromEntries(Object.entries(aiConsultBranches.value).filter(([key]) => userIds.has(key)))
}

function persistAiConsult() {
  try {
    sessionStorage.setItem(
      aiConsultCacheKey.value,
      JSON.stringify({
        messages: aiConsultMessages.value,
        feedback: activeAiConsultFeedback(),
        branches: activeAiConsultBranches(),
      }),
    )
  } catch {
    /* 隐私模式或配额不足时忽略缓存 */
  }
}

async function persistAiConsultServer(allowEmpty = false) {
  const messages = aiConsultMessages.value
  if (!allowEmpty && messages.length === 0) return
  if (!allowEmpty && aiConsultStreaming.value) return
  if (aiConsultSyncing.value) return
  aiConsultSyncing.value = true
  try {
    await $fetch(`/api/readings/${id}/ai-consult`, {
      method: 'PUT',
      body: {
        messages,
        feedback: allowEmpty ? {} : activeAiConsultFeedback(),
        branches: allowEmpty ? {} : activeAiConsultBranches(),
      },
    })
    broadcastAiConsultState()
  } catch {
    /* 服务端保存失败时仍保留本机 sessionStorage 缓存，不打断阅读 */
  } finally {
    aiConsultSyncing.value = false
  }
}

function scheduleAiConsultPersist() {
  if (aiConsultApplyingRemote) return
  if (aiConsultSyncTimer) clearTimeout(aiConsultSyncTimer)
  aiConsultSyncTimer = setTimeout(() => {
    aiConsultSyncTimer = null
    persistAiConsult()
    void persistAiConsultServer()
  }, 450)
}

function cloneConsultValue<T>(value: T): T {
  try {
    return JSON.parse(JSON.stringify(value)) as T
  } catch {
    return value
  }
}

/* M2-07 多标签页实时同步（BroadcastChannel） */
function setupAiConsultChannel() {
  if (typeof BroadcastChannel === 'undefined' || aiConsultChannel) return
  try {
    aiConsultChannel = new BroadcastChannel(`augur-ai-consult:${id}`)
    aiConsultChannel.onmessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string
        source?: string
        messages?: ConsultUiMessage[]
        feedback?: Record<string, 'up' | 'down'>
        branches?: Record<string, ConsultUiMessage[]>
      } | null
      if (!data || data.type !== 'state' || data.source === aiConsultTabId) return
      if (aiConsultStreaming.value) return
      aiConsultSuppressBroadcast = true
      aiConsultApplyingRemote = true
      try {
        aiConsultMessages.value = cloneConsultValue(Array.isArray(data.messages) ? data.messages : [])
        aiConsultFeedback.value = sanitizeAiConsultFeedback(data.feedback)
        aiConsultBranches.value = sanitizeAiConsultBranches(data.branches)
        persistAiConsult()
        nextTick(() => {
          scheduleAiJumpLatestUpdate()
          if (aiConsultSearchOpen.value) updateAiConsultSearch()
        })
      } finally {
        aiConsultSuppressBroadcast = false
        window.setTimeout(() => {
          aiConsultApplyingRemote = false
        }, 450)
      }
    }
  } catch {
    aiConsultChannel = null
  }
}

function broadcastAiConsultState() {
  if (!aiConsultChannel || aiConsultSuppressBroadcast) return
  try {
    aiConsultChannel.postMessage({
      type: 'state',
      source: aiConsultTabId,
      at: Date.now(),
      messages: cloneConsultValue(aiConsultMessages.value),
      feedback: cloneConsultValue(activeAiConsultFeedback()),
      branches: cloneConsultValue(activeAiConsultBranches()),
    })
  } catch {
    /* ignore */
  }
}

/* M2-01 会话内查找：CSS Custom Highlight API 高亮，不改动 v-html DOM 结构 */
function clearAiConsultSearchHighlights() {
  aiConsultSearchRanges = []
  aiConsultSearchTotal.value = 0
  if (typeof CSS === 'undefined' || !('highlights' in CSS)) return
  try {
    CSS.highlights.delete('ai-consult-search')
    CSS.highlights.delete('ai-consult-search-current')
  } catch {
    /* ignore */
  }
}

function collectAiConsultSearchRanges(rawQuery: string): Range[] {
  const query = normalizeConsultSearchQuery(rawQuery).toLowerCase()
  const root = typeof document !== 'undefined' ? document.getElementById('ai-consult') : null
  if (!query || !root || typeof document === 'undefined') return []
  const ranges: Range[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement
      if (!parent || !node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT
      if (parent.closest('.ai-followup-form, .ai-consult-head, .ai-tool-card, .ai-search-bar, button, script, style, textarea')) {
        return NodeFilter.FILTER_REJECT
      }
      if (!parent.closest('.ai-consult-answer, .ai-past-answer, .ai-followup-text, .ai-followup-quote, .ai-evidence')) {
        return NodeFilter.FILTER_REJECT
      }
      return NodeFilter.FILTER_ACCEPT
    },
  })
  let node = walker.nextNode()
  while (node) {
    const text = String(node.nodeValue ?? '')
    const lower = text.toLowerCase()
    let from = 0
    for (;;) {
      const index = lower.indexOf(query, from)
      if (index < 0) break
      const range = document.createRange()
      range.setStart(node, index)
      range.setEnd(node, index + query.length)
      ranges.push(range)
      from = index + Math.max(1, query.length)
      if (ranges.length >= 400) break
    }
    if (ranges.length >= 400) break
    node = walker.nextNode()
  }
  return ranges
}

function applyAiConsultSearchHighlights() {
  if (typeof CSS === 'undefined' || !('highlights' in CSS) || typeof Highlight === 'undefined') return
  try {
    CSS.highlights.delete('ai-consult-search')
    CSS.highlights.delete('ai-consult-search-current')
    if (aiConsultSearchRanges.length) {
      CSS.highlights.set('ai-consult-search', new Highlight(...aiConsultSearchRanges))
      const current = aiConsultSearchRanges[aiConsultSearchIndex.value]
      if (current) CSS.highlights.set('ai-consult-search-current', new Highlight(current))
    }
  } catch {
    /* 浏览器不支持时只保留计数与滚动定位 */
  }
}

function scrollToAiConsultSearchHit() {
  const range = aiConsultSearchRanges[aiConsultSearchIndex.value]
  const target = range?.startContainer.parentElement
  if (!target) return
  const rect = target.getBoundingClientRect()
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: Math.max(0, rect.top + window.scrollY - 180), behavior: reduce ? 'auto' : 'smooth' })
}

function updateAiConsultSearch(scroll = false) {
  if (!import.meta.client) return
  const query = normalizeConsultSearchQuery(aiConsultSearchQuery.value)
  if (!query) {
    clearAiConsultSearchHighlights()
    aiConsultSearchIndex.value = 0
    return
  }
  aiConsultSearchRanges = collectAiConsultSearchRanges(query)
  aiConsultSearchTotal.value = aiConsultSearchRanges.length
  if (!aiConsultSearchRanges.length) {
    aiConsultSearchIndex.value = 0
  } else if (aiConsultSearchIndex.value >= aiConsultSearchRanges.length) {
    aiConsultSearchIndex.value = 0
  }
  applyAiConsultSearchHighlights()
  if (scroll) scrollToAiConsultSearchHit()
}

function openAiConsultSearch() {
  aiConsultSearchOpen.value = true
  nextTick(() => {
    updateAiConsultSearch()
    aiConsultSearchInputRef.value?.focus()
    aiConsultSearchInputRef.value?.select()
  })
}

function closeAiConsultSearch() {
  aiConsultSearchOpen.value = false
  aiConsultSearchQuery.value = ''
  aiConsultSearchIndex.value = 0
  clearAiConsultSearchHighlights()
}

function stepAiConsultSearch(delta: number) {
  if (!aiConsultSearchTotal.value) return
  aiConsultSearchIndex.value = (aiConsultSearchIndex.value + delta + aiConsultSearchTotal.value) % aiConsultSearchTotal.value
  applyAiConsultSearchHighlights()
  scrollToAiConsultSearchHit()
}

function onGlobalConsultKeydown(event: KeyboardEvent) {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'f') return
  const root = document.getElementById('ai-consult')
  const active = document.activeElement
  if (!aiConsultSearchOpen.value && !(root && active && root.contains(active))) return
  event.preventDefault()
  openAiConsultSearch()
}

/* M2-05 背景资料文本附件 */
async function onAiConsultFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  aiConsultAttachmentError.value = ''
  try {
    if (file.size > 20_000) {
      aiConsultAttachmentError.value = '单个附件请控制在 20KB 以内'
      return
    }
    const text = await file.text()
    const checked = validateConsultAttachment({ name: file.name, size: file.size, text }, aiConsultAttachments.value)
    if (!checked.ok) {
      aiConsultAttachmentError.value = checked.error
      return
    }
    aiConsultAttachments.value = [...aiConsultAttachments.value, checked.attachment]
    appToast.success(`已添加附件：${checked.attachment.name}（${checked.chars} 字）`)
    focusFollowupInput()
  } catch {
    aiConsultAttachmentError.value = '读取附件失败，请确认文件是纯文本 TXT/MD'
  } finally {
    input.value = ''
  }
}

function removeAiConsultAttachment(index: number) {
  aiConsultAttachments.value = aiConsultAttachments.value.filter((_, i) => i !== index)
  aiConsultAttachmentError.value = ''
}

/* M2-02 长回答大纲跳转 */
function jumpToAiHeading(heading: MarkdownHeading) {
  const root = document.querySelector<HTMLElement>('#ai-consult .ai-consult-answer')
  if (!root) return
  const nodes = root.querySelectorAll<HTMLElement>('h2, h3')
  const target = nodes[heading.index] ?? null
  if (!target) return
  const rect = target.getBoundingClientRect()
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: Math.max(0, rect.top + window.scrollY - 96), behavior: reduce ? 'auto' : 'smooth' })
  aiConsultOutlineOpen.value = false
}

/* M3-04 重新会诊 8 秒撤销 */
function clearAiConsultUndoTimers() {
  if (aiConsultUndoTimer) clearInterval(aiConsultUndoTimer)
  if (aiConsultUndoClearTimer) clearTimeout(aiConsultUndoClearTimer)
  aiConsultUndoTimer = null
  aiConsultUndoClearTimer = null
  aiConsultUndoSeconds.value = 0
}

function dismissAiConsultUndo() {
  clearAiConsultUndoTimers()
  aiConsultUndoSnapshot.value = null
}

function captureAiConsultUndoSnapshot() {
  if (!aiConsultMessages.value.some((message) => message.role === 'assistant')) return
  clearAiConsultUndoTimers()
  aiConsultUndoSnapshot.value = {
    messages: cloneConsultValue(aiConsultMessages.value),
    feedback: cloneConsultValue(activeAiConsultFeedback()),
    branches: cloneConsultValue(activeAiConsultBranches()),
  }
  aiConsultUndoSeconds.value = 8
  aiConsultUndoTimer = setInterval(() => {
    aiConsultUndoSeconds.value = Math.max(0, aiConsultUndoSeconds.value - 1)
  }, 1000)
  aiConsultUndoClearTimer = setTimeout(() => dismissAiConsultUndo(), 8000)
}

async function undoAiConsultRegenerate() {
  const snapshot = aiConsultUndoSnapshot.value
  if (!snapshot) return
  dismissAiConsultUndo()
  aiConsultQueue.value = []
  try {
    await aiConsultStop()
  } catch {
    /* ignore */
  }
  aiConsultMessages.value = cloneConsultValue(snapshot.messages)
  aiConsultFeedback.value = cloneConsultValue(snapshot.feedback)
  aiConsultBranches.value = cloneConsultValue(snapshot.branches)
  aiConsultApiError.value = ''
  aiConsultRecoveryAvailable.value = false
  aiConsultRecoveryDraft.value = ''
  await persistAiConsultServer()
  persistAiConsult()
  broadcastAiConsultState()
  nextTick(() => {
    scheduleAiJumpLatestUpdate()
    if (aiConsultSearchOpen.value) updateAiConsultSearch()
  })
  appToast.success('已恢复重新会诊前的对话与历史版本')
}

/* M1-03 断线恢复 + M1-07 重新生成失败回滚 */
function clearAiConsultRecovery() {
  if (aiConsultRecoveryTimer) clearTimeout(aiConsultRecoveryTimer)
  aiConsultRecoveryTimer = null
  aiConsultRecoveryAvailable.value = false
  aiConsultRecoveryDraft.value = ''
  aiConsultLastFailedTurn.value = null
}

function prepareAiConsultRecovery(auto = true) {
  if (aiConsultStreaming.value) return
  const messages = aiConsultMessages.value
  const lastUser = [...messages].reverse().find((message) => message.role === 'user')
  if (!lastUser) return
  const assistant = messages.at(-1)?.role === 'assistant' ? messages.at(-1)! : undefined
  const partial = assistant ? aiConsultMessageText(assistant) : ''
  if (partial) aiConsultRecoveryDraft.value = partial
  aiConsultLastFailedTurn.value = { userId: lastUser.id, text: aiConsultMessageText(lastUser), ...(assistant ? { assistantId: assistant.id } : {}) }
  aiConsultRecoveryAvailable.value = true
  if (auto && aiConsultRecoveryDraft.value && !aiConsultRecoveryTimer) {
    aiConsultRecoveryTimer = setTimeout(() => {
      aiConsultRecoveryTimer = null
      if (!aiConsultStreaming.value && aiConsultRecoveryAvailable.value) void recoverAiConsultTurn()
    }, 3000)
  }
}

async function recoverAiConsultTurn() {
  if (aiConsultStreaming.value || !aiConsultRecoveryAvailable.value) return
  if (aiConsultRecoveryTimer) clearTimeout(aiConsultRecoveryTimer)
  aiConsultRecoveryTimer = null
  aiConsultApiError.value = ''
  aiConsultStatusStage.value = 'prepare'
  aiConsultStatusMessage.value = ''
  aiConsultThinkingChars.value = 0
  aiConsultElapsed.value = 0
  const failedTurn = aiConsultLastFailedTurn.value
  try {
    if (aiConsultMessages.value.some((message) => message.role === 'assistant')) await aiConsultRegenerate()
    else await aiConsultSendMessage({ text: failedTurn?.text || detail.value?.question || '' })
    await nextTick()
    if (aiConsultState.value === 'done') {
      clearAiConsultRecovery()
      appToast.success('已恢复本轮会诊，中断前的片段已由完整回答替换')
    } else if (aiConsultState.value === 'error') {
      aiConsultRecoveryAvailable.value = true
    }
  } catch (error) {
    aiConsultApiError.value = error instanceof Error ? parseConsultError(error.message) : '恢复本轮失败，请稍后重试'
    aiConsultRecoveryAvailable.value = true
  }
}

watch(aiConsultStreaming, (streaming) => {
  if (streaming) {
    stopAiSpeak()
    aiConsultElapsed.value = 0
    aiConsultApiError.value = ''
    aiConsultStatusStage.value = 'prepare'
    startAiConsultTimer()
  } else {
    stopAiConsultTimer()
  }
})
function syncConsultBranchesWithMessages() {
  let currentUser = ''
  let next = aiConsultBranches.value
  let changed = false
  for (const message of aiConsultMessages.value) {
    if (message.role === 'user') {
      currentUser = message.id
      continue
    }
    if (message.role !== 'assistant' || !currentUser) continue
    const versions = next[currentUser]
    if (!versions) continue
    if (!versions.some((version) => version.id === message.id)) {
      next = mergeConsultBranchVersion(next, currentUser, message)
      changed = true
    }
  }
  if (changed) aiConsultBranches.value = next
}

watch([aiConsultChatStatus, aiConsultMessages], () => {
  if (aiConsultApplyingRemote) return
  if (aiConsultChatStatus.value === 'ready' && !aiConsultStreaming.value) {
    syncConsultBranchesWithMessages()
    const hasAssistant = aiConsultMessages.value.some((message) => message.role === 'assistant')
    if (hasAssistant) scheduleAiConsultPersist()
  }
})
watch(aiConsultChatStatus, (status, previous) => {
  if (status === 'ready' && previous !== 'ready' && aiConsultQueue.value.length > 0 && !aiConsultStreaming.value) {
    window.setTimeout(() => {
      if (!aiConsultStreaming.value && aiConsultQueue.value.length > 0) drainAiConsultQueue()
    }, 160)
  }
})
watch(aiConsultState, (state, previous) => {
  if (state === previous) return
  if (state === 'thinking') aiConsultA11yAnnouncement.value = 'AI 会诊正在深度思考并核对证据'
  else if (state === 'answering') aiConsultA11yAnnouncement.value = 'AI 会诊正在流式输出会诊意见'
  else if (state === 'done') {
    aiConsultA11yAnnouncement.value = `会诊完成，用时 ${aiConsultDoneSeconds.value} 秒`
    clearAiConsultRecovery()
  } else if (state === 'error') aiConsultA11yAnnouncement.value = 'AI 会诊暂未完成，可恢复本轮或重新会诊'
  else if (state === 'stopped') aiConsultA11yAnnouncement.value = '已停止生成，已保留生成到一半的会诊意见'
})
watch([aiConsultSearchQuery, aiConsultAnswerText, aiConsultMessages], () => {
  if (!aiConsultSearchOpen.value || aiConsultStreaming.value) return
  nextTick(() => updateAiConsultSearch())
})

async function runAiConsult(force = false) {
  if (!detail.value || aiConsultStreaming.value) return
  if (!force && aiConsultState.value !== 'idle') return
  if (aiConsultSyncTimer) {
    clearTimeout(aiConsultSyncTimer)
    aiConsultSyncTimer = null
  }
  if (force) {
    captureAiConsultUndoSnapshot()
    clearAiConsultRecovery()
    try {
      sessionStorage.removeItem(aiConsultCacheKey.value)
    } catch {
      /* ignore */
    }
    aiConsultMessages.value = []
    aiConsultFeedback.value = {}
    aiConsultBranches.value = {}
    aiConsultQueue.value = []
    aiConsultRewriteMode.value = null
    aiConsultRewriteSource.value = ''
    stopAiSpeak()
    void persistAiConsultServer(true)
  }
  aiConsultApiError.value = ''
  aiConsultStatusStage.value = ''
  aiConsultStatusMessage.value = ''
  aiConsultThinkingChars.value = 0
  aiConsultElapsed.value = 0
  aiConsultFollowupError.value = ''
  aiConsultEditingId.value = null
  try {
    await aiConsultSendMessage({ text: detail.value.question })
  } catch (error) {
    aiConsultApiError.value = error instanceof Error ? parseConsultError(error.message) : 'AI 会诊暂时不可用，两位先生的确定性会诊仍可阅读'
  }
}

function archiveLatestAssistantForBranch(): void {
  const messages = aiConsultMessages.value
  const assistantIndex = messages.findLastIndex((message) => message.role === 'assistant')
  if (assistantIndex < 0) return
  const assistant = messages[assistantIndex]!
  let anchorId = ''
  for (let index = assistantIndex - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === 'user') {
      anchorId = messages[index]!.id
      break
    }
  }
  if (!anchorId) return
  aiConsultBranches.value = mergeConsultBranchVersion(aiConsultBranches.value, anchorId, assistant)
}

function restoreAiConsultArchive(archive: {
  messages: ConsultUiMessage[]
  feedback: Record<string, 'up' | 'down'>
  branches: Record<string, ConsultUiMessage[]>
}) {
  aiConsultMessages.value = cloneConsultValue(archive.messages)
  aiConsultFeedback.value = cloneConsultValue(archive.feedback)
  aiConsultBranches.value = cloneConsultValue(archive.branches)
  nextTick(() => {
    scheduleAiJumpLatestUpdate()
    if (aiConsultSearchOpen.value) updateAiConsultSearch()
  })
  persistAiConsult()
  void persistAiConsultServer()
}

async function regenerateAiAnswer() {
  if (aiConsultStreaming.value || !detail.value) return
  stopAiSpeak()
  aiConsultApiError.value = ''
  aiConsultStatusStage.value = 'prepare'
  aiConsultStatusMessage.value = ''
  aiConsultThinkingChars.value = 0
  aiConsultElapsed.value = 0
  clearAiConsultRecovery()
  // M1-07：归档当前回答与旧消息快照；新流失败且未产生新内容时自动回滚旧回答
  const archive = {
    messages: cloneConsultValue(aiConsultMessages.value),
    feedback: cloneConsultValue(aiConsultFeedback.value),
    branches: cloneConsultValue(aiConsultBranches.value),
  }
  archiveLatestAssistantForBranch()
  try {
    if (aiConsultMessages.value.some((message) => message.role === 'assistant')) await aiConsultRegenerate()
    else await aiConsultSendMessage({ text: detail.value.question })
    await nextTick()
    if (aiConsultApiError.value || aiConsultState.value === 'error') {
      restoreAiConsultArchive(archive)
      appToast.error('重新会诊失败，已恢复上一版回答')
    }
  } catch (error) {
    aiConsultApiError.value = error instanceof Error ? parseConsultError(error.message) : 'AI 会诊暂时不可用，两位先生的确定性会诊仍可阅读'
    if (archive.messages.some((message) => message.role === 'assistant')) {
      restoreAiConsultArchive(archive)
      appToast.error('重新会诊失败，已恢复上一版回答')
    }
  }
}

/* M2-03 受控改写预设：沿用分支机制生成新版本，不覆盖原回答 */
async function rewriteAiAnswer(mode: ConsultRewriteMode) {
  if (aiConsultStreaming.value || !aiConsultAssistant.value) return
  const source = aiConsultMessageText(aiConsultAssistant.value)
  if (!source) return
  aiConsultRewriteMode.value = mode
  aiConsultRewriteSource.value = source
  appToast.info(`正在按「${CONSULT_REWRITE_LABEL[mode]}」改写为新版本…`)
  try {
    await regenerateAiAnswer()
  } finally {
    aiConsultRewriteMode.value = null
    aiConsultRewriteSource.value = ''
  }
}

async function sendAiFollowup(text: string) {
  const question = text.trim()
  if (!detail.value || aiConsultStreaming.value) return
  if (question.length < 2) {
    aiConsultFollowupError.value = '追问至少写两个字'
    return
  }
  if (question.length > 1000) {
    aiConsultFollowupError.value = '追问请控制在 1000 字以内'
    return
  }
  aiConsultFollowupError.value = ''
  aiConsultApiError.value = ''
  aiConsultStatusStage.value = 'prepare'
  aiConsultStatusMessage.value = ''
  aiConsultThinkingChars.value = 0
  aiConsultElapsed.value = 0
  clearAiConsultRecovery()
  try {
    await aiConsultSendMessage({ text: question })
  } catch (error) {
    aiConsultApiError.value = error instanceof Error ? parseConsultError(error.message) : 'AI 追问暂时不可用，请稍后再试'
  }
}

function enqueueAiFollowup(raw: string): boolean {
  const text = raw.trim()
  if (text.length < 2) {
    aiConsultFollowupError.value = '追问至少写两个字'
    return false
  }
  if (text.length > 1000) {
    aiConsultFollowupError.value = '追问请控制在 1000 字以内'
    return false
  }
  if (aiConsultQueue.value.length >= MAX_CONSULT_QUEUE) {
    aiConsultFollowupError.value = `最多排队 ${MAX_CONSULT_QUEUE} 条，等当前轮完成后再添加`
    return false
  }
  aiQueueSeq += 1
  const next = enqueueConsultQueue(aiConsultQueue.value, {
    id: `q${Date.now()}-${aiQueueSeq}`,
    text,
  })
  if (next === aiConsultQueue.value) {
    aiConsultFollowupError.value = `最多排队 ${MAX_CONSULT_QUEUE} 条，等当前轮完成后再添加`
    return false
  }
  aiConsultQueue.value = next
  aiConsultFollowupError.value = ''
  aiConsultFollowupInput.value = ''
  appToast.success(`已加入待发送队列（第 ${next.length} 条）`)
  focusFollowupInput()
  return true
}

function removeQueuedFollowup(id: string) {
  aiConsultQueue.value = removeConsultQueueItem(aiConsultQueue.value, id)
}

function clearAiConsultQueue() {
  aiConsultQueue.value = []
}

function drainAiConsultQueue() {
  if (aiConsultStreaming.value || !aiConsultQueue.value.length) return
  const { next, rest } = dequeueConsultQueue(aiConsultQueue.value)
  if (!next) return
  aiConsultQueue.value = rest
  void sendAiFollowup(next.text)
}

function submitAiFollowup() {
  const text = aiConsultFollowupInput.value
  if (text.trim().length < 2) return
  if (aiConsultStreaming.value) {
    enqueueAiFollowup(text)
    return
  }
  aiConsultFollowupInput.value = ''
  void sendAiFollowup(text)
}

function sendSuggestion(text: string) {
  if (aiConsultStreaming.value) {
    enqueueAiFollowup(text)
    return
  }
  void sendAiFollowup(text)
}

function startEditAiMessage(message: ConsultUiMessage) {
  if (aiConsultStreaming.value) return
  aiConsultEditingId.value = message.id
  aiConsultEditingDraft.value = aiConsultMessageText(message)
  aiConsultEditingError.value = ''
}

function cancelEditAiMessage() {
  aiConsultEditingId.value = null
  aiConsultEditingDraft.value = ''
  aiConsultEditingError.value = ''
}

async function saveEditAiMessage(message: ConsultUiMessage) {
  const text = aiConsultEditingDraft.value.trim()
  if (text.length < 2) {
    aiConsultEditingError.value = '追问至少写两个字'
    return
  }
  if (text.length > 1000) {
    aiConsultEditingError.value = '追问请控制在 1000 字以内'
    return
  }
  const index = aiConsultMessages.value.findIndex((item) => item.id === message.id)
  if (index < 0) return
  aiConsultEditingId.value = null
  aiConsultEditingError.value = ''
  const nextMessages = aiConsultMessages.value.slice(0, index)
  aiConsultMessages.value = nextMessages
  const keptIds = new Set(nextMessages.filter((item) => item.role === 'assistant').map((item) => item.id))
  aiConsultFeedback.value = Object.fromEntries(Object.entries(aiConsultFeedback.value).filter(([key]) => keptIds.has(key)))
  const keptUserIds = new Set(nextMessages.filter((item) => item.role === 'user').map((item) => item.id))
  aiConsultBranches.value = Object.fromEntries(
    Object.entries(aiConsultBranches.value).filter(([key]) => keptUserIds.has(key)),
  )
  stopAiSpeak()
  aiConsultQueue.value = []
  await sendAiFollowup(text)
}

async function stopAiConsult() {
  if (aiConsultQueue.value.length > 0) {
    aiConsultQueue.value = []
    appToast.info('已停止生成并清空待发送队列')
  }
  try {
    await aiConsultStop()
  } catch {
    /* ignore */
  }
  stopAiConsultTimer()
}

async function copyAiConsultTranscript() {
  if (!aiConsultTranscriptText.value) return
  const ok = await copyText(aiConsultTranscriptText.value)
  if (!ok) return
  aiConsultTranscriptCopied.value = true
  if (aiConsultTranscriptTimer) clearTimeout(aiConsultTranscriptTimer)
  aiConsultTranscriptTimer = setTimeout(() => {
    aiConsultTranscriptCopied.value = false
    aiConsultTranscriptTimer = null
  }, 1800)
}

async function copyAiMessage(message?: ConsultUiMessage) {
  const target = message ?? aiConsultAssistant.value
  const text = target ? aiConsultMessageText(target) : ''
  if (!text) return
  const ok = await copyText(text)
  if (!ok) return
  aiConsultCopiedId.value = target!.id
  if (aiConsultCopiedTimer) clearTimeout(aiConsultCopiedTimer)
  aiConsultCopiedTimer = setTimeout(() => {
    if (aiConsultCopiedId.value === target!.id) aiConsultCopiedId.value = ''
    aiConsultCopiedTimer = null
  }, 1800)
}

async function copyAiConsult() {
  await copyAiMessage(aiConsultAssistant.value)
}

function aiConsultFeedbackFor(message?: ConsultUiMessage): 'up' | 'down' | null {
  if (!message) return null
  return aiConsultFeedback.value[message.id] ?? null
}

function voteAiMessage(message: ConsultUiMessage | undefined, value: 'up' | 'down') {
  if (!message || aiConsultStreaming.value) return
  const next = { ...aiConsultFeedback.value }
  if (next[message.id] === value) delete next[message.id]
  else next[message.id] = value
  aiConsultFeedback.value = next
  scheduleAiConsultPersist()
  appToast.success(next[message.id] ? (value === 'up' ? '已记录：这条回答有用' : '已记录：这条回答需要改进') : '已取消反馈')
}

function aiConsultBranchInfo(message?: ConsultUiMessage) {
  if (!message) return null
  return aiConsultBranchByAssistantId.value.get(message.id) ?? null
}

function switchAiConsultBranch(message: ConsultUiMessage, targetIndex: number) {
  if (aiConsultStreaming.value) return
  const info = aiConsultBranchInfo(message)
  const target = info?.versions[targetIndex]
  if (!info || !target || target.id === message.id) return
  stopAiSpeak()
  const nextMessages = replaceConsultBranchMessage(aiConsultMessages.value, message.id, target)
  if (nextMessages === aiConsultMessages.value) return
  aiConsultMessages.value = nextMessages
  aiConsultApiError.value = ''
  scheduleAiConsultPersist()
  nextTick(scheduleAiJumpLatestUpdate)
  appToast.info(`已切换到第 ${targetIndex + 1} / ${info.versions.length} 版回答`)
}

function stopAiSpeak() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      /* ignore */
    }
  }
  speechUtterance = null
  aiSpeakingId.value = ''
}

function speakingAiMessage(message?: ConsultUiMessage): boolean {
  return Boolean(message && aiSpeakingId.value === message.id)
}

function speakAiMessage(message?: ConsultUiMessage) {
  const target = message ?? aiConsultAssistant.value
  if (!target || aiConsultStreaming.value) return
  if (aiSpeakingId.value === target.id) {
    stopAiSpeak()
    return
  }
  const text = stripMarkdownForSpeech(aiConsultMessageText(target))
  if (!text) return
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    appToast.info('当前浏览器不支持语音朗读')
    return
  }
  stopAiSpeak()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'zh-CN'
  utterance.rate = 1
  utterance.pitch = 1
  try {
    const voices = window.speechSynthesis.getVoices()
    const zhVoice = voices.find((voice) => /^zh/i.test(voice.lang)) || voices.find((voice) => /chinese|中文|普通话/i.test(voice.name))
    if (zhVoice) utterance.voice = zhVoice
  } catch {
    /* getVoices 可能为空，使用浏览器默认语音 */
  }
  utterance.onend = () => {
    if (speechUtterance === utterance) {
      speechUtterance = null
      aiSpeakingId.value = ''
    }
  }
  utterance.onerror = () => {
    if (speechUtterance === utterance) {
      speechUtterance = null
      aiSpeakingId.value = ''
      appToast.info('语音朗读暂时不可用')
    }
  }
  speechUtterance = utterance
  aiSpeakingId.value = target.id
  try {
    window.speechSynthesis.speak(utterance)
  } catch {
    speechUtterance = null
    aiSpeakingId.value = ''
    appToast.info('语音朗读暂时无法启动')
  }
}

function aiConsultUserQuotes(message: ConsultUiMessage): { items: Array<{ source: string; text: string }>; body: string } {
  return parseConsultQuotesWithSource(aiConsultMessageText(message))
}

function focusFollowupInput() {
  nextTick(() => {
    const el = aiFollowupInputRef.value
    if (!el) return
    el.focus()
    const end = el.value.length
    try {
      el.setSelectionRange(end, end)
    } catch {
      /* ignore */
    }
  })
}

function quoteAiText(text: string, source = '') {
  const next = appendConsultQuote(aiConsultFollowupInput.value, text, 1000, source)
  if (next === null) {
    appToast.info('追问已接近 1000 字上限，请先精简再引用')
    return
  }
  aiConsultFollowupInput.value = next
  aiConsultFollowupError.value = ''
  appToast.success(source ? '已引用到追问输入框（附来源）' : '已引用到追问输入框')
  focusFollowupInput()
}

function appendDictation(text: string) {
  const clean = String(text ?? '').trim()
  if (!clean) return
  const current = aiConsultFollowupInput.value.trim()
  const joined = current ? `${current} ${clean}` : clean
  if (joined.length > 1000) appToast.info('语音内容较长，已截到 1000 字上限')
  aiConsultFollowupInput.value = joined.slice(0, 1000)
  aiConsultFollowupError.value = ''
  focusFollowupInput()
}

function triggerAiAttachmentPicker() {
  aiConsultFileInputRef.value?.click()
}

function triggerAiDictate() {
  document.querySelector<HTMLButtonElement>('#ai-consult .ai-dictate-btn')?.click()
}

function showQuoteHint() {
  appToast.info('选中 AI 回答、证据或工具卡里的文字，浮出「引用追问」按钮即可带入原话')
}

function updateAiJumpLatest() {
  aiJumpRaf = 0
  if (typeof window === 'undefined') return
  const section = document.getElementById('ai-consult')
  if (!section) {
    aiJumpLatestVisible.value = false
    return
  }
  const rect = section.getBoundingClientRect()
  const hasAnswer = aiConsultMessages.value.some((message) => message.role === 'assistant')
  const longContent = rect.height > window.innerHeight * 1.05
  aiJumpLatestVisible.value =
    hasAnswer && longContent && rect.top < window.innerHeight * 0.55 && rect.bottom > window.innerHeight + 80
}

function scheduleAiJumpLatestUpdate() {
  if (typeof window === 'undefined' || aiJumpRaf) return
  aiJumpRaf = requestAnimationFrame(updateAiJumpLatest)
}

function jumpToAiLatest() {
  const form = document.querySelector<HTMLElement>('#ai-consult .ai-followup-form')
  const answers = document.querySelectorAll('#ai-consult .ai-consult-answer, #ai-consult .ai-past-answer')
  const anchor = form ?? (answers[answers.length - 1] as HTMLElement | undefined)
  if (!anchor) return
  const rect = anchor.getBoundingClientRect()
  const top = form
    ? Math.max(0, rect.bottom + window.scrollY - window.innerHeight + 24)
    : Math.max(0, rect.top + window.scrollY - 88)
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' })
}

useEventListener(window, 'scroll', scheduleAiJumpLatestUpdate, { passive: true })
useEventListener(window, 'resize', scheduleAiJumpLatestUpdate)
useEventListener(window, 'keydown', onGlobalConsultKeydown)
watch(aiConsultMessages, () => nextTick(scheduleAiJumpLatestUpdate))
watch(aiConsultStreaming, () => nextTick(scheduleAiJumpLatestUpdate))

function followUpSections(answer: AnswerView) {
  const linesOf = (key: string) => answer.sections.find((section) => section.key === key)?.lines ?? []
  return { duan: linesOf('duan'), xing: linesOf('xing') }
}

async function submitFollowUp() {
  const question = followUpQuestion.value.trim()
  if (question.length < 2 || followUpBusy.value || followUpRemaining.value <= 0) return
  followUpBusy.value = true
  followUpError.value = ''
  try {
    await $fetch(`/api/readings/${id}/followups`, {
      method: 'POST',
      body: { question, domain: detail.value?.domain },
    })
    followUpQuestion.value = ''
    await refreshFollowUps()
  } catch (error) {
    followUpError.value = errorMessage(error, '追问暂时失败，请稍后再试')
  } finally {
    followUpBusy.value = false
  }
}

function sectionLineClass(line: string) {
  return line.startsWith('>') ? 'quote-line' : ''
}

function cleanLine(line: string) {
  return line.replace(/^>\s*/, '').replace(/^- /, '')
}

</script>

<template>
  <div class="container reading-wrap">
    <div v-if="error || !detail" class="empty-state" style="margin-top: 60px">
      <strong>没有找到这份报告</strong>
      <p>它可能属于另一个账号或设备，也可能链接有误。</p>
      <div style="margin-top: 18px">
        <NuxtLink to="/divine" class="btn btn-primary">重新问一件事</NuxtLink>
      </div>
    </div>

    <template v-else>
      <header class="reading-head">
        <div class="reading-meta-row">
          <span class="tag tag-red">{{ domainLabel(detail.domain) }}</span>
          <span class="tag tag-jade">两师会诊</span>
          <span class="tag">默认引擎 · 本地计算</span>
          <span v-if="detail.owner" class="tag tag-gold">已保存在我的账号</span>
        </div>
        <h1 class="reading-question">{{ detail.question }}</h1>
        <div class="reading-submeta">
          <span>生成于 {{ formatDateTime(detail.createdAt) }}</span>
          <span v-if="detail.askedGanzhi">干支 {{ detail.askedGanzhi.pillars.year }}年 {{ detail.askedGanzhi.pillars.month }}月 {{ detail.askedGanzhi.pillars.day }}日 · {{ detail.askedGanzhi.dayGan }}{{ detail.askedGanzhi.dayWuxing }}日主</span>
          <span>报告编号 {{ detail.id }}</span>
          <span v-if="detail.match.request.birth">已按生辰排盘 · 真太阳时校正</span>
          <span v-else>无生辰 · 按问时起梅花卦</span>
        </div>
        <div class="reading-actions no-print" style="margin-top: 18px">
          <button v-if="detail.canShare" type="button" class="btn btn-outline btn-sm" :disabled="sharing" @click="copyShareLink">
            {{ copied ? '只读链接已复制' : detail.share ? '复制只读链接' : '生成只读分享' }}
          </button>
          <button v-if="detail.canShare && detail.share" type="button" class="btn btn-ghost btn-sm" :disabled="sharing" @click="revokeShare">
            停止分享
          </button>
          <ReportPosterExport :reading="posterReading" :filename="`reading-${detail.id}`" />
          <button type="button" class="btn btn-outline btn-sm" @click="printReport">打印 / 存为 PDF</button>
          <NuxtLink to="/divine" class="btn btn-outline btn-sm">再问一件事</NuxtLink>
        </div>
        <div v-if="detail.canShare && detail.share" class="reading-share-row no-print">
          <input
            class="input reading-share-input"
            :value="shareUrl"
            readonly
            aria-label="只读分享链接"
            @focus="selectShareInput"
          />
        </div>
        <p v-if="detail.canShare" class="reading-share-hint no-print">
          只读链接可发给他人查看；出生日期与时刻不会出现在分享页，撤销后旧链接立即失效。
        </p>
        <div v-if="shareError" class="status-message error no-print" style="margin-top: 10px">{{ shareError }}</div>
      </header>

      <nav class="report-toc no-print" aria-label="报告目录">
        <span class="report-toc-label">目录</span>
        <a
          v-for="item in tocItems"
          :key="item.id"
          :href="`#${item.id}`"
          :class="{ active: activeToc === item.id }"
          :aria-current="activeToc === item.id ? 'location' : undefined"
          >{{ item.label }}</a
        >
      </nav>

      <div v-if="notice" class="notice-box" style="margin-top: 24px">
        <div><strong>边界提醒：</strong>{{ notice }}</div>
      </div>

      <!-- 盘面速览 -->
      <section v-if="uniqueFacts.length" id="facts" class="report-section">
        <div class="report-section-head">
          <div>
            <h2 class="report-title">盘面速览</h2>
            <p class="report-sub">先把盘面画出来，不急着看断语；以下均由确定性内核计算，可逐项核对。</p>
          </div>
        </div>
        <ReportFacts :facts="uniqueFacts" />
      </section>

      <!-- AI 流式会诊（第三位会诊者） -->
      <section id="ai-consult" class="report-section no-print">
        <div class="agent-box ai-consult-box">
          <div class="agent-head">
            <div>
              <span class="agent-kicker">第三位会诊者 · 模型实时思考</span>
              <h2 class="agent-title">AI 会诊</h2>
              <p class="agent-sub">
                完整阅读你的问题与补充上下文，结合确定性盘面、两位先生与古籍原文，边思考边流式给出会诊意见；原始推理过程不展示，只保留思考状态与可核对结论。
              </p>
              <div v-if="aiConsultMessages.length" class="ai-consult-summary">
                <span class="ai-summary-title">{{ aiConsultSummary.title }}</span>
                <span v-for="tag in aiConsultSummary.tags" :key="tag" class="tag">{{ tag }}</span>
              </div>
            </div>
            <div class="ai-consult-head-actions no-print">
              <button
                v-if="aiConsultMessages.length > 0"
                type="button"
                class="btn btn-ghost btn-sm"
                aria-label="在当前会诊内查找"
                @click="openAiConsultSearch"
              >
                <Search :size="13" aria-hidden="true" /> 查找
              </button>
              <button
                v-if="aiConsultMessages.length > 0"
                type="button"
                class="btn btn-ghost btn-sm"
                :disabled="aiConsultStreaming"
                @click="copyAiConsultTranscript"
              >
                {{ aiConsultTranscriptCopied ? '已复制全文' : '复制全文' }}
              </button>
              <button
                v-if="aiConsultMessages.length > 0"
                type="button"
                class="btn btn-ghost btn-sm"
                :disabled="aiConsultStreaming"
                @click="aiConsultExportOpen = true"
              >
                导出记录
              </button>
              <button
                v-if="aiConsultMessages.length > 0"
                type="button"
                class="btn btn-ghost btn-sm"
                :disabled="aiConsultStreaming"
                @click="aiConsultShareOpen = true"
              >
                分享快照
              </button>
              <button
                v-if="aiConsultModels.length >= 2"
                type="button"
                class="btn btn-ghost btn-sm"
                title="同一问题并发请求两个模型，并排查看差异；不改变当前会诊"
                @click="aiConsultCompareOpen = true"
              >
                <Columns2 :size="13" aria-hidden="true" /> 模型对照
              </button>
              <button type="button" class="btn btn-jade agent-cta" :disabled="aiConsultStreaming" @click="runAiConsult(true)">
                {{ aiConsultStreaming ? '会诊中…' : '重新会诊' }}
              </button>
            </div>
          </div>

          <p class="sr-only" role="status" aria-live="polite">{{ aiConsultA11yAnnouncement }}</p>
          <div v-if="aiConsultSearchOpen" class="ai-search-bar no-print" role="search" aria-label="会话内查找">
            <Search :size="14" aria-hidden="true" />
            <input
              ref="aiConsultSearchInputRef"
              v-model="aiConsultSearchQuery"
              class="ai-search-input"
              type="search"
              maxlength="60"
              placeholder="查找会诊内容…（回车下一处，Shift+回车上一处）"
              aria-label="查找会诊内容"
              @keydown.enter.prevent="stepAiConsultSearch($event.shiftKey ? -1 : 1)"
              @keydown.esc.prevent="closeAiConsultSearch"
            />
            <span class="ai-search-count" aria-live="polite">{{ aiConsultSearchTotal ? `${aiConsultSearchIndex + 1} / ${aiConsultSearchTotal}` : '0 / 0' }}</span>
            <button type="button" class="ai-search-btn" :disabled="!aiConsultSearchTotal" aria-label="上一处匹配" title="上一处" @click="stepAiConsultSearch(-1)">
              <ChevronUp :size="14" aria-hidden="true" />
            </button>
            <button type="button" class="ai-search-btn" :disabled="!aiConsultSearchTotal" aria-label="下一处匹配" title="下一处" @click="stepAiConsultSearch(1)">
              <ChevronDown :size="14" aria-hidden="true" />
            </button>
            <button type="button" class="ai-search-btn" aria-label="关闭查找" title="关闭查找（Esc）" @click="closeAiConsultSearch">
              <X :size="14" aria-hidden="true" />
            </button>
          </div>
          <div v-if="aiConsultUndoSnapshot" class="ai-undo-bar no-print" role="status">
            <Undo2 :size="14" aria-hidden="true" />
            <span>已开始新的会诊，旧对话与历史版本已暂存 {{ aiConsultUndoSeconds }} 秒</span>
            <button type="button" class="ai-undo-btn" @click="undoAiConsultRegenerate">撤销并恢复</button>
          </div>
          <div v-if="aiConsultState !== 'idle' || aiConsultThreadMessages.length || aiConsultPending" class="ai-consult-body">
            <!-- 历史多轮：用户追问气泡 + 过去的 AI 回复（当前最新回复在下面按实时状态块渲染） -->
            <template v-for="message in aiConsultThreadMessages" :key="message.id">
              <div v-if="message.role === 'user'" class="ai-followup-bubble">
                <div class="ai-followup-head">
                  <strong>你的追问</strong>
                  <span v-if="aiConsultEditingId !== message.id" class="ai-followup-actions">
                    <button
                      v-if="message.id === aiConsultEditableUserId"
                      type="button"
                      class="ai-followup-edit-btn"
                      :disabled="aiConsultStreaming"
                      @click="startEditAiMessage(message)"
                    >
                      编辑后重发
                    </button>
                  </span>
                </div>
                <template v-if="aiConsultEditingId === message.id">
                  <textarea
                    v-model="aiConsultEditingDraft"
                    class="textarea ai-followup-edit-input"
                    rows="3"
                    maxlength="1000"
                    aria-label="编辑追问"
                  />
                  <p v-if="aiConsultEditingError" class="ai-followup-error">{{ aiConsultEditingError }}</p>
                  <div class="ai-followup-edit-buttons">
                    <button type="button" class="btn btn-primary btn-sm" :disabled="aiConsultStreaming" @click="saveEditAiMessage(message)">
                      保存并重发
                    </button>
                    <button type="button" class="btn btn-ghost btn-sm" @click="cancelEditAiMessage">取消</button>
                  </div>
                </template>
                <template v-else>
                  <div v-if="aiConsultUserQuotes(message).items.length" class="ai-followup-quote">
                    <span class="ai-followup-quote-label">引用会诊原文</span>
                    <div v-for="(item, quoteIndex) in aiConsultUserQuotes(message).items" :key="quoteIndex" class="ai-followup-quote-item">
                      <span v-if="item.source" class="ai-followup-quote-source">{{ item.source }}</span>
                      <p>{{ item.text }}</p>
                    </div>
                  </div>
                  <p v-if="aiConsultUserQuotes(message).body" class="ai-followup-text">{{ aiConsultUserQuotes(message).body }}</p>
                </template>
              </div>

              <div
                v-else-if="aiConsultPending || message.id !== aiConsultLatestAssistantId"
                class="ai-past-turn"
                v-memo="[message, aiConsultCopiedId, aiConsultFeedback[message.id], aiSpeakingId, aiConsultEditingId]"
              >
                <span class="ai-past-kicker">AI 会诊</span>
                <template v-for="(part, partIndex) in aiConsultMessageParts(message)" :key="`${message.id}-${partIndex}`">
                  <AiToolStepCard v-if="isToolUIPart(part as never)" :part="part" />
                  <div
                    v-else-if="isTextUIPart(part as never)"
                    class="ai-past-answer"
                    v-html="renderArticleMarkdownCached(String((part as { text?: string }).text ?? ''))"
                  />
                </template>
                <AiEvidencePanel
                  v-if="aiConsultMessageEvidence(message)"
                  :data="aiConsultMessageEvidence(message) || {}"
                  @quote="quoteAiText"
                />
                <div v-if="aiConsultMessageDoneMeta(message)" class="ai-past-meta">
                  <span>{{ aiConsultMessageDoneMeta(message)?.mode === 'local' ? '本地规则整理' : (aiConsultMessageDoneMeta(message)?.model ?? 'Mastra 模型').split('/').pop() }}</span>
                  <span>用时 {{ ((aiConsultMessageDoneMeta(message)?.durationMs ?? 0) / 1000).toFixed(1) }}s</span>
                  <span v-if="aiConsultMessageDoneMeta(message)?.toolCalls?.length">工具 {{ aiConsultMessageDoneMeta(message)?.toolCalls?.length }} 次</span>
                </div>
                <AiBranchPicker
                  v-if="aiConsultBranchInfo(message)"
                  :total="aiConsultBranchInfo(message)?.versions.length ?? 1"
                  :index="aiConsultBranchInfo(message)?.index ?? 0"
                  :disabled="aiConsultStreaming"
                  @select="switchAiConsultBranch(message, $event)"
                />
                <AiMessageActions
                  compact
                  :streaming="false"
                  :can-copy="Boolean(aiConsultMessageText(message))"
                  :copied="aiConsultCopiedId === message.id"
                  :can-regenerate="false"
                  :can-feedback="true"
                  :feedback="aiConsultFeedbackFor(message)"
                  :can-speak="aiSpeakSupported && Boolean(aiConsultMessageText(message))"
                  :speaking="speakingAiMessage(message)"
                  @copy="copyAiMessage(message)"
                  @vote="voteAiMessage(message, $event)"
                  @speak="speakAiMessage(message)"
                />
              </div>
            </template>

            <!-- 当前最新 AI 回复（流式或完成/停止/失败） -->
            <template v-if="aiConsultAssistant">
              <AiReasoningBlock
                v-if="aiConsultState === 'preparing' || aiConsultState === 'thinking' || aiConsultState === 'answering' || aiConsultHiddenChars > 0 || aiConsultState === 'done' || aiConsultState === 'stopped'"
                :active="aiConsultState === 'preparing' || aiConsultState === 'thinking'"
                :hidden-chars="aiConsultHiddenChars"
                :duration-seconds="aiConsultState === 'done' ? Number(aiConsultDoneSeconds) : aiConsultElapsed"
                :phase="aiConsultState"
                :tool-count="aiConsultToolParts.length"
              />

              <div class="ai-consult-status" :class="{ 'is-live': aiConsultStreaming, 'is-error': aiConsultState === 'error' }">
                <span class="ai-status-dot" aria-hidden="true"></span>
                <div class="ai-status-copy">
                  <template v-if="aiConsultState === 'error'">
                    <strong>AI 会诊暂未完成</strong>
                    <span>{{ aiConsultErrorText || 'AI 会诊暂时不可用，两位先生的确定性会诊仍可继续阅读。' }}</span>
                  </template>
                  <template v-else-if="aiConsultState === 'done'">
                    <strong>会诊完成</strong>
                    <span>
                      {{ aiConsultMeta?.mode === 'mastra' ? (aiConsultModelLabel || 'Mastra 模型') : '本地规则整理' }} · 用时
                      {{ aiConsultDoneSeconds }}s · {{ aiConsultReasoningLabel
                      }}<template v-if="aiConsultToolCalls.length"> · 工具 {{ aiConsultToolCalls.length }} 次</template
                      ><template v-if="aiConsultMeta?.passageCount"> · 参考古籍 {{ aiConsultMeta.passageCount }} 则</template>
                      <template v-if="aiConsultMeta?.fallbackUsed"> · 已回退备用模型</template>
                      <template v-if="aiConsultMeta?.rewriteMode"> · 改写：{{ CONSULT_REWRITE_LABEL[aiConsultMeta.rewriteMode as ConsultRewriteMode] ?? aiConsultMeta.rewriteMode }}</template>
                      <template v-if="aiConsultMeta?.promptVersion"> · Prompt {{ aiConsultMeta.promptVersion }}</template>
                      <template v-if="aiConsultMeta?.coolingSkipped?.length"> · 已跳过冷却模型 {{ aiConsultMeta.coolingSkipped.length }} 个</template>
                    </span>
                  </template>
                  <template v-else-if="aiConsultState === 'stopped'">
                    <strong>已停止生成</strong>
                    <span>已保留生成到一半的会诊意见，可以重新生成或继续追问。</span>
                  </template>
                  <template v-else>
                    <strong>
                      <AiShimmer v-if="aiConsultState === 'preparing' || aiConsultState === 'thinking'">{{ aiConsultLiveTitle }}</AiShimmer>
                      <template v-else>{{ aiConsultLiveTitle }}</template>
                    </strong>
                    <span>{{ aiConsultStatusLine }}</span>
                  </template>
                </div>
                <span v-if="aiConsultStreaming" class="ai-status-elapsed">{{ aiConsultElapsed }}s · 流式生成中</span>
              </div>

              <AiBranchPicker
                v-if="!aiConsultStreaming && aiConsultBranchInfo(aiConsultAssistant)"
                :total="aiConsultBranchInfo(aiConsultAssistant)?.versions.length ?? 1"
                :index="aiConsultBranchInfo(aiConsultAssistant)?.index ?? 0"
                :disabled="aiConsultStreaming"
                @select="aiConsultAssistant && switchAiConsultBranch(aiConsultAssistant, $event)"
              />

              <AiEvidencePanel v-if="aiConsultEvidenceData" :data="aiConsultEvidenceData" @quote="quoteAiText" />

              <div v-if="aiConsultOutlineVisible && !aiConsultStreaming && aiConsultAnswerText" class="ai-outline no-print">
                <button
                  type="button"
                  class="ai-outline-toggle"
                  :aria-expanded="aiConsultOutlineOpen"
                  @click="aiConsultOutlineOpen = !aiConsultOutlineOpen"
                >
                  <ListOrdered :size="13" aria-hidden="true" /> 回答大纲 · {{ aiConsultHeadings.length }} 节
                  <ChevronDown v-if="!aiConsultOutlineOpen" :size="13" aria-hidden="true" />
                  <ChevronUp v-else :size="13" aria-hidden="true" />
                </button>
                <div v-if="aiConsultOutlineOpen" class="ai-outline-list">
                  <button
                    v-for="heading in aiConsultHeadings"
                    :key="heading.index"
                    type="button"
                    class="ai-outline-item"
                    :class="`is-h${heading.level}`"
                    @click="jumpToAiHeading(heading)"
                  >
                    {{ heading.text }}
                  </button>
                </div>
              </div>

              <div v-if="aiConsultVisibleParts.length" class="ai-consult-parts">
                <template v-for="(part, index) in aiConsultVisibleParts" :key="`${(part as { type?: string }).type ?? 'part'}-${index}`">
                  <AiToolStepCard v-if="isToolUIPart(part as never)" :part="part" />
                  <div
                    v-else-if="isTextUIPart(part as never)"
                    class="ai-consult-answer"
                    v-html="renderArticleMarkdownCached((part as { text?: string }).text ?? '')"
                  />
                </template>
              </div>
              <div v-else-if="aiConsultState === 'error'" class="ai-consult-fallback">
                <p>AI 会诊暂时不可用，两位先生的确定性会诊与盘面事实不受影响，可继续往下阅读。</p>
              </div>

              <div v-if="aiConsultRecoveryAvailable || aiConsultRecoveryDraft" class="ai-recovery-box no-print">
                <div>
                  <strong>本轮中断前已保留片段</strong>
                  <p v-if="aiConsultRecoveryDraft">{{ aiConsultRecoveryDraft.slice(0, 600) }}{{ aiConsultRecoveryDraft.length > 600 ? '…' : '' }}</p>
                  <p v-else>已记录本轮问题，可直接恢复本轮继续会诊。</p>
                </div>
                <button
                  v-if="aiConsultRecoveryAvailable"
                  type="button"
                  class="btn btn-outline btn-sm"
                  :disabled="aiConsultStreaming"
                  @click="recoverAiConsultTurn"
                >
                  <RotateCcw :size="13" aria-hidden="true" /> 恢复本轮
                </button>
              </div>

              <AiMessageActions
                :streaming="aiConsultStreaming"
                :copied="aiConsultCopied"
                :can-copy="Boolean(aiConsultAnswerText)"
                :can-regenerate="Boolean(detail)"
                :can-feedback="!aiConsultStreaming && Boolean(aiConsultAssistant)"
                :feedback="aiConsultFeedbackFor(aiConsultAssistant)"
                :can-speak="aiSpeakSupported && Boolean(aiConsultAnswerText)"
                :speaking="speakingAiMessage(aiConsultAssistant)"
                @copy="copyAiConsult"
                @stop="stopAiConsult"
                @regenerate="regenerateAiAnswer"
                @vote="voteAiMessage(aiConsultAssistant, $event)"
                @speak="speakAiMessage(aiConsultAssistant)"
              />

              <div v-if="aiConsultState === 'done' && !aiConsultStreaming && aiConsultAssistant" class="ai-rewrite-bar no-print" role="group" aria-label="快捷改写当前回答">
                <span>快捷改写</span>
                <button
                  v-for="preset in CONSULT_REWRITE_PRESETS"
                  :key="preset.mode"
                  type="button"
                  class="ai-rewrite-btn"
                  :title="preset.hint"
                  :disabled="aiConsultStreaming"
                  @click="rewriteAiAnswer(preset.mode)"
                >
                  {{ preset.label }}
                </button>
              </div>
            </template>

            <!-- 新一轮追问已发出、assistant 消息尚未到达：流式占位 -->
            <template v-else-if="aiConsultPending">
              <AiReasoningBlock
                :active="aiConsultState === 'preparing' || aiConsultState === 'thinking'"
                :hidden-chars="aiConsultHiddenChars"
                :duration-seconds="aiConsultElapsed"
                :phase="aiConsultState"
                :tool-count="0"
              />
              <div class="ai-consult-status is-live">
                <span class="ai-status-dot" aria-hidden="true"></span>
                <div class="ai-status-copy">
                  <strong>
                    <AiShimmer v-if="aiConsultState === 'preparing' || aiConsultState === 'thinking'">{{ aiConsultLiveTitle }}</AiShimmer>
                    <template v-else>{{ aiConsultLiveTitle }}</template>
                  </strong>
                  <span>{{ aiConsultStatusLine }}</span>
                </div>
                <span class="ai-status-elapsed">{{ aiConsultElapsed }}s · 流式生成中</span>
              </div>
              <AiMessageActions :streaming="true" :can-copy="false" :can-regenerate="false" @stop="stopAiConsult" />
            </template>

            <!-- 首轮/追问在返回 assistant 前就失败：错误与重试 -->
            <template v-else-if="aiConsultState === 'error'">
              <div class="ai-consult-status is-error">
                <span class="ai-status-dot" aria-hidden="true"></span>
                <div class="ai-status-copy">
                  <strong>AI 会诊暂未完成</strong>
                  <span>{{ aiConsultErrorText || 'AI 会诊暂时不可用，两位先生的确定性会诊仍可继续阅读。' }}</span>
                </div>
              </div>
              <div class="ai-consult-fallback">
                <p>AI 会诊暂时不可用，两位先生的确定性会诊与盘面事实不受影响，可继续往下阅读。</p>
              </div>
              <div v-if="aiConsultRecoveryAvailable" class="ai-recovery-box no-print">
                <div>
                  <strong>本轮中断，可恢复重试</strong>
                  <p>保留了你刚才的问题，不会重复追加消息。</p>
                </div>
                <button type="button" class="btn btn-outline btn-sm" :disabled="aiConsultStreaming" @click="recoverAiConsultTurn">
                  <RotateCcw :size="13" aria-hidden="true" /> 恢复本轮
                </button>
              </div>
              <AiMessageActions :can-copy="false" :can-regenerate="Boolean(detail)" @regenerate="regenerateAiAnswer" />
            </template>
          </div>

          <form v-if="detail" class="ai-followup-form no-print" @submit.prevent="submitAiFollowup">
            <div class="ai-followup-form-head">
              <strong>继续追问 AI 会诊</strong>
              <div class="ai-followup-form-tools">
                <button
                  type="button"
                  class="ai-attach-btn"
                  :class="{ 'is-active': aiConsultContextOpen }"
                  :aria-expanded="aiConsultContextOpen"
                  title="本机长期背景速记：启用后随每次会诊进入上下文，不进入公开快照"
                  @click="aiConsultContextOpen = !aiConsultContextOpen"
                >
                  <NotebookPen :size="13" aria-hidden="true" /> 背景{{ aiConsultContextActiveCount ? ` ${aiConsultContextActiveCount}` : '' }}
                </button>
                <button
                  type="button"
                  class="ai-attach-btn"
                  :disabled="aiConsultStreaming"
                  title="添加 TXT / Markdown 背景资料（单个 ≤20KB，最多 2 个）"
                  @click="triggerAiAttachmentPicker"
                >
                  <Paperclip :size="13" aria-hidden="true" /> 附件{{ aiConsultAttachments.length ? ` ${aiConsultAttachments.length}` : '' }}
                </button>
                <input
                  ref="aiConsultFileInputRef"
                  class="sr-only"
                  type="file"
                  accept=".txt,.md,.markdown,text/plain,text/markdown"
                  aria-label="选择 TXT 或 Markdown 背景资料附件"
                  @change="onAiConsultFileSelected"
                />
                <label v-if="aiConsultModels.length" class="ai-model-picker" title="选择本轮优先使用的模型；冷却中模型可选作强制重试，失败仍会自动回退其他候选">
                  <span>模型</span>
                  <select v-model="aiConsultModel" :disabled="aiConsultStreaming" aria-label="会诊模型偏好">
                    <option value="">自动（主备回退）</option>
                    <option v-for="model in aiConsultModels" :key="model" :value="model">
                      {{ aiConsultModelOptionLabel(model) }}
                    </option>
                  </select>
                </label>
                <span>{{ aiConsultFollowupInput.length }} / 1000</span>
              </div>
            </div>
            <div v-if="aiConsultContextOpen" class="ai-context-notes no-print">
              <div class="ai-context-notes-head">
                <strong><NotebookPen :size="13" aria-hidden="true" /> 长期背景速记</strong>
                <span>仅存本机浏览器 · 启用后随每次会诊进入上下文，不进入公开快照</span>
                <button type="button" class="ai-context-note-close" aria-label="收起背景速记" @click="aiConsultContextOpen = false"><X :size="13" aria-hidden="true" /></button>
              </div>
              <ul v-if="aiConsultContextNotes.length" class="ai-context-notes-list">
                <li v-for="(note, index) in aiConsultContextNotes" :key="note.id">
                  <label>
                    <input type="checkbox" :checked="note.enabled !== false" @change="toggleAiConsultContextNote(index)" />
                    <span>{{ note.text }}</span>
                  </label>
                  <button type="button" class="ai-context-note-remove" :aria-label="`删除背景速记 ${index + 1}`" title="删除这条" @click="removeAiConsultContextNote(index)">
                    <X :size="12" aria-hidden="true" />
                  </button>
                </li>
              </ul>
              <p v-else class="ai-context-notes-empty">还没有速记。可以记录长期目标、家庭情况或已经做过的决定，下次会诊不用重复说明。</p>
              <div class="ai-context-note-add">
                <input
                  v-model="aiConsultContextDraft"
                  type="text"
                  maxlength="500"
                  placeholder="例如：在职备考，平时时间有限，目前住在某地…"
                  aria-label="新增背景速记"
                  @keydown.enter.prevent="addAiConsultContextNote"
                />
                <button type="button" class="btn btn-outline btn-sm" @click="addAiConsultContextNote">保存速记</button>
              </div>
              <p class="ai-context-note-hint">最多 8 条、每条 500 字；关闭勾选即暂停使用。敏感隐私（证件号、密码、精确住址）请勿写入。</p>
              <p v-if="aiConsultContextError" class="ai-attachment-error">{{ aiConsultContextError }}</p>
            </div>
            <div v-if="aiConsultAttachments.length || aiConsultAttachmentError" class="ai-attachments no-print">
              <span v-for="(attachment, index) in aiConsultAttachments" :key="`${attachment.name}-${index}`" class="ai-attachment-chip">
                <Paperclip :size="12" aria-hidden="true" /> {{ attachment.name }} · {{ attachment.text.length }} 字
                <button type="button" :aria-label="`移除附件 ${attachment.name}`" title="移除附件" @click="removeAiConsultAttachment(index)">
                  <X :size="11" aria-hidden="true" />
                </button>
              </span>
              <p v-if="aiConsultAttachmentError" class="ai-attachment-error">{{ aiConsultAttachmentError }}</p>
            </div>
            <div v-if="aiConsultQueue.length" class="ai-queue no-print" aria-live="polite">
              <div class="ai-queue-head">
                <span><ListOrdered :size="13" aria-hidden="true" /> 待发送 {{ aiConsultQueue.length }} 条</span>
                <button type="button" class="ai-queue-clear" @click="clearAiConsultQueue">清空排队</button>
              </div>
              <ul class="ai-queue-list">
                <li v-for="(item, index) in aiConsultQueue" :key="item.id">
                  <span class="ai-queue-index">{{ index + 1 }}</span>
                  <span class="ai-queue-text">{{ item.text }}</span>
                  <button
                    type="button"
                    class="ai-queue-remove"
                    :aria-label="`取消第 ${index + 1} 条排队`"
                    title="取消这条排队"
                    @click="removeQueuedFollowup(item.id)"
                  >
                    ✕
                  </button>
                </li>
              </ul>
            </div>
            <div class="ai-followup-form-row">
              <textarea
                ref="aiFollowupInputRef"
                v-model="aiConsultFollowupInput"
                class="textarea ai-followup-input"
                rows="2"
                maxlength="1000"
                :placeholder="aiConsultStreaming ? '当前回答生成中，输入内容会加入待发送队列（最多 3 条）…' : '例如：如果三个月内没有明确消息，我第一步先做什么？'"
                aria-label="继续追问 AI 会诊"
                @keydown.enter.exact.prevent="submitAiFollowup"
              />
              <AiDictateButton :disabled="aiConsultStreaming" @transcript="appendDictation" />
              <button
                type="submit"
                class="btn btn-jade btn-sm"
                :disabled="aiConsultFollowupInput.trim().length < 2 || (aiConsultStreaming && aiConsultQueue.length >= MAX_CONSULT_QUEUE)"
              >
                {{ aiConsultStreaming ? '排队' : '追问 AI' }}
              </button>
            </div>
            <div class="ai-mobile-quickbar no-print" role="group" aria-label="移动端快捷操作">
              <button type="button" class="ai-quick-btn" @click="triggerAiDictate">语音</button>
              <button type="button" class="ai-quick-btn" @click="triggerAiAttachmentPicker">附件</button>
              <button type="button" class="ai-quick-btn" @click="showQuoteHint">引用提示</button>
              <button type="button" class="ai-quick-btn" @click="openAiConsultSearch">查找</button>
              <button type="button" class="ai-quick-btn is-primary" :disabled="aiConsultFollowupInput.trim().length < 2" @click="submitAiFollowup">发送</button>
            </div>
            <p v-if="aiConsultFollowupError" class="ai-followup-error">{{ aiConsultFollowupError }}</p>
            <p v-else class="ai-followup-hint">可选中上方 AI 回答、证据或工具卡里的文字，点「引用追问」带入原话并标注来源；生成中仍可继续输入并排队（最多 3 条）。支持附带 TXT/MD 背景资料（≤20KB，仅进入本轮证据预算，不进入公开快照）。追问会沿用本报告的盘面、两师会诊、古籍与本轮对话上下文，不改变原报告与公开分享。<NuxtLink to="/about#ai-consult-help" class="ai-help-link">了解会诊依据与隐私 →</NuxtLink></p>
            <div v-if="aiConsultState === 'done' && !aiConsultStreaming" class="ai-followup-suggestions">
              <button v-for="suggestion in AI_FOLLOWUP_SUGGESTIONS" :key="suggestion" type="button" class="ai-suggestion-chip" @click="sendSuggestion(suggestion)">
                {{ suggestion }}
              </button>
            </div>
          </form>
        </div>
        <AiQuoteSelection :disabled="aiConsultStreaming" @quote="quoteAiText" />
        <Teleport to="body">
          <Transition name="ai-jump-fade">
            <button
              v-if="aiJumpLatestVisible"
              type="button"
              class="ai-jump-latest no-print"
              aria-label="回到最新会诊内容"
              title="回到最新会诊内容"
              @click="jumpToAiLatest"
            >
              <ArrowDown :size="15" aria-hidden="true" />
              <span>回到最新</span>
            </button>
          </Transition>
        </Teleport>
        <AsyncAiConsultExportDialog
          v-if="aiConsultExportOpen"
          :open="true"
          :include-details="aiConsultExportIncludeDetails"
          :include-all-versions="aiConsultExportIncludeAllVersions"
          :markdown="aiConsultExportMarkdown"
          :json="aiConsultExportJson"
          @update:open="aiConsultExportOpen = $event"
          @update:include-details="aiConsultExportIncludeDetails = $event"
          @update:include-all-versions="aiConsultExportIncludeAllVersions = $event"
        />
        <AsyncAiConsultShareDialog
          v-if="aiConsultShareOpen"
          :open="true"
          :reading-id="id"
          :question="detail?.question"
          @update:open="aiConsultShareOpen = $event"
        />
        <AsyncAiConsultCompareDialog
          v-if="aiConsultCompareOpen"
          :open="true"
          :question="detail?.question || ''"
          :base-body="aiConsultCompareBaseBody"
          :models="aiConsultModels"
          :model-states="aiConsultModelStates"
          :default-model="aiConsultModel || aiConsultModels[0] || null"
          @update:open="aiConsultCompareOpen = $event"
        />
      </section>

      <!-- 两师会诊 -->
      <section id="masters" class="report-section">
        <div class="report-section-head">
          <div>
            <h2 class="report-title">两师会诊</h2>
            <p class="report-sub">两位不同门派的大师各自解读，保留分歧，不强行合成唯一答案。</p>
          </div>
        </div>

        <div v-if="detail.match.answers.length" class="answer-tabs" role="tablist" aria-label="两师会诊">
          <button
            v-for="(answer, index) in detail.match.answers"
            :key="answer.id"
            type="button"
            role="tab"
            class="answer-tab"
            :class="{ active: activeMasterIndex === index }"
            :aria-selected="activeMasterIndex === index"
            @click="activeMasterIndex = index"
          >
            <span class="master-glyph" :class="masterMeta(answer.masterId).classKey">{{ masterMeta(answer.masterId).glyph }}</span>
            <span class="answer-tab-copy">
              <strong>{{ masterMeta(answer.masterId).name }} <small>{{ index === 0 ? '甲' : '乙' }}</small></strong>
              <em>{{ masterMeta(answer.masterId).school }} · {{ masterMeta(answer.masterId).title }}</em>
            </span>
            <span class="answer-tab-dot" aria-hidden="true"></span>
          </button>
        </div>

        <article v-if="activeAnswer" :key="activeAnswer.id" class="answer-card answer-card-wide" role="tabpanel">
          <div class="answer-card-head">
            <span class="master-glyph" :class="masterMeta(activeAnswer.masterId).classKey">{{ masterMeta(activeAnswer.masterId).glyph }}</span>
            <div>
              <h4>{{ masterMeta(activeAnswer.masterId).name }}</h4>
              <p>{{ masterMeta(activeAnswer.masterId).school }} · {{ masterMeta(activeAnswer.masterId).title }}</p>
            </div>
            <span class="answer-head-hint">本门独立解读</span>
          </div>

          <div class="answer-card-body">
            <div v-if="activeAnswer.fallbackReason" class="notice-box info" style="margin-bottom: 18px; padding: 12px 14px; font-size: 14px">
              {{ activeAnswer.fallbackReason }}
            </div>

            <div class="answer-columns">
              <div class="answer-main">
                <span class="answer-kicker">断语</span>
                <template v-if="activeSections.duan">
                  <template v-for="(line, li) in activeSections.duan.lines" :key="li">
                    <div v-if="sectionLineClass(line)" class="quote-line">{{ cleanLine(line) }}</div>
                    <p v-else class="answer-line" :class="{ 'is-lead': li === 0 }">{{ cleanLine(line) }}</p>
                  </template>
                </template>
              </div>

              <aside class="answer-aside">
                <div v-if="activeSections.xing" class="answer-callout is-jade">
                  <span class="answer-kicker">行动建议</span>
                  <p v-for="(line, li) in activeSections.xing.lines" :key="li">{{ cleanLine(line) }}</p>
                </div>
                <div v-if="activeSections.yan" class="answer-callout">
                  <span class="answer-kicker">可验断言</span>
                  <p v-for="(line, li) in activeSections.yan.lines" :key="li">{{ cleanLine(line) }}</p>
                </div>
              </aside>
            </div>

            <div v-if="activeSections.pan || activeSections.ju" class="answer-details">
              <details v-if="activeSections.pan" class="answer-detail">
                <summary>
                  <span>盘面事实</span>
                  <strong>{{ activeSections.pan.lines.length }} 项</strong>
                  <em>展开核对</em>
                </summary>
                <div class="answer-detail-body answer-fact-lines">
                  <p v-for="(line, li) in activeSections.pan.lines" :key="li">{{ cleanLine(line) }}</p>
                </div>
              </details>
              <details v-if="activeSections.ju" class="answer-detail">
                <summary>
                  <span>所据古籍</span>
                  <strong>{{ activeSections.ju.lines.length }} 则</strong>
                  <em>展开查看</em>
                </summary>
                <div class="answer-detail-body">
                  <div v-for="(line, li) in activeSections.ju.lines" :key="li" class="quote-line">{{ cleanLine(line) }}</div>
                </div>
              </details>
            </div>
          </div>
        </article>
      </section>

      <!-- 同一盘追问 -->
      <section id="followups" class="report-section no-print">
        <div class="report-section-head">
          <div>
            <p class="eyebrow">同一张盘 · 继续追问</p>
            <h2 class="report-title">还有一层没问清？</h2>
            <p class="report-sub">沿用这份报告的生辰盘面与两位先生，只换问题、不重排；追问仅自己可见，不进入只读分享与应验簿。</p>
          </div>
          <span class="report-hint">还可追问 {{ followUpRemaining }} / {{ followUpLimit }} 次</span>
        </div>

        <div v-if="followUps.length" class="followup-list">
          <article v-for="(item, index) in followUps" :key="item.id" class="followup-item">
            <header class="followup-head">
              <span class="followup-no">追问 {{ index + 1 }}</span>
              <strong>{{ item.question }}</strong>
              <time>{{ formatDateTime(item.createdAt) }}</time>
            </header>
            <div class="followup-answers">
              <div v-for="answer in item.match.answers" :key="answer.id" class="followup-answer">
                <div class="followup-master">
                  <span class="master-glyph" :class="masterMeta(answer.masterId).classKey">{{ masterMeta(answer.masterId).glyph }}</span>
                  <div>
                    <strong>{{ masterMeta(answer.masterId).name }}</strong>
                    <em>{{ masterMeta(answer.masterId).school }}</em>
                  </div>
                </div>
                <div v-if="followUpSections(answer).duan.length" class="followup-copy">
                  <p v-for="(line, li) in followUpSections(answer).duan" :key="li" :class="{ 'is-lead': li === 0 }">{{ cleanLine(line) }}</p>
                </div>
                <div v-if="followUpSections(answer).xing.length" class="followup-advice">
                  <span class="answer-kicker">行动建议</span>
                  <p v-for="(line, li) in followUpSections(answer).xing" :key="li">{{ cleanLine(line) }}</p>
                </div>
                <div v-if="answer.citations?.length" class="followup-cites">
                  <span class="answer-kicker">所据古籍</span>
                  <div v-for="(citation, ci) in answer.citations" :key="ci" class="followup-cite">
                    <span>《{{ citation.book }}》{{ citation.loc }}：{{ citation.text }}</span>
                    <NuxtLink :to="citationHref(citation.book, citation.text, citationBookIds)" class="citation-check-link">回原文核对</NuxtLink>
                  </div>
                </div>
              </div>
            </div>
          </article>
        </div>

        <form v-if="detail.canShare" class="followup-form" @submit.prevent="submitFollowUp">
          <label class="followup-label" for="followup-question">基于同一张盘，再问一句</label>
          <textarea
            id="followup-question"
            v-model="followUpQuestion"
            class="input followup-input"
            rows="2"
            maxlength="1000"
            :disabled="followUpBusy || followUpRemaining <= 0"
            placeholder="例如：如果下个月还没消息，我该先做哪一步？"
          />
          <div class="followup-foot">
            <span class="form-hint">
              {{ followUpRemaining > 0 ? `问题请尽量问一件具体的事 · ${followUpQuestion.length}/1000` : '本次追问次数已用完，可以另开一份新的问事' }}
            </span>
            <button type="submit" class="btn btn-primary" :disabled="followUpBusy || followUpQuestion.trim().length < 2 || followUpRemaining <= 0">
              {{ followUpBusy ? '正在推演…' : '继续追问' }}
            </button>
          </div>
          <p v-if="followUpError" class="notice-box warn followup-error" role="alert">{{ followUpError }}</p>
        </form>
        <p v-else class="report-sub">只读查看他人报告时不能继续追问。</p>
      </section>

      <!-- 引文 -->
      <section v-if="allCitations.length" id="citations" class="report-section">
        <div class="report-section-head">
          <div>
            <h2 class="report-title">古籍引文与核验</h2>
            <p class="report-sub">“已核”表示该句在站内语料中逐字命中。只列本次实际用到的引文，用不到的典籍不标、不凑数。</p>
          </div>
          <NuxtLink to="/library" class="btn btn-outline btn-sm">去典籍阅览室核对 →</NuxtLink>
        </div>
        <div class="citation-list">
          <div v-for="(citation, index) in allCitations" :key="index" class="citation-item">
            <div class="citation-top">
              <div>
                <span class="citation-book">《{{ citation.book }}》</span>
                <span class="citation-loc">{{ citation.loc }}</span>
                <span class="tag" style="margin-left: 8px">{{ masterMeta(citation.masterId).name }}引</span>
              </div>
              <span class="tag tag-good">原文已核</span>
            </div>
            <p class="citation-text">{{ citation.text }}</p>
            <NuxtLink :to="citationHref(citation.book, citation.text, citationBookIds)" class="citation-check-link">
              回原文核对 <AugurIcon name="arrow" />
            </NuxtLink>
          </div>
        </div>
      </section>

      <!-- 应验簿 -->
      <section id="claims" class="report-section">
        <div class="report-section-head">
          <div>
            <h2 class="report-title">可验证断言</h2>
            <p class="report-sub">已自动写入应验簿。到期后由你亲自回填，系统不会替你判定。</p>
          </div>
          <NuxtLink to="/ledger" class="btn btn-outline btn-sm">打开应验簿 →</NuxtLink>
        </div>
        <div v-if="claimError" class="status-message error" style="margin-bottom: 12px">{{ claimError }}</div>
        <div v-if="detail.claims.length" class="claim-list">
          <div v-for="claim in detail.claims" :key="claim.id" class="claim-item">
            <div class="claim-top">
              <span class="claim-master">{{ masterMeta(claim.masterId).name }} · {{ masterMeta(claim.masterId).school }}</span>
              <span class="claim-due">截止 {{ formatDate(claim.dueAt) }} · {{ dueLabel(claim.dueAt) }}</span>
            </div>
            <p class="claim-text">{{ claim.text }}</p>
            <div class="claim-actions no-print">
              <span class="tag" :class="claimStatusClass(claim.status)">{{ claimStatusLabel(claim.status) }}</span>
              <button class="btn btn-outline btn-sm" :disabled="updatingClaim === claim.id" @click="updateClaim(claim, 'hit')">已应验</button>
              <button class="btn btn-outline btn-sm" :disabled="updatingClaim === claim.id" @click="updateClaim(claim, 'miss')">未应验</button>
              <button class="btn btn-ghost btn-sm" :disabled="updatingClaim === claim.id" @click="updateClaim(claim, 'unknown')">说不清</button>
            </div>
          </div>
        </div>
        <div v-else class="empty-state">
          <strong>本次报告没有抽出可验证断言</strong>
          <p>这通常发生在问题过于抽象时。换一种带时间范围的问法，更容易形成可回填的记录。</p>
        </div>
      </section>

      <!-- 投票 -->
      <section id="vote" class="report-section no-print">
        <div class="vote-card">
          <div class="vote-head">
            <div>
              <h2 class="report-title" style="font-size: 21px">哪一师的观点更贴近你的处境？</h2>
              <p class="report-sub">投票只反映“哪份解读对你有帮助”，不代表准确率承诺；样本不足 5 场时榜单只显示“见习”。</p>
            </div>
            <span v-if="detail.vote.choice" class="tag tag-good">你已投票</span>
          </div>
          <div class="vote-options">
            <button
              type="button"
              class="vote-btn"
              :class="{ selected: detail.vote.choice === 'a' }"
              :disabled="voting"
              @click="vote('a')"
            >
              <strong>甲 · {{ masterMeta(detail.match.answers[0]?.masterId ?? '').name }}</strong>
              <span>{{ masterMeta(detail.match.answers[0]?.masterId ?? '').school }} · {{ detail.vote.counts.a }} 票</span>
            </button>
            <button
              type="button"
              class="vote-btn"
              :class="{ selected: detail.vote.choice === 'b' }"
              :disabled="voting"
              @click="vote('b')"
            >
              <strong>乙 · {{ masterMeta(detail.match.answers[1]?.masterId ?? '').name }}</strong>
              <span>{{ masterMeta(detail.match.answers[1]?.masterId ?? '').school }} · {{ detail.vote.counts.b }} 票</span>
            </button>
            <button
              type="button"
              class="vote-btn"
              :class="{ selected: detail.vote.choice === 'draw' }"
              :disabled="voting"
              @click="vote('draw')"
            >
              <strong>各有启发 · 平手</strong>
              <span>两份都提供了不同的角度 · {{ detail.vote.counts.draw }} 票</span>
            </button>
          </div>
          <p v-if="voteError" class="status-message error" style="margin-top: 12px">{{ voteError }}</p>
          <div class="vote-counts">
            当前共 {{ detail.vote.counts.a + detail.vote.counts.b + detail.vote.counts.draw }} 票 · 票数与榜单在「三师」页可见
          </div>
        </div>
      </section>

    </template>
  </div>
</template>
<script setup lang="ts">
import { ACCOUNT_DELETE_CONFIRM } from '@augur/shared'
import { copyText, downloadBlob } from '~/utils/browser'
import { dateKeyBeijing } from '~/utils/format'
import { parseLongitudeInput } from '~/utils/form'
import { queryReadingRows, type ReadingSort } from '~/utils/readings'

useHead({
  title: '我的 · 档案与问事记录',
  meta: [
    { name: 'robots', content: 'noindex, nofollow' },
    { name: 'description', content: '个人中心：查看问事报告、应验回填进度、加密保存的出生档案与已存盘面；支持导出个人数据与注销账号。' },
  ],
})

interface MeStats {
  readings: number
  claims: { total: number; pending: number; hit: number; miss: number; unknown: number }
  profiles: number
  savedCharts: number
}
interface MePayload {
  user: { id: string; name: string; email: string; role: string; createdAt: string | null } | null
  stats: MeStats
  owned?: { readings: number; followups: number; claims: number; profiles: number; savedCharts: number; annotations?: number }
}
interface ReadingRow {
  id: string
  question: string
  domain: string
  engine: string
  shared: boolean
  aiConsult?: {
    turns: number
    branches: number
    feedback: number
    updatedAt: string
    bytes: number
  } | null
  createdAt: string
}
interface ProfileRow {
  id: string
  name: string
  gender: string
  date: string | null
  time: string | null
  longitude: number | null
  consentAt: string
  createdAt: string
}

const route = useRoute()
const { logout: signOut } = useCurrentUser()
const { data: meRes, refresh: refreshMe } = await useFetch<{ ok: boolean; data: MePayload }>('/api/me')
const me = computed(() => meRes.value?.data ?? null)
const accountDeleted = computed(() => route.query.deleted === '1')

const readings = ref<ReadingRow[]>([])
const profiles = ref<ProfileRow[]>([])
const loadingData = ref(false)
const readingQuery = ref('')
const readingDomain = ref('all')
const readingSort = ref<ReadingSort>('newest')
const shareBusyId = ref('')
const shareNotice = ref('')
const shareError = ref('')
const aiClearBusyId = ref('')

const domainOrder: Array<{ value: string; label: string }> = [
  { value: 'career', label: '前程' },
  { value: 'love', label: '感情' },
  { value: 'study', label: '学业' },
  { value: 'health', label: '身心' },
  { value: 'wealth', label: '钱财' },
  { value: 'family', label: '家人' },
  { value: 'general', label: '整体' },
]

async function loadAccountData() {
  if (import.meta.server) return
  loadingData.value = true
  try {
    const [readRes, profileRes] = await Promise.all([
      $fetch<{ ok: boolean; data: { items: ReadingRow[] } }>('/api/readings'),
      me.value?.user
        ? $fetch<{ ok: boolean; data: { items: ProfileRow[] } }>('/api/profile')
        : Promise.resolve(null),
    ])
    readings.value = readRes.data.items
    profiles.value = profileRes?.data.items ?? []
  } catch {
    /* 保持已有列表 */
  } finally {
    loadingData.value = false
  }
}

watch(
  () => me.value?.user?.id,
  async () => {
    await loadAccountData()
  },
)

onMounted(() => {
  loadAccountData()
})

async function logout() {
  await signOut()
  await refreshMe()
  await navigateTo('/')
}

/* 数据与隐私：导出 / 注销 */
interface AccountExportSummary {
  counts: {
    readings: number
    followups: number
    claims: number
    votes: number
    shares: number
    profiles: number
    savedCharts: number
    annotations: number
    shelves: number
  }
}
const exporting = ref(false)
const exportNotice = ref('')
const exportError = ref('')

async function exportMyData() {
  if (exporting.value || !me.value?.user) return
  exporting.value = true
  exportNotice.value = ''
  exportError.value = ''
  try {
    const res = await $fetch<{ ok: boolean; data: AccountExportSummary & Record<string, unknown> }>('/api/account/export')
    const payload = res.data
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
    downloadBlob(blob, `augur-account-export-${dateKeyBeijing(new Date())}.json`)
    const c = payload.counts
    exportNotice.value = `已导出：档案 ${c.profiles} 份、报告 ${c.readings} 份、追问 ${c.followups} 条、应验记录 ${c.claims} 条、票选 ${c.votes} 条、已存盘面 ${c.savedCharts} 张、章节笔记 ${c.annotations} 条。文件含解密后的个人内容，请妥善保管。`
  } catch (error) {
    exportError.value = errorMessage(error, '导出失败，请稍后再试')
  } finally {
    exporting.value = false
  }
}

const deleteOpen = ref(false)
const deletePhrase = ref('')
const deleteAcknowledged = ref(false)
const deleteBusy = ref(false)
const deleteError = ref('')
const deleteCanSubmit = computed(
  () => deleteAcknowledged.value && deletePhrase.value.trim() === ACCOUNT_DELETE_CONFIRM && !deleteBusy.value,
)

function openDeleteDialog() {
  deletePhrase.value = ''
  deleteAcknowledged.value = false
  deleteError.value = ''
  deleteOpen.value = true
}

function closeDeleteDialog() {
  if (deleteBusy.value) return
  deleteOpen.value = false
}

async function confirmDeleteAccount() {
  if (!deleteCanSubmit.value) return
  deleteBusy.value = true
  deleteError.value = ''
  try {
    await $fetch('/api/account/delete', { method: 'POST', body: { confirm: deletePhrase.value.trim() } })
    try {
      await signOut()
    } catch {
      /* 账号已删除，旧会话自然失效 */
    }
    window.location.assign('/me?deleted=1')
  } catch (error) {
    deleteError.value = errorMessage(error, '注销失败，请稍后再试')
    deleteBusy.value = false
  }
}

/* 出生档案表单 */
const profileForm = reactive({
  name: '',
  date: '',
  time: '',
  gender: 'female' as 'female' | 'male' | 'unknown',
  longitude: '' as string | number,
  consent: false,
})
const profileSaving = ref(false)
const profileMessage = ref('')
const profileError = ref('')

async function saveProfile() {
  profileMessage.value = ''
  profileError.value = ''
  if (!profileForm.name.trim() || !profileForm.date || !profileForm.time) {
    profileError.value = '请填写档案称呼、出生日期与时间。'
    return
  }
  if (!profileForm.consent) {
    profileError.value = '请先勾选同意，明确知道出生信息会加密保存。'
    return
  }
  const longitude = parseLongitudeInput(profileForm.longitude)
  if (!longitude.ok) {
    profileError.value = longitude.message
    return
  }
  profileSaving.value = true
  try {
    await $fetch('/api/profile', {
      method: 'POST',
      body: {
        name: profileForm.name.trim(),
        date: profileForm.date,
        time: profileForm.time,
        gender: profileForm.gender,
        consent: true,
        ...(typeof longitude.value === 'number' ? { longitude: longitude.value } : {}),
      },
    })
    profileMessage.value = '档案已加密保存，仅你的账号可以读取。'
    profileForm.name = ''
    profileForm.date = ''
    profileForm.time = ''
    profileForm.longitude = ''
    profileForm.consent = false
    await loadAccountData()
    await refreshMe()
  } catch (error) {
    profileError.value = errorMessage(error, '档案保存失败，请稍后再试')
  } finally {
    profileSaving.value = false
  }
}

async function removeProfile(row: ProfileRow) {
  if (!window.confirm(`确定删除档案「${row.name}」？删除后不可恢复。`)) return
  try {
    await $fetch(`/api/profile/${row.id}`, { method: 'DELETE' })
    profiles.value = profiles.value.filter((item) => item.id !== row.id)
    await refreshMe()
  } catch (error) {
    profileError.value = errorMessage(error, '删除失败，请稍后再试')
  }
}

const genderLabel: Record<string, string> = { female: '女', male: '男', unknown: '未填' }
const roleLabel: Record<string, string> = { user: '普通用户', operator: '运营', admin: '管理员', owner: '站长' }

function domainText(domain: string) {
  const map: Record<string, string> = {
    career: '前程 · 工作',
    love: '感情 · 关系',
    study: '学业 · 考试',
    health: '身心 · 状态',
    wealth: '钱财 · 交易',
    family: '家人 · 居所',
    general: '说不清 · 整体',
  }
  return map[domain] ?? domain
}

const readingDomainCounts = computed(() => {
  const counts: Record<string, number> = { all: readings.value.length, general: 0 }
  for (const item of domainOrder) counts[item.value] = 0
  for (const row of readings.value) {
    const key = row.domain in counts ? row.domain : 'general'
    counts[key] = (counts[key] ?? 0) + 1
  }
  return counts
})

const readingDomainOptions = computed(() =>
  domainOrder
    .filter((item) => (readingDomainCounts.value[item.value] ?? 0) > 0)
    .map((item) => ({ ...item, count: readingDomainCounts.value[item.value] ?? 0 })),
)

const filteredReadings = computed(() =>
  queryReadingRows(readings.value, { domain: readingDomain.value, query: readingQuery.value, sort: readingSort.value }),
)

const hasReadingFilter = computed(() => readingDomain.value !== 'all' || readingQuery.value.trim() !== '')

function resetReadingView() {
  readingQuery.value = ''
  readingDomain.value = 'all'
}

async function copyReadingShare(row: ReadingRow) {
  if (shareBusyId.value) return
  shareBusyId.value = row.id
  shareNotice.value = ''
  shareError.value = ''
  try {
    const payload = await $fetch<{ ok: boolean; data: { token: string; path: string } }>(`/api/readings/${row.id}/share`, {
      method: 'POST',
    })
    row.shared = true
    const url = new URL(payload.data.path, window.location.origin).href
    if (await copyText(url)) {
      shareNotice.value = `已复制「${row.question.slice(0, 18)}${row.question.length > 18 ? '…' : ''}」的只读分享链接，旧链接不会重复生成。`
    } else {
      window.prompt('请复制这份只读分享链接', url)
    }
  } catch (error) {
    shareError.value = errorMessage(error, '生成分享链接失败，请稍后再试')
  } finally {
    shareBusyId.value = ''
  }
}

async function revokeReadingShare(row: ReadingRow) {
  if (shareBusyId.value) return
  if (!window.confirm(`确定停止分享「${row.question}」？停止后旧链接会立即失效。`)) return
  shareBusyId.value = row.id
  shareNotice.value = ''
  shareError.value = ''
  try {
    await $fetch(`/api/readings/${row.id}/share`, { method: 'DELETE' })
    row.shared = false
    shareNotice.value = '已停止分享，旧链接立即失效。'
  } catch (error) {
    shareError.value = errorMessage(error, '停止分享失败，请稍后再试')
  } finally {
    shareBusyId.value = ''
  }
}

/** M3-03：清空某份报告的 AI 会诊记录（报告与两师正文保留，只读快照同步撤销） */
async function clearReadingAiConsult(row: ReadingRow) {
  if (aiClearBusyId.value) return
  if (!window.confirm(`确定清空「${row.question}」的 AI 会诊记录？该报告的 AI 对话、反馈、历史版本与其只读快照都会删除，两师会诊正文不受影响。`)) return
  aiClearBusyId.value = row.id
  shareNotice.value = ''
  shareError.value = ''
  try {
    await $fetch(`/api/readings/${row.id}/ai-consult`, { method: 'DELETE' })
    row.aiConsult = null
    shareNotice.value = `已清空「${row.question.slice(0, 18)}${row.question.length > 18 ? '…' : ''}」的 AI 会诊记录，再次打开报告会重新发起首次会诊。`
  } catch (error) {
    shareError.value = errorMessage(error, '清空 AI 会诊记录失败，请稍后再试')
  } finally {
    aiClearBusyId.value = ''
  }
}

function aiConsultMetaText(row: ReadingRow): string {
  const info = row.aiConsult
  if (!info) return ''
  const kb = Math.max(0.1, info.bytes / 1024).toFixed(1)
  return `AI 会诊 · ${info.turns} 轮${info.branches ? ` · 历史版本 ${info.branches}` : ''}${info.feedback ? ` · 反馈 ${info.feedback}` : ''} · 约 ${kb} KB · 更新于 ${formatDateTime(info.updatedAt)}`
}
</script>

<template>
  <div class="container">
    <div class="page-head">
      <p class="breadcrumb"><NuxtLink to="/">首页</NuxtLink><span>/</span><span>我的</span></p>
      <div class="page-head-row">
        <div>
          <h1 class="page-title">{{ me?.user ? `${me.user.name} 的档案` : '我的 Augur' }}</h1>
          <p class="page-desc">
            问事记录与应验进度会按“登录账号 + 当前设备匿名记录”合并展示；出生信息加密保存，仅本人可读，支持随时删除。
          </p>
        </div>
        <div v-if="me?.user" class="tag tag-jade">{{ me.user.email }} · {{ roleLabel[me.user.role] ?? me.user.role }}</div>
      </div>
    </div>

    <!-- 未登录提示 -->
    <div v-if="!me?.user" class="notice-box" style="margin-bottom: 28px">
      <div>
        <strong>当前是匿名访客。</strong>可以照常问事、查看本机记录；登录后问事报告、应验簿与盘面会跨设备保留。
      </div>
      <NuxtLink to="/login" class="btn btn-primary btn-sm">登录 / 注册</NuxtLink>
    </div>

    <div v-if="accountDeleted" class="notice-box info account-deleted-notice" style="margin-bottom: 28px">
      <div>
        <strong>账号已注销。</strong>名下的出生档案、问事报告与追问、应验记录、票选与已存盘面已删除；当前设备未绑定账号的匿名记录不随账号删除。
      </div>
      <NuxtLink to="/" class="btn btn-outline btn-sm">回首页</NuxtLink>
    </div>

    <!-- 指标卡 -->
    <div class="stat-grid" style="margin-bottom: 28px">
      <NuxtLink to="/me" class="stat-card">
        <span class="stat-label">问事报告</span>
        <strong class="stat-value">{{ me?.stats.readings ?? 0 }}</strong>
        <span class="stat-note">匿名 + 账号合并</span>
      </NuxtLink>
      <NuxtLink to="/ledger" class="stat-card">
        <span class="stat-label">待应验断言</span>
        <strong class="stat-value">{{ me?.stats.claims.pending ?? 0 }}</strong>
        <span class="stat-note"><span class="stat-note-seg">共 {{ me?.stats.claims.total ?? 0 }} 条</span><span class="stat-note-seg">已应验 {{ me?.stats.claims.hit ?? 0 }}</span><span class="stat-note-seg">未应验 {{ me?.stats.claims.miss ?? 0 }}</span></span>
      </NuxtLink>
      <div class="stat-card">
        <span class="stat-label">加密出生档案</span>
        <strong class="stat-value">{{ me?.stats.profiles ?? 0 }}</strong>
        <span class="stat-note">AES-256-GCM 本地加密</span>
      </div>
      <NuxtLink to="/chart" class="stat-card">
        <span class="stat-label">已保存盘面</span>
        <strong class="stat-value">{{ me?.stats.savedCharts ?? 0 }}</strong>
        <span class="stat-note">八字 · 紫微 · 梅花</span>
      </NuxtLink>
    </div>

    <div class="two-column" style="margin-bottom: 46px">
      <!-- 左：最近问事 -->
      <section>
        <div class="section-head" style="margin-bottom: 14px">
          <div>
            <p class="eyebrow">记录</p>
            <h2 class="section-title" style="font-size: 24px">问事报告</h2>
          </div>
          <NuxtLink to="/divine" class="btn btn-primary btn-sm">新问一件事</NuxtLink>
        </div>
        <template v-if="readings.length">
          <div class="history-controls">
            <div class="history-toolbar">
              <input v-model="readingQuery" type="search" class="input history-search" placeholder="搜索问事标题…" aria-label="搜索问事记录" autocomplete="off" />
              <select v-model="readingSort" class="select history-sort" aria-label="问事排序">
                <option value="newest">最新在前</option>
                <option value="oldest">最早在前</option>
              </select>
            </div>
            <div class="filter-tabs history-domain-tabs">
              <button type="button" class="filter-tab" :class="{ active: readingDomain === 'all' }" @click="readingDomain = 'all'">
                全部 {{ readings.length }}
              </button>
              <button
                v-for="item in readingDomainOptions"
                :key="item.value"
                type="button"
                class="filter-tab"
                :class="{ active: readingDomain === item.value }"
                @click="readingDomain = item.value"
              >
                {{ item.label }} {{ item.count }}
              </button>
            </div>
          </div>
          <div class="history-result-bar">
            <span>共 {{ readings.length }} 条 · 当前显示 {{ filteredReadings.length }} 条</span>
            <button v-if="hasReadingFilter" type="button" class="ledger-reset-link" @click="resetReadingView">清空筛选</button>
          </div>
          <p v-if="shareNotice" class="status-message success" style="margin-bottom: 12px">{{ shareNotice }}</p>
          <p v-if="shareError" class="status-message error" style="margin-bottom: 12px">{{ shareError }}</p>
          <div v-if="!filteredReadings.length" class="empty-state" style="padding: 30px 20px">
            <strong>没有找到匹配的问事记录</strong>
            <p>换个关键词，或清空领域筛选再看看。</p>
            <div style="margin-top: 14px"><button type="button" class="btn btn-outline btn-sm" @click="resetReadingView">清空搜索与筛选</button></div>
          </div>
          <div v-else class="history-list">
            <article v-for="row in filteredReadings" :key="row.id" class="history-item" :class="{ shared: row.shared }">
              <div class="history-item-head">
                <NuxtLink :to="`/reading/${row.id}`" class="history-item-title">{{ row.question }}</NuxtLink>
                <span v-if="row.shared" class="tag tag-jade">已分享</span>
              </div>
              <div class="history-item-meta">{{ domainText(row.domain) }} · {{ formatDateTime(row.createdAt) }}</div>
              <div v-if="row.aiConsult" class="history-item-ai">{{ aiConsultMetaText(row) }}</div>
              <div class="history-item-actions">
                <NuxtLink :to="`/reading/${row.id}`" class="btn btn-primary btn-sm">查看报告 →</NuxtLink>
                <details class="history-share-menu">
                  <summary class="btn btn-outline btn-sm">
                    {{ row.shared ? '已分享' : '分享' }}
                    <AugurIcon name="chevron" />
                  </summary>
                  <div class="history-share-pop">
                    <button type="button" :disabled="shareBusyId === row.id" @click="copyReadingShare(row)">
                      {{ shareBusyId === row.id ? '处理中…' : row.shared ? '复制只读链接' : '生成只读链接' }}
                    </button>
                    <button
                      v-if="row.shared"
                      type="button"
                      class="is-danger"
                      :disabled="shareBusyId === row.id"
                      @click="revokeReadingShare(row)"
                    >停止分享</button>
                    <button
                      v-if="row.aiConsult"
                      type="button"
                      class="is-danger"
                      :disabled="aiClearBusyId === row.id"
                      @click="clearReadingAiConsult(row)"
                    >{{ aiClearBusyId === row.id ? '清空中…' : '清空 AI 会诊' }}</button>
                  </div>
                </details>
              </div>
            </article>
          </div>
        </template>
        <div v-else class="empty-state" style="padding: 36px 20px">
          <strong>{{ loadingData ? '正在读取…' : '还没有问事记录' }}</strong>
          <p v-if="!loadingData">从一个具体、带时间范围的问题开始。</p>
        </div>
      </section>

      <!-- 右：出生档案 -->
      <section>
        <div class="section-head" style="margin-bottom: 14px">
          <div>
            <p class="eyebrow">加密保存</p>
            <h2 class="section-title" style="font-size: 24px">出生档案</h2>
          </div>
        </div>

        <div v-if="!me?.user" class="card card-pad">
          <p class="form-hint" style="line-height: 1.9">登录后可以保存本人或家人的出生信息，供排盘时快速取用。保存前会单独征得同意；日期、时间、经度均加密入库。</p>
          <div style="margin-top: 14px"><NuxtLink to="/login" class="btn btn-primary btn-sm">登录后使用</NuxtLink></div>
        </div>

        <template v-else>
          <form class="card card-pad" style="margin-bottom: 16px" @submit.prevent="saveProfile">
            <h3 style="font-family: var(--font-serif); font-size: 18px; letter-spacing: 0.05em; margin-bottom: 12px">新增一份档案</h3>
            <div class="form-grid">
              <div class="field">
                <label class="field-label" for="pf-name">称呼</label>
                <input id="pf-name" v-model="profileForm.name" class="input" maxlength="20" placeholder="例如：本人" />
              </div>
              <div class="field">
                <label class="field-label" for="pf-gender">性别</label>
                <select id="pf-gender" v-model="profileForm.gender" class="select">
                  <option value="female">女</option>
                  <option value="male">男</option>
                  <option value="unknown">暂不填写</option>
                </select>
              </div>
              <div class="field">
                <label class="field-label" for="pf-date">出生日期（公历）</label>
                <input id="pf-date" v-model="profileForm.date" class="input" type="date" />
              </div>
              <div class="field">
                <label class="field-label" for="pf-time">出生时间</label>
                <input id="pf-time" v-model="profileForm.time" class="input" type="time" />
              </div>
              <div class="field" style="grid-column: 1 / -1">
                <label class="field-label" for="pf-lon">出生地经度<small>可选，用于真太阳时校正</small></label>
                <input id="pf-lon" v-model="profileForm.longitude" class="input" type="number" step="0.01" placeholder="例如 116.40" />
              </div>
            </div>
            <label class="form-check" style="margin-top: 12px">
              <input v-model="profileForm.consent" type="checkbox" />
              <span>我同意将上述出生信息加密保存在我的账号下，仅本人在排盘时读取，并可随时删除。</span>
            </label>
            <p v-if="profileError" class="status-message error" style="margin-top: 10px">{{ profileError }}</p>
            <p v-if="profileMessage" class="status-message success" style="margin-top: 10px">{{ profileMessage }}</p>
            <button type="submit" class="btn btn-primary btn-sm" style="margin-top: 14px" :disabled="profileSaving">
              {{ profileSaving ? '保存中…' : '加密保存档案' }}
            </button>
          </form>

          <div v-if="profiles.length" class="list-stack">
            <div v-for="row in profiles" :key="row.id" class="list-row">
              <div class="list-row-main">
                <div class="list-row-title">{{ row.name }} · {{ genderLabel[row.gender] ?? row.gender }}</div>
                <div class="list-row-sub">{{ row.date && row.time ? `${row.date} ${row.time}` : '信息不完整' }}{{ row.longitude !== null ? ` · 经度 ${row.longitude}°` : '' }}</div>
              </div>
              <div class="profile-row-actions">
                <NuxtLink
                  v-if="row.date && row.time"
                  :to="{ path: '/divine', query: { profile: row.id } }"
                  class="btn btn-outline btn-sm"
                >
                  用此档案问事 →
                </NuxtLink>
                <button type="button" class="btn btn-ghost btn-sm" @click="removeProfile(row)">删除</button>
              </div>
            </div>
          </div>
        </template>
      </section>
    </div>

    <!-- 账号 -->
    <section v-if="me?.user" class="card card-pad" style="margin-bottom: 20px">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap">
        <div>
          <p class="eyebrow">账号</p>
          <h3 style="font-family: var(--font-serif); font-size: 21px; letter-spacing: 0.04em; margin-top: 4px">{{ me.user.name }}（{{ me.user.email }}）</h3>
          <p class="form-hint" style="margin-top: 4px">
            身份：{{ roleLabel[me.user.role] ?? me.user.role }} · 注册于 {{ me.user.createdAt ? formatDate(me.user.createdAt) : '—' }}
          </p>
        </div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap">
          <NuxtLink v-if="me.user.role === 'admin' || me.user.role === 'owner' || me.user.role === 'operator'" to="/admin" class="btn btn-outline btn-sm">进入管理后台</NuxtLink>
          <button type="button" class="btn btn-ghost btn-sm" @click="logout">退出登录</button>
        </div>
      </div>
    </section>

    <!-- 数据与隐私 -->
    <section v-if="me?.user" class="privacy-section">
      <div class="section-head" style="margin-bottom: 14px">
        <div>
          <p class="eyebrow">隐私与可携带</p>
          <h2 class="section-title" style="font-size: 24px">数据与隐私</h2>
          <p class="form-hint" style="margin-top: 4px">只处理当前登录账号名下的数据；导出文件包含解密后的个人内容，请自行妥善保管。</p>
        </div>
      </div>
      <div class="privacy-grid">
        <article class="privacy-card">
          <h3>导出我的数据</h3>
          <p>把账号名下可携带的数据整理成一份 JSON 文件下载：</p>
          <ul class="privacy-list">
            <li>出生档案：称呼、性别、日期、时间、经度与同意时间</li>
            <li>问事报告：问题、盘面事实、两师回答、引文、追问与分享状态</li>
            <li>应验记录、票选记录与已保存盘面</li>
            <li>云端书架（收藏与最近阅读）与章节划线笔记</li>
          </ul>
          <div class="privacy-actions">
            <button type="button" class="btn btn-primary btn-sm" :disabled="exporting" @click="exportMyData">
              {{ exporting ? '正在整理数据…' : '导出 JSON 数据包' }}
            </button>
          </div>
          <p v-if="exportNotice" class="status-message success" style="margin-top: 10px">{{ exportNotice }}</p>
          <p v-if="exportError" class="status-message error" style="margin-top: 10px">{{ exportError }}</p>
        </article>

        <article class="privacy-card is-danger">
          <h3>注销账号</h3>
          <p>注销会永久删除账号本身，以及名下的全部数据，操作不可恢复：</p>
          <ul class="privacy-list">
            <li>出生档案、已保存盘面与登录凭据</li>
            <li>问事报告、同一盘追问与只读分享链接</li>
            <li>应验记录与票选记录（公开榜单票数随之变化）</li>
            <li>云端书架、最近阅读进度与章节划线笔记</li>
          </ul>
          <div class="privacy-actions">
            <button type="button" class="btn btn-outline btn-sm privacy-danger-btn" @click="openDeleteDialog">注销账号…</button>
          </div>
        </article>
      </div>
    </section>

    <Teleport to="body">
      <div
        v-if="deleteOpen"
        class="delete-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        @click.self="closeDeleteDialog"
      >
        <div class="delete-modal-card">
          <header class="delete-modal-head">
            <div>
              <p class="eyebrow">不可恢复的操作</p>
              <h3 id="delete-account-title">确认注销账号</h3>
            </div>
            <button type="button" class="poster-close" aria-label="关闭注销确认" :disabled="deleteBusy" @click="closeDeleteDialog">✕</button>
          </header>
          <div class="delete-modal-body">
            <p>即将永久删除账号 <strong>{{ me?.user?.email }}</strong> 及其名下数据：</p>
            <ul class="privacy-list">
              <li>{{ me?.owned?.profiles ?? me?.stats.profiles ?? 0 }} 份出生档案</li>
              <li>{{ me?.owned?.readings ?? 0 }} 份问事报告{{ me?.owned?.followups ? `（含 ${me.owned.followups} 条追问）` : '' }}及只读分享链接</li>
              <li>{{ me?.owned?.claims ?? me?.stats.claims?.total ?? 0 }} 条应验记录与票选记录（公开榜单票数随之变化）</li>
              <li>{{ me?.owned?.savedCharts ?? me?.stats.savedCharts ?? 0 }} 张已保存盘面、{{ me?.owned?.annotations ?? 0 }} 条章节笔记、云端书架与登录凭据</li>
            </ul>
            <p class="form-hint">当前设备未绑定账号的匿名记录不随账号删除。以上数据删除后无法恢复。</p>
            <label class="form-check" style="margin-top: 12px">
              <input v-model="deleteAcknowledged" type="checkbox" :disabled="deleteBusy" />
              <span>我已知晓账号注销后名下数据将永久删除且不可恢复，并确认继续。</span>
            </label>
            <div class="field" style="margin-top: 12px">
              <label class="field-label" for="delete-confirm-phrase">请输入「{{ ACCOUNT_DELETE_CONFIRM }}」完成二次确认</label>
              <input
                id="delete-confirm-phrase"
                v-model="deletePhrase"
                class="input"
                autocomplete="off"
                :disabled="deleteBusy"
                :placeholder="ACCOUNT_DELETE_CONFIRM"
              />
            </div>
            <p v-if="deleteError" class="status-message error" role="alert" style="margin-top: 10px">{{ deleteError }}</p>
          </div>
          <footer class="delete-modal-actions">
            <button type="button" class="btn btn-outline btn-sm" :disabled="deleteBusy" @click="closeDeleteDialog">取消</button>
            <button type="button" class="btn btn-sm delete-confirm-btn" :disabled="!deleteCanSubmit" @click="confirmDeleteAccount">
              {{ deleteBusy ? '正在注销…' : '永久注销账号' }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>
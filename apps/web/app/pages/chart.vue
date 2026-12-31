<script setup lang="ts">
import { parseLongitudeInput } from '~/utils/form'
import { smoothScrollToY } from '~/utils/motion'
import type {
  BaziChart,
  CompareResponse,
  GenderValue,
  ZiweiChart,
  ZiweiDecadalStep,
  QimenResult,
  LiurenResult,
  XiangfaResult,
} from '~/utils/chartTypes'
import { buildZiweiDecadalTimeline, defaultZiweiStepPalace } from '~/utils/chartTimeline'

useHead({
  title: '排盘工作台 · 六门排盘与合盘',
  meta: [{ name: 'description', content: 'Augur 确定性排盘工作台：八字、紫微、梅花、奇门、大六壬、相法文字观察六门盘面，以及八字/紫微双盘结构对照。' }],
})
interface GuaView {
  lines: number[]
  name: string
}
interface MeihuaResult {
  cast: {
    upper: { name: string; symbol: string; wuxing: string; nature: string }
    lower: { name: string; symbol: string; wuxing: string; nature: string }
    moving: number
    ben: GuaView
    hu: GuaView
    bian: GuaView
    ti: { name: string; symbol: string; wuxing: string; nature: string }
    yong: { name: string; symbol: string; wuxing: string; nature: string }
    relation: string
    numbers: number[]
    total: number
  }
  fact: { kind: string; title: string; summary: string; fields: Record<string, string | number | string[]> }
}
interface SavedChart {
  id: string
  title: string
  kind: 'bazi' | 'ziwei' | 'meihua' | 'qimen' | 'liuren' | 'xiangfa'
  input: Record<string, unknown> | null
  result: unknown
  createdAt: string
}

const route = useRoute()
const router = useRouter()
const { user, refresh: refreshUser } = useCurrentUser()

const tabs = [
  { id: 'bazi', label: '子平八字', glyph: '命' },
  { id: 'ziwei', label: '紫微斗数', glyph: '星' },
  { id: 'meihua', label: '梅花易数', glyph: '卦' },
  { id: 'qimen', label: '奇门遁甲', glyph: '奇' },
  { id: 'liuren', label: '大六壬', glyph: '壬' },
  { id: 'xiangfa', label: '相法观察', glyph: '相' },
  { id: 'compare', label: '合盘对比', glyph: '合' },
] as const
type TabId = (typeof tabs)[number]['id']

const tab = ref<TabId>('bazi')
const form = reactive({
  date: '1995-08-16',
  time: '14:30',
  gender: 'female' as GenderValue,
  longitude: '' as string | number,
})
const meihuaQuestion = ref('')
const momentInput = ref('')
const xiangfaText = ref('接下来三个月我必须在月底前完成作品集，手里只有两万预算，已经投了三家公司，但还不确定要不要接受现在的 offer，家人担心我太累。')

interface ComparePersonForm {
  date: string
  time: string
  gender: GenderValue
  longitude: string | number
}
const compareMode = ref<'bazi' | 'ziwei'>('bazi')
const compareForm = reactive<{ a: ComparePersonForm; b: ComparePersonForm }>({
  a: { date: '1995-08-16', time: '14:30', gender: 'female', longitude: '' },
  b: { date: '1992-11-03', time: '19:00', gender: 'male', longitude: '' },
})
const compareSides = [
  { key: 'a' as const, seal: '甲', label: '甲方' },
  { key: 'b' as const, seal: '乙', label: '乙方' },
] as const
const compareResult = ref<CompareResponse | null>(null)

const pending = reactive({ bazi: false, ziwei: false, meihua: false, qimen: false, liuren: false, xiangfa: false, compare: false })
const loading = computed(() => pending[tab.value] ?? false)
const errorText = ref('')
const bazi = ref<BaziChart | null>(null)
const ziwei = ref<ZiweiChart | null>(null)
const ziweiTimelineSteps = computed<ZiweiDecadalStep[]>(() => (ziwei.value ? buildZiweiDecadalTimeline(ziwei.value) : []))
const selectedZiweiPalace = ref('')
watch(
  ziweiTimelineSteps,
  (steps) => {
    selectedZiweiPalace.value = defaultZiweiStepPalace(steps)
  },
  { immediate: true },
)
const meihua = ref<MeihuaResult | null>(null)
const meihuaAt = ref<number>(0)
const qimen = ref<QimenResult | null>(null)
const liuren = ref<LiurenResult | null>(null)
const xiangfa = ref<XiangfaResult | null>(null)

function momentTimestamp() {
  if (!momentInput.value) return Date.now()
  const parsed = new Date(momentInput.value).getTime()
  if (Number.isNaN(parsed)) throw new Error('起局时刻格式不正确，请重新选择。')
  return parsed
}

function birthPayload() {
  const longitude = parseLongitudeInput(form.longitude)
  if (!longitude.ok) throw new Error(longitude.message)
  return {
    date: form.date,
    time: form.time,
    gender: form.gender,
    ...(typeof longitude.value === 'number' ? { longitude: longitude.value } : {}),
  }
}

async function runBazi() {
  pending.bazi = true
  if (tab.value === 'bazi') errorText.value = ''
  try {
    const res = await $fetch<{ ok: boolean; data: BaziChart }>('/api/charts/bazi', { method: 'POST', body: birthPayload() })
    bazi.value = res.data
  } catch (error) {
    bazi.value = null
    if (tab.value === 'bazi') errorText.value = errorMessage(error, '排盘失败，请检查出生日期与时间')
  } finally {
    pending.bazi = false
  }
}

async function runZiwei() {
  pending.ziwei = true
  if (tab.value === 'ziwei') errorText.value = ''
  try {
    const res = await $fetch<{ ok: boolean; data: ZiweiChart }>('/api/charts/ziwei', { method: 'POST', body: birthPayload() })
    ziwei.value = res.data
  } catch (error) {
    ziwei.value = null
    if (tab.value === 'ziwei') errorText.value = errorMessage(error, '排盘失败，请检查出生日期与时间')
  } finally {
    pending.ziwei = false
  }
}

async function runMeihua() {
  pending.meihua = true
  if (tab.value === 'meihua') errorText.value = ''
  try {
    const at = Date.now()
    const res = await $fetch<{ ok: boolean; data: MeihuaResult }>('/api/charts/meihua', {
      method: 'POST',
      body: { ...(meihuaQuestion.value.trim() ? { question: meihuaQuestion.value.trim() } : {}), at },
    })
    meihua.value = res.data
    meihuaAt.value = at
  } catch (error) {
    meihua.value = null
    if (tab.value === 'meihua') errorText.value = errorMessage(error, '起卦失败，请稍后再试')
  } finally {
    pending.meihua = false
  }
}

async function runQimen() {
  pending.qimen = true
  if (tab.value === 'qimen') errorText.value = ''
  try {
    const at = momentTimestamp()
    const res = await $fetch<{ ok: boolean; data: QimenResult }>('/api/charts/qimen', { method: 'POST', body: { at } })
    qimen.value = res.data
  } catch (error) {
    qimen.value = null
    if (tab.value === 'qimen') errorText.value = errorMessage(error, '奇门起局失败，请检查时刻后再试')
  } finally {
    pending.qimen = false
  }
}

async function runLiuren() {
  pending.liuren = true
  if (tab.value === 'liuren') errorText.value = ''
  try {
    const at = momentTimestamp()
    const res = await $fetch<{ ok: boolean; data: LiurenResult }>('/api/charts/liuren', { method: 'POST', body: { at } })
    liuren.value = res.data
  } catch (error) {
    liuren.value = null
    if (tab.value === 'liuren') errorText.value = errorMessage(error, '大六壬排盘失败，请检查时刻后再试')
  } finally {
    pending.liuren = false
  }
}

async function runXiangfa() {
  pending.xiangfa = true
  if (tab.value === 'xiangfa') errorText.value = ''
  try {
    const text = xiangfaText.value.trim()
    if (text.length < 4) throw new Error('请先写下至少一句文字自述（不少于 4 个字）。')
    const res = await $fetch<{ ok: boolean; data: XiangfaResult }>('/api/charts/xiangfa', {
      method: 'POST',
      body: { text, at: momentTimestamp() },
    })
    xiangfa.value = res.data
  } catch (error) {
    xiangfa.value = null
    if (tab.value === 'xiangfa') errorText.value = errorMessage(error, '文字观察失败，请稍后再试')
  } finally {
    pending.xiangfa = false
  }
}

function compareBirthPayload(person: ComparePersonForm, who: string) {
  const longitude = parseLongitudeInput(person.longitude)
  if (!longitude.ok) throw new Error(`${who}：${longitude.message}`)
  return {
    date: person.date,
    time: person.time,
    gender: person.gender,
    ...(typeof longitude.value === 'number' ? { longitude: longitude.value } : {}),
  }
}

async function runCompare() {
  pending.compare = true
  if (tab.value === 'compare') errorText.value = ''
  try {
    const a = compareBirthPayload(compareForm.a, '甲方')
    const b = compareBirthPayload(compareForm.b, '乙方')
    const res = await $fetch<{ ok: boolean; data: CompareResponse }>('/api/charts/compare', {
      method: 'POST',
      body: { mode: compareMode.value, a, b },
    })
    compareResult.value = res.data
  } catch (error) {
    compareResult.value = null
    if (tab.value === 'compare') errorText.value = errorMessage(error, '合盘失败，请检查双方出生日期与时间')
  } finally {
    pending.compare = false
  }
}

function setCompareMode(mode: 'bazi' | 'ziwei') {
  if (compareMode.value === mode) return
  compareMode.value = mode
  errorText.value = ''
  if (tab.value === 'compare') runCompare()
}

function runActive() {
  if (tab.value === 'bazi') return runBazi()
  if (tab.value === 'ziwei') return runZiwei()
  if (tab.value === 'qimen') return runQimen()
  if (tab.value === 'liuren') return runLiuren()
  if (tab.value === 'xiangfa') return runXiangfa()
  if (tab.value === 'compare') return runCompare()
  return runMeihua()
}

function switchTab(next: TabId, syncUrl = true) {
  if (tab.value !== next) {
    tab.value = next
    errorText.value = ''
    const has =
      next === 'bazi'
        ? bazi.value
        : next === 'ziwei'
          ? ziwei.value
          : next === 'meihua'
            ? meihua.value
            : next === 'qimen'
              ? qimen.value
              : next === 'liuren'
                ? liuren.value
                : next === 'xiangfa'
                  ? xiangfa.value
                  : compareResult.value?.mode === compareMode.value
    if (!has) runActive()
  }
  if (syncUrl) router.replace({ query: next === 'bazi' ? {} : { tab: next } })
}

function onTabKeydown(event: KeyboardEvent, index: number) {
  let next = -1
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % tabs.length
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = tabs.length - 1
  const target = next >= 0 ? tabs[next] : undefined
  if (!target) return
  event.preventDefault()
  switchTab(target.id)
  nextTick(() => document.getElementById(`chart-tab-${target.id}`)?.focus())
}

function applyQueryTab() {
  const queryTab = String(route.query.tab ?? '')
  const next: TabId =
    queryTab === 'ziwei'
      ? 'ziwei'
      : queryTab === 'meihua'
        ? 'meihua'
        : queryTab === 'qimen'
          ? 'qimen'
          : queryTab === 'liuren'
            ? 'liuren'
            : queryTab === 'xiangfa'
              ? 'xiangfa'
              : queryTab === 'compare'
                ? 'compare'
                : 'bazi'
  if (tab.value !== next) switchTab(next, false)
}

onMounted(() => {
  const queryTab = String(route.query.tab ?? '')
  if (['bazi', 'ziwei', 'meihua', 'qimen', 'liuren', 'xiangfa', 'compare'].includes(queryTab)) tab.value = queryTab as TabId
  if (form.date && form.time) runActive()
})

watch(
  () => route.query.tab,
  () => {
    if (route.path === '/chart') applyQueryTab()
  },
)

/* 八字展示 */
const wuxingOrder = ['金', '木', '水', '火', '土'] as const
const wuxingClass: Record<string, string> = { 金: 'wx-jin', 木: 'wx-mu', 水: 'wx-shui', 火: 'wx-huo', 土: 'wx-tu' }
const maxWuxing = computed(() => Math.max(1, ...Object.values(bazi.value?.wuxing ?? {})))

/* 紫微展示 */
const palacePositions = [
  { row: 4, col: 1 },
  { row: 3, col: 1 },
  { row: 2, col: 1 },
  { row: 1, col: 1 },
  { row: 1, col: 2 },
  { row: 1, col: 3 },
  { row: 1, col: 4 },
  { row: 2, col: 4 },
  { row: 3, col: 4 },
  { row: 4, col: 4 },
  { row: 4, col: 3 },
  { row: 4, col: 2 },
]
function palaceStyle(index: number) {
  const pos = palacePositions[index] ?? { row: 1, col: 1 }
  return { gridRow: pos.row, gridColumn: pos.col }
}
function isSoulPalace(name: string) {
  return name === '命宫' || name === '命'
}

/* 梅花展示 */
function reverseLines(lines: number[]) {
  return [...lines].reverse()
}
function movingFromTop(index: number, total: number, moving: number) {
  return index === total - Number(moving)
}

const xiangfaGroups = computed(() => {
  const chart = xiangfa.value
  if (!chart) return []
  const groups = [
    { key: 'horizon', label: '时间限定', tone: 'time' },
    { key: 'constraints', label: '现实约束', tone: 'constraint' },
    { key: 'resources', label: '已有资源', tone: 'resource' },
    { key: 'actions', label: '已做动作', tone: 'action' },
    { key: 'relations', label: '关系主体', tone: 'relation' },
    { key: 'gaps', label: '信息缺口', tone: 'gap' },
    { key: 'pressure', label: '压力词', tone: 'pressure' },
  ] as const
  return groups.map((g) => ({ ...g, items: chart.signals[g.key] }))
})

/* 保存盘面 */
const saving = ref(false)
const saveMessage = ref('')
const saveError = ref('')
const savedCharts = ref<SavedChart[]>([])
const loadingSaved = ref(false)

async function loadSaved() {
  if (!user.value) {
    savedCharts.value = []
    return
  }
  loadingSaved.value = true
  try {
    const res = await $fetch<{ ok: boolean; data: { items: SavedChart[] } }>('/api/saved-charts')
    savedCharts.value = res.data.items
  } catch {
    savedCharts.value = []
  } finally {
    loadingSaved.value = false
  }
}
watch(user, (value) => {
  if (value) loadSaved()
  else savedCharts.value = []
})
onMounted(async () => {
  if (!user.value) await refreshUser().catch(() => {})
})

const hasChart = computed(() => {
  if (tab.value === 'bazi') return Boolean(bazi.value)
  if (tab.value === 'ziwei') return Boolean(ziwei.value)
  if (tab.value === 'meihua') return Boolean(meihua.value)
  if (tab.value === 'qimen') return Boolean(qimen.value)
  if (tab.value === 'liuren') return Boolean(liuren.value)
  if (tab.value === 'xiangfa') return Boolean(xiangfa.value)
  return false
})

async function saveChart() {
  saveMessage.value = ''
  saveError.value = ''
  if (!user.value) {
    saveError.value = '请先登录后再保存盘面到个人账号。'
    return
  }
  if (!hasChart.value) {
    saveError.value = '当前还没有盘面，先排盘再保存。'
    return
  }
  if (tab.value === 'compare') return
  saving.value = true
  try {
    const kind = tab.value
    const title =
      kind === 'meihua'
        ? `梅花 · ${meihua.value!.cast.ben.name}`
        : kind === 'qimen'
          ? `奇门 · ${qimen.value!.dun}${qimen.value!.ju}局`
          : kind === 'liuren'
            ? `六壬 · ${liuren.value!.keTi || '四课三传'}`
            : kind === 'xiangfa'
              ? `相法观察 · ${xiangfa.value!.length} 字自述`
              : `${kind === 'bazi' ? '八字' : '紫微'} · ${form.date} ${form.time}`
    const input =
      kind === 'meihua'
        ? { question: meihuaQuestion.value.trim(), at: meihuaAt.value }
        : kind === 'qimen'
          ? { at: qimen.value!.at }
          : kind === 'liuren'
            ? { at: liuren.value!.at }
            : kind === 'xiangfa'
              ? { text: xiangfaText.value.trim(), at: xiangfa.value!.at }
              : birthPayload()
    const result =
      kind === 'bazi'
        ? bazi.value
        : kind === 'ziwei'
          ? ziwei.value
          : kind === 'meihua'
            ? meihua.value
            : kind === 'qimen'
              ? qimen.value
              : kind === 'liuren'
                ? liuren.value
                : xiangfa.value
    const body = { title, kind, input, result }
    await $fetch('/api/saved-charts', { method: 'POST', body })
    saveMessage.value = '已保存到「我的」档案，可在下方或个人页查看。'
    await loadSaved()
  } catch (error) {
    saveError.value = errorMessage(error, '保存失败，请稍后再试')
  } finally {
    saving.value = false
  }
}

async function loadSavedChart(item: SavedChart) {
  tab.value = item.kind
  router.replace({ query: item.kind === 'bazi' ? {} : { tab: item.kind } })
  saveMessage.value = ''
  saveError.value = ''
  if (item.kind === 'meihua' && item.result) {
    meihua.value = item.result as MeihuaResult
    if (item.input && typeof item.input.question === 'string') meihuaQuestion.value = item.input.question
    meihuaAt.value = item.input && typeof item.input.at === 'number' ? item.input.at : 0
  }
  if (item.kind === 'qimen' && item.result) qimen.value = item.result as QimenResult
  if (item.kind === 'liuren' && item.result) liuren.value = item.result as LiurenResult
  if (item.kind === 'xiangfa' && item.result) {
    xiangfa.value = item.result as XiangfaResult
    if (item.input && typeof item.input.text === 'string') xiangfaText.value = item.input.text
  }
  if (['bazi', 'ziwei'].includes(item.kind) && item.input) {
    const input = item.input as { date?: string; time?: string; gender?: string; longitude?: number }
    if (input.date) form.date = input.date
    if (input.time) form.time = input.time
    if (input.gender === 'female' || input.gender === 'male' || input.gender === 'unknown') form.gender = input.gender
    form.longitude = input.longitude !== undefined ? String(input.longitude) : ''
  }
  if (item.kind === 'bazi' && item.result) {
    bazi.value = item.result as BaziChart
    // 旧存档可能没有时间轴：用已还原的出生信息重算一次，不改写已存盘面
    if (!bazi.value.timeline?.steps?.length) {
      try {
        const res = await $fetch<{ ok: boolean; data: BaziChart }>('/api/charts/bazi', { method: 'POST', body: birthPayload() })
        bazi.value = res.data
      } catch {
        /* 保留旧盘面，时间轴缺省 */
      }
    }
  }
  if (item.kind === 'ziwei' && item.result) ziwei.value = item.result as ZiweiChart
  smoothScrollToY(0)
}

async function removeSaved(id: string) {
  if (!window.confirm('确定删除这条已存盘面？删除后不可恢复。')) return
  try {
    await $fetch(`/api/saved-charts/${id}`, { method: 'DELETE' })
    savedCharts.value = savedCharts.value.filter((item) => item.id !== id)
  } catch {
    /* 忽略 */
  }
}
</script>

<template>
  <div class="container">
    <div class="page-head">
      <p class="breadcrumb"><NuxtLink to="/">首页</NuxtLink><span>/</span><span>排盘工作台</span></p>
      <h1 class="page-title">排盘工作台</h1>
      <p class="page-desc">
        六套确定性内核都在本地计算：八字与紫微支持真太阳时校正，梅花按提问时刻与问题起卦，奇门按北京时间墙钟拆补法定局，大六壬按月将加时排四课三传，相法只读你的文字自述。八字可展开大运流年时间轴，紫微可联动大限，也能并排对照两张盘的结构；盘面只给事实，不直接下吉凶判词。
      </p>
    </div>

    <div class="chart-layout">
      <aside class="panel chart-form-panel">
        <div class="chart-tabs" role="tablist" aria-label="排盘类型">
          <button
            v-for="(item, index) in tabs"
            :id="`chart-tab-${item.id}`"
            :key="item.id"
            :aria-controls="`chart-panel-${item.id}`"
            type="button"
            class="chart-tab"
            :class="{ active: tab === item.id }"
            role="tab"
            :aria-selected="tab === item.id"
            :tabindex="tab === item.id ? 0 : -1"
            @click="switchTab(item.id)"
            @keydown="onTabKeydown($event, index)"
          >
            {{ item.label }}
          </button>
        </div>

        <template v-if="tab === 'bazi' || tab === 'ziwei'">
          <h2 class="panel-title">{{ tab === 'bazi' ? '出生信息 · 八字' : '出生信息 · 紫微' }}</h2>
          <p class="panel-sub">默认填入一个示例盘（1995-08-16 14:30 女），改成你自己的信息即可。</p>
          <div class="field" style="margin-bottom: 14px">
            <label class="field-label" for="chart-date">出生日期（公历）</label>
            <input id="chart-date" v-model="form.date" class="input" type="date" />
          </div>
          <div class="field" style="margin-bottom: 14px">
            <label class="field-label" for="chart-time">出生时间</label>
            <input id="chart-time" v-model="form.time" class="input" type="time" />
          </div>
          <div class="field" style="margin-bottom: 14px">
            <label class="field-label" for="chart-gender">性别<small>影响大运顺逆与大限</small></label>
            <select id="chart-gender" v-model="form.gender" class="select">
              <option value="female">女</option>
              <option value="male">男</option>
              <option value="unknown">暂不填写</option>
            </select>
          </div>
          <div class="field" style="margin-bottom: 18px">
            <label class="field-label" for="chart-lon">出生地经度<small>可选，真太阳时校正</small></label>
            <input id="chart-lon" v-model="form.longitude" class="input" type="number" step="0.01" min="70" max="140" placeholder="例如 116.40" />
          </div>
          <button type="button" class="btn btn-primary btn-block" :disabled="loading" @click="runActive">
            {{ loading ? '正在排盘…' : `排出${tab === 'bazi' ? '八字' : '紫微'}盘` }}
          </button>
        </template>

        <template v-else-if="tab === 'compare'">
          <h2 class="panel-title">合盘 · 双盘对照</h2>
          <p class="panel-sub">并排对照两人的四柱十神或十二宫主星；只列结构事实，不做合婚评分、不判断关系好坏。</p>
          <div class="compare-mode-switch" role="group" aria-label="合盘系统">
            <button
              type="button"
              class="compare-mode-btn"
              :class="{ active: compareMode === 'bazi' }"
              :aria-pressed="compareMode === 'bazi'"
              @click="setCompareMode('bazi')"
            >
              八字合盘
            </button>
            <button
              type="button"
              class="compare-mode-btn"
              :class="{ active: compareMode === 'ziwei' }"
              :aria-pressed="compareMode === 'ziwei'"
              @click="setCompareMode('ziwei')"
            >
              紫微合盘
            </button>
          </div>
          <fieldset v-for="side in compareSides" :key="side.key" class="compare-person-field">
            <legend><span class="compare-seal small">{{ side.seal }}</span>{{ side.label }}</legend>
            <div class="compare-form-grid">
              <div class="field">
                <label class="field-label" :for="`compare-${side.key}-date`">出生日期</label>
                <input :id="`compare-${side.key}-date`" v-model="compareForm[side.key].date" class="input" type="date" />
              </div>
              <div class="field">
                <label class="field-label" :for="`compare-${side.key}-time`">出生时间</label>
                <input :id="`compare-${side.key}-time`" v-model="compareForm[side.key].time" class="input" type="time" />
              </div>
              <div class="field">
                <label class="field-label" :for="`compare-${side.key}-gender`">性别</label>
                <select :id="`compare-${side.key}-gender`" v-model="compareForm[side.key].gender" class="select">
                  <option value="female">女</option>
                  <option value="male">男</option>
                  <option value="unknown">不填</option>
                </select>
              </div>
              <div class="field">
                <label class="field-label" :for="`compare-${side.key}-lon`">经度<small>可选</small></label>
                <input
                  :id="`compare-${side.key}-lon`"
                  v-model="compareForm[side.key].longitude"
                  class="input"
                  type="number"
                  step="0.01"
                  min="70"
                  max="140"
                  placeholder="如 116.40"
                />
              </div>
            </div>
          </fieldset>
          <button type="button" class="btn btn-primary btn-block" :disabled="pending.compare" @click="runCompare">
            {{ pending.compare ? '正在对照…' : `并排对照${compareMode === 'bazi' ? '八字' : '紫微'}双盘` }}
          </button>
          <p class="form-hint" style="margin-top: 10px">仅列盘面结构，不做合婚评分；合盘结果只展示在当前页，不写入已存盘面。</p>
        </template>

        <template v-else-if="tab === 'qimen'">
          <h2 class="panel-title">奇门遁甲 · 时家转盘</h2>
          <p class="panel-sub">按北京时间墙钟的小时取局（分钟不参与定局），拆补法定局，排四柱、九宫、八门九星八神与值符值使；只列盘面事实，不判吉凶格局。</p>
          <div class="field" style="margin-bottom: 18px">
            <label class="field-label" for="qimen-at">起局时刻<small>可选，留空按当前时刻</small></label>
            <input id="qimen-at" v-model="momentInput" class="input" type="datetime-local" />
          </div>
          <button type="button" class="btn btn-primary btn-block" :disabled="loading" @click="runQimen">
            {{ loading ? '正在起局…' : momentInput ? '按指定时刻起局' : '此刻起一局' }}
          </button>
        </template>

        <template v-else-if="tab === 'liuren'">
          <h2 class="panel-title">大六壬 · 月将加时</h2>
          <p class="panel-sub">按北京时间墙钟定四柱、月将与占时，立天地盘、四课与三传；只列盘面事实，不做吉凶判词。</p>
          <div class="field" style="margin-bottom: 18px">
            <label class="field-label" for="liuren-at">占时<small>可选，留空按当前时刻</small></label>
            <input id="liuren-at" v-model="momentInput" class="input" type="datetime-local" />
          </div>
          <button type="button" class="btn btn-primary btn-block" :disabled="loading" @click="runLiuren">
            {{ loading ? '正在排盘…' : momentInput ? '按指定时刻排盘' : '此刻排一课' }}
          </button>
        </template>

        <template v-else-if="tab === 'xiangfa'">
          <h2 class="panel-title">相法与现代观察 · 文字自述</h2>
          <p class="panel-sub">只读你主动写下的行为、处境与选择，抽出时间限定、现实约束、资源、已做动作、关系主体与信息缺口；不接照片、不做人脸识别、不判外貌与健康。</p>
          <div class="field" style="margin-bottom: 18px">
            <label class="field-label" for="xiangfa-text">文字自述<small>4–2000 字</small></label>
            <textarea id="xiangfa-text" v-model="xiangfaText" class="textarea" rows="7" maxlength="2000" placeholder="写下你正在面对的事、已经做过什么、受什么约束、还缺哪些信息……" />
          </div>
          <div class="field" style="margin-bottom: 18px">
            <label class="field-label" for="xiangfa-at">记录时刻<small>可选，留空按当前时刻</small></label>
            <input id="xiangfa-at" v-model="momentInput" class="input" type="datetime-local" />
          </div>
          <button type="button" class="btn btn-primary btn-block" :disabled="loading" @click="runXiangfa">
            {{ loading ? '正在细读…' : '读这段自述' }}
          </button>
        </template>

        <template v-else>
          <h2 class="panel-title">梅花易数 · 起卦</h2>
          <p class="panel-sub">留空按此刻时辰起卦；写下具体问题，会按问题文本参与「因事起卦」，同一时刻问不同的事得到不同卦。</p>
          <div class="field" style="margin-bottom: 18px">
            <label class="field-label" for="meihua-q">所问之事<small>可选</small></label>
            <textarea id="meihua-q" v-model="meihuaQuestion" class="textarea" rows="4" maxlength="300" placeholder="例如：这次合作要不要主动推进？" />
          </div>
          <button type="button" class="btn btn-primary btn-block" :disabled="loading" @click="runMeihua">
            {{ loading ? '正在起卦…' : '此刻起一卦' }}
          </button>
        </template>

        <div v-if="errorText" class="status-message error" style="margin-top: 14px">{{ errorText }}</div>

        <div v-if="tab !== 'compare'" style="margin-top: 20px; padding-top: 16px; border-top: 1px dashed var(--line-soft)">
          <NuxtLink
            v-if="!user"
            :to="{ path: '/login', query: { redirect: route.fullPath } }"
            class="btn btn-outline btn-block btn-sm"
          >
            登录后可保存盘面
          </NuxtLink>
          <button
            v-else
            type="button"
            class="btn btn-outline btn-block btn-sm"
            :disabled="saving || !hasChart"
            @click="saveChart"
          >
            {{ saving ? '保存中…' : hasChart ? '保存当前盘面到我的账号' : '先排盘，再保存盘面' }}
          </button>
          <p v-if="saveMessage" class="status-message success" style="margin-top: 10px; font-size: 12px">{{ saveMessage }}</p>
          <p v-if="saveError" class="status-message error" style="margin-top: 10px; font-size: 12px">
            {{ saveError }} <NuxtLink v-if="!user" to="/login" style="text-decoration: underline">去登录</NuxtLink>
          </p>
        </div>
      </aside>

      <section
        :id="`chart-panel-${tab}`"
        class="chart-result"
        role="tabpanel"
        :aria-labelledby="`chart-tab-${tab}`"
        aria-live="polite"
      >
        <div v-if="loading" class="empty-state">
          <strong>正在计算盘面…</strong>
          <p>历法与星曜安放都在本地确定性计算。</p>
        </div>

        <!-- 八字结果 -->
        <template v-else-if="tab === 'bazi' && bazi">
          <div class="chart-result-head">
            <div>
              <p class="eyebrow">子平八字 · 四柱事实</p>
              <h3>{{ bazi.date }} {{ bazi.time }} 排盘</h3>
              <p>{{ bazi.fact.summary }}</p>
            </div>
            <span class="tag tag-red">日主 {{ bazi.dayMaster }} · {{ bazi.dayMasterWuxing }}</span>
          </div>

          <div class="bazi-summary">
            <div class="bazi-badge">日主<strong>{{ bazi.dayMaster }}{{ bazi.dayMasterWuxing }}</strong></div>
            <template v-if="bazi.luck">
              <div class="bazi-badge">大运<strong>{{ bazi.luck.forward ? '顺排' : '逆排' }}</strong></div>
              <div class="bazi-badge">起运<strong>{{ bazi.luck.startYear }}年{{ bazi.luck.startMonth }}个月{{ bazi.luck.startDay }}天</strong></div>
              <div v-if="bazi.luck.current" class="bazi-badge">当前大运<strong>{{ bazi.luck.current.ganZhi }}（{{ bazi.luck.current.startAge }}–{{ bazi.luck.current.endAge }}岁）</strong></div>
            </template>
            <div v-if="bazi.year" class="bazi-badge">流年<strong>{{ bazi.year.year }} {{ bazi.year.ganZhi }} · {{ bazi.year.age }}岁</strong></div>
          </div>

          <div class="bazi-grid">
            <article v-for="pillar in bazi.pillars" :key="pillar.label" class="pillar-card">
              <div class="pillar-head">{{ pillar.label }}</div>
              <div class="pillar-ganzhi" :class="{ day: pillar.label === '日柱' }">{{ pillar.value }}</div>
              <div class="pillar-meta">
                <div><strong>天干十神</strong> {{ pillar.shiShenGan }}</div>
                <div><strong>地支藏干</strong> {{ pillar.hideGan.join(' ') }}</div>
                <div><strong>支神</strong> {{ pillar.shiShenZhi.join(' ') }}</div>
                <div><strong>纳音</strong> {{ pillar.nayin }}</div>
                <div><strong>五行</strong> {{ pillar.wuxing }}</div>
              </div>
            </article>
          </div>

          <div class="wuxing-block">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px">
              <strong style="font-family: var(--font-serif); font-size: 17px">五行分布</strong>
              <span class="form-hint">统计口径：四柱天干地支与藏干综合计数仅供参考，不等于吉凶</span>
            </div>
            <div v-for="wx in wuxingOrder" :key="wx" class="wuxing-row">
              <span class="wuxing-label">{{ wx }}</span>
              <div class="wuxing-track">
                <div class="wuxing-fill" :class="wuxingClass[wx]" :style="{ width: `${((bazi.wuxing[wx] ?? 0) / maxWuxing) * 100}%` }" />
              </div>
              <span class="wuxing-count">{{ bazi.wuxing[wx] ?? 0 }}</span>
            </div>
          </div>

          <ChartBaziTimeline v-if="bazi.timeline?.steps?.length" :timeline="bazi.timeline" />
          <template v-else-if="bazi.luck?.pillars?.length">
            <h4 style="margin-top: 22px; font-family: var(--font-serif); font-size: 18px; letter-spacing: 0.05em">大运排布</h4>
            <div class="luck-strip">
              <div
                v-for="step in bazi.luck.pillars.slice(0, 8)"
                :key="step.index"
                class="luck-cell"
                :class="{ current: bazi.luck.current?.index === step.index }"
              >
                <div class="gz">{{ step.ganZhi }}</div>
                <div class="age">{{ step.startAge }}–{{ step.endAge }} 岁</div>
                <div class="age">{{ step.startYear }}–{{ step.endYear }}</div>
              </div>
            </div>
          </template>
        </template>

        <!-- 紫微结果 -->
        <template v-else-if="tab === 'ziwei' && ziwei">
          <div class="chart-result-head">
            <div>
              <p class="eyebrow">紫微斗数 · 十二宫事实</p>
              <h3>{{ ziwei.solarDate }} {{ ziwei.timeName }} 命盘</h3>
              <p>{{ ziwei.fact.summary }}</p>
            </div>
            <span class="tag tag-jade">{{ ziwei.fiveElementsClass }}</span>
          </div>

          <div class="ziwei-meta">
            <span>公历 <strong>{{ ziwei.solarDate }}</strong></span>
            <span>农历 <strong>{{ ziwei.lunarDate }}</strong></span>
            <span>干支 <strong>{{ ziwei.chineseDate }}</strong></span>
            <span>时辰 <strong>{{ ziwei.timeName }}（{{ ziwei.timeRange }}）</strong></span>
            <span>五行局 <strong>{{ ziwei.fiveElementsClass }}</strong></span>
            <span>命主 <strong>{{ ziwei.soul }}</strong></span>
            <span>身主 <strong>{{ ziwei.body }}</strong></span>
            <span v-if="ziwei.currentDecadal">当前大限 <strong>{{ ziwei.currentDecadal.palace }} {{ ziwei.currentDecadal.range[0] }}–{{ ziwei.currentDecadal.range[1] }} 岁</strong></span>
          </div>

          <div class="ziwei-board">
            <article
              v-for="(palace, index) in ziwei.palaces"
              :key="palace.name + index"
              class="palace-cell"
              :class="{ soul: isSoulPalace(palace.name), 'body-palace': palace.isBodyPalace, 'timeline-active': selectedZiweiPalace === palace.name }"
              :style="palaceStyle(index)"
            >
              <div class="palace-top">
                <span class="palace-name">{{ palace.name }}</span>
                <span class="palace-gz">{{ palace.heavenlyStem }}{{ palace.earthlyBranch }}</span>
              </div>
              <div class="palace-stars">
                <span
                  v-for="star in palace.majorStars"
                  :key="star.name"
                  class="star"
                  :class="{ major: true, mutagen: !!star.mutagen }"
                >
                  {{ star.name }}<span v-if="star.brightness" class="star-bright">{{ star.brightness }}</span><span v-if="star.mutagen">{{ star.mutagen }}</span>
                </span>
                <span v-for="star in palace.minorStars.slice(0, 4)" :key="star.name" class="star" :class="{ mutagen: !!star.mutagen }">
                  {{ star.name }}<span v-if="star.mutagen">{{ star.mutagen }}</span>
                </span>
              </div>
              <div v-if="palace.decadal" class="palace-decadal">大限 {{ palace.decadal.range[0] }}–{{ palace.decadal.range[1] }} 岁</div>
              <div v-if="palace.isBodyPalace" class="palace-decadal" style="color: var(--gold)">身宫</div>
            </article>

            <div class="palace-center">
              <span class="center-title">{{ ziwei.soul }} · {{ ziwei.body }}</span>
              <span class="center-sub">{{ ziwei.fiveElementsClass }} · {{ ziwei.timeName }}</span>
              <span class="center-sub">{{ ziwei.lunarDate }}</span>
              <div class="center-tags">
                <span class="tag tag-red">命主 {{ ziwei.soul }}</span>
                <span class="tag tag-jade">身主 {{ ziwei.body }}</span>
                <span v-if="ziwei.currentDecadal" class="tag tag-gold">大限 {{ ziwei.currentDecadal.range[0] }}–{{ ziwei.currentDecadal.range[1] }}</span>
              </div>
              <span class="center-sub" style="margin-top: 4px">红框为命宫，金线为身宫；星曜庙旺与四化仅作结构参考，不作吉凶定论。</span>
            </div>
          </div>

          <ChartZiweiTimeline
            :steps="ziweiTimelineSteps"
            :selected="selectedZiweiPalace"
            @select="selectedZiweiPalace = $event"
          />
        </template>

        <!-- 梅花结果 -->
        <template v-else-if="tab === 'meihua' && meihua">
          <div class="chart-result-head">
            <div>
              <p class="eyebrow">梅花易数 · 本互变三卦</p>
              <h3>{{ meihua.cast.ben.name }}</h3>
              <p>{{ meihua.fact.summary }}</p>
            </div>
            <span class="tag tag-gold">{{ meihua.fact.fields.relation }}</span>
          </div>

          <div class="meihua-result">
            <div class="meihua-gua-row">
              <article class="gua-card main">
                <div class="gua-role">本卦 · 当下</div>
                <div class="gua-name">{{ meihua.cast.ben.name }}</div>
                <div class="gua-lines" aria-hidden="true">
                  <div
                    v-for="(line, idx) in reverseLines(meihua.cast.ben.lines)"
                    :key="idx"
                    class="gua-line"
                    :class="{ yin: line === 0, moving: movingFromTop(idx, meihua.cast.ben.lines.length, meihua.cast.moving) }"
                  />
                </div>
                <p class="form-hint" style="margin-top: 10px">第 {{ meihua.cast.moving }} 爻动（红色）</p>
              </article>
              <article class="gua-card">
                <div class="gua-role">互卦 · 过程</div>
                <div class="gua-name">{{ meihua.cast.hu.name }}</div>
                <div class="gua-lines" aria-hidden="true">
                  <div v-for="(line, idx) in reverseLines(meihua.cast.hu.lines)" :key="idx" class="gua-line" :class="{ yin: line === 0 }" />
                </div>
                <p class="form-hint" style="margin-top: 10px">中途可能浮现的结构</p>
              </article>
              <article class="gua-card">
                <div class="gua-role">变卦 · 趋势</div>
                <div class="gua-name">{{ meihua.cast.bian.name }}</div>
                <div class="gua-lines" aria-hidden="true">
                  <div v-for="(line, idx) in reverseLines(meihua.cast.bian.lines)" :key="idx" class="gua-line" :class="{ yin: line === 0 }" />
                </div>
                <p class="form-hint" style="margin-top: 10px">动爻变化后的走向</p>
              </article>
            </div>

            <div class="meihua-facts">
              <div class="meihua-fact">
                <dt>体卦 · 主</dt>
                <dd>{{ meihua.cast.ti.symbol }} {{ meihua.cast.ti.name }}（{{ meihua.cast.ti.nature }}）</dd>
              </div>
              <div class="meihua-fact">
                <dt>用卦 · 客</dt>
                <dd>{{ meihua.cast.yong.symbol }} {{ meihua.cast.yong.name }}（{{ meihua.cast.yong.nature }}）</dd>
              </div>
              <div class="meihua-fact">
                <dt>体用关系</dt>
                <dd>{{ meihua.fact.fields.relation }}</dd>
              </div>
              <div class="meihua-fact">
                <dt>起卦数</dt>
                <dd>{{ meihua.cast.numbers.join(' · ') }}（合 {{ meihua.cast.total }}）</dd>
              </div>
            </div>

            <div class="notice-box info">
              <div>
                <strong>怎么读这卦：</strong>先看本卦当下结构，再看互卦过程里可能出现的变量，最后看变卦趋向；体用关系只描述主客与消耗，不代表事件概率。同一个问题反复起卦直到满意，只会得到选择性偏差。
              </div>
            </div>
          </div>
        </template>

        <!-- 奇门结果 -->
        <template v-else-if="tab === 'qimen' && qimen">
          <div class="chart-result-head">
            <div>
              <p class="eyebrow">奇门遁甲 · 时家转盘事实</p>
              <h3>{{ qimen.beijing }} {{ qimen.dun }}{{ qimen.ju }}局</h3>
              <p>{{ qimen.fact.summary }}</p>
            </div>
            <span class="tag tag-gold">{{ qimen.jieQi }} · {{ qimen.yuan }} · {{ qimen.dingJu }}</span>
          </div>

          <div class="chart-meta-chips">
            <span>四柱 <strong>{{ qimen.pillars.year }} {{ qimen.pillars.month }} {{ qimen.pillars.day }} {{ qimen.pillars.hour }}</strong></span>
            <span>值符 <strong>{{ qimen.zhiFu }} · {{ qimen.zhiFuPalace }}宫</strong></span>
            <span>值使 <strong>{{ qimen.zhiShi }} · {{ qimen.zhiShiPalace }}宫</strong></span>
            <span>旬首 <strong>{{ qimen.xunShou }}</strong></span>
            <span>旬空 <strong>{{ qimen.kongWang }}</strong></span>
            <span>驿马 <strong>{{ qimen.yiMa }}</strong></span>
            <span>天禽 <strong>寄{{ qimen.tianQinPalace }}宫</strong></span>
          </div>

          <div class="qimen-board" aria-label="奇门九宫盘">
            <article
              v-for="cell in qimen.palaces"
              :key="cell.palace"
              class="qimen-cell"
              :class="{ center: cell.palace === '中', 'zhi-fu': cell.palace === qimen.zhiFuPalace, 'zhi-shi': cell.palace === qimen.zhiShiPalace }"
            >
              <div class="qimen-cell-top">
                <span class="qimen-palace">{{ cell.palace }}{{ cell.number }}宫</span>
                <span class="qimen-deity">{{ cell.deity }}</span>
              </div>
              <div class="qimen-stems">
                <strong>{{ cell.tianPan }}</strong>
                <small>地盘 {{ cell.diPan }}</small>
              </div>
              <div class="qimen-cell-bottom">
                <span>{{ cell.star }}</span>
                <span>{{ cell.door }}</span>
              </div>
              <span v-if="cell.palace === qimen.zhiFuPalace" class="qimen-mark" title="值符落宫">值符宫</span>
              <span v-else-if="cell.palace === qimen.zhiShiPalace" class="qimen-mark messenger" title="值使落宫">值使宫</span>
            </article>
          </div>

          <div class="notice-box info" style="margin-top: 16px">
            <div>
              <strong>口径：</strong>{{ qimen.bases.time }}；{{ qimen.bases.calendar }}。盘面只列九宫、门、星、神与值符值使，不输出吉凶格局断语。
            </div>
          </div>
        </template>

        <!-- 大六壬结果 -->
        <template v-else-if="tab === 'liuren' && liuren">
          <div class="chart-result-head">
            <div>
              <p class="eyebrow">大六壬 · 四课三传事实</p>
              <h3>{{ liuren.beijing }} · {{ liuren.keTi || '课体未定' }}</h3>
              <p>{{ liuren.fact.summary }}</p>
            </div>
            <span class="tag tag-jade">月将 {{ liuren.dateInfo.yuejiang }} · {{ liuren.zhanShi }}时</span>
          </div>

          <div class="chart-meta-chips">
            <span>四柱 <strong>{{ liuren.pillars.year }} {{ liuren.pillars.month }} {{ liuren.pillars.day }} {{ liuren.pillars.hour }}</strong></span>
            <span>旬首 <strong>{{ liuren.dateInfo.xun }}</strong></span>
            <span>旬空 <strong>{{ liuren.dateInfo.kong.join('') }}</strong></span>
            <span>驿马 <strong>{{ liuren.dateInfo.yima }}</strong></span>
            <span>天马 <strong>{{ liuren.dateInfo.tianma }}</strong></span>
            <span>丁马 <strong>{{ liuren.dateInfo.dingma }}</strong></span>
          </div>

          <h4 class="chart-subhead">四课</h4>
          <div class="liuren-si-ke">
            <article v-for="ke in liuren.siKe" :key="ke.name" class="liuren-ke-card">
              <span class="liuren-card-label">{{ ke.name }}</span>
              <div class="liuren-sky">{{ ke.upper }}</div>
              <div class="liuren-ground">{{ ke.lower }}</div>
              <span class="liuren-general">{{ ke.general }}</span>
            </article>
          </div>

          <h4 class="chart-subhead">三传</h4>
          <div class="liuren-san-chuan">
            <article v-for="(chuan, index) in liuren.sanChuan" :key="chuan.stage" class="liuren-chuan-card">
              <span class="liuren-card-label">{{ index + 1 }} · {{ chuan.stage }}</span>
              <strong>{{ chuan.branch }}</strong>
              <span>{{ chuan.general }} · {{ chuan.relation }}</span>
              <small>旬遁 {{ chuan.dunGan }}</small>
            </article>
          </div>

          <h4 class="chart-subhead">天地盘 · 十二天将</h4>
          <div class="liuren-plate-wrap">
            <table class="liuren-plate">
              <tbody>
                <tr>
                  <th>地支</th>
                  <td v-for="zhi in Object.keys(liuren.tianDiPan.diPan)" :key="zhi">{{ zhi }}</td>
                </tr>
                <tr>
                  <th>天盘</th>
                  <td v-for="zhi in Object.keys(liuren.tianDiPan.diPan)" :key="zhi">{{ liuren.tianDiPan.tianPan[zhi] }}</td>
                </tr>
                <tr>
                  <th>天将</th>
                  <td v-for="zhi in Object.keys(liuren.tianDiPan.diPan)" :key="zhi">{{ liuren.tianDiPan.tianJiang[zhi] }}</td>
                </tr>
                <tr>
                  <th>地盘</th>
                  <td v-for="zhi in Object.keys(liuren.tianDiPan.diPan)" :key="zhi">{{ liuren.tianDiPan.diPan[zhi] }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="notice-box info" style="margin-top: 16px">
            <div>
              <strong>口径：</strong>月将加占时，顺布十二天将；四课取上下神，三传依九宗门取用。盘面只列结构事实，不输出吉凶判词。
            </div>
          </div>
        </template>

        <!-- 相法结果 -->
        <template v-else-if="tab === 'xiangfa' && xiangfa">
          <div class="chart-result-head">
            <div>
              <p class="eyebrow">相法与现代观察 · 文字事实</p>
              <h3>文字自述 {{ xiangfa.length }} 字</h3>
              <p>{{ xiangfa.fact.summary }}</p>
            </div>
            <span class="tag tag-gold">{{ xiangfa.materials }}</span>
          </div>

          <div class="xiangfa-grid">
            <article v-for="group in xiangfaGroups" :key="group.key" class="xiangfa-card" :class="`tone-${group.tone}`">
              <div class="xiangfa-card-head">
                <span>{{ group.label }}</span>
                <strong>{{ group.items.length }}</strong>
              </div>
              <ul v-if="group.items.length">
                <li v-for="(item, idx) in group.items" :key="idx">{{ item }}</li>
              </ul>
              <p v-else class="form-hint">自述中未提及</p>
            </article>
          </div>

          <div class="notice-box info" style="margin-top: 16px">
            <div>
              <strong>观察边界：</strong>{{ xiangfa.fact.fields.boundary }}
            </div>
          </div>
        </template>

        <ChartCompareResult v-else-if="tab === 'compare' && compareResult" :result="compareResult" />

        <div v-else-if="!loading" class="empty-state">
          <strong>{{ tab === 'compare' ? '填写双方出生信息后开始合盘' : tab === 'xiangfa' ? '写下文字自述后开始观察' : '填写左侧信息后开始排盘' }}</strong>
          <p>结果会显示在这里，并标明每一项事实的来源与口径。</p>
        </div>

        <!-- 已保存盘面 -->
        <div v-if="user" class="card card-pad" style="margin-top: 26px">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px">
            <h3 style="font-family: var(--font-serif); font-size: 19px; letter-spacing: 0.05em">已保存的盘面</h3>
            <span class="form-hint">{{ loadingSaved ? '读取中…' : `${savedCharts.length} 张` }}</span>
          </div>
          <div v-if="savedCharts.length" class="list-stack">
            <div v-for="item in savedCharts" :key="item.id" class="list-row">
              <div class="list-row-main">
                <div class="list-row-title">{{ item.title }}</div>
                <div class="list-row-sub">{{ kindLabel(item.kind) }} · {{ formatDateTime(item.createdAt) }}</div>
              </div>
              <div style="display: flex; gap: 6px; flex-shrink: 0">
                <button type="button" class="btn btn-outline btn-sm" @click="loadSavedChart(item)">载入</button>
                <button type="button" class="btn btn-ghost btn-sm" @click="removeSaved(item.id)">删除</button>
              </div>
            </div>
          </div>
          <p v-else class="form-hint">还没有保存的盘面。排好盘后点击左侧「保存当前盘面到我的账号」。</p>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.chart-meta-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin: 14px 0 18px;
  font-size: 13px;
  color: var(--text-soft);
}
.chart-meta-chips span {
  padding: 6px 10px;
  border: 1px solid var(--line-soft);
  border-radius: 8px;
  background: var(--bg-panel, transparent);
}
.chart-meta-chips strong { color: var(--text-main); font-weight: 600; }
.chart-subhead {
  margin: 20px 0 10px;
  font-family: var(--font-serif);
  font-size: 17px;
  letter-spacing: 0.06em;
}
.qimen-board {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.qimen-cell {
  position: relative;
  min-height: 128px;
  padding: 12px;
  border: 1px solid var(--line-soft);
  border-radius: 12px;
  background: linear-gradient(160deg, rgba(201, 164, 92, 0.08), transparent 70%);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
}
.qimen-cell.center { background: rgba(201, 164, 92, 0.12); border-style: dashed; }
.qimen-cell.zhi-fu { border-color: var(--gold, #b98a3c); box-shadow: 0 0 0 1px var(--gold, #b98a3c) inset; }
.qimen-cell.zhi-shi { border-color: var(--jade, #3d8c7a); }
.qimen-cell-top, .qimen-cell-bottom { display: flex; justify-content: space-between; gap: 6px; font-size: 12px; color: var(--text-soft); }
.qimen-palace { font-weight: 700; color: var(--text-main); font-size: 13px; }
.qimen-stems { display: flex; align-items: baseline; gap: 8px; }
.qimen-stems strong { font-family: var(--font-serif); font-size: 30px; line-height: 1; color: var(--text-main); }
.qimen-stems small { font-size: 12px; color: var(--text-soft); }
.qimen-mark {
  position: absolute;
  top: -9px;
  right: 8px;
  padding: 1px 7px;
  font-size: 11px;
  border-radius: 999px;
  color: #fff;
  background: var(--gold, #b98a3c);
}
.qimen-mark.messenger { background: var(--jade, #3d8c7a); }
.liuren-si-ke, .liuren-san-chuan {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.liuren-san-chuan { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.liuren-ke-card, .liuren-chuan-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 12px 10px;
  border: 1px solid var(--line-soft);
  border-radius: 12px;
  text-align: center;
  background: rgba(201, 164, 92, 0.05);
}
.liuren-card-label { font-size: 12px; color: var(--text-soft); }
.liuren-sky { font-family: var(--font-serif); font-size: 28px; line-height: 1.1; color: var(--text-main); }
.liuren-ground { font-size: 16px; color: var(--text-soft); }
.liuren-general { font-size: 13px; color: var(--gold, #b98a3c); }
.liuren-chuan-card strong { font-family: var(--font-serif); font-size: 28px; line-height: 1.1; color: var(--text-main); }
.liuren-chuan-card span { font-size: 13px; color: var(--text-soft); }
.liuren-chuan-card small { font-size: 12px; color: var(--text-soft); }
.liuren-plate-wrap { overflow-x: auto; padding-bottom: 4px; }
.liuren-plate {
  width: 100%;
  min-width: 620px;
  border-collapse: collapse;
  font-size: 13px;
  text-align: center;
}
.liuren-plate th, .liuren-plate td {
  padding: 7px 6px;
  border: 1px solid var(--line-soft);
  white-space: nowrap;
}
.liuren-plate th { color: var(--text-soft); font-weight: 600; width: 52px; }
.xiangfa-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.xiangfa-card {
  padding: 14px;
  border: 1px solid var(--line-soft);
  border-radius: 12px;
  background: rgba(201, 164, 92, 0.04);
}
.xiangfa-card-head { display: flex; justify-content: space-between; font-size: 13px; color: var(--text-soft); margin-bottom: 8px; }
.xiangfa-card-head strong { color: var(--text-main); font-size: 18px; }
.xiangfa-card ul { display: flex; flex-direction: column; gap: 6px; padding-left: 18px; font-size: 14px; line-height: 1.65; }
.xiangfa-card li::marker { color: var(--gold, #b98a3c); }
@media (max-width: 720px) {
  .qimen-board { gap: 6px; }
  .qimen-cell { min-height: 108px; padding: 8px; }
  .qimen-stems strong { font-size: 24px; }
  .liuren-si-ke { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .xiangfa-grid { grid-template-columns: 1fr; }
}
</style>

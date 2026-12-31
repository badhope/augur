<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowRight,
  ChevronDown,
  Crosshair,
  Info,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Waypoints,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-vue-next'
import type {
  GraphEdgeKind,
  GraphNodeKind,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  KnowledgeGraphPayload,
} from '@augur/shared'
import type { GraphLayoutKey } from '~/components/KnowledgeGraphCanvas.client.vue'
import { prefersReducedMotion } from '~/utils/motion'

useHead({
  title: '知识图谱 · 词条、典籍、六师与文章的关系网络',
  meta: [
    {
      name: 'description',
      content:
        'Augur 知识图谱：把十四则词条、十二部古籍、六位先生与七篇方法论文章连成一张可缩放、可筛选、可点击的关系地图，每条连线都有真实出处。',
    },
    { property: 'og:title', content: '知识图谱 · Augur' },
    { property: 'og:description', content: '从一个词走到一部书、一位先生、一篇文章：一张可探索的玄学知识关系地图。' },
  ],
})

const KIND_META: Record<GraphNodeKind, { label: string; desc: string; glyph: string }> = {
  concept: { label: '词条', desc: '术语白话与古籍引证', glyph: '知' },
  book: { label: '典籍', desc: '十二部公版古籍原文', glyph: '典' },
  master: { label: '六师', desc: '六门先生的方法与边界', glyph: '师' },
  article: { label: '文章', desc: '方法论、阅读指南与边界', glyph: '文' },
}

const EDGE_LABEL: Record<GraphEdgeKind, string> = {
  related: '相关词条',
  quotes: '古籍引证',
  'master-concept': '六师主理',
  'master-book': '六师宗法',
  'article-concept': '文章延伸',
  'article-book': '典籍导读',
}

const LAYOUT_OPTIONS: Array<{ value: GraphLayoutKey; label: string; hint: string }> = [
  { value: 'force', label: '力导向', hint: '按关系亲疏自然展开' },
  { value: 'circular', label: '环形', hint: '所有节点围成一圈' },
  { value: 'concentric', label: '同心', hint: '按节点度数由内向外分层' },
  { value: 'grid', label: '网格', hint: '整齐排布，便于逐个查看' },
]

const STARTERS = [
  { id: 'concept:wuxing-shengke', label: '五行生克' },
  { id: 'concept:yongshen', label: '用神' },
  { id: 'concept:meihua-tiyong', label: '体用互变' },
  { id: 'concept:ziwei-sihua', label: '四化' },
  { id: 'master:ziping', label: '沈砚舟' },
  { id: 'book:suwen', label: '素问' },
]

const { data: response, pending, error } = await useFetch<{ ok: true; data: KnowledgeGraphPayload }>('/api/graph', {
  key: 'knowledge-graph',
})

const payload = computed(() => response.value?.data ?? null)
const nodes = computed<KnowledgeGraphNode[]>(() => payload.value?.nodes ?? [])
const edges = computed<KnowledgeGraphEdge[]>(() => payload.value?.edges ?? [])
const nodeMap = computed(() => new Map(nodes.value.map((node) => [node.id, node])))

const route = useRoute()
const router = useRouter()
const kindFilter = ref<'all' | GraphNodeKind>('all')
const layout = ref<GraphLayoutKey>('force')
const query = ref('')
const selectedId = ref<string | null>(typeof route.query.node === 'string' && route.query.node ? route.query.node : null)
const graphFullscreen = ref(false)
const canvasReady = ref(false)
const panelRef = ref<HTMLElement | null>(null)
const canvasRef = ref<{
  focusNode: (id: string | null) => void
  fitView: () => void
  zoomBy: (ratio: number) => void
} | null>(null)

const kindTabs = computed(() => {
  const stats = payload.value?.stats
  return [
    { value: 'all' as const, label: '全部', count: stats?.nodes ?? 0 },
    { value: 'concept' as const, label: '词条', count: stats?.concepts ?? 0 },
    { value: 'book' as const, label: '典籍', count: stats?.books ?? 0 },
    { value: 'master' as const, label: '六师', count: stats?.masters ?? 0 },
    { value: 'article' as const, label: '文章', count: stats?.articles ?? 0 },
  ]
})

const searchResults = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return []
  return nodes.value
    .filter((node) => {
      const haystack = [node.label, node.sublabel, node.categoryLabel ?? '', node.summary, ...(node.aliases ?? []), ...(node.searchTerms ?? [])]
        .join(' ')
        .toLowerCase()
      return haystack.includes(keyword)
    })
    .slice(0, 10)
})

const kindFocusIds = computed(() => {
  if (kindFilter.value === 'all') return []
  return nodes.value.filter((node) => node.kind === kindFilter.value).map((node) => node.id)
})

const visibleIds = computed(() => {
  if (kindFilter.value === 'all') return new Set(nodes.value.map((node) => node.id))
  const focus = new Set(kindFocusIds.value)
  const extended = new Set(focus)
  for (const edge of edges.value) {
    if (focus.has(edge.source)) extended.add(edge.target)
    if (focus.has(edge.target)) extended.add(edge.source)
  }
  return extended
})

const visibleNodes = computed(() => nodes.value.filter((node) => visibleIds.value.has(node.id)))
const visibleEdges = computed(() => edges.value.filter((edge) => visibleIds.value.has(edge.source) && visibleIds.value.has(edge.target)))
const matchIds = computed(() => Array.from(new Set([...kindFocusIds.value, ...searchResults.value.map((node) => node.id)])))

const selectedNode = computed(() => (selectedId.value ? nodeMap.value.get(selectedId.value) ?? null : null))

const relatedGroups = computed(() => {
  if (!selectedNode.value) return []
  const groups = new Map<string, KnowledgeGraphNode[]>()
  const seen = new Set<string>()
  for (const edge of edges.value) {
    if (edge.source !== selectedNode.value.id && edge.target !== selectedNode.value.id) continue
    const otherId = edge.source === selectedNode.value.id ? edge.target : edge.source
    const other = nodeMap.value.get(otherId)
    if (!other) continue
    const key = edge.kind
    if (seen.has(`${key}:${otherId}`)) continue
    seen.add(`${key}:${otherId}`)
    const list = groups.get(key) ?? []
    list.push(other)
    groups.set(key, list)
  }
  return Array.from(groups.entries())
    .map(([kind, items]) => ({ kind: kind as GraphEdgeKind, label: EDGE_LABEL[kind as GraphEdgeKind], items }))
    .sort((a, b) => b.items.length - a.items.length)
})

const relatedCount = computed(() => relatedGroups.value.reduce((sum, group) => sum + group.items.length, 0))

const nodeIndexGroups = computed(() =>
  (['concept', 'book', 'master', 'article'] as GraphNodeKind[]).map((kind) => ({
    kind,
    label: KIND_META[kind].label,
    items: nodes.value.filter((node) => node.kind === kind),
  })),
)

function kindLabelOf(kind: GraphNodeKind) {
  return KIND_META[kind].label
}

function kindClass(kind: GraphNodeKind) {
  return `kind-${kind}`
}

async function focusSelected(id: string) {
  await nextTick()
  canvasRef.value?.focusNode(id)
}

function selectNode(id: string | null, focus = false) {
  selectedId.value = id
  if (id && focus) void focusSelected(id)
  if (id && typeof window !== 'undefined' && window.innerWidth < 1024) {
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth'
    void nextTick(() => panelRef.value?.scrollIntoView({ behavior, block: 'nearest' }))
  }
}

function pickRelated(id: string) {
  selectNode(id, true)
}

function chooseKind(kind: 'all' | GraphNodeKind) {
  kindFilter.value = kind
  if (selectedId.value && !visibleIds.value.has(selectedId.value)) selectedId.value = null
  void nextTick(() => canvasRef.value?.fitView())
}

function chooseLayout(value: GraphLayoutKey) {
  layout.value = value
  void nextTick(() => canvasRef.value?.fitView())
}

function onSearchEnter() {
  const first = searchResults.value[0]
  if (first) selectNode(first.id, true)
}

function clearSearch() {
  query.value = ''
}

function resetView() {
  selectedId.value = null
  kindFilter.value = 'all'
  query.value = ''
  layout.value = 'force'
  void nextTick(() => {
    canvasRef.value?.fitView()
  })
}

function toggleFullscreen() {
  graphFullscreen.value = !graphFullscreen.value
  if (graphFullscreen.value) {
    selectedId.value = null
    void nextTick(() => canvasRef.value?.fitView())
  }
}

function handleEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (graphFullscreen.value) {
    graphFullscreen.value = false
    return
  }
  if (selectedId.value) selectedId.value = null
}

watch(graphFullscreen, (locked) => {
  if (typeof document !== 'undefined') document.body.style.overflow = locked ? 'hidden' : ''
})

onMounted(() => {
  window.addEventListener('keydown', handleEscape)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleEscape)
  if (typeof document !== 'undefined') document.body.style.overflow = ''
})

watch(
  () => payload.value,
  (next) => {
    if (!next) return
    if (selectedId.value && !nodeMap.value.has(selectedId.value)) selectedId.value = null
  },
)

watch(selectedId, (id) => {
  if ((id ?? '') === String(route.query.node ?? '')) return
  void router.replace({ query: id ? { node: id } : {} })
})

watch(canvasReady, (ready) => {
  if (ready && selectedId.value) void focusSelected(selectedId.value)
})
</script>

<template>
  <div class="container kg-page">
    <section class="kg-hero">
      <div class="kg-hero-copy">
        <p class="breadcrumb"><NuxtLink to="/">首页</NuxtLink><span>/</span><span>知识图谱</span></p>
        <p class="eyebrow">知识图谱 · 关系总览</p>
        <h1 class="kg-title">把词条、典籍与六师，<em>织成一张可走的地图。</em></h1>
        <p class="page-desc kg-lead">
          十四则词条、十二部古籍、六位先生与七篇文章，不再各读各的。顺着一条连线，从「用神」走到《滴天髓》，再走到六位先生的方法与边界。
        </p>
        <div v-if="payload" class="kg-hero-stats" aria-label="知识图谱数据概览">
          <span><strong>{{ payload.stats.nodes }}</strong> 个节点</span>
          <i />
          <span><strong>{{ payload.stats.edges }}</strong> 条关系</span>
          <i />
          <span><strong>4</strong> 类实体</span>
        </div>
      </div>
      <div class="kg-hero-visual" aria-hidden="true">
        <span class="kg-orbit kg-orbit-a" />
        <span class="kg-orbit kg-orbit-b" />
        <span class="kg-orbit kg-orbit-c" />
        <span class="kg-core">图<small>谱</small></span>
        <span class="kg-sat kg-sat-a">词</span>
        <span class="kg-sat kg-sat-b">典</span>
        <span class="kg-sat kg-sat-c">师</span>
        <span class="kg-sat kg-sat-d">文</span>
      </div>
    </section>

    <section v-if="error" class="kg-error card">
      <h2>图谱数据暂时没有取到</h2>
      <p>请刷新页面重试；词条与古籍原文不受影响，仍可在知识库和典籍阅览室阅读。</p>
      <NuxtLink to="/knowledge" class="btn btn-outline btn-sm">先去知识库</NuxtLink>
    </section>

    <section v-else class="kg-layout" :class="{ 'is-expanded': graphFullscreen }">
      <div class="kg-stage-panel">
        <div class="kg-toolbar">
          <div class="kg-toolbar-top">
            <label class="kg-search">
              <Search :size="17" aria-hidden="true" />
              <input
                v-model="query"
                type="search"
                class="kg-search-input"
                placeholder="搜词条、典籍、六师、文章…"
                aria-label="搜索图谱节点"
                @keydown.enter.prevent="onSearchEnter"
              />
              <button v-if="query" type="button" class="kg-search-clear" aria-label="清空搜索" @click="clearSearch">
                <X :size="15" />
              </button>
            </label>
          </div>

          <div class="kg-toolbar-row">
            <div class="kg-kind-tabs" role="tablist" aria-label="按节点类型筛选">
              <button
                v-for="tab in kindTabs"
                :key="tab.value"
                type="button"
                class="kg-kind-tab"
                :class="[{ active: kindFilter === tab.value }, tab.value !== 'all' ? kindClass(tab.value as GraphNodeKind) : '']"
                role="tab"
                :aria-selected="kindFilter === tab.value"
                @click="chooseKind(tab.value)"
              >
                {{ tab.label }}<span>{{ tab.count }}</span>
              </button>
            </div>
            <div class="kg-toolbar-actions">
              <div class="kg-layout-pick">
                <Waypoints :size="15" aria-hidden="true" />
                <label for="kg-layout-select" class="sr-only">图谱布局</label>
                <select id="kg-layout-select" :value="layout" @change="chooseLayout(($event.target as HTMLSelectElement).value as GraphLayoutKey)">
                  <option v-for="item in LAYOUT_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
                </select>
                <ChevronDown :size="14" aria-hidden="true" />
              </div>
              <div class="kg-view-tools" aria-label="画布工具">
                <button type="button" class="kg-tool-btn" title="放大" aria-label="放大" @click="canvasRef?.zoomBy(1.25)">
                  <ZoomIn :size="17" />
                </button>
                <button type="button" class="kg-tool-btn" title="缩小" aria-label="缩小" @click="canvasRef?.zoomBy(0.8)">
                  <ZoomOut :size="17" />
                </button>
                <button type="button" class="kg-tool-btn" title="适应画布" aria-label="适应画布" @click="canvasRef?.fitView()">
                  <Crosshair :size="17" />
                </button>
                <button type="button" class="kg-tool-btn" title="重置筛选与视图" aria-label="重置筛选与视图" @click="resetView">
                  <RotateCcw :size="16" />
                </button>
                <CopyLinkButton variant="tool" title="复制当前图谱链接" />
                <button type="button" class="kg-tool-btn" :title="graphFullscreen ? '退出全屏' : '全屏查看'" :aria-label="graphFullscreen ? '退出全屏' : '全屏查看'" @click="toggleFullscreen">
                  <Minimize2 v-if="graphFullscreen" :size="17" />
                  <Maximize2 v-else :size="17" />
                </button>
              </div>
            </div>
          </div>

          <div v-if="query.trim()" class="kg-search-strip">
            <template v-if="searchResults.length">
              <span class="kg-search-count">命中 {{ searchResults.length }} 个节点</span>
              <button
                v-for="node in searchResults"
                :key="node.id"
                type="button"
                class="kg-result-chip"
                :class="kindClass(node.kind)"
                :aria-pressed="selectedId === node.id"
                @click="selectNode(node.id, true)"
              >
                {{ node.label }}<small>{{ kindLabelOf(node.kind) }}</small>
              </button>
            </template>
            <span v-else class="kg-search-empty">没有匹配的节点，换个短词试试，比如「用神」「体用」「素问」。</span>
          </div>
        </div>

        <div class="kg-canvas-shell">
          <div v-if="pending || !payload" class="kg-loading">
            <span class="kg-loading-dot" />
            <p>正在整理词条、典籍与先生们的关系…</p>
          </div>
          <ClientOnly v-else>
            <KnowledgeGraphCanvas
              ref="canvasRef"
              :nodes="visibleNodes"
              :edges="visibleEdges"
              :layout="layout"
              :selected-id="selectedId"
              :matches="matchIds"
              @select="selectNode"
              @ready="canvasReady = true"
            />
            <template #fallback>
              <div class="kg-loading">
                <span class="kg-loading-dot" />
                <p>正在铺开图谱画布…</p>
              </div>
            </template>
          </ClientOnly>

          <div v-if="payload && !graphFullscreen" class="kg-canvas-hint">
            <span><strong>拖动</strong> 节点整理位置</span>
            <span><strong>滚轮</strong> 缩放</span>
            <span><strong>点击</strong> 节点看关系</span>
            <span><strong>空白处</strong> 取消选择</span>
          </div>
          <div v-if="graphFullscreen" class="kg-canvas-hint">
            <span>按 <kbd>Esc</kbd> 退出全屏</span>
            <span><strong>点击</strong> 节点查看详情</span>
          </div>
        </div>
      </div>

      <aside ref="panelRef" class="kg-panel" aria-label="图谱详情">
        <div v-if="selectedNode" class="kg-detail">
          <button type="button" class="kg-detail-close" aria-label="关闭详情，回到图谱总览" @click="selectedId = null">
            <X :size="16" />
          </button>
          <p class="kg-detail-kicker">
            <span class="kg-kind-pill" :class="kindClass(selectedNode.kind)">{{ kindLabelOf(selectedNode.kind) }}</span>
            <span v-if="selectedNode.categoryLabel">{{ selectedNode.categoryLabel }}</span>
            <span>· {{ relatedCount }} 条直接关系</span>
          </p>
          <div class="kg-detail-head">
            <span class="kg-detail-glyph" :class="kindClass(selectedNode.kind)">{{ selectedNode.glyph }}</span>
            <div>
              <h2>{{ selectedNode.label }}</h2>
              <p>{{ selectedNode.sublabel }}</p>
            </div>
          </div>
          <p class="kg-detail-summary">{{ selectedNode.summary }}</p>

          <template v-if="selectedNode.kind === 'concept'">
            <ul v-if="selectedNode.keyPoints?.length" class="kg-points">
              <li v-for="point in selectedNode.keyPoints" :key="point">{{ point }}</li>
            </ul>
            <div v-if="selectedNode.quotes?.length" class="kg-quotes">
              <h3>古籍引证</h3>
              <blockquote v-for="(quote, index) in selectedNode.quotes" :key="index">
                <p>「{{ quote.text }}」</p>
                <NuxtLink :to="`/library/${quote.bookId}/${quote.chapterId}?q=${encodeURIComponent(quote.highlight)}`">
                  —— {{ quote.bookTitle }} · {{ quote.chapterTitle }}
                </NuxtLink>
              </blockquote>
            </div>
            <p v-if="selectedNode.misread" class="kg-misread"><strong>常见误读</strong>{{ selectedNode.misread }}</p>
            <div v-if="selectedNode.searchTerms?.length" class="kg-terms">
              <span>延伸检索</span>
              <NuxtLink v-for="term in selectedNode.searchTerms" :key="term" :to="{ path: '/library', query: { q: term } }">{{ term }}</NuxtLink>
            </div>
          </template>

          <div v-if="relatedGroups.length" class="kg-related">
            <h3>与它相连</h3>
            <div v-for="group in relatedGroups" :key="group.kind" class="kg-related-group">
              <h4>{{ group.label }} <span>{{ group.items.length }}</span></h4>
              <div class="kg-related-chips">
                <button
                  v-for="item in group.items"
                  :key="`${group.kind}:${item.id}`"
                  type="button"
                  class="kg-related-chip"
                  :class="kindClass(item.kind)"
                  @click="pickRelated(item.id)"
                >
                  <span class="kg-related-glyph">{{ item.glyph }}</span>
                  <span>{{ item.label }}</span>
                </button>
              </div>
            </div>
          </div>

          <div class="kg-detail-actions">
            <NuxtLink :to="selectedNode.to" class="btn btn-primary btn-sm">打开原页面 <ArrowRight :size="15" /></NuxtLink>
            <button type="button" class="btn btn-outline btn-sm" @click="selectedId = null">回到总览</button>
          </div>
        </div>

        <div v-else class="kg-overview">
          <p class="eyebrow">图谱总览</p>
          <h2>从哪一条线开始走？</h2>
          <p class="kg-overview-lead">点任意节点，看它和词条、古籍、六师、文章如何相连；也可以在左边搜索，或按类型聚焦。</p>

          <div class="kg-legend-grid">
            <div v-for="(meta, kind) in KIND_META" :key="kind" class="kg-legend-item" :class="kindClass(kind)">
              <span class="kg-legend-dot" />
              <div>
                <strong>{{ meta.label }} <span>{{ payload?.stats[kind === 'concept' ? 'concepts' : kind === 'book' ? 'books' : kind === 'master' ? 'masters' : 'articles'] ?? 0 }}</span></strong>
                <small>{{ meta.desc }}</small>
              </div>
            </div>
          </div>

          <div class="kg-starters">
            <h3>推荐起点</h3>
            <div class="kg-starter-chips">
              <button v-for="starter in STARTERS" :key="starter.id" type="button" class="kg-starter-chip" @click="selectNode(starter.id, true)">
                {{ starter.label }}
              </button>
            </div>
          </div>

          <details class="kg-index">
            <summary>节点索引 <span>{{ nodes.length }}</span></summary>
            <div class="kg-index-body">
              <div v-for="group in nodeIndexGroups" :key="group.kind" class="kg-index-group">
                <h4>{{ group.label }} <span>{{ group.items.length }}</span></h4>
                <div class="kg-index-chips">
                  <button
                    v-for="node in group.items"
                    :key="node.id"
                    type="button"
                    class="kg-index-chip"
                    :class="kindClass(node.kind)"
                    @click="selectNode(node.id, true)"
                  >{{ node.label }}</button>
                </div>
              </div>
            </div>
          </details>

          <div class="kg-tips">
            <Info :size="16" aria-hidden="true" />
            <p>虚线表示词条之间的「相关」；实线是引证、师承与文章延伸。按类型筛选时，会保留它的直接关联节点，图谱不会散架。</p>
          </div>
        </div>
      </aside>
    </section>
  </div>
</template>

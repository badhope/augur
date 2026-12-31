<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Graph, GraphData } from '@antv/g6'
import type { KnowledgeGraphEdge, KnowledgeGraphNode } from '@augur/shared'

export type GraphLayoutKey = 'force' | 'circular' | 'concentric' | 'grid'

const props = withDefaults(
  defineProps<{
    nodes: KnowledgeGraphNode[]
    edges: KnowledgeGraphEdge[]
    layout: GraphLayoutKey
    selectedId?: string | null
    matches?: string[]
  }>(),
  { selectedId: null, matches: () => [] },
)

const emit = defineEmits<{
  select: [id: string | null]
  ready: []
}>()

const containerRef = ref<HTMLDivElement | null>(null)
const failed = ref(false)
let graph: Graph | null = null
let initToken = 0
let rendering = false

const { isLight } = useTheme()

function palette() {
  return isLight.value
    ? {
        text: '#2b2418',
        muted: '#7d6d55',
        nodeStroke: '#fbf6ea',
        accent: '#a8551f',
        edge: 'rgba(94, 74, 42, 0.32)',
        edgeActive: '#a8551f',
        labelBg: '#fbf6ea',
        kinds: { concept: '#b17a26', book: '#2f7f74', master: '#b14632', article: '#4c68a6' },
      }
    : {
        text: '#f7efe1',
        muted: '#9f9788',
        nodeStroke: '#14120f',
        accent: '#f3ce8b',
        edge: 'rgba(210, 186, 144, 0.28)',
        edgeActive: '#f3ce8b',
        labelBg: '#16181f',
        kinds: { concept: '#e0b064', book: '#63b8ab', master: '#e26042', article: '#829fe0' },
      }
}

function layoutConfig(key: GraphLayoutKey, count: number) {
  if (key === 'circular') return { type: 'circular', animation: false, radius: Math.max(220, Math.min(360, count * 9)) }
  if (key === 'concentric') return { type: 'concentric', animation: false, nodeSize: 44, minNodeSpacing: 14 }
  if (key === 'grid') return { type: 'grid', animation: false, rows: Math.ceil(Math.sqrt(count)), cols: Math.ceil(Math.sqrt(count)) }
  return {
    type: 'd3-force',
    animation: false,
    linkDistance: 176,
    nodeStrength: -500,
    centerStrength: 0.05,
    collideStrength: 0.95,
    preventOverlap: true,
    edgeStrength: 0.3,
    iterations: 520,
  }
}

function displayLabel(node: KnowledgeGraphNode) {
  if (node.kind === 'article') return node.label.length > 12 ? `${node.label.slice(0, 12)}…` : node.label
  return node.label.length > 10 ? `${node.label.slice(0, 10)}…` : node.label
}

function shapeOf(kind: unknown) {
  if (kind === 'book') return 'hexagon'
  if (kind === 'master') return 'star'
  if (kind === 'article') return 'diamond'
  return 'circle'
}

function buildData(): GraphData {
  const p = palette()
  const nodes = props.nodes.map((node) => ({
    id: node.id,
    data: node as unknown as Record<string, unknown>,
    style: {
      size: node.kind === 'master' ? 46 : node.kind === 'article' ? 30 : node.kind === 'book' ? 34 : 34,
      fill: p.kinds[node.kind],
      stroke: p.nodeStroke,
      lineWidth: 2,
      labelText: displayLabel(node),
      labelFill: p.text,
      labelFontSize: node.kind === 'master' ? 14.5 : 12.5,
      labelFontWeight: node.kind === 'master' ? 700 : 600,
      labelPlacement: 'bottom',
      labelOffsetY: 6,
      cursor: 'pointer',
      shadowColor: p.kinds[node.kind],
      shadowBlur: 10,
    },
  }))
  const edges = props.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    data: edge as unknown as Record<string, unknown>,
    style: {
      stroke: p.edge,
      lineWidth: 1.1,
      opacity: 0.55,
      lineDash: edge.kind === 'related' ? [4, 4] : undefined,
      labelText: edge.label,
      labelFill: p.muted,
      labelFontSize: 10,
      labelBackground: true,
      labelBackgroundFill: p.labelBg,
      labelBackgroundRadius: 4,
      labelPadding: [2, 4],
      labelOpacity: 0,
    },
  }))
  return { nodes, edges } as unknown as GraphData
}

function nodeStyle() {
  const p = palette()
  return {
    type: (datum: { data?: unknown }) => shapeOf((datum.data as { kind?: string } | undefined)?.kind),
    style: {},
    state: {
      selected: { lineWidth: 5, stroke: p.accent, shadowBlur: 26, shadowColor: p.accent, opacity: 1, labelOpacity: 1 },
      neighbor: { lineWidth: 3, stroke: p.accent, opacity: 1, labelOpacity: 1 },
      faded: { opacity: 0.16, labelOpacity: 0.25 },
      match: { lineWidth: 4, stroke: p.accent, shadowBlur: 22, shadowColor: p.accent },
    },
  }
}

function edgeStyle() {
  const p = palette()
  return {
    type: 'line',
    style: {},
    state: {
      selected: { stroke: p.edgeActive, lineWidth: 2.2, opacity: 0.95, labelOpacity: 1 },
      faded: { opacity: 0.07, labelOpacity: 0 },
    },
  }
}

async function applyStates() {
  if (!graph || graph.destroyed || rendering) return
  const selected = props.selectedId
  const matchSet = new Set(props.matches)
  const states: Record<string, string[]> = {}
  if (!selected) {
    for (const node of props.nodes) states[node.id] = matchSet.has(node.id) ? ['match'] : []
    for (const edge of props.edges) states[edge.id] = []
  } else {
    const neighbors = new Set<string>()
    for (const edge of props.edges) {
      if (edge.source === selected) neighbors.add(edge.target)
      else if (edge.target === selected) neighbors.add(edge.source)
    }
    for (const node of props.nodes) {
      const next: string[] = []
      if (node.id === selected) next.push('selected')
      else if (neighbors.has(node.id)) next.push('neighbor')
      else next.push('faded')
      if (matchSet.has(node.id)) next.push('match')
      states[node.id] = next
    }
    for (const edge of props.edges) {
      const active = edge.source === selected || edge.target === selected
      states[edge.id] = active ? ['selected'] : ['faded']
    }
  }
  try {
    await graph.setElementState(states, true)
  } catch {
    // 画布重绘期间忽略瞬时状态错误
  }
}

/** G6 会给每个 canvas 写 tabindex="1"；画布是视觉层，键盘操作走页面搜索与节点索引，统一降为 -1 并隐藏于读屏 */
function normalizeCanvasAccessibility() {
  const root = containerRef.value
  if (!root) return
  root.querySelectorAll('canvas').forEach((canvas) => {
    canvas.setAttribute('tabindex', '-1')
    canvas.setAttribute('aria-hidden', 'true')
  })
}

async function initGraph() {
  if (!containerRef.value) return
  const token = ++initToken
  failed.value = false
  try {
    const { Graph: G6Graph } = await import('@antv/g6')
    if (token !== initToken || !containerRef.value) return
    graph?.destroy()
    const p = palette()
    const instance = new G6Graph({
      container: containerRef.value,
      data: buildData(),
      autoFit: 'view',
      padding: 36,
      animation: { duration: 320 },
      layout: layoutConfig(props.layout, props.nodes.length),
      node: nodeStyle(),
      edge: edgeStyle(),
      behaviors: [
        'drag-canvas',
        { type: 'zoom-canvas', sensitivity: 0.7 },
        { type: 'drag-element', shadow: false },
      ],
      plugins: [
        {
          type: 'tooltip',
          trigger: 'hover',
          enable: (event: { targetType?: string }) => event.targetType === 'node',
          getContent: async (event: { target?: { id?: string } }) => {
            const node = props.nodes.find((item) => item.id === event.target?.id)
            if (!node) return ''
            return `<div class="kg-tooltip"><strong>${node.label}</strong><span>${node.sublabel}</span><em>${node.kind === 'concept' ? '词条' : node.kind === 'book' ? '典籍' : node.kind === 'master' ? '六师' : '文章'}</em></div>`
          },
          enableSeries: false,
        },
      ],
    })
    graph = instance
    instance.on('node:click', (event) => {
      const id = (event as unknown as { target?: { id?: string } }).target?.id
      if (typeof id === 'string') emit('select', id)
    })
    instance.on('canvas:click', () => emit('select', null))
    instance.on('afterlayout', () => {
      if (token !== initToken || graph !== instance) return
      window.setTimeout(() => {
        if (token === initToken && graph === instance && !instance.destroyed && !rendering) {
          void instance.fitView({ when: 'always', direction: 'both' }, false)
        }
      }, 60)
    })
    rendering = true
    await instance.render()
    normalizeCanvasAccessibility()
    if (token !== initToken) return
    rendering = false
    try {
      await instance.fitView({ when: 'always', direction: 'both' }, false)
    } catch {
      // 自动适配失败时保留默认视口
    }
    await applyStates()
    window.setTimeout(() => {
      if (token === initToken && graph && !graph.destroyed) fitView(false)
    }, 700)
    emit('ready')
  } catch (error) {
    console.warn('[knowledge-graph] 初始化失败', error)
    rendering = false
    failed.value = true
  }
}

function focusNode(id: string | null) {
  if (!graph || graph.destroyed || !id) return
  void graph.focusElement(id, true)
}

function fitView(animated = true) {
  if (rendering) return
  if (graph && !graph.destroyed) {
    void graph.fitView({ when: 'always', direction: 'both' }, animated)
  }
}

function zoomBy(ratio: number) {
  if (graph && !graph.destroyed) void graph.zoomBy(ratio, true)
}

function exportImage() {
  // G6 异步导出，交由外层提示；这里仅暴露画布序列化能力，保持 API 紧凑
  return graph && !graph.destroyed ? true : false
}

watch(
  () => [props.nodes, props.edges] as const,
  () => {
    void initGraph()
  },
  { deep: false },
)

watch(
  () => props.layout,
  () => {
    void initGraph()
  },
)

watch(
  () => props.selectedId,
  async () => {
    await applyStates()
  },
)

watch(
  () => props.matches,
  () => {
    void applyStates()
  },
)

watch(isLight, () => {
  void initGraph()
})

watch(
  containerRef,
  (el) => {
    if (el && !graph && !failed.value) void initGraph()
  },
  { immediate: true, flush: 'post' },
)

onMounted(async () => {
  await nextTick()
  if (!graph) void initGraph()
})

onBeforeUnmount(() => {
  initToken += 1
  graph?.destroy()
  graph = null
})

defineExpose({ focusNode, fitView, zoomBy, exportImage })
</script>

<template>
  <div class="kg-canvas-wrap">
    <div
      ref="containerRef"
      class="kg-canvas"
      role="img"
      aria-label="知识图谱画布：节点与关系网络；可用左侧搜索、类型筛选与节点索引浏览具体条目"
    />
    <div v-if="failed" class="kg-fallback">
      <p>图谱画布未能加载，可刷新重试，或直接在右侧列表与知识库页阅读词条。</p>
    </div>
  </div>
</template>

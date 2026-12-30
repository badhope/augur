<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDialogFocusTrap } from '~/composables/useDialogFocusTrap'
import { onKeyStroke } from '@vueuse/core'
import { AnimatePresence, Motion } from 'motion-v'
import { Check, Columns2, Copy, Square, X } from 'lucide-vue-next'
import { copyText } from '~/utils/browser'
import { formatConsultModelStats } from '~/utils/aiConsultExtras'
import { renderArticleMarkdownCached } from '~/utils/markdown'
import {
  applyConsultCompareEvent,
  buildConsultCompareRequest,
  createConsultCompareSide,
  parseCompareHttpError,
  parseConsultSseDataLine,
  type ConsultCompareSideState,
} from '~/utils/aiConsultCompare'

/**
 * K2（吸收自自有项目 Badseed Compare 的双模型并排对话思路，按 Augur 会诊接口重写）：
 * 同一问题并发请求两个模型，并排显示流式回答、实际模型、耗时与字数；
 * 对照结果只存在当前弹窗内，不覆盖当前会诊、不写 ai_consults、不进入只读快照。
 */
const props = defineProps<{
  open: boolean
  question: string
  baseBody: Record<string, unknown>
  models: string[]
  modelStates?: Array<{
    model: string
    status: 'ready' | 'cooldown' | 'unknown'
    stats?: { attempts: number; avgDurationMs: number; successRate: number } | null
  }>
  defaultModel?: string | null
}>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
const toast = useAppToast()
const cardRef = ref<HTMLElement | null>(null)
function setCard(el: unknown) {
  const node = (el as { $el?: HTMLElement } | null)?.$el ?? (el as HTMLElement | null)
  cardRef.value = node ?? null
}
useDialogFocusTrap(cardRef, () => props.open)

const modelA = ref('')
const modelB = ref('')
const left = ref<ConsultCompareSideState>(createConsultCompareSide())
const right = ref<ConsultCompareSideState>(createConsultCompareSide())
const copiedSide = ref<'a' | 'b' | ''>('')
const controllers: Partial<Record<'a' | 'b', AbortController>> = {}
let compareNonce = 0

const running = computed(() => left.value.status === 'running' || right.value.status === 'running')

function stateOf(side: 'a' | 'b') {
  return side === 'a' ? left : right
}

function initialize() {
  const models = props.models.filter(Boolean)
  const preferred = props.defaultModel && models.includes(props.defaultModel) ? props.defaultModel : models[0] || ''
  modelA.value = preferred
  modelB.value = models.find((item) => item !== preferred) || preferred
  left.value = createConsultCompareSide()
  right.value = createConsultCompareSide()
  copiedSide.value = ''
}

watch(
  () => props.open,
  (open) => {
    if (open) initialize()
  },
  { immediate: true },
)

function modelState(model: string) {
  return props.modelStates?.find((item) => item.model === model) ?? null
}

function modelLabel(model: string): string {
  const short = model.split('/').pop() || model
  const stats = formatConsultModelStats(modelState(model))
  return stats ? `${short}（${stats}）` : short
}

function statusLabel(state: ConsultCompareSideState): string {
  if (state.status === 'running') return '对照中…'
  if (state.status === 'done') return '已完成'
  if (state.status === 'stopped') return '已停止'
  if (state.status === 'error') return '未完成'
  return '待开始'
}

async function runSide(side: 'a' | 'b', model: string) {
  const target = stateOf(side)
  controllers[side]?.abort()
  const controller = new AbortController()
  controllers[side] = controller
  let state: ConsultCompareSideState = { ...createConsultCompareSide(), status: 'running' }
  target.value = state
  try {
    const res = await fetch('/api/consult/ui', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify(buildConsultCompareRequest(props.baseBody, model, side, ++compareNonce)),
      signal: controller.signal,
    })
    if (!res.ok || !res.body) {
      const raw = await res.text().catch(() => '')
      throw new Error(parseCompareHttpError(raw, res.status))
    }
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    const consume = (line: string) => {
      const event = parseConsultSseDataLine(line)
      if (!event) return
      state = applyConsultCompareEvent(state, event)
      target.value = state
    }
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let newline = buffer.indexOf('\n')
      while (newline >= 0) {
        consume(buffer.slice(0, newline))
        buffer = buffer.slice(newline + 1)
        newline = buffer.indexOf('\n')
      }
    }
    buffer += decoder.decode()
    if (buffer.trim()) consume(buffer)
    if (controller.signal.aborted) {
      target.value = { ...state, status: 'stopped' }
    } else if (state.error) {
      target.value = { ...state, status: 'error' }
    } else if (!state.text.trim()) {
      target.value = { ...state, status: 'error', error: '未收到会诊内容，请稍后重试。' }
    } else {
      target.value = { ...state, status: 'done' }
    }
  } catch (error) {
    if (controller.signal.aborted || (error as Error)?.name === 'AbortError') {
      target.value = { ...state, status: 'stopped' }
    } else {
      target.value = { ...state, status: 'error', error: parseCompareHttpError((error as Error)?.message || '网络异常', 0) }
    }
  } finally {
    if (controllers[side] === controller) delete controllers[side]
  }
}

function runCompare() {
  if (!props.question.trim() || !modelA.value || !modelB.value) return
  controllers.a?.abort()
  controllers.b?.abort()
  copiedSide.value = ''
  void Promise.allSettled([runSide('a', modelA.value), runSide('b', modelB.value)])
}

function stopCompare() {
  controllers.a?.abort()
  controllers.b?.abort()
}

function close() {
  stopCompare()
  emit('update:open', false)
}

async function copySide(side: 'a' | 'b') {
  const state = stateOf(side).value
  if (!state.text.trim()) return
  if (!(await copyText(state.text))) {
    toast.error('复制失败，请手动选择文本复制')
    return
  }
  copiedSide.value = side
  toast.success('已复制这一侧的回答')
  window.setTimeout(() => {
    if (copiedSide.value === side) copiedSide.value = ''
  }, 1600)
}

onKeyStroke('Escape', () => {
  if (props.open) close()
})
</script>

<template>
  <Teleport to="body">
    <AnimatePresence>
      <Motion
        v-if="open"
        class="poster-modal ai-compare-modal"
        role="dialog"
        aria-modal="true"
        aria-label="双模型对照会诊"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        :transition="{ duration: 0.18 }"
        @click.self="close"
      >
        <Motion
          class="poster-modal-card ai-compare-card"
          :ref="setCard"
          :initial="{ opacity: 0, y: 20, scale: 0.955 }"
          :animate="{ opacity: 1, y: 0, scale: 1 }"
          :exit="{ opacity: 0, y: 12, scale: 0.97 }"
          :transition="{ type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }"
        >
          <header class="poster-modal-head">
            <div>
              <strong><Columns2 :size="16" aria-hidden="true" /> 双模型对照会诊</strong>
              <span>同一问题并发请求两个模型，并排看差异；对照结果不覆盖当前会诊，也不进入公开快照。</span>
            </div>
            <button type="button" class="poster-close" data-focus-skip aria-label="关闭模型对照" @click="close"><X :size="16" /></button>
          </header>
          <div class="poster-modal-body ai-compare-body">
            <p v-if="question" class="ai-compare-question"><span>对照问题</span>{{ question }}</p>
            <div class="ai-compare-toolbar">
              <label class="ai-compare-picker">
                <span>模型 A</span>
                <select v-model="modelA" :disabled="running" aria-label="模型 A">
                  <option v-for="model in models" :key="`a-${model}`" :value="model">{{ modelLabel(model) }}</option>
                </select>
              </label>
              <span class="ai-compare-vs" aria-hidden="true">VS</span>
              <label class="ai-compare-picker">
                <span>模型 B</span>
                <select v-model="modelB" :disabled="running" aria-label="模型 B">
                  <option v-for="model in models" :key="`b-${model}`" :value="model">{{ modelLabel(model) }}</option>
                </select>
              </label>
              <div class="ai-compare-actions">
                <button type="button" class="btn btn-jade btn-sm" :disabled="running || !modelA || !modelB || !question.trim()" @click="runCompare">
                  <Columns2 :size="13" aria-hidden="true" /> {{ running ? '对照中…' : '开始对照' }}
                </button>
                <button v-if="running" type="button" class="btn btn-outline btn-sm" @click="stopCompare">
                  <Square :size="12" aria-hidden="true" /> 停止
                </button>
              </div>
            </div>
            <p v-if="modelA === modelB" class="ai-compare-note">两侧选择了同一个模型；可换一个模型再看差异。</p>
            <div class="ai-compare-grid">
              <section v-for="side in (['a', 'b'] as const)" :key="side" class="ai-compare-side" :data-side="side">
                <header class="ai-compare-side-head">
                  <div>
                    <span class="ai-compare-side-label">模型 {{ side.toUpperCase() }}</span>
                    <strong>{{ stateOf(side).value.model || (side === 'a' ? modelA : modelB) }}</strong>
                  </div>
                  <span class="ai-compare-status" :class="`is-${stateOf(side).value.status}`">{{ statusLabel(stateOf(side).value) }}</span>
                </header>
                <div class="ai-compare-meta">
                  <span v-if="stateOf(side).value.durationMs != null">耗时 {{ (stateOf(side).value.durationMs! / 1000).toFixed(1) }}s</span>
                  <span>{{ stateOf(side).value.text.length }} 字</span>
                  <span v-if="stateOf(side).value.mode">通道 {{ stateOf(side).value.mode }}</span>
                  <span v-if="stateOf(side).value.promptVersion">Prompt {{ stateOf(side).value.promptVersion }}</span>
                  <span v-if="stateOf(side).value.tools.length">工具 {{ stateOf(side).value.tools.length }} 次</span>
                </div>
                <div class="ai-compare-content">
                  <div v-if="stateOf(side).value.error" class="ai-compare-error">{{ stateOf(side).value.error }}</div>
                  <div v-if="stateOf(side).value.text" class="ai-compare-markdown" v-html="renderArticleMarkdownCached(stateOf(side).value.text)" />
                  <p v-if="stateOf(side).value.status === 'idle'" class="ai-compare-empty">选择模型后点「开始对照」，两侧会同时开始生成。</p>
                  <p v-else-if="stateOf(side).value.status === 'running' && !stateOf(side).value.text" class="ai-compare-empty">正在读取盘面与古籍，等待首个字…</p>
                  <p v-else-if="stateOf(side).value.status === 'stopped' && !stateOf(side).value.text" class="ai-compare-empty">已停止。</p>
                </div>
                <footer class="ai-compare-side-foot">
                  <span>仅用于并排对照，不改变当前会诊版本</span>
                  <button type="button" class="ai-compare-copy" :disabled="!stateOf(side).value.text" @click="copySide(side)">
                    <Check v-if="copiedSide === side" :size="12" aria-hidden="true" />
                    <Copy v-else :size="12" aria-hidden="true" />
                    {{ copiedSide === side ? '已复制' : '复制这份' }}
                  </button>
                </footer>
              </section>
            </div>
          </div>
        </Motion>
      </Motion>
    </AnimatePresence>
  </Teleport>
</template>

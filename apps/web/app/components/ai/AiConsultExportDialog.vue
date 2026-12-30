<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDialogFocusTrap } from '~/composables/useDialogFocusTrap'
import { onKeyStroke } from '@vueuse/core'
import { AnimatePresence, Motion } from 'motion-v'
import { Check, Copy, Download, FileJson, FileText, X } from 'lucide-vue-next'
import { copyText, downloadBlob } from '~/utils/browser'
import { aiConsultExportFilename, buildAiConsultExportHtml } from '~/utils/aiConsultExport'

const props = defineProps<{
  open: boolean
  includeDetails: boolean
  includeAllVersions?: boolean
  markdown: string
  json: string
}>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  'update:includeDetails': [value: boolean]
  'update:includeAllVersions': [value: boolean]
}>()
const toast = useAppToast()
const cardRef = ref<HTMLElement | null>(null)
function setCard(el: unknown) {
  const node = (el as { $el?: HTMLElement } | null)?.$el ?? (el as HTMLElement | null)
  cardRef.value = node ?? null
}
useDialogFocusTrap(cardRef, () => props.open)

const copied = ref(false)
const saved = ref<'md' | 'json' | 'html' | ''>('')
const htmlContent = computed(() => buildAiConsultExportHtml(props.markdown, 'Augur AI 会诊记录'))
const preview = computed(() => {
  const text = props.markdown
  return text.length > 1500 ? `${text.slice(0, 1500)}…` : text
})

function close() {
  emit('update:open', false)
}

function toggleDetails(event: Event) {
  emit('update:includeDetails', (event.target as HTMLInputElement).checked)
}

function toggleAllVersions(event: Event) {
  emit('update:includeAllVersions', (event.target as HTMLInputElement).checked)
}

function download(format: 'md' | 'json' | 'html') {
  const content = format === 'md' ? props.markdown : format === 'json' ? props.json : htmlContent.value
  const mime = format === 'md' ? 'text/markdown;charset=utf-8' : format === 'json' ? 'application/json;charset=utf-8' : 'text/html;charset=utf-8'
  const blob = new Blob([content], { type: mime })
  downloadBlob(blob, aiConsultExportFilename(format))
  saved.value = format
  toast.success(format === 'md' ? '已下载 Markdown 会诊记录' : format === 'json' ? '已下载 JSON 会诊记录' : '已下载可打印 HTML（可在浏览器打印或另存 PDF）')
  window.setTimeout(() => {
    if (saved.value === format) saved.value = ''
  }, 1800)
}

async function copyMarkdown() {
  if (!(await copyText(props.markdown))) {
    toast.error('复制失败，请改用下载')
    return
  }
  copied.value = true
  toast.success('已复制 Markdown 会诊记录')
  window.setTimeout(() => {
    copied.value = false
  }, 1800)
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
        class="poster-modal ai-export-modal"
        role="dialog"
        aria-modal="true"
        aria-label="导出 AI 会诊记录"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        :transition="{ duration: 0.18 }"
        @click.self="close"
      >
        <Motion
          class="poster-modal-card ai-export-card"
          :ref="setCard"
          :initial="{ opacity: 0, y: 20, scale: 0.955 }"
          :animate="{ opacity: 1, y: 0, scale: 1 }"
          :exit="{ opacity: 0, y: 12, scale: 0.97 }"
          :transition="{ type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }"
        >
          <header class="poster-modal-head">
            <div>
              <strong>导出 AI 会诊记录</strong>
              <span>原问题、全部追问与回复、反馈都可导出；默认不随公开只读分享外泄</span>
            </div>
            <button type="button" class="poster-close" data-focus-skip aria-label="关闭导出" @click="close"><X :size="16" /></button>
          </header>
          <div class="poster-modal-body ai-export-body">
            <label class="ai-export-option">
              <input type="checkbox" :checked="includeDetails" @change="toggleDetails" />
              <span>
                包含工具调用参数、复核结果与证据上下文
                <small>原始隐藏推理不会进入导出；关闭此项只导出问答正文与反馈</small>
              </span>
            </label>
            <label class="ai-export-option">
              <input type="checkbox" :checked="Boolean(includeAllVersions)" @change="toggleAllVersions" />
              <span>
                导出全部历史版本
                <small>把同一追问下未选中的旧回答版本也写入 Markdown / JSON / HTML；不改变当前选中的回答</small>
              </span>
            </label>
            <div class="ai-export-stats">
              <span><FileText :size="13" aria-hidden="true" /> Markdown {{ markdown.length.toLocaleString() }} 字</span>
              <span><FileJson :size="13" aria-hidden="true" /> JSON {{ json.length.toLocaleString() }} 字</span>
              <span><FileText :size="13" aria-hidden="true" /> HTML {{ htmlContent.length.toLocaleString() }} 字</span>
            </div>
            <pre class="ai-export-preview" aria-label="Markdown 导出预览">{{ preview }}</pre>
          </div>
          <footer class="poster-modal-foot">
            <span class="form-hint">JSON 含结构化消息与反馈，便于归档；Markdown 适合继续编辑；HTML 可直接打印或另存 PDF，无脚本。</span>
            <div class="poster-modal-actions ai-export-actions">
              <button type="button" class="btn btn-primary btn-sm" @click="download('md')">
                <Check v-if="saved === 'md'" :size="13" aria-hidden="true" /><Download v-else :size="13" aria-hidden="true" />
                {{ saved === 'md' ? '已下载' : '下载 Markdown' }}
              </button>
              <button type="button" class="btn btn-outline btn-sm" @click="download('json')">
                <Check v-if="saved === 'json'" :size="13" aria-hidden="true" /><Download v-else :size="13" aria-hidden="true" />
                {{ saved === 'json' ? '已下载' : '下载 JSON' }}
              </button>
              <button type="button" class="btn btn-outline btn-sm" @click="download('html')">
                <Check v-if="saved === 'html'" :size="13" aria-hidden="true" /><Download v-else :size="13" aria-hidden="true" />
                {{ saved === 'html' ? '已下载' : '下载 HTML' }}
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="copyMarkdown">
                <Check v-if="copied" :size="13" aria-hidden="true" /><Copy v-else :size="13" aria-hidden="true" />
                {{ copied ? '已复制' : '复制 Markdown' }}
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="close">关闭</button>
            </div>
          </footer>
        </Motion>
      </Motion>
    </AnimatePresence>
  </Teleport>
</template>

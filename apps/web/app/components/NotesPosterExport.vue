<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core'
import { AnimatePresence, Motion } from 'motion-v'
import type { NotesBookGroup } from '~/utils/libraryNotes'
import {
  NOTES_POSTER_MAX_LINES,
  buildNotesPosterModel,
  notesPosterFilename,
  type NotesPosterModel,
} from '~/utils/notesExport'
import { capturePosterElement, type RenderedPoster } from '~/utils/posterCapture'

const props = defineProps<{
  groups: NotesBookGroup[]
}>()

const busy = ref(false)
const error = ref('')
const captureModel = ref<NotesPosterModel | null>(null)
const captureEl = ref<HTMLElement | null>(null)
const poster = ref<(RenderedPoster & { url: string; filename: string; summary: string }) | null>(null)
const downloaded = ref(false)

const hasNotes = computed(() => props.groups.some((group) => group.items.length > 0))

function releaseUrl() {
  if (poster.value?.url) URL.revokeObjectURL(poster.value.url)
}

async function generatePoster() {
  if (!hasNotes.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const now = new Date()
    const model = buildNotesPosterModel(props.groups, {
      origin: window.location.origin,
      exportedAt: now,
    })
    captureModel.value = model
    await nextTick()
    if (!captureEl.value) throw new Error('长图模板未就绪，请稍后再试')
    const rendered = await capturePosterElement(captureEl.value)
    releaseUrl()
    poster.value = {
      ...rendered,
      url: URL.createObjectURL(rendered.blob),
      filename: notesPosterFilename(now),
      summary: `摘录 ${model.shown} / ${model.total} 条 · 每段最多 ${NOTES_POSTER_MAX_LINES} 行 · ${rendered.width} × ${rendered.height} px`,
    }
    downloaded.value = false
  } catch (err) {
    error.value = err instanceof Error ? err.message : '生成长图失败，请稍后再试'
  } finally {
    captureModel.value = null
    busy.value = false
  }
}

function closePoster() {
  releaseUrl()
  poster.value = null
  downloaded.value = false
}

onKeyStroke('Escape', () => {
  if (poster.value) closePoster()
})
onBeforeUnmount(releaseUrl)
</script>

<template>
  <button
    type="button"
    class="btn btn-outline btn-sm"
    :disabled="busy || !hasNotes"
    title="按当前筛选与排序生成摘录长图（最多 12 条，每段最多 4 行）"
    @click="generatePoster"
  >
    {{ busy ? '正在生成长图…' : '生成笔记长图' }}
  </button>
  <span v-if="error" class="status-message error no-print poster-export-error" role="alert">{{ error }}</span>

  <div v-if="captureModel" class="poster-capture-host" aria-hidden="true">
    <div ref="captureEl">
      <NotesPosterDocument :model="captureModel" />
    </div>
  </div>

  <Teleport to="body">
    <AnimatePresence>
      <Motion
        v-if="poster"
        class="poster-modal"
        role="dialog"
        aria-modal="true"
        aria-label="笔记摘录长图预览"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        :transition="{ duration: 0.18 }"
        @click.self="closePoster"
      >
        <Motion
          class="poster-modal-card"
          :initial="{ opacity: 0, y: 20, scale: 0.955 }"
          :animate="{ opacity: 1, y: 0, scale: 1 }"
          :exit="{ opacity: 0, y: 12, scale: 0.97 }"
          :transition="{ type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }"
        >
        <header class="poster-modal-head">
          <div>
            <strong>笔记摘录长图已生成</strong>
            <span>{{ poster.summary }}</span>
          </div>
          <button type="button" class="poster-close" aria-label="关闭预览" @click="closePoster">✕</button>
        </header>
        <div class="poster-modal-body">
          <a :href="poster.url" target="_blank" rel="noopener" class="poster-preview-link" title="在新窗口查看原图">
            <img :src="poster.url" alt="我的笔记 · 摘录长图" class="poster-preview-img" />
          </a>
        </div>
        <footer class="poster-modal-foot">
          <span class="form-hint">
            长图按当前筛选与排序摘录，最多 12 条、每段最多 {{ NOTES_POSTER_MAX_LINES }} 行；完整原文与批注请用「导出 Markdown」保存。
          </span>
          <div class="poster-modal-actions">
            <a :href="poster.url" :download="poster.filename" class="btn btn-primary btn-sm" @click="downloaded = true">
              {{ downloaded ? '已保存 · 再存一次' : '保存 PNG 长图' }}
            </a>
            <button type="button" class="btn btn-outline btn-sm" @click="closePoster">关闭</button>
          </div>
        </footer>
        </Motion>
      </Motion>
    </AnimatePresence>
  </Teleport>
</template>
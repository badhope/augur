<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core'
import { AnimatePresence, Motion } from 'motion-v'
import {
  buildReportPosterModel,
  type PosterReadingInput,
  type ReportPosterModel,
} from '~/utils/reportPoster'
import { capturePosterElement, type RenderedPoster } from '~/utils/posterCapture'

const props = defineProps<{
  reading: PosterReadingInput | null
  filename?: string
}>()

const busy = ref(false)
const error = ref('')
const captureModel = ref<ReportPosterModel | null>(null)
const captureEl = ref<HTMLElement | null>(null)
const poster = ref<(RenderedPoster & { url: string; filename: string }) | null>(null)
const downloaded = ref(false)

function releaseUrl() {
  if (poster.value?.url) URL.revokeObjectURL(poster.value.url)
}

async function generatePoster() {
  if (!props.reading || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const model = buildReportPosterModel(props.reading)
    captureModel.value = model
    await nextTick()
    if (!captureEl.value) throw new Error('长图模板未就绪，请稍后再试')
    const rendered = await capturePosterElement(captureEl.value)
    releaseUrl()
    const safeId = (props.filename ?? 'report').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 48)
    poster.value = {
      ...rendered,
      url: URL.createObjectURL(rendered.blob),
      filename: `augur-${safeId}-poster.png`,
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
  <button type="button" class="btn btn-outline btn-sm no-print" :disabled="busy || !reading" @click="generatePoster">
    {{ busy ? '正在生成长图…' : '生成分享长图' }}
  </button>
  <span v-if="error" class="status-message error no-print poster-export-error" role="alert">{{ error }}</span>

  <div v-if="captureModel" class="poster-capture-host" aria-hidden="true">
    <div ref="captureEl">
      <ReportPosterDocument :model="captureModel" />
    </div>
  </div>

  <Teleport to="body">
    <AnimatePresence>
      <Motion
        v-if="poster"
        class="poster-modal"
        role="dialog"
        aria-modal="true"
        aria-label="报告长图预览"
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
            <strong>报告长图已生成</strong>
            <span>已脱敏 · 不含出生日期与时刻 · {{ poster.width }} × {{ poster.height }} px</span>
          </div>
          <button type="button" class="poster-close" aria-label="关闭预览" @click="closePoster">✕</button>
        </header>
        <div class="poster-modal-body">
          <a :href="poster.url" target="_blank" rel="noopener" class="poster-preview-link" title="在新窗口查看原图">
            <img :src="poster.url" :alt="`${reading?.question ?? '问事'} · 报告长图`" class="poster-preview-img" />
          </a>
        </div>
        <footer class="poster-modal-foot">
          <span class="form-hint">点击预览可在新窗口看原图；长按或保存 PNG 后即可发送到社交平台，古籍引文可在站内典籍阅览室回查。</span>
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
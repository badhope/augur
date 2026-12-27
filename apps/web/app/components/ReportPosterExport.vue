<script setup lang="ts">
import {
  buildReportPosterModel,
  renderReportPoster,
  type PosterReadingInput,
  type RenderedPoster,
} from '~/utils/reportPoster'

const props = defineProps<{
  reading: PosterReadingInput | null
  filename?: string
}>()

const busy = ref(false)
const error = ref('')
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
    const rendered = await renderReportPoster(model)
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
    busy.value = false
  }
}

function closePoster() {
  releaseUrl()
  poster.value = null
  downloaded.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && poster.value) closePoster()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  releaseUrl()
})
</script>

<template>
  <button type="button" class="btn btn-outline btn-sm no-print" :disabled="busy || !reading" @click="generatePoster">
    {{ busy ? '正在生成长图…' : '生成分享长图' }}
  </button>
  <span v-if="error" class="status-message error no-print poster-export-error" role="alert">{{ error }}</span>

  <Teleport to="body">
    <div v-if="poster" class="poster-modal" role="dialog" aria-modal="true" aria-label="报告长图预览" @click.self="closePoster">
      <div class="poster-modal-card">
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
      </div>
    </div>
  </Teleport>
</template>

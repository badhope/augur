<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDialogFocusTrap } from '~/composables/useDialogFocusTrap'
import { onKeyStroke } from '@vueuse/core'
import { AnimatePresence, Motion } from 'motion-v'
import { Check, Clock, Copy, Link2, Share2, ShieldCheck, Trash2, X } from 'lucide-vue-next'
import { copyText } from '~/utils/browser'

/**
 * 只读会诊快照分享（复用自有项目 Badseed 会话分享的 TTL + 撤销 + 显式确认设计，
 * 按 Augur 的脱敏边界重写：默认不含出生日期、反馈、历史版本与账号信息）。
 */
interface ShareView {
  id: string
  path: string
  createdAt: string
  expiresAt: string | null
}

const props = defineProps<{ open: boolean; readingId: string; question?: string }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
const toast = useAppToast()
const cardRef = ref<HTMLElement | null>(null)
function setCard(el: unknown) {
  const node = (el as { $el?: HTMLElement } | null)?.$el ?? (el as HTMLElement | null)
  cardRef.value = node ?? null
}
useDialogFocusTrap(cardRef, () => props.open)

const loading = ref(false)
const busy = ref(false)
const error = ref('')
const share = ref<ShareView | null>(null)
const ttlHours = ref(168)
const includeEvidence = ref(false)
const confirmed = ref(false)
const confirmRevoke = ref(false)
const copied = ref(false)
const origin = ref('')
const copyTimer = ref<ReturnType<typeof setTimeout> | null>(null)
const revokeTimer = ref<ReturnType<typeof setTimeout> | null>(null)

const fullUrl = computed(() => (share.value ? `${origin.value}${share.value.path}` : ''))
const expiresText = computed(() => {
  const value = share.value?.expiresAt
  if (!value) return '永久有效（可随时撤销）'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '有效期未知'
  return `${date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })} 到期`
})

function humanError(cause: unknown, fallback: string): string {
  const raw = cause instanceof Error ? cause.message : String(cause ?? '')
  if (!raw) return fallback
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { data?: { message?: string }; message?: string }
      if (parsed.data?.message || parsed.message) return parsed.data?.message || parsed.message || fallback
    } catch {
      /* ignore */
    }
  }
  return raw.length > 160 ? `${raw.slice(0, 160)}…` : raw
}

function clearTimers() {
  if (copyTimer.value) clearTimeout(copyTimer.value)
  if (revokeTimer.value) clearTimeout(revokeTimer.value)
  copyTimer.value = null
  revokeTimer.value = null
}

function close() {
  emit('update:open', false)
}

async function loadShare() {
  if (!props.readingId) return
  loading.value = true
  error.value = ''
  try {
    const res = await $fetch<{ ok: boolean; data?: { share?: ShareView | null } }>(
      `/api/readings/${props.readingId}/ai-consult/share`,
    )
    share.value = res?.data?.share ?? null
  } catch (cause) {
    error.value = humanError(cause, '读取分享状态失败')
    share.value = null
  } finally {
    loading.value = false
  }
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    clearTimers()
    origin.value = typeof window !== 'undefined' ? window.location.origin : ''
    confirmed.value = false
    includeEvidence.value = false
    ttlHours.value = 168
    confirmRevoke.value = false
    copied.value = false
    error.value = ''
    void loadShare()
  },
  { immediate: true },
)

async function copyLink() {
  if (!fullUrl.value) return
  const ok = await copyText(fullUrl.value)
  copied.value = ok
  if (!ok) {
    toast.info('浏览器未允许自动复制，请手动选中链接复制')
    return
  }
  toast.success('只读快照链接已复制')
  if (copyTimer.value) clearTimeout(copyTimer.value)
  copyTimer.value = setTimeout(() => {
    copied.value = false
    copyTimer.value = null
  }, 1800)
}

async function createShare() {
  if (!confirmed.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const res = await $fetch<{ ok: boolean; data?: { share?: ShareView } }>(
      `/api/readings/${props.readingId}/ai-consult/share`,
      {
        method: 'POST',
        body: { ttlHours: ttlHours.value, includeEvidence: includeEvidence.value, confirm: true },
      },
    )
    share.value = res?.data?.share ?? null
    if (share.value) {
      await copyLink()
      toast.success('只读快照已生成')
    }
  } catch (cause) {
    error.value = humanError(cause, '生成只读快照失败，请稍后再试')
  } finally {
    busy.value = false
  }
}

async function revokeShare() {
  if (busy.value) return
  if (!confirmRevoke.value) {
    confirmRevoke.value = true
    if (revokeTimer.value) clearTimeout(revokeTimer.value)
    revokeTimer.value = setTimeout(() => {
      confirmRevoke.value = false
      revokeTimer.value = null
    }, 4000)
    return
  }
  busy.value = true
  error.value = ''
  try {
    await $fetch(`/api/readings/${props.readingId}/ai-consult/share`, { method: 'DELETE' })
    share.value = null
    confirmRevoke.value = false
    copied.value = false
    toast.success('已撤销只读快照，旧链接立即失效')
  } catch (cause) {
    error.value = humanError(cause, '撤销失败，请稍后再试')
  } finally {
    busy.value = false
  }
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
        class="poster-modal ai-share-modal"
        role="dialog"
        aria-modal="true"
        aria-label="分享只读会诊快照"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        :transition="{ duration: 0.18 }"
        @click.self="close"
      >
        <Motion
          class="poster-modal-card ai-share-card"
          :ref="setCard"
          :initial="{ opacity: 0, y: 20, scale: 0.955 }"
          :animate="{ opacity: 1, y: 0, scale: 1 }"
          :exit="{ opacity: 0, y: 12, scale: 0.97 }"
          :transition="{ type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }"
        >
          <header class="poster-modal-head">
            <div>
              <strong>分享只读会诊快照</strong>
              <span>显式确认后生成独立随机链接，可随时撤销；默认不含出生日期、反馈、历史版本与账号信息</span>
            </div>
            <button type="button" class="poster-close" data-focus-skip aria-label="关闭分享" @click="close"><X :size="16" /></button>
          </header>

          <div class="poster-modal-body ai-share-body">
            <p v-if="loading" class="ai-share-loading">正在读取分享状态…</p>

            <template v-else-if="share">
              <div class="ai-share-active">
                <span class="ai-share-active-kicker"><ShieldCheck :size="14" aria-hidden="true" /> 只读快照已生效</span>
                <p>任何拿到链接的人都可以只读查看当前选中的会诊问答；不会暴露账号、访客标识与原始出生日期。</p>
                <div class="ai-share-link-row">
                  <input class="input" readonly :value="fullUrl" aria-label="只读会诊快照链接" @focus="($event.target as HTMLInputElement).select()" />
                  <button type="button" class="btn btn-primary btn-sm" @click="copyLink">
                    <Check v-if="copied" :size="13" aria-hidden="true" /><Copy v-else :size="13" aria-hidden="true" />
                    {{ copied ? '已复制' : '复制链接' }}
                  </button>
                </div>
                <div class="ai-share-meta">
                  <span><Clock :size="12" aria-hidden="true" /> {{ expiresText }}</span>
                  <span>内容更新后需撤销并重新生成</span>
                </div>
              </div>
              <p v-if="error" class="ai-share-error" role="alert">{{ error }}</p>
              <div class="ai-share-actions">
                <button type="button" class="btn btn-outline btn-sm ai-share-revoke" :class="{ 'is-confirming': confirmRevoke }" :disabled="busy" @click="revokeShare">
                  <Trash2 :size="13" aria-hidden="true" />
                  {{ confirmRevoke ? '再点一次确认撤销' : '撤销分享' }}
                </button>
                <button type="button" class="btn btn-ghost btn-sm" @click="close">关闭</button>
              </div>
            </template>

            <template v-else>
              <div class="ai-share-explain">
                <p><Share2 :size="14" aria-hidden="true" /> 将生成一个公开只读页面（<code>/consult/s/随机令牌</code>），内容包含：</p>
                <ul>
                  <li>原问题、当前选中的全部追问与 AI 回答正文</li>
                  <li>每轮模型名/耗时与工具名称、状态（不含工具参数与原始结果）</li>
                  <li v-if="includeEvidence">附带盘面事实、古籍片段与上下文预算（不含原始出生日期、两师摘要与上下文）</li>
                </ul>
                <p class="ai-share-exclude">不包含：出生日期/时刻、账号与访客标识、反馈、历史版本、隐藏推理；快照页 noindex、不缓存、不进入站点地图。</p>
              </div>

              <div class="ai-share-options">
                <label class="ai-share-field">
                  <span>有效期</span>
                  <select v-model.number="ttlHours" class="input ai-share-select" :disabled="busy">
                    <option :value="24">24 小时</option>
                    <option :value="168">7 天</option>
                    <option :value="720">30 天</option>
                    <option :value="0">永久有效（可随时撤销）</option>
                  </select>
                </label>
                <label class="ai-share-check">
                  <input v-model="includeEvidence" type="checkbox" :disabled="busy" />
                  <span>附带盘面事实与古籍片段（默认关闭；仍不含原始出生日期与两师摘要）</span>
                </label>
                <label class="ai-share-check ai-share-confirm">
                  <input v-model="confirmed" type="checkbox" :disabled="busy" />
                  <span><strong>我确认公开这份会诊快照</strong>：任何获得链接的人都能只读查看，我可随时撤销。</span>
                </label>
              </div>

              <p v-if="error" class="ai-share-error" role="alert">{{ error }}</p>
              <div class="ai-share-actions">
                <button type="button" class="btn btn-primary btn-sm" :disabled="!confirmed || busy" @click="createShare">
                  <Link2 :size="13" aria-hidden="true" /> {{ busy ? '生成中…' : '生成只读快照并复制链接' }}
                </button>
                <button type="button" class="btn btn-ghost btn-sm" @click="close">取消</button>
              </div>
            </template>
          </div>

          <footer class="poster-modal-foot">
            <span class="form-hint">快照内容在服务端加密保存，公开页只返回脱敏后的只读结构；撤销后旧链接立即返回 404。</span>
          </footer>
        </Motion>
      </Motion>
    </AnimatePresence>
  </Teleport>
</template>

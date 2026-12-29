<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Mic, Square } from 'lucide-vue-next'

/**
 * 追问输入框语音录入（思路参考 nuxt-chat-vue DictateButton，使用浏览器原生 Web Speech API，
 * 零外部依赖；不支持的浏览器自动隐藏，不阻塞普通输入）。
 */
interface SpeechRecognitionAlternativeLike {
  transcript?: string
}
interface SpeechRecognitionResultLike {
  isFinal?: boolean
  length: number
  [index: number]: SpeechRecognitionAlternativeLike
}
interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}
interface SpeechRecognitionErrorEventLike {
  error?: string
}
interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike

const props = withDefaults(defineProps<{ disabled?: boolean }>(), { disabled: false })
const emit = defineEmits<{ transcript: [text: string] }>()
const toast = useAppToast()

const supported = ref(false)
const recording = ref(false)
let recognition: SpeechRecognitionLike | null = null
let finalText = ''
let failed = false

function getCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

function errorMessage(code?: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return '未获得麦克风权限，请在浏览器地址栏允许麦克风后重试'
    case 'no-speech':
      return '没有识别到语音，请靠近麦克风再试一次'
    case 'audio-capture':
      return '未找到可用的麦克风设备'
    case 'network':
      return '浏览器语音识别服务暂时不可用，请改用文字输入'
    case 'aborted':
      return ''
    default:
      return '语音输入失败，请稍后用文字输入'
  }
}

function start() {
  const Ctor = getCtor()
  if (!Ctor || props.disabled) return
  try {
    recognition?.abort()
    const instance = new Ctor()
    instance.lang = 'zh-CN'
    instance.continuous = false
    instance.interimResults = false
    instance.maxAlternatives = 1
    finalText = ''
    failed = false
    instance.onresult = (event) => {
      let text = ''
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]
        if (result?.isFinal && result[0]?.transcript) text += result[0].transcript
      }
      if (text) finalText = `${finalText}${text}`
    }
    instance.onerror = (event) => {
      failed = true
      const message = errorMessage(event?.error)
      if (message) toast.info(message)
    }
    instance.onend = () => {
      if (recognition === instance) recognition = null
      recording.value = false
      const text = finalText.trim()
      finalText = ''
      if (!failed && text) emit('transcript', text)
    }
    recognition = instance
    instance.start()
    recording.value = true
  } catch {
    recording.value = false
    toast.info('语音输入暂时无法启动，请改用文字输入')
  }
}

function stop() {
  try {
    recognition?.stop()
  } catch {
    recording.value = false
  }
}

function toggle() {
  if (props.disabled) return
  if (recording.value) stop()
  else start()
}

onMounted(() => {
  supported.value = Boolean(getCtor())
})

onBeforeUnmount(() => {
  try {
    recognition?.abort()
  } catch {
    /* ignore */
  }
  recognition = null
})
</script>

<template>
  <button
    v-if="supported"
    type="button"
    class="btn btn-ghost btn-sm ai-dictate-btn"
    :class="{ 'is-recording': recording }"
    :disabled="disabled"
    :aria-label="recording ? '停止语音输入' : '语音输入追问'"
    :title="recording ? '停止并写入识别结果' : '语音输入（浏览器中文识别）'"
    @click="toggle"
  >
    <Square v-if="recording" :size="13" aria-hidden="true" />
    <Mic v-else :size="14" aria-hidden="true" />
    {{ recording ? '停止' : '语音' }}
  </button>
</template>

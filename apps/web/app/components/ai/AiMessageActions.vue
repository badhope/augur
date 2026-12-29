<script setup lang="ts">
import { Check, Copy, RefreshCw, Square } from 'lucide-vue-next'

withDefaults(
  defineProps<{
    streaming?: boolean
    copied?: boolean
    canCopy?: boolean
    canRegenerate?: boolean
  }>(),
  { streaming: false, copied: false, canCopy: false, canRegenerate: true },
)
defineEmits<{ copy: []; stop: []; regenerate: [] }>()
</script>

<template>
  <div class="ai-message-actions no-print">
    <button v-if="streaming" type="button" class="ai-action-btn ai-action-stop" @click="$emit('stop')">
      <Square :size="13" aria-hidden="true" /> 停止生成
    </button>
    <button v-if="canCopy" type="button" class="ai-action-btn" :disabled="streaming" @click="$emit('copy')">
      <Check v-if="copied" :size="13" aria-hidden="true" />
      <Copy v-else :size="13" aria-hidden="true" />
      {{ copied ? '已复制' : '复制会诊意见' }}
    </button>
    <button v-if="canRegenerate" type="button" class="ai-action-btn" :disabled="streaming" @click="$emit('regenerate')">
      <RefreshCw :size="13" aria-hidden="true" /> 重新会诊
    </button>
  </div>
</template>

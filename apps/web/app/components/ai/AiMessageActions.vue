<script setup lang="ts">
import { Check, Copy, RefreshCw, Square, ThumbsDown, ThumbsUp, Volume2 } from 'lucide-vue-next'

withDefaults(
  defineProps<{
    streaming?: boolean
    copied?: boolean
    canCopy?: boolean
    canRegenerate?: boolean
    canFeedback?: boolean
    feedback?: 'up' | 'down' | null
    canSpeak?: boolean
    speaking?: boolean
    compact?: boolean
  }>(),
  {
    streaming: false,
    copied: false,
    canCopy: false,
    canRegenerate: true,
    canFeedback: false,
    feedback: null,
    canSpeak: false,
    speaking: false,
    compact: false,
  },
)
defineEmits<{ copy: []; stop: []; regenerate: []; vote: [value: 'up' | 'down']; speak: [] }>()
</script>

<template>
  <div class="ai-message-actions no-print" :class="{ 'is-compact': compact }">
    <button v-if="streaming" type="button" class="ai-action-btn ai-action-stop" @click="$emit('stop')">
      <Square :size="13" aria-hidden="true" /> 停止生成
    </button>
    <button v-if="canCopy" type="button" class="ai-action-btn" :disabled="streaming" @click="$emit('copy')">
      <Check v-if="copied" :size="13" aria-hidden="true" />
      <Copy v-else :size="13" aria-hidden="true" />
      {{ copied ? '已复制' : (compact ? '复制' : '复制会诊意见') }}
    </button>
    <button
      v-if="canSpeak"
      type="button"
      class="ai-action-btn ai-action-speak"
      :class="{ 'is-active': speaking }"
      :disabled="streaming"
      :aria-pressed="speaking"
      :title="speaking ? '停止朗读' : '朗读这条回答（浏览器中文语音）'"
      @click="$emit('speak')"
    >
      <Square v-if="speaking" :size="13" aria-hidden="true" />
      <Volume2 v-else :size="13" aria-hidden="true" />
      {{ speaking ? '停止朗读' : (compact ? '朗读' : '朗读回答') }}
    </button>
    <template v-if="canFeedback">
      <button
        type="button"
        class="ai-action-btn ai-action-vote ai-vote-up"
        :class="{ 'is-active': feedback === 'up' }"
        :disabled="streaming"
        :aria-pressed="feedback === 'up'"
        :title="feedback === 'up' ? '取消「有用」' : '这条回答有用'"
        @click="$emit('vote', 'up')"
      >
        <ThumbsUp :size="13" aria-hidden="true" /> {{ compact ? '有用' : (feedback === 'up' ? '已赞 · 有用' : '有用') }}
      </button>
      <button
        type="button"
        class="ai-action-btn ai-action-vote ai-vote-down"
        :class="{ 'is-active': feedback === 'down' }"
        :disabled="streaming"
        :aria-pressed="feedback === 'down'"
        :title="feedback === 'down' ? '取消「需要改进」' : '这条回答需要改进'"
        @click="$emit('vote', 'down')"
      >
        <ThumbsDown :size="13" aria-hidden="true" /> {{ compact ? '需改进' : (feedback === 'down' ? '已记 · 需改进' : '需要改进') }}
      </button>
    </template>
    <button v-if="canRegenerate" type="button" class="ai-action-btn" :disabled="streaming" @click="$emit('regenerate')">
      <RefreshCw :size="13" aria-hidden="true" /> 重新会诊
    </button>
  </div>
</template>

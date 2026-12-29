<script setup lang="ts">
import { MotionConfig } from 'motion-v'

const { refresh } = useCurrentUser()
onMounted(() => {
  refresh().catch(() => {})
})
</script>

<template>
  <MotionConfig reduced-motion="user">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </MotionConfig>
  <Toaster
    position="top-center"
    theme="dark"
    :rich-colors="true"
    :close-button="true"
    :duration="2800"
    :visible-toasts="3"
    :toast-options="{ class: 'augur-toast' }"
  />
</template>

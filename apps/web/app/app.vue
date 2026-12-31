<script setup lang="ts">
import { MotionConfig } from 'motion-v'

const { refresh } = useCurrentUser()
const { initTheme, isLight } = useTheme()
onMounted(() => {
  initTheme()
  refresh().catch(() => {})
})
</script>

<template>
  <MotionConfig reduced-motion="user">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </MotionConfig>
  <ClientOnly>
    <Toaster
      position="top-center"
      :theme="isLight ? 'light' : 'dark'"
      :rich-colors="true"
      :close-button="true"
      :duration="2800"
      :visible-toasts="3"
      :toast-options="{ class: 'augur-toast' }"
    />
  </ClientOnly>
</template>

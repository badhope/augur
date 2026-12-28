<script setup lang="ts">
const props = defineProps<{ content: string }>()
const html = computed(() => renderArticleMarkdown(props.content))
</script>

<template>
  <div class="article-body" v-html="html" />
</template>
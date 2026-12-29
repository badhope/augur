<script setup lang="ts">
import { ANNOTATION_COLOR_META } from '~/utils/libraryAnnotations'
import type { NotesPosterModel } from '~/utils/notesExport'

const props = defineProps<{
  model: NotesPosterModel
}>()

const colorLabel = (color: keyof typeof ANNOTATION_COLOR_META) => ANNOTATION_COLOR_META[color]?.label ?? '标记'
const dateOnly = (value: string) => value.slice(0, 10)
</script>

<template>
  <div class="poster-doc p-notes-doc">
    <div class="p-poster-stars" aria-hidden="true"></div>
    <div class="p-notes-orbit" aria-hidden="true"></div>
    <div class="p-content">
      <header class="p-doc-head">
        <div class="p-brand">
          <span class="p-seal">A</span>
          <span>
            <span class="p-brand-name">AUGUR</span>
            <span class="p-brand-sub">观星读书笔记</span>
          </span>
        </div>
        <span class="p-notes-date">导出于 {{ model.exportedAtText }}</span>
      </header>

      <h1 class="p-notes-title">我的笔记</h1>
      <p class="p-notes-sub">典籍阅览室跨书总览 · 摘录长图</p>

      <div class="p-notes-stats">
        <div class="p-notes-pills">
          <span class="p-stat-pill">共 {{ model.total }} 条划线与批注</span>
          <span class="p-stat-pill">{{ model.stats.books }} 部书</span>
          <span class="p-stat-pill">{{ model.stats.chapters }} 个章节</span>
        </div>
        <span class="p-notes-counts">有批注 {{ model.stats.noted }} · 仅划线 {{ model.stats.highlightOnly }}</span>
      </div>

      <section v-for="group in model.groups" :key="group.bookId" class="p-book-group">
        <header class="p-book-head">
          <h2 class="p-book-title">《{{ group.bookTitle }}》</h2>
          <span class="p-book-meta">{{ group.author }} · {{ group.cards.length }} 条</span>
        </header>

        <article
          v-for="card in group.cards"
          :key="card.id"
          class="p-note-card"
          :class="`p-note-${card.color}`"
        >
          <span class="p-note-bar" aria-hidden="true"></span>
          <header class="p-note-head">
            <h3 class="p-note-chapter">{{ card.chapterTitle }}</h3>
            <span class="p-note-pill">{{ colorLabel(card.color) }}</span>
          </header>
          <p class="p-note-quote">{{ card.quote }}</p>
          <p class="p-note-label">批注</p>
          <p class="p-note-text" :class="{ 'is-empty': !card.note }">{{ card.note || '（仅划线，未写批注）' }}</p>
          <p class="p-note-date">{{ dateOnly(card.updatedAt) }}</p>
        </article>
      </section>

      <footer class="p-notes-footer">
        <div>
          <p class="p-notes-origin">在线回看：{{ model.origin }}/library/notes</p>
          <p>
            摘录 {{ model.shown }} / {{ model.total }} 条 · 每段最多 4 行<template v-if="model.remaining > 0"> · 另有 {{ model.remaining }} 条未收录，完整内容请导出 Markdown</template>
          </p>
          <p>Augur · 观星台典籍阅览室 · {{ model.exportedDate }}</p>
        </div>
        <div class="p-notes-footer-right">
          <p>先算事实，再谈选择。</p>
          <p>AUGUR · 观象问事</p>
        </div>
      </footer>
    </div>
  </div>
</template>
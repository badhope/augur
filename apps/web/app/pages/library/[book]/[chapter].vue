<script setup lang="ts">
import {
  ANNOTATION_COLORS,
  ANNOTATION_COLOR_META,
  buildReaderSegments,
  chapterCanonicalText,
  chapterParagraphStarts,
  normalizeAnnotationColor,
  normalizeChapterParagraphs,
  rangesOverlap,
  resolveAnnotationRange,
  validateAnnotationSelection,
  type AnnotationColor,
  type AnnotationRange,
  type ChapterAnnotation,
} from '~/utils/libraryAnnotations'
import { useLibraryShelf } from '~/composables/useLibraryShelf'
import { useCurrentUser } from '~/composables/useCurrentUser'

interface ChapterPayload {
  book: { id: string; title: string; author: string; dynasty: string; license: string }
  chapter: { id: string; title: string; chars: number; text: string }
  chapters: Array<{ id: string; title: string; chars: number }>
  prev: { id: string; title: string } | null
  next: { id: string; title: string } | null
}

const route = useRoute()
const bookId = computed(() => String(route.params.book ?? ''))
const chapterId = computed(() => String(route.params.chapter ?? ''))
const queryKeyword = computed(() => String(route.query.q ?? '').trim())
const targetNoteId = computed(() => String(route.query.note ?? '').trim())
const searchBookLink = computed(() => ({
  path: '/library',
  query: {
    view: 'search',
    book: bookId.value,
    ...(queryKeyword.value ? { q: queryKeyword.value } : {}),
  },
}))
const loginLink = computed(() => ({
  path: '/login',
  query: { redirect: route.fullPath },
}))
const fontSize = ref<'sm' | 'md' | 'lg'>('md')
const { shelf: libraryShelf, toggleBook: toggleShelfBook, markChapter: markShelfChapter, syncMode } = useLibraryShelf()
const { user } = useCurrentUser()
const readerRef = ref<HTMLElement | null>(null)
const currentMatch = ref(0)
const chapterQuery = ref('')

const { data: res, error, refresh } = await useFetch<{ ok: boolean; data: ChapterPayload }>('/api/library/chapter', {
  query: computed(() => ({ book: bookId.value, chapter: chapterId.value })),
  key: computed(() => `chapter-${bookId.value}-${chapterId.value}`),
})

const data = computed(() => res.value?.data ?? null)
const isBookFavorite = computed(() => Boolean(data.value && libraryShelf.value.favorites.includes(data.value.book.id)))
function toggleFavoriteBook() {
  if (data.value) toggleShelfBook(data.value.book.id)
}
function rememberReading() {
  if (data.value) markShelfChapter(data.value.book.id, data.value.chapter.id, data.value.chapter.title)
}
if ((error.value || !data.value) && useRequestEvent()) setResponseStatus(useRequestEvent()!, 404)

/* ── 正文分段与截图偏移 ───────────────────────────────────── */
const paragraphs = computed(() => normalizeChapterParagraphs(data.value?.chapter.text ?? ''))
const canonicalText = computed(() => chapterCanonicalText(paragraphs.value))
const paragraphStarts = computed(() => chapterParagraphStarts(paragraphs.value))

/* ── 章节划线笔记（登录后云端保存） ───────────────────────── */
const annotations = ref<ChapterAnnotation[]>([])
const annotationsLoading = ref(false)
const annotationsError = ref('')
const resolvedRanges = computed<AnnotationRange[]>(() =>
  annotations.value
    .map((annotation) => resolveAnnotationRange(canonicalText.value, annotation))
    .filter((range): range is AnnotationRange => Boolean(range))
    .sort((a, b) => a.startOffset - b.startOffset || a.endOffset - b.endOffset),
)
const sortedAnnotations = computed(() =>
  [...annotations.value].sort((a, b) => {
    const ra = resolveAnnotationRange(canonicalText.value, a)
    const rb = resolveAnnotationRange(canonicalText.value, b)
    return (ra?.startOffset ?? a.startOffset) - (rb?.startOffset ?? b.startOffset) || a.createdAt.localeCompare(b.createdAt)
  }),
)

let annotationSeq = 0
async function loadAnnotations() {
  if (import.meta.server) return
  const uid = user.value?.id
  const book = bookId.value
  const chapter = chapterId.value
  if (!uid || !book || !chapter) {
    annotationSeq += 1
    annotations.value = []
    annotationsError.value = ''
    annotationsLoading.value = false
    return
  }
  const seq = ++annotationSeq
  annotationsLoading.value = true
  annotationsError.value = ''
  try {
    const response = await $fetch<{ ok: boolean; data: { annotations: ChapterAnnotation[] } }>('/api/library/annotations', {
      query: { book, chapter },
    })
    if (seq !== annotationSeq) return
    annotations.value = response.data.annotations.map((item) => ({
      ...item,
      color: normalizeAnnotationColor(item.color),
      note: item.note ?? '',
    }))
    const noteId = targetNoteId.value
    if (noteId && annotations.value.some((item) => item.id === noteId)) {
      showToast('已定位到本章划线', 'info')
      window.setTimeout(() => jumpToAnnotation(noteId), 180)
    }
  } catch (err) {
    if (seq !== annotationSeq) return
    annotationsError.value = errorMessage(err, '笔记读取失败，请稍后再试')
    annotations.value = []
  } finally {
    if (seq === annotationSeq) annotationsLoading.value = false
  }
}

/* ── 选区 → 划线 / 笔记 ───────────────────────────────────── */
interface PendingSelection {
  startOffset: number
  endOffset: number
  quote: string
}
const pendingSelection = ref<PendingSelection | null>(null)
const popoverOpen = ref(false)
const popoverPosition = ref<{ top: number; left: number; width: number } | null>(null)
const popColor = ref<AnnotationColor>('gold')
const popoverStyle = computed(() =>
  popoverPosition.value
    ? { top: `${popoverPosition.value.top}px`, left: `${popoverPosition.value.left}px`, width: `${popoverPosition.value.width}px` }
    : {},
)
const composerOpen = ref(false)
const composerNote = ref('')
const saving = ref(false)
const toast = ref<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null
let selectionTimer: ReturnType<typeof setTimeout> | null = null
let lastSelectionKey = ''

function showToast(text: string, type: 'success' | 'error' | 'info' = 'success') {
  toast.value = { text, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 3200)
}

function pointToGlobalOffset(node: Node, offset: number): number | null {
  let paragraph: HTMLElement | null = null
  if (node.nodeType === Node.TEXT_NODE) {
    paragraph = node.parentElement?.closest<HTMLElement>('p[data-para-index]') ?? null
  } else if (node instanceof Element) {
    paragraph = node.closest<HTMLElement>('p[data-para-index]')
  }
  if (!paragraph) return null
  const index = Number(paragraph.dataset.paraIndex)
  if (!Number.isInteger(index) || index < 0 || index >= paragraphs.value.length) return null
  const probe = document.createRange()
  probe.selectNodeContents(paragraph)
  try {
    probe.setEnd(node, offset)
  } catch {
    return null
  }
  return (paragraphStarts.value[index] ?? 0) + probe.toString().length
}

function captureSelection() {
  if (composerOpen.value || activeAnnotationId.value || notesPanelOpen.value) return
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    popoverOpen.value = false
    lastSelectionKey = ''
    return
  }
  const range = selection.getRangeAt(0)
  if (!readerRef.value || !readerRef.value.contains(range.commonAncestorContainer)) {
    popoverOpen.value = false
    return
  }
  const start = pointToGlobalOffset(range.startContainer, range.startOffset)
  const end = pointToGlobalOffset(range.endContainer, range.endOffset)
  if (start === null || end === null) {
    popoverOpen.value = false
    return
  }
  const validated = validateAnnotationSelection(canonicalText.value, Math.min(start, end), Math.max(start, end))
  if (!validated.ok) {
    popoverOpen.value = false
    pendingSelection.value = null
    if (validated.reason.includes('最长')) showToast(validated.reason, 'info')
    return
  }
  const next: PendingSelection = {
    startOffset: validated.startOffset,
    endOffset: validated.endOffset,
    quote: validated.quote,
  }
  const key = `${next.startOffset}:${next.endOffset}`
  if (key === lastSelectionKey && popoverOpen.value) return
  lastSelectionKey = key
  if (user.value && resolvedRanges.value.some((item) => rangesOverlap(item, next))) {
    popoverOpen.value = false
    pendingSelection.value = null
    showToast('这段文字与已有划线重叠，可点击旧划线编辑，或先删除旧划线', 'info')
    return
  }
  pendingSelection.value = next
  const rect = range.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) {
    popoverOpen.value = false
    return
  }
  const width = Math.min(356, window.innerWidth - 24)
  const estimatedHeight = user.value ? 168 : 132
  let left = Math.min(Math.max(12, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 12)
  let top = rect.bottom + 10
  if (top + estimatedHeight > window.innerHeight - 12) {
    top = Math.max(12, rect.top - estimatedHeight - 10)
  }
  popoverPosition.value = { top, left, width }
  popoverOpen.value = true
}

function clearNativeSelection() {
  try {
    window.getSelection()?.removeAllRanges()
  } catch {
    /* 忽略 */
  }
}

function clearSelectionUi() {
  popoverOpen.value = false
  pendingSelection.value = null
  lastSelectionKey = ''
  clearNativeSelection()
}

function onSelectionChange() {
  if (selectionTimer) clearTimeout(selectionTimer)
  selectionTimer = setTimeout(() => {
    selectionTimer = null
    captureSelection()
  }, 220)
}

function onReaderClick(event: MouseEvent) {
  const selection = window.getSelection()
  if (selection && !selection.isCollapsed && readerRef.value?.contains(selection.anchorNode)) return
  const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-annotation-id]')
  const id = target?.dataset.annotationId
  if (id) {
    event.preventDefault()
    openViewer(id)
  }
}

function onReaderKeydown(event: KeyboardEvent) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-annotation-id]')
  const id = target?.dataset.annotationId
  if (id) {
    event.preventDefault()
    openViewer(id)
  }
}

function openComposer() {
  if (!pendingSelection.value) return
  popoverOpen.value = false
  composerNote.value = ''
  composerOpen.value = true
  nextTick(() => document.getElementById('reader-note-text')?.focus())
}

function closeComposer() {
  if (saving.value) return
  composerOpen.value = false
  composerNote.value = ''
}

function buildCreateBody(note: string, color: AnnotationColor) {
  const selection = pendingSelection.value
  if (!selection) return null
  return {
    bookId: bookId.value,
    chapterId: chapterId.value,
    quote: selection.quote,
    startOffset: selection.startOffset,
    endOffset: selection.endOffset,
    note: note.trim(),
    color,
  }
}

async function createAnnotation(note: string, color: AnnotationColor): Promise<boolean> {
  const selection = pendingSelection.value
  if (!selection || !user.value || saving.value) return false
  if (resolvedRanges.value.some((item) => rangesOverlap(item, selection))) {
    showToast('这段文字与已有划线重叠，请调整范围或先删除旧划线', 'error')
    return false
  }
  const body = buildCreateBody(note, color)
  if (!body) return false
  saving.value = true
  try {
    const response = await $fetch<{ ok: boolean; data: ChapterAnnotation }>('/api/library/annotations', {
      method: 'POST',
      body,
    })
    annotations.value = [...annotations.value, { ...response.data, note: response.data.note ?? '' }]
    showToast(note.trim() ? '笔记已保存' : '划线已保存')
    return true
  } catch (err) {
    showToast(errorMessage(err, '保存失败，请稍后再试'), 'error')
    return false
  } finally {
    saving.value = false
  }
}

async function quickHighlight() {
  const ok = await createAnnotation('', popColor.value)
  if (ok) {
    popoverOpen.value = false
    composerOpen.value = false
    clearSelectionUi()
  }
}

async function submitComposer() {
  const note = composerNote.value.trim()
  if (!note) {
    showToast('请先写下笔记内容，或选择「仅划线」', 'info')
    return
  }
  const ok = await createAnnotation(note, popColor.value)
  if (ok) {
    composerOpen.value = false
    composerNote.value = ''
    clearSelectionUi()
  }
}

/* ── 已有划线：查看 / 编辑 / 删除 ─────────────────────────── */
const activeAnnotationId = ref<string | null>(null)
const viewerNote = ref('')
const viewerColor = ref<AnnotationColor>('gold')
const viewerSaving = ref(false)
const viewerDeleting = ref(false)
const confirmDelete = ref(false)
const activeAnnotation = computed(() => annotations.value.find((item) => item.id === activeAnnotationId.value) ?? null)

function openViewer(id: string) {
  const target = annotations.value.find((item) => item.id === id)
  if (!target) return
  popoverOpen.value = false
  notesPanelOpen.value = false
  activeAnnotationId.value = id
  viewerNote.value = target.note
  viewerColor.value = target.color
  confirmDelete.value = false
}

function closeViewer() {
  if (viewerSaving.value || viewerDeleting.value) return
  activeAnnotationId.value = null
  confirmDelete.value = false
}

async function saveViewer() {
  const target = activeAnnotation.value
  if (!target || viewerSaving.value) return
  const note = viewerNote.value.trim()
  if (note === target.note && viewerColor.value === target.color) {
    closeViewer()
    return
  }
  viewerSaving.value = true
  try {
    const response = await $fetch<{ ok: boolean; data: ChapterAnnotation }>(
      `/api/library/annotations/${encodeURIComponent(target.id)}`,
      { method: 'PATCH', body: { note, color: viewerColor.value } },
    )
    annotations.value = annotations.value.map((item) =>
      item.id === target.id ? { ...response.data, note: response.data.note ?? '' } : item,
    )
    showToast('笔记已更新')
    viewerSaving.value = false
    closeViewer()
  } catch (err) {
    showToast(errorMessage(err, '保存失败，请稍后再试'), 'error')
    viewerSaving.value = false
  }
}

async function deleteViewer() {
  const target = activeAnnotation.value
  if (!target || viewerDeleting.value) return
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  viewerDeleting.value = true
  try {
    await $fetch(`/api/library/annotations/${encodeURIComponent(target.id)}`, { method: 'DELETE' })
    annotations.value = annotations.value.filter((item) => item.id !== target.id)
    activeAnnotationId.value = null
    confirmDelete.value = false
    showToast('划线已删除')
  } catch (err) {
    showToast(errorMessage(err, '删除失败，请稍后再试'), 'error')
  } finally {
    viewerDeleting.value = false
  }
}

/* ── 本章笔记面板 ─────────────────────────────────────────── */
const notesPanelOpen = ref(false)
function openNotesPanel() {
  popoverOpen.value = false
  composerOpen.value = false
  activeAnnotationId.value = null
  notesPanelOpen.value = true
}

function jumpToAnnotation(id: string) {
  notesPanelOpen.value = false
  nextTick(() => {
    const marks = readerRef.value?.querySelectorAll<HTMLElement>('[data-annotation-id]') ?? []
    const target = Array.from(marks).find((mark) => mark.dataset.annotationId === id)
    if (!target) return
    target.scrollIntoView({ block: 'center', behavior: 'instant' })
    target.classList.add('is-flash')
    window.setTimeout(() => target.classList.remove('is-flash'), 1600)
  })
}

function resetReaderOverlays() {
  popoverOpen.value = false
  pendingSelection.value = null
  lastSelectionKey = ''
  composerOpen.value = false
  composerNote.value = ''
  activeAnnotationId.value = null
  confirmDelete.value = false
  notesPanelOpen.value = false
  toast.value = null
}

function onGlobalKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (composerOpen.value) closeComposer()
  else if (activeAnnotationId.value) closeViewer()
  else if (notesPanelOpen.value) notesPanelOpen.value = false
  else if (popoverOpen.value) clearSelectionUi()
}

/* ── 渲染正文（搜索高亮 + 划线笔记） ───────────────────────── */
function escapeHtmlAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function renderParagraph(paragraph: string, index: number) {
  const segments = buildReaderSegments(paragraph, paragraphStarts.value[index] ?? 0, resolvedRanges.value, queryKeyword.value)
  return segments
    .map((segment) => {
      let html = escapeHtml(segment.text)
      if (segment.annotationId) {
        const classes = [
          'reader-hl',
          `reader-hl-${segment.color ?? 'gold'}`,
          ...(segment.hasNote ? ['has-note'] : []),
          ...(segment.search ? ['search-hit'] : []),
        ]
        const label = segment.hasNote ? '查看划线笔记' : '查看划线'
        html = `<mark class="${classes.join(' ')}" data-annotation-id="${escapeHtmlAttribute(segment.annotationId)}" tabindex="0" role="button" aria-label="${label}">${html}</mark>`
      } else if (segment.search) {
        html = `<mark class="search-hit">${html}</mark>`
      }
      return html
    })
    .join('')
}

const renderedParagraphs = computed(() => paragraphs.value.map((paragraph, index) => renderParagraph(paragraph, index)))

/* ── 检索命中与章节切换 ───────────────────────────────────── */
const filteredChapters = computed(() => {
  const list = data.value?.chapters ?? []
  const query = chapterQuery.value.trim().toLowerCase()
  if (!query) return list
  // 兼容「第二十卷」与正文标题「卷二十」两种写法；同时支持搜「附录」「辑要」等分组词
  const variants = [query, query.replace(/第(.+?)卷/g, '卷$1')]
  return list.filter((chapter) => {
    const title = chapter.title.toLowerCase()
    return variants.some((q) => title.includes(q)) || chapter.id.toLowerCase().includes(query)
  })
})

watch(
  () => [route.params.book, route.params.chapter],
  () => {
    refresh()
  },
)

const matchCount = computed(() => {
  const keyword = queryKeyword.value
  const text = data.value?.chapter.text ?? ''
  if (!keyword || !text) return 0
  try {
    return (text.match(new RegExp(escapeRegExp(keyword), 'gi')) ?? []).length
  } catch {
    return 0
  }
})

async function scrollToMatch(index: number) {
  await nextTick()
  const marks = readerRef.value?.querySelectorAll<HTMLElement>('.search-hit')
  if (!marks?.length) return
  const safeIndex = ((index % marks.length) + marks.length) % marks.length
  currentMatch.value = safeIndex
  marks.forEach((mark, i) => mark.classList.toggle('is-current', i === safeIndex))
  marks[safeIndex]?.scrollIntoView({ block: 'center', behavior: 'instant' })
}

function stepMatch(delta: number) {
  if (matchCount.value < 1) return
  void scrollToMatch(currentMatch.value + delta)
}

watch(queryKeyword, () => {
  currentMatch.value = 0
  if (queryKeyword.value) void scrollToMatch(0)
  else readerRef.value?.querySelectorAll('mark.is-current').forEach((el) => el.classList.remove('is-current'))
})

watch(
  () => data.value?.chapter.id,
  (nextId, prevId) => {
    if (!nextId || nextId === prevId) return
    currentMatch.value = 0
    chapterQuery.value = ''
    resetReaderOverlays()
    rememberReading()
    if (queryKeyword.value) window.setTimeout(() => void scrollToMatch(0), 160)
  },
)

watch(targetNoteId, (noteId) => {
  if (!noteId) return
  if (annotations.value.some((item) => item.id === noteId)) {
    showToast('已定位到本章划线', 'info')
    nextTick(() => jumpToAnnotation(noteId))
  }
})

watch(
  () => [user.value?.id, bookId.value, chapterId.value] as const,
  (next, prev) => {
    if (next[0] === prev?.[0] && next[1] === prev?.[1] && next[2] === prev?.[2]) return
    resetReaderOverlays()
    void loadAnnotations()
    if (import.meta.client && next[0] && next[0] !== prev?.[0]) {
      // 登录后自动拉取笔记，并把当前章节记为最近阅读
      rememberReading()
    }
  },
)

onMounted(() => {
  try {
    const saved = window.localStorage.getItem('augur-reader-size')
    if (saved === 'sm' || saved === 'md' || saved === 'lg') fontSize.value = saved
  } catch {}
  rememberReading()
  if (queryKeyword.value) window.setTimeout(() => void scrollToMatch(0), 160)
  document.addEventListener('selectionchange', onSelectionChange)
  window.addEventListener('keydown', onGlobalKeydown)
  void loadAnnotations()
})

onBeforeUnmount(() => {
  selectionTimer && clearTimeout(selectionTimer)
  toastTimer && clearTimeout(toastTimer)
  annotationSeq += 1
  document.removeEventListener('selectionchange', onSelectionChange)
  window.removeEventListener('keydown', onGlobalKeydown)
})

watch(fontSize, (value) => {
  try {
    window.localStorage.setItem('augur-reader-size', value)
  } catch {}
})

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

useHead({
  title: computed(() => (data.value ? `${data.value.chapter.title} · ${data.value.book.title}` : '没有找到这一章')),
  meta: computed(() =>
    data.value
      ? [
          { name: 'description', content: `《${data.value.book.title}》${data.value.chapter.title} 原文在线阅读。` },
          { property: 'og:title', content: `${data.value.chapter.title} · ${data.value.book.title}` },
        ]
      : [{ name: 'robots', content: 'noindex' }],
  ),
})
</script>

<template>
  <div class="container">
    <div v-if="error || !data" class="empty-state" style="margin-top: 60px">
      <p class="eyebrow">典籍阅读</p>
      <h1 class="page-title" style="font-size: 28px">没有找到这一章</h1>
      <p>章节链接可能有误，或语料尚未包含该章节。</p>
      <div style="margin-top: 16px"><NuxtLink to="/library" class="btn btn-primary">返回典籍阅览室</NuxtLink></div>
    </div>

    <div v-else class="chapter-layout" style="padding-top: 28px">
      <aside class="chapter-sidebar">
        <h4>{{ data.book.title }}</h4>
        <p class="book-sub">{{ data.book.author }} · {{ data.chapters.length }} 章</p>
        <input
          v-model="chapterQuery"
          class="input chapter-filter-input"
          type="search"
          placeholder="筛选章节，例如 第二卷 / 附录 / 序"
          aria-label="筛选章节"
        />
        <NuxtLink
          v-for="chapter in filteredChapters"
          :key="chapter.id"
          :to="`/library/${data.book.id}/${chapter.id}`"
          class="chapter-link"
          :class="{ active: chapter.id === data.chapter.id }"
        >
          <span>{{ chapter.title }}</span>
          <span>{{ formatNumber(chapter.chars) }}</span>
        </NuxtLink>
        <p v-if="!filteredChapters.length" class="form-hint chapter-toc-empty">没有匹配的章节，换个关键词试试。</p>
      </aside>

      <main class="chapter-main">
        <p class="breadcrumb">
          <NuxtLink to="/">首页</NuxtLink><span>/</span><NuxtLink to="/library">典籍阅览室</NuxtLink><span>/</span>
          <NuxtLink :to="`/library/${data.book.id}`">{{ data.book.title }}</NuxtLink><span>/</span><span>{{ data.chapter.title }}</span>
        </p>

        <details class="chapter-mobile-toc">
          <summary>
            <span>目录 · {{ data.book.title }}（{{ data.chapters.length }} 章）</span>
          </summary>
          <div class="chapter-mobile-toc-body">
            <input
              v-model="chapterQuery"
              class="input chapter-filter-input"
              type="search"
              placeholder="筛选章节，例如 第二卷 / 附录 / 序"
              aria-label="筛选章节"
            />
            <div class="chapter-toc-list">
              <NuxtLink
                v-for="chapter in filteredChapters"
                :key="chapter.id"
                :to="`/library/${data.book.id}/${chapter.id}`"
                class="chapter-link"
                :class="{ active: chapter.id === data.chapter.id }"
              >
                <span>{{ chapter.title }}</span>
                <span>{{ formatNumber(chapter.chars) }}</span>
              </NuxtLink>
              <p v-if="!filteredChapters.length" class="form-hint chapter-toc-empty">没有匹配的章节，换个关键词试试。</p>
            </div>
          </div>
        </details>

        <div class="reader-toolbar">
          <div class="font-controls">
            <span>字号</span>
            <button type="button" class="chip" :class="{ active: fontSize === 'sm' }" @click="fontSize = 'sm'">小</button>
            <button type="button" class="chip" :class="{ active: fontSize === 'md' }" @click="fontSize = 'md'">中</button>
            <button type="button" class="chip" :class="{ active: fontSize === 'lg' }" @click="fontSize = 'lg'">大</button>
          </div>
          <div class="reader-tools">
            <template v-if="queryKeyword">
              <span class="tag tag-gold">
                <span class="match-tag-label">当前高亮：</span>{{ queryKeyword }}<template v-if="matchCount"> · {{ currentMatch + 1 }} / {{ matchCount }}</template>
              </span>
              <template v-if="matchCount > 1">
                <button type="button" class="btn btn-outline btn-sm" @click="stepMatch(-1)">上一处</button>
                <button type="button" class="btn btn-outline btn-sm" @click="stepMatch(1)">下一处</button>
              </template>
            </template>
            <button
              type="button"
              class="btn btn-outline btn-sm chapter-notes-btn"
              :class="{ active: notesPanelOpen }"
              aria-label="打开本章划线笔记"
              @click="openNotesPanel"
            >
              笔记<span v-if="user" class="chapter-notes-count">{{ annotations.length }}</span>
            </button>
            <button
              type="button"
              class="btn btn-outline btn-sm shelf-toggle-btn"
              :class="{ active: isBookFavorite }"
              :aria-pressed="isBookFavorite"
              @click="toggleFavoriteBook"
            >
              {{ isBookFavorite ? '★ 已收藏' : '☆ 收藏本书' }}
            </button>
            <NuxtLink :to="searchBookLink" class="btn btn-ghost btn-sm">检索本书</NuxtLink>
          </div>
        </div>

        <article class="chapter-paper">
          <h1 class="chapter-title">{{ data.chapter.title }}</h1>
          <p class="chapter-sub">
            《{{ data.book.title }}》 · {{ data.book.author }} · {{ formatNumber(data.chapter.chars) }} 字 · {{ data.book.license }}
          </p>
          <p class="reader-selection-hint">
            <template v-if="user">
              拖选正文中的一段文字，即可划线或写笔记，自动保存到账号
              <span class="reader-hint-sep">·</span>
              <span class="reader-hint-cloud">{{ syncMode === 'cloud' ? '书架已云端同步' : '书架仅保存在本机' }}</span>
            </template>
            <template v-else>
              登录后可在正文划线、写笔记并跨设备同步
              <NuxtLink :to="loginLink" class="reader-hint-link">去登录 →</NuxtLink>
            </template>
          </p>
          <div
            ref="readerRef"
            class="classical-text"
            :class="`size-${fontSize}`"
            @click="onReaderClick"
            @keydown="onReaderKeydown"
          >
            <p
              v-for="(html, index) in renderedParagraphs"
              :key="index"
              :data-para-index="index"
              v-html="html"
            />
          </div>
          <div class="chapter-pager">
            <NuxtLink v-if="data.prev" :to="`/library/${data.book.id}/${data.prev.id}`" class="btn btn-outline btn-sm">
              ← {{ data.prev.title }}
            </NuxtLink>
            <span v-else />
            <NuxtLink v-if="data.next" :to="`/library/${data.book.id}/${data.next.id}`" class="btn btn-outline btn-sm">
              {{ data.next.title }} →
            </NuxtLink>
          </div>
        </article>
      </main>

      <div v-if="queryKeyword && matchCount" class="match-fab no-print" role="group" aria-label="检索命中导航">
        <span class="match-fab-count">“{{ queryKeyword }}” <strong>{{ currentMatch + 1 }} / {{ matchCount }}</strong></span>
        <template v-if="matchCount > 1">
          <button type="button" @click="stepMatch(-1)">上一处</button>
          <button type="button" @click="stepMatch(1)">下一处</button>
        </template>
      </div>
    </div>

    <!-- 选区浮动条 -->
    <Teleport to="body">
      <div
        v-if="popoverOpen && pendingSelection"
        class="reader-select-pop"
        :style="popoverStyle"
        role="dialog"
        aria-label="划线或写笔记"
        @mousedown.prevent
      >
        <div class="reader-select-head">
          <span>已选 {{ pendingSelection.quote.length }} 字</span>
          <button type="button" class="reader-pop-close" aria-label="关闭选区工具" @click="clearSelectionUi">✕</button>
        </div>
        <template v-if="user">
          <div class="reader-color-row" role="group" aria-label="划线颜色">
            <button
              v-for="color in ANNOTATION_COLORS"
              :key="color"
              type="button"
              class="reader-color-pill"
              :class="[`is-${color}`, { active: popColor === color }]"
              :aria-pressed="popColor === color"
              @click="popColor = color"
            >
              <span class="reader-color-dot" aria-hidden="true" />{{ ANNOTATION_COLOR_META[color].label }}
            </button>
          </div>
          <div class="reader-select-actions">
            <button type="button" class="btn btn-primary btn-sm" :disabled="saving" @click="quickHighlight">
              {{ saving ? '保存中…' : '仅划线' }}
            </button>
            <button type="button" class="btn btn-outline btn-sm" :disabled="saving" @click="openComposer">写笔记…</button>
          </div>
        </template>
        <template v-else>
          <p class="reader-select-login">登录后可划线、写笔记，并在不同设备同步。</p>
          <NuxtLink :to="loginLink" class="btn btn-primary btn-sm reader-select-login-btn">登录后划线 / 写笔记</NuxtLink>
        </template>
      </div>
    </Teleport>

    <!-- 写笔记弹窗 -->
    <Teleport to="body">
      <div v-if="composerOpen && pendingSelection" class="reader-note-modal" @click.self="closeComposer">
        <div class="reader-note-card" role="dialog" aria-modal="true" aria-labelledby="reader-note-title">
          <header class="reader-note-head">
            <div>
              <p class="eyebrow">划线笔记</p>
              <h3 id="reader-note-title">写一条读书笔记</h3>
            </div>
            <button type="button" class="poster-close" aria-label="关闭笔记弹窗" :disabled="saving" @click="closeComposer">✕</button>
          </header>
          <div class="reader-note-body">
            <blockquote class="reader-note-quote">{{ pendingSelection.quote }}</blockquote>
            <div class="reader-color-row" role="group" aria-label="划线颜色">
              <button
                v-for="color in ANNOTATION_COLORS"
                :key="color"
                type="button"
                class="reader-color-pill"
                :class="[`is-${color}`, { active: popColor === color }]"
                :aria-pressed="popColor === color"
                @click="popColor = color"
              >
                <span class="reader-color-dot" aria-hidden="true" />{{ ANNOTATION_COLOR_META[color].label }} · {{ ANNOTATION_COLOR_META[color].hint }}
              </button>
            </div>
            <div class="field">
              <label class="field-label" for="reader-note-text">笔记内容</label>
              <textarea
                id="reader-note-text"
                v-model="composerNote"
                class="textarea reader-note-textarea"
                rows="5"
                maxlength="1000"
                placeholder="写下此刻的体会、疑问，或可对照的条文…"
              />
              <p class="form-hint reader-note-counter">{{ composerNote.trim().length }} / 1000</p>
            </div>
          </div>
          <footer class="reader-note-actions">
            <button type="button" class="btn btn-outline btn-sm" :disabled="saving" @click="closeComposer">取消</button>
            <button type="button" class="btn btn-primary btn-sm" :disabled="saving || !composerNote.trim()" @click="submitComposer">
              {{ saving ? '保存中…' : '保存笔记' }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <!-- 查看 / 编辑已有划线 -->
    <Teleport to="body">
      <div v-if="activeAnnotation" class="reader-note-modal" @click.self="closeViewer">
        <div class="reader-note-card" role="dialog" aria-modal="true" aria-labelledby="reader-viewer-title">
          <header class="reader-note-head">
            <div>
              <p class="eyebrow">章节划线 · {{ formatDateTime(activeAnnotation.updatedAt) }}</p>
              <h3 id="reader-viewer-title">查看与编辑笔记</h3>
            </div>
            <button type="button" class="poster-close" aria-label="关闭划线详情" :disabled="viewerSaving || viewerDeleting" @click="closeViewer">✕</button>
          </header>
          <div class="reader-note-body">
            <blockquote class="reader-note-quote">{{ activeAnnotation.quote }}</blockquote>
            <div class="reader-color-row" role="group" aria-label="划线颜色">
              <button
                v-for="color in ANNOTATION_COLORS"
                :key="color"
                type="button"
                class="reader-color-pill"
                :class="[`is-${color}`, { active: viewerColor === color }]"
                :aria-pressed="viewerColor === color"
                @click="viewerColor = color"
              >
                <span class="reader-color-dot" aria-hidden="true" />{{ ANNOTATION_COLOR_META[color].label }} · {{ ANNOTATION_COLOR_META[color].hint }}
              </button>
            </div>
            <div class="field">
              <label class="field-label" for="reader-viewer-note">笔记内容（选填）</label>
              <textarea
                id="reader-viewer-note"
                v-model="viewerNote"
                class="textarea reader-note-textarea"
                rows="5"
                maxlength="1000"
                placeholder="还没有笔记，可在这里补写一条…"
              />
              <p class="form-hint reader-note-counter">{{ viewerNote.trim().length }} / 1000</p>
            </div>
            <p v-if="confirmDelete" class="status-message error reader-delete-warning" role="alert">
              再点一次「确认删除」将永久移除这条划线及其笔记。
            </p>
          </div>
          <footer class="reader-note-actions reader-note-actions-split">
            <button
              type="button"
              class="btn btn-sm reader-delete-btn"
              :disabled="viewerSaving || viewerDeleting"
              @click="deleteViewer"
            >
              {{ viewerDeleting ? '删除中…' : confirmDelete ? '确认删除' : '删除划线' }}
            </button>
            <span class="reader-note-actions-right">
              <button type="button" class="btn btn-outline btn-sm" :disabled="viewerSaving || viewerDeleting" @click="closeViewer">关闭</button>
              <button type="button" class="btn btn-primary btn-sm" :disabled="viewerSaving || viewerDeleting" @click="saveViewer">
                {{ viewerSaving ? '保存中…' : '保存修改' }}
              </button>
            </span>
          </footer>
        </div>
      </div>
    </Teleport>

    <!-- 本章笔记面板 -->
    <Teleport to="body">
      <div v-if="notesPanelOpen" class="reader-notes-overlay" @click.self="notesPanelOpen = false">
        <aside class="reader-notes-panel" role="dialog" aria-modal="true" aria-labelledby="reader-notes-title">
          <header class="reader-notes-head">
            <div>
              <p class="eyebrow">本章批注</p>
              <h3 id="reader-notes-title">划线笔记<span v-if="user"> · {{ annotations.length }} 条</span></h3>
            </div>
            <button type="button" class="poster-close" aria-label="关闭笔记面板" @click="notesPanelOpen = false">✕</button>
          </header>
          <div class="reader-notes-body">
            <div v-if="!user" class="reader-notes-empty">
              <strong>登录后使用划线笔记</strong>
              <p>在正文里选中一段文字，即可划线、写笔记，并随时跨设备查阅。</p>
              <NuxtLink :to="loginLink" class="btn btn-primary btn-sm">登录 / 注册</NuxtLink>
            </div>
            <div v-else-if="annotationsLoading" class="reader-notes-empty"><p>正在读取本章笔记…</p></div>
            <div v-else-if="annotationsError" class="reader-notes-empty">
              <p>{{ annotationsError }}</p>
              <button type="button" class="btn btn-outline btn-sm" @click="loadAnnotations">重试</button>
            </div>
            <div v-else-if="!sortedAnnotations.length" class="reader-notes-empty">
              <strong>这一章还没有划线</strong>
              <p>在正文里拖选一段文字，就能划线或写笔记；内容会自动保存到你的账号。</p>
            </div>
            <ul v-else class="reader-notes-list">
              <li v-for="item in sortedAnnotations" :key="item.id" class="reader-notes-item">
                <button type="button" class="reader-notes-main" @click="jumpToAnnotation(item.id)">
                  <span class="reader-notes-meta">
                    <span class="reader-notes-swatch" :class="`is-${item.color}`" aria-hidden="true" />
                    {{ ANNOTATION_COLOR_META[item.color].label }} · {{ formatDateTime(item.updatedAt) }}
                  </span>
                  <span class="reader-notes-quote">{{ item.quote }}</span>
                  <span v-if="item.note" class="reader-notes-note">{{ item.note }}</span>
                  <span v-else class="reader-notes-note is-empty">仅划线，未写笔记</span>
                </button>
                <button type="button" class="reader-notes-edit" aria-label="编辑这条划线" @click="openViewer(item.id)">编辑</button>
              </li>
            </ul>
          </div>
          <footer v-if="user" class="reader-notes-foot">
            <span>笔记加密保存，仅本人可见；可在「我的 · 导出我的数据」中导出。</span>
            <NuxtLink :to="{ path: '/library/notes', query: { book: bookId } }" class="reader-notes-all">
              查看全部笔记 →
            </NuxtLink>
          </footer>
        </aside>
      </div>
    </Teleport>

    <!-- 轻提示 -->
    <Teleport to="body">
      <div v-if="toast" class="reader-toast" :class="`is-${toast.type}`" role="status">{{ toast.text }}</div>
    </Teleport>
  </div>
</template>

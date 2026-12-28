<script setup lang="ts">
import {
  ANNOTATION_COLORS,
  ANNOTATION_COLOR_META,
  type AnnotationColor,
  type ChapterAnnotation,
} from '~/utils/libraryAnnotations'
import {
  filterNotes,
  groupNotesByBook,
  notesStats,
  type NotesKindFilter,
  type NotesSort,
} from '~/utils/libraryNotes'
import { buildNotesMarkdown, notesMarkdownFilename } from '~/utils/notesExport'

useHead({
  title: '我的笔记 · 章节划线与批注',
  meta: [
    { name: 'robots', content: 'noindex, nofollow' },
    { name: 'description', content: '我的笔记：跨书查看、检索章节划线原文与批注，按书目或最近更新回看原文并编辑整理。' },
  ],
})

interface BookItem {
  id: string
  title: string
  author: string
  dynasty: string
  chapters: number
  chars: number
  firstChapter: string | null
}

const route = useRoute()
const router = useRouter()
const { user, loaded } = useCurrentUser()
const { data: booksRes } = await useFetch<{ ok: boolean; data: { totalChars: number; books: BookItem[] } }>(
  '/api/library/books',
)
const books = computed(() => booksRes.value?.data.books ?? [])

const annotations = ref<ChapterAnnotation[]>([])
const loading = ref(false)
const loadError = ref('')
const truncated = ref(false)
let loadSeq = 0

async function loadNotes() {
  if (import.meta.server) return
  const uid = user.value?.id
  if (!uid) {
    annotations.value = []
    loading.value = false
    loadError.value = ''
    truncated.value = false
    loadSeq += 1
    return
  }
  const seq = ++loadSeq
  loading.value = true
  loadError.value = ''
  try {
    const res = await $fetch<{ ok: boolean; data: { annotations: ChapterAnnotation[]; total: number; truncated: boolean } }>(
      '/api/library/annotations',
    )
    if (seq !== loadSeq) return
    annotations.value = res.data.annotations
    truncated.value = res.data.truncated
  } catch (err) {
    if (seq !== loadSeq) return
    loadError.value = errorMessage(err, '笔记读取失败，请稍后再试')
    annotations.value = []
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

watch(
  () => [loaded.value, user.value?.id] as const,
  ([isLoaded, uid]) => {
    if (!isLoaded) return
    if (!uid) {
      annotations.value = []
      loading.value = false
      return
    }
    void loadNotes()
  },
  { immediate: true },
)

/* ── 筛选与排序（同步到 URL，便于从章节页带 book 参数直达） ── */
const initialKind = String(route.query.kind ?? '')
const query = ref(String(route.query.q ?? ''))
const bookFilter = ref(String(route.query.book ?? ''))
const kindFilter = ref<NotesKindFilter>(initialKind === 'noted' || initialKind === 'highlight' ? initialKind : 'all')
const sortMode = ref<NotesSort>(route.query.sort === 'book' ? 'book' : 'recent')

const stats = computed(() => notesStats(annotations.value))
const filterBooks = computed(() => {
  const counts = new Map<string, number>()
  const titles = new Map<string, string>()
  for (const item of annotations.value) {
    counts.set(item.bookId, (counts.get(item.bookId) ?? 0) + 1)
    titles.set(item.bookId, books.value.find((book) => book.id === item.bookId)?.title ?? item.bookId)
  }
  return [...counts.entries()]
    .map(([id, count]) => ({ id, title: titles.get(id) ?? id, count }))
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
})
const kindOptions = computed(() => [
  { id: 'all' as const, label: '全部', count: stats.value.total },
  { id: 'noted' as const, label: '有批注', count: stats.value.noted },
  { id: 'highlight' as const, label: '仅划线', count: stats.value.highlightOnly },
])
const filtered = computed(() =>
  filterNotes(annotations.value, {
    query: query.value,
    bookId: bookFilter.value,
    kind: kindFilter.value,
    books: books.value,
  }),
)
const groups = computed(() => groupNotesByBook(filtered.value, books.value, sortMode.value))
const activeFilterSummary = computed(() => {
  const parts: string[] = []
  const keyword = query.value.trim()
  if (keyword) parts.push(`关键词「${keyword}」`)
  if (bookFilter.value) {
    const book = books.value.find((item) => item.id === bookFilter.value)
    parts.push(book ? `《${book.title}》` : bookFilter.value)
  }
  if (kindFilter.value !== 'all') parts.push(kindFilter.value === 'noted' ? '有批注' : '仅划线')
  if (sortMode.value === 'book') parts.push('按书目排序')
  return parts.join(' · ')
})
const hasActiveFilters = computed(
  () => Boolean(query.value.trim()) || Boolean(bookFilter.value) || kindFilter.value !== 'all',
)
const notedPercent = computed(() => (stats.value.total ? Math.round((stats.value.noted / stats.value.total) * 100) : 0))

function resetFilters() {
  query.value = ''
  bookFilter.value = ''
  kindFilter.value = 'all'
  sortMode.value = 'recent'
}

let urlTimer: ReturnType<typeof setTimeout> | null = null
watch([query, bookFilter, kindFilter, sortMode], () => {
  if (urlTimer) clearTimeout(urlTimer)
  urlTimer = setTimeout(() => {
    const next: Record<string, string> = {}
    if (query.value.trim()) next.q = query.value.trim()
    if (bookFilter.value) next.book = bookFilter.value
    if (kindFilter.value !== 'all') next.kind = kindFilter.value
    if (sortMode.value === 'book') next.sort = 'book'
    const current: Record<string, string> = {}
    for (const [key, value] of Object.entries(route.query)) {
      if (typeof value === 'string' && value) current[key] = value
    }
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      router.replace({ path: '/library/notes', query: next })
    }
  }, 260)
})

watch(
  () => route.query,
  (rq) => {
    const nextQuery = String(rq.q ?? '')
    const nextBook = String(rq.book ?? '')
    const nextKindRaw = String(rq.kind ?? '')
    const nextKind: NotesKindFilter = nextKindRaw === 'noted' || nextKindRaw === 'highlight' ? nextKindRaw : 'all'
    const nextSort: NotesSort = rq.sort === 'book' ? 'book' : 'recent'
    if (query.value !== nextQuery) query.value = nextQuery
    if (bookFilter.value !== nextBook) bookFilter.value = nextBook
    if (kindFilter.value !== nextKind) kindFilter.value = nextKind
    if (sortMode.value !== nextSort) sortMode.value = nextSort
  },
)

function noteLink(item: ChapterAnnotation) {
  return { path: `/library/${item.bookId}/${item.chapterId}`, query: { note: item.id } }
}

function downloadMarkdown() {
  if (!filtered.value.length || !groups.value.length) return
  const now = new Date()
  const markdown = buildNotesMarkdown(groups.value, {
    origin: window.location.origin,
    exportedAt: now,
    filterSummary: activeFilterSummary.value,
  })
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = notesMarkdownFilename(now)
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
  showToast(`已导出 ${filtered.value.length} 条笔记为 Markdown`)
}

/* ── 编辑 ─────────────────────────────────────────────────── */
const editing = ref<ChapterAnnotation | null>(null)
const editNote = ref('')
const editColor = ref<AnnotationColor>('gold')
const editSaving = ref(false)
const editError = ref('')

function openEdit(item: ChapterAnnotation) {
  editing.value = item
  editNote.value = item.note
  editColor.value = item.color
  editError.value = ''
}

function closeEdit() {
  if (editSaving.value) return
  editing.value = null
  editError.value = ''
}

async function saveEdit() {
  const target = editing.value
  if (!target || editSaving.value) return
  editSaving.value = true
  editError.value = ''
  try {
    const res = await $fetch<{ ok: boolean; data: ChapterAnnotation }>(
      `/api/library/annotations/${encodeURIComponent(target.id)}`,
      { method: 'PATCH', body: { note: editNote.value.trim(), color: editColor.value } },
    )
    annotations.value = annotations.value.map((item) =>
      item.id === target.id
        ? { ...item, ...res.data, chapterTitle: item.chapterTitle, note: res.data.note ?? '' }
        : item,
    )
    editing.value = null
    showToast('笔记已更新')
  } catch (err) {
    editError.value = errorMessage(err, '保存失败，请稍后再试')
  } finally {
    editSaving.value = false
  }
}

/* ── 删除 ─────────────────────────────────────────────────── */
const deleting = ref<ChapterAnnotation | null>(null)
const deleteBusy = ref(false)
const deleteError = ref('')

function openDelete(item: ChapterAnnotation) {
  deleting.value = item
  deleteError.value = ''
}

function closeDelete() {
  if (deleteBusy.value) return
  deleting.value = null
  deleteError.value = ''
}

async function confirmDelete() {
  const target = deleting.value
  if (!target || deleteBusy.value) return
  deleteBusy.value = true
  deleteError.value = ''
  try {
    await $fetch(`/api/library/annotations/${encodeURIComponent(target.id)}`, { method: 'DELETE' })
    annotations.value = annotations.value.filter((item) => item.id !== target.id)
    deleting.value = null
    showToast('划线已删除')
  } catch (err) {
    deleteError.value = errorMessage(err, '删除失败，请稍后再试')
  } finally {
    deleteBusy.value = false
  }
}

/* ── 轻提示与快捷键 ───────────────────────────────────────── */
const toast = ref<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null
function showToast(text: string, type: 'success' | 'error' | 'info' = 'success') {
  toast.value = { text, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 3000)
}

function onGlobalKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (deleting.value) closeDelete()
  else if (editing.value) closeEdit()
}

onMounted(() => window.addEventListener('keydown', onGlobalKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
  if (urlTimer) clearTimeout(urlTimer)
  if (toastTimer) clearTimeout(toastTimer)
  loadSeq += 1
})
</script>

<template>
  <div class="container notes-page">
    <div class="notes-head">
      <div>
        <p class="breadcrumb">
          <NuxtLink to="/">首页</NuxtLink><span>/</span><NuxtLink to="/library">典籍阅览室</NuxtLink><span>/</span><span>我的笔记</span>
        </p>
        <p class="eyebrow">典籍 · 读书笔记</p>
        <h1 class="page-title">我的笔记</h1>
        <p class="page-desc">把散落在十二部书里的划线句子与批注汇到一处：按书目或最近更新回看，点开即回到原文位置。</p>
      </div>
      <div class="notes-head-actions">
        <NuxtLink to="/library" class="btn btn-outline btn-sm">← 回典籍阅览室</NuxtLink>
        <button
          v-if="annotations.length"
          type="button"
          class="btn btn-outline btn-sm"
          :disabled="!filtered.length"
          title="按当前筛选与排序导出完整 Markdown（不截断原文与批注）"
          @click="downloadMarkdown"
        >
          导出 Markdown
        </button>
        <NotesPosterExport v-if="annotations.length" :groups="groups" />
      </div>
    </div>

    <div v-if="!loaded || (loading && !annotations.length)" class="notes-empty" style="margin-top: 28px">
      <p>正在读取你的笔记…</p>
    </div>

    <div v-else-if="!user" class="notes-empty notes-login-prompt" style="margin-top: 28px">
      <strong>登录后查看我的笔记</strong>
      <p>在任意章节拖选原文划下的线、写下的批注都会加密保存到账号，并在这里跨书检索与整理。</p>
      <NuxtLink :to="{ path: '/login', query: { redirect: route.fullPath } }" class="btn btn-primary btn-sm">登录 / 注册</NuxtLink>
    </div>

    <template v-else>
      <template v-if="annotations.length">
        <div class="stat-grid notes-stats">
          <div class="stat-card">
            <span class="stat-label">划线笔记</span>
            <strong class="stat-value">{{ stats.total }}</strong>
            <span class="stat-note">覆盖 {{ stats.books }} 部书 · {{ stats.chapters }} 个章节</span>
          </div>
          <div class="stat-card">
            <span class="stat-label">写过批注</span>
            <strong class="stat-value">{{ stats.noted }}</strong>
            <span class="stat-note">占全部划线 {{ notedPercent }}%</span>
          </div>
          <div class="stat-card">
            <span class="stat-label">仅划线</span>
            <strong class="stat-value">{{ stats.highlightOnly }}</strong>
            <span class="stat-note">留待以后再补笔记</span>
          </div>
          <div class="stat-card">
            <span class="stat-label">覆盖书目</span>
            <strong class="stat-value">{{ stats.books }}</strong>
            <span class="stat-note">共 {{ books.length || 12 }} 部公版古籍可读</span>
          </div>
        </div>

        <section class="notes-tools" aria-label="筛选我的笔记">
          <div class="notes-search-row">
            <div class="notes-search-field">
              <input
                v-model="query"
                class="input notes-search-input"
                type="search"
                placeholder="搜索原文、笔记、书名或章节名…"
                aria-label="搜索原文、笔记、书名或章节名"
              />
              <button v-if="query" type="button" class="notes-clear-btn" aria-label="清空搜索" @click="query = ''">✕</button>
            </div>
            <select v-model="bookFilter" class="select notes-book-select" aria-label="按书目筛选">
              <option value="">全部书目（{{ annotations.length }}）</option>
              <option v-for="book in filterBooks" :key="book.id" :value="book.id">{{ book.title }}（{{ book.count }}）</option>
            </select>
          </div>
          <div class="notes-filter-bar">
            <div class="notes-filter-chips" role="group" aria-label="按笔记类型筛选">
              <button
                v-for="kind in kindOptions"
                :key="kind.id"
                type="button"
                class="notes-filter-chip"
                :class="{ active: kindFilter === kind.id }"
                :aria-pressed="kindFilter === kind.id"
                @click="kindFilter = kind.id"
              >
                {{ kind.label }}<b>{{ kind.count }}</b>
              </button>
            </div>
            <div class="notes-sort" role="group" aria-label="排序方式">
              <button
                type="button"
                class="notes-sort-btn"
                :class="{ active: sortMode === 'recent' }"
                :aria-pressed="sortMode === 'recent'"
                @click="sortMode = 'recent'"
              >
                最近更新
              </button>
              <button
                type="button"
                class="notes-sort-btn"
                :class="{ active: sortMode === 'book' }"
                :aria-pressed="sortMode === 'book'"
                @click="sortMode = 'book'"
              >
                按书目
              </button>
            </div>
          </div>
        </section>
      </template>

      <div v-if="loadError && !annotations.length" class="notes-empty">
        <strong>笔记读取失败</strong>
        <p>{{ loadError }}</p>
        <button type="button" class="btn btn-outline btn-sm" @click="loadNotes">重试</button>
      </div>

      <div v-else-if="!annotations.length" class="notes-empty">
        <strong>还没有划线笔记</strong>
        <p>打开任意一卷古籍，在正文里拖选一段文字，就能划线或写批注；它们会自动汇到这里，并按书目整理。</p>
        <NuxtLink to="/library" class="btn btn-primary btn-sm">去典籍阅览室 →</NuxtLink>
      </div>

      <template v-else>
        <div class="notes-result-line">
          <span>
            共 <strong>{{ filtered.length }}</strong> 条{{ hasActiveFilters ? '符合条件' : '笔记' }}
            <template v-if="hasActiveFilters"> · 全部 {{ stats.total }} 条</template>
          </span>
          <button v-if="hasActiveFilters" type="button" class="notes-reset-btn" @click="resetFilters">清空筛选</button>
        </div>

        <p v-if="truncated" class="status-message info notes-truncated">
          仅展示最近更新的 1000 条笔记；更早的内容可到对应章节查看。
        </p>

        <div v-if="!filtered.length" class="notes-empty">
          <strong>没有符合条件的笔记</strong>
          <p>换一个关键词，或者清空书目与类型筛选再看看。</p>
          <button type="button" class="btn btn-outline btn-sm" @click="resetFilters">清空筛选</button>
        </div>

        <template v-else>
          <section v-for="group in groups" :key="group.bookId" class="notes-book-group">
            <header class="notes-book-head">
              <div>
                <p class="eyebrow">《{{ group.bookTitle }}》 · {{ group.author }}</p>
                <h2 class="section-title">
                  {{ group.bookTitle }}
                  <span class="notes-book-count">{{ group.items.length }} 条</span>
                </h2>
              </div>
              <NuxtLink
                v-if="group.latestChapterId || group.firstChapterId"
                :to="`/library/${group.bookId}/${group.latestChapterId || group.firstChapterId}`"
                class="btn btn-outline btn-sm"
                title="回到最近落笔的章节"
              >
                继续读 →
              </NuxtLink>
            </header>
            <div class="notes-card-grid">
              <article v-for="item in group.items" :key="item.id" class="note-card" :class="`is-${item.color}`">
                <div class="note-card-top">
                  <span class="note-color-chip">
                    <i class="note-color-dot" aria-hidden="true" />
                    {{ ANNOTATION_COLOR_META[item.color].label }} · {{ ANNOTATION_COLOR_META[item.color].hint }}
                  </span>
                  <time class="note-card-time" :datetime="item.updatedAt">{{ formatDateTime(item.updatedAt) }}</time>
                </div>
                <div class="note-card-chapter">
                  <span>《{{ item.chapterTitle || item.chapterId }}》</span>
                </div>
                <blockquote class="note-card-quote">{{ item.quote }}</blockquote>
                <p v-if="item.note" class="note-card-note">{{ item.note }}</p>
                <p v-else class="note-card-note is-empty">仅划线，未写笔记</p>
                <div class="note-card-actions">
                  <NuxtLink :to="noteLink(item)" class="note-card-open">回原文定位 →</NuxtLink>
                  <span class="note-card-action-btns">
                    <button type="button" class="note-action-btn" @click="openEdit(item)">编辑</button>
                    <button type="button" class="note-action-btn is-danger" @click="openDelete(item)">删除</button>
                  </span>
                </div>
              </article>
            </div>
          </section>
        </template>
      </template>
    </template>

    <!-- 编辑笔记弹窗 -->
    <Teleport to="body">
      <div v-if="editing" class="reader-note-modal" @click.self="closeEdit">
        <div class="reader-note-card" role="dialog" aria-modal="true" aria-labelledby="notes-edit-title">
          <header class="reader-note-head">
            <div>
              <p class="eyebrow">《{{ editing.chapterTitle || editing.chapterId }}》</p>
              <h3 id="notes-edit-title">编辑这条笔记</h3>
            </div>
            <button type="button" class="poster-close" aria-label="关闭编辑弹窗" :disabled="editSaving" @click="closeEdit">✕</button>
          </header>
          <div class="reader-note-body">
            <blockquote class="reader-note-quote">{{ editing.quote }}</blockquote>
            <div class="reader-color-row" role="group" aria-label="划线颜色">
              <button
                v-for="color in ANNOTATION_COLORS"
                :key="color"
                type="button"
                class="reader-color-pill"
                :class="[`is-${color}`, { active: editColor === color }]"
                :aria-pressed="editColor === color"
                @click="editColor = color"
              >
                <span class="reader-color-dot" aria-hidden="true" />{{ ANNOTATION_COLOR_META[color].label }} · {{ ANNOTATION_COLOR_META[color].hint }}
              </button>
            </div>
            <div class="field">
              <label class="field-label" for="notes-edit-textarea">笔记内容（选填）</label>
              <textarea
                id="notes-edit-textarea"
                v-model="editNote"
                class="textarea reader-note-textarea"
                rows="5"
                maxlength="1000"
                placeholder="写下此刻的体会、疑问，或可对照的条文…"
              />
              <p class="form-hint reader-note-counter">{{ editNote.trim().length }} / 1000</p>
            </div>
            <p v-if="editError" class="status-message error" role="alert" style="margin: 0">{{ editError }}</p>
          </div>
          <footer class="reader-note-actions">
            <button type="button" class="btn btn-outline btn-sm" :disabled="editSaving" @click="closeEdit">取消</button>
            <button type="button" class="btn btn-primary btn-sm" :disabled="editSaving" @click="saveEdit">
              {{ editSaving ? '保存中…' : '保存修改' }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <!-- 删除确认弹窗 -->
    <Teleport to="body">
      <div v-if="deleting" class="reader-note-modal" @click.self="closeDelete">
        <div class="reader-note-card note-delete-card" role="dialog" aria-modal="true" aria-labelledby="notes-delete-title">
          <header class="reader-note-head">
            <div>
              <p class="eyebrow is-danger">不可恢复的操作</p>
              <h3 id="notes-delete-title">删除这条划线？</h3>
            </div>
            <button type="button" class="poster-close" aria-label="关闭删除确认" :disabled="deleteBusy" @click="closeDelete">✕</button>
          </header>
          <div class="reader-note-body">
            <blockquote class="reader-note-quote">{{ deleting.quote }}</blockquote>
            <p class="note-delete-copy">
              删除后《{{ deleting.chapterTitle || deleting.chapterId }}》里的这条划线<span v-if="deleting.note">以及批注</span>会一并移除，无法恢复。
            </p>
            <p v-if="deleteError" class="status-message error" role="alert" style="margin: 0">{{ deleteError }}</p>
          </div>
          <footer class="reader-note-actions">
            <button type="button" class="btn btn-outline btn-sm" :disabled="deleteBusy" @click="closeDelete">取消</button>
            <button type="button" class="btn btn-sm reader-delete-btn" :disabled="deleteBusy" @click="confirmDelete">
              {{ deleteBusy ? '删除中…' : '确认删除' }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div v-if="toast" class="reader-toast" :class="`is-${toast.type}`" role="status">{{ toast.text }}</div>
    </Teleport>
  </div>
</template>

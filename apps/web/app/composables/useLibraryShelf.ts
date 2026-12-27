import {
  LIBRARY_SHELF_KEY,
  emptyLibraryShelf,
  parseLibraryShelf,
  recordShelfReading,
  serializeLibraryShelf,
  toggleShelfFavorite,
  type LibraryShelf,
} from '~/utils/libraryShelf'

/** 本机书架：收藏书目与最近阅读进度，跨典籍页共享，不上传服务端 */
export function useLibraryShelf() {
  const shelf = useState<LibraryShelf>('library-shelf', () => emptyLibraryShelf())
  const ready = useState<boolean>('library-shelf-ready', () => false)

  onMounted(() => {
    if (ready.value) return
    try {
      shelf.value = parseLibraryShelf(window.localStorage.getItem(LIBRARY_SHELF_KEY))
    } catch {
      shelf.value = emptyLibraryShelf()
    }
    ready.value = true
  })

  function persist() {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem(LIBRARY_SHELF_KEY, serializeLibraryShelf(shelf.value))
    } catch {
      /* 隐私模式或存储已满时忽略 */
    }
  }

  function toggleBook(bookId: string) {
    shelf.value = toggleShelfFavorite(shelf.value, bookId)
    persist()
  }

  function markChapter(bookId: string, chapterId: string, chapterTitle: string) {
    shelf.value = recordShelfReading(shelf.value, bookId, chapterId, chapterTitle)
    persist()
  }

  return { shelf, ready, toggleBook, markChapter }
}

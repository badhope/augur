export interface ShelfProgress {
  chapterId: string
  chapterTitle: string
  updatedAt: number
}

export interface LibraryShelf {
  favorites: string[]
  progress: Record<string, ShelfProgress>
}

export const LIBRARY_SHELF_KEY = 'augur-library-shelf-v1'
const MAX_FAVORITES = 24
const MAX_RECENT_BOOKS = 16

export function emptyLibraryShelf(): LibraryShelf {
  return { favorites: [], progress: {} }
}

/** 本地书架只在浏览器存储：只接受结构合法的书目 id、章节 id 与时间戳，损坏时回退为空 */
export function parseLibraryShelf(raw: string | null): LibraryShelf {
  if (!raw) return emptyLibraryShelf()
  try {
    const data = JSON.parse(raw) as Partial<LibraryShelf>
    const favorites = Array.isArray(data.favorites)
      ? [...new Set(data.favorites.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 80))].slice(0, MAX_FAVORITES)
      : []
    const progress: Record<string, ShelfProgress> = {}
    if (data.progress && typeof data.progress === 'object') {
      for (const [bookId, item] of Object.entries(data.progress)) {
        if (!bookId || bookId.length > 80 || !item || typeof item !== 'object') continue
        const entry = item as Partial<ShelfProgress>
        if (
          typeof entry.chapterId !== 'string' ||
          !entry.chapterId ||
          typeof entry.chapterTitle !== 'string' ||
          typeof entry.updatedAt !== 'number' ||
          !Number.isFinite(entry.updatedAt)
        ) {
          continue
        }
        progress[bookId] = {
          chapterId: entry.chapterId.slice(0, 120),
          chapterTitle: entry.chapterTitle.slice(0, 200),
          updatedAt: entry.updatedAt,
        }
      }
    }
    return { favorites, progress }
  } catch {
    return emptyLibraryShelf()
  }
}

export function serializeLibraryShelf(shelf: LibraryShelf): string {
  return JSON.stringify(shelf)
}

export function toggleShelfFavorite(shelf: LibraryShelf, bookId: string): LibraryShelf {
  if (!bookId) return shelf
  const exists = shelf.favorites.includes(bookId)
  return {
    ...shelf,
    favorites: exists ? shelf.favorites.filter((id) => id !== bookId) : [bookId, ...shelf.favorites].slice(0, MAX_FAVORITES),
  }
}

export function recordShelfReading(shelf: LibraryShelf, bookId: string, chapterId: string, chapterTitle: string, at = Date.now()): LibraryShelf {
  if (!bookId || !chapterId) return shelf
  const nextProgress = { ...shelf.progress, [bookId]: { chapterId, chapterTitle, updatedAt: at } }
  const trimmed = Object.entries(nextProgress)
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
    .slice(0, MAX_RECENT_BOOKS)
  return { ...shelf, progress: Object.fromEntries(trimmed) }
}

export interface RecentReading {
  bookId: string
  chapterId: string
  chapterTitle: string
  updatedAt: number
}

export function recentShelfReadings(shelf: LibraryShelf, limit = 3): RecentReading[] {
  return Object.entries(shelf.progress)
    .map(([bookId, item]) => ({ bookId, chapterId: item.chapterId, chapterTitle: item.chapterTitle, updatedAt: item.updatedAt }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, Math.max(0, limit))
}

import { errorMessage } from '~/utils/format'
import {
  LIBRARY_SHELF_KEY,
  LIBRARY_SHELF_OWNER_KEY,
  emptyLibraryShelf,
  mergeLibraryShelf,
  parseLibraryShelf,
  recordShelfReading,
  serializeLibraryShelf,
  toggleShelfFavorite,
  type LibraryShelf,
} from '~/utils/libraryShelf'

const DEBOUNCE_MS = 350
const PULL_FRESH_MS = 15_000
let pushTimer: ReturnType<typeof setTimeout> | null = null
let syncPromise: Promise<void> | null = null
// 每次拉取/注销都会推进代际；切换账号或登出时，旧请求回来后不得覆盖新账号状态
let syncGeneration = 0

interface ShelfApiResponse {
  ok: boolean
  data: { exist?: boolean; shelf: LibraryShelf; updatedAt: string | null }
}

function isEmptyShelf(value: LibraryShelf): boolean {
  return value.favorites.length === 0 && Object.keys(value.progress).length === 0
}

/**
 * 书架：匿名时只存本机 localStorage；登录后与云端双向同步。
 * 首次登录会将本机匿名书架与云端合并，此后以服务端为准，每次改动短防抖上传。
 */
export function useLibraryShelf() {
  const shelf = useState<LibraryShelf>('library-shelf', () => emptyLibraryShelf())
  const ready = useState<boolean>('library-shelf-ready', () => false)
  const ownerId = useState<string | null>('library-shelf-owner-id', () => null)
  const syncedUserId = useState<string | null | undefined>('library-shelf-synced-user', () => undefined)
  const pulledAt = useState<number>('library-shelf-pulled-at', () => 0)
  const syncMode = useState<'local' | 'cloud'>('library-shelf-sync-mode', () => 'local')
  const syncing = useState<boolean>('library-shelf-syncing', () => false)
  const syncError = useState<string>('library-shelf-sync-error', () => '')
  const { user, loaded: authLoaded, refresh: refreshUser } = useCurrentUser()

  function persistLocal() {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem(LIBRARY_SHELF_KEY, serializeLibraryShelf(shelf.value))
      window.localStorage.setItem(LIBRARY_SHELF_OWNER_KEY, ownerId.value ?? 'anon')
    } catch {
      /* 隐私模式或存储已满时忽略 */
    }
  }

  function initLocal() {
    try {
      shelf.value = parseLibraryShelf(window.localStorage.getItem(LIBRARY_SHELF_KEY))
      const storedOwner = window.localStorage.getItem(LIBRARY_SHELF_OWNER_KEY)
      ownerId.value = storedOwner && storedOwner !== 'anon' ? storedOwner : null
      if (!storedOwner) window.localStorage.setItem(LIBRARY_SHELF_OWNER_KEY, 'anon')
    } catch {
      shelf.value = emptyLibraryShelf()
      ownerId.value = null
    }
  }

  function disposeAccountShelf() {
    syncGeneration += 1
    if (pushTimer) {
      clearTimeout(pushTimer)
      pushTimer = null
    }
    syncing.value = false
    const hadAccountShelf = Boolean(ownerId.value)
    ownerId.value = null
    syncedUserId.value = null
    pulledAt.value = 0
    syncMode.value = 'local'
    syncError.value = ''
    if (hadAccountShelf) {
      shelf.value = emptyLibraryShelf()
      try {
        window.localStorage.removeItem(LIBRARY_SHELF_KEY)
        window.localStorage.setItem(LIBRARY_SHELF_OWNER_KEY, 'anon')
      } catch {
        /* 忽略 */
      }
    }
  }

  async function pushNow(uid: string, generation: number) {
    if (typeof window === 'undefined' || user.value?.id !== uid || ownerId.value !== uid) return
    if (generation !== syncGeneration) return
    const sent = serializeLibraryShelf(shelf.value)
    syncing.value = true
    try {
      const res = await $fetch<ShelfApiResponse>('/api/library/shelf', { method: 'PUT', body: shelf.value })
      if (generation !== syncGeneration || user.value?.id !== uid || ownerId.value !== uid) return
      const serverShelf = parseLibraryShelf(JSON.stringify(res.data.shelf))
      if (serializeLibraryShelf(shelf.value) === sent) {
        shelf.value = serverShelf
        pulledAt.value = Date.now()
        persistLocal()
      } else if (pushTimer === null) {
        // 上传期间本地又改了：稍后再推一次
        schedulePush(uid)
      }
      syncMode.value = 'cloud'
      syncError.value = ''
    } catch (error) {
      if (generation !== syncGeneration) return
      syncError.value = errorMessage(error, '云端同步失败，已保存在本机')
    } finally {
      if (generation === syncGeneration) syncing.value = false
    }
  }

  function schedulePush(uid: string) {
    if (typeof window === 'undefined') return
    if (pushTimer) clearTimeout(pushTimer)
    const generation = syncGeneration
    pushTimer = setTimeout(() => {
      pushTimer = null
      void pushNow(uid, generation)
    }, DEBOUNCE_MS)
  }

  async function runSync(uid: string | null) {
    if (typeof window === 'undefined') return
    const generation = ++syncGeneration
    const isCurrent = () => generation === syncGeneration && (user.value?.id ?? null) === uid

    if (!uid) {
      if (ownerId.value) disposeAccountShelf()
      else {
        syncing.value = false
        syncMode.value = 'local'
        syncError.value = ''
      }
      syncedUserId.value = null
      pulledAt.value = 0
      return
    }
    const previousOwner = ownerId.value
    const localShelf = shelf.value
    syncing.value = true
    syncError.value = ''
    try {
      const res = await $fetch<ShelfApiResponse>('/api/library/shelf')
      if (!isCurrent()) return
      const remoteExists = Boolean(res.data.exist)
      const remoteShelf = parseLibraryShelf(JSON.stringify(res.data.shelf))
      let nextShelf: LibraryShelf
      let shouldPush = false
      if (previousOwner === uid) {
        if (remoteExists) {
          nextShelf = remoteShelf
        } else {
          nextShelf = localShelf
          shouldPush = !isEmptyShelf(localShelf)
        }
      } else if (previousOwner === null) {
        if (remoteExists) {
          nextShelf = mergeLibraryShelf(localShelf, remoteShelf)
          shouldPush = true
        } else {
          nextShelf = localShelf
          shouldPush = !isEmptyShelf(localShelf)
        }
      } else {
        // 本机残留的是另一个账号的书架：不合并，直接切到当前账号云端数据
        nextShelf = remoteExists ? remoteShelf : emptyLibraryShelf()
      }
      if (shouldPush) {
        const putRes = await $fetch<ShelfApiResponse>('/api/library/shelf', { method: 'PUT', body: nextShelf })
        if (!isCurrent()) return
        nextShelf = parseLibraryShelf(JSON.stringify(putRes.data.shelf))
      }
      shelf.value = nextShelf
      ownerId.value = uid
      syncedUserId.value = uid
      pulledAt.value = Date.now()
      syncMode.value = 'cloud'
      syncError.value = ''
      persistLocal()
    } catch (error) {
      if (!isCurrent()) return
      syncError.value = errorMessage(error, '云端同步失败，已保存在本机')
      syncMode.value = previousOwner === uid ? 'cloud' : 'local'
    } finally {
      if (generation === syncGeneration) syncing.value = false
    }
  }

  async function ensureSync(force = false): Promise<void> {
    if (typeof window === 'undefined') return
    if (!authLoaded.value) {
      try {
        await refreshUser()
      } catch {
        /* 忽略，按匿名处理 */
      }
    }
    // 等待在途同步结束后，再按最新登录状态重新判断；切换账号时不能被旧请求“吃掉”这次同步
    if (syncPromise) await syncPromise
    const uid = user.value?.id ?? null
    if (!force && syncedUserId.value === uid) {
      if (!uid) return
      if (Date.now() - pulledAt.value < PULL_FRESH_MS) return
      if (pushTimer) return
    }
    const promise = runSync(uid).finally(() => {
      if (syncPromise === promise) syncPromise = null
    })
    syncPromise = promise
    await promise
  }

  function maybePushToCloud() {
    if (typeof window === 'undefined') return
    const uid = user.value?.id
    if (!uid || ownerId.value !== uid) {
      void ensureSync()
      return
    }
    schedulePush(uid)
  }

  onMounted(() => {
    if (!ready.value) {
      initLocal()
      ready.value = true
    }
    void ensureSync()
  })

  watch(
    () => [authLoaded.value, user.value?.id] as const,
    ([loaded, uid]) => {
      if (!loaded) return
      if (!uid) {
        disposeAccountShelf()
        return
      }
      void ensureSync()
    },
  )

  function toggleBook(bookId: string) {
    shelf.value = toggleShelfFavorite(shelf.value, bookId)
    persistLocal()
    maybePushToCloud()
  }

  function markChapter(bookId: string, chapterId: string, chapterTitle: string) {
    shelf.value = recordShelfReading(shelf.value, bookId, chapterId, chapterTitle)
    persistLocal()
    maybePushToCloud()
  }

  return {
    shelf,
    ready,
    syncMode,
    syncing,
    syncError,
    toggleBook,
    markChapter,
    ensureSync,
  }
}

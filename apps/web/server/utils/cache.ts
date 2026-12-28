/** 极简 TTL 内存缓存：只用于公共只读接口，避免每次请求重复做同一次统计/计算 */
export function ttlCache<T>(ttlMs: number) {
  let cached: { value: T; expiresAt: number } | null = null
  let inflight: Promise<T> | null = null

  return async (loader: () => T | Promise<T>): Promise<T> => {
    if (cached && Date.now() < cached.expiresAt) return cached.value
    if (inflight) return inflight
    inflight = Promise.resolve()
      .then(loader)
      .then((value) => {
        cached = { value, expiresAt: Date.now() + ttlMs }
        return value
      })
      .finally(() => {
        inflight = null
      })
    return inflight
  }
}

/**
 * 有界的多键 TTL + 单飞缓存：用于公共只读检索等按查询词区分的接口。
 * - 命中时刷新 LRU 顺序；过期条目按需清理；
 * - 同一 key 的并发请求只执行一次 loader；
 * - 超过 maxEntries 时淘汰最久未使用的键，避免无界占用内存。
 */
export function ttlMapCache<K, V>(ttlMs: number, maxEntries = 200) {
  const store = new Map<K, { value: V; expiresAt: number }>()
  const inflight = new Map<K, Promise<V>>()

  async function get(key: K, loader: () => V | Promise<V>): Promise<V> {
    const now = Date.now()
    const hit = store.get(key)
    if (hit) {
      if (hit.expiresAt > now) {
        store.delete(key)
        store.set(key, hit)
        return hit.value
      }
      store.delete(key)
    }
    const pending = inflight.get(key)
    if (pending) return pending
    const task = Promise.resolve()
      .then(loader)
      .then((value) => {
        store.delete(key)
        store.set(key, { value, expiresAt: Date.now() + ttlMs })
        while (store.size > maxEntries) {
          const oldest = store.keys().next().value as K | undefined
          if (oldest === undefined) break
          store.delete(oldest)
        }
        return value
      })
      .finally(() => {
        inflight.delete(key)
      })
    inflight.set(key, task)
    return task
  }

  return {
    get,
    size: () => store.size,
  }
}

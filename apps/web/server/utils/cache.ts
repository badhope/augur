import { LRUCache } from 'lru-cache'

/**
 * 有界多键 TTL + 单飞缓存：公共只读接口用。
 * - TTL、过期清理与 LRU 淘汰交给 `lru-cache`；
 * - 同 key 并发请求共享同一个 Promise（`lru-cache` 的 fetchMethod 会吞掉 reject，这里保留原错误）；
 * - 失败不写入缓存。
 */
export function ttlMapCache<K extends {}, V>(ttlMs: number, maxEntries = 200) {
  const cache = new LRUCache<K, { value: V }>({ max: maxEntries, ttl: ttlMs })
  const inflight = new Map<K, Promise<V>>()

  async function get(key: K, loader: () => V | Promise<V>): Promise<V> {
    const hit = cache.get(key)
    if (hit) return hit.value
    const pending = inflight.get(key)
    if (pending) return pending
    const task = Promise.resolve()
      .then(loader)
      .then((value) => {
        cache.set(key, { value })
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
    size: () => cache.size,
  }
}

/** 单值 TTL 缓存：等同 maxEntries = 1 的多键缓存 */
export function ttlCache<T>(ttlMs: number) {
  const cache = ttlMapCache<string, T>(ttlMs, 1)
  return (loader: () => T | Promise<T>): Promise<T> => cache.get('value', loader)
}
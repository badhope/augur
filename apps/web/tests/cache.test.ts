import { describe, expect, it } from 'vitest'
import { ttlCache, ttlMapCache } from '../server/utils/cache'

describe('ttlCache', () => {
  it('同一时间只执行一次加载并复用结果', async () => {
    let calls = 0
    const get = ttlCache(1000)
    const loader = async () => {
      calls += 1
      return { n: calls }
    }
    const [a, b] = await Promise.all([get(loader), get(loader)])
    expect(calls).toBe(1)
    expect(a).toEqual({ n: 1 })
    expect(b).toBe(a)
    const c = await get(loader)
    expect(c).toBe(a)
    expect(calls).toBe(1)
  })

  it('超过 TTL 后重新加载，失败不会缓存脏值', async () => {
    let calls = 0
    const get = ttlCache(20)
    const first = await get(async () => {
      calls += 1
      return calls
    })
    expect(first).toBe(1)
    await new Promise((resolve) => setTimeout(resolve, 35))
    const second = await get(async () => {
      calls += 1
      return calls
    })
    expect(second).toBe(2)
    await new Promise((resolve) => setTimeout(resolve, 35))

    await expect(get(async () => {
      throw new Error('boom')
    })).rejects.toThrow('boom')
    const third = await get(async () => {
      calls += 1
      return calls
    })
    expect(third).toBe(3)
  })
})

describe('ttlMapCache', () => {
  it('按 key 单飞并复用结果，过期后重新加载、失败不缓存', async () => {
    let calls = 0
    const cache = ttlMapCache<string, number>(20, 10)
    const loader = async () => {
      calls += 1
      return calls
    }
    const [a, b] = await Promise.all([cache.get('用神', loader), cache.get('用神', loader)])
    expect(calls).toBe(1)
    expect(a).toBe(1)
    expect(b).toBe(1)
    expect(await cache.get('用神', loader)).toBe(1)
    expect(await cache.get('体用', loader)).toBe(2)
    await new Promise((resolve) => setTimeout(resolve, 35))
    expect(await cache.get('用神', loader)).toBe(3)

    await expect(cache.get('坏词', async () => {
      throw new Error('boom')
    })).rejects.toThrow('boom')
    expect(await cache.get('坏词', loader)).toBe(4)
  })

  it('超过上限时淘汰最久未使用的 key，命中会刷新使用顺序', async () => {
    const cache = ttlMapCache<string, string>(60_000, 2)
    await cache.get('a', () => 'A')
    await cache.get('b', () => 'B')
    // 再次访问 a，使其成为最近使用；插入 c 时应淘汰 b
    expect(await cache.get('a', () => 'X')).toBe('A')
    await cache.get('c', () => 'C')
    expect(cache.size()).toBe(2)
    // c 写入后只淘汰最久未用的 b，a 与 c 仍命中
    expect(await cache.get('a', () => 'X')).toBe('A')
    expect(await cache.get('c', () => 'X')).toBe('C')
    let reloaded = 0
    expect(await cache.get('b', () => {
      reloaded += 1
      return 'B2'
    })).toBe('B2')
    expect(reloaded).toBe(1)
  })
})

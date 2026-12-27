import { describe, expect, it } from 'vitest'
import {
  emptyLibraryShelf,
  parseLibraryShelf,
  recentShelfReadings,
  recordShelfReading,
  serializeLibraryShelf,
  toggleShelfFavorite,
} from '../app/utils/libraryShelf'

describe('本地书架与阅读进度', () => {
  it('损坏或非法数据回退为空书架，过滤坏条目', () => {
    expect(parseLibraryShelf(null)).toEqual(emptyLibraryShelf())
    expect(parseLibraryShelf('not json')).toEqual(emptyLibraryShelf())
    const parsed = parseLibraryShelf(
      JSON.stringify({
        favorites: ['suwen', 'suwen', 123, ''],
        progress: {
          suwen: { chapterId: 'ch1', chapterTitle: '上古天真论', updatedAt: 100 },
          bad: { chapterId: 'ch1', chapterTitle: 'bad', updatedAt: 'yesterday' },
        },
      }),
    )
    expect(parsed.favorites).toEqual(['suwen'])
    expect(Object.keys(parsed.progress)).toEqual(['suwen'])
  })

  it('收藏可切换且去重', () => {
    let shelf = emptyLibraryShelf()
    shelf = toggleShelfFavorite(shelf, 'suwen')
    shelf = toggleShelfFavorite(shelf, 'meihua-yishu')
    expect(shelf.favorites).toEqual(['meihua-yishu', 'suwen'])
    shelf = toggleShelfFavorite(shelf, 'suwen')
    expect(shelf.favorites).toEqual(['meihua-yishu'])
  })

  it('阅读进度按时间倒序保留，并限制最近书目数量', () => {
    let shelf = emptyLibraryShelf()
    for (let i = 0; i < 20; i += 1) shelf = recordShelfReading(shelf, `book-${i}`, 'ch1', '第一篇', 1000 + i)
    expect(Object.keys(shelf.progress)).toHaveLength(16)
    const recent = recentShelfReadings(shelf, 2)
    expect(recent.map((item) => item.bookId)).toEqual(['book-19', 'book-18'])
  })

  it('序列化与解析可往返', () => {
    let shelf = emptyLibraryShelf()
    shelf = toggleShelfFavorite(shelf, 'suwen')
    shelf = recordShelfReading(shelf, 'suwen', 'ch1', '上古天真论', 12345)
    expect(parseLibraryShelf(serializeLibraryShelf(shelf))).toEqual(shelf)
  })
})

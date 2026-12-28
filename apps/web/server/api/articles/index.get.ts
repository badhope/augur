import { getDb, articles, eq, asc } from '@augur/db'
import { seedArticlesIfNeeded } from '../../utils/articles'
import { apiOk } from '../../utils/response'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'cache-control', 'public, max-age=300, stale-while-revalidate=3600')
  seedArticlesIfNeeded()
  const query = getQuery(event)
  const category = String(query.category ?? '').trim()
  const q = String(query.q ?? '').trim()
  const db = getDb()
  const publishedRows = db.select().from(articles).where(eq(articles.published, true)).orderBy(asc(articles.sort)).all()
  const categories = ['全部', ...new Set(publishedRows.map((row) => row.category))]
  let rows = publishedRows
  if (category && category !== '全部') rows = rows.filter((row) => row.category === category)
  if (q) {
    const needle = q.toLowerCase()
    rows = rows.filter(
      (row) =>
        row.title.toLowerCase().includes(needle) ||
        row.summary.toLowerCase().includes(needle) ||
        row.content.toLowerCase().includes(needle),
    )
  }
  
  return apiOk({
    categories,
    items: rows.map((row) => ({
      slug: row.slug,
      title: row.title,
      subtitle: row.subtitle,
      category: row.category,
      summary: row.summary,
      readMinutes: row.readMinutes,
      updatedAt: row.updatedAt.toISOString(),
    })),
  })
})
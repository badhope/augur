import { SitemapStream, streamToPromise } from 'sitemap'
import { getManifest } from '@augur/core'
import { KNOWLEDGE_ENTRIES } from '@augur/shared'
import { getDb, articles, eq } from '@augur/db'
import { seedArticlesIfNeeded } from '../utils/articles'
import { installCorpusReader } from '../utils/corpus'

const STATIC_PATHS = ['/', '/divine', '/oracle', '/chart', '/library', '/knowledge', '/graph', '/masters', '/articles', '/about']

interface SitemapEntry {
  url: string
  lastmod?: string
}

/** 站点地图：静态入口、已发布文章、十二部典籍与全部章节；私有页不进 sitemap */
export default defineEventHandler(async (event) => {
  setHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  setHeader(event, 'Cache-Control', 'public, max-age=3600')
  const config = useRuntimeConfig(event)
  const base = String(config.public.siteUrl || 'https://augur.badhope.top').replace(/\/+$/, '')

  const entries: SitemapEntry[] = STATIC_PATHS.map((path) => ({ url: path }))
  try {
    seedArticlesIfNeeded()
    const rows = getDb().select({ slug: articles.slug, updatedAt: articles.updatedAt }).from(articles).where(eq(articles.published, true)).all()
    for (const row of rows) {
      entries.push({ url: `/articles/${encodeURIComponent(row.slug)}`, lastmod: row.updatedAt.toISOString().slice(0, 10) })
    }
  } catch (error) {
    console.error('[sitemap] 读取文章失败：', error)
  }
  try {
    installCorpusReader()
    const manifest = await getManifest()
    for (const book of manifest.books) {
      entries.push({ url: `/library/${encodeURIComponent(book.id)}` })
      for (const file of book.files) {
        for (const chapter of file.chapters) {
          entries.push({ url: `/library/${encodeURIComponent(book.id)}/${encodeURIComponent(chapter.id)}` })
        }
      }
    }
  } catch (error) {
    console.error('[sitemap] 读取典籍目录失败：', error)
  }

  for (const entry of KNOWLEDGE_ENTRIES) {
    entries.push({ url: `/knowledge/${encodeURIComponent(entry.slug)}` })
  }

  const stream = new SitemapStream({ hostname: base })
  for (const entry of entries) stream.write(entry)
  stream.end()
  return (await streamToPromise(stream)).toString()
})
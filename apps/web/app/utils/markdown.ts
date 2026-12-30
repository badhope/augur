import escapeHtmlLib from 'escape-html'
import { Marked, Renderer } from 'marked'

/**
 * 文章 Markdown 渲染：用 marked 解析常见的标题、段落、列表、引用、强调与链接，
 * 再通过安全渲染器转义所有原始 HTML，并拦截非 http(s)/mailto/站内相对地址的链接。
 */
function safeHref(href: string | null | undefined): string | null {
  const raw = (href ?? '').trim()
  if (!raw || raw.startsWith('//')) return null
  // 含协议头（scheme:）时只允许 http / https / mailto；其余视为站内相对地址
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^(https?:|mailto:)/i.test(raw)) return null
  return raw
}

const renderer = new Renderer()
renderer.html = ({ text }) => escapeHtmlLib(text)
renderer.link = function (this: Renderer, { href, title, tokens, text }) {
  const content = tokens ? this.parser.parseInline(tokens) : escapeHtmlLib(text)
  const safe = safeHref(href)
  if (!safe) return content
  const titleAttr = title ? ` title="${escapeHtmlLib(title)}"` : ''
  return `<a href="${escapeHtmlLib(safe)}"${titleAttr}>${content}</a>`
}
renderer.image = function ({ href, title, text }) {
  const safe = safeHref(href)
  if (!safe) return escapeHtmlLib(text || '')
  const titleAttr = title ? ` title="${escapeHtmlLib(title)}"` : ''
  return `<img src="${escapeHtmlLib(safe)}" alt="${escapeHtmlLib(text || '')}"${titleAttr}>`
}

const articleMarkdown = new Marked({
  gfm: true,
  breaks: true,
  renderer,
})

export function renderArticleMarkdown(markdown: string): string {
  return articleMarkdown.parse(markdown) as string
}
/** AI 会诊长对话 Markdown 渲染缓存（M4-04）：有界 LRU，避免多轮/重渲染重复解析 */
const consultMarkdownCache = new Map<string, string>()
const CONSULT_MARKDOWN_CACHE_MAX = 120

export function renderArticleMarkdownCached(markdown: string): string {
  const key = String(markdown ?? '')
  const cached = consultMarkdownCache.get(key)
  if (cached !== undefined) {
    consultMarkdownCache.delete(key)
    consultMarkdownCache.set(key, cached)
    return cached
  }
  const html = renderArticleMarkdown(key)
  consultMarkdownCache.set(key, html)
  if (consultMarkdownCache.size > CONSULT_MARKDOWN_CACHE_MAX) {
    const oldest = consultMarkdownCache.keys().next().value
    if (oldest !== undefined) consultMarkdownCache.delete(oldest)
  }
  return html
}

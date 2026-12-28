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
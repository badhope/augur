import escapeHtmlLib from 'escape-html'
import escapeStringRegexp from 'escape-string-regexp'

/** HTML 转义，避免把检索片段或关键词当作标签注入 */
export function escapeSearchHtml(value: string): string {
  return escapeHtmlLib(value)
}

export function escapeSearchRegExp(value: string): string {
  return escapeStringRegexp(value)
}

/**
 * 将典籍检索片段当前命中词包上 <mark>。
 * 在原始文本上定位命中区间，再对未命中的片段与命中词分别转义后拼装，
 * 避免先转义导致关键词（如 amp / quot）命中 &amp; / &quot; 实体内部而破坏 HTML。
 */
export function highlightSearchSnippet(text: string, keyword: string): string {
  const raw = String(text ?? '')
  const clean = String(keyword ?? '').trim()
  if (!clean) return escapeSearchHtml(raw)
  let regex: RegExp
  try {
    regex = new RegExp(escapeSearchRegExp(clean), 'gi')
  } catch {
    return escapeSearchHtml(raw)
  }
  const out: string[] = []
  let cursor = 0
  for (const match of raw.matchAll(regex)) {
    const start = match.index ?? 0
    const hit = match[0]
    if (!hit) continue
    if (start > cursor) out.push(escapeSearchHtml(raw.slice(cursor, start)))
    out.push(`<mark>${escapeSearchHtml(hit)}</mark>`)
    cursor = start + hit.length
  }
  if (cursor < raw.length) out.push(escapeSearchHtml(raw.slice(cursor)))
  return out.join('')
}
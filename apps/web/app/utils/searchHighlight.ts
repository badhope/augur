/** HTML 转义，避免把检索片段或关键词当作标签注入 */
export function escapeSearchHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function escapeSearchRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** 将典籍检索片段当前命中词包上 <mark>；先转义片段与关键词，再注入高亮标签 */
export function highlightSearchSnippet(text: string, keyword: string): string {
  const safe = escapeSearchHtml(text)
  const clean = keyword.trim()
  if (!clean) return safe
  const safeKeyword = escapeSearchHtml(clean)
  try {
    return safe.replace(new RegExp(escapeSearchRegExp(safeKeyword), 'gi'), (match) => `<mark>${match}</mark>`)
  } catch {
    return safe
  }
}

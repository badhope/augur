/** AI 会诊工具名中文映射（Mastra tool key 与对外 tool id 两组都兼容） */
export const CONSULT_TOOL_LABELS: Record<string, string> = {
  'calculate-bazi': '复核子平八字',
  baziTool: '复核子平八字',
  'calculate-ziwei': '复核紫微斗数',
  ziweiTool: '复核紫微斗数',
  'calculate-meihua': '复核梅花卦',
  meihuaTool: '复核梅花卦',
  'search-classics': '查阅古籍原文',
  corpusTool: '查阅古籍原文',
}

export function consultToolLabel(name: string): string {
  if (!name) return '调用工具'
  return CONSULT_TOOL_LABELS[name] ?? `调用 ${name}`
}

/** DefaultChatTransport 在非 2xx 时把响应文本塞进 Error.message，这里解析 Augur 标准错误包 */
export function parseConsultError(raw: string | null | undefined, fallback = 'AI 会诊暂时不可用，两位先生的确定性会诊仍可继续阅读。'): string {
  const text = String(raw ?? '').trim()
  if (!text) return fallback
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as { data?: { message?: string }; message?: string; code?: string }
      const message = parsed?.data?.message || parsed?.message
      if (message) return message
    } catch {
      /* 保留原文 */
    }
  }
  return text.length > 220 ? `${text.slice(0, 220)}…` : text
}

/** 把 UIMessage.parts 里最后一个 reset 之前的旧尝试过滤掉，避免回退模型时旧文本残留 */
export function sliceConsultPartsAfterReset<T extends { type: string }>(parts: T[]): T[] {
  let start = 0
  parts.forEach((part, index) => {
    if (part.type === 'data-consult-reset') start = index + 1
  })
  return parts.slice(start)
}

/** 清洗选中文字：保留段落换行、去掉行尾空白，超长按 300 字省略 */
export function normalizeConsultQuote(raw: string, maxChars = 300): string {
  const lines = String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/g, '').trim())
    .filter((line) => line.length > 0)
  let text = lines.join('\n').trim()
  if (text.length > maxChars) text = `${text.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`
  return text
}

export function formatConsultQuoteBlock(quote: string): string {
  return quote
    .split('\n')
    .map((line) => (line.trim() ? `> ${line.trim()}` : '>'))
    .join('\n')
}

/**
 * 把选中的会诊原文以 Markdown 引用块追加到追问输入框。
 * 超过 1000 字上限时自动缩短引用；仍放不下返回 null（由页面提示用户精简）。
 */
export function appendConsultQuote(current: string, rawQuote: string, maxLength = 1000): string | null {
  const quote = normalizeConsultQuote(rawQuote)
  if (!quote) return current
  const prefix = current.trim() ? `${current.replace(/\s+$/g, '')}\n\n` : ''
  const build = (text: string) => `${prefix}${formatConsultQuoteBlock(text)}`
  let candidate = build(quote)
  if (candidate.length <= maxLength) return candidate
  let shortened = quote
  while (shortened.length > 4 && build(shortened).length > maxLength) {
    shortened = shortened
      .slice(0, Math.max(4, Math.floor(shortened.length * 0.8)))
      .replace(/[，,。.、；;：:\-\s]+$/g, '')
  }
  if (shortened.length < 4) return null
  candidate = build(`${shortened}…`)
  return candidate.length <= maxLength ? candidate : null
}

/** 从用户追问文本中拆出 Markdown 引用块与正文（用于气泡展示） */
export function extractQuotedFollowup(text: string): { quotes: string[]; body: string } {
  const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n')
  const quotes: string[] = []
  const rest: string[] = []
  let current: string[] = []
  const flush = () => {
    if (!current.length) return
    const block = current.join('\n').trim()
    if (block) quotes.push(block)
    current = []
  }
  for (const line of lines) {
    const match = line.match(/^\s*>\s?(.*)$/)
    if (match) {
      current.push(match[1] ?? '')
    } else {
      flush()
      rest.push(line)
    }
  }
  flush()
  return { quotes, body: rest.join('\n').trim() }
}

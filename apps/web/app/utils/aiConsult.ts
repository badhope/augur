/** AI 会诊工具名中文映射（Mastra tool key 与对外 tool id 两组都兼容） */
export const CONSULT_TOOL_LABELS: Record<string, string> = {
  'calculate-bazi': '复核子平八字',
  baziTool: '复核子平八字',
  'calculate-ziwei': '复核紫微斗数',
  ziweiTool: '复核紫微斗数',
  'calculate-meihua': '复核梅花卦',
  meihuaTool: '复核梅花卦',
  'calculate-qimen': '复核奇门局',
  qimenTool: '复核奇门局',
  'calculate-liuren': '复核大六壬课',
  liurenTool: '复核大六壬课',
  'calculate-xiangfa': '复核文字观察',
  xiangfaTool: '复核文字观察',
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

export function formatConsultQuoteBlock(quote: string, source = ''): string {
  const block = quote
    .split('\n')
    .map((line) => (line.trim() ? `> ${line.trim()}` : '>'))
    .join('\n')
  const label = normalizeConsultQuote(source, 40).replace(/\n/g, ' ')
  return label ? `> 【来源：${label}】\n${block}` : block
}

/**
 * 把选中的会诊原文以 Markdown 引用块追加到追问输入框。
 * 超过 1000 字上限时自动缩短引用；仍放不下返回 null（由页面提示用户精简）。
 */
export function appendConsultQuote(current: string, rawQuote: string, maxLength = 1000, source = ''): string | null {
  const quote = normalizeConsultQuote(rawQuote)
  if (!quote) return current
  const prefix = current.trim() ? `${current.replace(/\s+$/g, '')}\n\n` : ''
  const build = (text: string) => `${prefix}${formatConsultQuoteBlock(text, source)}`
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

/** 同一追问（以 user 消息 id 为锚）最多保留的回答版本数 */
export const MAX_CONSULT_BRANCH_VERSIONS = 8

/**
 * 把一个回答版本并入分支表：按 id 去重、保持时间顺序、超出上限时丢弃最旧版本。
 * 返回新对象（无变化时可能返回原引用）。
 */
export function mergeConsultBranchVersion<T extends { id: string }>(
  branches: Record<string, T[]>,
  anchorId: string,
  message: T,
  maxVersions = MAX_CONSULT_BRANCH_VERSIONS,
): Record<string, T[]> {
  if (!anchorId) return branches
  const existing = branches[anchorId] ?? []
  if (existing.some((item) => item.id === message.id)) return branches
  const next = [...existing, message]
  if (next.length > maxVersions) next.splice(0, next.length - maxVersions)
  return { ...branches, [anchorId]: next }
}

/** 在消息数组里把指定 id 的消息替换为另一个版本（找不到时原样返回） */
export function replaceConsultBranchMessage<T extends { id: string }>(messages: T[], messageId: string, replacement: T): T[] {
  const index = messages.findIndex((message) => message.id === messageId)
  if (index < 0) return messages
  const next = [...messages]
  next[index] = replacement
  return next
}

/**
 * 把会诊 Markdown 转成适合浏览器语音朗读的纯文本：去掉代码块/标记/链接/表格符号，
 * 保留中文标点与段落停顿，避免朗读出 `##`、`**` 等符号。
 */
export function stripMarkdownForSpeech(markdown: string): string {
  let text = String(markdown ?? '').replace(/\r\n/g, '\n')
  text = text.replace(/```[\s\S]*?```/g, ' ')
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '')
  text = text.replace(/^\s*>\s?/gm, '')
  text = text.replace(/^\s*[-*+]\s+/gm, '')
  text = text.replace(/^\s*\d+[.)、]\s+/gm, '')
  text = text.replace(/^\s*([-*_])\s*\1\s*\1[\s\S]*?$/gm, '')
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1')
  text = text.replace(/__([^_]+)__/g, '$1')
  text = text.replace(/\*([^*\n]+)\*/g, '$1')
  text = text.replace(/`([^`]+)`/g, '$1')
  text = text.replace(/^\s*\|?[-:| ]+\|?\s*$/gm, '')
  text = text.replace(/\|/g, '，')
  text = text.replace(/\n{2,}/g, '\n')
  text = text.replace(/[ \t]{2,}/g, ' ')
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, 6000)
}

/** 流式期间追问排队上限（复用自 Badseed Chat 运行中排队设计，按 Augur 追问场景重写） */
export const MAX_CONSULT_QUEUE = 3

export function enqueueConsultQueue<T>(queue: T[], item: T, max = MAX_CONSULT_QUEUE): T[] {
  if (queue.length >= max) return queue
  return [...queue, item]
}

export function dequeueConsultQueue<T>(queue: T[]): { next: T | null; rest: T[] } {
  if (!queue.length) return { next: null, rest: queue }
  const [next, ...rest] = queue
  return { next: next ?? null, rest }
}

export function removeConsultQueueItem<T extends { id: string }>(queue: T[], id: string): T[] {
  const next = queue.filter((item) => item.id !== id)
  return next.length === queue.length ? queue : next
}

/**
 * 多轮会诊上下文强制压缩（M1-04）。
 * 确定性截断/要点合并，不额外调用模型；用于控制多轮历史与证据预算。
 */
export interface ConsultHistoryItem {
  role: 'user' | 'assistant'
  text: string
}

export interface CompressedHistory {
  history: Array<{ role: 'user' | 'assistant'; text: string; summarized?: boolean }>
  rawCount: number
  rawChars: number
  usedChars: number
  compressed: boolean
  summary: string
}

export const CONSULT_HISTORY_MAX_MESSAGES = 8
export const CONSULT_HISTORY_MAX_CHARS = 9000
export const CONSULT_HISTORY_KEEP_RECENT = 3
export const CONSULT_HISTORY_ITEM_CHARS = 1400
export const CONSULT_HISTORY_SUMMARY_CHARS = 1200

function normalize(text: string): string {
  return String(text ?? '').replace(/\s+/g, ' ').trim()
}

export function compressConsultHistory(
  history: ConsultHistoryItem[],
  options: { maxMessages?: number; maxChars?: number; keepRecent?: number; itemChars?: number; summaryChars?: number } = {},
): CompressedHistory {
  const maxMessages = options.maxMessages ?? CONSULT_HISTORY_MAX_MESSAGES
  const maxChars = options.maxChars ?? CONSULT_HISTORY_MAX_CHARS
  const keepRecent = options.keepRecent ?? CONSULT_HISTORY_KEEP_RECENT
  const itemChars = options.itemChars ?? CONSULT_HISTORY_ITEM_CHARS
  const summaryChars = options.summaryChars ?? CONSULT_HISTORY_SUMMARY_CHARS
  const source = (Array.isArray(history) ? history : []).filter(
    (item) => item && (item.role === 'user' || item.role === 'assistant') && typeof item.text === 'string' && item.text.trim(),
  )
  const rawChars = source.reduce((sum, item) => sum + Math.min(item.text.length, itemChars), 0)
  if (source.length <= maxMessages && rawChars <= maxChars) {
    const kept = source.map((item) => ({ role: item.role, text: item.text.slice(0, itemChars) }))
    return {
      history: kept,
      rawCount: source.length,
      rawChars,
      usedChars: kept.reduce((sum, item) => sum + item.text.length, 0),
      compressed: false,
      summary: '',
    }
  }
  const recentCount = Math.min(Math.max(1, keepRecent), source.length)
  const recent = source.slice(-recentCount).map((item) => ({ role: item.role, text: item.text.slice(0, itemChars) }))
  const earlier = source.slice(0, -recentCount)
  const summaryLines: string[] = []
  let summaryUsed = 0
  for (const item of earlier) {
    const prefix = item.role === 'user' ? '用户' : 'AI'
    const compact = normalize(item.text).slice(0, 180)
    const line = `- ${prefix}：${compact}${normalize(item.text).length > 180 ? '…' : ''}`
    if (summaryUsed + line.length + 1 > summaryChars) break
    summaryLines.push(line)
    summaryUsed += line.length + 1
  }
  const summary = summaryLines.length
    ? `更早 ${summaryLines.length} 条历史已压缩为要点：\n${summaryLines.join('\n')}`
    : ''
  const compressedHistory = summary
    ? [{ role: 'user' as const, text: summary, summarized: true }, ...recent]
    : recent
  const usedChars = compressedHistory.reduce((sum, item) => sum + item.text.length, 0)
  return {
    history: compressedHistory,
    rawCount: source.length,
    rawChars,
    usedChars,
    compressed: true,
    summary,
  }
}

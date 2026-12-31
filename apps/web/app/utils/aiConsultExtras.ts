/**
 * AI 会诊交互增强纯函数（M2-01/02/03/04/05/06）：
 * 搜索计数、Markdown 大纲提取、改写预设、文本附件校验、会话摘要与主题标签。
 */
import { marked, type Token } from 'marked'
import { extractQuotedFollowup } from './aiConsult'

export type ConsultRewriteMode = 'concise' | 'expand' | 'actions' | 'verify'

export const CONSULT_REWRITE_PRESETS: Array<{ mode: ConsultRewriteMode; label: string; hint: string }> = [
  { mode: 'concise', label: '更简洁', hint: '压缩到 200–380 字，只留核心判断与关键行动' },
  { mode: 'expand', label: '更展开', hint: '展开依据与落地步骤（700–1100 字）' },
  { mode: 'actions', label: '列成行动清单', hint: '按本周 / 本月 / 三个月内分阶段列出动作' },
  { mode: 'verify', label: '只留验证点', hint: '只保留可在未来回填应验簿的观察点' },
]

export const CONSULT_REWRITE_LABEL: Record<ConsultRewriteMode, string> = Object.fromEntries(
  CONSULT_REWRITE_PRESETS.map((item) => [item.mode, item.label]),
) as Record<ConsultRewriteMode, string>

/** 会话内查找：清洗关键词（压缩空白，限制 60 字） */
export function normalizeConsultSearchQuery(raw: string): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
}

/** 统计一段文本中关键词出现次数（不区分大小写，空查询返回 0） */
export function countConsultMatches(text: string, rawQuery: string): number {
  const query = normalizeConsultSearchQuery(rawQuery).toLowerCase()
  if (!query) return 0
  const haystack = String(text ?? '').toLowerCase()
  let count = 0
  let from = 0
  for (;;) {
    const index = haystack.indexOf(query, from)
    if (index < 0) break
    count += 1
    from = index + Math.max(1, query.length)
  }
  return count
}

/** 按消息列表统计命中的轮次与总命中数（搜索 U 项） */
export function findConsultSearchTurnIndexes(texts: string[], rawQuery: string): { turns: number[]; total: number } {
  const query = normalizeConsultSearchQuery(rawQuery)
  if (!query) return { turns: [], total: 0 }
  const turns: number[] = []
  let total = 0
  texts.forEach((text, index) => {
    const hits = countConsultMatches(text, query)
    if (hits > 0) {
      turns.push(index)
      total += hits
    }
  })
  return { turns, total }
}

export interface MarkdownHeading {
  level: 2 | 3
  text: string
  index: number
}

/** 把行内 Markdown token 还原为纯文本（保留文字、丢弃链接地址与标记符号） */
function markdownInlineText(tokens: Token[]): string {
  return tokens
    .map((token) => {
      if ('tokens' in token && Array.isArray(token.tokens)) return markdownInlineText(token.tokens)
      if (token.type === 'br') return ' '
      if (token.type === 'html' || token.type === 'space' || token.type === 'hr') return ''
      return typeof (token as { text?: unknown }).text === 'string' ? String((token as { text: string }).text) : ''
    })
    .join('')
}

/** 从 Markdown 提取 h2/h3 标题（交给 marked 词法分析，缩进代码块 / ~~~ 围栏里的 # 行不会误判） */
export function extractMarkdownHeadings(markdown: string, max = 16): MarkdownHeading[] {
  const headings: MarkdownHeading[] = []
  const tokens = marked.lexer(String(markdown ?? '').replace(/\r\n/g, '\n'))
  for (const token of tokens) {
    if (token.type !== 'heading') continue
    if (token.depth !== 2 && token.depth !== 3) continue
    const text = markdownInlineText(token.tokens ?? []).trim()
    if (!text) continue
    headings.push({ level: token.depth, text: text.slice(0, 60), index: headings.length })
    if (headings.length >= max) break
  }
  return headings
}

/** 把回答按标题切成大纲（无标题时返回空，不生成占位项） */
export function hasLongAnswerOutline(markdown: string): boolean {
  return String(markdown ?? '').length >= 600 || extractMarkdownHeadings(markdown).length >= 2
}

export const CONSULT_ATTACHMENT_MAX_CHARS = 20_000
export const CONSULT_ATTACHMENT_MAX_COUNT = 2
export const CONSULT_ATTACHMENT_EXTENSIONS = ['.txt', '.md', '.markdown']

export interface ConsultAttachment {
  name: string
  text: string
}

export type AttachmentValidation =
  | { ok: true; attachment: ConsultAttachment; chars: number }
  | { ok: false; error: string }

/** 检测 C0 控制字符（保留 \t \n \r），避免把二进制文件当纯文本附件 */
function hasBinaryControlChars(text: string): boolean {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index)
    if (code <= 8 || code === 11 || code === 12 || (code >= 14 && code <= 31)) return true
  }
  return false
}

/** 校验 TXT/MD 纯文本附件：扩展名、大小、空内容、二进制控制字符、总计 20KB 上限 */
export function validateConsultAttachment(
  input: { name: string; size?: number; text: string },
  existing: ConsultAttachment[] = [],
): AttachmentValidation {
  const name = String(input.name ?? '').trim()
  if (!name) return { ok: false, error: '附件缺少文件名' }
  if (name.length > 120) return { ok: false, error: '附件名过长（最多 120 字）' }
  const lower = name.toLowerCase()
  if (!CONSULT_ATTACHMENT_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return { ok: false, error: '仅支持 TXT / Markdown（.txt / .md）纯文本附件' }
  }
  if (typeof input.size === 'number' && input.size > CONSULT_ATTACHMENT_MAX_CHARS) {
    return { ok: false, error: '单个附件请控制在 20KB 以内' }
  }
  let text = String(input.text ?? '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  if (!text.trim()) return { ok: false, error: '附件内容为空' }
  if (hasBinaryControlChars(text)) {
    return { ok: false, error: '附件看起来包含二进制内容，仅支持纯文本 TXT / MD' }
  }
  if (text.length > CONSULT_ATTACHMENT_MAX_CHARS) {
    return { ok: false, error: '单个附件请控制在 20KB（20,000 字）以内' }
  }
  if (existing.length >= CONSULT_ATTACHMENT_MAX_COUNT) {
    return { ok: false, error: `最多附带 ${CONSULT_ATTACHMENT_MAX_COUNT} 个附件` }
  }
  const total = existing.reduce((sum, item) => sum + item.text.length, 0) + text.length
  if (total > CONSULT_ATTACHMENT_MAX_CHARS) {
    return { ok: false, error: '附件总大小请控制在 20KB 以内' }
  }
  return { ok: true, attachment: { name, text }, chars: text.length }
}

import { buildConsultSummary as buildSharedConsultSummary, type ConsultSummary } from '@augur/shared'

export type { ConsultSummary }

/** 确定性会话摘要：委托共享实现（服务端快照与导出共用同一口径） */
export function buildConsultSummary(question: string, answerTexts: string[] = [], domain?: string): ConsultSummary {
  return buildSharedConsultSummary(question, answerTexts, domain)
}

/** 从追问文本拆出引用来源（兼容旧消息） */
export function parseConsultQuotesWithSource(text: string): { items: Array<{ source: string; text: string }>; body: string } {
  const parsed = extractQuotedFollowup(text)
  // extractQuotedFollowup 已拆出引用块；来源行以「【来源：...】」开头，被拆进 quotes 中，这里再解析
  const items: Array<{ source: string; text: string }> = []
  let pendingSource = ''
  for (const quote of parsed.quotes) {
    const lines = quote.split('\n')
    let source = pendingSource
    const first = lines[0]?.trim() ?? ''
    const m = first.match(/^【来源：(.+?)】$/)
    if (m) {
      source = m[1]!
      lines.shift()
    }
    const body = lines.join('\n').trim()
    if (body) {
      items.push({ source, text: body })
      pendingSource = ''
    } else if (source) {
      pendingSource = source
    }
  }
  if (!items.length && parsed.quotes.length) {
    for (const quote of parsed.quotes) items.push({ source: '', text: quote })
  }
  return { items, body: parsed.body }
}

/** K1（Astra 吸收）：模型实测表现简短标签；无样本或冷却中不展示速度，避免误导 */
export function formatConsultModelStats(state?: {
  status?: string
  stats?: { attempts?: number; avgDurationMs?: number; successRate?: number } | null
} | null): string {
  if (!state) return ''
  if (state.status === 'cooldown') return '冷却中 · 可选强制重试'
  const attempts = Number(state.stats?.attempts ?? 0)
  if (!Number.isFinite(attempts) || attempts <= 0) return ''
  const avg = Math.max(0, Number(state.stats?.avgDurationMs ?? 0))
  const rate = Math.min(1, Math.max(0, Number(state.stats?.successRate ?? 0)))
  const seconds = avg >= 1000 ? `${(avg / 1000).toFixed(1)}s` : `${Math.round(avg)}ms`
  return `实测均 ${seconds} · 成功率 ${Math.round(rate * 100)}%`
}

/** K3（Badseed offlineCache）：追问草稿按报告缓存在 sessionStorage，刷新可恢复 */
export function consultDraftStorageKey(readingId: string): string {
  return `augur-ai-consult-draft:${String(readingId || '').slice(0, 120)}`
}

/** K4（Badseed Memory / StudyFlow 长期记忆）：本机长期背景速记 */
export const CONSULT_CONTEXT_NOTE_MAX = 500
export const CONSULT_CONTEXT_NOTES_MAX = 8

export interface ConsultContextNote {
  id: string
  text: string
  enabled: boolean
}

export function consultContextNotesStorageKey(): string {
  return 'augur-ai-consult-context-notes'
}

/** 清洗本机背景速记：最多 8 条、每条 ≤500 字，去重去空，非法数据静默丢弃 */
export function sanitizeConsultContextNotes(raw: unknown): ConsultContextNote[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: ConsultContextNote[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const text = String(record.text ?? '').replace(/\s+/g, ' ').trim().slice(0, CONSULT_CONTEXT_NOTE_MAX)
    if (!text || seen.has(text)) continue
    seen.add(text)
    const id = String(record.id ?? '').trim().slice(0, 80) || `note-${out.length + 1}`
    out.push({ id, text, enabled: record.enabled !== false })
    if (out.length >= CONSULT_CONTEXT_NOTES_MAX) break
  }
  return out
}

/** 把已启用的背景速记拼成模型 context 片段；没有启用项或空文本返回 '' */
export function buildConsultContextNotesText(notes: ConsultContextNote[], maxChars = 1600): string {
  if (!Array.isArray(notes)) return ''
  const enabled = notes.filter((note) => note.enabled !== false && String(note.text ?? '').trim())
  if (!enabled.length) return ''
  const joined = enabled.map((note, index) => `${index + 1}. ${String(note.text).trim()}`).join('\n')
  return joined.length > maxChars ? `${joined.slice(0, maxChars)}…` : joined
}

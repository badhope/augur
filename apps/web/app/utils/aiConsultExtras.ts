/**
 * AI 会诊交互增强纯函数（M2-01/02/03/04/05/06）：
 * 搜索计数、Markdown 大纲提取、改写预设、文本附件校验、会话摘要与主题标签。
 */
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

/** 从 Markdown 提取 h2/h3 标题（忽略代码块中的 # 行），用于长回答大纲 */
export function extractMarkdownHeadings(markdown: string, max = 16): MarkdownHeading[] {
  const lines = String(markdown ?? '').replace(/\r\n/g, '\n').split('\n')
  const headings: MarkdownHeading[] = []
  let inFence = false
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const match = line.match(/^\s*(#{2,3})\s+(.+?)\s*#*\s*$/)
    if (!match) continue
    const text = match[2]!.replace(/[*_`~]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim()
    if (!text) continue
    headings.push({ level: match[1]!.length === 2 ? 2 : 3, text: text.slice(0, 60), index: headings.length })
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
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) {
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

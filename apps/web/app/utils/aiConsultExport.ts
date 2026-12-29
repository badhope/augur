import { notesDateParts } from './notesExport'
import { extractQuotedFollowup } from './aiConsult'

export const AI_CONSULT_EXPORT_SCHEMA = 'augur.ai-consult.export.v1'

export interface ConsultExportTool {
  name: string
  label?: string
  state?: string
  input?: unknown
  output?: unknown
  errorText?: string
}

export interface ConsultExportMeta {
  mode?: string
  model?: string | null
  durationMs?: number
  hiddenReasoningChars?: number
  toolCalls?: string[]
  passageCount?: number
  fallbackUsed?: boolean
}

export interface ConsultExportMessage {
  role: 'user' | 'assistant'
  text: string
  meta?: ConsultExportMeta | null
  tools?: ConsultExportTool[]
  evidence?: unknown
  feedback?: 'up' | 'down' | null
}

export interface ConsultExportOptions {
  question: string
  feedback?: Record<string, 'up' | 'down'>
  exportedAt?: Date | string | number
  includeDetails?: boolean
}

function feedbackLabel(value?: 'up' | 'down' | null): string {
  if (value === 'up') return '有用'
  if (value === 'down') return '需要改进'
  return ''
}

function modelLabel(meta?: ConsultExportMeta | null): string {
  if (!meta) return ''
  if (meta.mode === 'local') return '本地规则整理'
  const model = String(meta.model ?? '').trim()
  if (!model) return meta.mode === 'mastra' ? 'Mastra 模型' : ''
  const short = model.split('/').pop() || model
  return meta.fallbackUsed ? `${short}（备用模型）` : short
}

function jsonBlock(value: unknown): string {
  try {
    const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
    return text.length > 4000 ? `${text.slice(0, 4000)}\n…（已截断）` : text
  } catch {
    return ''
  }
}

function evidenceMarkdown(evidence: unknown): string[] {
  if (!evidence || typeof evidence !== 'object') return []
  const data = evidence as {
    mode?: string
    evidence?: {
      facts?: Array<{ title?: string; summary?: string }>
      masters?: Array<{ name?: string; excerpt?: string }>
      passages?: Array<{ book?: string; loc?: string; text?: string }>
      context?: string
      historyCount?: number
      question?: string
      followUpQuestion?: string
    }
    budget?: { totalChars?: number; estimatedTokens?: number }
  }
  const ev = data.evidence ?? {}
  const lines: string[] = []
  if (data.mode === 'followup' || ev.followUpQuestion) lines.push('- 轮次：追问轮')
  if (ev.question) lines.push('', `**原问题**：${ev.question}`)
  if (ev.followUpQuestion) lines.push('', `**本轮追问**：${ev.followUpQuestion}`)
  if (ev.context) lines.push('', `**补充上下文**：${ev.context}`)
  if (ev.facts?.length) {
    lines.push('', '**盘面事实**')
    for (const fact of ev.facts) lines.push(`- ${fact.title ?? '盘面事实'}：${fact.summary ?? ''}`)
  }
  if (ev.masters?.length) {
    lines.push('', '**两师摘要**')
    for (const master of ev.masters) lines.push(`- ${master.name ?? '先生'}：${master.excerpt ?? ''}`)
  }
  if (ev.passages?.length) {
    lines.push('', '**古籍片段**')
    for (const passage of ev.passages) lines.push(`- 《${passage.book ?? '古籍'}》${passage.loc ? ` ${passage.loc}` : ''}：${passage.text ?? ''}`)
  }
  if (data.budget?.estimatedTokens) lines.push('', `**上下文预算**：约 ${data.budget.estimatedTokens} tokens（${data.budget.totalChars ?? 0} 字）`)
  return lines
}

/** 导出完整 AI 会诊记录为 Markdown（含原问题、多轮追问、反馈，可选工具参数/结果与证据） */
export function buildAiConsultExportMarkdown(messages: ConsultExportMessage[], options: ConsultExportOptions): string {
  const exportedAt = options.exportedAt ?? new Date()
  const stamp = notesDateParts(exportedAt)
  const includeDetails = Boolean(options.includeDetails)
  const lines: string[] = ['# Augur AI 会诊记录', '', `- 原问题：${options.question.trim()}`, `- 导出时间：${stamp.stamp}（北京时间）`]
  const assistantCount = messages.filter((message) => message.role === 'assistant').length
  lines.push(`- 对话规模：${assistantCount} 轮 AI 回复`, '')

  messages.forEach((message, index) => {
    if (message.role === 'user') {
      const { quotes, body } = extractQuotedFollowup(message.text)
      const isInitial = index === 0 && body === options.question.trim() && quotes.length === 0
      lines.push('---', '', isInitial ? '## 原问题' : '## 你的追问', '')
      for (const quote of quotes) lines.push(`> 引用会诊原文：${quote.replace(/\n/g, '\n> ')}`, '')
      if (body) lines.push(body, '')
      return
    }
    const meta = message.meta ?? null
    const metaBits: string[] = []
    const model = modelLabel(meta)
    if (model) metaBits.push(model)
    if (typeof meta?.durationMs === 'number' && meta.durationMs > 0) metaBits.push(`用时 ${(meta.durationMs / 1000).toFixed(1)}s`)
    if (meta?.toolCalls?.length) metaBits.push(`工具 ${meta.toolCalls.length} 次`)
    if (meta?.passageCount) metaBits.push(`参考古籍 ${meta.passageCount} 则`)
    lines.push('## AI 会诊', '')
    if (metaBits.length) lines.push(`> ${metaBits.join(' · ')}`, '')
    lines.push(message.text.trim() || '（无正文）', '')
    const feedback = feedbackLabel(message.feedback)
    if (feedback) lines.push(`**我的反馈**：${feedback}`, '')
    if (includeDetails) {
      if (message.tools?.length) {
        lines.push('### 工具调用与复核结果', '')
        for (const tool of message.tools) {
          lines.push(`- ${tool.label ?? tool.name}（${tool.name}）· ${tool.state ?? '已完成'}`)
          if (tool.input !== undefined) {
            const inputText = jsonBlock(tool.input)
            if (inputText) lines.push('  - 传入参数：', '', '```json', inputText, '```')
          }
          if (tool.output !== undefined) {
            const outputText = jsonBlock(tool.output)
            if (outputText) lines.push('  - 复核结果：', '', '```json', outputText, '```')
          }
          if (tool.errorText) lines.push(`  - 错误：${tool.errorText}`)
        }
        lines.push('')
      }
      const evLines = evidenceMarkdown(message.evidence)
      if (evLines.length) lines.push('### 本次证据与上下文', '', ...evLines, '')
    }
  })
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`
}

/** 导出结构化 JSON（便于脚本/归档/二次处理）；includeDetails=false 时只保留正文与反馈 */
export function buildAiConsultExportJson(messages: ConsultExportMessage[], options: ConsultExportOptions): string {
  const exportedAt = options.exportedAt ?? new Date()
  const stamp = notesDateParts(exportedAt)
  const includeDetails = Boolean(options.includeDetails)
  const payload = {
    schema: AI_CONSULT_EXPORT_SCHEMA,
    exportedAt: stamp.stamp,
    exportedAtIso: exportedAt instanceof Date ? exportedAt.toISOString() : new Date(exportedAt).toISOString(),
    question: options.question.trim(),
    includeDetails,
    feedback: options.feedback ?? {},
    messages: messages.map((message) => {
      const base: Record<string, unknown> = { role: message.role, text: message.text }
      if (message.feedback) base.feedback = message.feedback
      if (includeDetails) {
        if (message.meta) base.meta = message.meta
        if (message.tools?.length) base.tools = message.tools
        if (message.evidence) base.evidence = message.evidence
      }
      return base
    }),
  }
  return `${JSON.stringify(payload, null, 2)}\n`
}

export function aiConsultExportFilename(ext: 'md' | 'json', exportedAt: Date | string | number = new Date()): string {
  return `augur-ai-consult-${notesDateParts(exportedAt).isoDate}.${ext}`
}

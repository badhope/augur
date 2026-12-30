import escapeHtmlLib from 'escape-html'
import { notesDateParts } from './notesExport'
import { extractQuotedFollowup } from './aiConsult'
import { renderArticleMarkdown } from './markdown'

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

export interface ConsultExportBranchVersion {
  /** 该版本对应的用户问题（截断展示） */
  question: string
  /** 第 N 版等标签 */
  label: string
  message: ConsultExportMessage
}

export interface ConsultExportOptions {
  question: string
  feedback?: Record<string, 'up' | 'down'>
  exportedAt?: Date | string | number
  includeDetails?: boolean
  /** 导出全部历史版本（M3-02） */
  includeAllVersions?: boolean
  branches?: ConsultExportBranchVersion[]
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

  if (options.includeAllVersions && options.branches?.length) {
    lines.push('---', '', '## 其他历史版本', '')
    for (const branch of options.branches) {
      lines.push(`### ${branch.label} · ${branch.question.slice(0, 40)}`, '')
      const meta = branch.message.meta ?? null
      const metaBits: string[] = []
      const model = modelLabel(meta)
      if (model) metaBits.push(model)
      if (typeof meta?.durationMs === 'number' && meta.durationMs > 0) metaBits.push(`用时 ${(meta.durationMs / 1000).toFixed(1)}s`)
      if (metaBits.length) lines.push(`> ${metaBits.join(' · ')}`, '')
      lines.push(branch.message.text.trim() || '（无正文）', '')
    }
  }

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
    includeAllVersions: Boolean(options.includeAllVersions && options.branches?.length),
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
    ...(options.includeAllVersions && options.branches?.length
      ? {
          branches: options.branches.map((branch) => ({
            question: branch.question,
            label: branch.label,
            message: {
              role: 'assistant' as const,
              text: branch.message.text,
              ...(includeDetails && branch.message.meta ? { meta: branch.message.meta } : {}),
              ...(includeDetails && branch.message.evidence ? { evidence: branch.message.evidence } : {}),
            },
          })),
        }
      : {}),
  }
  return `${JSON.stringify(payload, null, 2)}\n`
}

/** 导出可打印 HTML（M3-02）：复用安全 Markdown 渲染，无脚本，独立打印样式，可直接打印/另存 PDF */
export function buildAiConsultExportHtml(markdown: string, title = 'Augur AI 会诊记录'): string {
  const body = renderArticleMarkdown(String(markdown ?? ''))
  const safeTitle = escapeHtmlLib(String(title || 'Augur AI 会诊记录').slice(0, 120))
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle}</title>
<style>
  @page { size: A4; margin: 16mm 15mm; }
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px 20px 48px; background: #f4efe4; color: #1f2420; font-family: "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", serif; font-size: 15px; line-height: 1.85; }
  .export-doc { max-width: 820px; margin: 0 auto; padding: 38px 44px 46px; background: #fffdf8; border: 1px solid #ddd3bf; border-radius: 6px; box-shadow: 0 10px 30px rgba(40, 32, 20, 0.08); }
  h1 { margin: 0 0 18px; padding-bottom: 12px; border-bottom: 2px solid #a43a2c; font-size: 26px; letter-spacing: 0.04em; }
  h2 { margin: 28px 0 10px; padding-left: 10px; border-left: 4px solid #2e6a59; font-size: 20px; }
  h3 { margin: 20px 0 8px; font-size: 16.5px; color: #4a3b26; }
  p { margin: 0 0 10px; }
  ul, ol { margin: 0 0 12px; padding-left: 24px; }
  li { margin: 4px 0; }
  blockquote { margin: 10px 0 14px; padding: 8px 14px; border-left: 3px solid #aa8547; background: #f7f0e2; color: #514633; }
  hr { margin: 26px 0; border: 0; border-top: 1px dashed #cfc3ad; }
  code { padding: 1px 4px; border-radius: 3px; background: #f0e8da; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12.5px; }
  pre { padding: 12px; overflow: auto; border: 1px solid #e2d8c5; border-radius: 6px; background: #f8f3e9; }
  pre code { padding: 0; background: transparent; }
  a { color: #245d50; }
  .export-note { margin-top: 28px; padding-top: 10px; border-top: 1px solid #e4dac8; color: #7b7466; font-size: 12px; }
  @media print { body { padding: 0; background: #fff; } .export-doc { max-width: none; padding: 0; border: 0; box-shadow: none; } h2, h3 { break-after: avoid; } blockquote, pre, li { break-inside: avoid; } }
  @media (max-width: 640px) { body { padding: 16px 10px 32px; } .export-doc { padding: 22px 18px 28px; } h1 { font-size: 22px; } }
</style>
</head>
<body>
<article class="export-doc">${body}<p class="export-note">本文件由 Augur 导出，仅供个人研究与反思，不构成医疗、法律或投资建议。</p></article>
</body>
</html>
`
}

export function aiConsultExportFilename(ext: 'md' | 'json' | 'html', exportedAt: Date | string | number = new Date()): string {
  return `augur-ai-consult-${notesDateParts(exportedAt).isoDate}.${ext}`
}

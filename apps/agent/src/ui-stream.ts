import { createUIMessageStream, createUIMessageStreamResponse, type UIMessage } from 'ai'
import { createConsultStream, type StreamConsultOptions } from './stream.ts'
import type { ConsultInput } from './workflow.ts'

/**
 * Augur AI 会诊 → AI SDK v7 UIMessage Stream 适配层（v1.6.0）。
 *
 * 业务事实来源仍是 `stream.ts` 的 NDJSON 事件流（安全网关、确定性排盘、两师摘要、
 * 古籍检索、主备模型回退、隐藏推理计数全部不动），本文件只做「协议翻译」：
 * - status/thinking/meta/reset/done → 自定义 `data-consult-*` parts（transient 状态不落消息）
 * - tool start/done → 标准 `tool-input-available` / `tool-output-available` / `tool-output-error`
 * - delta → 标准 `text-start` / `text-delta` / `text-end`（前端用 `useChat` 自动投影为 text part）
 *
 * 这样前端可以直接用 Vercel AI SDK 官方 `@ai-sdk/vue` 的 `useChat` + `DefaultChatTransport`，
 * 不再自己维护 ReadableStream/NDJSON 解析与 40ms 缓冲；旧 `/api/consult/stream` 与 Web 代理已于 v2.3.0 移除。
 */

export interface ConsultDoneData {
  traceId?: string
  mode?: 'mastra' | 'local' | string
  model?: string | null
  durationMs?: number
  hiddenReasoningChars?: number
  toolCalls?: string[]
  toolErrors?: number
  steps?: number
  tokens?: number | null
  passageCount?: number
  fallbackUsed?: boolean
  promptVersion?: string
  rewriteMode?: string
  coolingSkipped?: string[]
}

export type ConsultUiDataTypes = {
  'consult-status': { stage: string; message: string; model?: string | null }
  'consult-thinking': { chars: number }
  'consult-meta': {
    traceId?: string
    masterA?: string
    masterB?: string
    passageCount?: number
    configuredModels?: string[]
    preferredModel?: string | null
    promptVersion?: string
    rewriteMode?: string
    coolingSkipped?: string[]
    forcedModel?: string | null
  }
  'consult-reset': { message: string }
  'consult-done': ConsultDoneData
  'consult-error': { message: string }
  'consult-evidence': {
    mode: string
    evidence: {
      mode?: string
      facts?: Array<{ kind?: string; title?: string; summary?: string }>
      masters?: Array<{ masterId?: string; name?: string; excerpt?: string }>
      passages?: Array<{ book?: string; loc?: string; text?: string }>
      context?: string
      historyCount?: number
      question?: string
      followUpQuestion?: string
    }
    budget?: {
      questionChars?: number
      contextChars?: number
      masterChars?: number
      passageChars?: number
      historyChars?: number
      attachmentChars?: number
      totalChars?: number
      estimatedTokens?: number
      historyRawCount?: number
      historyRawChars?: number
      historyCompressed?: boolean
      truncated?: boolean
    }
    promptVersion?: string
    rewriteMode?: string
    attachments?: Array<{ name: string; chars: number }>
    historyCompressed?: boolean
  }
}

export type ConsultUiMessage = UIMessage<unknown, ConsultUiDataTypes>

const TOOL_ID_BY_KEY: Record<string, string> = {
  baziTool: 'calculate-bazi',
  ziweiTool: 'calculate-ziwei',
  meihuaTool: 'calculate-meihua',
  qimenTool: 'calculate-qimen',
  liurenTool: 'calculate-liuren',
  xiangfaTool: 'calculate-xiangfa',
  corpusTool: 'search-classics',
}

/** Mastra 的 tool key（baziTool）统一成对外工具 id（calculate-bazi），与 /health 的 tools 一致 */
export function normalizeConsultToolName(name: string): string {
  return TOOL_ID_BY_KEY[name] ?? name
}

function safeParseEvent(line: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(line) as unknown
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/** 从 UIMessage.parts 中只提取 text 文本（忽略 tool/data/reasoning 等 parts） */
export function extractConsultMessageText(message: unknown): string {
  if (!isRecord(message)) return ''
  const parts = Array.isArray(message.parts) ? message.parts : []
  return parts
    .filter((part): part is { type: 'text'; text: string } => isRecord(part) && part.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('\n')
    .trim()
}

/**
 * 从 useChat 传来的 messages 中解析当前轮意图：
 * - 最后一条 user 文本 === 报告问题且此前没有 user 追问 → 仍视为初始会诊（含初始重新生成）
 * - 否则视为多轮 AI 追问：返回最后一条 user 问题与之前的对话历史（跳过重复的报告原问题）
 */
export function extractConsultFollowUp(
  messages: unknown,
  initialQuestion: string,
): { question: string; history: Array<{ role: 'user' | 'assistant'; text: string }> } | null {
  if (!Array.isArray(messages) || messages.length === 0) return null
  const normalized: Array<{ role: 'user' | 'assistant'; text: string }> = []
  for (const raw of messages) {
    if (!isRecord(raw)) continue
    const role = raw.role
    if (role !== 'user' && role !== 'assistant') continue
    const text = extractConsultMessageText(raw)
    if (text) normalized.push({ role, text })
  }
  let lastUserIndex = -1
  for (let index = normalized.length - 1; index >= 0; index -= 1) {
    if (normalized[index]?.role === 'user') {
      lastUserIndex = index
      break
    }
  }
  if (lastUserIndex < 0) return null
  const lastUser = normalized[lastUserIndex]!
  const before = normalized.slice(0, lastUserIndex)
  const hasEarlierUser = before.some((item) => item.role === 'user')
  if (lastUser.text.trim() === initialQuestion.trim() && !hasEarlierUser) return null
  const question = lastUser.text.trim()
  if (!question) return null
  const initial = initialQuestion.trim()
  const history = before
    .filter((item, index) => !(index === 0 && item.role === 'user' && item.text.trim() === initial))
    .slice(-8)
    .map((item) => ({ role: item.role, text: item.text.slice(0, 1600) }))
  return { question, history }
}

export function createConsultUiStream(
  input: ConsultInput,
  options: StreamConsultOptions = {},
): ReadableStream<any> {
  const source = createConsultStream(input, options)
  return createUIMessageStream<ConsultUiMessage>({
    onError: (error) => (error instanceof Error ? error.message : 'AI 会诊流式转换失败'),
    execute: async ({ writer }) => {
      const reader = source.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let textId: string | null = null
      let textOpen = false
      let toolSeq = 0
      const openToolIds = new Map<string, string>()
      const closedTools = new Set<string>()

      const write = (part: Parameters<typeof writer.write>[0]) => {
        try {
          writer.write(part)
        } catch {
          /* 客户端取消后 writer 已关闭，忽略后续写 */
        }
      }
      const closeText = () => {
        if (!textOpen || !textId) return
        write({ type: 'text-end', id: textId } as never)
        textOpen = false
        textId = null
      }
      const handle = (ev: Record<string, unknown>) => {
        const type = String(ev.type ?? '')
        if (type === 'status') {
          write({
            type: 'data-consult-status',
            id: 'consult-status',
            data: {
              stage: String(ev.stage ?? ''),
              message: String(ev.message ?? ''),
              ...(typeof ev.model === 'string' ? { model: ev.model } : {}),
            },
            transient: true,
          } as never)
        } else if (type === 'meta') {
          write({
            type: 'data-consult-meta',
            id: 'consult-meta',
            data: {
              ...(typeof ev.traceId === 'string' ? { traceId: ev.traceId } : {}),
              ...(typeof ev.masterA === 'string' ? { masterA: ev.masterA } : {}),
              ...(typeof ev.masterB === 'string' ? { masterB: ev.masterB } : {}),
              ...(typeof ev.passageCount === 'number' ? { passageCount: ev.passageCount } : {}),
              ...(Array.isArray(ev.configuredModels) ? { configuredModels: ev.configuredModels.map(String) } : {}),
              preferredModel: options.preferredModel ?? null,
              ...(typeof ev.promptVersion === 'string' ? { promptVersion: ev.promptVersion } : {}),
              ...(typeof ev.rewriteMode === 'string' ? { rewriteMode: ev.rewriteMode } : {}),
              ...(Array.isArray(ev.coolingSkipped) ? { coolingSkipped: ev.coolingSkipped.map(String) } : {}),
              ...(typeof ev.forcedModel === 'string' ? { forcedModel: ev.forcedModel } : {}),
            },
            transient: true,
          } as never)
          if (ev.evidence && typeof ev.evidence === 'object') {
            // 非 transient：证据清单与上下文预算跟随 assistant message 持久化/缓存
            write({
              type: 'data-consult-evidence',
              id: 'consult-evidence',
              data: {
                mode: String(ev.turn ?? (ev.evidence as { mode?: unknown }).mode ?? 'initial'),
                evidence: ev.evidence,
                ...(ev.budget && typeof ev.budget === 'object' ? { budget: ev.budget } : {}),
                ...(typeof ev.promptVersion === 'string' ? { promptVersion: ev.promptVersion } : {}),
                ...(typeof ev.rewriteMode === 'string' ? { rewriteMode: ev.rewriteMode } : {}),
              },
              transient: false,
            } as never)
          }
        } else if (type === 'thinking') {
          const chars = Number(ev.chars ?? 0)
          write({
            type: 'data-consult-thinking',
            id: 'consult-thinking',
            data: { chars: Number.isFinite(chars) ? Math.max(0, Math.round(chars)) : 0 },
            transient: true,
          } as never)
        } else if (type === 'tool') {
          const rawName = String(ev.name ?? '')
          const name = normalizeConsultToolName(rawName)
          const done = ev.status === 'done'
          let toolCallId = typeof ev.id === 'string' && ev.id ? ev.id : ''
          if (!toolCallId) {
            toolCallId = openToolIds.get(rawName) ?? `consult-tool-${(toolSeq += 1)}`
          }
          if (!done) {
            const existed = openToolIds.has(rawName)
            if (!existed) toolSeq += 1
            openToolIds.set(rawName, toolCallId)
            write({
              type: 'tool-input-available',
              toolCallId,
              toolName: name,
              input: ev.input ?? {},
            } as never)
          } else {
            if (closedTools.has(toolCallId)) return
            closedTools.add(toolCallId)
            openToolIds.delete(rawName)
            if (ev.ok === false) {
              write({
                type: 'tool-output-error',
                toolCallId,
                errorText: String(ev.error ?? '工具执行失败'),
              } as never)
            } else {
              write({
                type: 'tool-output-available',
                toolCallId,
                output: ev.output ?? { ok: true },
              } as never)
            }
          }
        } else if (type === 'phase') {
          if (ev.phase === 'answer') {
            write({
              type: 'data-consult-status',
              id: 'consult-status',
              data: { stage: 'answer', message: '正在流式输出会诊意见…' },
              transient: true,
            } as never)
          }
        } else if (type === 'delta') {
          const text = String(ev.text ?? '')
          if (!text) return
          if (!textOpen) {
            textId = 'consult-text'
            write({ type: 'text-start', id: textId })
            textOpen = true
          }
          write({ type: 'text-delta', id: textId!, delta: text })
        } else if (type === 'reset') {
          closeText()
          // 非 transient：留在 message.parts 中作为重置标记，前端只渲染最后一个 reset 之后的 parts
          write({
            type: 'data-consult-reset',
            id: `consult-reset-${toolSeq}-${Date.now()}`,
            data: { message: String(ev.message ?? '当前模型中途中断，正在切换备用模型…') },
          } as never)
          write({
            type: 'data-consult-status',
            id: 'consult-status',
            data: { stage: 'thinking', message: String(ev.message ?? '正在切换备用模型…') },
            transient: true,
          } as never)
        } else if (type === 'done') {
          closeText()
          const toolCalls = Array.isArray(ev.toolCalls) ? (ev.toolCalls as unknown[]).map(String) : []
          write({
            type: 'data-consult-done',
            id: 'consult-done',
            data: {
              ...(typeof ev.traceId === 'string' ? { traceId: ev.traceId } : {}),
              ...(typeof ev.mode === 'string' ? { mode: ev.mode } : {}),
              ...(typeof ev.model === 'string' || ev.model === null ? { model: ev.model as string | null } : {}),
              ...(typeof ev.durationMs === 'number' ? { durationMs: ev.durationMs } : {}),
              ...(typeof ev.hiddenReasoningChars === 'number' ? { hiddenReasoningChars: ev.hiddenReasoningChars } : {}),
              toolCalls,
              ...(typeof ev.toolErrors === 'number' ? { toolErrors: ev.toolErrors } : {}),
              ...(typeof ev.steps === 'number' ? { steps: ev.steps } : {}),
              ...(typeof ev.tokens === 'number' || ev.tokens === null ? { tokens: ev.tokens as number | null } : {}),
              ...(typeof ev.passageCount === 'number' ? { passageCount: ev.passageCount } : {}),
              fallbackUsed: Boolean(ev.fallbackUsed),
              ...(typeof ev.promptVersion === 'string' ? { promptVersion: ev.promptVersion } : {}),
              ...(typeof ev.rewriteMode === 'string' ? { rewriteMode: ev.rewriteMode } : {}),
              ...(Array.isArray(ev.coolingSkipped) ? { coolingSkipped: ev.coolingSkipped.map(String) } : {}),
            },
            transient: false,
          } as never)
        } else if (type === 'error') {
          closeText()
          write({
            type: 'data-consult-error',
            id: 'consult-error',
            data: { message: String(ev.message ?? 'AI 会诊暂时不可用，两位先生的确定性会诊仍可继续阅读。') },
            transient: false,
          } as never)
        }
      }

      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          let newline = buffer.indexOf('\n')
          while (newline >= 0) {
            const line = buffer.slice(0, newline).trim()
            buffer = buffer.slice(newline + 1)
            if (line) {
              const ev = safeParseEvent(line)
              if (ev) handle(ev)
            }
            newline = buffer.indexOf('\n')
          }
        }
        buffer += decoder.decode()
        if (buffer.trim()) {
          const ev = safeParseEvent(buffer)
          if (ev) handle(ev)
        }
        closeText()
      } finally {
        try {
          reader.releaseLock()
        } catch {
          /* ignore */
        }
      }
    },
  })
}

export function createConsultUiResponse(
  input: ConsultInput,
  options: StreamConsultOptions = {},
): Response {
  const stream = createConsultUiStream(input, options)
  return createUIMessageStreamResponse({
    stream,
    headers: {
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
    },
    keepAliveMs: 15_000,
  })
}

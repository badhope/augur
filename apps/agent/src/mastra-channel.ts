import { randomUUID } from 'node:crypto'
import { Mastra } from '@mastra/core/mastra'
import { handleChatStream } from '@mastra/ai-sdk'
import { createUIMessageStreamResponse } from 'ai'
import {
  buildMetaExtras,
  buildStreamPrompt,
  getStreamAgents,
  orderStreamAgents,
  prepareStreamContext,
  type StreamAgentCandidate,
  type StreamConsultOptions,
} from './stream.ts'
import { orderAgentsByHealth, recordModelFailure, recordModelSuccess } from './model-health.ts'
import { resolveConsultPromptVersion, type ConsultPromptVersion } from './prompts.ts'
import { recordConsultRun } from './metrics.ts'
import type { ConsultInput } from './workflow.ts'

/**
 * M1-01 官方 @mastra/ai-sdk handleChatStream 直连 PoC 通道。
 *
 * 默认通道仍是 `adapter`（自研 NDJSON 适配层）：它完整保留安全网关、证据预算、
 * 主备模型回退、隐藏推理计数与本地规则整理。本文件提供可切换的 `mastra` PoC 通道：
 * - 用官方 `handleChatStream({ version: 'v7' })` 直接把 Mastra Agent 输出翻译成 AI SDK UIMessage Stream；
 * - 在外层注入 Augur 的 data-consult-status/meta/evidence/done parts，前端协议保持一致；
 * - 若官方通道初始化失败，退回默认 adapter，保证可用性。
 * 通过 AUGUR_CONSULT_PROTOCOL=adapter|mastra（默认 adapter）或单次请求 ?protocol=mastra 切换。
 */
export const MASTRA_POC_AGENT_ID = 'augur-mastra-poc'

let pocMastra: { key: string; instance: Mastra } | null = null

function getPocMastra(candidate: StreamAgentCandidate): Mastra {
  const key = candidate.model
  if (pocMastra?.key === key) return pocMastra.instance
  const instance = new Mastra({
    agents: {
      [MASTRA_POC_AGENT_ID]: candidate.agent as never,
    },
  })
  pocMastra = { key, instance }
  return instance
}

export function resolveConsultProtocol(
  env: NodeJS.ProcessEnv = process.env,
  queryProtocol?: string | null,
): 'adapter' | 'mastra' {
  const requested = String(queryProtocol ?? '').trim().toLowerCase()
  if (requested === 'mastra' || requested === 'adapter') return requested
  const configured = String(env.AUGUR_CONSULT_PROTOCOL ?? '').trim().toLowerCase()
  return configured === 'mastra' ? 'mastra' : 'adapter'
}

export interface MastraPocPreambleOptions {
  traceId: string
  masterA: string
  masterB: string
  passageCount: number
  configuredModels: string[]
  preferredModel?: string | null
  promptVersion: ConsultPromptVersion
  evidence: Record<string, unknown>
  budget: Record<string, unknown>
  rewriteMode?: string
}

/** 构造官方通道前置的自定义 data parts（与 adapter 通道 meta/evidence 结构保持一致） */
export function buildMastraPreambleChunks(options: MastraPocPreambleOptions): Array<Record<string, unknown>> {
  return [
    {
      type: 'data-consult-status',
      id: 'consult-status',
      data: { stage: 'thinking', message: '官方 handleChatStream 通道正在深度思考并核对古籍…' },
      transient: true,
    },
    {
      type: 'data-consult-meta',
      id: 'consult-meta',
      data: {
        traceId: options.traceId,
        masterA: options.masterA,
        masterB: options.masterB,
        passageCount: options.passageCount,
        configuredModels: options.configuredModels,
        preferredModel: options.preferredModel ?? null,
        promptVersion: options.promptVersion,
        ...(options.rewriteMode ? { rewriteMode: options.rewriteMode } : {}),
        protocol: 'mastra',
      },
      transient: true,
    },
    {
      type: 'data-consult-evidence',
      id: 'consult-evidence',
      data: {
        mode: String(options.evidence.mode ?? 'initial'),
        evidence: options.evidence,
        budget: options.budget,
        promptVersion: options.promptVersion,
        ...(options.rewriteMode ? { rewriteMode: options.rewriteMode } : {}),
      },
      transient: false,
    },
  ]
}

export interface MastraStreamSummary {
  textChars: number
  toolCalls: string[]
  sawError: boolean
}

/**
 * 合并官方 UIMessage Stream：前置 Augur data parts，原样透传官方 text/tool parts，
 * 结束后追加 data-consult-done。纯函数式流包装，便于 fake stream 单测。
 */
export function mergeMastraUiStream(
  source: ReadableStream<Record<string, unknown>>,
  preamble: Array<Record<string, unknown>>,
  done: (summary: MastraStreamSummary) => Record<string, unknown>,
  onSummary?: (summary: MastraStreamSummary) => void,
): ReadableStream<Record<string, unknown>> {
  return new ReadableStream<Record<string, unknown>>({
    async start(controller) {
      const summary: MastraStreamSummary = { textChars: 0, toolCalls: [], sawError: false }
      try {
        for (const chunk of preamble) controller.enqueue(chunk)
        const reader = source.getReader()
        for (;;) {
          const { done: finished, value } = await reader.read()
          if (finished) break
          if (!value || typeof value !== 'object') continue
          const type = String(value.type ?? '')
          if (type === 'text-delta') summary.textChars += String((value as { delta?: unknown }).delta ?? '').length
          else if (type === 'tool-input-available') {
            const name = String((value as { toolName?: unknown }).toolName ?? '')
            if (name && !summary.toolCalls.includes(name)) summary.toolCalls.push(name)
          } else if (type === 'error') summary.sawError = true
          controller.enqueue(value)
        }
        controller.enqueue(done(summary))
        onSummary?.(summary)
      } catch (error) {
        summary.sawError = true
        onSummary?.(summary)
        try {
          controller.enqueue({
            type: 'data-consult-error',
            id: 'consult-error',
            data: { message: '官方 handleChatStream 通道中断，请切换默认通道后重试；两位先生的确定性会诊仍可继续阅读。' },
            transient: false,
          })
        } catch {
          /* ignore */
        }
        try {
          controller.error(error)
        } catch {
          /* ignore */
        }
      } finally {
        try {
          controller.close()
        } catch {
          /* already closed */
        }
      }
    },
  })
}

export interface MastraChannelDeps {
  /** 测试可注入；默认使用官方 handleChatStream */
  handleStream?: typeof handleChatStream
}

/** 官方 handleChatStream PoC 响应：失败时回退默认 adapter 通道 */
export async function createMastraConsultUiResponse(
  input: ConsultInput,
  options: StreamConsultOptions = {},
  deps: MastraChannelDeps = {},
): Promise<Response> {
  const startedAt = Date.now()
  const traceId = randomUUID()
  const preferredOrdered = orderStreamAgents(options.agents ?? getStreamAgents(), options.preferredModel)
  const healthOrder = orderAgentsByHealth(preferredOrdered, options.preferredModel, startedAt)
  const candidate = healthOrder.agents[0]
  if (!candidate) {
    const { createConsultUiResponse } = await import('./ui-stream.ts')
    return createConsultUiResponse(input, options)
  }
  const promptVersion = options.promptVersion ?? resolveConsultPromptVersion(traceId)
  try {
    const prepared = await prepareStreamContext(input, options.followUp?.question)
    const extras = buildMetaExtras(input, prepared, options.followUp, {
      promptVersion,
      ...(options.rewriteMode ? { rewriteMode: options.rewriteMode } : {}),
    })
    const prompt = buildStreamPrompt(input, prepared, options.followUp, {
      version: promptVersion,
      ...(options.rewriteMode ? { rewriteMode: options.rewriteMode, rewriteSource: options.rewriteSource ?? '' } : {}),
    })
    const mastra = getPocMastra(candidate)
    const handle = deps.handleStream ?? handleChatStream
    const stream = await handle({
      mastra,
      agentId: MASTRA_POC_AGENT_ID,
      version: 'v7',
      sendStart: true,
      sendFinish: true,
      sendReasoning: false,
      includeSubAgentMetadata: false,
      onError: (error: unknown) => (error instanceof Error ? error.message : '官方会诊通道暂时失败'),
      defaultOptions: { maxSteps: Math.min(6, Math.max(4, 5)) },
      params: {
        id: `consult-${traceId}`,
        messages: [
          {
            id: `consult-user-${traceId}`,
            role: 'user',
            parts: [{ type: 'text', text: prompt }],
          },
        ],
        trigger: 'submit-message',
      },
    } as never)
    const preamble = buildMastraPreambleChunks({
      traceId,
      masterA: prepared.masterA,
      masterB: prepared.masterB,
      passageCount: prepared.passages.length,
      configuredModels: healthOrder.agents.map((item) => item.model),
      preferredModel: options.preferredModel ?? null,
      promptVersion,
      evidence: extras.evidence as unknown as Record<string, unknown>,
      budget: extras.budget as unknown as Record<string, unknown>,
      ...(options.rewriteMode ? { rewriteMode: options.rewriteMode } : {}),
    })
    const merged = mergeMastraUiStream(
      stream as unknown as ReadableStream<Record<string, unknown>>,
      preamble,
      (summary) => ({
        type: 'data-consult-done',
        id: 'consult-done',
        data: {
          traceId,
          mode: 'mastra',
          model: candidate.model,
          durationMs: Math.max(0, Date.now() - startedAt),
          hiddenReasoningChars: 0,
          toolCalls: summary.toolCalls,
          toolErrors: 0,
          steps: summary.toolCalls.length,
          tokens: null,
          passageCount: prepared.passages.length,
          fallbackUsed: false,
          promptVersion,
          ...(options.rewriteMode ? { rewriteMode: options.rewriteMode } : {}),
          protocol: 'mastra',
        },
        transient: false,
      }),
      (summary) => {
        const ok = !summary.sawError && summary.textChars > 0
        if (ok) recordModelSuccess(candidate.model, Date.now())
        else recordModelFailure(candidate.model, Date.now(), 'handleChatStream 未完成')
        try {
          recordConsultRun({
            id: traceId,
            at: Date.now(),
            durationMs: Math.max(0, Date.now() - startedAt),
            mode: ok ? 'mastra' : 'local',
            model: ok ? candidate.model : null,
            configuredModels: healthOrder.agents.map((item) => item.model),
            attempts: [],
            fallbackUsed: false,
            degraded: !ok,
            toolCalls: summary.toolCalls,
            toolErrors: 0,
            steps: summary.toolCalls.length,
            tokens: null,
            passageCount: prepared.passages.length,
            domain: input.domain,
            promptVersion,
            ...(options.rewriteMode ? { rewriteMode: options.rewriteMode } : {}),
          })
        } catch {
          /* ignore metrics */
        }
      },
    )
    return createUIMessageStreamResponse({
      stream: merged as never,
      headers: {
        'cache-control': 'no-cache, no-transform',
        'x-accel-buffering': 'no',
        'x-augur-consult-protocol': 'mastra',
      },
      keepAliveMs: 15_000,
    })
  } catch (error) {
    console.warn(
      '[augur-mastra-poc] handleChatStream 通道失败，回退默认 adapter：',
      error instanceof Error ? error.message : String(error),
    )
    const { createConsultUiResponse } = await import('./ui-stream.ts')
    return createConsultUiResponse(input, options)
  }
}

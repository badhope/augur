import { randomUUID } from 'node:crypto'
import { Agent } from '@mastra/core/agent'
import {
  checkSafety,
  composeBlindMatch,
  isBlocking,
  passagesForPrompt,
  retrievePassages,
  type AskRequest,
  type MasterId,
  type ReadingDomain,
} from '@augur/core'
import {
  resolveAdvisorModelPlan,
  resolveAdvisorTimeoutMs,
  resolveAgentMaxSteps,
  resolveAttemptTimeoutMs,
} from './agents.ts'
import { consultTools } from './tools.ts'
import { recordConsultRun } from './metrics.ts'
import type { ConsultInput } from './workflow.ts'

/**
 * 流式 AI 会诊（v1.5.0）。
 *
 * 与旧「3 条短要点」会诊补充不同，这里把用户完整问题 + 补充上下文交给 Mastra Agent：
 * 1. 先由确定性内核排盘、生成两师事实与检索古籍片段；
 * 2. 模型在内部思考（或以 provider 返回的 reasoning chunk 流式思考），UI 只显示
 *    「思考中 / 已隐藏推理过程 / 工具调用」状态，不向前端发送任何原始推理文本；
 * 3. 最终回答以 Markdown 增量流式输出，支持主备模型回退（已输出一半后失败会先发 reset 清屏再切备用）。
 *
 * 事件协议：NDJSON，每行一个 JSON 对象
 *   status/phase/meta/thinking/tool/delta/reset/done/error
 */

const STREAM_INSTRUCTIONS = `你是“Augur”的第三位会诊者，负责在确定性排盘与两位先生的本地会诊之后，给出一份真正经过思考、能落到现实行动的会诊意见。

工作方式：
1. 先在内部完整阅读用户问题与补充上下文，完成审慎思考；不要输出思考过程、内心独白、英文推理或“让我想想”之类的文字。需要核对盘面或古籍时可以调用工具（calculate-bazi / calculate-ziwei / calculate-meihua / search-classics），以工具返回为准；工具调用不超过 3 次，不要重复同一工具。
2. 用户如果给了较多背景、时间限制或已经尝试过的做法，必须逐条纳入判断，不能只回答抽象通用建议，更不能忽略或“吞掉”上下文。
3. 只依据用户给出的信息、确定性盘面事实、两位先生的回答与古籍片段；不得编造星曜、四柱、卦象、引文或出处。引用古籍时必须来自给定片段或 search-classics 返回，并写出《书名》篇目；用不到就不引。
4. 不做医疗诊断、法律意见、投资建议，不预测死亡、重病或人身安全结果；遇到边界问题以现实安全为先。
5. 全部使用简体中文，语气克制、清楚，不模仿古文腔，不用“命中注定”“必应验”“大凶”等绝对化或恐吓表达。

输出格式（Markdown，总字数 450–900 字，不要写代码块）：
## 处境判断
结合用户给出的时间、约束与已尝试做法，点明真正需要权衡的核心。

## 两师分歧与我的取舍
说明两师各自看到了什么、分歧在哪里，以及你在哪些条件下更倾向哪一种判断。

## 接下来可以做的
1. 给出 3 条可在现实中执行的具体步骤（包含何时做、怎么验证）。
2. ...

## 需要时间验证的
列出 1–2 条未来可回填应验簿的观察点。`

const DOMAIN_TERMS: Record<ReadingDomain, string> = {
  career: '事业',
  love: '婚姻',
  study: '学业',
  health: '养生',
  wealth: '财',
  family: '家庭',
  general: '变易',
}

const MASTER_NAMES: Record<string, string> = {
  ziping: '子平八字',
  ziwei: '紫微斗数',
  meihua: '梅花易数',
}

export interface StreamAgentCandidate {
  model: string
  agent: {
    stream: (
      prompt: string,
      options: { maxSteps: number; abortSignal?: AbortSignal },
    ) => Promise<{ fullStream: AsyncIterable<unknown> }>
  }
}

let cachedStreamAgents: StreamAgentCandidate[] | undefined

/** 流式会诊专用 Agent 集合：按主备模型计划创建，带完整 Markdown 会诊指令与 4 个只读工具 */
export function getStreamAgents(): StreamAgentCandidate[] {
  if (cachedStreamAgents !== undefined) return cachedStreamAgents
  const plan = resolveAdvisorModelPlan()
  const list: StreamAgentCandidate[] = []
  for (const item of plan) {
    try {
      const agent = new Agent({
        id: item.model === plan[0]?.model ? 'augur-stream-consult' : `augur-stream-consult-fallback-${list.length}`,
        name: item.model === plan[0]?.model ? 'Augur 会诊者' : 'Augur 会诊者（备用模型）',
        instructions: STREAM_INSTRUCTIONS,
        model: item.config,
        tools: consultTools,
      })
      list.push({ model: item.model, agent: agent as unknown as StreamAgentCandidate['agent'] })
    } catch (error) {
      console.warn(
        `[augur-stream] 初始化模型 ${item.model} 失败，跳过该候选：`,
        error instanceof Error ? error.message : String(error),
      )
    }
  }
  cachedStreamAgents = list
  return cachedStreamAgents
}

async function safeRetrieve(question: string, domain: ReadingDomain, books: string[]) {
  try {
    const direct = await retrievePassages(question, books, 4)
    if (direct.length) return direct
    return await retrievePassages(DOMAIN_TERMS[domain], books, 4)
  } catch {
    return []
  }
}

export interface ConsultFollowUpInput {
  question: string
  history: Array<{ role: 'user' | 'assistant'; text: string }>
}

interface PreparedStreamContext {
  request: AskRequest
  masterA: MasterId
  masterB: MasterId
  passages: Array<{ book: string; loc: string; text: string }>
  match: {
    answers?: Array<{
      masterId: string
      text: string
      facts?: Array<{ kind?: string; title?: string; summary?: string }>
    }>
  }
}

async function prepareStreamContext(input: ConsultInput, extraQuestion?: string): Promise<PreparedStreamContext> {
  const verdict = checkSafety(input.question)
  if (isBlocking(verdict)) {
    throw new Error(verdict.message ?? '该问题不适合用术数工具回答，请先照顾好自己的现实状况。')
  }
  if (extraQuestion) {
    const followVerdict = checkSafety(extraQuestion)
    if (isBlocking(followVerdict)) {
      throw new Error(followVerdict.message ?? '该追问不适合用术数工具回答，请先照顾好自己的现实状况。')
    }
  }
  const request: AskRequest = {
    question: input.question,
    domain: input.domain as ReadingDomain,
    ...(input.birth ? { birth: input.birth } : {}),
    askedAt: input.askedAt ?? Date.now(),
  }
  const masterA: MasterId = 'ziping'
  const masterB: MasterId = request.birth ? 'ziwei' : 'meihua'
  const books = request.birth ? ['滴天髓', '三命通会', '紫微斗数全书'] : ['梅花易数', '京氏易传', '滴天髓']
  const basePassages = await safeRetrieve(request.question, input.domain as ReadingDomain, books)
  let passages = [...basePassages]
  if (extraQuestion) {
    const extraPassages = await safeRetrieve(extraQuestion, input.domain as ReadingDomain, books)
    const seen = new Set(passages.map((item) => `${item.book}|${item.loc}|${item.text}`))
    for (const passage of extraPassages) {
      const key = `${passage.book}|${passage.loc}|${passage.text}`
      if (!seen.has(key)) {
        seen.add(key)
        passages.push(passage)
      }
    }
    passages = passages.slice(0, 8)
  }
  const match = (await composeBlindMatch(request, [masterA, masterB])) as unknown as PreparedStreamContext['match']
  return { request, masterA, masterB, passages, match }
}

function buildStreamPrompt(input: ConsultInput, prepared: PreparedStreamContext, followUp?: ConsultFollowUpInput): string {
  const answers = prepared.match.answers ?? []
  const brief =
    answers
      .map((item) => `【${MASTER_NAMES[item.masterId] ?? item.masterId} 的会诊摘要】\n${item.text.slice(0, 1800)}`)
      .join('\n\n') || '本次没有可用的两师摘要。'
  const birth = input.birth
    ? `出生信息：${input.birth.date} ${input.birth.time}，性别 ${input.birth.gender ?? 'unknown'}${
        input.birth.longitude !== undefined ? `，经度 ${input.birth.longitude}` : ''
      }`
    : '出生信息：未填写（以问时梅花卦与两师本地会诊为事实底座）'
  const parts = [
    `用户问题：\n${input.question}`,
    ...(input.context ? [`用户补充上下文（必须完整纳入判断）：\n${input.context}`] : []),
    `领域：${input.domain}`,
    birth,
    `可核对的古籍片段（用不到的不要硬引）：\n${passagesForPrompt(prepared.passages)}`,
    brief,
  ]
  if (followUp) {
    const history = followUp.history.slice(-8)
    const historyText = history.length
      ? history
          .map((item) => `${item.role === 'user' ? '用户' : 'AI 会诊'}：\n${item.text.slice(0, 1400)}`)
          .join('\n\n')
      : '（这是同一份报告后的第一轮追问）'
    parts.push(
      `此前的 AI 会诊对话（按时间顺序，必须承接，不要重复整份报告）：\n${historyText}`,
      `用户的新追问：\n${followUp.question}`,
      '这是同一份报告后的 AI 多轮追问：直接回答用户的新追问，承接此前 AI 会诊的结论与用户约束；如果涉及盘面或古籍细节需要核对，可以调用工具；输出 200–700 字 Markdown，结构随问题调整，不要套用固定四段模板，不要输出思考过程、代码块或“让我想想”。',
    )
  } else {
    parts.push('请按要求输出一份完整的 Markdown 会诊意见；把用户给出的背景与约束逐条纳入，不要只给三句短要点。')
  }
  return parts.join('\n\n')
}

function buildMetaExtras(input: ConsultInput, prepared: PreparedStreamContext, followUp?: ConsultFollowUpInput) {
  const answers = prepared.match.answers ?? []
  const factMap = new Map<string, { kind: string; title: string; summary: string }>()
  for (const answer of answers) {
    for (const fact of answer.facts ?? []) {
      const kind = String(fact.kind ?? '')
      if (!kind || factMap.has(kind)) continue
      factMap.set(kind, {
        kind,
        title: String(fact.title ?? kind),
        summary: String(fact.summary ?? '').slice(0, 260),
      })
    }
  }
  const masters = answers.map((answer) => ({
    masterId: answer.masterId,
    name: MASTER_NAMES[answer.masterId] ?? answer.masterId,
    excerpt: answer.text.slice(0, 260),
  }))
  const passages = prepared.passages.map((passage) => ({
    book: passage.book,
    loc: passage.loc,
    text: passage.text.slice(0, 220),
  }))
  const history = followUp?.history.slice(-8) ?? []
  const historyChars = history.reduce((sum, item) => sum + Math.min(item.text.length, 1400), 0)
  const masterChars = answers.reduce((sum, answer) => sum + Math.min(answer.text.length, 1800), 0)
  const passageChars = passagesForPrompt(prepared.passages).length
  const questionChars = input.question.length + (followUp ? followUp.question.length : 0)
  const contextChars = input.context?.length ?? 0
  const totalChars = questionChars + contextChars + masterChars + passageChars + historyChars
  return {
    evidence: {
      mode: followUp ? 'followup' : 'initial',
      facts: [...factMap.values()],
      masters,
      passages,
      context: input.context?.slice(0, 400) ?? '',
      historyCount: history.length,
      question: input.question,
      followUpQuestion: followUp?.question ?? '',
    },
    budget: {
      questionChars,
      contextChars,
      masterChars,
      passageChars,
      historyChars,
      totalChars,
      estimatedTokens: Math.ceil(totalChars * 0.75),
    },
  }
}

function buildLocalFallbackMarkdown(input: ConsultInput, prepared: PreparedStreamContext, followUp?: ConsultFollowUpInput): string {
  if (followUp) {
    const lines = [
      '## 本地规则整理',
      '',
      '> 当前未配置可用的 AI 模型，无法展开多轮 AI 追问；以下保留本次追问可核对的原报告证据。',
      '',
      `**你的追问：** ${followUp.question}`,
      '',
    ]
    if (prepared.passages.length) {
      lines.push('### 可核对古籍', '')
      for (const passage of prepared.passages.slice(0, 4)) {
        lines.push(`- 《${passage.book}》${passage.loc}：${passage.text.slice(0, 120)}`)
      }
    }
    lines.push('', '配置模型后可继续追问；两位先生的确定性会诊与盘面事实不受影响。')
    return lines.join('\n')
  }
  const answers = prepared.match.answers ?? []
  const lines = [
    '## 本地规则整理',
    '',
    '> 当前未配置可用的 AI 模型，以下由本地确定性会诊内容整理，不替代两位先生的完整报告。',
    '',
  ]
  if (input.context) {
    lines.push('**已保留的补充上下文：**', '', input.context, '')
  }
  for (const answer of answers) {
    lines.push(`### ${MASTER_NAMES[answer.masterId] ?? answer.masterId}`, '', answer.text.slice(0, 700), '')
  }
  if (prepared.passages.length) {
    lines.push('### 可核对古籍', '')
    for (const passage of prepared.passages.slice(0, 3)) {
      lines.push(`- 《${passage.book}》${passage.loc}：${passage.text.slice(0, 90)}`)
    }
  }
  return lines.join('\n')
}

function payloadOf(chunk: unknown): Record<string, unknown> {
  if (!chunk || typeof chunk !== 'object') return {}
  const payload = (chunk as { payload?: unknown }).payload
  return payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {}
}

function textOfChunk(chunk: Record<string, unknown>, payload: Record<string, unknown>): string {
  const value = payload.text ?? chunk.textDelta ?? payload.textDelta ?? chunk.delta
  return typeof value === 'string' ? value : ''
}

function uniqueList(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))]
}

/** 只把模型实际传入的工具参数传给 UI，过滤 Mastra 内部元数据 */
function toolInputView(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value ?? null
  const source = value as Record<string, unknown>
  const picked: Record<string, unknown> = {}
  for (const key of ['date', 'time', 'gender', 'longitude', 'at', 'question', 'query', 'books', 'limit']) {
    if (source[key] !== undefined) picked[key] = source[key]
  }
  if (typeof picked.question === 'string' && picked.question.length > 120) {
    picked.question = `${picked.question.slice(0, 120)}…`
  }
  return Object.keys(picked).length ? picked : { args: '（模型未传参数）' }
}

/** 工具结果只展示可核对的摘要，避免把整份盘面 payload 塞进前端工具卡 */
function toolOutputView(value: unknown): unknown {
  if (typeof value === 'string') return { preview: value.slice(0, 400) }
  if (!value || typeof value !== 'object') return value ?? null
  const obj = value as Record<string, unknown>
  if (typeof obj.summary === 'string') {
    return {
      ok: obj.ok !== false,
      summary: obj.summary.slice(0, 320),
    }
  }
  if (Array.isArray(obj.passages)) {
    return {
      ok: obj.ok !== false,
      count: obj.passages.length,
      passages: obj.passages.slice(0, 3).map((item) => {
        const p = item as Record<string, unknown>
        return {
          book: String(p.book ?? ''),
          loc: String(p.loc ?? ''),
          text: String(p.text ?? '').slice(0, 160),
        }
      }),
    }
  }
  try {
    return { ok: obj.ok !== false, preview: JSON.stringify(obj).slice(0, 320) }
  } catch {
    return { ok: obj.ok !== false }
  }
}

function toolErrorView(payload: Record<string, unknown>): string {
  const error = payload.error
  if (error && typeof error === 'object' && typeof (error as { message?: unknown }).message === 'string') {
    return ((error as { message: string }).message || '工具执行失败').slice(0, 200)
  }
  if (typeof error === 'string' && error.trim()) return error.slice(0, 200)
  if (typeof payload.message === 'string' && payload.message.trim()) return payload.message.slice(0, 200)
  return '工具执行失败'
}

export interface StreamConsultOptions {
  agents?: StreamAgentCandidate[]
  signal?: AbortSignal
  now?: () => number
  followUp?: ConsultFollowUpInput
  /** 用户偏好的模型 id（只重排候选顺序，失败仍回退其余候选） */
  preferredModel?: string
}

/**
 * 按用户偏好的模型重排候选（优先完整 id，其次短名；未知值原样返回）。
 * 只调整顺序、不裁剪候选，保证主备回退能力不变。
 */
export function orderStreamAgents(agents: StreamAgentCandidate[], preferredModel?: string): StreamAgentCandidate[] {
  const target = preferredModel?.trim()
  if (!target || agents.length <= 1) return agents
  let index = agents.findIndex((item) => item.model === target)
  if (index < 0) index = agents.findIndex((item) => item.model.split('/').pop() === target)
  if (index <= 0) return agents
  return [agents[index]!, ...agents.slice(0, index), ...agents.slice(index + 1)]
}

/**
 * 创建 NDJSON 流式会诊响应。
 * UI 只收到状态/工具/隐藏思考统计与最终答案增量，不会收到任何模型推理原文。
 */
export function createConsultStream(input: ConsultInput, options: StreamConsultOptions = {}): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  const now = options.now ?? (() => Date.now())
  const agents = orderStreamAgents(options.agents ?? getStreamAgents(), options.preferredModel)
  const traceId = randomUUID()
  const localAbort = new AbortController()
  let closed = false

  return new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: Record<string, unknown>) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
        } catch {
          closed = true
        }
      }
      const close = () => {
        if (closed) return
        closed = true
        try {
          controller.close()
        } catch {
          /* 已关闭 */
        }
      }
      if (options.signal) {
        if (options.signal.aborted) localAbort.abort()
        else options.signal.addEventListener('abort', () => localAbort.abort(), { once: true })
      }

      void (async () => {
        const streamStartedAt = now()
        try {
          send({ type: 'status', stage: 'prepare', message: '正在排盘、核对盘面与检索古籍…' })
          const followUp = options.followUp
          const prepared = await prepareStreamContext(input, followUp?.question)
          if (localAbort.signal.aborted) return close()
          const extras = buildMetaExtras(input, prepared, followUp)
          send({
            type: 'meta',
            traceId,
            masterA: prepared.masterA,
            masterB: prepared.masterB,
            passageCount: prepared.passages.length,
            configuredModels: agents.map((item) => item.model),
            turn: followUp ? 'followup' : 'initial',
            evidence: extras.evidence,
            budget: extras.budget,
          })

          if (!agents.length) {
            send({ type: 'status', stage: 'local', message: '当前未配置 AI 模型，使用本地规则整理…' })
            const markdown = buildLocalFallbackMarkdown(input, prepared, followUp)
            send({ type: 'phase', phase: 'answer' })
            send({ type: 'delta', text: markdown })
            send({
              type: 'done',
              traceId,
              mode: 'local',
              model: null,
              durationMs: Math.max(0, now() - streamStartedAt),
              hiddenReasoningChars: 0,
              toolCalls: [],
              steps: 0,
              tokens: null,
              passageCount: prepared.passages.length,
            })
            return close()
          }

          const prompt = buildStreamPrompt(input, prepared, followUp)
          const maxSteps = Math.min(6, Math.max(4, resolveAgentMaxSteps() + 1))
          const totalBudget = resolveAdvisorTimeoutMs()
          const overallDeadline = streamStartedAt + totalBudget
          let attempts: Array<{
            model: string
            status: 'success' | 'timeout' | 'error' | 'empty'
            durationMs: number
            toolCalls: string[]
            toolErrors: number
            steps: number
            tokens: number | null
            error?: string
          }> = []
          let fallbackUsed = false

          for (let idx = 0; idx < agents.length; idx += 1) {
            if (localAbort.signal.aborted) return close()
            const remaining = overallDeadline - now()
            if (remaining < 100) break
            if (idx > 0) fallbackUsed = true
            const candidate = agents[idx]!
            const attemptStartedAt = now()
            const attemptTimeout = Math.min(resolveAttemptTimeoutMs(process.env, agents.length), remaining)
            const attemptAbort = new AbortController()
            const timeout = setTimeout(() => attemptAbort.abort(), Math.max(100, attemptTimeout))
            const onOuterAbort = () => attemptAbort.abort()
            localAbort.signal.addEventListener('abort', onOuterAbort, { once: true })
            let attemptText = ''
            let hiddenReasoningChars = 0
            let lastThinkingSent = 0
            let startedText = false
            const toolCalls: string[] = []
            let toolErrors = 0
            let steps = 0
            let tokens: number | null = null
            let streamStarted = false
            try {
              send({
                type: 'status',
                stage: 'thinking',
                model: candidate.model,
                message: idx === 0 ? '已完成排盘，正在深度思考并核对古籍…' : '主模型未完成，正在由备用模型继续思考…',
              })
              const output = await candidate.agent.stream(prompt, {
                maxSteps,
                abortSignal: attemptAbort.signal,
              })
              for await (const raw of output.fullStream) {
                if (localAbort.signal.aborted || attemptAbort.signal.aborted) {
                  throw new Error(attemptAbort.signal.aborted && !localAbort.signal.aborted ? '单次模型尝试超时' : 'aborted')
                }
                if (!raw || typeof raw !== 'object') continue
                const chunk = raw as Record<string, unknown>
                const payload = payloadOf(chunk)
                const type = String(chunk.type ?? '')
                if (type === 'text-delta') {
                  const text = textOfChunk(chunk, payload)
                  if (!text) continue
                  if (!streamStarted) {
                    streamStarted = true
                    send({ type: 'phase', phase: 'answer' })
                  }
                  startedText = true
                  attemptText += text
                  send({ type: 'delta', text })
                } else if (type === 'reasoning-delta' || type === 'reasoning') {
                  const text = textOfChunk(chunk, payload)
                  if (!text) continue
                  hiddenReasoningChars += text.length
                  if (hiddenReasoningChars - lastThinkingSent >= 60) {
                    lastThinkingSent = hiddenReasoningChars
                    send({ type: 'thinking', chars: hiddenReasoningChars })
                  }
                } else if (type === 'tool-call') {
                  const name = String(payload.toolName ?? chunk.toolName ?? '')
                  if (name) {
                    toolCalls.push(name)
                    const id = String(payload.toolCallId ?? chunk.toolCallId ?? `${name}-${toolCalls.length}`)
                    send({
                      type: 'tool',
                      id,
                      name,
                      status: 'start',
                      input: toolInputView(payload.args ?? payload.input),
                    })
                  }
                } else if (type === 'tool-result') {
                  const name = String(payload.toolName ?? chunk.toolName ?? '')
                  const ok = !payload.isError
                  if (!ok) toolErrors += 1
                  const id = String(payload.toolCallId ?? chunk.toolCallId ?? `${name}-${toolCalls.length}`)
                  send({
                    type: 'tool',
                    id,
                    name,
                    status: 'done',
                    ok,
                    output: toolOutputView(payload.result ?? payload.output),
                  })
                } else if (type === 'tool-error') {
                  toolErrors += 1
                  const name = String(payload.toolName ?? chunk.toolName ?? '')
                  const id = String(payload.toolCallId ?? chunk.toolCallId ?? `${name}-${toolCalls.length}`)
                  send({
                    type: 'tool',
                    id,
                    name,
                    status: 'done',
                    ok: false,
                    error: toolErrorView(payload),
                  })
                } else if (type === 'step-finish') {
                  steps += 1
                  const usage = (payload.usage ?? payload.totalUsage) as Record<string, unknown> | undefined
                  const total = usage && typeof usage.totalTokens === 'number' ? usage.totalTokens : undefined
                  if (typeof total === 'number') tokens = (tokens ?? 0) + Math.round(total)
                } else if (type === 'error') {
                  const errObj = payload.error as { message?: string } | undefined
                  throw new Error(errObj?.message ?? String(payload.message ?? '模型流返回错误'))
                } else if (type === 'abort') {
                  throw new Error('模型流已中止')
                }
              }
              clearTimeout(timeout)
              localAbort.signal.removeEventListener('abort', onOuterAbort)
              const attemptDuration = Math.max(0, now() - attemptStartedAt)
              if (!attemptText.trim()) {
                attempts.push({
                  model: candidate.model,
                  status: 'empty',
                  durationMs: attemptDuration,
                  toolCalls: uniqueList(toolCalls),
                  toolErrors,
                  steps,
                  tokens,
                  error: '模型返回空内容',
                })
                if (startedText) send({ type: 'reset', message: '模型返回为空，正在切换备用模型…' })
                continue
              }
              if (hiddenReasoningChars > 0 && hiddenReasoningChars > lastThinkingSent) {
                send({ type: 'thinking', chars: hiddenReasoningChars })
              }
              attempts.push({
                model: candidate.model,
                status: 'success',
                durationMs: attemptDuration,
                toolCalls: uniqueList(toolCalls),
                toolErrors,
                steps,
                tokens,
              })
              const durationMs = Math.max(0, now() - streamStartedAt)
              send({
                type: 'done',
                traceId,
                mode: 'mastra',
                model: candidate.model,
                durationMs,
                hiddenReasoningChars,
                toolCalls: uniqueList(toolCalls),
                toolErrors,
                steps,
                tokens,
                passageCount: prepared.passages.length,
                fallbackUsed,
                attempts,
              })
              try {
                recordConsultRun({
                  id: traceId,
                  at: Date.now(),
                  durationMs,
                  mode: 'mastra',
                  model: candidate.model,
                  configuredModels: agents.map((item) => item.model),
                  attempts,
                  fallbackUsed,
                  degraded: false,
                  toolCalls: uniqueList(toolCalls),
                  toolErrors,
                  steps,
                  tokens,
                  passageCount: prepared.passages.length,
                  domain: input.domain,
                })
              } catch {
                /* 指标记录失败不影响用户流 */
              }
              return close()
            } catch (error) {
              clearTimeout(timeout)
              localAbort.signal.removeEventListener('abort', onOuterAbort)
              if (localAbort.signal.aborted) return close()
              const message = error instanceof Error ? error.message : String(error)
              const timedOut = attemptAbort.signal.aborted || /timeout|timed out|超时/i.test(message)
              attempts.push({
                model: candidate.model,
                status: timedOut ? 'timeout' : 'error',
                durationMs: Math.max(0, now() - attemptStartedAt),
                toolCalls: uniqueList(toolCalls),
                toolErrors,
                steps,
                tokens,
                error: message.slice(0, 140),
              })
              if (startedText) {
                send({ type: 'reset', message: '当前模型中途中断，正在切换备用模型…' })
              }
              console.warn(`[augur-stream] trace=${traceId} model=${candidate.model} failed: ${message.slice(0, 180)}`)
            }
          }

          const durationMs = Math.max(0, now() - streamStartedAt)
          send({
            type: 'error',
            code: 'AGENT_FAILED',
            traceId,
            message: 'AI 会诊模型暂时未能完成，本次已保留两位先生的确定性会诊；可以稍后点「重新会诊」重试。',
          })
          try {
            recordConsultRun({
              id: traceId,
              at: Date.now(),
              durationMs,
              mode: 'local',
              model: null,
              configuredModels: agents.map((item) => item.model),
              attempts,
              fallbackUsed,
              degraded: true,
              toolCalls: [],
              toolErrors: 0,
              steps: 0,
              tokens: null,
              passageCount: prepared.passages.length,
              domain: input.domain,
            })
          } catch {
            /* ignore metrics failure */
          }
          close()
        } catch (error) {
          if (localAbort.signal.aborted) return close()
          const message = error instanceof Error ? error.message : String(error)
          send({
            type: 'error',
            code: 'AGENT_FAILED',
            traceId,
            message: `AI 会诊准备阶段失败：${message.slice(0, 120)}。两位先生的确定性会诊仍可正常阅读。`,
          })
          close()
        }
      })()
    },
    cancel() {
      closed = true
      localAbort.abort()
    },
  })
}

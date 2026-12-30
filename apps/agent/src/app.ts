import { Hono } from 'hono'
import { checkSafety, isBlocking } from '@augur/core'
import { ConsultInputSchema, ConsultUiRequestSchema, runConsult } from './workflow.ts'
import {
  agentModelId,
  getAdvisorAgents,
  getAdvisorModelIds,
  resolveAgentMaxSteps,
  resolveAgentBaseUrl,
} from './agents.ts'
import { listConsultToolIds } from './tools.ts'
import { getHarnessMetrics, getModelRuntimeSummary } from './metrics.ts'
import { createConsultStream } from './stream.ts'
import { createConsultUiResponse, extractConsultFollowUp } from './ui-stream.ts'
import { getModelHealthSnapshot } from './model-health.ts'
import { createMastraConsultUiResponse, resolveConsultProtocol } from './mastra-channel.ts'
import { PROMPT_VERSIONS, DEFAULT_PROMPT_VERSION } from './prompts.ts'

export const app = new Hono()

function modelHealthWithStats(models: string[]) {
  const stats = getModelRuntimeSummary()
  return getModelHealthSnapshot(models).map((item) => ({ ...item, stats: stats[item.model] ?? null }))
}

app.get('/health', (c) => {
  const models = getAdvisorModelIds()
  const ready = getAdvisorAgents().length > 0
  return c.json({
    ok: true,
    service: 'augur-agent',
    version: '2.1.1',
    mode: ready ? 'mastra' : 'local',
    model: ready ? agentModelId : null,
    models,
    fallbackCount: Math.max(0, models.length - 1),
    tools: listConsultToolIds(),
    maxSteps: resolveAgentMaxSteps(),
    baseUrlConfigured: Boolean(resolveAgentBaseUrl()),
    protocol: resolveConsultProtocol(process.env),
    modelHealth: modelHealthWithStats(models),
    promptVersions: [...PROMPT_VERSIONS],
    defaultPromptVersion: DEFAULT_PROMPT_VERSION,
    timestamp: Date.now(),
  })
})

app.get('/api/harness/metrics', (c) => {
  return c.json({
    ok: true,
    data: {
      service: 'augur-agent',
      version: '2.0.1',
      modelPlan: getAdvisorModelIds(),
      tools: listConsultToolIds(),
      maxSteps: resolveAgentMaxSteps(),
      protocol: resolveConsultProtocol(process.env),
      modelHealth: modelHealthWithStats(getAdvisorModelIds()),
      ...getHarnessMetrics(),
    },
  })
})

app.post('/api/consult', async (c) => {
  let raw: unknown
  try {
    raw = await c.req.json()
  } catch {
    return c.json({ ok: false, code: 'INVALID_JSON', message: '请求体不是合法的 JSON' }, 400)
  }
  const parsed = ConsultInputSchema.safeParse(raw)
  if (!parsed.success) {
    return c.json(
      { ok: false, code: 'INVALID_INPUT', message: parsed.error.issues[0]?.message ?? '问题内容不完整' },
      400,
    )
  }
  const verdict = checkSafety(parsed.data.question)
  if (isBlocking(verdict)) {
    return c.json(
      {
        ok: false,
        code: 'SAFETY_BLOCK',
        message: verdict.message ?? '该问题不适合用术数工具回答，请先照顾好自己的现实状况。',
        detail: { level: verdict.level },
      },
      422,
    )
  }

  try {
    const result = await runConsult(parsed.data)
    if (result.status !== 'success') {
      return c.json({ ok: false, code: 'WORKFLOW_FAILED', message: '会诊工作流未能完成，请稍后再试' }, 500)
    }
    return c.json({
      ok: true,
      data: {
        ...result.result,
        engine: result.result.mode,
      },
    })
  } catch (error) {
    const name = (error as { name?: string })?.name
    if (name === 'SafetyBlockError') {
      return c.json(
        {
          ok: false,
          code: 'SAFETY_BLOCK',
          message: (error as { message?: string }).message ?? '该问题不适合用术数工具回答。',
        },
        422,
      )
    }
    return c.json({ ok: false, code: 'INTERNAL_ERROR', message: 'AI 会诊服务内部异常，请稍后再试' }, 500)
  }
})

app.post('/api/consult/stream', async (c) => {
  let raw: unknown
  try {
    raw = await c.req.json()
  } catch {
    return c.json({ ok: false, code: 'INVALID_JSON', message: '请求体不是合法的 JSON' }, 400)
  }
  const parsed = ConsultInputSchema.safeParse(raw)
  if (!parsed.success) {
    return c.json(
      { ok: false, code: 'INVALID_INPUT', message: parsed.error.issues[0]?.message ?? '问题内容不完整' },
      400,
    )
  }
  const verdict = checkSafety(parsed.data.question)
  if (isBlocking(verdict)) {
    return c.json(
      {
        ok: false,
        code: 'SAFETY_BLOCK',
        message: verdict.message ?? '该问题不适合用术数工具回答，请先照顾好自己的现实状况。',
        detail: { level: verdict.level },
      },
      422,
    )
  }
  const stream = createConsultStream(parsed.data, { signal: c.req.raw.signal })
  return new Response(stream, {
    status: 200,
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
    },
  })
})

app.post('/api/consult/ui', async (c) => {
  let raw: unknown
  try {
    raw = await c.req.json()
  } catch {
    return c.json({ ok: false, code: 'INVALID_JSON', message: '请求体不是合法的 JSON' }, 400)
  }
  const parsed = ConsultUiRequestSchema.safeParse(raw)
  if (!parsed.success) {
    return c.json(
      { ok: false, code: 'INVALID_INPUT', message: parsed.error.issues[0]?.message ?? '问题内容不完整' },
      400,
    )
  }
  const { question, domain, birth, context, askedAt } = parsed.data
  const verdict = checkSafety(question)
  if (isBlocking(verdict)) {
    return c.json(
      {
        ok: false,
        code: 'SAFETY_BLOCK',
        message: verdict.message ?? '该问题不适合用术数工具回答，请先照顾好自己的现实状况。',
        detail: { level: verdict.level },
      },
      422,
    )
  }
  const followUpTurn = extractConsultFollowUp(parsed.data.messages, question)
  let followUp: { question: string; history: Array<{ role: 'user' | 'assistant'; text: string }> } | undefined
  if (followUpTurn) {
    const followQuestion = followUpTurn.question
    if (followQuestion.length < 2) {
      return c.json({ ok: false, code: 'INVALID_INPUT', message: '追问至少写两个字' }, 400)
    }
    if (followQuestion.length > 1000) {
      return c.json({ ok: false, code: 'INVALID_INPUT', message: '追问请控制在 1000 字以内' }, 400)
    }
    const followVerdict = checkSafety(followQuestion)
    if (isBlocking(followVerdict)) {
      return c.json(
        {
          ok: false,
          code: 'SAFETY_BLOCK',
          message: followVerdict.message ?? '该追问不适合用术数工具回答，请先照顾好自己的现实状况。',
          detail: { level: followVerdict.level },
        },
        422,
      )
    }
    followUp = { question: followQuestion, history: followUpTurn.history }
  }
  const input = {
    question,
    domain,
    ...(birth ? { birth } : {}),
    ...(context ? { context } : {}),
    ...(typeof askedAt === 'number' ? { askedAt } : {}),
  }
  const preferredModel = typeof parsed.data.model === 'string' ? parsed.data.model.trim() : ''
  const rewriteMode = parsed.data.rewriteMode
  const rewriteSource = typeof parsed.data.rewriteSource === 'string' ? parsed.data.rewriteSource : ''
  const options = {
    signal: c.req.raw.signal,
    ...(followUp ? { followUp } : {}),
    ...(preferredModel ? { preferredModel } : {}),
    ...(rewriteMode ? { rewriteMode, rewriteSource } : {}),
  }
  const protocol = resolveConsultProtocol(process.env, c.req.query('protocol'))
  if (protocol === 'mastra') {
    return createMastraConsultUiResponse(input, options)
  }
  return createConsultUiResponse(input, options)
})

app.notFound((c) => c.json({ ok: false, code: 'NOT_FOUND', message: '接口不存在' }, 404))
app.onError((error, c) => {
  console.error('[augur-agent] unhandled error:', error)
  return c.json({ ok: false, code: 'INTERNAL_ERROR', message: 'AI 会诊服务内部异常' }, 500)
})
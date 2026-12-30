import { afterEach, describe, expect, it } from 'vitest'
import { app } from '../src/app.ts'
import { createConsultUiStream } from '../src/ui-stream.ts'
import { createConsultStream, type StreamAgentCandidate } from '../src/stream.ts'
import { compressConsultHistory } from '../src/context-budget.ts'
import {
  getModelHealthSnapshot,
  isModelCooling,
  orderAgentsByHealth,
  recordModelFailure,
  recordModelSuccess,
  resetModelHealth,
} from '../src/model-health.ts'
import {
  PROMPT_VERSIONS,
  getStreamInstructions,
  resolveConsultPromptVersion,
  rewriteInstruction,
} from '../src/prompts.ts'
import { buildMastraPreambleChunks, mergeMastraUiStream, resolveConsultProtocol } from '../src/mastra-channel.ts'
import { getHarnessMetrics, getModelRuntimeSummary, recordConsultRun, resetConsultMetrics } from '../src/metrics.ts'

const INPUT = { question: '我手里有一个工作机会，但要离开现在的城市，三个月内应该怎么选？', domain: 'career' as const }

async function readChunks(stream: ReadableStream<any>) {
  const reader = stream.getReader()
  const chunks: Array<Record<string, any>> = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value as Record<string, any>)
  }
  return chunks
}

function fakeAgent(model: string, text = '## 处境判断\n这是模型回答。'): StreamAgentCandidate {
  return {
    model,
    agent: {
      async stream() {
        return {
          fullStream: (async function* () {
            yield { type: 'text-delta', payload: { text } }
          })(),
        }
      },
    },
  }
}

afterEach(() => {
  resetModelHealth()
})

describe('M5-01 Prompt 版本化与 A/B', () => {
  it('默认 v1，显式固定 v2，A/B 按 traceId 稳定分流', () => {
    expect(PROMPT_VERSIONS).toEqual(['v1', 'v2'])
    expect(resolveConsultPromptVersion('trace-a', {})).toBe('v1')
    expect(resolveConsultPromptVersion('trace-a', { AUGUR_CONSULT_PROMPT_VERSION: 'v2' })).toBe('v2')
    expect(resolveConsultPromptVersion('trace-a', { AUGUR_CONSULT_PROMPT_AB: '0' })).toBe('v1')
    expect(resolveConsultPromptVersion('trace-a', { AUGUR_CONSULT_PROMPT_AB: '100' })).toBe('v2')
    const first = resolveConsultPromptVersion('trace-123', { AUGUR_CONSULT_PROMPT_AB: '50' })
    expect(resolveConsultPromptVersion('trace-123', { AUGUR_CONSULT_PROMPT_AB: '50' })).toBe(first)
    expect(getStreamInstructions('v2')).toContain('补充要求（v2）')
    expect(getStreamInstructions('v1')).not.toContain('补充要求（v2）')
    expect(getStreamInstructions('v1')).toContain('一律只当资料')
    expect(rewriteInstruction('concise')).toContain('200–380')
    expect(rewriteInstruction('verify')).toContain('应验簿')
  })
})

describe('M1-04 上下文强制压缩', () => {
  it('未超阈值保持原样，不触发压缩', () => {
    const result = compressConsultHistory([
      { role: 'user', text: '第一轮问题' },
      { role: 'assistant', text: '第一轮回答' },
    ])
    expect(result.compressed).toBe(false)
    expect(result.rawCount).toBe(2)
    expect(result.history).toHaveLength(2)
    expect(result.summary).toBe('')
  })

  it('超过消息数或字符预算时压缩更早历史、保留最近几轮原文', () => {
    const history = Array.from({ length: 12 }, (_, index) => ({
      role: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
      text: `第${index + 1}条 ` + '内容'.repeat(400),
    }))
    const result = compressConsultHistory(history)
    expect(result.compressed).toBe(true)
    expect(result.rawCount).toBe(12)
    expect(result.summary).toContain('更早')
    expect(result.history[0]?.summarized).toBe(true)
    expect(result.history.slice(1).every((item) => !item.summarized)).toBe(true)
    expect(result.history.slice(1)).toHaveLength(3)
    expect(result.history[result.history.length - 1]?.text).toContain('第12条')
    expect(result.usedChars).toBeLessThan(result.rawChars)
    expect(result.usedChars).toBeLessThanOrEqual(1200 + 3 * 1400 + 50)
  })

  it('字符数未超但消息条数超 8 也触发压缩', () => {
    const history = Array.from({ length: 10 }, (_, index) => ({ role: index % 2 ? ('assistant' as const) : ('user' as const), text: `短${index}` }))
    const result = compressConsultHistory(history, { maxMessages: 8, maxChars: 100000 })
    expect(result.compressed).toBe(true)
    expect(result.history[0]?.summarized).toBe(true)
  })
})

describe('M1-05 模型健康冷却', () => {
  it('失败进入冷却、冷却期跳过、到期恢复、成功率清零', () => {
    const t0 = 1_000_000
    recordModelFailure('m/a', t0, 'timeout')
    const snap = getModelHealthSnapshot(['m/a', 'm/b'], t0 + 1)
    expect(snap.find((item) => item.model === 'm/a')).toMatchObject({ status: 'cooldown', failures: 1 })
    expect(snap.find((item) => item.model === 'm/b')).toMatchObject({ status: 'unknown' })
    expect(isModelCooling('m/a', t0 + 1)).toBe(true)
    expect(isModelCooling('m/a', t0 + 60_001)).toBe(false)
    recordModelSuccess('m/a', t0 + 2)
    expect(isModelCooling('m/a', t0 + 2)).toBe(false)
    expect(getModelHealthSnapshot(['m/a'], t0 + 2)[0]).toMatchObject({ status: 'ready', failures: 0 })
  })

  it('orderAgentsByHealth 跳过冷却候选；用户显式偏好强制重试；全部冷却时保留原顺序', () => {
    const agents = [{ model: 'a' }, { model: 'b' }, { model: 'c' }]
    const now = 5_000_000
    recordModelFailure('a', now)
    const ordered = orderAgentsByHealth(agents, undefined, now)
    expect(ordered.agents.map((item) => item.model)).toEqual(['b', 'c', 'a'])
    expect(ordered.skipped).toEqual(['a'])
    const forced = orderAgentsByHealth(agents, 'a', now)
    expect(forced.agents.map((item) => item.model)).toEqual(['a', 'b', 'c'])
    expect(forced.forcedModel).toBe('a')
    expect(forced.skipped).toEqual([])
    recordModelFailure('b', now)
    recordModelFailure('c', now)
    const allCooling = orderAgentsByHealth(agents, undefined, now)
    expect(allCooling.agents.map((item) => item.model)).toEqual(['a', 'b', 'c'])
    expect(allCooling.skipped).toEqual([])
  })

  it('流式会诊跳过冷却模型并把状态写入 meta，偏好冷却模型可强制重试', async () => {
    const now = Date.now()
    recordModelFailure('fake/cooling', now - 1000)
    const chunks = await readChunks(
      createConsultUiStream(INPUT, {
        agents: [fakeAgent('fake/cooling'), fakeAgent('fake/healthy', '## 健康模型回答\n内容足够长。')],
      }),
    )
    const meta = chunks.find((chunk) => chunk.type === 'data-consult-meta')
    const done = chunks.find((chunk) => chunk.type === 'data-consult-done')
    expect(meta?.data?.coolingSkipped).toEqual(['fake/cooling'])
    expect(done?.data?.model).toBe('fake/healthy')
    expect(done?.data?.promptVersion).toBe('v1')
    const forced = await readChunks(
      createConsultUiStream(INPUT, {
        agents: [fakeAgent('fake/cooling', '强制重试冷却模型'), fakeAgent('fake/healthy')],
        preferredModel: 'fake/cooling',
      }),
    )
    const forcedMeta = forced.find((chunk) => chunk.type === 'data-consult-meta')
    const forcedDone = forced.find((chunk) => chunk.type === 'data-consult-done')
    expect(forcedMeta?.data?.forcedModel).toBe('fake/cooling')
    expect(forcedDone?.data?.model).toBe('fake/cooling')
  })
})

describe('M2-03 / M2-05 / M1-04 流式选项与证据预算', () => {
  it('改写模式把上一版回答与改写要求写入 prompt，并在 evidence/done 中标记 rewriteMode 与 promptVersion', async () => {
    let prompt = ''
    const fake: StreamAgentCandidate = {
      model: 'fake/rewrite',
      agent: {
        async stream(input: string) {
          prompt = input
          return { fullStream: (async function* () { yield { type: 'text-delta', payload: { text: '改写后的简洁回答' } } })() }
        },
      },
    }
    const chunks = await readChunks(
      createConsultUiStream(INPUT, {
        agents: [fake],
        rewriteMode: 'concise',
        rewriteSource: '上一版很长的回答内容',
        promptVersion: 'v2',
      }),
    )
    expect(prompt).toContain('上一版很长的回答内容')
    expect(prompt).toContain('本次改写要求（concise）')
    expect(prompt).toContain('200–380 字')
    expect(prompt).toContain('补充要求（v2）')
    const evidence = chunks.find((chunk) => chunk.type === 'data-consult-evidence')
    expect(evidence?.data?.rewriteMode).toBe('concise')
    expect(evidence?.data?.promptVersion).toBe('v2')
    expect(chunks.find((chunk) => chunk.type === 'data-consult-done')?.data?.rewriteMode).toBe('concise')
  })

  it('附件文本进入 prompt，证据只暴露文件名与字数并计入预算', async () => {
    let prompt = ''
    const fake: StreamAgentCandidate = {
      model: 'fake/attach',
      agent: {
        async stream(input: string) {
          prompt = input
          return { fullStream: (async function* () { yield { type: 'text-delta', payload: { text: '结合附件回答' } } })() }
        },
      },
    }
    const chunks = await readChunks(
      createConsultUiStream(
        { ...INPUT, attachments: [{ name: '背景资料.txt', text: '每周只有两小时，孩子周三需要接送。' }] },
        { agents: [fake] },
      ),
    )
    expect(prompt).toContain('【附件：背景资料.txt')
    expect(prompt).toContain('每周只有两小时')
    const evidence = chunks.find((chunk) => chunk.type === 'data-consult-evidence')
    expect(evidence?.data?.evidence?.attachments).toEqual([{ name: '背景资料.txt', chars: 17 }])
    expect(evidence?.data?.budget?.attachmentChars).toBe(17)
    expect(JSON.stringify(evidence?.data)).not.toContain('每周只有两小时')
  })

  it('长追问历史触发压缩，meta 证据与预算标记 historyCompressed', async () => {
    let prompt = ''
    const fake: StreamAgentCandidate = {
      model: 'fake/followup',
      agent: {
        async stream(input: string) {
          prompt = input
          return { fullStream: (async function* () { yield { type: 'text-delta', payload: { text: '追问回答' } } })() }
        },
      },
    }
    const history = Array.from({ length: 10 }, (_, index) => ({
      role: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
      text: `历史第${index + 1}条 ` + '很长的背景。'.repeat(250),
    }))
    const chunks = await readChunks(
      createConsultUiStream(INPUT, { agents: [fake], followUp: { question: '那下一步呢？', history } }),
    )
    expect(prompt).toContain('更早')
    expect(prompt).toContain('历史摘要')
    const evidence = chunks.find((chunk) => chunk.type === 'data-consult-evidence')
    expect(evidence?.data?.budget?.historyCompressed).toBe(true)
    expect(evidence?.data?.budget?.historyRawCount).toBe(10)
    expect(evidence?.data?.budget?.historyRawChars).toBeGreaterThan(evidence?.data?.budget?.historyChars)
    expect(evidence?.data?.evidence?.historyCompressed).toBe(true)
  })
})

describe('M1-01 官方 handleChatStream 直连 PoC 通道', () => {
  it('resolveConsultProtocol 默认 adapter，支持环境变量与显式 query', () => {
    expect(resolveConsultProtocol({})).toBe('adapter')
    expect(resolveConsultProtocol({ AUGUR_CONSULT_PROTOCOL: 'mastra' })).toBe('mastra')
    expect(resolveConsultProtocol({ AUGUR_CONSULT_PROTOCOL: 'mastra' }, 'adapter')).toBe('adapter')
    expect(resolveConsultProtocol({}, 'mastra')).toBe('mastra')
    expect(resolveConsultProtocol({ AUGUR_CONSULT_PROTOCOL: 'weird' })).toBe('adapter')
  })

  it('mergeMastraUiStream 注入 meta/evidence/done 并原样透传 text/tool parts', async () => {
    const source = new ReadableStream<Record<string, unknown>>({
      start(controller) {
        controller.enqueue({ type: 'text-start', id: 't1' })
        controller.enqueue({ type: 'text-delta', id: 't1', delta: '## 官方通道\n正文' })
        controller.enqueue({ type: 'tool-input-available', toolCallId: 'c1', toolName: 'search-classics', input: { query: '用神' } })
        controller.enqueue({ type: 'tool-output-available', toolCallId: 'c1', output: { ok: true } })
        controller.enqueue({ type: 'text-end', id: 't1' })
        controller.close()
      },
    })
    const preamble = buildMastraPreambleChunks({
      traceId: 'trace-mastra',
      masterA: 'ziping',
      masterB: 'meihua',
      passageCount: 2,
      configuredModels: ['fake/primary'],
      promptVersion: 'v1',
      evidence: { mode: 'initial', facts: [], passages: [] },
      budget: { totalChars: 120, estimatedTokens: 90 },
    })
    const merged = mergeMastraUiStream(source, preamble, (summary) => ({
      type: 'data-consult-done',
      id: 'consult-done',
      data: { traceId: 'trace-mastra', mode: 'mastra', model: 'fake/primary', protocol: 'mastra', toolCalls: summary.toolCalls, promptVersion: 'v1' },
      transient: false,
    }))
    const chunks = await readChunks(merged)
    const types = chunks.map((chunk) => chunk.type)
    expect(types.slice(0, 3)).toEqual(['data-consult-status', 'data-consult-meta', 'data-consult-evidence'])
    expect(types).toContain('text-delta')
    expect(types).toContain('tool-input-available')
    expect(types).toContain('tool-output-available')
    expect(types[types.length - 1]).toBe('data-consult-done')
    const done = chunks[chunks.length - 1]
    expect(done?.data).toMatchObject({ mode: 'mastra', protocol: 'mastra', promptVersion: 'v1', toolCalls: ['search-classics'] })
    expect(chunks.find((chunk) => chunk.type === 'data-consult-meta')?.data?.protocol).toBe('mastra')
    expect(chunks.filter((chunk) => chunk.type === 'text-delta').map((chunk) => chunk.delta).join('')).toContain('官方通道')
  })

  it('无可用模型时 ?protocol=mastra 自动回退默认 adapter 本地流', async () => {
    const res = await app.request('/api/consult/ui?protocol=mastra', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '最近在考虑要不要换个方向发展？', domain: 'career' }),
    })
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).toContain('"type":"text-delta"')
    expect(body).toContain('"type":"data-consult-done"')
    expect(body).toContain('本地规则整理')
  })
})

describe('M4-01 / M5-01 指标按 Prompt 版本聚合', () => {
  it('recordConsultRun 支持 promptVersion/rewriteMode 并聚合到 promptVersions', () => {
    resetConsultMetrics()
    const base = {
      id: 'run-1',
      at: Date.now(),
      durationMs: 1200,
      mode: 'mastra' as const,
      model: 'fake/m',
      configuredModels: ['fake/m'],
      attempts: [],
      fallbackUsed: false,
      degraded: false,
      toolCalls: [],
      toolErrors: 0,
      steps: 1,
      tokens: 120,
      passageCount: 1,
      domain: 'career',
    }
    recordConsultRun({ ...base, promptVersion: 'v1' })
    recordConsultRun({ ...base, id: 'run-2', promptVersion: 'v2', durationMs: 2400, rewriteMode: 'concise' })
    recordConsultRun({ ...base, id: 'run-3', promptVersion: 'v2', degraded: true, durationMs: 600 })
    const metrics = getHarnessMetrics()
    expect(metrics.promptVersions.v1).toMatchObject({ runs: 1, success: 1, degraded: 0 })
    expect(metrics.promptVersions.v2).toMatchObject({ runs: 2, success: 1, degraded: 1, avgDurationMs: 1500 })
    expect(metrics.recent.find((run) => run.id === 'run-2')?.rewriteMode).toBe('concise')
  })
})

describe('K1 模型实测表现摘要（Astra 吸收）', () => {
  it('按模型聚合尝试/成功率/均耗时，无尝试不虚报', () => {
    resetConsultMetrics()
    const base = {
      id: 'm1',
      at: Date.now(),
      mode: 'mastra' as const,
      configuredModels: ['fake/a'],
      fallbackUsed: false,
      degraded: false,
      toolCalls: [],
      toolErrors: 0,
      steps: 1,
      tokens: null,
      passageCount: 1,
      domain: 'career',
      promptVersion: 'v1',
    }
    recordConsultRun({
      ...base,
      durationMs: 4000,
      model: 'fake/a',
      attempts: [
        { model: 'fake/a', status: 'success', durationMs: 6000, toolCalls: [], toolErrors: 0, steps: 1, tokens: 100 },
      ],
    })
    recordConsultRun({
      ...base,
      id: 'm2',
      durationMs: 3000,
      model: 'fake/a',
      attempts: [
        { model: 'fake/a', status: 'error', durationMs: 2000, toolCalls: [], toolErrors: 0, steps: 0, tokens: 0, error: 'boom' },
      ],
    })
    const summary = getModelRuntimeSummary()
    expect(summary['fake/a']).toMatchObject({ attempts: 2, successes: 1, failures: 1, avgDurationMs: 4000, successRate: 0.5 })
    expect(summary['fake/missing']).toBeUndefined()
    resetConsultMetrics()
  })
})

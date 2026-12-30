import { describe, expect, it } from 'vitest'
import { createConsultUiStream, extractConsultFollowUp, extractConsultMessageText, normalizeConsultToolName } from '../src/ui-stream.ts'
import { orderStreamAgents, type StreamAgentCandidate } from '../src/stream.ts'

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

function fakeAgent(model: string, chunks: unknown[], failAfterText = false): StreamAgentCandidate {
  return {
    model,
    agent: {
      async stream() {
        return {
          fullStream: (async function* () {
            for (const chunk of chunks) {
              yield chunk
              if (failAfterText && (chunk as { type?: string }).type === 'text-delta') {
                yield { type: 'error', payload: { error: { message: 'upstream reset' } } }
                return
              }
            }
          })(),
        }
      },
    },
  }
}

describe('AI 会诊 UIMessage Stream 适配层', () => {
  it('工具名统一映射为对外 tool id', () => {
    expect(normalizeConsultToolName('baziTool')).toBe('calculate-bazi')
    expect(normalizeConsultToolName('ziweiTool')).toBe('calculate-ziwei')
    expect(normalizeConsultToolName('meihuaTool')).toBe('calculate-meihua')
    expect(normalizeConsultToolName('qimenTool')).toBe('calculate-qimen')
    expect(normalizeConsultToolName('liurenTool')).toBe('calculate-liuren')
    expect(normalizeConsultToolName('xiangfaTool')).toBe('calculate-xiangfa')
    expect(normalizeConsultToolName('corpusTool')).toBe('search-classics')
    expect(normalizeConsultToolName('calculate-bazi')).toBe('calculate-bazi')
  })

  it('无模型时输出标准 text parts 与 done 元数据，并保留上下文', async () => {
    const chunks = await readChunks(
      createConsultUiStream({ ...INPUT, context: '补充：孩子还在本地读小学，不能立刻搬走。' }, { agents: [] }),
    )
    const types = chunks.map((chunk) => chunk.type)
    expect(types).toContain('text-start')
    expect(types).toContain('text-delta')
    expect(types).toContain('text-end')
    expect(types.filter((type) => type === 'data-consult-status').length).toBeGreaterThan(0)
    const text = chunks
      .filter((chunk) => chunk.type === 'text-delta')
      .map((chunk) => chunk.delta)
      .join('')
    expect(text).toContain('本地规则整理')
    expect(text).toContain('孩子还在本地读小学')
    const done = chunks.find((chunk) => chunk.type === 'data-consult-done')
    expect(done?.data?.mode).toBe('local')
    expect(chunks.some((chunk) => chunk.transient !== true && chunk.type === 'data-consult-done')).toBe(true)
    const evidence = chunks.find((chunk) => chunk.type === 'data-consult-evidence')
    expect(evidence?.transient).toBe(false)
    expect(evidence?.data?.mode).toBe('initial')
    expect(evidence?.data?.evidence?.question).toContain('工作机会')
    expect(evidence?.data?.budget?.totalChars).toBeGreaterThan(100)
  })

  it('推理原文不进入 UIMessage chunk，工具调用转为标准 tool-input/output parts', async () => {
    const secret = 'SECRET_UI_REASONING_不能泄露'
    const fake = fakeAgent('fake/primary', [
      { type: 'reasoning-delta', payload: { text: secret } },
      { type: 'tool-call', payload: { toolCallId: 'call-1', toolName: 'corpusTool', args: { query: '用神', books: [], limit: 2 } } },
      { type: 'tool-result', payload: { toolCallId: 'call-1', toolName: 'corpusTool', result: { ok: true, passages: [{ book: '滴天髓', loc: '通神论', text: '刚柔之道' }] } } },
      { type: 'text-delta', payload: { text: '## 处境判断\n先核对证据。' } },
      { type: 'step-finish', payload: { usage: { totalTokens: 120 } } },
    ])
    const chunks = await readChunks(createConsultUiStream(INPUT, { agents: [fake] }))
    const raw = JSON.stringify(chunks)
    expect(raw).not.toContain(secret)
    expect(raw).not.toContain('SECRET_UI_REASONING')
    const thinking = chunks.find((chunk) => chunk.type === 'data-consult-thinking')
    expect(thinking?.data?.chars).toBe(secret.length)
    const inputPart = chunks.find((chunk) => chunk.type === 'tool-input-available')
    expect(inputPart).toMatchObject({ toolCallId: 'call-1', toolName: 'search-classics', input: { query: '用神' } })
    const outputPart = chunks.find((chunk) => chunk.type === 'tool-output-available')
    expect(outputPart?.toolCallId).toBe('call-1')
    expect(outputPart?.output?.passages?.[0]?.book).toBe('滴天髓')
    const done = chunks.find((chunk) => chunk.type === 'data-consult-done')
    expect(done?.data?.mode).toBe('mastra')
    expect(done?.data?.toolCalls).toEqual(['corpusTool'])
    expect(done?.data?.tokens).toBe(120)
    expect(chunks.filter((chunk) => chunk.type === 'text-delta').map((chunk) => chunk.delta).join('')).toContain('## 处境判断')
  })

  it('主模型中途失败写入 reset 标记后由备用模型续写，前端可只渲染 reset 之后的部分', async () => {
    const primary = fakeAgent('fake/primary', [{ type: 'text-delta', payload: { text: '半截旧答案' } }], true)
    const backup = fakeAgent('fake/backup', [{ type: 'text-delta', payload: { text: '## 处境判断\n备用完整答案' } }])
    const chunks = await readChunks(createConsultUiStream(INPUT, { agents: [primary, backup] }))
    const types = chunks.map((chunk) => chunk.type)
    expect(types).toContain('data-consult-reset')
    const resetIndex = types.indexOf('data-consult-reset')
    expect(chunks[resetIndex]?.transient).not.toBe(true)
    const afterResetText = chunks
      .slice(resetIndex + 1)
      .filter((chunk) => chunk.type === 'text-delta')
      .map((chunk) => chunk.delta)
      .join('')
    expect(afterResetText).toContain('备用完整答案')
    expect(chunks.find((chunk) => chunk.type === 'data-consult-done')?.data?.fallbackUsed).toBe(true)
  })

  it('全部模型失败时写入 data-consult-error 供前端展示并保留两师报告', async () => {
    const broken = fakeAgent('fake/broken', [{ type: 'error', payload: { error: { message: 'boom' } } }])
    const chunks = await readChunks(createConsultUiStream(INPUT, { agents: [broken] }))
    const error = chunks.find((chunk) => chunk.type === 'data-consult-error')
    expect(error?.data?.message).toContain('两位先生的确定性会诊')
    expect(chunks.some((chunk) => chunk.type === 'data-consult-done')).toBe(false)
  })
})

describe('多轮 AI 追问解析与证据预算', () => {
  it('初始问句与初始重新生成不误判为追问', () => {
    const initial = { question: '三个月内要不要换工作？', domain: 'career' as const }
    const first = [{ id: 'u1', role: 'user', parts: [{ type: 'text', text: initial.question }] }]
    expect(extractConsultFollowUp(first, initial.question)).toBeNull()
    const regen = [...first, { id: 'a1', role: 'assistant', parts: [{ type: 'text', text: '旧回答' }] }]
    expect(extractConsultFollowUp(regen, initial.question)).toBeNull()
  })

  it('解析追问问题与历史（跳过重复的报告原问题，只取文本 parts）', () => {
    const messages = [
      { id: 'u1', role: 'user', parts: [{ type: 'text', text: '三个月内要不要换工作？' }] },
      { id: 'a1', role: 'assistant', parts: [{ type: 'tool-calculate-bazi', toolCallId: 't1' }, { type: 'text', text: '先核对盘面。' }] },
      { id: 'u2', role: 'user', parts: [{ type: 'text', text: '那如果三个月内没有消息呢？' }] },
    ]
    const followUp = extractConsultFollowUp(messages, '三个月内要不要换工作？')
    expect(followUp?.question).toBe('那如果三个月内没有消息呢？')
    expect(followUp?.history).toEqual([{ role: 'assistant', text: '先核对盘面。' }])
    expect(extractConsultMessageText({ role: 'assistant', parts: [{ type: 'data-consult-done' }, { type: 'text', text: '答案' }] })).toBe('答案')
  })

  it('追问流带 followUp 选项时 prompt 纳入历史，证据与预算标记为 followup', async () => {
    let capturedPrompt = ''
    const fake: StreamAgentCandidate = {
      model: 'fake/primary',
      agent: {
        async stream(prompt: string) {
          capturedPrompt = prompt
          return {
            fullStream: (async function* () {
              yield { type: 'text-delta', payload: { text: '这是追问回答。' } }
            })(),
          }
        },
      },
    }
    const chunks = await readChunks(
      createConsultUiStream(INPUT, {
        agents: [fake],
        followUp: { question: '那如果三个月内没有消息呢？', history: [{ role: 'assistant', text: '上一轮会诊结论：先稳后动。' }] },
      }),
    )
    expect(capturedPrompt).toContain('用户的新追问：\n那如果三个月内没有消息呢？')
    expect(capturedPrompt).toContain('上一轮会诊结论：先稳后动。')
    expect(capturedPrompt).toContain('不要套用固定四段模板')
    const evidence = chunks.find((chunk) => chunk.type === 'data-consult-evidence')
    expect(evidence?.data?.mode).toBe('followup')
    expect(evidence?.data?.evidence?.followUpQuestion).toBe('那如果三个月内没有消息呢？')
    expect(evidence?.data?.evidence?.historyCount).toBe(1)
    expect(evidence?.data?.budget?.historyChars).toBeGreaterThan(0)
    expect(chunks.find((chunk) => chunk.type === 'text-delta')?.delta).toContain('这是追问回答')
  })
})

describe('AI 会诊模型偏好重排', () => {
  it('orderStreamAgents 仅重排候选顺序、未知模型不改顺序', () => {
    const agents = [{ model: 'openai/a' }, { model: 'openai/b' }, { model: 'openai/c' }] as StreamAgentCandidate[]
    expect(orderStreamAgents(agents, 'openai/c').map((item) => item.model)).toEqual(['openai/c', 'openai/a', 'openai/b'])
    expect(orderStreamAgents(agents, 'openai/b').map((item) => item.model)).toEqual(['openai/b', 'openai/a', 'openai/c'])
    expect(orderStreamAgents(agents, 'c').map((item) => item.model)).toEqual(['openai/c', 'openai/a', 'openai/b'])
    expect(orderStreamAgents(agents, 'unknown')).toBe(agents)
    expect(orderStreamAgents(agents, '')).toBe(agents)
    expect(orderStreamAgents(agents, 'openai/a')).toBe(agents)
  })

  it('preferredModel 把偏好模型排在首位并把状态写进 meta', async () => {
    const primary = fakeAgent('fake/primary', [{ type: 'text-delta', payload: { text: 'primary answer' } }])
    const fallback = fakeAgent('fake/fallback', [{ type: 'text-delta', payload: { text: 'fallback preferred answer' } }])
    const chunks = await readChunks(
      createConsultUiStream(INPUT, { agents: [primary, fallback], preferredModel: 'fake/fallback' }),
    )
    const meta = chunks.find((chunk) => chunk.type === 'data-consult-meta')
    expect(meta?.data?.configuredModels).toEqual(['fake/fallback', 'fake/primary'])
    expect(meta?.data?.preferredModel).toBe('fake/fallback')
    expect(chunks.find((chunk) => chunk.type === 'text-delta')?.delta).toContain('fallback preferred answer')
  })
})

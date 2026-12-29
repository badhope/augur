import { describe, expect, it } from 'vitest'
import { createConsultStream, type StreamAgentCandidate } from '../src/stream.ts'

const INPUT = { question: '我手里有一个工作机会，但要离开现在的城市，三个月内应该怎么选？', domain: 'career' as const }

async function readEvents(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let raw = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    raw += decoder.decode(value, { stream: true })
  }
  raw += decoder.decode()
  return {
    raw,
    events: raw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>),
  }
}

function fakeAgent(model: string, chunks: unknown[], options: { failAfterText?: boolean } = {}): StreamAgentCandidate {
  return {
    model,
    agent: {
      async stream() {
        return {
          fullStream: (async function* () {
            for (const chunk of chunks) {
              yield chunk
              if (options.failAfterText && (chunk as { type?: string }).type === 'text-delta') {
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

describe('流式 AI 会诊（NDJSON）', () => {
  it('未配置模型时退回本地规则整理，上下文与两师摘要完整保留', async () => {
    const { events } = await readEvents(
      createConsultStream({ ...INPUT, context: '补充：孩子还在本地读小学，不能立刻搬走。' }, { agents: [] }),
    )
    const types = events.map((event) => event.type)
    expect(types[0]).toBe('status')
    expect(types).toContain('delta')
    const done = events.find((event) => event.type === 'done')!
    expect(done.mode).toBe('local')
    expect(done.model).toBeNull()
    const text = events
      .filter((event) => event.type === 'delta')
      .map((event) => String(event.text))
      .join('')
    expect(text).toContain('本地规则整理')
    expect(text).toContain('孩子还在本地读小学')
  })

  it('模型推理原文绝不进入事件流，只上报隐藏字数与工具步骤', async () => {
    const secret = 'SECRET_INTERNAL_REASONING_不能泄露'
    const fake = fakeAgent('fake/primary', [
      { type: 'reasoning-delta', payload: { text: secret } },
      { type: 'reasoning-delta', payload: { text: secret + '继续推理' } },
      { type: 'tool-call', payload: { toolCallId: 'call-search', toolName: 'search-classics', args: { query: '用神', books: ['滴天髓'], limit: 4 } } },
      { type: 'tool-result', payload: { toolCallId: 'call-search', toolName: 'search-classics', result: { ok: true, summary: '命中 1 条古籍原文' } } },
      { type: 'text-delta', payload: { text: '## 处境判断\n' } },
      { type: 'text-delta', payload: { text: '你真正需要权衡的是时间窗口与家庭约束。' } },
      { type: 'step-finish', payload: { usage: { totalTokens: 321 } } },
    ])
    const { raw, events } = await readEvents(createConsultStream(INPUT, { agents: [fake] }))
    expect(raw).not.toContain(secret)
    expect(raw).not.toContain('SECRET_INTERNAL_REASONING')
    const thinking = events.filter((event) => event.type === 'thinking')
    expect(thinking.length).toBeGreaterThan(0)
    expect(Number(thinking.at(-1)?.chars)).toBe(secret.length * 2 + 4)
    const tools = events.filter((event) => event.type === 'tool')
    expect(tools.map((event) => `${event.name}:${event.status}`)).toEqual(['search-classics:start', 'search-classics:done'])
    expect(tools[0]?.id).toBe('call-search')
    expect(tools[0]?.input).toEqual({ query: '用神', books: ['滴天髓'], limit: 4 })
    expect(tools[1]?.output).toEqual({ ok: true, summary: '命中 1 条古籍原文' })
    expect(events.some((event) => event.type === 'phase' && event.phase === 'answer')).toBe(true)
    const done = events.find((event) => event.type === 'done')!
    expect(done.mode).toBe('mastra')
    expect(done.model).toBe('fake/primary')
    expect(done.hiddenReasoningChars).toBe(secret.length * 2 + 4)
    expect(done.toolCalls).toEqual(['search-classics'])
    expect(done.tokens).toBe(321)
    const text = events
      .filter((event) => event.type === 'delta')
      .map((event) => String(event.text))
      .join('')
    expect(text).toContain('## 处境判断')
  })

  it('主模型输出中途失败会发 reset 清屏并自动切到备用模型', async () => {
    const primary = fakeAgent(
      'fake/primary',
      [{ type: 'text-delta', payload: { text: '半截答案' } }],
      { failAfterText: true },
    )
    const backup = fakeAgent('fake/backup', [
      { type: 'text-delta', payload: { text: '## 处境判断\n备用模型完整答案。' } },
    ])
    const { events } = await readEvents(createConsultStream(INPUT, { agents: [primary, backup] }))
    const types = events.map((event) => event.type)
    const firstText = types.indexOf('delta')
    const reset = types.indexOf('reset')
    expect(firstText).toBeGreaterThan(-1)
    expect(reset).toBeGreaterThan(firstText)
    const done = events.find((event) => event.type === 'done')!
    expect(done.model).toBe('fake/backup')
    expect(done.fallbackUsed).toBe(true)
  })

  it('所有候选模型失败时返回错误事件，不抛出未处理异常', async () => {
    const broken = fakeAgent('fake/broken', [{ type: 'error', payload: { error: { message: 'boom' } } }])
    const { events } = await readEvents(createConsultStream(INPUT, { agents: [broken] }))
    const error = events.find((event) => event.type === 'error')!
    expect(error.code).toBe('AGENT_FAILED')
    expect(String(error.message)).toContain('两位先生的确定性会诊')
    expect(events.some((event) => event.type === 'done')).toBe(false)
  })
})

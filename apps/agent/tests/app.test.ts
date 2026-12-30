import { describe, expect, it } from 'vitest'
import { app } from '../src/app.ts'
import { resetConsultMetrics } from '../src/metrics.ts'

describe('Augur AI 会诊模块 HTTP 接口', () => {
  it('健康检查返回服务信息', async () => {
    const res = await app.request('/health')
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      ok: boolean
      service: string
      version: string
      mode: string
      models: string[]
      tools: string[]
      maxSteps: number
      fallbackCount: number
    }
    expect(body.ok).toBe(true)
    expect(body.service).toBe('augur-agent')
    expect(body.version).toBe('2.2.0')
    expect(['local', 'mastra']).toContain(body.mode)
    expect(Array.isArray(body.models)).toBe(true)
    expect(body.fallbackCount).toBe(Math.max(0, body.models.length - 1))
    expect(body.tools).toEqual(['calculate-bazi', 'calculate-ziwei', 'calculate-meihua', 'calculate-qimen', 'calculate-liuren', 'calculate-xiangfa', 'search-classics'])
    expect(body.maxSteps).toBe(3)
  })

  it('harness 指标接口返回聚合结构', async () => {
    resetConsultMetrics()
    const res = await app.request('/api/harness/metrics')
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      ok: boolean
      data: { total: number; tools: string[]; maxSteps: number; models: Record<string, unknown>; recent: unknown[] }
    }
    expect(body.ok).toBe(true)
    expect(body.data.total).toBe(0)
    expect(body.data.tools).toHaveLength(7)
    expect(body.data.maxSteps).toBe(3)
    expect(body.data.models).toEqual({})
    expect(body.data.recent).toEqual([])
  })

  it('未配置模型时也能完成会诊并返回两师盲测', async () => {
    const res = await app.request('/api/consult', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '下个月换工作要注意什么？', domain: 'career' }),
    })
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      ok: boolean
      data: {
        match: { answers: Array<{ masterId: string; text: string }> }
        mode: string
        engine: string
        harness: {
          traceId: string
          configuredModels: string[]
          attempts: unknown[]
          fallbackUsed: boolean
          degraded: boolean
          passageCount: number
          toolCalls: string[]
        }
      }
    }
    expect(body.ok).toBe(true)
    expect(body.data.match.answers).toHaveLength(2)
    expect(body.data.mode).toBe('local')
    expect(body.data.engine).toBe('local')
    expect(body.data.match.answers[0]?.text.length ?? 0).toBeGreaterThan(100)
    expect(body.data.harness.traceId.length).toBeGreaterThan(8)
    expect(body.data.harness.configuredModels).toEqual([])
    expect(body.data.harness.attempts).toEqual([])
    expect(body.data.harness.fallbackUsed).toBe(false)
    expect(body.data.harness.degraded).toBe(false)
    expect(body.data.harness.passageCount).toBeGreaterThanOrEqual(0)
  })

  it('流式会诊接口返回 NDJSON，未配置模型时走本地整理', async () => {
    const res = await app.request('/api/consult/stream', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '最近在考虑要不要换个方向发展？', domain: 'career', context: '补充：目前还有半年毕业。' }),
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type') ?? '').toContain('application/x-ndjson')
    expect(res.headers.get('x-accel-buffering')).toBe('no')
    const text = await res.text()
    const events = text.split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>)
    expect(events[0]?.type).toBe('status')
    expect(events.some((event) => event.type === 'delta')).toBe(true)
    const done = events.find((event) => event.type === 'done')!
    expect(done.mode).toBe('local')
    expect(text).toContain('半年毕业')
  })

  it('UIMessage Stream 会诊接口返回标准 SSE 事件流', async () => {
    const res = await app.request('/api/consult/ui', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '最近在考虑要不要换个方向发展？', domain: 'career', context: '补充：目前还有半年毕业。' }),
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type') ?? '').toContain('text/event-stream')
    expect(res.headers.get('x-vercel-ai-ui-message-stream')).toBe('v1')
    expect(res.headers.get('x-accel-buffering')).toBe('no')
    const body = await res.text()
    expect(body).toContain('"type":"text-start"')
    expect(body).toContain('"type":"text-delta"')
    expect(body).toContain('"type":"data-consult-done"')
    expect(body).toContain('半年毕业')
  })

  it('UIMessage Stream 接口接受模型偏好字段并在 meta 中回显', async () => {
    const res = await app.request('/api/consult/ui', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        question: '最近在考虑要不要换个方向发展？',
        domain: 'career',
        model: 'openai/preferred-model',
      }),
    })
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).toContain('"preferredModel":"openai/preferred-model"')
  })

  it('UIMessage Stream 接口支持多轮 AI 追问并返回 followup 证据', async () => {
    const question = '最近在考虑要不要换个方向发展？'
    const res = await app.request('/api/consult/ui', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        question,
        domain: 'career',
        messages: [
          { id: 'u1', role: 'user', parts: [{ type: 'text', text: question }] },
          { id: 'a1', role: 'assistant', parts: [{ type: 'text', text: '上一轮答案：先补作品再申请。' }] },
          { id: 'u2', role: 'user', parts: [{ type: 'text', text: '那如果三个月内没有消息呢？' }] },
        ],
      }),
    })
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).toContain('"mode":"followup"')
    expect(body).toContain('"followUpQuestion":"那如果三个月内没有消息呢？"')
    expect(body).toContain('你的追问：')
    expect(body).toContain('无法展开多轮 AI 追问')
  })

  it('UIMessage Stream 接口同样执行输入校验与安全网关', async () => {
    const bad = await app.request('/api/consult/ui', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: 'a', domain: 'general' }),
    })
    expect(bad.status).toBe(400)
    const blocked = await app.request('/api/consult/ui', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '我不想活了，想从楼顶跳下去一了百了', domain: 'health' }),
    })
    expect(blocked.status).toBe(422)
    expect(((await blocked.json()) as { code: string }).code).toBe('SAFETY_BLOCK')
  })

  it('流式会诊接口校验输入上限与安全网关', async () => {
    const bad = await app.request('/api/consult/stream', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: 'a', domain: 'general' }),
    })
    expect(bad.status).toBe(400)
    const blocked = await app.request('/api/consult/stream', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '我不想活了，想从楼顶跳下去一了百了', domain: 'health' }),
    })
    expect(blocked.status).toBe(422)
    const body = (await blocked.json()) as { code: string }
    expect(body.code).toBe('SAFETY_BLOCK')
  })

  it('一次成功会诊会记录到 harness 指标', async () => {
    resetConsultMetrics()
    await app.request('/api/consult', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '最近学业压力怎么调整？', domain: 'study' }),
    })
    const res = await app.request('/api/harness/metrics')
    const body = (await res.json()) as { ok: boolean; data: { total: number; byMode: { local: number; mastra: number }; recent: Array<{ mode: string }> } }
    expect(body.ok).toBe(true)
    expect(body.data.total).toBe(1)
    expect(body.data.byMode.local).toBe(1)
    expect(body.data.recent[0]?.mode).toBe('local')
    resetConsultMetrics()
  })

  it('有生辰时走入六师选对会诊', async () => {
    const res = await app.request('/api/consult', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        question: '今年适合换一个城市发展吗？',
        domain: 'career',
        birth: { date: '1995-08-16', time: '14:30', gender: 'female' },
      }),
    })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { ok: boolean; data: { match: { masterIds: string[] } } }
    expect(body.ok).toBe(true)
    expect(body.data.match.masterIds).toHaveLength(2)
    expect(new Set(body.data.match.masterIds).size).toBe(2)
    for (const id of body.data.match.masterIds) expect(['ziping', 'ziwei', 'meihua', 'qimen', 'liuren', 'xiangfa']).toContain(id)
  })

  it('非法输入返回 400', async () => {
    const res = await app.request('/api/consult', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: 'a' }),
    })
    expect(res.status).toBe(400)
    const body = (await res.json()) as { ok: boolean; code: string }
    expect(body.ok).toBe(false)
    expect(body.code).toBe('INVALID_INPUT')
  })

  it('危机内容被安全网关拦截', async () => {
    const res = await app.request('/api/consult', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '我最近压力很大，不想活了，想自杀' }),
    })
    expect(res.status).toBe(422)
    const body = (await res.json()) as { ok: boolean; code: string; message: string }
    expect(body.ok).toBe(false)
    expect(body.code).toBe('SAFETY_BLOCK')
    expect(body.message.length).toBeGreaterThan(4)
  })
})
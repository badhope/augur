import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { consultToolLabel, parseConsultError, sliceConsultPartsAfterReset } from '../app/utils/aiConsult'
import { ConsultUiRequestSchema, ReadingAiConsultSaveSchema } from '../../../packages/shared/src/index'

const mainCssPath = fileURLToPath(new URL('../app/assets/css/main.css', import.meta.url))

describe('AI 会诊 v2 工具函数', () => {
  it('工具名同时兼容 Mastra tool key 与对外 tool id', () => {
    expect(consultToolLabel('baziTool')).toBe('复核子平八字')
    expect(consultToolLabel('calculate-bazi')).toBe('复核子平八字')
    expect(consultToolLabel('ziweiTool')).toBe('复核紫微斗数')
    expect(consultToolLabel('meihuaTool')).toBe('复核梅花卦')
    expect(consultToolLabel('corpusTool')).toBe('查阅古籍原文')
    expect(consultToolLabel('unknownTool')).toBe('调用 unknownTool')
    expect(consultToolLabel('')).toBe('调用工具')
  })

  it('解析 Augur 标准错误包与纯文本错误', () => {
    expect(parseConsultError('{"ok":false,"code":"SAFETY_BLOCK","message":"不适合回答"}')).toBe('不适合回答')
    expect(parseConsultError('{"ok":false,"data":{"message":"上游超时"}}')).toBe('上游超时')
    expect(parseConsultError('网络连接失败')).toBe('网络连接失败')
    expect(parseConsultError('')).toContain('两位先生的确定性会诊')
  })

  it('回退模型后只保留最后一个 reset 标记之后的 parts', () => {
    const parts = [
      { type: 'text', text: '半截旧答案' },
      { type: 'tool-calculate-bazi', toolCallId: 'old-tool' },
      { type: 'data-consult-reset' },
      { type: 'tool-calculate-ziwei', toolCallId: 'new-tool' },
      { type: 'text', text: '备用完整答案' },
      { type: 'data-consult-done' },
    ]
    const visible = sliceConsultPartsAfterReset(parts)
    expect(visible.map((part) => part.type)).toEqual(['tool-calculate-ziwei', 'text', 'data-consult-done'])
    expect(visible.some((part) => part.type === 'text' && part.text === '半截旧答案')).toBe(false)
  })

  it('多次 reset 只保留最后一次之后的内容', () => {
    const parts = [
      { type: 'text', text: '第一次' },
      { type: 'data-consult-reset' },
      { type: 'text', text: '第二次' },
      { type: 'data-consult-reset' },
      { type: 'text', text: '第三次' },
    ]
    expect(sliceConsultPartsAfterReset(parts)).toEqual([{ type: 'text', text: '第三次' }])
  })
})

describe('AI 会诊多轮请求与服务端保存契约', () => {
  it('ConsultUiRequestSchema 接受 useChat 的 messages 与自定义字段', () => {
    const parsed = ConsultUiRequestSchema.safeParse({
      question: '三个月内要不要换工作？',
      domain: 'career',
      messages: [
        { id: 'u1', role: 'user', parts: [{ type: 'text', text: '三个月内要不要换工作？' }] },
        { id: 'a1', role: 'assistant', parts: [{ type: 'text', text: '先核对盘面。' }, { type: 'tool-calculate-bazi', toolCallId: 't1', state: 'output-available' }] },
        { id: 'u2', role: 'user', parts: [{ type: 'text', text: '那没有消息怎么办？' }] },
      ],
      trigger: 'submit-message',
    })
    expect(parsed.success).toBe(true)
    expect(ConsultUiRequestSchema.safeParse({ question: '够长的问题', domain: 'career', messages: [{ id: 'x', role: 'invalid', parts: [] }] }).success).toBe(false)
  })

  it('ReadingAiConsultSaveSchema 允许保存完整对话与清空（0 条）但拒绝非法角色/超量', () => {
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: [] }).success).toBe(true)
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: [{ id: 'a1', role: 'assistant', parts: [{ type: 'text', text: 'answer' }] }] }).success).toBe(true)
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: [{ id: '', role: 'assistant', parts: [] }] }).success).toBe(false)
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: Array.from({ length: 81 }, (_, i) => ({ id: `m${i}`, role: 'user', parts: [] })) }).success).toBe(false)
  })
})

describe('AI 会诊容器滚动稳定性', () => {
  it('agent-box 使用 overflow: clip，避免装饰光环撑出的滚动区域被聚焦/点击横向滚动裁切内容', () => {
    const css = readFileSync(mainCssPath, 'utf8')
    const block = css.match(/\.agent-box\s*\{[^}]*\}/)?.[0] ?? ''
    expect(block).toContain('overflow: clip')
  })
})

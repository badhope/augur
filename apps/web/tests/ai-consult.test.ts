import { describe, expect, it } from 'vitest'
import { consultToolLabel, parseConsultError, sliceConsultPartsAfterReset } from '../app/utils/aiConsult'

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

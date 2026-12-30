import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { appendConsultQuote, consultToolLabel, extractQuotedFollowup, mergeConsultBranchVersion, normalizeConsultQuote, parseConsultError, replaceConsultBranchMessage, sliceConsultPartsAfterReset, stripMarkdownForSpeech } from '../app/utils/aiConsult'
import { aiConsultExportFilename, buildAiConsultExportJson, buildAiConsultExportMarkdown, type ConsultExportMessage } from '../app/utils/aiConsultExport'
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
    expect(ConsultUiRequestSchema.safeParse({ question: '够长的问题', domain: 'career', model: 'openai/deepseek-v4.1-flash-OR' }).success).toBe(true)
    expect(ConsultUiRequestSchema.safeParse({ question: '够长的问题', domain: 'career', model: 'x'.repeat(121) }).success).toBe(false)
    expect(ConsultUiRequestSchema.safeParse({ question: '够长的问题', domain: 'career', messages: [{ id: 'x', role: 'invalid', parts: [] }] }).success).toBe(false)
  })

  it('ReadingAiConsultSaveSchema 允许保存完整对话与清空（0 条）但拒绝非法角色/超量', () => {
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: [] }).success).toBe(true)
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: [{ id: 'a1', role: 'assistant', parts: [{ type: 'text', text: 'answer' }] }] }).success).toBe(true)
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: [{ id: '', role: 'assistant', parts: [] }] }).success).toBe(false)
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: Array.from({ length: 81 }, (_, i) => ({ id: `m${i}`, role: 'user', parts: [] })) }).success).toBe(false)
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: [], feedback: { 'a1': 'up', 'a2': 'down' } }).success).toBe(true)
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: [], feedback: { 'a1': 'meh' } }).success).toBe(false)
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: [], feedback: Object.fromEntries(Array.from({ length: 81 }, (_, i) => [`m${i}`, 'up'])) }).success).toBe(false)
    const v1 = { id: 'a1', role: 'assistant', parts: [{ type: 'text', text: '旧版' }] }
    const v2 = { id: 'a2', role: 'assistant', parts: [{ type: 'text', text: '新版' }] }
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: [], branches: { u1: [v1, v2] } }).success).toBe(true)
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: [], branches: { u1: Array.from({ length: 9 }, (_, i) => ({ ...v1, id: `a${i}` })) } }).success).toBe(false)
    expect(ReadingAiConsultSaveSchema.safeParse({ messages: [], branches: Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`u${i}`, [v1]])) }).success).toBe(false)
  })
})

describe('AI 会诊容器滚动稳定性', () => {
  it('agent-box 使用 overflow: clip，避免装饰光环撑出的滚动区域被聚焦/点击横向滚动裁切内容', () => {
    const css = readFileSync(mainCssPath, 'utf8')
    const block = css.match(/\.agent-box\s*\{[^}]*\}/)?.[0] ?? ''
    expect(block).toContain('overflow: clip')
    const exportBody = css.match(/\.poster-modal-body\.ai-export-body\s*\{[^}]*\}/)?.[0] ?? ''
    expect(exportBody).toContain('display: grid')
    expect(exportBody).toContain('grid-template-columns: minmax(0, 1fr)')
  })
})

describe('选中引用追问与导出记录', () => {
  it('normalizeConsultQuote 清洗空白并在 300 字处截断', () => {
    expect(normalizeConsultQuote('  第一行  \n\n  第二行\t')).toBe('第一行\n第二行')
    const long = normalizeConsultQuote('字'.repeat(400))
    expect(long).toHaveLength(300)
    expect(long.endsWith('…')).toBe(true)
  })

  it('appendConsultQuote 生成 Markdown 引用块，超 1000 字自动缩短或拒绝', () => {
    expect(appendConsultQuote('', '先核对盘面事实。')).toBe('> 先核对盘面事实。')
    expect(appendConsultQuote('那下一步呢？', '第一行\n第二行')).toBe('那下一步呢？\n\n> 第一行\n> 第二行')
    const full = '问'.repeat(980)
    const shortened = appendConsultQuote(full, '这是一段很长的引用内容'.repeat(20), 1000)
    expect(shortened).not.toBeNull()
    expect(shortened!.length).toBeLessThanOrEqual(1000)
    expect(shortened!.startsWith(full)).toBe(true)
    expect(shortened).toContain('> ')
    expect(appendConsultQuote('问'.repeat(999), '引用', 1000)).toBeNull()
    expect(appendConsultQuote('', '   ', 1000)).toBe('')
  })

  it('extractQuotedFollowup 拆出多段引用与正文', () => {
    expect(extractQuotedFollowup('> 引用一\n> 续行\n\n我的问题\n还有第二行')).toEqual({
      quotes: ['引用一\n续行'],
      body: '我的问题\n还有第二行',
    })
    expect(extractQuotedFollowup('> 第一段\n\n> 第二段')).toEqual({ quotes: ['第一段', '第二段'], body: '' })
    expect(extractQuotedFollowup('普通追问')).toEqual({ quotes: [], body: '普通追问' })
  })

  const messages: ConsultExportMessage[] = [
    { role: 'user', text: '今年适不适合换工作？' },
    {
      role: 'assistant',
      text: '## 处境判断\n先稳住再图变化。',
      meta: { mode: 'mastra', model: 'openai/deepseek-v4.1-flash-OR', durationMs: 6600, toolCalls: ['calculate-bazi'], passageCount: 2, fallbackUsed: false },
      tools: [{ name: 'calculate-bazi', label: '复核子平八字', state: 'output-available', input: { date: '1995-08-16' }, output: { summary: '己土日主' } }],
      evidence: { mode: 'initial', evidence: { facts: [{ title: '四柱', summary: '乙亥 甲申 己卯 辛未' }], passages: [{ book: '滴天髓', loc: '通神论', text: '刚柔之道' }] }, budget: { totalChars: 1200, estimatedTokens: 900 } },
      feedback: 'up',
    },
    { role: 'user', text: '> 先稳住再图变化。\n\n那第一步先做什么？' },
    { role: 'assistant', text: '先做可逆的小步验证。', meta: { mode: 'local', model: null, durationMs: 0 } },
  ]

  it('buildAiConsultExportMarkdown：默认只导出问答与反馈，勾选细节才带工具与证据', () => {
    const plain = buildAiConsultExportMarkdown(messages, { question: '今年适不适合换工作？', exportedAt: '2026-12-30T02:00:00Z' })
    expect(plain).toContain('# Augur AI 会诊记录')
    expect(plain).toContain('- 原问题：今年适不适合换工作？')
    expect(plain).toContain('## 你的追问')
    expect(plain).toContain('> 引用会诊原文：先稳住再图变化。')
    expect(plain).toContain('那第一步先做什么？')
    expect(plain).toContain('deepseek-v4.1-flash-OR')
    expect(plain).toContain('用时 6.6s')
    expect(plain).toContain('**我的反馈**：有用')
    expect(plain).not.toContain('工具调用与复核结果')
    expect(plain).not.toContain('"date": "1995-08-16"')
    expect(plain).not.toContain('本次证据与上下文')
    const detailed = buildAiConsultExportMarkdown(messages, { question: '今年适不适合换工作？', includeDetails: true })
    expect(detailed).toContain('### 工具调用与复核结果')
    expect(detailed).toContain('复核子平八字（calculate-bazi）')
    expect(detailed).toContain('"date": "1995-08-16"')
    expect(detailed).toContain('己土日主')
    expect(detailed).toContain('### 本次证据与上下文')
    expect(detailed).toContain('乙亥 甲申 己卯 辛未')
    expect(detailed).toContain('《滴天髓》')
    expect(detailed).toContain('约 900 tokens')
  })

  it('buildAiConsultExportJson 输出结构化 schema，按开关裁剪细节', () => {
    const plain = JSON.parse(buildAiConsultExportJson(messages, { question: '今年适不适合换工作？', exportedAt: '2026-12-30T02:00:00Z' })) as any
    expect(plain.schema).toBe('augur.ai-consult.export.v1')
    expect(plain.question).toBe('今年适不适合换工作？')
    expect(plain.messages).toHaveLength(4)
    expect(plain.messages[1].feedback).toBe('up')
    expect(plain.messages[1].tools).toBeUndefined()
    expect(plain.messages[1].evidence).toBeUndefined()
    expect(plain.messages[1].meta).toBeUndefined()
    const detailed = JSON.parse(buildAiConsultExportJson(messages, { question: '今年适不适合换工作？', includeDetails: true })) as any
    expect(detailed.includeDetails).toBe(true)
    expect(detailed.messages[1].meta.model).toBe('openai/deepseek-v4.1-flash-OR')
    expect(detailed.messages[1].tools[0].input.date).toBe('1995-08-16')
    expect(detailed.messages[1].evidence.budget.estimatedTokens).toBe(900)
    expect(aiConsultExportFilename('md', '2026-12-30T16:30:00Z')).toBe('augur-ai-consult-2026-12-31.md')
    expect(aiConsultExportFilename('json', '2026-12-30T02:00:00Z')).toBe('augur-ai-consult-2026-12-30.json')
  })
})

describe('回答版本分支与朗读文本清洗', () => {
  it('mergeConsultBranchVersion 去重追加并在超过 8 版时丢弃最旧版本', () => {
    const a1 = { id: 'a1' }
    const a2 = { id: 'a2' }
    const map0 = mergeConsultBranchVersion({}, 'u1', a1)
    expect(map0.u1?.map((item) => item.id)).toEqual(['a1'])
    const mapDup = mergeConsultBranchVersion(map0, 'u1', a1)
    expect(mapDup).toBe(map0)
    const map2 = mergeConsultBranchVersion(map0, 'u1', a2)
    expect(map2.u1?.map((item) => item.id)).toEqual(['a1', 'a2'])
    expect(map0.u1?.map((item) => item.id)).toEqual(['a1'])
    let many: Record<string, Array<{ id: string }>> = {}
    for (let index = 1; index <= 9; index += 1) many = mergeConsultBranchVersion(many, 'u1', { id: `a${index}` })
    expect(many.u1?.map((item) => item.id)).toEqual(['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9'])
    expect(mergeConsultBranchVersion(many, '', { id: 'x' })).toBe(many)
  })

  it('replaceConsultBranchMessage 只替换指定消息，找不到时原样返回', () => {
    const messages = [{ id: 'u1' }, { id: 'a1' }, { id: 'u2' }, { id: 'a2' }]
    const replaced = replaceConsultBranchMessage(messages, 'a1', { id: 'a1-old' })
    expect(replaced.map((item) => item.id)).toEqual(['u1', 'a1-old', 'u2', 'a2'])
    expect(messages.map((item) => item.id)).toEqual(['u1', 'a1', 'u2', 'a2'])
    expect(replaceConsultBranchMessage(messages, 'nope', { id: 'x' })).toBe(messages)
  })

  it('stripMarkdownForSpeech 去掉 Markdown 标记并保留可朗读正文', () => {
    const md = '## 处境判断\n\n先核对 **盘面事实** 与 `用神`，再看[原文](https://example.com)。\n\n> 古籍说：刚柔之道\n\n- 第一条\n- 第二条\n\n```json\n{"secret":1}\n```\n\n| 列一 | 列二 |\n| --- | --- |\n| 甲 | 乙 |'
    const speech = stripMarkdownForSpeech(md)
    expect(speech).toContain('处境判断')
    expect(speech).toContain('先核对 盘面事实 与 用神')
    expect(speech).toContain('原文')
    expect(speech).toContain('古籍说：刚柔之道')
    expect(speech).toContain('第一条')
    expect(speech).not.toContain('##')
    expect(speech).not.toContain('**')
    expect(speech).not.toContain('```')
    expect(speech).not.toContain('https://example.com')
    expect(speech).not.toContain('secret')
    expect(speech).not.toContain('|')
  })
})

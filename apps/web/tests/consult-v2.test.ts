import { describe, expect, it } from 'vitest'
import {
  CONSULT_REWRITE_PRESETS,
  buildConsultSummary,
  countConsultMatches,
  extractMarkdownHeadings,
  findConsultSearchTurnIndexes,
  normalizeConsultSearchQuery,
  parseConsultQuotesWithSource,
  validateConsultAttachment,
} from '../app/utils/aiConsultExtras'
import { appendConsultQuote, extractQuotedFollowup } from '../app/utils/aiConsult'
import {
  buildAiConsultExportHtml,
  buildAiConsultExportJson,
  buildAiConsultExportMarkdown,
  type ConsultExportBranchVersion,
  type ConsultExportMessage,
} from '../app/utils/aiConsultExport'
import { renderArticleMarkdown, renderArticleMarkdownCached } from '../app/utils/markdown'
import {
  buildConsultIdempotencyKey,
  createIdempotencyGuard,
  createSlidingWindowLimiter,
} from '../server/utils/consult-guard'
import { feedbackReviewId, sanitizeFeedbackExcerpt } from '../server/utils/ai-consult-admin'

describe('M2-01 会话内查找纯函数', () => {
  it('清洗关键词、忽略大小写计数并按轮次聚合', () => {
    expect(normalizeConsultSearchQuery('  换   工作  ')).toBe('换 工作')
    expect(normalizeConsultSearchQuery('x'.repeat(80))).toHaveLength(60)
    expect(countConsultMatches('工作工作WORK工作', '工作')).toBe(3)
    expect(countConsultMatches('Work and work', 'work')).toBe(2)
    expect(countConsultMatches('没有任何命中', '工作')).toBe(0)
    expect(countConsultMatches('工作', '   ')).toBe(0)
    expect(findConsultSearchTurnIndexes(['第一轮工作', '无关', '第二轮工作与工作'], '工作')).toEqual({ turns: [0, 2], total: 3 })
  })
})

describe('M2-02 长回答大纲纯函数', () => {
  it('提取 h2/h3 并忽略代码块里的 # 行', () => {
    const md = '# 标题一\n\n## 处境判断\n正文\n\n```md\n## 代码里的标题\n```\n\n### 行动步骤\n- 一步\n\n## **加粗** 与 [链接](https://example.com)'
    const headings = extractMarkdownHeadings(md)
    expect(headings).toEqual([
      { level: 2, text: '处境判断', index: 0 },
      { level: 3, text: '行动步骤', index: 1 },
      { level: 2, text: '加粗 与 链接', index: 2 },
    ])
    expect(extractMarkdownHeadings('## 一\n## 二\n## 三', 2)).toHaveLength(2)
    expect(extractMarkdownHeadings('没有标题')).toEqual([])
  })
})

describe('M2-03 快捷改写预设', () => {
  it('四个预设标签与模式完整且不重复', () => {
    expect(CONSULT_REWRITE_PRESETS.map((item) => item.mode)).toEqual(['concise', 'expand', 'actions', 'verify'])
    expect(CONSULT_REWRITE_PRESETS.map((item) => item.label)).toEqual(['更简洁', '更展开', '列成行动清单', '只留验证点'])
    expect(CONSULT_REWRITE_PRESETS.every((item) => item.hint.length > 10)).toBe(true)
  })
})

describe('M2-04 引用能力增强', () => {
  it('引用块支持来源标签并可解析多段引用', () => {
    const quoted = appendConsultQuote('', '先稳住主业，再小步验证。', 1000, '证据 · 古籍《滴天髓》')!
    expect(quoted).toContain('> 【来源：证据 · 古籍《滴天髓》】')
    expect(quoted).toContain('> 先稳住主业，再小步验证。')
    const parsed = extractQuotedFollowup(quoted)
    expect(parsed.quotes).toHaveLength(1)
    const withSource = parseConsultQuotesWithSource(quoted)
    expect(withSource.items).toEqual([{ source: '证据 · 古籍《滴天髓》', text: '先稳住主业，再小步验证。' }])
    const merged = appendConsultQuote(quoted, '第二段引用', 1000, '历史 AI 回答')!
    const multi = parseConsultQuotesWithSource(merged)
    expect(multi.items).toHaveLength(2)
    expect(multi.items[1]).toEqual({ source: '历史 AI 回答', text: '第二段引用' })
    expect(parseConsultQuotesWithSource('没有引用的普通追问').items).toEqual([])
  })
})

describe('M2-05 背景资料文本附件校验', () => {
  it('接受 TXT/MD，拒绝错误扩展名、空文件、二进制与超限', () => {
    const ok = validateConsultAttachment({ name: '背景.txt', size: 20, text: '第一行\r\n第二行' })
    expect(ok.ok).toBe(true)
    if (ok.ok) {
      expect(ok.attachment.text).toBe('第一行\n第二行')
      expect(ok.chars).toBe(7)
    }
    expect(validateConsultAttachment({ name: '背景.md', text: '# 标题\n资料' }).ok).toBe(true)
    expect(validateConsultAttachment({ name: '背景.pdf', text: 'abc' }).ok).toBe(false)
    expect(validateConsultAttachment({ name: '空.txt', text: '   ' }).ok).toBe(false)
    expect(validateConsultAttachment({ name: '坏.txt', text: 'a\u0000b' }).ok).toBe(false)
    expect(validateConsultAttachment({ name: '大.txt', text: '字'.repeat(20001) }).ok).toBe(false)
    expect(validateConsultAttachment({ name: '大.txt', size: 20001, text: '小' }).ok).toBe(false)
    const first = validateConsultAttachment({ name: '一.txt', text: '内容'.repeat(5000) })
    expect(first.ok).toBe(true)
    if (first.ok) {
      expect(validateConsultAttachment({ name: '二.txt', text: '内容'.repeat(5001) }, [first.attachment]).ok).toBe(false)
      expect(validateConsultAttachment({ name: '三.txt', text: '补充' }, [first.attachment, { name: '二.txt', text: '补充' }]).ok).toBe(false)
    }
  })
})

describe('M2-06 会话摘要与主题标签', () => {
  it('确定性生成 ≤18 字标题与 2–4 个标签', () => {
    const question = '我最近在考虑是否要离开现在的工作岗位，去一个新的城市发展。目前手里有一个新的机会，但家人希望我留在本地。'
    const summary = buildConsultSummary(question, [], 'career')
    expect(summary.title.length).toBeLessThanOrEqual(19)
    expect(summary.title.endsWith('…')).toBe(true)
    expect(summary.tags.length).toBeGreaterThanOrEqual(2)
    expect(summary.tags.length).toBeLessThanOrEqual(4)
    expect(summary.tags).toContain('事业')
    expect(summary.tags).toContain('工作')
    expect(buildConsultSummary(question, [], 'career')).toEqual(summary)
    expect(buildConsultSummary('短问题', [], 'general').title).toBe('短问题')
  })
})

describe('M3-02 导出增强：HTML 与全版本', () => {
  const messages: ConsultExportMessage[] = [
    { role: 'user', text: '我该换工作吗？' },
    { role: 'assistant', text: '## 处境判断\n先稳住主业。\n\n<script>alert(1)</script>', feedback: 'up' },
    { role: 'user', text: '那三个月内呢？' },
    { role: 'assistant', text: '## 行动\n每周投递两份。', meta: { model: 'fake/m', durationMs: 1200 } },
  ]
  const branches: ConsultExportBranchVersion[] = [
    { question: '那三个月内呢？', label: '第 1 / 2 版', message: { role: 'assistant', text: '旧版本回答：先观察一个月。', meta: { model: 'fake/old' } } },
  ]
  it('HTML 复用安全 Markdown 渲染，无脚本且含打印样式', () => {
    const html = buildAiConsultExportHtml(buildAiConsultExportMarkdown(messages, { question: '我该换工作吗？' }), '会诊记录 <测试>')
    expect(html).toContain('<!DOCTYPE html>')
    expect(html).toContain('@media print')
    expect(html).toContain('<h2>处境判断</h2>')
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('会诊记录 &lt;测试&gt;')
    expect(html).not.toContain('<script')
  })
  it('开启全版本后 Markdown/JSON 都包含旧版本，关闭时不包含', () => {
    const markdown = buildAiConsultExportMarkdown(messages, { question: '我该换工作吗？', includeAllVersions: true, branches })
    expect(markdown).toContain('## 其他历史版本')
    expect(markdown).toContain('第 1 / 2 版')
    expect(markdown).toContain('旧版本回答：先观察一个月。')
    const json = JSON.parse(buildAiConsultExportJson(messages, { question: '我该换工作吗？', includeAllVersions: true, branches }))
    expect(json.includeAllVersions).toBe(true)
    expect(json.branches).toHaveLength(1)
    expect(json.branches[0].message.text).toContain('旧版本回答')
    const markdownOff = buildAiConsultExportMarkdown(messages, { question: '我该换工作吗？', includeAllVersions: false, branches })
    expect(markdownOff).not.toContain('## 其他历史版本')
    const jsonOff = JSON.parse(buildAiConsultExportJson(messages, { question: '我该换工作吗？', includeAllVersions: false, branches }))
    expect(jsonOff.includeAllVersions).toBe(false)
    expect(jsonOff.branches).toBeUndefined()
  })
})

describe('M4-04 Markdown 渲染缓存', () => {
  it('相同输入返回同一缓存结果，且与直接渲染一致', () => {
    const md = '## 标题\n正文 **强调**'
    const first = renderArticleMarkdownCached(md)
    expect(first).toBe(renderArticleMarkdown(md))
    expect(renderArticleMarkdownCached(md)).toBe(first)
  })
})

describe('M1-02 发送幂等与软限流', () => {
  it('滑动窗口限流允许 limit 次，超限返回 retryAfterMs，窗口过后恢复', () => {
    const limiter = createSlidingWindowLimiter({ limit: 3, windowMs: 10_000 })
    const t0 = 1_000_000
    expect(limiter.check('u1', t0).allowed).toBe(true)
    expect(limiter.check('u1', t0 + 1000).allowed).toBe(true)
    expect(limiter.check('u1', t0 + 2000).allowed).toBe(true)
    const fourth = limiter.check('u1', t0 + 3000)
    expect(fourth.allowed).toBe(false)
    expect(fourth.retryAfterMs).toBeGreaterThanOrEqual(7000)
    expect(limiter.check('u2', t0 + 3000).allowed).toBe(true)
    expect(limiter.check('u1', t0 + 10_001).allowed).toBe(true)
  })
  it('幂等键：活跃期与刚完成窗口内拒绝并发/连点，释放后窗口过期可再次提交', () => {
    const guard = createIdempotencyGuard({ recentTtlMs: 2500 })
    const t0 = 2_000_000
    expect(guard.acquire('m:u1:submit', t0).acquired).toBe(true)
    expect(guard.acquire('m:u1:submit', t0 + 100).acquired).toBe(false)
    guard.release('m:u1:submit', t0 + 500)
    expect(guard.acquire('m:u1:submit', t0 + 1000).acquired).toBe(false)
    expect(guard.acquire('m:u1:submit', t0 + 500 + 2501).acquired).toBe(true)
  })
  it('buildConsultIdempotencyKey 优先 header，其次 messageId/最后 user 消息 id', () => {
    expect(buildConsultIdempotencyKey({}, 'req-1')).toBe('h:req-1')
    expect(buildConsultIdempotencyKey({ messageId: 'm1', trigger: 'submit-message' })).toBe('m:m1:submit-message')
    expect(buildConsultIdempotencyKey({ messages: [{ role: 'assistant', id: 'a1' }, { role: 'user', id: 'u2' }] })).toBe('m:u2:submit')
    expect(buildConsultIdempotencyKey({})).toBe('')
  })
})

describe('M4-01 / M4-06 后台脱敏反馈摘要', () => {
  it('脱敏摘要去掉出生/日期/时间并截断，复盘 ID 稳定', () => {
    const text = '公历：1995-08-16 14:30\n出生时间：14:30\n建议先稳住主业，1995-08-16 再做决定，14:30 前完成。'
    const clean = sanitizeFeedbackExcerpt(text, 80)
    expect(clean).not.toContain('1995-08-16')
    expect(clean).not.toContain('14:30')
    expect(clean).toContain('建议先稳住主业')
    expect(clean).toContain('（日期已隐去）')
    expect(clean.length).toBeLessThanOrEqual(81)
    expect(feedbackReviewId('rd_1', 'a1')).toBe(feedbackReviewId('rd_1', 'a1'))
    expect(feedbackReviewId('rd_1', 'a1')).not.toBe(feedbackReviewId('rd_1', 'a2'))
    expect(feedbackReviewId('rd_1', 'a1')).toMatch(/^[a-f0-9]{32}$/)
  })
})

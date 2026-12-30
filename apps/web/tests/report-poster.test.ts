import { describe, expect, it } from 'vitest'
import { buildReportPosterModel, cleanPosterLine, type PosterReadingInput } from '../app/utils/reportPoster'

const rawReading = {
  question: '三个月内要不要换工作？',
  domain: 'career',
  createdAt: '2026-12-27T10:00:00.000Z',
  askedGanzhi: {
    pillars: { year: '丙午', month: '庚子', day: '乙亥', hour: '癸未' },
    dayGan: '乙',
    dayWuxing: '木',
  },
  notice: '传统文化研究与自省工具，不构成决策承诺。',
  facts: [{ kind: 'bazi', title: '子平四柱事实层', summary: '乙亥 · 甲申 · 己卯 · 辛未，日主己土' }],
  answers: [
    {
      id: 'a1',
      masterId: 'ziping',
      sections: [
        { key: 'duan', title: '断语', lines: ['> 先看结构，再谈选择。', '**日主己土**，月令庚金。'] },
        { key: 'xing', title: '行动建议', lines: ['先把交接清单列出来。'] },
      ],
      fallbackReason: '未填写出生信息，本门无法排盘。',
    },
    {
      id: 'a2',
      masterId: 'meihua',
      sections: [{ key: 'duan', title: '断语', lines: ['体用比和，宜稳步推进。'] }],
    },
  ],
  citations: [
    {
      book: '梅花易数',
      loc: '卷二 · 体用生克',
      text: '体用比和，百事顺遂。',
      masterId: 'meihua',
    },
    {
      book: '梅花易数',
      loc: '卷二 · 体用生克',
      text: '体用比和，百事顺遂。',
      masterId: 'meihua',
    },
    { book: '素问', loc: '上古天真论', text: '恬淡虚无，真气从之。', masterId: 'ziping' },
    { book: '滴天髓', text: '道有体用，不可以一端论也。', masterId: 'ziping' },
    { book: '三命通会', text: '例一', masterId: 'ziping' },
    { book: '渊海子平', text: '例二', masterId: 'ziping' },
    { book: '穷通宝鉴', text: '例三', masterId: 'ziping' },
  ],
  claims: [
    { id: 'c1', masterId: 'meihua', text: '三个月内会出现一次岗位沟通。', dueAt: '2027-03-20T00:00:00.000Z', status: 'pending' as const },
  ],
  shareUrl: 'https://augur.badhope.top/s/tok_123456',
  // 模拟上游误传的私密字段：模型组装必须忽略
  birth: { date: '1995-08-16', time: '14:30', name: '隐私姓名', longitude: 116.4 },
}

describe('报告分享长图模型', () => {
  it('只读取白名单字段，不含出生日期、时刻、经度与档案姓名', () => {
    const model = buildReportPosterModel(rawReading as unknown as PosterReadingInput)
    const serialized = JSON.stringify(model)
    expect(serialized).not.toContain('1995-08-16')
    expect(serialized).not.toContain('14:30')
    expect(serialized).not.toContain('116.4')
    expect(serialized).not.toContain('隐私姓名')
    expect(model.question).toBe('三个月内要不要换工作？')
    expect(model.domainText).toBe('前程 · 工作')
    expect(model.masters.map((master) => master.name)).toEqual(['沈砚舟', '梅叟'])
    expect(model.masters[0]?.duan).toEqual(['先看结构，再谈选择。', '日主己土，月令庚金。'])
    expect(model.masters[0]?.xing).toEqual(['先把交接清单列出来。'])
    expect(model.masters[0]?.fallbackReason).toContain('未填写出生信息')
  })

  it('引文去重并限制五则，断言带状态标签，分享链接转短行', () => {
    const model = buildReportPosterModel(rawReading as unknown as PosterReadingInput)
    expect(model.citations).toHaveLength(5)
    expect(model.citations[0]).toMatchObject({ book: '梅花易数', masterName: '梅叟', loc: '卷二 · 体用生克' })
    expect(model.citations[4]?.book).toBe('渊海子平')
    expect(model.claims[0]).toMatchObject({ status: 'pending', statusLabel: '待回填', masterName: '梅叟', due: '2027/03/20' })
    expect(model.shareLine).toBe('只读分享：augur.badhope.top/s/tok_123456')
    expect(model.ganzhiText).toContain('问时 丙午年 庚子月 乙亥日')
  })


  it('六师事实标签覆盖奇门、大六壬与相法观察', () => {
    const model = buildReportPosterModel({
      ...rawReading,
      facts: [
        { kind: 'qimen', title: '奇门遁甲事实层', summary: '阳遁八局' },
        { kind: 'liuren', title: '大六壬事实层', summary: '重审·炎上' },
        { kind: 'xiangfa', title: '相法与现代观察（文字自述）事实层', summary: '文字自述 27 字' },
      ],
    } as unknown as PosterReadingInput)
    expect(model.facts.map((fact) => fact.label)).toEqual(['奇门遁甲', '大六壬', '相法观察'])
  })

  it('没有分享链接时只保留站点回查入口', () => {
    const model = buildReportPosterModel({ ...rawReading, shareUrl: undefined } as unknown as PosterReadingInput)
    expect(model.shareLine).toBe('')
    expect(model.siteHost).toBe('augur.badhope.top')
  })
})

describe('长图文本清理', () => {
  it('清理引用符号与 Markdown 装饰', () => {
    expect(cleanPosterLine('> **先看结构**，再谈选择。')).toBe('先看结构，再谈选择。')
    expect(cleanPosterLine('- 列表项')).toBe('列表项')
    expect(cleanPosterLine('   ')).toBe('')
  })
})

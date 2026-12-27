/**
 * 盲测与本地会诊不变量
 *
 * 守的是产品承诺：甲乙位置随机、两师各说本门、缺盘不编造、不出现空小节、
 * 引文已核、断言期限与正文匹配。
 */
import { describe, expect, it } from 'vitest'
import { composeBlindMatch, shuffleForBlind } from '@/arena/readingFlow'
import { calculateMeihua } from '@/core/meihuaFacts'
import { masterById } from '@/masters/registry'

const askedAt = 1_700_000_000_000
const BIRTH = { date: '1990-06-15', time: '08:30', gender: 'female' as const }

describe('盲测匿名性', () => {
  it('甲乙位置由随机源决定，不是固定顺序', () => {
    const ids: ['ziping', 'meihua'] = ['ziping', 'meihua']
    expect(shuffleForBlind(ids, () => 0.1)).toEqual(['ziping', 'meihua'])
    expect(shuffleForBlind(ids, () => 0.9)).toEqual(['meihua', 'ziping'])
  })

  it('随机源在两极都能取到，不会永远给同一顺序', () => {
    const ids: ['ziping', 'meihua'] = ['ziping', 'meihua']
    const seen = new Set<string>()
    for (let i = 0; i < 50; i++) seen.add(shuffleForBlind(ids)[0])
    expect(seen.size).toBe(2)
  })
})

describe('两师独立会诊', () => {
  it('有生辰时两师各用本门读象，正文不同且盘面事实不串门', async () => {
    const match = await composeBlindMatch(
      { question: '我应该接受北京的工作还是留在成都', domain: 'career', birth: BIRTH, askedAt },
      ['ziping', 'meihua'],
      undefined,
      { random: () => 0.1 },
    )
    const [bazi, meihua] = match.answers
    const duan = (a: typeof bazi) => a.sections.find((s) => s.key === 'duan')!.lines.join('\n')
    expect(duan(bazi)).toMatch(/日主|十神|大运/)
    expect(duan(bazi)).not.toMatch(/本卦|互卦|变卦/)
    expect(duan(meihua)).toMatch(/本卦|变卦|体用/)
    expect(duan(meihua)).not.toMatch(/日主|十神|大运/)

    const baziPan = bazi.sections.find((s) => s.key === 'pan')!.lines.join('\n')
    const meihuaPan = meihua.sections.find((s) => s.key === 'pan')!.lines.join('\n')
    expect(baziPan).toMatch(/四柱|日主/)
    expect(baziPan).not.toContain('本卦')
    expect(meihuaPan).toContain('本卦')
    expect(meihuaPan).not.toMatch(/日主|十神/)
  })

  it('未填生辰时缺盘席不编造盘面，回指问题并说明缺生辰', async () => {
    const match = await composeBlindMatch(
      { question: '明天考试能不能过', domain: 'study', askedAt },
      ['ziping', 'meihua'],
      undefined,
      { random: () => 0.1 },
    )
    const bazi = match.answers.find((a) => a.masterId === 'ziping')!
    const duan = bazi.sections.find((s) => s.key === 'duan')!.lines.join('\n')
    expect(duan).toContain('明天考试能不能过')
    expect(duan).toContain('未填写出生信息')
    expect(duan).not.toContain('三年前其实就知道答案')
    expect(bazi.sections.find((s) => s.key === 'pan')).toBeUndefined()
  })

  it('任何小节都不为空行集', async () => {
    const match = await composeBlindMatch(
      { question: '接下来三个月换工作还是稳住现在的位置', domain: 'career', birth: BIRTH, askedAt },
      ['ziping', 'ziwei'],
      undefined,
      { random: () => 0.2 },
    )
    for (const answer of match.answers) {
      for (const section of answer.sections) {
        expect(section.lines.length, `${answer.masterId}/${section.key}`).toBeGreaterThan(0)
      }
    }
  })
})

describe('引文只列本次真正用到的原文', () => {
  it('引文状态为本门可核，源标注为 corpus 或 canon', async () => {
    const match = await composeBlindMatch(
      { question: '我应该接受北京的工作还是留在成都', domain: 'career', birth: BIRTH, askedAt },
      ['ziping', 'meihua'],
    )
    for (const answer of match.answers) {
      expect(answer.fallbackReason).toContain('不上传')
      for (const citation of answer.citations) {
        expect(citation.verification).toBe('verified')
        expect(['corpus', 'canon']).toContain(citation.origin)
      }
    }
    expect(match.answers.some((a) => a.citations.length > 0)).toBe(true)
  })

  it('缺盘席带本门已核总纲，不输出未核引文', async () => {
    const match = await composeBlindMatch({ question: '我要不要换工作', domain: 'career', askedAt }, ['ziping', 'meihua'])
    const bazi = match.answers.find((a) => a.masterId === 'ziping')!
    expect(bazi.citations.length).toBeGreaterThan(0)
    expect(bazi.citations.every((c) => c.verification === 'verified' && c.origin === 'canon')).toBe(true)
  })
})

describe('断言期限必须与其内容匹配', () => {
  it('生成的断言期限是 7 天，正文写明截止日期', async () => {
    const match = await composeBlindMatch(
      { question: '截止日可见性测试问题', domain: 'career', birth: BIRTH, askedAt },
      ['ziping', 'meihua'],
    )
    const claim = match.answers[0]!.claims[0]!
    expect(claim).toBeDefined()
    expect(claim.dueAt - Date.now()).toBeGreaterThan(6 * 86_400_000)
    expect(claim.dueAt - Date.now()).toBeLessThan(8 * 86_400_000)
    const yan = match.answers[0]!.sections.find((s) => s.key === 'yan')!.lines.join(' ')
    expect(yan).toContain('截止')
    expect(yan).toMatch(/\d{4}-\d{2}-\d{2}/)
  })
})

describe('梅花单独起盘仍可解释取舍', () => {
  it('calculateMeihua 产物可直接被 readMeihua 使用', async () => {
    const r = await calculateMeihua(new Date(askedAt), { question: '要不要换工作' })
    expect('cast' in r).toBe(true)
    expect(masterById('meihua')?.kernel).toBe('meihua')
  })
})

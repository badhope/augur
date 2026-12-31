import { describe, expect, it } from 'vitest'
import { beijingDateKey, beijingWallClock, toBeijingWallClockDate } from '@/core/beijingTime'
import { calculateQimen } from '@/core/qimen'
import { calculateLiuren } from '@/core/liuren'
import { calculateXiangfa } from '@/core/xiangfa'
import { BIRTH_MASTER_PAIRS, NO_BIRTH_MASTER_PAIRS, pickMasterPair } from '@/arena/pairing'
import { composeBlindMatch } from '@/arena/readingFlow'

const AT_2024_01_15_10 = Date.parse('2024-01-15T10:00:00+08:00')

describe('北京时间墙钟换算', () => {
  it('跨日边界按 Asia/Shanghai 归一，不依赖服务器时区', () => {
    const ts = Date.UTC(2023, 11, 31, 16, 30, 0) // 北京时间 2024-01-01 00:30
    expect(beijingWallClock(ts)).toMatchObject({ year: 2024, month: 1, day: 1, hour: 0, minute: 30 })
    const local = toBeijingWallClockDate(ts)
    expect([local.getFullYear(), local.getMonth(), local.getDate(), local.getHours(), local.getMinutes()]).toEqual([2024, 0, 1, 0, 30])
    expect(beijingDateKey(ts)).toBe('2024-01-01')
    expect(beijingDateKey(Date.UTC(2024, 0, 1, 15, 59, 0))).toBe('2024-01-01')
    expect(beijingDateKey(Date.UTC(2024, 0, 1, 16, 1, 0))).toBe('2024-01-02')
  })
})

describe('奇门遁甲内核', () => {
  it('复现 qimen-dunjia README 校验例：2024-01-15 10:00 → 小寒·中元·阳遁八局', () => {
    const chart = calculateQimen({ at: AT_2024_01_15_10 })
    expect('fact' in chart).toBe(true)
    if (!('fact' in chart)) return
    expect(chart.pillars).toMatchObject({ year: '癸卯', month: '乙丑', day: '戊寅', hour: '丁巳' })
    expect(chart).toMatchObject({
      dun: '阳遁',
      ju: 8,
      jieQi: '小寒',
      yuan: '中元',
      dingJu: '拆补',
      xunShou: '甲寅',
      fuShou: '癸',
      zhiFu: '天辅',
      zhiFuPalace: '坤',
      zhiShi: '杜门',
      zhiShiPalace: '兑',
      kongWang: '子丑',
      yiMa: '亥',
    })
    expect(chart.hourInput).toBe('2024011510')
    expect(chart.palaces).toHaveLength(9)
    expect(chart.palaces.map((p) => p.palace)).toEqual(['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'])
    const kun = chart.palaces.find((p) => p.palace === '坤')!
    expect(kun).toMatchObject({ number: 2, diPan: '辛', tianPan: '癸', star: '天辅', door: '伤门', deity: '值符' })
    expect(chart.palaces.find((p) => p.palace === '中')!.star).toBe('天禽')
    expect(chart.fact.kind).toBe('qimen')
    expect((chart.fact.fields.ninePalaces as string[]).join('')).not.toMatch(/[門離兌騰陳陰陽]/)
    expect(chart.fact.summary).toContain('阳遁八局')
  })

  it('同一小时不同分钟得到同一局（小时精度口径）', () => {
    const a = calculateQimen({ at: Date.parse('2024-01-15T10:01:00+08:00') })
    const b = calculateQimen({ at: Date.parse('2024-01-15T10:59:00+08:00') })
    if (!('fact' in a) || !('fact' in b)) throw new Error('expected qimen charts')
    expect(a.hourInput).toBe(b.hourInput)
    expect(a.fact.fields).toEqual(b.fact.fields)
  })

  it('非法时间返回错误而不是抛异常', () => {
    const bad = calculateQimen({ at: new Date('invalid') })
    expect('error' in bad).toBe(true)
  })
})

describe('大六壬内核', () => {
  it('固定回归例：2024-01-15 10:00 北京时间 → 四柱、月将、四课、三传稳定', () => {
    const chart = calculateLiuren({ at: AT_2024_01_15_10 })
    expect('fact' in chart).toBe(true)
    if (!('fact' in chart)) return
    expect(chart.pillars).toEqual({ year: '癸卯', month: '乙丑', day: '戊寅', hour: '丁巳' })
    expect(chart.dateInfo).toMatchObject({ yuejiang: '丑', xun: '甲戌', yima: '申', tianma: '辰', dingma: '丑' })
    expect(chart.dateInfo.kong).toEqual(['申', '酉'])
    expect(chart.zhanShi).toBe('巳')
    expect(chart.siKe.map((k) => [k.upper, k.lower, k.general])).toEqual([
      ['丑', '戊', '贵人'],
      ['酉', '丑', '勾陈'],
      ['戌', '寅', '六合'],
      ['午', '戌', '白虎'],
    ])
    expect(chart.sanChuan.map((k) => [k.stage, k.branch, k.general, k.relation, k.dunGan])).toEqual([
      ['初传', '戌', '六合', '兄弟', '甲'],
      ['中传', '午', '白虎', '父母', '壬'],
      ['末传', '寅', '天后', '官鬼', '戊'],
    ])
    expect(chart.keTi).toBe('重审·炎上')
    expect(Object.keys(chart.tianDiPan.diPan)).toEqual(['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'])
    expect(chart.tianDiPan.tianPan['子']).toBe('申')
    expect(chart.tianDiPan.tianJiang['子']).toBe('青龙')
    expect(chart.fact.kind).toBe('liuren')
    expect((chart.fact.fields.sanChuan as string[]).join('；')).toContain('初传 戌')
  })

  it('同一时刻重复排盘结果一致（确定性）', () => {
    const a = calculateLiuren({ at: AT_2024_01_15_10 })
    const b = calculateLiuren({ at: AT_2024_01_15_10 })
    if (!('fact' in a) || !('fact' in b)) throw new Error('expected liuren charts')
    expect(a.fact.fields).toEqual(b.fact.fields)
  })
})

describe('相法与现代观察内核', () => {
  it('只读文字自述，抽出时间/约束/资源/动作/关系/缺口', () => {
    const text = '接下来三个月我必须在月底前完成作品，手里只有两万预算；已经投了三家公司，但还不确定要不要接受 offer，家人担心我太累。'
    const chart = calculateXiangfa({ text, at: AT_2024_01_15_10 })
    expect('fact' in chart).toBe(true)
    if (!('fact' in chart)) return
    expect(chart.fact.kind).toBe('xiangfa')
    expect(chart.counts.horizon).toBeGreaterThan(0)
    expect(chart.counts.constraints).toBeGreaterThan(0)
    expect(chart.counts.resources).toBeGreaterThan(0)
    expect(chart.counts.actions).toBeGreaterThan(0)
    expect(chart.counts.relations).toBeGreaterThan(0)
    expect(chart.counts.gaps).toBeGreaterThan(0)
    expect(chart.counts.pressure).toBeGreaterThan(0)
    expect(chart.notes.join('\n')).toContain('不做人脸识别')
    expect(String(chart.fact.fields.boundary)).toContain('不做人脸识别')
  })

  it('提到外貌词时不推断外貌或健康，只显式声明边界', () => {
    const chart = calculateXiangfa({ text: '我长相不好看，身高不高，所以不敢去面试，下个月要投简历。' })
    if (!('fact' in chart)) throw new Error('expected xiangfa chart')
    expect(chart.appearanceMentioned).toBe(true)
    expect(chart.notes.join('\n')).toContain('不会据此推断任何性格、命运或健康结论')
    expect(chart.fact.summary).not.toContain('面相')
  })

  it('空文本返回错误而不是硬编', () => {
    expect('error' in calculateXiangfa({ text: '   ' })).toBe(true)
  })
})

describe('六师选对与盲测', () => {
  it('有生辰 15 对、无生辰 6 对，无生辰不排八字紫微', () => {
    expect(BIRTH_MASTER_PAIRS).toHaveLength(15)
    expect(NO_BIRTH_MASTER_PAIRS).toHaveLength(6)
    for (const pair of NO_BIRTH_MASTER_PAIRS) {
      expect(pair).not.toContain('ziping')
      expect(pair).not.toContain('ziwei')
    }
    for (const pair of BIRTH_MASTER_PAIRS) expect(pair[0]).not.toBe(pair[1])
  })

  it('选对确定且同日同问题稳定', () => {
    const request = { question: '我要不要换工作', domain: 'career' }
    expect(pickMasterPair(request, '2026-12-31')).toEqual(pickMasterPair(request, '2026-12-31'))
    const birth = { date: '1990-06-15', time: '08:30', gender: 'female' as const }
    const picked = pickMasterPair({ ...request, birth }, '2026-12-31')
    expect(picked).toHaveLength(2)
    expect(new Set(picked).size).toBe(2)
  })

  it('奇门与相法可以独立成席，盘面事实不串门', async () => {
    const match = await composeBlindMatch(
      {
        question: '接下来三个月我必须在月底前完成作品，但还不确定要不要投简历，我已经写了作品集。',
        domain: 'career',
        askedAt: AT_2024_01_15_10,
      },
      ['qimen', 'xiangfa'],
      undefined,
      { random: () => 0.1 },
    )
    expect(match.answers).toHaveLength(2)
    const qimen = match.answers.find((a) => a.masterId === 'qimen')!
    const xiangfa = match.answers.find((a) => a.masterId === 'xiangfa')!
    const pan = (a: typeof qimen) => a.sections.find((s) => s.key === 'pan')!.lines.join('\n')
    const duan = (a: typeof qimen) => a.sections.find((s) => s.key === 'duan')!.lines.join('\n')
    expect(pan(qimen)).toContain('阳遁八局')
    expect(pan(qimen)).not.toContain('文字自述')
    expect(duan(qimen)).toMatch(/值符|值使|九宫/)
    expect(duan(qimen)).not.toMatch(/观行不观相|自述共/)
    expect(pan(xiangfa)).toContain('自述字数')
    expect(pan(xiangfa)).not.toContain('阳遁')
    expect(duan(xiangfa)).toMatch(/观行不观相|只读你写下的行为与处境/)
  })
})

import { describe, expect, it } from 'vitest'
import { branchRelation, dayMasterRelation, stemCombine, tenGodOf } from '@/core/relations'

describe('干支结构关系', () => {
  it('十神映射与历法库样本一致', () => {
    // 1995-08-16 14:30：日主己土，年乙木七杀、月甲木正官、时辛金食神
    expect(tenGodOf('己', '乙')).toBe('七杀')
    expect(tenGodOf('己', '甲')).toBe('正官')
    expect(tenGodOf('己', '辛')).toBe('食神')
    // 1992-11-03 19:00：日主癸水，年壬水劫财、月庚金正印
    expect(tenGodOf('癸', '壬')).toBe('劫财')
    expect(tenGodOf('癸', '庚')).toBe('正印')
    // 1990-06-15 08:30：日主辛金，月壬水伤官
    expect(tenGodOf('辛', '壬')).toBe('伤官')
    expect(tenGodOf('', '甲')).toBe('')
  })

  it('日主五行生克关系只描述结构', () => {
    expect(dayMasterRelation('甲', '丙').key).toBe('a-generates-b')
    expect(dayMasterRelation('丙', '甲').key).toBe('b-generates-a')
    expect(dayMasterRelation('己', '癸').key).toBe('a-controls-b')
    expect(dayMasterRelation('癸', '己').key).toBe('b-controls-a')
    expect(dayMasterRelation('甲', '乙').key).toBe('same')
    expect(dayMasterRelation('甲', '丙').label).toContain('木生火')
  })

  it('天干五合与地支合冲害同支', () => {
    expect(stemCombine('甲', '己')).toBe('甲己合')
    expect(stemCombine('丁', '壬')).toBe('丁壬合')
    expect(stemCombine('甲', '乙')).toBe('')
    expect(stemCombine('甲', '甲')).toBe('')
    expect(branchRelation('子', '丑').key).toBe('combine')
    expect(branchRelation('子', '午').key).toBe('clash')
    expect(branchRelation('子', '未').key).toBe('harm')
    expect(branchRelation('寅', '寅').key).toBe('same')
    expect(branchRelation('子', '寅').key).toBe('none')
  })
})

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import {
  FLAT_NAV,
  NAV_GROUPS,
  findNavGroupForPath,
  isGroupActive,
  isNavItemActive,
  UTILITY_NAV,
} from '../app/utils/navigation'

describe('全站多级导航目录', () => {
  it('四组目录覆盖全部业务入口且路径不重复', () => {
    expect(NAV_GROUPS.map((group) => group.label)).toEqual(['问占', '排盘', '典籍', '手记'])
    expect(NAV_GROUPS.map((group) => group.id)).toEqual(['ask', 'chart', 'canon', 'journal'])
    expect(FLAT_NAV).toHaveLength(13)
    const targets = FLAT_NAV.map((item) => item.to)
    expect(new Set(targets).size).toBe(targets.length)
    for (const group of NAV_GROUPS) expect(group.items.length).toBeGreaterThanOrEqual(2)
    expect(UTILITY_NAV.map((item) => item.to)).toEqual(['/me', '/about'])
  })

  it('排盘入口按 tab 精确区分当前态', () => {
    const bazi = FLAT_NAV.find((item) => item.id === 'bazi')!
    const ziwei = FLAT_NAV.find((item) => item.id === 'ziwei')!
    const meihua = FLAT_NAV.find((item) => item.id === 'meihua')!
    const compare = FLAT_NAV.find((item) => item.id === 'compare')!
    expect(isNavItemActive(bazi, '/chart', {})).toBe(true)
    expect(isNavItemActive(ziwei, '/chart', {})).toBe(false)
    expect(isNavItemActive(ziwei, '/chart', { tab: 'ziwei' })).toBe(true)
    expect(isNavItemActive(meihua, '/chart', { tab: 'meihua' })).toBe(true)
    expect(isNavItemActive(compare, '/chart', { tab: 'compare' })).toBe(true)
    expect(isNavItemActive(ziwei, '/chart', { tab: 'compare' })).toBe(false)
    expect(isNavItemActive(bazi, '/chart/other', { tab: 'bazi' })).toBe(false)
  })

  it('按路径归属频道分组并识别详情页', () => {
    expect(findNavGroupForPath('/divine')?.id).toBe('ask')
    expect(findNavGroupForPath('/chart', { tab: 'meihua' })?.id).toBe('chart')
    expect(findNavGroupForPath('/library/meihua-yishu/volume-1')?.id).toBe('canon')
    expect(findNavGroupForPath('/knowledge/wuxing-shengke')?.id).toBe('canon')
    expect(findNavGroupForPath('/graph')?.id).toBe('canon')
    expect(isNavItemActive(FLAT_NAV.find((item) => item.id === 'graph')!, '/graph')).toBe(true)
    expect(findNavGroupForPath('/library/notes')?.id).toBe('canon')
    const canonGroup = NAV_GROUPS.find((group) => group.id === 'canon')!
    const libraryItem = canonGroup.items.find((item) => item.id === 'library')!
    const notesItem = canonGroup.items.find((item) => item.id === 'notes')!
    expect(isNavItemActive(notesItem, '/library/notes')).toBe(true)
    expect(isNavItemActive(libraryItem, '/library/notes')).toBe(false)
    expect(isNavItemActive(libraryItem, '/library/suwen/ch1')).toBe(true)
    expect(findNavGroupForPath('/articles/three-systems-boundaries')?.id).toBe('journal')
    expect(findNavGroupForPath('/')).toBeNull()
    expect(findNavGroupForPath('/reading/rd_x')).toBeNull()
    const canon = NAV_GROUPS.find((group) => group.id === 'canon')!
    expect(isGroupActive(canon, '/knowledge', { category: 'meihua' })).toBe(true)
    expect(isGroupActive(canon, '/divine')).toBe(false)
  })
})

describe('窄屏频道栏与指标卡细节（v1.5.1）', () => {
  const root = fileURLToPath(new URL('..', import.meta.url))

  it('二级频道栏进入页面时把激活项滚入视野并提示横向滑动', () => {
    const bar = readFileSync(resolve(root, 'app/components/ChannelBar.vue'), 'utf8')
    expect(bar).toContain('revealActiveLink')
    expect(bar).toContain('scrollTo')
    expect(bar).toContain('nextTick')
    expect(bar).toContain('document.fonts')
    const navCss = readFileSync(resolve(root, 'app/assets/css/nav.css'), 'utf8')
    expect(navCss).toContain('mask-image: linear-gradient(90deg, #000 0%, #000 calc(100% - 22px), transparent 100%)')
    expect(navCss).toContain('padding-right: 26px')
  })

  it('个人中心应验统计注释按片段换行，避免单个数字落单', () => {
    const me = readFileSync(resolve(root, 'app/pages/me.vue'), 'utf8')
    expect(me).toContain('stat-note-seg')
    const css = readFileSync(resolve(root, 'app/assets/css/main.css'), 'utf8')
    expect(css).toContain('.stat-note-seg')
    expect(css).toContain('text-wrap: balance')
  })
})

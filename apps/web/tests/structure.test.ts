import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { AUGUR_VERSION } from '@augur/shared'

const root = fileURLToPath(new URL('..', import.meta.url))
const repo = resolve(root, '../..')
const read = (path: string) => readFileSync(resolve(root, path), 'utf8')

describe('v2.5.1 语义与可访问性强化：版本单一真源、单 main 与页签面板关联', () => {
  it('版本号在 Web / Agent / 页脚 / 关于页共用 AUGUR_VERSION，不再写死旧版本', () => {
    expect(AUGUR_VERSION).toMatch(/^\d+\.\d+\.\d+$/)
    for (const file of ['package.json', 'apps/web/package.json', 'apps/agent/package.json', 'packages/core/package.json', 'packages/shared/package.json', 'packages/db/package.json']) {
      const pkg = JSON.parse(readFileSync(resolve(repo, file), 'utf8')) as { version: string }
      expect(pkg.version, file).toBe(AUGUR_VERSION)
    }
    for (const path of ['app/components/SiteFooter.vue', 'app/pages/about.vue', 'server/api/health.get.ts']) {
      expect(read(path), path).toContain('AUGUR_VERSION')
      expect(read(path), path).not.toMatch(/v?2\.2\.0/)
    }
    const agentApp = readFileSync(resolve(repo, 'apps/agent/src/app.ts'), 'utf8')
    expect(agentApp).toContain('AUGUR_VERSION')
    expect(agentApp).not.toContain("version: '2.0.1'")
    expect(agentApp).not.toContain("version: '2.2.0'")
  })

  it('首页六副镜片全部渲染：六种体系与六种插图，不再只有三张卡', () => {
    const page = read('app/pages/index.vue')
    expect(page).toContain('<SystemArt :art="item.art" />')
    const artEntries = [...page.matchAll(/^\s+art: '(bazi|ziwei|meihua|qimen|liuren|xiangfa)',/gm)].map((m) => m[1])
    expect(artEntries).toEqual(['bazi', 'ziwei', 'meihua', 'qimen', 'liuren', 'xiangfa'])
    expect(page).toContain("link: '/chart?tab=qimen'")
    expect(page).toContain("link: '/chart?tab=liuren'")
    expect(page).toContain("link: '/chart?tab=xiangfa'")
    expect(page).not.toContain('<!-- 三套系统 -->')
    expect(page).not.toContain('<!-- 三师 -->')

    const art = read('app/components/SystemArt.vue')
    for (const kind of ['bazi', 'ziwei', 'meihua', 'qimen', 'liuren', 'xiangfa']) {
      expect(art, kind).toContain(`'${kind}'`)
    }
    expect(art).toContain('观行')
    expect(art).toContain('不观相')
  })

  it('关于页与六系统一致：六类默认引擎、问事步骤覆盖奇门/六壬/相法', () => {
    const about = read('app/pages/about.vue')
    for (const word of ['奇门', '大六壬', '相法', '七类信号', '不接图像']) {
      expect(about, word).toContain(word)
    }
    expect(about).toContain('六位先生中选对')
    expect(about).not.toContain('无生辰则按时刻起梅花。')
    expect(about).toContain('steps-grid-six')
  })

  it('旧版 AI 会诊流式代理与 NDJSON 路由已移除，只保留 UIMessage Stream', () => {
    expect(existsSync(resolve(root, 'server/api/consult.post.ts'))).toBe(false)
    expect(existsSync(resolve(root, 'server/api/consult/stream.post.ts'))).toBe(false)
    const agentApp = readFileSync(resolve(repo, 'apps/agent/src/app.ts'), 'utf8')
    expect(agentApp).not.toContain("app.post('/api/consult/stream'")
    expect(agentApp).toContain("app.post('/api/consult/ui'")
  })

  it('CSS 已按域拆分，旧版会诊结果与工具列表死样式已清除', () => {
    const nuxt = readFileSync(resolve(root, 'nuxt.config.ts'), 'utf8')
    const order = ['main.css', 'report.css', 'knowledge.css', 'reader.css', 'ai-consult-v2.css', 'day.css']
    const positions = order.map((name) => nuxt.indexOf(`~/assets/css/${name}`))
    expect(positions.every((pos) => pos >= 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
    for (const name of ['main.css', 'report.css', 'knowledge.css', 'reader.css', 'ai-consult-v2.css']) {
      expect(existsSync(resolve(root, 'app/assets/css', name)), name).toBe(true)
    }
    expect(readFileSync(resolve(root, 'app/assets/css/main.css'), 'utf8').split('\n').length).toBeLessThan(6000)
    const allCss = ['main.css', 'report.css', 'knowledge.css', 'reader.css', 'ai-consult-v2.css', 'day.css', 'theme-dark.css', 'xuanqiong.css']
      .map((name) => readFileSync(resolve(root, 'app/assets/css', name), 'utf8'))
      .join('\n')
    for (const dead of ['.agent-result', '.agent-point', '.agent-empty', '.agent-source-list', '.ai-thinking-note', '.ai-tool-list']) {
      expect(allCss, dead).not.toContain(dead)
    }
    expect(existsSync(resolve(root, 'app/components/SystemArt.vue'))).toBe(true)
  })


  it('v2.4.0 修复：Toaster 只在客户端挂载，首页统计为六套内核', () => {
    const app = read('app/app.vue')
    expect(app).toMatch(/<ClientOnly>\s*<Toaster/)
    expect(app).not.toMatch(/<MotionConfig[^>]*>\s*<Toaster/)
    const page = read('app/pages/index.vue')
    expect(page).toContain('<div class="stat-value">6<span>套</span></div>')
    expect(page).not.toContain('<div class="stat-value">3<span>套</span></div>')
    expect(read('app/components/ChannelBar.vue')).toContain('六套体系与合盘页签')
  })

  it('v2.4.0 交互：页签支持方向键/Home/End 漫游焦点，检索结果区有 aria-live', () => {
    const tabs = read('app/components/SectionTabs.vue')
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End', ':tabindex']) {
      expect(tabs, key).toContain(key)
    }
    const chart = read('app/pages/chart.vue')
    for (const key of ['onTabKeydown', 'ArrowRight', 'ArrowLeft', 'Home', 'End', ':tabindex="tab === item.id ? 0 : -1"']) {
      expect(chart, key).toContain(key)
    }
    expect(read('app/pages/library/index.vue')).toContain('aria-live="polite"')
  })


  it('v2.5.1 语义：页面不再嵌套 main，布局提供跳到主要内容与唯一主区域', () => {
    const layout = read('app/layouts/default.vue')
    expect(layout).toContain('href="#main-content"')
    expect(layout).toContain('id="main-content"')
    expect(layout).toContain('tabindex="-1"')
    expect(readFileSync(resolve(root, 'app/assets/css/main.css'), 'utf8')).toContain('.skip-link')
    expect(read('app/pages/library/[book]/[chapter].vue')).not.toContain('<main')
    expect(read('app/pages/library/[book]/[chapter].vue')).toContain('<article class="chapter-main">')
    expect(read('app/pages/knowledge/[slug].vue')).not.toContain('<main')
    expect(read('app/pages/knowledge/[slug].vue')).toContain('<article class="kb-detail-main">')
    expect(readFileSync(resolve(root, 'nuxt.config.ts'), 'utf8')).toContain("content: 'light dark'")
  })

  it('v2.5.1 可访问性：页签与面板关联、排盘结果 live region、图谱画布退出 Tab 顺序、主题按钮语义', () => {
    const tabs = read('app/components/SectionTabs.vue')
    for (const needle of ['idPrefix', 'aria-controls', '-tab-', '-panel-']) expect(tabs, needle).toContain(needle)
    const library = read('app/pages/library/index.vue')
    for (const needle of ['id-prefix="library"', 'id="library-panel-books"', 'aria-labelledby="library-tab-books"', 'id="library-panel-search"', 'aria-labelledby="library-tab-search"', 'role="search"']) expect(library, needle).toContain(needle)
    const masters = read('app/pages/masters.vue')
    for (const needle of ['id-prefix="masters"', 'id="masters-panel-intro"', 'id="masters-panel-ranking"', 'role="tabpanel"']) expect(masters, needle).toContain(needle)
    const chart = read('app/pages/chart.vue')
    for (const needle of [':aria-controls="`chart-panel-${item.id}`"', ':id="`chart-panel-${tab}`"', 'role="tabpanel"', 'aria-live="polite"']) expect(chart, needle).toContain(needle)
    expect(read('app/components/SiteHeader.vue')).not.toContain(':aria-pressed="isLight"')
    expect(read('app/components/MobileDrawer.vue')).not.toContain(':aria-pressed="isLight"')
    const canvas = read('app/components/KnowledgeGraphCanvas.client.vue')
    for (const needle of ['normalizeCanvasAccessibility', "canvas.setAttribute('tabindex', '-1')", "canvas.setAttribute('aria-hidden', 'true')", 'role="img"']) expect(canvas, needle).toContain(needle)
  })

  it('v2.5.3 滚动与动效：换页即时归位、短时回顶、倾斜分主题、触屏不挂倾斜', () => {
    const mainCss = readFileSync(resolve(root, 'app/assets/css/main.css'), 'utf8')
    const reportCss = readFileSync(resolve(root, 'app/assets/css/report.css'), 'utf8')
    expect(mainCss).not.toContain('scroll-behavior: smooth')
    expect(reportCss).not.toContain('scroll-behavior: smooth')

    const motion = read('app/utils/motion.ts')
    for (const needle of ['prefers-reduced-motion: reduce', 'requestAnimationFrame', "addEventListener('wheel'", "addEventListener('touchstart'", "behavior: 'instant'", '460']) {
      expect(motion, needle).toContain(needle)
    }

    const backToTop = read('app/components/BackToTop.vue')
    expect(backToTop).toContain('smoothScrollToY(0)')
    expect(backToTop).not.toContain("behavior: reduce ? 'auto' : 'smooth'")

    const plugin = read('app/plugins/cosmic-effects.client.ts')
    expect(plugin).toContain('if (reduceMotion || coarsePointer) {')
    expect(plugin).toContain('clearTilt()')

    const xuanqiong = readFileSync(resolve(root, 'app/assets/css/xuanqiong.css'), 'utf8')
    expect(xuanqiong).toContain('.home-hero-copy > * {\n  animation: hero-copy-rise')
    expect(xuanqiong).toContain("html[data-theme='dark'] [data-tilt].is-tilting")
    const lightTilt = xuanqiong.slice(xuanqiong.indexOf('[data-tilt].is-tilting {'), xuanqiong.indexOf("html[data-theme='dark'] [data-tilt].is-tilting"))
    expect(lightTilt).toContain('var(--shadow')
    expect(lightTilt).not.toContain('rgba(0, 0, 0, 0.52)')
    expect(readFileSync(resolve(root, 'app/assets/css/nav.css'), 'utf8')).toContain('.nav-group::after')

    const reading = read('app/pages/reading/[id].vue')
    expect(reading).toContain('smoothScrollToY(')
    expect(reading).not.toContain("behavior: reduce ? 'auto' : 'smooth'")
  })
})

#!/usr/bin/env node
/**
 * AI 会诊浏览器 E2E 脚本（M4-03，不把 Playwright 加入生产依赖）。
 *
 * 用法：
 *   node scripts/e2e-ai-consult.mjs --base http://127.0.0.1:3000 [--online] [--screenshots ./shots]
 * 可选环境变量：
 *   PLAYWRIGHT_MODULE_PATH   指定 playwright 模块所在目录（默认尝试项目/全局预装路径）
 *   PLAYWRIGHT_CHROMIUM_EXECUTABLE  指定 Chromium 可执行文件
 * 覆盖：问事→AI 会诊完成、会话内查找、流式排队、长回答大纲、快捷改写分支、TXT 附件、导出 HTML、
 *      只读快照创建→匿名读取→撤销 404、多标签同步、重新会诊 8 秒撤销、移动端无横向溢出。
 */
import { createRequire } from 'node:module'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const getArg = (name, fallback = '') => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback
}
const hasFlag = (name) => process.argv.includes(name)
const base = getArg('--base', process.env.AUGUR_E2E_BASE || 'http://127.0.0.1:3000').replace(/\/+$/, '')
const online = hasFlag('--online')
const shotsDir = getArg('--screenshots', process.env.AUGUR_E2E_SHOTS || '')
const skipRewrite = hasFlag('--skip-rewrite')

async function loadPlaywright() {
  const candidates = [process.env.PLAYWRIGHT_MODULE_PATH, '', '/opt/vm/preinstall/npm-global/lib/node_modules/'].filter((v) => v !== undefined)
  for (const dir of candidates) {
    try {
      const req = dir ? createRequire(join(dir, 'index.js')) : createRequire(import.meta.url)
      return req('playwright')
    } catch {
      /* try next */
    }
  }
  throw new Error('未找到 playwright，请设置 PLAYWRIGHT_MODULE_PATH 或全局安装 playwright')
}

function findChromium(playwright) {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  const candidates = [
    playwright.chromium.executablePath?.(),
    join(homedir(), '.cache/ms-playwright/chromium-1260/chrome-linux64/chrome'),
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean)
  return candidates.find((candidate) => existsSync(candidate))
}

const results = []
function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
}

async function main() {
  const playwright = await loadPlaywright()
  const { chromium } = playwright
  const executablePath = findChromium(playwright)
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox'],
  })
  if (shotsDir) await mkdir(shotsDir, { recursive: true })
  const shot = async (page, name) => {
    if (!shotsDir) return
    await page.screenshot({ path: join(shotsDir, `${name}.png`), fullPage: false })
  }
  const contextOptions = { viewport: { width: 1440, height: 1050 }, ignoreHTTPSErrors: online, acceptDownloads: true }
  const ctx = await browser.newContext(contextOptions)
  const page = await ctx.newPage()
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') pageErrors.push(`${message.text()} @ ${message.location()?.url || 'unknown'}`)
  })

  const waitDone = async (target, timeout = 120_000) => {
    const started = Date.now()
    for (;;) {
      const state = await target
        .evaluate(() => {
          const status = document.querySelector('#ai-consult .ai-consult-status')
          return {
            text: status?.textContent || '',
            stop: Boolean(document.querySelector('#ai-consult .ai-action-stop')),
            done: Boolean(status && status.textContent.includes('会诊完成')),
          }
        })
        .catch(() => null)
      if (state && state.done && !state.stop) return true
      if (Date.now() - started > timeout) return false
      await target.waitForTimeout(300)
    }
  }

  // 1. 问事 → 自动 AI 会诊
  await page.goto(`${base}/divine`, { waitUntil: 'networkidle' })
  await page.locator('textarea').first().fill('我最近在考虑是否要离开现在的工作岗位，去一个新的城市发展。目前有一个机会，但家人希望我留在本地。')
  await page.locator('button[type="submit"]').first().click()
  await page.waitForURL(/\/reading\//, { timeout: 60_000 })
  const readingUrl = page.url()
  const initialDone = await waitDone(page, 120_000)
  record('问事并完成首轮 AI 会诊', initialDone)
  await page.waitForTimeout(600)
  await shot(page, 'e2e-reading')

  // 2. 会话内查找
  await page.locator('#ai-consult .ai-consult-head-actions button', { hasText: '查找' }).click()
  await page.locator('#ai-consult .ai-search-input').fill('工作')
  await page.waitForTimeout(350)
  const searchCount = (await page.locator('#ai-consult .ai-search-count').innerText()).trim()
  await page.locator('#ai-consult .ai-search-input').press('Enter')
  await page.waitForTimeout(250)
  const searchMoved = (await page.locator('#ai-consult .ai-search-count').innerText()).trim()
  record('会话内查找显示命中并跳转', Boolean(searchCount && searchCount !== '0 / 0' && searchMoved !== '0 / 0'), `${searchCount} → ${searchMoved}`)
  await page.locator('#ai-consult .ai-search-input').press('Escape')
  record('查找栏 Esc 关闭', (await page.locator('#ai-consult .ai-search-bar').count()) === 0)

  // 3. 流式追问排队（延迟下一轮请求制造流式窗口）
  let delayNext = 0
  await page.route('**/api/consult/ui', async (route) => {
    if (delayNext > 0) {
      delayNext -= 1
      await new Promise((resolve) => setTimeout(resolve, 1500))
    }
    await route.continue()
  })
  const input = page.locator('#ai-consult .ai-followup-input')
  delayNext = 1
  await input.fill('如果三个月内没有明确消息，我第一步先做什么？')
  await page.locator('#ai-consult .ai-followup-form button[type="submit"]').click()
  await page.waitForSelector('#ai-consult .ai-action-stop', { timeout: 15_000 })
  await input.fill('那如果机会在南方，我需要先准备什么？')
  await page.locator('#ai-consult .ai-followup-form button[type="submit"]').click()
  await page.waitForTimeout(350)
  const queueCount = await page.locator('#ai-consult .ai-queue-list li').count()
  record('流式期间追问入队显示待发送', queueCount === 1, `items=${queueCount}`)
  await shot(page, 'e2e-queue')
  const drainStart = Date.now()
  let drained = false
  for (;;) {
    const st = await page.evaluate(() => ({
      users: document.querySelectorAll('#ai-consult .ai-followup-bubble').length,
      queue: document.querySelectorAll('#ai-consult .ai-queue-list li').length,
      done: (document.querySelector('#ai-consult .ai-consult-status')?.textContent || '').includes('会诊完成'),
      stop: Boolean(document.querySelector('#ai-consult .ai-action-stop')),
    }))
    if (st.users >= 2 && st.queue === 0 && st.done && !st.stop) {
      drained = true
      break
    }
    if (Date.now() - drainStart > 150_000) break
    await page.waitForTimeout(400)
  }
  record('当前轮完成后自动发送排队追问', drained)

  // 4. 长回答大纲
  const hasOutline = (await page.locator('#ai-consult .ai-outline-toggle').count()) > 0
  if (hasOutline) {
    await page.locator('#ai-consult .ai-outline-toggle').click()
    const outlineItems = await page.locator('#ai-consult .ai-outline-item').count()
    await page.locator('#ai-consult .ai-outline-item').first().click()
    record('长回答大纲可展开并跳转', outlineItems >= 2, `items=${outlineItems}`)
  } else {
    record('长回答大纲可展开并跳转', true, '当前回答未触发长回答大纲（跳过）')
  }

  // 5. 快捷改写预设生成新版本（可通过 --skip-rewrite 跳过真实模型调用）
  if (!skipRewrite) {
    const rewriteBtn = page.locator('#ai-consult .ai-rewrite-btn', { hasText: '更简洁' }).first()
    if (await rewriteBtn.count()) {
      await rewriteBtn.click()
      await page.waitForTimeout(500)
      const rewriteDone = await waitDone(page, 120_000)
      await page.waitForTimeout(600)
      const branchCount = await page.locator('#ai-consult .ai-branch-picker').count()
      record('快捷改写生成新版本并进入分支', rewriteDone && branchCount > 0, `branch=${branchCount}`)
    } else {
      record('快捷改写生成新版本并进入分支', false, '未找到改写按钮')
    }
  }

  // 6. TXT 附件校验
  const tmpFile = join(tmpdir(), `augur-e2e-${Date.now()}.txt`)
  await writeFile(tmpFile, '补充资料：每周可投入两小时准备，孩子周三需要接送。', 'utf8')
  await page.locator('#ai-consult input[type="file"]').setInputFiles(tmpFile)
  await page.waitForTimeout(350)
  const attachmentText = await page.locator('#ai-consult .ai-attachment-chip').first().innerText().catch(() => '')
  record('TXT 附件进入证据输入区', attachmentText.includes('字'), attachmentText.replace(/\s+/g, ' ').slice(0, 40))
  await page.locator('#ai-consult .ai-attachment-chip button').first().click().catch(() => {})
  await rm(tmpFile, { force: true }).catch(() => {})

  // 7. 导出弹窗：全版本 + 可打印 HTML
  await page.locator('#ai-consult .ai-consult-head-actions button', { hasText: '导出记录' }).click()
  await page.waitForSelector('.ai-export-card', { timeout: 6000 })
  const exportOptions = page.locator('.ai-export-modal .ai-export-option input[type="checkbox"]')
  if ((await exportOptions.count()) >= 2) await exportOptions.nth(1).check()
  const downloadPromise = page.waitForEvent('download', { timeout: 10_000 })
  await page.locator('.ai-export-modal button', { hasText: '下载 HTML' }).click()
  const download = await downloadPromise
  record('导出可打印 HTML 并触发下载', /augur-ai-consult-.*\.html$/.test(download.suggestedFilename()), download.suggestedFilename())
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)

  // 8. 只读会诊快照：创建 → 匿名读取 → 撤销 404
  await page.locator('#ai-consult .ai-consult-head-actions button', { hasText: '分享快照' }).click()
  await page.waitForSelector('.ai-share-card', { timeout: 6000 })
  await page.waitForTimeout(400)
  await page.locator('.ai-share-confirm input').check()
  await page.locator('.ai-share-options input[type="checkbox"]').first().check()
  await page.locator('.ai-share-actions .btn-primary').click()
  await page.waitForSelector('.ai-share-active', { timeout: 10000 })
  const shareUrl = await page.locator('.ai-share-link-row input').inputValue()
  const anon = await browser.newContext({ ...contextOptions })
  const anonPage = await anon.newPage()
  const anonResp = await anonPage.goto(shareUrl, { waitUntil: 'networkidle' })
  await anonPage.waitForTimeout(500)
  const anonInfo = await anonPage.evaluate(() => ({
    turns: document.querySelectorAll('.consult-snapshot-turn').length,
    textarea: document.querySelectorAll('textarea').length,
    robots: document.querySelector('meta[name="robots"]')?.content || '',
  }))
  record('匿名打开只读快照且无输入框/noindex', anonResp?.status() === 200 && anonInfo.turns >= 1 && anonInfo.textarea === 0 && anonInfo.robots.includes('noindex'), JSON.stringify(anonInfo))
  await shot(anonPage, 'e2e-share-public')
  await page.locator('.ai-share-actions .ai-share-revoke').click()
  await page.waitForTimeout(150)
  await page.locator('.ai-share-actions .ai-share-revoke').click()
  await page.waitForSelector('.ai-share-options', { timeout: 8000 })
  const afterRevoke = await anonPage.goto(shareUrl, { waitUntil: 'networkidle' })
  record('撤销快照后匿名访问 404', afterRevoke?.status() === 404)
  await anon.close()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)

  // 9. 两个标签页 BroadcastChannel 同步（切分支后另一页更新）
  const page2 = await ctx.newPage()
  await page2.goto(readingUrl, { waitUntil: 'networkidle' })
  await page2.waitForTimeout(900)
  const picker = page.locator('#ai-consult .ai-branch-picker .ai-branch-btn').first()
  if ((await picker.count()) > 0) {
    await picker.click()
    await page2.waitForTimeout(1100)
    const synced = await page2.evaluate(() => ({
      bubbles: document.querySelectorAll('#ai-consult .ai-followup-bubble').length,
      picker: document.querySelector('#ai-consult .ai-branch-picker')?.textContent?.trim() || '',
    }))
    const page1Bubbles = await page.locator('#ai-consult .ai-followup-bubble').count()
    record('多标签页会诊状态同步', synced.bubbles === page1Bubbles && Boolean(synced.picker), JSON.stringify(synced))
  } else {
    record('多标签页会诊状态同步', true, '无多版本分支可切换（跳过）')
  }
  await page2.close()

  // 10. 重新会诊 8 秒撤销
  const bubblesBefore = await page.locator('#ai-consult .ai-followup-bubble').count()
  await page.locator('#ai-consult .ai-consult-head-actions button', { hasText: '重新会诊' }).click()
  await page.waitForSelector('#ai-consult .ai-undo-bar', { timeout: 6000 })
  await page.locator('#ai-consult .ai-undo-btn').click()
  await page.waitForTimeout(900)
  const bubblesAfter = await page.locator('#ai-consult .ai-followup-bubble').count()
  record('重新会诊 8 秒内可撤销恢复旧对话', bubblesAfter === bubblesBefore, `${bubblesBefore} → ${bubblesAfter}`)
  await page.waitForTimeout(400)
  await shot(page, 'e2e-reading-after')

  // 11. 移动端无横向溢出
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ignoreHTTPSErrors: online, storageState: await ctx.storageState() })
  const mobilePage = await mobile.newPage()
  await mobilePage.goto(readingUrl, { waitUntil: 'networkidle' })
  await mobilePage.waitForTimeout(1200)
  const overflow = await mobilePage.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
  record('390px 报告 AI 会诊无横向溢出', overflow.sw <= overflow.cw, JSON.stringify(overflow))
  await shot(mobilePage, 'e2e-reading-mobile')
  await mobile.close()

  record('页面运行无 console/page 错误', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '))
  await browser.close()

  const passed = results.filter((item) => item.ok).length
  console.log(`\nE2E 结果：${passed}/${results.length} 通过`)
  if (passed < results.length) process.exit(1)
}

main().catch((error) => {
  console.error('[e2e-ai-consult] 失败:', error)
  process.exit(1)
})

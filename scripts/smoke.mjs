#!/usr/bin/env node
/**
 * Augur 发版后冒烟检查（零依赖，只用 Node 22 内置 fetch）。
 *
 * 用法：
 *   node scripts/smoke.mjs                              # 默认检查 http://127.0.0.1:3000
 *   AUGUR_SMOKE_BASE=https://augur.badhope.top node scripts/smoke.mjs
 *
 * 不替代 tests/ 与浏览器巡检，只用于部署后快速确认：版本、关键页面、404 语义、
 * 私有页缓存边界、robots/sitemap、检索参数边界与基础安全头是否都在线。
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
const base = String(process.env.AUGUR_SMOKE_BASE || process.argv[2] || 'http://127.0.0.1:3000').replace(/\/+$/, '')

async function request(path, init = {}) {
  const res = await fetch(`${base}${path}`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(20_000),
    ...init,
  })
  const text = await res.text()
  return { res, text, headers: res.headers }
}

const failures = []
let passed = 0

async function check(name, fn) {
  try {
    await fn()
    passed += 1
    console.log(`  ✓ ${name}`)
  } catch (error) {
    failures.push({ name, message: error instanceof Error ? error.message : String(error) })
    console.error(`  ✗ ${name}：${failures.at(-1).message}`)
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message)
}

function expectEqual(actual, expected, label) {
  if (actual !== expected) throw new Error(`${label}：期望 ${expected}，实际 ${actual}`)
}

// 反向代理可能重复追加同名安全头（如 nosniff, nosniff），按逗号拆分后按 token 判断
function headerValues(headers, name) {
  return (headers.get(name) || '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
}

console.log(`Augur 冒烟检查 · ${base} · 目标版本 ${pkg.version}\n`)

await check('/api/health 返回当前版本且数据库就绪', async () => {
  const { res, text } = await request('/api/health')
  expectEqual(res.status, 200, 'HTTP 状态')
  const body = JSON.parse(text)
  expectEqual(body.ok, true, 'ok')
  expectEqual(body.version, pkg.version, 'version')
  expectEqual(body.db, 'ready', 'db')
})

await check('/api/health 带基础安全头与私有缓存头', async () => {
  const { headers } = await request('/api/health')
  expect(headerValues(headers, 'x-content-type-options').includes('nosniff'), 'x-content-type-options 缺失')
  expect(headerValues(headers, 'x-frame-options').includes('sameorigin'), 'x-frame-options 缺失')
  expect(headerValues(headers, 'referrer-policy').some((v) => v.includes('strict-origin')), 'referrer-policy 缺失')
  expect(headerValues(headers, 'cache-control').some((v) => v.includes('no-store')), 'API 应默认 private, no-store')
})

await check('公共页面全部 200', async () => {
  const pages = ['/', '/divine', '/chart', '/oracle', '/library', '/library/suwen/ch1', '/knowledge', '/knowledge/yongshen', '/graph', '/articles', '/articles/three-systems-boundaries', '/about', '/masters']
  for (const page of pages) {
    const { res, text } = await request(page)
    expectEqual(res.status, 200, `${page} 状态`)
    expect(text.includes('Augur'), `${page} 缺少 Augur 页面标识`)
  }
})

await check('/api/graph 输出可验证的知识关系图', async () => {
  const { res, text } = await request('/api/graph')
  expectEqual(res.status, 200, '/api/graph 状态')
  const body = JSON.parse(text)
  expect(body.ok === true, '/api/graph 应返回 ok')
  const ids = new Set(body.data.nodes.map((node) => node.id))
  expect(body.data.nodes.length >= 30, '图谱节点过少')
  expect(body.data.edges.length >= 50, '图谱关系过少')
  expect(body.data.edges.every((edge) => ids.has(edge.source) && ids.has(edge.target)), '存在悬空边')
  expect(body.data.nodes.some((node) => node.id === 'concept:yongshen'), '缺少用神词条')
  expect(body.data.nodes.some((node) => node.id === 'master:ziping'), '缺少三师节点')
})

await check('不存在的内容返回真实 404', async () => {
  for (const page of ['/articles/__augur_missing__', '/reading/__augur_missing__', '/library/suwen/__augur_missing__', '/nonexistent']) {
    const { res } = await request(page)
    expectEqual(res.status, 404, `${page} 状态`)
  }
})

await check('私有页面与私有接口保持访问/缓存边界', async () => {
  const notes = await request('/library/notes')
  expectEqual(notes.res.status, 200, '/library/notes 状态')
  const cacheControl = notes.headers.get('cache-control') || ''
  expect(cacheControl.includes('private') && cacheControl.includes('no-store'), `私密页缓存头异常：${cacheControl}`)
  const annotations = await request('/api/library/annotations')
  expectEqual(annotations.res.status, 401, '未登录读取笔记 API')
  const admin = await request('/api/admin/overview')
  expect([401, 403].includes(admin.res.status), `未登录管理 API 状态异常：${admin.res.status}`)
})

await check('首页带 OG 图、canonical 与安全头', async () => {
  const { res, text, headers } = await request('/')
  expectEqual(res.status, 200, '首页状态')
  expect(/property="og:image"[^>]+images\/og-cover\.jpg/.test(text), '缺少 og:image')
  expect(text.includes('rel="canonical"'), '缺少 canonical')
  expect(headerValues(headers, 'cross-origin-opener-policy').includes('same-origin'), 'cross-origin-opener-policy 缺失')
  const cover = await request('/images/og-cover.jpg')
  expectEqual(cover.res.status, 200, 'og-cover.jpg 状态')
  expect((cover.headers.get('content-type') || '').startsWith('image/jpeg'), 'og-cover.jpg 类型异常')
})

await check('robots.txt 禁止抓取私有页并声明 sitemap', async () => {
  const { res, text } = await request('/robots.txt')
  expectEqual(res.status, 200, '状态')
  expect(text.includes('Disallow: /library/notes'), '缺少 /library/notes')
  expect(text.includes('Sitemap:'), '缺少 Sitemap')
})

await check('sitemap.xml 覆盖典籍章节与文章', async () => {
  const { res, text } = await request('/sitemap.xml')
  expectEqual(res.status, 200, '状态')
  expect(text.includes('<urlset'), '缺少 urlset')
  expect(text.includes('</urlset>'), '缺少 urlset 闭合')
  expect(text.includes('/library/suwen/ch1'), '缺少典籍章节')
  expect(text.includes('/articles/three-systems-boundaries'), '缺少文章')
  expect((text.match(/<loc>/g) || []).length >= 20, 'sitemap 条目过少')
})

await check('API 请求校验返回清晰错误码', async () => {
  const badJson = await request('/api/oracle/draw', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{bad',
  })
  expectEqual(badJson.res.status, 400, '坏 JSON 状态')
  expectEqual(JSON.parse(badJson.text).data?.code, 'INVALID_BODY', '坏 JSON 错误码')
  const badTheme = await request('/api/oracle/draw', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ theme: 'bogus' }),
  })
  expectEqual(badTheme.res.status, 400, '非法主题状态')
  expectEqual(JSON.parse(badTheme.text).data?.code, 'INVALID_INPUT', '非法主题错误码')
})

await check('典籍检索参数边界与缓存正常', async () => {
  const fallback = await request('/api/library/search?q=' + encodeURIComponent('用神') + '&limit=abc')
  expectEqual(fallback.res.status, 200, 'limit=abc 状态')
  const fallbackBody = JSON.parse(fallback.text)
  expectEqual(fallbackBody.data.count, 30, 'limit=abc 应回退 30')
  expectEqual(fallbackBody.data.hits.length, 30, 'hits 数量')
  expect((fallback.headers.get('cache-control') || '').includes('max-age=60'), '检索缓存头缺失')
  const tooShort = await request('/api/library/search?q=' + encodeURIComponent('用'))
  expectEqual(tooShort.res.status, 400, '单字检索状态')
  const capped = await request('/api/library/search?q=' + encodeURIComponent('用神') + '&limit=999')
  const cappedBody = JSON.parse(capped.text)
  expect(cappedBody.data.count <= 60 && cappedBody.data.count >= 30, `limit 上限异常：${cappedBody.data.count}`)
})

console.log('')
if (failures.length) {
  console.error(`冒烟检查未通过：${passed} 通过，${failures.length} 失败`)
  process.exit(1)
}
console.log(`冒烟检查通过：${passed} 项全部通过（版本 ${pkg.version}）`)
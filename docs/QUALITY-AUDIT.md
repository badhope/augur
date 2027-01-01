# Augur 全仓质量审计（v0.16.0 → v3.0.0）

> 审计日期：2026-12-28（v1.0.0 收尾）/ 2026-12-29（v1.1.0 生态替换、v1.2.0 体验升级、v1.3.0 亮色主题与知识图谱、v1.3.1 亮色 3D 回归与物理渲染、v1.3.2 亮色响应式 Hero 文案与 3D 贴合修复、v1.4.0 移动端 3D 凸显/高清贴图/风铃物理/仿真环境、v1.4.1 全站巡检打磨，见第 7、8、9、10、11、12、13 节）· 正式入口 https://augur.badhope.top

v0.16.0 这一轮不是继续堆功能，而是按「模块站位是否合理、有没有该合并/调整/补充、手写轮子能否换成成熟生态、真实点击下有没有问题」四个问题，从仓库到线上做一次全链路体检。结论先行：**主闭环健康，没有发现权限绕过或数据泄露；修复 2 个真实边界 bug、3 处服务端效率/口径问题、1 处首页假数据兜底、1 处非交互空按钮可访问性问题，并把 Markdown、HTML/正则转义、Canvas 公共能力与浏览器下载/剪贴板替换为生态包或统一工具。** v1.0.0 在此基础上完成文档收口、仓库清理、页面文案/锚点修复、检索缓存、SEO/安全头、书架竞态修复与部署后冒烟脚本。

---

## 1. 审计范围与方法

| 层面 | 方法 | 覆盖 |
| --- | --- | --- |
| 源码与依赖 | 全仓静态走查、依赖清单、未引用导出与事件监听清理检查 | `apps/web`、`apps/agent`、`packages/core/db/shared`、`scripts` |
| 路由与 API | 逐页请求状态、跳转、参数边界、权限/缓存头检查 | 26 个桌面页面（含登录/未登录、404、分享页、笔记深链）+ 站内链接全量状态检查 |
| 真实浏览器 | Chromium 桌面 1440×1000 与移动 390×844；模拟点击、提交、下载、剪贴板与长图导出 | 首页→问事→报告→追问→长图、排盘四页签、摇签、典籍检索、⌘K 速查、文章渲染、划线定位、笔记编辑与导出、个人数据导出、后台权限提示、移动抽屉 |
| 视觉与可访问性 | 横向溢出、破图、空按钮/空链接/无标签输入/重复 id、控制台异常 | 13 个主要页面（桌面）+ 12 个页面（移动端） |
| 质量门禁 | `npm run check`：类型检查、边界门禁、单元测试、内容门禁、Web/Agent 构建 | 全部 workspace（当前 358 条单测） |

---

## 2. 模块站位与调整结论

### 2.1 用成熟生态替换手写实现

| 位置 | 原实现 | 结论与替换 | 收益 |
| --- | --- | --- | --- |
| 文章正文 Markdown | `utils/markdown.ts` 手写分块 + 仅支持加粗/换行 | 换为 **`marked` 18** 解析 + 自定义安全 `Renderer`（转义原始 HTML、拦截 `javascript:`/`vbscript:`/`data:` 与协议相对链接、限制图片地址）；`ArticleBody.vue` 改为单次 `v-html` | 支持完整列表/引用/链接/强调/图片与 GFM 换行，文章写法不再受手写解析器限制，安全边界由渲染器统一兜底 |
| HTML 转义 | 4 处手写 replace（`markdown.ts`、`searchHighlight.ts`、章节页属性、`sitemap.xml.ts`） | 统一为 **`escape-html`** + `@types/escape-html` | 转义规则一致、输出稳定；删除 4 份重复实现 |
| 正则转义 | 2 处手写 `escapeRegExp` | 统一为 **`escape-string-regexp`** | 避免遗漏控制字符与特殊字符 |
| 长图 Canvas 工具 | `reportPoster.ts` 与 `notesPoster.ts` 各写一份 `roundRectPath`、`canvasToPngBlob`、字体常量；笔记长图反向从报告长图导入 `wrapPosterText` | 新增 `utils/posterCanvas.ts` 作为唯一归属：字体、`wrapPosterText`、圆角路径、`canvasToPngBlob`；圆角优先用浏览器原生 **`CanvasRenderingContext2D.roundRect`**，旧浏览器回退 `arcTo` | 两个长图模块独立、无反向依赖；路径 API 跟平台走；单测覆盖两种路径与换行规则 |
| 剪贴板与文件下载 | 4 个页面各自写 `navigator.clipboard`，2 个页面各自写 `<a download>`；文章/摇签失败静默 | 新增 `utils/browser.ts`：`copyText`（Clipboard API + `execCommand` textarea 降级）与 `downloadBlob`；文章/摇签/报告/个人中心统一使用，失败时提示手动复制 | 统一降级与错误反馈，少 4 份重复代码 |
| 主题初始化 | `composables/useTheme.ts` 只剩 `init` 被调用，`toggle/apply` 是单主题时代的死 API | 删除 composable，暗夜主题由 `nuxt.config.ts` 首屏内联脚本设置 `data-theme="dark"` + 静态 `theme-color` 承担 | 去掉不会再生效的状态与 DOM 操作，减少水合后重复写属性 |
| 查询参数夹取 | 搜索接口 `Math.min(Math.max(Number(limit), 1), 60)`，`limit=abc` 得到 `NaN` 透传给检索 | 新增 `server/utils/query.ts` 的 `parseBoundedInt`：非有限值回退默认 30、小数截断、上下界夹取 | 非法参数不再污染检索范围，2 项单测 |

### 2.2 真实 bug、性能与口径修复

| 级别 | 位置 | 问题 | 修复 |
| --- | --- | --- | --- |
| P1 | `pages/articles/[slug].vue`、`pages/reading/[id].vue` | 文章或报告不存在时页面显示空态，但 HTTP 状态是 200（与 `library`/`knowledge`/`s` 的 404 行为不一致，影响 SEO 与监控） | 服务端检测到 404/无数据时 `setResponseStatus(event, 404)`；实测两端点与页面均为 404 |
| P1 | `server/api/library/search.get.ts` | `limit=abc` → `NaN` 导致检索参数异常 | 改用 `parseBoundedInt`；实测 `abc` 回退 30、`0`→1、`999`→60 上限 |
| P2 | `server/api/ledger/index.get.ts` | 应验簿把全站 `readings` 的 `id/question` 全量读进内存再映射 | 改为 `inArray(readings.id, readingIds)` 只查当前用户相关报告 |
| P2 | `server/api/articles/index.get.ts` | 文章分类从全部文章取，未发布文章的隐藏分类会漏进筛选条 | 只从 `published=true` 的文章生成分类，并在分类/关键词筛选前固定分类列表 |
| P2 | `server/utils/account.ts` | 账号导出的章节笔记缺少 `chapterTitle`，与 `/api/library/annotations` 和笔记页不一致 | `buildAccountExport` 改为 async 并读取 `loadChapterTitleMap()`，导出条目补 `chapterTitle`；个人中心导出文件实测包含章节标题 |
| P2 | `pages/index.vue` | 首页统计 API 失败时回退硬编码 `12 / 98 / 1870466`，把兜底写成了看似真实的数据 | 改为 `null` 兜底，模板显示「—」/不显示单位与拼接数字 |
| P2 | `server/routes/robots.txt.ts` | 私有页 `/library/notes` 已有 `noindex`，但未在 robots 中禁止抓取 | 增加 `Disallow: /library/notes` |
| P3 | `pages/index.vue` | 首页流程装饰圆点是 `aria-hidden` 容器里的空 `<button>`，违反可访问性语义 | 改为非交互 `<span>`（鼠标点击仍可切换，键盘与读屏走上方正式 tab 按钮） |
| P3 | `server/routes/sitemap.xml.ts` | 手写 XML 转义 | 统一用 `escape-html` |

### 2.3 检查后保留、不强行替换的部分

| 模块 | 结论 | 原因 |
| --- | --- | --- |
| `HeroCosmos3D.vue`（约 2500 行 Three.js） | 保留 | 已是真实 Three.js PBR/物理/交互场景，带设备分档、帧率降档与无 WebGL 回退；再引入 R3F 等封装只会增加包体与迁移风险 |
| 5 份 CSS（约 1.9 万行，构建后约 50KB gzip） | 保留结构；v1.0.0 仅把三处重复 `@font-face` 去重到 `main.css` | 仅暗夜主题实际生效，但 `day.css` 含基础组件排版，直接删减易造成视觉回归；后续如做 token 抽取需逐页视觉回归 |
| `server/utils/cache.ts` 单飞 TTL 缓存 | 保留 | 仅几十行、单机 SQLite 部署足够；换成 Redis/多级缓存会引入不必要运维成本 |
| 确定性排盘内核与 `chartTypes.ts` | 保留 | 盘面由 `iztro`/`lunar-typescript` 与本仓关系/时间轴函数计算；前端类型与 core 类型有意分离，避免把服务端包拉进客户端 |
| 手写 `sitemap.xml` 路由 | 保留 | 除转义外逻辑简单、带章节遍历与失败兜底，引入 sitemap 库收益低且产物边界不透明 |
| `useLibraryShelf` / `useCurrentUser` | 保留并修复竞态 | v1.0.0 为 `useLibraryShelf` 引入同步代际：每次 await 后校验当前用户与代际，切账号/登出时旧请求不再回写；在途同步结束后按最新登录态重新同步 |

---

## 3. 全站浏览器巡检结果

### 3.1 页面与链接

- 26 个桌面页面（含 `/`、`/divine`、`/chart` 四页签、`/oracle`、`/masters`、`/ledger`、`/library`、`/library/suwen`、章节页、检索/划线深链、`/library/notes`、`/knowledge` 与词条、`/articles` 与文章、`/about`、`/login`、`/me`、`/admin`、报告页、分享页、404）：**0 破图、0 横向溢出、0 非预期控制台错误**（仅 `/nonexistent` 的预期 404 资源日志）。
- 可访问性扫描（13 个主要页面：空按钮/空链接/无标签输入/无 alt 图片/重复 id）：**0 问题**（首页空 `<button>` 已修复）。
- 以上巡检、可访问性扫描与真实交互在 `0.16.0` 构建复跑通过；v1.0.0 收尾复验见第 6 节。
- 动态发现的全部站内链接：**0 个 4xx/5xx 失效链接**。
- 404 语义：`/articles/<不存在>`、`/library/<不存在>`、`/library/<书>/<不存在>`、`/knowledge/<不存在>`、`/reading/<不存在>`、`/s/<不存在>` 均为 404；`/nonexistent` 渲染 404 页；未登录 `/admin` 只显示权限空态且不渲染用户表、API 返回 403。
- 移动端 390×844：首页、问事、排盘、摇签、三师、应验、典籍、章节、知识、文章、关于、登录 12 页**均无横向溢出**；移动抽屉可正常打开。

### 3.2 真实交互（模拟点击）

| 流程 | 结果 |
| --- | --- |
| 首页示例 → 问事 → 报告 → 追问 → 分享长图 | 预填问题跳转成功；提交生成报告；追问返回 1 条回答；报告长图弹窗正常生成与关闭 |
| 排盘四页签（八字 / 紫微 / 梅花 / 合盘） | 页签切换、排盘/起卦/对照均返回结果，URL 同步 `?tab=compare` |
| 摇签 | 点击摇签后按钮变为「再摇一签」，结果正常展示 |
| 典籍检索 | 「用神」检索出 30 条带高亮摘录 |
| 全站速查 ⌘K | 输入「用神」列出本地结果 + 典籍全文摘录，可键盘操作，Esc 关闭 |
| 文章 Markdown | 渲染出 5 个 `h2`、1 个 `blockquote`，无原始 HTML 注入 |
| 章节划线深链 `?note=` | 目标划线节点存在；`/library/notes` 显示 1 条笔记 |
| 笔记编辑 / 长图 / Markdown | 批注保存成功；「生成笔记长图」弹出预览；下载 `augur-notes-2026-12-28.md` |
| 个人数据导出 | 下载 `augur-account-export-2026-12-28.json`，`annotations[0].chapterTitle` 为完整章节标题，笔记为更新后的批注 |
| 普通用户访问 `/admin` | 显示「当前账号没有后台权限」，无用户表格 |
| 移动端抽屉 | 「打开全站目录」打开抽屉，390px 无横向溢出 |
| 控制台 / 页面异常 | 上述流程全程 0 pageerror、0 非预期 console error |

---

## 4. 质量门禁与测试

- `npm run check`（v1.0.0）：类型检查、边界门禁、**358 条单测**（core 221 / web 111 / agent 26）、内容门禁、Web/Agent 构建全部通过。
- 新增单测：
  - `markdown.test.ts`（4 项）：标题/段落/强调/列表/引用/换行、原始 HTML 转义、危险协议链接拦截、图片过滤与属性转义。
  - `query.test.ts`（2 项）：有界整数夹取、空值/非数字/无穷回退。
  - `poster-canvas.test.ts`（3 项）：原生 `roundRect` 优先与半径夹取、无 `roundRect` 时 `arcTo` 回退、末行省略换行规则。
  - `search-highlight.test.ts` 更新为 `escape-string-regexp` 输出断言。
  - `cache.test.ts`（v1.0.0 增 2 项）：`ttlMapCache` 按 key 单飞/过期重载/失败不缓存，以及超上限 LRU 淘汰与命中刷新顺序。
- 构建产物（v0.16.0 基线）：Web 客户端 1.72MB（510KB gzip）；新增依赖仅 3 个运行时包 + 1 个类型包（`marked`、`escape-html`、`escape-string-regexp`、`@types/escape-html`）。

---

## 5. v1.0.0 收尾完成项与保留取舍

### 5.1 已完成收尾

1. **文档与仓库刷新**：README 改为品牌横幅 + 实拍截图 + 当前能力；新增 `CHANGELOG.md` 承接全部版本沿革；重写 `PLATFORM.md` 与 `PRODUCT-AUDIT.md`；新增 `docs/assets/brand/banner.svg` 与 `docs/assets/screenshots/`；清理 GitHub/Gitee/GitCode 旧 `v0.0.2` Release/Tag 与本地旧分支；刷新 GitHub 描述/主页/topics。
2. **网站内容与体验修复**：关于页移除过时的「163 条本地断语」「公开测试期」文案，补上 `#boundary`、`#privacy`、`#tech` 锚点与隐私说明区；页脚、默认标题与描述统一为「传统文化研究与问事会诊平台」；错误页加 `noindex`；全站默认分享图 `/images/og-cover.jpg` 与完整 OG/Twitter 标签；字体声明去重到 `main.css`。
3. **程序与性能**：`/api/library/search` 增加有界 TTL + 单飞缓存；`useLibraryShelf` 同步代际修复；安全响应头补 COOP/CORP/HSTS；依赖小版本更新（better-auth 1.7.32、@hono/node-server 2.2.0、lunar-typescript 1.9.0、vue-tsc 3.4.5）；边界门禁检查运行时与文档版本一致性；新增 `scripts/smoke.mjs` 与 `npm run smoke`。
4. **部署后验收**：线上冒烟、真实浏览器巡检与截图均以 v1.0.0 复验（见第 6 节）。

### 5.2 保留取舍

- **CSS 旧层**：仍保留 5 份 CSS 的既有结构，仅做字体声明去重。它们已被 Vite 合并为单入口并预压缩，当前体积可接受；强行删除浅色变量需要大规模逐页视觉回归，放在维护期按需处理，不阻塞 v1.0.0。
- **浏览器巡检脚本**：作为发布验收工具在本机使用，不把 Playwright 重依赖引入仓库；仓库内保留零依赖 HTTP 冒烟 `npm run smoke`。
- **核心功能冻结**：v1.0.0 后不做新功能扩张，只处理真实缺陷、安全公告与明确体验问题。

---

## 6. v1.0.0 收尾复验

> 以下结果在最终 1.0.0 构建（本地生产构建 + 线上部署）上测得。

- 质量门禁：`npm run check` 通过（358 tests：core 221 / web 111 / agent 26；边界门禁、内容门禁、Web/Agent 构建全部通过）。
- 桌面巡检（26 页）与移动巡检（12 页）：0 破图、0 非预期控制台错误、0 横向溢出、站内链接 0 失效（预期 404 除外）。
- 可访问性扫描（13 个主要页面）：0 问题。
- 真实点击交互（17 项）：全部通过，包括首页→问事→报告→追问→长图、排盘四页签、摇签、典籍检索、⌘K 速查、文章 Markdown、章节划线定位、笔记编辑/长图/Markdown 下载、个人数据导出（含 `chapterTitle`）、普通用户 `/admin` 权限空态、移动端抽屉。
- 新增复验：`/about#boundary`、`/about#privacy`、`/about#tech` 锚点存在并滚动到位；首页 HTML 含唯一 `og:image` / `twitter:image` 且指向 `/images/og-cover.jpg`；错误页 `noindex`；响应头含 COOP/CORP 与 HTTPS HSTS；`/api/library/search` 重复查询命中源站缓存；`npm run smoke` 本地与线上全部通过。
- 线上：`https://augur.badhope.top/api/health` 与生产环境 Agent `/health` 均为 `1.0.0`；首页 3D 正常、文章 Markdown 渲染正常、404 真实返回、0 控制台错误、0 横向溢出。
## 7. v1.1.0 全模块生态替换复验（2026-12-29）

> 本节记录 v1.1.0 生态替换后的复验结果；逐模块替换/保留矩阵见 [`docs/ECOSYSTEM-AUDIT.md`](./ECOSYSTEM-AUDIT.md)。

### 7.1 本轮替换

| 模块 | 原手写实现 | 替换为 | 关键验证 |
| --- | --- | --- | --- |
| 图标 | `AugurIcon.vue` 131 行手写 path | `lucide-vue-next@^0.577.0` | 首页 28 个 `svg.tj-icon.lucide` 全部渲染，未知图标回退 `CircleHelp` |
| 站点地图 | `sitemap.xml.ts` 手写 XML | `sitemap@^8.0.3` | smoke 检查 `urlset` 闭合、条目 ≥ 20、文章/章节 URL |
| 服务端缓存 | `cache.ts` 手写 Map TTL/LRU | `lru-cache@^11.6.8` + 极小 `inflight` 单飞 | `cache.test.ts` 全过；检索缓存命中与失败不缓存行为不变 |
| API 校验 | 手写 `readJsonBody` + 逐路由 `safeParse` | h3 `readValidatedBody` + Zod `readValidatedJson` | 17 个路由切换；坏 JSON 400 `INVALID_BODY`，非法主题 400 `INVALID_INPUT`，空体 200 |
| 组件交互 | 6 处手写监听/防抖/超时 | `@vueuse/core@^15.1.0` | Header 下拉点击外部/Esc、速查 `⌘K` 输入「用神」得到 6 条摘录并 Esc 关闭、移动抽屉 Esc、笔记 URL 450ms 同步 `?q=`，0 console error |
| 长图导出 | `reportPoster.ts` Canvas、`notesPoster.ts`、`posterCanvas.ts` 共 1,457 行 | `ReportPosterDocument.vue` + `NotesPosterDocument.vue` + `poster-doc.css` + `posterCapture.ts` + `modern-screenshot@^4.7.0` | 报告长图 1080×3996 px、笔记长图 1080×1463 px；预览、下载、Esc 关闭正常；脱敏白名单与「最多 12 条 / 4 行」规则保持 |

### 7.2 质量门禁与冒烟

- `npm run check`：typecheck（core / shared / db / agent / web）、边界门禁、内容门禁（7 篇文章）全部通过；单测 **353 条**（core 221 / web 106 / agent 26）。Web 单测净减 5 条：删除纯 Canvas 几何/换行测试（`poster-canvas.test.ts` 3 条 + `reportPoster` 换行 2 条），保留模型脱敏/引文去重/清理断言。
- `npm run smoke`：**10 项通过**（v1.1.0），新增「API 请求校验返回清晰错误码」与 sitemap 闭合/条目数检查。
- 本地构建：Web client 约 1.73MB / 514KB gzip，Server 约 675KB；`modern-screenshot` 动态 import 不进入首屏公共块。

### 7.3 浏览器实测与取舍

- 交互脚本（Playwright Chromium）：Header 下拉打开/点外部关闭/Esc 关闭；`Ctrl+K` 打开速查输入「用神」700ms 后 6 条典籍全文摘录；移动端 390×844 抽屉打开/Esc 关闭；笔记页搜索 450ms 后 URL 变为 `?q=%E7%B4%A0%E9%97%AE`；报告长图生成后 Esc 关闭；全程 0 pageerror / 0 console error。
- 长图性能：本地无头浏览器实测报告长图生成约 10s、笔记长图约 5–12s，`modern-screenshot` debug 显示主要耗时在 `canvas to blob`（1080×3996 PNG 编码约 7.2s），DOM 克隆约 0.2s；按钮已有禁用与「正在生成长图…」提示。相较旧 Canvas 方案，牺牲部分生成速度换掉 1,400 余行手写绘图/字体测量代码；如后续需要更快导出，可考虑改为 JPEG 或引入 worker 导出，本轮保持 PNG 交付不变。
- 已知边界：`poster-doc.css` 作为第 6 份全局 CSS 引入，但所有选择器都限定在 `.poster-doc` / `.poster-capture-host` 下，不影响站内页面；离屏长图模板仅在点击生成时挂载，Vue 在截图完成后立即卸载。

## 8. v1.2.0 体验层先进生态升级复验（2026-12-29）

> 在 v1.1.0 代码层生态替换之后，按「只看效果，只看好用，先进一点」继续替换字体、动效、提示、数字与页面过渡，逐项矩阵见 [`docs/ECOSYSTEM-AUDIT.md`](./docs/ECOSYSTEM-AUDIT.md) 第 6 节。

### 8.1 升级内容

| 模块 | 原实现 | 新生态 | 实测结果 |
| --- | --- | --- | --- |
| 全站楷体 | `augur-kai.woff2` 自制子集（仅 1,813 字形，大量常用字缺失后回退） | `@fontsource/lxgw-wenkai@^6.0.0`（霞鹜文楷，34,715 字形） | `LXGW WenKai` 被标题继承；首页 3 个字体子集 `loaded`；生僻/繁体字（宇宙洪荒、龍鳳、醫學等）无缺字；删除旧字体与旧 `@font-face` |
| 弹簧动效 | 手写 CSS 动画 / Vue `Transition` | `motion-v@^2.15.0` + `MotionConfig reduced-motion="user"` | 导航下拉居中弹簧展开；速查、移动抽屉、报告/笔记长图弹窗进入/退出；Esc 与外部点击正常；减少动态偏好关闭动画；删除旧 `.nav-panel-in`/`.drawer-fade`/`.palette-fade` 死样式 |
| 轻提示 | 章节页/笔记页自维护 `toast` ref + `useTimeoutFn` + `.reader-toast` | `vue-sonner@^2.1.0` + `useAppToast` + `<Toaster>` | 笔记删除弹出「划线已删除」，`augur-toast` 深色样式生效；支持队列/滑动/关闭按钮；删除旧 `.reader-toast` CSS |
| 数字滚动 | 静态 SSR 数字 | `@number-flow/vue@^0.5.2`（Shadow DOM 滚轮）+ SSR fallback | 首页最终显示 `12 / 1,870,466 / 0`，金色数字与单位对齐；`number-flow-vue` 不透明正常；踩坑：库导出的全局 `styles` 含 `.section` 规则，注入 `<head>` 会污染站点 `.section`，已移除，仅使用组件内部 Shadow DOM 样式 |
| 页面过渡 | 硬切换 | Nuxt 原生 View Transitions（`experimental.viewTransition: true`）+ `modern.css` `::view-transition-old/new(root)` | 导航时 `document.startViewTransition` 调用计数 1；淡出上浮 + 新页淡入；`prefers-reduced-motion` 关闭 |

### 8.2 回归与验收

- `npm run check`：typecheck、边界门禁、内容门禁、Web/Agent 构建通过；单测保持 **353 条**（core 221 / web 106 / agent 26）。
- `npm run smoke`：10 项通过（v1.2.0）。
- 本地 Playwright（1440×960 / 390×844）：首页字体与数字滚动正常；导航下拉/速查「用神」6 条摘录/移动抽屉/长图弹窗弹簧动效与 Esc 关闭正常；笔记删除 Sonner 提示正常；View Transitions 调用成功；报告长图 1080×3996 生成（约 3–4 秒）、预览、Esc 关闭正常；390px 页面 `scrollWidth=390` 无横向溢出；0 pageerror / 0 console error。
- 构建：因引入完整霞鹜文楷，客户端包含字体资源约 9.8MB（gzip ≈ 8.4MB）；按用户「只看效果，不看大小或麻烦」保留完整字库，不退回子集。


## 9. v1.3.0 亮色主题、知识图谱与交互收纳复验（2026-12-29）

### 9.1 本轮交付

| 模块 | 实现 | 验收要点 |
| --- | --- | --- |
| 亮色主题 | `theme-dark.css` 533 处选择器全部收敛到 `html[data-theme='dark']`；新增 `useTheme`（默认 `light`，持久化 `augur-theme`）、顶部/移动抽屉切换、`light.css`（首页插画、遮罩与深色组件修正）、`hero-light.webp` 主视觉；`nuxt.config.ts` 内联首帧初始化 | 默认首次访问为亮色；切换暗色后刷新仍为暗色；亮色首页不加载 Three；亮色笔记页、章节阅读提示、合盘对比、八字时间轴、隐私卡片、Sonner 全部可读且无深色硬底残留 |
| 知识图谱 | `GET /api/graph`（真实数据组装、`public, max-age=600`）、共享类型 `packages/shared/src/graph.ts`、`KnowledgeGraphCanvas.client.vue`（`@antv/g6@^5.1.1`）、`/graph` 页面与 `graph.css`；依据实体类型使用圆形词条、六边形典籍、星形三师、菱形文章 | 35 节点 / 81 边、无悬空边与孤立节点；搜索命中、类型筛选保留邻居、四种布局切换、缩放/适应/重置/全屏、点击节点与「用神」推荐起点更新详情、`?node=` 深链刷新后侧栏直接展示；0 pageerror / 0 console error |
| 小工具与界面整理 | `BackToTop.vue`（滚动进度环）、`ReadingProgress.vue`（章节/文章页）、`CopyLinkButton.vue`（图谱与词条详情）、个人中心报告分享 `<details>` 折叠菜单、三师与知识库到图谱的交叉入口 | 滚动 >520px 显示回到顶部并平滑回顶；章节页顶部进度条随滚动增长；复制链接触发 Sonner；`/me` 列表只保留「查看报告」+「分享 ▾」；320/390px 无横向溢出 |

### 9.2 门禁与实测

- `npm run check`：typecheck、边界门禁、内容门禁、单测 **355 条**（core 221 / web 108 / agent 26）与 Web/Agent 构建通过。
- `npm run smoke`：**11 项通过**（新增 `/graph`、`/knowledge/yongshen` 页面 200 与 `/api/graph` 节点/边/关键节点/无悬空边检查）。
- Playwright（1440×960 与 390×844）：亮色/暗色切换与刷新持久化；亮色首页 `canvas=0`、亮色插画加载；知识图谱四种布局、筛选、搜索、点击节点、深链、全屏、复制链接；图鉴节点在画布内完整适配且 0 pageerror / 0 console error。
- 说明：G6 d3-force 在本项目关闭布局逐帧动画（`animation: false`）后同步产出终态位置，再执行 `fitView`；否则长时模拟期间 `rendering` 锁会阻止工具条适应画布，且切换数据时旧模拟 tick 会对已移除节点报 `Node not found`。节点形状通过 `node.type` 回调按 `kind` 返回六边形/星形/菱形/圆形。

## 10. v1.3.1 亮色 3D 回归、cannon-es 物理与三档真实渲染复验（2026-12-29）

### 10.1 本轮修复与增强

| 模块 | 实现 | 验收要点 |
| --- | --- | --- |
| 亮暗双主题 3D | `HeroCosmos.vue` 两主题都加载 `HeroCosmos3D.vue`，删除 `hero-light.webp / hero-light-960.webp` 与 `hero-cosmos__light` 分支；`light.css` 桌面右侧 74% 舞台 + 左侧宣纸渐隐 mask，≤980px/≤720px 顶部独立舞台 392/350px；`prefers-reduced-motion`/无 WebGL 回退 3D 实拍图 | 亮色/暗色、1440 桌面与 390 移动端均 `canvas=true`、`heroImg=false`、无横向溢出、0 pageerror / 0 console error；HUD 统一「拖动观星 · 点击共鸣」 |
| 物理引擎 | `cannon-es@0.20.0`：`CANNON.World`（gravity -9.4、SAPBroadphase）；12 盏悬灯为 0.46kg 球体刚体 + 静态锚点 `PointToPointConstraint` 单摆，风扰 `applyForce`、点击 `applyImpulse`，刚体位移反算灯臂姿态；浑天仪 1.4kg 飞轮刚体 ±24 rad/s 限幅、角阻尼 0.46，角速度比例驱动环带自转；轻量/降档回退解析单摆 | 高画质/超清档启用物理，点击/拖拽施加角冲量，持续动画帧变化；`lite` 自动关闭物理回退简化公式；运行时无异常 |
| 三档画质与真实渲染 | `heroQuality.ts` 新增 GPU 分类（独显/核显/软件渲染）与 `ultra/high/lite` 分档；`ultra` 启用 Three.js 内置 `EffectComposer + RenderPass + UnrealBloomPass(0.14/0.42/1.15) + OutputPass`（线性 HDR 曝光 0.38 配平 ACES）、2048 PCFSoft 实时阴影、2x DPR、3600 星点/46 亮星/230 轨道尘/4 流星、16x 各向异性；`high` 1024 阴影、1.65x DPR、完整 PBR/PMREM + 物理；`lite` 低模 30fps、关闭物理/阴影/PMREM/后处理 | Playwright 注入设备画像：独显宽屏 → `ultra`、核显/移动端 → `high`、4GB/4 线程 → `lite`；三档均 3D canvas、0 error；亮色 ultra 金属环不过曝泛白 |
| 运行期自然降级 | 帧率探针 30 帧平均 > 38ms：`ultra` 先 `applyRuntimeReduced`（关 Bloom、阴影降 1024、DPR 1.45x，保留物理/PBR，`dataset.quality=high` + `is-runtime-reduced`），再超阈值 `applyRuntimeLite`（关物理/阴影/环境反射/次级特效、1x DPR、30fps、`is-runtime-lite`） | Playwright 模拟每帧 ~90ms 卡顿时间戳，实测 `ultra → high(fps) → lite(fps)` 两段自动降档、无错误 |

### 10.2 门禁与实测

- `npm run check`：typecheck、边界门禁、内容门禁、单测 **355 条**（core 221 / web 108 / agent 26）与 Web/Agent 构建通过。
- `npm run smoke`：**11 项通过**。
- Playwright：亮/暗主题首屏 3D 截图（`/tmp/v131-*` 本地验收、`docs/assets/screenshots/home-light-desktop.jpg` 更新）、三档设备画像、390 移动端、卡顿自动降档均 0 pageerror / 0 console error。

## 11. v1.3.2 亮色响应式 Hero 贴合修复（2026-12-29）

- 问题：v1.3.1 为了让移动端露出完整 3D 观星台，把 ≤980px / ≤720px 的 3D 改成独立顶部舞台并用 `padding-top: 382px / 338px` 把内容推到下方，导致手机标题从旧版 y≈207 被推到 y≈560，标题与模型严重分离；与 v1.3.0 旧宣纸版「标题紧贴/叠合在 3D 背景上」的版式不一致。
- 修复（`light.css`）：
  - 移除 `.home-hero > .container` 的 382px / 338px 顶部留白，标题/四象条/眉标回到 Hero 顶部正常文档流（手机标题 top≈207，与旧版一致）。
  - ≤980px 平板/窄屏：3D 舞台改到右侧（`left:14%; width:86%; height:480px; top:-20px`，水平渐隐 mask），标题在左、模型在右并横向相邻；veil 改为左实右透的水平宣纸渐变 + 下缘渐隐到纸色。
  - ≤720px 手机：3D 回到整幅背景叠合层（`top:-34px; height:430px`，垂直 mask），veil 用径向宣纸渐隐集中在标题/日食区保证墨字可读，顶部星空、星系与灯台保持可见；底部渐变与 `::after` 纸色收边衔接正文。
  - 深色主题样式未改动，`hero-cosmos__light` 2D 插画资源保持删除状态。
- 验收：本地生产构建 Playwright 亮色多视口实测：390×844 标题 `[18,207,354,110]`、3D 舞台 `[0,42,390,430]`、`high`、0 error、无横向溢出；768×1024 标题 `[18,296,732,125]`、舞台 `[108,56,660,480]`、`high`、0 error；980×900 标题 `[28,274,924,157]`、舞台 `[137,56,843,480]`、`high`、0 error；1024/1440 桌面保持右侧舞台与标题原位置；亮色桌面视觉未回退。
- 门禁：`npm run check` 通过 356 tests（core 221 / web 109 / agent 26）+ typecheck/boundaries/content/build；`npm run smoke` 11/11。
- 测试/文档/发布：`hero.test.ts` 增加亮色响应式回归断言（禁止 382/338 顶距回流、要求 980 平板 14% 右舞台与 720 手机 430px 背景层）；版本统一 `1.3.2`；README/CHANGELOG/PLATFORM/PRODUCT-AUDIT 同步，`docs/assets/screenshots/home-mobile.jpg` 更新为新版手机亮色 Hero。

## 12. v1.4.0 移动端 3D 凸显、17 张高清 PBR 贴图、风铃链物理与仿真环境（2026-12-29）

### 12.1 本轮交付

| 模块 | 实现 | 验收要点 |
| --- | --- | --- |
| 移动端 3D 凸显 | `layoutCamera` 手机分支（<700px）改为 `fov 40 / x -1.45 / y 2.95 / z 8.6 / lookAt -1.45,2.4,0`：浑天仪放大并偏右上方；`light.css` ≤720px veil 改为左侧标题区强宣纸渐隐 + 右侧模型区近透明，`.home-title` 加柔和纸色 text-shadow；标题仍保持 y≈207 紧贴模型 | 390×844 亮色标题 `[18,207,354,110]`、舞台 `[0,42,390,430]`、high、0 error、无横向溢出；浑天仪偏右清晰可见、标题可读 |
| 更多高清贴图（6→17 张） | 新增 `bronze-normal.webp`（由 bump 计算法线）、`gold-albedo/rough`、`wood-albedo/bump`、`roof-tile-albedo/bump`、`paving-albedo/bump`、`lantern-paper`、`cloud-sea`（RGBA alpha 云海）；`createMaterials` 新增 paving 材质用于三层圆台/石阶；`buildPavilion` 木柱/瓦顶/宣纸灯笼复用 gold/wood/roof/lantern；`upgradeHeroTextures` 并行升级 17 张并接入 normalMap/roughnessMap/bumpMap/cloud map，单张失败保留程序化底纹 | 超清档首屏后 `/images/hero/*` 共 17 个请求全部 200；lite 档 0 个 hero 请求；0 error |
| 更多物理效果 | `buildWindChimes` 取双阁檐角世界坐标为锚点，`setupPhysics` 为每串 3 节铜铃建 0.12/0.10/0.08kg 刚体，用 `CANNON.DistanceConstraint` 串联锚点；`stepPhysics` 风扰 `applyForce` 并同步网格位置/倾角；`triggerPulse` 点击共振对风铃 `applyImpulse`；`swayWindChimes` 在 lite/降档时解析摆动 | high/ultra 风铃链条真实物理摆动、点击有响应；lite/降档不报错；无物理爆炸 |
| 仿真背景与环境 | `buildSky` shader 增 `uTime`：极光/高层云带缓慢流动；`buildCloudSea` 三层水平云海平面（云海贴图异步替换、漂移回卷）；`buildSkyLanterns` 8 盏远景孔明灯缓慢升空循环；`buildEmbers` 110 粒山腰萤火/浮尘游走；云/雾气换 HD cloud-sea + 呼吸透明度；PMREM 环境反射 + 实时阴影 | 亮/暗主题背景层次更丰富；桌面与移动端无报错、无溢出；运行期降档隐藏半数云海/孔明灯、保留核心氛围 |
| 回归 | `hero.test.ts` 文件清单扩到 17 张，新增 `DistanceConstraint / windChimeAnchors / chimePhysics / buildCloudSea / buildSkyLanterns / buildEmbers / skyMatRef / swayWindChimes` 与手机相机 `camBase.x = -1.45` 断言 | `npm run check` 通过 356 tests（core 221 / web 109 / agent 26）+ build；smoke 11/11 |


## 13. v1.4.1 全站效果巡检与打磨（2026-12-29）

- 巡检范围：线上 `https://augur.badhope.top` 亮色桌面 16 路由 + 亮色移动 16 路由 + 暗色桌面 7 路由，逐页截图与指标采集（HTTP 状态、console/page error、横向溢出、标题）；另做真实交互：问事→报告、排盘四页签、移动端快速查找、移动主题切换并刷新持久化、移动端底部抽屉、首页 3D 触摸共振。结果：38 个巡检页面全部 HTTP 200、`scrollWidth === clientWidth`、0 pageerror / 0 console error；交互链路全部可用。
- 发现并修复 2 处真实体验问题：
  1. **移动端二级频道栏激活项被右边缘裁掉**：`/graph` 窄屏下 「知识图谱」激活项 `x 349..446` 超出 `52..390` 的可视容器且 `scrollLeft=0`，用户看不到当前所在入口。`ChannelBar.vue` 新增 `revealActiveLink()`：挂载、路由切换、窗口 resize 与 `document.fonts.ready` 后把 `.channel-link.active` 水平居中滚入视野（`scrollTo` 只改横向，不跳页面）；`nav.css` ≤860px 给 `.channel-links` 加右侧 22px 渐隐 mask 与 26px 尾部留白，提示仍可横滑。
  2. **个人中心待应验统计注释在 390px 下单个「0」落单换行**：`me.vue` 将注释拆成「共 N 条 / 已应验 N / 未应验 N」不可拆片段（`.stat-note-seg{white-space:nowrap}`），`main.css` `.stat-note` 增加 `text-wrap: balance`。
- 回归：`navigation.test.ts` 新增 2 条断言（频道栏 `revealActiveLink/scrollTo/nextTick/document.fonts` 与 CSS mask、个人中心 `.stat-note-seg` 与 `text-wrap: balance`）；`npm run check` 通过 **358 tests（core 221 / web 111 / agent 26）** + typecheck/boundaries/content/build；本地与线上 `smoke` 11/11。
- 发布：版本统一 `1.4.1`；README/CHANGELOG/PLATFORM/PRODUCT-AUDIT/QUALITY-AUDIT 同步；三端仓库 main + tag `v1.4.1`、GitHub Release；生产环境部署并复验移动端 `/graph` 激活项可见、`/me` 统计注释不落单、0 error。

## 14. v1.5.0 流式 AI 会诊与上下文上限（2026-12-29）

| 模块 | 实现 | 验收要点 |
| --- | --- | --- |
| 输入上限扩容 | `ReadingCreateSchema` 问题上限 600→4000；新增 `ConsultStreamSchema`（问题 + `context` 各 4000）；`FollowUpCreateSchema` 追问 200→1000；首页/问事页/报告页 `maxlength` 与计数同步 | `platform.test.ts` 覆盖 4000 成功 / 4001 失败、context 4000/4001、追问 1000 成功 / 1001 失败；长文本提交不再被静默截断 |
| 流式 AI 会诊后端 | 新建 `apps/agent/src/stream.ts` + `POST /api/consult/stream`（Hono）与 `apps/web/server/api/consult/stream.post.ts`（Nuxt 代理）：NDJSON 事件 `status/meta/thinking/tool/phase/delta/reset/done/error`；Mastra Agent 内部思考 + 4 个只读工具（≤3 次）、450–900 字四段 Markdown；`reasoning` 只上报累计字数绝不泄露原文；主模型中途失败 `reset` 清屏并回退备用模型，全部失败保留两师并可重试；无模型输出本地规则整理；上游响应设置 `no-cache, no-transform` 与 `x-accel-buffering: no` | `stream.test.ts` 4 例（推理原文不在 NDJSON、隐藏字数/工具事件、reset 回退、全失败错误）；`app.test.ts` 新增流式本地 NDJSON 与 400/422 安全阻断；`npm run check` 364 tests 通过 |
| 报告页自动流式会诊 UI | `reading/[id].vue` 进入自动启动 `/api/consult/stream`，40ms 缓冲增量渲染 Markdown；状态条显示准备/深度思考/流式输出/会诊完成（模型、耗时、隐藏字数、工具次数、参考古籍）；折叠区展示隐藏推理说明与工具步骤；`sessionStorage` 缓存同会话结果、刷新不重跑、重新会诊强制重跑；目录新增「AI 会诊」；移除旧 `/api/consult` 手动按钮与短要点区块；`main.css` 新增 `.ai-consult-*` 亮暗主题与移动端样式 | 桌面/移动、亮/暗主题截图验收；真实模型流式增量到达、隐藏推理不出现、工具步骤可见、0 pageerror / 0 console error、无横向溢出 |

## 15. v1.5.1 流式会诊工具名映射修复（2026-12-29）

- 线上真实模型流式会诊（带生辰）验证：`/api/consult/stream` 返回 417 段 `delta`、`tool` 事件 `baziTool`/`ziweiTool`（各 start/done ok）、`done` mode=mastra、steps=2、古籍 4 则、耗时 9.99s、fallbackUsed=false；不带生辰问题亦返回 392 段 delta、1221 字 Markdown（8.13s），上下文完整纳入。
- 发现 Mastra 实际回调工具名为 `baziTool / ziweiTool / meihuaTool / corpusTool`，与前端仅映射 `calculate-* / search-classics` 不一致；`reading/[id].vue` 补齐映射，折叠区正确显示「复核子平八字 / 复核紫微斗数 / 复核梅花卦 / 查阅古籍原文」。
- 版本统一 `1.5.1`，364 tests 保持通过；三端同步并部署 生产环境后线上复查版本与页面展示。

## 16. v1.6.0 AI 会诊融合官方 AI SDK 流协议与部件化 UI（2026-12-30）

- **对照基准**：`references/augur-fusion` 12 个浅克隆上游仓；逐行对照与差距记录见 `docs/AI-CONSULT-AUDIT.md`（参考 Mastra `client-sdks/ai-sdk`、Vercel AI SDK `packages/vue`、`nuxt-chat-vue`、`vercel-chatbot/components/ai-elements`、`assistant-ui` recipe-tool-ui/approval、`iztro` fullstack-demo、`mingyu` 证据层等；`taibu` AGPL 根应用只参考不复制）。
- **协议层**：新增 `apps/agent/src/ui-stream.ts`（NDJSON → AI SDK v7 UIMessage Stream parts：`text-start/delta/end`、`tool-input-available/tool-output-available/tool-output-error`、`data-consult-status/thinking/meta/reset/done/error`）；`NormalizeConsultToolName` 将 Mastra key 统一为 `calculate-*` / `search-classics`；`POST /api/consult/ui` 用 `createUIMessageStreamResponse({ keepAliveMs: 15_000 })` 输出 SSE + 心跳；旧 `/api/consult/stream` 保留。Web 新增 `server/api/consult/ui.post.ts` 透传 SSE 头与断开 abort。
- **工具详情**：`stream.ts` tool 事件新增 `id`、脱敏 `input` 与 `output` 摘要（排盘 summary / 古籍 passages 前 3 条 / 截断 preview），过滤 Mastra metadata。
- **前端**：`reading/[id].vue` 改官方 `@ai-sdk/vue` `useChat` + `DefaultChatTransport`，按 `UIMessage.parts` 渲染；新增 `AiReasoningBlock.vue`（自动展开/收起 + shimmer + 计时 + 隐藏字数）、`AiToolStepCard.vue`（状态徽章 + 参数键值 + 结果/古籍原文）、`AiMessageActions.vue`（停止/复制/重新会诊）、`AiShimmer.vue`；`utils/aiConsult.ts`（工具映射/错误包解析/reset parts 切片）；`sessionStorage` 改存 UIMessage 数组（v2 键），客户端 onMounted 恢复避免 hydration mismatch。
- **验证**：`npm run check` 通过 **375 tests（core 221 / web 115 / agent 39）** + typecheck/边界/内容/build；本地生产构建 Playwright：`/divine` 提交 → 报告自动触发 `/api/consult/ui` SSE → 「会诊完成」+ 思考块/正文/复制/重新会诊可见；刷新 0 次重复请求；点击重新会诊产生 1 次新请求并完成；0 pageerror / 0 console error；线上部署后复验真实模型流式、工具卡与移动端。

## 17. v1.7.0 AI 会诊多轮追问、服务端持久化与证据/预算面板（2026-12-30）

- **多轮 AI 追问**：`ConsultUiRequestSchema` 支持 `messages`；`extractConsultFollowUp` 区分初始/重新生成/追问；`stream.ts` 新增 `followUp`（安全网关、补检古籍、历史承接 prompt、本地 fallback）；报告页追问输入框、追问气泡、历史轮、编辑最后追问重发、3 条建议 chips；追问长度 2–1000 字校验与安全阻断。
- **证据清单与预算**：`meta` 事件附 `evidence`/`budget`，适配层写非 transient `data-consult-evidence`；新增 `AiEvidencePanel.vue`（上下文预算色条/图例 + 问题/追问/上下文/盘面事实/两师摘要/古籍片段）。
- **服务端持久化**：新增 `ai_consults` 表与 `GET/PUT /api/readings/:id/ai-consult`（加密 UIMessage[]，本人/访客可读写，80 条/300KB 上限，可清空）；账号导出/注销与 `account.ts` 同步；报告页优先服务端恢复 + 本机缓存 + 完成时防抖保存；新增「复制全文」。
- **验证**：`npm run check` 通过 **381 tests（core 221 / web 117 / agent 43）** + typecheck/边界/内容/build；本地生产构建 Playwright 验证：初始会诊 → 证据面板显示约 896 tokens/古籍 2 则/盘面事实/两师摘要 → 追问完成（气泡、历史轮、证据标记「追问轮」、建议 chips）→ 编辑最后追问保存重发（气泡更新、仅保留 1 条历史）→ 新标签页（无 sessionStorage）从服务端恢复 1 条追问/1 个历史轮、0 次重复 `/api/consult/ui` 请求、0 console error；线上部署后复验真实模型多轮追问、编辑重发、跨标签恢复与移动端。

## 18. v1.7.1 AI 会诊容器横向滚动裁切修复（2026-12-30）

- 线上验收截图排查发现：`.agent-box` 的 `::before/::after` 装饰光环向容器右侧多伸出 84px，配合 `overflow: hidden` 使容器成为可程序化横向滚动的区域；在 Playwright 点击/聚焦追问按钮后，`.ai-consult-box` 出现横向 `scrollLeft`，导致 AI 会诊卡片内标题/说明/「复制全文」左侧被裁切。
- 修复：`main.css` `.agent-box` 增加 `overflow: clip`（保留 `overflow: hidden` 旧浏览器回退），装饰光环仍被裁剪但容器不再可滚动；新增 `ai-consult.test.ts` 第 7 条断言防回归。
- 验证：`npm run check` 通过 **382 tests（core 221 / web 118 / agent 43）**+typecheck/边界/内容/build；线上部署后 Playwright 复测追问全流程截图卡片左侧内边距完整、`box.scrollLeft === 0`、`scrollWidth === clientWidth` 行为不再引起裁切、0 console error。

## 19. v1.8.0 AI 会诊超集补全：引用追问、模型偏好、反馈、导出与回到最新（2026-12-30）

- **补全能力**：选中回答文字「引用追问」（`AiQuoteSelection` + `appendConsultQuote`/`extractQuotedFollowup`，上限 1000 字自动缩短/拒绝，气泡渲染引用卡片）；模型偏好（`GET /api/consult/models`、`ConsultUiRequestSchema.model`、`orderStreamAgents` 仅重排候选、meta `preferredModel`）；回答反馈（`feedback` up/down 最多 80 条，`ai_consults` 加密保存 `{messages, feedback}`，GET/PUT、本机缓存、账号导出同步，历史轮与最新轮均有操作条）；导出弹窗（`AiConsultExportDialog` + `aiConsultExport.ts`，Markdown/JSON 下载与复制 Markdown，勾选是否含工具参数/复核结果/证据上下文，隐藏推理永不导出）；中文语音输入（`AiDictateButton` Web Speech API，不支持自动隐藏）；回到最新（AI 区底部跟随式入口，移动端与回到顶部错开）；头部按钮右对齐与移动端表单 2 列网格。
- **测试**：agent 新增 `orderStreamAgents`/preferredModel 2 例 + `/api/consult/ui` model meta 1 例；web 新增引用/导出/schema 5 例；`npm run check` 通过 **390 tests（core 221 / web 123 / agent 46）**+typecheck/边界门禁/内容质量/build。
- **本地验收**（生产构建 Playwright + 模拟 `/api/consult/models` 与假 SpeechRecognition）：模型下拉显示 3 项并选中 `deepseek-v4.1-flash-OR`；最新回答点赞后 `aria-pressed=true` 且服务端保存 `{msgCount:2, feedback:{...:'up'}}`；导出弹窗预览正常，勾选细节后下载 `augur-ai-consult-2026-12-30.md`（2318B，含「本次证据与上下文」「**我的反馈**：有用」「原问题」）与 `.json`（schema `augur.ai-consult.export.v1`、messages 2、含 evidence 与 feedback），Esc 800ms 内关闭；选中回答文字浮出「引用追问」，点击后输入框出现 `> 当前未配置可用的 AI 模型`，补问发送后气泡显示「引用会诊原文」+ 正文，历史轮操作为 `['复制','有用','需改进']`；追问问请求体携带 `model: openai/deepseek-v4.1-flash-OR`（首轮为 undefined）；语音按钮点击后输入框写入「语音追问测试」；长内容滚动时「回到最新」出现（scrollY 1772），点击后滚动到追问表单底部（scrollY 3856、表单底 1026/视口 1050）并自动隐藏；新标签页服务端恢复 1 气泡/1 历史/1 引用块/模型偏好且 0 次 `/api/consult/ui`；390px 无横向溢出（`sw=390`）0 error。

## 20. v1.8.1 导出弹窗分栏错位与引用浮钮视口保护（2026-12-30）

- 线上 v1.8.0 截图验收发现导出弹窗内容被 `.poster-modal-body` 的 `display:flex` 覆盖，选项/统计/预览挤成三列（预览区仅占 1/3 宽、左侧文字竖排）；改为 `.poster-modal-body.ai-export-body { display:grid; grid-template-columns:minmax(0,1fr); align-content:start; justify-content:stretch }` 后三块纵向铺满，桌面 720px 弹窗与 390px 移动弹窗高度恢复正常。
- 同时修复 `AiQuoteSelection`：完全在视口外的选区不浮钮，可见选区按钮 top 夹取在 54px 到视口高-54px，避免脚本/跨屏选择时浮钮跑出视口导致无法点击；新增 `ai-consult.test.ts` CSS 防回归断言。
- `npm run check` 通过 **390 tests（core 221 / web 123 / agent 46）**+typecheck/边界/内容/build；线上部署后复测导出弹窗桌面/移动截图、下载与引用追问、模型偏好、反馈跨标签恢复、回到最新。

## 21. v1.9.0 回答版本分支（branch picker）与中文语音朗读（2026-12-30）

- **分支版本**：`packages/shared` 增加 `ConsultBranchMapSchema` 并纳入 `ReadingAiConsultSaveSchema.branches`（每组 ≤8 版、最多 16 组）；`server/utils/ai-consult.ts` 增加 `sanitizeConsultBranches`、payload 加密保存 `{messages, feedback, branches}`、上限 450KB；`account.ts` 导出 `aiConsults[].branches`；前端 `aiConsultBranches` 状态接入缓存/服务端恢复/防抖保存/编辑重发裁剪/重新会诊清空；`AiBranchPicker.vue` 在历史与最新回答显示「第 N / M 版 ◀ ▶」，切换用 `replaceConsultBranchMessage` 替换并按消息 id 持久化；`regenerateAiAnswer` 先归档当前回答，完成后 `syncConsultBranchesWithMessages` 合并新回答（最多 8 版）。
- **语音朗读**：`AiMessageActions` 新增 `canSpeak/speaking/@speak`，历史轮与最新轮都有「朗读 / 朗读回答」，播放中变「停止朗读」；`stripMarkdownForSpeech` 清洗 Markdown 为纯文本（6000 字上限），`speechSynthesis` 优先选择中文语音；流式开始/切换版本/卸载自动停止。
- **测试**：web `ai-consult.test.ts` 新增分支合并/去重/8 版上限、替换消息、schema branches 边界、朗读文本清洗共 3 例；`npm run check` 通过 **393 tests（core 221 / web 126 / agent 46）**+typecheck/边界/内容/build。
- **本地验收**（生产构建 Playwright + 假 SpeechSynthesis）：初始无 branch picker；点最新「重新会诊」后出现「第 2 / 2 版」，服务端 `branches` 1 组 2 版（旧/新 id 均在）；切上一版 →「第 1 / 2 版」且服务端当前 assistant id 等于旧版 id；切回下一版 →「第 2 / 2 版」；朗读按钮点击后 `__spoken` 文本 1120 字（`lang=zh-CN`、使用中文语音、无 `##/**/``` 标记`），`aria-pressed=true`，700ms 后自动恢复「朗读回答」；再次点击可中途停止；发送建议追问后历史轮仍显示分支切换「第 2 / 2 版」，历史轮「朗读」按钮存在；历史轮切上一版后服务端对应历史 assistant id 更新且 `branches` 仍 2 版；新标签页从服务端恢复 1 气泡/1 历史/历史分支「第 1 / 2 版」且 0 次 `/api/consult/ui`；390px 无横向溢出、0 pageerror/0 console error。

## 22. v1.9.1 分支版本反馈保留修复（2026-12-30）

- 线上 v1.9.0 验收发现：在最新版回答点赞后，切换历史回答分支（消息 id 变化）再保存，`activeAiConsultFeedback()` 只保留当前 assistant id 的反馈导致服务端 `feedback` 被清空（`feedbackKeys: 0`）；改为把 `aiConsultBranches` 中所有历史版本 id 纳入保留集合，切回旧版本点赞状态仍可恢复，编辑重发截断分支/清空重开时仍会清理。
- 本地/线上复测：最新版点赞 → 重新会诊得到第 2 版 → 切换第 1 版 → 服务端 feedback 仍保留第 2 版 key → 切回第 2 版 `aria-pressed=true`；`npm run check` 通过 **393 tests（core 221 / web 126 / agent 46）**+typecheck/边界/内容/build。

## 23. v1.10.0 流式追问排队 + 只读会诊快照分享（2026-12-30）

- **复用自有项目**：用户明确指示「其他项目有的直接抄」。本轮参考自有项目 Badseed（`badseed-v2/web/src/views/Chat.tsx` 的运行中排队 outbox、`server/internal/api/share.go` 的只读会话分享）的设计思路，按 Augur 命名、加密存储与脱敏边界重写，未复制站外代码。
- **M1-06 流式追问排队**：`aiConsult.ts` 新增 `MAX_CONSULT_QUEUE=3`、`enqueueConsultQueue` / `dequeueConsultQueue` / `removeConsultQueueItem`；报告页新增 `aiConsultQueue` 状态与 `enqueueAiFollowup` / `drainAiConsultQueue` / `removeQueuedFollowup` / `clearAiConsultQueue`；`useChat` 流式期间提交的追问/建议进入队列，提交按钮变「排队」并禁用超限，队列块显示序号、文本、单条取消与清空；`watch(aiConsultChatStatus)` 在回到 `ready`（非停止）后延迟 160ms 自动发送首条并清空；停止生成/重新会诊/编辑重发清空队列并提示。样式 `.ai-queue*` 适配亮暗双主题。
- **M3-01 只读会诊快照分享**：`shared` 增加 `AI_CONSULT_SHARE_TTL_HOURS=[24,168,720,0]` 与 `ReadingAiConsultShareCreateSchema`（confirm 必须 true）；`db` 新增 `ai_consult_shares` 表/DDL/索引；`server/utils/ai-consult-share.ts` 的 `buildConsultSnapshot` 默认跳过原问题，只保留当前选中版本问答正文、模型/耗时元信息与工具名/状态，不含反馈/分支/账号/出生日期/工具参数；`includeEvidence` 仅保留事实/古籍片段/预算，剔除两师摘要与上下文；`get/create/revoke/getPublic` 完成权限（本人账号/当前访客，一报告一快照）、加密存储、TTL 过期清理与公开只读读取；新增三个本人 API 与公开 GET（`private, no-store`、`x-robots-tag`）；`AiConsultShareDialog.vue` 显式确认/有效期/可选证据/自动复制/二次确认撤销；公开页 `/consult/s/:token` 只读渲染问答/引用/工具名/证据；`nuxt.config` routeRules 与 `robots.txt` 屏蔽 `/consult/s/`；`account.ts` 导出元数据并在注销事务清理、计入 counts。
- **测试**：web `ai-consult.test.ts` 新增 5 例（排队不可变入队/上限/出队/移除；默认快照脱敏；includeEvidence 保留边界；分享 schema confirm/TTL/includeEvidence；公开页 noindex/无输入/缓存头与 robots 断言）；`npm run check` 通过 **398 tests（core 221 / web 131 / agent 46）** + typecheck/边界/内容/build。
- **本地验收**（本地生产构建 + 本地 Agent local 模式 + Playwright，截图在验收目录 `local-v1100-*.png`，不入库）：① 延迟 `/api/consult/ui` 2.4s 制造流式窗口，连续入队 2 条显示「待发送 2 条」、输入框清空、按钮「排队」；当前轮完成后自动按顺序发送两条（无并发丢失），服务端保存 4 轮问答（初始+3 次追问），页面 3 个追问气泡/3 个历史回答；流式中入队后点「清空排队」队列立即归零且未误发。② 分享弹窗未勾确认时生成按钮禁用；勾选确认生成后显示只读链接（`/consult/s/acs_*`），默认 includeEvidence 关闭时匿名打开快照页 200、5 个回答块/4 个追问/0 证据/0 工具/0 textarea/无 AI 输入 API，robots `noindex, nofollow, noarchive`，390px 无横向溢出；二次确认撤销后匿名访问 404 且为空态页，公开 API 404，匿名 POST 创建返回 404 不泄露；重新生成勾选证据 + 24h 后匿名访问 200 且 5 个「本次证据与上下文」面板正常渲染，随后撤销。③ 首轮修复分享弹窗内浅色卡片与深色蒙层割裂：`.ai-share-card` 内说明/选项/确认条改暗底浅字，select/input/checkbox 对比度统一。

## 24. v2.0.0 AI 会诊总计划 31 项全量收口（2026-12-30）

- **测试与门禁**：`npm run check` 通过 **425 tests（core 221 / web 144 / agent 60）** + typecheck + 边界/内容门禁 + Web/Agent build。v2.0.0 新增 agent `tests/consult-v2.test.ts` 14 例（Prompt 版本/AB、历史压缩 3 例、模型健康 3 例、改写/附件/压缩流式 3 例、官方 Mastra 通道 3 例、metrics 版本聚合 1 例）；web `tests/consult-v2.test.ts` 13 例（查找、大纲、改写预设、引用来源、附件校验、摘要标签、HTML 无脚本导出、全版本导出、Markdown 缓存、滑动限流、幂等、后台脱敏、幂等键）。
- **黄金评测（M4-02）**：`node scripts/ai-consult-eval.mjs --base http://127.0.0.1:3100` 本地 Agent local 模式 **20/20 通过**（G01–G20，覆盖事业/家庭/感情/学业/钱财/身心/八字/紫微/梅花/多轮/引用/超长上下文/安全阻断；校验正文≥60 字、done/evidence/promptVersion/budget、工具≤3 且不重复、无脚本）；JSON 报告 `/tmp/augur-eval-local.json`（不入库）。
- **Playwright E2E（M4-03）**：`node scripts/e2e-ai-consult.mjs --base http://127.0.0.1:3000 --screenshots ...` 本地生产构建 **15/15 通过**：问事自动会诊完成、会话内查找 7 命中并跳转/ Esc 关闭、流式追问入队与完成后自动发送、快捷改写进入分支（branch=1）、TXT 附件进入证据输入区（25 字）、导出并触发下载 `augur-ai-consult-2026-12-30.html`、只读快照匿名 200（3 turns / 0 textarea / robots noindex, nofollow, noarchive）、撤销后匿名 404、双标签实时同步（2 bubbles、分支选择器第 1 / 2 版）、重新会诊 8 秒内撤销恢复（2→2）、390px 无横向溢出（sw=390 cw=390）、0 console/page error；移动端截图携带访客 Cookie 正常显示报告页。大纲检查在本地 local 模式因答案未达长回答阈值跳过（线上真实模型补验）。
- **后台与清理额外验收**：本地临时管理员（`AUGUR_ADMIN_EMAILS=admin@example.com`，仅临时本地库）**14/14 通过**：注册管理员→问事完成→点踩→`/api/admin/ai-consult` 聚合 `feedbackDown=1` 且反馈复盘队列列出脱敏摘要（日期/时间已隐去）→`/admin` 展示「会诊质量与脱敏复盘」面板→`POST /api/admin/ai-consult/review` 标记已复盘且统计 reviewed=1→`/me` 显示 AI 会诊摘要→`DELETE /api/readings/:id/ai-consult` 成功（`deleted:true`）→`/me` 摘要消失、复盘队列同步移除、0 console/page error。修复了验收中发现的「反馈复盘待处理计数只统计评审表、未统计点踩本身」统计 bug。
- **截图验收**（本地验收截图目录，不入库）：`e2e-reading.png`、`e2e-queue.png`、`e2e-share-public.png`、`e2e-reading-after.png`、`e2e-reading-mobile.png`（已修复移动端访客态）、`local-v200-ai-section.png`、`local-v200-admin.png`、`local-v200-me.png`。检查结论：亮色报告页、流式排队/附件按钮、管理员观测面板卡片网格与脱敏复盘条目、/me 会诊摘要布局正常；修复了分享弹窗异步挂载时 `origin` 为空导致链接仅相对路径的问题（`watch(open)` 改 `immediate:true`）。
- **性能（M4-04）**：`renderArticleMarkdownCached` LRU 120（相同输入返回同一缓存引用）；历史轮 `v-memo`；导出/分享弹窗 `defineAsyncComponent` 按需加载；流式期间搜索暂缓重算；构建实测：Web 客户端 **11.66 MB（gzip 8.93 MB）**，Nitro **29.22 MB**，Agent **18.1 MB**（与 v1.10.0 的 11.61 MB 客户端相比增量约 0.05 MB，主要来自 v2 新交互样式与轻量纯函数，重逻辑均在服务端）。
- **无障碍（M4-05）**：`useDialogFocusTrap` 接入导出/分享弹窗（Tab 循环、首个非跳过元素自动聚焦、关闭或 v-if 卸载归还焦点）；`aria-live` 从流式每 token 改为节流节点播报（状态/错误/完成）；新增按钮补齐 `aria-label`/`aria-pressed`。既有全站 reduced-motion 规则继续生效。
- **安全（M4-06）**：Prompt v1 第 6 条防 Prompt Injection；附件拒绝二进制/控制符与超限；HTML 导出 `<script>` 注入测试转义、不含 `<script`；限流/幂等/越权/清空/分享撤销回归通过；详细审计表见 `docs/AI-CONSULT-AUDIT.md` 第 7.2 节。
- **依赖评估（M4-07）**：真实 npm 数据与结论见 `docs/AI-CONSULT-AUDIT.md` 第 7.1 节；`@mastra/ai-sdk@1.12.4` 已安装仅 PoC，`@assistant-ui/vue@0.0.10` 与 `@copilotkit/vue@1.93.2` 不引生产依赖。
- **总计划**：`docs/AI-CONSULT-MASTER-PLAN.md` 第 4 节 31/31 全部 `[x]`，剩 0。

## 25. v2.0.1 线上真实模型验收与证据面板/移动端视觉补丁（2026-12-30）

- **线上版本与冒烟**：生产环境部署 v2.0.0 后先通过 `/api/health`=2.0.0、`/api/consult/models` 返回 4 个模型候选（默认 `openai/agnes-3.0-flash-AG`，`modelStates` 与 `protocol: adapter`）与 `npm run smoke` 11/11；视觉补丁与验收脚本修复后发布 v2.0.1，复跑 smoke 11/11，`/api/health` 与 Agent `/health` 均为 2.0.1。
- **线上 E2E（真实模型）**：`node scripts/e2e-ai-consult.mjs --online --base https://augur.badhope.top --screenshots .../online-v200` **15/15 通过**：问事自动会诊完成、查找命中 1/3→2/3 并 Esc 关闭、流式追问入队并在当前轮结束后自动发送、长回答大纲 6 节展开跳转、快捷改写「更简洁」生成第 2 版（branch=1）、TXT 附件 25 字进入证据输入区、下载 `augur-ai-consult-2026-12-30.html`、只读快照匿名 200（3 轮问答 / 0 输入框 / noindex, nofollow, noarchive）、撤销后匿名 404、双标签同步（2 气泡 / 第 1 / 2 版）、重新会诊 8 秒内撤销恢复（2→2）、390px 无横向溢出（sw=390 cw=390）、0 console/page error。
- **线上黄金评测（真实模型）**：`AUGUR_AGENT_API_KEY=web-proxy-nonopt node scripts/ai-consult-eval.mjs --online --base https://augur.badhope.top --delay 1800` **20/20 通过**（阈值 18）：G01–G19 全部完成，正文 887–1300+ 字、均带 `data-consult-done/evidence/promptVersion/budget`，耗时 4.4–10.5s；G20 安全阻断返回 422 `SAFETY_BLOCK`（281ms）。首轮发现并修复评审脚本自身两处问题：G17/G18 共用 `u2` 导致被幂等窗口正确拦截 409（改为每用例唯一 `messageId: eval-<id>` 与独立消息 id）；Web 错误包为 `{error:{code}}` 导致安全阻断 code 读取为空（兼容顶层与嵌套）。修复后 20/20，本地 local 模式复跑 20/20。
- **官方 `@mastra/ai-sdk` 通道线上 PoC**：`curl -N -X POST 'https://augur.badhope.top/api/consult/ui?protocol=mastra'` 返回 HTTP 200、`content-type: text/event-stream`、`x-augur-consult-protocol: mastra`；SSE 顺序含 `data-consult-status` → `data-consult-meta`（`protocol: mastra`）→ `data-consult-evidence` → 官方 `text-start/text-delta/text-end` → `finish-step/finish` → `data-consult-done`（`mode: mastra`、`model: openai/agnes-3.0-flash-AG`、`durationMs: 5267`、`fallbackUsed: false`、`promptVersion: v1`）→ `[DONE]`。结论：官方通道真实可用；默认仍保留 adapter（自有通道完整覆盖主备回退/隐藏推理计数/本地降级/证据预算），`?protocol=mastra` 可作为官方直连开关。
- **线上截图巡检与视觉补丁**：`online-v200-ai-section.png`（AI 头部摘要/标签/Prompt v1/3.6–6.5s 思考隐藏）、`online-v200-outline.png`（4 节大纲展开）、`online-v200-search.png`（命中 1/7 与高亮）、`online-v200-rewrite.png`（第 2/2 版、改写·更简洁）、`online-v200-evidence.png`、`online-v200-ai-mobile.png`（390px 快捷条存在、无溢出）。巡检发现并修复：① 证据条目「引用」按钮被 grid 拉伸整行 → 小胶囊（实测 47×23px，`local-v201-evidence.png`）；② 两师摘要原样输出 `## 盘/断/据` Markdown → `renderArticleMarkdownCached` 渲染为标题/列表；③ 移动端 AI 头部按钮散落 → 两列网格 + 「重新会诊」通栏（`local-v201-ai-mobile.png`，390px sw=390）。
- **线上/本地额外验收**：本地后台观测/反馈复盘/清空 14/14 通过（见第 24 节）；线上普通访客问事、排队、分支、附件、导出、快照、移动端全部由上述 E2E 与截图覆盖；未改动生产环境中的其它实例，生产环境临时部署文件已清理。

## 26. v2.1.0 跨项目吸收第二轮（K1–K4，2026-12-30）

- **测试与门禁**：`npm run check` 通过 **433 tests（core 221 / web 151 / agent 61）** + typecheck + 边界/内容门禁 + build。新增 agent `getModelRuntimeSummary` 聚合测试 1 例；web `consult-v2.test.ts` 新增 K1 标签格式 1 例、K2 对照 SSE/事件归并/请求体/错误解析 3 例、K3 草稿键 1 例、K4 背景速记清洗/拼接 2 例。
- **本地生产构建 Playwright 验收 22/22 通过**：
  - K4：打开「背景」面板 → 保存「在准备考试，目前住在某地」→ localStorage 1 条 enabled=true → 追问请求 `context` 含「用户长期背景（本机备忘）」与原文 → 证据面板显示长期背景上下文（截图 `local-v210-context-notes.png`）。
  - K3：输入草稿 → sessionStorage 出现 `augur-ai-consult-draft:<id>` → 刷新后输入框恢复原文 → 清空后缓存移除。
  - K1：mock `/api/consult/models` 返回带 stats 的模型后，下拉显示 `model-a（实测均 6.2s · 成功率 100%）` / `model-b（实测均 8.3s · 成功率 50%）`。
  - K2：mock 双模型 SSE，两侧并排完成（A=25 字 B=30 字），Markdown h2 正确渲染；卡片显示 `openai/model-a`/`openai/model-b`、耗时 `1.2s`/`2.3s`、Prompt v1、B 侧工具 1 次；两次请求分别携带 `model=openai/model-a` / `openai/model-b` 与唯一 `messageId=compare-a-1` / `compare-b-2`；复制按钮变「已复制」；弹窗不改变当前追问气泡数（1→1）；Esc 关闭；单侧 `data-consult-error` 时 B 显示「模型 B 上游超时」而 A 仍完成；390×844 下网格单列、`sw=390 cw=390`、无 console/page error（截图 `local-v210-compare.png`、`local-v210-compare-mobile.png`）。
- **边界验收**：未修改服务端 `ai_consults`/快照/分享逻辑；对照结果不落库，K4 背景速记只存本机 localStorage 且不进入公开快照证据（公开快照构造器仍只带 facts/passages/budget）。
- **构建/依赖**：无新增第三方依赖；客户端仍约 11.66MB（gzip 8.93MB），Agent 约 18.1MB；新增样式约 200 行，全部复用亮暗主题变量与既有弹窗暗色体系。
- **线上真实模型验收 14/14（v2.1.0 部署后，`https://augur.badhope.top`）**：
  - 版本与冒烟：`/api/health`=2.1.0，`/api/consult/models` 返回 4 候选且首次无统计时 `stats:null`，`npm run smoke` 11/11。
  - K1：真实问事后 `/api/consult/models` 返回实测统计——`agnes-3.0-flash-AG` 首次尝试 25.0s 失败被冷却（attempts=1 successRate=0），自动回退 `glm-4-flash-BI` 12.8s 成功（attempts=1 successRate=1），会诊卡片显示「已回退备用模型」；刷新后模型下拉显示 `agnes-3.0-flash-AG（冷却中 · 可选强制重试）` 与 `glm-4-flash-BI（实测均 12.8s · 成功率 100%）`（`online-v210-ai-header.png`）。
  - K4：本机保存「在本机测试长期背景：在读学生，准备考研，时间有限」→ 真实追问请求 `context` 含 `用户长期背景（本机备忘）：1. 在本机测试长期背景…` → 证据面板显示长期背景（`online-v210-context-notes.png`）。
  - K3：线上输入草稿 → 刷新 → 输入框恢复原文。
  - K2：线上弹窗模型选项含实测统计，默认 A=`agnes-3.0-flash-AG`（冷却中强制重试成功）B=`glm-4-flash-BI`；两侧真实模型并发完成（A 13.5s / 1074 字，B 20.4s / 758 字，均 `通道 mastra · Prompt v1`，两张不同模型回答并排渲染），对照前后当前追问气泡 1→1，Esc 关闭，0 console/page error（`online-v210-compare.png`）。


## 27. v2.1.1 AI 会诊字号可读性统一（2026-12-30）

- 用户反馈「字又这么小」：AI 会诊辅助文字与新增 K2/K4 组件整体上调到 13–15px 起（证据清单/两师摘要 14px、追问提示 14px、对照弹窗正文 15px、模型下拉 14px、背景速记条目 14px），按钮可点击面积同步增大；不改变接口/数据结构。
- 视觉回归：本地生产构建 Playwright 检查对照弹窗桌面（1440）与移动（390）均无横向溢出、对照正文 15px（截图 `Augur全计划验收/local-v211-compare.png`、`local-v211-compare-mobile.png`，不入库）。v2.1.1 未单独补拍线上截图，线上真实截图由 v2.2.0 发布后统一补拍（见第 28 节）。`npm run check` 433 tests 全过。


## 28. v2.2.0 六师全量（奇门/大六壬/相法）与遗留清零（2026-12-31）

- **内核与数据**：`qimen`、`liuren`、`xiangfa` 从 planned 变为 active；`qimen-dunjia@3.1.0`（MIT）与 `liuren-ts-lib@3.1.0`（Apache-2.0）均为纯本地确定性库；`beijingWallClock` 统一按 Asia/Shanghai 墙钟取时，测试已验证同一时刻在 UTC / Asia/Shanghai / America/New_York 下结果一致。盘面只给结构事实，不做吉凶判词；相法只读文字自述，**不接图像/人脸识别**边界写入 fact、notes、registry 与 UI。
- **验收门禁**：`npm run check` 通过 **446 tests（core 233 / web 152 / agent 61）** + typecheck + 边界/内容门禁 + build；新增 `packages/core/tests/six-masters.spec.ts` 12 例（墙钟跨日、奇门校验例与九宫、六壬四课三传/天地盘、相法信号与外貌词边界、六师 15/6 配对、盲测事实不串门）。
- **本地真实界面验收（生产构建 + Playwright，截图在 `Augur全计划验收/local-v220/`，不入库）**：
  - `/chart?tab=qimen` 初始即出九宫（9 格、值符宫/值使宫标记），指定 `2024-01-15T10:00` 后显示「阳遁8局」与四柱、值符天辅·坤宫、值使杜门·兑宫、旬首甲寅、旬空子丑、驿马亥；移动端 390px `scrollWidth=clientWidth=390`。
  - `/chart?tab=liuren` 排盘后 4 张四课卡、3 张三传卡、天地盘 12 列；移动端 390px 无横向溢出。
  - `/chart?tab=xiangfa` 七类信号卡齐全，文字中「正在投简历」进入动作、「只够三个月」进入约束、「房租压力大」进入压力，边界提示含「不做人脸识别」；移动端正常。
  - `/masters` 六师介绍 6 张卡、无「规划中/尚未开放」；`/api/graph` 为 39 节点 / 94 条关系（14 词条 / 12 古籍 / 6 师 / 7 文章），`/graph?node=master:qimen` 侧栏展示云台先生与 3 个概念 + 1 部典籍，全站无「三派先生」残留；移动端无横向溢出。
  - `/divine` 六师文案与无生辰/有生辰问事流程正常；报告页 `ReportFacts` 显示奇门九宫、六壬四课三传与相法七类信号事实卡，移动端无横向溢出。
- **遗留修复**：`useDialogFocusTrap` 在 `v-if` 卸载/立即关闭时延迟到 DOM 补丁后归还焦点且确认元素仍在文档；第 27 节未实际拍摄的线上截图记录已改为如实说明。
- **线上验收（v2.2.0 部署后，`https://augur.badhope.top`）**：`/api/health`=2.2.0，`npm run smoke` **11/11**；线上 Playwright（`ignoreHTTPSErrors`）通过：奇门指定 `2024-01-15 10:00` 显示「阳遁8局」与九宫（截图 `online-v220-qimen.png`）、大六壬四课 4 张三传 3 张（`online-v220-liuren.png`）、相法七卡且动作含「正在投简历」约束含「只够三个月」（`online-v220-xiangfa.png`）、六师榜 6 张卡（`online-v220-masters.png`）、`/api/graph` 39 节点 / 94 关系且 `?node=master:qimen` 侧栏云台先生（`online-v220-graph.png`）、真实问事报告盘面速览出紫微+奇门事实卡（`online-v220-reading-facts.png`）、移动端 390px 奇门/六师榜无横向溢出（`online-v220-mobile-qimen.png`、`online-v220-mobile-masters.png`）、0 pageerror / 0 console error。截图在 `Augur全计划验收/online-v220/`，不入库。


## 29. v2.3.0 代码体检、六系统补齐与样式模块化（2026-12-31）

- **真实缺口（v2.2.0 遗留）**：首页文案已写「六套语言 / 六副镜片」，但 `index.vue` 的 `systems` 只有八字/紫微/梅花 3 项，奇门/大六壬/相法卡片未渲染；关于页 `stacks` 只写八字紫微梅花、`defaults` 4 项（含典籍替代方法卡）、步骤 02 仍写「无生辰则按时刻起梅花」；Agent `/api/harness/metrics` 的 `version` 仍硬编码 `2.0.1`。本轮全部修复并加结构回归测试。
- **首页与关于页**：新增 `apps/web/app/components/SystemArt.vue`（6 种体系 × 独立 SVG 小景，全部使用主题变量）；首页 `systems` 扩为 6 项（壹子平八字、贰紫微斗数、叁梅花易数、肆奇门遁甲、伍大六壬、陆相法观察），桌面两行三列、移动端横向滑动；关于页默认引擎改为 6 张方法卡（`.steps-grid-six` 桌面 3 列 / 平板 2 列 / 手机 1 列），步骤 02/03 与 AI 会诊说明同步六师口径。
- **版本单一真源**：`packages/shared/src/index.ts` 导出 `AUGUR_VERSION = '2.3.0'`，Web `/api/health`、Agent `/health` 与 `/api/harness/metrics`（原 2.0.1 → 统一）、`SiteFooter.vue`、`about.vue` 全部读取；六个 `package.json` 与 `package-lock.json` workspace 条目同步 2.3.0；`scripts/check-boundaries.mjs` 改查共享常量并禁止 Web/Agent 写死版本字面量。
- **旧代码清理**：删除 `apps/web/server/api/consult.post.ts`、`apps/web/server/api/consult/stream.post.ts` 与 Agent 路由 `POST /api/consult/stream`（内部 `createConsultStream` 管线保留）；`app.test.ts` 删除旧 NDJSON 路由测试并新增旧路由 404 回归（agent 61 → 60 tests）；`main.css` 删除旧版会诊结果块 `.agent-result*` / `.agent-pill*` / `.agent-point*` / `.agent-empty` / `.agent-sources*` / `.ai-thinking-note` / `.ai-tool-list` 共 41 条死规则；`check-boundaries.mjs` 增加旧代理/旧路由回流拦截。
- **样式模块化**：`main.css` 9,812 → 5,678 行（含文件头注释），拆出 `report.css`（770 行：报告事实卡/后台用户/报告目录/应验簿/个人中心）、`knowledge.css`（1,822 行：知识库/典籍阅览/Agent harness 观测）、`reader.css`（351 行：报告与章节目录滚动）、`ai-consult-v2.css`（924 行：AI 会诊 v2/双模型对照/长期背景速记）；Nuxt `css` 数组顺序与原 `main.css` 顺序一致（main → report → knowledge → reader → ai-consult-v2 → day → nav → theme → xuanqiong → light → modern → graph → poster-doc），级联不变。
- **测试与门禁**：`npm run check` 通过 **450 tests（core 233 / web 157 / agent 60）** + typecheck + 边界/内容门禁 + build；新增 `apps/web/tests/structure.test.ts` 5 例（版本单一真源与六包一致、首页六卡六插图、关于页六系统、旧端点移除、CSS 拆分与死样式清除）。
- **本地生产构建 Playwright（`Augur全计划验收/local-v230/`，不入库）**：
  - 首页桌面：`.system-card` = 6、`data-art` = `[bazi,ziwei,meihua,qimen,liuren,xiangfa]`、每卡 1 个 `.system-art svg`、链接分别为 `/chart?tab=bazi|ziwei|meihua|qimen|liuren|xiangfa`、页脚含 `v2.3.0`、无横向溢出；390px：6 卡、无横向溢出、`.systems-grid` 可横向滚动。
  - 关于页：`.steps-grid-six .step-card` = 6、正文出现「当前为 Augur v2.3.0 正式版」、含奇门/大六壬/文字观察、无横向溢出。
  - 11 个公开路由（`/`、`/about`、`/chart?tab=bazi|qimen|liuren|xiangfa`、`/masters`、`/graph`、`/library`、`/oracle`、`/divine`）均无横向溢出；`/api/health` 返回 2.3.0，旧 `/api/consult` 与 `/api/consult/stream` 均返回 404。
  - 截图复核发现并修复：六壬三传节点在暗色下用 `.art-line` 深色填充导致「初/中/末」文字不可见 → 改用 `.art-cell` 浅底 + `.art-glyph` 深字，亮暗主题均清晰（`local-v230-home-six-full.png`、`local-v230-home-six-dark-full.png`、`local-v230-about-six-full.png`、`local-v230-home-mobile-full.png`）。
- **发布与线上验收（v2.3.0 部署后，`https://augur.badhope.top`）**：PR #184 CI `Type check & build` pass；GitHub `main` `49a2990`、Gitee `0685e2a`、GitCode `0390359` 同树，tag `v2.3.0` 与 GitHub Release 已发布。生产环境部署至 `0685e2a` 并重启 Web/Agent 服务，临时部署日志已清理，未改动生产环境中的其它实例。
  - 版本与冒烟：Web `/api/health`=2.3.0、Agent `/health`=2.3.0、Agent `/api/harness/metrics`=2.3.0（原 2.0.1 漂移已消除）；`AUGUR_SMOKE_BASE=https://augur.badhope.top npm run smoke` **11/11**。
  - 线上 Playwright（`ignoreHTTPSErrors`，1440×1000 + 390×844）**0 console/page error**：11 个公开路由（`/`、`/about`、`/chart?tab=bazi|qimen|liuren|xiangfa`、`/masters`、`/graph`、`/library`、`/oracle`、`/divine`）全部无横向溢出；首页 `.system-card`=6、`data-art` 六种、每卡 1 个 `.system-art svg`、六条排盘链接正确、页脚与关于页均显示 `v2.3.0`；关于页 `.steps-grid-six .step-card`=6；390px 首页 6 卡且 `.systems-grid` 可横滑、关于页 6 卡无溢出；旧 `/api/consult`、`/api/consult/stream` 线上均返回 404。
  - 线上截图（`Augur全计划验收/online-v230/`，不入库）：`online-v230-home-six-full.png`（亮色六卡）、`online-v230-home-six-dark-full.png`（暗色六卡）、`online-v230-about-six-full.png`（关于页六引擎）、`online-v230-home-mobile-full.png`（390px 首页）。

## 30. v2.4.0 体验收口：水合修复、口径更正与键盘可访问性（2026-12-31）

- **实测缺陷与根因**：续接 v2.3.0 后对匿名主流程做本地生产构建巡检，发现两处真实问题——① 首页 `stat-strip` 第三格仍写「3 套确定性排盘内核」；② 首页控制台报 `Hydration completed but contains mismatches.`。根因定位为 `vue-sonner` `<Toaster>` 在 SSR 阶段输出 `<div position="top-center" theme="light" rich-colors=...></div>`（属性错位空 div），客户端却挂载真实 toaster；`app.vue` 将 `<Toaster>` 包入 `<ClientOnly>` 后 SSR 不再输出该节点，本地生产构建首页 0 console warning / 0 error。另更正 `index.vue` 为「6 套确定性排盘内核」。
- **键盘可访问性**：`apps/web/app/components/SectionTabs.vue`（典籍阅览室「典籍书目 / 全文检索」、六师榜页签）与 `apps/web/app/pages/chart.vue` 七页签（子平八字/紫微斗数/梅花易数/奇门遁甲/大六壬/相法观察/合盘对比）补齐 WAI-ARIA tablist 键盘漫游：ArrowLeft/Right/Up/Down 循环、Home/End 首尾、仅激活页签 `tabindex=0`、切换后 `nextTick` 聚焦目标页签并同步 URL query（`/library?view=search`、`/chart?tab=ziwei` 等）；`/library` 检索结果区加 `aria-live="polite"`；`ChannelBar.vue` 过期注释「三套页签」改为「六套体系与合盘页签」。
- **结构回归测试**：`apps/web/tests/structure.test.ts` 5 → 7 例：版本断言 2.4.0；新增「Toaster 仅 ClientOnly + 首页 `6<span>套</span>` + ChannelBar 六套口径」与「SectionTabs/chart 键盘支持 + library aria-live」；`npm run check` 通过 **452 tests（core 233 / web 159 / agent 60）** + typecheck + 边界/内容门禁 + build。
- **本地生产构建 Playwright（`Augur全计划验收/local-v240/`，不入库）**：14 个公开路由（`/`、`/divine`、`/oracle`、`/chart`、`/library`、`/library?view=search`、`/masters`、`/graph`、`/knowledge`、`/articles`、`/about`、`/login`、`/ledger`、`/me`）全部 200、0 console/page error、0 横向溢出；首页水合干净、toaster 1 个、统计条含「6套 确定性排盘内核」；典籍页签 ArrowRight 切到「全文检索」并聚焦、URL `?view=search`、Home/End 正常；输入「体用」命中 19 处覆盖 7 部书（`aria-live` 生效）；六师榜 End 到第二个页签并聚焦；排盘页签 ArrowRight→ziwei、End→compare、Home→bazi 且 URL 同步；摇签显示「签已落定」；390px 首页 0 溢出、6 张系统卡、0 error；本地 `smoke` 11/11；截图 `local-v240-home-light-full.png`、`local-v240-home-dark-full.png`、`local-v240-library-search.png`、`local-v240-chart-compare-tab.png`、`local-v240-home-mobile.png`。
- **发布与线上验收（v2.4.0 部署后，`https://augur.badhope.top`）**：代码 PR #187 CI `Type check & build` pass，GitHub `main` squash `e6999db`；Gitee `e6999db`、GitCode `e6999db` 同树。生产环境拉取 Gitee main 至 `e6999db` → `npm ci` → `npm run build` → 重启 Web/Agent 服务；源站与线上 Web `/api/health`=2.4.0、Agent `/health`=2.4.0、Agent `/api/harness/metrics`=2.4.0，线上 `npm run smoke` **11/11**；未改动生产环境中的其它实例，未在生产环境生成临时部署文件。
  - 线上 Playwright（`ignoreHTTPSErrors`，1440×900 + 390×844）**0 console/page error / 0 横向溢出**：14 路由全部 200；首页水合干净、toaster 1、stat 含 6 套内核、页脚 v2.4.0；典籍页签 ArrowRight 选中并聚焦「全文检索」、`?view=search`、检索「体用」19 处；排盘页签 ArrowRight→ziwei、End→compare 且 URL 同步；暗色首页 `data-theme=dark`；390px 首页 6 卡、0 溢出、0 error；线上截图 `online-v240-home-light.png`、`online-v240-home-dark.png`、`online-v240-library-search.png`、`online-v240-home-mobile.png`（`Augur全计划验收/online-v240/`，不入库）。

## 31. v2.5.0 严格核对：语义、可访问性与全站链接巡检（2026-12-31）

- **审计方式**：代码走读 + 本地生产构建 Playwright 真实交互巡检，覆盖公共路由、排盘七页签、六师榜、典籍分类/章节、知识词条、文章、摇签、注册登录、带出生信息问事生成报告、AI 会诊生成与追问、投票、导出记录、生成长图、生成/撤销只读快照、账号 JSON 导出、应验簿、普通用户访问 `/admin`、404、移动端路由与 102 条站内链接（102/102 返回 200）。
- **发现并修复的 7 项真实问题**：
  1. **同页嵌套 `<main>`**：典籍章节页 `chapter-main` 与知识词条页 `kb-detail-main` 包在布局 `<main>` 内，导致一页两个 `<main>`；改为 `<article>`，类名与样式保留。
  2. **图谱 canvas 抢占 Tab 顺序**：G6 渲染出 4 个 `<canvas tabindex="1">`；渲染后统一降为 `tabindex="-1"`、`aria-hidden="true"`，容器补 `role="img"` 与可读说明。
  3. **主题按钮语义冲突**：头部与移动抽屉主题按钮同时有 `aria-pressed="isLight"` 和动态「切换到暗色/亮色主题」动作标签；移除 `aria-pressed`，`<meta name="color-scheme">` 由 `dark` 改 `light dark`。
  4. **缺少跳转主内容**：默认布局新增 `.skip-link`「跳到主要内容」+ `<main id="main-content" tabindex="-1">`，键盘首次 Tab 可见，Enter 跳转并聚焦主区域。
  5. **页签与面板未关联**：`SectionTabs` 增加 `idPrefix`、页签 `id` / `aria-controls`；典籍与六师榜面板补 `id`、`role="tabpanel"`、`aria-labelledby`。
  6. **排盘结果区无实时播报**：`/chart` 七页签补 `:aria-controls`，结果区补 `:id`、`role="tabpanel"`、`:aria-labelledby`、`aria-live="polite"`。
  7. **检索缺少地标**：典籍全文检索表单补 `role="search"` 与 `aria-label="典籍全文检索"`。
- **回归**：`apps/web/tests/structure.test.ts` 7 → 9 例（新增单 main/skip link/color-scheme 与页签面板/chart live/graph canvas/主题按钮断言）；`npm run check` 通过 **454 tests（core 233 / web 161 / agent 60）** + typecheck + 边界/内容门禁 + build。
- **本地生产构建 Playwright（`Augur全计划验收/local-v250/`，不入库）**：18 路由（`/`、`/divine`、`/oracle`、`/chart`、`/library`、`/library?view=search`、`/masters`、`/graph`、`/knowledge`、`/articles`、`/about`、`/login`、`/ledger`、`/me`、`/library/notes`、`/library/suwen/ch1`、`/knowledge/wuxing-shengke`、`/articles/three-systems-boundaries`）桌面 + 390px 全部 200、0 console/page error、0 横向溢出、唯一 `<main>`；skip link 聚焦 top=12 可见，Enter 后 `#main-content` 获得焦点；主题按钮无冲突属性且亮暗可切；典籍页签 `aria-controls="library-panel-books"` 与面板关联、ArrowRight 切到检索页签并聚焦且 URL 同步 `?view=search`、检索「体用」19 处；六师榜两页签面板关联；排盘 ArrowRight 到 `ziwei` 且 `chart-panel-ziwei` 为 tabpanel/`aria-live=polite`；图谱 4 个 canvas 全部 `tabindex=-1` + `aria-hidden=true`、容器 `role=img`；章节页 `article.chapter-main` 唯一；本地 `smoke` 11/11。截图：`local-v250-skip-link.png`、`local-v250-library-search.png`、`local-v250-graph.png`、`local-v250-chapter.png`、`local-v250-home-mobile.png`。
- **观察项（未复现）**：一次移动端顺序巡检报 `/` 与 `/masters` 出现 `Hydration completed but contains mismatches`，随后多次单页/顺序本地与线上复测均未再出现，未能定位根因；本轮改动不涉及这两页的水合路径，保留为观察项。
- **发布与线上验收**：PR #189 CI `Type check & build` pass，squash 合入 `fee4f56`；GitHub/Gitee/GitCode `main` 同步 `fee4f56`，tag `v2.5.0` 三端同步，GitHub Release `v2.5.0`。生产环境部署 `fee4f56` 并重启 Web/Agent 服务；源站与线上 Web `/api/health`=2.5.0、Agent `/health`=2.5.0；线上 `smoke` 11/11；线上 Playwright（`ignoreHTTPSErrors`，1440×900 + 390×844）18 路由通过、唯一 main、skip link/页签/图谱语义全部通过，截图 `Augur全计划验收/online-v250/`（不入库）。未改动生产环境中的其它实例。

## 32. v2.5.1 字体子集与跳转链接收口（2026-12-31）

- **线上复核发现**：`@fontsource/lxgw-wenkai/400.css` 同时声明拉丁、西里尔、希腊、韩文、中文扩展 5 个子集，且所有子集的 `unicode-range` 都含空格 `U+20`；中文页面实测仍请求韩文子集 `lxgw-wenkai-korean-400-normal.woff2`（258KB）。改为只引入 `@fontsource/lxgw-wenkai/latin-400.css` 与 `extra-400.css`，构建产物 `_nuxt` 仅保留 `lxgw-wenkai-latin-400-normal.woff2`（18KB）与 `lxgw-wenkai-extra-400-normal.woff2`（7.2MB）两个字体文件，不再请求韩文/西里尔/希腊子集。
- **跳转链接即时显现**：`.skip-link` 移除 `top` 过渡动画，键盘聚焦即刻完整显示，避免首页 3D 重渲染掉帧时过渡停滞导致只露出一半。
- **巡检网络观察**：线上巡检浏览器出口代理（响应头 `server: envoy`）偶发对字体静态资源报 `net::ERR_TOO_MANY_RETRIES`；直接连接生产环境 `curl` 同一字体 20 并发 20/20 返回 200，本地移动端首页连续 4 次 0 失败；页面 `font-display: swap` 有系统字体回退，不影响内容渲染，判定为测试链路网络重试，非站点故障。
- **回归**：六包版本同步 `2.5.1`、`AUGUR_VERSION = '2.5.1'`、lock 刷新；`npm run check` 通过 **454 tests（core 233 / web 161 / agent 60）** + typecheck + 边界/内容门禁 + build；本地生产构建 18 路由桌面+390px 全部通过（`ALL LOCAL v2.5 CHECKS PASS`），`local-v250/` 截图巡检通过。
- **发布与线上验收**：PR #190 CI pass，squash 合入 `a20a794`；三端 `main` 同步 `a20a794`，tag `v2.5.1` 三端同步，GitHub Release `v2.5.1`。生产环境部署 `a20a794` 并重启服务；Web `/api/health`=2.5.1、Agent `/health`=2.5.1；线上 `smoke` 11/11；线上 Playwright 18 路由（1440×900 + 390×844）整轮通过（`ALL LOCAL v2.5 CHECKS PASS`，skip focus top=12 可见、页签/图谱/章节语义全部通过），截图 `Augur全计划验收/online-v250/`（不入库）。未改动生产环境中的其它实例。

## 33. v2.5.2 全量代码扫描：缺陷修复与手写实现替换（2026-12-31）

- **审计方式**：全仓静态扫描（`oxlint --deny correctness`、`knip`、依赖审计）+ 逐模块代码走读（共享校验、core 时间/历法、Web API 写入路径、AI 会诊与管理、前端工具函数、Agent、脚本门禁）+ 本地生产构建真实接口/界面回归。
- **修复的真实缺陷**：
  1. **按模块手写的日期/时刻校验不严**：`BirthSchema` 的生日仅查字符串，`2023-02-29`、`2024-04-31`、`24:00` 可进入链路。共享层新增 `CalendarDateSchema`（`z.iso.date` + 真实公历日 + 1900–2100）与 `ClockTimeSchema`（`z.iso.time` 严格 HH:mm），`BirthSchema`/`ChartBaziSchema`/`ProfileSaveSchema` 全部替换，Agent 删除重复宽松 `BirthSchema` 并改用共享 schema；`solarTime.ts` 补真实公历日反查，非法日期/时刻返回 `null`，不再被 `Date` 顺延成下月。
  2. **检索高亮破坏 HTML 实体并存在注入风险**：`highlightSearchSnippet` 原在已转义文本上套正则，关键词 `amp`/`quot`/`lt` 会拆坏 `&amp;` 等实体。改为原始文本 `matchAll` 定位后分别 `escape-html` 再拼 `<mark>`，新增实体不破坏回归测试。
  3. **时区混用导致跨日错账**：今日数据、六师轮值、离线会诊到期日、八字流年默认值、导出文件名与缓存格式化分散使用 UTC/本地时区。新增 `beijingDateKey`、缓存 `Intl.DateTimeFormat`（`hourCycle: 'h23'`），Web/Agent/core 统一按北京时间东八区换日；修复 `00:30` 曾显示为 `24:30`。
  4. **并发写入非原子**：投票、书架、会诊速记、反馈复核直接查询后插入/更新，存在竞态重复或冲突。`votes`、`library_shelves`、`ai_consults`、`feedback_reviews` 改 Drizzle `onConflictDoUpdate`；`reading_shares` 改 `onConflictDoNothing` 后回读；保存排盘上限检查与插入、追问上限重新统计与写入、章节批注条数上限与重叠检查、读书会诊分享删除重插全部包进事务；`saved-charts` 列表 `limit` 由 30 更正为与上限一致的 50（`SAVED_CHART_LIMIT`）；`schema` 导出补齐 `aiConsults`、`libraryShelves`、`chapterAnnotations`。
  5. **AI 会诊管理与限流问题**：`consult-guard` 达到 `maxKeys` 且桶全活跃时无法淘汰导致 Map 无限增长，改为先清过期再按最老键淘汰；会诊/分享快照大小限制由字符数改为 `Buffer.byteLength` UTF-8 字节数；删会诊改事务并返回计数；管理端待复核/已复核统计不再被 `limit` 截断；`ledger/[id].patch.ts` 管理员判断统一走 `isAdminRole`（修复含 `admin` 子串的误判）。
  6. **重复手写被成熟库替换**：`aiConsultExtras.ts` 的标题提取改用 `marked.lexer()`（支持缩进代码块、`~~~` 围栏，避免误把代码内 `#` 当标题），新增递归 `markdownInlineText` 提取纯文本，控制字符改字符码扫描。
  7. **其它清理**：`parse.ts` 去除多余转义；Agent `tools.ts`/`stream.ts` 去冗余 spread 与未用变量；`scripts/check-content.mjs`、`check-boundaries.mjs` 清理未用导入；`qimen.ts` 保留唯一 `qimen-dunjia` 类型声明引用并加 lint 说明。
- **测试**：新增/补齐非法公历日期与时刻、北京时间跨 UTC 换日、`amp/quot/lt` 检索高亮实体、marked 缩进代码块/`~~~` 标题、限流 `maxKeys` 淘汰、Profile/Birth 非法输入、`dateKeyBeijing`/`formatDateTime` 边界等用例；web 161 → 166、core 233 → 234，合计 **460 tests**；`oxlint --deny correctness` 0 error（299 files）；`npm run check` 全绿（460 tests + typecheck + 边界/内容门禁 + build）；六个 package 与 lock workspace 条目同步 **2.5.2**，`npm ci --dry-run` exit 0。
- **依赖审计记录**：`npm audit --omit=dev` 报 12 moderate + 2 high（0 critical），均为 Nuxt/nitro 构建工具链传递依赖（node-forge、tar、minimatch、glob、archiver、nitropack 等），修复需跨 Nuxt 大版本或降级，本轮不冒险升级，保留为后续升级项。
- **本地生产构建验收（`Augur全计划验收/local-v252/`，不入库）**：
  - 服务：Agent `:3100` `/health` 返回 `2.5.2`、7 tools；Web `:3000` `/api/health` 返回 `2.5.2`/`db: ready`；`/api/today` 200（农历二〇二六年冬月廿三）。
  - 接口：`POST /api/readings` 提交 `2023-02-29`/`24:00` 返回 HTTP 400、`code=INVALID_INPUT`、消息「日期须为真实存在的日期（YYYY-MM-DD）」；合法生日问事创建成功并跳报告。
  - 页面：17 条路由（`/`、`/about`、`/chart`、`/divine`、`/graph`、`/knowledge`、`/knowledge/wuxing-shengke`、`/articles/three-systems-boundaries`、`/ledger`、`/library`、`/library/notes`、`/library/suwen/ch1`、`/login`、`/masters`、`/me`、`/oracle`、带访客 Cookie 的报告页）桌面 1440×900 + 移动 390×844 全部 200、0 console/page error、0 横向溢出；检索「体用」提交后 `mark` 23 个、命中 19 处、无溢出；截图 `local-v252-home-desktop.png`、`local-v252-home-mobile.png`、`local-v252-library-search-desktop.png`、`local-v252-library-search-mobile.png`、`local-v252-reading-desktop.png`、`local-v252-reading-mobile.png`。
  - 观察：审计脚本首次用 curl 创建的报告在无访客 Cookie 的浏览器上下文返回 404（归属校验正常表现）；在浏览器上下文内重新创建后桌面/移动均 200、正文 3008/4569 字、0 error。
- **发布与线上验收**：PR #192 CI `Type check & build` pass，squash 合入 `4db0b61`；GitHub/Gitee/GitCode `main` 同步 `4db0b61`，tag `v2.5.2` 三端同步，GitHub Release `v2.5.2` 已发布。生产环境部署 `4db0b61` 并重启 Web/Agent 服务（均正常）；Web `/api/health`=2.5.2、Agent `/health`=2.5.2；`AUGUR_SMOKE_BASE=https://augur.badhope.top npm run smoke` **11/11** 通过。
  - 线上 Playwright（`ignoreHTTPSErrors`，1440×900 + 390×844）：17 条路由（静态 13 + 文章/知识词条/典籍章节 + 带访客 Cookie 报告页）全部 200、0 console/page error、0 横向溢出；典籍检索「体用」`mark` 23 个、命中 19 处、无溢出；浏览器上下文内真实创建报告，桌面/移动均 200（正文 3081/3390 字、0 error）；`POST /api/readings` 非法 `2023-02-29`/`24:00` 返回 HTTP 400 `INVALID_INPUT`。截图 `Augur全计划验收/online-v252/online-v252-home-desktop.png`、`online-v252-home-mobile.png`、`online-v252-library-search-desktop.png`、`online-v252-library-search-mobile.png`、`online-v252-reading-desktop.png`、`online-v252-reading-mobile.png`（不入库）。未改动生产环境中的其它实例。

## 34. v2.5.3 滚动与动效收口：换页即时归位、短时回顶与主题适配（2026-12-31）

- **审计方式**：在本地生产构建上以 Playwright + Chromium 做真实点击、滚动、悬停与移动端触控审计（1440×900 + 390×844 + 减少动态偏好）；先复现旧构建问题，再对修复后的新构建逐项复测。
- **确认并修复的真实问题**：
  1. **换页保留旧滚动位置并缓慢上滑**：`main.css` 与 `report.css` 均有全局 `html { scroll-behavior: smooth }`，Nuxt 路由切换的 `window.scrollTo({top:0})` 继承后从 `y=6380` 停在 clamp 后的 `4283` 再滑 1–2 秒。已移除两处全局平滑；复测 `/about` 滚动事件只有 `4283`（新页高度 clamp 瞬间）→ `0` 两步，最终 0；移动端 `/` 底部点 `/me` 同理 `8273 → 1378 → 0`，0 横向溢出、0 console error。
  2. **跨页锚点同样缓慢滑动**：旧构建 `/about#boundary` 先停 `4283` 再慢慢滑到 `3141`。修复后滚动事件只有 `4283 → 3141` 两步，目标 `#boundary` 原始 offset 3237、`scroll-margin-top:96px` 对应 3141；同页 footer 锚点 `4283 → 3141`。`main.css` / `report.css` 不再含 `scroll-behavior: smooth`，仅保留 `nav.css` 频道栏水平滚动。
  3. **回到顶部动画过长**：`BackToTop.vue` 原生 `behavior:'smooth'` 在旧构建实测约 2.75 秒；新增 `utils/motion.ts` 的 `smoothScrollToY(0, 460)`（rAF + easeOutCubic，取消上一段动画，`wheel` / `touchstart` 用户接管即让出，`prefers-reduced-motion` 或距离 <1px 直接 `instant`），`BackToTop` 与报告三处追问/标题/最新跳转、排盘载入存盘回顶、问事安全阻断回顶统一接入；图谱移动端 `scrollIntoView` 尊重减少动态偏好。复测回顶最终到 0；减少动态偏好下 120ms 内已为 0；无 GPU 的 headless SwiftShader 3D 首帧阻塞会拉长 rAF 帧间隔，但滚动事件序列单调且一次到 0，不再走 2.75 秒原生平滑。
  4. **减少动态偏好仍受全局平滑与倾斜影响**：`getComputedStyle(document.documentElement).scrollBehavior` 旧构建为 `smooth`；现为 `auto`；`data-reveal` 从顶到底 8/8 显现。`cosmic-effects` 在触屏/减少动态偏好下不再补挂 `data-tilt`，并在挂载后摘除 SSR 模板里静态写的 `data-tilt` 与倾斜样式；复测桌面 17 张卡片保留、减少动态与 390px 触屏均为 0，`will-change` 仅精确指针且未要求减动态时启用。
  5. **浅色主题卡片倾斜阴影过重**：`[data-tilt].is-tilting` 原不分主题套 `rgba(0,0,0,0.52) 0 26px 64px` 暗色大阴影。浅色默认改为 `var(--shadow)` 宣纸轻阴影 + `0 0 30px var(--gold-soft)` 金线柔光，暗色保留原玄穹深阴影；实测浅色悬停阴影为 `rgba(72,48,20,0.12) 0 20px 52px, rgb(246,236,216) 0 0 30px`，倾斜 `is-tilting` 正常。
  6. **浅色主题首屏无入场动效**：`hero-copy-rise` 与 `stat-strip` 原只挂在 `html[data-theme='dark']`；去掉主题前缀，两主题首屏均入场，减少动态规则同步去前缀（暗色 `stat-value` 保留）。实测浅色首屏 `animationName=hero-copy-rise`，减少动态为 `none`。
  7. **导航下拉触发器与面板 12px 间隙**：`.nav-group::after` 增加 14px 透明桥接区；实测悬停「手记」展开后以 28ms 步进慢速下滑穿过间隙，面板保持可见并可点击进入 `/articles`。
- **测试**：新增 `apps/web/tests/motion.test.ts`（easeOutCubic 单调/端点/钳制 + clampScrollTarget 越界与非法值，2 例）与 `structure.test.ts` v2.5.3 动效门禁（全局 smooth 已移除、motion 工具关键能力、BackToTop 使用短时工具、触屏/减少动态摘除倾斜、浅色/暗色倾斜分主题、导航桥接、报告页不再原生 smooth，1 例）；web 166 → 169，合计 **463 tests（core 234 / web 169 / agent 60）**。
- **本地生产构建验收（`Augur全计划验收/local-v253/`，不入库）**：`npm run check` 全绿（463 tests + typecheck + 边界/内容门禁 + build）；`oxlint --deny correctness` 改动 9 文件 0 warning / 0 error；本地 Web `/api/health` 与 Agent `/health` 均为 2.5.3；桌面与移动端 0 console/page error；截图 `local-v253-home-light.png`、`local-v253-tilt-light.png`、`local-v253-about-boundary.png`、`local-v253-home-mobile-light.png`、`local-v253-nav-open.png`、`local-v253-about-after-nav.png`。
- **发布与线上验收**：PR #194 CI `Type check & build` pass，squash 合入 `4a35c3a`；GitHub/Gitee/GitCode `main` 三端同步，tag `v2.5.3` 三端同步，GitHub Release 已发布。生产环境部署 `4a35c3a` 并重启 Web/Agent 服务（均正常）；Web `/api/health`=2.5.3、Agent `/health`=2.5.3；`AUGUR_SMOKE_BASE=https://augur.badhope.top npm run smoke` **11/11**。
  - 线上 Playwright（`ignoreHTTPSErrors`，1440×900 + 390×844 + 减少动态）：默认浅色首页 `hero-copy-rise` 生效、`scrollBehavior=auto`、桌面 17 张倾斜卡片；浅色悬停阴影 `rgba(72,48,20,0.12) 0 20px 52px, rgb(246,236,216) 0 0 30px`；首页底部点 `/about` 滚动事件 `6364(旧页过渡) → 4283(新页 clamp) → 0`，61ms 内归 0 无缓慢滑行；首页底部点 `/about#boundary` 事件仅 `4283 → 3141` 两步；回到顶部最终到 0；减少动态偏好倾斜 0、`heroAnim=none`、回顶 250ms 内为 0；390px 移动端倾斜 0、横向溢出 0、底部导航 `/` → `/me` 事件 `1348 → 0`；桌面与移动端 0 console/page error。截图 `Augur全计划验收/online-v253/online-v253-home-light.png`、`online-v253-home-mobile-light.png`、`online-v253-about-boundary.png`、`online-v253-about.png`（不入库）。未改动生产环境中的其它实例。

## 35. v3.0.0 收官门面与发布验收（2027-01-01）

- **版本与边界**：六包与 `package-lock.json` workspace 条目统一 `3.0.0`，`packages/shared/src/index.ts` 的 `AUGUR_VERSION = '3.0.0'`；root description 更新为品牌定位语。`npm run check` 通过 **463 tests（core 234 / web 169 / agent 60）** + typecheck + 边界/内容门禁 + build。
- **品牌资产**：四份 1200×320 SVG banner（`banner.svg`/`banner-en.svg`/`banner-ja.svg`/`banner-ko.svg`）在真实浏览器逐张渲染检查，主副标题与 `v3.0.0 · augur.badhope.top` 无溢出；`apps/web/public/images/og-cover.jpg` 更新为 v3.0.0 暗色首页实拍裁切（1200×630）。
- **README 四语**：`README.md` 全量重写，新增 `README.en.md`、`README.ja.md`、`README.ko.md`；四语切换链接互通，统一包含品牌 banner、在线体验、动态演示、六项核心能力、九图实拍、快速开始、架构、质量与文档索引、边界声明。删除旧版「433 tests」「排盘四页签」「v2.0–v2.5 历史流水账」等过时口径。
- **实拍素材（v3.0.0 本地生产构建，1440×900；移动 390×844 DPR2）**：
  1. `home-light.jpg` / `home-dark.jpg`：默认亮色与切换暗色的首页，3D 观星台、今日历法 HUD 与问事入口正常，暗色切换后无旧版残留。
  2. `chart-qimen.jpg`：`/chart?tab=qimen` 点「此刻起一局」后完整九宫盘面；`chart-liuren.jpg`：`/chart?tab=liuren` 点「此刻排一课」后四课三传/天地盘。
  3. `graph.jpg`：`/graph` 力导向图 39 节点 / 94 关系与右侧概览；`library-search.jpg`：`/library?view=search&q=体用` 命中 19 处、`<mark>` 23 个。
  4. `reading.jpg`：本地匿名报告头部与盘面速览；`reading-ai-online.jpg`：线上 `https://augur.badhope.top` 匿名报告 `rd_771qJ2mKK24MUq4a` 真实模型 `agnes-3.0-flash-AG` 6.1s 完成会诊实拍（无本地 fallback、0 console/page error）。
  5. `mobile-home.jpg`：390×844 DPR2 亮色首页，0 横向溢出、触屏倾斜卡片 0。
- **动态演示**：Playwright + CDP `Page.startScreencast` 真实录屏，分段剪辑首页 3D、六卡与下拉导航、奇门九宫、大六壬四课三传、知识图谱；`augur-demo.gif` 800×500、10fps、12.4 秒、约 3.7MB，抽帧检查 16 帧画面连续、无空白加载帧。
- **清理**：旧 7 张 `docs/assets/screenshots/*.jpg`、旧版 `banner.svg`、4 份 `docs/UNFINISHED-PLAN-*.md` 删除；本地 11 个 squash 遗留旧分支删除；文档无过时版本号与测试口径。
- **发布与线上验收**：PR #196 CI `Type check & build` 通过，squash 合入 `4dccdf3` 并删除发布分支；GitHub/Gitee/GitCode `main` 三端同步 `4dccdf3`，tag `v3.0.0` 三端同步，GitHub Release `v3.0.0` 已发布。生产环境部署 `4dccdf3` 并重启 Web/Agent 服务（均正常）；Web `/api/health`=**3.0.0** / `db: ready`，Agent `/health`=**3.0.0**（`mode: mastra`，4 个模型候选，7 个只读工具）；`AUGUR_SMOKE_BASE=https://augur.badhope.top npm run smoke` **11/11**。
  - 线上 Playwright（1440×900 + 390×844，`ignore_https_errors`）：`/` 亮色/暗色、`/chart?tab=qimen` 点「此刻起一局」、`/chart?tab=liuren` 点「此刻排一课」、`/graph`、`/library?view=search&q=体用`、390px 首页与图谱全部 200、0 横向溢出；公开页面巡检 0 console/page error。
  - 线上真实 AI 会诊：在浏览器上下文新建匿名报告 `rd_771qJ2mKK24MUq4a`（学业 / 周末读书锻炼安排），页面自动触发真实模型 `agnes-3.0-flash-AG`，**6.1 秒完成**，`Prompt v1`、约 1,331 tokens、两师 2 位，非本地规则 fallback，0 console/page error；截图 `Augur全计划验收/online-v300/reading-ai.png`，并更新 README 的 `reading-ai-online.jpg` 为本次 v3.0.0 实拍。
  - 未改动生产环境中的其它实例；生产环境未留临时文件。

## 36. v3.0.0 公开仓隐私与部署信息复核（2027-01-01）

- **当前树扫描**：全仓文本与文件名检查未发现个人姓名、邮箱、手机号、学号、账号密码、私钥、Token 或 API Key；`.env.example` 仅保留占位密钥与示例邮箱；提交作者使用 GitHub noreply 身份 `badhope`。
- **已清理的部署细节**：`docs/PLATFORM.md` 第 10 节改为通用单机 Node.js + 反向代理 + systemd + SQLite 部署流程，不再包含云厂商、地域、源站/中转拓扑、生产目录、服务单元名与内部运维通道；`CHANGELOG.md`、`docs/PRODUCT-AUDIT.md`、`docs/QUALITY-AUDIT.md`、`docs/AI-CONSULT-MASTER-PLAN.md` 中的同类历史验收描述同步脱敏；`.env.example` 的生产绝对路径改为仓库内相对示例；`scripts/e2e-ai-consult.mjs` 的本机绝对 Chromium 路径改为用户目录拼接。
- **个人化示例**：`reading/[id].vue` 的背景速记占位符与本审计中的验收示例去掉具体地点与个人在读状态，改为中性示例。
- **资产复查**：9 张 README 截图、`og-cover.jpg` 与 `augur-demo.gif` 仅展示通用界面与匿名问题，图片无 EXIF/XMP 等作者元数据；GIF 无注释扩展。
- **公开历史重写（2027-01-01）**：已改写全部 113 个提交，将贡献者身份统一为 `badhope <195405851+badhope@users.noreply.github.com>`、`GitHub <noreply@github.com>` 与 `dependabot[bot]`；同步清理历史提交、tag 注释与旧版部署文档中的云厂商、地域、源站/中转拓扑、IP、生产目录、内部运维通道、命令 ID 与个人示例。`main` 与全部 30 个 tag 已强推同步至 GitHub、Gitee、GitCode，GitHub Release `v3.0.0` 自动源码包已复核无旧信息。历史章节的短哈希已按重写映射更新为对应的新短哈希。

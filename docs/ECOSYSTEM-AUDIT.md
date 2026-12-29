# Augur 全模块生态替换审计（v1.1.0 → v1.2.0）

> 审计日期：2026-12-29 · 对应版本：v1.2.0 · 范围：`apps/web`、`apps/agent`、`packages/core`、`packages/db`、`packages/shared`

这轮审计只做一件事：逐模块检查手写实现能否换成成熟开源生态或标准能力，减少长期维护面；换不掉的写清理由，不做为了「用库」而用库的替换。

## 1. 结论摘要

| 类别 | 数量 | 说明 |
| --- | --- | --- |
| 本轮替换为生态/标准能力 | 11 组 | v1.1.0：图标、站点地图、缓存、API 请求校验、DOM 交互、长图导出；v1.2.0：完整字库、弹簧动效、轻提示、数字滚动、原生页面过渡 |
| 既有生态依赖复核保留 | 8 组 | Nuxt、Vue、Drizzle、Better Auth、Mastra、Three.js、lunar-typescript/iztro、marked/escape-html |
| 评估后明确保留的手写模块 | 12 组 | 领域确定性规则、中文全库检索、Canvas/WebGL 场景、卷次解析、幂等 DDL 等 |

本轮删除 3 个纯 Canvas 长图文件（`notesPoster.ts` 502 行、`posterCanvas.ts` 74 行、`reportPoster.ts` 绘图段约 680 行），把报告/笔记长图改为 HTML/CSS 模板 + `modern-screenshot` 导出；`AugurIcon.vue` 从 131 行手写 SVG path 改为 `lucide-vue-next` 映射。换来的不是更少功能，而是更少需要自己维护的底层代码。

## 2. 本轮替换清单

### 2.1 图标：手写 SVG path → `lucide-vue-next`

| 项 | 内容 |
| --- | --- |
| 原实现 | `AugurIcon.vue` 手写 26 个图标的 `<path>` 数据，共 131 行 |
| 替换方案 | `lucide-vue-next@^0.577.0`，按图标名映射到 Lucide 组件；未知名称回退 `CircleHelp` |
| 所在文件 | `apps/web/app/components/AugurIcon.vue` |
| 结果 | 组件缩至 83 行；26 个图标统一 24×24、`stroke=currentColor`，首页实测 28 个 `svg.tj-icon.lucide` 正常渲染 |
| 保留边界 | 品牌印章「A」与首页 3D 场景内绘制仍为独立视觉资产，不套 Lucide |

### 2.2 站点地图：手写 XML 拼接 → `sitemap`

| 项 | 内容 |
| --- | --- |
| 原实现 | `server/routes/sitemap.xml.ts` 手写 XML 转义、`<url>` 拼接与响应头 |
| 替换方案 | `sitemap@^8.0.3` 的 `SitemapStream` + `streamToPromise`（`sitemap@10` 要求 Node ≥ 22.22.1，与 CI Node 22.14 / `engines >=22.5` 冲突，因此锁在 8.x） |
| 所在文件 | `apps/web/server/routes/sitemap.xml.ts` |
| 结果 | 静态页、7 篇文章、12 部古籍全部章节、13 条词条由流式构建输出；删除 `escape-html` 引用，路由缩至 54 行 |
| 验证 | `npm run smoke` 检查 `urlset` 闭合、条目数 ≥ 20、章节与文章 URL 存在 |

### 2.3 缓存：手写 TTL/LRU → `lru-cache`

| 项 | 内容 |
| --- | --- |
| 原实现 | `server/utils/cache.ts` 自己维护 `Map` 插入顺序、过期时间与 LRU 淘汰 |
| 替换方案 | `lru-cache@^11.6.8` 的 `LRUCache` 负责 TTL、`max` 淘汰与命中刷新；保留极小的 `inflight` Map 做同 key 单飞 |
| 所在文件 | `apps/web/server/utils/cache.ts` |
| 结果 | `ttlCache` 复用 `ttlMapCache(ttl, 1)`；`/api/library/search` 仍为 60 秒、最多 200 条查询词的缓存 |
| 为何保留单飞 | `lru-cache` 的 `fetchMethod` 会吞掉 reject，而现有单测要求失败向调用方抛错，不因替换改变错误语义 |
| 验证 | `cache.test.ts` 覆盖单飞、过期重载、失败不缓存、超上限淘汰；检索接口 3ms 级重复响应 |

### 2.4 API 请求校验：手写 `readJsonBody` + `safeParse` → h3 `readValidatedBody` + Zod

| 项 | 内容 |
| --- | --- |
| 原实现 | `readJsonBody(event)` 手写 JSON 解析错误，再在各路由逐个 `schema.safeParse` |
| 替换方案 | `server/utils/response.ts` 提供 `readValidatedJson(event, schema, fallback, code)`，底层用 h3 `readValidatedBody`，由 Zod `safeParse` 返回结果 |
| 所在文件 | 17 个 API 路由（账号注销、管理用户、四类排盘、问事、应验簿、笔记与批注、书架、摇签、档案、报告追问/投票/创建、保存盘面） |
| 结果 | 非法 JSON 统一 400 `INVALID_BODY`；字段校验失败统一 400 `INVALID_INPUT`（或路由自定义错误码），中文提示保留 |
| 踩坑记录 | 在 h3 validator 内直接抛业务错误会被 `validateData` 包装成通用 `Validation Error`；因此 validator 返回 `safeParse` 结果，由外层统一转换错误包 |
| 验证 | smoke 新增坏 JSON/非法主题错误码检查；本地 curl 覆盖空体 200、坏 JSON 400、非法主题 400、合法请求 200、未登录 401 |

### 2.5 组件事件与防抖：手写监听 → `@vueuse/core`

| 组件/页面 | VueUse 能力 | 替代的手写逻辑 |
| --- | --- | --- |
| `SiteHeader.vue` | `onClickOutside`、`onKeyStroke('Escape')`、`useEventListener(window,'scroll')` | 手写 document 点击监听、键盘监听与卸载清理 |
| `MobileDrawer.vue` | `useEventListener(document,'keydown')` | 手写键盘监听与卸载清理；body 滚动锁仍显式恢复 |
| `CommandPalette.vue` | `useDebounceFn`、`useEventListener(document,'keydown')` | 220ms `corpusTimer` 与手写 keydown 监听 |
| `ReportPosterExport.vue` / `NotesPosterExport.vue` | `onKeyStroke('Escape')` | 手写 Esc 监听 |
| `pages/library/notes.vue` | `useDebounceFn`、`useTimeoutFn`、`useEventListener(window,'keydown')` | 260ms URL 同步防抖、3s toast 计时、全局快捷键 |
| `pages/library/[book]/[chapter].vue` | `useDebounceFn`、`useTimeoutFn`、`useEventListener` | 220ms 选区防抖、3.2s toast、选区/快捷键监听 |

结果：组件层不再出现手写 `addEventListener` / `removeEventListener`；剩余监听只存在于命令式 Canvas/WebGL 场景（`CelestialBackdrop.vue`、`HeroCosmos3D.vue`）与客户端插件 `cosmic-effects.client.ts`。

### 2.6 长图导出：三段手写 Canvas 绘制 → HTML/CSS 模板 + `modern-screenshot`

| 项 | 内容 |
| --- | --- |
| 原实现 | `reportPoster.ts`（881 行，模型 + Canvas 绘制）、`notesPoster.ts`（502 行）、`posterCanvas.ts`（74 行共享换行/圆角/导出工具） |
| 替换方案 | `ReportPosterDocument.vue` + `NotesPosterDocument.vue` 用 HTML/CSS 排版，`posterCapture.ts` 调用 `modern-screenshot@^4.7.0` 的 `domToBlob` 导出 PNG（动态 import，不进入首屏包） |
| 模型与测试 | 模型组装保留在 `reportPoster.ts`（202 行）与 `notesExport.ts`，脱敏白名单与最多 12 条/4 行规则不变；删除 `poster-canvas.test.ts` 与 Canvas 换行测试，保留模型去重/脱敏/清理测试 |
| 样式文件 | 新增 `assets/css/poster-doc.css`（820 行，全部以 `.poster-doc` 前缀作用域隔离），在 `nuxt.config.ts` 中作为第 6 份全局 CSS 引入 |
| 踩坑记录 | 隐藏容器若直接带 `position:fixed;left:-20000px` 被当成截图根节点，导出会带偏移；因此外层离屏、内层普通流式 `div` 作为截图根节点；同时预内嵌 Fontsource 霞鹜文楷完整字库为 data URL，避免重复下载字体 |
| 实测 | 报告长图 1080×3996 px、笔记长图 1080×1463 px；Esc 关闭、下载链接、脱敏字段与旧版一致；截图中文字、衬线楷体、卡片、引文与页脚完整 |
| 权衡 | 首次生成约 5–10 秒（相比旧 Canvas 慢，主要耗在 DOM 克隆与 PNG 编码），按钮已有「正在生成长图…」禁用态；换来 1,400 余行命令式绘图代码与字体测量逻辑不再自维护 |

## 3. 既有生态依赖复核

| 模块 | 依赖 | 复核结论 |
| --- | --- | --- |
| Web 全栈 | Nuxt 4 + Vue 3 + Nitro | 保留；SSR、API、SWR、资源压缩一体，无替换必要 |
| 数据层 | SQLite + Drizzle ORM + better-sqlite3 | 保留；单机部署够用，类型安全与查询构造完整 |
| 账号 | Better Auth 1.7 | 保留；邮箱密码会话、Cookie 缓存策略已适配 |
| AI 会诊 | Mastra + Hono | 保留；独立服务、模型回退与观测在 agent 内聚 |
| 排盘内核 | `lunar-typescript`、`iztro`、`opencc-js` | 保留；节气历法、紫微宫位、繁简转换不重写 |
| 文章 Markdown | `marked` + `escape-html` + `escape-string-regexp` | 保留；安全 Renderer 只做最小转义与链接白名单 |
| 3D 场景 | Three.js 0.188 | 保留在手写 WebGL 管线内；TresJS 是声明式封装，重写现有物理/粒子/交互风险高、无直接减码收益 |
| 质量与构建 | TypeScript、vue-tsc、Vitest、esbuild、Nitro | 保留 |

## 4. 评估后保留的手写模块

| 模块 | 位置 | 保留理由 |
| --- | --- | --- |
| 八字/紫微/梅花/卦象/合盘/关系/大运时间轴 | `packages/core/src/core/*` | 领域确定性规则，依赖的历法与宫位已用生态包，剩余是门派规则本身 |
| 古籍语料与全文检索 | `packages/core/src/data/corpus.ts`、`server/utils/corpus.ts` | 187 万字中文全库归一化子串扫描；MiniSearch/FlexSearch 的中文分词与精确回指不如现有实现可控，配 `lru-cache` 后重复查询约 3ms |
| 理解/口吻/建议/安全网关 | `packages/core/src/engine/*` | 输出约束、安全边界与问事流程属于产品核心规则，不替换 |
| 古籍卷次解析 | `server/utils/chapter-nav.ts` | 中文卷次/篇名解析规则单一，引入解析库收益低 |
| 文章内容与知识词条 | `packages/core/src/data/corpus.ts`、`server/utils/articles.ts` | 内容门禁与检索回指需要与站内语料绑定 |
| 报告/应验簿/三师榜 ELO + 威尔逊 | `server/utils/readings.ts`、`packages/core/src/arena/*`、`server/utils/stats.ts` | 业务状态机与评分公式，库无法替代业务语义 |
| 数据库幂等 DDL | `packages/db/src/client.ts` | 生产 SQLite 已有数据，手写幂等迁移已在线验证；贸然切 Drizzle migrations 需重建基线 |
| 浏览器剪贴板/下载 | `apps/web/app/utils/browser.ts` | 需要权限失败回退 `execCommand` 与 SSR 保护；VueUse `useClipboard` 不能直接覆盖非组件调用与回退逻辑 |
| 日期/时区格式化 | `format.ts`、`notesExport.ts` | 基于原生 `Intl.DateTimeFormat`，已是标准能力，不另引 dayjs |
| 书架本机存储与云端同步 | `composables/useLibraryShelf.ts` | 含匿名/登录合并与同步代际竞态处理，替换成 `useLocalStorage` 会丢失账号切换保护 |
| 玄穹观星台 3D 场景 | `HeroCosmos3D.vue`、`heroQuality.ts` | 自定义 Three.js 管线与物理动效，属于品牌视觉核心资产 |
| 天文背景与水波/粒子 | `CelestialBackdrop.vue`、`cosmic-effects.client.ts` | 轻量 Canvas/CSS 动效，无第三方库可直接等价替换 |

## 5. 验证记录

- `npm run check`：typecheck、边界门禁、单测、内容门禁、Web/Agent 构建全部通过（具体条数见根目录构建日志与 `docs/QUALITY-AUDIT.md` 第 7 节）。
- `npm run smoke`：10 项通过（新增 sitemap 闭环/条目数与 API 校验错误码）。
- 浏览器交互复验：Lucide 图标 28/28 渲染；头部下拉点击外部/Esc 关闭；`⌘K` 速查输入「用神」返回 6 条典籍摘录且 Esc 关闭；移动抽屉 Esc 关闭；笔记页搜索 450ms 后 URL 同步 `?q=%E7%B4%A0%E9%97%AE`；报告长图模态 Esc 关闭；全程 0 pageerror / 0 console error。
- 长图实测：报告 1080×3996、笔记 1080×1463，视觉截图与脱敏白名单均复核通过。


## 6. v1.2.0 体验层先进生态升级

用户明确「只看效果，不看大小或麻烦，只要好用都可以换，先进一点」后，继续引入 5 组先进前端生态，全部直接改善可见体验：

| 模块 | 新生态 | 替换/增强内容 | 效果与验证 |
| --- | --- | --- | --- |
| 全站楷体 | `@fontsource/lxgw-wenkai@^6.0.0` | 删除仅 1,813 字形的 `public/fonts/augur-kai.woff2` 与手写 `@font-face`；标题、海报模板统一 `LXGW WenKai` | 霞鹜文楷 34,715 字形（覆盖简繁与生僻字「宇宙洪荒、龙凤、医学」等）；页面 3 个子集加载成功；报告长图 1080×3996 字形完整 |
| 弹簧动效 | `motion-v@^2.15.0` | 顶部导航下拉、速查面板、移动抽屉、报告/笔记长图弹窗改用 `Motion` + `AnimatePresence`；`MotionConfig reduced-motion="user"` | 导航下拉保持 `translateX(-50%)` 居中并弹簧展开；移动抽屉从右侧弹簧滑入；Esc/外部点击退出正常；减少动态偏好自动跳过动画；删除旧 CSS Transition 关键帧 |
| 轻提示 | `vue-sonner@^2.1.0`（Nuxt module） | 删除章节页/笔记页自维护 `toast` ref、`useTimeoutFn` 计时器、`reader-toast` 模板与 CSS；新增 `useAppToast` 与全局 `<Toaster>` | 队列化、富色、可滑动/按钮关闭；深色玄穹主题变量；笔记删除实测弹出「划线已删除」；0 console error |
| 数字滚动 | `@number-flow/vue@^0.5.2` | 首页统计「古籍部数 / 原文字数 / 问事报告数」改为 Shadow DOM 数字滚轮；SSR 静态 fallback，挂载后 0→目标值滚动 | 首页最终显示 `12 / 1,870,466 / 0`，金色数字与单位对齐；减少动态偏好直出；注意不能把库导出的全局 `styles` 注入 Head（其中 `.section` 规则会污染站点 `.section`，仅由组件内部 Shadow DOM 使用） |
| 页面过渡 | Nuxt 原生 View Transitions API | `experimental.viewTransition: true` + `modern.css` 中 `::view-transition-old/new(root)` | 路由切换调用 `document.startViewTransition` 成功；淡出上浮 + 新页淡入；`prefers-reduced-motion` 关闭；不支持浏览器自动降级 |

样式与清理：新增 `apps/web/app/assets/css/modern.css`（全局样式第 7 份）；删除 `.nav-panel-in`、`.drawer-fade/.drawer-slide`、`.palette-fade` 与 `.reader-toast` 等被新生态替代的死 CSS；`apps/web/app/app.vue` 引入 `MotionConfig` 与 `Toaster`。

验证：`npm run check` 353 条单测与构建通过、`npm run smoke` 10/10；Playwright 本地实测首页字体加载、数字滚动、导航/速查/抽屉/弹窗动效、Sonner toast、View Transitions、长图生成与 Esc 关闭，全程 0 pageerror / 0 console error，390px 移动端无横向溢出。


## 7. v1.3.0 亮色主题与知识图谱生态

| 模块 | 原实现/缺口 | 新生态/方案 | 效果与验证 |
| --- | --- | --- | --- |
| 知识图谱画布 | 无图谱能力 | `@antv/g6@^5.1.1`（Canvas 渲染、内置 d3-force/circular/concentric/grid 布局、drag-canvas/zoom-canvas/drag-element 行为、focusElement/fitView/setElementState） | `/graph` 35 节点 / 81 边；四布局切换、缩放、适应、全屏、点击选中高亮邻居与详情面板；关闭布局动画后同步布局并稳定适配画布，0 pageerror |
| 亮色主题切换 | 暗色硬编码、无亮色入口 | `useTheme` + `localStorage` + 首帧内联脚本；`theme-dark.css` 全量 `html[data-theme='dark']` 作用域化；`light.css` 宣纸化覆盖 | 默认亮色、切换暗色并刷新持久化；亮色首页、笔记、阅读、合盘、时间轴、隐私卡片与图表组件视觉复核 |
| 首页亮色主视觉（v1.3.1 更正） | v1.3.0 曾用宣纸观星台 2D 插画替代亮色 3D；用户反馈 3D 消失 | **移除 2D 插画与 `hero-light*` 资源，亮暗双主题统一加载真实 Three.js 3D**，`light.css` 用右侧宣纸渐隐舞台，v1.3.2 起平板/手机改为 Hero 背景叠合层（标题紧贴模型）；配套 `cannon-es@0.20.0`（物理引擎）与 Three.js 内置后处理（`EffectComposer / RenderPass / UnrealBloomPass / OutputPass`）及实时阴影 | 亮色/暗色、1440/390 均真实 3D canvas、0 error、390 无溢出；`ultra/high/lite` 三档与卡顿自动降档实测通过 |
| 小工具 | 无回到顶部/阅读进度/复制链接 | `@vueuse/core` 的 `useWindowScroll`/`useWindowSize` + Lucide 图标 + `useAppToast` | 回到顶部进度环、章节/文章阅读进度条、图谱/词条复制链接；减少动态偏好下退化无动画 |
| 按钮分级收纳 | 个人中心每条问事记录并排 3 个按钮 | 原生 `<details>` 展开菜单 + CSS 弹出层 | 可见操作从 3 个降为「查看报告」+「分享 ▾」，展开后提供生成/复制链接与停止分享 |
| 图谱数据层 | 关系散落在词条/书目/文章里 | `packages/shared/src/graph.ts` 类型契约 + `server/utils/knowledge-graph.ts` 由真实底座数据组装 | 单测 `knowledge-graph.test.ts` 校验节点/边唯一、无悬空边、无孤立节点与关键关系；smoke 验证接口输出 |

## 8. v1.4.0 高清贴图、风铃物理与仿真环境（2026-12-29）

| 模块 | 原实现/缺口 | 新方案 | 效果与验证 |
| --- | --- | --- | --- |
| PBR 贴图体系 | 6 张贴图（古铜/青石/星云），木构、瓦顶、铺地、灯笼无专属贴图、无法线 | 新增 11 张高清贴图（共 17 张）：古铜 normal（由 bump 计算）、金饰 albedo/roughness、木柱 albedo/bump、琉璃瓦 albedo/bump、青苔铺地 albedo/bump、宣纸灯笼、云海 RGBA alpha；Material 接 `normalMap/roughnessMap/bumpMap/map` | high/ultra 首屏后 17 个贴图请求全 200；lite 0 请求；材质层次与金属高光更真实 |
| 物理引擎 | v1.3.1 仅悬灯单摆 + 浑天仪飞轮 | 继续用 `cannon-es@0.20.0` 的 `DistanceConstraint` 为双阁檐角铜风铃建立 3 节刚体链，风扰/点击冲量/轻量解析回退 | high/ultra 链条摆动与点击共振生效；lite/运行期降级不报错 |
| 仿真背景 | 静态 sky shader、少量云 sprite、无远景动态光源 | Sky shader `uTime` 极光/高层云流动、三层 `buildCloudSea` 平面云海、8 盏 `buildSkyLanterns` 孔明灯循环升空、110 粒 `buildEmbers` 萤火/浮尘；云海纹理异步升级 | 亮/暗主题背景更立体；桌面/移动端 0 error、无横向溢出；降档隐藏半数氛围层 |

# Augur 平台设计

> 状态：v2.2.0 正式版（2026-12-31）· 在线入口 <https://augur.badhope.top>

Augur 是一个以传统文化研究为底座的独立 Web 平台：用确定性程序排盘得到不可篡改的盘面事实，再由两位不同门派的先生各自给出本门读象，标注分歧、古籍引证与可验证断言；报告就绪后自动由独立 Mastra AI 会诊模块读取完整问题与上下文，真实思考、调用只读工具并以 Markdown 流式输出独立的会诊意见。

平台不是 IM 聊天机器人，不是「输入生日判吉凶」的恐吓式算命站，也不提供改运、法事、医疗、法律或投资结论。

---

## 1. 技术选型

| 层 | 选型 | 说明 |
| --- | --- | --- |
| Web 全栈 | Nuxt 4（Vue 3 + Nitro）+ TypeScript | SSR 页面、`/api` 接口、SEO 与静态资源统一在 `apps/web` |
| 账号体系 | Better Auth 1.7 | 邮箱 + 密码注册登录；匿名访客用 `tj_vid` 安全 Cookie 关联本机记录 |
| 数据存储 | SQLite + Drizzle ORM + better-sqlite3 | 单机部署，WAL 模式、外键开启、`busy_timeout` |
| 确定性内核 | `@augur/core` | 八字、紫微、梅花、奇门、大六壬、相法、历法、安全网关、古籍检索与盲测流程 |
| AI 流式会诊 | Mastra + Hono（`apps/agent`）+ `@ai-sdk/vue` `useChat` | 独立服务，可选配置模型；AI SDK v7 UIMessage Stream（SSE + 心跳），旧 NDJSON 保留兼容，不承担平台职责，不依赖平台数据库 |
| 古籍语料 | 12 部公版古籍全文（1,870,466 字） | 随静态资源发布到 `apps/web/public/corpus`，繁简归一检索与章节阅读 |
| 前端公共工具 | `@vueuse/core`、`lucide-vue-next`、`lru-cache`、`sitemap`、`modern-screenshot`、`motion-v`、`vue-sonner`、`@number-flow/vue`、`@antv/g6`、`@fontsource/lxgw-wenkai`、`marked`、`escape-html`、`escape-string-regexp`、`browser` | 组件事件/防抖走 VueUse，图标走 Lucide，站点地图走 sitemap，服务端缓存走 lru-cache，长图用 HTML/CSS 模板 + modern-screenshot；弹窗/抽屉/下拉走 Motion 弹簧动效，轻提示走 Sonner，数字滚动走 NumberFlow，知识图谱走 AntV G6 5，全站楷体走 Fontsource 霞鹜文楷，页面过渡走原生 View Transitions |
| API 请求校验 | h3 `readValidatedBody` + Zod `safeParse` | `server/utils/response.ts` 的 `readValidatedJson` 统一处理坏 JSON（`INVALID_BODY`）与字段校验（`INVALID_INPUT`） |
| 3D 场景 | Three.js 0.188 + cannon-es 0.20.0（按需异步分包） | 真实 PBR 观星台（17 张高清贴图）、刚体物理 + 风铃链、仿真云海/天灯/萤火/大气、HDR Bloom / 实时阴影、三档画质与实拍回退图 |

核心原则：**确定性内核与模型层分离**。排盘、卦象、历法、安全判断和古籍检索都由代码计算；模型只做归纳与表达补充，不能改盘、不能编造引文。

---

## 2. 目录结构

```text
augur/
├─ apps/
│  ├─ web/                     # Nuxt 4 全栈：SSR 页面、/api、Better Auth、语料阅读
│  │  ├─ app/                  # 页面、组件、composables、utils、插件与 9 份样式
│  │  ├─ public/               # 古籍语料 corpus、3D 贴图/回退图、字体、OG 图
│  │  ├─ server/               # Nitro 接口、认证、加密、缓存与安全中间件
│  │  └─ tests/                # Web 单测（Vitest）
│  └─ agent/                   # Mastra + Hono 独立 AI 会诊服务
├─ packages/
│  ├─ core/                    # 排盘 / 历法 / 安全网关 / 古籍检索 / 六师读象（233 条单测）
│  ├─ db/                      # Drizzle schema、幂等 DDL 与管理员脚本
│  └─ shared/                  # Zod 共享契约、领域常量、14 条知识库词条
├─ scripts/                    # 边界门禁、内容门禁、部署后冒烟 smoke.mjs
├─ docs/                       # PLATFORM / PRODUCT-AUDIT / QUALITY-AUDIT / ECOSYSTEM-AUDIT / 品牌与截图素材
├─ CHANGELOG.md                # 版本沿革
└─ .github/workflows/ci.yml    # CI：npm ci + npm run check
```

---

## 3. 页面与功能

| 路由 | 作用 | 关键实现 |
| --- | --- | --- |
| `/` | 首页 | 玄穹观星台 3D（真实 WebGL + 轻量档）、今日节气/四柱/日主 HUD、问事入口、今日一卦、流程演示、六师与典籍文章入口 |
| `/divine` | 问事 | 问题、领域与可选生辰/档案；安全阻断提示；提交防抖 |
| `/reading/:id` | 报告 | 盘面速览、两师页签、**同一盘追问（最多 3 次，加密存 `reading_followups`）**、双栏引文、断言、投票、自动触发的 AI 流式会诊（隐藏思考/展示工具步骤）、只读分享管理与脱敏长图 |
| `/s/:token` | 只读分享 | 凭随机令牌阅读脱敏报告，跳过出生信息、时刻与真太阳时；不开放投票与修改；可导出长图 |
| `/chart` | 排盘工作台 | 八字 / 紫微 / 梅花 / 奇门 / 大六壬 / 相法 / 合盘对比七页签（`?tab=` 直达）；奇门时家转盘拆补定局九宫、六壬月将加时四课三传天地盘、相法文字自述七类信号；八字大运 × 十年流年时间轴、紫微十二宫大限联动、八字/紫微双盘结构对照；支持保存与载入 |
| `/oracle` | 摇签小玩 | 16 支原创签文 + 梅花报数起卦；按主题/问法匹配签池与可行一步；不登录、不存记录；可选问题过安全网关 |
| `/library`、`/library/:book/:chapter` | 典籍阅览室与章节阅读 | 12 部古籍全文检索、书目筛选、热门词、引文回链；本机/云端书架；章节三色划线、写笔记、本章笔记抽屉、搜索高亮叠加、`?note=` 深链定位 |
| `/library/notes` | 我的笔记 | 跨书划线笔记总览（noindex，`private, no-store`）；搜索、书目/类型筛选、排序同步 URL；编辑/删除/回原文；Markdown 与 1080px 长图导出 |
| `/knowledge`、`/knowledge/:slug` | 知识库 | 14 条术语词条、6 大分类、白话解释、三点要点、常见误读与古籍原文；详情支持复制链接与 `/graph?node=concept:<slug>` 直达关系图 |
| `/graph` | 知识图谱 | AntV G6 渲染 39 节点 / 94 条关系（词条、古籍、六师、文章）；力导向/环形/同心/网格四布局，搜索高亮、按类型筛选并保留直接关联、缩放/适应/重置/全屏、节点详情侧栏、`?node=` 深链分享；服务端 `GET /api/graph` 由真实词条/典籍/文章/六师数据组装（10 分钟缓存） |
| `/masters` | 六师榜 | 六位先生方法与边界；ELO + 威尔逊下界榜单与样本不足提示 |
| `/articles`、`/articles/:slug` | 方法论文章 | 7 篇原创文章，经内容门禁；`marked` + 安全 Renderer 渲染 |
| `/ledger` | 应验簿 | 断言列表与命中/未中/说不清回填；近 7 天到期/逾期导航提醒 |
| `/me` | 个人中心 | 问事记录、加密出生档案、统计；JSON 数据导出与确认口令注销 |
| `/login`、`/admin`、`/about` | 登录注册、运营后台、关于 | 邮箱登录；用量/报告/安全/Agent 观测与角色管理；平台边界、隐私与架构说明 |

全站交互小工具：固定阅读进度条（章节与文章页）、全局回到顶部按钮（滚动进度环，减少动态偏好直接跳转）、`CopyLinkButton` 一键复制链接。个人中心问事记录的分享/停止分享收进可展开菜单，避免每行按钮堆叠。

全站速查：`SiteHeader` 的「快速查找」或 `/` / `⌘K` 打开 `CommandPalette`，未输入时显示四组导航目录，输入后匹配本地页面/词条/书目/文章/我的；输入 ≥2 字以 220ms 防抖检索 `GET /api/library/search?limit=6`，展示最多 6 条带 `<mark>` 高亮的古籍摘录与「查看全部」入口。请求使用序号 + AbortController 防竞态，提供加载、失败退路与空结果状态；方向键连续导航；关闭时重置。高亮统一由 `utils/searchHighlight.ts` 先转义再注入 `<mark>`。

---

## 4. 核心流程与边界

1. **安全网关前置**：`createReading`、Agent HTTP 入口与 Mastra Workflow 三处都调用 `checkSafety` / `isBlocking`；阻断级问题不排盘、不生成断言、不写问题原文。
2. **六师选对**：按问题、领域与日期用同一 `pickMasterPair` 稳定选两位（有生辰 15 对、无生辰在梅花/奇门/六壬/相法 6 对中选）；未填生辰时不会抽到「子平 + 紫微」双缺盘组合。
3. **确定性排盘**：`@augur/core` 计算盘面事实，不经过模型。
4. **两师独立回答**：两位先生基于本门派规则分别作答，输出分歧、行动建议与可验证断言。
5. **古籍检索与引证**：只列本次盘面或本门方法论实际用到的原文；引文可回到章节并定位。引文层过滤凶断/恐吓片段。
6. **加密入库**：完整报告、出生信息、盘面、云端书架与笔记以 AES-256-GCM 入库。
7. **自动 AI 流式会诊（v2.0.0）**：报告页进入后经 `useChat` + `DefaultChatTransport` 调用 `/api/consult/ui` → `apps/agent` 返回标准 AI SDK v7 UIMessage Stream SSE：`text-start/text-delta/text-end`、`tool-input-available/tool-output-available/tool-output-error` 与 `data-consult-status/thinking/meta/reset/done/error` parts，`keepAliveMs=15000` 心跳保活；完整读取问题（≤4000 字）、最多 3 条追问上下文（≤4000 字）与盘面/古籍片段，由 Mastra Agent 内部思考并最多调用 3 次只读工具，原始推理文本绝不发往前端，只上报隐藏字数；前端按 parts 渲染「隐藏思考块（自动展开/收起 + 耗时）」「工具复核卡（状态徽章 + 传入参数 + 结果摘要/古籍原文）」「Markdown 正文」与「停止生成 / 复制 / 重新会诊」操作条；主模型失败用非 transient `data-consult-reset` part 切分旧 parts 后回退备用模型；`sessionStorage` 缓存 UIMessage 数组（v2）；旧 `/api/consult/stream`（NDJSON）保留兼容；支持同一报告内的**多轮 AI 追问**（`messages` 解析历史 + 当前追问，沿用原报告证据）与**模型偏好**（`model`，只重排 agent 已配置候选，失败仍回退其余候选）；渲染「本次证据与上下文」折叠面板（盘面事实 / 两师摘要 / 古籍片段 / 上下文与上下文预算条）；支持选中回答文字引用追问（Markdown 引用块）、浏览器中文语音输入与中文语音朗读、每条回答「有用/需要改进」反馈、同一追问多次重新会诊的历史版本切换（branch picker，前后切换并持久化，导出按当前选中版本）、客户端导出 Markdown/JSON（可选含工具参数/证据，不导出隐藏推理）；**v1.10.0** 增加流式期间追问排队（最多 3 条、逐条取消/清空、当前轮完成自动顺序发送，复用自有项目 Badseed 排队设计）与只读会诊快照分享（显式确认 + 有效期 + 可选证据 + 二次确认撤销，独立随机令牌、加密脱敏快照、`/consult/s/:token` 只读页，无输入/无写入/noindex/no-store）。

---

## 5. 视觉、3D 与性能

- **明暗双主题**：默认亮色「宣纸青岚」（`day.css` 宣纸变量 + `light.css` 亮色细节修正），可一键切换暗色「玄穹观星台」（`theme-dark.css` 全部选择器收敛到 `html[data-theme='dark']`，`xuanqiong.css` 暗色底座与鎏金/朱砂/青玉 token）；偏好写入 `localStorage`，`nuxt.config.ts` 内联脚本在首帧前写入 `html[data-theme]`。`main.css` 提供基础变量与字体变量（全站楷体由 Fontsource 霞鹜文楷 `LXGW WenKai` 提供，34,715 字形），`nav.css` 负责多级导航/抽屉/速查，`modern.css` 负责 Sonner 主题、NumberFlow、View Transitions、回到顶部、阅读进度条与分享折叠菜单，`graph.css` 服务知识图谱页，`poster-doc.css` 仅服务离屏长图模板。9 份 CSS 由 Vite 合并压缩为单一入口，构建期预压缩 br/gzip。
- **首页主视觉**：亮色与暗色都通过 `HeroCosmos.vue` 异步加载 `HeroCosmos3D.vue`（Three.js 分包），就绪前只显示对应主题的 CSS 星穹/宣纸底，无 2D 插画替代、无旧海报、无新旧交叉淡入；亮色桌面把 3D 观星台放在右侧宣纸渐隐舞台（左 26% 渐隐遮罩保证标题可读）；≤980px 平板改为右侧宣纸渐隐叠合舞台（left 14%、高 480px，标题在左紧邻模型），≤720px 手机回到整幅背景叠合层（高 430px + 宣纸径向渐隐），标题与旧版一样落在 Hero 顶部紧贴观星台、不再被独立舞台推低；仅 `prefers-reduced-motion`、无 WebGL 或上下文丢失回退 3D 实拍图。
- **3D 内容、17 张高清贴图与仿真实环境**：7 层古铜铭文环带、八卦纹、青玉灵气带、日冕射线与太极日食核心、观星台/双阁/暖光窗、旋涡星系/云海/星河/亮星与星座连线；首帧后异步升级 17 张高清贴图——古铜 albedo/bump/roughness/normal 法线、金饰 albedo/rough、青石 albedo/bump、木柱木纹 albedo/bump、琉璃瓦 albedo/bump、青苔铺地石板 albedo/bump、宣纸灯笼纹、星云全景（2048×1024 并烘 PMREM 环境反射）与云海 alpha 贴图；`upgradeHeroTextures` 并行加载、单张失败自动保留程序化底纹，轻量档不请求任何 `public/images/hero` 资源。环境仿真：天穹 shader `uTime` 驱动极光/高层云流动，多层 `buildCloudSea` 水平云海漂移，`buildSkyLanterns` 远景孔明灯升空循环，`buildEmbers` 山腰萤火浮尘游走，`buildWindChimes` 檐角铜风铃；移动端相机 `layoutCamera` 将浑天仪放大并偏右上方（`fov 40 / x -1.45 / z 8.6`），让手机亮色 Hero 中的模型更凸显。
- **物理世界（cannon-es）**：`CANNON.World`（重力 -9.4、SAPBroadphase）驱动檐角悬灯——0.46kg 球体刚体 + 静态锚点 `PointToPointConstraint` 单摆，风扰 `applyForce`、点击 `applyImpulse`；浑天仪 1.4kg 飞轮刚体接受点击/拖拽角冲量驱动环带自转；双阁檐角铜风铃由 `DistanceConstraint` 串联 3 节 0.12–0.08kg 铜铃刚体，风扰/点击冲量实时摆动；轻量档与运行期降级 `disablePhysics` 回退 `swayWindChimes`/解析单摆。
- **三档画质与真实渲染**：`utils/heroQuality.ts` 读取 WebGL 渲染器区分独显/核显/软件渲染，并按 `saveData`、`deviceMemory`、`hardwareConcurrency`、触屏与视口选择 `ultra`/`high`/`lite`——`lite`（省流/软件渲染/≤4GB/≤4 核/未知内存小触屏）低面数、半分辨率贴图、1x DPR、约 30fps、关闭物理/阴影/PMREM/后处理；`high` 保留完整 PBR/PMREM、物理、1024 PCFSoft 实时阴影、1.65x DPR；`ultra`（宽屏桌面 + 8GB+/8 线程+ + 独显或未知 GPU 高分屏）额外启用 `EffectComposer + RenderPass + UnrealBloomPass + OutputPass` HDR 泛光（strength 0.14 / radius 0.42 / threshold 1.15，线性管线曝光 0.38）、2048 阴影、2x DPR、3600 星点/46 亮星/230 轨道尘/4 流星与 16x 各向异性。帧率探针在 30 帧窗口平均 > 38ms 时运行期自动降档：`ultra → high`（关 Bloom、阴影 1024、DPR 1.45x，保留物理/PBR）→仍慢则 `lite`（关物理/阴影/环境反射/次级特效并 30fps 节流）；`prefers-reduced-motion` 最优先回退实拍图（AVIF/WebP 两档）；上下文丢失/无 WebGL 同样回退。
- **全站交互**：`CelestialBackdrop.vue` 提供星图与流星；`cosmic-effects.client.ts` 负责卡片 3D 倾斜与滚动显现（触屏与减少动态偏好关闭）；`motion-v` 负责导航下拉、速查面板、移动抽屉与长图弹窗的弹簧进出；`vue-sonner` 负责全站轻提示队列；原生 View Transitions API 负责路由切换过渡。
- **缓存**：公共内容页使用 Nitro SWR；公共只读接口带显式 HTTP `cache-control`；`/api/stats`、`/api/today`、`/api/masters` 用 `ttlCache`；`/api/library/search` 用 `lru-cache` 有界 LRU TTL + `inflight` 单飞缓存（60s、200 词），同一查询并发只扫描一次 187 万字语料；`/_nuxt/**` 1 年 immutable，`/images/**` 7 天，`/fonts/**` 30 天。
- **启动性能**：Nitro 启动后后台预热 Better Auth 模块图，首访不再被 6–8 秒模块加载阻塞；SQLite 开启 WAL 与 `busy_timeout=5000`。

---

## 6. AI 会诊模块（`apps/agent`）

独立 Hono 服务，内置 Mastra，完全可选：

- `src/tools.ts`：7 个只读会诊工具（八字、紫微、梅花、奇门、大六壬、相法、语料检索），只调用 `@augur/core`；
- `src/agents.ts`：配置模型后创建 `augur-advisor` Agent，OpenAI 兼容网关强制 `chat/completions`；主模型 + 备用模型最多 4 个候选，单候选超时按预算均分，工具步数 1–6；
- `src/harness.ts`：`runAdvisorHarness` 按候选顺序尝试，每次独立 AbortController 与超时，记录 `success / timeout / error / empty`；全部失败返回本地模式、`degraded: true`，不抛异常；
- `src/metrics.ts`：进程内环形观测（默认 200 条，不存问题原文与身份），统计成功率、回退/降级、平均/P95 耗时、模型与工具使用；
- `src/workflow.ts`：`prepare-consult`（安全网关、选两师、检索古籍）→ `compose-blind-match`（确定性两师回答）→ `advisor-note`（可选模型补充，失败回退本地）；
- `src/evals.ts` / `src/eval.ts`：离线评测 7 例（`npm run eval -w @augur/agent`）。

**v2.0.0 增补**：`src/prompts.ts`（Prompt v1/v2、`AUGUR_CONSULT_PROMPT_VERSION` 固定、`AUGUR_CONSULT_PROMPT_AB=0..100` 稳定分流、防 Prompt Injection 第 6 条）；`src/context-budget.ts`（>8 条或 >9000 字历史压缩，预留最近 3 条与摘要 ≤1200 字）；`src/model-health.ts`（失败冷却 60s、`modelStates`、偏好强制重试）；`src/mastra-channel.ts`（`@mastra/ai-sdk@1.12.4` `handleChatStream v7` 可切换通道，失败回退 adapter）；`/health` 增 `protocol/modelHealth/promptVersions/defaultPromptVersion`；`/api/consult/ui` 支持 `rewriteMode/rewriteSource/attachments` 与 `?protocol=mastra`。

HTTP：`GET /health`（版本、模式、模型候选、工具、步数、协议、模型健康、Prompt 版本）、`GET /api/harness/metrics`、`POST /api/consult`（旧非流式补充，安全阻断 422 `SAFETY_BLOCK`）、`POST /api/consult/stream`（旧 NDJSON 流式接口，保留兼容）、`POST /api/consult/ui`（v1.9.1 标准 AI SDK UIMessage Stream，`text/event-stream` + `x-vercel-ai-ui-message-stream: v1` + `keepAliveMs: 15000`）。`src/stream.ts` 负责准备上下文、模板指令（450–900 字四段 Markdown）、隐藏推理、工具 input/output 摘要、主备回退与本地规则整理；`src/ui-stream.ts` 只做 NDJSON → AI SDK parts 协议翻译；Web 端 `/api/consult/ui` 仅在配置 `AUGUR_AGENT_URL` 时转发并透传 SSE 头（支持 `messages` 多轮追问）。AI 会诊对话、反馈与历史回答版本（`{messages, feedback, branches}`，反馈最多 80 条 up/down；branches 每组最多 8 版、最多 16 组，加密前上限 450KB）通过 `GET/PUT /api/readings/:id/ai-consult` 加密保存到 SQLite `ai_consults` 表（仅本人账号/当前访客可读写，删除报告级联删除、账号注销清理并计入导出），跨标签页恢复；`GET /api/consult/models` 只读代理 agent `/health` 的模型候选（agent 不可用返回空列表，页面隐藏模型选择器）；Agent 不可用不影响主问事流程。运营后台通过 `/api/admin/agent-harness` 读取观测。**v1.10.0 分享**：`GET/POST/DELETE /api/readings/:id/ai-consult/share`（仅本人账号/当前访客；POST body `{ttlHours, includeEvidence, confirm:true}`，一报告一快照自动替换）与公开 `GET /api/consult/shares/:id`（无账号信息、无出生日期、`private, no-store` + `x-robots-tag: noindex, nofollow, noarchive`）；快照存 `ai_consult_shares`（加密 payload，报告级联删除、账号注销清理并计入导出元数据），公开页 `/consult/s/:token` 渲染问答正文、引用、工具名/状态与可选证据，不展示输入框或任何写操作。

当前实现是**确定性两师会诊 + 一个 Mastra Agent 补充**；多 Agent 并行辩论、跨进程持久化指标、计费与额度系统不在范围内，文档不把它们写成已有能力。

---

## 7. 数据、安全与隐私

- **SQLite 表**：`user`、`session`、`account`、`verification`、`profiles`、`readings`、`reading_shares`、`reading_followups`、`ai_consults`、`ai_consult_shares`、`claims`、`votes`、`saved_charts`、`library_shelves`、`chapter_annotations`、`articles`、`usage_events`、`safety_events`、`audit_logs`。
- **加密**：出生信息、报告、追问、个人盘面、云端书架、章节笔记（原文摘录、偏移、颜色与笔记）使用 AES-256-GCM；密钥 `AUGUR_ENCRYPTION_KEY`（未配置时回退 `BETTER_AUTH_SECRET`，生产必须独立强密钥）。
- **访问控制**：`/api/readings/:id` 仅本人账号、当前访客设备 Cookie 或管理员可读；分享仅本人可建/撤销，令牌存 `reading_shares`，公开接口与页面不返回出生信息、个人投票与账号归属；管理员角色调整写 `audit_logs`，受保护账号不可修改。
- **云端书架与笔记**：匿名书架存 `localStorage`（`augur-library-shelf-v1`、归属 `augur-library-shelf-owner-v1`）；登录后与云端合并迁移（收藏并集上限 24、进度按 `updatedAt` 取较新保留 16 本），350ms 防抖上传，同步带代际校验避免快速切账号时旧请求覆盖新状态；失败保留本机可重试，登出清理账号缓存。笔记 API 要求登录并按 `userId` 校验所有权；新建时服务端校验 `canonical.slice(start, end) === quote`（不符 400 `INVALID_RANGE`）、重叠 409 `ANNOTATION_OVERLAP`、每章 100 条上限；笔记 ≤1000 字、单条划线 2–500 字、颜色 `gold|jade|cinnabar`。
- **数据导出与注销**：`GET /api/account/export` 仅导出当前登录账号名下数据（档案、报告与追问、应验、票选、已存盘面、云端书架与章节笔记；解密后的自有数据，不含 `visitorId`/`voterKey`/`matchEnc` 等内部列）；`POST /api/account/delete` 需提交精确确认口令「注销我的账号」，事务清理名下数据并写脱敏审计（用户哈希与计数）；管理员/站长/环境管理员返回 403 `ADMIN_ACCOUNT_PROTECTED`；注销后旧会话、旧密码与旧分享立即失效。
- **私密页缓存边界**：`/library/notes` 在 `nuxt.config.ts` 中单独设置 `swr: false` 与 `cache-control: private, no-store`，覆盖 `/library/**` 公共 SWR；`/me`、`/admin`、`/reading`、`/s`、`/ledger`、`/login` 不缓存。
- **安全响应头**（`server/middleware/security.ts`）：`X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`、`Permissions-Policy` 关闭摄像头/麦克风/定位、`X-Frame-Options: SAMEORIGIN`、`Cross-Origin-Opener-Policy: same-origin`、`Cross-Origin-Resource-Policy: same-origin`；HTTPS 转发场景补 `Strict-Transport-Security`；API 默认 `private, no-store`，POST/PUT/PATCH 请求体上限 512KB。
- **文案边界**：不承诺「必应验」「100% 准确」，不提供医疗诊断、法律意见或投资建议；自伤/他伤内容直接阻断并给出 12356 等求助渠道。

---

## 8. 站点发现与 SEO

- 全站默认 canonical、`og:site_name`、`og:locale`、`og:type`、`og:url`、`og:image`（`/images/og-cover.jpg`，1200×630）、`og:image:width/height/alt`、`og:description` 与 `twitter:card=summary_large_image`；规范域名取自 `NUXT_PUBLIC_SITE_URL`。
- `/robots.txt` 禁止抓取 `/api/`、`/admin`、`/me`、`/ledger`、`/login`、`/library/notes`、`/reading/`、`/s/` 并声明 sitemap；`/sitemap.xml` 由 `sitemap` 流式生成，覆盖静态入口、已发布文章、12 部典籍与全部章节、14 条知识词条。
- 不存在的文章、报告、书目、章节、知识词条均返回真实 404 状态；错误页带 `noindex`；私密页面额外设置 `noindex`。

---

## 9. 质量门禁

```bash
npm run typecheck        # core / shared / db / agent / web 全部类型检查
npm run check:boundaries # 客户端越权、机器人渠道、密钥、安全网关、版本号与文档版本一致性
npm run test             # core 221 + web 144 + agent 60 = 425 条单测
npm run check:content    # 文章字数、结构、引用与禁用词门禁
npm run build            # 构建 Web 与 Agent
npm run check            # 以上全部串行执行，CI 必需检查
npm run smoke            # 部署后冒烟（默认 http://127.0.0.1:3000，可用 AUGUR_SMOKE_BASE 指向线上）
npm run eval -w @augur/agent   # Agent harness 离线评测 7 例
```

CI 为 `.github/workflows/ci.yml`，必需检查名 `Type check & build`；`main` 仅通过 PR + CI squash 合并。

---

## 10. 线上部署

- **源站**：腾讯云轻量应用服务器（广州七区，Ubuntu 24.04），Node.js 22、Nginx、Certbot；应用 `/opt/augur/app`，SQLite `/var/lib/augur/augur.sqlite`，环境变量 `/etc/augur/augur.env`；systemd 服务 `augur-web`（`127.0.0.1:3000`）与 `augur-agent`（`127.0.0.1:3100`）只监听回环地址。
- **中转**：`augur.badhope.top` 未在腾讯云备案，域名解析到香港节点，由香港 Nginx 做 443 TLS 终结（Let's Encrypt 自动续期）后回源腾讯云；回源改写 `Host` 并用 `X-Forwarded-Host` 传递原始域名。不要把域名直接解析到腾讯云源站，也不要改动香港反代配置。
- **发布流程**：GitHub PR + CI → squash 合并 → cherry-pick 同步 Gitee/GitCode `main` → 通过 OpsHub SSH 隧道登录腾讯云源站，在 `/opt/augur/app` 执行 `git fetch gitee main && git reset --hard FETCH_HEAD && npm ci --no-audit --no-fund && npm run build && sudo -n systemctl restart augur-web augur-agent`，后台执行并轮询日志；完成后清理远程临时脚本与日志。
- **部署后验收**：`npm run smoke` 指向线上；确认源站与线上 `/api/health`、Agent `/health` 版本均为当前版本；必要时用浏览器复验首页 3D、文章 Markdown 渲染、404 与移动端无横向溢出。
- **回滚**：保留上一版可用构建与 SQLite 备份；数据库迁移仅使用幂等 DDL，回滚只需 `git reset --hard <上一提交>` 后重新构建并重启两项服务。
---

## 11. v2.0.0 AI 会诊全计划收口（2026-12-30）

- **Web 服务端新增**：`server/utils/consult-guard.ts`（滑动窗口限流 6 次/10s → 429 `RATE_LIMITED` + Retry-After；幂等活跃+2.5s 窗口 → 409 `DUPLICATE_REQUEST`）；`server/utils/ai-consult-admin.ts`（脱敏摘要：日期/时间替换为已隐去、问题 42 字/回答 160 字截断；`GET /api/admin/ai-consult` 聚合统计与反馈队列、`POST /api/admin/ai-consult/review` 标记已看/待复盘）；`DELETE /api/readings/:id/ai-consult`（清理加密记录、快照与反馈复盘）；`/api/consult/ui` 透传 `?protocol` 与 `x-augur-consult-protocol`；`/api/consult/models` 返回 `modelStates/protocol`。
- **数据表**：新增 `ai_feedback_reviews`（id=md5(readingId:messageId) 主键、readingId 外键级联、messageId、status=pending|reviewed、reviewedAt、reviewedBy、索引）；幂等 DDL 在 `packages/db/src/client.ts`；账号导出/注销清理同步；`ai_consult_shares` 快照携带 summary 标签、promptVersion/rewriteMode 元信息。
- **前端能力**：会话内查找（CSS Highlight API、N/M、Enter/Shift+Enter/Esc）、长回答大纲（≥600 字或 ≥2 标题）、四种快捷改写（分支版本）、证据/工具/历史引用与来源标签、TXT/MD 附件（≤20KB×2）、确定性摘要与主题标签、多标签 `BroadcastChannel` 同步（450ms 防回环）、8 秒撤销、断线恢复与失败回滚、可打印 HTML 与全版本导出、`/me` AI 会诊摘要与清空、`/admin` 观测面板、`/about#ai-consult-help` 帮助说明、移动快捷条。
- **性能**：`renderArticleMarkdownCached`（LRU 120）、历史轮 `v-memo`、导出/分享弹窗 `defineAsyncComponent`、流式期间搜索暂缓；当前构建首屏客户端 11.66MB（gzip 8.93MB），Nitro 29.22MB，Agent 18.1MB。
- **质量脚本**：`npm run eval:consult`（`scripts/ai-consult-eval.mjs`，G01–G20 黄金问题，本地 20/20）；`node scripts/e2e-ai-consult.mjs --base ... --screenshots ...`（15 项 Playwright 场景，按需加载不入生产依赖）；本地后台/清空额外验收 14/14。
- **验收数据**：`npm run check` 425 tests（core 221 / web 144 / agent 60）；安全审计、依赖评估（M4-07）与可恢复流结论见 `docs/AI-CONSULT-AUDIT.md` 第 7 节；本地/线上验收记录见 `docs/QUALITY-AUDIT.md` 第 25 节。
- **v2.0.1 补丁**：证据面板「引用」按钮改为小胶囊、两师摘要改用 `renderArticleMarkdownCached` 渲染、移动端 AI 头部操作区两列网格；线上真实模型 E2E 15/15、黄金评测 20/20、官方 Mastra 通道线上返回 `x-augur-consult-protocol: mastra`（`agnes-3.0-flash-AG` 5267ms）。
- **v2.1.0 跨项目吸收第二轮**：`metrics.ts` 新增 `getModelRuntimeSummary()`，`/health`、`/api/harness/metrics` 的 `modelHealth[]` 附 `stats` 并在 `/api/consult/models` 透传，模型下拉/后台显示实测均耗时与成功率；新增 `utils/aiConsultCompare.ts` + `AiConsultCompareDialog.vue`「模型对照」（并发流式并排、不写服务端、不进快照）；追问草稿按报告写 sessionStorage 并刷新恢复，流式期间 beforeunload/路由离开确认；本机「长期背景速记」localStorage（≤8 条×500 字，启用项进入 `context` 与证据面板，不进公开快照）。测试 433 条（core 221 / web 151 / agent 61）。

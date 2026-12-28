# Augur 平台设计（已落地版本）

> 状态：已上线版本 v0.16.0（2026-12-28），正式入口 https://augur.badhope.top

Augur 是一个以传统文化研究为底座的 Web 平台：用确定性程序排盘得到不可篡改的盘面事实，再由两位不同门派的“大师”各自给出本地规则回答，标注分歧、古籍引证与可验证断言；需要时再调用独立的 Mastra AI 会诊模块补充一段克制的整理意见。

平台不是 IM 聊天机器人，不是“输入生日判吉凶”的恐吓式算命站，也不提供改运、法事、医疗、法律或投资结论。

---

## 1. 技术选型

| 层 | 选型 | 说明 |
| --- | --- | --- |
| Web 全栈 | Nuxt 4（Vue 3 + Nitro）+ TypeScript | SSR 页面、`/api` 接口、SEO 与静态资源统一在 `apps/web` |
| 账号体系 | Better Auth | 邮箱 + 密码注册登录，支持游客 Cookie 关联本机记录 |
| 数据存储 | SQLite + Drizzle ORM + better-sqlite3 | 单机部署，WAL 模式、外键开启；默认 `<仓库根>/.data/augur.sqlite` |
| 确定性内核 | `@augur/core` | 子平八字、紫微斗数、梅花易数、历法、安全网关、古籍检索与盲测流程 |
| AI 会诊 | Mastra + Hono（`apps/agent`） | 独立服务，可选配置；负责模型补充、工具调用与 Workflow，不承担平台职责 |
| 古籍语料 | 12 部公版古籍全文（约 187 万字） | 随静态资源发布到 `apps/web/public/corpus`，支持繁简归一检索与章节阅读 |
| 前端公共工具 | `marked`、`escape-html`、`escape-string-regexp`、自维护 `posterCanvas` / `browser` 工具 | 文章 Markdown 与转义走成熟生态包；Canvas 长图与剪贴板/下载按站点场景统一封装，不额外引入重型前端框架 |

设计原则：**确定性内核与模型层分离**。排盘、卦象、历法、安全判断和古籍检索都由代码计算；模型只做归纳与表达补充，不能改盘，也不能编造引文。

---

## 2. 实际目录

```text
augur/
├─ apps/
│  ├─ web/                 # Nuxt 4 全栈：页面、/api、Better Auth、语料阅读
│  │  ├─ app/              # 页面、组件、composables、主题与图标
│  │  ├─ app/assets/css/  # main.css / day.css / nav.css / theme-dark.css / xuanqiong.css
│  │  ├─ public/           # 古籍语料 corpus、回退图与静态资源
│  │  └─ server/           # Nitro 接口、认证、加密与数据库访问
│  └─ agent/               # Mastra + Hono 独立 AI 会诊服务
├─ packages/
│  ├─ core/                # 八字 / 紫微 / 梅花 / 历法 / 安全网关 / 古籍检索 / 盲测
│  ├─ db/                  # Drizzle schema 与 SQLite 初始化
│  └─ shared/              # 共享 Zod 契约、领域常量与中文标签
├─ scripts/                # check-content.mjs、check-boundaries.mjs
├─ docs/PLATFORM.md        # 本文档
├─ docs/QUALITY-AUDIT.md   # v0.16.0 全仓质量审计报告
└─ .github/workflows/ci.yml# 类型检查、测试、门禁与构建
```

---

## 3. 已实现能力

### 3.1 用户端页面

| 路由 | 作用 | 已实现要点 |
| --- | --- | --- |
| `/` | 首页 | 玄穹观星台默认暗夜主题、大标题与题记、问事入口、观星台浑天仪主视觉、流程演示、今日一卦（含当日干支四柱与日主五行）、三师与典籍入口 |
| `/divine` | 问事 | 填写问题、领域与可选生辰；匿名可问；承载安全阻断提示 |
| `/oracle` | 摇签小玩 | 16 支原创签文、梅花报数起卦、摇签动画、复制签文；按问题主题与问法匹配签池，以玄学口吻给出气机落点、回响与可行一步；娱乐向，不登录不存记录，可选问题走安全网关 |
| `/reading/:id` | 会诊报告 | 盘面速览、两师页签（一次展开一位，断语大字号、行动建议/可验断言侧栏、盘面事实与所据古籍默认折叠）、**同一盘追问**（沿用原盘与两位先生，最多 3 次，加密入 `reading_followups`，不进只读分享与应验簿）、双栏古籍引文、可验证断言、投票、AI 会诊补充；本人可生成/撤销只读链接 |
| `/s/:token` | 只读分享 | 凭随机令牌阅读报告；跳过出生日期、时刻、真太阳时与农历生日，不开放投票与修改 |
| `/chart` | 排盘工作台 | 八字、紫微、梅花排盘与保存/载入盘面 |
| `/library` | 典籍阅览室 | 12 部古籍检索、书目筛选、热门检索词、按书目均衡展示结果与引文回链，命中时推荐知识库相关词条；「我的书架」展示最近阅读与收藏，匿名仅本机，登录后与云端同步（带同步状态标签与失败重试）；页头提供「我的笔记」入口 |
| `/library/:book/:chapter` | 章节阅读 | 分章正文、字号记忆、章节筛选、桌面侧栏/手机目录抽屉、检索命中导航；支持拖选原文三色划线（鎏金/青玉/朱砂）、仅划线或写笔记弹窗、点击已有划线查看/改色/改笔记/二次确认删除、本章「笔记 N」抽屉跳转；搜索高亮与划线可叠加显示；支持 `?note=<id>` 定位并闪烁高亮；笔记抽屉底部可直达该书「我的笔记」 |
| `/library/notes` | 我的笔记 | 跨书汇总当前账号全部划线与批注（noindex）；四项统计；多关键词搜索原文 / 笔记 / 书名作者 / 章节名、书目下拉、类型（全部 / 有批注 / 仅划线）与最近更新 / 按书目排序，并同步 URL；按书目分组卡片，支持编辑改色、二次确认删除与回原文定位；「继续读 →」直达最近落笔章节；按当前筛选导出完整 Markdown（北京时间文件名、筛选范围、全文不截断）与 1080px 摘录长图（最多 12 条、每段 4 行，预览保存 PNG）；空状态与未登录状态简洁引导；移动端 4 列紧凑统计、单列卡片、头部按钮「上二下一」等宽排布 |
| `/knowledge` | 知识库 | 13 条可回查术语词条、6 大分类、白话解释、三点要点、常见误读与古籍原文；支持分类与关键词筛选 |
| `/masters` | 三师榜 | 三位大师介绍、公开榜单与样本不足提示 |
| `/articles` | 方法论文章 | 7 篇原创文章，经内容门禁检查 |
| `/ledger` | 应验簿 | 断言列表与命中 / 未中 / 说不清回填；全站 `GET /api/ledger/summary` 提供近 7 天到期 / 已逾期数量，导航「手记」红点、菜单项与移动抽屉展示待回填提醒 |
| `/me` | 个人中心 | 问事记录、加密出生档案、统计与账号管理；「数据与隐私」支持导出 JSON 数据包（含云端书架与章节笔记）与注销账号（勾选 + 确认口令二次确认，事务清理，脱敏审计） |
| `/login` | 登录 / 注册 | 邮箱密码注册登录，不含手机号与第三方社交登录 |
| `/admin` | 运营后台 | 用量、报告、安全命中与审计信息；用户搜索/分页/角色筛选、查看用户活跃统计、按权限调整角色并写入审计日志 |
| `/about` | 关于 | 平台定位、流程、架构与边界声明 |

- **全站速查（v0.15.0）**：`SiteHeader` 的「快速查找」或 `/` / `⌘K` 打开 `CommandPalette`；未输入时显示四组导航目录；输入后先匹配本地页面 / 词条 / 书目 / 文章 / 我的，输入 ≥2 字时以 220ms 防抖调用 `GET /api/library/search?q&limit=6`，在「典籍全文 · N 条摘录」分组展示最多 6 条带 `<mark>` 高亮的摘录与固定「在典籍阅览室检索『词』→」入口；使用请求序号 + AbortController 防竞态，提供加载态、失败提示与退路、空结果；方向键 / Enter 在全部可见项连续导航；移动端顶部输入行将「清空」显示为文字胶囊、与关闭按钮区分；关闭时清空检索状态。高亮片段统一由 `app/utils/searchHighlight.ts` 先转义再注入 `<mark>`，典籍阅览室检索结果也复用同一函数。
- **质量底座（v0.16.0）**：文章 Markdown 由 `marked` + 安全 `Renderer` 统一渲染（转义原始 HTML、拦截 `javascript:`/`vbscript:`/`data:` 链接）；`escape-html` 与 `escape-string-regexp` 取代四处手写转义与两处正则转义；报告/笔记长图共用 `utils/posterCanvas.ts`（字体、换行、原生 `roundRect` 与旧浏览器回退、PNG 导出）；`utils/browser.ts` 统一剪贴板降级与文件下载；删除单主题后残留的 `useTheme`。服务端修掉 `/api/library/search` 的 `limit=NaN`、应验簿全表读取、文章分类含未发布项、账号导出缺 `chapterTitle`；文章 / 报告不存在返回真实 404；首页统计失败不再回退硬编码数字。完整结论见 `docs/QUALITY-AUDIT.md`。

### 3.2 核心流程

1. **安全网关前置**：`createReading`、Agent HTTP 入口与 Mastra Workflow 三处都调用 `checkSafety` / `isBlocking`；阻断级问题不排盘、不生成断言、不写入问题原文。
2. **选择两位不同门派**：按问题、领域与日期稳定选择两位已启用先生；未填生辰时不会抽到「子平 + 紫微」双缺盘组合；缺盘席会明确说明无法排盘并引用本门总纲。
3. **确定性排盘**：由 `@augur/core` 计算盘面事实，不经过模型。
4. **两师独立回答**：两位大师基于本门派规则分别作答，不互相串词，输出分歧与可验证断言。
5. **古籍检索与引证**：检索站内古籍原文片段，引文可回到原文定位。
6. **报告加密入库**：完整报告、出生信息与盘面加密写入 SQLite；用户可回看、投票并把断言加入应验簿。
7. **可选 AI 会诊补充**：报告页点击后调用 `/api/consult`，由 `apps/agent` 中的 Mastra Agent 生成 3 条、150 字以内的“会诊补充”；模型未配置、超时、空返回或报错时自动回退本地规则，不影响主报告。

### 3.3 前端视觉与主题

- 全站唯一主题「玄穹观星台」暗夜：`apps/web/app/assets/css/` 下 `main.css` / `day.css` 提供结构与组件排版基线，`nav.css` 负责多级导航与移动抽屉，`theme-dark.css` 提供全站暗夜底座，`xuanqiong.css` 叠加鎏金／朱砂／青玉 token 与首页响应式收束；旧主题切换入口与旧星盘节点已清理。
- 3D 景深与动效：首页主视觉只保留 `HeroCosmos3D.vue` 真实 WebGL 场景（7 层古铜环带（二十八宿/干支八卦/道生一铭文刻字）、八卦纹、青玉灵气带、日冕射线与太极日食核心、观星台/双阁/暖光窗、旋涡星系/云海/星河/亮星与星座连线）；v0.5.0 起首帧后异步升级 2048px 古铜（albedo / bump / roughness）与青石（albedo / bump）高清 PBR 贴图（`public/images/hero/`，失败自动保留程序化底纹），叠加 2048×1024 星云穹顶并烘成 PMREM 环境贴图驱动金属与石材反射；物理与交互包括檐角悬灯单摆、中心引力积分环绕微粒、灵气带沿法线行波、偶发流星、弹簧阻尼相机 / 环组、右侧观星区拖拽轨道（松手弹性回正、甩动给环组角动量）与轻点「星盘共鸣」脉冲环、脉冲光与微粒径向冲量；右上角竖排提示「拖动观星 · 点击共鸣」，窄屏与减少动态偏好下隐藏，加载失败/无 WebGL 回退由最终 3D 实拍生成的三档响应式图；连续慢帧时自适应下调像素比。`HeroCosmos.vue` 挂载后立即异步加载 Three 分包，就绪前只显示玄夜星穹 CSS 底，不再展示旧静态海报或做新旧交叉淡入；v0.12.0 起 `HeroCosmos3D.vue` 通过 `utils/heroQuality.ts` 按设备能力自动分档：`saveData`、`deviceMemory ≤ 4`、`hardwareConcurrency ≤ 4` 或未知内存的小屏触屏设备（核心数 ≤ 6）使用独立轻量 WebGL 档（低面数几何、半分辨率程序化底纹与星云天穹、1x DPR、约 30fps、不加载 6 张高清 PBR/全景大图与 PMREM），其余设备走高画质档并由独立 rAF 帧率探针按 30 帧窗口监测，平均帧间隔 > 38ms 时自动调用 `applyRuntimeLite('fps')` 降档（像素比 1x、约 30fps、关闭环境反射、隐藏星系/星座/流星/部分云雾、隔帧更新微粒与灵气带）；`heroEl` 上以 `dataset.quality` / `dataset.qualityReason` 标记当前档位；仅无 WebGL / 减少动态偏好（仍最优先）/ 上下文丢失时回退到新 3D 场景实拍生成的 `hero-3d-fallback` 响应式图；旧 `xuanqiong-hero*` 资源与旧 CSS 星轨/星尘层、隐藏的 `OrbitalSeal` 节点已删除。`CelestialBackdrop.vue` 提供全站星图与流星；`plugins/cosmic-effects.client.ts` 负责卡片 3D 倾斜与滚动显现（触屏与减少动态偏好下关闭）。五份样式经 Vite 合并压缩为一个入口 CSS，Nitro 预压缩 br/gzip；静态资源分级缓存，公共只读 API 配置短时 HTTP 缓存，私有 API 默认 `private, no-store`；公共内容页使用 Nitro SWR 缓存并内置 TTL 缓存与认证启动预热。
- 五份样式由 `apps/web/nuxt.config.ts` 统一引入，Vite 合并压缩为单一入口样式。
- 图标使用 `AugurIcon.vue` 的 24 个线性 SVG；首页、报告、典籍、排盘均有对应 SVG / 图形组件。
- 「我的笔记」沿用玄穹暗夜卡片视觉：四张统计卡（移动端 4 列紧凑数字）、搜索 / 书目筛选工具区、按书目分组的双列卡片（三色左边线与引文底纹）、编辑与二次确认删除弹窗；空账号不展示零值统计与筛选，直接给出「去典籍阅览室」引导；390px 无横向溢出。
- 笔记摘录长图（v0.14.0）：`utils/notesPoster.ts` 纯 Canvas 输出 1080px 宽 PNG——玄黑夜空渐变 + 朱砂晕光与青玉冷光、确定性星点与天球弧线（标题与统计区域留白）、朱砂「A」印章与 `AUGUR · 观星读书笔记` 品牌栏、象牙→鎏金渐变主标题、3 枚统计胶囊、按书目分组的鎏金标题与细线、三色左边线卡片（章节标题 + 颜色胶囊 + 引文摘录块 + 批注 + 日期）、页脚范围说明与回看地址；每段最多节选 4 行，最多 12 条，弹窗预览与 PNG 下载复用报告长图模态样式。
- 桌面端与 390px 移动端均做过真实浏览器截图验收，包含首页、报告页与主要内页。

---

## 4. AI 会诊模块（`apps/agent`）

`apps/agent` 是独立 Hono 服务，内置 Mastra：

- `src/tools.ts`：`baziTool`、`ziweiTool`、`meihuaTool`、`corpusTool`，只调用 `@augur/core` 的确定性函数；`listConsultToolIds()` 提供已注册工具 ID；
- `src/agents.ts`：配置模型后创建 `augur-advisor` Agent，支持 OpenAI 兼容网关（`AUGUR_AGENT_BASE_URL` + `AUGUR_AGENT_API_KEY`）并强制走 Chat Completions；未配置时返回 `null`，不阻塞服务；支持主模型 + 备用模型计划（`AUGUR_AGENT_FALLBACK_MODELS`，去重且最多 4 个）、单候选超时（`AUGUR_AGENT_ATTEMPT_TIMEOUT_MS`，未设时按候选数均分总预算）与工具调用步数上限（`AUGUR_AGENT_MAX_STEPS`，默认 3，范围 1–6）；
- `src/harness.ts`：纯函数回退 harness。`runAdvisorHarness` 按顺序尝试候选，每次尝试带独立 AbortController 与超时，结果状态为 `success / timeout / error / empty`；记录 `configuredModels`、`attempts`、`fallbackUsed`、`degraded`、`toolCalls`、`toolErrors`、`steps`、`tokens`；全部候选失败返回本地模式且不抛异常；
- `src/metrics.ts`：进程内环形观测（默认 200 条，不存问题原文与用户身份），聚合总量、模式分布、成功率、回退/降级次数、平均与 P95 耗时、各模型尝试统计、工具使用次数与最近 10 次摘要；
- `src/workflow.ts`：Mastra Workflow 三步：
  1. `prepare-consult`：安全网关、选择两位不同门派大师、检索古籍片段；
  2. `compose-blind-match`：调用 `composeBlindMatch` 生成两师本地规则回答；
  3. `advisor-note`：配置模型时生成 3 条短要点“会诊补充”，超时、空内容、异常或全部候选失败时回退本地结果；输出附 `harness` 字段，并在 `runConsult` 成功后写入观测；
- `src/evals.ts` / `src/eval.ts`：离线评测集（`npm run eval -w @augur/agent`），覆盖安全拦截、非法输入、本地契约、有生辰两师、主模型超时切备用、空返回切备用、全部失败降级，共 7 例。

HTTP 接口：

- `GET /health`：返回版本、模式（`local` / `mastra`）、主模型名、`models` 候选列表、`fallbackCount`、`tools`、`maxSteps` 与是否配置自定义网关；
- `GET /api/harness/metrics`：返回聚合观测、`modelPlan`、`tools`、`maxSteps` 与版本；
- `POST /api/consult`：入参 `{ question, domain?, birth?, askedAt? }`，返回 `{ ok: true, data: { match, mode, model, passages, agentNote, engine, harness } }`；
- 安全阻断返回 `422 { ok: false, code: 'SAFETY_BLOCK', message }`。

Web 端报告页展示 `agentNote`、古籍片段与一行 harness 摘要（整理用时、尝试次数、回退/降级、工具调用与 Token）；运营后台通过 `GET /api/admin/agent-harness` 读取观测面板，Agent 未配置或不可达时显示原因而不报错。

当前实现是 **确定性两师会诊 + 一个 Mastra Agent 补充，带主备模型回退、工具步数约束、观测与离线评测**；多 Agent 并行辩论、跨进程持久化指标、计费与额度系统尚未实现，文档不把它们写成已有能力。

---

## 5. 数据与安全

- **SQLite 表**：`user`、`session`、`account`、`verification`、`profiles`、`readings`、`reading_shares`、`reading_followups`、`claims`、`votes`、`saved_charts`、`library_shelves`、`chapter_annotations`、`articles`、`usage_events`、`safety_events`、`audit_logs`。
- **加密**：出生信息、完整会诊报告、个人盘面、云端书架、章节划线笔记（原文摘录、偏移、颜色与笔记）使用 AES-256-GCM 加密入库，密钥来自 `AUGUR_ENCRYPTION_KEY`（未配置时回退 `BETTER_AUTH_SECRET`，生产必须配置独立强密钥）。
- **访问控制**：`/api/readings/:id` 仅本人账号、当前访客设备 Cookie 或管理员可读；匿名记录用 `tj_vid` 安全 Cookie 关联。分享仅本人可创建/撤销，令牌存于 `reading_shares`（一报告一令牌），公开接口与页面不返回出生信息、个人投票与账号归属。
- **安全事件**：只记录等级、分类与身份哈希，不存问题原文。
- **私密页面缓存边界（v0.13.0）**：`/library/**` 公共古籍页使用 SWR 缓存，但 `/library/notes` 作为登录私密页在 `nuxt.config.ts` 中单独声明 `swr: false` 与 `cache-control: private, no-store`，避免 SSR payload 跨用户复用（`library-notes.test.ts` 有回归检查）。
- **管理员**：`AUGUR_ADMIN_EMAILS` 或 `npm run promote-admin -w @augur/db -- <email>`。`/admin` 支持用户搜索、分页、角色筛选与角色调整：运营仅可查看，管理员可调整普通用户与运营，只有站长可授予管理员；站长、环境变量管理员与本人账号受保护，调整会写入 `audit_logs`。
- **云端书架与章节划线笔记（v0.11.0 → v0.13.0）**：匿名书架只存本机 localStorage（`augur-library-shelf-v1`、归属 key `augur-library-shelf-owner-v1`）；登录后首次同步将本机匿名收藏与阅读进度和云端合并（收藏并集上限 24、进度按 `updatedAt` 取较新并保留最近 16 本）迁移上云，此后 350ms 防抖 `PUT /api/library/shelf` 上传整份书架；刷新/换设备以云端为准，失败保留本机并可重试，登出清理本机账号书架缓存。章节划线存 `chapter_annotations`（`bookId`/`chapterId` 明文、payload 加密），API：`GET /api/library/annotations` 支持 `?book&chapter`（本章）、`?book`（全书）与无参（跨书全部，按 `updatedAt desc, createdAt desc` 排序，上限 1000 条并返回 `total` / `truncated`，每条附 `chapterTitle`；单独传 `chapter` 缺 `book` 返回 400 `MISSING_PARAM`）、`POST /api/library/annotations`、`PATCH/DELETE /api/library/annotations/:id`，均需登录且按 `userId` 校验所有权；新建时服务端用与前端一致的段落规范文本校验 `canonical.slice(startOffset, endOffset) === quote`（不符 400 `INVALID_RANGE`），与已有划线重叠返回 409 `ANNOTATION_OVERLAP`，每章上限 100 条（`ANNOTATION_LIMIT`），笔记上限 1000 字、单条划线 2–500 字、颜色仅 `gold|jade|cinnabar`；匿名用户可选中正文但只看到登录提示。v0.13.0 新增 `/library/notes` 跨书笔记总览、搜索与筛选排序（同步 URL）、改色改笔记与删除，以及回原文 `?note=<id>` 即时定位并闪烁高亮。v0.14.0 搜索扩展到书名 / 作者 / 朝代，「继续读」回到最近落笔章节；Markdown 导出与摘录长图均在浏览器本地生成（不上传、不新增服务端接口），沿用 `/library/notes` 的 `private, no-store` 私密缓存边界。
- **数据可携带与账号注销（v0.10.0）**：`GET /api/account/export` 只导出当前登录账号名下数据（出生档案、问事报告与追问、应验记录、票选、已存盘面、云端书架与章节笔记；解密后的自有数据，不含 `visitorId` / `voterKey` / `matchEnc` 等内部列）；`POST /api/account/delete` 必须提交与 `ACCOUNT_DELETE_CONFIRM` 完全一致的确认口令「注销我的账号」，否则返回 400 `CONFIRM_REQUIRED`；删除在 SQLite 事务内完成，清理账号名下读数、分享、追问、应验、票选、盘面、云端书架、章节笔记、会话与登录凭据，并写 `account.delete` 审计日志（仅用户哈希、删除计数，不含邮箱与原始资料）；管理员 / 站长 / 环境管理员受保护返回 403 `ADMIN_ACCOUNT_PROTECTED`；当前设备未绑定账号的匿名记录不随账号删除；注销后旧会话、旧密码与旧分享链接立即失效。
- **文案边界**：不承诺“必应验”“100% 准确”，不提供医疗诊断、法律意见或投资建议；自伤 / 他伤相关内容直接阻断并给出求助渠道。

### 5.1 站点发现与 SEO

- 全站默认输出 canonical、`og:site_name`、`og:locale`、`og:type`、`og:url` 与 Twitter 卡片，规范域名取自 `NUXT_PUBLIC_SITE_URL`；
- `/robots.txt` 与 `/sitemap.xml` 由 Nitro 动态输出，sitemap 覆盖静态入口、已发布文章、十二部典籍与全部章节；
- 报告页、分享页、个人中心、应验簿、笔记总览、登录与后台设置 `noindex`；不存在的方法论文章、报告、书目、章节与知识词条均返回真实 404 状态；`robots.txt` 额外禁止抓取私有页 `/library/notes`。

---

## 6. 质量门禁

```bash
npm run typecheck        # core / shared / db / agent / web 类型检查
npm run check:boundaries # 边界、安全、中文页面与版本号门禁
npm run test             # core / web / agent 测试
npm run check:content    # 文章字数、结构、引用与禁用词门禁
npm run build            # 构建 web 与 agent
npm run check            # 以上全部串行执行，CI 必需检查；当前 356 条单测（core 221 / web 109 / agent 26）并与 docs/QUALITY-AUDIT.md 的巡检口径保持一致
```

CI 工作流为 `.github/workflows/ci.yml`，必需检查名为 `Type check & build`；`main` 分支通过 PR + CI 后 squash 合并。

---

## 7. 线上部署

- **源站**：腾讯云轻量应用服务器（广州七区，Ubuntu 24.04），Node.js 22、Nginx、Certbot；应用位于 `/opt/augur/app`，SQLite 位于 `/var/lib/augur/augur.sqlite`，环境变量位于 `/etc/augur/augur.env`；systemd 服务 `augur-web` 与 `augur-agent` 仅监听回环地址，Nginx 80 反代到 `127.0.0.1:3000`。
- **中转**：因 `augur.badhope.top` 未在腾讯云备案，域名解析到香港节点（野草云），由香港 Nginx 做 443 TLS 终结（Let's Encrypt 自动续期）后回源腾讯云；回源时改写 `Host` 并用 `X-Forwarded-Host` 传递原始域名。裸 IP 作为应急入口保留。
- **运维入口**：通过香港节点密钥 SSH 进入内网隧道，再以受限密钥登录腾讯云源站执行发布；只更新源站应用与重启 `augur-web` / `augur-agent`，不触碰香港应用文件与反代配置。发布后以 `https://augur.badhope.top/api/health` 与 Agent 内部 `/health` 版本回读验收。
- **直连限制**：不要把 `augur.badhope.top` 直接解析到腾讯云源站；未备案域名访问 80 端口会被 DNSPod 拦截（302 到 `dnspod.qcloud.com/static/webblock.html`），443 未监听。裸 IP `http://119.29.75.145` 可按 IP Host 直连作为应急入口。

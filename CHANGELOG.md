# 更新日志

本文件记录 Augur 的主要版本里程碑；README 只保留当前能力与运行方式，不再堆叠历史流水账。

当前正式版本：**v3.0.0**（2027-01-01）

---

## v3.0.0 · 收官发布：品牌化四语 README、实拍预览与动态演示（2027-01-01）

- **收官版本**：root、`apps/web`、`apps/agent`、`packages/core`、`packages/db`、`packages/shared` 六个包以及 `package-lock.json` 内 workspace 条目统一升到 **3.0.0**；`AUGUR_VERSION` 同步为 `3.0.0`，root description 更新为「Augur 观兆问事：先算事实，再谈选择 —— 确定性排盘、两师独立会诊、古籍原文可核与 AI 流式会诊的传统文化研究平台」。本版不新增功能，集中完成对外门面、素材与文档的收官。
- **四语品牌门面**：重做 1200×320 深色星盘日食主视觉 banner，并新增 `banner.svg`（中）、`banner-en.svg`、`banner-ja.svg`、`banner-ko.svg` 四个语言版本，统一标注 `v3.0.0 · augur.badhope.top`；同时用 v3.0.0 暗色首页实拍更新 `apps/web/public/images/og-cover.jpg`（1200×630）。
- **四语 README**：重写根 `README.md`，删除旧版版本流水账、过时的「433 tests」「排盘四页签」等口径；新增 `README.en.md`、`README.ja.md`、`README.ko.md`，四语顶部互通语言切换，统一结构为品牌 banner、在线入口、动态演示、核心能力、真实截图、快速开始、架构、质量与文档索引。
- **真实截图与动态演示**：以 v3.0.0 本地生产构建实拍首页亮/暗、奇门九宫、大六壬四课三传、知识图谱、典籍检索、报告页与 390px 移动端共 9 张截图，替换旧 README 的 7 张旧图；AI 会诊截图采用线上 `augur.badhope.top` 匿名报告真实模型完成实拍（`agnes-3.0-flash-AG`，6.1s，无 fallback）。新增 12.4 秒、800×500、10fps 的录屏 GIF `docs/assets/demo/augur-demo.gif`（约 3.7MB），依次展示首页 3D 观星台、六张能力卡与导航、奇门九宫、大六壬四课三传、知识图谱。
- **清理旧内容**：删除 4 份已完成的阶段计划 `docs/UNFINISHED-PLAN-v2.{2,3,4,5}.0.md`、旧 README 截图 7 张与旧版 banner 文案；清理不再使用的本地旧分支；文档版本标记、审计记录与当前 3.0.0 对齐。
- **回归**：`npm run check` 通过 **463 tests（core 234 / web 169 / agent 60）** + typecheck + 边界/内容门禁 + build；本地与线上发布验收见 `docs/QUALITY-AUDIT.md` 第 35 节。
- **发布与线上验收**：PR #196 CI `Type check & build` 通过并 squash 合入 `34e7f5e`；GitHub/Gitee/GitCode `main` 三端同步，tag `v3.0.0` 三端同步，GitHub Release 已发布。腾讯云 GZ `/opt/augur/app` 部署 `34e7f5e` 并重启 `augur-web`/`augur-agent`（均 active）；Web `/api/health`=3.0.0、Agent `/health`=3.0.0；线上 `smoke` 11/11；线上 Playwright 桌面/移动巡检 0 console/page error，新建匿名报告真实模型 `agnes-3.0-flash-AG` 6.1 秒完成 AI 会诊（详见 `docs/QUALITY-AUDIT.md` 第 35 节）。

## v2.5.3 · 滚动与动效收口：换页即时归位、短时回顶与主题适配（2026-12-31）

- **换页不再缓慢上滑**：移除 `main.css` 与 `report.css` 的全局 `html { scroll-behavior: smooth }`。此前 Nuxt 路由切换调用 `window.scrollTo({top:0})` 会继承 CSS 平滑滚动，实测从首页底部跳 `/about` 先停在 ~4283 再滑 1–2 秒才到顶；现新页 1–2 帧内直接归零。跨页锚点 `/about#boundary` 同步改为即时定位。
- **统一滚动工具 `utils/motion.ts`**：`smoothScrollToY(targetY, 460)` 使用 requestAnimationFrame + easeOutCubic，减少动态偏好或距离 <1px 时 `instant` 直达；监听 `wheel`/`touchstart`（passive once）用户一滚动就让出控制；重复调用会取消上一段动画。`clampScrollTarget` 钳制可滚动区间。回到顶部由原生 smooth（实测约 2.75 秒）缩短为 460ms；报告页三处追问/标题/最新跳转、排盘载入存盘后回顶、问事安全阻断回顶统一接入；图谱移动端 `scrollIntoView` 尊重减少动态偏好。
- **主题适配**：浅色「宣纸青岚」首屏恢复入场动效（`hero-copy-rise` 与 `stat-strip` 不再只限暗色）；`[data-tilt].is-tilting` 浅色悬停改为宣纸轻阴影 + 金线柔光，暗色保留玄穹深阴影；减少动态规则同步去掉暗色前缀。
- **触屏与导航**：`cosmic-effects` 在触屏/减少动态下不再给卡片挂 `data-tilt`，避免整页常驻 `will-change: transform` 合成层；桌面导航 `.nav-group::after` 增加 14px 透明桥接区覆盖触发器与下拉面板的 12px 间距，慢速下滑时菜单不提前收起。
- **回归**：新增 `apps/web/tests/motion.test.ts`（2 例）与结构断言（1 例）；`npm run check` 通过 **463 tests（core 234 / web 169 / agent 60）** + typecheck + 边界/内容门禁 + build；本地与线上 Playwright 复测见 `docs/QUALITY-AUDIT.md` 第 34 节。

## v2.5.2 · 全量代码扫描：缺陷修复与手写实现替换（2026-12-31）

- **日期与时间校验**：`BirthSchema`、`ChartBaziSchema`、`ProfileSaveSchema` 改用 Zod 内置 `z.iso.date()` / `z.iso.time({ precision: -1 })`，拒绝 `2023-02-29`、`2024-04-31`、`2024-13-01`、`24:00`、`08:60` 等非法值并把年份限定在 1900–2100；新增共享 `CalendarDateSchema` / `ClockTimeSchema`，Agent 工作流复用同一套，不再各自维护宽泛字符串 schema。真太阳时计算也补上真实公历日校验，非法日期返回 `null`，不会被 `Date` 顺延成下个月。
- **检索高亮不再破坏 HTML 实体**：`highlightSearchSnippet` 改为在原始片段上定位命中区间，再对普通片段与命中词分别 `escape-html` 后包 `<mark>`；关键词 `amp`、`quot`、`lt` 不再命中转义实体内部，修复典籍检索与命令面板摘录显示异常。
- **并发写入原子化**：投票、云端书架、AI 会诊记录、反馈复盘改用 Drizzle `onConflictDoUpdate`；报告分享令牌用 `onConflictDoNothing` 后按 `reading_id` 取回唯一记录；AI 会诊快照替换与清空、追问上限复查、盘面 50 张上限、章节划线重叠/100 条上限检查全部包进事务。AI 会诊记录与公开快照上限改为按 UTF-8 字节计算，避免中文内容与字节限制口径不一致。
- **北京时间统一**：新增 `beijingDateKey()`；盲测选对默认日期、离线会诊应验截止日、首页今日气象、八字大运/流年当前年份与账号导出文件名统一按 `Asia/Shanghai` 换日，不再在 00:00–08:00 之间受 UTC 或服务器时区影响。`formatDateTime` 复用缓存的 formatter 并使用 `hourCycle: 'h23'`。
- **数据与统计一致性**：Drizzle `schema` 对象补全漏掉的 `aiConsults`、`libraryShelves`、`chapterAnnotations`；已存盘面列表上限由 30 修正为 50，与保存上限共用 `SAVED_CHART_LIMIT`；管理后台 AI 复盘队列的 `pending/reviewed` 统计覆盖扫描到的全部差评消息，不再被返回条数 `limit` 截断；应验簿回填权限改用统一的 `isAdminRole`（admin / owner / operator）。
- **用生态库替换手写逻辑**：AI 会诊 Markdown 标题大纲改用 `marked` 词法分析（缩进代码块、`~~~` 围栏不再误提取标题，支持行内加粗与链接文字）；附件二进制控制字符检测改为字符码判断；滑动窗口限流桶达到 `maxKeys` 时按插入顺序硬淘汰最老活跃桶，保证内存有硬上限。
- **静态检查**：`oxlint --deny correctness` 清零（299 个文件 0 warning / 0 error），清理未使用导入与变量、多余正则转义，补齐脚本正则转义写法。
- **回归**：`npm run check` 通过 **460 tests（core 234 / web 166 / agent 60）** + typecheck + 边界/内容门禁 + build；本地生产构建 Playwright 回归 17 路由桌面 + 390px 全部通过（详见 `docs/QUALITY-AUDIT.md` 第 33 节）。

## v2.5.1 · 字体子集与跳转链接收口（2026-12-31）

- **字体请求修复**：`@fontsource/lxgw-wenkai/400.css` 一次声明拉丁、西里尔、希腊、韩文、中文扩展五个子集，且每个子集的 `unicode-range` 都含空格 `U+20`，浏览器在中文页面会连带下载韩文子集（约 258KB）。改为只引入 `latin-400.css` 与 `extra-400.css`，构建产物只保留 latin 与 extra 两个 woff2，去掉不会用到的西里尔、希腊、韩文子集。
- **跳到主要内容即时显现**：移除 `.skip-link` 的 `top` 过渡动画，键盘聚焦后立刻完整可见，不再受首页 3D 重渲染掉帧影响。
- **回归**：`npm run check` 通过 **454 tests** + typecheck + 边界/内容门禁 + build；本地与线上 Playwright 18 路由桌面+390px 全部通过，本地移动端首页连续 4 次无字体请求失败；线上字体资源 curl 20 并发 20/20 返回 200（巡检浏览器出口代理仍偶发 `ERR_TOO_MANY_RETRIES`，页面有系统字体回退，不影响渲染）。

## v2.5.0 · 语义与可访问性强化：单 main、跳转主内容与页签面板关联（2026-12-31）

- **HTML 语义**：典籍章节页 `chapter-main` 与知识词条详情页 `kb-detail-main` 原为嵌套在布局 `<main>` 内的第二个 `<main>`，改为 `<article>`，全站页面只保留一个主区域；代码类名与样式不变。
- **跳到主要内容**：默认布局新增 `.skip-link`（仅键盘聚焦时显现）并通过 `#main-content` 指向主区域，主区域 `tabindex="-1"`，键盘用户可跳过顶部导航。
- **页签面板语义**：`SectionTabs` 增加 `idPrefix`、页签 `id` / `aria-controls`；典籍阅览室与六师榜面板补 `id`、`role="tabpanel"`、`aria-labelledby`；排盘页七个页签补 `aria-controls`，结果区补 `role="tabpanel"`、`:aria-labelledby` 与 `aria-live="polite"`；典籍检索表单补 `role="search"` 与 `aria-label`。
- **图谱画布**：G6 生成的 4 个 `<canvas>` 原本带 `tabindex="1"` 抢占 Tab 顺序，渲染后统一降为 `tabindex="-1"` 并 `aria-hidden="true"`；容器补 `role="img"` 与可读说明。
- **主题按钮语义**：移除站点头部与移动抽屉主题按钮上与「切换到暗色/亮色」动作标签冲突的 `aria-pressed`；`<meta name="color-scheme">` 改为 `light dark`。
- **回归**：`structure.test.ts` 7 → 9 例；`npm run check` 通过 **454 tests（core 233 / web 161 / agent 60）** + typecheck + 边界/内容门禁 + build（本地与线上验收见 QUALITY-AUDIT 第 31 节）。

## v2.4.0 · 体验收口：水合修复、首页口径与键盘可访问性（2026-12-31）

- **修复首页水合不一致**：根因是 `vue-sonner` 的 `<Toaster>` 在 SSR 阶段被渲染成带 `position/theme/...` 属性的空 `<div>`，客户端却挂载真实 toaster，Nuxt 报 `Hydration completed but contains mismatches`。`apps/web/app/app.vue` 将 `<Toaster>` 包入 `<ClientOnly>`，SSR 不再输出错位节点，本地生产构建 0 console warning / error。
- **首页统计条更正**：首页 `stat-strip` 仍写「3 套确定性排盘内核」，改为「6 套确定性排盘内核」，与六系统全量一致。
- **键盘可访问性**：`SectionTabs`（典籍书目 / 全文检索、六师榜页签）与 `/chart` 七页签补齐 WAI-ARIA tablist 键盘漫游：左右/上下方向键循环、Home/End 到首尾，仅当前页签 `tabindex=0`，切换后焦点跟随；典籍检索结果区加 `aria-live="polite"`。
- **文案与注释清理**：`ChannelBar.vue` 中过期注释「三套页签」改为「六套体系与合盘页签」，并在结构测试中防止旧口径回流。
- **回归测试**：`structure.test.ts` 5 → 7 例（新增 Toaster 客户端挂载 / 首页六套 / 键盘页签与 `aria-live` 断言）；`npm run check` 通过 **452 tests（core 233 / web 159 / agent 60）** + typecheck + 边界/内容门禁 + build。
- **验收**：本地生产构建与线上 Playwright 复核 14 个公开路由 0 console/page error、0 横向溢出；`/` 水合告警消失、统计条显示 6 套；键盘方向键可切换典籍检索页签、六师榜页签与排盘七页签；典籍检索「体用」命中 19 处覆盖 7 部书、摇签流程正常；390px 移动端无溢出；线上 `smoke` 11/11（详见 QUALITY-AUDIT 第 30 节）。

## v2.3.0 · 代码体检、六系统补齐与样式模块化（2026-12-31）

- **首页六副镜片补齐**：v2.2.0 首页文案已写「六套语言」，但 `systems` 仍只有八字/紫微/梅花三张卡；现补齐奇门遁甲、大六壬、相法观察三张体系卡，新增 `SystemArt.vue` 为六个体系各绘一幅主题感知 SVG 小景（奇门九宫、六壬四课三传、相法七类观察点），桌面两行三列、移动端横向滑动；首页步骤与 OG 描述同步六系统口径。
- **关于页对齐六系统**：默认引擎由四项改为六项（八字/紫微/梅花/奇门/六壬/相法文字观察），问事步骤、能力清单、AI 会诊说明更新为六师选对与文字观察边界；`steps-grid-six` 桌面三列、平板两列、手机单列。
- **版本单一真源**：`@augur/shared` 新增 `AUGUR_VERSION`；Web `/api/health`、Agent `/health` 与 `/api/harness/metrics`（原硬编码 2.0.1）、页脚、关于页统一读取；根包与五个 workspace 版本同步 2.3.0；边界门禁改查共享常量与禁止版本字面量。
- **旧代码清理**：移除 Web 旧代理 `POST /api/consult`、`POST /api/consult/stream` 与 Agent 旧 NDJSON 路由 `POST /api/consult/stream`（内部 `createConsultStream` 管线保留供 UIMessage Stream 适配层使用）；边界门禁禁止旧端点回流；清理 `main.css` 中旧版会诊结果块 `.agent-result*` / `.agent-point*` / `.agent-sources*` / `.ai-thinking-note` / `.ai-tool-list` 共 41 条死规则。
- **样式模块化**：`main.css` 从 9,812 行拆为 `main.css`（基础/首页/问事/排盘/文章/应验簿/响应式与打印）、`report.css`（报告事实卡/后台用户/应验簿/个人中心）、`knowledge.css`（知识库/典籍阅览/Agent 观测）、`reader.css`（报告与章节目录）、`ai-consult-v2.css`（AI 会诊 v2/双模型对照/长期背景）五个模块，保持原加载顺序不变，降低单文件维护成本。
- **结构回归测试**：新增 `apps/web/tests/structure.test.ts` 5 例（版本单一真源与六包一致、首页六系统与六插图、关于页六系统、旧会诊端点移除、CSS 拆分与死样式清除）；Agent `app.test.ts` 更新版本断言并验证旧 `/api/consult/stream` 返回 404。
- **验收**：`npm run check` 通过 **450 tests（core 233 / web 157 / agent 60）** + typecheck + 边界/内容门禁 + build；本地生产构建 Playwright 验证首页 6 卡/6 SVG/无横向溢出、关于页 6 默认引擎与 v2.3.0、11 个公开路由无溢出、旧端点 404；线上部署后 `/api/health`、Agent `/health` 与 `/api/harness/metrics` 均为 2.3.0，`npm run smoke` **11/11**，线上 Playwright 0 console/page error 并实拍六卡亮/暗、关于六引擎与移动端截图（详见 QUALITY-AUDIT 第 29 节）。

## v2.2.0 · 六师全量：奇门遁甲、大六壬、相法观察启用与遗留清零（2026-12-31）

- **三位规划中大师全部启用**：`qimen`（奇门遁甲，`qimen-dunjia@3.1.0`，MIT）、`liuren`（大六壬，`liuren-ts-lib@3.1.0`，Apache-2.0）改为真实确定性内核，`xiangfa`（相法与现代观察）为自写文字自述信号内核；六师 `status` 全部 `active`，`MasterKernel` 与 `ChartFact.kind` 扩为六类，不再保留 planned 占位。
- **算法与口径**：新增 `beijingTime.ts` 用 Asia/Shanghai 墙钟归一（跨服务器时区稳定），奇门按小时拆补定局、九宫按洛书次序、输出四柱/阴阳遁/局/节气/元/旬首/值符值使/空亡驿马/九宫门星神；大六壬输出四柱/月将/占时/旬首/空亡/驿马天马丁马/天地盘十二天将/四课/三传/课体；相法只读文字自述，抽时间限定/现实约束/资源/动作/关系/信息缺口/压力词七类信号，**不接图像、不做人脸识别、不判外貌健康**。算法校验例：奇门 `2024-01-15 10:00` → 小寒·中元·阳遁八局；六壬同一时刻 → 癸卯乙丑戊寅丁巳、月将丑、三传戌午寅、课体重审·炎上。
- **六师联动**：`packages/core/src/arena/pairing.ts` 提供 `pickMasterPair`（有生辰 15 对、无生辰在梅花/奇门/六壬/相法内 6 对），Web 报告与 Agent 工作流共用；`chartsForRequest` 始终排梅花/奇门/六壬/相法，有生辰再排八字/紫微；新增 `readQimen` / `readLiuren` / `readXiangfa` 读象与三句可在站内古籍逐字回查的引文；本地回答与 AI 会诊字段标签、字段上限、提示词与工具全部接入。
- **排盘工作台与报告**：`/chart` 新增奇门/大六壬/相法三页签（`?tab=qimen|liuren|xiangfa`、按指定时刻起局/排盘、相法文字输入），新增 `POST /api/charts/qimen|liuren|xiangfa`，已保存盘面 `kind` 扩六类并支持保存/载入；报告 `ReportFacts`、长图海报标签、六师视觉样式与移动端（390px）适配同步更新，奇门九宫盘标出值符宫/值使宫，六壬四课三传 + 天地盘可横滚。
- **知识库、图谱与全站文案**：新增词条「观行不观相」（共 14 条），图谱接入六师并更新 `three-systems-boundaries` 文章与阅读指南口径；`/api/graph` 现为 **39 节点 / 94 条关系**（14 词条 / 12 古籍 / 6 师 / 7 文章）；首页、问事、图谱、榜单、关于、导航、管理台与页脚统一「六师 / 六种门派」。
- **Agent**：新增 `calculate-qimen` / `calculate-liuren` / `calculate-xiangfa` 三个只读工具（共 7 个），UIMessage Stream 工具名归一、Prompt 与模型流式上下文选对/典籍均按六师选对。
- **遗留修复**：`useDialogFocusTrap` 处理父级 `v-if` 直接卸载与打开后立即关闭，关闭或卸载后等 DOM 补丁完成再向仍在文档内的触发元素归还焦点。
- **验收**：`npm run check` 通过 **446 tests（core 233 / web 152 / agent 61）** + typecheck + 边界/内容门禁 + build；本地生产构建 Playwright 实测奇门九宫/六壬四课三传/相法七卡/六师榜/图谱深链/报告事实卡/移动端无横向溢出，截图 `local-v220-*.png`（验收目录，不入库）。
- **线上验收**：部署后 `/api/health`=2.2.0，`npm run smoke` 11/11；线上 Playwright 真实验收通过（奇门/六壬/相法排盘、六师榜、图谱深链与 39/94、真实问事报告事实卡、390px 无横向溢出、0 console/page error），截图 `online-v220-*.png`（验收目录，不入库）。

## v2.1.1 · AI 会诊字号可读性统一（2026-12-30）

- 用户反馈「字又这么小」：AI 会诊区辅助文字整体上调——追问提示 12.5→14px、背景/附件按钮 12→13px、模型下拉 12→13px、证据清单/两师摘要 12.5→14px、证据预算标题 12.5→13.5px/图例 11.5→12.5px、证据「引用」按钮 11.5→12.5px；对照弹窗正文 13→15px、模型选择 12.5→14px、标题 20→22px、元信息/状态 11→12.5px、复制按钮 11.5→13px；长期背景速记条目 12.5→14px、输入框 12.5→14px、辅助提示 11.5→13px。仅字号/可点击面积调整，不改变数据结构与接口。
- `npm run check` 通过 **433 tests（core 221 / web 151 / agent 61）** + 边界/内容门禁 + build；版本统一 `2.1.1`。

## v2.1.0 · 跨项目吸收第二轮：模型实测表现、双模型对照、草稿保护与长期背景速记（2026-12-30）

> 回答「学完没有？其他项目」：12 个参考仓主干已全部覆盖或明确划界；对自有项目做第二轮审计并吸收 4 项（见 `docs/AI-CONSULT-MASTER-PLAN.md` 第 7 节）。本轮未引入新重型依赖。

- **K1 模型实测表现（吸收自 Astra 模型广场的「用真实流量说话」）**：`apps/agent/src/metrics.ts` 新增 `getModelRuntimeSummary()`；`/health` 与 `/api/harness/metrics` 的 `modelHealth[]` 附 `stats: { attempts, successes, failures, avgDurationMs, successRate }`；Web `/api/consult/models` 校验透传；报告页模型下拉显示「实测均 Xs · 成功率 Y%」（冷却中优先显示「冷却中 · 可选强制重试」，无样本不虚报）；管理后台模型健康标签追加均耗时/成功率。
- **K2 双模型对照会诊（吸收自自有项目 Badseed `Compare.tsx` 的并排对比，按 Augur 会诊接口重写）**：新增 `apps/web/app/utils/aiConsultCompare.ts`（SSE `data:` 行解析、`text-delta`/`data-consult-reset`/`data-consult-error`/`data-consult-done`/工具事件归并、按侧别唯一 `messageId` 的请求体、H3/JSON 错误解析）与 `apps/web/app/components/ai/AiConsultCompareDialog.vue`；有 ≥2 候选模型时 AI 头部显示「模型对照」按钮，弹窗选择模型 A/B 并发流式请求 `/api/consult/ui`，并排渲染 Markdown，显示实际模型、耗时、字数、通道、Prompt、工具次数，可复制/停止、单侧错误隔离、移动端单列；**对照结果不覆盖当前会诊、不写 `ai_consults`、不进入公开快照**；使用 `useDialogFocusTrap` 与 Esc 关闭。
- **K3 草稿持久化与离开保护（吸收自 Badseed `offlineCache.ts` / `useLeaveGuard.ts`）**：`consultDraftStorageKey(readingId)`；追问输入草稿实时写入 sessionStorage（按报告隔离），刷新自动恢复，发送/清空后移除；流式生成期间 `beforeunload` 与路由离开二次确认，避免误关页面丢轮次。
- **K4 长期背景速记（吸收自 Badseed `Memory.tsx` 与 StudyFlow 长期记忆思路）**：`sanitizeConsultContextNotes` / `buildConsultContextNotesText`（最多 8 条、每条 ≤500 字、去重、启用开关、总长 1600 字截断）；追问区「背景」按钮展开本机管理面板（仅存浏览器 localStorage，可勾选启用/删除，提示勿写敏感隐私）；启用条目拼入每次会诊 `context` 并展示在证据面板/导出中，**不写服务端、不进入公开快照**。
- **测试/验收**：`npm run check` 通过 **433 tests（core 221 / web 151 / agent 61）** + typecheck + 边界/内容门禁 + build；新增 agent `getModelRuntimeSummary` 测试 1 例，web `consult-v2.test.ts` 新增 K1 标签、K2 SSE/请求/错误解析 3 例、K3 草稿键 1 例、K4 洗清/拼接 2 例；本地生产构建 Playwright 验收 **22/22 通过**（背景速记保存/进入请求 context 与证据面板、草稿 sessionStorage 写入/刷新恢复/清空移除、mock 双模型并发流式并排、实际模型/耗时/Prompt/工具展示、请求模型与 messageId 唯一、复制、单侧错误隔离、不改变当前会诊、Esc 关闭、390px 单列无溢出、0 console/page error；截图 `local-v210-context-notes.png`、`local-v210-compare.png`、`local-v210-compare-mobile.png`，不入库）。
- **未吸收与边界**：Badseed 实时语音通话/工作区产物/自定义助手角色/多会话管理、StudyFlow 教师 AI 动作写操作、Astra 价格/计费/渠道探活、参考仓工具审批/生成式 UI/多 Agent 网络路由均属当前产品边界外，已记录在计划书第 7 节，不是遗漏。
- **线上真实模型验收（v2.1.0 部署后补记）**：`npm run smoke` 11/11；线上 Playwright 验收 14/14 通过：真实问事自动回退备用模型后 `/api/consult/models` 返回实测统计（agnes 25.0s 失败冷却 / glm 12.8s 成功 100%），模型下拉显示冷却与实测标签；长期背景速记进入线上真实追问 `context` 与证据面板；草稿刷新恢复；双模型对照真实并发完成（agnes 13.5s/1074 字 vs glm 20.4s/758 字，Prompt v1，不改变当前会诊），0 console/page error；截图 `online-v210-ai-header.png`、`online-v210-context-notes.png`、`online-v210-compare.png`（验收目录，不入库）。

## v2.0.1 · 线上真实模型验收补记与证据面板/移动端视觉补丁（2026-12-30）

- **视觉补丁（截图验收发现）**：`AiEvidencePanel` 证据条目的「引用」按钮原来被 grid 拉伸为整行细长条 → 改为 `justify-self:start; width:fit-content` 的小胶囊（实测 47×23px）；两师摘要由纯文本 `## 盘/断/据` 原样输出 → 改用 `renderArticleMarkdownCached` 渲染为结构化 Markdown（标题/列表正常）；移动端 AI 头部操作区改为两列网格（查找/复制全文、导出记录/分享快照各一行，「重新会诊」整行通栏），390px 无横向溢出。
- **验收脚本修复**：`scripts/ai-consult-eval.mjs` 每个用例携带唯一 `messageId: eval-<id>`、G17/G18 使用独立消息 id，避免跨用例误触 409 幂等窗口；安全阻断校验同时兼容 Agent 顶层 `code` 与 Web 包装的 `error.code`；`scripts/e2e-ai-consult.mjs` 的 console 错误附带来源 URL 便于定位。
- **线上真实模型验收（v2.0.1 部署后补记）**：`/api/health` 与 Agent `/health` 均为 2.0.1，`npm run smoke` 11/11；`scripts/e2e-ai-consult.mjs --online --base https://augur.badhope.top` **15/15 通过**（真实模型 `agnes-3.0-flash-AG`，含 6 节长回答大纲、改写分支、TXT 附件、HTML 导出、只读快照匿名读/撤销 404、双标签同步、8 秒撤销、390px 无溢出、0 console/page error）；`scripts/ai-consult-eval.mjs --online --base https://augur.badhope.top --delay 1800` **20/20 通过**（15 次普通/多轮/引用/超长上下文 4.4–10.5s，安全阻断 G20 422 `SAFETY_BLOCK` 281ms）；官方 Mastra 通道线上实测 `POST /api/consult/ui?protocol=mastra` 返回 200、响应头 `x-augur-consult-protocol: mastra`，含 `data-consult-status/meta/evidence` 前置、`text-delta/text-end`、`data-consult-done`（`mode: mastra`、`model: openai/agnes-3.0-flash-AG`、`durationMs: 5267`、`fallbackUsed: false`）；线上截图 `online-v200-*.png`（AI 区/大纲/证据/查找/改写/移动端）在验收目录，不入库。
- **测试/门禁**：`npm run check` 通过 **425 tests（core 221 / web 144 / agent 60）** + typecheck + 边界/内容门禁 + build；版本统一 `2.0.1`。

## v2.0.0 · AI 会诊总计划 31 项全部完成：协议可靠性、会话增强、导出管理、观测评测与 v2 收口（2026-12-30）

> 本版本把 `docs/AI-CONSULT-MASTER-PLAN.md` 第 4 节 31 项计划从 2/31 推进到 31/31（剩余 0）。逐项落地对照见计划书 4.1 节，安全/依赖评估见 `docs/AI-CONSULT-AUDIT.md` 第 7 节。

- **Agent 协议与可靠性（M1）**
  - **M1-01 官方 Mastra 直连 PoC**：新增 `apps/agent/src/mastra-channel.ts`，使用 `@mastra/ai-sdk@1.12.4` 的 `handleChatStream({version:'v7', sendStart:true, sendFinish:true, sendReasoning:false})` 建一条可切换通道（`AUGUR_CONSULT_PROTOCOL=mastra` 或 `?protocol=mastra`），把既有 `data-consult-status/meta/evidence` 前置 chunks 与官方 text/tool chunks 合并透传并记录 metrics；失败或无模型自动回退默认适配层，响应头 `x-augur-consult-protocol` 标明实际通道；默认仍为 adapter（完整主备回退/隐藏推理/本地降级/证据预算在外层，原因记录在 QUALITY-AUDIT）。
  - **M1-02 幂等与软限流**：`server/utils/consult-guard.ts` 实现滑动窗口限流（默认 6 次/10s，`AUGUR_CONSULT_RATE_LIMIT`/`AUGUR_CONSULT_RATE_WINDOW_MS` 可调）与幂等守卫（活跃请求 + 2.5s 最近窗口，`Idempotency-Key` 头优先、否则 `messageId+trigger`）；Web 代理返回 429 `RATE_LIMITED`（带 Retry-After）与 409 `DUPLICATE_REQUEST`，前端中文提示。
  - **M1-03 断线恢复**：报告页在模型错误/中断时保留当前轮草稿与旧回答，有草稿时 3 秒自动重试一次，也可手动「恢复本轮」按原问题重新请求并合并；刷新由服务端加密记录/本机缓存恢复；不引入服务端 resumable stream（评估：需额外持久流存储与 Mastra 侧深度改造，客户端恢复已覆盖单轮断线，限制写入 AUDIT）。
  - **M1-04 上下文预算强制压缩**：新增 `context-budget.ts` `compressConsultHistory`（>8 条或 >9000 字时保留最近 3 条，更早消息压成 ≤1200 字确定性要点）；`meta/evidence/budget` 增加压缩前后计数与 `historyCompressed/truncated`，证据面板显示「历史已压缩/证据已截断」与附件预算。
  - **M1-05 模型健康冷却**：新增 `model-health.ts`，失败模型冷却默认 60s（`AUGUR_AGENT_MODEL_COOLDOWN_MS` 5s–600s）；`/health`、`/api/harness/metrics`、`/api/consult/models` 返回 `modelHealth/modelStates/protocol`；冷却模型排后并在下拉标注「冷却中」，用户显式偏好强制重试该模型（`forcedModel`），全部冷却保留原序；meta 记录 `coolingSkipped`。
  - **M1-07 失败回滚旧回答**：`regenerateAiAnswer` 归档旧 messages/feedback/branches，遇到错误 part 或异常时恢复旧消息并提示「已恢复上一版回答」；8 秒内还可通过撤销条恢复重新会诊前的对话与版本。
- **会话交互与内容（M2）**
  - **M2-01 会话内查找**：头部「查找」按钮 / 会话内 Ctrl/⌘+F 打开搜索栏，CSS Highlight API 高亮全部命中，显示 `N/M` 计数，Enter/Shift+Enter 上下跳转，Esc 关闭；纯函数 `normalizeConsultSearchQuery`/`countConsultMatches`/`findConsultSearchTurnIndexes`。
  - **M2-02 长回答大纲**：`extractMarkdownHeadings` 提取 h2/h3（忽略代码块），满足 ≥600 字或 ≥2 标题时显示可折叠大纲，点击平滑跳转对应标题；移动端同样可用。
  - **M2-03 快捷改写**：四个预设「更简洁 / 更展开 / 列成行动清单 / 只留验证点」通过受控改写指令重新生成并进入分支，不覆盖旧版；`rewriteMode/rewriteSource` 进入请求、prompt、meta/evidence/done、导出与快照元信息；本地 fallback 也按改写模式输出。
  - **M2-04 引用能力增强**：`AiQuoteSelection` 目标扩展到当前/历史回答、证据面板、工具复核卡；`appendConsultQuote`/`parseConsultQuotesWithSource` 支持 `> 【来源：…】` 首行与多条引用合并（共用 1000 字上限）；证据面板事实/古籍每条带「引用」按钮，历史追问引用气泡标注来源。
  - **M2-05 背景资料附件**：追问区支持 `.txt/.md` 附件（≤20KB、最多 2 个、总 ≤20KB、拒绝二进制控制符与空文件，中文报错）；附件纯文本进入 context 与 budget/evidence（仅记录文件名与字数，不进入公开快照），证据面板显示附件清单。
  - **M2-06 摘要与主题标签**：`buildConsultSummary` 确定性生成 ≤18 字标题与 2–4 个主题标签，显示在 AI 会诊头部与只读快照 summary。
  - **M2-07 多标签页同步**：`BroadcastChannel('augur-ai-consult:<readingId>')` 广播 messages/feedback/branches；接收方 450ms 防回环标记跳过持久化，避免旧标签页防抖写覆盖新状态；不支持时静默降级。
  - **M2-08 移动端快捷条与长按引用**：390px 下报告页底部出现 AI 快捷条（语音/附件/引用提示/查找/发送），引用选区兼容移动选择菜单；横向溢出检查通过。
- **导出、账号与会诊管理（M3）**
  - **M3-02 可打印 HTML 与全版本导出**：导出弹窗新增「下载 HTML」（marked 安全渲染 + 内联打印 CSS，无 `<script>`）与「导出全部历史版本」（Markdown 追加「其他历史版本」分节，JSON 带 `branches` 与 `includeAllVersions`）。
  - **M3-03 `/me` AI 会诊记录管理**：新增 `DELETE /api/readings/:id/ai-consult`（同时清理 `ai_consults`/`ai_consult_shares`/`ai_feedback_reviews` 并返回撤销快照数）；报告列表返回 `aiConsult` 摘要（轮数/分支/反馈/更新时间/占用字节），`/me` 显示摘要并提供二次确认「清空 AI 会诊」。
  - **M3-04 清空/重新会诊撤销**：点「重新会诊」前暂存当前 messages/feedback/branches，显示 8 秒撤销条；撤销后恢复旧对话并重新保存，超时后不可撤销。
- **观测、评测、性能、无障碍与安全（M4）**
  - **M4-01 后台观测**：agent metrics 新增 `promptVersions` 聚合（按版本 runs/success/degraded/平均耗时），`/health` 增 `protocol/modelHealth/promptVersions`；新增 `ai-consult-admin.ts` 与 `GET /api/admin/ai-consult`（仅管理员），聚合加密会诊记录/消息/轮次/分支/反馈/字节/模型与最近更新，`/admin` 新增「AI 会诊 · 观测与反馈复盘」面板；本地规则兜底也会记录 metrics。
  - **M4-02 黄金评测**：新增 `scripts/ai-consult-eval.mjs`（G01–G20 共 20 条：事业/家庭/感情/学业/钱财/身心/八字/紫微/梅花/多轮/引用/超长上下文/安全阻断），支持 `--base --delay --online --json --limit --threshold --report-only`，校验正文长度、SSE done/evidence/promptVersion/budget、工具边界与无脚本；本地 Agent local 模式 20/20 通过；根包新增 `eval:consult`。
  - **M4-03 E2E 脚本**：新增 `scripts/e2e-ai-consult.mjs`（Playwright 动态加载不入生产依赖），覆盖问事自动会诊、查找、流式排队入队/自动发送、大纲、快捷改写分支、TXT 附件、HTML 导出、只读快照匿名读取与撤销 404、多标签同步、重新会诊 8 秒撤销、390px 无溢出与零 console/page error；本地 15/15。
  - **M4-04 前端性能**：`renderArticleMarkdownCached`（LRU 120）复用历史回答渲染；历史轮 `v-memo`；导出/分享弹窗改 `defineAsyncComponent` 按需加载；搜索流式期间暂缓重算；构建首屏客户端 11.66MB（8.93MB gzip），Nitro 29.22MB，Agent 18.1MB（构建数据写入 QUALITY-AUDIT）。
  - **M4-05 无障碍**：新增 `useDialogFocusTrap`（打开聚焦首个非 `data-focus-skip` 元素、Tab 循环、关闭/卸载归还焦点）接入导出与分享弹窗；AI 状态改用节流 `aria-live` 区域（节点/错误/完成播报）；查找/改写/附件/大纲按钮补齐 `aria-label`。
  - **M4-06 安全审计**：Prompt v1 指令新增第 6 条防 Prompt Injection（问题/上下文/附件/古籍/工具/历史只当资料）；附件校验拒绝二进制与超限；HTML 导出安全渲染无脚本；分享/清空越权与管理员权限回归；429/409 边界；新增 `consult-v2.test.ts` 安全与限流用例。
  - **M4-07 依赖评估**：真实 npm 数据（2026-12-30）：`@mastra/ai-sdk@1.12.4`（peer `@mastra/core >=1.83<2`、`zod ^3.25||^4`，unpacked 3.73MB）已装仅作 PoC；`@assistant-ui/vue@0.0.10`（peer `vue ^3.5` + `@types/react`，0.59MB，版本过早）与 `@copilotkit/vue@1.93.2`（peer `chart.js`/`maplibre-gl`，8.85MB）不引生产依赖；手工吸收 5 项：搜索高亮/大纲/改写预设/引用来源/附件校验。详见 `docs/AI-CONSULT-AUDIT.md` 第 7 节。
- **Prompt 与产品收口（M5）**
  - **M5-01 Prompt 版本化与 A/B**：`prompts.ts` 定义 `v1/v2`（v2 强化复述约束/引文篇目/明确分歧），`AUGUR_CONSULT_PROMPT_VERSION` 固定版本，`AUGUR_CONSULT_PROMPT_AB=0..100` 按 traceId 稳定分流，默认 v1 可一键回滚；`meta/evidence/done/证据面板/导出/快照/后台` 全链路透出 `promptVersion`。
  - **M5-02 帮助与隐私说明**：`/about#ai-consult-help` 新增会诊依据、非专业建议、隐藏推理、反馈/导出/分享默认私密、语音/附件、删除方式说明；报告页提示直达。
  - **M5-03 反馈复盘队列**：点踩回答进入管理员脱敏复盘列表（问题/回答截断、日期时间替换为已隐去、无用户标识），支持「标记已看/已处理」与恢复待复盘；清空 AI 会诊与账号注销同步清理复盘记录；普通用户访问 403。
  - **M5-04 收口发布**：README / PLATFORM / PRODUCT-AUDIT / QUALITY-AUDIT / AI-CONSULT-AUDIT / 总计划书全部刷新至 v2.0.0；计划书 31/31 勾选。
- **测试与验证**：`npm run check` 通过 **425 tests（core 221 / web 144 / agent 60）** + typecheck + 边界/内容门禁 + build；本地黄金评测 **20/20**、本地 Playwright E2E **15/15**、后台观测/反馈复盘/清空额外验收 **14/14**；截图与日志在验收目录（不入库）。

## v1.10.0 · 流式追问排队 + 只读会诊快照分享（复用自有项目 Badseed 设计）（2026-12-30）

- **流式追问排队（M1-06，复用自有项目 Badseed Chat 运行中排队设计）**：流式回答期间追问框仍可输入并提交，进入「待发送」队列（最多 3 条，可逐条取消或清空）；当前轮完成（`useChat` 状态回到 `ready`）后自动按顺序发送队列首条；流式提交按钮显示「排队」、输入框 placeholder 切换为排队提示；停止生成/重新会诊/编辑重发清空队列并提示；`apps/web/app/utils/aiConsult.ts` 新增 `MAX_CONSULT_QUEUE` / `enqueueConsultQueue` / `dequeueConsultQueue` / `removeConsultQueueItem` 纯函数，`.ai-queue*` 样式接入亮暗双主题。
- **只读会诊快照分享（M3-01，复用 Badseed 只读会话分享的 TTL / 撤销 / 显式确认设计，按 Augur 脱敏边界重写）**：`packages/shared` 新增 `AI_CONSULT_SHARE_TTL_HOURS`（24/168/720/0=永久）与 `ReadingAiConsultShareCreateSchema`（`confirm` 必须为 true）；`packages/db` 新增 `ai_consult_shares` 表（幂等 DDL、reading/user 索引、报告级联删除）；`server/utils/ai-consult-share.ts` 的 `buildConsultSnapshot` 默认只保留当前选中版本的问答正文、模型/耗时元数据与工具名/状态，**不含出生日期/时刻、账号与访客标识、反馈、历史版本、隐藏推理、工具 input/output**；可选 `includeEvidence` 仅带盘面事实、古籍片段与预算，不带两师生辰摘要、上下文与原始问题。新增 `GET/POST/DELETE /api/readings/:id/ai-consult/share`（仅本人账号/当前访客可创建或撤销；一报告一快照，旧快照自动替换）与公开只读 `GET /api/consult/shares/:id`（`cache-control: private, no-store`、`x-robots-tag: noindex, nofollow, noarchive`，撤销/过期返回 404）；`AiConsultShareDialog.vue` 提供显式确认、有效期、可选证据、自动复制链接与二次确认撤销；公开页 `/consult/s/:token` 只读渲染问答/引用/工具名/证据，无输入框、无写入入口、`noindex` 且 robots/sitemap 屏蔽；账号导出新增 `aiConsultShares` 元数据，注销事务清理并计数。
- **测试/门禁**：web `ai-consult.test.ts` 新增排队纯函数、快照脱敏（默认/含证据）、分享 schema、公开页缓存与 robots 断言共 5 例；`npm run check` 通过 **398 tests（core 221 / web 131 / agent 46）**+typecheck/边界/内容/build；版本统一 `1.10.0`；本地生产构建 Playwright 验证排队/清空/自动排空与快照创建/匿名阅读/撤销/404/移动端无溢出（`Augur网站巡检/local-v1100-*.png`）；线上 v1.10.0 真实模型验收通过：`agnes-3.0-flash-AG` 首轮 7.0s，流式中入队第二条在当前轮结束后自动发送并完成（9s，0 error）；只读快照匿名 200（3 回答块、3 个证据面板、0 输入框、无邮箱、robots noindex）、`private, no-store` + `x-robots-tag`，撤销后页面与 API 均 404，390px 无横向溢出（`Augur主题图谱验收/online-v1100-*.png`，不入库）；`npm run smoke` 11/11。

## v1.9.1 · 分支版本保留各自反馈（2026-12-30）

- 修复线上验收发现的问题：切换历史回答分支后，`activeAiConsultFeedback()` 只按当前消息 id 过滤，导致未选中版本已有的「有用/需要改进」反馈被从服务端/缓存清除；改为同时保留 `branches` 中所有历史版本 id 的反馈，切回该版本时赞/踩状态仍在，编辑重发裁剪分支时再随之清理。
- `npm run check` 通过 **393 tests（core 221 / web 126 / agent 46）**+typecheck/边界/内容/build；版本统一 `1.9.1`。

## v1.9.0 · AI 会诊回答版本分支（branch picker）与中文语音朗读（2026-12-30）

- **回答版本分支（参考 assistant-ui branch picker）**：`ReadingAiConsultSaveSchema` 新增 `branches`（key=追问 user 消息 id，每组最多 8 版、最多 16 组）；`ai_consults` 加密 payload 扩展为 `{messages, feedback, branches}`（加密前上限 450KB），GET/PUT、本机缓存、账号导出同步支持；`aiConsult.ts` 新增 `mergeConsultBranchVersion` / `replaceConsultBranchMessage`；报告页在「重新会诊」前把当前回答归档到分支表，完成后把新回答并入；历史回答与最新回答都显示 `AiBranchPicker.vue`（第 N / M 版 ◀ ▶，循环切换），切换按消息 id 替换当前消息并防抖持久化、跨标签恢复；编辑重发截断与重新会诊清空时清理对应分支。
- **中文语音朗读（超出参考仓库的增强）**：`AiMessageActions` 新增「朗读回答 / 停止朗读」按钮（历史轮「朗读」），浏览器 SpeechSynthesis 朗读当前/历史回答；`stripMarkdownForSpeech` 去除 Markdown 标记/代码块/链接/表格保留可读正文，优先选择中文语音，受限时提示；同一条再点停止，播放中开始新一轮会诊/切换版本/卸载页面自动停止。
- **测试/门禁**：web `ai-consult.test.ts` 新增 3 例（分支并入去重/8 版上限/替换消息、schema branches 边界、朗读文本清洗）；`npm run check` 通过 **393 tests（core 221 / web 126 / agent 46）**+typecheck/边界/内容/build；版本统一 `1.9.0`；README/PLATFORM/PRODUCT-AUDIT/QUALITY-AUDIT 第 21 节/AI-CONSULT-AUDIT 第 5 节更新。

## v1.8.1 · 修复导出弹窗分栏错位与视口外引用浮钮（2026-12-30）

- **导出弹窗布局**：`.poster-modal-body` 的 `display:flex` 覆盖导致导出弹窗选项/统计/预览横向挤成三列；改为 `.poster-modal-body.ai-export-body { display:grid; grid-template-columns:minmax(0,1fr); align-content:start; }`，选项、统计、预览各占一行，弹窗高度恢复正常（桌面/390px 移动均完整可见）；`ai-consult.test.ts` 增加 CSS 门禁断言。
- **引用浮钮视口保护**：`AiQuoteSelection.vue` 对完全位于视口外的选区不再浮出按钮，并对可见选区按钮坐标上下夹取（54px–视口高-54px），避免按钮落在屏幕外触发点击失败；线上 Playwright 复测可见选区引用正常。
- 版本统一 `1.8.1`，`npm run check` 通过 **390 tests（core 221 / web 123 / agent 46）**+typecheck/边界/内容/build。

## v1.8.0 · AI 会诊超集补全：引用追问、模型偏好、反馈持久化、导出与回到最新（2026-12-30）

- **选中引用追问（参考 taibu QuoteSelection/MessageQuotes）**：新增 `AiQuoteSelection.vue`，选中 AI 回答中的文字后浮出「引用追问」按钮；以 Markdown 引用块追加到 1000 字追问输入框（超限自动缩短/提示），追问气泡单独渲染引用卡片与正文；`extractQuotedFollowup` / `appendConsultQuote` 纯函数单测覆盖。
- **模型偏好选择（参考 vercel-chatbot model-selector）**：新增 `GET /api/consult/models` 只读代理 apps/agent `/health`（不可用返回空列表）；`ConsultUiRequestSchema` 增加 `model` 字段；`stream.ts` 新增 `orderStreamAgents` 仅重排候选顺序、失败仍回退，meta 记录 `preferredModel`；报告页追问区新增模型下拉（自动/具体候选），选择持久化到 localStorage 并随请求发送。
- **反馈点赞/点踩并服务端持久化（参考 nuxt-chat-vue MessageActions）**：`ReadingAiConsultSaveSchema` 增加 `feedback`（最多 80 条 up/down）；`ai_consults` 加密 payload 保存 `{messages, feedback}`；`GET/PUT /api/readings/:id/ai-consult`、本机缓存、账号导出同步支持；最新回答与每条历史回答都有「复制 / 有用 / 需要改进」操作条（历史轮紧凑版），投票状态 `aria-pressed` 与高亮可见，刷新/跨标签页从服务端恢复。
- **导出会诊记录（参考 taibu ConversationExportDialog）**：新增 `AiConsultExportDialog.vue` 与 `utils/aiConsultExport.ts`——可勾选是否包含工具调用参数/复核结果与证据上下文；支持下载 Markdown、下载 JSON、复制 Markdown；文件名按北京时间 `augur-ai-consult-YYYY-MM-DD.md/.json`；隐藏推理永不进入导出；公开只读分享仍不含 AI 对话。
- **语音输入追问（参考 nuxt-chat-vue DictateButton）**：新增 `AiDictateButton.vue`，使用浏览器 Web Speech API（zh-CN、零依赖），不支持自动隐藏，录音态可停止，识别结果追加到追问框并限制 1000 字。
- **回到最新（参考 taibu JumpToLatest）**：AI 会诊区域长内容且最新内容在视口下方时出现「回到最新」浮钮（移动端与回到顶部错开），点击滚到追问区底部；补充 `AiMessageActions` 反馈/紧凑模式与预览样式。
- **测试/门禁**：新增 agent `orderStreamAgents`/preferredModel 测试 2 例 + app model meta 测试 1 例；web `ai-consult.test.ts` 新增引用/导出/schema 5 例；`npm run check` 通过 **390 tests（core 221 / web 123 / agent 46）**+typecheck/边界/内容/build；版本统一 `1.8.0`；README/PLATFORM/PRODUCT-AUDIT/QUALITY-AUDIT 第 19 节/AI-CONSULT-AUDIT 第 4 节同步。

## v1.7.1 · 修复 AI 会诊容器被装饰光环横向滚动裁切（2026-12-30）

- `.agent-box` 由 `overflow: hidden` 改为 `overflow: hidden; overflow: clip;`：四角装饰光环（`::before/::after` 向右伸出 84px）曾使该容器成为可横向滚动区域，在部分点击/聚焦/滚动定位后会残留 `scrollLeft`，把 AI 会诊标题、说明与按钮左侧裁掉；`overflow: clip` 不再产生滚动容器，装饰光环仍正常裁切。
- 新增 `apps/web/tests/ai-consult.test.ts` 1 例防回归断言；`npm run check` 通过 **382 tests（core 221 / web 118 / agent 43）**+typecheck/边界/内容/build；版本统一 `1.7.1`。

## v1.7.0 · AI 会诊多轮追问、服务端持久化与证据/预算面板（2026-12-30）

- **多轮 AI 追问**：`/api/consult/ui` 接收 `useChat` 的 `messages`（`ConsultUiRequestSchema`），`extractConsultFollowUp` 识别「初始问题 / 初始重新生成 / 追问轮」并提取历史（最多 8 条、每条 1600 字，跳过重复的报告原问题）；`stream.ts` 支持 `followUp` 选项：安全网关同样检查追问、按追问补检古籍（合并去重最多 8 则）、提示词承接历史并直接回答新追问（200–700 字，不套固定四段）、本地无模型时也保留追问证据提示；报告页新增追问输入框（1000 字上限、Ctrl/⌘+Enter 或按钮发送）、追问气泡、历史轮渲染、**编辑最后一条追问并重发**（截断该轮之后消息重发）、三条追问建议 chips。
- **证据清单与上下文预算**：`stream.ts` 的 `meta` 事件附带 `evidence`（盘面事实、两师摘要、古籍片段、补充上下文、历史条数、当前问题/追问）与 `budget`（问题/上下文/两师/古籍/历史字符数与估算 tokens）；`ui-stream.ts` 输出非 transient `data-consult-evidence` part 随消息保存；新增 `AiEvidencePanel.vue` 折叠面板：预算色条 + 图例、原问题/追问、补充上下文、盘面事实、两师摘要、古籍片段。
- **服务端持久化**：新增 DB 表 `ai_consults`（reading_id 主键、visitor/user、`payload_enc` 加密 UIMessage[]、时间戳；幂等 DDL）与 `server/utils/ai-consult.ts`；新增 `GET/PUT /api/readings/:id/ai-consult`（仅本人账号/当前访客/管理员可读、仅本人/访客可写，最多 80 条消息、300KB 上限，空数组可清空）；账号导出新增 `aiConsults`、注销时清理并计数；报告页挂载时优先从服务端恢复多轮对话，其次本机 sessionStorage；每轮完成后防抖 450ms 加密保存，跨标签页/重新打开可恢复且不重复请求模型。
- **复制全文**：AI 会诊头部新增「复制全文」（导出「原问题 + 全部追问 + 全部 AI 回复」Markdown）。
- **测试/门禁**：新增 `ui-stream.test.ts` 3 例（初始不误判追问、历史提取、followUp prompt/证据预算）、`app.test.ts` 1 例（多轮追问 SSE + followup 证据）、`web/tests/ai-consult.test.ts` 2 例（`ConsultUiRequestSchema`/`ReadingAiConsultSaveSchema`）；`npm run check` 通过 **381 tests（core 221 / web 117 / agent 43）** + typecheck/边界/内容/build；版本统一 `1.7.0`；README/PLATFORM/PRODUCT-AUDIT/QUALITY-AUDIT 第 17 节/AI-CONSULT-AUDIT 同步。

## v1.6.0 · AI 会诊融合官方 AI SDK 流协议与部件化 UI（2026-12-30）

**对照上游源码后的融合（不是照搬）**
- 对照 `references/augur-fusion` 中 Mastra 官方 `client-sdks/ai-sdk`、Vercel AI SDK v7 `packages/vue`、`nuxt-chat-vue`、`vercel-chatbot/components/ai-elements`、`assistant-ui` recipe-tool-ui/approval、`iztro` fullstack-demo、`mingyu` 证据层，逐项核查 Augur AI 会诊的「协议 / 消息模型 / 工具卡 / 思考块 / 操作条 / 异常与回退」差距，完整记录见新增 `docs/AI-CONSULT-AUDIT.md`。
- **协议层换官方 AI SDK UI Message Stream**：新增 `apps/agent/src/ui-stream.ts`，把现有 NDJSON 事件翻译为标准 `text-start/text-delta/text-end`、`tool-input-available/tool-output-available/tool-output-error` 与 `data-consult-*` parts；`POST /api/consult/ui` 用 `createUIMessageStream` / `createUIMessageStreamResponse` 输出 `text/event-stream`（含 `x-vercel-ai-ui-message-stream: v1`、`keepAliveMs: 15000` SSE 心跳与 `x-accel-buffering: no`）。旧 `/api/consult/stream` 保留兼容。
- **前端换官方 `@ai-sdk/vue` `useChat`**：报告页移除手写 `fetch + ReadableStream + NDJSON 解析 + 40ms 缓冲`，改用 `useChat` + `DefaultChatTransport`（`/api/consult/ui`）；消息按 parts 渲染，主备模型回退用非 transient `data-consult-reset` 标记切分，只渲染最后一次 reset 之后的 parts；刷新从 `sessionStorage` 恢复 UIMessage（缓存键 v2），不重复请求模型；SSR 侧不读缓存避免 hydration mismatch。
- **工具事件补全输入/输出**：`stream.ts` 的 tool 事件新增 `id`、脱敏后的 `input`（日期/时间/性别/经度/起卦时刻/问题/检索词等）与 `output` 摘要（排盘 summary 或古籍 passages 前 3 条）；适配层把 Mastra key `baziTool/ziweiTool/meihuaTool/corpusTool` 统一为对外 id `calculate-bazi/calculate-ziwei/calculate-meihua/search-classics`。
- **新 UI 部件**（放在 `apps/web/app/components/ai/`，参考上游交互后按 Augur 亮暗宣纸主题重写）：
  - `AiReasoningBlock.vue`：隐藏思考块，准备/思考时自动展开 + shimmer + 实时计时，结束后延迟 1 秒自动收起，显示隐藏字数/耗时/工具次数；原始推理仍不展示。
  - `AiToolStepCard.vue`：工具复核卡，带工具图标、中文名、tool id、进行中/完成/失败状态徽章（旋转 loader）、可展开的「传入参数」键值与「复核结果」（排盘摘要或《书名》原文列表）。
  - `AiMessageActions.vue`：操作条，流式时显示「停止生成」，完成后显示「复制会诊意见」「重新会诊」。
- **Web 代理**：新增 `apps/web/server/api/consult/ui.post.ts`，校验会诊参数后转发到 Agent `/api/consult/ui`，透传 SSE 头并在客户端断开时 abort 上游；`apps/web/app/utils/aiConsult.ts` 抽出工具中文映射、错误包解析、reset parts 切分工具函数。

**测试与门禁**
- 新增 `apps/agent/tests/ui-stream.test.ts` 5 例（工具名归一、无模型 text/done、隐藏推理不进 UIMessage 且工具 parts 正确、reset 后备用模型、全失败 error part）与 `app.test.ts` 2 例（`/api/consult/ui` SSE 头/事件、400/422 安全阻断）；更新 `stream.test.ts` 工具 id/input/output 断言；新增 `apps/web/tests/ai-consult.test.ts` 4 例。
- `npm run check` 通过 **375 tests（core 221 / web 115 / agent 39）** + typecheck/边界/内容/build；版本统一 `1.6.0`；README/PLATFORM/PRODUCT-AUDIT/QUALITY-AUDIT 第 16 节同步。

## v1.5.1 · 流式会诊工具名中文映射修复（2026-12-29）

- 修复线上真实流式会诊中模型工具回调名与 UI 映射不一致：Mastra 上报 `baziTool / ziweiTool / meihuaTool / corpusTool`，旧映射只识别 `calculate-bazi / calculate-ziwei / calculate-meihua / search-classics`，导致折叠区显示「调用 baziTool」。`reading/[id].vue` 补齐两组名称映射为「复核子平八字 / 复核紫微斗数 / 复核梅花卦 / 查阅古籍原文」。
- 线上实测 `POST /api/consult/stream`（带生辰）返回 417 段 delta + `baziTool`/`ziweiTool` 工具事件 + done（steps 2、古籍 4 则、9.99s），确认流式增量、工具调用与隐藏推理协议正常；本补丁仅修正展示文案。364 tests 保持通过。

## v1.5.0 · 真正会思考的流式 AI 会诊与输入上限扩容（2026-12-29）

**问题修复：完整上下文不再被吞**
- 首页 `/` 与问事页 `/divine` 问题输入上限由 600 字扩到 **4000 字**（`ReadingCreateSchema` 与 `ConsultStreamSchema` 同步，计数 `x / 4000`）；报告页追问由 200 字扩到 **1000 字**（`FollowUpCreateSchema`）；模型提示词明确要求逐条纳入用户给出的时间、约束与已尝试做法，不吞上下文。

**AI 会诊升级为自动流式思考会诊**
- 新建 `apps/agent/src/stream.ts`：`POST /api/consult/stream` 以 NDJSON 流返回 `status / meta / thinking / tool / phase / delta / reset / done / error` 事件；先做安全网关与确定性排盘/两师/古籍检索，再由按主备模型计划创建的专用 Mastra Agent（4 个只读工具，最多 3 次工具调用）在内部真实思考，输出 450–900 字四段 Markdown（处境判断 / 两师分歧与我的取舍 / 接下来可以做的 / 需要时间验证的）。
- **思考隐藏但可见**：`reasoning-delta/reasoning` 只累计字数并每 60 字上报 `thinking{chars}`，绝不把原始推理文本发往前端；`<details>` 折叠区展示「思考过程与工具步骤」、隐藏推理字数、工具调用完成状态与耗时。
- **流式与回退**：`text-delta` 逐段输出 Markdown 并由前端淡入渲染；主模型中途失败先发 `reset` 清屏再切备用模型，`done` 上报模型、耗时、隐藏字数、工具次数、步骤、tokens 与古籍数；全部候选失败或未配置模型时返回本地规则整理/错误提示，页面保留两师确定性报告，可点「重新会诊」重试；同一标签页会话用 `sessionStorage` 缓存结果，刷新不重复请求模型。
- **Web 代理**：新增 `apps/web/server/api/consult/stream.post.ts`，经 `AUGUR_AGENT_URL` 转发流并回传 `application/x-ndjson; charset=utf-8`、`cache-control: no-cache, no-transform`、`x-accel-buffering: no`，上游 JSON 错误转标准错误包；客户端断开时中止上游请求。
- **报告页 UI**：新增 `#ai-consult` 章节并紧邻「两师会诊」前（目录同步），进入报告自动启动；状态条显示 准备 / 深度思考 / 流式输出 / 会诊完成（模型、耗时、隐藏字数、工具次数、古籍数），正文用现有 Markdown 渲染器排版并适配亮暗主题与移动端；旧「请求 AI 会诊补充」按钮与短要点区块移除。

**验收与文档**
- 新增 `apps/agent/tests/stream.test.ts` 4 例：无模型本地整理且保留上下文、推理原文不泄露且上报隐藏字数/工具事件、主模型中途失败 `reset` 后备用模型接管、全部失败返回错误事件；`app.test.ts` 新增流式接口 2 例（NDJSON 本地流、输入校验与安全阻断 422）；Web 平台测试同步 4000/1000 边界与 `ConsultStreamSchema` 上下文校验。
- `npm run check` 通过 **364 tests（core 221 / web 111 / agent 32）** + typecheck/边界/内容/build；版本统一 `v1.5.0`，README/PLATFORM/PRODUCT-AUDIT/QUALITY-AUDIT/服务页脚/关于页/banner 同步。

## v1.4.1 · 全站效果巡检与打磨（2026-12-29）

- **全站巡检**：线上亮色桌面 16 路由、亮色移动 16 路由、暗色桌面 7 路由共 39 页截图与指标采集，全部 HTTP 200、无横向溢出、0 pageerror / 0 console error；交互验证首页 3D 触摸共振、移动端快速查找、主题切换并刷新持久化、移动抽屉、排盘四页签与问事→报告全链路。
- **移动端频道栏激活项自动居中**：`ChannelBar.vue` 新增 `revealActiveLink()`，挂载/路由切换/resize/字体就绪后把当前 `.channel-link.active` 横向滚入可视区中央（修复 `/graph` 下「知识图谱」激活项被右边缘裁掉、`scrollLeft=0` 看不到当前入口的问题）；`nav.css` 移动端频道链接加右侧渐隐 mask 与尾部留白，提示可横滑。
- **个人中心指标注释不落单**：`me.vue` 待应验断言注释拆为不可拆片段 `.stat-note-seg`，`main.css` `.stat-note` 加 `text-wrap: balance`，修复 390px 下单个「0」换到第二行。
- **验收**：`navigation.test.ts` 新增 2 条防回归断言；`npm run check` 通过 **358 tests（core 221 / web 111 / agent 26）** + typecheck/boundaries/content/build；本地与线上 `smoke` 11/11（1.4.1）；线上复验 `/graph` 移动端 active 项在容器内居中可见、`/me` 移动端统计两行均衡、0 error。

## v1.4.0 · 移动端 3D 凸显、17 张高清 PBR 贴图、风铃链物理与仿真环境（2026-12-29）

**移动端 3D 模型更凸显**
- `layoutCamera` 手机分支（<700px）改为 `fov 40 / x -1.45 / y 2.95 / z 8.6 / lookAt (-1.45, 2.4, 0)`：浑天仪放大并偏右上方，不再被居中文字和全幅宣纸遮罩洗淡；`light.css` ≤720px veil 改为左侧标题区强宣纸渐隐、右侧模型区近透明，标题加柔和纸色 text-shadow 保持墨字可读；标题仍保持在 y≈207 紧贴模型。

**更多高清贴图（6 → 17 张）**
- 新增 `bronze-normal`（法线，由 bump 生成）、`gold-albedo / gold-rough`、`wood-albedo / wood-bump`、`roof-tile-albedo / roof-tile-bump`、`paving-albedo / paving-bump`（青苔石板）、`lantern-paper`、`cloud-sea`（RGBA 云海）；`createMaterials` 新增 `paving` 材质用于三层圆台与石阶，双阁木柱/瓦顶/悬灯分别接木纹、琉璃瓦与宣纸灯笼材质。
- `upgradeHeroTextures` 并行升级 17 张贴图并绑定 `normalMap / roughnessMap / bumpMap / map`，云海/云 sprites 换高清云海纹理；单张失败保留程序化底纹；`lite` 档仍不请求任何 `public/images/hero` 资源。

**物理引擎与物理效果**
- 继续使用 `cannon-es@0.20.0`：悬灯 0.46kg 球体刚体 + `PointToPointConstraint`、浑天仪 1.4kg 飞轮刚体之外，新增 `buildWindChimes` 取双阁檐角世界坐标为锚点，每串 3 节铜铃刚体（0.12/0.10/0.08kg）用 `CANNON.DistanceConstraint` 串联；`stepPhysics` 风扰 `applyForce` 并同步铜铃位置/倾角，`triggerPulse` 点击给风铃 `applyImpulse`；lite 与运行期降级由 `swayWindChimes` 解析风摆。

**仿真背景与周围环境**
- `buildSky` shader 新增 `uTime`：极光/高层云带缓慢流动、银河呼吸；`buildCloudSea` 三层水平云海平面（`cloud-sea` 高清纹理异步替换）缓慢漂移；`buildSkyLanterns` 8 盏远景孔明灯升空循环；`buildEmbers` 110 粒山腰萤火/浮尘游走；云 sprites 换高清纹理并呼吸透明度；保留 PMREM 环境反射与实时阴影。

**验证与发布**
- 本地生产构建 Playwright：超清档首屏后 17 个 `/images/hero/*` 请求全 200、0 error、点击共振画面变化；lite 档 0 hero 请求、0 error；运行期卡顿模拟仍 `ultra → high → lite` 两段自动降档；390 亮色标题 `[18,207,354,110]`、舞台 `[0,42,390,430]`、无横向溢出；768/980/1024/1440 布局无回退。
- `npm run check` 通过 356 tests（core 221 / web 109 / agent 26）+ typecheck/boundaries/content/build；`npm run smoke` 本地与线上 11/11（版本 1.4.0）。
- 文档：README、PLATFORM、PRODUCT-AUDIT、QUALITY-AUDIT（第 12 节）、ECOSYSTEM-AUDIT（第 8 节）更新到 v1.4.0；`docs/assets/screenshots/` 首页亮色/暗色/移动端实拍图更新为新贴图与新移动端布局。

## v1.3.2 · 亮色响应式 Hero 标题与 3D 贴合修复（2026-12-29）

- **问题**：v1.3.1 在 ≤980px / ≤720px 把 3D 观星台改成顶部独立舞台，并用 `padding-top: 382px / 338px` 把标题推到模型下方，手机标题从旧版的 y≈207 被推到 y≈560，与「标题紧贴 3D 建模」的旧版宣纸版式差距明显。
- **修复**：`light.css` 移除 382px / 338px 顶部留白，恢复 Hero 顶部正常文档流；≤980px 平板把观星台放到右侧（`left:14%; width:86%; height:480px` + 水平渐隐 mask，左侧宣纸 veil），标题在左紧邻模型；≤720px 手机把观星台放回整幅背景叠合层（`top:-34px; height:430px` + 垂直 mask + 径向宣纸 veil），标题回到 y≈207、叠合在模型前但墨字对比度保持可读；观星台顶部星空/星系/灯台仍可见。
- **验收**：本地生产构建 Playwright 亮色 390/768/980/1024/1440 五视口实测（标题与 3D 舞台坐标、0 error、无横向溢出）；390 手机标题 `[18,207,354,110]`、3D 舞台 `[0,42,390,430]`；768 平板标题 `[18,296,732,125]`、舞台 `[108,56,660,480]`；980 标题 `[28,274,924,157]`、舞台 `[137,56,843,480]`；桌面 1024/1440 保持右侧舞台不变。`npm run check` 通过 356 项单测（core 221 / web 109 / agent 26），`npm run smoke` 11/11。
- **同步**：版本号与 README/PLATFORM/PRODUCT-AUDIT/QUALITY-AUDIT/ECOSYSTEM-AUDIT 更新到 v1.3.2；`docs/assets/screenshots/home-mobile.jpg` 更新为新版手机亮色 Hero；`hero.test.ts` 增加亮色响应式防回归断言。

## v1.3.1 · 亮色 3D 观星台回归、cannon-es 物理与三档真实渲染（2026-12-29）

**3D 主视觉回归（亮暗双主题）**
- 修复 v1.3.0 亮色主题把首页 3D 观星台替换为 2D 插画的问题：`HeroCosmos.vue` 在亮色与暗色下都异步加载真实 Three.js 场景 `HeroCosmos3D.vue`，删除 `hero-light.webp / hero-light-960.webp` 与 `hero-cosmos__light` 分支；仅 `prefers-reduced-motion`、无 WebGL 或上下文丢失时回退 3D 场景实拍图。
- 重写 `light.css` 首页 Hero 段：桌面端 3D 舞台占右侧约 74% 宽度并带左侧宣纸渐隐遮罩，标题与问事入口保持可读；≤980px / ≤720px 切换为标题上方独立 3D 舞台（392px / 350px 高），宣纸 veil 在移动端隐藏；HUD「拖动观星 · 点击共鸣」在两种主题统一显示。

**物理引擎（cannon-es 0.20.0）**
- 引入 `cannon-es@0.20.0`：`CANNON.World`（gravity -9.4、SAPBroadphase）；檐角悬灯改为 0.46kg 球体刚体 + 静态锚点 `PointToPointConstraint`，按世界坐标与缩放计算摆长，风扰与点击共振走 `applyForce / applyImpulse`，由刚体位移反算灯臂姿态。
- 浑天仪新增 1.4kg 飞轮刚体，点击与拖拽甩动施加真实角冲量，飞轮角速度（±24 rad/s 限幅）按比例驱动环带自转，角阻尼自然衰减；轻量档与运行期降级回退简化单摆与阻尼增益。

**真实渲染与三档画质**
- `heroQuality.ts` 扩展为 `ultra / high / lite` 三档并新增 GPU 分类：读取 WebGL 渲染器，区分独显 / 核显 / 软件渲染；省流、软件渲染、内存 ≤ 4GB 或核心 ≤ 4 为 `lite`；宽屏桌面 + 8GB+/8 线程+ + 独显（或未知 GPU 高分屏）为 `ultra`；其余为 `high`。
- 超清档 `ultra`：Three.js 内置 `EffectComposer + RenderPass + UnrealBloomPass（strength 0.14 / radius 0.42 / threshold 1.15）+ OutputPass` HDR 泛光，2048 PCFSoft 实时阴影，2x DPR（窄屏 1.35x），3600 星点 / 46 亮星 / 230 轨道尘 / 4 流星，16x 各向异性，物理 + 完整 PBR/PMREM；线性 HDR 管线降曝光至 0.38 配平 ACES，避免金属环过曝泛白。
- 高画质 `high`：1024 实时阴影、1.65x DPR、完整 PBR/PMREM 与物理，不含 Bloom；轻量 `lite`：低面数/半分辨率贴图、1x DPR、约 30fps、关闭物理/阴影/HD 贴图/PMREM。
- 运行期自然降级：帧率探针连续 30 帧平均帧间隔 > 38ms 时，`ultra` 先降为 `high`（关闭 Bloom、阴影降至 1024、DPR 1.45x，保留物理与 PBR），仍不达标再降 `lite`（关闭物理/阴影/环境反射/次级特效并进入 30fps 节流）；降档同步更新 `dataset.quality / qualityReason` 与 `is-runtime-reduced / is-runtime-lite` 类名。

**验证与发布**
- 本地 Playwright 以设备画像注入实测：`ultra / high / lite` 三档、亮/暗主题、1440 桌面与 390 移动端均输出真实 3D canvas、0 pageerror / 0 console error、390 无横向溢出、HUD 提示正确；帧率探针模拟卡顿实测 `ultra → high → lite` 两段自动降档。
- 文档与版本号同步至 v1.3.1；亮色 3D 首页实拍图更新到 `docs/assets/screenshots/home-light-desktop.jpg`。

## v1.3.0 · 亮色主题、知识图谱与重型交互整理（2026-12-29）

**亮色主题「宣纸青岚」与默认体验**
- 全站新增亮色主题并作为首次访问的默认主题（`augur-theme=light`），顶部导航与移动抽屉保留一键切换，偏好写入 `localStorage`，`html[data-theme]` 内联初始化避免闪烁；亮色下隐藏暗夜 `theme-dark.css`（533 处选择器全部收敛到 `html[data-theme='dark']`），保留 `day.css` 宣纸、天空日轮与水墨远山底。
- 首页亮色主视觉改用宣纸观星台插画 `hero-light.webp / hero-light-960.webp`（不加载 Three 分包），暗色仍加载实时 3D 观星台；`HeroCosmos.vue` 按主题切换，`light.css` 负责亮色排版与遮罩。
- 补齐亮色下 xuanqiong.css 深色组件的宣纸化修正：笔记页工具/空态/卡片、阅读器划线提示与弹层、笔记抽屉、书架条、共诊追问、八字/紫微时间轴、合盘对比、隐私卡片与删除确认；`vue-sonner` 随主题切换亮/暗样式。

**知识图谱 `/graph`**
- 引入 `@antv/g6@^5.1.1`（Canvas 渲染）构建可交互关系图谱：服务端 `GET /api/graph` 从 13 条知识词条、12 部古籍、3 位先生与 7 篇方法论文章生成 **35 个节点 / 81 条关系**（词条相关、古籍引证、三师主理/宗法、文章延伸、典籍导读），无悬空边与孤立节点，单测与 smoke 双重校验。
- 页面能力：力导向 / 环形 / 同心 / 网格四种布局切换（布局动画关闭、终态自动适应画布）；节点按实体分工为圆形词条、六边形典籍、星形三师、菱形文章；关键词搜索并高亮命中节点；按类型筛选时保留直接关联节点；缩放/适应/重置/全屏工具条；右侧详情面板展示白话摘要、要点、常见误读、古籍引文回查链接、延伸检索与关联节点跳转；`?node=` 深链可分享并自动聚焦节点。
- 导航与互联：`典籍` 分组新增「知识图谱」入口，`sitemap.xml`、`robots` 之外的静态入口、移动端底栏匹配与 `navigation.test.ts` 同步；知识词条详情与三师卡片增加「图谱关系」直达链接。

**小工具与界面分级收纳**
- 新增全局「回到顶部」悬浮按钮（带滚动进度环、键盘可达、减少动态偏好直接跳转）；章节与文章阅读页新增顶部阅读进度条。
- 新增 `CopyLinkButton`：图谱工具条、知识词条详情支持一键复制链接并接入 Sonner 轻提示。
- 「我的档案」问事记录每行由三个并排按钮改为「查看报告 + 分享 ▾」可展开菜单（生成/复制只读链接、停止分享收纳在菜单内），减少列表操作密度。
- 三师榜卡片增加「在知识图谱看师承与典籍连线 →」入口；移动端底栏、全局搜索与导航恢复关系图入口。

**验证与发布**
- `npm run check`：typecheck、边界门禁、内容门禁、单测 355 条（core 221 / web 108 / agent 26）与 Web/Agent 构建通过；`npm run smoke` 11 项通过（新增 `/graph` 页面、词条详情与 `/api/graph` 关系完整性检查）。
- Playwright 实测：默认亮色首页、亮色笔记/阅读/合盘对比/时间轴/图谱、暗色图谱与主题切换持久化、图谱搜索/筛选/四布局/节点选中/深链/全屏/复制链接、0 pageerror / 0 console error，1440 与 390 视口无横向溢出。
- 文档：README、PLATFORM、PRODUCT-AUDIT、QUALITY-AUDIT、ECOSYSTEM-AUDIT 更新到 v1.3.0；横幅、页脚与关于页版本号同步。

## v1.2.0 · 体验层先进生态升级（2026-12-29）

**字体、动效、提示与数字**
- 全字库楷体：接入 `@fontsource/lxgw-wenkai@^6.0.0`（霞鹜文楷，34,715 字形，覆盖简繁与生僻字），替换仅 1,813 字形的自制 `augur-kai.woff2` 子集；标题、Poster 长图与界面楷体统一为完整字库，删除旧字体文件与旧 `@font-face`。
- 弹簧动效：接入 `motion-v@^2.15.0`，用于顶部导航下拉、全站速查面板、移动端目录抽屉、报告/笔记长图弹窗的进入与退出动画；`MotionConfig` 全站尊重 `prefers-reduced-motion`，替换旧 CSS Transition 关键帧与死样式。
- 轻提示升级：接入 `vue-sonner@^2.1.0`（Nuxt module），以队列化、可滑动关闭、带关闭按钮的 Sonner Toaster 替换章节页与笔记页自维护的 `reader-toast` 与计时器；`useAppToast` 统一 `success / error / info`，深色玄穹主题样式。
- 数字滚动：接入 `@number-flow/vue@^0.5.2`，首页「古籍部数 / 原文字数 / 问事报告数」三组统计数字改为 0→目标值滚轮动画，保留 SSR 静态数字 fallback 与减少动态偏好直出。
- 页面过渡：启用 Nuxt 原生 View Transitions API（`experimental.viewTransition`），配置玄穹淡入上浮/离场淡出，以及 `prefers-reduced-motion` 关闭；保留浏览器不支持时的无动画降级。
- 样式：新增 `apps/web/app/assets/css/modern.css`（Sonner 主题、NumberFlow 布局、View Transitions），全局样式从 6 份增至 7 份；删除已死的 `.nav-panel-in`、`.drawer-fade/.drawer-slide`、`.palette-fade` 与 `.reader-toast` CSS。

**验证与发布**
- `npm run check`：typecheck、边界门禁、**353 条单测**、内容门禁与 Web/Agent 构建通过；`npm run smoke` 10 项通过。
- 浏览器实测：霞鹜文楷 3 个子集加载成功；首页数字滚动最终显示 `12 / 1,870,466 / 0`；导航下拉居中弹簧展开并支持 Esc/外部点击；速查面板「用神」返回 6 条典籍摘录并 Esc 关闭；移动端抽屉弹簧展开、Esc 关闭、390px 无横向溢出；笔记删除触发 Sonner「划线已删除」；View Transitions 调用成功；报告长图 1080×3996 生成/预览/Esc 关闭正常；全程 0 pageerror / 0 console error。
- 文档：README、PLATFORM、PRODUCT-AUDIT、QUALITY-AUDIT、ECOSYSTEM-AUDIT 更新到 v1.2.0；横幅、页脚与关于页版本号同步。

## v1.1.0 · 全模块生态替换审计（2026-12-29）

**减少手写实现，换成熟生态**
- 图标：`AugurIcon.vue` 由 131 行手写 SVG path 改为 `lucide-vue-next` 映射（26 个图标，未知名称回退 `CircleHelp`），首页 28 个 `svg.tj-icon.lucide` 实测正常。
- 站点地图：`server/routes/sitemap.xml.ts` 改用 `sitemap@^8.0.3` 的 `SitemapStream` + `streamToPromise`，删除手写 XML 拼接与转义；输出全部静态页、文章、12 部古籍章节与 13 条词条。
- 缓存：`server/utils/cache.ts` 用 `lru-cache@^11.6.8` 接管 TTL/LRU 淘汰，保留极小 `inflight` Map 做同 key 单飞以维持失败抛错语义；`ttlCache` 复用 `ttlMapCache`。
- API 校验：新增 `readValidatedJson`（h3 `readValidatedBody` + Zod `safeParse`），17 个 API 路由统一替换手写 `readJsonBody`；坏 JSON 返回 `INVALID_BODY`，字段校验失败返回 `INVALID_INPUT` 或路由自定义错误码。
- 组件交互：`@vueuse/core@^15.1.0` 接管 6 处手写事件/防抖/超时/点击外部/Esc 逻辑（Header、移动抽屉、速查面板、报告/笔记长图弹窗、笔记页、章节页）；组件层不再保留手写 `addEventListener`。
- 长图导出：删除 `notesPoster.ts`（502 行）、`posterCanvas.ts`（74 行）与 `reportPoster.ts` 的 Canvas 绘图段（约 680 行）；改为 `ReportPosterDocument.vue` / `NotesPosterDocument.vue` HTML/CSS 模板 + `modern-screenshot@^4.7.0` 离屏导出，新增 `poster-doc.css`（第 6 份全局样式）与 `posterCapture.ts`；模型脱敏白名单、最多 12 条/4 行规则不变。
- 审计文档：新增 `docs/ECOSYSTEM-AUDIT.md`，记录 6 组替换、8 组既有生态复核与 12 组评估后保留的手写模块及理由。

**验证与文档**
- 质量门禁：`npm run check` 通过（353 条单测：core 221 / web 106 / agent 26；typecheck、边界门禁、内容门禁与 Web/Agent 构建全部通过）；Web 单测移除 5 条纯 Canvas 工具/换行测试，新增文本清理与模型既有断言保留。
- 冒烟：`npm run smoke` 10 项通过，新增 sitemap 闭合/条目数与 API 校验错误码（坏 JSON `INVALID_BODY`、非法主题 `INVALID_INPUT`）检查。
- 浏览器复验：Header 下拉点击外部/Esc、速查 `⌘K` 检索与 Esc、移动抽屉 Esc、笔记 URL 防抖同步、报告长图 1080×3996 与笔记长图 1080×1463 的生成/预览/Esc 关闭均通过，0 pageerror / 0 console error。
- 文档：README、PLATFORM、PRODUCT-AUDIT、QUALITY-AUDIT 更新到 v1.1.0；横幅与页脚/关于页版本号同步。

## v1.0.0 · 正式版收口（2026-12-28）

**文档与仓库清理**
- README 重构为「品牌横幅 + 最新实拍截图 + 核心能力 + 运行方式 + 文档索引」，完整版本沿革迁入本文件。
- 重写 `docs/PLATFORM.md`（当前架构与部署）、`docs/PRODUCT-AUDIT.md`（最终能力矩阵与边界）、`docs/QUALITY-AUDIT.md`（含 v1.0.0 收尾复验），移除重复的逐版本文件流水账。
- 新增 `docs/assets/brand/banner.svg` 与 `docs/assets/screenshots/` 最新桌面/移动实拍截图；新增全站默认分享图 `/images/og-cover.jpg`。
- 清理历史 `v0.0.2` Release 与 Tag（GitHub / Gitee / GitCode）以及本地旧开发分支；刷新 GitHub 仓库描述、主页链接与 topics。
- 清理源码中过时的用户可见文案（关于页「163 条本地断语」「公开测试期」）、旧模型示例与过时注释；修正页脚 `/about#boundary`、`/about#privacy`、`/about#tech` 锚点缺失。

**网站与程序优化**
- 新增 `scripts/smoke.mjs`（`npm run smoke`，零依赖）：部署后一次检查健康版本、公共页面、真实 404、私有页缓存边界、robots/sitemap、检索参数边界与安全响应头。
- 典籍检索 `/api/library/search` 增加源站有界 TTL + 单飞内存缓存（60 秒、最多 200 个查询词、LRU 淘汰），同一查询的并发/重复请求只扫描一次 187 万字语料。
- 修复 `useLibraryShelf` 快速切换账号/登出时在途请求回写旧账号状态的竞态：引入同步代际并在每次 await 后校验当前用户与代际，同时保证在途同步结束后按最新登录态重新同步。
- SEO/分享：`seo.ts` 补全 `og:image`、`og:image:width/height/alt`、`og:description` 与 `twitter:card=summary_large_image`；错误页加 `noindex`；`nuxt.config.ts` 标题与描述统一为「传统文化研究与问事会诊平台」。
- 安全响应头补 `Cross-Origin-Opener-Policy: same-origin`、`Cross-Origin-Resource-Policy: same-origin`，HTTPS 转发场景补 `Strict-Transport-Security`。
- 字体 `@font-face` 去重到 `main.css` 单一来源；清理旧主题注释与 `.env.example` 中已下架的模型示例。
- 依赖小版本更新：`better-auth` 1.7.32、`@hono/node-server` 2.2.0、`lunar-typescript` 1.9.0、`vue-tsc` 3.4.5。
- 质量门禁：边界门禁新增运行时/文档版本一致性检查（`health.get.ts`、Agent `/health`、README、CHANGELOG、PLATFORM）；单测 358 条（core 221 / web 111 / agent 26）。

## v0.16.0 · 全仓质量审计与生态替换（2026-12-28）

- 文章正文改用 `marked` 18 + 自定义安全 Renderer（原始 HTML 转义、危险协议与图片地址拦截）；HTML/正则转义统一 `escape-html` / `escape-string-regexp`。
- 报告与笔记长图共用 `utils/posterCanvas.ts`（原生 `roundRect` 优先、回退 `arcTo`）；剪贴板与下载统一 `utils/browser.ts`；删除 `useTheme` 死代码。
- 修复：检索 `limit=NaN`、应验簿全表读取、未发布文章分类泄露、账号导出缺章节标题、首页统计失败回退假数据、文章/报告不存在返回 200、robots 漏禁 `/library/notes`、首页装饰空按钮。
- 新增 `docs/QUALITY-AUDIT.md`；356 条单测；26 桌面页 + 12 移动页巡检、17 项真实点击交互验收通过。

## v0.15.0 · 全站速查 2.0（2026-12-28）

- `⌘K` / `/` 速查支持十二部古籍全文检索：输入 ≥2 字防抖检索，最多 6 条高亮摘录与「查看全部」入口，方向键连续导航，竞态保护与加载/错误/空结果状态。
- 抽取 `utils/searchHighlight.ts` 统一转义与 `<mark>` 高亮；移动端清空按钮改为文字胶囊。

## v0.14.0 · 我的笔记导出（2026-12-28）

- `/library/notes` 搜索扩展到书名、作者、朝代；按书目分组的「继续读」直达最近落笔章节。
- 按当前筛选与排序导出完整 Markdown（北京时间文件名、原文/批注/颜色/回原文链接）；生成 1080px 摘录长图（最多 12 条、预览与 PNG 下载）。

## v0.13.0 · 我的笔记（2026-12-28）

- 新增 `/library/notes` 跨书划线总览：四项统计、多关键词搜索、书目/类型筛选、最近更新/按书目排序并同步 URL。
- 支持编辑改色、二次确认删除、`?note=` 回原文定位并高亮；私密页单独配置 `private, no-store` 缓存边界。

## v0.12.0 · 观星台轻量 WebGL 档（2026-12-28）

- 按设备内存、核心数、省流模式与触屏小屏自动进入轻量 WebGL 档：低面数几何、半分辨率程序化贴图、1x DPR、约 30fps、不加载高清 PBR/全景图。
- 高画质档挂独立帧率探针，平均帧间隔超过 38ms 自动运行期降档；`prefers-reduced-motion` 始终最优先回退实拍图。

## v0.11.0 · 云端书架与章节划线笔记（2026-12-27）

- 新增 `library_shelves`、`chapter_annotations` 两表与对应 API；书架匿名存本机，登录后自动合并迁移并 350ms 防抖同步，失败保留本机可重试。
- 章节页支持拖选三色划线（鎏金/青玉/朱砂）、写笔记、编辑改色、二次确认删除、本章笔记抽屉与搜索高亮叠加；服务端校验原文偏移、重叠 409、每章 100 条上限。
- 数据导出与账号注销覆盖云端书架和章节笔记。

## v0.10.0 · 数据导出与账号注销（2026-12-27）

- `/me` 新增「数据与隐私」：导出账号名下完整 JSON 数据包；注销需勾选知晓并输入确认口令「注销我的账号」，事务内清理名下数据并写脱敏审计。
- 管理员/站长账号受保护不可在站内注销；注销后旧会话、旧密码与旧分享链接立即失效。

## v0.9.0 · 报告脱敏分享长图（2026-12-27）

- 报告页与只读分享页支持本地 Canvas 生成 1080px 玄穹夜空长图：问题、盘面摘要、两师断语/行动建议、可验证断言、古籍引文与回查入口。
- 只读取白名单字段，不含出生日期、时刻、经度与档案姓名；弹窗预览与 PNG 保存。

## v0.8.0 · 时间轴与合盘对比（2026-12-27）

- 八字新增「九步大运 × 十年流年」时间轴（当前大运/流年高亮、流年十神）；紫微新增大限时间轴并联动命盘宫位高亮。
- 新增「合盘对比」页签与导航入口：八字/紫微双盘并排呈现日主生克、四柱十神、地支关系、五行计数差、命身宫、四化与十二宫主星；不做合婚评分。

## v0.7.0 · 观星台历法联动与古籍书架（2026-12-27）

- 历法快照新增当前/下一节气与交节时间；首页观星台右侧新增今日历法 HUD（节气、四柱、日主五行、农历、下一节气），3D 轮廓光随日主五行微调。
- 新增本机「我的书架」：收藏书目与最近阅读进度，继续阅读直达上次章节。

## v0.6.0 · 同一盘追问与应验提醒（2026-12-27）

- 报告页新增「同一盘追问」：沿用原报告生辰、盘面与两位先生，只换问题，每份报告最多 3 次；加密存 `reading_followups`，不进公开分享。
- 新增 `GET /api/ledger/summary`，导航「手记」、应验簿菜单项与移动抽屉显示近 7 天到期 / 逾期数量。

## v0.5.0 · 观星台材质、环境与物理交互（2026-12-27）

- 6 张 2048px 古铜/青石 PBR 贴图与 2048×1024 星云全景，PMREM 环境反射驱动金属/石材。
- 悬灯单摆、中心引力微粒、灵气带波动、偶发流星、弹簧阻尼相机/环组、拖拽轨道、点击「星盘共鸣」与自适应降载。

## v0.4.0 · 全仓代码审计清理（2026-12-27）

- 移除旧共鸣断语池、旧工具注册表、旧竞技场、旧 HTML 报告器与旧 CLI/MCP 运行时；清理未消费导出、冗余依赖与 190 余条死 CSS 规则；统一共享领域契约。

## v0.3.x · 观星台真实 3D 与问事修复（2026-12-26 至 12-27）

- v0.3.1：首页主视觉只保留真实 WebGL 观星台场景，移除旧静态海报与旧星盘节点。
- v0.3.2–v0.3.4：修复「提交的问题回答不了」——补全是非题与「要不要」识别，缺盘席明确说明无法排盘并引用本门总纲，不再随机抽取通用句。
- v0.3.0：首个真实 WebGL 浑天仪场景与观星台（Three.js），加载前只显玄夜 CSS 底，无 WebGL / 减少动态偏好回退实拍图。

## v0.2.x · 玄穹视觉与性能底座（2026-12-26）

- v0.2.0：全站落地「玄穹观星台」暗夜主题（玄黑、鎏金、朱砂、青玉），统一全站视觉。
- v0.2.1：3D 景深、星空背景、卡片倾斜与滚动显现。
- v0.2.2：五份 CSS 合并压缩为单入口并预压缩 br/gzip，主视觉响应式 AVIF/WebP，公共 API 显式缓存，SQLite 稳定性与前端竞态修复。
- v0.2.3：认证模块后台预热（首访不再卡 6–8 秒）、公共内容页 Nitro SWR 缓存、TTL 内存缓存。

## v0.1.x · 平台初建（2026-12-24 至 12-26）

- 完成 Nuxt 4 Web 平台、Mastra Agent 模块、确定性排盘内核（八字/紫微/梅花）、Better Auth 账号、SQLite/Drizzle 数据层与 12 部古籍全文检索。
- v0.1.3：阅读页「检索本书」直达典籍检索、章节卷次排序与标题清理。
- v0.1.4：章节桌面筛选与手机端目录抽屉。
- v0.1.5：移动端首页减负（三套系统横滑、八卦/五行页签切换）。
- v0.1.6：12 部古籍章节标题与卷次顺序重构（148 章 id 与 1,870,466 字原文未变）。
- v0.1.7：报告与分享页单条引文回原文核对、分享链接常驻。

## v0.0.1 – v0.0.x · 原型（2026-12-24）

- 项目立项与全栈原型，早期部署、SEO、摇签小玩、报告只读分享与脱敏等基础能力并入后续版本。早期 `v0.0.2` Release/Tag 已在 v1.0.0 收口时清理。
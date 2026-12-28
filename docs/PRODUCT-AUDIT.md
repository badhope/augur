# Augur 产品深挖与功能路线（2026-12-27）

> 对应版本：v0.16.0 · 正式入口 https://augur.badhope.top

这份文档回答三个问题：**现在有什么、观星台与问事模块应该补什么、下一步按什么顺序做**。原则是先补「事实—视角—验证」主闭环，再补装饰与扩展；不把演示壳写成已有能力。

---

## 1. 现在有什么

| 模块 | 当前已落地 | 主要入口 |
| --- | --- | --- |
| 问事会诊 | 问题 + 领域 + 可选生辰/档案；安全网关前置；确定性排盘（八字/紫微/梅花）；两师盲测、各自本门读象；缺盘说明；**同一盘追问（最多 3 次，加密存储，仅自己可见）**；古籍引文回链；可验证断言；投票；只读分享；**本地 Canvas 脱敏分享长图（报告页与分享页均可导出）** | `/divine`、`/reading/:id`、`/s/:token` |
| 确定性排盘 | 子平八字、紫微斗数、梅花易数三套内核；真太阳时；历法干支（含当前/下一节气与交节时间）/ 今日一卦；**八字大运→十年流年时间轴、紫微十二宫大限时间轴、八字/紫微双盘结构对照**；保存与载入盘面 | `/chart`、`/api/today` |
| AI 会诊补充 | 可选的 Mastra Agent，4 个只读工具（八字/紫微/梅花/语料）；主备模型回退、超时/空返回降级、进程内 harness 观测与 7 例离线评测；未配置模型时全站本地运行 | `/api/consult`、`/admin` |
| 典籍与知识库 | 12 部公版古籍全文（约 187 万字）；繁简归一检索、分章阅读、命中定位；**书架匿名本机 / 登录后云端合并同步（收藏与最近阅读）**；**章节三色划线笔记（拖选、笔记弹窗、点划查看编辑、二次删除、本章笔记面板、加密保存）**；**跨书「我的笔记」总览（搜索含书名作者 / 书目 / 类型筛选、排序、改色编辑、删除、回原文定位、继续读最近章节、完整 Markdown 导出、1080px 摘录长图）**；13 条知识词条 / 6 大分类；引文逐条回原文核对 | `/library`、`/library/notes`、`/knowledge` |
| 应验簿与榜单 | 断言到期回填（已应验 / 未应验 / 说不清）、搜索筛选排序、逾期概览、**全站近 7 天到期 / 逾期提醒角标**；三位已启用先生公开榜单（ELO + 威尔逊下界，小样本明确标注） | `/ledger`、`/masters` |
| 个人与分享 | 邮箱密码注册登录；匿名 `tj_vid`；出生档案加密保存；问事记录筛选与只读分享管理；敏感数据 AES-256-GCM；**个人数据导出 JSON（含云端书架与章节笔记）与账号注销**（勾选 + 口令二次确认、事务清理、脱敏审计） | `/me`、`/login` |
| 摇签娱乐 | 16 支原创签文 + 梅花报数起卦；按主题/问法匹配签池与「可行一步」；不登录不存记录；可选问题过安全网关 | `/oracle` |
| 玄穹观星台 3D | 真实 Three.js 场景：7 层古铜铭文环、太极日食核心、观星台与双阁、青玉灵气带、云海/远山/星河；右侧今日天文历法 HUD，轮廓光随日主五行微调；无 WebGL / 减少动态偏好回退新场景实拍图 | `/` 首屏 |
| 内容与 SEO | 7 篇方法论文章；canonical / OG / `robots.txt` / 动态 `sitemap.xml`；公共内容页 SWR 缓存；认证预热；**全站速查（⌘K / /）实时检索十二部古籍全文，带高亮摘录、键盘导航与查看全部入口**；多级导航 | `/`、`/articles`、`/about`、任意页 `⌘K` |

---

## 2. 观星台 3D 模块：应有能力与本轮补齐

观星台不是贴图背景，而是首页的「第一眼说服力」：应当同时具备 **真实 3D 结构、可信材质、动态背景、物理响应、可交互、可降级**。

| 能力 | v0.4.0 之前 | v0.5.0 已补 |
| --- | --- | --- |
| 材质真实感 | Canvas 程序化底纹（古铜 1024×128、青石 512×256），金属缺少环境反射 | 2048×256 古铜 albedo + bump + roughness；2048×512 青石 albedo + bump；PBR 材质参数与各向异性过滤；加载失败保留程序化底纹 |
| 环境与背景 | 单层渐变 Shader 天空 + 星点 | 2048×1024 无缝星云全景穹顶（缓慢自转、渐显）；同一全景烘成 PMREM 环境贴图驱动金属/石材反射；保留原有渐变天空、星点、星座连线与旋涡星系 |
| 物理效果 | 只靠数学函数正弦摆动 | 檐角悬灯单摆（重力回复 + 阻尼 + 风扰 + 共振冲击）；中心引力实时积分环绕微粒（粘滞阻尼，点击获径向冲量）；灵气带沿法线行波；偶发流星；浑天仪/相机弹簧阻尼与甩动角动量 |
| 用户交互 | 仅鼠标视差 | 右侧观星区拖拽轨道旋转（松手弹性回正，甩动给环组角动量）；轻点触发「星盘共鸣」双脉冲环、日食增亮与悬灯摆动；竖排提示「拖动观星 · 点击共鸣」；移动端不干扰页面滚动 |
| 性能与可访问性 | 低配/移动端固定 30fps 与较低 DPR | v0.12.0 独立轻量 WebGL 档（低面数几何、半分辨率程序化贴图/星云、1x DPR、约 30fps、无高清全景与 PMREM）；按 `deviceMemory`/`hardwareConcurrency`/`saveData` 选择，高画质档 30 帧窗口平均 > 38ms 自动运行期降档；首帧后异步升级贴图不阻塞 3D 首现；无 WebGL / reduce-motion（优先）/ 上下文丢失回退新实拍图；历法 HUD 在 ≤1180px 隐藏 |
| 历法联动 | 只有静态交互提示 | v0.7.0：核心历法快照含当前/下一节气与交节时间；首页右侧 HUD 显示今日节气、四柱、日主五行、农历与下一节气；轮廓光随日主五行微调，交互提示并入 HUD |

本轮回退图由最终 3D 场景实拍重新生成（1600×1040 / 960×624，AVIF + WebP），不保留历史海报。

---

## 3. 问事与会诊模块：下一步应该补什么

| 优先级 | 能力 | 为什么需要 | 建议实现边界 |
| --- | --- | --- | --- |
| 已落地 v0.6.0 | 报告内「追问」 | 用户第一次问完常会接着问；现在只能重新发起一份新报告 | 围绕同一 `readingId` 追加一轮有限问答；继续走安全网关与引文核验；不覆盖原报告；标明本地规则 / AI 模式 |
| 已落地 v0.6.0 | 应验到期提醒 | 应验簿目前需要用户主动回来回填 | 站内未读提醒 + 可选邮件；不引入短信/IM 机器人；提供关闭入口；只提醒不替用户判定 |
| 已落地 v0.7.0 | 观星台历法联动 | 让 3D 场景与本平台「先算事实」定位真正连接 | 内核输出节气与交节时间；首页 HUD 显示今日节气、四柱、日主五行、农历与下一节气；3D 轮廓光按日主五行微调；窄屏隐藏 HUD |
| 已落地 v0.7.0 → v0.11.0 | 古籍书架、云端同步与章节划线笔记 | 典籍室已有全文与检索，但没有个人阅读痕迹，笔记也无法随账号留存 | v0.7.0 本机收藏与阅读进度；v0.11.0 登录后自动合并本机匿名书架并云端同步（失败本机兜底、登出清缓存）；章节拖选三色划线 / 写笔记 / 本章笔记抽屉 / 点划查看改色改笔记 / 二次确认删除；搜索高亮与划线同屏；服务端校验偏移与原文一致、重叠 409、每章 100 条 |
| 已落地 v0.8.0 | 排盘时间轴与合盘对比 | 排盘页已有单盘与保存，缺少长期结构视角 | 八字大运与十年流年时间轴（当前年高亮、流年十神）；紫微大限按岁排序并联动命盘宫位高亮；八字/紫微双盘结构并排（日主生克、四柱十神、同柱地支关系、五行计数差、命身宫、四化落宫、十二宫主星）；明确不做合婚评分与关系结论 |
| 已落地 v0.9.0 | 报告长图导出 | 现有打印 / PDF 与只读分享，社交分享成本仍偏高 | 客户端纯 Canvas 生成 1080px 玄穹夜空长图（问题、盘面摘要、两师断语/行动建议、可验证断言、古籍引文、站点署名与回查入口）；模型白名单组装，不含出生日期/时刻/经度/档案姓名；弹窗预览并保存 PNG；报告页与只读分享页均可用 |
| 已落地 v0.10.0 | 个人数据导出与账号注销 | 隐私闭环需要可携带、可删除 | 个人中心「数据与隐私」：导出账号名下档案/报告与追问/应验/票选/已存盘面为 JSON（解密后自有数据，不含内部列）；注销需勾选知晓并输入确认口令，事务内清理账号名下数据并写脱敏审计日志；管理员账号保护 |
| 已落地 v0.12.0 | 观星移动端轻量 WebGL 模式 | 低端手机回退静态图会失去交互 | 独立轻量档：低面数几何（环带 48 段/台座 32 段/星点 420/微粒 32/山脉减半）、半分辨率程序化贴图与星云天穹、不加载高清 PBR/全景大图与 PMREM、1x DPR、约 30fps、隔帧更新微粒与灵气带；按 `deviceMemory`/`hardwareConcurrency`/`saveData` 初始选择；高画质档由独立 rAF 帧率探针按 30 帧窗口监测，平均 > 38ms 自动运行期降档；`prefers-reduced-motion` 仍最优先回退静态图 |
| 已落地 v0.13.0 | 我的笔记：跨书划线总览 | 划线笔记只能按章查看，无法跨书回看、搜索或整理 | `GET /api/library/annotations` 无参跨书查询（`?book` / `?book&chapter` 仍可用），附章节展示标题、按更新时间倒序、上限 1000 并带 `truncated`；`/library/notes` 四项统计、多关键词搜索（原文 / 笔记 / 章节标题）、书目与类型筛选、最近更新 / 按书目排序，同步 URL；按书目分组卡片，支持编辑改色、二次确认删除与回原文 `?note=` 即时定位闪烁；空账号/未登录引导；移动端 4 列紧凑统计、单列卡片 |
| 已落地 v0.14.0 | 笔记整理与输出（Markdown / 摘录长图） | 笔记只留在站内，无法离线复习、打印或体面分享；搜书名找不到书内笔记 | 搜索扩展匹配书名 / 作者 / 朝代；「继续读」回最近落笔章节；按当前筛选与排序导出完整 Markdown（北京时间文件名、范围说明、多行原文/批注、颜色与回原文链接，全文不截断）；纯 Canvas 生成 1080px 玄穹夜空摘录长图（最多 12 条、每段 4 行，预览保存 PNG，弹窗 Esc/遮罩关闭）；无结果禁用导出；移动端按钮等宽排布 |
| 已落地 v0.15.0 | 全站速查 2.0：⌘K 典籍全文检索 | 原有速查只能搜页面 / 词条 / 书 / 文章标题，搜不到古籍正文与具体章节 | 输入 ≥2 字 220ms 防抖调用 `/api/library/search?limit=6`，在本地结果后追加「典籍全文 · N 条摘录」分组（最多 6 条高亮摘录 + 查看全部入口）；AbortController + 序号防竞态；加载 / 失败 / 空结果状态；键盘导航连续；点击直达章节 `?q=` 并定位 `search-hit`；移动端清空改文字胶囊；高亮工具抽取复用 |
| 已落地 v0.16.0 | 全仓质量审计与工具生态替换 | 跨模块检查工具站位、权限、状态码、读取口径与可访问性，并把可替换的手写轮子换成成熟生态 | `marked` + 安全渲染器替换手写 Markdown；`escape-html` / `escape-string-regexp` 统一转义；`posterCanvas` 合并两份长图工具并用原生 `roundRect`；`browser.ts` 统一剪贴板/下载；删除 `useTheme` 死代码；修 `limit=NaN`、应验簿全表读、未发布分类、导出缺章节标题、首页假数据兜底、文章/报告 404 状态；完整报告见 `docs/QUALITY-AUDIT.md` |

---

## 4. 本轮涉及文件

- `apps/web/app/components/HeroCosmos3D.vue`：高清贴图异步升级、PMREM 环境反射、星云穹顶、悬灯单摆、引力微粒、灵气带行波、流星、脉冲环、拖拽轨道、自适应降载。
- `apps/web/app/components/HeroCosmos.vue`、`apps/web/app/assets/css/xuanqiong.css`：竖排交互提示与回退样式。
- `apps/web/public/images/hero/*`：古铜 / 青石 PBR 贴图与星云全景（共约 266KB，首帧后异步加载）。
- `apps/web/public/images/hero-3d-fallback*`：由最终 3D 场景实拍生成的新回退图。
- `apps/web/tests/hero.test.ts`：新增贴图资源、环境反射与物理/交互回归检查。

### v0.16.0 新增

- `apps/web/app/utils/markdown.ts`、`components/ArticleBody.vue`：换用 `marked` 18 + 自定义安全 `Renderer`（原始 HTML 转义、仅允许 http(s)/mailto/站内相对链接、过滤危险图片地址），`ArticleBody` 改为单次 `v-html`；新增 `tests/markdown.test.ts` 4 项。
- `apps/web/app/utils/searchHighlight.ts`、`libraryAnnotations.ts`、`pages/library/[book]/[chapter].vue`、`server/routes/sitemap.xml.ts`：统一使用 `escape-html` / `escape-string-regexp`，删除手写转义与正则转义函数；更新 `search-highlight.test.ts` 断言。
- `apps/web/app/utils/posterCanvas.ts`、`reportPoster.ts`、`notesPoster.ts`：共享字体、`wrapPosterText`、圆角路径与 `canvasToPngBlob`；圆角优先原生 `roundRect`，无则回退 `arcTo`；新增 `tests/poster-canvas.test.ts` 3 项。
- `apps/web/app/utils/browser.ts`、`pages/articles/[slug].vue`、`pages/oracle.vue`、`pages/me.vue`、`pages/reading/[id].vue`、`pages/library/notes.vue`：`copyText`（带 textarea 降级与失败提示）与 `downloadBlob` 统一剪贴板/下载。
- `apps/web/app/app.vue`、删除 `composables/useTheme.ts`；`pages/index.vue` 首页统计无数据时显示占位、流程装饰圆点改为非交互元素；`pages/articles/[slug].vue`、`pages/reading/[id].vue` 补真实 404 状态。
- `apps/web/server/utils/query.ts`、`api/library/search.get.ts`、`api/ledger/index.get.ts`、`api/articles/index.get.ts`、`utils/account.ts`、`api/account/export.get.ts`、`routes/robots.txt.ts`：非法 `limit` 回退、应验簿按 `inArray` 取相关报告、文章分类仅统计已发布、账号导出笔记补 `chapterTitle`、robots 禁抓 `/library/notes`；新增 `tests/query.test.ts` 2 项。
- `docs/QUALITY-AUDIT.md`：记录审计方法、模块站位调整、保留不动的部分、真实浏览器巡检与交互结果、后续可选优化。

### v0.15.0 新增

- `apps/web/app/utils/searchHighlight.ts`：抽取 `escapeSearchHtml`、`escapeSearchRegExp`、`highlightSearchSnippet`（先转义片段与关键词，再注入 `<mark>`，防止片段 HTML 注入与正则特殊字符报错）；`pages/library/index.vue` 改为复用该函数。
- `apps/web/app/components/CommandPalette.vue`：新增 `CorpusHit`、全文检索状态（`corpusHits` / `corpusQuery` / `corpusLoading` / `corpusError` / 定时器 / AbortController / 请求序号）；`localSections` 与原 `sections` 合并为本地结果 + 「典籍全文 · N 条摘录」分组，末尾固定追加「在典籍阅览室检索『词』→」；`watch(query)` 触发 `scheduleCorpusSearch`（<2 字重置、≥2 字 220ms 防抖），`runCorpusSearch` 调 `/api/library/search?q&limit=6`；加载/错误/空结果模板；`subHtml` 渲染摘录高亮；关闭/Esc/卸载时 `resetCorpus()`；输入框占位与 aria 更新；移动端清空按钮新增 `.palette-clear-icon` / `.palette-clear-text`。
- `apps/web/app/components/SiteHeader.vue`：快速查找 aria-label 补充「典籍全文」。
- `apps/web/app/assets/css/nav.css`：新增 `.palette-item-snippet`（两行截断 + `<mark>` 高亮）、`.palette-corpus-status`（加载/错误提示）、移动端 `.palette-clear` 文字胶囊样式。
- `apps/web/tests/search-highlight.test.ts`（3 项：HTML/关键词转义、大小写与正则特殊字符高亮、空关键词纯转义）。
- 说明：`/api/library/search` 为既有公共只读接口（`cache-control: public, max-age=60`，q ≥2 且 ≤80 字、limit 1–60），本轮未新增服务端接口。

### v0.14.0 新增

- `apps/web/app/utils/libraryNotes.ts`：`filterNotes` 新增可选 `books` 让关键词匹配书名 / 作者 / 朝代；`NotesBookGroup` 新增 `latestChapterId`（按最近更新时间所在章节更新）。
- `apps/web/app/utils/notesExport.ts`：新增北京时间格式与文件名（`notesDateParts` / `notesMarkdownFilename` / `notesPosterFilename`）、`normalizeNotesOrigin`、`notesOriginalLink`、`buildNotesMarkdown`（按分组生成完整 Markdown，含导出时间/统计/筛选范围、多行引用、批注缩进、颜色标记、回原文链接）、`buildNotesPosterModel`（最多 12 条、统计与剩余数量）。
- `apps/web/app/utils/notesPoster.ts`：新增 `renderNotesPoster` 纯 Canvas 渲染器（1080px 宽、标题区域星点留白、朱砂印章、渐变标题、统计胶囊、三色分组卡片、引文摘录块、批注节选、页脚）；复用 `wrapPosterText` 逐字换行与省略；最大高度保护 10000px。
- `apps/web/app/components/NotesPosterExport.vue`：头部「生成笔记长图」按钮、Canvas 生成与忙碌/错误状态、长图预览弹窗、PNG 保存与 Esc/遮罩关闭、objectURL 清理。
- `apps/web/app/pages/library/notes.vue`：头部新增「导出 Markdown」与 `<NotesPosterExport>`（无结果自动禁用）；`downloadMarkdown` 按当前 `groups` 与 `activeFilterSummary` 下载 `.md` 并 toast；搜索占位与 aria 标签更新；「继续读」使用 `latestChapterId || firstChapterId` 并加提示。
- `apps/web/app/assets/css/xuanqiong.css`：移动端 `.notes-head-actions` 占满行宽、按钮按 50% 均分（第三个操作自动整行），无横向溢出。
- `apps/web/tests/notes-export.test.ts`（4 项：北京时间文件名、Markdown 全文、摘录模型 12 条上限与自定义上限、空模型）、`library-notes.test.ts`（书名/作者/朝代搜索与 `latestChapterId` 断言更新）。

### v0.13.0 新增

- `apps/web/server/utils/library-reader.ts`：新增 `loadChapterTitleMap(bookId?)`，由 book manifest 与 `cleanChapterTitle` 生成 `bookId/chapterId → 展示标题` 映射。
- `apps/web/server/api/library/annotations/index.get.ts`：`GET /api/library/annotations` 支持 `?book&chapter`（本章）、`?book`（全书）与无参（跨书全部）；单独 `?chapter` 缺 `book` 返回 400 `MISSING_PARAM`；按 `updatedAt desc, createdAt desc` 排序，查询上限 1000 条并返回 `{ annotations, total, truncated }`，每条附 `chapterTitle`。
- `apps/web/app/utils/libraryAnnotations.ts`、`apps/web/app/utils/libraryNotes.ts`：`ChapterAnnotation` 增可选 `chapterTitle`；新增纯函数 `filterNotes`（多关键词大小写不敏感匹配原文 / 笔记 / 章节标题 + 书目 + 类型）、`notesStats`、`chapterSortKey`、`groupNotesByBook`（按书目分组，`recent` / `book` 两种顺序与未知书目兜底）。
- `apps/web/app/pages/library/notes.vue`：新增「我的笔记」页面（`/library/notes`，noindex）；未登录/加载/失败/空账号/无结果状态；统计卡、搜索框、书目下拉、类型 chips、排序切换同步 URL；按书目分组双列卡片（三色边线 + 引文底纹）；编辑改色弹窗、二次确认删除弹窗、toast 与 Esc 关闭；空账号隐藏零值统计与筛选；路由 query 回填以支持前进后退。
- `apps/web/app/pages/library/index.vue`、`pages/library/[book]/[chapter].vue`：典籍页头新增「我的笔记 →」入口；章节页支持 `?note=<id>` 深链定位并高亮闪烁，笔记抽屉底部新增「查看全部笔记 →」带 `book` 过滤；`jumpToAnnotation` 改用即时滚动避免全局平滑滚动导致定位迟缓。
- `apps/web/app/utils/navigation.ts`：`canon` 组新增 `notes`（「我的笔记」，`/library/notes`）；新增 `EXCLUSIVE_CHILD_ROUTES = { '/library': ['/library/notes'] }`，在 `/library/notes` 只激活「我的笔记」；`FLAT_NAV` 增至 12 项。
- `apps/web/app/assets/css/xuanqiong.css`：新增 `.notes-*`、`.note-card*`、`.note-action-btn`、`.note-delete-card`、`.reader-notes-all` 等样式与 760px 以下移动端适配（4 列紧凑统计、单列卡片、工具区纵排）。
- `apps/web/nuxt.config.ts`：为 `/library/notes` 增加精确 routeRules（`swr: false` + `cache-control: private, no-store`），覆盖 `/library/**` 公共 SWR，避免登录私密页被公共缓存。
- `apps/web/tests/library-notes.test.ts`（4 项，含私密路由缓存边界检查）、`navigation.test.ts`（更新导航与互斥激活测试）。

### v0.12.0 新增

- `apps/web/app/utils/heroQuality.ts`：`resolveHeroQualityTier`（省流 / 内存 ≤4GB / 核心 ≤4 / 未知内存小屏触屏核心 ≤6 → `lite`）、`readHeroDeviceProfile`、`HERO_LITE_FRAME_INTERVAL=28`、`HERO_LITE_FPS_SAMPLE=30`、`HERO_LITE_FPS_THRESHOLD_MS=38`、`shouldEnableRuntimeLite`。
- `apps/web/app/components/HeroCosmos3D.vue`：接入 `qualityTier` / `runtimeLite`；轻量档几何分段 helper `seg`、纹理画布自动半分辨率且各向异性 1、省流材质不绑 bump、无点光源 frontWarm / 平台灯、低分辨率程序化星云天穹 `makeLiteNebulaTexture`、星点 420 / 亮星 10 / 微粒 32 / 流星 1 / 无星座连线 / 山脉采样 88→40 / 灵气带管段 160→64 / 日食与太极分段减半；高画质档跳过 `upgradeHeroTextures`；`data-quality` / `data-quality-reason` 标记（device / fps）；`perfProbe` 2.2s 稳定期后 30 帧窗口监测，超阈值 `applyRuntimeLite('fps')` 降 1x DPR、约 30fps、`scene.environment=null`、隐藏星系/星云穹顶/星座/流星/部分云雾，隔帧更新微粒与灵气带；`onResize` 通过 `pixelRatioCap()` 保持档位；`visibilitychange` 重置探针窗口；卸载清理探针。
- `apps/web/tests/hero-quality.test.ts`：新增 3 项（设备分档规则、帧率探针阈值、组件接入与 reduce-motion 优先级）。

### v0.11.0 新增

- `packages/db/src/schema.ts`、`packages/db/src/client.ts`：新增 `library_shelves`（用户主键、加密 payload、更新时间）与 `chapter_annotations`（id、用户、书目/章节 id、加密 payload、时间戳）及索引与幂等 DDL。
- `packages/shared/src/index.ts`：`LIBRARY_SHELF_LIMITS`、`LibraryShelfProgressSchema`、`LibraryShelfSchema`、`ANNOTATION_COLORS`、`ChapterAnnotationCreateSchema`、`ChapterAnnotationUpdateSchema`。
- `apps/web/server/utils/library-reader.ts`：章节规范文本归一（与前端 `normalizeChapterParagraphs` 一致）与章节存在性校验。
- `apps/web/server/api/library/shelf.get.ts`、`shelf.put.ts`、`annotations/index.get.ts`、`annotations/index.post.ts`、`annotations/[id].patch.ts`、`annotations/[id].delete.ts`：书架读写与划线笔记 CRUD；偏移/原文一致性校验、服务端重叠 409、每章 100 条上限、登录与所有权校验。
- `apps/web/server/utils/account.ts`、`apps/web/server/api/me.get.ts`、`apps/web/app/pages/me.vue`：个人数据导出新增 `libraryShelf` 与 `annotations` 及计数；注销事务清理两表并写脱敏审计；`owned.annotations` 供注销确认弹窗展示；个人中心导出提示与说明更新。
- `apps/web/app/utils/libraryShelf.ts`、`apps/web/app/composables/useLibraryShelf.ts`：新增归属 key、`mergeLibraryShelf` 合并函数；匿名本机书架与登录后首次合并迁移、350ms 防抖云同步、失败重试、登出清理账号本机缓存。
- `apps/web/app/utils/libraryAnnotations.ts`、`apps/web/app/pages/library/[book]/[chapter].vue`、`apps/web/app/pages/library/index.vue`、`apps/web/app/assets/css/xuanqiong.css`：段落偏移选区、搜索/划线共存渲染、选区浮条（桌面浮层/手机底部条）、仅划线/写笔记弹窗、划线查看编辑与二次确认删除、本章笔记抽屉、移动端底部弹层、书架同步状态标签与重试。
- `apps/web/tests/library-annotations.test.ts`（7 项）、`library-shelf.test.ts`（新增合并测试）、`platform.test.ts`（新增书架与划线契约测试）。

### v0.10.0 新增

- `packages/shared/src/index.ts`：新增 `ACCOUNT_DELETE_CONFIRM`（`注销我的账号`）与 `AccountDeleteSchema`。
- `apps/web/server/utils/account.ts`：`buildAccountExport` 组装账号名下数据（解密档案/报告/盘面与追问、应验、票选、分享状态与计数；不含 `visitorId` / `voterKey` / `matchEnc` 等内部列）、`logAccountAudit`、`assertAccountDeletable`（管理员/站长/环境管理员 403）与 `deleteAccountData`（事务内清理 + 脱敏审计日志）。
- `apps/web/server/api/account/export.get.ts`、`apps/web/server/api/account/delete.post.ts`：导出与注销接口；注销口令不一致返回 400 `CONFIRM_REQUIRED`。
- `apps/web/server/api/me.get.ts`：返回 `owned` 账号名下计数，供注销确认弹窗展示准确的删除范围（不含当前设备匿名记录）。
- `apps/web/app/pages/me.vue`、`apps/web/app/assets/css/xuanqiong.css`：个人中心「数据与隐私」双卡、导出下载与计数提示、注销二次确认弹窗（勾选 + 口令）、注销完成提示条与移动端适配。
- `apps/web/tests/platform.test.ts`：新增注销确认口令 schema 测试（完全匹配才通过）。

### v0.9.0 新增

- `apps/web/app/utils/reportPoster.ts`、`tests/report-poster.test.ts`：脱敏长图模型组装、逐字换行/省略、Canvas 绘制与 PNG 输出（1080px 宽）。
- `apps/web/app/components/ReportPosterExport.vue`、`pages/reading/[id].vue`、`pages/s/[token].vue`、`assets/css/xuanqiong.css`：生成按钮、长图预览弹窗、保存 PNG 与移动端适配。

### v0.8.0 新增

- `packages/core/src/core/relations.ts`、`packages/core/tests/relations.spec.ts`：五行生克、天干十神、天干五合、地支六合 / 六冲 / 相害 / 同支。
- `packages/core/src/core/baziTimeline.ts`、`packages/core/tests/bazi-timeline.spec.ts`：把大运展开为十年流年（lunar-typescript `LunarYear` 取干支，天干十神对日主）。
- `packages/core/src/core/compare.ts`、`packages/core/tests/compare.spec.ts`、`packages/shared/src/index.ts`：`compareBazi` / `compareZiwei` 与 `ChartCompareSchema`。
- `apps/web/server/api/charts/bazi.post.ts`、`compare.post.ts`：八字响应附带时间轴；合盘双盘接口（八字 / 紫微）。
- `apps/web/app/utils/chartTypes.ts`、`chartTimeline.ts`、`tests/chart-timeline.test.ts`：前端盘面/对照类型与紫微大限时间轴。
- `apps/web/app/components/ChartBaziTimeline.vue`、`ChartZiweiTimeline.vue`、`ChartCompareResult.vue`、`pages/chart.vue`、`assets/css/xuanqiong.css`、`utils/navigation.ts`、`tests/navigation.test.ts`：排盘页两个时间轴与合盘对比页签、导航入口和响应式样式。

### v0.7.0 新增

- `packages/core/src/core/ganzhi.ts`、`packages/core/tests/ganzhi.spec.ts`：历法快照新增当前/下一节气与交节时间。
- `apps/web/app/components/HeroCosmos3D.vue`、`HeroCosmos.vue`、`apps/web/app/pages/index.vue`、`xuanqiong.css`：观星台右侧今日天文历法 HUD、日主五行轮廓光联动、交互提示并入 HUD。
- `apps/web/app/utils/libraryShelf.ts`、`composables/useLibraryShelf.ts`、`pages/library/index.vue`、`pages/library/[book]/[chapter].vue`、`tests/library-shelf.test.ts`：本机书架收藏与最近阅读进度。

### v0.6.0 新增

- `packages/db/src/schema.ts`、`packages/db/src/client.ts`：新增 `reading_followups` 表与幂等 DDL。
- `packages/shared/src/index.ts`：新增 `FollowUpCreateSchema`（2–200 字、领域可选白名单）。
- `apps/web/server/utils/readings.ts`、`apps/web/server/api/readings/:id/followups.get.ts|post.ts`：同一盘追问读写、权限、安全网关、3 次上限与加密入库。
- `apps/web/app/pages/reading/[id].vue`、`xuanqiong.css`：追问区、追问表单与双师紧凑回答卡片；只读查看时隐藏表单。
- `apps/web/server/api/ledger/summary.get.ts`、`apps/web/app/composables/useLedgerReminder.ts`、`SiteHeader.vue`、`MobileDrawer.vue`、`ledger.vue`、`nav.css`：全站到期 / 逾期提醒角标。

---

## 5. 验收口径

- `npm run check`：类型检查、边界门禁、单元测试、内容门禁、Web/Agent 构建全部通过。
- 真实浏览器桌面（1440×900 / 1600×1040）与移动端（390×844）验证：3D 正常就绪、高清贴图全部 200、0 console error、移动端无横向溢出。
- 帧间与交互验收：连续帧像素不同；点击触发脉冲环/增亮；拖拽后观察视角变化并弹性回正。
- v0.7.0：首页 HUD 正确显示节气 / 四柱 / 日主 / 农历 / 下一节气且不遮挡；章节收藏与继续阅读落 localStorage，刷新后保留；跨端 304 项测试与构建通过。
- v0.8.0：八字大运点击切换、流年点击切换与当前年高亮；紫微大限点击联动命盘宫位高亮；合盘八字/紫微切换、修改甲方生辰重排后结果更新；桌面与 390/420px 移动端无横向溢出；共 316 项测试与构建通过。
- v0.9.0：报告页与只读分享页均可生成 1080×约 3900 脱敏长图并下载 PNG；模型 JSON 不含出生日期/时刻/经度/档案姓名；预览弹窗桌面与 390px 手机端无溢出；共 322 项测试与构建通过。
- v0.10.0：桌面与 390px 手机端个人中心「数据与隐私」卡片与注销弹窗无横向溢出；导出 JSON 含档案/报告/追问/应验/票选/盘面计数且不含 `visitorId` / `voterKey` / `matchEnc` 等内部列；注销按钮在勾选知晓且口令完全等于「注销我的账号」前保持禁用；注销后数据库账号名下各表清空、`audit_logs` 有 `account.export` / `account.delete` 且不含邮箱/生日 PII、旧会话/旧密码/旧分享链接失效；共 323 项测试与构建通过。
- v0.11.0：匿名书架仅本机且选中正文弹出登录提示；登录后本机匿名收藏/进度自动合并上云，第二设备同账号拉取书架并新增收藏后第一设备刷新可同步；章节拖选创建青玉/朱砂/鎏金划线（仅划线或写笔记）、搜索命中与划线同屏、点击划线查看改色改笔记、二次确认删除、本章笔记面板跳转均通过；服务端重叠返回 409、非法偏移 400、未登录 401、他人 PATCH/DELETE 404；导出包含 `libraryShelf` 与 `annotations`，注销后 `library_shelves`/`chapter_annotations` 清空；桌面 1440 与手机 390 无横向溢出，共 333 项测试与构建通过。
- v0.12.0：高配桌面初始 `data-quality=high` 并加载 6 张高清 PBR/星云贴图；`deviceMemory=4` 的 390px 触屏设备初始 `data-quality=lite`、`qualityReason=device`、1x 画布（390×470），不请求任何 `/images/hero/` 高清大图，场景仍可动画；模拟重帧时高画质档自动降为 `data-quality=lite`、`qualityReason=fps`，画布像素比 1.15→1、仍持续动画；`prefers-reduced-motion` 低内存设备仍直接回退 `hero-3d-fallback` 静态图且无 3D canvas；四种模式均 0 console error、无横向溢出；共 336 项测试与构建通过。
- v0.13.0：API 无参跨书返回全部 4 条带章节标题、`?book=suwen` 返回 3 条、单独 `?chapter=ch1` 返回 400；桌面 `/library/notes` 统计 `[4,2,2,2]`、按书目分组、搜索 / 书目 / 有批注 / 仅划线筛选与 URL 同步、按书目 / 最近更新排序、卡片编辑改色、二次确认删除均通过；「回原文定位 →」跳转 `?note=<id>` 后 toast「已定位到本章划线」、高亮 `is-flash` 且目标确实滚入视口；章节笔记抽屉底部「查看全部笔记 →」带 `book=suwen` 过滤；「我的笔记」导航独占激活；390px 手机端空账号引导与已登录 3 卡页面均无横向溢出、0 console error；共 340 项测试（core 221 / web 93 / agent 26）与构建通过。
- v0.14.0：搜索书名 + 原文（「素问 居處」）命中 1 条；按筛选导出 Markdown 含「当前范围：关键词「素问 居處」」与回原文链接；按书目排序导出全部 4 条为完整 `.md`（文件 `augur-notes-2026-12-28.md`，长批注结尾未截断、素问在梅花易数之前）；完整长图 1080 × 1916、保存 PNG 约 1.9MB，筛选《梅花易数》长图 1080 × 887；Esc 关闭预览；无结果时两个导出按钮均禁用；390px 头部按钮 2+1 排布、页面与长图弹窗均无横向溢出、0 console error；共 344 项测试（core 221 / web 97 / agent 26）与构建通过。
- v0.15.0：打开速查输入「用神」：本地 2 条 + 典籍全文 6 条摘录（每条 1 个 `<mark>`）+ 查看全部，共 9 项；方向键从本地词条切到首个典籍摘录；点击摘录跳转 `/library/sanming-tonghui/ch19?q=用神` 并出现 6 个 `search-hit` 与命中导航；「歧伯」无本地结果时只显示「典籍全文 · 6 条摘录」且不出现空态，点查看全部到 `/library?view=search&q=歧伯` 得 30 条命中与 30 个高亮；Esc 关闭再开重置为目录；单字「道」0 次全文请求；无结果 `zzzzzz` 显示空态；模拟 700ms 延时可看到加载态、恢复后 6 条摘录；模拟 500 显示「典籍全文检索暂时不可用」与回到目录/去问事退路；390px 面板 390×844、正文可滚动、0 横向溢出、0 console error；共 347 项测试（core 221 / web 100 / agent 26）与构建通过。
- v0.16.0：`npm run check` 通过 356 条单测（core 221 / web 109 / agent 26）与 Web/Agent 构建；26 个桌面页面巡检 0 破图、0 非预期 console error、站内链接 0 失效，390px 12 个页面 0 横向溢出；真实点击验收覆盖首页示例→问事→报告→追问→分享长图、排盘四页签、摇签、典籍检索、⌘K 速查、文章 Markdown、章节划线定位、笔记编辑/长图/Markdown 下载、账号 JSON 导出（含 `chapterTitle`）、普通用户访问 `/admin` 仅权限空态、移动抽屉；`/articles/*` 与 `/reading/*` 不存在返回真实 404；`/api/library/search?limit=abc` 回退 30、`limit=0`→1；旧 `useTheme` 与重复转义/Canvas/剪贴板实现已删除。
- `--disable-webgl` 与 `prefers-reduced-motion` 回退新实拍图，不出现旧资源请求。

# Augur AI 会诊对标总计划书（Master Plan）

> 当前版本：v2.3.0（2026-12-31；旧 NDJSON 路由与代理已移除，只保留 UIMessage Stream）· 线上入口 <https://augur.badhope.top>
> 参考仓：`references/augur-fusion/`（12 个浅克隆，仅本地参考，不入库）
> 定位：本文件是 Augur AI 会诊后续迭代的**唯一真源**。以后每轮直接按第 3 节执行队列取第一个未勾选项推进，不需要用户再回复「继续」。

---

## 0. 先说结论：学完没有？

**主干已经学完，但不能说全部学完。**

- 已学完并落地：AI SDK v7 UIMessage Stream / `@ai-sdk/vue` `useChat`、思考块、工具复核卡、停止/复制/重试、多轮追问与编辑重发、证据清单与上下文预算、服务端加密持久化、引用追问、模型偏好、反馈、Markdown/JSON 导出、语音输入、语音朗读、回到最新、回答版本分支（branch picker）。
- v1.10.0 已用自有项目复用补齐两项：流式追问排队（M1-06，复用 Badseed 运行中排队）与只读会诊快照分享（M3-01，复用 Badseed 只读分享设计）。
- **v2.0.0 已把第 4 节全部 31 项完成（31/31，剩 0 项）**：官方 `@mastra/ai-sdk` `handleChatStream` 双通道 PoC（M1-01）、发送幂等与软限流（M1-02）、断线恢复（M1-03）、上下文预算强制压缩（M1-04）、模型健康冷却（M1-05）、重新生成失败回滚（M1-07）、会话内查找（M2-01）、长回答大纲（M2-02）、快捷改写（M2-03）、引用增强（M2-04）、TXT/MD 附件（M2-05）、摘要标签（M2-06）、多标签同步（M2-07）、移动快捷条（M2-08）、可打印 HTML 与全版本导出（M3-02）、`/me` 会诊记录管理（M3-03）、清空撤销（M3-04）、后台观测（M4-01）、黄金评测 20 例（M4-02）、Playwright E2E（M4-03）、性能优化（M4-04）、无睑碍与焦点陷阱（M4-05）、安全审计（M4-06）、依赖评估（M4-07）、Prompt 版本化与 A/B（M5-01）、帮助与隐私说明（M5-02）、脱敏反馈复盘队列（M5-03）、最终收口（M5-04）。
- **v2.1.0 回答「学完没有？其他项目」**：12 个参考仓主干能力已全部吸收或明确划界（核对见第 7 节）；另对自有项目做第二轮审计，从 Badseed 吸收双模型对照（K2）、草稿持久化与离开保护（K3）、长期记忆思路（K4），从 Astra 吸收模型实测表现（K1），从 StudyFlow 吸收长期背景思路（K4），全部实现并上线。参考仓未吸收项均属产品边界外（工具审批/写操作、多会话侧栏、生成式 UI 卡片、Realtime 语音通话等），不是遗漏。
- 所有“还剩什么”全部进入本计划书；后续如继续迭代，直接在本文件第 4 节追加新条目并按同一规则自主推进。

---

## 1. 参考仓覆盖矩阵（12 个参考仓 → 落地与剩余）

| 参考仓 | 已借鉴并落地（v1.6–v1.9.1） | 计划中继续吸收 | 许可边界 |
| --- | --- | --- | --- |
| `vercel-ai` | AI SDK v7 UIMessage Stream、SSE 心跳、UIMessage parts、`useChat` | 可恢复流（M1-03）、传输层幂等（M1-02） | Apache-2.0 |
| `mastra` | 4 只读工具 Agent、主备模型回退、隐藏推理计数、harness 指标、`@mastra/ai-sdk` 依赖已装 | `handleChatStream` 官方直连 PoC（M1-01）、可恢复流评估（M1-03） | Apache-2.0（`ee/` 不动） |
| `vercel-chatbot` | reasoning 自动开合 + shimmer、tool 状态卡、model-selector（模型偏好）、suggestion chips | 附件背景资料（M2-05）、会话摘要标题（M2-06） | Apache-2.0 |
| `nuxt-chat-vue` | `useChat` 状态机、MessageActions 复制/点赞点踩、编辑重发、DictateButton 语音输入、UIMessage 落库结构 | 追问排队（M1-06）、可见性/只读快照评估（M3-01）、自动标题（M2-06） | MIT |
| `iztro` | 编辑上一条并重发、流式忙状态、会话工作台交互 | 队列表单、重新生成失败回滚（M1-07） | MIT |
| `assistant-ui` | 部件化消息、工具卡、branch picker（回答版本分支） | branch/action bar 细节对照补充、无障碍交互（M4-05）；`@assistant-ui/vue` 0.0.10 只评估不引生产依赖（M4-07） | MIT / Apache-2.0 |
| `copilotkit` | 生成式 UI 思路参考 | 只读工具审批是否需要（结论仍是不需要写操作审批）；`@copilotkit/vue` 重 peer 只评估（M4-07） | MIT |
| `ag-ui` | 事件模型参考（当前保持 AI SDK UIMessage Stream） | 事件字段对齐审计（M4-06 / 文档） | MIT |
| `langchain-agent-chat-ui` | 线程与工具折叠布局参考 | 会话内查找（M2-01）、长回答大纲（M2-02）、附件/队列参考 | MIT |
| `mingyu` | 证据清单与提示词预算（先算后提示、证据可见） | 上下文压缩策略（M1-04）、Prompt 版本化（M5-01） | MIT |
| `numerologist-skills` | 排盘步骤与审计口径参考 | 黄金评测集题目扩充（M4-02） | 参考规则不复制代码 |
| `taibu` | QuoteSelection 引用追问、ConversationExportDialog 导出弹窗、JumpToLatest 回到最新 | 可打印 HTML 导出（M3-02）、虚拟列表性能（M4-04）、分享菜单（M3-01 只读快照） | **AGPL-3.0 根应用只参考交互与结构，不复制代码** |
| **Badseed（自有项目）** | v1.10.0 复用：运行中追问排队 outbox（M1-06）、只读会话分享 TTL/撤销/显式确认（M3-01） | 语音/STT 细节（M2-08）、会话内搜索（M2-01）、分享菜单（M3-01 后续增强） | 自有项目，可直接参考并按 Augur 命名/脱敏重写 |

---

## 2. 当前已交付基线（v2.0.0）

- [x] v1.6.0 AI SDK v7 UIMessage Stream SSE + 心跳、`@ai-sdk/vue` `useChat`、隐藏思考块、工具复核卡、停止/复制/重新会诊、会话缓存
- [x] v1.7.0 多轮 AI 追问、编辑最后追问重发、追问建议、证据清单与上下文预算面板、服务端加密持久化（`ai_consults`，跨标签恢复 0 重复请求）、复制全文
- [x] v1.7.1 修复 `.agent-box` 装饰光环导致的横向滚动裁切（`overflow: clip` + 回归断言）
- [x] v1.8.0 选中文字引用追问、模型偏好选择（`/api/consult/models` + `model` + `orderStreamAgents`）、每轮「复制/有用/需要改进」反馈、Markdown/JSON 导出弹窗、中文语音输入、回到最新、移动端表单两列
- [x] v1.8.1 修复导出弹窗被 `.poster-modal-body` 覆盖成三栏、引用浮钮视口外保护
- [x] v1.9.0 回答版本分支（branch picker，历史/最新可切换、最多 8 版/组、16 组、450KB 加密持久化）、中文语音朗读（Markdown 清洗、中文语音、自动停止）
- [x] v1.9.1 修复分支切换丢失未选中版本反馈问题（反馈保留集合纳入 branches 所有版本 id）
- [x] v1.10.0 流式追问排队（M1-06，复用 Badseed 排队设计，最多 3 条可取消/清空自动串行发送）+ 只读会诊快照分享（M3-01，独立 `acs_*` 令牌/加密脱敏快照/TTL/撤销/显式确认/`/consult/s/:token` 只读页，不含出生日期与账号信息）
- [x] v2.0.0 全计划收口（31/31）：官方 `@mastra/ai-sdk` `handleChatStream` 可切换通道 + 默认适配层保留、滑动窗口限流与幂等、断线恢复与 8 秒撤销、上下文预算压缩、模型健康冷却、查找/大纲/改写/引用/附件/摘要/多标签/移动快捷条、可打印 HTML 与全版本导出、`/me` 会诊管理与清空、后台观测与脱敏反馈复盘、黄金评测 20 例、Playwright E2E 15 项、Markdown 渲染缓存与异步弹窗、焦点陷阱与 aria-live 节流、Prompt v1/v2 与 A/B。
- [x] v2.1.0 跨项目吸收第二轮（K1–K4）：Astra 模型实测表现进入模型下拉与后台；Badseed 双模型对照会诊（并发流式并排、错误隔离、不覆盖当前会诊）；Badseed 草稿持久化与流式离开保护；Badseed Memory/StudyFlow 长期记忆落地为本机「长期背景速记」（随会诊进入 context 与证据面板，不进公开快照）。
- 当前质量：`npm run check` **433 tests（core 221 / web 151 / agent 61）** + typecheck + 边界/内容门禁 + build；本地黄金评测 20/20、本地 Playwright E2E 15/15、v2.1.0 本地验收 22/22、后台/清空额外验收 14/14；线上 smoke 11/11；三端同步 + GZ 源站部署。

---

## 3. 自主推进规则（避免再让用户回复「继续」）

1. **唯一真源**：每轮先读本文件，取第 4 节队列中**优先级最高、依赖已满足的第一个未勾选项**直接开工；不要重新问用户「要做哪项」「要不要继续」。
2. **不擅自后置**：任何计划内模块不得未经用户同意改为「后置/暂缓/等确认」；若技术评估后不合入生产依赖，也必须完成评估报告并把结论写入本计划（例如 M4-07）。
3. **单轮闭环**：每项完成需同时满足第 5 节 Definition of Done，完成后把 `[ ]` 改 `[x]`、在第 6 节追加记录，并继续下一项；若本轮仍有上下文/时间，直接继续取下一项。
4. **只在该停时停**：只有遇到真实外部阻塞（无权限、真实账号/付款/实名、上游服务长期不可用）或不可逆隐私决策时才向用户提问；安全默认已写在各条目里，按默认执行。
5. **版本节奏**：每个可交付批次升一次语义化版本（如 v2.0.0 / v2.1.0 / v2.2.0），同步 GitHub / Gitee / GitCode 三端、tag + Release、部署腾讯云源站（经 hk2 OpsHub 隧道；HK 反代不动）、线上真实模型/真实页面验收并截图。
6. **红线**：不把参考仓/测试数据/密钥/env/用户隐私写进公开仓；taibu 只参考不复制；不引入未经评估的重型生产依赖；AI 会诊记录默认不公开，只读快照必须显式确认且可撤销。
7. **复用自有项目优先（用户补充指示）**：开工前先检索自有项目（Badseed / Augur 其他模块等）是否已有同类实现，有则按 Augur 命名、数据结构与脱敏边界改写复用（不重复造轮子、不照抄站外代码）；本轮 M1-06/M3-01 已复用 Badseed 排队与只读分享设计，后续 M2/M3 继续先查自有实现。

---

## 4. 全部待办队列（共 31 项 · 已勾选 31 · 剩 0 项 · v2.0.0 全部完成）

> 优先级：P0 = 下一批立即做；P1 = 核心体验补强；P2 = 观测/质量/收尾。版本号是建议批次，可按完成顺序微调；每项都已给出验收标准。

### M1 · 协议、可靠性与模型层（P0）

- [x] **M1-01 官方 `@mastra/ai-sdk` `handleChatStream` 直连 PoC 与双通道开关**（建议 v2.0.0）
  - 做法：保留现有 `ui-stream.ts` 适配层为默认；用 `@mastra/ai-sdk` 的 `handleChatStream`/`toAISdkStream` 建一条可切换通道（环境变量 `AUGUR_CONSULT_PROTOCOL=adapter|mastra`），把安全网关、排盘/两师/古籍、主备回退、隐藏推理计数、本地 fallback 保留在外层或在 Mastra 侧等价实现。
  - 验收：对同一问题两种通道输出等价（文本/工具/证据/预算/done 元数据）；fake stream 单测 + 线上真实模型 PoC；明确记录是否切换默认及原因；不破坏 `/api/consult/stream` 兼容。
- [x] **M1-02 发送幂等与防重复提交**
  - 做法：同 `messageId`/`trigger`（或 client request id）短窗幂等；流式中前端禁用重复提交并提示队列/等待；服务端按访客/账号做软限流（如同会话 10 秒 3 次、429 标准错误包），不影响正常追问。
  - 验收：连点/并发重复请求不会产生重复消息或重复计费；429 显示中文可读提示；单测覆盖幂等键与限流窗口。
- [x] **M1-03 断线续传 / 可恢复流评估与落地**
  - 做法：评估 AI SDK v7 / Mastra 可恢复流（resumable stream）与 `useChat.resumeStream`；若依赖过重，落地客户端「失败后恢复当前轮」：保留已生成片段、按消息 id 重新请求并合并/替换，不重复计费；提供状态提示与取消。
  - 验收：模拟网络中断 3–5 秒后自动/手动恢复，不丢正文、不重复追加；刷新后从服务端或流缓冲恢复；记录方案与限制。
- [x] **M1-04 上下文预算强制压缩与降级说明**
  - 做法：历史超过 8 条或字符/token 估算超阈值时，对更早历史做摘要压缩（确定性截断/要点合并，不额外调付费模型）；工具输出/古籍片段超长按预算裁剪；`budget` 记录压缩前/后字符与是否触发压缩，证据面板展示。
  - 验收：构造超长多轮+工具输出用例，prompt 不超预算、证据面板显示「已压缩/已截断」；单测覆盖压缩函数与预算边界。
- [x] **M1-05 模型健康探测、失败冷却与恢复提示**
  - 做法：Agent 维护候选模型冷却表（失败后冷却 60s，期间优先跳过，自动/定时探活恢复）；`/health` 与 `/api/consult/models` 返回 `status: ready|cooldown|unknown` 与 `cooldownUntil`；前端模型下拉标注「冷却中」，meta 返回实际尝试顺序/回退来源；支持「强制重试该模型」。
  - 验收：模拟主模型失败后自动走备用并在冷却期直接跳过主模型；冷却到期恢复；前端下拉状态可见；单测 + 线上真实模型验证。
- [x] **M1-06 流式期间追问排队**（v1.10.0，复用 Badseed Chat 运行中排队设计）
  - 做法：流式中仍可输入/提交，进入待发队列（显示「待发送 N 条 · 单条取消/清空」）；当前轮完成（`useChat` 回到 `ready`）后自动按顺序发送队列首条；停止生成/重新会诊/编辑重发清空队列并提示；最多 3 条，不做 sessionStorage 持久化（产品边界：刷新后服务端只保留已发送消息）。
  - 验收：流式时提交两条，首条完成自动发下一条且顺序正确、可取消/清空；不产生并发重复消息；纯函数单测 + 本地 Playwright 验收通过（`local-v1100-queue.png`）。
- [x] **M1-07 重新生成失败回滚旧回答**
  - 做法：`regenerateAiAnswer` 归档当前回答后，若新流失败且未产生新 assistant 内容，自动把归档的最近一版恢复到消息列表并保留错误提示；分支表不丢版本。
  - 验收：模拟模型全失败/网络错误，旧回答仍在且可重试；单测或 Playwright 模拟失败路径验收。

### M2 · 交互与内容增强（P1）

- [x] **M2-01 会话内查找**
  - 做法：AI 会诊区增加「查找」按钮与 Ctrl/⌘+F（仅焦点在会诊区或使用自定义快捷键时接管），输入关键词高亮所有匹配的当前可见文本、显示 `N/M` 命中计数、上一个/下一个滚动定位、Esc 关闭；不影响浏览器原生查找的其它页面。
  - 验收：桌面/移动可打开、命中计数与高亮正确、定位滚动不遮挡头部；Playwright 验收 + 纯函数测试。
- [x] **M2-02 长回答大纲与段落跳转**
  - 做法：从 Markdown h2/h3 生成折叠大纲（桌面侧边或答案顶部 chips，移动抽屉）；点击平滑滚动到对应标题；长回答（>1200 字）默认折叠次要段落或提供「展开全部」。
  - 验收：真实模型长回答生成大纲且点击定位准确；移动端不溢出；a11y 键盘可用。
- [x] **M2-03 快捷改写预设**
  - 做法：最新回答操作条或追问区增加四个预设：「更简洁」「更展开」「列成行动清单」「只留验证点」；以受控追问/系统指令对当前回答重新生成（沿用药师/盘面证据与分支机制，生成新版本而不是覆盖），记录 `rewriteMode` 到 evidence/meta。
  - 验收：四种模式输出风格明显不同且保留事实/古籍边界；进入分支版本可切回原回答；线上真实模型验收。
- [x] **M2-04 引用能力增强**
  - 做法：引用来源从「仅当前回答段落」扩展到证据面板、工具复核卡、历史任意轮回答；引用卡片标注来源（第 N 轮 / 证据-古籍 / 工具名）；支持一次合并多条引用（上限与 1000 字保护共用）。
  - 验收：从证据/历史轮选中能引用且气泡显示来源；多条引用格式正确；单测 + Playwright。
- [x] **M2-05 背景资料文本附件**
  - 做法：追问区增加 TXT/MD 文件选择（≤20KB、仅提取纯文本、安全扫描/长度限制，拒绝二进制/超限）；摘要/token 预算纳入附件；附件以文本片段附在 context（或随消息持久化），在证据面板展示「附件：文件名（N 字）」；不引入 PDF 解析依赖，PDF/图片提示不支持。
  - 验收：上传 TXT/MD 后模型能引用附件内容；超限/非法文件中文错误；隐私说明清楚；单测 + Playwright。
- [x] **M2-06 会话摘要与主题标签**
  - 做法：首轮会诊完成后，从问题+回答确定性提取短标题（≤18 字）与 2–4 个主题标签，显示在 AI 会诊头部/状态行；不额外调用模型；支持导出与快照引用。
  - 验收：中文标题截断自然、无敏感信息；纯函数测试覆盖；页面刷新稳定（可存于缓存/派生）。
- [x] **M2-07 多标签页实时同步**
  - 做法：`BroadcastChannel('augur-ai-consult:<readingId>')` 广播消息/反馈/分支更新；同源多标签页实时刷新状态并避免“旧标签页防抖保存覆盖新状态”（接收方更新版本号/跳过旧写入）；不支持时静默降级。
  - 验收：双标签页打开同一报告，在一侧投票/切分支/追问，另一侧 1 秒内同步且无覆盖回退；Playwright 验收。
- [x] **M2-08 移动端长按引用与底部快捷条**
  - 做法：移动端长按选择文本兼容系统选择菜单，显示「引用追问/复制」浮动条；追问输入聚焦时底部快捷条（语音/发送/引用提示）避让安全区与移动底栏；横屏/小屏巡检。
  - 验收：390×844、360×740、横屏无溢出；触控选中可引用；Playwright 移动模拟验收。

### M3 · 持久化、分享与账号（P1）

- [x] **M3-01 只读会诊快照分享（显式 opt-in）**（v1.10.0，复用 Badseed 只读会话分享设计）
  - 做法：默认关闭；用户显式二次确认后生成独立随机 `acs_*` 令牌快照（`GET/POST/DELETE /api/readings/:id/ai-consult/share`，一报告一快照、重新生成即替换旧快照）；快照默认只保留当前选中版本的问答正文、模型/耗时元信息与工具名/状态，**不含出生日期/用户 id/访客 id/反馈/分支历史/隐藏推理/工具 input/output**；可选 `includeEvidence` 仅带盘面事实、古籍片段与预算，不带两师生辰摘要/上下文；只读页 `/consult/s/:token`（`noindex, nofollow, noarchive`、`private, no-store`、无追问输入、无写入 API、robots 屏蔽）；数据库新增 `ai_consult_shares` 表（幂等 DDL）、账号导出元数据/注销事务清理并计数；支持二次确认撤销。
  - 验收：默认不分享；生成后匿名可读、撤销后 404；不泄露内部列/出生日期/visitorId；缓存头正确；单测 + 本地与线上 v1.10.0 Playwright 验收通过（`local-v1100-share-*.png`、`online-v1100-share-*.png`）。
- [x] **M3-02 导出增强：可打印 HTML 与全版本导出**
  - 做法：导出弹窗增加「下载 HTML（可打印/另存 PDF）」，使用独立打印样式模板（复用现有 Markdown 渲染与清洗）；新增「导出全部历史版本」选项（JSON 含 branches，Markdown 按版本分节）；文件大小上限与客户端生成。
  - 验收：HTML 在桌面/打印预览排版正常、无脚本注入；全版本导出包含 v1/v2；下载文件名按北京时间；单测 + Playwright。
- [x] **M3-03 `/me` AI 会诊记录管理**
  - 做法：新增 `DELETE /api/readings/:id/ai-consult`（本人/访客可删，加密记录与反馈/分支一并删除）；`/me` 报告列表展示 AI 会诊状态（轮数/分支数/反馈数/更新时间/占用字节估算），支持单份清空并二次确认；账号导出含 branches 验证。
  - 验收：清空后报告仍在但 AI 会诊回到初始状态；他人/只读报告 403/404；导出数据包含/不包含对应记录正确；Playwright 验收。
- [x] **M3-04 清空/重新会诊撤销**
  - 做法：「重新会诊」清空全部对话前，把旧 messages/feedback/branches 暂存内存（或本地快照）+ 8 秒「撤销」toast；撤销恢复旧对话并取消服务端清空（或补写回）；不阻塞新会诊可保留为上一份快照。
  - 验收：误点重新会诊 8 秒内可恢复旧对话与版本；超时后正常新会诊；Playwright 验收。

### M4 · 观测、测试、性能与无障碍（P2）

- [x] **M4-01 管理后台 AI 会诊观测面板**
  - 做法：扩展 `apps/agent/src/metrics.ts` 与 `/api/harness/metrics`：按模型累计尝试/成功/失败/回退/平均耗时/token 估算、工具失败次数、反馈 up/down 分布（服务端聚合 `ai_consults` 计数即可，不读明文内容）、分支组数/切换次数（若前端埋点则仅计数上报，需接口鉴权）；`/admin` 展示卡片与最近失败原因脱敏摘要。
  - 验收：真实请求后后台指标递增；无敏感文本泄露；权限为管理员页；单测 + Playwright。
- [x] **M4-02 黄金评测集与离线回归脚本**
  - 做法：`scripts/ai-consult-eval.mjs`（或 TS）内置 20 条黄金问题覆盖八字/紫微/梅花/事业/家庭/安全阻断/无生辰/多轮/引用/超长上下文/模型不可用；对本地/线上 Agent 跑批，校验安全阻断、结构、字数、工具边界、证据字段；输出 JSON 报告与阈值，缺 `AUGUR_AGENT_API_KEY` 时跳过并标明；`package.json` 加 `eval:consult`。
  - 验收：本地 fake/local 模式可跑；线上真实模型实测通过阈值并记入 QUALITY-AUDIT；不写入任何密钥。
- [x] **M4-03 浏览器 E2E 脚本入库**
  - 做法：把已跑通的 AI 会诊 Playwright 场景整理为 `scripts/e2e-ai-consult.mjs`（可配置 base URL、可选 mock models/speech、可 `--online` 跑真实模型冒烟）；不把 playwright 加进生产依赖（使用 `npx playwright` 或 devDependency 说明），README 记录用法。
  - 验收：本地生产构建可一键跑多轮/引用/分支/反馈/导出/移动端 0 报错；不提交测试账号/截图大文件（截图输出到指定目录）。
- [x] **M4-04 前端性能：长对话与按需加载**
  - 做法：评估并落地长对话渲染优化（100 条消息 `v-memo`/虚拟列表或分页展开）；导出弹窗/语音/引用浮钮等在打开或交互时按需加载；对 Markdown 渲染做缓存；测量首屏 JS 体积与长对话滚动帧耗时并记录。
  - 验收：构造 100 条消息会话滚动流畅（无明显卡顿）；首屏不因 AI 附加功能增加明显体积；性能数据写入 QUALITY-AUDIT。
- [x] **M4-05 无障碍与键盘体系**
  - 做法：流式文本 aria-live 节流播报（避免每字打断屏幕阅读器）；导出/预览弹窗焦点陷阱与关闭后归还焦点；分支切换/反馈/引用/语音按钮键盘可达与明确 aria-label；检查色彩对比与 reduced-motion。
  - 验收：键盘可完成「追问→引用→切换版本→导出→关闭弹窗」全流程；axe/可访问性扫描无严重问题；记录验收。
- [x] **M4-06 安全与 Prompt Injection 专项审计**
  - 做法：审计追问/引用/附件/工具输出中的 prompt injection 边界（明确系统约束、不把工具/古籍/附件当指令）、Markdown XSS（marked 安全渲染）、导出 HTML/JSON 注入、限流与大小限制、分支/反馈 id 注入、分享快照越权；补安全回归测试与 `docs` 记录。
  - 验收：恶意样本（`<script>`、伪造工具调用、越权 URL、超长输入、重复 key）全部被安全处理；测试入库；无高危问题遗留。
- [x] **M4-07 `@assistant-ui/vue` / `@copilotkit/vue` 依赖评估报告**
  - 做法：只读评估两包版本、peer 依赖、体积、维护状态、可借鉴的 branch/action/thread/composer 交互与 human-in-loop；结论写入 `docs/AI-CONSULT-AUDIT.md`；如不引入需列出可手工吸收的 3–5 个具体改进；如引入给出体积/兼容性/回滚方案。
  - 验收：评估报告完成并链接到本计划；不擅自把重 peer 包引入生产依赖；若决定引入则完成 PoC 与预算对比。

### M5 · 产品、Prompt 与文档收口（P2）

- [x] **M5-01 Prompt 版本化与 A/B 框架**
  - 做法：`stream.ts` 的提示词抽为版本化常量（`promptVersion` 随 `meta/evidence` 返回并展示在证据面板底部）；支持按环境变量/比例分配 A/B 版本，指标按版本聚合（与 M4-01 联动）；可一键回滚默认版本。
  - 验收：两版输出都带 `promptVersion`；后台可按版本对比反馈/失败率；单测覆盖版本选择与默认回滚。
- [x] **M5-02 AI 会诊帮助说明与隐私提示**
  - 做法：在 `/about` 或报告页 AI 会诊折叠说明中补齐：会诊依据、非医疗/法律/投资建议、隐藏推理说明、反馈/导出/分支/分享默认不公开、语音输入/朗读使用浏览器能力、数据删除方式；通过内容边界检查。
  - 验收：中文文案清晰、无 AI 腔与绝对化承诺；入口可从 AI 会诊区到达；文档同步。
- [x] **M5-03 反馈复盘队列（后台脱敏）**
  - 做法：对 `feedback=down` 的回答，后台列表只显示脱敏摘要（问题截断/模型/时间/原文摘要片段，不展示出生信息/用户标识），支持标记「已看/已处理」；不自动上传用户隐私到外部。
  - 验收：管理员页可查看并标记；普通用户看不到；注销/清空后记录消失；Playwright 验收。
- [x] **M5-04 最终收口与 v2.x 文档刷新**
  - 做法：全部队列项完成后刷新 README / PLATFORM / PRODUCT-AUDIT / QUALITY-AUDIT / AI-CONSULT-AUDIT / 本计划（全部勾选），跑完整 `npm run check` + smoke + 线上真实模型全链路 + 移动端截图，发布 v2.x 大版本与三端同步。

### 4.1 v2.0.0 落地对照（逐项）

| 计划项 | v2.0.0 落地 | 主要文件 / 验证 |
| --- | --- | --- |
| M1-01 官方 Mastra 直连 PoC | `mastra-channel.ts` 用 `@mastra/ai-sdk@1.12.4` `handleChatStream({version:'v7'})` 建可切换通道；`AUGUR_CONSULT_PROTOCOL=adapter|mastra` 或 `?protocol=mastra`；失败或无模型自动回退适配层；默认仍 adapter（完整主备回退/隐藏推理/本地降级/证据预算在外层），响应头 `x-augur-consult-protocol` | `apps/agent/src/mastra-channel.ts`、`app.ts`；单测 + 线上 PoC 见 CHANGELOG |
| M1-02 幂等与限流 | 滑动窗口限流（默认 6 次/10s，可 `AUGUR_CONSULT_RATE_LIMIT` 调整）→ 429 `RATE_LIMITED` + Retry-After；`Idempotency-Key`/`messageId+trigger` 活跃+2.5s 窗口 → 409 `DUPLICATE_REQUEST`；前端中文可读提示 | `consult-guard.ts`、`consult/ui.post.ts`；单测 3 例 |
| M1-03 断线恢复 | 客户端 `prepareAiConsultRecovery` 保留失败轮草稿/旧回答，3 秒自动重试一次（有草稿时），手动「恢复本轮」重发；刷新从服务端加密记录/本机缓存恢复；不重复追加；限制：不做服务端 resumable stream，理由写入 AUDIT | `reading/[id].vue`；Playwright 模拟中断验收 |
| M1-04 上下文压缩 | `compressConsultHistory`：>8 条或 >9000 字时保留最近 3 条、更早压成 ≤1200 字要点；`budget/evidence` 记录压缩前后与 `historyCompressed/truncated`，证据面板提示 | `context-budget.ts`、`stream.ts`、`AiEvidencePanel.vue`；agent 单测 3 例 |
| M1-05 模型健康 | 失败冷却默认 60s（`AUGUR_AGENT_MODEL_COOLDOWN_MS` 5s–600s）；`/health`、`/api/consult/models` 返回 `modelStates`；冷却模型排后/标注，用户显式偏好强制重试；全员冷却保留原序 | `model-health.ts`；单测 3 例 |
| M1-06 流式追问排队 | v1.10.0 已交付；本轮保持并接入多标签/恢复路径 | `aiConsult.ts`、`reading/[id].vue`；E2E 排队/自动发送通过 |
| M1-07 重生成失败回滚 | `regenerateAiAnswer` 归档旧消息/反馈/分支，失败或错误 part 时自动恢复旧消息并 toast「已恢复上一版回答」；分支表保留旧版本 | `reading/[id].vue` |
| M2-01 会话内查找 | 头部「查找」按钮 + 会话内 Ctrl/⌘+F，CSS Highlight API 高亮全部命中、`N/M` 计数、Enter/Shift+Enter 上下跳转、Esc 关闭；流式期间暂缓重算 | `aiConsultExtras.ts`、`reading/[id].vue`；单测 + E2E |
| M2-02 长回答大纲 | 提取 Markdown h2/h3（忽略代码块）生成可折叠大纲，点击平滑定位；≥600 字或 ≥2 标题启用；移动端可折叠 | `aiConsultExtras.ts`、`reading/[id].vue`；单测 + 线上真实模型 |
| M2-03 快捷改写 | 四预设（更简洁/更展开/列成行动清单/只留验证点）走分支重生成不覆盖旧版；`rewriteMode/rewriteSource` 进请求、meta/evidence/done、导出与快照 meta | `prompts.ts`、`stream.ts`、`reading/[id].vue`；单测 + E2E 分支 |
| M2-04 引用增强 | 选区可来自当前回答、历史回答、证据面板、工具卡；引用块首行 `【来源：…】`，可合并多条，共用 1000 字上限；证据面板事实/古籍片段带「引用」按钮 | `AiQuoteSelection.vue`、`AiEvidencePanel.vue`、`aiConsult.ts`；单测 + E2E |
| M2-05 文本附件 | `.txt/.md` ≤20KB、最多 2 个、总 ≤20KB，拒绝二进制/空/超限并中文报错；附件进入 prompt 与 budget/evidence（仅 name+chars，快照/后台不泄露正文） | `aiConsultExtras.ts`、`reading/[id].vue`、`AiEvidencePanel.vue`；单测 + E2E |
| M2-06 摘要与标签 | 确定性 `buildConsultSummary` 生成 ≤18 字标题与 2–4 个主题标签；显示在 AI 头部与公开快照 summary | `packages/shared`、`reading/[id].vue`；单测 + 快照页 |
| M2-07 多标签同步 | `BroadcastChannel('augur-ai-consult:<readingId>')` 广播消息/反馈/分支；接收方 450ms 防回环标记跳过持久化，防旧写覆盖新状态；不支持静默降级 | `reading/[id].vue`；E2E 双标签通过 |
| M2-08 移动引用/快捷条 | 移动端追问区底部快捷条（语音/附件/引用提示/查找/发送）；长按选区兼容系统菜单并浮出引用按钮；390px 无溢出验证 | `reading/[id].vue`、`main.css`；E2E 390px |
| M3-01 只读快照 | v1.10.0 已交付；本轮增加 summary 标签、promptVersion/rewriteMode meta 与 HTML/全版本导出兼容 | `ai-consult-share.ts`、`consult/s/[token].vue`；E2E 匿名读/撤销 404 |
| M3-02 导出增强 | 导出弹窗新增可打印 HTML（marked 安全渲染 + 内联打印 CSS、无 script）、「导出全部历史版本」（Markdown 分节 + JSON branches） | `aiConsultExport.ts`、`AiConsultExportDialog.vue`；单测 2 例 + E2E 下载 HTML |
| M3-03 `/me` 会诊管理 | `DELETE /api/readings/:id/ai-consult`（清 ai_consults/ai_consult_shares/ai_feedback_reviews，返回撤销快照数）；`/me` 展示轮数/分支/反馈/更新时间/占用字节并可二次确认清空 | `ai-consult.ts`、`me.vue`、`readings.ts`；额外验收 14/14 |
| M3-04 清空撤销 | 重新会诊清空前暂存 messages/feedback/branches，8 秒撤销条恢复并重新持久化；超时清空不可撤回 | `reading/[id].vue`；E2E 2→2 恢复 |
| M4-01 后台观测 | agent metrics 聚合模型尝试/成功率/回退/token/工具失败 + `promptVersions`；后台聚合加密会诊记录数/消息/轮次/分支/反馈/字节/模型；`/admin` 观测面板与模型冷却/ Prompt 版本 | `metrics.ts`、`ai-consult-admin.ts`、`admin/index.vue`；额外验收 |
| M4-02 黄金评测 | `scripts/ai-consult-eval.mjs` 内置 G01–G20（事业/家庭/感情/学业/钱财/身心/八字/紫微/梅花/多轮/引用/超长上下文/安全阻断），校验正文/证据/done/工具去重/无脚本；本地 20/20，缺在线 Key 时标明 skipped | 脚本 + `pnpm eval:consult`；本地日志 |
| M4-03 浏览器 E2E | `scripts/e2e-ai-consult.mjs`（Playwright 按需加载不入生产依赖），覆盖问事完成/查找/排队/大纲/改写分支/附件/HTML 导出/快照匿名与撤销 404/多标签/撤销重问/390px/零 console error | 脚本；本地 15/15 |
| M4-04 性能 | `renderArticleMarkdownCached`（LRU 120）；历史轮 `v-memo`；导出/分享弹窗 `defineAsyncComponent` 按需加载；搜索流式期间暂缓；首屏 JS 11.66MB（8.93MB gzip）、Agent 18.1MB，写入 QUALITY-AUDIT | `markdown.ts`、`reading/[id].vue`；单测缓存 + 构建数据 |
| M4-05 无障碍 | `useDialogFocusTrap`（打开聚焦首个非跳过元素、Tab 循环、关闭/卸载归还焦点）；`aria-live` 状态播报节流到完成/错误等节点；按钮补齐 aria-label；reduced-motion 沿用全站规则 | `useDialogFocusTrap.ts`、弹窗；E2E 键盘/焦点 |
| M4-06 安全审计 | v1 指令新增第 6 条防 Prompt Injection（问题/附件/古籍/工具输出只当资料）；附件二进制/超限校验；HTML/JSON 导出安全渲染；分享/清空越权校验；429/409 边界；`ai-consult.test` + `consult-v2.test` 安全用例 | `AI-CONSULT-AUDIT` 第 7 节；测试入库 |
| M4-07 依赖评估 | 真实 npm 数据（2026-12-30）：`@mastra/ai-sdk@1.12.4` peer `@mastra/core >=1.83<2`、unpacked 3.73MB——已装仅作 PoC；`@assistant-ui/vue@0.0.10` peer vue ^3.5 + `@types/react`、0.59MB——版本过早不引生产；`@copilotkit/vue@1.93.2` peer `chart.js`/`maplibre-gl`、8.85MB——不引生产。手工吸收 5 项：会话搜索/大纲/改写预设/引用来源/附件校验 | `AI-CONSULT-AUDIT` 第 7 节 |
| M5-01 Prompt 版本化 | `PROMPT_VERSIONS=['v1','v2']`，`AUGUR_CONSULT_PROMPT_VERSION` 固定或 `AUGUR_CONSULT_PROMPT_AB=0..100` 按 traceId 稳定分流；meta/evidence/done/证据面板/导出/快照/后台聚合返回版本；默认支持一键切回 v1 | `prompts.ts`、`stream.ts`、`metrics.ts`；单测 |
| M5-02 帮助与隐私 | `/about#ai-consult-help` 补齐会诊依据/非专业建议/隐藏推理/反馈导出分享默认私密/语音与附件/删除方式；报告页提示链接直达；内容门禁通过 | `about.vue`、`reading/[id].vue` |
| M5-03 反馈复盘队列 | 点踩回答进入后台脱敏复盘队列（日期/时间替换、截断、无用户标识）；支持标记已看/恢复待复盘；清空 AI 会诊与注销同步移除；普通用户 403 | `ai-consult-admin.ts`、`admin/index.vue`；额外验收 14/14 |
| M5-04 收口发布 | 文档全线刷新至 v2.0.0；`npm run check` 425 tests 全过；本地评测/E2E/额外验收通过；三端同步、tag/Release、GZ 部署与线上真实模型验收 | 本文件第 6 节、CHANGELOG、README、PLATFORM、PRODUCT-AUDIT、QUALITY-AUDIT、AI-CONSULT-AUDIT |

### 明确不做 / 产品边界（写清避免反复讨论）

- 不做 IM/社交机器人渠道、国外社交登录、付费排序、医疗/法律/投资结论。
- 一报告一 AI 会诊线程 + 分支版本模型是产品边界，不做多线程侧栏；需要多条可新建报告。
- 只读工具不需要人工审批卡（CopilotKit/assistant-ui tool approval）；未来若加写操作（推送/回填外部系统）再引入审批。
- 不把 taibu 根应用（AGPL）源码复制进 Augur；只参考交互并重写。
- 不把参考仓、密钥、env、用户真实对话/出生信息提交进公开仓或截图。

---

## 5. Definition of Done（每项完成标准）

1. **代码**：实现接入真实 API/页面，无 mock 冒充生产；旧兼容逻辑按需清理；涉及数据结构的同步 schema/DDL/迁移/账号导出与注销。
2. **测试**：新增或更新纯函数单测；涉及页面/流式/数据库的补 Playwright 或接口验证；`npm run check` 全过（含边界门禁与内容门禁）。
3. **线上**：按版本节奏三端同步（GitHub PR + CI + squash merge、Gitee/GitCode 同树、tag + Release）；部署 GZ `/opt/augur/app`；`/api/health` 与 Agent `/health` 版本一致；`npm run smoke` 11/11；真实模型或真实浏览器验收并截图（按 `show-ui-screenshots-after-delivery` 经验展示）。
4. **文档与计划**：更新 CHANGELOG / PLATFORM / PRODUCT-AUDIT / QUALITY-AUDIT / AI-CONSULT-AUDIT（按需）；把本计划对应项改 `[x]` 并在第 6 节记录一行（版本、测试数、验收结论、提交/tag、截图路径）。
5. **清理**：服务器部署临时文件删除；HK 反代与其它实例不动；不提交临时测试数据/账号/密钥；截图放验收目录不入公开仓。

---

## 6. 执行日志（每完成一项追加）

| 日期 | 计划项 | 版本 | 结果摘要 |
| --- | --- | --- | --- |
| 2026-12-30 | 基线 v1.6.0–v1.9.1（第 2 节全部） | v1.6.0–v1.9.1 | 393 tests，全链路验收通过，三端同步 + GZ 部署 |
| 2026-12-30 | 计划书建立 | v1.9.1（文档） | 本文件入库；后续按 M1-01 起自主推进 |
| 2026-12-30 | M1-06 流式期间追问排队 | v1.10.0 | 复用 Badseed 排队设计；398 tests；本地 Playwright 连续入队 2 条自动顺序发送/清空排队通过；线上真实模型 `agnes-3.0-flash-AG` 首轮 7.0s 完成，流式中入队后当前轮完成自动发送并完成（9s，0 error，`online-v1100-queue.png`）；三端同步 + GZ 部署 + GitHub Release v1.10.0（PR #175 / `39d2e78`） |
| 2026-12-30 | M3-01 只读会诊快照分享 | v1.10.0 | 复用 Badseed 分享 TTL/撤销设计并按 Augur 脱敏重写；398 tests；本地匿名阅读/撤销 404/证据开关/移动端无溢出通过；线上真实模型快照匿名 200（3 回答块/3 证据面板/0 textarea/noindex/private no-store），撤销后 404（`online-v1100-share-public*.png`）；三端同步 + GZ 部署 + tag `v1.10.0` |
| 2026-12-30 | M1-01–M1-07 协议可靠性与模型层 | v2.0.0 | 官方 `@mastra/ai-sdk` PoC 通道 + 默认 adapter；滑动限流/幂等/断线恢复/历史压缩/模型冷却/失败回滚；agent 60 tests；本地 E2E 网络与恢复相关通过 |
| 2026-12-30 | M2-01–M2-08 会话交互与内容增强 | v2.0.0 | 查找/大纲/改写/引用来源/文本附件/摘要标签/多标签同步/移动快捷条；web 144 tests；本地 E2E 15/15（`Augur全计划验收/e2e-*.png`） |
| 2026-12-30 | M3-02–M3-04 导出、/me 管理与撤销 | v2.0.0 | HTML+全版本导出、`DELETE /api/readings/:id/ai-consult`、`/me` 摘要与清空、8 秒撤销；额外验收清理/反馈删除 14/14 |
| 2026-12-30 | M4-01–M4-07 观测、评测、性能、无障碍、安全与评估 | v2.0.0 | 后台观测与脱敏复盘面板；黄金评测 20/20；E2E 脚本 15/15；Markdown 缓存/异步弹窗/焦点陷阱/安全用例；依赖评估结论写入 AUDIT |
| 2026-12-30 | M5-01–M5-04 Prompt 版本、帮助、反馈队列、发布收口 | v2.0.0 | Prompt v1/v2 + A/B + 指标聚合；about 隐私说明；脱敏反馈复盘；文档全线刷新，425 tests，三端同步 + tag/Release + GZ 部署 + 线上真实模型验收 |
| 2026-12-30 | 线上真实模型全链路验收 + 视觉/脚本补丁 | v2.0.1 | 线上 E2E 15/15（真实模型 6 节大纲/改写/附件/HTML/快照/多标签/撤销/390px）；黄金评测 20/20（安全阻断 422 281ms）；官方 Mastra 通道线上 PoC 200 + `x-augur-consult-protocol: mastra`（agnes 5267ms）；证据引用按钮/两师 Markdown/移动端操作网格视觉补丁；425 tests；smoke 11/11；截图 `online-v200-*.png` |
| 2026-12-30 | K1–K4 跨项目吸收第二轮（Astra/Badseed/StudyFlow） | v2.1.0 | K1 模型实测表现（均耗时/成功率进入模型下拉与后台）；K2 双模型对照会诊（并发流式并排/错误隔离/复制/移动单列/不覆盖当前会诊）；K3 追问草稿 sessionStorage 恢复 + 流式 beforeunload/路由离开确认；K4 本机长期背景速记（≤8 条×500 字，启用后进入 context 与证据面板，不进快照）；433 tests；本地验收 22/22（`local-v210-*.png`）；线上真实模型验收 14/14（agnes 冷却/回退 glm 实测统计、背景速记入 context/证据、草稿恢复、双模型 13.5s/1074 字 vs 20.4s/758 字并排，0 error，`online-v210-*.png`）；smoke 11/11 |

---

## 7. 跨项目第二轮审计（v2.1.0 · 「学完没有？其他项目」）

### 7.1 12 个参考仓核对结论（± 有边界的覆盖）

| 参考仓 | 覆盖情况 | 未吸收项与理由 |
| --- | --- | --- |
| vercel-ai / mastra | v7 UIMessage Stream、SSE 心跳、useChat、官方 handleChatStream v7 通道、主备/冷却/工具/证据预算全部落地 | Mastra network 多 Agent 路由、企业 ee/ 不引入；平滑流由官方 transport 处理 |
| nuxt-chat-vue / iztro | 多轮、编辑重发、停止、反馈、持久化、语音输入、自动摘要标签 | 无未覆盖核心项 |
| vercel-chatbot / assistant-ui | 思考块自动开合、工具复核卡、建议 chips、模型选择、分支版本、操作条、查找/大纲 | 多会话侧栏超出「一报告一线程」边界；工具审批不适用于只读工具；「@assistant-ui/vue」0.0.10 不引生产 |
| copilotkit / ag-ui | human-in-loop 与事件模型已评估 | 生成式 UI/写操作审批超出现阶段只读会诊边界；保持 AI SDK UIMessage Stream 不切 AG-UI |
| langchain-agent-chat-ui / mingyu / taibu（AGPL 只参考） | 工具折叠、证据清单、预算条、引用/导出/回到最新/分享 | 线程侧栏不需要；未复制 AGPL 代码 |
| numerologist-skills | 八字/紫微口径与 G11–G14 评测题 | 奇门遁甲不在 Augur 当前三式范围 |

### 7.2 自有项目审计与吸收

| 自有项目 | 发现的可复用能力 | v2.1.0 处理 |
| --- | --- | --- |
| **Badseed** | Compare 双模型并排 + 裁判；Memory 长期记忆；offlineCache 草稿；useLeaveGuard 离开保护；realtimeVoice 实时通话；Assistants 助手预设；Artifacts 工作区；outbox 排队；share 分享 | 排队/分享已于 v1.10/v2.0 复用；本轮吸收 **K2 双模型对照**、**K3 草稿持久化 + 离开保护**、**K4 长期记忆思路（本机背景速记）**；实时通话/工作区产物/助手自定义 prompt/多会话管理列边界外（Augur 是一报告一线程且工具只读） |
| **Astra** | 模型广场用真实流量展示实测速度/成功率/价格/缓存；渠道巡检与告警 | 吸收 **K1 模型实测表现**（agent metrics → `/health` → `/api/consult/models` → 下拉/后台）；价格/计费/额度/渠道探活属网关产品，不在 Augur 范围 |
| **StudyFlow** | AI 导师长期记忆；课程 RAG 原文引用；教师 AI 动作提案二次确认后执行 | 长期记忆落为 **K4 本机背景速记**；RAG 原文引用已由 `@augur/core` 古籍检索 + 证据面板覆盖；写操作提案暂不引入（保持只读会诊边界，后续若做「写入应验簿」再按二次确认模式接入） |
| **Rubbish / SI6** | 学术社区、MCP 编辑角色门禁与审计 | 不适用于 AI 会诊 UI；Augur 已有管理权限与审计 |
| **AquaPilot / OpsHub / Harbor / StarBridge / Melee** | 护栏/审计/回滚/状态页/分享徽章 | 护栏/审计/回滚 Augur v2.0 已有（限流/幂等/回退/撤销/反馈复盘）；无新增可复用 UI 能力 |

### 7.3 v2.1.0 新增条目（全部完成）

- [x] **K1 模型实测表现（Astra 吸收）**：`metrics.ts` 新增 `getModelRuntimeSummary()`（attempts/successes/failures/timeouts/empties/avgDurationMs/successRate）；agent `/health` 与 `/api/harness/metrics` 的 modelHealth 附 `stats`；`/api/consult/models` 透传；模型下拉显示「实测均 Xs · 成功率 Y%」（冷却中仍优先提示），后台模型健康标签同步；无样本不虚报。单测 1 例 + 本地 E2E。
- [x] **K2 双模型对照会诊（Badseed Compare 吸收）**：新增 `aiConsultCompare.ts`（SSE 解析/事件归并/请求体/错误解析）与 `AiConsultCompareDialog.vue`；AI 头部「模型对照」按钮（有 ≥2 候选模型时显示）打开弹窗，选模型 A/B 并发流式请求 `/api/consult/ui`，并排 Markdown 渲染，显示实际模型/耗时/字数/通道/Prompt/工具次数，可复制、可停止、单侧错误隔离、不覆盖当前会诊、不写 `ai_consults`、不进公开快照；移动端单列无溢出；单测 3 例 + 本地 mock E2E 验证。
- [x] **K3 草稿持久化与离开保护（Badseed offlineCache/useLeaveGuard 吸收）**：`consultDraftStorageKey(readingId)`；追问输入草稿写入 sessionStorage，刷新自动恢复，清空/发送后移除；流式生成期间 `beforeunload` 与 `onBeforeRouteLeave` 二次确认防误离开。单测 + 本地 E2E。
- [x] **K4 长期背景速记（Badseed Memory / StudyFlow 长期记忆吸收）**：`sanitizeConsultContextNotes` / `buildConsultContextNotesText`（最多 8 条、每条 ≤500 字、去重、启用开关）；本机 localStorage 管理（仅存本机浏览器、可随时删除/停用），启用项拼入每次会诊 `context` 并展示在证据面板与导出，不写服务端、不进公开快照；单测 2 例 + 本地 E2E 验证请求 context 与证据面板。

---

*本计划书随每次迭代更新；如与临时对话冲突，以本文件 + 代码/文档为准。*
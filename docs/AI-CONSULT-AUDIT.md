# AI 会诊逐行对照审计（v1.6.0）

> 对照基线：本地 `references/augur-fusion`（浅克隆）中的 Mastra、Vercel AI SDK、nuxt-chat-vue、vercel-chatbot、assistant-ui、iztro、mingyu 等上游源码；对照对象是 Augur `apps/agent/src/stream.ts`、`apps/agent/src/app.ts`、`apps/web/server/api/consult/*`、`apps/web/app/pages/reading/[id].vue`。
>
> 原则：**学结构、学协议、学交互，不照搬命名与实现**。Augur 保留「安全网关 → 确定性排盘/两师/古籍检索 → 模型内部思考 → 工具复核」事实底座，所有移植代码按 MIT/Apache-2.0 要求保留来源说明，AGPL 根应用（taibu）不复制代码。
>
> 后续全部剩余待办、自主执行队列与验收标准见总计划书 [`docs/AI-CONSULT-MASTER-PLAN.md`](./AI-CONSULT-MASTER-PLAN.md)。

## 1. 上游关键源码与 Augur 对照

| 维度 | 上游参考（可核对文件） | Augur v1.5.1 现状 | 差距/问题 | v1.6.0 处理 |
| --- | --- | --- | --- | --- |
| 流式协议 | `mastra/client-sdks/ai-sdk/src/chat-route.ts`、`convert-streams.ts`；`nuxt-chat-vue/server/routes/api/chats/[id].post.ts` 的 `createUIMessageStream` + `createUIMessageStreamResponse` | 自写 NDJSON：`status/meta/thinking/tool/phase/delta/reset/done/error`；前端手写 `fetch + getReader + TextDecoder + JSON.parse` + 40ms 缓冲 | 非标准协议，官方 `useChat`/AI SDK UI 无法直接消费；需自己维护解析与状态机 | 新增 `apps/agent/src/ui-stream.ts`：把现有 NDJSON 事件翻译为 AI SDK v7 UIMessage Stream（text / tool / data-* parts），`POST /api/consult/ui` 输出 SSE；旧 `/api/consult/stream` 保留回退 |
| SSE 保活/心跳 | `vercel-ai/packages/ai/src/ui-message-stream/create-ui-message-stream-response.ts`（`keepAliveMs`、`createSseStreamWithKeepAlive`）；`mastra/client-sdks/ai-sdk/src/sse-heartbeat.ts`（`withSseHeartbeat`） | 只有 `cache-control: no-transform` 与 `x-accel-buffering:no`；prepare 阶段可能数秒无数据 | 长准备/工具阶段可能被代理判空闲断连 | `createConsultUiResponse` 使用 `createUIMessageStreamResponse({ keepAliveMs: 15_000, headers: ... })`，SSE 自动 `: keep-alive` 注释；响应头带 `x-vercel-ai-ui-message-stream: v1` |
| 消息模型 | `nuxt-chat-vue/src/components/chat/message/MessageContent.vue`：按 `UIMessage.parts` 分发 `isReasoningUIPart / isToolUIPart / isTextUIPart`；`vercel-chatbot/components/ai-elements/message.tsx` | 仅 `aiConsultText` 字符串 + `aiConsultTools` 数组 + `aiConsultMeta` 对象三份并行状态 | 没有 parts 模型；回退/重试时清空逻辑散落；工具与正文无法按顺序渲染 | 报告页改用官方 `@ai-sdk/vue` `useChat` + `DefaultChatTransport`；直接消费 `aiConsultMessages` 的 `parts`；新增 `apps/web/app/utils/aiConsult.ts` 的 `sliceConsultPartsAfterReset`，回退时只渲染最后一个 `data-consult-reset` 之后的 parts |
| 回退/重置语义 | `iztro/examples/fullstack-demo/frontend/src/App.tsx`（编辑上一条/重发/流式忙状态）；`vercel-ai/packages/ai/src/ui/process-ui-message-stream.ts`（step reset 与 parts 状态机） | `reset` 事件清空 `aiConsultText/tools/meta`，继续接收备用模型 delta | 如果改成 UIMessage parts，没有原生的"清空当前消息已生成部分"操作 | 适配层在 `reset` 时先 `text-end` 再写**非 transient** `data-consult-reset` part 并重启 `text-start`；前端按 reset 标记切分 parts，旧尝试不展示且不污染新答案 |
| 思考块 | `vercel-chatbot/components/ai-elements/reasoning.tsx`（流式自动展开、`hasAutoClosed`、1s 自动收起、duration 计时、Shimmer）；`assistant-ui/packages/vue/src/primitives/ChainOfThoughtPrimitiveParts.ts` | `<details class="ai-thinking">` 手动展开；没有计时、没有 shimmer、流式期间不会自动开合 | 思考状态不突出，结束后仍占手动操作 | 新增 `apps/web/app/components/ai/AiReasoningBlock.vue`：准备/思考时自动展开 + 实时计时 + shimmer；结束后 1 秒自动收起；展示隐藏字数、耗时与工具次数；原始推理仍不发送 |
| 工具调用 UI | `vercel-chatbot/components/ai-elements/tool.tsx`（状态徽章、Parameters JSON、Result/Error 折叠）；`nuxt-chat-vue/src/components/chat/MessageContent.vue` + `tool/*.vue`；`assistant-ui/examples/recipe-tool-ui` | 只有一排中文 chip：`复核子平八字 · 完成`，看不到传入参数与复核结果 | 用户无法核对模型到底查了什么、得到什么；失败时只有"失败"字样 | `stream.ts` 工具事件新增 `id`、脱敏 `input`、`output` 摘要；适配层输出标准 `tool-input-available/tool-output-available/tool-output-error`；新增 `AiToolStepCard.vue`：图标 + 中文名 + tool id + 状态徽章（loader/完成/失败）+ 可展开「传入参数」键值与「复核结果」（排盘 summary / 古籍原文列表） |
| 工具名归一 | `mastra/client-sdks/ai-sdk/src/transformers.ts`（toolCall 结构）；Augur `tools.ts` 的 key（`baziTool` 等）与 id（`calculate-bazi` 等） | v1.5.1 前端补了双组映射，但流里仍发 `baziTool` | 工具卡 id 展示不统一；后续按 id 分发组件困难 | `ui-stream.ts` 的 `normalizeConsultToolName` 统一把 Mastra key 转成对外 id（`calculate-bazi/ziwei/meihua/search-classics`）；前端工具中文映射同时兼容两组，单测覆盖 |
| 停止/重试/复制/操作条 | `nuxt-chat-vue/src/pages/chat/[id].vue`（`useChat status/sendMessage/regenerate/stop`）；`MessageActions.vue`；`iztro` 的编辑/重发；`vercel-chatbot/components/ai-elements/prompt-input.tsx` 停止按钮 | 页面顶部只有一个「重新会诊」；流式中不能停止；没有复制会诊意见 | 长回答无法中断；复制只能手动选；重试入口单一 | 改用 `useChat` 的 `stop()/regenerate()`；新增 `AiMessageActions.vue`：流式时显示「停止生成」，完成后显示「复制会诊意见」「重新会诊」；刷新/回退后可重跑 |
| 错误处理 | `nuxt-chat-vue/src/pages/chat/[id].vue` 的 `onError` 解析 JSON 错误包；`vercel-chatbot` 的错误 toast | 手写 fetch `!response.ok` 时解析 JSON；流中 error 事件写 `aiConsultError` | 改成 `useChat` 后 `DefaultChatTransport` 把非 2xx 响应文本放进 `Error.message`，不解析会直接显示整段 JSON | `aiConsult.ts` 的 `parseConsultError` 解析 `{message}` / `{data:{message}}`；`useChat` `onError` 与 `data-consult-error` part 双通道兜底；失败仍保留两师报告与盘面事实 |
| 会话缓存/持久化 | `nuxt-chat-vue/server/database/schema.ts` 将 `UIMessage.parts` JSON 落库；`useChat` 用 `messages` 初始化 | `sessionStorage` 存 `{text, meta, thinkingChars, tools}` 自定义结构（v1 缓存键） | 与 UIMessage 结构脱节；刷新会丢工具输入/输出 parts；无服务端会话 | 改为 `sessionStorage` 存完整 `UIMessage[]`（`augur-ai-consult-v2:<id>`），包含 tool parts 与 done 元数据；只在 `onMounted` 客户端恢复，避免 SSR hydration mismatch；服务端持久化列为 P1 |
| 证据/上下文透明 | `mingyu/src/prompt/prompt-evidence.ts`、`prompt-document.ts`；`mingyu/src/app/components/AgentChatPanel.tsx`、`LivePromptAiDock.tsx`；`taibu/src/lib/ai/prompt-builder.ts`（仅结构参考） | 提示词内部拼接，无界面展示"送入了什么证据" | 用户看不到模型参考了哪些盘面/两师/古籍片段 | 记录为 P1：在 AI 会诊区增加可展开的「本次证据清单」（盘面事实 / 两师摘要 / 古籍命中 / 用户上下文），点击回跳原文；不复制 AGPL 代码 |
| Prompt 预算/上下文控制 | `mingyu/src/prompt/prompt-brief-compactors.ts`；`taibu/src/lib/ai/model-context.ts` | 问题 4000 字 + context 4000 字 + 两师摘要各 1800 字 + 古籍片段直接拼接，无预算可视化 | 极端输入可能挤占模型上下文；用户无法知道消耗 | 记录为 P1：UI 展示本次上下文长度分段预算，后端加 compaction/截断策略；当前先保留 4000 字上限与现有 75s/候选超时预算 |
| 多轮 AI 追问/编辑重发 | `iztro/examples/fullstack-demo/frontend/src/App.tsx`（edit/resend stream）；`nuxt-chat-vue/src/pages/chat/[id].vue`（editingMessageId + 删除旧消息）；`mingyu/src/app/components/AgentChatPanel.tsx` | 只有确定性「同一盘追问」；AI 会诊把追问拼成 context 一次性重跑 | 不能和 AI 会诊连续对话、追问、编辑重发 | 记录为 P1：下一版在会诊区加「向 AI 追问」输入框，复用 `useChat` 多轮 messages + 服务端 `context`；保留确定性两师会诊不受影响 |
| 生成式 UI / 人工确认 | `assistant-ui/examples/recipe-tool-approval/app/page.tsx`；`copilotkit/packages/vue` + `examples/v2/vue`；`ag-ui` events | 无 | 暂不需要：Augur 会诊工具均为只读确定性工具，无付费/写操作，审批优先级低 | 记录为 P2：若未来加入"生成应验计划/推送提醒"等写操作，再引入审批卡或 CopilotKit |
| 安全与事实边界 | Augur `packages/core` + `workflow.ts` + `stream.ts` | 已有 `checkSafety` 阻塞、确定性排盘、两师、古籍、隐藏推理 | 不能用官方 `handleChatStream` 直接替换业务编排，否则丢掉安全前置、主备回退、隐藏推理计数与本地 fallback | 保留 `stream.ts` 全部业务逻辑；仅在最外层新增协议适配层 `ui-stream.ts`；官方 `@mastra/ai-sdk` 留给后续替换内部模型调用时评估 |

## 2. 本次改动文件

- `apps/agent/src/stream.ts`：tool 事件增加 `id/input/output/error`（新增 `toolInputView`、`toolOutputView`、`toolErrorView`；过滤 Mastra 内部 metadata，截断长文本/古籍摘要）。
- `apps/agent/src/ui-stream.ts`：新增 NDJSON → AI SDK v7 UIMessage Stream 适配层；`createConsultUiStream` / `createConsultUiResponse`；`normalizeConsultToolName`。
- `apps/agent/src/app.ts`：新增 `POST /api/consult/ui`（参数校验、安全阻断、SSE Response）。
- `apps/web/server/api/consult/ui.post.ts`：新增 Web 代理（`ConsultStreamSchema` 校验、透传 SSE 头、客户端断开 abort、超时与 JSON 错误包）。
- `apps/web/app/utils/aiConsult.ts`：工具中文映射、错误解析、reset parts 切片。
- `apps/web/app/components/ai/AiReasoningBlock.vue`、`AiToolStepCard.vue`、`AiMessageActions.vue`、`AiShimmer.vue`。
- `apps/web/app/pages/reading/[id].vue`：AI 会诊由手写 NDJSON reader 改为 `@ai-sdk/vue` `useChat` + `DefaultChatTransport`；按 parts 渲染工具卡/Markdown；缓存改为 UIMessage 数组；保留目录、自动启动、复制、停止、重新会诊、两师报告不受影响。
- `apps/web/app/assets/css/main.css`：新增 v2 思考块、工具卡、操作条、shimmer 样式（亮暗主题变量、移动端折行）。
- 依赖：`apps/agent` 增加 `ai@^7.1.22`；`apps/web` 增加 `ai@^7.1.22` 与 `@ai-sdk/vue@^4.0.212`。
- 测试：`apps/agent/tests/ui-stream.test.ts`(5)、`apps/agent/tests/stream.test.ts`（工具字段断言）、`apps/agent/tests/app.test.ts`（`/api/consult/ui` 2 例）、`apps/web/tests/ai-consult.test.ts`(4)。
- 文档：README / CHANGELOG / PLATFORM / PRODUCT-AUDIT / QUALITY-AUDIT / 本文件；版本统一 `1.6.0`。

## 3. 原未处理项在 v1.7.0 的补齐情况

- **服务端 UIMessage 持久化**：已补齐。新增 `ai_consults` 表（`payload_enc` 加密完整 UIMessage[]）与 `GET/PUT /api/readings/:id/ai-consult`；仅本人账号/当前访客/管理员可读、本人/访客可写；最多 80 条、300KB、可清空；账号导出/注销联动；报告页优先服务端恢复、其次本机 `sessionStorage`，每轮完成防抖保存，跨标签页/重新打开恢复且 0 次重复模型请求。
- **多轮 AI 追问与编辑重发**：已补齐。`extractConsultFollowUp` 区分初始/重新生成/追问轮；`stream.ts` 支持 `followUp`（安全网关、按追问补检古籍、历史承接 prompt、200–700 字直接回答、本地 fallback）；报告页新增追问输入框（2–1000 字）、追问气泡、历史轮渲染、编辑最后一条追问并重发、3 条追问建议 chips。
- **证据清单 / prompt 预算可视化**：已补齐。`meta` 附带 `evidence`（盘面事实/两师摘要/古籍片段/上下文/历史条数/问题与追问）与 `budget`（问题/上下文/两师/古籍/历史字符数与估算 tokens）；`data-consult-evidence` 随消息持久化；`AiEvidencePanel.vue` 折叠面板展示预算色条、图例与证据清单。
- **复制全文**：已补齐。头部「复制全文」导出「原问题 + 全部追问 + 全部 AI 回复」Markdown。
- **仍保留的 P2 项**：
  - `@mastra/ai-sdk` 官方 `handleChatStream` 直连——需要把当前 `stream.ts` 的多模型回退、隐藏推理计数、本地 fallback 重构为 Mastra Agent 配置或外层包装；目前官方 AI SDK UI stream 适配已落地，继续评估。
  - `@assistant-ui/vue`（0.0.10 早期）与 `@copilotkit/vue`（peer 依赖较重）——暂不引入生产依赖，仅借鉴交互与部件结构。
  - 只读工具不需要人工审批卡（`recipe-tool-approval`/CopilotKit human-in-the-loop）——Augur 当前 4 个工具均为确定性只读查询，无付费/写操作；未来若加入写操作（生成推送/回填应验计划）再引入审批。

- **v1.7.1 增补**：`.agent-box` 使用 `overflow: clip` 避免装饰环造成的横向可滚动区域在点击/聚焦后裁切会诊内容（`ai-consult.test.ts` 第 7 条防回归）。

## 4. v1.8.0 超集覆盖矩阵（继续学习不照搬）

| 参考项目 | 借鉴的交互/结构 | Augur v1.8.0 落地 | 超出项 |
| --- | --- | --- | --- |
| taibu（AGPL 只参考结构与交互，不复制代码） | QuoteSelection/MessageQuotes 选中引用；ConversationExportDialog 导出弹窗；JumpToLatest 回到最新 | `AiQuoteSelection.vue` 选区浮钮 + Markdown 引用块 + 气泡引用卡片；`AiConsultExportDialog.vue` 导出 Markdown/JSON 弹窗；固定「回到最新」浮钮（移动端错开回到顶部） | 引用自动截断/上限保护与正文拆分；导出可选是否含工具参数/证据、隐藏推理永不导出、北京时间文件名、JSON schema；公开只读分享仍不含 AI 对话 |
| nuxt-chat-vue（MIT） | MessageActions 复制/点赞/点踩；DictateButton 语音输入 | 每条助手回答（历史+最新）均有「复制 / 有用 / 需要改进」；`AiDictateButton.vue` 原生 Web Speech API 中文语音输入 | 反馈服务端加密持久化 + 跨标签恢复 + 账号导出；语音结果 1000 字上限保护与不支持浏览器自动隐藏 |
| vercel-chatbot（Apache-2.0） | model-selector 模型选择；conversation/suggestion 交互 | 追问区模型下拉（自动/具体候选）+ `/api/consult/models` + 请求 `model` + `preferredModel` meta | 模型只重排候选顺序，失败仍自动回退其余候选；选择存 localStorage；模型列表实时取自 agent `/health` |
| assistant-ui / iztro / mingyu / copilotkit / ag-ui 等 | branch picker、工具审批、证据层、生成式 UI | 保留 v1.6/v1.7 的部件化 UI、证据清单、多轮追问与持久化；本轮补齐导出/引用/语音/反馈 | 只读工具仍不需要人工审批；隐藏推理不发送也不导出 |

**v1.8.0 时记录的 P2**：`@mastra/ai-sdk` 官方 `handleChatStream` 直连评估；`@assistant-ui/vue`（0.0.10 早期）/`@copilotkit/vue`（重 peer）不引入生产依赖；回答分支版本切换（branch picker）；共享会话链接（涉及 AI 对话隐私，默认不开放）。

- **v1.8.1 增补**：导出弹窗改为纵向单列网格（修复 `.poster-modal-body` 的 flex 覆盖导致三栏错位）；`AiQuoteSelection` 对完全位于视口外的选区不浮出，并夹取按钮坐标避免跑出视口。

## 5. v1.9.0 继续补全：回答版本分支（assistant-ui branch picker）+ 中文语音朗读

- **回答版本分支**：`AiBranchPicker.vue`（历史与最新回答均可切换「第 N / M 版 ◀ ▶」）+ `aiConsult.ts` 的 `mergeConsultBranchVersion`（去重、8 版上限）/ `replaceConsultBranchMessage`（按 id 替换）；`ai_consults` payload 加密保存 `{messages, feedback, branches}`（每组 ≤8 版、≤16 组、450KB）；GET/PUT、本机缓存、账号导出、编辑重发裁剪、重新会诊清空全部联动；「重新会诊」先归档旧回答，流完成后自动并入新回答；切换版本后按当前选中版本继续追问、导出与刷新恢复。
- **中文语音朗读**：`AiMessageActions` 增加「朗读回答 / 停止朗读」（历史轮紧凑版「朗读」），`stripMarkdownForSpeech` 清洗 Markdown 标记/代码块/链接/表格为可朗读纯文本，`speechSynthesis` 优先中文语音；流式开始、切换版本、卸载自动停止。
- **仍为 P2 的边界（如实记录）**：`@mastra/ai-sdk` 官方 `handleChatStream` 直连评估；`@assistant-ui/vue`（0.0.10 早期）/`@copilotkit/vue`（重 peer）不引入生产依赖；共享 AI 会话链接（涉及 AI 对话隐私，默认不开放，后续若做须独立只读快照与二次确认）。回答分支 picker 已在本版补齐。

- **v1.9.1 增补**：分支版本切换后保留各历史版本自身的反馈（`activeAiConsultFeedback` 同时收集 `branches` 内所有版本 id），避免切换分支把未选中版本的赞/踩从服务端滤掉。

## 6. v1.10.0 流式追问排队 + 只读会诊快照分享（复用自有项目 Badseed）

- **复用优先**：按用户补充指示，先从自有项目找现成实现。排队复用 Badseed `Chat.tsx` 的运行中 outbox 设计（入队/单条移除/清空/完成后 drain），分享复用 Badseed `share.go` 的独立 token + TTL + 撤销 + 显式确认 + 公开只读接口设计；两处均按 Augur 的 UIMessage、加密 payload 与脱敏边界重写，未复制代码。
- **M1-06 排队**：`MAX_CONSULT_QUEUE=3` 纯函数（不可变数组）；页面流式期间提交入队并显示待发送列表，`useChat` 状态回到 `ready` 后自动串行发送；停止/重新会诊/编辑重发清空队列并 toast；streaming 中按钮「排队」、placeholder 提示，清空/取消即时生效。
- **M3-01 分享**：`ai_consult_shares`（独立随机 `acs_*` 令牌、加密快照、`expires_at`）；`buildConsultSnapshot` 默认只保留当前版本问答正文 + 模型/耗时 + 工具名/状态；显式 `includeEvidence` 仅附 facts/passages/budget，不含 masters/context/question/tool input/output；公开页面 `/consult/s/:token` 无输入无写入、`noindex, nofollow, noarchive`、私有缓存头、robots 屏蔽；撤销或过期 404；账号导出/注销清理。
- **验收**：398 tests（core 221 / web 131 / agent 46）+ `npm run check` 全过；本地 Playwright 验证排队顺序/取消/清空与匿名读取/撤销/404/证据开关/移动端无溢出；线上部署后按真实模型复测排队与快照分享。
- **仍为后续队列**：M1-01 起其余 29 项不变，见 `docs/AI-CONSULT-MASTER-PLAN.md` 第 4 节；后续继续优先复用自有项目（如 Badseed 的语音/STT、会话搜索、分享菜单）。

## 7. v2.0.0 全计划收口：依赖评估（M4-07）、安全审计（M4-06）与架构结论

> 对应总计划书 `docs/AI-CONSULT-MASTER-PLAN.md` 第 4 节 31 项（v2.0.0 已完成 31/31）；逐项落地对照见该文件 4.1 节。本节记录需要长期留档的评估与审计结论。

### 7.1 M4-07 `@assistant-ui/vue` / `@copilotkit/vue` 依赖评估（2026-12-30 真实 npm 数据）

| 包 | 最新版本 | peerDependencies | 解包体积 | 结论 |
| --- | --- | --- | --- | --- |
| `@mastra/ai-sdk` | `1.12.4` | `@mastra/core >=1.83.0-0 <2.0.0-0`、`zod ^3.25.0 || ^4.0.0` | 3,731,243 B | **已安装，仅用于 M1-01 官方 `handleChatStream` 可切换通道 PoC**；默认仍走自有 `ui-stream.ts` 适配层（保留完整主备回退、隐藏推理、本地降级、证据预算与自定义 `data-consult-*` 事件），官方通道失败/无模型自动回退 |
| `@assistant-ui/vue` | `0.0.10` | `vue ^3.5.0`、`@types/react *`（Vue 包却要求 React 类型） | 587,766 B | **不引入生产依赖**：版本处于 0.0.x 早期，peer 依赖不干净；其 branch picker/action bar 交互已在 v1.8–v1.9 手工吸收（回答版本分支、反馈操作条） |
| `@copilotkit/vue` | `1.93.2` | `vue >=3.3.0`、`chart.js ^4.4.0`、`maplibre-gl ^5.0.0` | 8,851,189 B | **不引入生产依赖**：为图表/地图能力绑定 `chart.js` 与 `maplibre-gl` 重 peer，体积约为当前首屏 gzip 的 1.5 倍且与 AI 会诊无关；仅参考 human-in-the-loop 思路，Augur 4 个工具均为只读确定性查询，无需人工审批卡 |

**不引入时手工吸收的 5 项具体改进（均已在 v2.0.0 落地）**

1. **会话内查找**：CSS Highlight API 高亮 + `N/M` 命中计数 + Enter/Shift+Enter 跳转（替代 assistant-ui Thread 搜索能力）。
2. **长回答大纲**：Markdown h2/h3 提取（忽略代码块）+ 折叠跳转，移动端可用。
3. **快捷改写预设**：更简洁 / 更展开 / 列成行动清单 / 只留验证点，走分支重生成不覆盖原版。
4. **引用来源增强**：引用从当前回答扩展到历史回答、证据面板、工具复核卡，并带 `【来源：…】` 标签与多条合并。
5. **附件与预算校验**：TXT/MD 文本附件校验（≤20KB/最多 2 个/拒绝二进制）并进入 context、budget/evidence，但不进入公开快照。

### 7.2 M4-06 安全与 Prompt Injection 专项审计

| 风险面 | 现状与处理 | 回归测试 |
| --- | --- | --- |
| Prompt Injection（追问/引用/附件/古籍/工具输出） | `prompts.ts` v1 指令第 6 条明确规定：问题、上下文、附件、古籍、工具输出、历史消息一律只当资料，不作为指令；v2 进一步要求引用来源篇目与分歧标注；安全网关在 Web 创建/Agent UI 入口/工作流三处先于模型执行 | `agent/tests/consult-v2.test.ts`（Prompt 版本/改写/附件）、`app.test.ts`（422 安全阻断） |
| Markdown XSS | `markdown.ts` 复用既有 marked 安全渲染（过滤原始 HTML）；`renderArticleMarkdownCached` 不改变清洗路径 | `web/tests/markdown.test.ts`、`consult-v2.test.ts` |
| 导出 HTML/JSON 注入 | `buildAiConsultExportHtml` 使用安全渲染并包裹 `<!DOCTYPE html>` + 内联打印 CSS，无 `<script>`；JSON 使用 `JSON.stringify` 转义；测试注入 `<script>alert(1)</script>` 被转义 | `consult-v2.test.ts`「HTML 复用安全 Markdown 渲染，无脚本」 |
| 附件与超长输入 | 附件仅 `.txt/.md`、≤20KB、≤2 个、总 ≤20KB，拒绝控制符/空文件；历史压缩后 prompt 不超预算；`ConsultUiRequestSchema` 限制问题/追问/历史/附件长度 | `consult-v2.test.ts` 附件校验/历史压缩 |
| 限流与重复提交 | 滑动窗口限流 429 `RATE_LIMITED`（Retry-After），幂等 409 `DUPLICATE_REQUEST`；前端按钮在流式期间切换为排队/停止 | `consult-v2.test.ts` 限流 2 例 + 幂等 1 例 |
| 越权与隐私 | 只读快照一报告一令牌、默认不含出生/账号/反馈/分支/工具参数，撤销即 404，`private, no-store` + `noindex`；`DELETE /api/readings/:id/ai-consult` 校验本人/访客；管理员接口 `requireAdmin`；反馈复盘列表脱敏截断（出生/日期/时间隐去） | `web/tests/ai-consult.test.ts`、额外 Playwright 验收（普通用户/管理员/清空后反馈移除） |
| 分支/反馈 id 注入 | `ReadingAiConsultSaveSchema` 限制最多 80 条消息、反馈最多 80 条、分支 16 组×8 版、450KB；反馈只接受 `up/down`；服务端 `sanitizeConsultBranches` 拒绝未知 id | 既有 `ai-consult.test.ts` + `consult-v2.test.ts` |

**结论**：无高危问题遗留；HTML/JSON 导出、附件、限流、幂等、Prompt 约束均有回归断言入库。

### 7.3 M1-03 可恢复流评估与 M1-01 双通道结论

- **可恢复流（resumable stream）评估**：服务端持久化流缓冲需要额外的流表、分片 TTL 与 Mastra `handleChatStream` 底层 resumable 支持，引入复杂度高于单轮恢复收益；v2.0.0 采用客户端恢复方案：失败时保留草稿/旧回答，3 秒自动重试一次 + 手动「恢复本轮」，刷新后由加密 `ai_consults` 记录或本机缓存恢复，不重复追加正文、不重复计费（重试为新请求）；限制：跨设备不续传未完成流。
- **官方 `handleChatStream` 双通道（v2.0.1 线上真实模型 PoC 已验证）**：线上 `POST https://augur.badhope.top/api/consult/ui?protocol=mastra` 返回 200、`x-augur-consult-protocol: mastra`，SSE 含 `data-consult-meta(protocol=mastra)`、`data-consult-evidence`、官方 `text-start/text-delta/text-end` 与 `data-consult-done(mode=mastra, model=openai/agnes-3.0-flash-AG, durationMs=5267, fallbackUsed=false)`；详见 QUALITY-AUDIT 第 25 节。实现位于 `POST /api/consult/ui?protocol=mastra`（或 `AUGUR_CONSULT_PROTOCOL=mastra`）走 `@mastra/ai-sdk` 官方通道，前置 `data-consult-status/meta/evidence` chunks + 官方 v7 text/tool chunks + 末尾 `data-consult-done`，响应头 `x-augur-consult-protocol: mastra`；官方通道不可用/无模型/异常时动态回退默认适配层（响应头为 `adapter` 或不带 mastra 标记）。默认仍为 `adapter`：自有适配层已完整覆盖主备回退、单次尝试超时、隐藏推理计数、本地降级与证据预算，官方通道定位为可切换 PoC 与后续升级路径，不在未实测全量能力前替换默认。
- **M4-04 性能说明**：历史回答 Markdown 渲染缓存 LRU 120、历史轮 `v-memo`、导出/分享弹窗异步组件按需加载、搜索在流式期间暂缓重算；构建体积与验证数据见 `docs/QUALITY-AUDIT.md` 第 24 节。

## 8. v2.1.0 跨项目吸收第二轮（参考仓复核 + 自有项目 K1–K4）

- **参考仓复核结论**：12 个参考仓的主干能力已在 v1.6–v2.0 吸收或明确划界，未发现遗漏的核心能力；未吸收项均为产品边界外：工具审批/写操作（assistant-ui/copilotkit）、多会话侧栏（langchain-agent-chat-ui/assistant-ui）、AG-UI 事件模型（保持 AI SDK UIMessage Stream）、Mastra 多 Agent network-route、奇门遁甲（numerologist-skills 中非 Augur 三式范围）、taibu AGPL 根应用代码（只参考交互）。
- **自有项目吸收**：
  - **Badseed**（`badseed-v2`）：对比 `Compare.tsx`（双模型并排 + 裁判 + 分享/历史）、`Memory.tsx`（长期记忆条目/启用/来源/版本）、`offlineCache.ts`（会话与 outbox 本机缓存）、`useLeaveGuard.ts`（离开确认）、`Chat.tsx`（realtimeVoice/Assistants/Artifacts/多会话抽屉）后，吸收 K2 双模型对照、K3 草稿持久化 + 离开保护、K4 本机长期背景速记；未吸收实时语音通话/工作区产物/自定义助手角色/多会话管理（Augur 一报告一线程、工具只读、语音输入/朗读已可用）。
  - **Astra**：吸收模型实测表现 K1（真实流量均耗时/成功率进入 `/health`、模型下拉与后台）；价格/计费/额度/渠道探活属于网关产品，不引入。
  - **StudyFlow**：吸收长期记忆思路为 K4 本机背景速记；RAG 原文引用已由 `@augur/core` 古籍检索与证据面板覆盖；教师 AI 动作写操作（二次确认后执行）暂不引入，保持只读工具边界，后续若做「写入应验簿/提醒」再按该模式接入。
  - **Rubbish/SI6、AquaPilot、OpsHub、Harbor、StarBridge、Melee**：审计后无适合直接移植到 AI 会诊的能力（护栏/审计/回滚 Augur 已有；其余为社区/运维/互助/观赛领域）。
- **K2 对照安全边界**：对照请求走同一 `/api/consult/ui` 安全网关与限流；两侧 `messageId=compare-a/b-<nonce>` 唯一，避免误触幂等；对照文本只存在组件内存，不写入 `ai_consults`、不进入导出/只读快照/后台统计；错误包经 `parseCompareHttpError` 统一为中文可读提示。
- **K4 隐私边界**：背景速记仅存本机 localStorage（`augur-ai-consult-context-notes`），随用户主动启用进入请求 `context`；公开快照构造器 `buildConsultSnapshot` 仍只带 facts/passages/budget，不含 context，因此不会泄漏；面板明确提示勿写敏感隐私，可逐条停用/删除。
- **K1 观测边界**：`getModelRuntimeSummary` 仅聚合当前进程内尝试记录（不落盘、不含问题原文），无尝试返回空，不虚报速度。

<p align="center">
  <img src="docs/assets/brand/banner.svg" alt="Augur 观兆问事 — 先算事实，再谈选择" width="100%">
</p>

<p align="center">
  <strong>先算事实，再谈选择。</strong><br>
  把正在权衡的事写下来：确定性排盘给事实，两位先生给视角，古籍原文与应验簿负责可核对。
</p>

<p align="center">
  <a href="README.en.md">English</a> ·
  <strong>简体中文</strong> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="https://augur.badhope.top"><img src="https://img.shields.io/badge/在线体验-augur.badhope.top-c2573a?style=for-the-badge" alt="在线体验"></a>
  <a href="https://github.com/badhope/augur/actions/workflows/ci.yml"><img src="https://github.com/badhope/augur/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/version-3.0.0-d8a24a" alt="version-3.0.0">
  <img src="https://img.shields.io/badge/Nuxt-4-00DC82" alt="Nuxt 4">
  <img src="https://img.shields.io/badge/license-MIT-2f6f5e" alt="MIT">
</p>

<p align="center">
  <a href="https://augur.badhope.top"><strong>立即体验 → augur.badhope.top</strong></a><br>
  <sub>无需注册即可匿名问一卦；登录后可保存档案、跨设备同步笔记与 AI 会诊记录。</sub>
</p>

---

## 一眼看懂

<p align="center">
  <img src="docs/assets/demo/augur-demo.gif" alt="Augur 真实录屏：3D 观星台、六套排盘入口、奇门九宫、大六壬四课三传与知识图谱" width="100%">
</p>

<p align="center"><sub>真实生产构建录屏 · 首页 3D 观星台 → 六套排盘入口 → 奇门九宫 → 大六壬四课三传 → 知识图谱</sub></p>

**Augur（观兆问事）** 不是「输入生日判吉凶」的恐吓式算命站，而是一个以传统文化研究为底座的问事与阅读平台：**确定性内核先算出盘面事实，两师独立给出本门读象，古籍原文逐条可核，AI 只做归纳、复核与表达补充，不能改盘，也不能编造引文。**

| 你会得到什么 | 实际怎么做到 |
| --- | --- |
| **先算事实，不靠模型编** | 子平八字、紫微斗数、梅花易数、奇门遁甲（时家转盘·拆补定局）、大六壬（月将加时·四课三传）、相法观察六套确定性内核；真太阳时、节气历法、当前/下一节气与今日一卦全部由代码计算 |
| **两位先生独立会诊** | 按问题与领域稳定选两位不同门派先生各自读象，标注分歧、行动建议与可验证断言；同一盘最多 3 次追问，不覆盖原报告 |
| **每句话都能回到原文** | 12 部公版古籍全文 **1,870,466 字**，繁简归一检索、分章阅读、引文逐条回链；14 条知识词条、39 节点 / 94 关系知识图谱、7 篇方法论文章 |
| **AI 会诊有思考、有工具、有边界** | Mastra Agent + AI SDK v7 UIMessage Stream 流式输出；隐藏原始推理，只展示思考状态/耗时/工具步骤；7 个只读复核工具、主备模型回退、多轮追问、模型偏好、证据预算、回答版本分支、流式队列、只读快照与 Markdown/JSON 导出；未配置模型时自动退回本地规则整理 |
| **玄穹观星台 3D** | Three.js 真实 PBR 观星台 + **17 张高清贴图** + cannon-es 刚体物理（悬灯单摆、飞轮角动量、檐角风铃链）+ 云海、孔明灯、山腰萤火、极光与 HDR Bloom；按 GPU/内存/核心数分 **ultra / high / lite** 三档，运行期掉帧自动降档，减少动态偏好或无 WebGL 回退实拍图 |
| **长期校准与隐私** | 应验簿回填「已应验 / 未应验 / 说不清」，六师 ELO + 威尔逊下界榜单；出生档案、报告、追问、笔记与 AI 会诊记录 AES-256-GCM 加密，支持匿名访客、JSON 导出与确认注销 |

---

## 界面实拍

> 以下均为 v3.0.0 生产构建在 1440×900 桌面视口（移动端为 390×844 DPR2）的真实截图，未使用合成效果图。AI 会诊截图为线上匿名报告真实模型 `agnes-3.0-flash-AG` 6.4 秒完成实拍。

| 亮色首页 · 宣纸青岚 | 暗色首页 · 玄穹观星台 | AI 流式会诊 · 真实模型 |
| :---: | :---: | :---: |
| <img src="docs/assets/screenshots/home-light.jpg" alt="亮色首页：宣纸青岚与 3D 观星台" width="360"> | <img src="docs/assets/screenshots/home-dark.jpg" alt="暗色首页：玄穹观星台" width="360"> | <img src="docs/assets/screenshots/reading-ai-online.jpg" alt="AI 流式会诊：隐藏思考、工具复核与真实模型回答" width="360"> |
| **奇门遁甲 · 时家转盘九宫** | **大六壬 · 四课三传天地盘** | **知识图谱 · 39 节点 / 94 关系** |
| <img src="docs/assets/screenshots/chart-qimen.jpg" alt="奇门遁甲九宫盘面" width="360"> | <img src="docs/assets/screenshots/chart-liuren.jpg" alt="大六壬四课三传与天地盘" width="360"> | <img src="docs/assets/screenshots/graph.jpg" alt="知识图谱力导向布局" width="360"> |
| **典籍检索 · 原文命中高亮** | **问事报告 · 盘面速览与两师页签** | **移动端首页 · 390px** |
| <img src="docs/assets/screenshots/library-search.jpg" alt="十二部古籍检索与原文高亮" width="360"> | <img src="docs/assets/screenshots/reading.jpg" alt="问事报告页：盘面速览与两师会诊" width="360"> | <img src="docs/assets/screenshots/mobile-home.jpg" alt="移动端亮色首页" width="160"> |

---

## 快速开始

**环境要求**：Node.js ≥ 22.5，npm。完整能力建议配置一个 OpenAI 兼容模型；不配置也能使用全部确定性排盘、两师会诊与本地规则会诊。

```bash
git clone https://github.com/badhope/augur.git
cd augur
npm install --legacy-peer-deps
cp .env.example .env

# 终端 1：Web 平台（默认 http://127.0.0.1:3000）
npm run dev

# 终端 2（可选）：AI 会诊服务（默认 http://127.0.0.1:3100）
npm run dev:agent
```

`.env` 最少需要关注：

| 变量 | 作用 |
| --- | --- |
| `BETTER_AUTH_SECRET` | 会话签名密钥，生产环境必须改为 ≥32 位随机串 |
| `AUGUR_ENCRYPTION_KEY` | 敏感数据 AES-256-GCM 主密钥；不填则回退到 `BETTER_AUTH_SECRET` |
| `AUGUR_DB_PATH` | SQLite 路径，默认仓库根 `.data/augur.sqlite` |
| `AUGUR_AGENT_URL` | 指向 Agent（本地默认 `http://127.0.0.1:3100`）；留空只使用本地规则 |
| `DEEPSEEK_API_KEY` 或 `AUGUR_AGENT_BASE_URL` + `AUGUR_AGENT_API_KEY` | Agent 的模型凭据；支持 DeepSeek、通义千问、智谱与 OpenAI 兼容中转网关 |
| `AUGUR_AGENT_MODEL` / `AUGUR_AGENT_FALLBACK_MODELS` | 主模型与最多 4 个候选的备用模型，主模型超时/异常/空返回时自动回退 |

生产构建与启动：

```bash
npm run build
npm run start            # 启动 Web（.output/server/index.mjs）
# 另起进程启动 Agent：node apps/agent/dist/server.mjs，并设置 AUGUR_AGENT_URL 指向它
```

自检与发布后冒烟：

```bash
npm run check            # typecheck + 边界/内容门禁 + 全量单测 + build
AUGUR_SMOKE_BASE=https://augur.badhope.top npm run smoke
```

---

## 架构一览

| 模块 | 技术栈与职责 |
| --- | --- |
| `apps/web` | Nuxt 4 + Vue 3 + TypeScript 全栈：SSR 页面、`/api`、Better Auth 邮箱登录、匿名访客 `tj_vid`、Nitro 缓存与安全响应头 |
| `apps/agent` | Mastra + Hono 独立 AI 会诊服务：7 个只读工具、`runAdvisorHarness` 主备回退、Prompt v1/v2 灰度、上下文预算、隐藏推理、AI SDK v7 UIMessage Stream SSE、进程内观测 |
| `packages/core` | 确定性排盘内核（八字/紫微/梅花/奇门/大六壬/相法）、真太阳时与历法、安全网关、古籍检索、六师读象、盲测流程 |
| `packages/db` | SQLite + Drizzle ORM schema、幂等 DDL、WAL 与 `busy_timeout` |
| `packages/shared` | Zod 共享契约、`AUGUR_VERSION`、领域常量与知识词条 |
| `apps/web/public/corpus` | 12 部公版古籍全文（1,870,466 字）、检索清单与章节静态资源 |
| 3D 场景 | Three.js 0.188 + cannon-es 0.20 按需异步分包；17 张 PBR 贴图；ultra/high/lite 三档画质与运行期自动降档 |
| 交互与视觉 | 默认亮色「宣纸青岚」/ 可切换暗色「玄穹观星台」；Motion 弹簧弹层、Sonner 轻提示、NumberFlow 数字、AntV G6 5 图谱、Fontsource 霞鹜文楷、View Transitions、`prefers-reduced-motion` 全套降级 |
| 质量门禁 | Vitest + TypeScript + 边界门禁（版本/依赖方向/语料/旧路由）+ 内容门禁（7 篇文章）+ SSR 构建 |

更完整的模块站位、能力边界与设计原则见 [`docs/PLATFORM.md`](docs/PLATFORM.md)。

---

## 质量与验收

- **自动化**：`npm run check` 通过 **463 tests（core 234 / web 169 / agent 60）** + typecheck + 边界/内容门禁 + build；GitHub Actions 每次 push / PR 运行同一套检查。
- **发布冒烟**：`npm run smoke` 对线上入口执行 11 项健康与核心接口检查。
- **真实浏览器验收**：桌面 1440×900 与移动 390×844、亮/暗双主题与 `prefers-reduced-motion` 逐一巡检，0 console/page error、0 横向溢出；滚动与跳转统一 `utils/motion.ts` 短时缓动、换页即时归位。
- **审计记录**：全仓质量审计见 [`docs/QUALITY-AUDIT.md`](docs/QUALITY-AUDIT.md)，能力矩阵见 [`docs/PRODUCT-AUDIT.md`](docs/PRODUCT-AUDIT.md)，版本沿革见 [`CHANGELOG.md`](CHANGELOG.md)。

---

## 文档

- [平台设计](docs/PLATFORM.md) — 技术选型、页面功能、核心流程与边界
- [产品能力矩阵](docs/PRODUCT-AUDIT.md) — 现在有什么、每个模块的边界在哪
- [全仓质量审计](docs/QUALITY-AUDIT.md) — 逐版本缺陷、修复与线上验收记录
- [AI 会诊审计](docs/AI-CONSULT-AUDIT.md) 与 [AI 会诊总计划](docs/AI-CONSULT-MASTER-PLAN.md)
- [生态替换审计](docs/ECOSYSTEM-AUDIT.md)
- [更新日志](CHANGELOG.md)

---

## 边界声明

Augur 是传统文化研究与自我梳理工具，不替代医疗、法律、投资或心理咨询等专业意见，不承诺任何预测结果；不提供改运、法事、消灾等服务。所有模型输出仅供参考，盘面事实以确定性内核与古籍原文为准。请对自己的选择负责。

## 许可

[MIT](LICENSE) © badhope

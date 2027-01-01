<p align="center">
  <img src="docs/assets/brand/banner-en.svg" alt="Augur — Facts first. Choices second." width="100%">
</p>

<p align="center">
  <strong>Facts first. Choices second.</strong><br>
  Write down the decision you are weighing: deterministic charts supply the facts, two independent masters supply perspective, and primary classical texts plus a verification ledger keep everything checkable.
</p>

<p align="center">
  <strong>English</strong> ·
  <a href="README.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="https://augur.badhope.top"><img src="https://img.shields.io/badge/TRY%20IT-augur.badhope.top-c2573a?style=for-the-badge" alt="Try it live"></a>
  <a href="https://github.com/badhope/augur/actions/workflows/ci.yml"><img src="https://github.com/badhope/augur/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/version-3.0.0-d8a24a" alt="version-3.0.0">
  <img src="https://img.shields.io/badge/Nuxt-4-00DC82" alt="Nuxt 4">
  <img src="https://img.shields.io/badge/license-MIT-2f6f5e" alt="MIT">
</p>

<p align="center">
  <a href="https://augur.badhope.top"><strong>Open the live app → augur.badhope.top</strong></a><br>
  <sub>Ask a question anonymously without signing up. Sign in to save birth profiles and sync notes and AI consultations across devices.</sub>
</p>

---

## See it in motion

<p align="center">
  <img src="docs/assets/demo/augur-demo.gif" alt="Real screen recording: 3D observatory, six divination systems, Qimen nine palaces, Da Liuren four lessons and three transmissions, knowledge graph" width="100%">
</p>

<p align="center"><sub>Recorded from the real production build · 3D observatory → six divination systems → Qimen nine palaces → Da Liuren four lessons and three transmissions → knowledge graph</sub></p>

**Augur** is not a fear-driven "enter your birthday and hear your doom" fortune-telling site. It is a research-oriented divination and reading platform built on three commitments: **deterministic kernels compute the chart facts first; two masters from different schools read the chart independently; every classical citation can be traced back to the original text. AI only summarizes, cross-checks and explains — it can never alter a chart or invent a quotation.**

| What you get | How it actually works |
| --- | --- |
| **Facts computed, not invented** | Six deterministic kernels: Zi Ping BaZi, Zi Wei Dou Shu, Mei Hua Yi Shu, Qimen Dunjia (hourly rotating plate, chaibu dingju), Da Liu Ren (month general added to hour, four lessons and three transmissions) and Xiang Fa observation. True solar time, solar-term calendar, current/next solar term and the daily hexagram are all computed in code |
| **Two independent readings** | Two masters from different schools are selected stably by question, domain and date. Each gives a reading in their own method with explicit disagreements, actionable advice and verifiable assertions. Up to three follow-ups on the same chart without overwriting the original report |
| **Every claim returns to the source** | Full text of **12 public-domain classics — 1,870,466 characters** — with traditional/simplified normalization, chapter reading and citation links back to the exact passage. 14 knowledge entries, a 39-node / 94-edge knowledge graph and 7 methodology articles |
| **AI consultation with thinking, tools and boundaries** | Mastra Agent + AI SDK v7 UIMessage Stream. Raw reasoning stays hidden; only thinking status, latency and tool steps are shown. Seven read-only verification tools, primary/fallback models, multi-turn follow-ups, model preference, evidence budget, answer-version branches, streaming queue, read-only snapshots and Markdown/JSON export. Falls back to local rules when no model is configured |
| **Xuanqiong Observatory 3D** | A real Three.js PBR observatory with **17 high-resolution textures**, cannon-es rigid-body physics (pendulum lantern, flywheel angular momentum, wind-chime chain), cloud sea, sky lanterns, fireflies, aurora and HDR Bloom. Quality tiers **ultra / high / lite** adapt to GPU, memory and core count, downgrade automatically on dropped frames, and fall back to a real captured still under reduced motion or without WebGL |
| **Long-term calibration and privacy** | A verification ledger for marking assertions as fulfilled / not fulfilled / unclear, plus six-master ELO and Wilson lower-bound rankings. Birth profiles, reports, follow-ups, notes and AI consultations are encrypted with AES-256-GCM. Anonymous guest mode, JSON export and confirmed account deletion are supported |

---

## Real screenshots

> All screenshots below are from the v3.0.0 production build at a 1440×900 desktop viewport (390×844 DPR2 for mobile). The AI consultation screenshot was captured live on an anonymous report using model `agnes-3.0-flash-AG`, completed in 6.4 seconds.

| Home · light «Rice Paper & Mist» | Home · dark «Xuanqiong Observatory» | AI streaming consultation · real model |
| :---: | :---: | :---: |
| <img src="docs/assets/screenshots/home-light.jpg" alt="Light home page with 3D observatory" width="360"> | <img src="docs/assets/screenshots/home-dark.jpg" alt="Dark home page with 3D observatory" width="360"> | <img src="docs/assets/screenshots/reading-ai-online.jpg" alt="AI streaming consultation with hidden thinking, tool checks and real model answer" width="360"> |
| **Qimen Dunjia · nine palaces** | **Da Liu Ren · four lessons & three transmissions** | **Knowledge graph · 39 nodes / 94 edges** |
| <img src="docs/assets/screenshots/chart-qimen.jpg" alt="Qimen Dunjia nine-palace chart" width="360"> | <img src="docs/assets/screenshots/chart-liuren.jpg" alt="Da Liu Ren four lessons and three transmissions" width="360"> | <img src="docs/assets/screenshots/graph.jpg" alt="Knowledge graph force layout" width="360"> |
| **Classics search · highlighted matches** | **Reading report · chart overview & two masters** | **Mobile home · 390px** |
| <img src="docs/assets/screenshots/library-search.jpg" alt="Full-text search across 12 classics with highlighted matches" width="360"> | <img src="docs/assets/screenshots/reading.jpg" alt="Reading report with chart overview and two-master consultation" width="360"> | <img src="docs/assets/screenshots/mobile-home.jpg" alt="Mobile light home page" width="160"> |

---

## Quick start

**Requirements:** Node.js ≥ 22.5 and npm. For full AI consultation, configure an OpenAI-compatible model; without one, all deterministic charts, two-master readings and local-rule consultations still work.

```bash
git clone https://github.com/badhope/augur.git
cd augur
npm install --legacy-peer-deps
cp .env.example .env

# Terminal 1: web app (default http://127.0.0.1:3000)
npm run dev

# Terminal 2 (optional): AI consultation agent (default http://127.0.0.1:3100)
npm run dev:agent
```

The most important `.env` variables:

| Variable | Purpose |
| --- | --- |
| `BETTER_AUTH_SECRET` | Session-signing secret; use a random string of 32+ characters in production |
| `AUGUR_ENCRYPTION_KEY` | AES-256-GCM master key for sensitive data; falls back to `BETTER_AUTH_SECRET` if unset |
| `AUGUR_DB_PATH` | SQLite path; defaults to `.data/augur.sqlite` at the repo root |
| `AUGUR_AGENT_URL` | Points to the agent (default `http://127.0.0.1:3100`); leave empty to use local rules only |
| `DEEPSEEK_API_KEY` or `AUGUR_AGENT_BASE_URL` + `AUGUR_AGENT_API_KEY` | Model credentials for the agent; supports DeepSeek, Qwen, Zhipu and OpenAI-compatible gateways |
| `AUGUR_AGENT_MODEL` / `AUGUR_AGENT_FALLBACK_MODELS` | Primary model and up to four fallback candidates; automatic fallback on timeout, error or empty output |

Production build and start:

```bash
npm run build
npm run start            # start the web app (.output/server/index.mjs)
# Start the agent separately: node apps/agent/dist/server.mjs, and point AUGUR_AGENT_URL to it
```

Checks and post-deploy smoke test:

```bash
npm run check            # typecheck + boundary/content gates + all tests + build
AUGUR_SMOKE_BASE=https://augur.badhope.top npm run smoke
```

---

## Architecture at a glance

| Module | Stack and responsibilities |
| --- | --- |
| `apps/web` | Nuxt 4 + Vue 3 + TypeScript full stack: SSR pages, `/api`, Better Auth email login, anonymous guest `tj_vid`, Nitro caching and security headers |
| `apps/agent` | Standalone Mastra + Hono AI consultation service: 7 read-only tools, `runAdvisorHarness` fallback, Prompt v1/v2 rollout, context budget, hidden reasoning, AI SDK v7 UIMessage Stream SSE, in-process metrics |
| `packages/core` | Deterministic kernels (BaZi / Zi Wei / Mei Hua / Qimen / Da Liu Ren / Xiang Fa), true solar time and calendar, safety gateway, classics search, six-master readings, blind-test workflow |
| `packages/db` | SQLite + Drizzle ORM schema, idempotent DDL, WAL and `busy_timeout` |
| `packages/shared` | Shared Zod contracts, `AUGUR_VERSION`, domain constants and knowledge entries |
| `apps/web/public/corpus` | Full text of 12 public-domain classics (1,870,466 characters), search manifest and chapter assets |
| 3D scene | Three.js 0.188 + cannon-es 0.20, loaded asynchronously; 17 PBR textures; ultra/high/lite quality tiers with runtime auto-downgrade |
| Interaction & visual system | Default light «Rice Paper & Mist» and switchable dark «Xuanqiong Observatory»; Motion spring popovers, Sonner toasts, NumberFlow counters, AntV G6 5 graph, Fontsource LXGW WenKai, View Transitions and full `prefers-reduced-motion` fallbacks |
| Quality gates | Vitest + TypeScript + boundary gate (versions / dependency direction / corpus / legacy routes) + content gate (7 articles) + SSR build |

For the full module map, capability boundaries and design principles, see [`docs/PLATFORM.md`](docs/PLATFORM.md) (Chinese).

---

## Quality and verification

- **Automation**: `npm run check` passes **463 tests (core 234 / web 169 / agent 60)** plus typecheck, boundary/content gates and build; GitHub Actions runs the same suite on every push and pull request.
- **Post-deploy smoke test**: `npm run smoke` runs 11 health and core API checks against the live site.
- **Real-browser verification**: Desktop 1440×900 and mobile 390×844, light/dark themes and `prefers-reduced-motion` are checked page by page with 0 console/page errors and 0 horizontal overflow; scrolling and jumps share `utils/motion.ts` with short easing and instant top-reset on route change.
- **Audit trail**: [`docs/QUALITY-AUDIT.md`](docs/QUALITY-AUDIT.md) for the full quality audit, [`docs/PRODUCT-AUDIT.md`](docs/PRODUCT-AUDIT.md) for the capability matrix, and [`CHANGELOG.md`](CHANGELOG.md) for release history.

---

## Docs

- [Platform design](docs/PLATFORM.md) — stack, pages, core flows and boundaries
- [Product capability matrix](docs/PRODUCT-AUDIT.md) — what exists today and where each module ends
- [Full quality audit](docs/QUALITY-AUDIT.md) — defects, fixes and live verification per version
- [AI consultation audit](docs/AI-CONSULT-AUDIT.md) and [AI consultation master plan](docs/AI-CONSULT-MASTER-PLAN.md)
- [Ecosystem replacement audit](docs/ECOSYSTEM-AUDIT.md)
- [Changelog](CHANGELOG.md)

---

## Scope and boundaries

Augur is a traditional-culture research and self-reflection tool. It does not replace medical, legal, financial or mental-health advice and does not guarantee any prediction. It does not offer fate-changing rituals, ceremonies or disaster-removal services. Model output is for reference only; chart facts are grounded in the deterministic kernels and primary classical texts. Please take responsibility for your own choices.

## License

[MIT](LICENSE) © badhope

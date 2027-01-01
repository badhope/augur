<p align="center">
  <img src="docs/assets/brand/banner-ko.svg" alt="Augur — 먼저 사실, 그다음 선택." width="100%">
</p>

<p align="center">
  <strong>먼저 사실, 그다음 선택.</strong><br>
  고민하는 일을 적어 보세요. 결정론적 명반이 사실을 만들고, 두 명의 선생이 서로 다른 관점을 주며, 고전 원문과 응험록이 모든 것을 검증 가능하게 합니다.
</p>

<p align="center">
  <a href="README.md">简体中文</a> ·
  <a href="README.en.md">English</a> ·
  <a href="README.ja.md">日本語</a> ·
  <strong>한국어</strong>
</p>

<p align="center">
  <a href="https://augur.badhope.top"><img src="https://img.shields.io/badge/지금%20체험하기-augur.badhope.top-c2573a?style=for-the-badge" alt="온라인 체험"></a>
  <a href="https://github.com/badhope/augur/actions/workflows/ci.yml"><img src="https://github.com/badhope/augur/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/version-3.0.0-d8a24a" alt="version-3.0.0">
  <img src="https://img.shields.io/badge/Nuxt-4-00DC82" alt="Nuxt 4">
  <img src="https://img.shields.io/badge/license-MIT-2f6f5e" alt="MIT">
</p>

<p align="center">
  <a href="https://augur.badhope.top"><strong>바로 열기 → augur.badhope.top</strong></a><br>
  <sub>가입 없이 익명으로 질문을 시작할 수 있습니다. 로그인하면 출생 정보를 저장하고 노트와 AI 상담을 기기 간에 동기화합니다.</sub>
</p>

---

## 한눈에 보기

<p align="center">
  <img src="docs/assets/demo/augur-demo.gif" alt="실제 화면 녹화: 3D 천문대, 여섯 가지 명반 입구, 기문구궁, 대육임 사과삼전, 지식 그래프" width="100%">
</p>

<p align="center"><sub>실제 프로덕션 빌드 녹화 · 3D 천문대 → 여섯 가지 명반 입구 → 기문구궁 → 대육임 사과삼전 → 지식 그래프</sub></p>

**Augur(관조문사)** 는 생일을 입력하면 길흉을 겁주듯 알려 주는 점술 사이트가 아닙니다. **결정론적 커널이 먼저 명반의 사실을 계산하고, 두 선생이 각자의 유파로 독립해 읽으며, 고전 원문을 한 구절씩 되짚을 수 있는** 전통 문화 연구 플랫폼입니다. AI는 요약·검증·설명만 보태며, 명반을 바꾸거나 인용을 지어낼 수 없습니다.

| 얻는 것 | 실제 방식 |
| --- | --- |
| **사실은 계산하고, 모델이 지어내지 않음** | 자평팔자, 자미두수, 매화역수, 기문둔갑(시가전반·차보정국), 대육임(월장가시·사과삼전), 상법 관찰의 여섯 결정론적 커널. 진태양시, 절기 달력, 현재/다음 절기와 오늘의 괘는 모두 코드가 계산 |
| **두 선생의 독립 상담** | 질문·분야·날짜로 두 선생을 안정적으로 선택해 각자의 방식으로 읽고, 의견 차이·실행 조언·검증 가능한 단언을 명시. 같은 명반에 최대 3회 추가 질문 가능하며 원래 리포트를 덮어쓰지 않음 |
| **모든 말은 원문으로 돌아감** | 민간 공용 고전 **12부, 전체 1,870,466자**를 번체·간체 정규화해 전문 검색, 장별 읽기, 인용에서 원문으로 바로 이동. 지식 항목 14개, 39개 노드 / 94개 관계 지식 그래프, 방법론 글 7편 |
| **생각·도구·경계가 있는 AI 상담** | Mastra Agent + AI SDK v7 UIMessage Stream. 원본 추론은 숨기고 생각 상태·소요 시간·도구 단계만 표시. 읽기 전용 검증 도구 7종, 주 모델→예비 모델 자동 전환, 다중 턴 추가 질문, 모델 선택, 증거 예산, 답변 버전 분기, 스트리밍 대기열, 읽기 전용 스냅샷, Markdown/JSON 내보내기. 모델이 없으면 로컬 규칙으로 자동 전환 |
| **현궁 관성대 3D** | Three.js 실제 PBR 관성대, **고해상도 텍스처 17장**, cannon-es 강체 물리(매단 등불 단진자, 플라이휠 각운동량, 처마 풍경 사슬), 구름 바다·천등·산허리 반딧불·오로라·HDR Bloom. GPU·메모리·코어 수에 따라 **ultra / high / lite** 3단계 자동 선택, 프레임 저하 시 실행 중 자동 하향, 동작 최소화 설정이나 WebGL 미지원 시 실사 이미지로 대체 |
| **장기 검증과 프라이버시** | 단언을 '적중 / 빗나감 / 판단 불가'로 기록하는 응험록, 육사 ELO + 윌슨 하한 순위. 출생 정보·리포트·추가 질문·노트·AI 상담은 AES-256-GCM 암호화. 익명 게스트, JSON 내보내기, 확인 문구 계정 삭제 지원 |

---

## 실제 화면

> 아래 화면은 모두 v3.0.0 프로덕션 빌드를 1440×900 데스크톱 화면(모바일은 390×844 DPR2)에서 촬영한 실제 화면이며 합성 효과 이미지가 아닙니다. AI 상담 화면은 온라인 익명 리포트에서 실제 모델 `agnes-3.0-flash-AG`가 6.4초에 완료한 순간을 촬영했습니다.

| 홈 · 라이트 «선지청람» | 홈 · 다크 «현궁 관성대» | AI 스트리밍 상담 · 실제 모델 |
| :---: | :---: | :---: |
| <img src="docs/assets/screenshots/home-light.jpg" alt="라이트 홈과 3D 관성대" width="360"> | <img src="docs/assets/screenshots/home-dark.jpg" alt="다크 홈과 3D 관성대" width="360"> | <img src="docs/assets/screenshots/reading-ai-online.jpg" alt="생각을 숨긴 AI 상담과 도구 검증" width="360"> |
| **기문둔갑 · 구궁반** | **대육임 · 사과삼전** | **지식 그래프 · 39개 노드 / 94개 관계** |
| <img src="docs/assets/screenshots/chart-qimen.jpg" alt="기문둔갑 구궁반" width="360"> | <img src="docs/assets/screenshots/chart-liuren.jpg" alt="대육임 사과삼전과 천지반" width="360"> | <img src="docs/assets/screenshots/graph.jpg" alt="지식 그래프 포스 레이아웃" width="360"> |
| **고전 검색 · 원문 하이라이트** | **질문 리포트 · 명반 개요와 두 선생** | **모바일 홈 · 390px** |
| <img src="docs/assets/screenshots/library-search.jpg" alt="고전 12부 전문 검색과 하이라이트" width="360"> | <img src="docs/assets/screenshots/reading.jpg" alt="질문 리포트와 두 선생 상담" width="360"> | <img src="docs/assets/screenshots/mobile-home.jpg" alt="모바일 라이트 홈" width="160"> |

---

## 빠른 시작

**요구 사항**: Node.js ≥ 22.5, npm. 전체 AI 상담을 쓰려면 OpenAI 호환 모델을 설정하세요. 모델이 없어도 결정론적 명반, 두 선생 상담, 로컬 규칙 상담은 모두 동작합니다.

```bash
git clone https://github.com/badhope/augur.git
cd augur
npm install --legacy-peer-deps
cp .env.example .env

# 터미널 1: 웹 앱 (기본 http://127.0.0.1:3000)
npm run dev

# 터미널 2(선택): AI 상담 에이전트 (기본 http://127.0.0.1:3100)
npm run dev:agent
```

`.env`에서 최소한 확인할 변수:

| 변수 | 역할 |
| --- | --- |
| `BETTER_AUTH_SECRET` | 세션 서명 비밀 값. 프로덕션에서는 32자 이상 무작위 문자열로 변경 |
| `AUGUR_ENCRYPTION_KEY` | 민감 데이터 AES-256-GCM 마스터 키. 비우면 `BETTER_AUTH_SECRET` 사용 |
| `AUGUR_DB_PATH` | SQLite 경로. 기본값은 저장소 루트 `.data/augur.sqlite` |
| `AUGUR_AGENT_URL` | Agent 주소(기본 `http://127.0.0.1:3100`). 비우면 로컬 규칙만 사용 |
| `DEEPSEEK_API_KEY` 또는 `AUGUR_AGENT_BASE_URL` + `AUGUR_AGENT_API_KEY` | Agent 모델 자격 증명. DeepSeek, Qwen, Zhipu, OpenAI 호환 게이트웨이 지원 |
| `AUGUR_AGENT_MODEL` / `AUGUR_AGENT_FALLBACK_MODELS` | 주 모델과 최대 4개 예비 후보. 시간 초과·오류·빈 응답 시 자동 순차 전환 |

프로덕션 빌드와 실행:

```bash
npm run build
npm run start            # 웹 앱 시작 (.output/server/index.mjs)
# Agent는 별도 프로세스로 실행: node apps/agent/dist/server.mjs, AUGUR_AGENT_URL을 해당 주소로 지정
```

검사와 배포 후 스모크 테스트:

```bash
npm run check            # typecheck + 경계/콘텐츠 게이트 + 전체 테스트 + build
AUGUR_SMOKE_BASE=https://augur.badhope.top npm run smoke
```

---

## 아키텍처 한눈에 보기

| 모듈 | 기술 스택과 책임 |
| --- | --- |
| `apps/web` | Nuxt 4 + Vue 3 + TypeScript 풀스택: SSR 페이지, `/api`, Better Auth 이메일 로그인, 익명 게스트 `tj_vid`, Nitro 캐시와 보안 헤더 |
| `apps/agent` | 독립 Mastra + Hono AI 상담 서비스: 읽기 전용 도구 7종, `runAdvisorHarness` 폴백, Prompt v1/v2 점진 배포, 컨텍스트 예산, 추론 비공개, AI SDK v7 UIMessage Stream SSE, 프로세스 내 메트릭 |
| `packages/core` | 결정론적 커널(팔자/자미/매화/기문/육임/상법), 진태양시와 역법, 안전 게이트, 고전 검색, 육사 해석, 블라인드 테스트 |
| `packages/db` | SQLite + Drizzle ORM 스키마, 멱등 DDL, WAL과 `busy_timeout` |
| `packages/shared` | 공유 Zod 계약, `AUGUR_VERSION`, 도메인 상수와 지식 항목 |
| `apps/web/public/corpus` | 공용 고전 12부 전문(1,870,466자), 검색 매니페스트와 장별 자산 |
| 3D 장면 | Three.js 0.188 + cannon-es 0.20 비동기 로드. PBR 텍스처 17장. ultra/high/lite 3단계 화질과 실행 중 자동 하향 |
| 인터랙션과 시각 | 기본 라이트 «선지청람», 전환 가능한 다크 «현궁 관성대». Motion 스프링 팝오버, Sonner 토스트, NumberFlow 숫자 연출, AntV G6 5 그래프, Fontsource 여하문해, View Transitions, `prefers-reduced-motion` 전면 대응 |
| 품질 게이트 | Vitest + TypeScript + 경계 게이트(버전/의존 방향/코퍼스/구 라우트) + 콘텐츠 게이트(글 7편) + SSR 빌드 |

모듈 배치, 기능 경계, 설계 원칙의 자세한 내용은 [`docs/PLATFORM.md`](docs/PLATFORM.md)(중국어)를 참고하세요.

---

## 품질과 검증

- **자동화**: `npm run check`가 **463개 테스트(core 234 / web 169 / agent 60)** + typecheck + 경계/콘텐츠 게이트 + build를 통과합니다. GitHub Actions가 모든 push와 PR에서 같은 검사를 실행합니다.
- **배포 후 스모크**: `npm run smoke`가 라이브 사이트에서 11개 상태 및 핵심 API 검사를 수행합니다.
- **실제 브라우저 검증**: 데스크톱 1440×900과 모바일 390×844, 라이트/다크 테마, `prefers-reduced-motion`을 페이지마다 확인해 console/page error 0, 가로 넘침 0을 유지합니다. 스크롤과 이동은 `utils/motion.ts`로 통일해 짧게 이징하고, 경로 전환 시 즉시 맨 위로 돌아갑니다.
- **감사 기록**: 전체 품질 감사는 [`docs/QUALITY-AUDIT.md`](docs/QUALITY-AUDIT.md), 기능 매트릭스는 [`docs/PRODUCT-AUDIT.md`](docs/PRODUCT-AUDIT.md), 변경 이력은 [`CHANGELOG.md`](CHANGELOG.md)에 있습니다.

---

## 문서

- [플랫폼 설계](docs/PLATFORM.md) — 기술 선택, 페이지 기능, 핵심 흐름과 경계
- [제품 기능 매트릭스](docs/PRODUCT-AUDIT.md) — 현재 가진 것과 각 모듈의 경계
- [전체 품질 감사](docs/QUALITY-AUDIT.md) — 버전별 결함, 수정, 라이브 검증 기록
- [AI 상담 감사](docs/AI-CONSULT-AUDIT.md)와 [AI 상담 마스터 플랜](docs/AI-CONSULT-MASTER-PLAN.md)
- [생태계 대체 감사](docs/ECOSYSTEM-AUDIT.md)
- [변경 로그](CHANGELOG.md)

---

## 경계 선언

Augur는 전통 문화 연구와 자기 정리를 위한 도구이며, 의료·법률·투자·심리 상담 등 전문가의 조언을 대신하지 않습니다. 어떠한 예측 결과도 보장하지 않으며, 개운 의식·법사·재앙 제거 등의 서비스를 제공하지 않습니다. 모델 출력은 참고용이며, 명반의 사실은 결정론적 커널과 고전 원문을 기준으로 합니다. 선택에 대한 책임은 사용자 본인에게 있습니다.

## 라이선스

[MIT](LICENSE) © badhope

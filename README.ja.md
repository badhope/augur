<p align="center">
  <img src="docs/assets/brand/banner-ja.svg" alt="Augur — 事実を先に、選択は後に。" width="100%">
</p>

<p align="center">
  <strong>事実を先に、選択は後に。</strong><br>
  迷っていることを書き出しましょう。決定論的な排盤が事実を示し、二人の先生が異なる視点を与え、古籍の原文と検証帳がすべてを照合可能にします。
</p>

<p align="center">
  <a href="README.md">简体中文</a> ·
  <a href="README.en.md">English</a> ·
  <strong>日本語</strong> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="https://augur.badhope.top"><img src="https://img.shields.io/badge/今すぐ試す-augur.badhope.top-c2573a?style=for-the-badge" alt="オンラインで試す"></a>
  <a href="https://github.com/badhope/augur/actions/workflows/ci.yml"><img src="https://github.com/badhope/augur/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/version-3.0.0-d8a24a" alt="version-3.0.0">
  <img src="https://img.shields.io/badge/Nuxt-4-00DC82" alt="Nuxt 4">
  <img src="https://img.shields.io/badge/license-MIT-2f6f5e" alt="MIT">
</p>

<p align="center">
  <a href="https://augur.badhope.top"><strong>オンラインで開く → augur.badhope.top</strong></a><br>
  <sub>登録なしで匿名の問いを試せます。ログインすると出生情報を保存し、ノートと AI 鑑定を端末間で同期できます。</sub>
</p>

---

## 一目でわかる

<p align="center">
  <img src="docs/assets/demo/augur-demo.gif" alt="実際の録画：3D 観星台、六種の排盤入口、奇門九宮、大六壬の四課三伝、知識グラフ" width="100%">
</p>

<p align="center"><sub>本番ビルドの実録画 · 3D 観星台 → 六種の排盤入口 → 奇門九宮 → 大六壬 四課三伝 → 知識グラフ</sub></p>

**Augur（観兆問事）** は「誕生日を入れると吉凶を告げる」脅し型の占いサイトではありません。**決定論的なカーネルが盤面の事実を先に計算し、二人の先生がそれぞれの流派で独立に読み、古籍の原文を一語ずつ照合できる**、伝統文化研究のための問いと読書のプラットフォームです。AI は要約・照合・説明の補助に徹し、盤面を書き換えることも引用を捏造することもできません。

| 手に入るもの | 実現方法 |
| --- | --- |
| **事実は計算する、モデルに作らせない** | 子平八字・紫微斗数・梅花易数・奇門遁甲（時家転盤・拆補定局）・大六壬（月将加時・四課三伝）・相法観察の六つの決定論的カーネル。真太陽時、節気暦、現在と次の節気、今日の一卦はすべてコードで計算 |
| **二人の先生による独立鑑定** | 質問・分野・日付から安定して二人の先生を選び、それぞれの流儀で読み、相違点・行動のヒント・検証可能な断言を明示。同じ盤への追問は最大3回、元のレポートは上書きしない |
| **すべての発言が原文に戻れる** | 公版古籍 **12 部・全文 1,870,466 字**を簡繁正規化して全文検索、章ごとの読書、引用から原文へ直接リンク。14 の知識項目、39 ノード / 94 関係の知識グラフ、7 本の方法論記事 |
| **思考・ツール・境界を持った AI 鑑定** | Mastra Agent + AI SDK v7 UIMessage Stream。生の推論は隠し、思考状態・所要時間・ツール手順だけを表示。読み取り専用の照合ツール 7 種、主モデルから予備モデルへの自動フォールバック、複数ターンの追問、モデル選択、証拠予算、回答バージョンの分岐、ストリーミング待ち行列、読み取り専用スナップショット、Markdown/JSON 書き出し。モデル未設定時はローカル規則に自動フォールバック |
| **玄穹観星台 3D** | Three.js による本物の PBR 観星台、**17 枚の高解像度テクスチャ**、cannon-es 剛体物理（吊り灯籠の単振り子、飛輪の角運動量、軒先の風鈴チェーン）、雲海・天灯・山腰の蛍・オーロラ・HDR Bloom。GPU・メモリ・コア数に応じて **ultra / high / lite** を自動選択し、フレーム落ち時は実行中に自動降格。動きを減らす設定や WebGL 非対応時は実写にフォールバック |
| **長期検証とプライバシー** | 断言を「当たった / 外れた / 判断不能」で記録する検証帳、六師の ELO + Wilson 下限ランキング。出生情報・レポート・追問・ノート・AI 鑑定は AES-256-GCM で暗号化。匿名ゲスト、JSON 書き出し、確認付きのアカウント削除に対応 |

---

## 実際の画面

> 以下はすべて v3.0.0 本番ビルドを 1440×900 のデスクトップ表示領域（モバイルは 390×844 DPR2）で撮影した実画面です。合成した効果図は使っていません。AI 鑑定の画面は、オンラインの匿名レポートで実際のモデル `agnes-3.0-flash-AG` が 6.1 秒で完了した際の実撮影です。

| ホーム · 明色「宣紙青嵐」 | ホーム · 暗色「玄穹観星台」 | AI ストリーミング鑑定 · 実モデル |
| :---: | :---: | :---: |
| <img src="docs/assets/screenshots/home-light.jpg" alt="明色ホームと 3D 観星台" width="360"> | <img src="docs/assets/screenshots/home-dark.jpg" alt="暗色ホームと 3D 観星台" width="360"> | <img src="docs/assets/screenshots/reading-ai-online.jpg" alt="思考を隠した AI 鑑定とツール照合" width="360"> |
| **奇門遁甲 · 九宮盤** | **大六壬 · 四課三伝** | **知識グラフ · 39 ノード / 94 関係** |
| <img src="docs/assets/screenshots/chart-qimen.jpg" alt="奇門遁甲の九宮盤" width="360"> | <img src="docs/assets/screenshots/chart-liuren.jpg" alt="大六壬の四課三伝と天地盤" width="360"> | <img src="docs/assets/screenshots/graph.jpg" alt="知識グラフの力指向レイアウト" width="360"> |
| **古籍検索 · 原文ハイライト** | **問いのレポート · 盤面概要と二師** | **モバイルホーム · 390px** |
| <img src="docs/assets/screenshots/library-search.jpg" alt="十二部の古籍全文検索とハイライト" width="360"> | <img src="docs/assets/screenshots/reading.jpg" alt="問いのレポートと二人の先生の鑑定" width="360"> | <img src="docs/assets/screenshots/mobile-home.jpg" alt="モバイルの明色ホーム" width="160"> |

---

## クイックスタート

**必要環境**：Node.js ≥ 22.5、npm。完全な AI 鑑定を使うには OpenAI 互換モデルを設定してください。設定しなくても、決定論的排盤・二師鑑定・ローカル規則鑑定はすべて利用できます。

```bash
git clone https://github.com/badhope/augur.git
cd augur
npm install --legacy-peer-deps
cp .env.example .env

# ターミナル1：Web アプリ（既定 http://127.0.0.1:3000）
npm run dev

# ターミナル2（任意）：AI 鑑定サービス（既定 http://127.0.0.1:3100）
npm run dev:agent
```

`.env` で最低限押さえる変数：

| 変数 | 役割 |
| --- | --- |
| `BETTER_AUTH_SECRET` | セッション署名用シークレット。本番では 32 文字以上のランダム文字列に変更 |
| `AUGUR_ENCRYPTION_KEY` | 機密データの AES-256-GCM マスターキー。未設定時は `BETTER_AUTH_SECRET` を使用 |
| `AUGUR_DB_PATH` | SQLite のパス。既定はリポジトリ直下 `.data/augur.sqlite` |
| `AUGUR_AGENT_URL` | Agent の接続先（既定 `http://127.0.0.1:3100`）。空にするとローカル規則のみ使用 |
| `DEEPSEEK_API_KEY` または `AUGUR_AGENT_BASE_URL` + `AUGUR_AGENT_API_KEY` | Agent のモデル認証情報。DeepSeek・通義千問・智譜・OpenAI 互換ゲートウェイに対応 |
| `AUGUR_AGENT_MODEL` / `AUGUR_AGENT_FALLBACK_MODELS` | 主モデルと最大4つの予備候補。タイムアウト・異常・空応答時に自動で順次フォールバック |

本番ビルドと起動：

```bash
npm run build
npm run start            # Web を起動（.output/server/index.mjs）
# Agent は別プロセスで起動：node apps/agent/dist/server.mjs、AUGUR_AGENT_URL をそこへ向ける
```

チェックと公開後のスモークテスト：

```bash
npm run check            # typecheck + 境界/コンテンツゲート + 全テスト + build
AUGUR_SMOKE_BASE=https://augur.badhope.top npm run smoke
```

---

## アーキテクチャ概要

| モジュール | 技術スタックと責務 |
| --- | --- |
| `apps/web` | Nuxt 4 + Vue 3 + TypeScript フルスタック：SSR ページ、`/api`、Better Auth メールログイン、匿名ゲスト `tj_vid`、Nitro キャッシュとセキュリティヘッダー |
| `apps/agent` | 独立した Mastra + Hono AI 鑑定サービス：読み取り専用ツール7種、`runAdvisorHarness` フォールバック、Prompt v1/v2 段階配信、コンテキスト予算、推論の非表示、AI SDK v7 UIMessage Stream SSE、プロセス内メトリクス |
| `packages/core` | 決定論的カーネル（八字/紫微/梅花/奇門/六壬/相法）、真太陽時と暦、安全ゲート、古籍検索、六師の読み、ブラインドテスト |
| `packages/db` | SQLite + Drizzle ORM スキーマ、冪等 DDL、WAL と `busy_timeout` |
| `packages/shared` | 共有 Zod 契約、`AUGUR_VERSION`、領域定数と知識項目 |
| `apps/web/public/corpus` | 公版古籍 12 部の全文（1,870,466 字）、検索マニフェストと章アセット |
| 3D シーン | Three.js 0.188 + cannon-es 0.20 を非同期ロード。PBR テクスチャ 17 枚。ultra/high/lite の3段階の画質と実行時自動降格 |
| 操作感と視覚 | 既定の明色「宣紙青嵐」と切替可能な暗色「玄穹観星台」。Motion のスプリング表示、Sonner トースト、NumberFlow 数値演出、AntV G6 5 グラフ、Fontsource 霞鶩文楷、View Transitions、`prefers-reduced-motion` の全面的なフォールバック |
| 品質ゲート | Vitest + TypeScript + 境界ゲート（バージョン/依存方向/コーパス/旧ルート）+ コンテンツゲート（記事7本）+ SSR ビルド |

モジュールの配置、能力の境界、設計原則の詳細は [`docs/PLATFORM.md`](docs/PLATFORM.md)（中国語）をご覧ください。

---

## 品質と検証

- **自動化**：`npm run check` は **463 テスト（core 234 / web 169 / agent 60）** + typecheck + 境界/コンテンツゲート + build を通過。GitHub Actions が push ごとに同じ検査を実行します。
- **公開後スモーク**：`npm run smoke` が公開サイトに対して 11 項目のヘルスチェックと主要 API 検査を実行します。
- **実ブラウザ検証**：デスクトップ 1440×900 とモバイル 390×844、明暗テーマ、`prefers-reduced-motion` をページごとに確認し、console/page error 0、横溢れ 0 を維持。スクロールとジャンプは `utils/motion.ts` に統一し、ページ遷移時は即座に先頭へ戻ります。
- **監査記録**：全リポジトリの品質監査は [`docs/QUALITY-AUDIT.md`](docs/QUALITY-AUDIT.md)、能力一覧は [`docs/PRODUCT-AUDIT.md`](docs/PRODUCT-AUDIT.md)、変更履歴は [`CHANGELOG.md`](CHANGELOG.md)。

---

## ドキュメント

- [プラットフォーム設計](docs/PLATFORM.md) — 技術選定、ページ機能、主要フローと境界
- [製品能力マトリクス](docs/PRODUCT-AUDIT.md) — 現在できることと各モジュールの境界
- [全リポジトリ品質監査](docs/QUALITY-AUDIT.md) — バージョンごとの不具合、修正、公開検証記録
- [AI 鑑定監査](docs/AI-CONSULT-AUDIT.md) と [AI 鑑定マスタープラン](docs/AI-CONSULT-MASTER-PLAN.md)
- [エコシステム置換監査](docs/ECOSYSTEM-AUDIT.md)
- [変更履歴](CHANGELOG.md)

---

## 境界声明

Augur は伝統文化の研究と自己整理のためのツールであり、医療・法律・投資・心理カウンセリングなどの専門的助言の代わりにはなりません。いかなる予測結果も保証しません。開運儀式、法事、厄除けなどのサービスは提供しません。モデルの出力は参考情報であり、盤面の事実は決定論的カーネルと古籍の原文に基づきます。選択の責任はご自身にお持ちください。

## ライセンス

[MIT](LICENSE) © badhope

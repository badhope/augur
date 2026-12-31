# Augur v2.3.0 收尾计划：代码体检、六系统补齐与样式模块化

> 起点：v2.2.0（2026-12-31）。原则：只做真实缺口、旧代码清理、模块化与回归验证；不新增外部门派与产品边界，不把内部计划勾完当作质量完成。
>
> **状态：全部完成（2026-12-31）。v2.3.0 已发布上线，三端同步、tag/Release、GZ 源站部署与线上验收通过，证据见 `docs/QUALITY-AUDIT.md` 第 29 节。**

## A. v2.2.0 遗留缺口补齐

- [x] A1 首页「六副镜片」补齐奇门遁甲、大六壬、相法观察三张体系卡；首页 `systems` 从 3 项扩为 6 项，链接指向 `/chart?tab=bazi|ziwei|meihua|qimen|liuren|xiangfa`。
- [x] A2 提取 `SystemArt.vue`：六个体系各一幅主题感知 SVG 小景（八字四柱、紫微十二宫、梅花六爻、奇门九宫、六壬四课三传、相法七类观察点），暗色/亮色/移动端复用主题变量。
- [x] A3 首页步骤文案与 OG 描述改为六系统口径；清除注释中的「三套系统 / 三师」残留。
- [x] A4 关于页六系统对齐：默认引擎 6 项（八字/紫微/梅花/奇门/六壬/相法文字观察）、步骤 02 写清有生辰/无生辰排盘范围、步骤 03 写清六师选对、AI 会诊说明不再称「第四席」。
- [x] A5 `.steps-grid-six` 响应式：桌面 3 列、平板 2 列、手机 1 列。

## B. 旧代码、旧内容清理

- [x] B1 移除 Web 旧代理 `POST /api/consult` 与 `POST /api/consult/stream`（`server/api/consult.post.ts`、`server/api/consult/stream.post.ts`）。
- [x] B2 移除 Agent 旧 NDJSON 路由 `POST /api/consult/stream`；内部 `consultStream` 事件管线保留供 UIMessage Stream 适配层使用，不作为 HTTP 端点暴露。
- [x] B3 Agent `app.test.ts` 删除旧 NDJSON 路由测试并新增「旧接口已 404」回归，测试数 61 → 60。
- [x] B4 清理 `main.css` 中旧版会诊结果 CSS：`.agent-result*`、`.agent-pill*`、`.agent-point*`、`.agent-empty`、`.agent-sources*`、`.ai-thinking-note`、`.ai-tool-list` 共 41 条规则（约 288 行）。
- [x] B5 文档去除现行接口里的「旧 NDJSON 保留兼容」表述（历史 CHANGELOG 条目保留原貌），在 PLATFORM / AI-CONSULT-MASTER-PLAN 标注 v2.3.0 移除。
- [x] B6 全仓检索 `2.2.0` / `2.0.1` 硬编码与「三师/三套系统」当前文案，运行时代码仅剩结构测试中的防回归断言。

## C. 模块化与版本单一真源

- [x] C1 `@augur/shared` 新增 `AUGUR_VERSION = '2.3.0'`；Web `/api/health`、Agent `/health`、`/api/harness/metrics`（原硬编码 2.0.1）、页脚、关于页统一读取。
- [x] C2 根包与五个 workspace 版本同步 2.3.0；`package-lock.json` 通过 `npm install --package-lock-only` 刷新 workspace 版本与内部依赖。
- [x] C3 `main.css` 从 9,812 行拆为 5 个模块：`main.css`（基础/首页/问事/排盘/文章/应验簿/响应式/打印）、`report.css`、`knowledge.css`、`reader.css`、`ai-consult-v2.css`；Nuxt `css` 数组保持原加载顺序，级联不变。
- [x] C4 `scripts/check-boundaries.mjs` 升级：版本门禁改查 `AUGUR_VERSION` 单一真源并禁止 Web/Agent 写死版本字面量；新增旧会诊代理/路由回流检查。
- [x] C5 新增 `apps/web/tests/structure.test.ts` 5 例：版本单一真源与六包一致、首页六卡六插图、关于页六系统、旧端点移除、CSS 拆分与死样式清除。

## D. 验证与发布门禁

- [x] D1 `npm run check`：450 tests（core 233 / web 157 / agent 60）+ typecheck + 边界/内容门禁 + build 全绿。
- [x] D2 本地生产构建 Playwright：首页 6 卡 / 6 SVG（`data-art` 六种）、页脚 v2.3.0；关于页 6 张默认引擎卡与 v2.3.0；11 个公开页面 0 横向溢出；390px 首页无溢出且六卡可横滑；`/api/health`=2.3.0；旧 `/api/consult`、`/api/consult/stream` 均 404。
- [x] D3 本地截图复核：亮/暗六卡、关于六卡、移动端首页；修复六壬三传节点在暗色下文字不可见的对比度问题。
- [x] D4 提交 PR、CI 通过、合入 `main`，三端（GitHub/Gitee/GitCode）同步并打 `v2.3.0` tag / GitHub Release。
- [x] D5 腾讯云 GZ 源站部署（`/opt/augur/app` 拉到 Gitee main → `npm ci` → `npm run build` → 重启 `augur-web`/`augur-agent`），清理临时文件；不动 HK 反代与其它实例。
- [x] D6 线上 `/api/health`、Agent `/health`、`/api/harness/metrics` 均为 2.3.0；`npm run smoke` 11/11；线上 Playwright 验收首页六卡/关于页六系统/旧端点 404/移动端并补拍线上截图；更新 QUALITY-AUDIT 第 29 节与记忆卡。

## E. 明确不做

- 不新增第七门派、不做吉凶判词；相法观察仍只读文字自述，绝不接图像/人脸识别。
- 不恢复旧 `/api/consult` 系列代理或 NDJSON 端点；不为了「兼容」保留无调用方旧代码。
- 不重写 3D 观星台与主题 token；CSS 拆分仅按原顺序拆文件、删死规则，不改视觉体系。
- 不将验收截图、临时脚本或测试数据库入库。

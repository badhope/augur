# Augur v2.4.0 体验收口计划：水合修复、口径更正与键盘可访问性

> 起点：v2.3.0（2026-12-31）。原则：只处理本轮真实体验审计发现的缺陷与低风险高价值打磨；不加门派、不改数据/接口边界、不重构视觉体系；不把计划勾完当作质量完成，以生产构建与线上实测为准。
>
> **状态：全部完成（2026-12-31）。v2.4.0 已发布上线，三端同步、tag/Release、GZ 源站部署与线上验收通过，证据见 `docs/QUALITY-AUDIT.md` 第 30 节。**

## A. 真实缺陷修复

- [x] A1 定位并修复首页 hydration mismatch：`vue-sonner` `<Toaster>` SSR 输出带属性的空 `<div>`，客户端挂载真实 toaster 导致节点不一致；`app.vue` 将 `<Toaster>` 包入 `<ClientOnly>`，SSR 不再输出该节点。
- [x] A2 首页 `stat-strip` 第三格「3 套确定性排盘内核」更正为「6 套」，与 v2.3.0 六系统对齐。
- [x] A3 `ChannelBar.vue` 过期注释「三套页签」更新为「六套体系与合盘页签」。

## B. 交互与可访问性

- [x] B1 `SectionTabs.vue` 支持 WAI-ARIA tablist 键盘漫游：方向键循环、Home/End 首尾、仅当前页签 `tabindex=0`、切换后焦点跟随；覆盖典籍阅览室与六师榜页签。
- [x] B2 `/chart` 七页签（六体系 + 合盘对比）补齐同等键盘漫游与 `id` / `tabindex` 管理。
- [x] B3 典籍检索结果区增加 `aria-live="polite"`，检索完成后读屏可获知结果区域更新。

## C. 测试与回归

- [x] C1 `apps/web/tests/structure.test.ts` 升级为 v2.4.0：版本断言 2.4.0；新增「Toaster 仅在 ClientOnly 内 + 首页 6 套 + ChannelBar 新口径」与「SectionTabs / chart 键盘支持 + library aria-live」2 例（共 7 例）。
- [x] C2 根包与五个 workspace 版本同步 2.4.0，`package-lock.json` 刷新；`@augur/shared` 的 `AUGUR_VERSION = '2.4.0'`，边界门禁通过。
- [x] C3 `npm run check`：452 tests（core 233 / web 159 / agent 60）+ typecheck + 边界/内容门禁 + build 全绿。

## D. 验收与发布

- [x] D1 本地生产构建 Playwright：14 个公开路由 0 console/page error、0 横向溢出；首页无 hydration 告警、统计条 6 套；验证键盘方向键 / Home / End 在典籍页签、六师榜页签、排盘七页签切换并聚焦；典籍点「全文检索」→ 输入「体用」→ 19 处命中覆盖 7 部书；摇签流程正常；390px 移动端无横向溢出。
- [x] D2 截图复核亮/暗首页、书签检索结果、排盘页签与 390px 首页；截图存 `Augur全计划验收/local-v240/`（不入库）。
- [x] D3 提交 PR、CI 通过、合入 `main`，三端（GitHub/Gitee/GitCode）同步并打 `v2.4.0` tag / GitHub Release。
- [x] D4 腾讯云 GZ 源站 `/opt/augur/app` 拉 Gitee main → `npm ci` → `npm run build` → 重启 `augur-web`/`augur-agent`；不动 HK 反代与其它实例，清理临时部署日志。
- [x] D5 线上 `/api/health`、Agent `/health`、`/api/harness/metrics` 均 2.4.0；`npm run smoke` 11/11；线上 Playwright 复核 0 error / 0 溢出 / 水合干净 / 键盘页签 / 统计 6 套并补拍线上截图；更新 QUALITY-AUDIT 第 30 节、PRODUCT-AUDIT 第 8 节与记忆卡。

## E. 明确不做

- 不新增第七门派、不改六系统与两师会诊边界，不改 AI 会诊协议与模型配置。
- 不为页签键盘支持引入第三方组件库；不重写视觉与主题 token。
- 不将验收截图、临时脚本或测试数据库入库。

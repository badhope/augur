# Augur v2.5.0 语义与可访问性强化计划

> 起点：v2.4.0（2026-12-31）。原则：只修复本轮严格审计发现的真实语义 / 可访问性问题并补回归；不改数据、不改 API、不改视觉体系、不新增门派。
>
> **状态：进行中（2026-12-31）。代码、回归与本地验收完成，待发布与线上复核。**

## A. 语义与可访问性修复

- [x] A1 典籍章节页 `chapter-main`、知识词条详情页 `kb-detail-main` 的嵌套 `<main>` 改为 `<article>`，保留类名与样式。
- [x] A2 默认布局新增「跳到主要内容」`.skip-link`，主区域 `id="main-content"` + `tabindex="-1"`；`main.css` 增加仅聚焦可见的跳转样式。
- [x] A3 `SectionTabs` 增加 `idPrefix` 与页签 `id` / `aria-controls`；典籍阅览室（`library`）、六师榜（`masters`）面板补 `id`、`role="tabpanel"`、`aria-labelledby`。
- [x] A4 `/chart` 七页签补 `:aria-controls`，结果区补 `:id`、`role="tabpanel"`、`:aria-labelledby`、`aria-live="polite"`。
- [x] A5 移除 `SiteHeader.vue` / `MobileDrawer.vue` 主题按钮上与动态动作标签冲突的 `aria-pressed="isLight"`；`nuxt.config.ts` 的 `color-scheme` 改为 `light dark`。
- [x] A6 `KnowledgeGraphCanvas.client.vue` 渲染后把 G6 canvas 统一设为 `tabindex="-1"`、`aria-hidden="true"`，容器补 `role="img"` 与说明。
- [x] A7 典籍检索表单补 `role="search"` 与 `aria-label="典籍全文检索"`。

## B. 测试与版本

- [x] B1 `structure.test.ts` 7 → 9 例：新增语义（单 main / skip link / color-scheme）与可访问性（页签面板关联 / chart live region / 图谱 canvas / 主题按钮）两组断言。
- [x] B2 根包与五个 workspace 版本同步 2.5.0；`@augur/shared` 的 `AUGUR_VERSION = '2.5.0'`；lock 刷新；边界门禁通过。
- [x] B3 `npm run check`：454 tests（core 233 / web 161 / agent 60）+ typecheck + 边界/内容门禁 + build 全绿。

## C. 验收与发布

- [x] C1 本地生产构建 Playwright：全部公开路由桌面 + 390px 移动端 0 console/page error、0 横向溢出、唯一 `<main>`；skip link 可聚焦且 Enter 跳到主区域；图谱画布无正 tabindex；页签 ARIA 关联与键盘切换正常；典籍检索「体用」19 处。
- [x] C2 截图复核并保存到 `Augur全计划验收/local-v250/`（不入库）。
- [ ] C3 提交 PR、CI 通过、合入 `main`，三端同步，打 `v2.5.0` tag / GitHub Release。
- [ ] C4 腾讯云 GZ 源站部署到 Gitee main → 重启 `augur-web` / `augur-agent`；不动 HK 反代与其它实例。
- [ ] C5 线上健康检查与 `smoke` 11/11、线上 Playwright 复核并补拍 `online-v250/`；更新 QUALITY-AUDIT 第 31 节、PRODUCT-AUDIT 第 9 节与记忆卡。

## D. 明确不做

- 不重做视觉体系、不改编排与主题 token；不改六系统、两师会诊与 AI 协议。
- 不引入新的 UI/无障碍依赖；不将截图、测试库或临时脚本入库。

# Augur v2.2.0 收尾计划：六师全量与遗留清零

> 目标：把仓库里所有「还没做完」的可见项一次列清、一次做完。原则不变：盘面只给确定性事实，引文必须能回站内古籍逐字核对，解读不做绝对吉凶，测试与截图验收缺一不可。

## 1. 范围盘点（来源：v2.1.1 之后逐项审计）

### A. 三位规划中大师尚未启用
- [x] `qimen`（奇门遁甲）：`status: planned`、`kernel: none`，目前只展示方法卡
- [x] `liuren`（大六壬）：`status: planned`、`kernel: none`，目前只展示方法卡
- [x] `xiangfa`（相法与现代观察）：`status: planned`、`kernel: none`，只读文字自述，不接图像/人脸识别

### B. 六师化联动
- [x] 核心契约：`MasterKernel` / `ChartFact.kind` 增加 `qimen` / `liuren` / `xiangfa`
- [x] 确定性内核：qimen（`qimen-dunjia@3.1.0`，MIT）、liuren（`liuren-ts-lib@3.1.0`，Apache-2.0）、xiangfa（自写文字观察规则）
- [x] 算法校验例题：奇门 `2024-01-15 10:00` → 小寒·中元·阳遁八局；大六壬 `2024-01-15 10:00` → 四柱癸卯 乙丑 戊寅 丁巳、月将丑、三传戌午寅；相法与输入事实回归
- [x] 选对逻辑：有生辰六师随机配对，无生辰在梅花/奇门/六壬/相法内配对；Web 与 Agent 共用同一配对函数
- [x] 排盘读象：`readQimen` / `readLiuren` / `readXiangfa` 与站内语料逐字可查的引文
- [x] 本地回答与 AI 会诊：字段标签、字段上限、事实挂载、模型工具与提示词
- [x] 报告与海报：ChartFact 事实卡、海报标签、六师视觉样式
- [x] 排盘工作台：新增奇门/六壬/相法三个标签页、排盘 API、保存盘面类型与载入
- [x] 知识图谱：六师节点与概念/典籍连线，词条与文章口径更新（奇门、六壬不再是「暂不排盘」）
- [x] 全站文案：`三师/三种门派` → `六师/六种门派`，首页、问事、图谱、榜单、关于、导航、管理台

### C. 遗留与文档准确性
- [x] `useDialogFocusTrap`：弹窗 `v-if` 卸载后把焦点还给触发元素
- [x] 修正 `docs/QUALITY-AUDIT.md` 第 27 节记录的线上截图占位，v2.2.0 发布后补拍真实线上截图
- [x] 版本与记录：版本号统一 `2.2.0`，更新 README / CHANGELOG / PLATFORM / PRODUCT-AUDIT / QUALITY-AUDIT / 记忆卡

## 2. 验收门禁
- [x] `npm run check` 全绿（core / web / agent 测试 + typecheck + boundaries + content + build）
- [x] 本地真实界面截图：`/masters` 六师卡片、`/divine` 无生辰与有生辰配对、`/chart` 奇门/六壬/相法排盘与保存、报告事实卡与海报、`/graph` 六师节点、移动端 390px 无横向溢出
- [x] Playwright 点击交互验收：切换标签、点排盘、展开/关闭弹窗、移动端
- [x] 线上部署后 `/api/health` 为 `2.2.0`，smoke 全绿，并补拍线上截图

## 3. 明确不做（边界不变）
- 不做绝对吉凶、健康诊断、人脸识别或面部图像分析；相法只读用户文字自述。
- 不新增私有仓库，不把任何密钥写入公开仓。

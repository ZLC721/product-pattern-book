# product-pattern-book

> **通用产品设计模式库 × 个人多策略投资驾驶舱标杆全案（v1.0）** —— 零构建、双击即跑、严格脱敏，沉淀可复用的高专注决策工作台积木与工程化防回归样板。

- **在线可交互展厅**：[https://zlc721.github.io/product-pattern-book/](https://zlc721.github.io/product-pattern-book/)
- **全站驾驶舱总装直达（00～06 + 策略 A/B/C 完整闭环 · 白板 / 暖瓷双模式）**：[打开 app.html](https://zlc721.github.io/product-pattern-book/app.html)
- **欢迎交流探讨**：[GitHub Discussions 讨论区](https://github.com/ZLC721/product-pattern-book/discussions)

---

## 双层定位：通用模式库与旗舰全案的关系

本仓库并非单一业务的封闭原型，而是按**“上层通用规范 + 下层深度全案”**双层组织：

1. **上层 · 通用产品设计模式库（`00～06`）**：沉淀面向高专注决策与管理工作台的通用积木——**6 类页面范式 + 全局壳层**、**[8 条跨页面普适设计公理](patterns/design-principles.md)**、**[双模式色彩与 6 级字阶规范](patterns/visual-theming.md)**、**[零构建单一事实源架构](patterns/module-architecture.md)**。可平滑复用到 SaaS 运营后台、财务/知识系统或研发驾驶舱。
2. **下层 · 旗舰实战参考全案（个人多策略投资驾驶舱 · 严格脱敏）**：抽象积木脱离真实业务容易沦为空壳。本仓库以一套**三账本（策略 A 周期轮动 / 策略 B 趋势突破 / 策略 C 永续红利）端到端闭环系统**作为旗舰样板，验证所有通用模式在真实复杂状态机、账本守恒、TWR × XIRR 双轨核算与局部静稳交互下的落地细节。
3. **双轨演进方法论**：如何用“零构建原型 + 轻量三道防回归安全网（ESLint / 引擎单测 / Headless Chrome E2E）”避免越改越坏，并在接后端时平滑切入私密生产仓库，详见 **[从零构建原型到生产系统方法论](patterns/prototype-to-production.md)**。

---

## 全站页面范式总览（00 + 01～06 全部齐备）

页面按**用户此刻要完成的任务**分成六类，外加正交的全局壳层与横切边界态。总表见 **[工作平台页面范式](patterns/page-types.md)**。

| 编号 | 页面范式 | 解决的核心任务 | 核心普适模式 | 模式总纲 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **00** | **全局壳层与导航** | 多业务域怎么放、怎么切、怎么回 | 三段式语义分区、手风琴独立展开、四通道归属、统一返航条与顶栏「今日挂单」抄单浮窗 | [navigation/README.md](patterns/navigation/README.md) | 已定型 v1.1 |
| **01** | **工作台** | 今天先看什么、先处理什么、去哪儿 | 恒定 7:5 黄金版式、成立以来 XIRR 北极星 × 长期现金流双轮、03/04 弹性换位与自动核销 | [workbench/README.md](patterns/workbench/README.md) | 已定型 v1.2 |
| **02** | **分析洞察** | 业务卡在哪一环，改规则还是修执行 | 通用两阶段定位/四镜展厅 + 实盘「策略评估中枢」（TWR × XIRR、双轨 R 曲线、60 月收息引擎、4 层 MECE 归因） | [analytics/README.md](patterns/analytics/README.md) | 已定型 v1.2 |
| **03** | **集合列表** | 找、筛、对比、持仓核验与资金调度 | 4 视图通用观察池 + 派生只读双粒度「当前持仓」（含 B-R 视图 / C-收息视图）+ 「资金台账」（双单向阀 / 红冲守恒） | [list/README.md](patterns/list/README.md) | 已定型 v1.3 |
| **04** | **对象详情** | 看清一个对象的全貌、演化与原始明细 | 定高 Master-Detail、单一事实口径只读锁死、全量避让无级缩放主图、工作台内放大与零回弹联动 | [detail/README.md](patterns/detail/README.md) | 已定型 v1.2 |
| **05** | **决策工作** | 对着证据和规则算配额、审图并拍板 | 批量配额执行单（策略 A）+ 审图定仓与实盈加仓持仓作业台（策略 B）+ 量化漏斗监测台（策略 C） | [decision/README.md](patterns/decision/README.md) | 已定型 v1.3 |
| **06** | **录入与配置** | 改系统规则、维护对象池与冷启动开账 | 纯标题左栏 + 多策略动态参数（全局 / A / B / C）+ 主观情形标签维护 + 吸底必填理由版本留痕 | [form/README.md](patterns/form/README.md) | 已定型 v1.2 |

> **横切边界态**（冷启动、无数据、数据过期、操作结果）不单开菜单，嵌在 `01～06` 每一类页面内部统一处理。

---

## 旗舰全案业务专页（已全部接入 `app.html`）

| 业务模块 | 源码目录 | 核心交互与引擎能力 |
| :--- | :--- | :--- |
| **策略 A · 周期轮动** | `patterns/detail/` + `patterns/decision/` | 25 只 ETF 波段划分主图 + 两阶段锁单月度决策 + 停泊债调配 + 撤销红冲严格守恒 |
| **策略 B · 趋势突破** | `patterns/breakout/` | 180～250 根 K 线审图、A/B/C 评级与超现金一键降 R（≥0.5R）；60 根暖金实盈带大浮窗、暂不加仓 / 提前减仓与备注回写 |
| **策略 C · 永续红利** | `patterns/dividend/` | L1～L4 四层量化漏斗、10Y 国债利差唯一排序买单、停泊债变现提醒与年度除名资金单向回流 |
| **策略评估中枢** | `patterns/analytics/06-strategy-eval/` | 全盘总览（TWR × XIRR + 月度热力矩阵）、策略 A（TWR + 回撤 + 归因）、策略 B（阶梯 R 曲线 + 4 层归因）、策略 C（60 月收息引擎） |
| **全局共享原语** | `patterns/shared/` | 全站统一跨页返航条（`context-bar.js`）+ 顶栏只读「今日挂单 · 券商抄单一页纸」（`execution-sheet.js`） |

---

## 通用模式展厅积木索引（可单独预览）

- **00 导航壳层**：[模式总纲](patterns/navigation/README.md) · [左侧手风琴导航 Demo](https://zlc721.github.io/product-pattern-book/patterns/navigation/01-sidebar-nav/demo.html)
- **01 工作台**：[模式总纲](patterns/workbench/README.md) · [工作台总装 Demo](https://zlc721.github.io/product-pattern-book/patterns/workbench/demo.html)（含 `01 个人状态` / `02 核心态势` / `03 触发待办` / `04 定期待办` / `05 快捷入口` / `06 AI 副驾`）
- **02 分析洞察**：[模式总纲](patterns/analytics/README.md) · [通用四镜展厅 Demo](https://zlc721.github.io/product-pattern-book/patterns/analytics/demo.html) · [策略评估中枢 Demo](https://zlc721.github.io/product-pattern-book/patterns/analytics/06-strategy-eval/demo.html)
- **03 集合列表**：[模式总纲](patterns/list/README.md) · [集合列表总装 Demo](https://zlc721.github.io/product-pattern-book/patterns/list/demo.html)（含 `01~03 通用观察池` + `04 当前持仓` + `05 资金台账`）
- **04 对象详情**：[模式总纲](patterns/detail/README.md) · [对象详情总装 Demo](https://zlc721.github.io/product-pattern-book/patterns/detail/demo.html)
- **05 决策工作**：[模式总纲](patterns/decision/README.md) · [决策工作总装 Demo](https://zlc721.github.io/product-pattern-book/patterns/decision/demo.html)
- **06 录入与配置**：[模式总纲](patterns/form/README.md) · [系统设置中枢 Demo](https://zlc721.github.io/product-pattern-book/patterns/form/01-settings-hub/demo.html)

---

## 仓库结构

```text
product-pattern-book/
├── app.html                             # 全站驾驶舱统一总装（00～06 + 策略 A/B/C 完整闭环，零构建双击即跑）
├── index.html                           # 在线展厅首页（通用模式索引 + 旗舰全案入口）
├── tokens.css                           # 白板 / 暖瓷双模式语义 Token + 统一 6 级字阶 + 全局原语样式
├── AGENTS.md                            # 仓库工程协作与三道防回归铁律
├── tests/                               # 原型期零侵入防回归安全网（约 25 秒全检）
│   ├── run-all.mjs                      # 一键顺序执行：ESLint + 引擎单测 + 策略 A/B/C Headless Chrome E2E
│   ├── unit/engines.test.mjs            # 核心引擎与金融算术不变量单测（含 TWR/XIRR、双单向阀、红冲守恒）
│   └── e2e/strategy-{a,b,c}.e2e.mjs     # 三条策略全链路跨页 E2E 回归（含 0px 列漂移与定高稳态断言）
└── patterns/
    ├── page-types.md                    # 工作平台 6 类页面范式 + 横切边界态
    ├── design-principles.md             # 8 条跨页面普适产品设计公理
    ├── visual-theming.md                # 双模式色彩与统一字阶规范
    ├── module-architecture.md           # 零构建单一事实源架构规范（PPBModules）
    ├── prototype-to-production.md       # 从零构建原型到生产系统的双轨演进方法论
    ├── shared/                          # 全站共享 UI 原语（返航条 context-bar + 今日挂单抄单 execution-sheet）
    ├── navigation/                      # 00 全局壳层与导航（.sn-*）
    ├── workbench/                       # 01 工作台（01～05 + 06 全局 AI 副驾）
    ├── analytics/                       # 02 分析洞察（01～05 通用四镜展厅积木 + 06 驾驶舱策略评估中枢）
    ├── list/                            # 03 集合列表（01～03 通用观察池 + 04 当前持仓 + 05 资金台账 + portfolio-store）
    ├── detail/                          # 04 对象详情（趋势划分 Master-Detail 与真实 ETF 脱敏数据）
    ├── decision/                        # 05 决策工作（策略 A 月度决策引擎与配额执行单）
    ├── breakout/                        # 旗舰业务专页 · 策略 B 趋势突破（引擎 + 脱敏 K 线库 + 审图/持仓工作台）
    ├── dividend/                        # 旗舰业务专页 · 策略 C 永续红利（四层漏斗引擎 + 监测/年度目标池）
    └── form/                            # 06 录入与配置（系统设置中枢 · 全局/A/B/C 参数与版本审计）
```

---

## 本地运行与自检

- **直接体验（零依赖）**：双击 `app.html` 或 `index.html`，或启动任意本地静态服务访问。
- **运行三道防回归安全网**（需 Node.js ≥ 18 及本机 Chrome/Edge）：
  ```bash
  npm test
  # 等价于 node tests/run-all.mjs（依次跑 ESLint 静态检查 + 引擎单测 + 策略 A/B/C 全链路 E2E）
  ```

## License

[MIT](LICENSE)

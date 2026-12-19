# product-pattern-book

> **非专业人士的产品设计模式库（v1.0）** —— 用中学，边做边攒，沉淀真正可复用的产品积木、普适设计公理与零构建换肤骨架。

- **在线可交互展厅**：[https://zlc721.github.io/product-pattern-book/](https://zlc721.github.io/product-pattern-book/)
- **全站驾驶舱总装直达（00～06 完整闭环 · 白板 / 暖瓷色彩双模式）**：[打开 app.html](https://zlc721.github.io/product-pattern-book/app.html)
- **欢迎交流探讨**：[GitHub Discussions 讨论区](https://github.com/ZLC721/product-pattern-book/discussions)

---

## 为什么要建这个库？

通用组件库提供的是“砖头”（按钮、表单、弹窗），而这个仓库沉淀的是**“预制房间 + 建筑规范”**——面向真实高专注工作台与决策系统的**普适产品设计模式**。

- **8 条跨页面普适设计公理**：沉淀空间稳态律、枢纽—作业页微 SOP 闭环、唯一事实源与上游锁账、不可变审计账本、多条件硬门控、表单反噪音紧凑对齐、按需放大与能力门控，详见 **[跨页面普适产品设计公理](patterns/design-principles.md)**。
- **双模式色彩体系 + 组件着色规范 + 统一 6 级字阶**：只保留「白板模式（看骨架）」与一套克制耐看的「暖瓷色彩模式（私人银行暖瓷 × 曜墨 × 暗香槟金 · 全站去绿）」，并沉淀 75/20/5 面积律、同色系三元组与组件着色矩阵，详见 **[色彩模式、组件着色规律与统一字阶规范](patterns/visual-theming.md)**。
- **每块积木四位一体（单一事实源）**：`spec.md`（设计原则与反模式）+ 唯一组件源码（`module.css` + `module.js`）+ 独立展厅壳（`demo.html`）。总装页直接挂载各模块源码，零构建、`file://` 双击即跑，详见 **[零构建单一事实源架构规范](patterns/module-architecture.md)**。
- **从原型到生产的双轨演进方法论**：如何用“零构建原型 + 轻量三道防回归安全网（静态扫描 / 引擎单测 / 关键链路 E2E）”避免越改越坏，并在接后端时平滑切入私密工程化仓库与业务计算下沉，详见 **[从零构建原型到生产系统方法论](patterns/prototype-to-production.md)**。

---

## 全站页面范式总览（00 + 01～06 全部齐备）

页面按**用户此刻要完成的任务**分成六类，外加正交的全局壳层与横切边界态。总表见 **[工作平台页面范式](patterns/page-types.md)**。

| 编号 | 页面范式 | 解决的核心任务 | 核心普适模式 | 模式总纲 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **00** | **全局壳层与导航** | 多业务域怎么放、怎么切、怎么回 | 三段式语义分区、手风琴单组展开、四通道归属、上下文记忆与微标克制律 | [navigation/README.md](patterns/navigation/README.md) | 已定型 v1.0 |
| **01** | **工作台** | 今天先看什么、先处理什么、去哪儿 | 恒定 7:5 黄金版式、03/04 弹性换位交棒、微 SOP 导航与目标页自动核销闭环 | [workbench/README.md](patterns/workbench/README.md) | 已定型 v1.1 |
| **02** | **分析洞察** | 业务卡在哪一环，改规则还是修执行 | 两阶段架构：定位层（口径壳 + 主逻辑骨架 × 三类标准）+ 分析层（向下拆 / 横向切 / 纵向拉 / 对照比） | [analytics/README.md](patterns/analytics/README.md) | 已定型 v1.0 |
| **03** | **集合列表** | 找、筛、对比、持仓核验与资金调度 | 4 视图通用观察池 + 派生只读双粒度「当前持仓」+ 两层治理「资金台账」（多条件硬门控 / 不可变红冲） | [list/README.md](patterns/list/README.md) | 已定型 v1.2 |
| **04** | **对象详情** | 看清一个对象的全貌、演化与原始明细 | 定高 Master-Detail、单一事实口径只读锁死、全量避让无级缩放主图、工作台内放大与零回弹联动 | [detail/README.md](patterns/detail/README.md) | 已定型 v1.2 |
| **05** | **决策工作** | 对着证据和规则算配额、回填并拍板 | 上游锁账预算带 + 双层流动性缺口调配 + 显式取舍全宽执行单 + 底部定高可放大退出坞 | [decision/README.md](patterns/decision/README.md) | 已定型 v1.2 |
| **06** | **录入与配置** | 改系统规则、维护对象池与冷启动开账 | 纯标题左栏 + 紧凑键值行 + 多策略二级页签 + 低频高级项折叠 + 双护栏（必填理由留版本 / 高危二次确认） | [form/README.md](patterns/form/README.md) | 已定型 v1.0 |

> **横切边界态**（冷启动、无数据、数据过期、操作结果）不单开菜单，嵌在 `01～06` 每一类页面内部统一处理。

---

## 各页面模块积木索引

### 00 全局壳层与导航（Navigation & Shell）
- **[模式总纲](patterns/navigation/README.md)** · **[三段式手风琴左侧主导航 Demo](https://zlc721.github.io/product-pattern-book/patterns/navigation/01-sidebar-nav/demo.html)**

### 01 工作台（Workbench）
- **[模式总纲](patterns/workbench/README.md)** · **[完整工作台总装 Demo](https://zlc721.github.io/product-pattern-book/patterns/workbench/demo.html)**

| 编号 | 模块 | 职责 | 规范 | 在线 Demo |
| :--- | :--- | :--- | :--- | :--- |
| 01 | **个人状态** | 看人：半压边头像、结果型称谓、66天/66周节奏矩阵、主/被动勋章 | [spec.md](patterns/workbench/01-personal-status/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/workbench/01-personal-status/demo.html) |
| 02 | **核心态势** | 看事：右上固定 M 级双层卡（北极星大数 + 长期目标）、单入口虚化弹窗 | [spec.md](patterns/workbench/02-core-overview/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/workbench/02-core-overview/demo.html) |
| 03 | **触发待办** | 应急：4 类触发原型、单条聚焦 + 1 行微 SOP + 队列封顶 + 目标页自动核销 | [spec.md](patterns/workbench/03-trigger-todo/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/workbench/03-trigger-todo/demo.html) |
| 04 | **定期待办** | 例行：3 类周期原型、微步骤提示、未来节拍看板、沉底划掉与静默态接棒 | [spec.md](patterns/workbench/04-routine-todo/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/workbench/04-routine-todo/demo.html) |
| 05 | **快捷入口** | 枢纽：无框双行轻轨道、穿层直达、唯一「上次继续」与置顶管理 | [spec.md](patterns/workbench/05-quick-access/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/workbench/05-quick-access/demo.html) |

### 02 分析洞察（Analytics）
- **[模式总纲](patterns/analytics/README.md)** · **[完整分析洞察总装 Demo](https://zlc721.github.io/product-pattern-book/patterns/analytics/demo.html)**

| 编号 | 模块 | 职责 | 规范 | 在线 Demo |
| :--- | :--- | :--- | :--- | :--- |
| 01 | **视角与口径壳** | 业务线二级页签、时间窗、基准开关与数据过期横切带 | [spec.md](patterns/analytics/01-scope-bar/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/analytics/01-scope-bar/demo.html) |
| 02 | **主逻辑骨架 × 三类标准** | 数学 / 相关 / 链路三形态 + 主观/历史/外部标尺 + 零小作文交棒 | [spec.md](patterns/analytics/02-logic-spine/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/analytics/02-logic-spine/demo.html) |
| 03 | **横向切 · 对象切片镜** | 帕累托 80/20 排行、属性分组与原生 SVG 二维张力象限 | [spec.md](patterns/analytics/03-entity-slice/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/analytics/03-entity-slice/demo.html) |
| 04 | **纵向拉 · 时间拐点镜** | 原生 SVG 走势 + 历史标准带 + 改规则事件锚点与事后回放 | [spec.md](patterns/analytics/04-time-trajectory/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/analytics/04-time-trajectory/demo.html) |
| 05 | **对照比 · 机制控制变量镜** | 锁定同对象同时空，对比新旧机制量化净效应 Δ | [spec.md](patterns/analytics/05-control-compare/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/analytics/05-control-compare/demo.html) |

### 03 集合列表（List · 观察池 / 持仓 / 资金台账）
- **[模式总纲](patterns/list/README.md)** · **[集合列表总装 Demo](https://zlc721.github.io/product-pattern-book/patterns/list/demo.html)**

| 编号 | 模块 | 职责 | 规范 | 在线 Demo |
| :--- | :--- | :--- | :--- | :--- |
| 01 | **预置视图与轻筛选栏** | 三层筛选标签 + 自定义列 + 4 视图切换 + 按权限适配主动作 | [spec.md](patterns/list/01-view-bar/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/list/01-view-bar/demo.html) |
| 02 | **多视图集合舞台** | 表格（首列冻结 + 微走势）/ 看板 / 卡片 / 时间轴 + 批量栏 | [spec.md](patterns/list/02-collection-stage/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/list/02-collection-stage/demo.html) |
| 03 | **快速预览抽屉** | 窗口内右侧滑出、`↑/↓` 连翻、安全移出与红冲留痕 | [spec.md](patterns/list/03-quick-drawer/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/list/03-quick-drawer/demo.html) |
| 04 | **当前持仓视图** | 派生只读双粒度（独立批次 / 标的汇总）+ 资产构成堆叠条 + 现金停泊 | [spec.md](patterns/list/04-holdings-view/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/list/04-holdings-view/demo.html) |
| 05 | **资金台账视图** | 三账本资金分配调度台（3 条件硬门控 / 整批撤销）+ 成交/统一分红台账 + CSV 导出 | [spec.md](patterns/list/05-ledger-view/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/list/05-ledger-view/demo.html) |

### 04 对象详情（Detail · 定高 Master-Detail）
- **[模式总纲](patterns/detail/README.md)** · **[对象详情总装 Demo](https://zlc721.github.io/product-pattern-book/patterns/detail/demo.html)**

| 编号 | 模块 | 职责 | 规范 | 在线 Demo |
| :--- | :--- | :--- | :--- | :--- |
| 00 | **左侧分组对象池栏** | `184px` 固定窄栏、搜索 + `全部 / 上行` 快筛、`[`/`]` 连翻 | [spec.md](patterns/detail/00-etf-rail/spec.md) | [总装体验](https://zlc721.github.io/product-pattern-book/patterns/detail/demo.html) |
| 01 | **紧凑单行状态顶栏** | 可选顶部独立返航指引条 + 身份与核心指标 + 只读固定口径 + `06` 外链 | [spec.md](patterns/detail/01-object-header/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/detail/01-object-header/demo.html) |
| 02 | **无级缩放趋势主图** | 原生 SVG 曲线、二维避让全量顶底标注、`16px` 窄滑块、工作台内放大 | [spec.md](patterns/detail/02-state-chart/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/detail/02-state-chart/demo.html) |
| 04 | **定高内滚明细页签** | `波段顶底`（零回弹联动）与 `逐日明细`（单一口径 + CSV）+ 壳内放大 | [spec.md](patterns/detail/04-detail-tabs/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/detail/04-detail-tabs/demo.html) |

### 05 决策工作（Decision · 批量配额执行单）
- **[模式总纲](patterns/decision/README.md)** · **[决策工作总装 Demo](https://zlc721.github.io/product-pattern-book/patterns/decision/demo.html)**

| 编号 | 模块 | 职责 | 规范 | 在线 Demo |
| :--- | :--- | :--- | :--- | :--- |
| 01 | **节奏与资金预算带** | 轮播微 SOP 返航条、上游锁账 `本期分入 🔒`、流动性缺口调配与 `记分红 ↗` | [spec.md](patterns/decision/01-budget-bar/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/decision/01-budget-bar/demo.html) |
| 02 | **底部定高风控与清仓坞** | 定高 `136px`（零跳动）、向上弹出手动清仓/减仓浮框、内滚保活与壳内放大 | [spec.md](patterns/decision/02-stop-strip/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/decision/02-stop-strip/demo.html) |
| 03 | **全宽配额执行单** | 9 列执行表（勾选 / 按余下权重重分 / 调额 / 成交价 / 手续费 / 超预算校验）+ 壳内放大 | [spec.md](patterns/decision/03-allocation-sheet/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/decision/03-allocation-sheet/demo.html) |

### 06 录入与配置（Form · 系统设置中枢）
- **[模式总纲](patterns/form/README.md)** · **[系统设置总装 Demo](https://zlc721.github.io/product-pattern-book/patterns/form/01-settings-hub/demo.html)**

| 编号 | 模块 | 职责 | 规范 | 在线 Demo |
| :--- | :--- | :--- | :--- | :--- |
| 01 | **系统设置中枢** | 纯标题左栏 + 紧凑键值行 + 多策略二级页签 + 7 项高级参数折叠 + 对象池增删替换 + 冷启动校准 + 吸底必填理由版本留痕 | [spec.md](patterns/form/01-settings-hub/spec.md) | [预览](https://zlc721.github.io/product-pattern-book/patterns/form/01-settings-hub/demo.html) |

---

## 仓库结构

```text
product-pattern-book/
├── app.html                             # 全站三层驾驶舱统一总装（00～06 完整闭环 · 白板 / 暖瓷色彩双模式）
├── index.html                           # 在线展厅首页（双击本地预览 & GitHub Pages）
├── tokens.css                           # 白板 / 暖瓷色彩双模式语义 Token + 统一 6 级字阶规范
├── tests/                               # 原型期轻量防回归安全网（静态检查 / 引擎单测 / 关键链路 E2E，零侵入双击）
└── patterns/
    ├── page-types.md                    # 工作平台六类页面范式 + 横切边界态
    ├── design-principles.md             # 8 条跨页面普适产品设计公理（v1.0）
    ├── visual-theming.md                # 视觉配色模式、4 套主题预设与统一字阶规范
    ├── module-architecture.md           # 零构建单一事实源架构规范（PPBModules）
    ├── prototype-to-production.md       # 从零构建原型到生产系统：双轨演进与防回归方法论（v1.0）
    ├── navigation/                      # 00 全局壳层与导航（.sn-*）
    ├── workbench/                       # 01 工作台（01～05 + 06 全局 AI 副驾）
    ├── analytics/                       # 02 分析洞察（01～05 定位与四类分析镜）
    ├── list/                            # 03 集合列表（01～03 观察池 + 04 当前持仓 + 05 资金台账）
    ├── detail/                          # 04 对象详情（00 对象池 + 01 顶栏 + 02 主图 + 04 明细）
    ├── decision/                        # 05 决策工作（01 预算带 + 02 底部退出坞 + 03 配额单）
    └── form/                            # 06 录入与配置（01 系统设置中枢）
```

## License

[MIT](LICENSE)

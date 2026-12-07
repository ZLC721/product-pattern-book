# product-pattern-book

> **非专业人士的产品设计模式库** —— 用中学，边做边攒，沉淀真正可复用的产品积木。

- **在线可交互展厅**：[https://zlc721.github.io/product-pattern-book/](https://zlc721.github.io/product-pattern-book/)
- **欢迎交流探讨**：如果你对工作台或任何产品模块的设计范式有想法、案例或吐槽，欢迎到 [Discussions 讨论区](https://github.com/ZLC721/product-pattern-book/discussions) 聊聊。

---

## 为什么要建这个库？

通用组件库提供的是“砖头”（按钮、表单、弹窗），而这个仓库沉淀的是**“预制房间”**——面向真实业务场景的普适性设计模式。

- **全库视觉铁律（灰阶白模）**：所有 Demo 先不上品牌色，整体仅用深浅灰阶拉开结构层级，只在需要强突出/达成/连续亮点的位置克制地使用单一亮色（绿），局部风险预警直接落在触线指标自身 UI 上。换皮复用时只改 `tokens.css`。
- **每块积木四位一体（单一事实源）**：`spec.md`（设计原则与反模式）+ 唯一组件源码（`module.css` + `module.js`）+ 独立展厅壳（`demo.html`）。总装页直接挂载各模块源码，杜绝分模块与总装页漂移，详见 [零构建单一事实源架构规范](patterns/module-architecture.md)。

---

## 当前沉淀目录

页面按任务意图分成六类，外加一组不占导航的边界态。总表见 [工作平台页面范式](patterns/page-types.md)。

| 编号 | 页面范式 | 解决的任务 | 状态 |
| :--- | :--- | :--- | :--- |
| 01 | **工作台** | 今天先看什么、先处理什么、去哪儿 | 已齐备 · 可总装体验 |
| 02 | **分析洞察** | 定位业务卡点，按四类方法缩小嫌疑至原始证据 | 已齐备 · 可总装体验 |
| 03 | **集合列表** | 找、筛、对比、批量处理一组对象 | 已齐备 · 可总装体验 |
| 04 | **对象详情** | 看清一个对象的全貌、历史和关联 | 待建 |
| 05 | **决策工作** | 对着证据和规则做判断或拍板 | 待建 |
| 06 | **录入与配置** | 写入数据，或修改目标、阈值和偏好 | 待建 |

冷启动、无数据、数据过期、操作结果是横切边界态，写进每一类页面，不单开菜单。

> **视觉层规划**：先用灰阶白模定骨架，框架齐备后再按「底层语义变量 + 6 类组件角色」统一套固定视觉模板换肤，详见 [视觉主题与组件分类换肤规划](patterns/visual-theming.md)。

### 01 工作台（Workbench）

- [工作台设计模式总纲](patterns/workbench/README.md) — 五大核心模块、L/M/S/XS 四级体量、行动态/静默态/过载态弹性让渡、四大交互决策标准
- **[完整工作台总装 Demo（01～05 全模块真合体）](https://zlc721.github.io/product-pattern-book/patterns/workbench/demo.html)** — 一屏验视五大已定型模块联动、760ms 自动收束交棒与可选左侧全局壳层 / `⌘K` 顶栏

| 编号 | 模块 | 职责 | 规范文档 | 在线 Demo | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 01 | **个人状态** | 看人：顶部半压边头像、结果型称谓、66天/66周 3×22 矩阵、○主动/⬡被动勋章 | [spec.md](patterns/workbench/01-personal-status/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/workbench/01-personal-status/demo.html) | 已定型 v1.0 |
| 02 | **核心态势** | 看事：固定右上 M 级纵排双层卡（上北极星+辅助胶囊 / 下必填长期主义带目标）、单入口虚化弹窗 | [spec.md](patterns/workbench/02-core-overview/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/workbench/02-core-overview/demo.html) | 已定型 v1.0 |
| 03 | **触发待办** | 应急：4 类正交触发原型、单条聚焦 + 队列封顶、原生跳页三层防丢消解、契约重审 3 出口与明确观望 2 出口 | [spec.md](patterns/workbench/03-trigger-todo/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/workbench/03-trigger-todo/demo.html) | 已定型 v1.0 |
| 04 | **定期待办** | 例行：3 类周期原型（补录/巡检/独立页复盘）、仅看当前窗口、未来计划 3 栏横向节拍看板、沉底划掉与静默态接棒 | [spec.md](patterns/workbench/04-routine-todo/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/workbench/04-routine-todo/demo.html) | 已定型 v1.0 |
| 05 | **快捷入口** | 枢纽：无框双行轻轨道（~60px），2～3 级穿层直达（不重抄左侧一级栏）、唯一「上次继续」、置顶/缓补与「全部 ▸」弹窗 | [spec.md](patterns/workbench/05-quick-access/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/workbench/05-quick-access/demo.html) | 已定型 v1.0 |

### 02 分析洞察（Analytics · 定位与分析方法论）

- [分析洞察设计模式总纲](patterns/analytics/README.md) — 定位层（主逻辑骨架 × 三类判断标准）+ 分析层（向下拆 / 横向切 / 纵向拉 / 对照比）完整方法论与现实商业分析映射
- **[完整分析洞察总装 Demo（01～05 联合装配）](https://zlc721.github.io/product-pattern-book/patterns/analytics/demo.html)** — 复用三层驾驶舱壳层与 `06 AI 副驾`，体验按业务线自动切换逻辑骨架与四类分析镜联动

| 编号 | 模块 | 职责 | 规范文档 | 在线 Demo | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 01 | **视角与口径壳** | 定范围：通道 A 业务线二级页签（健康微点）、时间窗、基准开关、本视角逻辑命题与数据过期横切带 | [spec.md](patterns/analytics/01-scope-bar/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/analytics/01-scope-bar/demo.html) | 已定型 v1.0 |
| 02 | **主逻辑骨架 × 三类标准** | 定位层（兼向下拆递归）：严格数学 / 定性相关 / 有序链路三形态 + 主观/历史/外部标尺 + 零小作文交棒 | [spec.md](patterns/analytics/02-logic-spine/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/analytics/02-logic-spine/demo.html) | 已定型 v1.0 |
| 03 | **横向切 · 对象切片镜** | 对象维：对比不同对象/群体，按需切换帕累托 80/20 排行、属性分组与原生 SVG 二维张力象限 | [spec.md](patterns/analytics/03-entity-slice/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/analytics/03-entity-slice/demo.html) | 已定型 v1.0 |
| 04 | **纵向拉 · 时间拐点镜** | 时间维（辅助）：原生 SVG 走势 + 历史标准带/红线 + 决策/改规则事件锚点与事后窗口回放 | [spec.md](patterns/analytics/04-time-trajectory/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/analytics/04-time-trajectory/demo.html) | 已定型 v1.0 |
| 05 | **对照比 · 机制控制变量镜** | 机制维（A/B Test）：锁定同对象与同时空，只换机制（Control vs Treatment）量化净效应 Δ 与分歧样本 | [spec.md](patterns/analytics/05-control-compare/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/analytics/05-control-compare/demo.html) | 已定型 v1.0 |

### 03 集合列表（List · 面向对象的收敛、扫视与流转）

- [集合列表设计模式总纲](patterns/list/README.md) — 4 种同级视图选型、常规表与宽表首列冻结协议、三类列表增删权限矩阵（策展/配置/派生只读）、三层筛选标签与详情返回保活协议
- **[完整集合列表模式展厅 Demo（4 视图 × 权限对比 × 现场保活）](https://zlc721.github.io/product-pattern-book/patterns/list/demo.html)** — 并已直接接入全站驾驶舱 [app.html](https://zlc721.github.io/product-pattern-book/app.html#list)

| 编号 | 模块 | 职责 | 规范文档 | 在线 Demo | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 01 | **预置视图与轻筛选栏** | 三层筛选标签（下划线预置页签 + 折叠筛选 + 动态胶囊）+ 自定义列 `列 ▾` + 4 视图切换 + 按权限适配主动作 | [spec.md](patterns/list/01-view-bar/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/list/01-view-bar/demo.html) | 已升级 v1.1 |
| 02 | **多视图集合舞台** | 表格（默认含微走势 + 首列冻结宽表 + 底部汇总行）/ 看板 / 卡片 / 时间轴 4 同级视图 + 勾选批量栏（含软移出）+ 双空态 | [spec.md](patterns/list/02-collection-stage/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/list/02-collection-stage/demo.html) | 已升级 v1.1 |
| 03 | **快速预览抽屉** | 窗口内右侧滑出、`↑/↓` 连翻、原地改阶段/买点线/笔记、策展型安全移出内联确认、派生只读型红冲留痕、直达 04/05 | [spec.md](patterns/list/03-quick-drawer/spec.md) | [预览 Demo](https://zlc721.github.io/product-pattern-book/patterns/list/03-quick-drawer/demo.html) | 已升级 v1.1 |

---

## 仓库结构

```text
product-pattern-book/
├── app.html                                    # 全站三层驾驶舱统一总装（01工作台 × 02分析洞察 × 03观察池 × 06全局AI，切页零刷新）
├── index.html                                  # 在线展厅首页（双击本地预览 & GitHub Pages）
├── tokens.css                                  # 灰阶白模 + 极克制语义视觉变量
└── patterns/
    ├── page-types.md                           # 工作平台六类页面 + 横切边界态
    ├── module-architecture.md                  # 零构建单一事实源架构规范（PPBModules）
    ├── visual-theming.md                       # 视觉主题与 6 类组件分类换肤规划（待建）
    ├── list/                                   # 03 集合列表
    │   ├── README.md                           # 集合列表模式总纲（第一性原理、四大呈现原则、积木拆分与边界）
    │   ├── demo.html                           # 集合列表总装（观察池 01～03 联合装配 + 06 AI 副驾）
    │   ├── 01-view-bar/                        # 预置视图与轻筛选栏（.ls-vb-*）
    │   ├── 02-collection-stage/                # 多视图集合舞台（.ls-cs-*）
    │   └── 03-quick-drawer/                    # 快速预览抽屉（.ls-qd-*）
    └── workbench/                              # 01 工作台
        ├── README.md                           # 工作台模式总纲
        ├── demo.html                           # 三层驾驶舱总装（顶层准则 + 中层系统窗口 + 底层 AI Agent）
        ├── 01-personal-status/                 # 模块 01：个人状态
        │   ├── spec.md                         # 原则、数据契约、状态与反模式
        │   ├── module.css / module.js          # 唯一组件源码（.ps-* 命名空间）
        │   └── demo.html                       # 独立展厅壳（调用 ./module.{css,js}）
        ├── 02-core-overview/                   # 模块 02：核心态势
        │   ├── spec.md                         # 原则、符号正交规范、数据契约与反模式
        │   ├── module.css / module.js          # 唯一组件源码（.co-* 命名空间）
        │   └── demo.html                       # 独立展厅壳（调用 ./module.{css,js}）
        ├── 03-trigger-todo/                    # 模块 03：触发待办
        │   ├── spec.md                         # 4 类原型、三层防丢消解、观望与反模式
        │   ├── module.css / module.js          # 唯一组件源码（.tt-* 命名空间）
        │   └── demo.html                       # 独立展厅壳（调用 ./module.{css,js}）
        ├── 04-routine-todo/                    # 模块 04：定期待办
        │   ├── spec.md                         # 3 类周期原型、窗口滚转、沉底划掉与反模式
        │   ├── module.css / module.js          # 唯一组件源码（.rt-* 命名空间）
        │   └── demo.html                       # 独立展厅壳（调用 ./module.{css,js}）
        └── 05-quick-access/                    # 模块 05：快捷入口
            ├── spec.md                         # 原则、与全局边界、置顶/缓补规则与反模式
            ├── module.css / module.js          # 唯一组件源码（.qa-* 命名空间）
            └── demo.html                       # 独立展厅壳（调用 ./module.{css,js}）
        └── 06-ai-copilot/                      # 底层：全局纪要与 AI Agent
            └── module.css / module.js          # 唯一组件源码（.ai-* 命名空间，跨页面常驻）
```

## License

[MIT](LICENSE)

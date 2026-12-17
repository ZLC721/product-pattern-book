# 04 当前持仓视图（Holdings View · 派生只读双视角）规范

- **样式命名空间**：`.pf-hd-*`
- **JS 注册入口**：`window.PPBModules.portfolioHoldingsView.mount(container, options)`
- **所属页面范式**：`03 集合列表（派生只读资产存量型）`

## 1. 模块职责

承接左侧 `全局资产 · 当前持仓` 独立入口，以 `628px` 定高内滚 + 工作台内放大呈现全盘与各策略的实时持仓存量：
1. **顶层策略切换 + 单行资产汇总条 + 资产构成堆叠条**：按 `全盘汇总 | 策略 A | 策略 B | 策略 C` 切换作用域，实时联动展示 `总资产`、`策略持仓`、`待配现金池（活期+债券）`、`当前浮盈亏（红涨绿跌）` 与 `累计分红`；下方内嵌资产构成堆叠条，直观展示各板块/停泊/活期占比，并支持点击色块联动筛选下方持仓；尚未设计的策略（如策略 B / C）保留顶栏结构并以干净的「待设计」规划空态承接，不提前伪造数据；
2. **能力自适应粒度与列结构（Capability-Driven Granularity）**：
   - `全盘汇总` 仅用跨策略通用的 `资产类别` + `归属策略` 列（移除策略 A 专属的分组列与批次数列），并增加 `当前回撤` 列；
   - 仅对声明 `supportsLots: true` 的策略（如策略 A）开放 **`按独立批次 | 按标的汇总`** 双粒度切换；单策略内自动省略多余的 `策略` 列，按批次视角将 `标的` 与 `批次` 合并去重（如 `银行 516310 [26-11]`），同时提供 `当前回撤` 与 `距风控余量`；
   - 全面支持表头一键排序（市值 / 盈亏 / 占比 / 当前回撤 / 风控余量 / 建仓日）与 `全部 / 盈利 / 亏损 / 预警` 状态快筛；
3. **停泊债券角色隔离**：现金停泊类债券打轻灰签 **`[现金停泊]`** 并置底，支持一键开关隐藏/显示，既不漏算总资产，又不污染进攻仓位占比；
4. **严格派生只读 + 抽屉迷你轨迹图 + 能力门控（Action Gating）**：严禁在持仓页直接改股数或删除持仓；点击任意行右侧滑出只读抽屉，内嵌建仓以来迷你价格轨迹图（含成本虚线与移动止损线），业务出口按策略与资产能力严格门控——仅策略 A 的 ETF 持仓开放 `看趋势图 ↗` 与 `去卖出 / 减仓 ↗`，通用出口统一保留 `看流水 ↗`。

## 2. API 契约

- `options.store`：由 `portfolioStore.createStore()` 创建的共享数据实例
- `options.scope`：`"all"` | `"rotation"` | `"breakout"` | `"dividend"`
- `options.fixedHeight`：是否启用定高内滚与工作台内放大
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onScopeChange(scope)`、`onOpenTrend(etfId)`、`onOpenExit(lot)`、`onOpenLedger(query)`
- 控制句柄：`setScope(scope, autoGroup)`、`refresh()`、`setViewMode(m)`、`setMode(m)`、`closeDrawer()`、`destroy()`

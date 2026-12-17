# 04 当前持仓视图（Holdings View · 派生只读双视角）规范

- **样式命名空间**：`.pf-hd-*`
- **JS 注册入口**：`window.PPBModules.portfolioHoldingsView.mount(container, options)`
- **所属页面范式**：`03 集合列表（派生只读资产存量型）`

## 1. 模块职责

承接左侧 `全局资产 · 当前持仓` 独立入口，以 `628px` 定高内滚 + 工作台内放大呈现全盘与各策略的实时持仓存量：
1. **顶层策略切换 + 单行资产汇总条**：按 `全盘汇总 | 策略 A | 策略 B | 策略 C` 切换作用域，实时联动展示 `总资产`、`策略持仓`、`待配现金池（活期+债券）`、`当前浮盈亏` 与 `累计分红`；尚未设计的策略（如策略 B / C）保留顶栏结构并以干净的「待设计」规划空态承接，不提前伪造数据；
2. **能力自适应粒度切换（Capability-Driven Granularity）**：
   - 仅对声明 `supportsLots: true` 的策略（如策略 A）开放 **`按独立批次（风控视角） | 按标的汇总（仓位视角）`** 双粒度切换；
   - 全盘汇总与无独立批次风控概念的策略默认只展示干净的「按标的汇总（仓位视角）」，避免无意义空列干扰；
3. **停泊债券角色隔离**：现金停泊类债券打轻灰签 **`[现金停泊]`** 并置底，支持一键开关隐藏/显示，既不漏算总资产，又不污染进攻仓位占比；
4. **严格派生只读 + 抽屉能力门控（Action Gating）**：严禁在持仓页直接改股数或删除持仓；点击任意行右侧滑出只读抽屉，业务出口按策略与资产能力严格门控——仅策略 A 的 ETF 持仓开放 `看趋势图 ↗` 与 `去卖出 / 减仓 ↗`，绝不对个股或未接入策略瞎跳转，通用出口统一保留 `看流水 ↗`。

## 2. API 契约

- `options.store`：由 `portfolioStore.createStore()` 创建的共享数据实例
- `options.scope`：`"all"` | `"rotation"` | `"breakout"` | `"dividend"`
- `options.fixedHeight`：是否启用定高内滚与工作台内放大
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onScopeChange(scope)`、`onOpenTrend(etfId)`、`onOpenExit(lot)`、`onOpenLedger(query)`
- 控制句柄：`setScope(scope, autoGroup)`、`refresh()`、`setViewMode(m)`、`setMode(m)`、`closeDrawer()`、`destroy()`

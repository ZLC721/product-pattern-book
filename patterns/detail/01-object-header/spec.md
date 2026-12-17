# 01 对象身份与单行状态顶栏（Object Header）规范

- **样式命名空间**：`.dt-hd-*`
- **JS 注册入口**：`window.PPBModules.detailObjectHeader.mount(container, options)`
- **所属页面范式**：`04 对象详情（Object Detail Pattern）`

## 1. 模块职责

在定高 Master-Detail 布局中（`compact: true`），以 `40px` 单行极简条呈现当前对象的身份、核心状态与唯一标准：
1. **双入场返航面包屑**：从 `03 集合列表` / `05 决策工作` 下钻进入时，最左侧自动显示 `← 返回来源页`，返回时 100% 保活原页现场；从左栏直入时自动隐藏。
2. **核心确定性状态快照**：单行紧凑呈现 `标的简称 + 代码`、`当前阶段（上行 / 下行）`、`较阶段低点`、`当前波段号` 与 `最新价`。
3. **单一事实口径只读锁死**：
   - 右侧以**只读标签**标明该标的固定采用的唯一计算口径（`跟踪指数` 或 `ETF复权`），**禁止在对象详情页提供单标自由切换口径的开关**，杜绝同一对象产生两套顶底标准；
   - 全局演示参数同样只读透出并外链 `06 系统设置`。

## 2. 横切边界态

- **数据过期（`stale`）**：在状态行下方展开克制琥珀提示带，标明截止日期并提供重试入口；
- **无数据（`empty`）**：保留对象标识、固定口径标签与规则外链，状态数值呈 `—` 占位。

## 3. API 契约

- `options.data`：由 `detailTrendEngine.compute(etfId)` 生成的单对象结果
- `options.summaries`：由 `detailTrendEngine.getAllSummaries()` 生成的 25 只标的摘要列表
- `options.compact`：是否启用 `40px` 紧凑单行模式（配合 `00-etf-rail` 时为 `true`）
- `options.backContext`：`null` 或 `{ labelExample, labelAbstract }`
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onBack()`、`onJumpSettings()`、`onRetrySync()`（非紧凑模式下亦支持 `onSelectEtf` / `onStep`）
- 控制句柄：`setData(data, summaries)`、`setBackContext(ctx)`、`setViewMode(mode)`、`setMode(mode)`、`closePicker()`、`destroy()`

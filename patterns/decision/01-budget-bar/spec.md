# 01 节奏与资金预算核算带（Budget Bar）规范

- **样式命名空间**：`.dc-bd-*`
- **JS 注册入口**：`window.PPBModules.decisionBudgetBar.mount(container, options)`
- **所属页面范式**：`05 决策工作（Decision Pattern · 批量配额执行单型）`

## 1. 模块职责

将周期决策上半部的日期节奏、前置备资提示与资金预算核算收口为一个紧凑双层块（~108px）：
1. **顶行节奏条**：展示决策日期、执行日期、仅在备资窗口出现的资金就绪确认条、以及全局风控参数只读外链 `06 系统设置`；若由 `01 工作台` 待办带参跳入，最左附返航面包屑；
2. **紧凑资金核算矩阵**：严格区分**唯一人工手填项**（`本期新增资金`，克制暖底可编辑，修改后原地实时驱动全页重算而不丢焦点）与**后端下发 / 自动计算项**（上期退出回流、待配现金池、本期预算、计划投入、入选分组数 N 与调节系数）。

## 2. API 契约

- `options.data`：由 `decisionEngine.compute()` 生成的演示数据快照
- `options.backContext`：`null` 或 `{ labelExample, labelAbstract }`
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onChangeCashflow(val)`、`onToggleFundsReady()`、`onBack()`、`onJumpSettings()`
- 控制句柄：`setData(data, inPlace)`、`setBackContext(ctx)`、`setViewMode(mode)`、`setMode(mode)`、`destroy()`

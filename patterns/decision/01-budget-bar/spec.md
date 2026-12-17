# 01 节奏与资金预算核算带（Budget Bar）规范

- **样式命名空间**：`.dc-bd-*`
- **JS 注册入口**：`window.PPBModules.decisionBudgetBar.mount(container, options)`
- **所属页面范式**：`05 决策工作（Decision Pattern · 批量配额执行单型）`

## 1. 模块职责

将周期决策上半部的日期节奏、前置备资提示与资金预算核算收口为一个紧凑双层块（~108px）：
1. **顶行节奏条与流动性缺口自动提醒**：展示决策日期、执行日期与全局风控参数只读外链 `06 系统设置`；当 `计划投入 > 立即可买活期现金` 时，自动亮起琥珀缺口胶囊（精准给出需变现债券金额 + 一键 `记赎回`），缺口消解后自动转绿或静默；若由 `01 工作台` 待办带参跳入，最左附返航面包屑；
2. **紧凑资金核算矩阵**：
   - 明确区分人工手填项（`本期新增资金`，暖底可编辑，修改后原地实时驱动全页重算不丢焦点）与后端下发 / 自动汇总项；
   - `退出/分红回流` 格聚合退出净回流与期间分红，并附极轻 **`+分红`** 悬浮补录入口（绝对定位，不撑高 `628px` 工作台），记完立即并入本期可用资金（完整分红流水归档于 `03 集合列表`）；
   - `待配现金池` 格按 **`活期现金 + 停泊债券`** 双层流动性拆解（悬停详显构成、行内轻标债券额），旁附 **`调配`** 悬浮条，支持「债券变现 → 活期」与「活期转入 → 停泊债券」（均记录手续费）。

## 2. API 契约

- `options.data`：由 `decisionEngine.compute()` 生成的演示数据快照
- `options.backContext`：`null` 或 `{ labelExample, labelAbstract }`
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onChangeCashflow(val)`、`onAddDividend(etfName, amount)`、`onRedeemBond(bondName, amount, fee)`、`onParkToBond(bondName, amount, fee)`、`onBack()`、`onJumpSettings()`
- 控制句柄：`setData(data, inPlace)`、`setBackContext(ctx)`、`setViewMode(mode)`、`setMode(mode)`、`destroy()`

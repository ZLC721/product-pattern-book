# 03 全宽配额执行单（Allocation Sheet）规范

- **样式命名空间**：`.dc-as-*`
- **JS 注册入口**：`window.PPBModules.decisionAllocationSheet.mount(container, options)`
- **所属页面范式**：`05 决策工作（Decision Pattern · 批量配额执行单型）`

## 1. 模块职责

`05 决策工作` 的全宽核心作业舞台（定高内滚 + 工作台内放大 `inset: 0`）：
1. **页签 1 · 本期配置执行单（默认）**：
   - 精简 9 列零挤压表：`[✓] | 赛道 | 标的（名+代码）| 目标权重 | 配置金额（可改）| 入场价（回填）| 买入份额(手) | 手续费 | 实付含费`；
   - **资金紧张时的显式取舍**：支持行首勾选只买部分标的；取消勾选时保留其余行原金额不静默篡改，并在工具栏浮现 **`按余下权重重分`** 按钮；同时支持原地修改任意行的 `配置金额` 与 **`还原建议方案`** 一键恢复；
   - **买入手续费 + 超预算校验**：手续费默认按演示费率预估并支持原地回填真实费用；当手动调额导致 `实付含费 > 计划投入` 时，底部汇总栏亮起 **`⚠ 超出预算 ¥XXX`** 提示；
   - **原地无抖动实时重算**：修改新增资金、配置金额、成交价或手续费时，原地更新份额、实付含费与汇总行，绝不重建聚焦 input 或重置滚动位置。
2. **页签 2 · 全池筛选总览（25 只）**：
   - 透明展示全池对象的当期筛选结论（`入选执行` / `同组备选` / `冷静期` / `观望`）与后端下发的筛选依据。
3. **底部钉底拍板回写栏**：
   - 拆解本次成交额、买入手续费、实付含费与留存/超支额，支持轻量执行备注、`AI 风险复核 ↓` 交棒与可逆回写台账。

## 2. API 契约

- `options.data`：由 `decisionEngine.compute()` 生成的演示数据快照
- `options.fixedHeight`：是否启用定高内滚与工作台内放大（总装页为 `true`）
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onToggleRow(etfId)`、`onRedistribute()`、`onChangeAllocAmt(etfId, amt)`、`onChangeEntryPrice(etfId, price)`、`onChangeBuyFee(etfId, fee)`、`onResetPlan()`、`onOpenTrend(etfId)`、`onChangeNote(txt)`、`onCommit()`、`onUncommit()`、`onAskAi(data)`
- 控制句柄：`setData(data, inPlace)`、`setTab(tab)`、`setViewMode(mode)`、`setMode(mode)`、`destroy()`

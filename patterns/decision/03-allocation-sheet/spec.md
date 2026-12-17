# 03 全宽配额执行单（Allocation Sheet）规范

- **样式命名空间**：`.dc-as-*`
- **JS 注册入口**：`window.PPBModules.decisionAllocationSheet.mount(container, options)`
- **所属页面范式**：`05 决策工作（Decision Pattern · 批量配额执行单型）`

## 1. 模块职责

`05 决策工作` 的全宽核心作业舞台（定高内滚 + 工作台内放大 `inset: 0`）：
1. **页签 1 · 本期配置执行单（默认）**：
   - 承载 10 列配额执行表：`赛道 | 领域 | ETF代码 | 入场价（支持原地回填实际成交价）| 波动参考 | 目标权重 | 配置金额 | 目标份额 | 取整份额(手) | 实付金额`；
   - **原地无抖动实时重算**：修改任意行实际成交价或上方 `本期新增资金` 时，原地更新份额、按百股（1 手）向下取整份额、实付金额与汇总行，绝不重建 DOM 或丢失输入焦点；
   - **跨页看图保活**：点击任意标的简称带面包屑直达 `04 对象详情`，返回时 100% 保留当前已填价格；
   - **无信号期边界态（`N = 0`）**：结构化展示本期无入场信号，新增资金自动滚入待配现金池。
2. **页签 2 · 全池筛选总览（25 只）**：
   - 透明展示全池对象的当期筛选结论（`入选执行` / `同组备选` / `冷静期` / `观望`）与后端下发的筛选依据。
3. **底部钉底拍板回写栏**：
   - 汇总本次实付总额与留存零头现金，支持填写轻量执行备注、`AI 风险复核 ↓` 交棒、以及一键「确认执行并回写台账」（锁定当期 `{YYYY-MM}-{名称}` 批次、同步消解工作台待办，并支持撤销）。

## 2. API 契约

- `options.data`：由 `decisionEngine.compute()` 生成的演示数据快照
- `options.fixedHeight`：是否启用定高内滚与工作台内放大（总装页为 `true`）
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onChangeEntryPrice(etfId, price)`、`onResetPrices()`、`onOpenTrend(etfId)`、`onChangeNote(txt)`、`onCommit()`、`onUncommit()`、`onAskAi(data)`
- 控制句柄：`setData(data, inPlace)`、`setTab(tab)`、`setViewMode(mode)`、`setMode(mode)`、`destroy()`

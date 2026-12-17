# 05 交易台账视图（Ledger View · 三联不可变流水与红冲留痕）规范

- **样式命名空间**：`.pf-lg-*`
- **JS 注册入口**：`window.PPBModules.portfolioLedgerView.mount(container, options)`
- **所属页面范式**：`03 集合列表（不可变流水与红冲留痕型）`

## 1. 模块职责

承接左侧 `全局资产 · 交易台账` 独立入口，以 `628px` 定高内滚 + 工作台内放大统一沉淀跨策略三类底层流水：
1. **页签 1 · `成交台账`**：记录 `05 决策工作` 回写与手工补录的全部 **买入 / 卖出清仓 / 债券变现 / 转入停泊** 成交，完整涵盖成交价、股数、成交额、手续费、净现金流与已实现盈亏；
2. **页签 2 · `股息分红`**：记录每笔分红到账明细（派息日、**归属策略**、标的、持股数、每股派息、税费、实到金额与入账去向），按策略独立计入各自现金池并支持顶部按策略筛选统计；与 `05` 顶部 `+分红` 共享同一数据源实时同步；
3. **页签 3 · `出入金 / 划转`**：记录外部本金转入、外部提现与跨策略资金划转，构成完整账户资金总账；尚未设计的策略（B / C）以干净「待设计」规划空态承接，不提前伪造流水；
4. **不可变红冲留痕铁律**：已入账流水严禁硬删或原地改数字；填错时点击行尾 **`冲正`** 并二次内联确认，原记录划掉标为「已冲正」并自动追加一条反向红冲记录，保障 100% 审计可追溯；支持按页签一键导出 UTF-8 CSV。

## 2. API 契约

- `options.store`：由 `portfolioStore.createStore()` 创建的共享数据实例
- `options.scope`：`"all"` | `"rotation"` | `"breakout"` | `"dividend"`
- `options.activeTab`：`"trades"` | `"dividends"` | `"transfers"`
- `options.fixedHeight`：是否启用定高内滚与工作台内放大
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onScopeChange(scope)`、`onOpenHoldings(scope)`、`onExportCsv(filename, count)`、`onLedgerMutate(msg)`
- 控制句柄：`setScope(scope)`、`setTab(tab)`、`setQuery(q)`、`refresh()`、`setViewMode(m)`、`setMode(m)`、`destroy()`

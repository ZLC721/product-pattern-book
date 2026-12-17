# 05 交易台账视图（Ledger View · 三账本资金总账与不可变红冲流水）规范

- **样式命名空间**：`.pf-lg-*`
- **JS 注册入口**：`window.PPBModules.portfolioLedgerView.mount(container, options)`
- **所属页面范式**：`03 集合列表（不可变流水与三账本资金总账型）`

## 1. 模块职责

承接左侧 `全局资产 · 交易台账` 独立入口，以 `628px` 定高内滚 + 工作台内放大统一沉淀跨策略三类底层流水，并作为三本独立账本（A / B / C）的**唯一资金总账中枢**：
1. **页签 1 · `成交台账`**：记录 `05 决策工作` 回写与手工补录的全部 **买入 / 卖出清仓 / 债券变现 / 转入停泊** 成交（A 股红涨绿跌；切入单策略时自动隐藏冗余策略列）；
2. **页签 2 · `股息分红`**：记录每笔分红到账明细，按策略独立计入各自现金池，与 `05` 顶部 `+分红` 实时同步；
3. **页签 3 · `资金流向 / 划转`（三账本总账中枢，对 A / B / C 全量开放）**：
   - **三账本资金流向拓扑条**：直观呈现「场外活水 → 进攻阵营（账本 A 轮动 + 账本 B 奇兵及 30% 上限进度）→ 终局沉淀池（账本 C 🔒 只进不出）」，点击节点联动筛选下方流水，支持一键折叠；
   - **可配置规则参数浮层（`⚙ 调参数`）**：抽离 `fundingPolicy`（外部切分比例、B 上限、高水位分流比例、双单向阀开关），预留与 `06 系统设置` 统一管理；
   - **规则化入账动作**：支持「外部结余自动切分（含 B 达上限自动改道）」、「高水位线盈利分流与削峰（未创前高硬拦截）」与「带双单向阀约束的提现/常规划转」；
   - **与 `05 决策工作` 双向联动**：外部注入切分进策略 A 或 B 反哺 A 后，实时同步至策略 A 月度决策的「本期新增资金」与「待配现金池」；
4. **不可变红冲留痕铁律**：已入账流水严禁硬删或原地改数字；同批次切分记录支持一键联动整批红冲，确保三本账永久平衡；支持按页签导出 UTF-8 CSV。

## 2. API 契约

- `options.store`：由 `portfolioStore.createStore()` 创建的共享数据实例
- `options.scope`：`"all"` | `"rotation"` | `"breakout"` | `"dividend"`
- `options.activeTab`：`"trades"` | `"dividends"` | `"transfers"`
- `options.fixedHeight`：是否启用定高内滚与工作台内放大
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onScopeChange(scope)`、`onExportCsv(filename, count)`、`onLedgerMutate(msg)`
- 控制句柄：`setScope(scope)`、`setTab(tab)`、`openFundingEntry(mode)`、`setQuery(q)`、`refresh()`、`setViewMode(m)`、`setMode(m)`、`destroy()`

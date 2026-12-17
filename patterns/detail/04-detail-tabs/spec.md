# 04 定高内滚明细页签（Structured Detail Tabs）规范

- **样式命名空间**：`.dt-tb-*`
- **JS 注册入口**：`window.PPBModules.detailTabs.mount(container, options)`
- **所属页面范式**：`04 对象详情（Object Detail Pattern）`

## 1. 模块职责

严格守住 `04 对象详情` 的信息边界——只收纳对象自身内生演化的底层台账，不混入跨标的账本持仓明细（持仓统一归 `03 当前持仓` 与 `05 决策工作`）：
1. **页签 1 · 波段顶底（默认展示）**：
   - 精简 6 列：`波段 | 方向 | 起点 | 极值终点 | 幅度 | 周期`（去除不指导操作的确认滞后列）；
   - **零回弹双向联动**：点击波段行仅**原地更新 `data-selected` 属性**，不重建表格 DOM，滚动条位置 100% 保持在当前行；从上方趋势主图点击波段时，对应行原地高亮并平滑 `scrollIntoView({ block: "nearest" })`。
2. **页签 2 · 逐日明细（原始数据透明核验）**：
   - 遵循「单一事实口径」原则，仅展示该标的固定采用的**唯一基准价列**（`跟踪指数` 或 `ETF复权`），配 `阶段 / 较阶段低点 / 月度节点 / 阶段低点 / 阶段高点 / 拐点信号`；
   - 支持 `全部 / 月点 / 拐点` 快筛、新旧排序、每页 50 条明确分页与 UTF-8 CSV 导出。
3. **固定高度内滚 + 工作台内放大**：
   - `fixedHeight: true` 时表头吸顶、表体独立纵向滚动；点击 `⛶ 放大` 仅铺满工作台内容区（`inset: 0`），不遮盖全局壳层。

## 2. API 契约

- `options.data`：由 `detailTrendEngine.compute(etfId)` 生成的单对象结果
- `options.fixedHeight`：是否启用定高内滚与工作台内放大（默认 `false`，总装页为 `true`）
- `options.activeTab`：`"waves"` | `"io"`（默认 `"waves"`）
- `options.selectedWaveId`：当前高亮波段 ID
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onSelectWave(waveId)`、`onTabChange(tab)`、`onExportCsv(filename, count)`
- 控制句柄：`setData(data)`、`setTab(tab)`、`setSelectedWave(waveId)`、`setViewMode(mode)`、`setMode(mode)`、`destroy()`

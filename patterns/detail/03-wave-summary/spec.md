# 03 历史波段统计摘要条（Wave Summary Strip）规范

- **样式命名空间**：`.dt-ws-*`
- **JS 注册入口**：`window.PPBModules.detailWaveSummary.mount(container, options)`
- **所属页面范式**：`04 对象详情（Object Detail Pattern）`

## 1. 模块职责

位于「主图」与「底层明细页签」之间的轻量规律承接条（紧凑单行，不喧宾夺主），把长周期折线图里肉眼难汇总的周期规律浓缩为 5 组确定性坐标：
1. **已确认波段总数**（上升 / 下降各几段）；
2. **上升波段中位表现**（中位涨幅 + 中位持续交易日）；
3. **下降波段中位表现**（中位跌幅 + 中位持续交易日）；
4. **拐点确认间隔均值**（从实际极值日到涨跌满演示阈值确认日平均间隔多少交易日）；
5. **当前进行中波段进度**（波段号、已运行交易日、较起点的累计涨跌幅）。

## 2. 对象级边界态：新上市标的净值历史偏短提示

由于「跟踪指数 vs 基金后复权净值」为**单标的独立选择**，当某只较新上市 ETF 选用「基金后复权净值」且完整波段不足 3 段时，在摘要条底部展开克制琥珀提示条并附「一键切至跟踪指数」按钮，既尊重独立选择权，又防止样本过短误导判断。

## 3. API 契约

- `options.data`：由 `detailTrendEngine.compute(etfId)` 生成的单对象结果
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onSwitchToIndex()`
- 控制句柄：`setData(data)`、`setViewMode(mode)`、`setMode(mode)`、`destroy()`

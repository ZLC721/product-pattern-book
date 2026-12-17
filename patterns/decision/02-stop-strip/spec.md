# 02 弹性风控预警带（Risk Alert Strip）规范

- **样式命名空间**：`.dc-st-*`
- **JS 注册入口**：`window.PPBModules.decisionStopStrip.mount(container, options)`
- **所属页面范式**：`05 决策工作（Decision Pattern）`

## 1. 模块职责

严格践行「常态收折让位，触发自动聚焦」原则：
1. **无预警信号（常态）**：压缩为 `32px` 极轻单行安心确认（`✓ 在途 X 批持仓均在安全区内 · 无待处置风控信号`），把绝大部分首屏空间留给配额执行单；
2. **有风控触发（预警态）**：自动展开紧凑风控处置卡，列出触线独立批次（批次号、阶段高点、预警线、收盘价），支持原地回填实际退出价并一键「确认退出（标记进入冷静期）」，回流金额同步更新且支持撤销。

## 2. API 契约

- `options.data`：由 `decisionEngine.compute()` 生成的演示数据快照
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onChangeFillPrice(lotId, price)`、`onConfirmStop(lotId)`、`onUndoStop(lotId)`、`onOpenTrend(etfId)`
- 控制句柄：`setData(data)`、`setViewMode(mode)`、`setMode(mode)`、`destroy()`

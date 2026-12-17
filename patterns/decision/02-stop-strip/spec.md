# 02 弹性风控与清仓带（Risk & Exit Strip）规范

- **样式命名空间**：`.dc-st-*`
- **JS 注册入口**：`window.PPBModules.decisionStopStrip.mount(container, options)`
- **所属页面范式**：`05 决策工作（Decision Pattern）`

## 1. 模块职责

严格践行「常态收折让位，触发与主动退出同构处置」原则：
1. **无退出信号（常态）**：压缩为 `32px` 极轻单行安心确认（`✓ 在途 X 批持仓均在安全区内`），右侧轻挂 **`+ 手动清仓`**（0 额外占高），把绝大部分首屏空间留给配额执行单；
2. **风控触发 / 主动清仓与减仓（展开态）**：
   - 自动展开紧凑处置区，统一承载系统风控触发清仓与用户手动添加的主动清仓 / 部分减仓批次；
   - 支持原地回填 **`卖出价`** 与 **`手续费`**（默认按演示费率预估，可改填真实交割单费用），实时重算扣费后**净回流金额**与盈亏%；确认卖出后净回流同步滚入上方预算带，并支持撤销。

## 2. API 契约

- `options.data`：由 `decisionEngine.compute()` 生成的演示数据快照
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onChangeFillPrice(lotId, price)`、`onChangeSellFee(lotId, fee)`、`onAddManualExit(lotId, shares)`、`onRemoveManualExit(lotId)`、`onConfirmStop(lotId)`、`onUndoStop(lotId)`、`onOpenTrend(etfId)`
- 控制句柄：`setData(data, inPlace)`、`setViewMode(mode)`、`setMode(mode)`、`destroy()`

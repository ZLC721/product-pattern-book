# 02 无级缩放趋势主图（State-Machine Chart）规范

- **样式命名空间**：`.dt-ch-*`
- **JS 注册入口**：`window.PPBModules.detailStateChart.mount(container, options)`
- **所属页面范式**：`04 对象详情（Object Detail Pattern）`

## 1. 模块职责

作为 `04 对象详情` 的视觉重心，遵循「只画驱动决策的信号、零冗余元信息、工作台内放大、联动零回流」四项铁律：
1. **极简高可读曲线与全量顶底标注**：
   - 标题简洁命名为 **`趋势图`**，不写死参数数字，不在标题旁重复堆放时间范围胶囊（X 轴已完整呈现区间）；
   - **主曲线**：清爽蓝线 + 极浅底部渐变填充，去除滞后连线与反转临界虚线，防止视觉噪音及 Y 轴被辅助线拉偏；
   - **全量顶底标注**：红杠/红字标顶部（前高）、绿杠/绿字标底部（前低），采用**二维矩形碰撞检测与轻微错层避让**，确保当前视窗内所有确认顶底均清晰标出数值；
   - **月度节点**：上行阶段内的每月首个交易日用橙色圆点高亮标记（默认开启，可一键开关）。
2. **无级缩放、拖拽平移与极简窄滑块**：
   - 支持主图滚轮缩放、左键拖拽平移、触控板双指横向平移、双击放大/重置全景；
   - 底部配置 `16px` 高极简窄滑块（`6px` 细轨道 + 可拖拽窗口 + 左右小手柄），**不放缩略曲线、雷达点与年份文字**，把高度全部还给主图。
3. **工作台内放大（Workspace-Scoped Expand）**：
   - 点击 `⛶ 放大` 仅在工作台内容区（`.dt-view`，`inset: 0`）内铺满放大，绝不铺满整个浏览器视口，顶部准则、左侧主导航与底部 AI 副驾保持完整可见。
4. **单行整齐 Hover 浮框与原地联动**：
   - Hover 浮框每项独立一行右对齐（`阶段低点` 与 `阶段高点` 分行展示，强制 `white-space: nowrap` 不换行）；
   - `setSelectedWave()` 与主图点击仅**原地更新聚焦胶囊并重绘 SVG**，绝不重建外层壳体 DOM，容器锁 `min-height`，彻底杜绝引发下方表格滚动条回跳顶部。

## 2. API 契约

- `options.data`：由 `detailTrendEngine.compute(etfId)` 生成的单对象结果
- `options.compact`：是否启用紧凑头尾样式（配合定高工作台为 `true`）
- `options.plotHeight`：默认主图高度（定高工作台推荐 `242`）
- `options.selectedWaveId`：当前高亮波段 ID（如 `"W07"`），可为 `null`
- `options.showDca`：是否默认展示月度观察点（默认 `true`）
- `options.viewMode`：`"example"` | `"abstract"`
- `options.mode`：`"normal"` | `"stale"` | `"empty"`
- 回调：`onSelectWave(waveId)`、`onAskAi(data)`
- 控制句柄：`setData(data)`、`setSelectedWave(waveId)`、`setViewMode(mode)`、`setMode(mode)`、`destroy()`

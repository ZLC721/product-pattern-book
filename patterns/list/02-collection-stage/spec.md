# 02 多视图集合舞台（Collection Stage）规范

- **样式命名空间**：`.ls-cs-*`
- **JS 注册入口**：`window.PPBModules.listCollectionStage.mount(container, options)`
- **配套导出**：`createDefaultItems`、`createLedgerItems`、`recalcItem`、`renderSparkSvg`、`STAGES`、`LEDGER_TYPES`、`CURATED_COLUMNS`、`LEDGER_COLUMNS`、`CANDIDATE_CATALOG`

## 1. 四种同级视图形态

1. **高密度表格（`table` · 主力）**：
   - 默认视角 6 业务列（标识复合列 + 规则位置标尺 + 距买点 + 估值分位 + 股息率 + 近60日微走势）严丝合缝无横向滚动；
   - 展开扩展字段（动态 PE / ROE / 市值 / 核心关注理由 / 最近更新）自动切入**宽表模式**：容器支持平滑横向滚动，**勾选列 + 第 1 标识列 `position: sticky` 冻结在左侧**并带分隔阴影，表头吸顶；
   - 底部紧贴 32px 极轻**汇总行（Summary Footer）**，替代顶部堆砌 KPI 大卡。
2. **阶段看板（`board`）**：4 列研究管线，展示各阶段计数、规则标尺与核心指标。
3. **卡片网格（`cards`）**：3 列自适应研究卡片，承载定性关注理由摘要、微走势 SVG 曲线与关键指标。
4. **时间轴流水（`timeline`）**：按日期分组回溯离散异动/笔记/交易与红冲事件，点击任意节点打开右侧抽屉。

## 2. 批量操作栏与权限边界

- 未勾选时完全隐藏不占位；勾选 ≥ 1 项时底部轻盈浮出炭黑胶囊栏。
- **A 策展型**：支持 `✦ 交给 AI 副驾横向择优`、`调整阶段 ▾`、安全 `移出观察池`（触发 `onBatchRemove` 进入二次确认 + 5 秒撤销）。
- **C 派生只读型**：支持 `✦ 交给 AI 副驾复盘流水`，隐藏批量改阶段与物理删除按钮。

## 3. 现场保活与双空态

- 提供 `getScrollPos()` / `setScrollPos(pos)` 与 `setActiveId(id)`，配合外部详情页返回时 100% 保活现场；
- 严格区分 **冷启动无数据态（`totalCount === 0`）** 与 **筛选无命中态（`items.length === 0`）**。

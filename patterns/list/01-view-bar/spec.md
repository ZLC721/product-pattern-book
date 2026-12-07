# 01 预置视图与轻筛选栏（View Bar）规范

- **样式命名空间**：`.ls-vb-*`
- **JS 注册入口**：`window.PPBModules.listViewBar.mount(container, options)`
- **所属页面**：`03 集合列表（List Pattern）` 顶栏

## 1. 模块定位与第一性原理

负责列表页的**三层筛选收敛、列配置、同级视图切换与按权限适配主动作**，彻底根治顶部堆砌两排筛选表单墙的顽疾：

1. **第 1 层 · 高频互斥预置下划线页签（通道 A）**：承载 80% 日常视角切换与客观计数，正常态无绿点，仅触发/预警/纠错类亮 `5px` 琥珀微点。
2. **第 2 层 · 低频多维折叠 `筛选 ▾` 浮层**：行业、策略、估值上限等低频组合收进单个按钮（带生效数字角标），浮层内胶囊点选。
3. **第 3 层 · 动态生效条件胶囊条**：平时完全隐藏不占位，仅存在搜索词或低频条件时在顶栏下方展开，支持单条 `×` 剔除与「清空条件」。
4. **自定义列显隐（`列 ▾`）**：仅在表格视图显示，首列锁定不可隐藏，支持自由勾选扩展列与「默认列 / 宽表全开」一键切换。
5. **同级视图滑块**：支持可配置 1～4 种视图（`表格 | 看板 | 卡片 | 时间轴`），模式库全量演示，业务页按需只开 1～2 种。
6. **按数据源权限适配主动作**：
   - **A 策展型（`curated`）**：展示主按钮（如 `+ 加观察`），触发两步「搜选标的 → 设规则线 → 入池」弹窗；
   - **C 派生只读型（`ledger`）**：隐藏通用加行按钮，展示只读规则徽章（`派生流水 · 禁直增删`）。

## 2. 挂载配置与返回 API

- `options.presets` / `options.views` / `options.columns` / `options.collectionMode`（`curated` | `ledger`）
- 回调：`onPresetChange`、`onSearchChange`、`onFiltersChange`、`onViewChange`、`onColumnsChange`、`onStateChange`、`onCreateClick`
- 返回控制句柄：`setCounts()`、`setPreset()`、`setView()`、`setColumns()`、`setCollectionConfig()`、`clearFilters()`、`setViewMode()`、`getState()`、`destroy()`

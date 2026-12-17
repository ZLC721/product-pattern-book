# 01 三段式手风琴主导航（Sidebar Nav）规范

- **样式命名空间**：`.sn-*`
- **JS 注册入口**：`window.PPBModules.shellNav.mount(container, options)`
- **所属层级**：`00 全局壳层与导航（Navigation & Shell Pattern）`

## 1. 模块职责

作为中层独立业务窗口的唯一左侧主导航组件（零重复代码，直接装配进 `app.html`）：

1. **三段式语义分区**：
   - 顶段：品牌标识 + 一键收起按钮 + 行动枢纽（`工作台`）
   - 中段上：**纵向专属业务区**（手风琴单组展开，同时仅展开 1 组）
   - 中段下：**横向跨业务公共视图区**（进页通过顶部页签切策略）
   - 底段钉底：系统低频入口（`系统设置`）+ 数据新鲜度状态脚标
2. **手风琴单组展开逻辑**：
   - 点击未展开的策略组标题 → 自动收起其他策略组、展开该组；若该组配置了 `defaultChild`，同时触发路由进入默认子页；
   - 点击已展开的策略组标题 → 折叠/展开切换；
   - 外部通过 `setActive(key)` 激活某个策略子页时，自动展开其所属策略组并收起其余组。
3. **画布空间让渡（`204px ↔ 58px` 收起态）**：
   - 折叠后仅保留精简图形图标与 `title` 悬停提示，策略组折叠为单图标（点击进入默认子页并高亮），把约 `146px` 宽度还给趋势图与宽表。
4. **双视角与微标**：
   - 支持 `example`（个人投资系统业务视角）与 `abstract`（普适设计逻辑视角）一键切换；
   - 支持 `setBadges({ key: { count?, dot? } })` 仅对硬触发项显示轻计数或 `5px` 琥珀微点。

## 2. API 契约

- `options.activeKey`：初始高亮导航 key（如 `"workbench"`、`"rot-trend"`、`"holdings"`）
- `options.expandedGroup`：初始展开的手风琴组 key（默认 `"rotation"`）
- `options.collapsed`：是否默认收起侧栏（默认 `false`）
- `options.viewMode`：`"example"` | `"abstract"`
- `options.badges`：状态微标映射
- `options.freshness`：`{ textExample, textAbstract, stale }`
- 回调：`onNavigate(item, meta)`、`onCollapseChange(collapsed)`
- 控制句柄：`setActive(key)`、`setBadges(map)`、`setCollapsed(bool)`、`setViewMode(mode)`、`setFreshness(obj)`、`getState()`、`destroy()`

# 零构建单一事实源架构规范（`PPBModules`）

> 本规范是 `product-pattern-book` 的**默认工程与原型装配架构**。从 `02 分析洞察` 起，所有新页面及其子模块自设计伊始即采用本架构，彻底杜绝「分模块 Demo 与总装页各写一份代码导致持续漂移」的问题。

---

## 一、核心原则：单一事实源（Single Source of Truth）

1. **一份模块只有一套真实代码**：每个独立模块目录下维护唯一的 `module.css` + `module.js`，所有视觉、交互、弹窗与默认示例数据均收敛于此。
2. **分模块 `demo.html` 只是薄展厅壳**：不手写模块内部 UI，直接引入 `./module.css` + `./module.js`，只负责顶部面包屑、视角/场景切换按钮、对照说明表与模拟上下文。
3. **页面总装 `demo.html` 直接装配分模块**：通过 `<link>` 与 `<script src>` 引入下属全部 `0X-*/module.{css,js}`，**严禁在总装页复制或重写任何分模块的 HTML/CSS/弹窗逻辑**。总装页只做三件事：
   - 页面级版心、网格坑位与模块间动效（如 7:5 恒定舞台与收束交棒）；
   - 跨模块状态编排（模块 A 的回调驱动模块 B 的方法）；
   - 统一模拟跨页路由（专题页/子页回流）与可选全局壳层。
4. **零构建双环境兼容**：不依赖打包器、ES Module（`import/export`）或 `fetch`，全部使用原生 CSS + IIFE 挂载到全局命名空间 `window.PPBModules`，保证 **本地 `file://` 双击打开** 与 **GitHub Pages** 均可 0 报错运行。

---

## 二、标准目录约定

任意页面范式（以 `patterns/<page-type>/` 为例）统一按以下结构组织：

```text
patterns/<page-type>/
├── README.md                  # 该类页面的设计模式总纲（版式、模块拆分、联动规则）
├── demo.html                  # 页面总装 Demo（直接加载下方所有 0X-*/module.{css,js}）
├── 01-<module-a>/
│   ├── spec.md                # 该模块的设计原则、数据契约、边界态与反模式
│   ├── module.css             # 唯一样式源码（严格使用专属前缀，如 .an-*）
│   ├── module.js              # 唯一组件源码（注册 window.PPBModules.<camelName>）
│   └── demo.html              # 独立展厅壳（只挂载 ./module.{css,js} + 场景/视角控制条）
└── 02-<module-b>/
    ├── spec.md
    ├── module.css
    ├── module.js
    └── demo.html
```

---

## 三、命名空间与样式隔离规则

为确保多个模块在同一总装页共存时 0 样式冲突、0 DOM ID 冲突：

| 维度 | 强制规范 | 示例（以 `02-core-overview` 为例） |
| :--- | :--- | :--- |
| **CSS 类名前缀** | 每个模块分配唯一的 2～3 字母短前缀，**禁止裸写通用类名**（如 `.card`、`.modal`、`.row`） | `.co-card`、`.co-pill`、`.co-modal-backdrop` |
| **公共原子复用** | 仅复用根目录 `tokens.css` 中的设计变量（`var(--*)`）与通用按钮 `.btn` / `.badge` / `.num` | `var(--border)`、`var(--highlight)` |
| **内部节点定位** | 模块内部一律使用 `data-role="..."` + `container.querySelector(...)` 查询，**禁止依赖全局硬编码 `id`** | `q("open-tracks")`、`mq("modal-close")` |
| **弹窗挂载与清理** | 居中背景虚化弹窗由模块自行 `document.body.appendChild(...)` 创建，并在 `destroy()` 中同步 `remove()` 与解绑 `keydown` | `modalMask.className = "co-modal-backdrop"` |
| **显隐控制** | 模块与页面共同依赖 `[hidden] { display: none !important; }`，切换状态统一操作 `el.hidden` | `modalMask.hidden = true` |

---

## 四、`module.js` 标准接口契约

每个分模块以 IIFE 形式向 `window.PPBModules.<moduleKey>` 注册 `mount(container, options)` 方法：

```js
(function () {
  window.PPBModules = window.PPBModules || {};

  function mount(container, options) {
    const opts = options || {};
    // 1. 写入模块骨架 DOM（仅使用 data-role 与模块前缀类）
    // 2. 如需弹窗，自行创建并 append 到 document.body
    // 3. 绑定内部事件，跨模块/跨页事件通过 opts.on* 回调向外发出

    return {
      setViewMode(mode) {},   // 必选：支持 "example"（业务示例） / "abstract"（普适设计逻辑）
      getSummary() {},        // 推荐：向总装页暴露当前关键摘要状态，便于跨模块编排
      destroy() {}            // 必选：移除弹窗 DOM、解绑全局事件、清空 container
    };
  }

  window.PPBModules.exampleModule = { mount };
})();
```

### 跨模块通信铁律（只靠「回调向上 + 方法向下」）

- **模块内部保持无耦合**：模块 A 绝不直接查询或操作模块 B 的 DOM。
- **总装页充当唯一协调者**：模块 A 状态变化时触发 `opts.onStateChange(summary)` 或语义回调（如 `onAllCleared`、`onNavigateSpoke`），总装页收到后再调用模块 B 的实例方法（如 `co.setMode("normal")`、`ps.bumpStreak(1)`）。

---

## 五、设计 → 落地标准作业流（后续新页面通用）

今后新增任意页面范式（如 `02 分析洞察`、`03 集合列表` 等），按以下顺序推进：

1. **先写页面总纲 `README.md`**：明确该类页面的模块拆分、体量比例与跨模块联动关系。
2. **逐模块同步交付四件套**：每敲定一个子模块，一次性交付 `spec.md` + `module.css` + `module.js` + `demo.html`（薄展厅壳），**不要先在 `demo.html` 里写死再回头拆**。
3. **最后写页面总装 `demo.html`**：引入全部子模块 `module.{css,js}`，只写布局容器、壳层与跨模块联动胶水代码。
4. **交付前必做静态 + 视觉双校验**：确认无断链、无语法/DOM 引用报错、各弹窗在独立 Demo 与总装页表现 100% 一致。

---

## 六、已落地参考实现：`01 工作台`

| 模块 | 注册名 | 样式前缀 | 对外核心方法 / 回调 |
| :--- | :--- | :--- | :--- |
| 01 个人状态 | `PPBModules.personalStatus` | `.ps-*` | `setStateKey` / `setViewMode` / `bumpStreak` / `openModal` |
| 02 核心态势 | `PPBModules.coreOverview` | `.co-*` | `setMode` / `setViewMode` / `openModal` · `onJumpMetrics` |
| 03 触发待办 | `PPBModules.triggerTodo` | `.tt-*` | `loadPreset` / `setIsMain` / `completeFromSpoke` / `getSummary` · `onAllCleared` / `onRestoredFromZero` / `onStateChange` |
| 04 定期待办 | `PPBModules.routineTodo` | `.rt-*` | `reset` / `setIsMain` / `markDone` / `getSummary` · `onNavigateSpoke` / `onJumpRules` / `onStateChange` |
| 05 快捷入口 | `PPBModules.quickAccess` | `.qa-*` | `setPreset` / `recordLastVisited` / `togglePin` / `openAllModal` · `onNavigateSubpage` / `onActionSaved` |

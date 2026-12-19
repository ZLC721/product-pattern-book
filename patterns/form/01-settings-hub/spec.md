# 模块 01 · 系统设置中枢（Settings Hub · `.fm-st-*`）

> **单一事实源源码**：`module.css` + `module.js` · 注册名：`window.PPBModules.settingsHub` · 独立演示：`demo.html`

## 1. 职责与定位
承载 `06 录入与配置` 的完整作业画布，收口全站所有只读外链（`资金台账`、`04 对象详情`、`05 决策工作`、`01 工作台`），做到**一处修改、版本留痕、全站实时生效**。

## 2. 挂载参数（Options Contract）
```js
window.PPBModules.settingsHub.mount(container, {
  portfolioStore,        // 必选：资金规则、偏好、版本日志与期初校准数据真源
  trendStore,            // 可选：对象池目录、固定单一口径与周期阈值真源
  section: "funding",    // "funding" | "strategies" | "strategy-a" | "opening" | "audit"
  backContext: null,     // 可选：{ labelExample, labelAbstract, returnRoute, hint, done, doneText }
  viewMode: "example",   // "example" | "abstract"
  mode: "normal",        // "normal" | "stale" | "empty"
  fixedHeight: true,     // 接入 628px 定高工作台画布
  onBack() {},           // 点击顶部高对比返航按钮回调
  onSaved(info) {}       // 任意规则/标的池/期初校准保存生效后的跨页刷新回调
});
```

## 3. 控制句柄（Public API）
- `setSection(sec)`：定向切换配置分区（兼容 `"strategy-a"` 自动落位 `"strategies"` → 策略 A 页签）；
- `setBackContext(ctx)`：更新顶部独立返航上下文条（保存生效后自动切绿 `fm-st-back--done`）；
- `setViewMode(vm)`：切换 `业务示例数据` / `普适设计逻辑`；
- `setMode(mode)`：切换常态 / 数据过期 / 冷启动空态；
- `refresh()`：从外部 store 重同步当前草稿并重绘；
- `destroy()`：清理 Toast 定时器与 DOM。

## 4. 关键状态与护栏
- **顶部 5 水平页签**：与「资金台账 / 策略评估」统一为 40px 顶部下划线页签（`资金规则 | 策略参数 | 周期待办 | 数据与 AI | 版本日志`），去掉重复的左侧竖栏标题与 `v4.0` 版本标签；
- **资金规则交互式流向逻辑图**：采用平面零交叉 3 级蓝图（`外部结余注入` → `策略 A · 周期轮动 / 策略 B · 趋势突破` → `策略 C · 永续红利`），内嵌实时可编辑百分比、动态联动 SVG 管道数值与留存比，底部并排双单向阀锁定护栏，全程一屏无滚动；
- **脏状态检测**：实时对比草稿与 store 基线，变更项 `> 0` 时底部悬浮出现 `.fm-st-dirty-bar`；核心规则强制校验变更理由非空 + 资金切分合计严格 `100%`；
- **高危单向阀确认**：关闭 `lockCNoOutflow` 或 `lockNoBailoutB` 时不直接切换，原地展示 `.fm-st-valve-warn` 二次确认；
- **标的池即时同步**：对象池中切换单一口径（`跟踪指数 | ETF复权`）、启停、新增或替换标的，立即回写 `trendStore` 并自动写入一条审计版本记录。

## 5. 反模式清单（避坑红线）
- ❌ 严禁把短数字框拉宽成 240px+ 的空洞通栏输入框；
- ❌ 严禁对 `.fm-st-main` 内的子块省略 `flex-shrink: 0`（会导致折叠卡片在定高 flex 中被压成 `0px`）；
- ❌ 严禁在资金规则页摆放「一键恢复默认」按钮；
- ❌ 严禁在公开演示仓库中写入私密实盘交易策略公式或真实账户余额。

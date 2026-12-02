# 05 对照比 · 机制控制变量镜（Control Compare · A/B 控制变量维）

> 阶段二四类分析方法中的「**对照比**」。严格模拟 **A/B Test 控制变量实验**：**锁定同一批对象、同一段时空，只改变作用在其上的「机制 / 规则 / 动作」（Control 对照机制 vs Treatment 实验机制）**，精确剥离该机制本身带来的净效应 `Δ`，彻底避免滑向「不同对象间横向对比」。

---

## 一、与「03 横向切」的严格分界

- **03 横向切（Entity Slice）**：比**不同对象 / 不同群体**（标的 A vs 标的 B、策略 A vs 策略 B），回答「谁拖了后腿」；
- **05 对照比（Control Compare）**：**必须锁定同对象 + 同时空，只换一套机制**（例如：同一批信号下，严格按纸面规则 vs 实盘人工干预；同一段资金周期下，被动买指数 vs 策略选股；同一套策略下，旧止损线 −8% vs 新止损线 −5%），回答「这套机制本身值不值、该改规则还是修执行」。

---

## 二、结构范式（三段式控制变量实验卡）

1. **控制变量锁定条（Controlled Variables Strip）**：显式写出「锁定对象」「锁定时空」「唯一变动机制（Control vs Treatment）」，杜绝混用不同样本做假对比。
2. **双机制指标对照表（Control vs Treatment + 净效应 `Δ`）**：并排列出两套机制在同一组核心维度下的客观产出及净差值 `Δ`，一眼判定实验机制是正增益还是负损耗。
3. **关键分歧样本（Divergence Records）**：只列出 Control 与 Treatment 做出不同动作的那几条具体原始记录，每条给出单笔净差值 `Δ` 与跳转 `05 决策复盘 ↗` 入口。

---

## 三、标准接口契约（`PPBModules.analyticsControlCompare`）

```js
const cc = window.PPBModules.analyticsControlCompare.mount(container, {
  pair: "exec-mech",    // "exec-mech" | "strategy-mech" | "rule-version"
  mode: "normal",       // "normal" | "warn" | "stale" | "empty"
  viewMode: "example",  // "example" | "abstract"
  onOpenRecord(rec) {}
});
```

---

## 四、反模式红线

- **严禁**拿「标的 A vs 标的 B」或「策略 A vs 策略 B」放进对照比——那是不同对象对比，属于 `03 横向切`；
- **严禁**隐藏样本范围与时间范围，必须在顶行明示锁定的控制变量；
- **严禁**替用户写「系统判定你该改规则」之类拟人结论，只给客观净差值 `Δ` 与分歧样本。

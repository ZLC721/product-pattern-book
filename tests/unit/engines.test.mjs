import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function loadBrowserModules(relPaths) {
  const sandbox = {
    window: {},
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    JSON,
    isFinite,
    isNaN,
    parseFloat,
    parseInt
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const rel of relPaths) {
    const abs = path.join(rootDir, rel);
    const code = fs.readFileSync(abs, "utf8");
    vm.runInContext(code, sandbox, { filename: abs });
  }
  return sandbox.PPBModules;
}

const MODS = loadBrowserModules([
  "patterns/list/portfolio-store.js",
  "patterns/decision/decision-engine.js",
  "patterns/breakout/real-case-bars.js",
  "patterns/breakout/breakout-engine.js",
  "patterns/dividend/dividend-engine.js",
  "patterns/detail/real-etf-data.js",
  "patterns/detail/trend-engine.js",
  "patterns/analytics/06-strategy-eval/module.js"
]);

test("portfolioStore: 外部结余 60/25/15 切分入账与整批红冲守恒", () => {
  const store = MODS.portfolioStore.createStore();
  const beforeA = store.getSummary("rotation").liquidCash;
  const beforeB = store.getSummary("breakout").liquidCash;
  const beforeC = store.getSummary("dividend").liquidCash;

  const res = store.recordExternalDeposit(10000, "2026-12-05", "单测结余注入");
  assert.ok(res && res.batchId);
  assert.equal(store.getSummary("rotation").liquidCash, beforeA + 6000);
  assert.equal(store.getSummary("breakout").liquidCash, beforeB + 2500);
  assert.equal(store.getSummary("dividend").liquidCash, beforeC + 1500);

  const reversed = store.reverseBatch(res.batchId);
  assert.equal(reversed, true);
  assert.equal(store.getSummary("rotation").liquidCash, beforeA);
  assert.equal(store.getSummary("breakout").liquidCash, beforeB);
  assert.equal(store.getSummary("dividend").liquidCash, beforeC);
});

test("portfolioStore: 双单向阀铁律拦截（C 只进不出 & 禁止向 B 补亏）", () => {
  const store = MODS.portfolioStore.createStore();

  const outC = store.addTransfer({ type: "withdraw", strategyId: "dividend", amount: 500 });
  assert.equal(outC.ok, false);
  assert.match(outC.reason, /单向阀一/);

  const cToA = store.addTransfer({ type: "transfer", strategyId: "dividend", toStrategyId: "rotation", amount: 500 });
  assert.equal(cToA.ok, false);
  assert.match(cToA.reason, /单向阀一/);

  const aToB = store.addTransfer({ type: "transfer", strategyId: "rotation", toStrategyId: "breakout", amount: 500 });
  assert.equal(aToB.ok, false);
  assert.match(aToB.reason, /单向阀二/);
});

test("portfolioStore: 月度买入回写与撤销回滚现金与持仓精确还原", () => {
  const store = MODS.portfolioStore.createStore();
  store.recordExternalDeposit(30000, "2026-12-01", "备足现金");
  const cashBefore = store.getSummary("rotation").liquidCash;
  const lotsBefore = store.getHoldingsByLot("rotation", { showParking: false }).length;

  const ids = store.recordDecisionBuys("2026-12-01", [
    {
      id: "516310", name: "银行", code: "516310.SH", track: "金融地产",
      included: true, lotShares: 2000, entryPrice: 1.500, paidAmt: 3000, buyFee: 0.30, rowOutlay: 3000.30,
      isDeviated: true, deviationTag: "subjective", deviationLabel: "主动减仓/增配"
    }
  ], "单测买入");

  assert.equal(ids.length, 1);
  assert.equal(store.getSummary("rotation").liquidCash, Number((cashBefore - 3000.30).toFixed(2)));
  assert.equal(store.getHoldingsByLot("rotation", { showParking: false }).length, lotsBefore + 1);
  const trade = store.getTrades("rotation").find((t) => t.id === ids[0]);
  assert.equal(trade.deviationTag, "subjective");
  assert.match(trade.note, /主动减仓\/增配/);

  store.reverseDecisionBuys(ids);
  assert.equal(store.getSummary("rotation").liquidCash, cashBefore);
  assert.equal(store.getHoldingsByLot("rotation", { showParking: false }).length, lotsBefore);

  // [P0 回归防线] 活期现金小于实付总额（例如外部当期分入尚未落袋活期）时，锁单再撤销也必须严格现金守恒，绝不凭空造钱
  const lowStore = MODS.portfolioStore.createStore();
  const lowCashBefore = lowStore.getSummary("rotation").liquidCash; // 初始 2000 < 16556
  assert.ok(lowCashBefore < 16556);
  const lowIds = lowStore.recordDecisionBuys("2026-12-01", [
    {
      id: "516310", name: "银行", code: "516310.SH", track: "金融地产",
      included: true, lotShares: 10000, entryPrice: 1.655, paidAmt: 16550, buyFee: 6.00, rowOutlay: 16556.00
    }
  ], "低活期锁单守恒回归");
  assert.equal(lowStore.getSummary("rotation").liquidCash, 0);
  lowStore.reverseDecisionBuys(lowIds);
  assert.equal(lowStore.getSummary("rotation").liquidCash, lowCashBefore, "低活期锁单后撤销必须精确还原原活期，严禁凭空多出资金");
});

test("portfolioStore: 日终同步后挂起止损标的反弹仍保持 breachedRisk 与 stickyRebounded", () => {
  const store = MODS.portfolioStore.createStore();
  store.applyDailySyncStep({ applianceClose: 1.396 });
  const lot = store.getHoldingsByLot("rotation").find((l) => l.lotId === "2026-10-家电");
  assert.ok(lot);
  assert.equal(lot.curPrice, 1.396);
  assert.equal(lot.stickyStop, true);
  assert.equal(lot.stickyRebounded, true);
  assert.equal(lot.breachedRisk, true);
});

test("decisionEngine: [BUG-1 回归防线] 确认成交锁定后冻结当期快照，不受扣款后现金池变动漂移", () => {
  const dc = MODS.decisionEngine.createStore("stop");
  dc.syncFromLedger({ periodInflow: 12000, liquidCash: 15000, bondCash: 3000, dividends: 420 });
  dc.toggleRowIncluded("561580"); // 取消勾选央企红利
  dc.setRowAllocAmt("516310", 4000);

  const stage1 = dc.stagePlan();
  assert.equal(stage1.stage, "staged");
  assert.ok(stage1.stagedAt);

  const preCommit = dc.compute();
  const committed = dc.commitExecution();
  assert.equal(committed.committed, true);
  assert.equal(committed.stage, "filled");

  // 模拟回写台账扣款后，外部重新同步已耗尽的现金池
  dc.syncFromLedger({ periodInflow: 12000, liquidCash: 0, bondCash: 0, dividends: 420 });
  const afterDrain = dc.compute();

  assert.equal(afterDrain.budget, preCommit.budget);
  assert.equal(afterDrain.actualInvest, preCommit.actualInvest);
  assert.equal(afterDrain.totalTargetAmt, preCommit.totalTargetAmt);
  assert.equal(afterDrain.totalOutlay, preCommit.totalOutlay);
  assert.deepEqual(
    afterDrain.rows.map((r) => [r.id, r.allocAmt, r.lotShares, r.rowOutlay]),
    preCommit.rows.map((r) => [r.id, r.allocAmt, r.lotShares, r.rowOutlay])
  );

  const undone = dc.uncommitExecution();
  assert.equal(undone.data.committed, false);
  assert.equal(undone.data.stage, "staged");
});

test("decisionEngine: 补建仓切换、偏离标签默认与改选、挂起止损反弹锁定", () => {
  const dc = MODS.decisionEngine.createStore("stop");

  const bf = dc.setBackfillMonth("2026-11", "2026-11-02");
  assert.equal(bf.backfillMonth, "2026-11");
  assert.equal(bf.decisionDate, "2026-10-31");
  assert.equal(bf.execDate, "2026-11-02");

  const restored = dc.clearBackfillMonth();
  assert.equal(restored.backfillMonth, null);
  assert.equal(restored.execDate, "2026-12-01");

  const afterSkip = dc.toggleRowIncluded("561580");
  const skippedRow = afterSkip.rows.find((r) => r.id === "561580");
  assert.equal(skippedRow.isDeviated, true);
  assert.equal(skippedRow.deviationTag, "cash_limit");

  const afterTag = dc.setRowDeviationTag("561580", "exec_delay");
  assert.equal(afterTag.rows.find((r) => r.id === "561580").deviationLabel, "执行顺延");

  const rebounded = dc.applyMarketSyncRebound(1.396);
  const stopRow = rebounded.riskAlerts.find((a) => a.lotId === "2026-10-家电");
  assert.equal(stopRow.closePrice, 1.396);
  assert.equal(stopRow.stickyRebounded, true);
  assert.equal(stopRow.overdueDays, 3);
});

test("trendEngine: 赛道增改删与波段阈值联动重算", () => {
  const tr = MODS.detailTrendEngine.createStore();
  const tracks0 = tr.getTracks();
  assert.ok(tracks0.some((t) => t.nameEx === "贵金属"));

  const added = tr.addTrack("单测新赛道");
  assert.equal(added.ok, true);
  assert.ok(tr.getTracks().some((t) => t.id === added.item.id && t.nameEx === "单测新赛道"));

  const renamed = tr.renameTrack(added.item.id, "单测新赛道B");
  assert.equal(renamed.ok, true);
  assert.ok(tr.getTracks().some((t) => t.id === added.item.id && t.nameEx === "单测新赛道B"));

  const deleted = tr.deleteTrack(added.item.id);
  assert.equal(deleted.ok, true);
  assert.ok(!tr.getTracks().some((t) => t.id === added.item.id));

  const d1 = tr.compute("516310");
  tr.setThreshold(0.12);
  const d2 = tr.compute("516310");
  assert.equal(tr.getThreshold(), 0.12);
  assert.ok(d2.waves.length >= d1.waves.length);
});

test("dividendEngine: 策略 C L3 唯一排序买单、扣池增预期分红、冷却与 L4 除名资金回流 C 池（单向阀一）", () => {
  const pf = MODS.portfolioStore.createStore();
  const dv = MODS.dividendEngine.createStore(pf);

  const s0 = dv.compute();
  assert.equal(s0.canBuyToday, true);
  assert.ok(s0.topOrder);
  const pickedCode = s0.topOrder.code;
  const cash0 = s0.cashPool;
  const expDiv0 = s0.expectedAnnualDiv;
  const initialAnnualOrder = s0.annualRows.map((r) => r.code);

  // 全盘持仓口径应识别策略 C 待除名预警（l4Alert）与历史实收分红
  const allSyms = pf.getHoldingsBySymbol("all");
  assert.equal(allSyms.find((x) => x.code === "600105.SH")?.l4Alert, true);
  assert.equal(pf.getSummary("dividend").totalDividends, 2200);
  assert.ok(pf.getSummary("dividend").expectedAnnualDiv > 0);

  // 主观改选：仅允许从今日达买点绿灯池替换，非绿灯拒绝，恢复后还原规则原推
  const otherGreen = s0.rows.find((r) => r.status === "green" && r.code !== pickedCode);
  assert.ok(otherGreen);
  const pickRes = dv.selectOrderCandidate(otherGreen.code);
  assert.equal(pickRes.ok, true);
  assert.equal(pickRes.data.topOrder.code, otherGreen.code);
  assert.equal(pickRes.data.topOrder.isManualOverride, true);
  assert.equal(pickRes.data.topOrder.rulePickCode, pickedCode);
  const badPick = dv.selectOrderCandidate("600201.SH");
  assert.equal(badPick.ok, false);
  const resetPick = dv.clearManualPick();
  assert.equal(resetPick.ok, true);
  assert.equal(resetPick.data.topOrder.code, pickedCode);
  assert.equal(resetPick.data.topOrder.isManualOverride, false);

  // 确认限价成交并入账，挂单信息原地保留（todayDecision.kind === "bought"），并验证「撤销」精确还原
  const rawCashBeforeBuy = pf.getSummary("dividend").liquidCash;
  const lotsBeforeBuy = pf.getHoldingsByLot("dividend").length;
  const buyRes = dv.executeTopOrder();
  assert.equal(buyRes.ok, true);
  const s1 = buyRes.data;
  assert.ok(s1.cashPool < cash0);
  assert.ok(s1.expectedAnnualDiv > expDiv0);
  assert.equal(s1.monthlyBuysUsed, 1);
  assert.equal(s1.todayDecision.kind, "bought");
  assert.equal(s1.topOrder.code, pickedCode);
  // 刚买入的标的进入冷却期
  const boughtRow = s1.rows.find((r) => r.code === pickedCode);
  assert.equal(boughtRow.status, "cooldown");

  // 撤销买入 → 现金、持仓数、月度笔数、冷却状态全部精确还原
  const undoBuy = dv.undoDividendBuy();
  assert.equal(undoBuy.ok, true);
  assert.equal(pf.getSummary("dividend").liquidCash, rawCashBeforeBuy);
  assert.equal(pf.getHoldingsByLot("dividend").length, lotsBeforeBuy);
  assert.equal(undoBuy.data.monthlyBuysUsed, 0);
  assert.equal(undoBuy.data.todayDecision, null);
  assert.equal(undoBuy.data.topOrder.code, pickedCode);

  // 未成交作废（原地保留标的信息）与「撤销」可逆闭环
  const afterVoid = dv.voidTopOrder();
  assert.equal(afterVoid.todayDecision.kind, "voided");
  assert.equal(afterVoid.topOrder.code, pickedCode);
  const afterRestoreVoid = dv.undoVoidOrder();
  assert.equal(afterRestoreVoid.ok, true);
  assert.equal(afterRestoreVoid.data.todayDecision, null);
  assert.equal(afterRestoreVoid.data.topOrder.code, pickedCode);

  // 重新确认买入继续验证 L4 除名
  assert.equal(dv.executeTopOrder().ok, true);

  // L4 年度除名清仓（600105.SH 北方路桥）→ 资金 100% 回流 C 待投池，且当日留痕支持撤销
  const rawCashBeforeDelist = pf.getSummary("dividend").liquidCash;
  const delistRes = dv.executeL4Delist("600105.SH");
  assert.equal(delistRes.ok, true);
  assert.ok(delistRes.netProceeds > 0);
  const s2 = delistRes.data;
  assert.equal(s2.l4AlertCount, 0);
  assert.equal(s2.completedDelistsToday.length, 1);
  assert.equal(s2.completedDelistsToday[0].code, "600105.SH");
  assert.equal(pf.getSummary("dividend").liquidCash, Number((rawCashBeforeDelist + delistRes.netProceeds).toFixed(2)));
  assert.ok(!pf.getHoldingsByLot("dividend").some((l) => l.code === "600105.SH"));

  // 当日撤销除名清仓 → 精确还原持仓股数、状态与待投池余额
  const undoRes = dv.undoL4Delist("600105.SH");
  assert.equal(undoRes.ok, true);
  assert.equal(undoRes.data.l4AlertCount, 1);
  assert.equal(undoRes.data.completedDelistsToday.length, 0);
  assert.equal(pf.getSummary("dividend").liquidCash, rawCashBeforeDelist);
  assert.ok(pf.getHoldingsByLot("dividend").some((l) => l.code === "600105.SH"));

  // 系统默认除名持仓（600105.SH）也支持「撤销除名」并可重新标回；无持仓除名股（600202.SH）绝不触发清仓预警
  const undoSysDelist = dv.undoManualDelist("600105.SH");
  assert.equal(undoSysDelist.ok, true);
  assert.equal(undoSysDelist.data.l4AlertCount, 0);
  const reflagSys = dv.markManualDelist("600105.SH");
  assert.equal(reflagSys.l4AlertCount, 1);

  const nonHeldDelist = dv.markManualDelist("600202.SH");
  assert.equal(nonHeldDelist.l4AlertCount, 1, "无持仓标的除名不应触发清仓预警计数");
  dv.undoManualDelist("600202.SH");

  // 重新确认清仓 + 在年度目标池手动标记除名并验证「撤销标记」可逆，且年度池行序始终固定不变
  assert.equal(dv.executeL4Delist("600105.SH").ok, true);
  const manual = dv.markManualDelist("600301.SH");
  assert.equal(manual.l4AlertCount, 1);
  assert.ok(manual.l4Lots.some((l) => l.code === "600301.SH" && l.l4Status === "alert"));
  assert.deepEqual(manual.annualRows.map((r) => r.code), initialAnnualOrder);
  const undoManual = dv.undoManualDelist("600301.SH");
  assert.equal(undoManual.ok, true);
  assert.equal(undoManual.data.l4AlertCount, 0);
  assert.ok(undoManual.data.l4Lots.some((l) => l.code === "600301.SH" && l.l4Status === "ok"));
  assert.deepEqual(undoManual.data.annualRows.map((r) => r.code), initialAnnualOrder);
});

test("dividendEngine: [P0-1] 停泊债计入待投池且活期不足时触发变现预警（不误杀买点）", () => {
  const pf = MODS.portfolioStore.createStore();
  const dv = MODS.dividendEngine.createStore(pf);

  // 将策略 C 大部分活期转入停泊债，仅保留 ¥3,200 活期
  pf.recordBondTransfer({ date: "2026-12-01", strategyId: "dividend", dir: "park", name: "低波债券 A", amount: 15000, fee: 0 });
  const snap = dv.compute();
  assert.equal(snap.liquidCash, 3200);
  assert.equal(snap.parkingCash, 15000);
  assert.equal(snap.cashPool, 18200);
  assert.equal(snap.canBuyToday, true, "停泊债计入待投池，不应误杀绿灯买点");
  assert.ok(snap.topOrder);
  assert.equal(snap.topOrder.needRedeemBond, true);
  assert.ok(snap.topOrder.cashShortfall > 10000);

  // 未变现前直接买入应拦截
  const blocked = dv.executeTopOrder();
  assert.equal(blocked.ok, false);

  // 变现停泊债后活期充足，可顺利成交
  pf.recordBondTransfer({ date: "2026-12-01", strategyId: "dividend", dir: "redeem", name: "低波债券 A", amount: 15000, fee: 0 });
  const afterRedeem = dv.compute();
  assert.equal(afterRedeem.topOrder.needRedeemBond, false);
  assert.equal(afterRedeem.topOrder.cashShortfall, 0);
  assert.equal(dv.executeTopOrder().ok, true);
});

test("portfolioStore + dividendEngine: [P0-2/P0-3] 成交台账红冲还原现金持仓与策略 C 状态 + 改股数实时重算手续费", () => {
  const pf = MODS.portfolioStore.createStore();
  const dv = MODS.dividendEngine.createStore(pf);

  const cash0 = pf.getSummary("dividend").liquidCash;
  const lots0 = pf.getHoldingsByLot("dividend", { showParking: false }).length;

  // [P0-3] 手动改为 1000 股 @ ¥5.00，手续费应按 ¥5,000 × 0.025% = ¥1.25 重算（非原 3400 股费用）
  const buyRes = dv.executeTopOrder({ fillPrice: 5.00, shares: 1000 });
  assert.equal(buyRes.ok, true);
  const tr = pf.getTrades("dividend").find((t) => t.id === buyRes.tradeId);
  assert.equal(tr.fee, 1.25);
  assert.equal(tr.netCashflow, -5001.25);
  assert.equal(pf.getSummary("dividend").liquidCash, Number((cash0 - 5001.25).toFixed(2)));
  assert.equal(pf.getHoldingsByLot("dividend", { showParking: false }).length, lots0 + 1);

  // [P0-2] 从资金台账红冲该笔买入：现金、持仓、策略 C 今日决策与月度笔数全部精确回滚
  assert.equal(pf.reverseEntry("trades", buyRes.tradeId), true);
  assert.equal(pf.getSummary("dividend").liquidCash, cash0);
  assert.equal(pf.getHoldingsByLot("dividend", { showParking: false }).length, lots0);
  const afterRevBuy = dv.compute();
  assert.equal(afterRevBuy.todayDecision, null);
  assert.equal(afterRevBuy.monthlyBuysUsed, 0);

  // [P0-2] 除名清仓后在资金台账红冲该笔卖出：支持自定义交割单实收手续费并精确回滚持仓与现金
  const delistCustomRes = dv.executeL4Delist("600105.SH", 6.80, 12.50);
  assert.equal(delistCustomRes.ok, true);
  assert.equal(delistCustomRes.fee, 12.50, "策略 C 除名清仓应严格采用手填交割单手续费");
  assert.equal(pf.getTrades("dividend").find((t) => t.id === delistCustomRes.tradeId).fee, 12.50);
  assert.equal(pf.reverseEntry("trades", delistCustomRes.tradeId), true);
  assert.equal(pf.getSummary("dividend").liquidCash, cash0);
  const restoredLot = pf.getHoldingsByLot("dividend", { showParking: false }).find((l) => l.code === "600105.SH");
  assert.ok(restoredLot && restoredLot.shares === 1200);
  assert.equal(dv.compute().completedDelistsToday.length, 0);
});

test("dividendEngine: [P0-4 & P1] 总盘 >= 20万严格上限截断 + 日终更新推进日期与冷却清场", () => {
  const pf = MODS.portfolioStore.createStore();
  const dv = MODS.dividendEngine.createStore(pf);

  // 给策略 C 注入资金使总盘突破 20 万（约 25 万：单标 20% = 5 万，单笔标准预算约 2.5 万）
  pf.addTransfer({ type: "deposit", strategyId: "dividend", amount: 160000, note: "模拟总盘跨过20万" });
  const bigSnap = dv.compute();
  assert.ok(bigSnap.totalCap >= 200000);

  // 对当前绿灯推荐股「通信运营 B」(600302.SH) 预置 3.8 万底仓（距 20% 上限剩约 1.2 万 < 标准预算 2.5 万）
  const targetCode = bigSnap.topOrder.code;
  const targetPrice = bigSnap.topOrder.limitPrice;
  const preShares = Math.floor(38000 / targetPrice / 100) * 100;
  pf.recordDividendBuy({ date: "2026-11-01", code: targetCode, name: bigSnap.topOrder.name, track: bigSnap.topOrder.track, price: targetPrice, shares: preShares, fee: 5, dps: bigSnap.topOrder.dps });
  // 赛道增厚后改选该股，验证单标 20% 剩余空间截断生效
  assert.equal(dv.selectOrderCandidate(targetCode).ok, true);
  const truncSnap = dv.compute();
  assert.equal(truncSnap.topOrder.code, targetCode);
  assert.equal(truncSnap.topOrder.wasCapTruncated, true, "剩余上限空间小于标准预算时必须触发上限截断");
  assert.ok(truncSnap.topOrder.estAmt <= truncSnap.totalCap * 0.20 - preShares * targetPrice + 1);
  dv.clearManualPick();

  // 再加仓使其距 20% 上限不足起买线 ¥10,000 → 应被标记为 capped（达上限）
  pf.recordDividendBuy({ date: "2026-11-15", code: targetCode, name: bigSnap.topOrder.name, track: bigSnap.topOrder.track, price: targetPrice, shares: 1000, fee: 2, dps: bigSnap.topOrder.dps });
  const cappedRow = dv.compute().rows.find((r) => r.code === targetCode);
  assert.equal(cappedRow.status, "capped");

  // [P1] 执行买单 + 除名清仓后触发日终更新 → 推进至 12-02、清场昨日留痕、冷却天数 -1
  assert.equal(dv.executeTopOrder().ok, true);
  assert.equal(dv.executeL4Delist("600105.SH").ok, true);
  const synced = dv.applyDailySync("2026-12-02");
  assert.equal(synced.currentDate, "2026-12-02");
  assert.equal(synced.todayDecision, null);
  assert.equal(synced.completedDelistsToday.length, 0);
  const cdRow = synced.rows.find((r) => r.code === "600301.SH");
  assert.match(cdRow.statusLabel, /冷却 17d/);
});

test("breakoutEngine: 策略 B v1.0 宏观门控、统一×1.02限价、评级调R、向下取整百股、自定义标签进影子与机械执行可逆闭环", () => {
  const brk = MODS.breakoutEngine.createStore();
  const s0 = brk.compute();
  assert.equal(s0.macro.id, "channel");
  assert.equal(s0.signals.length, 3, "通道阶段应为平台(2)+中继(1)=3只，反转静默");
  assert.ok(!s0.signals.some((x) => x.sub === "reversal"));

  // 切换至冰点：平台(2)+反转(2)=4只，中继突破必须静默，且全策略默认统一 ×1.02 限价（无平台冰点特例）
  const freeze = brk.setMacroStage("freezing");
  assert.equal(freeze.signals.length, 4);
  assert.ok(!freeze.signals.some((x) => x.sub === "relay"), "v1.0 冰点阶段中继必须静默");
  assert.ok(freeze.signals.every((x) => x.isIceOpen === false && x.limitMult === 1.02), "全策略冰点默认应统一使用 ×1.02 限价");
  assert.equal(brk.setMacroStage("downtrend").signals.length, 2, "阴跌仅反转开火");
  assert.equal(brk.setMacroStage("ebbing").signals.length, 0);
  brk.setMacroStage("channel");

  // 向下取整百股（严格 <= 设定风险）+ 统一 ×1.02 限价 + 评级调 R（B级=0.7R=1400）+ 250 根真实案例 K 线（默认 180 根可缩放到 250）
  const gRes = brk.setSignalGrade("603101.SH", "B");
  assert.equal(gRes.ok, true);
  const sigA = gRes.data.signals.find((x) => x.code === "603101.SH");
  assert.equal(sigA.bars.length, 250, "每只信号应包含 250 根真实 K 线供 90/180/250 缩放");
  assert.equal(sigA.inShadowLedger, true, "全量机器信号默认自动计入影子账本");
  assert.equal(sigA.riskYuan, 1400);
  assert.equal(sigA.sizing.limitPrice, Number((18.60 * 1.02).toFixed(2)));
  assert.equal(sigA.sizing.shares, 1100, "FLOOR(1400 / 1.23 / 100)*100 = 1100 股");
  assert.ok(sigA.sizing.actualRisk <= sigA.riskYuan, "向下取整百股必须严格保证实际风险 <= 设定风险");

  // 验证全局基准 1R 变更（系统设置单事实源入口）联动未决策信号的评级金额，并恢复至 2000
  const baseRes = brk.setBaseRisk1R(1500);
  assert.equal(baseRes.ok, true);
  assert.equal(baseRes.data.baseRisk1R, 1500);
  assert.equal(baseRes.data.signals.find((x) => x.code === "603101.SH").riskYuan, 1100, "1500×0.7 四舍五入百元 = 1100");
  brk.setBaseRisk1R(2000);
  assert.equal(brk.compute().signals.find((x) => x.code === "603101.SH").riskYuan, 1400);

  // 参考把关清单支持自定义标签 + 放弃记入 skippedCount（全量默认入影子账本）并可撤销
  const tagRes = brk.addCustomTag("高位放量滞涨", "warn");
  assert.equal(tagRes.ok, true);
  brk.toggleVisualTag("300902.SZ", tagRes.tag.id);
  const skipR = brk.skipSignal("300902.SZ");
  assert.equal(skipR.ok, true);
  assert.equal(skipR.data.skippedCount, 1);
  assert.equal(skipR.data.shadowTotalCount, 3, "影子账本默认跟踪全量 3 只机器信号");
  assert.equal(brk.undoSignalDecision("300902.SZ").data.skippedCount, 0);

  // 验证资金不足时的一键等比降 R（严格守住 0.5R 底线 + 同步持仓管理待开仓票股数）与 0.5R 破底线提醒
  brk.setSignalGrade("603101.SH", "A");
  const ad1 = brk.adoptSignal("603101.SH");
  const ad2 = brk.adoptSignal("603612.SH");
  const ad3 = brk.adoptSignal("300902.SZ");
  assert.equal(ad1.ok && ad2.ok && ad3.ok, true);
  const shortSnap = brk.compute();
  assert.ok(shortSnap.cashShortfall > 0, "默认 ¥72,000 现金下 3 只 A 级拟开 ¥90,150 应触发资金缺口");
  assert.equal(shortSnap.floorShortfall, 0, "3 只 0.5R 底线合计 ¥45,075 <= ¥72,000，可在底线内全保全");

  const scOk = brk.scaleAdoptedToCash();
  assert.equal(scOk.ok, true);
  assert.equal(scOk.status, "scaled");
  assert.equal(scOk.floorBreached, false);
  assert.equal(scOk.data.cashShortfall, 0, "等比降 R 后拟开总占用应 <= 可用资金");
  for (const s of scOk.data.signals) {
    assert.ok(s.riskYuan >= scOk.data.minRiskYuan, "任何单票缩配后不得低于 0.5R 最小底线");
    const tk = scOk.data.tickets.find((t) => t.id === s.decision.ticketId);
    assert.equal(tk.shares, s.sizing.shares, "等比降 R 必须实时同步持仓管理开仓票股数");
  }

  // 极端现金紧张：¥36,000 < 3 只 0.5R 底线合计 ¥45,075 → 压至 0.5R 底线、不静默删票、提示需弃 >=1 只
  brk.setCashPool(36000);
  const scFloor = brk.scaleAdoptedToCash();
  assert.equal(scFloor.ok, true);
  assert.equal(scFloor.status, "floor_clamped");
  assert.equal(scFloor.floorBreached, true);
  assert.ok(scFloor.needDropCount >= 1);
  assert.equal(scFloor.data.adoptedCount, 3, "不得在用户不知情时静默删除拟开标的");
  for (const s of scFloor.data.signals) {
    assert.equal(s.riskYuan, scFloor.data.minRiskYuan, "应全员压至 0.5R 最小底线");
  }
  brk.undoSignalDecision("603612.SH");
  assert.equal(brk.compute().floorShortfall, 0, "放弃 1 只较弱标的后再核算 0.5R 缺口清零");

  // 还原现金池与信号，继续主闭环单测
  brk.undoSignalDecision("603101.SH");
  brk.undoSignalDecision("300902.SZ");
  brk.setCashPool(72000);
  brk.setSignalGrade("603101.SH", "B");

  // 采纳多只信号并在持仓管理确认成交与撤销
  const adoptA = brk.adoptSignal("603101.SH");
  const adoptB = brk.adoptSignal("300902.SZ");
  assert.equal(adoptA.ok, true);
  assert.equal(adoptB.ok, true);
  assert.equal(adoptB.data.adoptedCount, 2);
  assert.ok(adoptB.data.tickets.some((t) => t.id === adoptA.ticketId && t.kind === "open_buy" && t.refPrice === sigA.sizing.limitPrice));

  // 切冰点采纳 2 只反转且合计 > 2R → 触发非阻塞软提示（不拦截下单）
  brk.setMacroStage("freezing");
  brk.setSignalRisk("002804.SZ", 2500);
  brk.setSignalRisk("688403.SH", 2500);
  assert.equal(brk.adoptSignal("002804.SZ").ok, true);
  const rev2 = brk.adoptSignal("688403.SH");
  assert.equal(rev2.ok, true);
  assert.ok(rev2.data.softWarnings.some((w) => w.includes("超 2R")), "反转同日超 2R 应亮温和软提示但不拦截");
  brk.undoSignalDecision("002804.SZ");
  brk.undoSignalDecision("688403.SH");
  brk.setMacroStage("channel");

  const cashBefore = brk.compute().cashPool;
  const holdBefore = brk.compute().holdings.length;
  const execOpen = brk.executeTicket(adoptA.ticketId, { fillPrice: 18.80, shares: 1000 });
  assert.equal(execOpen.ok, true);
  assert.equal(execOpen.data.holdings.length, holdBefore + 1);
  assert.ok(execOpen.data.cashPool < cashBefore);
  const syncedSigA = execOpen.data.signals.find((x) => x.code === "603101.SH");
  assert.equal(syncedSigA.ticketStatus, "executed", "持仓管理确认开仓后应反向同步已开仓状态至开仓审图");
  assert.equal(syncedSigA.ticketSnapshot.fillPrice, 18.80);

  assert.equal(brk.undoSignalDecision("603101.SH").ok, false);
  assert.equal(brk.undoTicket(adoptA.ticketId).ok, true);
  assert.equal(brk.compute().cashPool, cashBefore);
  assert.equal(brk.compute().holdings.length, holdBefore);
  assert.equal(brk.undoSignalDecision("603101.SH").ok, true);

  // 验证止损平仓票与四闸释放加仓票可逆闭环（使用真实脱敏持仓数据 + 实盈 ≤ 浮盈不变量 + 分批拆解守恒）
  const snapInit = brk.compute();
  const hStopInit = snapInit.holdings.find((h) => h.id === "B-603205");
  const hAddInit = snapInit.holdings.find((h) => h.id === "B-300811");
  const hAbnInit = snapInit.holdings.find((h) => h.id === "B-601822");
  assert.equal(hStopInit.bars.length, 250, "真实在途持仓应包含完整 250 根真实 K 线与移动止损曲线");
  assert.equal(hAbnInit.avgCostSeries.length, 250, "持仓应生成逐日动态滚动成本序列供图内实盈带绘制");
  assert.equal(hAbnInit.sharesSeries.length, 250, "持仓应生成逐日持仓股数阶梯序列供副图仓位曲线绘制");
  for (const h of snapInit.holdings) {
    assert.ok(h.lockedProfitYuan <= h.pnlAmt + 0.01, `${h.name} 已锁实盈不得高于当前浮盈`);
  }
  assert.equal(hStopInit.stopTriggered, true, "电力电子 E 收盘跌破条件单 16.48 应标为 stopTriggered");
  assert.equal(hStopInit.freeRiskYuan, 0, "已触发止损平仓标的不得再释放加仓风险额度");
  assert.equal(snapInit.tickets.find((t) => t.id === "TK-101").refPrice, hStopInit.curStop, "止损平仓默认卖出价应对齐条件单触发价");
  assert.ok(Math.abs((hAddInit.lotLockedGrossYuan - hAddInit.occupiedRiskYuan) - hAddInit.lockedProfitYuan) <= 15, "自动化装备 F 底仓锁盈 − 加仓在险应等于净保底实盈");
  assert.ok(snapInit.totalLockedProfitYuan > 0, "组合应汇总各在途持仓已锁定的正实盈总额");
  assert.ok(s0.pendingStopExitCount === 1 && s0.pendingHoldOpsCount === 3, "初始工作台待办计数器应对齐 1 笔止损平仓 + 3 项持仓待办");
  assert.ok(snapInit.pendingStopExitCount === 1 && snapInit.pendingHoldOpsCount === 4, "采纳 1 只开仓票后持仓待办应同步增至 4 项");
  assert.ok(hAddInit.lockedProfitYuan > 0 && hAddInit.freeRiskYuan > 0, "自动化装备 F 应锁定实盈并释放加仓风险额度");
  assert.ok(hAbnInit.addPoints.length >= 1, "海洋工程 G 应包含真实实盈加仓点位");

  const stopExec = brk.executeTicket("TK-101", { fillPrice: hStopInit.curPrice });
  assert.equal(stopExec.ok, true);
  assert.ok(!stopExec.data.holdings.some((h) => h.id === "B-603205"));
  assert.ok(stopExec.data.boardHoldings.some((h) => h.id === "B-603205" && h.shares === 0), "当日清仓标的应留在 boardHoldings 原位支持撤销");
  assert.equal(brk.undoTicket("TK-101").ok, true);
  assert.ok(brk.compute().holdings.some((h) => h.id === "B-603205" && h.shares === hStopInit.shares));

  const addExec = brk.executeTicket("TK-102", { fillPrice: hAddInit.curPrice, shares: 400 });
  assert.equal(addExec.ok, true);
  assert.equal(addExec.data.holdings.find((h) => h.id === "B-300811").shares, hAddInit.shares + 400);
  assert.equal(brk.undoTicket("TK-102").ok, true);
  assert.equal(brk.compute().holdings.find((h) => h.id === "B-300811").shares, hAddInit.shares);

  // 验证持仓端「该加仓暂不加仓」主观原因沉淀（区分主观 K 线干预 vs 客观超限价）并支持撤销清空
  const skipAddRes = brk.skipTicket("TK-102", { reasonTag: "heavy_drop" });
  assert.equal(skipAddRes.ok, true);
  assert.equal(skipAddRes.data.subjectiveSkipAddCount, 1);
  const skippedAddTk = skipAddRes.data.tickets.find((t) => t.id === "TK-102");
  assert.equal(skippedAddTk.skipCategory, "subjective");
  assert.equal(skippedAddTk.skipReasonLabel, "放量巨阴洗盘");
  assert.equal(skippedAddTk.inShadowLedger, true);
  const undoSkipAdd = brk.undoTicket("TK-102");
  assert.equal(undoSkipAdd.ok, true);
  assert.equal(undoSkipAdd.data.subjectiveSkipAddCount, 0);
  assert.equal(undoSkipAdd.data.tickets.find((t) => t.id === "TK-102").skipCategory, null);

  // 验证 3 类主观情形（开仓把关 / 提前减仓 / 暂不加仓）均支持配置化增删（供系统设置统一维护，非后台写死）
  const addSkipCust = brk.addAddSkipReason("盘中脉冲诱多", "subjective", "日内冲高回落次日暂不加");
  assert.equal(addSkipCust.ok, true);
  assert.ok(addSkipCust.data.addSkipReasons.some((r) => r.id === addSkipCust.reasonObj.id));
  assert.equal(brk.removeAddSkipReason(addSkipCust.reasonObj.id).ok, true);
  const addTrimCust = brk.addTrimReason("板块集体退潮", "主线龙头见顶先减半");
  assert.equal(addTrimCust.ok, true);
  assert.ok(addTrimCust.data.trimReasons.some((r) => r.id === addTrimCust.reasonObj.id));
  assert.equal(brk.removeTrimReason(addTrimCust.reasonObj.id).ok, true);
  assert.equal(brk.removeVisualTag(tagRes.tag.id).ok, true);

  // 验证统一参数更新（含异常 K 线角标提醒总开关）+ 三处主观备注写入
  const pRes = brk.updateBreakoutParams({ baseRisk1R: 1500, limitMultPct: 2.5, abnormalRadarEnabled: false });
  assert.equal(pRes.ok, true);
  assert.equal(pRes.data.baseRisk1R, 1500);
  assert.equal(pRes.data.abnormalRadarEnabled, false);
  assert.equal(pRes.data.holdings.find((h) => h.id === "B-601822").abnormalCandles.length, 0, "关闭异常 K 线角标总开关后不应输出角标提醒");
  // 验证宏观阶段放行矩阵可动态配置并实时生效，且开仓把关支持客观限制(③层)归类
  const origMf = brk.getBreakoutParams().macroFires;
  brk.updateBreakoutParams({ macroFires: Object.assign({}, origMf, { downtrend: [] }) });
  assert.equal(brk.setMacroStage("downtrend").signals.length, 0, "宏观门控配置关闭阴跌反转后，阴跌阶段应全静默");
  brk.updateBreakoutParams({ baseRisk1R: 2000, limitMultPct: 2.0, abnormalRadarEnabled: true, macroFires: origMf });
  brk.setMacroStage("channel");
  const objTag = brk.addCustomTag("单日超额弃选", "objective", "资金吃紧被动弃选");
  assert.equal(objTag.ok, true);
  assert.equal(objTag.tag.category, "objective");
  brk.removeVisualTag(objTag.tag.id);
  brk.setSignalNote("300902.SZ", "板块高潮分歧再观察");
  assert.equal(brk.compute().signals.find((s) => s.code === "300902.SZ").note, "板块高潮分歧再观察");
  const skNoteRes = brk.skipTicket("TK-102", { reasonTag: "big_yang_accel", note: "乖离率偏大先观望" });
  assert.equal(skNoteRes.data.tickets.find((t) => t.id === "TK-102").skipNote, "乖离率偏大先观望");
  brk.undoTicket("TK-102");

  // 验证改条件单核对/撤销 + 真实异常 K 线雷达 + 持仓四闸体检 + 两步式主观提前减仓（浮窗建计划 -> 主屏填实价回写 -> 撤销/撤计划）
  const hSnap = brk.compute();
  assert.equal(hSnap.pendingStopUpdatesCount, 2, "自动化装备 F 与海洋工程 G 均有条件单止损价抬升待核对");
  assert.equal(hSnap.holdings.find((h) => h.id === "B-300811").fourGates.allPass, true, "自动化装备 F 应四闸全过");
  assert.ok(hSnap.holdings.find((h) => h.id === "B-601822").abnormalCandles.some((a) => a.kind === "long_upper_shadow"), "海洋工程 G 应检出真实放量长上影");
  assert.ok(hSnap.holdings.find((h) => h.id === "B-603205").abnormalCandles.some((a) => a.kind === "heavy_drop"), "电力电子 E 应检出真实放量巨阴");

  assert.equal(brk.confirmStopOrderUpdate("B-300811").data.pendingStopUpdatesCount, 1);
  assert.equal(brk.undoStopOrderUpdate("B-300811").data.pendingStopUpdatesCount, 2);

  const cashBeforeTrim = brk.compute().cashPool;
  const planRes = brk.planManualTrim("B-601822", { ratio: 0.5, reasonTag: "long_upper_shadow" });
  assert.equal(planRes.ok, true);
  const expectedSellSh = Math.floor((hAbnInit.shares * 0.5) / 100) * 100;
  const plannedTk = planRes.data.tickets.find((t) => t.id === planRes.ticketId);
  assert.equal(plannedTk.kind, "manual_trim");
  assert.equal(plannedTk.shares, expectedSellSh);
  assert.equal(plannedTk.inShadowLedger, true, "主观提前减仓计划必须标记记入影子对照");
  assert.ok(planRes.data.boardHoldings.find((h) => h.id === "B-601822").pendingManualTrim);

  const execTrim = brk.executeTicket(planRes.ticketId, { fillPrice: hAbnInit.curPrice, shares: expectedSellSh });
  assert.equal(execTrim.ok, true);
  assert.equal(execTrim.data.holdings.find((h) => h.id === "B-601822").shares, hAbnInit.shares - expectedSellSh);
  assert.ok(execTrim.data.cashPool > cashBeforeTrim);
  assert.equal(brk.undoTicket(planRes.ticketId).ok, true);
  assert.equal(brk.compute().holdings.find((h) => h.id === "B-601822").shares, hAbnInit.shares);
  assert.equal(brk.compute().cashPool, cashBeforeTrim);
  assert.equal(brk.cancelManualTrim(planRes.ticketId).ok, true);
  assert.ok(!brk.compute().tickets.some((t) => t.id === planRes.ticketId));

  // v1.1 单票最大加仓次数封顶不变量（三策略统一 MAX_ADD_COUNT = 3）
  assert.equal(snapInit.maxAddCount, 3, "策略 B 应统一暴露单票最大加仓次数上限 3");
  const gUnder = MODS.breakoutEngine.evalAddGates({
    stopTriggered: false, curPrice: 25.0, curStop: 22.0, firstEntryPrice: 20.0,
    initStop: 18.0, up20: 27.0, freeRiskYuan: 2000, addCount: 2, maxAddCount: 3
  });
  assert.equal(gUnder.underAddCap, true);
  assert.equal(gUnder.allPass, true);
  assert.ok(gUnder.releasedShares >= 100);
  const gCapped = MODS.breakoutEngine.evalAddGates({
    stopTriggered: false, curPrice: 25.0, curStop: 22.0, firstEntryPrice: 20.0,
    initStop: 18.0, up20: 27.0, freeRiskYuan: 2000, addCount: 3, maxAddCount: 3
  });
  assert.equal(gCapped.underAddCap, false, "已加满 3 次后必须触发次数封顶闸");
  assert.equal(gCapped.allPass, false);
  assert.equal(gCapped.releasedShares, 0);

  // 单一事实源桥接：portfolioStore.syncBreakoutSnapshot 实时投影策略 B 持仓、现金池与已触止损预警
  const pf = MODS.portfolioStore.createStore();
  pf.syncBreakoutSnapshot(brk.compute());
  const sumB = pf.getSummary("breakout");
  assert.equal(sumB.lotCount, 3, "策略 B 持仓应同步投影 3 只脱敏突破个股");
  assert.ok(sumB.totalLockedProfitYuan > 0 && sumB.totalLockedProfitR > 0);
  const lotsB = pf.getHoldingsByLot("breakout");
  assert.ok(lotsB.some((l) => l.lotId === "B-603205" && l.stopTriggered && l.breachedRisk), "电力电子 E 触止损应同步点亮跨策略预警");
  assert.ok(lotsB.some((l) => l.lotId === "B-300811" && l.canAddNow && l.addCount === 2), "自动化装备 F 应显示 2/3 次可加仓态");
  assert.ok(pf.getHoldingsBySymbol("all").some((x) => x.isBreakoutOnly && x.assetType === "突破个股"));

  // 方案 A 三账本进攻盘占比校验 + 策略 B 成交台账自动沉淀（含手填交割单实收手续费）与红冲闭环
  const ovAfterSync = pf.getFundingOverview();
  assert.equal(ovAfterSync.bCapTriggered, false, "接入策略 B 持仓后 B 占进攻盘应健康低于 30% 上限");
  assert.ok(pf.getTrades("breakout").length >= 3, "资金台账应预置策略 B 历史成交记录");
  const execForLedger = brk.executeTicket("TK-102", { fillPrice: 25.40, shares: 400, fee: 8.88 });
  assert.equal(execForLedger.ok, true);
  assert.ok(execForLedger.tradeMeta && execForLedger.tradeMeta.type === "buy");
  assert.equal(execForLedger.tradeMeta.fee, 8.88, "策略 B 确认成交应严格采用手填交割单实收手续费");
  const trId = pf.recordBreakoutTrade(execForLedger.tradeMeta);
  brk.setTicketTradeId("TK-102", trId);
  pf.syncBreakoutSnapshot(execForLedger.data);
  assert.ok(pf.getTrades("breakout").some((t) => t.id === trId && t.ticketId === "TK-102" && t.fee === 8.88));
  const undoForLedger = brk.undoTicket("TK-102");
  assert.equal(undoForLedger.reversedTradeId, trId);
  assert.equal(pf.reverseBreakoutTrade(trId), true);
  assert.ok(pf.getTrades("breakout").some((t) => t.reversalOf === trId));
});

test("strategyEvalHub.math: 份额法 TWR 净值几何年化与口袋 XIRR 双轨不变量（含高低位追投背离与短周期防失真）", () => {
  const { calcTwrAnnualized, calcXirr, simulateUnitizedBook } = MODS.strategyEvalHub.math;

  // 1. 无中途现金流时，XIRR 与 TWR 几何年化严格一致（误差 < 0.01%）
  const twr2y = calcTwrAnnualized(1.0, 1.21, "2024-01-01", "2026-01-01");
  assert.equal(twr2y.isAnnualized, true);
  const xirr2y = calcXirr([
    { date: "2024-01-01", amount: -100000 },
    { date: "2026-01-01", amount: 121000 }
  ]);
  assert.ok(Math.abs(xirr2y - twr2y.annPct) < 0.01, `无中途现金流时 XIRR (${xirr2y}) 应严格等于 TWR 年化 (${twr2y.annPct})`);

  // 2. 短周期防失真：TWR < 310 天不强行年化；XIRR < 90 天返回 null
  const shortTwr = calcTwrAnnualized(1.0, 1.05, "2026-01-01", "2026-06-01");
  assert.equal(shortTwr.isAnnualized, false);
  assert.ok(Math.abs(shortTwr.annPct - 5.0) < 0.001);
  assert.equal(calcXirr([{ date: "2026-01-01", amount: -100000 }, { date: "2026-03-01", amount: 105000 }]), null);

  // 3. 高位重仓追投导致「份额净值仍盈利但口袋实际亏钱（TWR > 0 且 XIRR < 0）」的经典背离校验
  const peakNav = [
    { date: "2024-01-01", nav: 1.00 },
    { date: "2025-01-01", nav: 1.50 },
    { date: "2026-01-01", nav: 1.35 }
  ];
  const badTiming = simulateUnitizedBook(peakNav, 100000, [{ date: "2025-01-01", amount: 1000000 }]);
  assert.ok(badTiming.twr.annPct > 15, "份额净值两年 +35%，TWR 年化应显著为正");
  assert.ok(badTiming.endEquity < badTiming.netExternal, "高位追投 100 万后回撤 -10%，真实口袋应为净亏损");
  assert.ok(badTiming.xirrPct < 0, `高位追投场景口袋 XIRR (${badTiming.xirrPct}) 必须为负`);

  // 4. 低位抄底加仓则「口袋 XIRR > TWR 净值年化」
  const troughNav = [
    { date: "2024-01-01", nav: 1.00 },
    { date: "2025-01-01", nav: 0.80 },
    { date: "2026-01-01", nav: 1.20 }
  ];
  const goodTiming = simulateUnitizedBook(troughNav, 100000, [{ date: "2025-01-01", amount: 300000 }]);
  assert.ok(goodTiming.xirrPct > goodTiming.twr.annPct + 10, "低位大额加仓应显著推高口袋 XIRR 超过 TWR 年化");
});

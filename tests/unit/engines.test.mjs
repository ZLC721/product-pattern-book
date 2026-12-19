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
  "patterns/detail/real-etf-data.js",
  "patterns/detail/trend-engine.js"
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

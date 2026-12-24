/* 策略 C · 永续红利（股息漏斗与买点监控）演示数据引擎（零 DOM 依赖）
 * 暴露：window.PPBModules.dividendEngine
 * 架构边界说明：
 * - 公开仓库仅保留通用框架结构与脱敏占位数值，不包含任何实盘参数阈值、真实财务公式或实盘股票名单；
 * - 与 portfolioStore 单一事实源联动：实时读取策略 C 待投池余额、在途持仓成本与参数设置，
 *   计算 L1→L2→L3→L4 漏斗状态、唯一零主观排序买单（最低占比赛道 → 最大超额股息率）、冷却与上限约束。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  /* 4 大非周期特许收租赛道（脱敏抽象分类） */
  const TRACKS = [
    { id: "infra", name: "基建交运", isBank: false },
    { id: "bank", name: "国有金融", isBank: true },
    { id: "energy", name: "公共能源", isBank: false },
    { id: "telecom", name: "通信网络", isBank: false }
  ];

  /* 脱敏演示候选池（10 只通过 L1+L2 年度体检的虚拟收租标的；价格为未复权演示价） */
  const DEMO_CANDIDATES = [
    {
      code: "600202.SH", name: "核电运营 B", track: "公共能源", isBank: false,
      price: 8.60, dps: 0.44, histPctile: 78, qtrProfitYoY: 8.4,
      l2: { divYears: 5, dpsDropPct: 4, payoutPct: 45, roe5y: 11.2, cashRatio: 1.18, bankRiskOk: true },
      franchiseNote: "核电机组核准运营期 35+ 年", l4Flag: false
    },
    {
      code: "600302.SH", name: "通信运营 B", track: "通信网络", isBank: false,
      price: 5.20, dps: 0.25, histPctile: 72, qtrProfitYoY: 6.2,
      l2: { divYears: 5, dpsDropPct: 0, payoutPct: 68, roe5y: 8.4, cashRatio: 1.42, bankRiskOk: true },
      franchiseNote: "全国基础通信牌照 · 现金流稳健", l4Flag: false
    },
    {
      code: "601002.SH", name: "大型银行 B", track: "国有金融", isBank: true,
      price: 4.85, dps: 0.27, histPctile: 68, qtrProfitYoY: 1.8,
      l2: { divYears: 5, dpsDropPct: 2, payoutPct: 30, roe5y: 9.8, cashRatio: null, bankRiskOk: true },
      franchiseNote: "不良率 1.32% · 拨备覆盖 205%", l4Flag: false
    },
    {
      code: "600102.SH", name: "华南港口", track: "基建交运", isBank: false,
      price: 5.40, dps: 0.28, histPctile: 81, qtrProfitYoY: -22.5,
      l2: { divYears: 5, dpsDropPct: 8, payoutPct: 52, roe5y: 9.1, cashRatio: 1.05, bankRiskOk: true },
      franchiseNote: "深水泊位物理独占 · 注意最新季报净利同比下滑，建议人工复核", l4Flag: false
    },
    {
      code: "600101.SH", name: "东南高速", track: "基建交运", isBank: false,
      price: 9.85, dps: 0.56, histPctile: 64, qtrProfitYoY: 4.5,
      l2: { divYears: 5, dpsDropPct: 5, payoutPct: 62, roe5y: 12.1, cashRatio: 1.15, bankRiskOk: true },
      franchiseNote: "核心干线剩余收费期 14 年", l4Flag: false
    },
    {
      code: "601001.SH", name: "大型银行 A", track: "国有金融", isBank: true,
      price: 6.55, dps: 0.36, histPctile: 61, qtrProfitYoY: 2.1,
      l2: { divYears: 5, dpsDropPct: 0, payoutPct: 30, roe5y: 10.4, cashRatio: null, bankRiskOk: true },
      franchiseNote: "不良率 1.28% · 拨备覆盖 218%", l4Flag: false
    },
    {
      code: "600201.SH", name: "清洁水电 A", track: "公共能源", isBank: false,
      price: 25.80, dps: 1.15, histPctile: 52, qtrProfitYoY: 9.6,
      l2: { divYears: 5, dpsDropPct: 3, payoutPct: 70, roe5y: 14.8, cashRatio: 1.38, bankRiskOk: true },
      franchiseNote: "流域梯级水电 · 折旧期后现金奶牛", l4Flag: false
    },
    {
      code: "600301.SH", name: "通信运营 A", track: "通信网络", isBank: false,
      price: 6.68, dps: 0.33, histPctile: 55, qtrProfitYoY: 5.4,
      l2: { divYears: 5, dpsDropPct: 0, payoutPct: 71, roe5y: 9.6, cashRatio: 1.46, bankRiskOk: true },
      franchiseNote: "基础算网牌照 · 派息持续抬升", l4Flag: false
    },
    {
      code: "600105.SH", name: "北方路桥", track: "基建交运", isBank: false,
      price: 6.80, dps: 0.18, histPctile: 44, qtrProfitYoY: -38.0,
      l2: { divYears: 5, dpsDropPct: 48, payoutPct: 31, roe5y: 5.2, cashRatio: 0.72, bankRiskOk: true },
      franchiseNote: "主力路产剩余收费期 2.5 年 · 连续 2 年 DPS 降幅破红线", l4Flag: true
    }
  ];

  function createStore(portfolioStore) {
    let currentDate = "2026-12-01";
    let rf10yPct = 1.95; // 演示基准：10Y 国债收益率（%）
    let monthlyBuysUsed = 0;
    let todayDecision = null; // null | { kind: "bought" | "voided", order, ... }
    let manualPickCode = null; // 允许在达买点绿灯池内主观改选标的，留痕归因
    let cooldownMap = { "600301.SH": { daysLeft: 18, lastYieldPct: 4.94 } };
    const initialHeldCodes = new Set(
      portfolioStore ? portfolioStore.getHoldingsByLot("dividend", { showParking: false }).map((l) => l.code) : []
    );
    /* 年度目标池固定顺序：初始持仓在前（固定次序）、非持仓候选在后，操作除名/清仓绝不重排 */
    const annualOrderMap = new Map();
    DEMO_CANDIDATES.slice()
      .sort((a, b) => {
        const ah = initialHeldCodes.has(a.code) ? 0 : 1;
        const bh = initialHeldCodes.has(b.code) ? 0 : 1;
        return ah - bh;
      })
      .forEach((c, idx) => annualOrderMap.set(c.code, idx));
    let manualFranchiseChecked = {
      "600101.SH": true,
      "601001.SH": true,
      "600201.SH": true,
      "600301.SH": false,
      "600105.SH": false
    };
    let manualDelistedCodes = new Set();
    let exemptedDelistCodes = new Set();
    let manualDelistPrevNotes = {};
    let completedDelistsToday = [];
    let lastExecLog = null;

    function getParams() {
      if (portfolioStore && portfolioStore.getDividendParams) {
        return portfolioStore.getDividendParams();
      }
      return {
        l1TopPct: 20, l2DivYears: 5, l2MaxDpsDropPct: 30, l2RoeMinPct: 6,
        l2PayoutBankPct: 25, l2PayoutNonFinPct: 35,
        l3BankFloorPct: 4.2, l3NonFinFloorPct: 3.8, l3BankSpreadPct: 2.0, l3NonFinSpreadPct: 1.5,
        l3PctileMin: 60, l3MaxStocks: 10, l3MaxPerTrack: 3, l3TrackCapPct: 35, l3StockCapPct: 20,
        l3CooldownDays: 30, l3MonthlyCap: 2, l3MinCashYuan: 10000, l4ConsecYears: 2, l4DpsDropPct: 40
      };
    }

    function reconcileWithLedger() {
      if (!portfolioStore || !portfolioStore.getTrades) return;
      const trades = portfolioStore.getTrades("dividend");
      if (todayDecision && todayDecision.kind === "bought" && todayDecision.tradeId) {
        const tr = trades.find((t) => t.id === todayDecision.tradeId);
        if (tr && tr.reversed) {
          monthlyBuysUsed = Math.max(0, monthlyBuysUsed - 1);
          if (todayDecision.prevCooldown) cooldownMap[todayDecision.code] = todayDecision.prevCooldown;
          else delete cooldownMap[todayDecision.code];
          todayDecision = null;
        }
      }
      if (completedDelistsToday.length) {
        completedDelistsToday = completedDelistsToday.filter((rec) => {
          const tr = trades.find((t) => t.id === rec.tradeId);
          return !(tr && tr.reversed);
        });
      }
    }

    function compute() {
      reconcileWithLedger();
      const p = getParams();
      const lots = portfolioStore ? portfolioStore.getHoldingsByLot("dividend", { showParking: false }) : [];
      const sum = portfolioStore ? portfolioStore.getSummary("dividend") : { liquidCash: 18200, parkingMv: 0, idlePoolTotal: 18200, strategyMv: 0, totalAssets: 18200 };
      const liquidCash = Math.round(sum.liquidCash || 0);
      const parkingCash = Math.round(sum.parkingMv || 0);
      const cashPool = Math.round(sum.idlePoolTotal !== undefined ? sum.idlePoolTotal : (liquidCash + parkingCash));

      const heldCostTotal = lots.reduce((s, l) => s + l.costVal, 0);
      const totalCap = Math.max(1, heldCostTotal + cashPool);
      const expectedAnnualDiv = Number(lots.reduce((s, l) => s + (l.expectedAnnualDiv || 0), 0).toFixed(2));
      const portfolioYocPct = heldCostTotal > 0 ? (expectedAnnualDiv / heldCostTotal) * 100 : 0;

      const trackCostMap = {};
      const trackCountMap = {};
      TRACKS.forEach((t) => { trackCostMap[t.name] = 0; trackCountMap[t.name] = 0; });
      const heldByCode = new Map();
      lots.forEach((l) => {
        heldByCode.set(l.code, l);
        trackCostMap[l.track] = (trackCostMap[l.track] || 0) + l.costVal;
        trackCountMap[l.track] = (trackCountMap[l.track] || 0) + 1;
      });

      let maxTrackPct = 0;
      const trackBreakdown = TRACKS.map((t) => {
        const cost = trackCostMap[t.name] || 0;
        const pct = (cost / totalCap) * 100;
        if (pct > maxTrackPct) maxTrackPct = pct;
        return {
          name: t.name,
          count: trackCountMap[t.name] || 0,
          cost,
          pct: Number(pct.toFixed(1))
        };
      });

      /* 单笔标准预算测算 */
      const stdBudget = cashPool < p.l3MinCashYuan
        ? 0
        : cashPool < 20000
          ? cashPool
          : Math.min(Math.round(totalCap * 0.10), Math.max(20000, Math.floor(cashPool / 3)));

      const bankThreshold = Math.max(p.l3BankFloorPct, Number((rf10yPct + p.l3BankSpreadPct).toFixed(2)));
      const nonFinThreshold = Math.max(p.l3NonFinFloorPct, Number((rf10yPct + p.l3NonFinSpreadPct).toFixed(2)));

      /* 逐只评估 L3 绿灯、上限与冷却状态 */
      const rows = DEMO_CANDIDATES.map((c) => {
        const yieldPct = c.price > 0 ? (c.dps / c.price) * 100 : 0;
        const thresholdPct = c.isBank ? bankThreshold : nonFinThreshold;
        const excessPct = Number((yieldPct - thresholdPct).toFixed(2));
        const highYieldFastTrack = c.isBank ? yieldPct >= (p.l3BankFloorPct + 1.3) : yieldPct >= (p.l3NonFinFloorPct + 1.0);
        const priceGreen = yieldPct >= thresholdPct && (c.histPctile >= p.l3PctileMin || highYieldFastTrack);

        const held = heldByCode.get(c.code) || null;
        const trackCost = trackCostMap[c.track] || 0;
        const trackPct = (trackCost / totalCap) * 100;
        const stockPct = held ? (held.costVal / totalCap) * 100 : 0;

        const cd = cooldownMap[c.code] || null;
        const inCooldown = Boolean(cd && cd.daysLeft > 0 && (yieldPct - cd.lastYieldPct) < 0.4);
        const trackCountFull = !held && (trackCountMap[c.track] || 0) >= p.l3MaxPerTrack;
        const totalCountFull = !held && lots.length >= p.l3MaxStocks;
        const remainTrackAmt = totalCap >= 200000
          ? Math.max(0, totalCap * (p.l3TrackCapPct / 100) - trackCost)
          : Infinity;
        const remainStockAmt = totalCap >= 200000
          ? Math.max(0, totalCap * (p.l3StockCapPct / 100) - (held ? held.costVal : 0))
          : Infinity;
        const capRoomAmt = Math.min(remainTrackAmt, remainStockAmt);
        const trackCapReached = totalCap >= 200000 && remainTrackAmt < p.l3MinCashYuan;
        const stockCapReached = totalCap >= 200000 && remainStockAmt < p.l3MinCashYuan;

        let status = "watch";
        let statusLabel = "观望";
        let blockReason = "";

        const isDelisted = (Boolean(c.l4Flag) && !exemptedDelistCodes.has(c.code)) || manualDelistedCodes.has(c.code);
        const isVoidedToday = Boolean(todayDecision && todayDecision.kind === "voided" && todayDecision.order && todayDecision.order.code === c.code);
        if (isDelisted) {
          status = "l4_alert";
          statusLabel = "已除名";
          blockReason = "触发年度除名红线，禁止新买";
        } else if (isVoidedToday) {
          status = "voided";
          statusLabel = "今日作废";
          blockReason = "次日限价未成交已作废，等下个绿灯日";
        } else if (!priceGreen) {
          status = "watch";
          statusLabel = "未达绿灯";
          blockReason = yieldPct < thresholdPct ? "股息率低于门槛" : "历史分位不足";
        } else if (inCooldown) {
          status = "cooldown";
          statusLabel = "冷却 " + cd.daysLeft + "d";
          blockReason = "距上次买入未满 " + p.l3CooldownDays + " 交易日";
        } else if (trackCapReached || stockCapReached || trackCountFull || totalCountFull) {
          status = "capped";
          statusLabel = "达上限";
          blockReason = stockCapReached ? "达单标成本上限" : trackCapReached ? "达单赛道成本上限" : "达持仓家数上限";
        } else {
          status = "green";
          statusLabel = "绿灯可买";
        }

        const qtrWarn = c.qtrProfitYoY <= -15;
        const l2Pass = !isDelisted && c.l2.divYears >= p.l2DivYears && c.l2.dpsDropPct <= p.l2MaxDpsDropPct && c.l2.roe5y >= p.l2RoeMinPct;

        return Object.assign({}, c, {
          l4Flag: isDelisted,
          isManualDelist: manualDelistedCodes.has(c.code),
          yieldPct: Number(yieldPct.toFixed(2)),
          thresholdPct,
          excessPct,
          highYieldFastTrack,
          heldShares: held ? held.shares : 0,
          heldCost: held ? held.costVal : 0,
          trackPct: Number(trackPct.toFixed(1)),
          stockPct: Number(stockPct.toFixed(1)),
          capRoomAmt: Number.isFinite(capRoomAmt) ? Math.round(capRoomAmt) : null,
          status,
          statusLabel,
          blockReason,
          qtrWarn,
          l2Pass,
          franchiseChecked: Boolean(manualFranchiseChecked[c.code])
        });
      });

      /* L3 唯一零主观排序：仅绿灯候选参与 → 第一优先：赛道当前占比最低；第二优先：超额股息率最大 */
      const greenRows = rows
        .filter((r) => r.status === "green")
        .sort((a, b) => {
          if (Math.abs(a.trackPct - b.trackPct) > 0.05) return a.trackPct - b.trackPct;
          return b.excessPct - a.excessPct;
        });

      const hasTodayDecision = Boolean(todayDecision && todayDecision.order);
      const canBuyToday = hasTodayDecision || (cashPool >= p.l3MinCashYuan && monthlyBuysUsed < p.l3MonthlyCap && greenRows.length > 0);
      let topOrder = null;
      if (hasTodayDecision) {
        topOrder = Object.assign({}, todayDecision.order);
      } else if (canBuyToday) {
        const rulePick = greenRows[0];
        const manualPick = manualPickCode ? greenRows.find((r) => r.code === manualPickCode) : null;
        const pick = manualPick || rulePick;
        const isManualOverride = Boolean(manualPick && manualPick.code !== rulePick.code);
        const rawBudget = Math.min(cashPool, stdBudget || cashPool);
        const effBudget = pick.capRoomAmt !== null && pick.capRoomAmt !== undefined
          ? Math.min(rawBudget, pick.capRoomAmt)
          : rawBudget;
        const wasCapTruncated = pick.capRoomAmt !== null && pick.capRoomAmt !== undefined && pick.capRoomAmt < rawBudget;
        const budgetForPick = Math.max(0, effBudget * 0.998);
        const rawShares = Math.floor(budgetForPick / pick.price / 100) * 100;
        const shares = Math.max(100, rawShares);
        const estAmt = Number((shares * pick.price).toFixed(2));
        const estFee = Number(Math.max(1, estAmt * 0.00025).toFixed(2));
        const estOutlay = Number((estAmt + estFee).toFixed(2));
        const cashShortfall = Math.max(0, Number((estOutlay - liquidCash).toFixed(2)));
        const needRedeemBond = Boolean(cashShortfall > 0 && parkingCash > 0);
        const addAnnualDiv = Number((shares * pick.dps).toFixed(2));
        const capNote = wasCapTruncated
          ? ("按单标 " + p.l3StockCapPct + "% / 赛道 " + p.l3TrackCapPct + "% 上限截断至 ¥" + Math.round(effBudget).toLocaleString("zh-CN"))
          : totalCap >= 200000
            ? ("单标上限 " + p.l3StockCapPct + "% / 赛道上限 " + p.l3TrackCapPct + "%")
            : (cashPool < 20000 ? "待投池 < ¥2万全额作一笔" : "单笔取 max(¥2万, 池/3) 且 ≤ 总盘 10%");
        topOrder = {
          code: pick.code,
          name: pick.name,
          track: pick.track,
          trackPct: pick.trackPct,
          limitPrice: pick.price,
          dps: pick.dps,
          yieldPct: pick.yieldPct,
          thresholdPct: pick.thresholdPct,
          excessPct: pick.excessPct,
          histPctile: pick.histPctile,
          qtrProfitYoY: pick.qtrProfitYoY,
          qtrWarn: pick.qtrWarn,
          shares,
          stdBudget: Math.round(effBudget),
          wasCapTruncated,
          capNote,
          estAmt,
          estFee,
          estOutlay,
          cashShortfall,
          needRedeemBond,
          addAnnualDiv,
          isManualOverride,
          rulePickCode: rulePick.code,
          rulePickName: rulePick.name,
          rankReason: isManualOverride
            ? ("主观改选（规则原推：" + rulePick.name + "）· " + pick.track + " " + pick.trackPct.toFixed(1) + "% · 超额 +" + pick.excessPct.toFixed(2) + "%")
            : ("最低占比赛道（" + pick.track + " " + pick.trackPct.toFixed(1) + "%）· 超额利差 +" + pick.excessPct.toFixed(2) + "%")
        };
      }

      /* 按状态排序供列表展示：绿灯推荐在前 → 冷却/上限 → 观望 → L4 预警 */
      const orderRank = { green: 0, cooldown: 1, capped: 2, voided: 3, watch: 4, l4_alert: 5 };
      const sortedRows = rows.slice().sort((a, b) => {
        if (orderRank[a.status] !== orderRank[b.status]) return orderRank[a.status] - orderRank[b.status];
        if (a.status === "green") {
          if (Math.abs(a.trackPct - b.trackPct) > 0.05) return a.trackPct - b.trackPct;
          return b.excessPct - a.excessPct;
        }
        return b.excessPct - a.excessPct;
      });

      const l4Alerts = lots.filter((l) => l.l4Status === "alert");
      const actionableCount = sortedRows.filter((r) => !r.l4Flag && (r.status === "green" || r.status === "cooldown" || r.status === "capped" || r.status === "voided")).length;

      const annualRows = rows.slice().sort((a, b) => {
        const ia = annualOrderMap.has(a.code) ? annualOrderMap.get(a.code) : 999;
        const ib = annualOrderMap.has(b.code) ? annualOrderMap.get(b.code) : 999;
        return ia - ib;
      });

      return {
        currentDate,
        rf10yPct,
        params: p,
        cashPool,
        liquidCash,
        parkingCash,
        heldCostTotal: Number(heldCostTotal.toFixed(2)),
        totalCap: Number(totalCap.toFixed(2)),
        expectedAnnualDiv,
        portfolioYocPct: Number(portfolioYocPct.toFixed(2)),
        holdingCount: lots.length,
        maxTrackPct: Number(maxTrackPct.toFixed(1)),
        trackBreakdown,
        stdBudget,
        monthlyBuysUsed,
        bankThreshold,
        nonFinThreshold,
        greenCount: greenRows.length,
        actionableCount,
        candidateCount: rows.filter((r) => !r.l4Flag).length,
        l4AlertCount: l4Alerts.length,
        todayDecision: todayDecision ? Object.assign({}, todayDecision) : null,
        completedDelistsToday: completedDelistsToday.slice(),
        canBuyToday,
        topOrder,
        rows: sortedRows,
        annualRows,
        l4Lots: lots.map((l) => {
          const cand = DEMO_CANDIDATES.find((x) => x.code === l.code);
          return Object.assign({}, l, {
            isManualDelist: manualDelistedCodes.has(l.code),
            franchiseNote: cand ? cand.franchiseNote : l.l4Note,
            franchiseChecked: Boolean(manualFranchiseChecked[l.code])
          });
        }),
        lastExecLog
      };
    }

    function executeTopOrder(opts) {
      if (todayDecision) return { ok: false, reason: "今日挂单已有执行状态，请先撤销后再操作" };
      const snap = compute();
      if (!snap.topOrder) return { ok: false, reason: "当前无可执行的绿灯买单" };
      const o = opts || {};
      const fillPrice = Number(o.fillPrice) > 0 ? Number(o.fillPrice) : snap.topOrder.limitPrice;
      const shares = Number(o.shares) >= 100 ? Math.floor(Number(o.shares) / 100) * 100 : snap.topOrder.shares;
      const grossAmt = Number((fillPrice * shares).toFixed(2));
      const fee = o.fee !== undefined && o.fee !== null && o.fee !== "" && Number.isFinite(Number(o.fee))
        ? Math.max(0, Number(Number(o.fee).toFixed(2)))
        : Number(Math.max(1, grossAmt * 0.00025).toFixed(2));
      const prevCooldown = cooldownMap[snap.topOrder.code] ? Object.assign({}, cooldownMap[snap.topOrder.code]) : null;
      const res = portfolioStore
        ? portfolioStore.recordDividendBuy({
            date: currentDate,
            code: snap.topOrder.code,
            name: snap.topOrder.name,
            track: snap.topOrder.track,
            price: fillPrice,
            shares,
            fee,
            dps: snap.topOrder.dps,
            note: "策略 C · 绿灯限价买入（" + snap.topOrder.rankReason + "）"
          })
        : { ok: true, tradeId: "TR-MOCK-" + Date.now(), outlay: Number((grossAmt + fee).toFixed(2)), lotId: "C-" + snap.topOrder.code, prevLotSnapshot: { existed: false } };
      if (!res.ok) return res;
      monthlyBuysUsed += 1;
      cooldownMap[snap.topOrder.code] = { daysLeft: snap.params.l3CooldownDays, lastYieldPct: snap.topOrder.yieldPct };
      const addAnnualDiv = Number((shares * snap.topOrder.dps).toFixed(2));
      todayDecision = {
        kind: "bought",
        order: Object.assign({}, snap.topOrder, { limitPrice: fillPrice, shares, estAmt: grossAmt, estFee: fee, addAnnualDiv }),
        tradeId: res.tradeId,
        lotId: res.lotId,
        code: snap.topOrder.code,
        name: snap.topOrder.name,
        shares,
        price: fillPrice,
        outlay: res.outlay,
        addAnnualDiv,
        prevLotSnapshot: res.prevLotSnapshot,
        prevCooldown
      };
      lastExecLog = {
        type: "buy",
        text: "已确认成交「" + snap.topOrder.name + "」" + shares + " 股 @ ¥" + fillPrice.toFixed(2)
      };
      return Object.assign({ ok: true, data: compute() }, res);
    }

    function undoDividendBuy() {
      if (!todayDecision || todayDecision.kind !== "bought") return { ok: false };
      const rec = todayDecision;
      if (portfolioStore && portfolioStore.undoDividendBuy) {
        portfolioStore.undoDividendBuy(rec);
      }
      monthlyBuysUsed = Math.max(0, monthlyBuysUsed - 1);
      if (rec.prevCooldown) cooldownMap[rec.code] = rec.prevCooldown;
      else delete cooldownMap[rec.code];
      todayDecision = null;
      lastExecLog = { type: "undo", text: "已撤销「" + rec.name + "」的买入成交" };
      return { ok: true, data: compute() };
    }

    function voidTopOrder() {
      if (todayDecision) return compute();
      const snap = compute();
      if (!snap.topOrder) return compute();
      todayDecision = {
        kind: "voided",
        order: Object.assign({}, snap.topOrder),
        code: snap.topOrder.code,
        name: snap.topOrder.name
      };
      lastExecLog = { type: "void", text: "已将「" + snap.topOrder.name + "」限价单标记为作废" };
      return compute();
    }

    function undoVoidOrder() {
      if (!todayDecision || todayDecision.kind !== "voided") return { ok: false };
      const rec = todayDecision;
      todayDecision = null;
      lastExecLog = { type: "undo", text: "已撤销「" + rec.name + "」的作废标记" };
      return { ok: true, data: compute() };
    }

    function selectOrderCandidate(code) {
      if (todayDecision) return { ok: false, reason: "今日挂单已有执行状态，请先撤销后再改选" };
      const snap = compute();
      const target = snap.rows.find((r) => r.code === code);
      if (!target || target.status !== "green") {
        return { ok: false, reason: "仅允许在今日达买点标的池内替换" };
      }
      manualPickCode = code;
      return { ok: true, data: compute() };
    }

    function clearManualPick() {
      if (todayDecision) return { ok: false, reason: "今日挂单已有执行状态，请先撤销后再恢复" };
      manualPickCode = null;
      return { ok: true, data: compute() };
    }

    function toggleFranchiseCheck(code) {
      manualFranchiseChecked[code] = !manualFranchiseChecked[code];
      return compute();
    }

    function markManualDelist(code) {
      exemptedDelistCodes.delete(code);
      manualDelistedCodes.add(code);
      if (portfolioStore) {
        const lot = portfolioStore.getHoldingsByLot("dividend", { showParking: false }).find((l) => l.code === code);
        if (lot && manualDelistPrevNotes[code] === undefined) {
          manualDelistPrevNotes[code] = lot.l4Note || "";
        }
        /* 仅当该除名股存在在途持仓时才触发清仓预警；无持仓除名股仅移出候选池、不触发预警 */
        if (lot && portfolioStore.setDividendLotL4Status) {
          portfolioStore.setDividendLotL4Status(code, "alert", "人工核验特许权/收费余期触发除名，请核对卖出价清仓回流红利池");
        }
      }
      lastExecLog = { type: "delist-flag", text: "已标记除名（" + code + "）" };
      return compute();
    }

    function undoManualDelist(code) {
      const cand = DEMO_CANDIDATES.find((c) => c.code === code);
      const isSystemDelist = Boolean(cand && cand.l4Flag);
      if (!manualDelistedCodes.has(code) && !isSystemDelist) return { ok: false };
      manualDelistedCodes.delete(code);
      if (isSystemDelist) exemptedDelistCodes.add(code);
      if (portfolioStore && portfolioStore.setDividendLotL4Status) {
        portfolioStore.setDividendLotL4Status(code, "ok", manualDelistPrevNotes[code] || "年度复核已撤销除名，保留在途持仓");
      }
      delete manualDelistPrevNotes[code];
      lastExecLog = { type: "undo", text: "已撤销除名标记（" + code + "）" };
      return { ok: true, data: compute() };
    }

    function executeL4Delist(code, fillPrice, fillFee) {
      if (!portfolioStore) return { ok: false, reason: "未绑定账本存储" };
      const hasCustomFee = fillFee !== undefined && fillFee !== null && fillFee !== "" && Number.isFinite(Number(fillFee));
      const res = portfolioStore.recordDividendDelist({
        date: currentDate,
        code,
        price: Number(fillPrice) > 0 ? Number(fillPrice) : undefined,
        fee: hasCustomFee ? Math.max(0, Number(Number(fillFee).toFixed(2))) : undefined,
        note: "策略 C · 年度除名清仓（回流红利待投池）"
      });
      if (!res.ok) return res;
      completedDelistsToday.unshift({
        code: res.code || code,
        name: res.name || code,
        shares: res.shares || 0,
        price: res.price || Number(fillPrice) || 0,
        fee: res.fee,
        netProceeds: res.netProceeds,
        tradeId: res.tradeId
      });
      lastExecLog = {
        type: "delist",
        text: "已完成除名清仓「" + (res.name || code) + "」，净回流 ¥" + Math.round(res.netProceeds).toLocaleString("zh-CN") + " 全部进入红利待投池（当日留痕，次日清场）"
      };
      return Object.assign({ ok: true, data: compute() }, res);
    }

    function undoL4Delist(code) {
      const idx = completedDelistsToday.findIndex((x) => x.code === code);
      if (idx === -1) return { ok: false };
      const rec = completedDelistsToday[idx];
      if (portfolioStore && portfolioStore.undoDividendDelist) {
        portfolioStore.undoDividendDelist(rec);
      }
      completedDelistsToday.splice(idx, 1);
      lastExecLog = { type: "undo", text: "已撤销「" + rec.name + "」的除名清仓确认，持仓与红利池已还原" };
      return { ok: true, data: compute() };
    }

    function applyDailySync(nextDate) {
      if (nextDate) currentDate = String(nextDate);
      todayDecision = null;
      completedDelistsToday = [];
      Object.keys(cooldownMap).forEach((code) => {
        const entry = cooldownMap[code];
        if (!entry) return;
        entry.daysLeft = Math.max(0, (Number(entry.daysLeft) || 0) - 1);
        if (entry.daysLeft <= 0) delete cooldownMap[code];
      });
      lastExecLog = { type: "sync", text: "策略 C 已推进至 " + currentDate + "（冷却 −1 日，已完成除名清仓与昨日挂单已清场）" };
      return compute();
    }

    return {
      TRACKS,
      compute,
      executeTopOrder,
      undoDividendBuy,
      voidTopOrder,
      undoVoidOrder,
      selectOrderCandidate,
      clearManualPick,
      toggleFranchiseCheck,
      markManualDelist,
      undoManualDelist,
      executeL4Delist,
      undoL4Delist,
      applyDailySync
    };
  }

  window.PPBModules.dividendEngine = {
    TRACKS,
    DEMO_CANDIDATES,
    createStore
  };
})();

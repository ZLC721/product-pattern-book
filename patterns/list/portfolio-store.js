/* 03 集合列表 · 跨策略持仓与三联台账共享数据存储（Portfolio & Ledger Mock Store · 零 DOM 依赖）
 * 暴露：window.PPBModules.portfolioStore
 * 职责：
 * - 统一承载「当前持仓（按独立批次 / 按标的汇总，含 [现金停泊] 债券）」与「交易台账（成交台账 / 股息分红 / 出入金与划转）」；
 * - 支持由 05 决策工作确认买入、清仓/减仓、补录分红、债券调配后实时同步回写；
 * - 严格执行派生只读（持仓不可直接编辑删除）与不可变红冲（台账纠错仅生成反向冲正记录）原则；
 * - 全部数据均为脱敏演示数值，不含任何真实账户资产或策略参数。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const STRATEGIES = [
    { id: "all", labelEx: "全盘汇总", labelAbs: "全业务线汇总", planned: false, supportsLots: false, supportsTrend: false, supportsExit: false },
    { id: "rotation", labelEx: "策略 A · 周期轮动", labelAbs: "业务线 A", planned: false, supportsLots: true, supportsTrend: true, supportsExit: true },
    { id: "breakout", labelEx: "策略 B · 趋势突破", labelAbs: "业务线 B", planned: true, assetNote: "个股持仓 · 策略规则待后续设计", supportsLots: false, supportsTrend: false, supportsExit: false },
    { id: "dividend", labelEx: "策略 C · 稳健收息", labelAbs: "业务线 C", planned: true, assetNote: "个股持仓 · 策略规则待后续设计", supportsLots: false, supportsTrend: false, supportsExit: false }
  ];

  const STRATEGY_SHORT = {
    rotation: "策略 A",
    breakout: "策略 B",
    dividend: "策略 C"
  };

  function getStrategyMeta(id) {
    return STRATEGIES.find((s) => s.id === id) || STRATEGIES[0];
  }

  function createInitialState() {
    return {
      cashByStrategy: {
        rotation: 2000,
        breakout: 0,
        dividend: 0
      },
      lots: [
        /* 策略 A · 周期轮动（独立批次 ETF + 1 笔现金停泊债券；策略 B/C 待后续按个股规则独立设计） */
        { lotId: "2026-11-银行", strategyId: "rotation", etfId: "516310", name: "银行", code: "516310.SH", track: "金融地产", buyDate: "2026-11-02", shares: 5000, buyPrice: 1.450, curPrice: 1.494, peakPrice: 1.520, riskLine: 1.368, isParking: false },
        { lotId: "2026-10-银行", strategyId: "rotation", etfId: "516310", name: "银行", code: "516310.SH", track: "金融地产", buyDate: "2026-10-09", shares: 3000, buyPrice: 1.412, curPrice: 1.494, peakPrice: 1.520, riskLine: 1.368, isParking: false },
        { lotId: "2026-10-芯片", strategyId: "rotation", etfId: "516350", name: "芯片", code: "516350.SH", track: "科技", buyDate: "2026-10-09", shares: 3000, buyPrice: 1.290, curPrice: 1.350, peakPrice: 1.410, riskLine: 1.269, isParking: false },
        { lotId: "2026-10-央企红利", strategyId: "rotation", etfId: "561580", name: "央企红利", code: "561580.SH", track: "红利低波", buyDate: "2026-10-09", shares: 6000, buyPrice: 1.260, curPrice: 1.288, peakPrice: 1.310, riskLine: 1.179, isParking: false },
        { lotId: "2026-11-医药龙头", strategyId: "rotation", etfId: "512010", name: "医药龙头", code: "512010.SH", track: "医药", buyDate: "2026-11-02", shares: 8000, buyPrice: 0.375, curPrice: 0.387, peakPrice: 0.398, riskLine: 0.358, isParking: false },
        { lotId: "2026-10-家电", strategyId: "rotation", etfId: "159996", name: "家电", code: "159996.SZ", track: "消费", buyDate: "2026-10-09", shares: 5000, buyPrice: 1.410, curPrice: 1.372, peakPrice: 1.542, riskLine: 1.388, isParking: false },
        { lotId: "停泊-低波债券A", strategyId: "rotation", etfId: "511380", name: "低波债券 A", code: "511010.SH", track: "现金停泊", buyDate: "2026-09-15", shares: 300, buyPrice: 9.960, curPrice: 10.000, peakPrice: 10.010, riskLine: null, isParking: true }
      ],
      trades: [
        { id: "TR-1005", date: "2026-11-12", strategyId: "rotation", type: "sell", name: "日经", code: "513880.SH", lotId: "2026-09-日经", price: 1.415, shares: 4000, grossAmt: 5660.00, fee: 0.57, netCashflow: 5659.43, realizedPnl: -320.57, note: "触发风控预警清仓", reversed: false, reversalOf: null },
        { id: "TR-1004", date: "2026-11-02", strategyId: "rotation", type: "buy", name: "银行", code: "516310.SH", lotId: "2026-11-银行", price: 1.450, shares: 5000, grossAmt: 7250.00, fee: 0.73, netCashflow: -7250.73, realizedPnl: null, note: "周期配置买入", reversed: false, reversalOf: null },
        { id: "TR-1003", date: "2026-11-02", strategyId: "rotation", type: "buy", name: "医药龙头", code: "512010.SH", lotId: "2026-11-医药龙头", price: 0.375, shares: 8000, grossAmt: 3000.00, fee: 0.30, netCashflow: -3000.30, realizedPnl: null, note: "周期配置买入", reversed: false, reversalOf: null },
        { id: "TR-1002", date: "2026-10-30", strategyId: "rotation", type: "bond_redeem", name: "低波债券 A", code: "511010.SH", lotId: "停泊-低波债券A", price: 9.990, shares: 200, grossAmt: 1998.00, fee: 0.20, netCashflow: 1997.80, realizedPnl: 5.80, note: "月底前变现补足活期现金", reversed: false, reversalOf: null },
        { id: "TR-1001", date: "2026-10-09", strategyId: "rotation", type: "buy", name: "央企红利", code: "561580.SH", lotId: "2026-10-央企红利", price: 1.260, shares: 6000, grossAmt: 7560.00, fee: 0.76, netCashflow: -7560.76, realizedPnl: null, note: "周期配置买入", reversed: false, reversalOf: null }
      ],
      dividends: [
        { id: "DV-2002", date: "2026-11-18", strategyId: "rotation", name: "央企红利", code: "561580.SH", shares: 6000, dps: 0.070, grossAmt: 420.00, tax: 0.00, netAmt: 420.00, dest: "策略 A 现金池", note: "ETF 季度分红到账（按策略归属独立计入）", reversed: false, reversalOf: null },
        { id: "DV-2001", date: "2026-09-25", strategyId: "rotation", name: "银行", code: "516310.SH", shares: 3000, dps: 0.045, grossAmt: 135.00, tax: 0.00, netAmt: 135.00, dest: "策略 A 现金池", note: "ETF 年度现金分红", reversed: false, reversalOf: null }
      ],
      transfers: [
        { id: "CF-3003", date: "2026-11-30", type: "deposit", strategyId: "rotation", fromAccount: "外部银行卡", toAccount: "策略 A 现金池", amount: 10000.00, note: "12 月新增配置资金", reversed: false, reversalOf: null },
        { id: "CF-3002", date: "2026-11-01", type: "deposit", strategyId: "rotation", fromAccount: "外部银行卡", toAccount: "策略 A 现金池", amount: 10000.00, note: "11 月新增配置资金", reversed: false, reversalOf: null },
        { id: "CF-3001", date: "2026-10-08", type: "deposit", strategyId: "rotation", fromAccount: "外部银行卡", toAccount: "策略 A 现金池", amount: 25000.00, note: "策略 A 初始建仓本金", reversed: false, reversalOf: null }
      ]
    };
  }

  function createStore() {
    let state = createInitialState();
    let seq = 4000;
    const listeners = [];

    function emit() {
      listeners.forEach((fn) => { try { fn(); } catch (e) {} });
    }

    function nextId(prefix) {
      seq += 1;
      return prefix + "-" + seq;
    }

    function matchScope(strategyId, scope) {
      return !scope || scope === "all" || strategyId === scope;
    }

    function enrichLot(l) {
      const marketVal = Number((l.shares * l.curPrice).toFixed(2));
      const costVal = Number((l.shares * l.buyPrice).toFixed(2));
      const pnlAmt = Number((marketVal - costVal).toFixed(2));
      const pnlPct = costVal > 0 ? pnlAmt / costVal : 0;
      const peakP = Math.max(l.peakPrice || l.curPrice, l.curPrice, l.buyPrice);
      const drawdownPct = !l.isParking && peakP > 0 ? Math.min(0, (l.curPrice - peakP) / peakP) : null;
      const distToRiskPct = l.riskLine && l.curPrice > 0 ? (l.curPrice - l.riskLine) / l.curPrice : null;
      const riskSpanPct = l.riskLine && peakP > 0 ? Math.max(0.01, (peakP - l.riskLine) / peakP) : 0.10;
      const nearRisk = distToRiskPct !== null && distToRiskPct <= 0.04;
      const breachedRisk = distToRiskPct !== null && distToRiskPct < 0;
      const meta = getStrategyMeta(l.strategyId);
      const assetType = l.isParking ? "现金停泊" : (l.assetType || (meta && meta.id === "rotation" ? "ETF 基金" : "个股"));
      return Object.assign({}, l, {
        strategyLabel: STRATEGY_SHORT[l.strategyId] || l.strategyId,
        assetType,
        peakPrice: peakP,
        drawdownPct,
        canOpenTrend: Boolean(!l.isParking && meta && meta.supportsTrend),
        canOpenExit: Boolean(!l.isParking && meta && meta.supportsExit),
        marketVal,
        costVal,
        pnlAmt,
        pnlPct,
        distToRiskPct,
        riskSpanPct,
        nearRisk,
        breachedRisk
      });
    }

    function getSummary(scope) {
      const lots = state.lots.filter((l) => l.shares > 0 && matchScope(l.strategyId, scope)).map(enrichLot);
      const strategyMv = lots.filter((l) => !l.isParking).reduce((s, l) => s + l.marketVal, 0);
      const parkingMv = lots.filter((l) => l.isParking).reduce((s, l) => s + l.marketVal, 0);
      const costVal = lots.reduce((s, l) => s + l.costVal, 0);
      const unrealizedPnl = lots.reduce((s, l) => s + l.pnlAmt, 0);
      const unrealizedPct = costVal > 0 ? unrealizedPnl / costVal : 0;

      const liquidCash = !scope || scope === "all"
        ? Object.values(state.cashByStrategy).reduce((s, v) => s + v, 0)
        : (state.cashByStrategy[scope] || 0);

      const totalAssets = Number((strategyMv + parkingMv + liquidCash).toFixed(2));

      const totalDividends = state.dividends
        .filter((d) => !d.reversed && !d.reversalOf && matchScope(d.strategyId, scope))
        .reduce((s, d) => s + d.netAmt, 0);

      const trades = state.trades.filter((t) => matchScope(t.strategyId, scope));
      const totalFees = trades.reduce((s, t) => s + (t.reversalOf ? -t.fee : t.fee), 0);
      const realizedPnl = trades
        .filter((t) => t.realizedPnl !== null && t.realizedPnl !== undefined)
        .reduce((s, t) => s + t.realizedPnl, 0);

      const transfers = state.transfers.filter((x) => matchScope(x.strategyId, scope));
      const netExternal = transfers
        .filter((x) => x.type === "deposit" || x.type === "withdraw")
        .reduce((s, x) => s + x.amount, 0);

      return {
        scope: scope || "all",
        totalAssets,
        strategyMv: Number(strategyMv.toFixed(2)),
        parkingMv: Number(parkingMv.toFixed(2)),
        liquidCash: Number(liquidCash.toFixed(2)),
        idlePoolTotal: Number((liquidCash + parkingMv).toFixed(2)),
        unrealizedPnl: Number(unrealizedPnl.toFixed(2)),
        unrealizedPct,
        totalDividends: Number(totalDividends.toFixed(2)),
        totalFees: Number(Math.max(0, totalFees).toFixed(2)),
        realizedPnl: Number(realizedPnl.toFixed(2)),
        netExternal: Number(netExternal.toFixed(2)),
        lotCount: lots.filter((l) => !l.isParking).length,
        parkingCount: lots.filter((l) => l.isParking).length
      };
    }

    function getHoldingsByLot(scope, opts) {
      const o = opts || {};
      const q = (o.query || "").trim().toLowerCase();
      const showParking = o.showParking !== false;
      const list = state.lots
        .filter((l) => l.shares > 0 && matchScope(l.strategyId, scope))
        .filter((l) => showParking || !l.isParking)
        .map(enrichLot)
        .filter((l) => {
          if (!q) return true;
          return (l.lotId + " " + l.name + " " + l.code + " " + l.track + " " + l.strategyLabel).toLowerCase().includes(q);
        });
      /* 策略持仓在前，现金停泊置底 */
      list.sort((a, b) => {
        if (a.isParking !== b.isParking) return a.isParking ? 1 : -1;
        return b.marketVal - a.marketVal;
      });
      return list;
    }

    function getHoldingsBySymbol(scope, opts) {
      const o = opts || {};
      const lots = getHoldingsByLot(scope, o);
      const summary = getSummary(scope);
      const denom = summary.totalAssets > 0 ? summary.totalAssets : 1;
      const map = new Map();

      lots.forEach((l) => {
        const key = l.code + "::" + (l.isParking ? "park" : "pos");
        if (!map.has(key)) {
          map.set(key, {
            key,
            etfId: l.etfId,
            name: l.name,
            code: l.code,
            track: l.track,
            assetType: l.assetType,
            isParking: l.isParking,
            curPrice: l.curPrice,
            peakPrice: l.peakPrice,
            riskLine: l.riskLine,
            shares: 0,
            costVal: 0,
            marketVal: 0,
            strategies: new Set(),
            strategyIds: new Set(),
            lots: []
          });
        }
        const g = map.get(key);
        g.shares += l.shares;
        g.costVal += l.costVal;
        g.marketVal += l.marketVal;
        if (l.peakPrice > g.peakPrice) g.peakPrice = l.peakPrice;
        if (l.riskLine && (!g.riskLine || l.riskLine > g.riskLine)) g.riskLine = l.riskLine;
        g.strategies.add(l.strategyLabel);
        g.strategyIds.add(l.strategyId);
        g.lots.push(l);
      });

      const out = Array.from(map.values()).map((g) => {
        const avgCost = g.shares > 0 ? g.costVal / g.shares : 0;
        const pnlAmt = Number((g.marketVal - g.costVal).toFixed(2));
        const pnlPct = g.costVal > 0 ? pnlAmt / g.costVal : 0;
        const drawdownPct = !g.isParking && g.peakPrice > 0 ? Math.min(0, (g.curPrice - g.peakPrice) / g.peakPrice) : null;
        const nearRisk = g.lots.some((l) => l.nearRisk);
        const breachedRisk = g.lots.some((l) => l.breachedRisk);
        const canOpenTrend = Boolean(!g.isParking && g.lots.some((l) => l.canOpenTrend));
        return {
          key: g.key,
          etfId: g.etfId,
          name: g.name,
          code: g.code,
          track: g.track,
          assetType: g.assetType,
          isParking: g.isParking,
          canOpenTrend,
          strategyLabel: Array.from(g.strategies).join(" / "),
          lotCount: g.lots.length,
          shares: g.shares,
          avgCost,
          curPrice: g.curPrice,
          peakPrice: g.peakPrice,
          riskLine: g.riskLine,
          drawdownPct,
          nearRisk,
          breachedRisk,
          marketVal: Number(g.marketVal.toFixed(2)),
          costVal: Number(g.costVal.toFixed(2)),
          pnlAmt,
          pnlPct,
          weightPct: g.marketVal / denom,
          lots: g.lots
        };
      });

      out.sort((a, b) => {
        if (a.isParking !== b.isParking) return a.isParking ? 1 : -1;
        return b.marketVal - a.marketVal;
      });
      return out;
    }

    /* 资产构成堆叠条数据（进攻持仓分组 + 现金停泊 + 活期现金） */
    function getComposition(scope) {
      const summary = getSummary(scope);
      const total = summary.totalAssets > 0 ? summary.totalAssets : 1;
      const activeLots = state.lots
        .filter((l) => l.shares > 0 && !l.isParking && matchScope(l.strategyId, scope))
        .map(enrichLot);
      const distinctStrategies = new Set(activeLots.map((l) => l.strategyId));
      const groupByStrategy = (!scope || scope === "all") && distinctStrategies.size > 1;

      const buckets = new Map();
      activeLots.forEach((l) => {
        const key = groupByStrategy ? l.strategyLabel : (l.track || l.assetType);
        if (!buckets.has(key)) {
          buckets.set(key, {
            id: (groupByStrategy ? "strat:" : "track:") + key,
            label: key,
            filterKind: groupByStrategy ? "strategy" : "track",
            filterVal: key,
            kind: "holding",
            amount: 0
          });
        }
        buckets.get(key).amount += l.marketVal;
      });

      const segs = Array.from(buckets.values())
        .sort((a, b) => b.amount - a.amount)
        .map((b) => ({
          id: b.id,
          label: b.label,
          filterKind: b.filterKind,
          filterVal: b.filterVal,
          kind: "holding",
          amount: Number(b.amount.toFixed(2)),
          pct: b.amount / total
        }));

      if (summary.parkingMv > 0) {
        segs.push({
          id: "parking",
          label: "现金停泊",
          filterKind: "parking",
          filterVal: "parking",
          kind: "parking",
          amount: summary.parkingMv,
          pct: summary.parkingMv / total
        });
      }
      if (summary.liquidCash > 0) {
        segs.push({
          id: "cash",
          label: "活期现金",
          filterKind: "cash",
          filterVal: "cash",
          kind: "cash",
          amount: summary.liquidCash,
          pct: summary.liquidCash / total
        });
      }
      return { totalAssets: summary.totalAssets, segments: segs };
    }

    function getTrades(scope, opts) {
      const o = opts || {};
      const q = (o.query || "").trim().toLowerCase();
      const typeFilter = o.typeFilter || "all";
      return state.trades
        .filter((t) => matchScope(t.strategyId, scope))
        .filter((t) => {
          if (typeFilter === "buy") return t.type === "buy";
          if (typeFilter === "sell") return t.type === "sell";
          if (typeFilter === "bond") return t.type === "bond_redeem" || t.type === "bond_park";
          return true;
        })
        .filter((t) => !q || (t.name + " " + t.code + " " + t.lotId + " " + t.note).toLowerCase().includes(q))
        .map((t) => Object.assign({}, t, { strategyLabel: STRATEGY_SHORT[t.strategyId] || t.strategyId }));
    }

    function getDividends(scope, opts) {
      const o = opts || {};
      const q = (o.query || "").trim().toLowerCase();
      return state.dividends
        .filter((d) => matchScope(d.strategyId, scope))
        .filter((d) => !q || (d.name + " " + d.code + " " + d.note + " " + d.dest).toLowerCase().includes(q))
        .map((d) => Object.assign({}, d, { strategyLabel: STRATEGY_SHORT[d.strategyId] || d.strategyId }));
    }

    function getTransfers(scope, opts) {
      const o = opts || {};
      const q = (o.query || "").trim().toLowerCase();
      const typeFilter = o.typeFilter || "all";
      return state.transfers
        .filter((x) => matchScope(x.strategyId, scope))
        .filter((x) => typeFilter === "all" || x.type === typeFilter)
        .filter((x) => !q || (x.fromAccount + " " + x.toAccount + " " + x.note).toLowerCase().includes(q))
        .map((x) => Object.assign({}, x, { strategyLabel: STRATEGY_SHORT[x.strategyId] || x.strategyId }));
    }

    /* ===== 业务回写与补录接口 ===== */
    function recordDecisionBuys(execDate, rows, note) {
      const active = (rows || []).filter((r) => r.included && r.lotShares > 0);
      if (!active.length) return;
      const date = execDate || "2026-12-01";
      active.forEach((r) => {
        const lotId = date.slice(0, 7) + "-" + r.name;
        const exist = state.lots.find((l) => l.lotId === lotId && l.strategyId === "rotation");
        if (exist) {
          exist.shares += r.lotShares;
          exist.curPrice = r.entryPrice;
        } else {
          state.lots.unshift({
            lotId,
            strategyId: "rotation",
            etfId: r.id,
            name: r.name,
            code: r.code,
            track: r.track,
            buyDate: date,
            shares: r.lotShares,
            buyPrice: r.entryPrice,
            curPrice: r.entryPrice,
            peakPrice: r.entryPrice,
            riskLine: Number((r.entryPrice * 0.90).toFixed(3)),
            isParking: false
          });
        }
        state.trades.unshift({
          id: nextId("TR"),
          date,
          strategyId: "rotation",
          type: "buy",
          name: r.name,
          code: r.code,
          lotId,
          price: r.entryPrice,
          shares: r.lotShares,
          grossAmt: Number(r.paidAmt.toFixed(2)),
          fee: Number(r.buyFee.toFixed(2)),
          netCashflow: Number((-r.rowOutlay).toFixed(2)),
          realizedPnl: null,
          note: note ? ("05 月度决策回写 · " + note) : "05 月度决策回写买入",
          reversed: false,
          reversalOf: null
        });
      });
      emit();
    }

    function recordDecisionExit(execDate, exitRow) {
      if (!exitRow) return;
      const lot = state.lots.find((l) => l.lotId === exitRow.lotId);
      if (lot) {
        lot.shares = Math.max(0, lot.shares - exitRow.shares);
      }
      state.cashByStrategy.rotation = Number(((state.cashByStrategy.rotation || 0) + exitRow.netProceeds).toFixed(2));
      state.trades.unshift({
        id: nextId("TR"),
        date: execDate || "2026-12-01",
        strategyId: "rotation",
        type: "sell",
        name: exitRow.name,
        code: exitRow.code,
        lotId: exitRow.lotId,
        price: exitRow.fillPrice,
        shares: exitRow.shares,
        grossAmt: exitRow.grossProceeds,
        fee: exitRow.sellFee,
        netCashflow: exitRow.netProceeds,
        realizedPnl: exitRow.pnlAmt,
        note: exitRow.kind === "manual" ? (exitRow.isPartial ? "05 主动减仓回写" : "05 主动清仓回写") : "05 风控预警清仓回写",
        reversed: false,
        reversalOf: null
      });
      emit();
    }

    function recordDividend(entry) {
      const sid = entry.strategyId || "rotation";
      const netAmt = Math.max(0, Number(entry.netAmt) || 0);
      if (netAmt <= 0) return;
      const tax = Math.max(0, Number(entry.tax) || 0);
      const grossAmt = Number((netAmt + tax).toFixed(2));
      state.cashByStrategy[sid] = Number(((state.cashByStrategy[sid] || 0) + netAmt).toFixed(2));
      state.dividends.unshift({
        id: nextId("DV"),
        date: entry.date || "2026-12-01",
        strategyId: sid,
        name: entry.name || "ETF 分红",
        code: entry.code || "—",
        shares: Number(entry.shares) || 0,
        dps: Number(entry.dps) || 0,
        grossAmt,
        tax,
        netAmt,
        dest: (STRATEGY_SHORT[sid] || sid) + " 现金池",
        note: entry.note || "股息到账入池",
        reversed: false,
        reversalOf: null
      });
      emit();
    }

    function recordBondTransfer(entry) {
      const sid = entry.strategyId || "rotation";
      const amt = Math.max(0, Number(entry.amount) || 0);
      const fee = Math.max(0, Number(entry.fee) || 0);
      if (amt <= 0) return;
      const isRedeem = entry.dir === "redeem";
      const parkLot = state.lots.find((l) => l.strategyId === sid && l.isParking);
      const unitP = parkLot ? parkLot.curPrice : 10;
      const deltaShares = Math.round(amt / unitP);

      if (isRedeem) {
        if (parkLot) parkLot.shares = Math.max(0, parkLot.shares - deltaShares);
        state.cashByStrategy[sid] = Number(((state.cashByStrategy[sid] || 0) + Math.max(0, amt - fee)).toFixed(2));
      } else {
        if (parkLot) {
          parkLot.shares += deltaShares;
        } else {
          state.lots.push({
            lotId: "停泊-" + (entry.name || "低波债券"),
            strategyId: sid,
            etfId: "511380",
            name: entry.name || "低波债券 A",
            code: "511010.SH",
            track: "现金停泊",
            buyDate: entry.date || "2026-12-01",
            shares: deltaShares,
            buyPrice: unitP,
            curPrice: unitP,
            peakPrice: unitP,
            riskLine: null,
            isParking: true
          });
        }
        state.cashByStrategy[sid] = Math.max(0, Number(((state.cashByStrategy[sid] || 0) - amt - fee).toFixed(2)));
      }

      state.trades.unshift({
        id: nextId("TR"),
        date: entry.date || "2026-12-01",
        strategyId: sid,
        type: isRedeem ? "bond_redeem" : "bond_park",
        name: entry.name || "低波债券 A",
        code: parkLot ? parkLot.code : "511010.SH",
        lotId: parkLot ? parkLot.lotId : "停泊-债券",
        price: unitP,
        shares: deltaShares,
        grossAmt: Number(amt.toFixed(2)),
        fee: Number(fee.toFixed(2)),
        netCashflow: isRedeem ? Number((amt - fee).toFixed(2)) : Number((-amt - fee).toFixed(2)),
        realizedPnl: null,
        note: isRedeem ? "债券变现补充活期现金" : "闲置活期转入停泊债券",
        reversed: false,
        reversalOf: null
      });
      emit();
    }

    function addManualTrade(entry) {
      const sid = entry.strategyId || "rotation";
      const price = Math.max(0.001, Number(entry.price) || 1);
      const shares = Math.max(100, Math.round(Number(entry.shares) || 100));
      const fee = Math.max(0, Number(entry.fee) || 0);
      const gross = Number((price * shares).toFixed(2));
      const isSell = entry.type === "sell";
      state.trades.unshift({
        id: nextId("TR"),
        date: entry.date || "2026-12-01",
        strategyId: sid,
        type: isSell ? "sell" : "buy",
        name: entry.name || "示例 ETF",
        code: entry.code || "516310.SH",
        lotId: (entry.date || "2026-12-01").slice(0, 7) + "-" + (entry.name || "ETF"),
        price,
        shares,
        grossAmt: gross,
        fee,
        netCashflow: isSell ? Number((gross - fee).toFixed(2)) : Number((-gross - fee).toFixed(2)),
        realizedPnl: isSell ? 0 : null,
        note: entry.note || "手工补录成交",
        reversed: false,
        reversalOf: null
      });
      emit();
    }

    function addTransfer(entry) {
      const type = entry.type || "deposit";
      const amt = Math.max(0, Number(entry.amount) || 0);
      if (amt <= 0) return;
      const sid = entry.strategyId || "rotation";
      let signedAmt = amt;
      let fromAcc = "外部银行卡";
      let toAcc = (STRATEGY_SHORT[sid] || sid) + " 现金池";

      if (type === "deposit") {
        state.cashByStrategy[sid] = Number(((state.cashByStrategy[sid] || 0) + amt).toFixed(2));
      } else if (type === "withdraw") {
        signedAmt = -amt;
        fromAcc = (STRATEGY_SHORT[sid] || sid) + " 现金池";
        toAcc = "外部银行卡";
        state.cashByStrategy[sid] = Math.max(0, Number(((state.cashByStrategy[sid] || 0) - amt).toFixed(2)));
      } else {
        const toSid = entry.toStrategyId && entry.toStrategyId !== sid ? entry.toStrategyId : (sid === "rotation" ? "dividend" : "rotation");
        fromAcc = (STRATEGY_SHORT[sid] || sid) + " 现金池";
        toAcc = (STRATEGY_SHORT[toSid] || toSid) + " 现金池";
        state.cashByStrategy[sid] = Math.max(0, Number(((state.cashByStrategy[sid] || 0) - amt).toFixed(2)));
        state.cashByStrategy[toSid] = Number(((state.cashByStrategy[toSid] || 0) + amt).toFixed(2));
      }

      state.transfers.unshift({
        id: nextId("CF"),
        date: entry.date || "2026-12-01",
        type,
        strategyId: sid,
        fromAccount: fromAcc,
        toAccount: toAcc,
        amount: signedAmt,
        note: entry.note || (type === "transfer" ? "跨策略资金划转" : type === "withdraw" ? "外部资金提取" : "外部新增本金"),
        reversed: false,
        reversalOf: null
      });
      emit();
    }

    /* 不可变台账冲正（红冲留痕，绝不硬删原记录） */
    function reverseEntry(kind, id) {
      const arr = kind === "dividends" ? state.dividends : kind === "transfers" ? state.transfers : state.trades;
      const orig = arr.find((x) => x.id === id);
      if (!orig || orig.reversed || orig.reversalOf) return false;
      orig.reversed = true;

      if (kind === "dividends") {
        state.cashByStrategy[orig.strategyId] = Math.max(0, Number(((state.cashByStrategy[orig.strategyId] || 0) - orig.netAmt).toFixed(2)));
        arr.unshift(Object.assign({}, orig, {
          id: nextId("DV"),
          grossAmt: -orig.grossAmt,
          tax: -orig.tax,
          netAmt: -orig.netAmt,
          note: "[红冲] 冲正原单 " + orig.id,
          reversed: false,
          reversalOf: orig.id
        }));
      } else if (kind === "transfers") {
        if (orig.type === "deposit") {
          state.cashByStrategy[orig.strategyId] = Math.max(0, Number(((state.cashByStrategy[orig.strategyId] || 0) - orig.amount).toFixed(2)));
        } else if (orig.type === "withdraw") {
          state.cashByStrategy[orig.strategyId] = Number(((state.cashByStrategy[orig.strategyId] || 0) + Math.abs(orig.amount)).toFixed(2));
        }
        arr.unshift(Object.assign({}, orig, {
          id: nextId("CF"),
          amount: -orig.amount,
          note: "[红冲] 冲正原单 " + orig.id,
          reversed: false,
          reversalOf: orig.id
        }));
      } else {
        arr.unshift(Object.assign({}, orig, {
          id: nextId("TR"),
          shares: -orig.shares,
          grossAmt: -orig.grossAmt,
          netCashflow: -orig.netCashflow,
          realizedPnl: orig.realizedPnl !== null ? -orig.realizedPnl : null,
          note: "[红冲] 冲正原单 " + orig.id,
          reversed: false,
          reversalOf: orig.id
        }));
      }
      emit();
      return true;
    }

    return {
      STRATEGIES,
      STRATEGY_SHORT,
      getStrategyMeta,
      subscribe(fn) {
        if (typeof fn === "function") listeners.push(fn);
        return () => {
          const i = listeners.indexOf(fn);
          if (i !== -1) listeners.splice(i, 1);
        };
      },
      getSummary,
      getComposition,
      getHoldingsByLot,
      getHoldingsBySymbol,
      getTrades,
      getDividends,
      getTransfers,
      recordDecisionBuys,
      recordDecisionExit,
      recordDividend,
      recordBondTransfer,
      addManualTrade,
      addTransfer,
      reverseEntry
    };
  }

  function fmtMoney(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    const abs = Math.abs(v);
    const sign = v < -0.005 ? "−" : "";
    return sign + Math.round(abs).toLocaleString("zh-CN");
  }

  function fmtSignedMoney(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    const sign = v > 0.005 ? "+" : v < -0.005 ? "−" : "";
    return sign + Math.round(Math.abs(v)).toLocaleString("zh-CN");
  }

  function fmtFee(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return Number(v).toFixed(2);
  }

  function fmtPrice(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return Number(v).toFixed(3);
  }

  function fmtPct(v, d) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    const digits = d === undefined ? 1 : d;
    const sign = v > 0.0001 ? "+" : v < -0.0001 ? "−" : "";
    return sign + (Math.abs(v) * 100).toFixed(digits) + "%";
  }

  window.PPBModules.portfolioStore = {
    STRATEGIES,
    STRATEGY_SHORT,
    getStrategyMeta,
    createStore,
    fmtMoney,
    fmtSignedMoney,
    fmtFee,
    fmtPrice,
    fmtPct
  };
})();

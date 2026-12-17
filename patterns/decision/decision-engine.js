/* 05 决策工作 · 演示态数据存储（Mock Data Store · 零 DOM 依赖）
 * 暴露：window.PPBModules.decisionEngine
 * 架构边界说明：
 * - 真实生产环境中，标的筛选、权重分配、仓位调节系数与风控预警均由后端策略服务计算并下发；
 * - 本文件仅作为前端交互模式的演示数据源，使用静态预设权重与脱敏示例数值，
 *   在前端仅保留通用基础算术联动（预算汇总、金额 = 实投 × 权重、按 100 股/手向下取整、实付合计与零头留存），
 *   不包含任何真实交易策略算法或实盘参数。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  /* 演示态选中标的（保留公开市场常见 ETF 名称与参考价以呈现真实视觉效果；权重为前端演示用静态预设值） */
  const DEMO_SELECTED = [
    { id: "516310", track: "金融地产", name: "银行", code: "516310.SH", refPrice: 1.494, volRef: 0.012, weight: 0.25 },
    { id: "512010", track: "医药", name: "医药龙头", code: "512010.SH", refPrice: 0.387, volRef: 0.015, weight: 0.20 },
    { id: "516350", track: "科技", name: "芯片", code: "516350.SH", refPrice: 1.350, volRef: 0.028, weight: 0.15 },
    { id: "159696", track: "海外综合", name: "纳指", code: "159696.SZ", refPrice: 2.016, volRef: 0.017, weight: 0.20 },
    { id: "561580", track: "红利低波", name: "央企红利", code: "561580.SH", refPrice: 1.288, volRef: 0.009, weight: 0.20 }
  ];

  /* 全池状态演示快照（用于页签 2「全池筛选总览」，状态与说明均为前端演示占位） */
  const DEMO_ALL_SIGNALS = [
    /* 1. 金融地产 */
    { id: "516310", track: "金融地产", name: "银行", code: "516310.SH", stage: "up", changePct: 0.242, score: 94, volRef: 0.012, status: "selected", reason: "同组综合评分居首，入选本期执行清单" },
    { id: "515010", track: "金融地产", name: "券商", code: "515010.SH", stage: "up", changePct: 0.168, score: 78, volRef: 0.024, status: "runner_up", reason: "符合观察条件，同组排序次于银行" },
    { id: "512200", track: "金融地产", name: "房地产", code: "512200.SH", stage: "down", changePct: 0.054, score: 42, volRef: 0.027, status: "watch", reason: "阶段偏弱，继续观望" },
    /* 2. 消费 */
    { id: "510150", track: "消费", name: "消费综合", code: "510150.SH", stage: "down", changePct: 0.072, score: 48, volRef: 0.016, status: "watch", reason: "未满足触发条件，继续观望" },
    { id: "159996", track: "消费", name: "家电", code: "159996.SZ", stage: "up", changePct: 0.155, score: 74, volRef: 0.015, status: "cooling", reason: "处于风控冷静期，本期暂缓" },
    { id: "512690", track: "消费", name: "白酒", code: "512690.SH", stage: "down", changePct: 0.045, score: 39, volRef: 0.019, status: "watch", reason: "阶段偏弱，继续观望" },
    /* 3. 医药 */
    { id: "512010", track: "医药", name: "医药龙头", code: "512010.SH", stage: "up", changePct: 0.196, score: 88, volRef: 0.015, status: "selected", reason: "同组综合评分居首，入选本期执行清单" },
    { id: "512290", track: "医药", name: "生物医药", code: "512290.SH", stage: "up", changePct: 0.142, score: 71, volRef: 0.018, status: "runner_up", reason: "符合观察条件，同组排序次于医药龙头" },
    { id: "560080", track: "医药", name: "中药", code: "560080.SH", stage: "down", changePct: 0.061, score: 45, volRef: 0.013, status: "watch", reason: "阶段偏弱，继续观望" },
    /* 4. 科技 */
    { id: "516350", track: "科技", name: "芯片", code: "516350.SH", stage: "up", changePct: 0.285, score: 91, volRef: 0.028, status: "selected", reason: "同组综合评分居首，入选本期执行清单" },
    { id: "515000", track: "科技", name: "科技龙头", code: "515000.SH", stage: "up", changePct: 0.194, score: 79, volRef: 0.023, status: "runner_up", reason: "符合观察条件，同组排序次于芯片" },
    { id: "512720", track: "科技", name: "计算机", code: "512720.SH", stage: "down", changePct: 0.088, score: 52, volRef: 0.026, status: "watch", reason: "阶段偏弱，继续观望" },
    /* 5. 海外综合 */
    { id: "159696", track: "海外综合", name: "纳指", code: "159696.SZ", stage: "up", changePct: 0.224, score: 95, volRef: 0.017, status: "selected", reason: "同组综合评分居首，入选本期执行清单" },
    { id: "513500", track: "海外综合", name: "标普500", code: "513500.SH", stage: "up", changePct: 0.198, score: 90, volRef: 0.013, status: "runner_up", reason: "符合观察条件，同组排序略次于纳指" },
    { id: "513880", track: "海外综合", name: "日经", code: "513880.SH", stage: "up", changePct: 0.162, score: 73, volRef: 0.016, status: "cooling", reason: "处于风控冷静期，下期恢复评估" },
    /* 6. 贵金属 */
    { id: "518850", track: "贵金属", name: "黄金", code: "518850.SH", stage: "up", changePct: 0.118, score: 66, volRef: 0.011, status: "watch", reason: "指标接近阈值，暂列观察" },
    /* 7. 资源 */
    { id: "515220", track: "资源", name: "煤炭", code: "515220.SH", stage: "down", changePct: 0.038, score: 36, volRef: 0.017, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "512400", track: "资源", name: "有色", code: "512400.SH", stage: "down", changePct: 0.092, score: 50, volRef: 0.021, status: "watch", reason: "阶段偏弱，继续观望" },
    /* 8. 新能源 */
    { id: "516160", track: "新能源", name: "新能源", code: "516160.SH", stage: "down", changePct: 0.104, score: 54, volRef: 0.024, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "516780", track: "新能源", name: "稀土", code: "516780.SH", stage: "down", changePct: 0.112, score: 57, volRef: 0.027, status: "watch", reason: "阶段偏弱，继续观望" },
    /* 9. 宽基 */
    { id: "512100", track: "宽基", name: "中证1000", code: "512100.SH", stage: "down", changePct: 0.095, score: 55, volRef: 0.019, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "513600", track: "宽基", name: "恒生指数", code: "513600.SH", stage: "down", changePct: 0.081, score: 49, volRef: 0.021, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "159741", track: "宽基", name: "恒生科技", code: "159741.SZ", stage: "down", changePct: 0.126, score: 61, volRef: 0.026, status: "watch", reason: "指标接近阈值，暂列观察" },
    /* 10. 红利低波 */
    { id: "561580", track: "红利低波", name: "央企红利", code: "561580.SH", stage: "up", changePct: 0.184, score: 92, volRef: 0.009, status: "selected", reason: "同组综合评分居首，入选本期执行清单" },
    { id: "511380", track: "红利低波", name: "中证转债", code: "511380.SH", stage: "up", changePct: 0.094, score: 63, volRef: 0.007, status: "watch", reason: "指标接近阈值，暂列观察" }
  ];

  /* 4 个典型 UI 状态演示场景（全部使用脱敏演示数值） */
  const SCENARIOS = {
    build: {
      key: "build",
      labelEx: "执行日 · 批量建仓与回填",
      labelAbs: "周期执行日 · 批量配额",
      decisionDate: "2026-11-30",
      execDate: "2026-12-01",
      phase: "exec_day", // prep_remind | exec_day | zero_signal
      cashflow: 10000,
      prevReturn: 2500,
      idleCash: 5000,
      mockRelease: 5000,
      refMetric: null,
      curMetric: 0.180,
      posCoef: 1.00,
      adjCoef: 1.00,
      fundsReady: true,
      selectedRows: DEMO_SELECTED,
      riskAlerts: [],
      safeSummary: { holdingCount: 5, minMarginPct: 0.056, closestLot: "2026-10-芯片" }
    },
    prep: {
      key: "prep",
      labelEx: "备资窗口 · 资金就绪确认",
      labelAbs: "前置备资提醒态",
      decisionDate: "2026-12-30",
      execDate: "2027-01-04",
      phase: "prep_remind",
      cashflow: 10000,
      prevReturn: 0,
      idleCash: 6000,
      mockRelease: 4000,
      refMetric: 0.150,
      curMetric: 0.175,
      posCoef: 0.85,
      adjCoef: 1.00,
      fundsReady: false,
      selectedRows: DEMO_SELECTED,
      riskAlerts: [],
      safeSummary: { holdingCount: 6, minMarginPct: 0.068, closestLot: "2026-11-芯片" }
    },
    stop: {
      key: "stop",
      labelEx: "风控触发 · 预警处置与回填",
      labelAbs: "风控触发态 · 退出处置",
      decisionDate: "2026-12-16",
      execDate: "2026-12-17",
      phase: "exec_day",
      cashflow: 10000,
      prevReturn: 2500,
      idleCash: 5000,
      mockRelease: 5000,
      refMetric: 0.150,
      curMetric: 0.180,
      posCoef: 0.85,
      adjCoef: 0.90,
      fundsReady: true,
      selectedRows: DEMO_SELECTED,
      riskAlerts: [
        {
          lotId: "2026-10-家电",
          etfId: "159996",
          name: "家电",
          code: "159996.SZ",
          shares: 5000,
          buyPrice: 1.410,
          peakPrice: 1.542,
          riskLine: 1.388,
          closePrice: 1.372,
          fillPrice: 1.372,
          drawdownFromPeak: -0.110,
          confirmed: false
        }
      ],
      safeSummary: { holdingCount: 6, minMarginPct: 0.035, closestLot: "2026-11-银行" }
    },
    zero: {
      key: "zero",
      labelEx: "N = 0 · 无信号空仓态",
      labelAbs: "无信号空仓态（N = 0）",
      decisionDate: "2026-11-30",
      execDate: "2026-12-01",
      phase: "zero_signal",
      cashflow: 10000,
      prevReturn: 0,
      idleCash: 15000,
      mockRelease: 0,
      refMetric: 0.150,
      curMetric: null,
      posCoef: 1.00,
      adjCoef: 1.00,
      fundsReady: false,
      selectedRows: [],
      riskAlerts: [],
      safeSummary: { holdingCount: 2, minMarginPct: 0.089, closestLot: "2026-09-黄金" }
    }
  };

  function createStore(initialScenario) {
    let scenarioKey = SCENARIOS[initialScenario] ? initialScenario : "build";
    let state = cloneScenario(scenarioKey);

    function cloneScenario(key) {
      const sc = SCENARIOS[key] || SCENARIOS.build;
      return {
        scenarioKey: sc.key,
        decisionDate: sc.decisionDate,
        execDate: sc.execDate,
        phase: sc.phase,
        cashflow: sc.cashflow,
        prevReturn: sc.prevReturn,
        idleCash: sc.idleCash,
        mockRelease: sc.mockRelease,
        refMetric: sc.refMetric,
        curMetric: sc.curMetric,
        posCoef: sc.posCoef,
        adjCoef: sc.adjCoef,
        fundsReady: sc.fundsReady,
        committed: false,
        commitTime: null,
        note: "",
        rows: sc.selectedRows.map((r) => ({
          id: r.id,
          track: r.track,
          name: r.name,
          code: r.code,
          refPrice: r.refPrice,
          entryPrice: r.refPrice,
          edited: false,
          volRef: r.volRef,
          weight: r.weight
        })),
        riskAlerts: sc.riskAlerts.map((a) => Object.assign({}, a)),
        safeSummary: Object.assign({}, sc.safeSummary)
      };
    }

    function compute() {
      const N = state.rows.length;
      const confirmedProceeds = state.riskAlerts
        .filter((a) => a.confirmed)
        .reduce((s, a) => s + Math.round(a.shares * a.fillPrice), 0);

      const effectiveReturn = state.prevReturn + confirmedProceeds;

      /* 演示用基础汇总算术（实际预算与调节系数由后端策略服务计算下发） */
      const poolRelease = N > 0 ? Math.min(state.idleCash, state.mockRelease) : 0;
      const budget = N > 0 ? state.cashflow + poolRelease : 0;
      const actualInvest = N > 0 ? Math.round(budget * state.posCoef) : 0;

      /* 通用前端算术联动：金额 = 实际投入 × 目标权重；份额按 100 股/手向下取整 */
      let totalTargetAmt = 0;
      let totalPaid = 0;
      let editedCount = 0;

      const computedRows = state.rows.map((r) => {
        const allocAmt = Math.round(actualInvest * r.weight);
        const price = r.entryPrice > 0 ? r.entryPrice : r.refPrice;
        const targetShares = price > 0 ? Math.round(allocAmt / price) : 0;
        const lotShares = Math.floor(targetShares / 100) * 100;
        const paidAmt = Math.round(lotShares * price);
        const priceDiffPct = r.refPrice > 0 ? (price - r.refPrice) / r.refPrice : 0;

        totalTargetAmt += allocAmt;
        totalPaid += paidAmt;
        if (r.edited) editedCount += 1;

        return Object.assign({}, r, {
          allocAmt,
          targetShares,
          lotShares,
          paidAmt,
          priceDiffPct,
          batchId: state.execDate.slice(0, 7) + "-" + r.name
        });
      });

      const remainCash = Math.max(0, actualInvest - totalPaid);
      const pendingStops = state.riskAlerts.filter((a) => !a.confirmed).length;

      const selectedIds = new Set(state.rows.map((r) => r.id));
      const cooledIds = new Set(state.riskAlerts.filter((a) => a.confirmed).map((a) => a.etfId));
      const allSignals = DEMO_ALL_SIGNALS.map((it) => {
        if (cooledIds.has(it.id)) {
          return Object.assign({}, it, { status: "cooling", reason: "已确认风控退出，进入冷静期观察" });
        }
        if (N === 0 && (it.status === "selected" || it.status === "runner_up")) {
          return Object.assign({}, it, { stage: "down", changePct: 0.068, score: 45, status: "watch", reason: "本期暂无满足入场条件的标的" });
        }
        if (selectedIds.has(it.id)) {
          return Object.assign({}, it, { status: "selected" });
        }
        return it;
      });

      return {
        scenarioKey: state.scenarioKey,
        decisionDate: state.decisionDate,
        execDate: state.execDate,
        phase: state.phase,
        cashflow: state.cashflow,
        prevReturn: effectiveReturn,
        idleCash: state.idleCash,
        poolRelease,
        signalCount: N,
        refMetric: state.refMetric,
        curMetric: state.curMetric,
        posCoef: state.posCoef,
        adjCoef: state.adjCoef,
        budget,
        actualInvest,
        totalTargetAmt,
        totalPaid,
        remainCash,
        editedCount,
        fundsReady: state.fundsReady,
        committed: state.committed,
        commitTime: state.commitTime,
        note: state.note,
        rows: computedRows,
        riskAlerts: state.riskAlerts.map((a) => Object.assign({}, a, {
          estProceeds: Math.round(a.shares * a.fillPrice),
          pnlPct: (a.fillPrice - a.buyPrice) / a.buyPrice
        })),
        pendingStops,
        safeSummary: state.safeSummary,
        allSignals
      };
    }

    return {
      SCENARIOS,
      loadScenario(key) {
        scenarioKey = SCENARIOS[key] ? key : "build";
        state = cloneScenario(scenarioKey);
        return compute();
      },
      setCashflow(val) {
        const n = Math.max(0, Math.round(Number(val) || 0));
        state.cashflow = n;
        return compute();
      },
      setEntryPrice(etfId, nextPrice) {
        const row = state.rows.find((r) => r.id === etfId);
        if (!row) return compute();
        const p = Number(nextPrice);
        if (p > 0 && Number.isFinite(p)) {
          row.entryPrice = Number(p.toFixed(4));
          row.edited = Math.abs(row.entryPrice - row.refPrice) > 0.00005;
        }
        return compute();
      },
      resetEntryPrices() {
        state.rows.forEach((r) => {
          r.entryPrice = r.refPrice;
          r.edited = false;
        });
        return compute();
      },
      toggleFundsReady() {
        state.fundsReady = !state.fundsReady;
        return compute();
      },
      setStopFillPrice(lotId, price) {
        const al = state.riskAlerts.find((a) => a.lotId === lotId);
        const p = Number(price);
        if (al && p > 0 && Number.isFinite(p)) {
          al.fillPrice = Number(p.toFixed(4));
        }
        return compute();
      },
      confirmStopAlert(lotId) {
        const al = state.riskAlerts.find((a) => a.lotId === lotId);
        if (al) al.confirmed = true;
        return compute();
      },
      undoStopAlert(lotId) {
        const al = state.riskAlerts.find((a) => a.lotId === lotId);
        if (al) al.confirmed = false;
        return compute();
      },
      setNote(txt) {
        state.note = String(txt || "");
      },
      commitExecution() {
        const now = new Date();
        state.committed = true;
        state.commitTime = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
        return compute();
      },
      uncommitExecution() {
        state.committed = false;
        state.commitTime = null;
        return compute();
      },
      compute
    };
  }

  function fmtMoney(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return Math.round(v).toLocaleString("zh-CN");
  }

  function fmtPrice(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return Number(v).toFixed(3);
  }

  function fmtPct(v, d) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    const digits = d === undefined ? 1 : d;
    return (v * 100).toFixed(digits) + "%";
  }

  window.PPBModules.decisionEngine = {
    SCENARIOS,
    createStore,
    fmtMoney,
    fmtPrice,
    fmtPct
  };
})();

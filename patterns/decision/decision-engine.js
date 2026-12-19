/* 05 决策工作 · 演示态数据存储（Mock Data Store · 零 DOM 依赖）
 * 暴露：window.PPBModules.decisionEngine
 * 架构边界说明：
 * - 真实生产环境中，标的筛选、目标权重、仓位系数与风控预警均由后端策略服务计算并下发；
 * - 本文件仅作为前端交互模式的演示数据源，使用静态预设权重与脱敏示例数值，
 *   在前端仅保留通用基础算术联动（预算汇总、双层流动性现金/债券拆解与缺口测算、勾选/调额、按手取整、买卖手续费核算、手动清仓与分红回流联动），
 *   不包含任何真实交易策略算法或实盘参数。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  /* 偏离原因标签（用于月度决策跳过或微调金额时留痕，后续供策略评估区分「资金约束/流程摩擦」与「主观判断」） */
  const DEVIATION_REASONS = [
    { key: "cash_limit", label: "资金不足跳过", layer: "funds" },
    { key: "subjective", label: "主动减仓/增配", layer: "subjective" },
    { key: "exec_delay", label: "执行顺延", layer: "friction" },
    { key: "rule_adjust", label: "规则微调", layer: "subjective" }
  ];

  function getDeviationLabel(key) {
    const found = DEVIATION_REASONS.find((r) => r.key === key);
    return found ? found.label : "";
  }

  /* 演示态默认费率估算（万 1，最低 0.20 元；实盘成交后支持原地改填交割单真实手续费） */
  function estimateFee(grossAmt) {
    if (!grossAmt || grossAmt <= 0) return 0;
    return Math.max(0.2, Math.round(grossAmt * 0.0001 * 100) / 100);
  }

  /* 演示态选中标的（保留公开市场常见 ETF 名称与参考价以呈现真实视觉效果；权重为前端演示用静态预设值） */
  const DEMO_SELECTED = [
    { id: "516310", track: "金融地产", name: "银行", code: "516310.SH", refPrice: 1.494, volRef: 0.012, weight: 0.25 },
    { id: "512010", track: "医药", name: "医药龙头", code: "512010.SH", refPrice: 0.387, volRef: 0.015, weight: 0.20 },
    { id: "516350", track: "科技", name: "芯片", code: "516350.SH", refPrice: 1.350, volRef: 0.028, weight: 0.15 },
    { id: "159696", track: "海外综合", name: "纳指", code: "159696.SZ", refPrice: 2.016, volRef: 0.017, weight: 0.20 },
    { id: "561580", track: "红利低波", name: "央企红利", code: "561580.SH", refPrice: 1.288, volRef: 0.009, weight: 0.20 }
  ];

  /* 演示态在途持仓批次（用于「+ 手动清仓 / 减仓」选择器） */
  const DEMO_HOLDING_LOTS = [
    { lotId: "2026-11-银行", etfId: "516310", name: "银行", code: "516310.SH", totalShares: 5000, buyPrice: 1.450, peakPrice: 1.520, refPrice: 1.494 },
    { lotId: "2026-10-芯片", etfId: "516350", name: "芯片", code: "516350.SH", totalShares: 3000, buyPrice: 1.290, peakPrice: 1.410, refPrice: 1.350 },
    { lotId: "2026-10-央企红利", etfId: "561580", name: "央企红利", code: "561580.SH", totalShares: 6000, buyPrice: 1.260, peakPrice: 1.310, refPrice: 1.288 },
    { lotId: "2026-11-医药龙头", etfId: "512010", name: "医药龙头", code: "512010.SH", totalShares: 8000, buyPrice: 0.375, peakPrice: 0.398, refPrice: 0.387 },
    { lotId: "2026-10-家电", etfId: "159996", name: "家电", code: "159996.SZ", totalShares: 5000, buyPrice: 1.410, peakPrice: 1.542, refPrice: 1.372 }
  ];

  /* 全池状态演示快照（用于页签 2「全池筛选总览」，状态与说明均为前端演示占位） */
  const DEMO_ALL_SIGNALS = [
    { id: "516310", track: "金融地产", name: "银行", code: "516310.SH", stage: "up", changePct: 0.242, score: 94, volRef: 0.012, status: "selected", reason: "同组综合评分居首，入选本期执行清单" },
    { id: "515010", track: "金融地产", name: "券商", code: "515010.SH", stage: "up", changePct: 0.168, score: 78, volRef: 0.024, status: "runner_up", reason: "符合观察条件，同组排序次于银行" },
    { id: "512200", track: "金融地产", name: "房地产", code: "512200.SH", stage: "down", changePct: 0.054, score: 42, volRef: 0.027, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "510150", track: "消费", name: "消费综合", code: "510150.SH", stage: "down", changePct: 0.072, score: 48, volRef: 0.016, status: "watch", reason: "未满足触发条件，继续观望" },
    { id: "159996", track: "消费", name: "家电", code: "159996.SZ", stage: "up", changePct: 0.155, score: 74, volRef: 0.015, status: "cooling", reason: "处于风控冷静期，本期暂缓" },
    { id: "512690", track: "消费", name: "白酒", code: "512690.SH", stage: "down", changePct: 0.045, score: 39, volRef: 0.019, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "512010", track: "医药", name: "医药龙头", code: "512010.SH", stage: "up", changePct: 0.196, score: 88, volRef: 0.015, status: "selected", reason: "同组综合评分居首，入选本期执行清单" },
    { id: "512290", track: "医药", name: "生物医药", code: "512290.SH", stage: "up", changePct: 0.142, score: 71, volRef: 0.018, status: "runner_up", reason: "符合观察条件，同组排序次于医药龙头" },
    { id: "560080", track: "医药", name: "中药", code: "560080.SH", stage: "down", changePct: 0.061, score: 45, volRef: 0.013, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "516350", track: "科技", name: "芯片", code: "516350.SH", stage: "up", changePct: 0.285, score: 91, volRef: 0.028, status: "selected", reason: "同组综合评分居首，入选本期执行清单" },
    { id: "515000", track: "科技", name: "科技龙头", code: "515000.SH", stage: "up", changePct: 0.194, score: 79, volRef: 0.023, status: "runner_up", reason: "符合观察条件，同组排序次于芯片" },
    { id: "512720", track: "科技", name: "计算机", code: "512720.SH", stage: "down", changePct: 0.088, score: 52, volRef: 0.026, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "159696", track: "海外综合", name: "纳指", code: "159696.SZ", stage: "up", changePct: 0.224, score: 95, volRef: 0.017, status: "selected", reason: "同组综合评分居首，入选本期执行清单" },
    { id: "513500", track: "海外综合", name: "标普500", code: "513500.SH", stage: "up", changePct: 0.198, score: 90, volRef: 0.013, status: "runner_up", reason: "符合观察条件，同组排序略次于纳指" },
    { id: "513880", track: "海外综合", name: "日经", code: "513880.SH", stage: "up", changePct: 0.162, score: 73, volRef: 0.016, status: "cooling", reason: "处于风控冷静期，下期恢复评估" },
    { id: "518850", track: "贵金属", name: "黄金", code: "518850.SH", stage: "up", changePct: 0.118, score: 66, volRef: 0.011, status: "watch", reason: "指标接近阈值，暂列观察" },
    { id: "515220", track: "资源", name: "煤炭", code: "515220.SH", stage: "down", changePct: 0.038, score: 36, volRef: 0.017, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "512400", track: "资源", name: "有色", code: "512400.SH", stage: "down", changePct: 0.092, score: 50, volRef: 0.021, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "516160", track: "新能源", name: "新能源", code: "516160.SH", stage: "down", changePct: 0.104, score: 54, volRef: 0.024, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "516780", track: "新能源", name: "稀土", code: "516780.SH", stage: "down", changePct: 0.112, score: 57, volRef: 0.027, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "512100", track: "宽基", name: "中证1000", code: "512100.SH", stage: "down", changePct: 0.095, score: 55, volRef: 0.019, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "513600", track: "宽基", name: "恒生指数", code: "513600.SH", stage: "down", changePct: 0.081, score: 49, volRef: 0.021, status: "watch", reason: "阶段偏弱，继续观望" },
    { id: "159741", track: "宽基", name: "恒生科技", code: "159741.SZ", stage: "down", changePct: 0.126, score: 61, volRef: 0.026, status: "watch", reason: "指标接近阈值，暂列观察" },
    { id: "561580", track: "红利低波", name: "央企红利", code: "561580.SH", stage: "up", changePct: 0.184, score: 92, volRef: 0.009, status: "selected", reason: "同组综合评分居首，入选本期执行清单" },
    { id: "511380", track: "红利低波", name: "中证转债", code: "511380.SH", stage: "up", changePct: 0.094, score: 63, volRef: 0.007, status: "watch", reason: "指标接近阈值，暂列观察" }
  ];

  /* 4 个典型 UI 状态演示场景（全部使用脱敏演示数值；待配现金池拆为活期现金 + 停泊债券） */
  const SCENARIOS = {
    stop: {
      key: "stop",
      labelEx: "含清仓处置 · 建仓与退出同屏",
      labelAbs: "风控触发态 · 退出与配额同屏",
      decisionDate: "2026-11-30",
      execDate: "2026-12-01",
      phase: "exec_day",
      cashflow: 10000,
      prevExitReturn: 2500,
      dividendReturn: 420,
      liquidCash: 2000,
      bondCash: 3000,
      mockRelease: 5000,
      refMetric: 0.150,
      curMetric: 0.180,
      posCoef: 1.00,
      adjCoef: 1.00,
      fundsReady: true,
      selectedRows: DEMO_SELECTED,
      riskAlerts: [
        {
          lotId: "2026-10-家电",
          etfId: "159996",
          name: "家电",
          code: "159996.SZ",
          kind: "risk",
          totalShares: 5000,
          shares: 5000,
          buyPrice: 1.410,
          peakPrice: 1.542,
          riskLine: 1.388,
          closePrice: 1.372,
          fillPrice: 1.372,
          firstSignalDate: "2026-11-27",
          overdueDays: 2,
          rebounded: false,
          customFee: null,
          confirmed: false
        }
      ],
      safeSummary: { holdingCount: 5, minMarginPct: 0.042, closestLot: "2026-11-银行" }
    },
    build: {
      key: "build",
      labelEx: "仅建仓 · 风控常态收折",
      labelAbs: "常规执行日 · 风控常态收折",
      decisionDate: "2026-11-30",
      execDate: "2026-12-01",
      phase: "exec_day",
      cashflow: 10000,
      prevExitReturn: 2500,
      dividendReturn: 420,
      liquidCash: 2000,
      bondCash: 3000,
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
      labelEx: "备资窗口 · 债券变现补差",
      labelAbs: "前置备资提醒态",
      decisionDate: "2026-12-30",
      execDate: "2027-01-04",
      phase: "prep_remind",
      cashflow: 10000,
      prevExitReturn: 0,
      dividendReturn: 310,
      liquidCash: 1000,
      bondCash: 5000,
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
    zero: {
      key: "zero",
      labelEx: "N = 0 · 无信号空仓态",
      labelAbs: "无信号空仓态（N = 0）",
      decisionDate: "2026-11-30",
      execDate: "2026-12-01",
      phase: "zero_signal",
      cashflow: 10000,
      prevExitReturn: 0,
      dividendReturn: 260,
      liquidCash: 9000,
      bondCash: 6000,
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
    let scenarioKey = SCENARIOS[initialScenario] ? initialScenario : "stop";
    let state = cloneScenario(scenarioKey);

    function cloneScenario(key) {
      const sc = SCENARIOS[key] || SCENARIOS.stop;
      return {
        scenarioKey: sc.key,
        decisionDate: sc.decisionDate,
        execDate: sc.execDate,
        phase: sc.phase,
        cashflow: sc.cashflow,
        prevExitReturn: sc.prevExitReturn,
        dividendReturn: sc.dividendReturn,
        extraDividend: 0,
        dividendLogs: sc.dividendReturn > 0
          ? [{ name: "央企红利 (561580)", amount: sc.dividendReturn, date: sc.decisionDate.slice(0, 8) + "18" }]
          : [],
        liquidCash: sc.liquidCash,
        bondCash: sc.bondCash,
        bondLogs: [],
        mockRelease: sc.mockRelease,
        refMetric: sc.refMetric,
        curMetric: sc.curMetric,
        posCoef: sc.posCoef,
        adjCoef: sc.adjCoef,
        fundsReady: sc.fundsReady,
        stage: "draft", // draft（试算） | staged（待确认预填单·同晚可覆盖） | filled（本月已成交锁定）
        stagedAt: null,
        backfillMonth: null,
        origDecisionDate: sc.decisionDate,
        origExecDate: sc.execDate,
        committed: false,
        commitTime: null,
        committedSnapshot: null,
        lastCommittedTradeIds: [],
        note: "",
        rows: sc.selectedRows.map((r) => ({
          id: r.id,
          track: r.track,
          name: r.name,
          code: r.code,
          refPrice: r.refPrice,
          entryPrice: r.refPrice,
          priceEdited: false,
          included: true,
          customAmt: null,
          amtEdited: false,
          customFee: null,
          feeEdited: false,
          deviationTag: null,
          volRef: r.volRef,
          weight: r.weight
        })),
        riskAlerts: sc.riskAlerts.map((a) => Object.assign({}, a)),
        safeSummary: Object.assign({}, sc.safeSummary)
      };
    }

    function computeRaw() {
      const N = state.rows.length;

      const computedExits = state.riskAlerts.map((a) => {
        const gross = a.shares * a.fillPrice;
        const sellFee = a.customFee !== null && a.customFee !== undefined ? a.customFee : estimateFee(gross);
        const netProceeds = Math.max(0, Number((gross - sellFee).toFixed(2)));
        const costBasis = a.shares * a.buyPrice;
        const pnlAmt = Number((netProceeds - costBasis).toFixed(2));
        const pnlPct = costBasis > 0 ? pnlAmt / costBasis : 0;
        const isPartial = a.totalShares && a.shares < a.totalShares;
        const stickyRebounded = a.kind === "risk" && Boolean(a.rebounded || (a.firstSignalDate && a.riskLine && a.closePrice >= a.riskLine));
        return Object.assign({}, a, {
          sellFee,
          feeEdited: a.customFee !== null && a.customFee !== undefined,
          grossProceeds: Number(gross.toFixed(2)),
          netProceeds,
          pnlAmt,
          pnlPct,
          isPartial,
          stickyRebounded
        });
      });

      const confirmedExitProceeds = computedExits
        .filter((a) => a.confirmed)
        .reduce((s, a) => s + a.netProceeds, 0);

      const pendingExitEstProceeds = Math.round(
        computedExits
          .filter((a) => !a.confirmed && a.kind === "risk")
          .reduce((s, a) => s + a.netProceeds, 0)
      );

      const exitReturnTotal = Math.round(state.prevExitReturn + confirmedExitProceeds);
      const dividendTotal = Math.round(state.dividendReturn + state.extraDividend);
      const combinedReturn = exitReturnTotal + dividendTotal;

      /* 待配现金池总计 = 活期现金（立即可买）+ 停泊债券（需提前变现） */
      const liquidCash = Math.round(state.liquidCash);
      const bondCash = Math.round(state.bondCash);
      const idleCash = liquidCash + bondCash;

      /* 演示用基础汇总算术（实际预算与调节系数由后端策略服务计算下发；补录分红实时并入可用预算） */
      const poolRelease = N > 0 ? Math.min(idleCash, state.mockRelease) : 0;
      const budget = N > 0 ? state.cashflow + poolRelease + state.extraDividend : 0;
      const actualInvest = N > 0 ? Math.round(budget * state.posCoef) : 0;

      /* 通用前端算术联动：勾选/调额/成交价/手续费实时重算 */
      let totalTargetAmt = 0;
      let totalPaid = 0;
      let totalBuyFee = 0;
      let includedCount = 0;
      let excludedCount = 0;
      let hasManualEdits = false;
      let deviatedCount = 0;

      const computedRows = state.rows.map((r) => {
        const suggestedAmt = Math.round(actualInvest * r.weight);
        const active = Boolean(r.included);
        const allocAmt = active ? (r.customAmt !== null ? r.customAmt : suggestedAmt) : 0;
        const price = r.entryPrice > 0 ? r.entryPrice : r.refPrice;
        const targetShares = active && price > 0 ? Math.round(allocAmt / price) : 0;
        const lotShares = active ? Math.floor(targetShares / 100) * 100 : 0;
        const paidAmt = active ? Number((lotShares * price).toFixed(2)) : 0;
        const buyFee = active && lotShares > 0
          ? (r.customFee !== null ? r.customFee : estimateFee(paidAmt))
          : 0;
        const rowOutlay = Number((paidAmt + buyFee).toFixed(2));
        const priceDiffPct = r.refPrice > 0 ? (price - r.refPrice) / r.refPrice : 0;
        const isDeviated = !active || (r.amtEdited && Math.abs(allocAmt - suggestedAmt) >= 100);
        const deviationTag = isDeviated ? (r.deviationTag || (active ? "subjective" : "cash_limit")) : null;
        const deviationLabel = deviationTag ? getDeviationLabel(deviationTag) : "";

        if (active) {
          includedCount += 1;
          totalTargetAmt += allocAmt;
          totalPaid += paidAmt;
          totalBuyFee += buyFee;
        } else {
          excludedCount += 1;
        }
        if (isDeviated) deviatedCount += 1;
        if (!active || r.amtEdited || r.priceEdited || r.feeEdited) {
          hasManualEdits = true;
        }

        return Object.assign({}, r, {
          suggestedAmt,
          allocAmt,
          targetShares,
          lotShares,
          paidAmt,
          buyFee,
          rowOutlay,
          priceDiffPct,
          isDeviated,
          deviationTag,
          deviationLabel,
          batchId: state.execDate.slice(0, 7) + "-" + r.name
        });
      });

      totalPaid = Number(totalPaid.toFixed(2));
      totalBuyFee = Number(totalBuyFee.toFixed(2));
      const totalOutlay = Number((totalPaid + totalBuyFee).toFixed(2));
      const remainCash = Number((actualInvest - totalOutlay).toFixed(2));
      const overBudget = remainCash < -0.01;
      const overBudgetAmt = overBudget ? Math.abs(remainCash) : 0;

      /* 双层流动性缺口测算：当前立即可买活期现金 vs 本期实际所需资金（含 99% 现金安全帽估算） */
      const availLiquidCash = Math.round(state.cashflow + state.liquidCash + state.extraDividend + confirmedExitProceeds);
      const cashSafetyCap = Math.round((availLiquidCash + pendingExitEstProceeds + bondCash) * 0.99);
      const neededForExec = N > 0
        ? (excludedCount > 0 || hasManualEdits ? totalOutlay : actualInvest)
        : 0;
      const cashGap = Math.max(0, Math.ceil(neededForExec - availLiquidCash));

      const pendingStops = computedExits.filter((a) => !a.confirmed).length;

      const activeExitLotIds = new Set(state.riskAlerts.map((a) => a.lotId));
      const availableHoldingLots = DEMO_HOLDING_LOTS.filter((l) => !activeExitLotIds.has(l.lotId));

      const selectedIds = new Set(state.rows.filter((r) => r.included).map((r) => r.id));
      const cooledIds = new Set(computedExits.filter((a) => a.confirmed && a.kind === "risk").map((a) => a.etfId));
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
        backfillMonth: state.backfillMonth,
        phase: state.phase,
        stage: state.stage,
        stagedAt: state.stagedAt,
        cashflow: state.cashflow,
        ledgerSynced: Boolean(state.ledgerSynced),
        ledgerCashflow: state.ledgerCashflow !== undefined ? state.ledgerCashflow : state.cashflow,
        cashflowOverridden: Boolean(state.cashflowOverridden),
        exitReturnTotal,
        dividendTotal,
        prevReturn: combinedReturn,
        dividendLogs: state.dividendLogs.slice(),
        liquidCash,
        bondCash,
        idleCash,
        availLiquidCash,
        pendingExitEstProceeds,
        cashSafetyCap,
        cashGap,
        bondLogs: state.bondLogs.slice(),
        poolRelease,
        signalCount: N,
        includedCount,
        excludedCount,
        deviatedCount,
        hasManualEdits,
        refMetric: state.refMetric,
        curMetric: state.curMetric,
        posCoef: state.posCoef,
        adjCoef: state.adjCoef,
        budget,
        actualInvest,
        totalTargetAmt,
        totalPaid,
        totalBuyFee,
        totalOutlay,
        remainCash,
        overBudget,
        overBudgetAmt,
        fundsReady: state.fundsReady,
        committed: state.committed,
        commitTime: state.commitTime,
        note: state.note,
        rows: computedRows,
        riskAlerts: computedExits,
        availableHoldingLots,
        pendingStops,
        safeSummary: state.safeSummary,
        allSignals
      };
    }

    function compute() {
      const live = computeRaw();
      if (state.committed && state.committedSnapshot) {
        /* 冻结当期已成交锁定快照（预算/计划投入/配额明细不受扣款后现金池变动漂移），同时保持底部风控退出队列与实时联调鲜活 */
        return Object.assign({}, state.committedSnapshot, {
          committed: true,
          stage: "filled",
          commitTime: state.commitTime,
          riskAlerts: live.riskAlerts,
          availableHoldingLots: live.availableHoldingLots,
          pendingStops: live.pendingStops,
          pendingExitEstProceeds: live.pendingExitEstProceeds
        });
      }
      return live;
    }

    return {
      SCENARIOS,
      HOLDING_LOTS: DEMO_HOLDING_LOTS,
      loadScenario(key) {
        scenarioKey = SCENARIOS[key] ? key : "stop";
        state = cloneScenario(scenarioKey);
        return compute();
      },
      setCashflow(val) {
        const n = Math.max(0, Math.round(Number(val) || 0));
        state.cashflow = n;
        if (state.ledgerSynced) {
          state.cashflowOverridden = Math.abs(n - (state.ledgerCashflow || 0)) > 0.5;
        }
        return compute();
      },
      /* 从三账本资金总账同步本策略（策略 A）的周期流入、活期与停泊债余额 */
      syncFromLedger(snap) {
        if (!snap) return compute();
        state.ledgerSynced = true;
        if (snap.periodInflow !== undefined) {
          state.ledgerCashflow = Math.max(0, Math.round(Number(snap.periodInflow) || 0));
          if (!state.cashflowOverridden) {
            state.cashflow = state.ledgerCashflow;
          }
        }
        if (snap.liquidCash !== undefined) {
          state.liquidCash = Math.max(0, Number(snap.liquidCash) || 0);
        }
        if (snap.bondCash !== undefined) {
          state.bondCash = Math.max(0, Number(snap.bondCash) || 0);
        }
        if (snap.dividends !== undefined) {
          state.dividendReturn = Math.max(0, Number(snap.dividends) || 0);
        }
        return compute();
      },
      resetCashflowToLedger() {
        if (state.ledgerSynced && state.ledgerCashflow !== undefined) {
          state.cashflow = state.ledgerCashflow;
          state.cashflowOverridden = false;
        }
        return compute();
      },
      addDividend(etfName, amount, date) {
        const amt = Math.max(0, Number(amount) || 0);
        if (amt <= 0) return compute();
        state.extraDividend = Number((state.extraDividend + amt).toFixed(2));
        state.dividendLogs.unshift({
          name: String(etfName || "ETF 分红"),
          amount: amt,
          date: date || state.decisionDate
        });
        return compute();
      },
      /* 债券变现 → 活期现金（总池不变，提升立即可用流动性） */
      redeemBond(bondName, grossAmt, fee) {
        const raw = Math.max(0, Number(grossAmt) || 0);
        const actualGross = Math.min(state.bondCash, raw);
        if (actualGross <= 0) return compute();
        const f = Math.max(0, Number(fee) || 0);
        const net = Math.max(0, Number((actualGross - f).toFixed(2)));
        state.bondCash = Math.max(0, Number((state.bondCash - actualGross).toFixed(2)));
        state.liquidCash = Number((state.liquidCash + net).toFixed(2));
        state.bondLogs.unshift({
          type: "redeem",
          name: String(bondName || "低波债券 A"),
          gross: actualGross,
          fee: f,
          net,
          date: state.decisionDate
        });
        return compute();
      },
      /* 活期现金 → 停泊债券（闲置资金生息配置） */
      parkToBond(bondName, grossAmt, fee) {
        const raw = Math.max(0, Number(grossAmt) || 0);
        const actualGross = Math.min(state.liquidCash, raw);
        if (actualGross <= 0) return compute();
        const f = Math.max(0, Number(fee) || 0);
        const net = Math.max(0, Number((actualGross - f).toFixed(2)));
        state.liquidCash = Math.max(0, Number((state.liquidCash - actualGross).toFixed(2)));
        state.bondCash = Number((state.bondCash + net).toFixed(2));
        state.bondLogs.unshift({
          type: "park",
          name: String(bondName || "低波债券 A"),
          gross: actualGross,
          fee: f,
          net,
          date: state.decisionDate
        });
        return compute();
      },
      toggleRowIncluded(etfId) {
        const row = state.rows.find((r) => r.id === etfId);
        if (!row) return compute();
        row.included = !row.included;
        if (!row.included) {
          row.deviationTag = row.deviationTag || "cash_limit";
        } else if (!row.amtEdited) {
          row.deviationTag = null;
        }
        return compute();
      },
      setRowDeviationTag(etfId, tag) {
        const row = state.rows.find((r) => r.id === etfId);
        if (!row) return compute();
        row.deviationTag = tag || null;
        return compute();
      },
      redistributeChecked() {
        const snap = compute();
        const checked = state.rows.filter((r) => r.included);
        const wSum = checked.reduce((s, r) => s + r.weight, 0);
        if (!checked.length || wSum <= 0) return snap;
        checked.forEach((r) => {
          r.customAmt = Math.round(snap.actualInvest * (r.weight / wSum));
          r.amtEdited = true;
        });
        return compute();
      },
      setRowAllocAmt(etfId, nextAmt) {
        const row = state.rows.find((r) => r.id === etfId);
        if (!row) return compute();
        const a = Number(nextAmt);
        if (Number.isFinite(a) && a >= 0) {
          row.customAmt = Math.round(a);
          row.amtEdited = true;
          if (a > 0) row.included = true;
          if (!row.deviationTag) row.deviationTag = "subjective";
        }
        return compute();
      },
      setEntryPrice(etfId, nextPrice) {
        const row = state.rows.find((r) => r.id === etfId);
        if (!row) return compute();
        const p = Number(nextPrice);
        if (p > 0 && Number.isFinite(p)) {
          row.entryPrice = Number(p.toFixed(4));
          row.priceEdited = Math.abs(row.entryPrice - row.refPrice) > 0.00005;
        }
        return compute();
      },
      setBuyFee(etfId, nextFee) {
        const row = state.rows.find((r) => r.id === etfId);
        if (!row) return compute();
        const f = Number(nextFee);
        if (Number.isFinite(f) && f >= 0) {
          row.customFee = Number(f.toFixed(2));
          row.feeEdited = true;
        }
        return compute();
      },
      resetPlanOverrides() {
        state.rows.forEach((r) => {
          r.included = true;
          r.customAmt = null;
          r.amtEdited = false;
          r.entryPrice = r.refPrice;
          r.priceEdited = false;
          r.customFee = null;
          r.feeEdited = false;
          r.deviationTag = null;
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
      setStopSellFee(lotId, fee) {
        const al = state.riskAlerts.find((a) => a.lotId === lotId);
        const f = Number(fee);
        if (al && Number.isFinite(f) && f >= 0) {
          al.customFee = Number(f.toFixed(2));
        }
        return compute();
      },
      addManualExit(lotId, sellShares, fallbackLot) {
        const lot = DEMO_HOLDING_LOTS.find((l) => l.lotId === lotId) || (fallbackLot ? {
          lotId: fallbackLot.lotId,
          etfId: fallbackLot.etfId,
          name: fallbackLot.name,
          code: fallbackLot.code,
          totalShares: fallbackLot.shares || fallbackLot.totalShares || 1000,
          buyPrice: fallbackLot.buyPrice || 1,
          peakPrice: fallbackLot.peakPrice || fallbackLot.curPrice || 1,
          refPrice: fallbackLot.curPrice || fallbackLot.refPrice || 1
        } : null);
        if (!lot) return compute();
        if (state.riskAlerts.some((a) => a.lotId === lotId)) return compute();
        const rawShares = Number(sellShares) || lot.totalShares;
        const clamped = Math.max(100, Math.min(lot.totalShares, Math.floor(rawShares / 100) * 100 || 100));
        state.riskAlerts.push({
          lotId: lot.lotId,
          etfId: lot.etfId,
          name: lot.name,
          code: lot.code,
          kind: "manual",
          totalShares: lot.totalShares,
          shares: clamped,
          buyPrice: lot.buyPrice,
          peakPrice: lot.peakPrice,
          riskLine: null,
          closePrice: lot.refPrice,
          fillPrice: lot.refPrice,
          customFee: null,
          confirmed: false
        });
        return compute();
      },
      removeManualExit(lotId) {
        const idx = state.riskAlerts.findIndex((a) => a.lotId === lotId && a.kind === "manual" && !a.confirmed);
        if (idx !== -1) state.riskAlerts.splice(idx, 1);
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
      /* 两阶段流转 ①：暂存为「待确认预填单」（同晚支持反复重算覆盖，次日开盘成交后填价锁单） */
      stagePlan() {
        if (state.committed) return compute();
        const now = new Date();
        state.stage = "staged";
        state.stagedAt = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
        return compute();
      },
      /* 补建仓：切换指定补建月份与成交日期（用于漏月补建或历史月核对） */
      setBackfillMonth(ym, execDate) {
        if (state.committed) return compute();
        const m = String(ym || "").trim();
        if (!/^\d{4}-\d{2}$/.test(m)) return compute();
        state.backfillMonth = m;
        const [yStr, mStr] = m.split("-");
        const y = Number(yStr);
        const mo = Number(mStr);
        const prevDate = new Date(y, mo - 1, 0);
        const pY = prevDate.getFullYear();
        const pM = String(prevDate.getMonth() + 1).padStart(2, "0");
        const pD = String(prevDate.getDate()).padStart(2, "0");
        state.decisionDate = pY + "-" + pM + "-" + pD;
        state.execDate = execDate && /^\d{4}-\d{2}-\d{2}$/.test(execDate) ? execDate : (m + "-02");
        state.stage = "draft";
        state.stagedAt = null;
        return compute();
      },
      clearBackfillMonth() {
        if (state.committed) return compute();
        state.backfillMonth = null;
        state.decisionDate = state.origDecisionDate;
        state.execDate = state.origExecDate;
        return compute();
      },
      /* 日终行情同步回调：演示挂起止损标的次日反弹但依然锁定须平仓 */
      applyMarketSyncRebound(nextClose) {
        const al = state.riskAlerts.find((a) => a.lotId === "2026-10-家电" && !a.confirmed);
        if (al && Number(nextClose) > 0) {
          al.closePrice = Number(nextClose);
          al.fillPrice = Number(nextClose);
          al.overdueDays = (al.overdueDays || 2) + 1;
          al.rebounded = Boolean(al.riskLine && al.closePrice >= al.riskLine);
        }
        return compute();
      },
      /* 两阶段流转 ②：次日回填成交价后确认已成交并冻结快照，杜绝回写扣款后页面数字漂移 */
      commitExecution() {
        const now = new Date();
        const timeStr = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
        const snap = computeRaw();
        snap.committed = true;
        snap.stage = "filled";
        snap.commitTime = timeStr;
        snap.rows = snap.rows.map((r) => Object.assign({}, r));
        state.committed = true;
        state.stage = "filled";
        state.commitTime = timeStr;
        state.committedSnapshot = snap;
        return compute();
      },
      setLastCommittedTradeIds(ids) {
        state.lastCommittedTradeIds = Array.isArray(ids) ? ids.slice() : [];
      },
      uncommitExecution() {
        const prevIds = state.lastCommittedTradeIds ? state.lastCommittedTradeIds.slice() : [];
        state.committed = false;
        state.commitTime = null;
        state.committedSnapshot = null;
        state.stage = state.stagedAt ? "staged" : "draft";
        state.lastCommittedTradeIds = [];
        return { data: compute(), reversedTradeIds: prevIds };
      },
      compute
    };
  }

  function fmtMoney(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return Math.round(v).toLocaleString("zh-CN");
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
    return (v * 100).toFixed(digits) + "%";
  }

  window.PPBModules.decisionEngine = {
    SCENARIOS,
    HOLDING_LOTS: DEMO_HOLDING_LOTS,
    DEVIATION_REASONS,
    getDeviationLabel,
    estimateFee,
    createStore,
    fmtMoney,
    fmtFee,
    fmtPrice,
    fmtPct
  };
})();

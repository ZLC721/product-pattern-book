/* 策略 B · 趋势突破 v1.0（开仓审图 & 持仓管理）演示数据引擎（零 DOM 依赖）
 * 暴露：window.PPBModules.breakoutEngine
 * 架构边界说明：
 * - 公开仓库仅保留通用三栖框架（平台突破 / 中继突破 / 反转）、宏观阶段门控、评级调 1R、参考把关清单 + 默认全量影子基准与 100% 机械离场闭环；
 * - 180 根 K 线采用脱敏后的真实 A 股形态走势纹理（real-case-bars.js），不含任何实盘个股名单或私有公式。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const BASE_RISK_1R = 2000;
  const MIN_RISK_MULT = 0.5; // 单只标的最小风险底线 0.5R（可在系统设置维护）

  /* 策略 B v1.0 宏观门控：中继突破仅做通道（已剔除冰点） */
  const MACRO_STAGES = [
    { id: "channel", label: "通道", hsPos: "位于 150 日中轨与上轨之间", ma150Dir: "近 10 日中轨向上（mid10 ≥ 0）", desc: "平台突破与中继突破开火，反转静默", fires: ["platform", "relay"] },
    { id: "freezing", label: "冰点", hsPos: "跌破 150 日布林下轨", ma150Dir: "极端超卖冷市", desc: "平台突破与反转开火，中继突破静默", fires: ["platform", "reversal"] },
    { id: "downtrend", label: "阴跌", hsPos: "位于 150 日下轨与中轨之间", ma150Dir: "弱势下行震荡", desc: "仅反转开火，顺势突破静默", fires: ["reversal"] },
    { id: "ebbing", label: "退潮", hsPos: "位于 150 日中上轨之间", ma150Dir: "近 10 日中轨走弱（mid10 < 0）", desc: "全部新开仓静默，仅维护在途持仓", fires: [] },
    { id: "overheat", label: "过热", hsPos: "突破 150 日布林上轨之上", ma150Dir: "短线情绪偏离上轨", desc: "全部新开仓静默，防范追高回撤", fires: [] }
  ];

  /* 策略 B v1.0 统一次日限价：收盘 × 1.02（仅平台冰点保留开盘成交） */
  const SUB_STRATEGIES = {
    platform: { id: "platform", label: "平台突破", short: "平台", defaultRisk: BASE_RISK_1R, limitMult: 1.02, orderRule: "通道限价 收盘×1.02 / 冰点开盘买" },
    relay: { id: "relay", label: "中继突破", short: "中继", defaultRisk: BASE_RISK_1R, limitMult: 1.02, orderRule: "仅通道 · 次日限价 收盘×1.02" },
    reversal: { id: "reversal", label: "反转", short: "反转", defaultRisk: BASE_RISK_1R, limitMult: 1.02, orderRule: "冷市 · 次日限价 收盘×1.02" }
  };

  /* 参考评级调 R 档位（非硬锁，支持用户手改自定义金额） */
  const RISK_GRADES = [
    { id: "A", label: "A级 1.0R", short: "A级", mult: 1.0 },
    { id: "B", label: "B级 0.7R", short: "B级", mult: 0.7 },
    { id: "C", label: "C级 0.5R", short: "C级", mult: 0.5 }
  ];

  /* 参考把关清单默认标签（标签增删与释义维护统一在「系统设置 → 策略 B」，全量机器信号默认入影子账本） */
  const VISUAL_TAGS = [
    { id: "clean_shape", label: "形态干净", tone: "pos", desc: "整理收敛干净利落，无明显杂乱上下影线，突破阳线饱满" },
    { id: "sector_sync", label: "板块共振", tone: "pos", desc: "所属行业当日同步走强，非孤立个股偷袭" },
    { id: "hard_mine", label: "硬雷否决", tone: "warn", desc: "ST/立案/业绩暴雷/巨额减持/近期一字重组，或日均成交额 < 3000 万" },
    { id: "bg_pressure", label: "背景/压力", tone: "warn", desc: "左侧高位巨量派发、腰斩刚喘气，或突破位紧贴历史天量密集成交顶" },
    { id: "messy_shape", label: "形态杂乱", tone: "warn", desc: "钻越轨容差漏洞的乱影线、庄股画心电图或整理期天量滞涨" },
    { id: "crowd_pick", label: "拥挤择优", tone: "warn", desc: "单日信号扎堆或触发 0.5R 资金底线，主动淘汰相对较弱标的" }
  ];

  function unpackRealBars(code) {
    const lib = window.PPBModules && window.PPBModules.breakoutRealCases;
    if (!lib || !lib.cases || !lib.cases[code]) return null;
    const dates = lib.dates || [];
    const item = lib.cases[code];
    const total = (item.bars || []).length;
    const bars = (item.bars || []).map((row, idx) => ({
      date: dates[idx] || ("T-" + (total - 1 - idx)),
      o: row[0],
      h: row[1],
      l: row[2],
      c: row[3],
      v: row[4],
      ma20: row[5],
      ma60: row[6],
      ma120: row[7]
    }));
    return { entryPrice: item.entryPrice, anno: item.anno || {}, bars };
  }

  /* v1.0 小资金定仓：向下取整百股 FLOOR(risk / stopDist / 100) * 100，严格保证实际风险 <= 设定风险 */
  function calcRiskSizing(entryPrice, initStop, riskYuan, limitMult) {
    const r = Math.max(0, Number(riskYuan) || 0);
    const mult = Number(limitMult) > 0 ? Number(limitMult) : 1.02;
    const limitPrice = Number((entryPrice * mult).toFixed(2));
    const stopDist = Math.max(0.01, Number((entryPrice - initStop).toFixed(4)));
    const stopDistPct = entryPrice > 0 ? (stopDist / entryPrice) * 100 : 0;
    const shares = r > 0 ? Math.floor(r / stopDist / 100) * 100 : 0;
    const estCapital = Number((shares * limitPrice).toFixed(2));
    const estFee = shares > 0 ? Number(Math.max(1, estCapital * 0.00015).toFixed(2)) : 0;
    const actualRisk = Number((shares * stopDist).toFixed(2));
    return {
      riskYuan: r,
      limitPrice,
      stopDist: Number(stopDist.toFixed(2)),
      stopDistPct: Number(stopDistPct.toFixed(1)),
      shares,
      estCapital,
      estFee,
      actualRisk
    };
  }

  function createInitialSignals() {
    const defs = [
      {
        code: "603101.SH",
        name: "精密传动 A",
        sub: "platform",
        industry: "机械设备",
        ind60Pct: 8.4,
        fallbackEntry: 18.60,
        fallbackStop: 17.37,
        stopBasis: "20日均轨",
        summaryNote: "真实案例波形 · 66 根窄幅横盘（宽度 5.7%）尾部缩波后 1.56× 放量强阳起爆。"
      },
      {
        code: "603612.SH",
        name: "工业传感 H",
        sub: "platform",
        industry: "电子",
        ind60Pct: 10.6,
        fallbackEntry: 25.80,
        fallbackStop: 24.44,
        stopBasis: "20日均轨",
        summaryNote: "真实案例波形 · 75 根横盘多次测顶后尾部收敛，温和缩量（0.97×）实体突破上轨。"
      },
      {
        code: "300902.SZ",
        name: "光学模组 B",
        sub: "relay",
        industry: "有色金属",
        ind60Pct: 14.2,
        fallbackEntry: 37.50,
        fallbackStop: 34.17,
        stopBasis: "20日均轨",
        summaryNote: "真实案例波形 · 均线多头 A 段主升后 32 根缩波回撤 −16.6%，1.71× 放量突破前高枢轴。"
      },
      {
        code: "002804.SZ",
        name: "工控系统 D",
        sub: "reversal",
        industry: "电力设备",
        ind60Pct: -11.4,
        fallbackEntry: 18.50,
        fallbackStop: 16.74,
        stopBasis: "前日最低",
        summaryNote: "真实案例波形 · 44 根单边下跌（R² 0.95）+ 末 4 根 −6.9%/根 急跌后 98% 光头强阳反包。"
      },
      {
        code: "688403.SH",
        name: "新材设备 C",
        sub: "reversal",
        industry: "基础化工",
        ind60Pct: -9.8,
        fallbackEntry: 12.60,
        fallbackStop: 11.37,
        stopBasis: "前日最低",
        summaryNote: "真实案例波形 · 49 根持续下跌（R² 0.86）+ 末 4 根 −5.7%/根 加速杀跌后强阳反包前高。"
      }
    ];

    return defs.map((d) => {
      const real = unpackRealBars(d.code);
      const anno = real ? real.anno : {};
      return {
        code: d.code,
        name: d.name,
        sub: d.sub,
        industry: d.industry,
        ind60Pct: d.ind60Pct,
        signalDate: "2026-12-01",
        entryPrice: real ? real.entryPrice : d.fallbackEntry,
        initStop: anno.initStop || d.fallbackStop,
        stopBasis: anno.stopBasis || d.stopBasis,
        anno,
        summaryNote: d.summaryNote,
        bars: real ? real.bars : []
      };
    });
  }

  function createInitialHoldings() {
    return [
      {
        id: "B-603205",
        code: "603205.SH",
        name: "电力电子 E",
        sub: "platform",
        industry: "电力设备",
        entryDate: "2026-11-06",
        holdDays: 17,
        shares: 1800,
        avgCost: 14.90,
        firstEntryPrice: 14.90,
        initStop: 13.85,
        riskUnitR: 2000,
        curPrice: 16.18,
        curStop: 16.45,
        trailNote: "破上轨追昨高",
        addCount: 0,
        status: "stop_alert"
      },
      {
        id: "B-300811",
        code: "300811.SZ",
        name: "自动化装备 F",
        sub: "relay",
        industry: "机械设备",
        entryDate: "2026-11-12",
        holdDays: 13,
        shares: 1000,
        avgCost: 21.50,
        firstEntryPrice: 21.50,
        initStop: 19.60,
        riskUnitR: 2000,
        curPrice: 25.40,
        curStop: 23.10,
        trailNote: "已过保本闸",
        addCount: 0,
        status: "add_ready",
        addSuggestedShares: 800,
        addLimitPrice: 25.40
      },
      {
        id: "B-601822",
        code: "601822.SH",
        name: "海洋工程 G",
        sub: "platform",
        industry: "国防军工",
        entryDate: "2026-11-18",
        holdDays: 9,
        shares: 1200,
        avgCost: 19.20,
        firstEntryPrice: 19.20,
        initStop: 17.65,
        riskUnitR: 2000,
        curPrice: 20.35,
        curStop: 18.40,
        trailNote: "第 5 根起已抬",
        addCount: 0,
        status: "holding"
      }
    ];
  }

  function createStore() {
    let currentDate = "2026-12-01";
    let macroStageId = "channel";
    let baseRisk1R = BASE_RISK_1R;
    let minRiskMult = MIN_RISK_MULT;
    let cashPool = 72000;
    const signals = createInitialSignals();
    let holdings = createInitialHoldings();
    const visualTags = VISUAL_TAGS.map((t) => Object.assign({}, t));
    let ticketSeq = 200;

    function gradeRiskYuan(gradeId) {
      const g = RISK_GRADES.find((x) => x.id === gradeId) || RISK_GRADES[0];
      return Math.round((baseRisk1R * g.mult) / 100) * 100;
    }

    function getMinRiskYuan() {
      return Math.max(100, Math.round((baseRisk1R * minRiskMult) / 100) * 100);
    }

    const signalState = {};
    signals.forEach((s) => {
      signalState[s.code] = {
        grade: "A",
        riskYuan: gradeRiskYuan("A"),
        scaledRiskYuan: null, // 等比缩配后的临时单笔风险（null 表示未缩配）
        tags: [],
        decision: null, // null | { kind: "adopted" | "skipped", ticketId?, sizing?, grade?, tags? }
        note: ""
      };
    });

    function getEffectiveRisk(st) {
      return st.scaledRiskYuan !== null ? st.scaledRiskYuan : st.riskYuan;
    }

    function getLimitMult(sig, macro) {
      const subMeta = SUB_STRATEGIES[sig.sub] || SUB_STRATEGIES.platform;
      const isIceOpen = sig.sub === "platform" && macro.id === "freezing";
      return { subMeta, isIceOpen, limitMult: isIceOpen ? 1.0 : subMeta.limitMult };
    }

    function syncPendingOpenTicket(code) {
      const sig = signals.find((s) => s.code === code);
      const st = signalState[code];
      if (!sig || !st || !st.decision || st.decision.kind !== "adopted" || !st.decision.ticketId) return;
      const tk = tickets.find((t) => t.id === st.decision.ticketId);
      if (!tk || tk.status !== "pending") return;
      const macro = getMacro();
      const lm = getLimitMult(sig, macro);
      const effRisk = getEffectiveRisk(st);
      const sizing = calcRiskSizing(sig.entryPrice, sig.initStop, effRisk, lm.limitMult);
      const gradeTxt = st.grade === "custom" ? "自定" : (st.grade + "级");
      const effR = (effRisk / baseRisk1R).toFixed(2).replace(/\.00$/, ".0");
      tk.refPrice = lm.isIceOpen ? sig.entryPrice : sizing.limitPrice;
      tk.shares = sizing.shares;
      tk.riskYuan = sizing.riskYuan;
      tk.triggerText =
        gradeTxt + "采纳「" + lm.subMeta.short + "」· " +
        (lm.isIceOpen ? "冰点开盘买" : ("限价 ¥" + sizing.limitPrice.toFixed(2) + " (+2%)")) +
        (st.scaledRiskYuan !== null ? (" · 缩配 " + effR + "R (¥" + sizing.riskYuan.toLocaleString("zh-CN") + ")") : (" · 1R ¥" + sizing.riskYuan.toLocaleString("zh-CN")));
      st.decision.sizing = sizing;
    }

    let tickets = [
      {
        id: "TK-101",
        kind: "stop_exit",
        holdingId: "B-603205",
        code: "603205.SH",
        name: "电力电子 E",
        sub: "platform",
        triggerText: "开盘若 ≤ 止损 ¥16.45 先清仓不加仓（已触发上轨追昨高）",
        refPrice: 16.18,
        shares: 1800,
        riskYuan: 2000,
        status: "pending",
        execSnapshot: null
      },
      {
        id: "TK-102",
        kind: "add_pos",
        holdingId: "B-300811",
        code: "300811.SZ",
        name: "自动化装备 F",
        sub: "relay",
        triggerText: "四闸全过（保本/分母/上轨/释放）· 限价昨收 ¥25.40",
        refPrice: 25.40,
        shares: 800,
        riskYuan: 2000,
        status: "pending",
        execSnapshot: null
      }
    ];

    function getMacro() {
      return MACRO_STAGES.find((m) => m.id === macroStageId) || MACRO_STAGES[0];
    }

    function compute() {
      const macro = getMacro();
      const firedSet = new Set(macro.fires);

      const minRiskYuan = getMinRiskYuan();
      const enrichedSignals = signals.map((s) => {
        const st = signalState[s.code];
        const lm = getLimitMult(s, macro);
        const effRisk = getEffectiveRisk(st);
        const sizing = calcRiskSizing(s.entryPrice, s.initStop, effRisk, lm.limitMult);
        const linkedTicket = st.decision && st.decision.ticketId
          ? tickets.find((t) => t.id === st.decision.ticketId) || null
          : null;
        return Object.assign({}, s, {
          subLabel: lm.subMeta.label,
          subShort: lm.subMeta.short,
          orderRule: lm.isIceOpen ? "冰点 · 次日开盘无条件成交" : "次日限价 收盘×1.02（¥" + sizing.limitPrice.toFixed(2) + "）",
          isIceOpen: lm.isIceOpen,
          limitMult: lm.limitMult,
          fired: firedSet.has(s.sub),
          inShadowLedger: true, // 默认 100% 机器信号自动入影子账本（全量机械基准）
          grade: st.grade,
          gradeRiskYuan: st.riskYuan,
          riskYuan: effRisk,
          isScaled: st.scaledRiskYuan !== null,
          riskRatioR: Number((effRisk / baseRisk1R).toFixed(2)),
          sizing,
          tags: st.tags.slice(),
          decision: st.decision ? Object.assign({}, st.decision) : null,
          ticketStatus: linkedTicket ? linkedTicket.status : null,
          ticketSnapshot: linkedTicket && linkedTicket.execSnapshot ? Object.assign({}, linkedTicket.execSnapshot) : null
        });
      });

      const activeSignals = enrichedSignals.filter((s) => s.fired);
      const pendingSignalCount = activeSignals.filter((s) => !s.decision).length;
      const adoptedSignals = activeSignals.filter((s) => s.decision && s.decision.kind === "adopted");
      const pendingAdoptedSignals = adoptedSignals.filter((s) => !s.ticketStatus || s.ticketStatus === "pending");
      const skippedSignals = activeSignals.filter((s) => s.decision && s.decision.kind === "skipped");
      const adoptedCapitalTotal = Number(
        pendingAdoptedSignals.reduce((acc, s) => acc + (s.sizing ? s.sizing.estCapital : 0), 0).toFixed(2)
      );
      const adoptedRiskTotal = Number(
        pendingAdoptedSignals.reduce((acc, s) => acc + (s.riskYuan || 0), 0).toFixed(2)
      );
      const adoptedRTotal = Number((adoptedRiskTotal / baseRisk1R).toFixed(2));
      const adoptedReversalRTotal = Number(
        (pendingAdoptedSignals.filter((s) => s.sub === "reversal").reduce((acc, s) => acc + (s.riskYuan || 0), 0) / baseRisk1R).toFixed(2)
      );

      /* 资金约束与 0.5R 最小底线核算（仅统计待执行开仓票，避免重复扣减已成交持仓） */
      const remainingCash = Number((cashPool - adoptedCapitalTotal).toFixed(2));
      const cashShortfall = Math.max(0, Number((adoptedCapitalTotal - cashPool).toFixed(2)));
      const floorCaps = pendingAdoptedSignals.map((s) => calcRiskSizing(s.entryPrice, s.initStop, minRiskYuan, s.limitMult).estCapital);
      const floorCapitalTotal = Number(floorCaps.reduce((a, b) => a + b, 0).toFixed(2));
      const floorShortfall = Math.max(0, Number((floorCapitalTotal - cashPool).toFixed(2)));
      let needDropCount = 0;
      if (floorShortfall > 0) {
        const desc = floorCaps.slice().sort((a, b) => b - a);
        let rem = floorCapitalTotal;
        for (let i = 0; i < desc.length && rem > cashPool; i++) {
          rem = Number((rem - desc[i]).toFixed(2));
          needDropCount += 1;
        }
      }
      const isScaled = pendingAdoptedSignals.some((s) => s.isScaled);
      const allAtFloor = pendingAdoptedSignals.length > 0 && pendingAdoptedSignals.every((s) => s.riskYuan <= minRiskYuan);

      const softWarnings = [];
      if (adoptedReversalRTotal > 2.0) {
        softWarnings.push("今日拟开反转合计 " + adoptedReversalRTotal.toFixed(1) + "R（超 2R，注意同日大底共振同步回撤）");
      }

      const enrichedHoldings = holdings
        .filter((h) => h.shares > 0)
        .map((h) => {
          const subMeta = SUB_STRATEGIES[h.sub] || SUB_STRATEGIES.platform;
          const marketVal = Number((h.shares * h.curPrice).toFixed(2));
          const costVal = Number((h.shares * h.avgCost).toFixed(2));
          const pnlAmt = Number((marketVal - costVal).toFixed(2));
          const pnlPct = costVal > 0 ? (pnlAmt / costVal) * 100 : 0;
          const pnlR = h.riskUnitR > 0 ? pnlAmt / h.riskUnitR : 0;
          const distStopPct = h.curPrice > 0 ? ((h.curPrice - h.curStop) / h.curPrice) * 100 : 0;
          const breakeven = h.curStop >= h.avgCost;
          const openRiskYuan = breakeven ? 0 : Math.max(0, Number((h.shares * (h.avgCost - h.curStop)).toFixed(2)));
          return Object.assign({}, h, {
            subLabel: subMeta.label,
            subShort: subMeta.short,
            marketVal,
            costVal,
            pnlAmt,
            pnlPct: Number(pnlPct.toFixed(1)),
            pnlR: Number(pnlR.toFixed(2)),
            distStopPct: Number(distStopPct.toFixed(1)),
            breakeven,
            openRiskYuan
          });
        });

      const totalMv = Number(enrichedHoldings.reduce((s, h) => s + h.marketVal, 0).toFixed(2));
      const totalPnlAmt = Number(enrichedHoldings.reduce((s, h) => s + h.pnlAmt, 0).toFixed(2));
      const totalPnlR = Number(enrichedHoldings.reduce((s, h) => s + h.pnlR, 0).toFixed(2));
      const pendingTicketsCount = tickets.filter((t) => t.status === "pending").length;

      return {
        currentDate,
        baseRisk1R,
        minRiskMult,
        minRiskYuan,
        macro,
        subStrategies: Object.keys(SUB_STRATEGIES).map((k) => {
          const m = SUB_STRATEGIES[k];
          return Object.assign({}, m, { fired: firedSet.has(k) });
        }),
        visualTags: visualTags.map((t) => Object.assign({}, t)),
        cashPool: Number(cashPool.toFixed(2)),
        remainingCash,
        cashShortfall,
        floorCapitalTotal,
        floorShortfall,
        needDropCount,
        isScaled,
        allAtFloor,
        totalMv,
        totalAssets: Number((cashPool + totalMv).toFixed(2)),
        totalPnlAmt,
        totalPnlR,
        signals: activeSignals,
        allSignals: enrichedSignals,
        pendingSignalCount,
        adoptedCount: pendingAdoptedSignals.length,
        skippedCount: skippedSignals.length,
        shadowTotalCount: activeSignals.length, // 全量机器信号默认入影子账本
        adoptedCapitalTotal,
        adoptedRiskTotal,
        adoptedRTotal,
        adoptedReversalRTotal,
        softWarnings,
        tickets: tickets.map((t) => Object.assign({}, t)),
        pendingTicketsCount,
        holdings: enrichedHoldings
      };
    }

    function setCashPool(val) {
      cashPool = Math.max(0, Number(val) || 0);
      return { ok: true, data: compute() };
    }

    function setBaseRisk1R(val) {
      const next = Math.max(500, Math.round(Number(val) || BASE_RISK_1R));
      baseRisk1R = next;
      Object.keys(signalState).forEach((code) => {
        const st = signalState[code];
        if (st.decision) return;
        const g = RISK_GRADES.find((x) => x.id === st.grade);
        if (g) st.riskYuan = Math.round((baseRisk1R * g.mult) / 100) * 100;
        st.scaledRiskYuan = null;
      });
      return { ok: true, data: compute() };
    }

    /* 一键按可用资金等比降 R（严格守住 0.5R 单票底线，并实时同步持仓管理中的待开仓票据股数） */
    function scaleAdoptedToCash() {
      const macro = getMacro();
      const firedSet = new Set(macro.fires);
      const minRiskYuan = getMinRiskYuan();
      const pendingList = signals.filter((s) => {
        if (!firedSet.has(s.sub)) return false;
        const st = signalState[s.code];
        if (!st || !st.decision || st.decision.kind !== "adopted") return false;
        const tk = tickets.find((t) => t.id === st.decision.ticketId);
        return Boolean(tk && tk.status === "pending");
      });
      if (!pendingList.length) return { ok: false, reason: "暂无待执行拟开信号" };

      const items = pendingList.map((s) => {
        const st = signalState[s.code];
        const lm = getLimitMult(s, macro);
        return { sig: s, st, lm, baseRisk: st.riskYuan };
      });

      const sumCapAtAlpha = (alpha) =>
        items.reduce((acc, it) => {
          const r = it.baseRisk <= minRiskYuan
            ? it.baseRisk
            : Math.max(minRiskYuan, Math.floor((minRiskYuan + alpha * (it.baseRisk - minRiskYuan)) / 10) * 10);
          return acc + calcRiskSizing(it.sig.entryPrice, it.sig.initStop, r, it.lm.limitMult).estCapital;
        }, 0);

      if (sumCapAtAlpha(1) <= cashPool + 0.01) {
        items.forEach((it) => {
          it.st.scaledRiskYuan = null;
          syncPendingOpenTicket(it.sig.code);
        });
        return { ok: true, status: "already_fit", floorBreached: false, data: compute() };
      }

      const floorCap = sumCapAtAlpha(0);
      if (floorCap > cashPool + 0.01) {
        /* 即使全员降至 0.5R 最小底线仍资金不足：先压到 0.5R 并同步票据，提示用户自主放弃较弱标的 */
        items.forEach((it) => {
          it.st.scaledRiskYuan = it.baseRisk > minRiskYuan ? minRiskYuan : null;
          syncPendingOpenTicket(it.sig.code);
        });
        const d = compute();
        return {
          ok: true,
          status: "floor_clamped",
          floorBreached: true,
          remainingShortfall: d.cashShortfall,
          needDropCount: d.needDropCount,
          data: d
        };
      }

      /* 可在 >= 0.5R 约束下保全全部标的：二分求最大可行超额比例 alpha */
      let lo = 0;
      let hi = 1;
      for (let step = 0; step < 18; step++) {
        const mid = (lo + hi) / 2;
        if (sumCapAtAlpha(mid) <= cashPool + 0.01) lo = mid;
        else hi = mid;
      }

      items.forEach((it) => {
        if (it.baseRisk <= minRiskYuan) {
          it.st.scaledRiskYuan = null;
        } else {
          const r = Math.max(minRiskYuan, Math.floor((minRiskYuan + lo * (it.baseRisk - minRiskYuan)) / 10) * 10);
          it.st.scaledRiskYuan = r < it.baseRisk ? r : null;
        }
        syncPendingOpenTicket(it.sig.code);
      });

      return {
        ok: true,
        status: "scaled",
        floorBreached: false,
        alpha: Number(lo.toFixed(3)),
        data: compute()
      };
    }

    function resetAdoptedScale() {
      Object.keys(signalState).forEach((code) => {
        const st = signalState[code];
        if (st.scaledRiskYuan !== null) {
          st.scaledRiskYuan = null;
          syncPendingOpenTicket(code);
        }
      });
      return { ok: true, data: compute() };
    }

    function setSignalGrade(code, gradeId) {
      if (!signalState[code]) return { ok: false, reason: "未找到该信号标的" };
      if (signalState[code].decision) return { ok: false, reason: "该信号已拍板，请先撤销后再调整评级" };
      const g = RISK_GRADES.find((x) => x.id === gradeId);
      if (!g) return { ok: false, reason: "未知评级档位" };
      signalState[code].grade = g.id;
      signalState[code].riskYuan = Math.round((baseRisk1R * g.mult) / 100) * 100;
      return { ok: true, data: compute() };
    }

    function setSignalRisk(code, riskYuan) {
      if (!signalState[code]) return { ok: false, reason: "未找到该信号标的" };
      if (signalState[code].decision) return { ok: false, reason: "该信号已拍板，请先撤销后再调整 1R 风险" };
      const val = Math.max(0, Math.round(Number(riskYuan) || 0));
      signalState[code].riskYuan = val;
      const matched = RISK_GRADES.find((g) => Math.round((baseRisk1R * g.mult) / 100) * 100 === val);
      signalState[code].grade = matched ? matched.id : "custom";
      return { ok: true, data: compute() };
    }

    function toggleVisualTag(code, tagId) {
      if (!signalState[code]) return { ok: false };
      const arr = signalState[code].tags;
      const idx = arr.indexOf(tagId);
      if (idx === -1) arr.push(tagId);
      else arr.splice(idx, 1);
      return { ok: true, data: compute() };
    }

    function addCustomTag(label, tone, desc) {
      const text = String(label || "").trim().slice(0, 10);
      if (!text) return { ok: false, reason: "标签不能为空" };
      const exists = visualTags.find((t) => t.label === text);
      if (exists) return { ok: true, tag: exists, data: compute() };
      const tag = {
        id: "custom_" + Date.now() + "_" + visualTags.length,
        label: text,
        tone: tone === "pos" ? "pos" : "warn",
        desc: String(desc || "自定义把关标准（在系统设置中可编辑释义）").trim()
      };
      visualTags.push(tag);
      return { ok: true, tag, data: compute() };
    }

    function adoptSignal(code) {
      const sig = signals.find((s) => s.code === code);
      const st = signalState[code];
      if (!sig || !st) return { ok: false, reason: "未找到该信号" };
      if (st.decision) return { ok: false, reason: "该信号已有结论，请先撤销" };
      if (st.riskYuan <= 0) return { ok: false, reason: "单笔风险 1R 须大于 0" };
      const macro = getMacro();
      const subMeta = SUB_STRATEGIES[sig.sub] || SUB_STRATEGIES.platform;
      const isIceOpen = sig.sub === "platform" && macro.id === "freezing";
      const limitMult = isIceOpen ? 1.0 : subMeta.limitMult;
      const sizing = calcRiskSizing(sig.entryPrice, sig.initStop, st.riskYuan, limitMult);
      if (sizing.shares < 100) return { ok: false, reason: "向下取整后不足 1 手（100 股），请调高单笔风险" };

      ticketSeq += 1;
      const tid = "TK-" + ticketSeq;
      const gradeTxt = st.grade === "custom" ? "自定" : (st.grade + "级");
      tickets.push({
        id: tid,
        kind: "open_buy",
        holdingId: null,
        code: sig.code,
        name: sig.name,
        sub: sig.sub,
        industry: sig.industry,
        initStop: sig.initStop,
        triggerText:
          gradeTxt + "采纳「" + subMeta.short + "」· " +
          (isIceOpen ? "冰点开盘买" : ("限价 ¥" + sizing.limitPrice.toFixed(2) + " (+2%)")) +
          " · 1R ¥" + sizing.riskYuan.toLocaleString("zh-CN"),
        refPrice: isIceOpen ? sig.entryPrice : sizing.limitPrice,
        shares: sizing.shares,
        riskYuan: sizing.riskYuan,
        status: "pending",
        execSnapshot: null
      });
      st.decision = { kind: "adopted", ticketId: tid, sizing, grade: st.grade, tags: st.tags.slice() };
      return { ok: true, ticketId: tid, data: compute() };
    }

    function skipSignal(code) {
      const st = signalState[code];
      if (!st) return { ok: false };
      if (st.decision) return { ok: false, reason: "该信号已有结论，请先撤销" };
      st.decision = { kind: "skipped", tags: st.tags.slice() };
      return { ok: true, data: compute() };
    }

    function undoSignalDecision(code) {
      const st = signalState[code];
      if (!st || !st.decision) return { ok: false };
      if (st.decision.kind === "adopted" && st.decision.ticketId) {
        const tIdx = tickets.findIndex((t) => t.id === st.decision.ticketId);
        if (tIdx !== -1) {
          if (tickets[tIdx].status === "executed") {
            return { ok: false, reason: "该开仓票已在「持仓管理」确认成交，请先在持仓管理撤销成交" };
          }
          tickets.splice(tIdx, 1);
        }
      }
      st.scaledRiskYuan = null;
      st.decision = null;
      return { ok: true, data: compute() };
    }

    function executeTicket(ticketId, opts) {
      const tk = tickets.find((t) => t.id === ticketId);
      if (!tk) return { ok: false, reason: "未找到该执行票" };
      if (tk.status !== "pending") return { ok: false, reason: "该票已处理，请先撤销" };
      const o = opts || {};
      const fillPrice = Number(o.fillPrice) > 0 ? Number(o.fillPrice) : tk.refPrice;
      const shares = Number(o.shares) >= 100 ? Math.floor(Number(o.shares) / 100) * 100 : tk.shares;

      if (tk.kind === "open_buy") {
        const gross = Number((fillPrice * shares).toFixed(2));
        const fee = Number(Math.max(1, gross * 0.00015).toFixed(2));
        const outlay = Number((gross + fee).toFixed(2));
        if (outlay > cashPool + 0.01) {
          return { ok: false, reason: "账本 B 可用资金 ¥" + Math.round(cashPool).toLocaleString("zh-CN") + " 不足本次开仓 ¥" + Math.round(outlay).toLocaleString("zh-CN") };
        }
        cashPool = Number((cashPool - outlay).toFixed(2));
        const hid = "B-" + tk.code.replace(/\.(SH|SZ)$/i, "");
        const newHolding = {
          id: hid,
          code: tk.code,
          name: tk.name,
          sub: tk.sub,
          industry: tk.industry || "制造",
          entryDate: currentDate,
          holdDays: 1,
          shares,
          avgCost: fillPrice,
          firstEntryPrice: fillPrice,
          initStop: tk.initStop || Number((fillPrice * 0.93).toFixed(2)),
          riskUnitR: tk.riskYuan || BASE_RISK_1R,
          curPrice: fillPrice,
          curStop: tk.initStop || Number((fillPrice * 0.93).toFixed(2)),
          trailNote: "初始止损冻结期",
          addCount: 0,
          status: "holding"
        };
        holdings.unshift(newHolding);
        tk.status = "executed";
        tk.execSnapshot = { fillPrice, shares, outlay, createdHoldingId: hid };
        return { ok: true, data: compute() };
      }

      if (tk.kind === "add_pos") {
        const h = holdings.find((x) => x.id === tk.holdingId);
        if (!h || h.shares <= 0) return { ok: false, reason: "未找到对应在途持仓" };
        const gross = Number((fillPrice * shares).toFixed(2));
        const fee = Number(Math.max(1, gross * 0.00015).toFixed(2));
        const outlay = Number((gross + fee).toFixed(2));
        if (outlay > cashPool + 0.01) {
          return { ok: false, reason: "账本 B 可用资金 ¥" + Math.round(cashPool).toLocaleString("zh-CN") + " 不足本次加仓 ¥" + Math.round(outlay).toLocaleString("zh-CN") };
        }
        const prev = { shares: h.shares, avgCost: h.avgCost, addCount: h.addCount, status: h.status };
        const nextShares = h.shares + shares;
        h.avgCost = Number(((h.shares * h.avgCost + gross) / nextShares).toFixed(3));
        h.shares = nextShares;
        h.addCount += 1;
        h.status = "holding";
        cashPool = Number((cashPool - outlay).toFixed(2));
        tk.status = "executed";
        tk.execSnapshot = { fillPrice, shares, outlay, prevHolding: prev };
        return { ok: true, data: compute() };
      }

      if (tk.kind === "stop_exit") {
        const h = holdings.find((x) => x.id === tk.holdingId);
        if (!h || h.shares <= 0) return { ok: false, reason: "未找到对应在途持仓" };
        const sellShares = h.shares;
        const gross = Number((fillPrice * sellShares).toFixed(2));
        const fee = Number(Math.max(1, gross * 0.00115).toFixed(2));
        const netProceeds = Math.max(0, Number((gross - fee).toFixed(2)));
        const realizedR = h.riskUnitR > 0 ? Number(((netProceeds - sellShares * h.avgCost) / h.riskUnitR).toFixed(2)) : 0;
        const prev = { shares: h.shares, status: h.status };
        h.shares = 0;
        h.status = "closed";
        cashPool = Number((cashPool + netProceeds).toFixed(2));
        tk.status = "executed";
        tk.execSnapshot = { fillPrice, shares: sellShares, netProceeds, realizedR, prevHolding: prev };
        return { ok: true, data: compute() };
      }

      return { ok: false, reason: "未知票据类型" };
    }

    function skipTicket(ticketId) {
      const tk = tickets.find((t) => t.id === ticketId);
      if (!tk || tk.status !== "pending") return { ok: false };
      tk.status = "skipped";
      return { ok: true, data: compute() };
    }

    function undoTicket(ticketId) {
      const tk = tickets.find((t) => t.id === ticketId);
      if (!tk || tk.status === "pending") return { ok: false };
      if (tk.status === "skipped") {
        tk.status = "pending";
        return { ok: true, data: compute() };
      }
      const snap = tk.execSnapshot;
      if (snap) {
        if (tk.kind === "open_buy") {
          const idx = holdings.findIndex((h) => h.id === snap.createdHoldingId);
          if (idx !== -1) holdings.splice(idx, 1);
          cashPool = Number((cashPool + snap.outlay).toFixed(2));
        } else if (tk.kind === "add_pos") {
          const h = holdings.find((x) => x.id === tk.holdingId);
          if (h && snap.prevHolding) {
            h.shares = snap.prevHolding.shares;
            h.avgCost = snap.prevHolding.avgCost;
            h.addCount = snap.prevHolding.addCount;
            h.status = snap.prevHolding.status;
          }
          cashPool = Number((cashPool + snap.outlay).toFixed(2));
        } else if (tk.kind === "stop_exit") {
          const h = holdings.find((x) => x.id === tk.holdingId);
          if (h && snap.prevHolding) {
            h.shares = snap.prevHolding.shares;
            h.status = snap.prevHolding.status;
          }
          cashPool = Math.max(0, Number((cashPool - snap.netProceeds).toFixed(2)));
        }
      }
      tk.status = "pending";
      tk.execSnapshot = null;
      return { ok: true, data: compute() };
    }

    function setMacroStage(stageId) {
      if (MACRO_STAGES.some((m) => m.id === stageId)) {
        macroStageId = stageId;
      }
      return compute();
    }

    return {
      BASE_RISK_1R,
      MIN_RISK_MULT,
      MACRO_STAGES,
      SUB_STRATEGIES,
      RISK_GRADES,
      VISUAL_TAGS,
      compute,
      setMacroStage,
      setCashPool,
      setBaseRisk1R,
      setSignalGrade,
      setSignalRisk,
      scaleAdoptedToCash,
      resetAdoptedScale,
      toggleVisualTag,
      addCustomTag,
      adoptSignal,
      skipSignal,
      undoSignalDecision,
      executeTicket,
      skipTicket,
      undoTicket
    };
  }

  window.PPBModules.breakoutEngine = {
    BASE_RISK_1R,
    MIN_RISK_MULT,
    MACRO_STAGES,
    SUB_STRATEGIES,
    RISK_GRADES,
    VISUAL_TAGS,
    calcRiskSizing,
    createStore
  };
})();

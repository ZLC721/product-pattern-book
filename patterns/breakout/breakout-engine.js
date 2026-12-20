/* 策略 B · 趋势突破（开仓审图 & 持仓管理）演示数据引擎（零 DOM 依赖）
 * 暴露：window.PPBModules.breakoutEngine
 * 架构边界说明：
 * - 公开仓库仅保留通用三栖框架（平台突破 / 中继突破 / 反转）、宏观阶段门控、单笔 1R 独立定仓与移动止损/加仓票据闭环；
 * - 全部标的、K 线序列与阈值均为严格脱敏演示占位数据，不含任何实盘股票名单或私有筛选公式。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const MACRO_STAGES = [
    { id: "freezing", label: "冰点", desc: "极端冷市 · 平台 / 中继 / 反转三子策略均可开火", fires: ["platform", "relay", "reversal"] },
    { id: "channel", label: "通道", desc: "中轨上行 · 平台突破与中继突破开火，反转静默", fires: ["platform", "relay"] },
    { id: "downtrend", label: "阴跌", desc: "弱势冷市 · 仅反转子策略开火，顺势突破静默", fires: ["reversal"] },
    { id: "ebbing", label: "退潮", desc: "中轨转弱 · 全部新开仓静默，仅维护在途持仓", fires: [] },
    { id: "overheat", label: "过热", desc: "偏离上轨 · 全部新开仓静默，谨防追高回撤", fires: [] }
  ];

  const SUB_STRATEGIES = {
    platform: { id: "platform", label: "平台突破", short: "平台", defaultRisk: 3000, orderRule: "通道挂收盘限价 / 冰点开盘买" },
    relay: { id: "relay", label: "中继突破", short: "中继", defaultRisk: 3000, orderRule: "通道挂收盘限价 / 冰点开盘买" },
    reversal: { id: "reversal", label: "反转", short: "反转", defaultRisk: 1000, orderRule: "次日限价买入（不高于信号收盘 +5%）" }
  };

  const VISUAL_TAGS = [
    { id: "clean_shape", label: "形态规整", tone: "pos" },
    { id: "tight_coil", label: "尾部收敛紧凑", tone: "pos" },
    { id: "messy_shape", label: "形态略松散", tone: "warn" },
    { id: "heavy_top", label: "高位放量疑松动", tone: "warn" },
    { id: "far_stop", label: "距止损偏远", tone: "warn" }
  ];

  /* 生成平滑、确定性的脱敏演示 K 线（用于开仓审图 SVG 结构展示） */
  function generateDemoBars(kind, opts) {
    const n = 72;
    const bars = [];
    let seed = opts.seed || 101;
    function rand() {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    }

    const baseDate = new Date(Date.UTC(2026, 7, 18));
    function fmtDate(offsetDays) {
      const d = new Date(baseDate.getTime() + offsetDays * 86400000);
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, "0");
      const day = String(d.getUTCDate()).padStart(2, "0");
      return y + "-" + m + "-" + day;
    }

    const closeArr = [];
    for (let i = 0; i < n; i++) {
      let o, h, l, c, v;
      const noise = (rand() - 0.5);
      if (kind === "platform") {
        const mid = (opts.railR + opts.railS) / 2;
        const half = (opts.railR - opts.railS) / 2;
        if (i < 12) {
          const t = i / 11;
          c = opts.railS * 0.90 + (mid - opts.railS * 0.90) * t + noise * 0.25;
          o = c - (rand() - 0.42) * 0.35;
          v = 95 + rand() * 50;
        } else if (i < n - 7) {
          /* 横盘箱体震荡并多次测试上轨 */
          const wave = Math.sin((i - 12) * 0.52) * half * 0.88;
          c = mid + wave + noise * 0.16;
          o = c - (rand() - 0.5) * 0.34;
          v = 80 + rand() * 55;
        } else if (i < n - 1) {
          /* 突破前 6 根尾部收敛压缩 */
          const target = opts.railR - 0.16 + ((i - (n - 7)) * 0.02);
          c = target + noise * 0.08;
          o = c - (rand() - 0.5) * 0.12;
          v = 56 + rand() * 22;
        } else {
          /* 信号日放量强阳突破 */
          o = opts.railR - 0.08;
          c = opts.entryPrice;
          v = 235;
        }
        h = Math.max(o, c) + (i === n - 1 ? 0.12 : (i >= n - 7 ? 0.07 : 0.16 + rand() * 0.12));
        l = Math.min(o, c) - (i === n - 1 ? 0.08 : (i >= n - 7 ? 0.07 : 0.15 + rand() * 0.12));
      } else if (kind === "relay") {
        if (i < 44) {
          /* A 段主升趋势 */
          const t = i / 43;
          c = opts.startPrice + (opts.pivotHigh - opts.startPrice) * t + Math.sin(i * 0.4) * 0.35 + noise * 0.28;
          o = c - (rand() - 0.38) * 0.45;
          v = 110 + rand() * 55;
        } else if (i === 44) {
          o = opts.pivotHigh - 0.42;
          c = opts.pivotHigh - 0.06;
          h = opts.pivotHigh;
          l = o - 0.18;
          v = 160;
        } else if (i < n - 7) {
          /* B 段健康回调 */
          const segLen = (n - 7) - 45;
          const t = (i - 45) / Math.max(1, segLen - 1);
          const dip = Math.sin(t * Math.PI);
          c = opts.pivotHigh - (opts.pivotHigh - opts.pullbackLow) * dip * 0.92 + noise * 0.25;
          o = c + (t < 0.5 ? 0.22 : -0.18) + noise * 0.2;
          v = 78 + rand() * 40;
        } else if (i < n - 1) {
          /* 尾部 6 根 VCP 收缩蓄力 */
          const base = opts.pivotHigh - 0.48 + (i - (n - 7)) * 0.06;
          c = base + noise * 0.10;
          o = c - (rand() - 0.5) * 0.16;
          v = 55 + rand() * 20;
        } else {
          o = opts.pivotHigh - 0.15;
          c = opts.entryPrice;
          v = 215;
        }
        if (h === undefined) h = Math.max(o, c) + (i === n - 1 ? 0.15 : (i >= n - 7 ? 0.10 : 0.24 + rand() * 0.14));
        if (l === undefined) l = Math.min(o, c) - (i === n - 1 ? 0.10 : (i >= n - 7 ? 0.10 : 0.22 + rand() * 0.14));
      } else {
        /* 反转：温和下行 → 尾部 4 根急跌加速 → 信号日强阳反包 */
        if (i < n - 5) {
          const t = i / (n - 6);
          c = opts.topPrice - (opts.topPrice - opts.accelStart) * t + noise * 0.22;
          o = c + 0.08 + (rand() - 0.45) * 0.26;
          v = 90 + rand() * 40;
        } else if (i < n - 1) {
          const k = i - (n - 5); // 0,1,2,3 加速急跌 4 根
          const step = (opts.accelStart - (opts.initStop + 0.18)) / 4;
          o = opts.accelStart - step * k + 0.08;
          c = opts.accelStart - step * (k + 1);
          v = 135 + k * 24;
        } else {
          o = opts.initStop + 0.22;
          c = opts.entryPrice;
          v = 225;
        }
        h = Math.max(o, c) + (i === n - 1 ? 0.12 : 0.14 + rand() * 0.10);
        l = i === n - 2 ? opts.initStop : (Math.min(o, c) - (i === n - 1 ? 0.08 : 0.14 + rand() * 0.10));
      }

      const bar = {
        date: fmtDate(Math.round(i * 1.45)),
        o: Number(o.toFixed(2)),
        h: Number(h.toFixed(2)),
        l: Number(l.toFixed(2)),
        c: Number(c.toFixed(2)),
        v: Math.round(v),
        ma20: null
      };
      closeArr.push(bar.c);
      if (i >= 19) {
        let sum = 0;
        for (let j = i - 19; j <= i; j++) sum += closeArr[j];
        bar.ma20 = Number((sum / 20).toFixed(2));
      }
      bars.push(bar);
    }
    /* 对齐最后一根移动止损参考值，保证图表止损线与右侧数值完全一致 */
    if (kind !== "reversal" && bars.length) {
      bars[bars.length - 1].ma20 = opts.initStop;
    }
    return bars;
  }

  function calcRiskSizing(entryPrice, initStop, riskYuan) {
    const r = Math.max(0, Number(riskYuan) || 0);
    const stopDist = Math.max(0.01, Number((entryPrice - initStop).toFixed(4)));
    const stopDistPct = entryPrice > 0 ? (stopDist / entryPrice) * 100 : 0;
    const rawLots = r > 0 ? Math.round(r / stopDist / 100) : 0;
    const shares = r > 0 ? Math.max(100, rawLots * 100) : 0;
    const estCapital = Number((shares * entryPrice).toFixed(2));
    const estFee = shares > 0 ? Number(Math.max(1, estCapital * 0.00015).toFixed(2)) : 0;
    const actualRisk = Number((shares * stopDist).toFixed(2));
    return {
      riskYuan: r,
      stopDist: Number(stopDist.toFixed(2)),
      stopDistPct: Number(stopDistPct.toFixed(1)),
      shares,
      estCapital,
      estFee,
      actualRisk
    };
  }

  function createInitialSignals() {
    return [
      {
        code: "603101.SH",
        name: "精密传动 A",
        sub: "platform",
        industry: "机械设备",
        ind60Pct: 8.4,
        signalDate: "2026-12-01",
        entryPrice: 18.60,
        initStop: 17.20,
        stopBasis: "20 日均轨",
        railR: 18.10,
        railS: 16.65,
        metrics: [
          { k: "平台跨度", v: "78 根" },
          { k: "平台宽度", v: "8.7%" },
          { k: "放量倍数", v: "1.8×" },
          { k: "实体强度", v: "79%" }
        ],
        summaryNote: "长横盘多顶点测试后尾部 6 根缩量收敛，放量阳线突破上轨。",
        bars: generateDemoBars("platform", { seed: 11, railR: 18.10, railS: 16.65, entryPrice: 18.60, initStop: 17.20 })
      },
      {
        code: "300902.SZ",
        name: "光学模组 B",
        sub: "relay",
        industry: "电子",
        ind60Pct: 11.2,
        signalDate: "2026-12-01",
        entryPrice: 24.80,
        initStop: 22.90,
        stopBasis: "20 日均轨",
        pivotHigh: 24.30,
        pullbackLow: 21.10,
        metrics: [
          { k: "整理跨度", v: "24 根" },
          { k: "回撤深度", v: "−13.2%" },
          { k: "波幅收敛", v: "0.72×" },
          { k: "放量倍数", v: "1.6×" }
        ],
        summaryNote: "主升趋势回踩生命线不破，尾部波幅压缩后放量突破前高枢轴。",
        bars: generateDemoBars("relay", { seed: 29, startPrice: 18.40, pivotHigh: 24.30, pullbackLow: 21.10, entryPrice: 24.80, initStop: 22.90 })
      },
      {
        code: "002804.SZ",
        name: "工控系统 D",
        sub: "reversal",
        industry: "电力设备",
        ind60Pct: -9.6,
        signalDate: "2026-12-01",
        entryPrice: 14.20,
        initStop: 13.15,
        stopBasis: "前一日最低",
        metrics: [
          { k: "下跌斜率", v: "陡峭加速" },
          { k: "阳线实体", v: "84%" },
          { k: "相对放量", v: "1.1×" },
          { k: "反转同日", v: "2 只可选" }
        ],
        summaryNote: "冷市急跌加速 4 根后强阳反包前高，可自由单选或与同日反转标的共同配置。",
        bars: generateDemoBars("reversal", { seed: 47, topPrice: 18.80, accelStart: 15.60, entryPrice: 14.20, initStop: 13.15 })
      },
      {
        code: "688403.SH",
        name: "新材设备 C",
        sub: "reversal",
        industry: "基础化工",
        ind60Pct: -12.1,
        signalDate: "2026-12-01",
        entryPrice: 31.50,
        initStop: 29.40,
        stopBasis: "前一日最低",
        metrics: [
          { k: "下跌斜率", v: "陡峭加速" },
          { k: "阳线实体", v: "76%" },
          { k: "相对放量", v: "0.9×" },
          { k: "反转同日", v: "2 只可选" }
        ],
        summaryNote: "连续急跌释放恐慌盘后实体阳线企稳，支持按个人风险偏好自调 1R 仓位。",
        bars: generateDemoBars("reversal", { seed: 63, topPrice: 41.20, accelStart: 34.80, entryPrice: 31.50, initStop: 29.40 })
      }
    ];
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
        shares: 2000,
        avgCost: 14.90,
        firstEntryPrice: 14.90,
        initStop: 13.85,
        riskUnitR: 2100,
        curPrice: 16.18,
        curStop: 16.45,
        addCount: 0,
        status: "stop_alert",
        bigKAlert: null
      },
      {
        id: "B-300811",
        code: "300811.SZ",
        name: "自动化装备 F",
        sub: "relay",
        industry: "机械设备",
        entryDate: "2026-11-12",
        holdDays: 13,
        shares: 1400,
        avgCost: 21.50,
        firstEntryPrice: 21.50,
        initStop: 19.60,
        riskUnitR: 2660,
        curPrice: 25.40,
        curStop: 23.10,
        addCount: 0,
        status: "add_ready",
        addSuggestedShares: 1100,
        addLimitPrice: 25.40,
        bigKAlert: null
      },
      {
        id: "B-601822",
        code: "601822.SH",
        name: "海洋工程 G",
        sub: "platform",
        industry: "国防军工",
        entryDate: "2026-11-18",
        holdDays: 9,
        shares: 1800,
        avgCost: 19.20,
        firstEntryPrice: 19.20,
        initStop: 17.65,
        riskUnitR: 2790,
        curPrice: 20.35,
        curStop: 18.40,
        addCount: 0,
        status: "holding",
        bigKAlert: {
          kind: "two_big_bear",
          label: "疑似连续 2 根大阴",
          suggestAction: "人工确认是否平一半（机械影子维持全仓）",
          halfShares: 900
        }
      }
    ];
  }

  function createStore() {
    let currentDate = "2026-12-01";
    let macroStageId = "freezing"; // 演示默认「冰点」，三类子策略均有信号可供审图体验
    let cashPool = 165000;
    const signals = createInitialSignals();
    let holdings = createInitialHoldings();
    let ticketSeq = 200;

    /* 每只信号独立维护自调 1R、视觉标签与拍板态（null | adopted | skipped） */
    const signalState = {};
    signals.forEach((s) => {
      const defR = SUB_STRATEGIES[s.sub] ? SUB_STRATEGIES[s.sub].defaultRisk : 2000;
      signalState[s.code] = {
        riskYuan: defR,
        tags: [],
        decision: null, // null | { kind: "adopted" | "skipped", ticketId?, sizing? }
        note: ""
      };
    });

    /* 明日执行票据队列（自动汇总：止损平仓 / 释放加仓 / 大 K 确认 / 开仓审图采纳生成的待开仓票） */
    let tickets = [
      {
        id: "TK-101",
        kind: "stop_exit",
        holdingId: "B-603205",
        code: "603205.SH",
        name: "电力电子 E",
        sub: "platform",
        triggerText: "收盘 ¥16.18 跌破移动止损 ¥16.45（持 2,000 股）",
        refPrice: 16.18,
        shares: 2000,
        riskYuan: 2100,
        status: "pending", // pending | executed | skipped
        execSnapshot: null
      },
      {
        id: "TK-102",
        kind: "add_pos",
        holdingId: "B-300811",
        code: "300811.SZ",
        name: "自动化装备 F",
        sub: "relay",
        triggerText: "移动止损 ¥23.10 ≥ 成本 ¥21.50（已保本 · 释放额度可加仓）",
        refPrice: 25.40,
        shares: 1100,
        riskYuan: 2660,
        status: "pending",
        execSnapshot: null
      },
      {
        id: "TK-103",
        kind: "bigk_half",
        holdingId: "B-601822",
        code: "601822.SH",
        name: "海洋工程 G",
        sub: "platform",
        triggerText: "疑似连续 2 根明显大阴 · 人工确认是否减半（900 股）",
        refPrice: 20.35,
        shares: 900,
        riskYuan: 2790,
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

      const enrichedSignals = signals.map((s) => {
        const st = signalState[s.code];
        const sizing = calcRiskSizing(s.entryPrice, s.initStop, st.riskYuan);
        const subMeta = SUB_STRATEGIES[s.sub] || SUB_STRATEGIES.platform;
        return Object.assign({}, s, {
          subLabel: subMeta.label,
          subShort: subMeta.short,
          orderRule: subMeta.orderRule,
          fired: firedSet.has(s.sub),
          riskYuan: st.riskYuan,
          sizing,
          tags: st.tags.slice(),
          decision: st.decision ? Object.assign({}, st.decision) : null
        });
      });

      const activeSignals = enrichedSignals.filter((s) => s.fired);
      const pendingSignalCount = activeSignals.filter((s) => !s.decision).length;
      const adoptedSignals = activeSignals.filter((s) => s.decision && s.decision.kind === "adopted");
      const adoptedCapitalTotal = Number(
        adoptedSignals.reduce((acc, s) => acc + (s.sizing ? s.sizing.estCapital : 0), 0).toFixed(2)
      );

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
        macro,
        subStrategies: Object.keys(SUB_STRATEGIES).map((k) => {
          const m = SUB_STRATEGIES[k];
          return Object.assign({}, m, { fired: firedSet.has(k) });
        }),
        cashPool: Number(cashPool.toFixed(2)),
        totalMv,
        totalAssets: Number((cashPool + totalMv).toFixed(2)),
        totalPnlAmt,
        totalPnlR,
        signals: activeSignals,
        allSignals: enrichedSignals,
        pendingSignalCount,
        adoptedCount: adoptedSignals.length,
        adoptedCapitalTotal,
        tickets: tickets.map((t) => Object.assign({}, t)),
        pendingTicketsCount,
        holdings: enrichedHoldings
      };
    }

    function setSignalRisk(code, riskYuan) {
      if (!signalState[code]) return { ok: false, reason: "未找到该信号标的" };
      if (signalState[code].decision) return { ok: false, reason: "该信号已拍板，请先撤销后再调整 1R 风险" };
      const val = Math.max(0, Math.round(Number(riskYuan) || 0));
      signalState[code].riskYuan = val;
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

    function adoptSignal(code) {
      const sig = signals.find((s) => s.code === code);
      const st = signalState[code];
      if (!sig || !st) return { ok: false, reason: "未找到该信号" };
      if (st.decision) return { ok: false, reason: "该信号已有结论，请先撤销" };
      if (st.riskYuan <= 0) return { ok: false, reason: "单笔风险 1R 须大于 0" };
      const sizing = calcRiskSizing(sig.entryPrice, sig.initStop, st.riskYuan);
      if (sizing.shares < 100) return { ok: false, reason: "按当前 1R 与止损距不足 1 手，请提高风险额" };

      ticketSeq += 1;
      const tid = "TK-" + ticketSeq;
      tickets.push({
        id: tid,
        kind: "open_buy",
        holdingId: null,
        code: sig.code,
        name: sig.name,
        sub: sig.sub,
        industry: sig.industry,
        initStop: sig.initStop,
        triggerText: "已采纳「" + (SUB_STRATEGIES[sig.sub]?.label || sig.sub) + "」· 1R ¥" + sizing.riskYuan.toLocaleString("zh-CN") + " → " + sizing.shares.toLocaleString("zh-CN") + " 股",
        refPrice: sig.entryPrice,
        shares: sizing.shares,
        riskYuan: sizing.riskYuan,
        status: "pending",
        execSnapshot: null
      });
      st.decision = { kind: "adopted", ticketId: tid, sizing };
      return { ok: true, ticketId: tid, data: compute() };
    }

    function skipSignal(code) {
      const st = signalState[code];
      if (!st) return { ok: false };
      if (st.decision) return { ok: false, reason: "该信号已有结论，请先撤销" };
      st.decision = { kind: "skipped" };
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
          riskUnitR: tk.riskYuan || 2000,
          curPrice: fillPrice,
          curStop: tk.initStop || Number((fillPrice * 0.93).toFixed(2)),
          addCount: 0,
          status: "holding",
          bigKAlert: null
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

      if (tk.kind === "stop_exit" || tk.kind === "bigk_half") {
        const h = holdings.find((x) => x.id === tk.holdingId);
        if (!h || h.shares <= 0) return { ok: false, reason: "未找到对应在途持仓" };
        const sellShares = tk.kind === "stop_exit" ? h.shares : Math.min(h.shares, shares);
        const gross = Number((fillPrice * sellShares).toFixed(2));
        const fee = Number(Math.max(1, gross * 0.00115).toFixed(2));
        const netProceeds = Math.max(0, Number((gross - fee).toFixed(2)));
        const realizedR = h.riskUnitR > 0 ? Number(((netProceeds - sellShares * h.avgCost) / h.riskUnitR).toFixed(2)) : 0;
        const prev = { shares: h.shares, status: h.status, bigKAlert: h.bigKAlert };
        h.shares = Math.max(0, h.shares - sellShares);
        if (tk.kind === "bigk_half") h.bigKAlert = null;
        if (h.shares === 0) h.status = "closed";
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
        } else if (tk.kind === "stop_exit" || tk.kind === "bigk_half") {
          const h = holdings.find((x) => x.id === tk.holdingId);
          if (h && snap.prevHolding) {
            h.shares = snap.prevHolding.shares;
            h.status = snap.prevHolding.status;
            h.bigKAlert = snap.prevHolding.bigKAlert;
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
      MACRO_STAGES,
      SUB_STRATEGIES,
      VISUAL_TAGS,
      compute,
      setMacroStage,
      setSignalRisk,
      toggleVisualTag,
      adoptSignal,
      skipSignal,
      undoSignalDecision,
      executeTicket,
      skipTicket,
      undoTicket
    };
  }

  window.PPBModules.breakoutEngine = {
    MACRO_STAGES,
    SUB_STRATEGIES,
    VISUAL_TAGS,
    calcRiskSizing,
    createStore
  };
})();

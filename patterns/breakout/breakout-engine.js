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
  const MAX_ADD_COUNT = 3; // v1.1 三策略统一单票最大加仓次数：1 底仓 + 最多 3 次实盈加仓

  /* 策略 B v1.0 宏观门控：中继突破仅做通道（已剔除冰点） */
  const MACRO_STAGES = [
    { id: "channel", label: "通道", hsPos: "位于 150 日中轨与上轨之间", ma150Dir: "近 10 日中轨向上（mid10 ≥ 0）", desc: "平台突破与中继突破开火，反转静默", fires: ["platform", "relay"] },
    { id: "freezing", label: "冰点", hsPos: "跌破 150 日布林下轨", ma150Dir: "极端超卖冷市", desc: "平台突破与反转开火，中继突破静默", fires: ["platform", "reversal"] },
    { id: "downtrend", label: "阴跌", hsPos: "位于 150 日下轨与中轨之间", ma150Dir: "弱势下行震荡", desc: "仅反转开火，顺势突破静默", fires: ["reversal"] },
    { id: "ebbing", label: "退潮", hsPos: "位于 150 日中上轨之间", ma150Dir: "近 10 日中轨走弱（mid10 < 0）", desc: "全部新开仓静默，仅维护在途持仓", fires: [] },
    { id: "overheat", label: "过热", hsPos: "突破 150 日布林上轨之上", ma150Dir: "短线情绪偏离上轨", desc: "全部新开仓静默，防范追高回撤", fires: [] }
  ];

  /* 策略 B v1.1 全策略全阶段统一次日限价：收盘 × 1.02（默认关闭冰点开盘买特例） */
  const SUB_STRATEGIES = {
    platform: { id: "platform", label: "平台突破", short: "平台", defaultRisk: BASE_RISK_1R, limitMult: 1.02, orderRule: "通道/冰点 · 次日限价 收盘×1.02" },
    relay: { id: "relay", label: "中继突破", short: "中继", defaultRisk: BASE_RISK_1R, limitMult: 1.02, orderRule: "仅通道 · 次日限价 收盘×1.02" },
    reversal: { id: "reversal", label: "反转", short: "反转", defaultRisk: BASE_RISK_1R, limitMult: 1.02, orderRule: "冷市 · 次日限价 收盘×1.02" }
  };

  /* 参考评级调 R 档位（非硬锁，支持用户手改自定义金额） */
  const RISK_GRADES = [
    { id: "A", label: "A级 1.0R", short: "A级", mult: 1.0 },
    { id: "B", label: "B级 0.7R", short: "B级", mult: 0.7 },
    { id: "C", label: "C级 0.5R", short: "C级", mult: 0.5 }
  ];

  /* 参考把关清单默认标签（在「系统设置 → 策略 B → 主观情形与标签」统一维护，按采纳加分 / 主观放弃④ / 客观限制③ 分流） */
  const VISUAL_TAGS = [
    { id: "clean_shape", label: "形态干净", tone: "pos", category: "adopt", desc: "整理收敛干净利落，无明显杂乱上下影线，突破阳线饱满" },
    { id: "sector_sync", label: "板块共振", tone: "pos", category: "adopt", desc: "所属行业当日同步走强，非孤立个股偷袭" },
    { id: "hard_mine", label: "硬雷否决", tone: "warn", category: "subjective", desc: "ST/立案/业绩暴雷/巨额减持/近期一字重组，或日均成交额 < 3000 万" },
    { id: "bg_pressure", label: "背景/压力", tone: "warn", category: "subjective", desc: "左侧高位巨量派发、腰斩刚喘气，或突破位紧贴历史天量密集成交顶" },
    { id: "messy_shape", label: "形态杂乱", tone: "warn", category: "subjective", desc: "钻越轨容差漏洞的乱影线、庄股画心电图或整理期天量滞涨" },
    { id: "crowd_pick", label: "拥挤择优", tone: "muted", category: "objective", desc: "单日信号扎堆或触发 0.5R 资金底线，受资金约束被迫舍弃较弱标的（计入 ③ 执行摩擦）" }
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

  /* v1.1 五闸加仓体检纯函数（次数封顶 ≤3 + 保本 + 分母≥0.5d0 + 昨收<上轨 + 释放≥1手） */
  function evalAddGates(opts) {
    const o = opts || {};
    const stopTriggered = Boolean(o.stopTriggered);
    const curPrice = Number(o.curPrice) || 0;
    const curStop = Number(o.curStop) || 0;
    const firstEntryPrice = Number(o.firstEntryPrice) || 0;
    const initStop = Number(o.initStop) || 0;
    const freeRiskYuan = Math.max(0, Number(o.freeRiskYuan) || 0);
    const addCount = Math.max(0, Number(o.addCount) || 0);
    const maxAddCount = o.maxAddCount === null ? Infinity : (Number(o.maxAddCount) >= 0 ? Number(o.maxAddCount) : MAX_ADD_COUNT);
    const underAddCap = addCount < maxAddCount;
    const breakeven = curStop >= firstEntryPrice;
    const d0 = Math.max(0.01, firstEntryPrice - initStop);
    const den = curPrice - curStop;
    const denGuard = !stopTriggered && den >= 0.5 * d0;
    const belowUpper = o.up20 ? curPrice < Number(o.up20) : true;
    const releasedShares = !stopTriggered && underAddCap && breakeven && denGuard && belowUpper && den > 0
      ? Math.floor(freeRiskYuan / den / 100) * 100
      : 0;
    return {
      underAddCap,
      addCount,
      maxAddCount,
      breakeven,
      denGuard,
      belowUpper,
      hasReleasedLot: releasedShares >= 100,
      releasedShares,
      allPass: Boolean(!stopTriggered && underAddCap && breakeven && denGuard && belowUpper && releasedShares >= 100)
    };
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

  /* 异常 K 线雷达 4 类客观量化规则（低误报、仅作视觉提醒，不自动卖出；后续在系统设置可调参） */
  const ABNORMAL_CANDLE_RULES = [
    { id: "long_upper_shadow", label: "放量长上影", tone: "warn", desc: "上影 ≥ 1.5×实体且占全振幅 ≥ 50%，振幅 ≥ 6%，量 ≥ 1.8×均量" },
    { id: "heavy_drop", label: "放量巨阴", tone: "danger", desc: "阴线且单日跌幅 ≤ −6%（或实体 ≤ −5%），量 ≥ 1.5×均量" },
    { id: "accel_above_upper", label: "加速大阳离轨", tone: "gold", desc: "涨幅 ≥ +7% 且收盘 > 上轨×1.03，或连续 3 日收盘在上轨之上" },
    { id: "huge_vol_stall", label: "天量滞涨", tone: "warn", desc: "量 ≥ 2.5×20日均量，涨幅 < +1.5% 且收盘落于振幅下半区 (<40%)" }
  ];

  const TRIM_REASON_TAGS = [
    { id: "long_upper_shadow", label: "放量长上影", desc: "高位放量长上影冲高回落，兑现部分筹码" },
    { id: "heavy_drop", label: "放量巨阴", desc: "突发放量巨阴破坏短期上升斜率" },
    { id: "accel_above_upper", label: "大阳离轨高潮", desc: "连续加速远离上轨，防范短线高潮回吐" },
    { id: "huge_vol_stall", label: "天量滞涨", desc: "天量换手但价格滞涨，先落袋锁定利润" },
    { id: "manual_lock", label: "主动兑现落袋", desc: "结合盘面与情绪主动锁定已有盈利" }
  ];

  /* 持仓端触发加仓时「暂不加仓 / 跳过」原因分类（可在系统设置增删改，区分主观 K 线干预 vs 客观超限价未成交） */
  const ADD_SKIP_REASON_TAGS = [
    { id: "big_yang_accel", label: "大阳加速乖离", category: "subjective", desc: "前日加速大阳乖离过大，次日暂不追高加仓" },
    { id: "heavy_drop", label: "放量巨阴洗盘", category: "subjective", desc: "前日放量巨阴震荡剧烈，次日先观望不加仓" },
    { id: "long_upper_shadow", label: "放量长上影", category: "subjective", desc: "前日长上影抛压明显，次日暂缓加仓" },
    { id: "limit_miss", label: "次日超+2%未成交", category: "objective", desc: "次日高开超 +2% 限价未能成交（客观摩擦）" }
  ];

  /* 纯函数：扫描持仓近 3 根 K 线，识别 4 类客观异常 K 线（零 DOM 依赖，可供单测直接验证） */
  function detectAbnormalCandles(bars, entryIdx) {
    if (!bars || bars.length < 22) return [];
    const n = bars.length;
    const start = Math.max(20, Number(entryIdx) || 0, n - 3);
    const out = [];
    for (let i = start; i < n; i++) {
      const b = bars[i];
      const prev = bars[i - 1];
      if (!b || !prev || prev.c <= 0) continue;
      let vSum = 0;
      for (let k = i - 20; k < i; k++) vSum += bars[k].v || 0;
      const avgV20 = vSum / 20;
      const vRatio = avgV20 > 0 ? (b.v || 0) / avgV20 : 1;
      const range = Math.max(0.0001, b.h - b.l);
      const body = Math.abs(b.c - b.o);
      const upperShadow = b.h - Math.max(b.o, b.c);
      const ampPct = ((b.h - b.l) / prev.c) * 100;
      const pct = ((b.c - prev.c) / prev.c) * 100;
      const bodyPct = ((b.c - b.o) / prev.c) * 100;
      const closePos = (b.c - b.l) / range;

      /* 1. 放量长上影 */
      if (
        ampPct >= 6.0 &&
        upperShadow >= body * 1.5 &&
        upperShadow / range >= 0.50 &&
        vRatio >= 1.8
      ) {
        out.push({
          idx: i,
          date: b.date,
          kind: "long_upper_shadow",
          label: "放量长上影",
          tone: "warn",
          detail: "振幅 " + ampPct.toFixed(1) + "% · 上影占比 " + Math.round((upperShadow / range) * 100) + "% · 量 " + vRatio.toFixed(1) + "×"
        });
        continue;
      }

      /* 2. 放量巨阴 */
      if (b.c < b.o && (pct <= -6.0 || bodyPct <= -5.0) && vRatio >= 1.5) {
        out.push({
          idx: i,
          date: b.date,
          kind: "heavy_drop",
          label: "放量巨阴",
          tone: "danger",
          detail: "单日 " + pct.toFixed(1) + "% · 量 " + vRatio.toFixed(1) + "× 均量"
        });
        continue;
      }

      /* 3. 加速大阳偏离上轨（或连 3 日收盘在上轨上方） */
      const aboveUp3 =
        i >= 2 &&
        bars[i].up20 && bars[i].c > bars[i].up20 &&
        bars[i - 1].up20 && bars[i - 1].c > bars[i - 1].up20 &&
        bars[i - 2].up20 && bars[i - 2].c > bars[i - 2].up20;
      if ((pct >= 7.0 && b.up20 && b.c > b.up20 * 1.03) || aboveUp3) {
        out.push({
          idx: i,
          date: b.date,
          kind: "accel_above_upper",
          label: "加速大阳离轨",
          tone: "gold",
          detail: aboveUp3 ? "连续 3 日收盘位于 20 日上轨之上" : ("涨幅 +" + pct.toFixed(1) + "% · 偏离上轨 " + (((b.c / b.up20) - 1) * 100).toFixed(1) + "%")
        });
        continue;
      }

      /* 4. 天量滞涨 */
      if (vRatio >= 2.5 && pct < 1.5 && closePos < 0.40) {
        out.push({
          idx: i,
          date: b.date,
          kind: "huge_vol_stall",
          label: "天量滞涨",
          tone: "warn",
          detail: "量 " + vRatio.toFixed(1) + "× 均量 · 涨幅 " + (pct >= 0 ? "+" : "") + pct.toFixed(1) + "% · 收于低位"
        });
      }
    }
    return out;
  }

  /* 解包 real-case-bars.js 中的真实在途持仓 250 根波形（含真实 MA20 / 上轨 / 阶梯止损 / 实盈加仓点） */
  function unpackRealHolding(hid) {
    const lib = window.PPBModules && window.PPBModules.breakoutRealCases;
    if (!lib || !lib.holdings || !lib.holdings[hid]) return null;
    const dates = lib.dates || [];
    const item = lib.holdings[hid];
    const total = (item.bars || []).length;
    const bars = (item.bars || []).map((row, idx) => ({
      date: dates[idx] || ("T-" + (total - 1 - idx)),
      o: row[0],
      h: row[1],
      l: row[2],
      c: row[3],
      v: row[4],
      ma20: row[5],
      up20: row[6],
      trail: row[7]
    }));
    return Object.assign({}, item, { bars });
  }

  function createInitialHoldings() {
    const defs = [
      {
        id: "B-603205",
        code: "603205.SH",
        name: "电力电子 E",
        sub: "platform",
        industry: "电力设备",
        entryDate: "2026-10-30",
        riskUnitR: BASE_RISK_1R,
        status: "stop_alert",
        fallback: { holdDays: 22, shares: 1800, avgCost: 14.90, firstEntryPrice: 14.90, initStop: 13.85, curPrice: 16.18, brokerStopPrice: 16.45, curStop: 16.45, trailNote: "破上轨追昨高", addCount: 0, addPoints: [] }
      },
      {
        id: "B-300811",
        code: "300811.SZ",
        name: "自动化装备 F",
        sub: "relay",
        industry: "机械设备",
        entryDate: "2026-11-05",
        riskUnitR: BASE_RISK_1R,
        status: "add_ready",
        fallback: { holdDays: 18, shares: 1000, avgCost: 21.50, firstEntryPrice: 21.50, initStop: 19.60, curPrice: 25.40, brokerStopPrice: 22.65, curStop: 23.10, trailNote: "20日均轨上移", addCount: 0, addPoints: [], addSuggestedShares: 400 }
      },
      {
        id: "B-601822",
        code: "601822.SH",
        name: "海洋工程 G",
        sub: "platform",
        industry: "国防军工",
        entryDate: "2026-10-30",
        riskUnitR: BASE_RISK_1R,
        status: "holding",
        fallback: { holdDays: 22, shares: 1200, avgCost: 19.20, firstEntryPrice: 19.20, initStop: 17.65, curPrice: 20.35, brokerStopPrice: 18.12, curStop: 18.40, trailNote: "20日均轨上移", addCount: 0, addPoints: [] }
      }
    ];
    return defs.map((d) => {
      const real = unpackRealHolding(d.id);
      const src = real || d.fallback;
      const curStop = Number(src.curStop);
      const prevStop = Number(src.prevBrokerStopPrice !== undefined ? src.prevBrokerStopPrice : src.brokerStopPrice);
      const delta = Number((curStop - prevStop).toFixed(2));
      const trailNote = src.chaseLift
        ? (d.status === "stop_alert" ? "破上轨追昨高（已触条件单）" : ("破上轨追昨高 (+¥" + delta.toFixed(2) + ")"))
        : (delta > 0.005 ? ("20日均轨上移 (+¥" + delta.toFixed(2) + ")") : "止损线保持不变");
      const addPoints = (src.addPoints || []).slice();
      return {
        id: d.id,
        code: d.code,
        name: d.name,
        sub: d.sub,
        industry: d.industry,
        entryDate: d.entryDate,
        holdDays: src.holdDays,
        shares: src.shares,
        avgCost: src.avgCost,
        firstEntryPrice: src.firstEntryPrice,
        initStop: src.initStop,
        riskUnitR: d.riskUnitR,
        curPrice: src.curPrice,
        brokerStopPrice: prevStop,
        prevBrokerStopPrice: prevStop,
        curStop,
        stopUpdateConfirmed: false,
        trailNote,
        addCount: src.addCount || addPoints.length,
        addPoints,
        addBarIndices: addPoints.map((a) => a.idx),
        lots: (src.lots || [{ idx: src.entryBarIdx || 0, price: src.avgCost, shares: src.shares }]).map((x) => Object.assign({}, x)),
        addSuggestedShares: src.addSuggestedShares || 400,
        addLimitPrice: src.curPrice,
        bars: real ? real.bars : [],
        entryBarIdx: real ? real.entryBarIdx : 0,
        status: d.status
      };
    });
  }

  function createStore() {
    let currentDate = "2026-12-01";
    let macroStageId = "channel";
    let baseRisk1R = BASE_RISK_1R;
    let minRiskMult = MIN_RISK_MULT;
    let maxAddCount = MAX_ADD_COUNT;
    let gradeMults = { A: 1.0, B: 0.7, C: 0.5 };
    let limitMultPct = 2.0; // 次日统一限价涨幅 +2.0%（即 ×1.02，全策略全阶段统一）
    let iceOpenBuy = false; // 冰点阶段开盘买开关（默认关闭，全阶段统一 ×1.02 限价）
    let abnormalRadarEnabled = true; // 异常 K 线视觉角标提醒总开关（纯提示，不自动卖）
    let macroFires = {};
    MACRO_STAGES.forEach((m) => { macroFires[m.id] = (m.fires || []).slice(); });
    let cashPool = 72000;
    const signals = createInitialSignals();
    let holdings = createInitialHoldings();
    let visualTags = VISUAL_TAGS.map((t) => Object.assign({}, t));
    let trimReasons = TRIM_REASON_TAGS.map((r) => Object.assign({}, r));
    let addSkipReasons = ADD_SKIP_REASON_TAGS.map((r) => Object.assign({}, r));
    let ticketSeq = 200;
    let trimSeq = 1;
    const trimRecords = []; // 主观异常 K 线提前减仓留痕（原仓继续进影子对照，支持原位撤销）

    function getRiskGrades() {
      return [
        { id: "A", label: "A级 " + Number(gradeMults.A).toFixed(1) + "R", short: "A级", mult: Number(gradeMults.A) },
        { id: "B", label: "B级 " + Number(gradeMults.B).toFixed(1) + "R", short: "B级", mult: Number(gradeMults.B) },
        { id: "C", label: "C级 " + Number(gradeMults.C).toFixed(1) + "R", short: "C级", mult: Number(gradeMults.C) }
      ];
    }

    function gradeRiskYuan(gradeId) {
      const grades = getRiskGrades();
      const g = grades.find((x) => x.id === gradeId) || grades[0];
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
      const isIceOpen = Boolean(iceOpenBuy && macro.id === "freezing");
      const effMult = Number((1 + Math.max(0, limitMultPct) / 100).toFixed(4));
      return { subMeta, isIceOpen, limitMult: isIceOpen ? 1.0 : effMult };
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
        gradeTxt + " · " +
        (lm.isIceOpen ? "开盘买" : ("限价 ¥" + sizing.limitPrice.toFixed(2))) +
        (st.scaledRiskYuan !== null ? (" · 缩配 " + effR + "R") : (" · 1R ¥" + sizing.riskYuan.toLocaleString("zh-CN")));
      st.decision.sizing = sizing;
    }

    const hStop0 = holdings.find((x) => x.id === "B-603205");
    const hAdd0 = holdings.find((x) => x.id === "B-300811");
    let tickets = [
      {
        id: "TK-101",
        kind: "stop_exit",
        holdingId: "B-603205",
        code: "603205.SH",
        name: "电力电子 E",
        sub: "platform",
        triggerText: "跌破条件单 ¥" + (hStop0 ? hStop0.curStop.toFixed(2) : "16.48"),
        refPrice: hStop0 ? hStop0.curStop : 16.48,
        shares: hStop0 ? hStop0.shares : 1800,
        riskYuan: BASE_RISK_1R,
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
        triggerText: "四闸全过 · 限价 ¥" + (hAdd0 ? hAdd0.curPrice.toFixed(2) : "25.40"),
        refPrice: hAdd0 ? hAdd0.curPrice : 25.40,
        shares: hAdd0 ? (hAdd0.addSuggestedShares || 400) : 400,
        riskYuan: BASE_RISK_1R,
        status: "pending",
        execSnapshot: null
      }
    ];

    function describeFires(fires) {
      if (!fires || !fires.length) return "全部新开仓静默，仅维护在途持仓";
      const lbls = fires.map((k) => (SUB_STRATEGIES[k] ? SUB_STRATEGIES[k].label : k));
      return lbls.join("、") + "开火";
    }

    function getMacro() {
      const base = MACRO_STAGES.find((m) => m.id === macroStageId) || MACRO_STAGES[0];
      const fires = (macroFires[base.id] || []).slice();
      return Object.assign({}, base, { fires, desc: describeFires(fires) });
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
          orderRule: lm.isIceOpen ? "冰点 · 次日开盘无条件成交" : "次日限价 收盘×" + lm.limitMult.toFixed(2) + "（¥" + sizing.limitPrice.toFixed(2) + "）",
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
          note: st.note || "",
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

      function enrichOneHolding(h) {
        const subMeta = SUB_STRATEGIES[h.sub] || SUB_STRATEGIES.platform;
        const marketVal = Number((h.shares * h.curPrice).toFixed(2));
        const costVal = Number((h.shares * h.avgCost).toFixed(2));
        const pnlAmt = Number((marketVal - costVal).toFixed(2));
        const pnlPct = costVal > 0 ? (pnlAmt / costVal) * 100 : 0;
        const pnlR = h.riskUnitR > 0 ? pnlAmt / h.riskUnitR : 0;
        const distStopPct = h.curPrice > 0 ? ((h.curPrice - h.curStop) / h.curPrice) * 100 : 0;
        const stopTriggered = Boolean(h.shares > 0 && h.curPrice <= h.curStop);
        const breakeven = h.curStop >= h.firstEntryPrice;
        /* 实盈加仓核心核算（严格对齐 position_engine.py，并守住 lockedProfitYuan <= pnlAmt 不变量） */
        const stopTriggerLockedYuan = Number((h.shares * (h.curStop - h.avgCost)).toFixed(2));
        const stopTriggerLockedR = h.riskUnitR > 0 ? Number((stopTriggerLockedYuan / h.riskUnitR).toFixed(2)) : 0;
        const effLockPx = Math.min(h.curStop, h.curPrice);
        const lockedProfitYuan = Number((h.shares * (effLockPx - h.avgCost)).toFixed(2));
        const lockedProfitR = h.riskUnitR > 0 ? Number((lockedProfitYuan / h.riskUnitR).toFixed(2)) : 0;
        const lotList = h.lots && h.lots.length ? h.lots : [{ idx: h.entryBarIdx || 0, price: h.avgCost, shares: h.shares }];
        const lotSum = lotList.reduce((s, x) => s + x.shares, 0);
        const ratioScale = lotSum > 0 ? h.shares / lotSum : 1;
        const lotLockedGrossYuan = Number(
          lotList.reduce((acc, lt) => acc + lt.shares * ratioScale * Math.max(h.curStop - lt.price, 0), 0).toFixed(2)
        );
        const occupiedRiskYuan = Number(
          lotList.reduce((acc, lt) => acc + lt.shares * ratioScale * Math.max(lt.price - h.curStop, 0), 0).toFixed(2)
        );
        const openRiskYuan = occupiedRiskYuan;
        const freeRiskYuan = stopTriggered ? 0 : Math.max(0, Number((h.riskUnitR - occupiedRiskYuan).toFixed(2)));
        const freeRiskR = h.riskUnitR > 0 ? Number((freeRiskYuan / h.riskUnitR).toFixed(2)) : 0;
        const freeRiskPct = stopTriggered ? 0 : (h.riskUnitR > 0 ? Math.min(100, Math.round((freeRiskYuan / h.riskUnitR) * 100)) : 0);
        const lastBar = h.bars && h.bars.length ? h.bars[h.bars.length - 1] : null;
        const fourGates = evalAddGates({
          stopTriggered,
          curPrice: h.curPrice,
          curStop: h.curStop,
          firstEntryPrice: h.firstEntryPrice,
          initStop: h.initStop,
          up20: lastBar && lastBar.up20 ? lastBar.up20 : null,
          freeRiskYuan,
          addCount: h.addCount || 0,
          maxAddCount
        });
        const abnormalCandles = abnormalRadarEnabled ? detectAbnormalCandles(h.bars || [], h.entryBarIdx || 0) : [];
        const prevStop = Number(h.prevBrokerStopPrice !== undefined ? h.prevBrokerStopPrice : h.curStop);
        const stopUpdateDelta = Number((h.curStop - prevStop).toFixed(2));
        const needStopUpdate = h.shares > 0 && stopUpdateDelta > 0.005;
        const myTrims = trimRecords.filter((tr) => tr.holdingId === h.id && !tr.undone);

        /* 构建逐日滚动成本 avgCostSeries 与逐日持仓股数 sharesSeries（供 K 线图绘制实盈绿带与仓位阶梯轨） */
        const nBars = (h.bars || []).length;
        const avgCostSeries = new Array(nBars).fill(null);
        const sharesSeries = new Array(nBars).fill(null);
        if (nBars > 0 && lotList.length) {
          const sortedLots = lotList.slice().sort((a, b) => (a.idx || 0) - (b.idx || 0));
          const startIdx = Math.max(0, h.entryBarIdx || sortedLots[0].idx || 0);
          let accSh = 0;
          let accCost = 0;
          let lp = 0;
          for (let bi = startIdx; bi < nBars; bi++) {
            while (lp < sortedLots.length && (sortedLots[lp].idx || startIdx) <= bi) {
              accSh += sortedLots[lp].shares;
              accCost += sortedLots[lp].shares * sortedLots[lp].price;
              lp += 1;
            }
            if (accSh > 0) {
              sharesSeries[bi] = accSh;
              avgCostSeries[bi] = Number((accCost / accSh).toFixed(2));
            }
          }
        }

        const myTickets = tickets.filter((t) => t.holdingId === h.id);
        const pendingManualTrim = myTickets.find((t) => t.kind === "manual_trim" && t.status === "pending") || null;

        return Object.assign({}, h, {
          subLabel: subMeta.label,
          subShort: subMeta.short,
          marketVal,
          costVal,
          pnlAmt,
          pnlPct: Number(pnlPct.toFixed(1)),
          pnlR: Number(pnlR.toFixed(2)),
          distStopPct: Number(distStopPct.toFixed(1)),
          stopTriggered,
          breakeven,
          stopTriggerLockedYuan,
          stopTriggerLockedR,
          lockedProfitYuan,
          lockedProfitR,
          lotLockedGrossYuan,
          occupiedRiskYuan,
          openRiskYuan,
          freeRiskYuan,
          freeRiskR,
          freeRiskPct,
          maxAddCount: MAX_ADD_COUNT,
          fourGates,
          abnormalCandles,
          prevBrokerStopPrice: prevStop,
          stopUpdateDelta,
          needStopUpdate,
          myTrims,
          myTickets: myTickets.map((t) => Object.assign({}, t)),
          pendingManualTrim: pendingManualTrim ? Object.assign({}, pendingManualTrim) : null,
          avgCostSeries,
          sharesSeries
        });
      }

      const enrichedHoldings = holdings.filter((h) => h.shares > 0).map(enrichOneHolding);
      /* 主屏股票卡片列表：保留在途持仓 + 今日刚在平仓/减仓票中结清的标的（原位留痕支持撤销，不会突然消失） */
      const boardHoldings = holdings
        .filter((h) => h.shares > 0 || tickets.some((t) => t.holdingId === h.id))
        .map(enrichOneHolding);

      const stopUpdateRows = enrichedHoldings
        .filter((h) => h.needStopUpdate)
        .map((h) => ({
          holdingId: h.id,
          code: h.code,
          name: h.name,
          sub: h.sub,
          subShort: h.subShort,
          oldStop: h.prevBrokerStopPrice,
          newStop: h.curStop,
          delta: h.stopUpdateDelta,
          reason: h.trailNote || "20日均轨上移",
          confirmed: Boolean(h.stopUpdateConfirmed)
        }));
      const pendingStopUpdatesCount = stopUpdateRows.filter((r) => !r.confirmed).length;

      const totalMv = Number(enrichedHoldings.reduce((s, h) => s + h.marketVal, 0).toFixed(2));
      const totalPnlAmt = Number(enrichedHoldings.reduce((s, h) => s + h.pnlAmt, 0).toFixed(2));
      const totalPnlR = Number(enrichedHoldings.reduce((s, h) => s + h.pnlR, 0).toFixed(2));
      const totalLockedProfitYuan = Number(
        enrichedHoldings.reduce((s, h) => s + Math.max(0, h.lockedProfitYuan), 0).toFixed(2)
      );
      const totalLockedProfitR = Number((totalLockedProfitYuan / baseRisk1R).toFixed(2));
      const pendingStopExitCount = tickets.filter((t) => t.kind === "stop_exit" && t.status === "pending").length;
      const pendingHoldOpsCount =
        pendingStopUpdatesCount +
        tickets.filter((t) => t.kind !== "stop_exit" && t.status === "pending").length;
      const pendingTicketsCount = tickets.filter((t) => t.status === "pending").length;
      const pendingActionsCount = pendingTicketsCount + pendingStopUpdatesCount;

      return {
        currentDate,
        baseRisk1R,
        minRiskMult,
        minRiskYuan,
        maxAddCount,
        limitMultPct,
        iceOpenBuy,
        abnormalRadarEnabled,
        riskGrades: getRiskGrades(),
        params: getBreakoutParams(),
        macro,
        subStrategies: Object.keys(SUB_STRATEGIES).map((k) => {
          const m = SUB_STRATEGIES[k];
          return Object.assign({}, m, { fired: firedSet.has(k) });
        }),
        visualTags: visualTags.map((t) => Object.assign({}, t)),
        abnormalRules: ABNORMAL_CANDLE_RULES.map((r) => Object.assign({}, r)),
        trimReasons: trimReasons.map((r) => Object.assign({}, r)),
        addSkipReasons: addSkipReasons.map((r) => Object.assign({}, r)),
        subjectiveSkipAddCount: tickets.filter((t) => t.kind === "add_pos" && t.status === "skipped" && t.skipCategory === "subjective").length,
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
        totalLockedProfitYuan,
        totalLockedProfitR,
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
        stopUpdateRows,
        pendingStopUpdatesCount,
        pendingStopExitCount,
        pendingHoldOpsCount,
        tickets: tickets.map((t) => Object.assign({}, t)),
        pendingTicketsCount,
        pendingActionsCount,
        trimRecords: trimRecords.filter((tr) => !tr.undone).map((tr) => Object.assign({}, tr)),
        holdings: enrichedHoldings,
        boardHoldings
      };
    }

    function setCashPool(val) {
      cashPool = Math.max(0, Number(val) || 0);
      return { ok: true, data: compute() };
    }

    function cloneMacroFires() {
      const out = {};
      MACRO_STAGES.forEach((m) => { out[m.id] = (macroFires[m.id] || []).slice(); });
      return out;
    }

    function getBreakoutParams() {
      return {
        baseRisk1R,
        minRiskMult,
        maxAddCount,
        gradeMultA: Number(gradeMults.A),
        gradeMultB: Number(gradeMults.B),
        gradeMultC: Number(gradeMults.C),
        limitMultPct: Number(limitMultPct),
        iceOpenBuy: Boolean(iceOpenBuy),
        abnormalRadarEnabled: Boolean(abnormalRadarEnabled),
        macroFires: cloneMacroFires()
      };
    }

    function updateBreakoutParams(patch) {
      const p = patch || {};
      if (p.baseRisk1R !== undefined) baseRisk1R = Math.max(500, Math.round(Number(p.baseRisk1R) || BASE_RISK_1R));
      if (p.minRiskMult !== undefined) minRiskMult = Math.max(0.2, Math.min(1.0, Number(p.minRiskMult) || MIN_RISK_MULT));
      if (p.maxAddCount !== undefined) maxAddCount = Math.max(0, Math.min(6, Math.round(Number(p.maxAddCount))));
      if (p.gradeMultA !== undefined) gradeMults.A = Math.max(0.5, Math.min(2.0, Number(p.gradeMultA) || 1.0));
      if (p.gradeMultB !== undefined) gradeMults.B = Math.max(0.3, Math.min(1.5, Number(p.gradeMultB) || 0.7));
      if (p.gradeMultC !== undefined) gradeMults.C = Math.max(0.2, Math.min(1.0, Number(p.gradeMultC) || 0.5));
      if (p.limitMultPct !== undefined) limitMultPct = Math.max(0, Math.min(10, Number(p.limitMultPct)));
      if (p.iceOpenBuy !== undefined) iceOpenBuy = Boolean(p.iceOpenBuy);
      else if (p.icePlatformOpenBuy !== undefined) iceOpenBuy = Boolean(p.icePlatformOpenBuy);
      if (p.abnormalRadarEnabled !== undefined) abnormalRadarEnabled = Boolean(p.abnormalRadarEnabled);
      if (p.macroFires && typeof p.macroFires === "object") {
        const validSubs = ["platform", "relay", "reversal"];
        MACRO_STAGES.forEach((m) => {
          if (Array.isArray(p.macroFires[m.id])) {
            macroFires[m.id] = validSubs.filter((k) => p.macroFires[m.id].includes(k));
          }
        });
      }

      const grades = getRiskGrades();
      Object.keys(signalState).forEach((code) => {
        const st = signalState[code];
        if (!st.decision) {
          const g = grades.find((x) => x.id === st.grade);
          if (g) st.riskYuan = Math.round((baseRisk1R * g.mult) / 100) * 100;
          st.scaledRiskYuan = null;
        } else if (st.decision.kind === "adopted") {
          syncPendingOpenTicket(code);
        }
      });
      return { ok: true, data: compute() };
    }

    function setBaseRisk1R(val) {
      return updateBreakoutParams({ baseRisk1R: val });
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
      const g = getRiskGrades().find((x) => x.id === gradeId);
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
      const matched = getRiskGrades().find((g) => Math.round((baseRisk1R * g.mult) / 100) * 100 === val);
      signalState[code].grade = matched ? matched.id : "custom";
      return { ok: true, data: compute() };
    }

    function setSignalNote(code, note) {
      if (!signalState[code]) return { ok: false };
      signalState[code].note = String(note || "").trim().slice(0, 80);
      if (signalState[code].decision) {
        signalState[code].decision.note = signalState[code].note;
      }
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

    function addCustomTag(label, toneOrCat, desc) {
      const text = String(label || "").trim().slice(0, 12);
      if (!text) return { ok: false, reason: "标签不能为空" };
      const exists = visualTags.find((t) => t.label === text);
      if (exists) return { ok: true, tag: exists, data: compute() };
      const cat = toneOrCat === "pos" || toneOrCat === "adopt"
        ? "adopt"
        : toneOrCat === "objective" || toneOrCat === "muted"
          ? "objective"
          : "subjective";
      const tone = cat === "adopt" ? "pos" : cat === "objective" ? "muted" : "warn";
      const tag = {
        id: "custom_" + Date.now() + "_" + visualTags.length,
        label: text,
        tone,
        category: cat,
        desc: String(desc || "自定义开仓把关标准（系统设置维护）").trim()
      };
      visualTags.push(tag);
      return { ok: true, tag, data: compute() };
    }

    function removeVisualTag(id) {
      const idx = visualTags.findIndex((t) => t.id === id);
      if (idx === -1) return { ok: false, reason: "未找到该把关标签" };
      visualTags.splice(idx, 1);
      return { ok: true, data: compute() };
    }

    function setVisualTags(list) {
      if (!Array.isArray(list)) return { ok: false, reason: "标签列表格式无效" };
      visualTags = list
        .filter((t) => t && String(t.label || "").trim())
        .map((t, i) => ({
          id: String(t.id || ("vtag_" + i)),
          label: String(t.label).trim().slice(0, 12),
          tone: t.tone === "pos" ? "pos" : "warn",
          desc: String(t.desc || "").trim()
        }));
      return { ok: true, data: compute() };
    }

    function addTrimReason(label, desc) {
      const text = String(label || "").trim().slice(0, 12);
      if (!text) return { ok: false, reason: "减仓情形名称不能为空" };
      const exists = trimReasons.find((r) => r.label === text);
      if (exists) return { ok: true, reasonObj: exists, data: compute() };
      const item = {
        id: "trim_" + Date.now() + "_" + trimReasons.length,
        label: text,
        desc: String(desc || "自定义主观提前减仓情形（系统设置维护）").trim()
      };
      trimReasons.push(item);
      return { ok: true, reasonObj: item, data: compute() };
    }

    function removeTrimReason(id) {
      const idx = trimReasons.findIndex((r) => r.id === id);
      if (idx === -1) return { ok: false, reason: "未找到该减仓情形" };
      trimReasons.splice(idx, 1);
      return { ok: true, data: compute() };
    }

    function setTrimReasons(list) {
      if (!Array.isArray(list)) return { ok: false, reason: "减仓情形格式无效" };
      trimReasons = list
        .filter((r) => r && String(r.label || "").trim())
        .map((r, i) => ({
          id: String(r.id || ("trim_" + i)),
          label: String(r.label).trim().slice(0, 12),
          desc: String(r.desc || "").trim()
        }));
      return { ok: true, data: compute() };
    }

    function addAddSkipReason(label, category, desc) {
      const text = String(label || "").trim().slice(0, 14);
      if (!text) return { ok: false, reason: "暂不加仓情形名称不能为空" };
      const exists = addSkipReasons.find((r) => r.label === text);
      if (exists) return { ok: true, reasonObj: exists, data: compute() };
      const item = {
        id: "skipadd_" + Date.now() + "_" + addSkipReasons.length,
        label: text,
        category: category === "objective" ? "objective" : "subjective",
        desc: String(desc || "自定义暂不加仓情形（系统设置维护）").trim()
      };
      addSkipReasons.push(item);
      return { ok: true, reasonObj: item, data: compute() };
    }

    function removeAddSkipReason(id) {
      const idx = addSkipReasons.findIndex((r) => r.id === id);
      if (idx === -1) return { ok: false, reason: "未找到该暂不加仓情形" };
      addSkipReasons.splice(idx, 1);
      return { ok: true, data: compute() };
    }

    function setAddSkipReasons(list) {
      if (!Array.isArray(list)) return { ok: false, reason: "暂不加仓情形格式无效" };
      addSkipReasons = list
        .filter((r) => r && String(r.label || "").trim())
        .map((r, i) => ({
          id: String(r.id || ("skipadd_" + i)),
          label: String(r.label).trim().slice(0, 14),
          category: r.category === "objective" ? "objective" : "subjective",
          desc: String(r.desc || "").trim()
        }));
      return { ok: true, data: compute() };
    }

    function adoptSignal(code, opts) {
      const sig = signals.find((s) => s.code === code);
      const st = signalState[code];
      if (!sig || !st) return { ok: false, reason: "未找到该信号" };
      if (st.decision) return { ok: false, reason: "该信号已有结论，请先撤销" };
      if (st.riskYuan <= 0) return { ok: false, reason: "单笔风险 1R 须大于 0" };
      if (opts && opts.note !== undefined) st.note = String(opts.note || "").trim().slice(0, 80);
      const macro = getMacro();
      const lm = getLimitMult(sig, macro);
      const isIceOpen = lm.isIceOpen;
      const sizing = calcRiskSizing(sig.entryPrice, sig.initStop, st.riskYuan, lm.limitMult);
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
          gradeTxt + " · " +
          (isIceOpen ? "开盘买" : ("限价 ¥" + sizing.limitPrice.toFixed(2))) +
          " · 1R ¥" + sizing.riskYuan.toLocaleString("zh-CN"),
        refPrice: isIceOpen ? sig.entryPrice : sizing.limitPrice,
        shares: sizing.shares,
        riskYuan: sizing.riskYuan,
        note: st.note || "",
        status: "pending",
        execSnapshot: null
      });
      st.decision = { kind: "adopted", ticketId: tid, sizing, grade: st.grade, tags: st.tags.slice(), note: st.note || "" };
      return { ok: true, ticketId: tid, data: compute() };
    }

    function skipSignal(code, opts) {
      const st = signalState[code];
      if (!st) return { ok: false };
      if (st.decision) return { ok: false, reason: "该信号已有结论，请先撤销" };
      if (opts && opts.note !== undefined) st.note = String(opts.note || "").trim().slice(0, 80);
      st.decision = { kind: "skipped", tags: st.tags.slice(), note: st.note || "" };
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
      const hasCustomFee = o.fee !== undefined && o.fee !== null && o.fee !== "" && Number.isFinite(Number(o.fee));
      const calcFee = (grossAmt, rate) => hasCustomFee
        ? Math.max(0, Number(Number(o.fee).toFixed(2)))
        : Number(Math.max(1, grossAmt * rate).toFixed(2));

      if (tk.kind === "open_buy") {
        const gross = Number((fillPrice * shares).toFixed(2));
        const fee = calcFee(gross, 0.00015);
        const outlay = Number((gross + fee).toFixed(2));
        if (outlay > cashPool + 0.01) {
          return { ok: false, reason: "账本 B 可用资金 ¥" + Math.round(cashPool).toLocaleString("zh-CN") + " 不足本次开仓 ¥" + Math.round(outlay).toLocaleString("zh-CN") };
        }
        cashPool = Number((cashPool - outlay).toFixed(2));
        const hid = "B-" + tk.code.replace(/\.(SH|SZ)$/i, "");
        const srcSig = signals.find((s) => s.code === tk.code);
        const initStopVal = tk.initStop || Number((fillPrice * 0.93).toFixed(2));
        const initBars = srcSig && srcSig.bars && srcSig.bars.length
          ? srcSig.bars.map((b, bi, arr) => Object.assign({}, b, {
              up20: b.ma20 !== null ? Number((b.ma20 * 1.08).toFixed(2)) : null,
              trail: bi === arr.length - 1 ? initStopVal : null
            }))
          : [];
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
          initStop: initStopVal,
          riskUnitR: tk.riskYuan || BASE_RISK_1R,
          curPrice: fillPrice,
          brokerStopPrice: initStopVal,
          prevBrokerStopPrice: initStopVal,
          curStop: initStopVal,
          stopUpdateConfirmed: false,
          trailNote: "初始止损冻结期（第 5 根起抬）",
          addCount: 0,
          addBarIndices: [],
          bars: initBars,
          entryBarIdx: Math.max(0, initBars.length - 1),
          status: "holding"
        };
        holdings.unshift(newHolding);
        tk.status = "executed";
        tk.execSnapshot = { fillPrice, shares, fee, outlay, createdHoldingId: hid, ledgerTradeId: null };
        const subLbl = (SUB_STRATEGIES[tk.sub] && SUB_STRATEGIES[tk.sub].label) || "趋势突破";
        return {
          ok: true,
          data: compute(),
          tradeMeta: {
            date: currentDate,
            type: "buy",
            name: tk.name,
            code: tk.code,
            lotId: hid,
            ticketId: tk.id,
            price: fillPrice,
            shares,
            grossAmt: gross,
            fee,
            netCashflow: -outlay,
            realizedPnl: null,
            note: subLbl + "·首次开仓 (" + (tk.grade || "A") + "级)"
          }
        };
      }

      if (tk.kind === "add_pos") {
        const h = holdings.find((x) => x.id === tk.holdingId);
        if (!h || h.shares <= 0) return { ok: false, reason: "未找到对应在途持仓" };
        if ((h.addCount || 0) >= MAX_ADD_COUNT) {
          return { ok: false, reason: "已达单票最大加仓上限（" + MAX_ADD_COUNT + " 次）" };
        }
        const gross = Number((fillPrice * shares).toFixed(2));
        const fee = calcFee(gross, 0.00015);
        const outlay = Number((gross + fee).toFixed(2));
        if (outlay > cashPool + 0.01) {
          return { ok: false, reason: "账本 B 可用资金 ¥" + Math.round(cashPool).toLocaleString("zh-CN") + " 不足本次加仓 ¥" + Math.round(outlay).toLocaleString("zh-CN") };
        }
        const prev = { shares: h.shares, avgCost: h.avgCost, addCount: h.addCount, status: h.status, addBarIndices: (h.addBarIndices || []).slice(), lots: (h.lots || []).map((x) => Object.assign({}, x)) };
        const nextShares = h.shares + shares;
        h.avgCost = Number(((h.shares * h.avgCost + gross) / nextShares).toFixed(3));
        h.shares = nextShares;
        h.addCount += 1;
        const lastBarIdx = Math.max(0, (h.bars ? h.bars.length - 1 : 0));
        h.addBarIndices = (h.addBarIndices || []).concat([lastBarIdx]);
        h.lots = (h.lots || []).concat([{ idx: lastBarIdx, price: fillPrice, shares }]);
        h.status = "holding";
        cashPool = Number((cashPool - outlay).toFixed(2));
        tk.status = "executed";
        tk.execSnapshot = { fillPrice, shares, fee, outlay, prevHolding: prev, ledgerTradeId: null };
        const subLbl = (SUB_STRATEGIES[h.sub] && SUB_STRATEGIES[h.sub].label) || "趋势突破";
        return {
          ok: true,
          data: compute(),
          tradeMeta: {
            date: currentDate,
            type: "buy",
            name: h.name,
            code: h.code,
            lotId: h.id,
            ticketId: tk.id,
            price: fillPrice,
            shares,
            grossAmt: gross,
            fee,
            netCashflow: -outlay,
            realizedPnl: null,
            note: subLbl + "·实盈加仓 (" + h.addCount + "/" + MAX_ADD_COUNT + ")"
          }
        };
      }

      if (tk.kind === "stop_exit") {
        const h = holdings.find((x) => x.id === tk.holdingId);
        if (!h || h.shares <= 0) return { ok: false, reason: "未找到对应在途持仓" };
        const sellShares = h.shares;
        const gross = Number((fillPrice * sellShares).toFixed(2));
        const fee = calcFee(gross, 0.00115);
        const netProceeds = Math.max(0, Number((gross - fee).toFixed(2)));
        const realizedPnl = Number((netProceeds - sellShares * h.avgCost).toFixed(2));
        const realizedR = h.riskUnitR > 0 ? Number((realizedPnl / h.riskUnitR).toFixed(2)) : 0;
        const prev = { shares: h.shares, status: h.status };
        h.shares = 0;
        h.status = "closed";
        cashPool = Number((cashPool + netProceeds).toFixed(2));
        tk.status = "executed";
        tk.execSnapshot = { fillPrice, shares: sellShares, fee, netProceeds, realizedR, prevHolding: prev, ledgerTradeId: null };
        const subLbl = (SUB_STRATEGIES[h.sub] && SUB_STRATEGIES[h.sub].label) || "趋势突破";
        const rTag = (realizedR >= 0 ? "+" : "−") + Math.abs(realizedR).toFixed(1) + "R";
        return {
          ok: true,
          data: compute(),
          tradeMeta: {
            date: currentDate,
            type: "sell",
            name: h.name,
            code: h.code,
            lotId: h.id,
            ticketId: tk.id,
            price: fillPrice,
            shares: sellShares,
            grossAmt: gross,
            fee,
            netCashflow: netProceeds,
            realizedPnl,
            note: subLbl + "·条件单平仓 (" + rTag + ")"
          }
        };
      }

      if (tk.kind === "manual_trim") {
        const h = holdings.find((x) => x.id === tk.holdingId);
        if (!h || h.shares <= 0) return { ok: false, reason: "未找到可减仓在途持仓" };
        const sellShares = Math.min(h.shares, Math.max(100, Math.floor(shares / 100) * 100));
        if (sellShares < 100 || sellShares > h.shares) {
          return { ok: false, reason: "减仓股数须为整百股且不超过当前持仓" };
        }
        const gross = Number((fillPrice * sellShares).toFixed(2));
        const fee = calcFee(gross, 0.00115);
        const netProceeds = Math.max(0, Number((gross - fee).toFixed(2)));
        const realizedPnl = Number((netProceeds - sellShares * h.avgCost).toFixed(2));
        const realizedR = h.riskUnitR > 0 ? Number((realizedPnl / h.riskUnitR).toFixed(2)) : 0;
        const prev = { shares: h.shares, status: h.status };
        h.shares = prev.shares - sellShares;
        if (h.shares === 0) h.status = "closed";
        cashPool = Number((cashPool + netProceeds).toFixed(2));
        tk.status = "executed";
        tk.execSnapshot = { fillPrice, shares: sellShares, fee, netProceeds, realizedR, inShadowLedger: true, prevHolding: prev, ledgerTradeId: null };
        const subLbl = (SUB_STRATEGIES[h.sub] && SUB_STRATEGIES[h.sub].label) || "趋势突破";
        const rTag = (realizedR >= 0 ? "+" : "−") + Math.abs(realizedR).toFixed(1) + "R";
        return {
          ok: true,
          data: compute(),
          tradeMeta: {
            date: currentDate,
            type: "sell",
            name: h.name,
            code: h.code,
            lotId: h.id,
            ticketId: tk.id,
            price: fillPrice,
            shares: sellShares,
            grossAmt: gross,
            fee,
            netCashflow: netProceeds,
            realizedPnl,
            note: subLbl + "·提前减仓 (" + rTag + " · 记入影子)"
          }
        };
      }

      return { ok: false, reason: "未知票据类型" };
    }

    function skipTicket(ticketId, opts) {
      const tk = tickets.find((t) => t.id === ticketId);
      if (!tk || tk.status !== "pending") return { ok: false };
      tk.status = "skipped";
      if (tk.kind === "add_pos") {
        const o = opts || {};
        const fallback = addSkipReasons[0] || ADD_SKIP_REASON_TAGS[0];
        const reasonObj = addSkipReasons.find((r) => r.id === o.reasonTag) || fallback;
        tk.skipReasonTag = reasonObj.id;
        tk.skipReasonLabel = reasonObj.label;
        tk.skipCategory = reasonObj.category; // subjective | objective
        tk.skipNote = String(o.note || "").trim().slice(0, 80);
        tk.inShadowLedger = true;
      }
      return { ok: true, data: compute() };
    }

    function undoTicket(ticketId) {
      const tk = tickets.find((t) => t.id === ticketId);
      if (!tk || tk.status === "pending") return { ok: false };
      if (tk.status === "skipped") {
        tk.status = "pending";
        tk.skipReasonTag = null;
        tk.skipReasonLabel = null;
        tk.skipCategory = null;
        tk.skipNote = "";
        return { ok: true, data: compute() };
      }
      const snap = tk.execSnapshot;
      const reversedTradeId = snap && snap.ledgerTradeId ? snap.ledgerTradeId : null;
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
            if (snap.prevHolding.addBarIndices) h.addBarIndices = snap.prevHolding.addBarIndices.slice();
            if (snap.prevHolding.lots) h.lots = snap.prevHolding.lots.map((x) => Object.assign({}, x));
          }
          cashPool = Number((cashPool + snap.outlay).toFixed(2));
        } else if (tk.kind === "stop_exit" || tk.kind === "manual_trim") {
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
      return { ok: true, data: compute(), reversedTradeId };
    }

    function setTicketTradeId(ticketId, tradeId) {
      const tk = tickets.find((t) => t.id === ticketId);
      if (tk && tk.execSnapshot) {
        tk.execSnapshot.ledgerTradeId = tradeId || null;
      }
    }

    function confirmStopOrderUpdate(holdingId) {
      const h = holdings.find((x) => x.id === holdingId);
      if (!h) return { ok: false, reason: "未找到对应在途持仓" };
      h.brokerStopPrice = h.curStop;
      h.stopUpdateConfirmed = true;
      return { ok: true, data: compute() };
    }

    function undoStopOrderUpdate(holdingId) {
      const h = holdings.find((x) => x.id === holdingId);
      if (!h) return { ok: false, reason: "未找到对应在途持仓" };
      h.brokerStopPrice = h.prevBrokerStopPrice;
      h.stopUpdateConfirmed = false;
      return { ok: true, data: compute() };
    }

    /* 在「持仓复盘大浮窗」中发起主观提前减/平仓计划（落入主屏该股名下统一填实际卖出价回写） */
    function planManualTrim(holdingId, opts) {
      const h = holdings.find((x) => x.id === holdingId);
      if (!h || h.shares <= 0) return { ok: false, reason: "未找到可减仓在途持仓" };
      const o = opts || {};
      const ratio = Number(o.ratio) > 0 ? Math.min(1, Number(o.ratio)) : 0.5;
      const sellShares = ratio >= 0.99
        ? h.shares
        : Math.max(100, Math.min(h.shares, Math.floor((h.shares * ratio) / 100) * 100));
      const ratioLabel = ratio >= 0.99 ? "提前全平" : ratio <= 0.36 ? "减 1/3" : "减 1/2";
      const reasonFallback = trimReasons[trimReasons.length - 1] || TRIM_REASON_TAGS[TRIM_REASON_TAGS.length - 1];
      const reasonObj = trimReasons.find((r) => r.id === o.reasonTag) || reasonFallback;
      const noteText = String(o.note || "").trim().slice(0, 80);
      const triggerTxt = ratioLabel + " · " + reasonObj.label + (noteText ? (" · " + noteText) : "");
      const existing = tickets.find((t) => t.kind === "manual_trim" && t.holdingId === h.id && t.status === "pending");
      if (existing) {
        existing.ratio = ratio;
        existing.shares = sellShares;
        existing.refPrice = h.curPrice;
        existing.reasonTag = reasonObj.id;
        existing.reasonLabel = reasonObj.label;
        existing.note = noteText;
        existing.inShadowLedger = true;
        existing.triggerText = triggerTxt;
        return { ok: true, ticketId: existing.id, data: compute() };
      }
      ticketSeq += 1;
      const tid = "TK-" + ticketSeq;
      tickets.push({
        id: tid,
        kind: "manual_trim",
        holdingId: h.id,
        code: h.code,
        name: h.name,
        sub: h.sub,
        ratio,
        reasonTag: reasonObj.id,
        reasonLabel: reasonObj.label,
        note: noteText,
        inShadowLedger: true,
        triggerText: triggerTxt,
        refPrice: h.curPrice,
        shares: sellShares,
        riskYuan: h.riskUnitR || BASE_RISK_1R,
        status: "pending",
        execSnapshot: null
      });
      return { ok: true, ticketId: tid, data: compute() };
    }

    function cancelManualTrim(ticketId) {
      const idx = tickets.findIndex((t) => t.id === ticketId && t.kind === "manual_trim" && t.status === "pending");
      if (idx === -1) return { ok: false, reason: "未找到待撤销的减仓计划" };
      tickets.splice(idx, 1);
      return { ok: true, data: compute() };
    }

    /* 异常 K 线主观提前减仓 / 清仓（原未减仓位自动留存影子对照，支持原位撤销） */
    function trimHolding(holdingId, opts) {
      const h = holdings.find((x) => x.id === holdingId);
      if (!h || h.shares <= 0) return { ok: false, reason: "未找到可减仓在途持仓" };
      const o = opts || {};
      const ratio = Number(o.ratio) > 0 ? Math.min(1, Number(o.ratio)) : 0.5;
      const fillPrice = Number(o.fillPrice) > 0 ? Number(o.fillPrice) : h.curPrice;
      const sellShares = ratio >= 0.99
        ? h.shares
        : Math.max(100, Math.min(h.shares, Math.floor((h.shares * ratio) / 100) * 100));
      if (sellShares < 100 || sellShares > h.shares) {
        return { ok: false, reason: "减仓股数须为整百股且不超过当前持仓" };
      }
      const gross = Number((fillPrice * sellShares).toFixed(2));
      const fee = Number(Math.max(1, gross * 0.00115).toFixed(2));
      const netProceeds = Math.max(0, Number((gross - fee).toFixed(2)));
      const realizedR = h.riskUnitR > 0
        ? Number(((netProceeds - sellShares * h.avgCost) / h.riskUnitR).toFixed(2))
        : 0;
      const prevShares = h.shares;
      const prevStatus = h.status;
      h.shares = prevShares - sellShares;
      if (h.shares === 0) h.status = "closed";
      cashPool = Number((cashPool + netProceeds).toFixed(2));
      const id = "TRIM-" + (trimSeq++);
      const reasonObj = trimReasons.find((r) => r.id === o.reasonTag) || trimReasons[0] || TRIM_REASON_TAGS[0];
      const rec = {
        id,
        holdingId: h.id,
        code: h.code,
        name: h.name,
        date: currentDate,
        ratio,
        sellShares,
        fillPrice,
        netProceeds,
        realizedR,
        reasonTag: reasonObj.id,
        reasonLabel: reasonObj.label,
        inShadowLedger: true,
        prevShares,
        prevStatus,
        undone: false
      };
      trimRecords.unshift(rec);
      return { ok: true, trimId: id, record: rec, data: compute() };
    }

    function undoTrimHolding(trimId) {
      const rec = trimRecords.find((r) => r.id === trimId && !r.undone);
      if (!rec) return { ok: false, reason: "未找到可撤销的减仓记录" };
      const h = holdings.find((x) => x.id === rec.holdingId);
      if (h) {
        h.shares = rec.prevShares;
        h.status = rec.prevStatus;
      }
      cashPool = Math.max(0, Number((cashPool - rec.netProceeds).toFixed(2)));
      rec.undone = true;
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
      MAX_ADD_COUNT,
      MACRO_STAGES,
      SUB_STRATEGIES,
      RISK_GRADES,
      VISUAL_TAGS,
      ABNORMAL_CANDLE_RULES,
      TRIM_REASON_TAGS,
      ADD_SKIP_REASON_TAGS,
      compute,
      setMacroStage,
      setCashPool,
      getBreakoutParams,
      updateBreakoutParams,
      setBaseRisk1R,
      setSignalGrade,
      setSignalRisk,
      setSignalNote,
      scaleAdoptedToCash,
      resetAdoptedScale,
      toggleVisualTag,
      addCustomTag,
      removeVisualTag,
      setVisualTags,
      addTrimReason,
      removeTrimReason,
      setTrimReasons,
      addAddSkipReason,
      removeAddSkipReason,
      setAddSkipReasons,
      adoptSignal,
      skipSignal,
      undoSignalDecision,
      executeTicket,
      skipTicket,
      undoTicket,
      setTicketTradeId,
      confirmStopOrderUpdate,
      undoStopOrderUpdate,
      planManualTrim,
      cancelManualTrim,
      trimHolding,
      undoTrimHolding
    };
  }

  window.PPBModules.breakoutEngine = {
    BASE_RISK_1R,
    MIN_RISK_MULT,
    MAX_ADD_COUNT,
    MACRO_STAGES,
    SUB_STRATEGIES,
    RISK_GRADES,
    VISUAL_TAGS,
    ABNORMAL_CANDLE_RULES,
    TRIM_REASON_TAGS,
    ADD_SKIP_REASON_TAGS,
    evalAddGates,
    calcRiskSizing,
    detectAbnormalCandles,
    createStore
  };
})();

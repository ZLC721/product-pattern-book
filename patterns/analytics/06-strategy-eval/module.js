/* 06 策略评估中枢（Strategy Evaluation Hub · 进攻曲线 × 永续收息双轮版）· 单一事实源组件
 * 暴露：window.PPBModules.strategyEvalHub.mount(container, options)
 * 全盘总览双轮架构（零二级切签、零多余说明文字、严丝合缝对齐）：
 * - 上半区（72% : 28%）：
 *   左 72% · 进攻盘（策略 A + B）5 年净值曲线 vs 沪深 300（极淡 0% 基准线、精确日期选择、默认关闭重大节点、对齐 X 轴的极简无缩略图滑轨）；
 *   右 28% · 永续收息盘（策略 C）5 年实际已收 vs 预期全年股息阶梯柱图（不强画假折线，直观呈现现金流滚雪球与成本股息率 YOC）。
 * - 下半区（100%）：
 *   独立 5～10 年可扩展月/年收益热力网格（最新年份置顶、5 档克制私行配色），顶沿配 1 行 28px 极轻联动贡献条（默认显示当前区间 A/B 贡献；悬停或点击单月/整年即联动显示该月/年贡献，并在曲线上标出高亮带且不缩放）。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* 分别按策略 A（周期轮动：稳健趋势 + 下行防守走平）与策略 B（趋势突破：小亏磨底 + 主线陡峭爆发）的真实性格模拟 5 年独立月度收益率与贡献 */
  const OV_MONTHS = [
    /* 2022（熊市防御年：A 靠风控/空仓防守小盈；B 多数时间磨底小亏，仅 6 月/11 月主线反弹爆发） */
    { ym: "2022-01", a: -1.3, b: -0.9, retA: -1.8, retB: -3.2, bench: -5.2 },
    { ym: "2022-02", a:  0.4, b: -0.2, retA:  0.6, retB: -0.8, bench:  0.4 },
    { ym: "2022-03", a: -1.1, b: -1.0, retA: -1.5, retB: -3.6, bench: -6.8 },
    { ym: "2022-04", a: -0.6, b: -0.7, retA: -0.8, retB: -2.5, bench: -4.9 },
    { ym: "2022-05", a:  1.1, b:  0.7, retA:  1.5, retB:  2.6, bench:  1.9 },
    { ym: "2022-06", a:  1.7, b:  1.9, retA:  2.4, retB:  6.8, bench:  6.4 },
    { ym: "2022-07", a: -0.4, b: -0.6, retA: -0.5, retB: -2.2, bench: -4.8 },
    { ym: "2022-08", a:  0.0, b: -0.5, retA:  0.0, retB: -1.8, bench: -2.2 },
    { ym: "2022-09", a: -0.3, b: -0.8, retA: -0.4, retB: -2.9, bench: -5.7 },
    { ym: "2022-10", a:  0.2, b:  0.1, retA:  0.3, retB:  0.4, bench: -3.9 },
    { ym: "2022-11", a:  1.6, b:  1.8, retA:  2.2, retB:  6.4, bench:  6.8 },
    { ym: "2022-12", a:  0.5, b: -0.2, retA:  0.7, retB: -0.7, bench:  0.5 },
    /* 2023（结构震荡年：A 稳健吃红利/周期波段；B 在 1 月/7 月抓主线拉升，其余震荡期横盘微磨损） */
    { ym: "2023-01", a:  1.4, b:  1.4, retA:  1.9, retB:  5.1, bench:  5.4 },
    { ym: "2023-02", a: -0.3, b: -0.4, retA: -0.4, retB: -1.5, bench: -2.1 },
    { ym: "2023-03", a:  0.6, b:  0.8, retA:  0.8, retB:  2.9, bench: -0.5 },
    { ym: "2023-04", a:  0.5, b: -0.5, retA:  0.7, retB: -1.8, bench: -0.6 },
    { ym: "2023-05", a: -0.7, b: -0.6, retA: -1.0, retB: -2.2, bench: -4.7 },
    { ym: "2023-06", a:  0.7, b:  0.4, retA:  1.0, retB:  1.5, bench:  1.1 },
    { ym: "2023-07", a:  1.1, b:  1.3, retA:  1.5, retB:  4.6, bench:  3.8 },
    { ym: "2023-08", a: -0.6, b: -0.9, retA: -0.8, retB: -3.2, bench: -5.4 },
    { ym: "2023-09", a: -0.1, b: -0.4, retA: -0.1, retB: -1.4, bench: -2.0 },
    { ym: "2023-10", a: -0.2, b: -0.5, retA: -0.3, retB: -1.8, bench: -3.2 },
    { ym: "2023-11", a:  0.8, b:  0.6, retA:  1.1, retB:  2.2, bench: -1.8 },
    { ym: "2023-12", a:  0.6, b: -0.2, retA:  0.8, retB: -0.7, bench: -1.5 },
    /* 2024（反转大年：A 年初风控浅跌、稳步抬升；B 在 2 月与 9 月抓主线大幅脉冲拉升） */
    { ym: "2024-01", a: -0.9, b: -0.9, retA: -1.2, retB: -3.3, bench: -6.3 },
    { ym: "2024-02", a:  1.7, b:  2.1, retA:  2.4, retB:  7.5, bench:  7.8 },
    { ym: "2024-03", a:  0.6, b:  0.1, retA:  0.8, retB:  0.4, bench:  0.6 },
    { ym: "2024-04", a:  1.0, b:  0.5, retA:  1.4, retB:  1.8, bench:  1.9 },
    { ym: "2024-05", a:  0.4, b: -0.3, retA:  0.5, retB: -1.1, bench: -0.7 },
    { ym: "2024-06", a: -0.4, b: -0.5, retA: -0.6, retB: -1.8, bench: -3.3 },
    { ym: "2024-07", a: -0.1, b: -0.3, retA: -0.1, retB: -1.1, bench: -0.6 },
    { ym: "2024-08", a: -0.3, b: -0.6, retA: -0.4, retB: -2.2, bench: -3.5 },
    { ym: "2024-09", a:  2.4, b:  2.7, retA:  3.3, retB:  9.6, bench: 14.5 },
    { ym: "2024-10", a: -0.3, b: -0.4, retA: -0.4, retB: -1.4, bench: -3.1 },
    { ym: "2024-11", a:  0.8, b:  0.6, retA:  1.1, retB:  2.2, bench:  0.7 },
    { ym: "2024-12", a:  0.7, b: -0.1, retA:  1.0, retB: -0.4, bench:  0.5 },
    /* 2025（慢牛上行年：A 平滑阶梯复利；B 震荡期小回撤、3/6/9 月爆发拉升） */
    { ym: "2025-01", a:  0.5, b: -0.2, retA:  0.7, retB: -0.7, bench:  0.4 },
    { ym: "2025-02", a: -0.6, b: -0.7, retA: -0.8, retB: -2.5, bench: -2.1 },
    { ym: "2025-03", a:  1.4, b:  1.2, retA:  1.9, retB:  4.3, bench:  1.9 },
    { ym: "2025-04", a:  1.0, b:  0.3, retA:  1.4, retB:  1.1, bench:  0.9 },
    { ym: "2025-05", a: -0.3, b: -0.5, retA: -0.4, retB: -1.8, bench: -1.8 },
    { ym: "2025-06", a:  1.1, b:  0.9, retA:  1.5, retB:  3.2, bench:  2.2 },
    { ym: "2025-07", a:  1.3, b:  0.6, retA:  1.8, retB:  2.1, bench:  1.6 },
    { ym: "2025-08", a: -0.6, b: -0.8, retA: -0.8, retB: -2.9, bench: -2.6 },
    { ym: "2025-09", a:  1.8, b:  1.7, retA:  2.5, retB:  6.1, bench:  2.5 },
    { ym: "2025-10", a:  1.1, b:  0.4, retA:  1.5, retB:  1.4, bench:  1.3 },
    { ym: "2025-11", a:  0.7, b: -0.2, retA:  1.0, retB: -0.7, bench:  0.7 },
    { ym: "2025-12", a:  0.9, b:  0.4, retA:  1.2, retB:  1.4, bench:  1.1 },
    /* 2026（稳健复利年） */
    { ym: "2026-01", a:  0.9, b:  0.5, retA:  1.2, retB:  1.8, bench:  0.8 },
    { ym: "2026-02", a:  1.1, b:  0.8, retA:  1.5, retB:  2.9, bench:  1.2 },
    { ym: "2026-03", a:  0.8, b:  0.2, retA:  1.1, retB:  0.7, bench:  0.6 },
    { ym: "2026-04", a: -0.9, b: -1.0, retA: -1.2, retB: -3.6, bench: -4.2 },
    { ym: "2026-05", a:  1.5, b:  1.6, retA:  2.1, retB:  5.7, bench:  3.1 },
    { ym: "2026-06", a:  1.3, b:  0.8, retA:  1.8, retB:  2.9, bench:  1.9 },
    { ym: "2026-07", a:  0.9, b: -0.3, retA:  1.2, retB: -1.1, bench: -0.4 },
    { ym: "2026-08", a:  1.2, b:  0.6, retA:  1.7, retB:  2.1, bench:  1.7 },
    { ym: "2026-09", a:  1.1, b:  0.7, retA:  1.5, retB:  2.5, bench:  1.3 },
    { ym: "2026-10", a:  1.4, b:  1.5, retA:  1.9, retB:  5.4, bench:  1.5 },
    { ym: "2026-11", a: -0.7, b: -0.9, retA: -1.0, retB: -3.2, bench: -3.6 },
    { ym: "2026-12", a:  1.3, b:  0.9, retA:  1.8, retB:  3.2, bench:  4.1 }
  ].map((m) => Object.assign({}, m, { total: Number((m.a + m.b).toFixed(1)) }));

  const OV_MONTH_MAP = {};
  OV_MONTHS.forEach((m) => { OV_MONTH_MAP[m.ym] = m; });

  /* ===== 2. 永续收息盘（策略 C）5 年实际已收 vs 预期全年股息（万元，离散阶梯柱） ===== */
  const OV_DIVIDENDS = [
    { year: "2022", actual: 1.18, expected: 1.15, yoc: "5.1%", ongoing: false },
    { year: "2023", actual: 1.92, expected: 1.88, yoc: "5.4%", ongoing: false },
    { year: "2024", actual: 2.85, expected: 2.80, yoc: "5.6%", ongoing: false },
    { year: "2025", actual: 3.78, expected: 3.70, yoc: "5.7%", ongoing: false },
    { year: "2026", actual: 3.94, expected: 4.86, yoc: "5.8%", ongoing: true }
  ];

  const OV_MAJOR_EVENTS = [
    { ym: "2022-10", tag: "低位加仓", detail: "熊市低估区完成策略 A 分批建仓" },
    { ym: "2024-02", tag: "风控降仓", detail: "年初急跌触发动态仓位防守，反转期迅速回补" },
    { ym: "2024-09", tag: "趋势拉升", detail: "进攻盘顺势吃满主升段，单月 +4.4%" },
    { ym: "2026-11", tag: "移动风控", detail: "触发 −10% 移动风控清仓日经，守住回撤" }
  ];

  function buildOverviewDaily() {
    let seed = 20220104;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296 - 0.5;
    }
    const rows = [];
    const stepsPerMonth = 5;
    let navAB = 1.0, navA = 1.0, navAShadow = 1.0, navB = 1.0, navBench = 1.0;
    let cumA = 0, cumB = 0;

    rows.push({
      idx: 0, date: "2022-01-04", ym: "2022-01",
      navAB: 1.0, navA: 1.0, navAShadow: 1.0, navB: 1.0, navBench: 1.0,
      cumA: 0, cumB: 0
    });

    OV_MONTHS.forEach((m, mi) => {
      const sAB = navAB, eAB = sAB * (1 + m.total / 100);
      const sA = navA,   eA  = sA  * (1 + m.retA / 100);
      /* 纸面规则净值：略有执行/主观偏离差（实盘略胜纸面约 +0.5%/年） */
      const shadowDelta = (m.ym === "2026-09" || m.ym === "2025-09" || m.ym === "2024-09") ? -0.35 : (m.ym === "2026-11" || m.ym === "2026-07") ? 0.25 : -0.04;
      const sAS = navAShadow, eAS = sAS * (1 + (m.retA + shadowDelta) / 100);
      const sB = navB,   eB  = sB  * (1 + m.retB / 100);
      const sBM = navBench, eBM = sBM * (1 + m.bench / 100);
      const cA0 = cumA, cB0 = cumB;
      const [yy, mm] = m.ym.split("-").map(Number);

      /* 策略 A 性格：平滑周期、空仓防守月极低波；策略 B 性格：突破爆发前窄幅蓄势、回调更陡峭 */
      const isAFlat = Math.abs(m.retA) <= 0.4;
      const isBBurst = m.retB >= 4.0;
      const shockA = (m.ym === "2026-11" ? -0.026 : m.ym === "2026-04" ? -0.018 : m.ym === "2024-01" ? -0.018 : 0);
      const shockB = (m.ym === "2026-11" ? -0.058 : m.ym === "2026-04" ? -0.045 : m.ym === "2022-03" ? -0.042 : 0);
      const shockBM = (m.ym === "2026-11" ? -0.048 : m.ym === "2024-01" ? -0.045 : m.ym === "2026-04" ? -0.038 : 0);

      for (let j = 1; j <= stepsPerMonth; j++) {
        const t = j / stepsPerMonth;
        const bridge = Math.sin(Math.PI * t);
        const day = Math.min(28, Math.max(4, Math.round(3 + t * 25)));
        const dateStr = yy + "-" + String(mm).padStart(2, "0") + "-" + String(day).padStart(2, "0");

        const tA = isAFlat ? t : (0.5 - 0.5 * Math.cos(Math.PI * t));
        const waveA = ((isAFlat ? 0.0012 : 0.0038) * Math.sin(t * Math.PI * 2 + mi) + rnd() * (isAFlat ? 0.0025 : 0.0065) + shockA) * bridge;
        const curA = sA + (eA - sA) * tA + sA * waveA;
        const curAS = sAS + (eAS - sAS) * tA + sAS * (waveA * 0.96);

        const tB = isBBurst ? Math.pow(t, 1.85) : t;
        const waveB = (Math.sin(t * Math.PI * 2.8 + mi * 1.9) * 0.0085 + rnd() * 0.016 + shockB) * bridge;
        const curB = sB + (eB - sB) * tB + sB * waveB;

        const waveAB = (waveA * 0.72 + waveB * 0.28);
        const curAB = sAB + (eAB - sAB) * (0.72 * tA + 0.28 * tB) + sAB * waveAB;

        const waveBM = (Math.sin(t * Math.PI * 2.2 + mi * 1.3) * 0.007 + rnd() * 0.014 + shockBM) * bridge;
        const curBM = sBM + (eBM - sBM) * t + sBM * waveBM;

        rows.push({
          idx: rows.length,
          date: (mi === OV_MONTHS.length - 1 && j === stepsPerMonth) ? "2026-12-01" : dateStr,
          ym: m.ym,
          navAB: Number(curAB.toFixed(5)),
          navA: Number(curA.toFixed(5)),
          navAShadow: Number(curAS.toFixed(5)),
          navB: Number(curB.toFixed(5)),
          navBench: Number(curBM.toFixed(5)),
          cumA: Number((cA0 + m.a * t).toFixed(3)),
          cumB: Number((cB0 + m.b * t).toFixed(3))
        });
      }
      navAB = eAB; navA = eA; navAShadow = eAS; navB = eB; navBench = eBM;
      cumA = Number((cA0 + m.a).toFixed(3));
      cumB = Number((cB0 + m.b).toFixed(3));
    });
    return rows;
  }

  const OV_DAILY = buildOverviewDaily();

  function buildHeatYearRows(filterKey) {
    const byYear = {};
    OV_MONTHS.forEach((m) => {
      const y = m.ym.slice(0, 4);
      const mi = Number(m.ym.slice(5, 7)) - 1;
      const v = filterKey === "a" ? m.retA : filterKey === "b" ? m.retB : m.total;
      if (!byYear[y]) byYear[y] = { year: y, months: new Array(12).fill(null), compL: 1, compB: 1, sumA: 0, sumB: 0 };
      byYear[y].months[mi] = Object.assign({}, m, { val: v });
      byYear[y].compL *= (1 + v / 100);
      byYear[y].compB *= (1 + m.bench / 100);
      byYear[y].sumA += m.a;
      byYear[y].sumB += m.b;
    });
    return Object.keys(byYear).sort((a, b) => Number(b) - Number(a)).map((y) => {
      const r = byYear[y];
      const tot = (r.compL - 1) * 100;
      const bTot = (r.compB - 1) * 100;
      const raw = r.sumA + r.sumB;
      const scale = Math.abs(raw) > 0.05 ? tot / raw : 1;
      return { year: y, months: r.months, totalVal: tot, alphaVal: tot - bTot, aVal: r.sumA * scale, bVal: tot - r.sumA * scale };
    });
  }

  function findRangeIndicesForKey(kind, key) {
    let first = -1, last = -1;
    for (let i = 0; i < OV_DAILY.length; i++) {
      const match = kind === "year" ? OV_DAILY[i].ym.startsWith(key) : OV_DAILY[i].ym === key;
      if (match) {
        if (first < 0) first = i;
        last = i;
      }
    }
    if (first < 0) return null;
    return { sIdx: Math.max(0, first - 1), eIdx: last };
  }

  function findClosestDateIdx(dateStr, fallback) {
    if (!dateStr) return fallback;
    let best = fallback, bestDiff = Infinity;
    const target = new Date(dateStr + "T00:00:00").getTime();
    if (Number.isNaN(target)) return fallback;
    for (let i = 0; i < OV_DAILY.length; i++) {
      const diff = Math.abs(new Date(OV_DAILY[i].date + "T00:00:00").getTime() - target);
      if (diff < bestDiff) { bestDiff = diff; best = i; }
    }
    return best;
  }

  /* ===== 策略 A 极简调仓与未定投节点（默认关闭图层，图上仅以 ● 开仓 / ▼ 平仓 / ○ 未定投 标出，悬停查看结构化明细） ===== */
  const ROTA_TRADES = [
    { ym: "2022-03", kind: "sell", kindLbl: "平仓",   target: "高弹性组合",     tag: "−10% 移动风控" },
    { ym: "2022-11", kind: "buy",  kindLbl: "开仓",   target: "央企红利 / 银行", tag: "月初定投" },
    { ym: "2023-06", kind: "skip", kindLbl: "未定投", target: "银行 516310",    tag: "资金不足跳过" },
    { ym: "2024-01", kind: "sell", kindLbl: "平仓",   target: "家电 159730",    tag: "−10% 移动风控" },
    { ym: "2024-03", kind: "buy",  kindLbl: "开仓",   target: "芯片 / 黄金",    tag: "月初定投" },
    { ym: "2025-09", kind: "buy",  kindLbl: "开仓",   target: "银行 / 央企红利", tag: "月初定投" },
    { ym: "2026-04", kind: "skip", kindLbl: "未定投", target: "黄金 518880",    tag: "资金不足跳过" },
    { ym: "2026-11", kind: "sell", kindLbl: "平仓",   target: "日经 513880",    tag: "−10% 移动风控" }
  ];

  const DATA = {
    rotation: {
      title: "策略 A · 周期轮动",
      ddRedline: -12,
      /* 全赛道事后环境复盘表（100% 由历史行情 + 成交台账自动计算，无人工评语） */
      regimeTracks: [
        { name: "银行 ETF", code: "516310", form: "up",   formLbl: "持续上行", ret: "+24.2%", activity: "买入 4 笔 · 持仓 142 天", contrib: "+6.1%", attr: "up",   attrLbl: "顺风吃到" },
        { name: "央企红利", code: "561580", form: "up",   formLbl: "持续上行", ret: "+21.5%", activity: "买入 4 笔 · 持仓 138 天", contrib: "+5.2%", attr: "up",   attrLbl: "顺风吃到" },
        { name: "芯片 ETF", code: "516350", form: "up",   formLbl: "上行高波", ret: "+16.8%", activity: "买入 3 笔 · 止损 1 次",   contrib: "+2.9%", attr: "up",   attrLbl: "顺风吃到" },
        { name: "黄金 ETF", code: "518880", form: "up",   formLbl: "持续上行", ret: "+12.4%", activity: "买入 2 笔 · 缺资跳过 1 次", contrib: "+1.6%", attr: "gold", attrLbl: "缺资少吃" },
        { name: "家电龙头", code: "159730", form: "flat", formLbl: "冲高回落", ret: "−1.2%",  activity: "买入 2 笔 · 止损 1 次",   contrib: "−0.4%", attr: "flat", attrLbl: "震荡磨损" },
        { name: "医药龙头", code: "512010", form: "down", formLbl: "持续下行", ret: "−11.4%", activity: "0 笔参与（规则避险）",     contrib: "0.0%",  attr: "down", attrLbl: "逆风躲过" },
        { name: "消费精选", code: "159928", form: "down", formLbl: "持续下行", ret: "−9.6%",  activity: "0 笔参与（规则避险）",     contrib: "0.0%",  attr: "down", attrLbl: "逆风躲过" }
      ],
      ruleChecks: [
        {
          id: "risk", label: "−10% 移动风控",
          cards: [
            { k: "区间收益", ctrl: "无风控 +15.1%", treat: "现行 +18.4%", delta: "+3.3%", cls: "ev-pos" },
            { k: "最大回撤", ctrl: "无风控 −13.8%", treat: "现行 −7.6%", delta: "少跌 6.2%", cls: "ev-gold" },
            { k: "触发次数", ctrl: "0 次", treat: "止损 3 次（假信号 1 次）", delta: "净利 +3.3%", cls: "ev-gold" }
          ],
          rows: [
            { date: "2026-11-12", obj: "日经 (513880)", ctrl: "未止损回撤 −15.4%", treat: "触线 −10.0% 清仓", delta: "+5.4%" },
            { date: "2026-07-18", obj: "芯片 (516350)", ctrl: "回撤 −10.8% 后反弹", treat: "触线 −10.0% 清仓", delta: "−1.1%" },
            { date: "2026-04-09", obj: "家电 (159730)", ctrl: "未止损续跌 −12.9%", treat: "触线 −10.0% 清仓", delta: "+3.8%" }
          ]
        },
        {
          id: "trend", label: "±15% 趋势轮动",
          cards: [
            { k: "区间收益", ctrl: "等权定投 +11.9%", treat: "趋势轮动 +18.4%", delta: "+6.5%", cls: "ev-pos" },
            { k: "最大回撤", ctrl: "等权定投 −11.2%", treat: "趋势轮动 −7.6%", delta: "少跌 3.6%", cls: "ev-gold" },
            { k: "平均仓位", ctrl: "100% 满仓", treat: "78%（下行转停泊债）", delta: "避险 22%", cls: "ev-gold" }
          ],
          rows: [
            { date: "2026-Q3", obj: "银行 / 央企红利", ctrl: "等权 20%", treat: "上行波段配比 47%", delta: "+4.2%" },
            { date: "2026-Q2", obj: "医药 / 消费", ctrl: "下行期继续定投", treat: "下行波段 0 买入", delta: "+2.3%" }
          ]
        }
      ],
      execLogs: [
        { date: "2026-11-12", cls: "warn", kind: "流程摩擦", target: "日经 (513880)", paper: "当日收盘清仓", live: "次日早盘卖出", delta: -0.4, tag: "盘中漏看预警" },
        { date: "2026-07-01", cls: "warn", kind: "流程摩擦", target: "银行 (516310)", paper: "月初首日定投", live: "晚买 1 个交易日", delta: -0.4, tag: "未提前赎回停泊债" },
        { date: "2026-04-01", cls: "gold", kind: "资金约束", target: "黄金 (518880)", paper: "月初定投 ¥4,000", live: "未定投（跳过）", delta: -0.6, tag: "账本 A 可用池不足" },
        { date: "2023-06-01", cls: "gold", kind: "资金约束", target: "银行 (516310)", paper: "月初定投 ¥4,000", live: "未定投（跳过）", delta: -0.3, tag: "场外当月无结余" }
      ],
      judgeLogs: [
        { date: "2026-09-01", target: "央企红利 (561580)", paper: "等权配 18%", live: "主动增配至 25%", delta: +0.9, tag: "股息垫增配" },
        { date: "2026-10-09", target: "芯片 (516350)", paper: "入选配 20%", live: "主动减半至 10%", delta: +0.7, tag: "高位控仓减半" },
        { date: "2026-05-06", target: "医药龙头 (512010)", paper: "转上行买入", live: "主动放弃信号", delta: -0.3, tag: "放弃买入信号" }
      ]
    },
    breakout: {
      title: "策略 B · 趋势突破",
      verdict: "待接入实盘 · 先锁死失效红线",
      sub: "策略 B 的本质不是追求每笔都赚，而是靠「单笔正期望 + 严控连亏」实现小亏大赚。后续接入实盘后，本页只围绕这一核心做有效性判定与 4 层归因。",
      heroTitle: "判定策略 B 是否有效的 3 条红线（核心主角）",
      heroItems: [
        "<strong>单笔期望收益 &gt; +1.5%</strong>：连续 20 笔样本若期望跌破 0，即触发策略失效黄灯。",
        "<strong>胜率 × 平均盈亏比</strong>：允许胜率 38%–45%，但盈亏比必须 ≥ 2.2，否则说明止盈过早或止损过宽。",
        "<strong>最大连续亏损 ≤ 5 笔</strong>：连亏超限立即暂停开仓，排查是市场震荡假突破还是选股过滤失效。"
      ],
      diagTitle: "若看似失效，按 4 层顺序排查原因",
      diagItems: [
        "<strong>① 市场环境</strong>：是否处于窄幅无趋势震荡期（突破策略天然逆风期）？",
        "<strong>② 规则本身</strong>：原版突破信号与加仓规则是否还能跑出正期望？",
        "<strong>③ 执行纪律</strong>：是否因犹豫导致追高滑点或未按纪律止损？",
        "<strong>④ 主观判断</strong>：主动挑标的/提前落袋，究竟是增厚了盈亏比还是砍掉了大肉？"
      ]
    },
    dividend: {
      title: "策略 C · 永续红利",
      verdict: "待接入实盘 · 先锁死失效红线",
      sub: "策略 C 是永不回流的现金流基石。评估它是否有效，不盯短期涨跌，只看你是否持续以更低价格买到了稳定高息的优质资产。",
      heroTitle: "判定策略 C 是否有效的 3 条红线（核心主角）",
      heroItems: [
        "<strong>买入成本股息率 YOC ≥ 5.5%</strong>：每笔建仓锁定长期现金流底线，若低于 4.5% 宁可现金等待。",
        "<strong>买入估值分位折价（PE / PB &lt; 30% 分位）</strong>：核验是否真正做到「更低价格买入」，杜绝追高买红利。",
        "<strong>分红连续性与自由现金流覆盖</strong>：严防高股息陷阱，若标的削减派息比例立即触发换仓审视。"
      ],
      diagTitle: "若看似失效，按 4 层顺序排查原因",
      diagItems: [
        "<strong>① 利率与估值环境</strong>：无风险利率下行导致红利整体变贵，买点变少属正常等待。",
        "<strong>② 选股规则</strong>：股息率筛选是否漏掉基本面恶化（价值陷阱）过滤？",
        "<strong>③ 执行纪律</strong>：A/B 账本季末/年末分流进 C 的资金是否及时按计划分批落袋？",
        "<strong>④ 主观判断</strong>：是否因短期价格波动而违背「只进不出」原则误卖核心收息股？"
      ]
    }
  };

  function mount(container, options) {
    const opts = options || {};
    let scope = opts.scope || "all";
    let activeView = "main";
    let diagLayer = "beta";
    let ruleSub = "risk";
    let expanded = false;
    let mode = opts.mode || "normal";
    let viewMode = opts.viewMode || "example";

    const OV_MAX = OV_DAILY.length - 1;
    const OV_MIN_SPAN = 15;
    /* 全盘总览与三大策略共用同一评估时间窗口（顶栏右上角统一控制，滑轨/滚轮缩放双向同步） */
    let ovStart = 0;
    let ovEnd = OV_MAX;
    let ovDrag = null;
    let showEvents = false;
    let showRotaTrades = false;
    let ovFilter = "ab";  /* "ab" (合并 A+B) | "a" (策略 A) | "b" (策略 B) */
    let marked = null;    /* { kind: "month" | "year", key, label, sIdx, eIdx } */

    function navOfRow(r) {
      return ovFilter === "a" ? r.navA : ovFilter === "b" ? r.navB : r.navAB;
    }

    function filterMeta() {
      if (ovFilter === "a") return { label: "策略 A · 周期轮动", short: "策略 A", color: "#8c2d38", areaRgb: "140, 45, 56" };
      if (ovFilter === "b") return { label: "策略 B · 趋势突破", short: "策略 B", color: "#c26732", areaRgb: "194, 103, 50" };
      return { label: "进攻盘 (A+B)", short: "进攻盘", color: "#231f20", areaRgb: "35, 31, 32" };
    }

    const root = document.createElement("div");
    root.className = "ev" + (opts.fixedHeight ? " ev--fixed" : "");
    container.innerHTML = "";
    container.appendChild(root);

    function fmtPct(v) { return (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1) + "%"; }
    function fmtDd(v)  { return Math.abs(v) < 0.05 ? "0.0%" : "−" + Math.abs(v).toFixed(1) + "%"; }
    function heatClass(v) {
      if (v >= 2.2) return "ev-hm-p2";
      if (v > 0.05) return "ev-hm-p1";
      if (v <= -1.3) return "ev-hm-n2";
      if (v < -0.05) return "ev-hm-n1";
      return "ev-hm-0";
    }

    function computeStatsForIndices(sIdx, eIdx) {
      const s = Math.max(0, Math.min(OV_MAX - 1, Math.round(sIdx)));
      const e = Math.max(s + 1, Math.min(OV_MAX, Math.round(eIdx)));
      const sub = OV_DAILY.slice(s, e + 1);
      const bL = navOfRow(sub[0]), bB = sub[0].navBench;
      const totalVal = ((navOfRow(sub[sub.length - 1]) / bL) - 1) * 100;
      const benchVal = ((sub[sub.length - 1].navBench / bB) - 1) * 100;
      const alphaVal = totalVal - benchVal;

      let peakL = bL, maxDd = 0;
      for (let i = 0; i < sub.length; i++) {
        const cur = navOfRow(sub[i]);
        if (cur > peakL) peakL = cur;
        const dL = ((cur / peakL) - 1) * 100;
        if (dL < maxDd) maxDd = dL;
      }

      const rawA = sub[sub.length - 1].cumA - sub[0].cumA;
      const rawB = sub[sub.length - 1].cumB - sub[0].cumB;
      const abTotal = ((sub[sub.length - 1].navAB / sub[0].navAB) - 1) * 100;
      const rawSum = rawA + rawB;
      const scale = Math.abs(rawSum) > 0.05 ? (abTotal / rawSum) : 1;
      const cA = rawA * scale;
      const cB = abTotal - cA;

      const startYm = sub[Math.min(1, sub.length - 1)].ym;
      const endYm = sub[sub.length - 1].ym;
      const visMonths = OV_MONTHS.filter((m) => m.ym >= startYm && m.ym <= endYm);
      const posMonths = visMonths.filter((m) => (ovFilter === "a" ? m.retA : ovFilter === "b" ? m.retB : m.total) > 0).length;

      return {
        s, e, startDate: sub[0].date, endDate: sub[sub.length - 1].date,
        totalVal, benchVal, alphaVal, maxDd,
        cA, cB,
        posMonths, totalMonths: visMonths.length
      };
    }

    function computeOverviewSlice() {
      const s = Math.max(0, Math.min(OV_MAX - 1, Math.round(ovStart)));
      const e = Math.max(s + 1, Math.min(OV_MAX, Math.round(ovEnd)));
      const sub = OV_DAILY.slice(s, e + 1);
      const baseL = navOfRow(sub[0]), baseB = sub[0].navBench;
      const live = sub.map((r) => Number((((navOfRow(r) / baseL) - 1) * 100).toFixed(2)));
      const bench = sub.map((r) => Number((((r.navBench / baseB) - 1) * 100).toFixed(2)));
      const viewStats = computeStatsForIndices(s, e);
      const focusStats = marked ? computeStatsForIndices(marked.sIdx, marked.eIdx) : viewStats;
      return { s, e, sub, live, bench, viewStats, focusStats, isZoomed: s > 0 || e < OV_MAX };
    }

    function clampOvViewport(ns, ne) {
      let span = Math.max(OV_MIN_SPAN, Math.min(OV_MAX, ne - ns));
      let s = ns, e = s + span;
      if (s < 0) { s = 0; e = span; }
      if (e > OV_MAX) { e = OV_MAX; s = Math.max(0, e - span); }
      return [s, e];
    }

    /* ===== 上左 72%：进攻盘（策略 A + B）5 年净值曲线 + 极简对齐滑轨 ===== */
    function buildOffensiveChartHtml(sl) {
      const W = expanded ? 1040 : 770;
      const H = expanded ? 390 : 216;
      const padL = 42, padR = 54, padT = 10, padB = 20;
      const pw = W - padL - padR, ph = H - padT - padB;
      const n = sl.live.length;

      const allV = sl.live.concat(sl.bench, [0]);
      const rawMin = Math.min.apply(null, allV), rawMax = Math.max.apply(null, allV);
      const spanRaw = Math.max(8, rawMax - rawMin);
      const tickStep = spanRaw > 50 ? 20 : spanRaw > 24 ? 10 : spanRaw > 12 ? 5 : 2;
      const minV = Math.floor((rawMin - tickStep * 0.3) / tickStep) * tickStep;
      const maxV = Math.ceil((rawMax + tickStep * 0.4) / tickStep) * tickStep;
      const span = Math.max(tickStep * 2, maxV - minV);

      const xOf = (i) => padL + (i / (n - 1)) * pw;
      const yOf = (v) => padT + ((maxV - v) / span) * ph;

      const ptsLive = sl.live.map((v, i) => xOf(i).toFixed(1) + "," + yOf(v).toFixed(1)).join(" ");
      const ptsBench = sl.bench.map((v, i) => xOf(i).toFixed(1) + "," + yOf(v).toFixed(1)).join(" ");
      const yZero = yOf(0);
      const areaLive = padL + "," + yZero.toFixed(1) + " " + ptsLive + " " + xOf(n - 1).toFixed(1) + "," + yZero.toFixed(1);

      const ticks = [];
      for (let t = minV; t <= maxV + 0.001; t += tickStep) ticks.push(Math.round(t));

      const xLabels = [];
      const xCount = 5;
      for (let k = 0; k <= xCount; k++) {
        const idx = Math.round((k / xCount) * (n - 1));
        xLabels.push({ idx, lbl: sl.sub[idx].date.slice(0, 7) });
      }

      const endX = xOf(n - 1), endLiveY = yOf(sl.live[n - 1]), endBenchY = yOf(sl.bench[n - 1]);
      const adjBenchY = Math.abs(endBenchY - endLiveY) < 16 ? (endBenchY >= endLiveY ? endLiveY + 16 : endLiveY - 16) : endBenchY;

      let markBandSvg = "";
      if (marked && marked.eIdx >= sl.s && marked.sIdx <= sl.e) {
        const ms = Math.max(sl.s, marked.sIdx) - sl.s;
        const me = Math.min(sl.e, marked.eIdx) - sl.s;
        const x1 = xOf(ms), x2 = xOf(me);
        const bw = Math.max(6, x2 - x1);
        const cx = x1 + bw / 2;
        markBandSvg =
          '<g style="pointer-events:none;">' +
            '<rect x="' + x1.toFixed(1) + '" y="' + padT + '" width="' + bw.toFixed(1) + '" height="' + ph + '" fill="rgba(140, 93, 40, 0.13)"/>' +
            '<line x1="' + x1.toFixed(1) + '" y1="' + padT + '" x2="' + x1.toFixed(1) + '" y2="' + (padT + ph) + '" stroke="var(--success)" stroke-width="1" stroke-dasharray="3 2"/>' +
            '<line x1="' + (x1 + bw).toFixed(1) + '" y1="' + padT + '" x2="' + (x1 + bw).toFixed(1) + '" y2="' + (padT + ph) + '" stroke="var(--success)" stroke-width="1" stroke-dasharray="3 2"/>' +
            '<rect x="' + Math.max(padL, Math.min(W - padR - 62, cx - 31)).toFixed(1) + '" y="' + (padT + 2) + '" width="62" height="15" rx="3" fill="var(--success)"/>' +
            '<text x="' + Math.max(padL + 31, Math.min(W - padR - 31, cx)).toFixed(1) + '" y="' + (padT + 12.5) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="#fff">' + escapeHtml(marked.label) + "</text>" +
          "</g>";
      }

      let eventsSvg = "";
      if (showEvents) {
        eventsSvg = OV_MAJOR_EVENTS.map((ev) => {
          const hitIdx = sl.sub.findIndex((r) => r.ym === ev.ym);
          if (hitIdx < 0) return "";
          const cx = xOf(hitIdx), cy = yOf(sl.live[hitIdx]);
          return (
            '<g style="pointer-events:none;">' +
              '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="3.5" fill="#fff" stroke="var(--success)" stroke-width="1.8"/>' +
              '<text x="' + cx.toFixed(1) + '" y="' + Math.max(padT + 10, cy - 8).toFixed(1) + '" text-anchor="middle" font-size="9.2" font-weight="600" fill="var(--success)">' + ev.tag + "</text>" +
            "</g>"
          );
        }).join("");
      }

      const fm = filterMeta();
      const selX1 = padL + (sl.s / OV_MAX) * pw;
      const selX2 = padL + (sl.e / OV_MAX) * pw;
      const selW = Math.max(16, selX2 - selX1);
      const winFill = sl.isZoomed ? "rgba(124, 45, 54, 0.20)" : "rgba(148, 163, 184, 0.30)";
      const winStroke = sl.isZoomed ? "#7c2d36" : "#94a3b8";

      return (
        '<div class="ev-chart-shell" data-chart="overview">' +
          '<div class="ev-chart-top">' +
            '<div class="ev-legend">' +
              '<div class="ev-seg" role="group" aria-label="收益曲线策略筛选">' +
                '<button type="button" class="ev-seg-btn" data-ov-filter="ab" aria-pressed="' + (ovFilter === "ab") + '">合并 A+B</button>' +
                '<button type="button" class="ev-seg-btn" data-ov-filter="a" aria-pressed="' + (ovFilter === "a") + '">策略 A</button>' +
                '<button type="button" class="ev-seg-btn" data-ov-filter="b" aria-pressed="' + (ovFilter === "b") + '">策略 B</button>' +
              "</div>" +
              '<span class="ev-leg-item"><span class="ev-leg-line ev-leg-line--bench"></span>沪深 300</span>' +
            "</div>" +
            '<div class="ev-chart-controls">' +
              '<button type="button" class="ev-chip-toggle" data-toggle-events="1" aria-pressed="' + showEvents + '">重大节点</button>' +
            "</div>" +
          "</div>" +
          '<div class="ev-svg-wrap">' +
            '<svg class="ev-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet">' +
              '<defs><linearGradient id="evOvArea" x1="0" y1="0" x2="0" y2="1">' +
                '<stop offset="0%" stop-color="rgb(' + fm.areaRgb + ')" stop-opacity="0.13"/>' +
                '<stop offset="88%" stop-color="rgb(' + fm.areaRgb + ')" stop-opacity="0.01"/>' +
                '<stop offset="100%" stop-color="rgb(' + fm.areaRgb + ')" stop-opacity="0"/>' +
              "</linearGradient></defs>" +
              /* 淡化 0% 基准线（柔和浅灰，不再突兀） */
              ticks.map((t) => {
                const y = yOf(t).toFixed(1);
                const isZero = t === 0;
                return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="' + (isZero ? "rgba(148, 163, 184, 0.40)" : "#eff1f5") + '" stroke-width="1"' + (isZero ? "" : ' stroke-dasharray="3 3"') + "/>" +
                  '<text x="' + (padL - 8) + '" y="' + (Number(y) + 3.5) + '" text-anchor="end" font-size="10" fill="var(--chart-axis)">' + (t > 0 ? "+" : "") + t + "%</text>";
              }).join("") +
              markBandSvg +
              '<polygon points="' + areaLive + '" fill="url(#evOvArea)"/>' +
              '<polyline points="' + ptsBench + '" fill="none" stroke="var(--mkt-down)" stroke-width="1.25" stroke-opacity="0.68" stroke-dasharray="2.5 3" stroke-linejoin="round"/>' +
              '<polyline points="' + ptsLive + '" fill="none" stroke="' + fm.color + '" stroke-width="1.95" stroke-linejoin="round" stroke-linecap="round"/>' +
              eventsSvg +
              '<circle cx="' + endX.toFixed(1) + '" cy="' + endLiveY.toFixed(1) + '" r="3.2" fill="' + fm.color + '" stroke="#fff" stroke-width="1.4"/>' +
              '<rect x="' + (endX + 6).toFixed(1) + '" y="' + (endLiveY - 8).toFixed(1) + '" width="46" height="16" rx="4" fill="' + fm.color + '"/>' +
              '<text x="' + (endX + 29).toFixed(1) + '" y="' + (endLiveY + 3.2).toFixed(1) + '" text-anchor="middle" font-size="9.6" font-weight="600" fill="#fff">' + fmtPct(sl.viewStats.totalVal) + "</text>" +
              '<circle cx="' + endX.toFixed(1) + '" cy="' + endBenchY.toFixed(1) + '" r="2.4" fill="var(--mkt-down)"/>' +
              '<rect x="' + (endX + 6).toFixed(1) + '" y="' + (adjBenchY - 7.5).toFixed(1) + '" width="46" height="15" rx="4" fill="var(--surface-muted)" stroke="var(--border)"/>' +
              '<text x="' + (endX + 29).toFixed(1) + '" y="' + (adjBenchY + 3).toFixed(1) + '" text-anchor="middle" font-size="9.4" font-weight="600" fill="var(--mkt-down)">' + fmtPct(sl.viewStats.benchVal) + "</text>" +
              '<line class="ev-xhair-line" x1="0" y1="' + padT + '" x2="0" y2="' + (H - padB) + '" stroke="var(--gray-400)" stroke-width="1" stroke-dasharray="3 2" visibility="hidden"/>' +
              '<circle class="ev-xhair-live" cx="0" cy="0" r="3.8" fill="' + fm.color + '" stroke="#fff" stroke-width="1.4" visibility="hidden"/>' +
              '<circle class="ev-xhair-bench" cx="0" cy="0" r="2.8" fill="var(--mkt-down)" stroke="#fff" stroke-width="1.2" visibility="hidden"/>' +
              xLabels.map((xl, idx) =>
                '<text x="' + xOf(xl.idx).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="' + (idx === 0 ? "start" : idx === xLabels.length - 1 ? "end" : "middle") + '" font-size="10" fill="var(--chart-axis)">' + xl.lbl + "</text>"
              ).join("") +
              '<rect class="ev-hit-rect" x="' + padL + '" y="' + padT + '" width="' + pw + '" height="' + ph + '" fill="transparent" style="cursor:' + (sl.isZoomed ? "grab" : "crosshair") + ';"/>' +
            "</svg>" +
            '<div class="ev-tooltip" data-tt></div>' +
          "</div>" +
          '<div class="ev-brush-wrap" data-brush-track>' +
            '<svg class="ev-brush-svg" viewBox="0 0 ' + W + ' 16" preserveAspectRatio="xMidYMid meet" role="region" aria-label="时间轴拖动与缩放条">' +
              '<rect data-brush-part="track" x="' + padL + '" y="5" width="' + pw + '" height="6" rx="3" fill="#e4e4e7" style="cursor:pointer;"/>' +
              '<rect data-brush-part="move" x="' + selX1.toFixed(1) + '" y="5" width="' + selW.toFixed(1) + '" height="6" rx="3" fill="' + winFill + '" stroke="' + winStroke + '" stroke-width="1" style="cursor:grab;"/>' +
              '<rect data-brush-part="left" x="' + (selX1 - 4).toFixed(1) + '" y="2" width="8" height="12" rx="3" fill="#ffffff" stroke="' + winStroke + '" stroke-width="1.3" style="cursor:ew-resize;"/>' +
              '<rect data-brush-part="right" x="' + (selX1 + selW - 4).toFixed(1) + '" y="2" width="8" height="12" rx="3" fill="#ffffff" stroke="' + winStroke + '" stroke-width="1.3" style="cursor:ew-resize;"/>' +
            "</svg>" +
          "</div>" +
        "</div>"
      );
    }

    /* ===== 上右 28%：永续红利（策略 C）5 年实际已收 vs 预期收息阶梯柱图 ===== */
    function buildDividendCardHtml() {
      const W = 268, H = 186;
      const padL = 28, padR = 8, padT = 18, padB = 22;
      const pw = W - padL - padR, ph = H - padT - padB;
      const maxY = 5.5;
      const yOf = (v) => padT + ((maxY - v) / maxY) * ph;
      const n = OV_DIVIDENDS.length;
      const stepW = pw / n;
      const barW = 24;
      const latest = OV_DIVIDENDS[n - 1];
      const pctDone = Math.round((latest.actual / latest.expected) * 100);
      const yTicks = [0, 2, 4];

      const bars = OV_DIVIDENDS.map((d, i) => {
        const cx = padL + (i + 0.5) * stepW;
        const x = cx - barW / 2;
        const yBase = yOf(0);
        const yAct = yOf(d.actual);
        const yExp = yOf(d.expected);
        const isHi = marked && marked.key.startsWith(d.year);

        const capHtml = d.ongoing
          ? '<rect x="' + x.toFixed(1) + '" y="' + yExp.toFixed(1) + '" width="' + barW + '" height="' + Math.max(2, yAct - yExp).toFixed(1) + '" rx="2.5" fill="rgba(154, 110, 50, 0.14)" stroke="#9a6e32" stroke-width="1.1" stroke-dasharray="3 2"/>'
          : "";
        const topVal = d.ongoing ? d.expected : d.actual;
        const topY = d.ongoing ? yExp : yAct;

        return (
          '<g data-div-idx="' + i + '" style="cursor:pointer;">' +
            '<rect x="' + (cx - stepW / 2).toFixed(1) + '" y="' + padT + '" width="' + stepW.toFixed(1) + '" height="' + ph + '" fill="' + (isHi ? "rgba(124, 45, 54, 0.08)" : "transparent") + '" rx="3"/>' +
            capHtml +
            '<rect x="' + x.toFixed(1) + '" y="' + yAct.toFixed(1) + '" width="' + barW + '" height="' + Math.max(2, yBase - yAct).toFixed(1) + '" rx="2.5" fill="' + (isHi ? "#7c2d36" : d.ongoing ? "#9a6e32" : "rgba(154, 110, 50, 0.78)") + '"/>' +
            '<text x="' + cx.toFixed(1) + '" y="' + (topY - 5).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="' + (d.ongoing ? "var(--text-primary)" : "var(--text-secondary)") + '">' + topVal.toFixed(1) + "万</text>" +
            '<text x="' + cx.toFixed(1) + '" y="' + (H - 5) + '" text-anchor="middle" font-size="9.8" font-weight="' + (isHi ? "700" : "500") + '" fill="' + (isHi ? "var(--btn-primary-bg)" : "var(--chart-axis)") + '">' + d.year + "</text>" +
          "</g>"
        );
      }).join("");

      return (
        '<div class="ev-div-card">' +
          '<div class="ev-div-head">' +
            '<span class="ev-div-title"><i class="ev-sdot ev-sdot--c"></i>永续红利 · 年收息</span>' +
            '<span class="ev-div-yoc">YOC ' + latest.yoc + "</span>" +
          "</div>" +
          '<div class="ev-div-kpis">' +
            "<span>2026 已收 <strong>¥" + latest.actual.toFixed(2) + "万</strong> / 预期 ¥" + latest.expected.toFixed(2) + "万</span>" +
            '<span class="ev-gold" style="font-weight:600;">' + pctDone + "%</span>" +
          "</div>" +
          '<div class="ev-div-svg-wrap">' +
            '<svg class="ev-div-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet">' +
              yTicks.map((t) => {
                const y = yOf(t).toFixed(1);
                return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="' + (t === 0 ? "rgba(148, 163, 184, 0.40)" : "#eff1f5") + '" stroke-width="1"' + (t === 0 ? "" : ' stroke-dasharray="3 3"') + "/>" +
                  '<text x="' + (padL - 5) + '" y="' + (Number(y) + 3.2) + '" text-anchor="end" font-size="9.5" fill="var(--chart-axis)">' + t + "万</text>";
              }).join("") +
              bars +
            "</svg>" +
            '<div class="ev-tooltip" data-div-tt></div>' +
          "</div>" +
          '<div class="ev-div-foot">' +
            '<div class="ev-div-leg"><span><i class="ev-div-sw-act"></i>实际已收</span><span><i class="ev-div-sw-exp"></i>预期待收</span></div>' +
            "<span>近 5 年</span>" +
          "</div>" +
        "</div>"
      );
    }

    /* ===== 下层：独立 5 年可扩展热力网格 + 顶沿 28px 极轻联动贡献条（无冗余跳转、无歧义括号） ===== */
    function buildHeatMatrixCard(fs) {
      const mHdrs = ["01","02","03","04","05","06","07","08","09","10","11","12"];
      const fm = filterMeta();
      const heatRows = buildHeatYearRows(ovFilter);
      const scopeLbl = marked ? ("标记：" + marked.label) : (fs.startDate.slice(0, 7) + " ～ " + fs.endDate.slice(0, 7));

      return (
        '<div class="ev-heat-card">' +
          '<div class="ev-heat-strip">' +
            '<div class="ev-heat-strip-left">' +
              "<strong>" + fm.short + "月度收益</strong>" +
              '<span data-strip-scope>' + escapeHtml(scopeLbl) + "</span>" +
            "</div>" +
            '<div class="ev-heat-strip-right" data-strip-contrib>' +
              '<span class="ev-strip-strat"><i class="ev-sdot ev-sdot--a"></i>策略 A 贡献 <strong class="' + (fs.cA >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(fs.cA) + "</strong></span>" +
              '<span class="ev-strip-strat"><i class="ev-sdot ev-sdot--b"></i>策略 B 贡献 <strong class="' + (fs.cB >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(fs.cB) + "</strong></span>" +
            "</div>" +
          "</div>" +
          '<div class="ev-heat-scroll">' +
            '<table class="ev-heat-matrix">' +
              "<thead><tr>" +
                "<th>年份</th>" +
                mHdrs.map((m) => "<th>" + m + "月</th>").join("") +
                "<th>全年</th><th>超额 α</th>" +
              "</tr></thead>" +
              "<tbody>" +
                heatRows.map((row) => {
                  const isYrAct = marked && marked.kind === "year" && marked.key === row.year;
                  return (
                    '<tr class="' + (isYrAct ? "ev-heat-row-active" : "") + '">' +
                      '<td class="ev-heat-yr" data-mark-year="' + row.year + '">' + row.year + "</td>" +
                      row.months.map((m) => {
                        if (!m) return '<td class="ev-hm-0">—</td>';
                        const isAct = marked && marked.kind === "month" && marked.key === m.ym;
                        const v = m.val;
                        return '<td class="' + heatClass(v) + (isAct ? " ev-heat-cell-active" : "") + '" data-mark-month="' + m.ym + '">' +
                          (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%" +
                        "</td>";
                      }).join("") +
                      '<td class="ev-heat-tot ' + (row.totalVal >= 0 ? "ev-pos" : "ev-neg") + '" data-mark-year="' + row.year + '">' + fmtPct(row.totalVal) + "</td>" +
                      '<td class="ev-heat-tot ' + (row.alphaVal >= 0 ? "ev-pos" : "ev-neg") + '" data-mark-year="' + row.year + '">' + fmtPct(row.alphaVal) + "</td>" +
                    "</tr>"
                  );
                }).join("") +
              "</tbody>" +
            "</table>" +
          "</div>" +
        "</div>"
      );
    }

    function bindOverviewInteractions(sl) {
      const shell = root.querySelector('.ev-chart-shell[data-chart="overview"]');
      if (shell) {
        const svg = shell.querySelector(".ev-svg");
        const hit = shell.querySelector(".ev-hit-rect");
        const tt = shell.querySelector("[data-tt]");
        const xLine = shell.querySelector(".ev-xhair-line");
        const dotLive = shell.querySelector(".ev-xhair-live");
        const dotBench = shell.querySelector(".ev-xhair-bench");

        const W = expanded ? 1040 : 770;
        const H = expanded ? 390 : 216;
        const padL = 42, padR = 54, padT = 10, padB = 20;
        const pw = W - padL - padR, ph = H - padT - padB;
        const n = sl.live.length;
        const allV = sl.live.concat(sl.bench, [0]);
        const rawMin = Math.min.apply(null, allV), rawMax = Math.max.apply(null, allV);
        const spanRaw = Math.max(8, rawMax - rawMin);
        const tickStep = spanRaw > 50 ? 20 : spanRaw > 24 ? 10 : spanRaw > 12 ? 5 : 2;
        const minV = Math.floor((rawMin - tickStep * 0.3) / tickStep) * tickStep;
        const maxV = Math.ceil((rawMax + tickStep * 0.4) / tickStep) * tickStep;
        const span = Math.max(tickStep * 2, maxV - minV);
        const xOf = (i) => padL + (i / (n - 1)) * pw;
        const yOf = (v) => padT + ((maxV - v) / span) * ph;

        function svgXFromClient(clientX, targetSvg) {
          const s = targetSvg || svg;
          const ctm = s.getScreenCTM();
          if (ctm) {
            const pt = s.createSVGPoint();
            pt.x = clientX; pt.y = 0;
            return pt.matrixTransform(ctm.inverse()).x;
          }
          const r = s.getBoundingClientRect();
          return ((clientX - r.left) / r.width) * W;
        }

        if (hit && svg && tt && xLine) {
          hit.addEventListener("mousemove", (e) => {
            if (ovDrag) return;
            const rect = svg.getBoundingClientRect();
            const relX = svgXFromClient(e.clientX, svg);
            const t = Math.max(0, Math.min(1, (relX - padL) / pw));
            const idx = Math.round(t * (n - 1));
            const cx = xOf(idx);

            xLine.setAttribute("x1", cx.toFixed(1)); xLine.setAttribute("x2", cx.toFixed(1)); xLine.setAttribute("visibility", "visible");
            dotLive.setAttribute("cx", cx.toFixed(1)); dotLive.setAttribute("cy", yOf(sl.live[idx]).toFixed(1)); dotLive.setAttribute("visibility", "visible");
            dotBench.setAttribute("cx", cx.toFixed(1)); dotBench.setAttribute("cy", yOf(sl.bench[idx]).toFixed(1)); dotBench.setAttribute("visibility", "visible");

            const alpha = sl.live[idx] - sl.bench[idx];
            const row = sl.sub[idx];
            const evHit = showEvents ? OV_MAJOR_EVENTS.find((ev) => ev.ym === row.ym) : null;
            const fmCur = filterMeta();
            tt.innerHTML =
              '<div class="ev-tt-date">' + row.date + "</div>" +
              '<div class="ev-tt-row"><span>' + fmCur.label + '</span><strong class="' + (sl.live[idx] >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(sl.live[idx]) + "</strong></div>" +
              '<div class="ev-tt-row"><span>沪深 300</span><span>' + fmtPct(sl.bench[idx]) + "</span></div>" +
              '<div class="ev-tt-row"><span>超额 α</span><strong class="' + (alpha >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(alpha) + "</strong></div>" +
              (evHit ? '<div class="ev-tt-row" style="margin-top:3px;padding-top:3px;border-top:1px solid var(--border);color:var(--success);"><span>● ' + evHit.tag + "：" + evHit.detail + "</span></div>" : "");

            const pxX = (cx / W) * rect.width;
            tt.style.left = (pxX > rect.width * 0.62) ? Math.max(8, pxX - 188) + "px" : Math.min(rect.width - 184, pxX + 14) + "px";
            tt.classList.add("is-show");
          });

          hit.addEventListener("mouseleave", () => {
            xLine.setAttribute("visibility", "hidden");
            dotLive.setAttribute("visibility", "hidden");
            dotBench.setAttribute("visibility", "hidden");
            tt.classList.remove("is-show");
          });

          hit.addEventListener("wheel", (e) => {
            e.preventDefault();
            const relX = svgXFromClient(e.clientX, svg);
            const anchor = Math.max(0, Math.min(1, (relX - padL) / pw));
            const factor = e.deltaY < 0 ? 0.80 : 1.24;
            const curSpan = ovEnd - ovStart;
            const nextSpan = Math.max(OV_MIN_SPAN, Math.min(OV_MAX, curSpan * factor));
            const center = ovStart + curSpan * anchor;
            const [ns, ne] = clampOvViewport(center - nextSpan * anchor, center + nextSpan * (1 - anchor));
            if (Math.abs(ns - ovStart) > 0.2 || Math.abs(ne - ovEnd) > 0.2) { ovStart = ns; ovEnd = ne; render(); }
          }, { passive: false });

          hit.addEventListener("mousedown", (e) => {
            if (!sl.isZoomed) return;
            e.preventDefault();
            const r = svg.getBoundingClientRect();
            ovDrag = { kind: "pan", startX: e.clientX, s0: ovStart, e0: ovEnd, trackW: r.width * (pw / W) };
          });

          hit.addEventListener("dblclick", () => {
            if (ovStart !== 0 || ovEnd !== OV_MAX) { ovStart = 0; ovEnd = OV_MAX; render(); }
          });
        }

        const brushWrap = shell.querySelector("[data-brush-track]");
        const brushSvg = brushWrap ? brushWrap.querySelector("svg") : null;
        if (brushWrap && brushSvg) {
          brushWrap.addEventListener("mousedown", (e) => {
            const part = e.target && e.target.getAttribute("data-brush-part");
            const rect = brushSvg.getBoundingClientRect();
            const plotPx = rect.width * (pw / W);
            if (part === "track" || !part) {
              const relX = svgXFromClient(e.clientX, brushSvg);
              const frac = Math.max(0, Math.min(1, (relX - padL) / pw));
              const span = ovEnd - ovStart;
              const [ns, ne] = clampOvViewport(frac * OV_MAX - span / 2, frac * OV_MAX + span / 2);
              ovStart = ns; ovEnd = ne;
              render();
              return;
            }
            e.preventDefault();
            ovDrag = { kind: "brush-" + part, startX: e.clientX, s0: ovStart, e0: ovEnd, trackW: plotPx };
          });
        }

        const evBtn = shell.querySelector("[data-toggle-events]");
        if (evBtn) evBtn.addEventListener("click", () => { showEvents = !showEvents; render(); });
      }

      /* 右侧策略 C 阶梯柱悬停浮窗 */
      const divCard = root.querySelector(".ev-div-card");
      const divTt = root.querySelector("[data-div-tt]");
      if (divCard && divTt) {
        divCard.querySelectorAll("[data-div-idx]").forEach((g) => {
          g.addEventListener("mouseenter", () => {
            const d = OV_DIVIDENDS[Number(g.getAttribute("data-div-idx"))];
            if (!d) return;
            divTt.innerHTML =
              '<div class="ev-tt-date">' + d.year + " · 策略 C 永续红利</div>" +
              '<div class="ev-tt-row"><span>实际已收</span><strong>¥' + d.actual.toFixed(2) + "万</strong></div>" +
              '<div class="ev-tt-row"><span>年度预期</span><span>¥' + d.expected.toFixed(2) + "万</span></div>" +
              '<div class="ev-tt-row"><span>成本股息率</span><strong class="ev-gold">' + d.yoc + "</strong></div>";
            divTt.style.left = "8px";
            divTt.style.top = "4px";
            divTt.classList.add("is-show");
          });
          g.addEventListener("mouseleave", () => divTt.classList.remove("is-show"));
          g.addEventListener("click", () => {
            const d = OV_DIVIDENDS[Number(g.getAttribute("data-div-idx"))];
            if (!d) return;
            if (marked && marked.kind === "year" && marked.key === d.year) marked = null;
            else {
              const rng = findRangeIndicesForKey("year", d.year);
              if (rng) marked = { kind: "year", key: d.year, label: d.year + " 全年", sIdx: rng.sIdx, eIdx: rng.eIdx };
            }
            render();
          });
        });
      }

      /* 底部热力网格：悬停实时刷新顶沿 28px 轻量贡献条 + 点击标出曲线区间（不缩放！） */
      const hCard = root.querySelector(".ev-heat-card");
      const stripScope = root.querySelector("[data-strip-scope]");
      const stripContrib = root.querySelector("[data-strip-contrib]");
      if (hCard && stripScope && stripContrib) {
        const defaultScopeHtml = stripScope.innerHTML;
        const defaultContribHtml = stripContrib.innerHTML;

        function setStripValues(label, aVal, bVal) {
          stripScope.textContent = label;
          stripContrib.innerHTML =
            '<span class="ev-strip-strat"><i class="ev-sdot ev-sdot--a"></i>策略 A 贡献 <strong class="' + (aVal >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(aVal) + "</strong></span>" +
            '<span class="ev-strip-strat"><i class="ev-sdot ev-sdot--b"></i>策略 B 贡献 <strong class="' + (bVal >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(bVal) + "</strong></span>";
        }

        function restoreStrip() {
          stripScope.innerHTML = defaultScopeHtml;
          stripContrib.innerHTML = defaultContribHtml;
        }

        const heatRowsNow = buildHeatYearRows(ovFilter);

        hCard.querySelectorAll("[data-mark-month]").forEach((td) => {
          td.addEventListener("mouseenter", () => {
            const m = OV_MONTH_MAP[td.getAttribute("data-mark-month")];
            if (m) setStripValues(m.ym + " 合计 " + fmtPct(m.total), m.a, m.b);
          });
          td.addEventListener("mouseleave", restoreStrip);
          td.addEventListener("click", () => {
            const ym = td.getAttribute("data-mark-month");
            if (marked && marked.kind === "month" && marked.key === ym) marked = null;
            else {
              const rng = findRangeIndicesForKey("month", ym);
              if (rng) marked = { kind: "month", key: ym, label: ym, sIdx: rng.sIdx, eIdx: rng.eIdx };
            }
            render();
          });
        });

        hCard.querySelectorAll("[data-mark-year]").forEach((td) => {
          td.addEventListener("mouseenter", () => {
            const y = td.getAttribute("data-mark-year");
            const yr = heatRowsNow.find((r) => r.year === y);
            if (yr) setStripValues(y + " 全年 " + fmtPct(yr.totalVal), yr.aVal, yr.bVal);
          });
          td.addEventListener("mouseleave", restoreStrip);
          td.addEventListener("click", () => {
            const y = td.getAttribute("data-mark-year");
            if (marked && marked.kind === "year" && marked.key === y) marked = null;
            else {
              const rng = findRangeIndicesForKey("year", y);
              if (rng) marked = { kind: "year", key: y, label: y + " 全年", sIdx: rng.sIdx, eIdx: rng.eIdx };
            }
            render();
          });
        });
      }
    }

    /* ===== 策略 A · 周期轮动：共用全局 5 年时间窗的共轴双图 + 4 层失效归因 ===== */
    function computeRotaSlice() {
      const s = Math.max(0, Math.min(OV_MAX - 1, Math.round(ovStart)));
      const e = Math.max(s + 1, Math.min(OV_MAX, Math.round(ovEnd)));
      const sub = OV_DAILY.slice(s, e + 1);
      const bL = sub[0].navA, bS = sub[0].navAShadow, bB = sub[0].navBench;
      const live = [], shadow = [], bench = [], ddLive = [], ddBench = [];
      let peakL = bL, peakB = bB, minDd = 0, minDdIdx = 0;

      for (let i = 0; i < sub.length; i++) {
        const r = sub[i];
        live.push(Number((((r.navA / bL) - 1) * 100).toFixed(2)));
        shadow.push(Number((((r.navAShadow / bS) - 1) * 100).toFixed(2)));
        bench.push(Number((((r.navBench / bB) - 1) * 100).toFixed(2)));
        if (r.navA > peakL) peakL = r.navA;
        const dL = Number((((r.navA / peakL) - 1) * 100).toFixed(2));
        ddLive.push(dL);
        if (dL < minDd) { minDd = dL; minDdIdx = i; }
        if (r.navBench > peakB) peakB = r.navBench;
        ddBench.push(Number((((r.navBench / peakB) - 1) * 100).toFixed(2)));
      }

      const totalVal = live[live.length - 1];
      const shadowVal = shadow[shadow.length - 1];
      const benchVal = bench[bench.length - 1];
      const alphaVal = totalVal - benchVal;

      const msDiff = Math.max(86400000 * 30, new Date(sub[sub.length - 1].date + "T00:00:00").getTime() - new Date(sub[0].date + "T00:00:00").getTime());
      const years = msDiff / (365.25 * 86400000);
      const cagrVal = years >= 0.85 ? ((Math.pow(Math.max(0.1, 1 + totalVal / 100), 1 / years) - 1) * 100) : totalVal;
      const calmar = Math.abs(minDd) > 0.1 ? (cagrVal / Math.abs(minDd)).toFixed(2) : "—";

      return {
        s, e, sub, live, shadow, bench, ddLive, ddBench,
        startDate: sub[0].date, endDate: sub[sub.length - 1].date,
        totalVal, shadowVal, benchVal, alphaVal,
        cagrVal, isCagr: years >= 0.85,
        ddMin: { val: minDd, idx: minDdIdx, date: sub[minDdIdx].date },
        calmar,
        isZoomed: s > 0 || e < OV_MAX
      };
    }

    function buildDualChart(c, redline) {
      const W = 1040, H = 388;
      const padL = 42, padR = 56, pw = W - padL - padR;
      const n = c.live.length;
      const xOf = (i) => padL + (i / (n - 1)) * pw;

      const topT = 10, topB = Math.round(H * 0.62), topH = topB - topT;
      const botT = topB + 30, botB = H - 22, botH = botB - botT;

      const allV = c.live.concat(c.shadow, c.bench, [0]);
      const rawMin = Math.min.apply(null, allV), rawMax = Math.max.apply(null, allV);
      const spanRaw = Math.max(8, rawMax - rawMin);
      const tickStep = spanRaw > 45 ? 20 : spanRaw > 20 ? 10 : spanRaw > 10 ? 5 : 2;
      const minV = Math.floor((rawMin - tickStep * 0.3) / tickStep) * tickStep;
      const maxV = Math.ceil((rawMax + tickStep * 0.4) / tickStep) * tickStep;
      const span = Math.max(tickStep * 2, maxV - minV);
      const yTop = (v) => topT + ((maxV - v) / span) * topH;

      const ddFloor = Math.min(redline - 3, Math.floor((Math.min.apply(null, c.ddLive.concat([redline])) - 2) / 3) * 3);
      const yBot = (v) => botT + ((0 - v) / (0 - ddFloor)) * botH;

      const ptsLive = c.live.map((v, i) => xOf(i).toFixed(1) + "," + yTop(v).toFixed(1)).join(" ");
      const ptsShadow = c.shadow.map((v, i) => xOf(i).toFixed(1) + "," + yTop(v).toFixed(1)).join(" ");
      const ptsBench = c.bench.map((v, i) => xOf(i).toFixed(1) + "," + yTop(v).toFixed(1)).join(" ");
      const yZero = yTop(0);
      const areaLive = padL + "," + yZero.toFixed(1) + " " + ptsLive + " " + xOf(n - 1).toFixed(1) + "," + yZero.toFixed(1);

      /* 下图：倒挂悬垂柱状回撤（仅展示策略 A 自身风险水位，去掉截断的基准虚线，与上方折线强区分） */
      const ptsDdLive = c.ddLive.map((v, i) => xOf(i).toFixed(1) + "," + yBot(v).toFixed(1)).join(" ");
      const yDdZero = yBot(0);
      const barW = Math.max(1.4, Math.min(7, (pw / Math.max(1, n)) * 0.72));
      const ddBarsSvg = c.ddLive.map((v, i) => {
        if (v >= -0.05) return "";
        const h = Math.max(1, yBot(v) - yDdZero);
        const bx = xOf(i) - barW / 2;
        return '<rect x="' + bx.toFixed(1) + '" y="' + yDdZero.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="rgba(62, 92, 110, 0.42)"/>';
      }).join("");
      const yRed = yBot(redline);

      const topTicks = [];
      for (let t = minV; t <= maxV + 0.001; t += tickStep) topTicks.push(Math.round(t));
      const botTicks = [0, -6, redline];

      const xLabels = [];
      const xCount = 6;
      for (let k = 0; k <= xCount; k++) {
        const idx = Math.round((k / xCount) * (n - 1));
        xLabels.push({ idx, lbl: c.sub[idx].date.slice(0, 7) });
      }

      const endX = xOf(n - 1), endLiveY = yTop(c.live[n - 1]), endBenchY = yTop(c.bench[n - 1]);
      const adjBenchY = Math.abs(endBenchY - endLiveY) < 17 ? (endBenchY >= endLiveY ? endLiveY + 17 : endLiveY - 17) : endBenchY;
      const minX = xOf(c.ddMin.idx), minY = yBot(c.ddMin.val);
      const minLabelRight = minX > W * 0.72;

      /* 可选极简 3 类标记：● 开仓 / ▼ 平仓 / ○ 未定投（图上不堆文字，悬停看详情） */
      let tradesSvg = "";
      if (showRotaTrades) {
        tradesSvg = ROTA_TRADES.map((tr) => {
          const hitIdx = c.sub.findIndex((r) => r.ym === tr.ym);
          if (hitIdx < 0) return "";
          const cx = xOf(hitIdx), cy = yTop(c.live[hitIdx]);
          if (tr.kind === "buy") {
            return '<circle data-trade-mark="buy" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="4.2" fill="#8c2d38" stroke="#ffffff" stroke-width="1.6" style="pointer-events:none;"/>';
          }
          if (tr.kind === "sell") {
            const p1 = (cx - 4.6).toFixed(1) + "," + (cy - 3.6).toFixed(1);
            const p2 = (cx + 4.6).toFixed(1) + "," + (cy - 3.6).toFixed(1);
            const p3 = cx.toFixed(1) + "," + (cy + 5.0).toFixed(1);
            return '<polygon data-trade-mark="sell" points="' + p1 + " " + p2 + " " + p3 + '" fill="#3e5c6e" stroke="#ffffff" stroke-width="1.3" stroke-linejoin="round" style="pointer-events:none;"/>';
          }
          return '<circle data-trade-mark="skip" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="4.4" fill="#ffffff" stroke="#b4782e" stroke-width="1.8" stroke-dasharray="2.4 1.6" style="pointer-events:none;"/>';
        }).join("");
      }

      /* 对齐 ETF 趋势图的极简 6px 纯净滑轨（严格对齐 padL..W-padR） */
      const selX1 = padL + (c.s / OV_MAX) * pw;
      const selX2 = padL + (c.e / OV_MAX) * pw;
      const selW = Math.max(16, selX2 - selX1);
      const winFill = c.isZoomed ? "rgba(140, 45, 56, 0.20)" : "rgba(148, 163, 184, 0.30)";
      const winStroke = c.isZoomed ? "#8c2d38" : "#94a3b8";

      return (
        '<div class="ev-chart-shell" data-chart="dual">' +
          '<div class="ev-chart-top">' +
            '<div class="ev-legend">' +
              '<span class="ev-leg-item"><span class="ev-leg-line" style="background:#8c2d38;"></span>策略 A 实盘</span>' +
              '<span class="ev-leg-item"><span class="ev-leg-line ev-leg-line--shadow"></span>纸面规则</span>' +
              '<span class="ev-leg-item"><span class="ev-leg-line ev-leg-line--bench"></span>沪深 300</span>' +
              '<span class="ev-leg-item"><span class="ev-leg-line ev-leg-line--dd"></span>水下回撤柱</span>' +
            "</div>" +
            '<div class="ev-chart-controls">' +
              (showRotaTrades
                ? '<div class="ev-mark-leg-group"><span class="ev-mark-leg"><i class="ev-ml-buy"></i>开仓</span><span class="ev-mark-leg"><i class="ev-ml-sell"></i>平仓</span><span class="ev-mark-leg"><i class="ev-ml-skip"></i>未定投</span></div>'
                : "") +
              '<button type="button" class="ev-chip-toggle" data-toggle-trades="1" aria-pressed="' + showRotaTrades + '">操作节点</button>' +
            "</div>" +
          "</div>" +
          '<div class="ev-svg-wrap"><svg class="ev-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet">' +
            '<defs><linearGradient id="evDualArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#8c2d38" stop-opacity="0.13"/><stop offset="100%" stop-color="#8c2d38" stop-opacity="0"/></linearGradient><clipPath id="evDdClip"><rect x="' + padL + '" y="' + botT + '" width="' + pw + '" height="' + botH + '"/></clipPath></defs>' +
            topTicks.map((t) => '<line x1="' + padL + '" y1="' + yTop(t).toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yTop(t).toFixed(1) + '" stroke="' + (t === 0 ? "rgba(148,163,184,0.40)" : "#eff1f5") + '" stroke-width="1"' + (t === 0 ? "" : ' stroke-dasharray="3 3"') + '/><text x="' + (padL - 8) + '" y="' + (yTop(t) + 3.5).toFixed(1) + '" text-anchor="end" font-size="10" fill="var(--chart-axis)">' + (t > 0 ? "+" : "") + t + "%</text>").join("") +
            '<polygon points="' + areaLive + '" fill="url(#evDualArea)"/>' +
            '<polyline points="' + ptsBench + '" fill="none" stroke="var(--mkt-down)" stroke-width="1.25" stroke-opacity="0.68" stroke-dasharray="2.5 3" stroke-linejoin="round"/>' +
            '<polyline points="' + ptsShadow + '" fill="none" stroke="#9a6e32" stroke-width="1.35" stroke-dasharray="5 3" stroke-linejoin="round"/>' +
            '<polyline points="' + ptsLive + '" fill="none" stroke="#8c2d38" stroke-width="1.95" stroke-linejoin="round" stroke-linecap="round"/>' +
            tradesSvg +
            '<circle cx="' + endX.toFixed(1) + '" cy="' + endLiveY.toFixed(1) + '" r="3.2" fill="#8c2d38" stroke="#fff" stroke-width="1.4"/>' +
            '<rect x="' + (endX + 6).toFixed(1) + '" y="' + (endLiveY - 8).toFixed(1) + '" width="48" height="16" rx="4" fill="#8c2d38"/>' +
            '<text x="' + (endX + 30).toFixed(1) + '" y="' + (endLiveY + 3.2).toFixed(1) + '" text-anchor="middle" font-size="9.6" font-weight="600" fill="#fff">' + fmtPct(c.totalVal) + "</text>" +
            '<circle cx="' + endX.toFixed(1) + '" cy="' + endBenchY.toFixed(1) + '" r="2.4" fill="var(--mkt-down)"/>' +
            '<rect x="' + (endX + 6).toFixed(1) + '" y="' + (adjBenchY - 7.5).toFixed(1) + '" width="48" height="15" rx="4" fill="var(--surface-muted)" stroke="var(--border)"/>' +
            '<text x="' + (endX + 30).toFixed(1) + '" y="' + (adjBenchY + 3).toFixed(1) + '" text-anchor="middle" font-size="9.4" font-weight="600" fill="var(--mkt-down)">' + fmtPct(c.benchVal) + "</text>" +
            /* 下图：独立冷灰底板 + 倒挂悬垂柱状水下回撤（与上方净值折线形成清晰分区） */
            '<text x="' + padL + '" y="' + (botT - 8) + '" font-size="10.2" font-weight="600" fill="var(--text-muted)">水下回撤（策略 A 风险水位）</text>' +
            '<rect class="ev-dd-trough" x="' + padL + '" y="' + botT + '" width="' + pw + '" height="' + botH + '" rx="4" fill="#f7f8fa" stroke="#e6e9ef" stroke-width="0.9"/>' +
            botTicks.map((t) => '<line x1="' + padL + '" y1="' + yBot(t).toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yBot(t).toFixed(1) + '" stroke="' + (t === 0 ? "rgba(148,163,184,0.45)" : "#e9ecf1") + '" stroke-width="1"/><text x="' + (padL - 8) + '" y="' + (yBot(t) + 3.5).toFixed(1) + '" text-anchor="end" font-size="10" fill="var(--chart-axis)">' + t + "%</text>").join("") +
            '<g clip-path="url(#evDdClip)">' + ddBarsSvg + '<polyline points="' + ptsDdLive + '" fill="none" stroke="#3e5c6e" stroke-width="1.25" stroke-linejoin="round"/></g>' +
            '<line x1="' + padL + '" y1="' + yRed.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yRed.toFixed(1) + '" stroke="var(--danger)" stroke-width="1.15" stroke-dasharray="4 3"/>' +
            '<text x="' + (endX + 6).toFixed(1) + '" y="' + (yRed + 3.5).toFixed(1) + '" font-size="9.8" font-weight="600" fill="var(--danger)">红线 ' + redline + "%</text>" +
            '<circle cx="' + minX.toFixed(1) + '" cy="' + minY.toFixed(1) + '" r="3.2" fill="#3e5c6e" stroke="#fff" stroke-width="1.4"/>' +
            '<text x="' + (minLabelRight ? minX - 8 : minX + 8).toFixed(1) + '" y="' + Math.min(botB - 5, minY + 13).toFixed(1) + '" text-anchor="' + (minLabelRight ? "end" : "start") + '" font-size="9.8" font-weight="600" fill="#3e5c6e">最大回撤 ' + fmtDd(c.ddMin.val) + "（" + c.ddMin.date.slice(0, 7) + "）</text>" +
            '<line class="ev-xhair-line" x1="0" y1="' + topT + '" x2="0" y2="' + botB + '" stroke="var(--gray-400)" stroke-width="1" stroke-dasharray="3 2" visibility="hidden"/>' +
            '<circle class="ev-xhair-live" cx="0" cy="0" r="3.8" fill="#8c2d38" stroke="#fff" stroke-width="1.4" visibility="hidden"/>' +
            '<circle class="ev-xhair-shadow" cx="0" cy="0" r="3" fill="#9a6e32" stroke="#fff" stroke-width="1.2" visibility="hidden"/>' +
            '<circle class="ev-xhair-dd" cx="0" cy="0" r="3.2" fill="#3e5c6e" stroke="#fff" stroke-width="1.2" visibility="hidden"/>' +
            xLabels.map((xl, idx) => '<text x="' + xOf(xl.idx).toFixed(1) + '" y="' + (H - 5) + '" text-anchor="' + (idx === 0 ? "start" : idx === xLabels.length - 1 ? "end" : "middle") + '" font-size="10" fill="var(--chart-axis)">' + xl.lbl + "</text>").join("") +
            '<rect class="ev-hit-rect" x="' + padL + '" y="' + topT + '" width="' + pw + '" height="' + (botB - topT) + '" fill="transparent" style="cursor:' + (c.isZoomed ? "grab" : "crosshair") + ';"/>' +
          '</svg><div class="ev-tooltip" data-tt></div></div>' +
          '<div class="ev-brush-wrap" data-ra-brush>' +
            '<svg class="ev-brush-svg" viewBox="0 0 ' + W + ' 16" preserveAspectRatio="xMidYMid meet" role="region" aria-label="策略 A 时间轴拖动与缩放条">' +
              '<rect data-brush-part="track" x="' + padL + '" y="5" width="' + pw + '" height="6" rx="3" fill="#e4e4e7" style="cursor:pointer;"/>' +
              '<rect data-brush-part="move" x="' + selX1.toFixed(1) + '" y="5" width="' + selW.toFixed(1) + '" height="6" rx="3" fill="' + winFill + '" stroke="' + winStroke + '" stroke-width="1" style="cursor:grab;"/>' +
              '<rect data-brush-part="left" x="' + (selX1 - 4).toFixed(1) + '" y="2" width="8" height="12" rx="3" fill="#ffffff" stroke="' + winStroke + '" stroke-width="1.3" style="cursor:ew-resize;"/>' +
              '<rect data-brush-part="right" x="' + (selX1 + selW - 4).toFixed(1) + '" y="2" width="8" height="12" rx="3" fill="#ffffff" stroke="' + winStroke + '" stroke-width="1.3" style="cursor:ew-resize;"/>' +
            "</svg>" +
          "</div>" +
        "</div>"
      );
    }

    function bindDualInteractions(c) {
      const shell = root.querySelector('.ev-chart-shell[data-chart="dual"]');
      if (!shell) return;
      const svg = shell.querySelector(".ev-svg"), hit = shell.querySelector(".ev-hit-rect"), tt = shell.querySelector("[data-tt]");
      const xLine = shell.querySelector(".ev-xhair-line"), dotLive = shell.querySelector(".ev-xhair-live"), dotShadow = shell.querySelector(".ev-xhair-shadow"), dotDd = shell.querySelector(".ev-xhair-dd");
      const W = 1040, H = 388, padL = 42, padR = 56, pw = W - padL - padR, n = c.live.length;
      const xOf = (i) => padL + (i / (n - 1)) * pw;
      const allV = c.live.concat(c.shadow, c.bench, [0]);
      const rawMin = Math.min.apply(null, allV), rawMax = Math.max.apply(null, allV);
      const spanRaw = Math.max(8, rawMax - rawMin);
      const tickStep = spanRaw > 45 ? 20 : spanRaw > 20 ? 10 : spanRaw > 10 ? 5 : 2;
      const minV = Math.floor((rawMin - tickStep * 0.3) / tickStep) * tickStep;
      const maxV = Math.ceil((rawMax + tickStep * 0.4) / tickStep) * tickStep;
      const span = Math.max(tickStep * 2, maxV - minV);
      const topT = 10, topB = Math.round(H * 0.62), topH = topB - topT;
      const botT = topB + 30, botB = H - 22, botH = botB - botT;
      const ddFloor = Math.min(DATA.rotation.ddRedline - 3, Math.floor((Math.min.apply(null, c.ddLive.concat([DATA.rotation.ddRedline])) - 2) / 3) * 3);
      const yTop = (v) => topT + ((maxV - v) / span) * topH;
      const yBot = (v) => botT + ((0 - v) / (0 - ddFloor)) * botH;

      function svgXFromClient(clientX, targetSvg) {
        const s = targetSvg || svg;
        const ctm = s.getScreenCTM();
        if (ctm) { const pt = s.createSVGPoint(); pt.x = clientX; pt.y = 0; return pt.matrixTransform(ctm.inverse()).x; }
        const r = s.getBoundingClientRect();
        return ((clientX - r.left) / r.width) * W;
      }

      if (svg && hit && tt && xLine) {
        hit.addEventListener("mousemove", (e) => {
          if (ovDrag) return;
          const rect = svg.getBoundingClientRect();
          const relX = svgXFromClient(e.clientX, svg);
          const idx = Math.round(Math.max(0, Math.min(1, (relX - padL) / pw)) * (n - 1));
          const cx = xOf(idx);
          xLine.setAttribute("x1", cx.toFixed(1)); xLine.setAttribute("x2", cx.toFixed(1)); xLine.setAttribute("visibility", "visible");
          dotLive.setAttribute("cx", cx.toFixed(1)); dotLive.setAttribute("cy", yTop(c.live[idx]).toFixed(1)); dotLive.setAttribute("visibility", "visible");
          dotShadow.setAttribute("cx", cx.toFixed(1)); dotShadow.setAttribute("cy", yTop(c.shadow[idx]).toFixed(1)); dotShadow.setAttribute("visibility", "visible");
          dotDd.setAttribute("cx", cx.toFixed(1)); dotDd.setAttribute("cy", yBot(c.ddLive[idx]).toFixed(1)); dotDd.setAttribute("visibility", "visible");
          const alpha = c.live[idx] - c.bench[idx];
          const row = c.sub[idx];
          const trHit = showRotaTrades ? ROTA_TRADES.find((tr) => tr.ym === row.ym) : null;
          const trSym = trHit ? (trHit.kind === "buy" ? "●" : trHit.kind === "sell" ? "▼" : "○") : "";
          const trCol = trHit ? (trHit.kind === "buy" ? "#8c2d38" : trHit.kind === "sell" ? "#3e5c6e" : "#9a6e32") : "";
          tt.innerHTML =
            '<div class="ev-tt-date">' + row.date + "</div>" +
            '<div class="ev-tt-row"><span>策略 A 实盘</span><strong class="' + (c.live[idx] >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(c.live[idx]) + "</strong></div>" +
            '<div class="ev-tt-row"><span>纸面规则</span><strong class="ev-gold">' + fmtPct(c.shadow[idx]) + "</strong></div>" +
            '<div class="ev-tt-row"><span>沪深 300</span><span>' + fmtPct(c.bench[idx]) + "</span></div>" +
            '<div class="ev-tt-row"><span>超额 α</span><strong class="' + (alpha >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(alpha) + "</strong></div>" +
            '<div class="ev-tt-row"><span>水下回撤</span><strong class="ev-neg">' + fmtDd(c.ddLive[idx]) + "</strong></div>" +
            (trHit ? '<div class="ev-tt-row" style="margin-top:3px;padding-top:3px;border-top:1px solid var(--border);color:' + trCol + ';"><span>' + trSym + " " + trHit.kindLbl + " · " + trHit.target + "（" + trHit.tag + "）</span></div>" : "");
          const pxX = (cx / W) * rect.width;
          tt.style.left = (pxX > rect.width * 0.66) ? Math.max(8, pxX - 196) + "px" : Math.min(rect.width - 192, pxX + 14) + "px";
          tt.classList.add("is-show");
        });
        hit.addEventListener("mouseleave", () => {
          xLine.setAttribute("visibility", "hidden"); dotLive.setAttribute("visibility", "hidden"); dotShadow.setAttribute("visibility", "hidden"); dotDd.setAttribute("visibility", "hidden"); tt.classList.remove("is-show");
        });
        hit.addEventListener("wheel", (e) => {
          e.preventDefault();
          const relX = svgXFromClient(e.clientX, svg);
          const anchor = Math.max(0, Math.min(1, (relX - padL) / pw));
          const factor = e.deltaY < 0 ? 0.80 : 1.24;
          const curSpan = ovEnd - ovStart;
          const nextSpan = Math.max(OV_MIN_SPAN, Math.min(OV_MAX, curSpan * factor));
          const center = ovStart + curSpan * anchor;
          const [ns, ne] = clampOvViewport(center - nextSpan * anchor, center + nextSpan * (1 - anchor));
          if (Math.abs(ns - ovStart) > 0.2 || Math.abs(ne - ovEnd) > 0.2) { ovStart = ns; ovEnd = ne; render(); }
        }, { passive: false });
        hit.addEventListener("mousedown", (e) => {
          if (!c.isZoomed) return;
          e.preventDefault();
          const r = svg.getBoundingClientRect();
          ovDrag = { kind: "pan", startX: e.clientX, s0: ovStart, e0: ovEnd, trackW: r.width * (pw / W) };
        });
        hit.addEventListener("dblclick", () => {
          if (ovStart !== 0 || ovEnd !== OV_MAX) { ovStart = 0; ovEnd = OV_MAX; render(); }
        });
      }

      const brushWrap = shell.querySelector("[data-ra-brush]");
      const brushSvg = brushWrap ? brushWrap.querySelector("svg") : null;
      if (brushWrap && brushSvg) {
        brushWrap.addEventListener("mousedown", (e) => {
          const part = e.target && e.target.getAttribute("data-brush-part");
          const rect = brushSvg.getBoundingClientRect();
          const plotPx = rect.width * (pw / W);
          if (part === "track" || !part) {
            const relX = svgXFromClient(e.clientX, brushSvg);
            const frac = Math.max(0, Math.min(1, (relX - padL) / pw));
            const span = ovEnd - ovStart;
            const [ns, ne] = clampOvViewport(frac * OV_MAX - span / 2, frac * OV_MAX + span / 2);
            ovStart = ns; ovEnd = ne; render(); return;
          }
          e.preventDefault();
          ovDrag = { kind: "brush-" + part, startX: e.clientX, s0: ovStart, e0: ovEnd, trackW: plotPx };
        });
      }

      const trBtn = shell.querySelector("[data-toggle-trades]");
      if (trBtn) trBtn.addEventListener("click", () => { showRotaTrades = !showRotaTrades; render(); });
    }

    function renderRotationDiag(c) {
      const d = DATA.rotation, isFail = mode === "fail";
      /* 100% 程序可自动计算的 4 层归因统计（去掉人工手写评语与装饰性文案） */
      const regimeMode = c.benchVal <= -12 ? "bear" : c.benchVal < 2 ? "chop" : "bull";
      const ruleAlpha = c.shadowVal - c.benchVal;
      const liveDiff = c.totalVal - c.shadowVal;
      const execVal = -0.8;
      const judgeVal = Number((liveDiff - execVal).toFixed(1));
      const upCount = regimeMode === "bear" ? 2 : regimeMode === "chop" ? 5 : 7;

      const betaMeta = regimeMode === "bear"
        ? { tag: { cls: "warn", label: "熊市逆风期" }, desc: "沪深 300 " + fmtPct(c.benchVal) + " · " + upCount + "/12 赛道上行" }
        : regimeMode === "chop"
          ? { tag: { cls: "ok", label: "震荡分化期" }, desc: "沪深 300 " + fmtPct(c.benchVal) + " · " + upCount + "/12 赛道上行" }
          : { tag: { cls: "ok", label: "结构顺风期" }, desc: "沪深 300 " + fmtPct(c.benchVal) + " · " + upCount + "/12 赛道上行" };

      const layers = [
        {
          id: "beta", step: "① 市场环境 (β)", val: fmtPct(c.benchVal), valCls: c.benchVal >= 0 ? "ev-pos" : "ev-neg",
          tag: betaMeta.tag,
          desc: betaMeta.desc
        },
        {
          id: "rule", step: "② 规则本身 (纸面 α)", val: fmtPct(ruleAlpha), valCls: isFail ? "ev-warn" : (ruleAlpha >= 0 ? "ev-pos" : "ev-neg"),
          tag: isFail ? { cls: "warn", label: "α 收窄" } : { cls: "ok", label: "规则有效" },
          desc: "纸面 " + fmtPct(c.shadowVal) + " vs 基准 " + fmtPct(c.benchVal)
        },
        {
          id: "exec", step: "③ 执行纪律 (摩擦)", val: fmtPct(execVal), valCls: "ev-neg",
          tag: { cls: "warn", label: "流程 2 · 缺资 2" },
          desc: "流程摩擦 −0.8% · 缺资约束 2 次"
        },
        {
          id: "judge", step: "④ 主观判断 (偏离)", val: fmtPct(judgeVal), valCls: judgeVal >= 0 ? "ev-gold" : "ev-neg",
          tag: judgeVal >= 0 ? { cls: "ok", label: "正向偏离" } : { cls: "warn", label: "负向偏离" },
          desc: "主动偏离 3 次（2 胜 1 负）"
        }
      ];

      let evHead = "", evBody = "";
      if (diagLayer === "beta") {
        const regimeCards = regimeMode === "bear"
          ? [
              { k: "赛道趋势宽度", ctrl: "阈值 ≥ 35%", treat: "2 / 12 赛道上行 (17%)", delta: "普跌防守期", cls: "ev-neg" },
              { k: "赛道强弱分化度", ctrl: "阈值 ≥ 12%", treat: "首尾差 14.2%", delta: "机会偏少", cls: "ev-gold" },
              { k: "环境判定", ctrl: "行情 × 趋势宽度", treat: "正常环境逆风", delta: "非策略失效", cls: "ev-gold" }
            ]
          : regimeMode === "chop"
            ? [
                { k: "赛道趋势宽度", ctrl: "阈值 ≥ 35%", treat: "5 / 12 赛道上行 (42%)", delta: "达标可轮动", cls: "ev-pos" },
                { k: "赛道强弱分化度", ctrl: "阈值 ≥ 12%", treat: "前三 +20.8% vs 后三 −7.4%", delta: "分化 28.2%", cls: "ev-pos" },
                { k: "环境判定", ctrl: "行情 × 趋势宽度", treat: "宽基弱 · 结构强", delta: "适合轮动", cls: "ev-gold" }
              ]
            : [
                { k: "赛道趋势宽度", ctrl: "阈值 ≥ 35%", treat: "7 / 12 赛道上行 (58%)", delta: "多赛道顺风", cls: "ev-pos" },
                { k: "赛道强弱分化度", ctrl: "阈值 ≥ 12%", treat: "前三 +24.2% vs 后三 −3.1%", delta: "分化 27.3%", cls: "ev-pos" },
                { k: "环境判定", ctrl: "行情 × 趋势宽度", treat: "上行波段均值 +18.2%", delta: "顺风主升", cls: "ev-gold" }
              ];

        evHead = "<strong>① 市场环境复盘</strong><span>" + c.startDate + " ～ " + c.endDate + "</span>";
        evBody =
          '<div class="ev-rule-cards">' +
            regimeCards.map((rc) =>
              '<div class="ev-rule-card">' +
                '<div class="ev-rule-card-top"><span>' + rc.k + '</span><strong class="' + rc.cls + '">' + rc.delta + "</strong></div>" +
                '<div class="ev-rule-card-val"><span class="ev-muted">' + rc.ctrl + "</span><span>→ <strong>" + rc.treat + "</strong></span></div>" +
              "</div>"
            ).join("") +
          "</div>" +
          '<table class="ev-table"><thead><tr><th>跟踪赛道 ETF</th><th>区间波段形态</th><th class="ev-num">标的涨跌</th><th>区间参与记录</th><th class="ev-num">策略贡献</th><th>环境归因</th></tr></thead><tbody>' +
            d.regimeTracks.map((r) =>
              "<tr>" +
                "<td><strong>" + escapeHtml(r.name) + '</strong> <span class="ev-muted">' + r.code + "</span></td>" +
                '<td><span class="ev-regime-tag ev-regime-tag--' + r.form + '">' + r.formLbl + "</span></td>" +
                '<td class="ev-num ' + (r.ret.startsWith("+") ? "ev-pos" : "ev-neg") + '"><strong>' + r.ret + "</strong></td>" +
                '<td class="ev-muted">' + escapeHtml(r.activity) + "</td>" +
                '<td class="ev-num ' + (r.contrib.startsWith("+") ? "ev-pos" : r.contrib.startsWith("−") ? "ev-neg" : "ev-muted") + '"><strong>' + r.contrib + "</strong></td>" +
                '<td><span class="ev-regime-tag ev-regime-tag--' + r.attr + '">' + r.attrLbl + "</span></td>" +
              "</tr>"
            ).join("") +
          "</tbody></table>";
      } else if (diagLayer === "rule") {
        const rc = d.ruleChecks.find((x) => x.id === ruleSub) || d.ruleChecks[0];
        evHead = '<div style="display:flex;align-items:center;gap:8px;"><strong>② 规则机制对照（同样本 A/B）</strong><div class="ev-seg" role="group">' +
          d.ruleChecks.map((x) => '<button type="button" class="ev-seg-btn" data-rule-sub="' + x.id + '" aria-pressed="' + (x.id === rc.id) + '">' + x.label + "</button>").join("") + "</div></div>";
        evBody = '<div class="ev-rule-cards">' + rc.cards.map((cc) => '<div class="ev-rule-card"><div class="ev-rule-card-top"><span>' + cc.k + '</span><strong class="' + cc.cls + '">' + cc.delta + '</strong></div><div class="ev-rule-card-val"><span class="ev-muted">' + cc.ctrl + "</span><span>→ <strong>" + cc.treat + "</strong></span></div></div>").join("") +
          '</div><table class="ev-table"><thead><tr><th>时期</th><th>分歧标的</th><th>无该规则</th><th>现行规则</th><th class="ev-num">净效应</th></tr></thead><tbody>' +
          rc.rows.map((r) => "<tr><td>" + r.date + "</td><td><strong>" + escapeHtml(r.obj) + '</strong></td><td class="ev-muted">' + escapeHtml(r.ctrl) + "</td><td>" + escapeHtml(r.treat) + '</td><td class="ev-num ' + (r.delta.startsWith("+") ? "ev-pos" : "ev-neg") + '"><strong>' + r.delta + "</strong></td></tr>").join("") + "</tbody></table>";
      } else if (diagLayer === "exec") {
        evHead = "<strong>③ 被动偏离明细（流程摩擦 vs 资金约束）</strong><span>资金约束为中性记录，不计纪律扣分</span>";
        evBody = '<table class="ev-table"><thead><tr><th>日期</th><th>分类</th><th>标的</th><th>纸面规则</th><th>实盘动作</th><th class="ev-num">净影响</th><th>原因标签</th></tr></thead><tbody>' +
          d.execLogs.map((r) =>
            "<tr><td>" + r.date + "</td>" +
              '<td><span class="ev-regime-tag ev-regime-tag--' + (r.cls === "gold" ? "gold" : "up") + '">' + r.kind + "</span></td>" +
              "<td><strong>" + escapeHtml(r.target) + "</strong></td>" +
              '<td class="ev-muted">' + escapeHtml(r.paper) + "</td>" +
              "<td>" + escapeHtml(r.live) + "</td>" +
              '<td class="ev-num ' + (r.delta >= 0 ? "ev-pos" : "ev-neg") + '"><strong>' + fmtPct(r.delta) + "</strong></td>" +
              '<td class="ev-muted">' + escapeHtml(r.tag) + "</td></tr>"
          ).join("") + "</tbody></table>";
      } else {
        evHead = "<strong>④ 主动偏离明细（实盘 vs 纸面）</strong>";
        evBody = '<table class="ev-table"><thead><tr><th>日期</th><th>标的</th><th>纸面规则</th><th>实盘动作</th><th class="ev-num">净影响</th><th>偏离标签</th></tr></thead><tbody>' +
          d.judgeLogs.map((r) =>
            "<tr><td>" + r.date + "</td><td><strong>" + escapeHtml(r.target) + '</strong></td><td class="ev-muted">' + escapeHtml(r.paper) + "</td><td>" + escapeHtml(r.live) + '</td><td class="ev-num ' + (r.delta >= 0 ? "ev-pos" : "ev-neg") + '"><strong>' + fmtPct(r.delta) + '</strong></td><td class="ev-muted">' + escapeHtml(r.tag) + "</td></tr>"
          ).join("") + "</tbody></table>";
      }

      return (
        '<div class="ev-diag-grid">' +
          layers.map((l) => '<button type="button" class="ev-diag-card" data-diag="' + l.id + '" aria-selected="' + (diagLayer === l.id) + '"><div class="ev-diag-top"><span class="ev-diag-step">' + l.step + '</span><span class="ev-diag-tag ev-diag-tag--' + l.tag.cls + '">' + l.tag.label + '</span></div><div class="ev-diag-val ' + l.valCls + '">' + l.val + '</div><div class="ev-diag-desc">' + l.desc + "</div></button>").join("") +
        '</div><div class="ev-evidence"><div class="ev-evidence-bar">' + evHead + '</div><div class="ev-evidence-body">' + evBody + "</div></div>"
      );
    }

    function renderPlanned(d) {
      return '<div class="ev-planned"><div class="ev-planned-head"><span class="ev-pill-verdict ev-pill-verdict--ok">' + escapeHtml(d.verdict) + '</span><span class="ev-planned-title">' + escapeHtml(d.title) + '</span></div><div class="ev-planned-sub">' + escapeHtml(d.sub) + '</div><div class="ev-planned-cols"><div class="ev-planned-box ev-planned-box--hero"><h4>' + escapeHtml(d.heroTitle) + '</h4><ul class="ev-planned-list">' + d.heroItems.map((it) => "<li>" + it + "</li>").join("") + '</ul></div><div class="ev-planned-box"><h4>' + escapeHtml(d.diagTitle) + '</h4><ul class="ev-planned-list">' + d.diagItems.map((it) => "<li>" + it + "</li>").join("") + "</ul></div></div></div>";
    }

    /* 策略 C · 永续红利独立评估视图（脱敏演示：年度预期分红 vs 实收分红 + 4 赛道现金流占比 + L3 买点质量与 L4 除名留痕） */
    function renderDividendEval(isWarn) {
      const latest = OV_DIVIDENDS[OV_DIVIDENDS.length - 1];
      const tracks = [
        { name: "基建交运", share: 35, yoc: "6.4%", annual: "¥1.44万" },
        { name: "国有金融", share: 32, yoc: "6.1%", annual: "¥1.32万" },
        { name: "通信网络", share: 21, yoc: "5.2%", annual: "¥0.86万" },
        { name: "公共能源", share: 12, yoc: "4.8%", annual: "¥0.50万" }
      ];
      const buyQualityRows = [
        { date: "2026-07-22", name: "通信运营 A", track: "通信网络", buyYield: "5.16%", spread: "+1.68%", pctile: "71%", status: "有效（正利差）" },
        { date: "2026-03-10", name: "清洁水电 A", track: "公共能源", buyYield: "4.69%", spread: "+1.24%", pctile: "68%", status: "有效（正利差）" },
        { date: "2025-09-18", name: "大型银行 A", track: "国有金融", buyYield: "5.90%", spread: "+2.15%", pctile: "79%", status: "有效（高息直通）" },
        { date: "2025-06-12", name: "东南高速", track: "基建交运", buyYield: "6.09%", spread: "+2.40%", pctile: "84%", status: "有效（高息直通）" }
      ];
      const l4History = [
        { date: "2026-05-06", name: "北方路桥", track: "基建交运", reason: "连续 2 个完整财年常规 DPS 较峰值降幅超红线", action: "待年度体检除名（资金 100% 回流 C 池）" }
      ];

      const verdictHtml =
        '<div class="ev-verdict-bar"><div class="ev-verdict-left">' +
          '<span class="ev-pill-verdict ' + (isWarn ? "ev-pill-verdict--warn" : "ev-pill-verdict--ok") + '">' + (isWarn ? "留意：1 只触发 L4 除名" : "收息有效") + "</span>" +
          '<div class="ev-hero-metrics">' +
            '<span class="ev-hm">预期年分红 <strong class="ev-gold">¥' + latest.expected.toFixed(2) + "万</strong></span>" +
            '<span class="ev-hm ev-hm--sub">成本股息率 YoC <strong>' + latest.yoc + "</strong></span>" +
            '<span class="ev-hm ev-hm--sub">本年已收 <strong>¥' + latest.actual.toFixed(2) + "万</strong></span>" +
            '<span class="ev-hm ev-hm--sub">L3 均买分位 <strong>75.5%</strong></span>' +
            '<span class="ev-hm ev-hm--sub">L4 除名 <strong>1 笔</strong></span>' +
          "</div>" +
        '</div><div class="ev-verdict-right">' +
          '<div class="ev-view-tabs" role="tablist">' +
            '<button type="button" class="ev-view-tab" role="tab" data-view="main" aria-selected="' + (activeView === "main") + '">年收息 &amp; 赛道分布</button>' +
            '<button type="button" class="ev-view-tab" role="tab" data-view="diag" aria-selected="' + (activeView === "diag") + '">L3 买点与 L4 体检</button>' +
          "</div>" +
        "</div></div>";

      let stageHtml = "";
      if (activeView === "diag") {
        stageHtml =
          '<div class="ev-evidence" style="flex:1 1 auto;">' +
            '<div class="ev-evidence-bar"><strong>L3 历史买点质量检验（是否持续以低价买到高息资产）</strong><span>均采用未复权成交价与当时国债基准核算</span></div>' +
            '<div class="ev-evidence-body">' +
              '<table class="ev-table"><thead><tr><th>买入日期</th><th>标的（脱敏）</th><th>赛道</th><th class="ev-num">买入时股息率</th><th class="ev-num">超额国债利差</th><th class="ev-num">当时 5 年分位</th><th>买点检验</th></tr></thead><tbody>' +
                buyQualityRows.map((r) => "<tr><td>" + r.date + "</td><td><strong>" + escapeHtml(r.name) + "</strong></td><td>" + escapeHtml(r.track) + '</td><td class="ev-num"><strong class="ev-gold">' + r.buyYield + '</strong></td><td class="ev-num ev-pos">' + r.spread + '</td><td class="ev-num">' + r.pctile + '</td><td class="ev-muted">' + r.status + "</td></tr>").join("") +
              "</tbody></table>" +
              '<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);">' +
                '<div style="font-size:12px;font-weight:600;margin-bottom:6px;">L4 失效除名记录（唯一卖出通道 · 资金只进不出）</div>' +
                '<table class="ev-table"><thead><tr><th>体检日期</th><th>标的</th><th>赛道</th><th>触发原因</th><th>资金处置</th></tr></thead><tbody>' +
                  l4History.map((h) => "<tr><td>" + h.date + "</td><td><strong>" + escapeHtml(h.name) + "</strong></td><td>" + escapeHtml(h.track) + "</td><td>" + escapeHtml(h.reason) + '</td><td class="ev-muted">' + escapeHtml(h.action) + "</td></tr>").join("") +
                "</tbody></table>" +
              "</div>" +
            "</div>" +
          "</div>";
      } else {
        const trackCardsHtml = tracks
          .map((t) =>
            '<div class="ev-rule-card" style="padding:10px 12px;">' +
              '<div class="ev-rule-card-top"><strong>' + escapeHtml(t.name) + '</strong><span class="ev-gold" style="font-weight:700;">' + t.annual + "/年</span></div>" +
              '<div style="height:6px;border-radius:99px;background:var(--gray-200);overflow:hidden;margin:6px 0;">' +
                '<div style="height:100%;width:' + t.share + '%;background:#94632c;border-radius:99px;"></div>' +
              "</div>" +
              '<div class="ev-rule-card-val"><span>现金流占比 <strong>' + t.share + "%</strong></span><span>赛道 YoC <strong>" + t.yoc + "</strong></span></div>" +
            "</div>"
          )
          .join("");

        stageHtml =
          '<div style="display:grid;grid-template-columns:1.1fr 1fr;gap:12px;flex:1 1 auto;min-height:0;">' +
            buildDividendCardHtml() +
            '<div class="ev-evidence" style="display:flex;flex-direction:column;">' +
              '<div class="ev-evidence-bar"><strong>四大特许赛道预期现金流分布</strong><span>上限约束：单赛道投入 ≤ 35%</span></div>' +
              '<div class="ev-evidence-body" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;align-content:start;">' +
                trackCardsHtml +
              "</div>" +
            "</div>" +
          "</div>";
      }
      return verdictHtml + '<div class="ev-stage">' + stageHtml + "</div>";
    }

    function render() {
      root.dataset.stale = String(mode === "stale");
      root.dataset.viewMode = viewMode;
      root.classList.remove("is-expanded");

      const isPlanned = scope === "breakout";
      const isWarn = mode === "fail";
      const gS = Math.max(0, Math.min(OV_MAX - 1, Math.round(ovStart)));
      const gE = Math.max(gS + 1, Math.min(OV_MAX, Math.round(ovEnd)));
      const gStartDate = OV_DAILY[gS].date;
      const gEndDate = OV_DAILY[gE].date;
      const gIsZoomed = gS > 0 || gE < OV_MAX;

      /* 全盘总览 + 策略 A / B / C 四个页签共用顶栏右上角统一时间段选择器 */
      const headRightHtml = mode !== "empty"
        ? '<div class="ev-date-group">' +
            '<input type="date" class="ev-date-input" data-eval-start value="' + gStartDate + '" min="2022-01-04" max="2026-12-01" aria-label="起始日期" />' +
            "<span>～</span>" +
            '<input type="date" class="ev-date-input" data-eval-end value="' + gEndDate + '" min="2022-01-04" max="2026-12-01" aria-label="截止日期" />' +
          "</div>" +
          (gIsZoomed ? '<button type="button" class="ev-chip-toggle" data-eval-reset="1">全部</button>' : "")
        : "";

      const headHtml =
        '<header class="ev-head">' +
          '<div class="ev-tabs" role="tablist">' +
            '<button type="button" class="ev-tab" role="tab" data-scope="all" aria-selected="' + (scope === "all") + '">全盘总览</button>' +
            '<button type="button" class="ev-tab" role="tab" data-scope="rotation" aria-selected="' + (scope === "rotation") + '">策略 A · 周期轮动</button>' +
            '<button type="button" class="ev-tab" role="tab" data-scope="breakout" aria-selected="' + (scope === "breakout") + '">策略 B · 趋势突破 <span class="ev-tab-tag">规划</span></button>' +
            '<button type="button" class="ev-tab" role="tab" data-scope="dividend" aria-selected="' + (scope === "dividend") + '">策略 C · 永续红利</button>' +
          "</div>" +
          '<div class="ev-head-right">' + headRightHtml + "</div>" +
        "</header>";

      if (mode === "empty") {
        root.innerHTML = '<div class="ev-card">' + headHtml + '<div class="ev-empty">暂无已结算成交记录，完成首月调仓后自动生成净值曲线与归因诊断。</div></div>';
        bindEvents();
        return;
      }

      if (isPlanned) {
        root.innerHTML = '<div class="ev-card">' + headHtml + renderPlanned(DATA[scope]) + "</div>";
        bindEvents();
        return;
      }

      if (scope === "dividend") {
        root.innerHTML = '<div class="ev-card">' + headHtml + renderDividendEval(isWarn) + "</div>";
        bindEvents();
        return;
      }

      if (scope === "all") {
        const sl = computeOverviewSlice();
        const fs = sl.focusStats;
        const latestDiv = OV_DIVIDENDS[OV_DIVIDENDS.length - 1];

        const fmHead = filterMeta();
        const verdictHtml =
          '<div class="ev-verdict-bar">' +
            '<div class="ev-verdict-left">' +
              '<span class="ev-pill-verdict ' + (isWarn ? "ev-pill-verdict--warn" : "ev-pill-verdict--ok") + '">' + (isWarn ? "警惕：观察回撤" : "系统有效") + "</span>" +
              '<div class="ev-hero-metrics">' +
                '<span class="ev-hm">' + (marked ? marked.label : fmHead.short) + ' <strong class="' + (fs.totalVal >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(fs.totalVal) + "</strong></span>" +
                '<span class="ev-hm ev-hm--sub">超额 α <strong class="' + (fs.alphaVal >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(fs.alphaVal) + "</strong></span>" +
                '<span class="ev-hm ev-hm--sub">最大回撤 <strong class="ev-neg">' + fmtDd(fs.maxDd) + "</strong></span>" +
                '<span class="ev-hm ev-hm--sub">正收益 <strong>' + fs.posMonths + " / " + fs.totalMonths + " 月</strong></span>" +
                '<span class="ev-sep"></span>' +
                '<span class="ev-hm ev-hm--sub">永续收息 <strong class="ev-gold">¥' + latestDiv.actual.toFixed(2) + "万</strong> / ¥" + latestDiv.expected.toFixed(2) + "万</span>" +
              "</div>" +
            "</div>" +
            '<div class="ev-verdict-right">' +
              (marked
                ? '<span class="ev-mark-pill">已标记 ' + escapeHtml(marked.label) + '<button type="button" class="ev-mark-clear" data-clear-mark="1" title="清除标记">✕</button></span>'
                : "") +
            "</div>" +
          "</div>";

        const stageHtml =
          '<div class="ev-twin-row">' +
            buildOffensiveChartHtml(sl) +
            buildDividendCardHtml() +
          "</div>" +
          buildHeatMatrixCard(fs);

        root.innerHTML = '<div class="ev-card">' + headHtml + verdictHtml + '<div class="ev-stage">' + stageHtml + "</div></div>";
        bindEvents();
        bindOverviewInteractions(sl);
        return;
      }

      /* 策略 A */
      const c = computeRotaSlice();
      const verdictHtml =
        '<div class="ev-verdict-bar"><div class="ev-verdict-left">' +
          '<span class="ev-pill-verdict ' + (isWarn ? "ev-pill-verdict--warn" : "ev-pill-verdict--ok") + '">' + (isWarn ? "警惕：规则 α 走弱" : "策略有效") + "</span>" +
          '<div class="ev-hero-metrics">' +
            '<span class="ev-hm">' + (c.isCagr ? "年化" : "区间") + ' <strong class="' + (c.cagrVal >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(c.cagrVal) + "</strong></span>" +
            '<span class="ev-hm">最大回撤 <strong class="ev-neg">' + fmtDd(c.ddMin.val) + "</strong></span>" +
            '<span class="ev-hm ev-hm--sub">卡玛 <strong>' + c.calmar + "</strong></span>" +
            '<span class="ev-hm ev-hm--sub">超额 α <strong class="' + (c.alphaVal >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(c.alphaVal) + "</strong></span>" +
            '<span class="ev-hm ev-hm--sub">纸面 <strong class="ev-gold">' + fmtPct(c.shadowVal) + "</strong></span>" +
          "</div>" +
        '</div><div class="ev-verdict-right">' +
          '<div class="ev-view-tabs" role="tablist">' +
            '<button type="button" class="ev-view-tab" role="tab" data-view="main" aria-selected="' + (activeView === "main") + '">收益 &amp; 回撤走势</button>' +
            '<button type="button" class="ev-view-tab" role="tab" data-view="diag" aria-selected="' + (activeView === "diag") + '">失效归因诊断</button>' +
          "</div>" +
        "</div></div>";

      const stageHtml = activeView === "diag"
        ? renderRotationDiag(c)
        : buildDualChart(c, DATA.rotation.ddRedline);

      root.innerHTML = '<div class="ev-card">' + headHtml + verdictHtml + '<div class="ev-stage">' + stageHtml + "</div></div>";
      bindEvents();
      if (activeView === "main") bindDualInteractions(c);
    }

    function bindEvents() {
      root.querySelectorAll("[data-scope]").forEach((el) => {
        el.addEventListener("click", () => { scope = el.dataset.scope; activeView = "main"; render(); });
      });
      root.querySelectorAll("[data-ov-filter]").forEach((btn) => {
        btn.addEventListener("click", () => { ovFilter = btn.dataset.ovFilter; render(); });
      });
      root.querySelectorAll("[data-clear-mark]").forEach((btn) => { btn.addEventListener("click", () => { marked = null; render(); }); });
      root.querySelectorAll("[data-view]").forEach((btn) => { btn.addEventListener("click", () => { activeView = btn.dataset.view; render(); }); });
      root.querySelectorAll("[data-diag]").forEach((btn) => { btn.addEventListener("click", () => { diagLayer = btn.dataset.diag; render(); }); });
      root.querySelectorAll("[data-rule-sub]").forEach((btn) => { btn.addEventListener("click", () => { ruleSub = btn.dataset.ruleSub; render(); }); });
      const dS = root.querySelector("[data-eval-start]"), dE = root.querySelector("[data-eval-end]");
      if (dS) dS.addEventListener("change", () => { const ns = findClosestDateIdx(dS.value, ovStart); ovStart = ns < ovEnd - OV_MIN_SPAN ? ns : Math.max(0, ovEnd - OV_MIN_SPAN); render(); });
      if (dE) dE.addEventListener("change", () => { const ne = findClosestDateIdx(dE.value, ovEnd); ovEnd = ne > ovStart + OV_MIN_SPAN ? ne : Math.min(OV_MAX, ovStart + OV_MIN_SPAN); render(); });
      const rst = root.querySelector("[data-eval-reset]");
      if (rst) rst.addEventListener("click", () => { ovStart = 0; ovEnd = OV_MAX; render(); });
    }

    function onWinMouseMove(e) {
      if (!ovDrag) return;
      const dx = e.clientX - ovDrag.startX;
      const w = Math.max(40, ovDrag.trackW);
      if (ovDrag.kind === "pan") {
        const span = ovDrag.e0 - ovDrag.s0;
        const [ns, ne] = clampOvViewport(ovDrag.s0 - (dx / w) * span, ovDrag.e0 - (dx / w) * span);
        ovStart = ns; ovEnd = ne; render();
      } else if (ovDrag.kind === "brush-move") {
        const delta = (dx / w) * OV_MAX;
        const [ns, ne] = clampOvViewport(ovDrag.s0 + delta, ovDrag.e0 + delta);
        ovStart = ns; ovEnd = ne; render();
      } else if (ovDrag.kind === "brush-left") {
        ovStart = Math.max(0, Math.min(ovDrag.e0 - OV_MIN_SPAN, ovDrag.s0 + (dx / w) * OV_MAX));
        ovEnd = ovDrag.e0; render();
      } else if (ovDrag.kind === "brush-right") {
        ovStart = ovDrag.s0;
        ovEnd = Math.min(OV_MAX, Math.max(ovDrag.s0 + OV_MIN_SPAN, ovDrag.e0 + (dx / w) * OV_MAX)); render();
      }
    }

    function onWinMouseUp() { ovDrag = null; }
    function onKeyDown(e) { if (e.key === "Escape" && expanded) { expanded = false; render(); } }

    window.addEventListener("mousemove", onWinMouseMove);
    window.addEventListener("mouseup", onWinMouseUp);
    document.addEventListener("keydown", onKeyDown);

    render();

    return {
      setScope(s) { scope = s || "all"; activeView = "main"; expanded = false; render(); },
      setMode(m) { mode = m || "normal"; render(); },
      setViewMode(vm) { viewMode = vm || "example"; render(); },
      destroy() {
        window.removeEventListener("mousemove", onWinMouseMove);
        window.removeEventListener("mouseup", onWinMouseUp);
        document.removeEventListener("keydown", onKeyDown);
      }
    };
  }

  window.PPBModules.strategyEvalHub = { mount };
})();

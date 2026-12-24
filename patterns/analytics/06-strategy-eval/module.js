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

  /* ===== 0. 份额法净值（TWR）与资金加权年化（XIRR）纯计算引擎 ===== */
  function parseIsoDateMs(d) {
    return new Date(String(d) + "T00:00:00Z").getTime();
  }

  /* 份额法单位净值几何年化（TWR CAGR）：用于评估策略本身能力、卡玛比率及与基准对比 */
  function calcTwrAnnualized(startNav, endNav, startDate, endDate) {
    const sNav = Number(startNav);
    const eNav = Number(endNav);
    if (!(sNav > 0) || !(eNav > 0)) return { cumPct: 0, annPct: 0, isAnnualized: false, days: 0 };
    const ratio = eNav / sNav;
    const cumPct = (ratio - 1) * 100;
    const days = Math.max(1, (parseIsoDateMs(endDate) - parseIsoDateMs(startDate)) / 86400000);
    const isAnnualized = days >= 310; /* 满约 0.85 年方年化，防短周期失真 */
    const annPct = isAnnualized ? (Math.pow(Math.max(1e-6, ratio), 365 / days) - 1) * 100 : cumPct;
    return { cumPct, annPct, isAnnualized, days };
  }

  /* 资金加权年化收益率（XIRR / MWR）：求解 Σ CF_i / (1+r)^((d_i - d_0)/365) = 0；区间 < 90 天返回 null */
  function calcXirr(cashflows) {
    if (!Array.isArray(cashflows) || cashflows.length < 2) return null;
    const items = cashflows
      .filter((c) => c && c.date && Number.isFinite(Number(c.amount)) && Math.abs(Number(c.amount)) > 1e-9)
      .map((c) => ({ t: parseIsoDateMs(c.date), amt: Number(c.amount) }))
      .sort((a, b) => a.t - b.t);
    if (items.length < 2) return null;
    const hasNeg = items.some((x) => x.amt < 0);
    const hasPos = items.some((x) => x.amt > 0);
    if (!hasNeg || !hasPos) return null;

    const t0 = items[0].t;
    const totalDays = (items[items.length - 1].t - t0) / 86400000;
    if (totalDays < 90) return null;

    const yrs = items.map((x) => (x.t - t0) / (365 * 86400000));
    function npv(r) {
      let s = 0;
      const base = 1 + r;
      if (base <= 0) return Number.NaN;
      for (let i = 0; i < items.length; i++) s += items[i].amt / Math.pow(base, yrs[i]);
      return s;
    }
    function dnpv(r) {
      let s = 0;
      const base = 1 + r;
      if (base <= 0) return Number.NaN;
      for (let i = 0; i < items.length; i++) {
        if (yrs[i] > 0) s -= (yrs[i] * items[i].amt) / Math.pow(base, yrs[i] + 1);
      }
      return s;
    }

    /* 先用牛顿迭代快速收敛 */
    let r = 0.1;
    for (let k = 0; k < 60; k++) {
      const f = npv(r);
      if (!Number.isFinite(f)) break;
      if (Math.abs(f) < 1e-7) return r * 100;
      const df = dnpv(r);
      if (!Number.isFinite(df) || Math.abs(df) < 1e-12) break;
      const next = r - f / df;
      if (!Number.isFinite(next) || next <= -0.99 || next > 20) break;
      if (Math.abs(next - r) < 1e-9) return next * 100;
      r = next;
    }

    /* 兜底：分段扫描 + 稳定二分求解 */
    const grid = [-0.95, -0.75, -0.5, -0.25, -0.1, 0, 0.05, 0.15, 0.3, 0.6, 1.0, 2.0, 5.0, 10.0];
    let lo = null, hi = null;
    for (let i = 0; i < grid.length - 1; i++) {
      const f1 = npv(grid[i]), f2 = npv(grid[i + 1]);
      if (Math.abs(f1) < 1e-7) return grid[i] * 100;
      if (f1 * f2 < 0) { lo = grid[i]; hi = grid[i + 1]; break; }
    }
    if (lo === null) return null;
    let fLo = npv(lo);
    for (let k = 0; k < 80; k++) {
      const mid = (lo + hi) / 2;
      const fMid = npv(mid);
      if (Math.abs(fMid) < 1e-7 || (hi - lo) < 1e-9) return mid * 100;
      if (fLo * fMid <= 0) { hi = mid; } else { lo = mid; fLo = fMid; }
    }
    return ((lo + hi) / 2) * 100;
  }

  /* 份额法账本模拟器：外部注入 ΔC 按当日单位净值申购份额 ΔU = ΔC / NAV_t（净值零跳变），并同步输出真实口袋 XIRR */
  function simulateUnitizedBook(navPoints, initialCash, deposits) {
    if (!Array.isArray(navPoints) || navPoints.length < 2) {
      return { startEquity: 0, endEquity: 0, netExternal: 0, units: 0, xirrPct: null, twr: { cumPct: 0, annPct: 0, isAnnualized: false, days: 0 } };
    }
    const first = navPoints[0];
    const last = navPoints[navPoints.length - 1];
    const startNav = Number(first.nav);
    const endNav = Number(last.nav);
    const c0 = Math.max(1, Number(initialCash) || 100000);
    let units = c0 / startNav;
    let netExternal = c0;
    const cashflows = [{ date: first.date, amount: -c0 }];

    const sortedDeps = (deposits || [])
      .filter((d) => d && d.date > first.date && d.date < last.date && Number(d.amount) !== 0)
      .sort((a, b) => (a.date < b.date ? -1 : 1));

    let ptr = 0;
    sortedDeps.forEach((dep) => {
      while (ptr + 1 < navPoints.length && navPoints[ptr + 1].date <= dep.date) ptr += 1;
      const navAtDep = Number(navPoints[ptr].nav);
      const amt = Number(dep.amount);
      /* 申购/赎回份额：ΔU = ΔC / NAV_t，严格保持注入瞬间 NAV_after === NAV_before */
      units += amt / navAtDep;
      netExternal += amt;
      cashflows.push({ date: dep.date, amount: -amt });
    });

    const endEquity = units * endNav;
    cashflows.push({ date: last.date, amount: endEquity });
    return {
      startEquity: c0,
      endEquity,
      netExternal,
      units,
      xirrPct: calcXirr(cashflows),
      twr: calcTwrAnnualized(startNav, endNav, first.date, last.date)
    };
  }

  /* 脱敏不定期外部注入节奏（模拟工资结余 + 年终奖不定时注入，验证 TWR 净值零跳变与口袋 XIRR 对照） */
  const OV_EXTERNAL_DEPOSITS = [
    { date: "2022-06-15", amount: 18000 },
    { date: "2022-10-20", amount: 26000 },
    { date: "2023-01-18", amount: 30000 },
    { date: "2023-07-12", amount: 15000 },
    { date: "2023-12-15", amount: 22000 },
    { date: "2024-02-08", amount: 32000 },
    { date: "2024-08-20", amount: 20000 },
    { date: "2025-01-16", amount: 35000 },
    { date: "2025-06-18", amount: 18000 },
    { date: "2025-12-12", amount: 25000 },
    { date: "2026-04-16", amount: 24000 },
    { date: "2026-09-10", amount: 20000 }
  ];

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

  /* ===== 2. 永续收息盘（策略 C）历年实际已收 vs 预期年分红（万元）、净投入本金 YoC 与除名损益（基于策略 C 真实回测节律脱敏缩放） ===== */
  const OV_DIVIDENDS = [
    { year: "2022", cost: 37.4, extCap: 43.6, actual: 2.22, expected: 2.36, yoc: "5.4%", yocNum: 5.4, rf10y: 2.78, delistPnl:  0.00, delistCount: 0, ongoing: false },
    { year: "2023", cost: 42.1, extCap: 49.8, actual: 2.65, expected: 2.68, yoc: "5.4%", yocNum: 5.4, rf10y: 2.62, delistPnl:  0.00, delistCount: 0, ongoing: false },
    { year: "2024", cost: 46.8, extCap: 56.1, actual: 3.17, expected: 3.28, yoc: "5.8%", yocNum: 5.8, rf10y: 2.13, delistPnl:  0.00, delistCount: 0, ongoing: false },
    { year: "2025", cost: 48.2, extCap: 62.3, actual: 3.88, expected: 3.36, yoc: "5.4%", yocNum: 5.4, rf10y: 1.85, delistPnl:  0.00, delistCount: 0, ongoing: false },
    { year: "2026", cost: 62.1, extCap: 62.3, actual: 3.72, expected: 4.86, yoc: "7.8%", yocNum: 7.8, rf10y: 1.72, delistPnl: -0.65, delistCount: 1, ongoing: true }
  ];

  /* 策略 C 60 个月高频回测脱敏序列（完整还原：年初/回调击球买入、3 月年报调息、2025 偏贵耐心横盘蓄水、2026-05 单次除名换仓与爆发跃升、以及 2025+ 一年多次分红双峰脉冲） */
  function buildDividendMonthly() {
    /* 按真实回测月度曲线形态脱敏缩放（×0.623，2026-12 精确收口 ¥4.86万，无真实个股名与账户实盘余额） */
    const rawBt = [
      // ym,      extCap, pending, expAnn,  actual,  rf10y
      ["2022-01", 37.4,  6.5,  1.80, 0.00, 2.78], ["2022-02", 37.4,  5.3,  1.87, 0.00, 2.73],
      ["2022-03", 37.4,  5.3,  2.29, 0.00, 2.79], ["2022-04", 37.4,  5.3,  2.24, 0.00, 2.81],
      ["2022-05", 37.4,  5.3,  2.25, 0.00, 2.77], ["2022-06", 37.4,  5.5,  2.25, 0.18, 2.82],
      ["2022-07", 37.4,  6.0,  2.36, 1.80, 2.78], ["2022-08", 37.4,  6.2,  2.36, 0.24, 2.64],
      ["2022-09", 37.4,  6.2,  2.36, 0.00, 2.74], ["2022-10", 37.4,  6.2,  2.36, 0.00, 2.66],
      ["2022-11", 37.4,  6.2,  2.36, 0.00, 2.86], ["2022-12", 43.6, 12.5,  2.36, 0.00, 2.84],

      ["2023-01", 43.6,  8.5,  2.66, 0.00, 2.88], ["2023-02", 43.6,  7.9,  2.70, 0.00, 2.91],
      ["2023-03", 43.6,  7.9,  2.53, 0.00, 2.86], ["2023-04", 43.6,  7.9,  2.60, 0.00, 2.79],
      ["2023-05", 43.6,  8.0,  2.60, 0.14, 2.71], ["2023-06", 43.6,  8.3,  2.60, 0.24, 2.66],
      ["2023-07", 43.6,  9.0,  2.68, 2.18, 2.64], ["2023-08", 43.6,  9.1,  2.68, 0.00, 2.57],
      ["2023-09", 43.6,  9.1,  2.68, 0.00, 2.67], ["2023-10", 43.6,  9.1,  2.68, 0.00, 2.69],
      ["2023-11", 43.6,  9.2,  2.68, 0.09, 2.67], ["2023-12", 49.8, 15.5,  2.68, 0.00, 2.56],

      ["2024-01", 49.8, 12.3,  2.87, 0.00, 2.48], ["2024-02", 49.8, 11.7,  2.91, 0.00, 2.38],
      ["2024-03", 49.8, 11.7,  3.14, 0.00, 2.30], ["2024-04", 49.8, 11.7,  3.14, 0.00, 2.28],
      ["2024-05", 49.8, 10.6,  3.20, 0.00, 2.31], ["2024-06", 49.8, 10.9,  3.20, 0.22, 2.24],
      ["2024-07", 49.8, 12.9,  3.24, 2.85, 2.18], ["2024-08", 49.8, 12.9,  3.24, 0.00, 2.16],
      ["2024-09", 49.8, 12.3,  3.28, 0.00, 2.13], ["2024-10", 49.8, 12.4,  3.28, 0.10, 2.14],
      ["2024-11", 49.8, 12.4,  3.28, 0.00, 2.04], ["2024-12", 56.1, 18.7,  3.28, 0.00, 1.72],

      ["2025-01", 56.1, 19.5,  3.28, 0.79, 1.66], ["2025-02", 56.1, 16.8,  3.41, 0.00, 1.76],
      ["2025-03", 56.1, 16.8,  3.19, 0.00, 1.82], ["2025-04", 56.1, 17.5,  3.21, 0.69, 1.69],
      ["2025-05", 56.1, 17.5,  3.21, 0.00, 1.71], ["2025-06", 56.1, 17.6,  3.21, 0.00, 1.67],
      ["2025-07", 56.1, 19.2,  3.21, 1.62, 1.72], ["2025-08", 56.1, 19.2,  3.21, 0.00, 1.79],
      ["2025-09", 56.1, 16.5,  3.36, 0.00, 1.86], ["2025-10", 56.1, 16.5,  3.36, 0.06, 1.84],
      ["2025-11", 56.1, 16.6,  3.36, 0.00, 1.83], ["2025-12", 62.3, 23.6,  3.36, 0.72, 1.85],

      ["2026-01", 62.3, 22.1,  3.44, 0.00, 1.84], ["2026-02", 62.3, 22.2,  3.44, 0.03, 1.82],
      ["2026-03", 62.3, 22.2,  3.50, 0.00, 1.80], ["2026-04", 62.3, 19.7,  3.63, 0.00, 1.81],
      ["2026-05", 62.3, 12.6,  4.11, 0.13, 1.76], ["2026-06", 62.3,  6.2,  4.44, 0.62, 1.72],
      ["2026-07", 62.3,  3.6,  4.62, 1.07, 1.74], ["2026-08", 62.3,  2.2,  4.73, 1.09, 1.71],
      ["2026-09", 62.3,  0.6,  4.83, 0.65, 1.68], ["2026-10", 62.3,  0.2,  4.86, 0.13, 1.65],
      ["2026-11", 62.3,  0.2,  4.86, 0.00, 1.66], ["2026-12", 62.3,  0.2,  4.86, 0.00, 1.68]
    ];

    const eventsByYm = {
      "2022-01": { kind: "buy",    label: "击球买入", detail: "年初低位买入交运/银行龙头，预期年息 +¥0.25万" },
      "2022-03": { kind: "raise",  label: "年报提息", detail: "持仓年报常规 DPS 大幅上调，零投入年息 +¥0.42万" },
      "2022-07": { kind: "buy",    label: "击球买入", detail: "除息回踩达 98% 分位，买入高速/国有金融" },
      "2023-01": { kind: "buy",    label: "击球买入", detail: "高息直通（7.4% 股息率）加仓银行/交运" },
      "2023-03": { kind: "raise",  label: "年报调息", detail: "年报常规 DPS 局部小幅下修 −¥0.17万（未触除名）" },
      "2024-01": { kind: "buy",    label: "击球买入", detail: "年初回调加仓银行/交运，预期年息 +¥0.23万" },
      "2024-03": { kind: "raise",  label: "年报提息", detail: "持仓年报集体提息，零投入年息 +¥0.23万" },
      "2025-02": { kind: "buy",    label: "击球买入", detail: "红利偏贵期仅 2 月/9 月两次达买点，保持耐心蓄水" },
      "2025-09": { kind: "buy",    label: "击球买入", detail: "银行回调击球加仓，预期年息 +¥0.15万" },
      "2026-05": { kind: "delist", label: "除名换仓", detail: "年度体检除名北方路桥（本金损益 −¥0.65万），同月资金回流买入 2 只通信龙头" },
      "2026-06": { kind: "buy",    label: "击球买入", detail: "前期蓄水池集中释放，达 99% 分位连续买入通信/港口" },
      "2026-09": { kind: "buy",    label: "击球买入", detail: "补齐通信与交运买点，待投池基本打满，预期年息达 ¥4.86万" }
    };

    const delistByYm = {
      "2026-05": { pnl: -0.65, count: 1, name: "北方路桥" }
    };

    return rawBt.map((r, idx) => {
      const [ym, extCap, poolCash, expectedAnnual, actual, rf10y] = r;
      const year = ym.slice(0, 4);
      const month = Number(ym.slice(5, 7));
      const cost = Number(Math.max(10, extCap - poolCash + (idx > 48 ? 14.2 : idx > 36 ? 9.4 : idx > 24 ? 5.6 : 2.1)).toFixed(1));
      /* 按真实回测 yoc_on_ext 口径（预期年分红 ÷ 累计净投入本金）精确计算 */
      const yocPct = Number(((expectedAnnual / Math.max(1, extCap)) * 100).toFixed(2));
      const pending = ym === "2026-12" ? 1.14 : 0;
      const dl = delistByYm[ym] || { pnl: 0, count: 0, name: "" };
      return {
        idx,
        ym,
        year,
        month,
        cost: Number(extCap.toFixed(1)),
        deployedCost: cost,
        poolCash: Number(poolCash.toFixed(1)),
        totalCap: Number(extCap.toFixed(1)),
        expectedAnnual,
        actual,
        pending,
        yocPct,
        rf10y,
        delistPnl: dl.pnl,
        delistCount: dl.count,
        delistName: dl.name,
        event: eventsByYm[ym] || null,
        ongoing: year === "2026"
      };
    });
  }

  const OV_DIV_MONTHLY = buildDividendMonthly();
  const DIV_ANNUAL_GOAL = 6.0; /* 年度预期被动收入目标（万元，与工作台 ¥60,000 一致） */

  /* ===== 2B. 策略 B · 趋势突破 v1.1（MAX_ADD=3）评估数据集（完全脱敏 · 单一事实源） ===== */
  const BRK_MACRO_BY_YM = {
    "2022-01": "freezing", "2022-02": "freezing", "2022-03": "ebbing",   "2022-04": "freezing",
    "2022-05": "channel",  "2022-06": "channel",  "2022-07": "ebbing",   "2022-08": "ebbing",
    "2022-09": "freezing", "2022-10": "freezing", "2022-11": "channel",  "2022-12": "channel",
    "2023-01": "channel",  "2023-02": "channel",  "2023-03": "channel",  "2023-04": "ebbing",
    "2023-05": "freezing", "2023-06": "channel",  "2023-07": "channel",  "2023-08": "ebbing",
    "2023-09": "freezing", "2023-10": "freezing", "2023-11": "channel",  "2023-12": "freezing",
    "2024-01": "freezing", "2024-02": "channel",  "2024-03": "channel",  "2024-04": "channel",
    "2024-05": "ebbing",   "2024-06": "freezing", "2024-07": "freezing", "2024-08": "freezing",
    "2024-09": "channel",  "2024-10": "ebbing",   "2024-11": "channel",  "2024-12": "channel",
    "2025-01": "channel",  "2025-02": "ebbing",   "2025-03": "channel",  "2025-04": "channel",
    "2025-05": "ebbing",   "2025-06": "channel",  "2025-07": "channel",  "2025-08": "ebbing",
    "2025-09": "channel",  "2025-10": "channel",  "2025-11": "channel",  "2025-12": "channel",
    "2026-01": "channel",  "2026-02": "channel",  "2026-03": "channel",  "2026-04": "ebbing",
    "2026-05": "channel",  "2026-06": "channel",  "2026-07": "ebbing",   "2026-08": "channel",
    "2026-09": "channel",  "2026-10": "channel",  "2026-11": "ebbing",   "2026-12": "channel"
  };

  const BRK_MACRO_LABEL = {
    channel:  "通道 · 三策略全开",
    freezing: "冰点 · 平台+反转",
    ebbing:   "退潮 · 休战静默"
  };

  const BRK_SUB_META = {
    all:      { id: "all",      label: "三合一",   short: "三合一" },
    platform: { id: "platform", label: "平台突破", short: "平台" },
    relay:    { id: "relay",    label: "强势中继", short: "中继" },
    reversal: { id: "reversal", label: "底部反转", short: "反转" }
  };

  const BRK_SKIP_TAG_META = {
    hard_mine:    { label: "硬雷否决", desc: "解禁/大额减持/退市或业绩爆雷风险" },
    messy_chart:  { label: "形态杂乱", desc: "长上影密集、箱体松散或无量虚破" },
    bg_pressure:  { label: "背景/压力", desc: "上方强套牢区或板块逆风孤军突破" },
    crowded_pick: { label: "拥挤择优", desc: "单日多信号资金吃紧，主观舍弃排序靠后者" }
  };

  /* 策略 B v1.1（MAX_ADD_COUNT = 3）脱敏平仓与影子样本（2022–2026，实盘 / 主观放弃 / 次日高开踏空三态同源） */
  const BRK_TRADES = (function buildBreakoutTrades() {
    // [date, name, sub, status, grade, r, mechR, baseR, a1, a2, a3, skipTag, holdAct, slipR, cashScaleR, note]
    // holdAct: null | "early_trim" (异常K线主观提前减仓) | "skip_add" (大阳/大阴次日主观不加仓)
    const raw = [
      /* 2022（熊市磨底 + 6 月/11 月主线脉冲） */
      ["2022-01-18", "通用机电 A", "reversal", "live",    "B", -1.00, -1.00, -1.00, 0,    0,    0,    null,          null,         -0.02,  0,     ""],
      ["2022-02-15", "工业软件 B", "platform", "skipped", null, 0,    -0.98, -0.98, 0,    0,    0,    "hard_mine",   null,          0,     0,     "公告大股东减持"],
      ["2022-02-24", "精密轴承 C", "reversal", "live",    "C", -0.96, -0.96, -0.96, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2022-04-28", "光伏辅材 D", "reversal", "live",    "A",  4.20,  4.20,  1.85, 1.10, 0.75, 0.50, null,          null,         -0.04,  0,     ""],
      ["2022-05-19", "汽车热管 E", "platform", "live",    "A",  5.60,  5.60,  2.30, 1.40, 1.10, 0.80, null,          null,         -0.05,  0,     ""],
      ["2022-05-26", "储能逆变 F", "relay",    "live",    "B",  2.40,  1.95,  1.25, 0.70, 0.45, 0,    null,          "skip_add",   -0.02,  0,     "第 3 次触发前日放量巨阴，次日主观不加仓，避开高位回撤 +0.45R"],
      ["2022-06-08", "智能电表 G", "platform", "skipped", null, 0,    -0.88, -0.88, 0,    0,    0,    "messy_chart", null,          0,     0,     "连续长上影冲高回落"],
      ["2022-06-16", "风电铸件 H", "platform", "live",    "B", -0.95, -0.95, -0.95, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2022-06-27", "高压连接 I", "relay",    "missed",  null, 0,     2.85,  2.85, 0,    0,    0,    null,          null,          0,     0,     "次日高开 +3.6% 超限价"],
      ["2022-09-14", "专用设备 J", "reversal", "live",    "C", -1.04, -1.04, -1.04, 0,    0,    0,    null,          null,         -0.04,  0,     ""],
      ["2022-10-18", "医疗影像 K", "reversal", "live",    "B", -0.92, -0.92, -0.92, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2022-11-09", "信创基础 L", "platform", "live",    "A",  3.85,  4.45,  1.75, 1.05, 0.65, 0.40, null,          "early_trim", -0.03,  0,     "放量巨阴主观减仓 50%，对照原规则持有少赚 0.60R"],
      ["2022-11-22", "数字能源 M", "relay",    "live",    "B", -0.98, -0.98, -0.98, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2022-12-12", "工业母机 N", "platform", "skipped", null, 0,     0.45,  0.45, 0,    0,    0,    "bg_pressure", null,          0,     0,     "临近年线强套牢密区"],

      /* 2023（结构震荡年：AI 算力/光模块脉冲 + 下半年连亏磨底） */
      ["2023-01-17", "算力光联 A", "platform", "live",    "A",  6.80,  6.80,  2.60, 1.65, 1.40, 1.15, null,          null,         -0.06,  0,     ""],
      ["2023-02-07", "液冷温控 B", "relay",    "live",    "A",  4.10,  4.10,  1.80, 1.10, 0.75, 0.45, null,          null,         -0.03,  0,     ""],
      ["2023-02-21", "服务器板 C", "platform", "skipped", null, 0,     2.30,  2.30, 0,    0,    0,    "crowded_pick",null,          0,     0,     "同日 4 信号资金拥挤弃选"],
      ["2023-03-09", "边缘计算 D", "platform", "live",    "B", -0.98, -0.98, -0.98, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2023-03-23", "数据中心 E", "relay",    "live",    "B", -0.94, -0.94, -0.94, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2023-05-16", "电子元件 F", "reversal", "live",    "C", -1.02, -1.02, -1.02, 0,    0,    0,    null,          null,         -0.02,  0,     ""],
      ["2023-06-14", "光刻胶材 G", "platform", "live",    "B",  1.65,  1.15,  1.05, 0.60, 0,    0,    null,          "skip_add",   -0.02,  0,     "前日加速大阳乖离过大，次日主观不加第 2 仓，多保 +0.50R"],
      ["2023-06-26", "人形传感 H", "platform", "missed",  null, 0,     3.40,  3.40, 0,    0,    0,    null,          null,          0,     0,     "次日高开 +4.2% 超限价"],
      ["2023-07-11", "汽车电子 I", "relay",    "live",    "A",  3.35,  3.35,  1.55, 0.90, 0.55, 0.35, null,          null,         -0.03,  0,     ""],
      ["2023-07-24", "轨交装备 J", "platform", "skipped", null, 0,    -0.96, -0.96, 0,    0,    0,    "messy_chart", null,          0,     0,     "箱体毛刺多且量能断层"],
      ["2023-09-12", "消费电声 K", "reversal", "live",    "B", -0.95, -0.95, -0.95, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2023-10-16", "检测仪器 L", "reversal", "live",    "B", -0.99, -0.99, -0.99, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2023-10-27", "消费光学 M", "reversal", "skipped", null, 0,    -0.75, -0.75, 0,    0,    0,    "hard_mine",   null,          0,     0,     "三季报预亏触发硬雷否决"],
      ["2023-11-08", "卫星通信 N", "platform", "live",    "B",  2.15,  1.70,  1.30, 0.85, 0,    0,    null,          "early_trim", -0.02,  0,     "长上影冲高主观减仓 50%，对照原规则持有保住 +0.45R"],
      ["2023-11-24", "智能座舱 O", "platform", "live",    "C", -0.93, -0.93, -0.93, 0,    0,    0,    null,          null,          0,     0,     ""],

      /* 2024（年初冰点深坑 + 2 月反弹 + 9 月政策主升大脉冲） */
      ["2024-01-19", "锂电隔膜 A", "reversal", "live",    "C", -1.03, -1.03, -1.03, 0,    0,    0,    null,          null,         -0.03,  0,     ""],
      ["2024-02-08", "算力互联 B", "reversal", "live",    "A",  4.85,  4.85,  2.10, 1.25, 0.90, 0.60, null,          null,         -0.05,  0,     ""],
      ["2024-02-23", "低空航电 C", "platform", "live",    "A",  5.10,  5.10,  2.20, 1.35, 0.95, 0.60, null,          null,         -0.04, -0.85, "同日 4 信号触发资金等比降 R (0.83R)"],
      ["2024-03-14", "工业视觉 D", "relay",    "live",    "B", -0.96, -0.96, -0.96, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2024-03-27", "矿山机械 E", "platform", "skipped", null, 0,    -0.30, -0.30, 0,    0,    0,    "bg_pressure", null,          0,     0,     "大盘缩量孤军突破"],
      ["2024-04-12", "电网一次 F", "platform", "live",    "B",  1.85,  2.55,  1.15, 0.70, 0,    0,    null,          "skip_add",   -0.02,  0,     "前日大阳放量主观跳过第 2 次加仓，后段续涨少赚 0.70R"],
      ["2024-06-18", "半导封测 G", "reversal", "live",    "B", -0.97, -0.97, -0.97, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2024-07-11", "特种陶瓷 H", "reversal", "live",    "C", -0.95, -0.95, -0.95, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2024-08-15", "医疗耗材 I", "reversal", "live",    "B", -0.98, -0.98, -0.98, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2024-08-27", "光伏组件 J", "reversal", "skipped", null, 0,    -0.90, -0.90, 0,    0,    0,    "hard_mine",   null,          0,     0,     "中报现金流恶化+解禁"],
      ["2024-09-24", "金融科技 K", "reversal", "live",    "A",  7.40,  7.40,  2.85, 1.85, 1.50, 1.20, null,          null,         -0.07, -1.10, "同日多信号触发资金等比降 R (0.85R)"],
      ["2024-09-26", "芯片设备 L", "platform", "live",    "A",  6.15,  7.10,  2.45, 1.55, 1.25, 0.90, null,          "early_trim", -0.06,  0,     "巨量天地板震荡主观减仓 50%，对照原规则持有少赚 0.95R"],
      ["2024-09-27", "跨境支付 M", "platform", "missed",  null, 0,     4.10,  4.10, 0,    0,    0,    null,          null,          0,     0,     "次日一字高开 +6.8% 超限价"],
      ["2024-09-30", "量子通信 N", "relay",    "skipped", null, 0,     1.90,  1.90, 0,    0,    0,    "crowded_pick",null,          0,     0,     "单日 6 信号放弃末位"],
      ["2024-11-06", "机器减速 O", "relay",    "live",    "A",  3.60,  3.60,  1.65, 0.95, 0.60, 0.40, null,          null,         -0.03,  0,     ""],
      ["2024-11-22", "复合集流 P", "platform", "live",    "C", -0.96, -0.96, -0.96, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2024-12-10", "智能仓储 Q", "platform", "live",    "B", -0.91, -0.91, -0.91, 0,    0,    0,    null,          null,          0,     0,     ""],

      /* 2025（慢牛上行年：3/6/9 月三段节奏主升） */
      ["2025-01-16", "精密传动 A", "platform", "live",    "B", -0.94, -0.94, -0.94, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2025-03-05", "端侧芯片 B", "platform", "live",    "A",  4.45,  4.45,  1.95, 1.15, 0.80, 0.55, null,          null,         -0.04,  0,     ""],
      ["2025-03-19", "人形丝杠 C", "relay",    "live",    "A",  3.90,  3.90,  1.75, 1.05, 0.65, 0.45, null,          null,         -0.03,  0,     ""],
      ["2025-04-08", "医疗电镜 D", "platform", "skipped", null, 0,    -0.55, -0.55, 0,    0,    0,    "messy_chart", null,          0,     0,     "缩量假突破影线杂乱"],
      ["2025-04-22", "军工雷达 E", "platform", "live",    "B",  1.35,  1.35,  0.90, 0.45, 0,    0,    null,          null,         -0.02,  0,     ""],
      ["2025-06-11", "固态电解 F", "platform", "live",    "A",  4.75,  4.75,  2.05, 1.25, 0.85, 0.60, null,          null,         -0.04,  0,     ""],
      ["2025-06-25", "高频覆铜 G", "relay",    "missed",  null, 0,     1.85,  1.85, 0,    0,    0,    null,          null,          0,     0,     "次日高开 +2.9% 超限价"],
      ["2025-07-15", "工业激光 H", "platform", "live",    "B",  1.50,  1.50,  1.00, 0.50, 0,    0,    null,          null,         -0.02,  0,     ""],
      ["2025-07-29", "轨交信号 I", "platform", "live",    "C", -0.97, -0.97, -0.97, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2025-09-09", "算力液冷 J", "relay",    "live",    "A",  5.30,  5.30,  2.25, 1.35, 1.00, 0.70, null,          null,         -0.05, -0.60, "同日 3 信号触发资金等比降 R (0.88R)"],
      ["2025-09-22", "核电阀门 K", "platform", "live",    "B",  2.65,  2.10,  1.50, 0.75, 0.40, 0,    null,          "early_trim", -0.02,  0,     "加速乖离+巨阴主观减仓，对照原规则持有保住 +0.55R"],
      ["2025-10-14", "航海声呐 L", "platform", "skipped", null, 0,     1.10,  1.10, 0,    0,    0,    "bg_pressure", null,          0,     0,     "前期大平台套牢重压"],
      ["2025-11-05", "精密光学 M", "platform", "live",    "B", -0.95, -0.95, -0.95, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2025-12-03", "电力电子 N", "reversal", "live",    "B",  1.95,  1.95,  1.25, 0.70, 0,    0,    null,          null,         -0.02,  0,     ""],

      /* 2026（稳健复利年：5 月/10 月主升 + 11 月退潮休战保护回撤） */
      ["2026-01-14", "工业电源 A", "platform", "live",    "B",  1.45,  1.45,  0.95, 0.50, 0,    0,    null,          null,         -0.02,  0,     ""],
      ["2026-02-11", "机器视觉 B", "relay",    "live",    "A",  3.45,  3.45,  1.60, 0.90, 0.55, 0.40, null,          null,         -0.03,  0,     ""],
      ["2026-03-06", "半导材料 C", "platform", "live",    "C", -0.96, -0.96, -0.96, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2026-03-19", "消费模组 D", "platform", "skipped", null, 0,    -0.85, -0.85, 0,    0,    0,    "messy_chart", null,          0,     0,     "反复假破上影密集"],
      ["2026-05-12", "光通信缆 E", "platform", "live",    "A",  5.40,  5.40,  2.25, 1.40, 1.00, 0.75, null,          null,         -0.05,  0,     ""],
      ["2026-05-26", "智能焊机 F", "relay",    "skipped", null, 0,     1.40,  1.40, 0,    0,    0,    "crowded_pick",null,          0,     0,     "单日 3 信号放弃末位"],
      ["2026-06-16", "高端紧固 G", "platform", "live",    "B",  2.20,  1.80,  1.30, 0.90, 0,    0,    null,          "skip_add",   -0.02,  0,     "大阴洗盘次日主观放弃第 2 次加仓，保住实盈 +0.40R"],
      ["2026-08-18", "航空复材 H", "platform", "live",    "B", -0.94, -0.94, -0.94, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2026-09-10", "伺服驱动 I", "platform", "missed",  null, 0,     2.15,  2.15, 0,    0,    0,    null,          null,          0,     0,     "次日高开 +3.1% 超限价"],
      ["2026-10-15", "精密减速 J", "relay",    "live",    "A",  4.65,  4.65,  2.00, 1.20, 0.85, 0.60, null,          null,         -0.04,  0,     ""],
      ["2026-10-27", "特种电机 K", "platform", "live",    "B", -0.92, -0.92, -0.92, 0,    0,    0,    null,          null,          0,     0,     ""],
      ["2026-12-01", "光学传感 L", "reversal", "live",    "B",  1.80,  1.80,  1.15, 0.65, 0,    0,    null,          null,         -0.02,  0,     ""]
    ];
    return raw.map((x, idx) => {
      const ym = x[0].slice(0, 7);
      const adds = (x[10] !== 0 ? 3 : x[9] !== 0 ? 2 : x[8] !== 0 ? 1 : 0);
      return {
        id: "BT-" + String(idx + 1).padStart(2, "0"),
        date: x[0],
        ym: ym,
        macro: BRK_MACRO_BY_YM[ym] || "channel",
        name: x[1],
        sub: x[2],
        status: x[3], // live | skipped | missed
        grade: x[4],
        r: x[5],
        mechR: x[6],
        baseR: x[7],
        add1R: x[8],
        add2R: x[9],
        add3R: x[10],
        adds: adds,
        skipTag: x[11],
        holdAct: x[12], // null | early_trim | skip_add
        slipR: x[13],
        cashScaleR: x[14],
        note: x[15]
      };
    });
  })();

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

  function findClosestDateIdx(dateStr, fallback, bound) {
    if (!dateStr) return fallback;
    if (bound === "start") {
      for (let i = 0; i < OV_DAILY.length; i++) {
        if (OV_DAILY[i].date >= dateStr) return i;
      }
      return OV_DAILY.length - 1;
    }
    if (bound === "end") {
      for (let i = OV_DAILY.length - 1; i >= 0; i--) {
        if (OV_DAILY[i].date <= dateStr) return i;
      }
      return 0;
    }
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
      /* 全池 12 赛道事后环境复盘表（100% 由历史行情波段极值 + 成交台账自动计算，消除幸存者偏差） */
      regimeTracks: [
        { name: "银行 ETF", code: "516310", sector: "金融", ret: "+24.2%", maxUp: "+31.4%", maxDn: "−6.2%",  bought: true,  activity: "买入 4 笔 · 持仓 142 天", stratRet: "+17.8%", status: "hit",     statusLbl: "有效捕获" },
        { name: "央企红利", code: "561580", sector: "红利", ret: "+21.5%", maxUp: "+26.8%", maxDn: "−5.4%",  bought: true,  activity: "买入 4 笔 · 持仓 138 天", stratRet: "+15.4%", status: "hit",     statusLbl: "有效捕获" },
        { name: "黄金 ETF", code: "518880", sector: "贵金属", ret: "+18.6%", maxUp: "+24.1%", maxDn: "−4.9%", bought: true,  activity: "买入 2 笔 · 缺资跳过 1 次", stratRet: "+11.2%", status: "hit",     statusLbl: "有效捕获" },
        { name: "纳指 ETF", code: "513100", sector: "海外", ret: "+17.4%", maxUp: "+25.6%", maxDn: "−8.7%",  bought: true,  activity: "买入 3 笔 · 持仓 118 天", stratRet: "+12.6%", status: "hit",     statusLbl: "有效捕获" },
        { name: "芯片 ETF", code: "516350", sector: "科技", ret: "+16.8%", maxUp: "+34.2%", maxDn: "−13.6%", bought: true,  activity: "买入 3 笔 · 止损 1 次",   stratRet: "+9.4%",  status: "hit",     statusLbl: "有效捕获" },
        { name: "标普 ETF", code: "513500", sector: "海外", ret: "+14.9%", maxUp: "+19.5%", maxDn: "−5.8%",  bought: true,  activity: "买入 2 笔 · 持仓 96 天",  stratRet: "+9.1%",  status: "hit",     statusLbl: "有效捕获" },
        { name: "有色金属", code: "512400", sector: "资源", ret: "+15.2%", maxUp: "+24.8%", maxDn: "−11.2%", bought: false, activity: "未买到（缺资/同赛道择优）", stratRet: "—",      status: "miss",    statusLbl: "漏抓机会" },
        { name: "日经 ETF", code: "513880", sector: "海外", ret: "+3.4%",  maxUp: "+17.6%", maxDn: "−14.2%", bought: true,  activity: "买入 2 笔 · 移动风控止损", stratRet: "−2.1%",  status: "whipsaw", statusLbl: "电风扇磨损" },
        { name: "家电龙头", code: "159730", sector: "消费", ret: "−1.2%",  maxUp: "+16.4%", maxDn: "−13.8%", bought: true,  activity: "买入 2 笔 · 移动风控止损", stratRet: "−2.6%",  status: "whipsaw", statusLbl: "电风扇磨损" },
        { name: "新能源",   code: "516160", sector: "周期", ret: "−3.8%",  maxUp: "+15.9%", maxDn: "−15.1%", bought: false, activity: "未买到（冷却期过滤）",    stratRet: "—",      status: "whipsaw", statusLbl: "电风扇避开" },
        { name: "消费精选", code: "159928", sector: "消费", ret: "−9.6%",  maxUp: "+8.4%",  maxDn: "−16.8%", bought: false, activity: "0 笔参与（寻底空仓）",    stratRet: "—",      status: "avoid",   statusLbl: "避险成功" },
        { name: "医药龙头", code: "512010", sector: "医药", ret: "−11.4%", maxUp: "+7.2%",  maxDn: "−19.5%", bought: false, activity: "0 笔参与（寻底空仓）",    stratRet: "—",      status: "avoid",   statusLbl: "避险成功" }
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
    let regimeFilter = "all"; // all | bought | unbought | whipsaw
    let ruleSub = "risk";
    let divBuySub = "buys"; // buys | tracks
    let brkSubFilter = "all"; // all | platform | relay | reversal
    let brkRefMode = "addon"; // addon (实盈加仓增厚带 vs 纯底仓) | shadow (机器影子基准)
    let brkDiagLayer = "env"; // env | rule | exec | judge
    let brkJudgeSub = "open"; // open (开仓把关·影子证伪) | hold (持仓干预·减仓/弃加仓)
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

      const navSeries = sub.map((r) => ({ date: r.date, nav: navOfRow(r) }));
      const sim = simulateUnitizedBook(navSeries, 120000, OV_EXTERNAL_DEPOSITS);

      return {
        s, e, startDate: sub[0].date, endDate: sub[sub.length - 1].date,
        totalVal, benchVal, alphaVal, maxDd,
        cA, cB,
        twrAnnVal: sim.twr.annPct,
        isTwrAnn: sim.twr.isAnnualized,
        xirrVal: sim.xirrPct,
        endNav: navOfRow(sub[sub.length - 1]),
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
            const unitNav = navOfRow(row);
            tt.innerHTML =
              '<div class="ev-tt-date">' + row.date + "</div>" +
              '<div class="ev-tt-row"><span>' + fmCur.label + ' (TWR)</span><strong class="' + (sl.live[idx] >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(sl.live[idx]) + "</strong></div>" +
              '<div class="ev-tt-row"><span>份额单位净值</span><strong>' + unitNav.toFixed(4) + "</strong></div>" +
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

      const navSeriesA = sub.map((r) => ({ date: r.date, nav: r.navA }));
      const simA = simulateUnitizedBook(navSeriesA, 84000, OV_EXTERNAL_DEPOSITS.map((d) => ({ date: d.date, amount: d.amount * 0.7 })));
      const cagrVal = simA.twr.annPct;
      const calmar = Math.abs(minDd) > 0.1 ? (cagrVal / Math.abs(minDd)).toFixed(2) : "—";

      return {
        s, e, sub, live, shadow, bench, ddLive, ddBench,
        startDate: sub[0].date, endDate: sub[sub.length - 1].date,
        totalVal, shadowVal, benchVal, alphaVal,
        cagrVal, isCagr: simA.twr.isAnnualized,
        xirrVal: simA.xirrPct,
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
            '<div class="ev-tt-row"><span>策略 A 实盘 (TWR)</span><strong class="' + (c.live[idx] >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(c.live[idx]) + "</strong></div>" +
            '<div class="ev-tt-row"><span>份额单位净值</span><strong>' + row.navA.toFixed(4) + "</strong></div>" +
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
              { k: "趋势延续性（防电风扇）", ctrl: "假突破 ≤ 30% · 均续涨 ≥ 10%", treat: "均续涨 +2.6% · 假突破 62%", delta: "逆风假突破", cls: "ev-neg" }
            ]
          : regimeMode === "chop"
            ? [
                { k: "赛道趋势宽度", ctrl: "阈值 ≥ 35%", treat: "5 / 12 赛道上行 (42%)", delta: "达标可轮动", cls: "ev-pos" },
                { k: "赛道强弱分化度", ctrl: "阈值 ≥ 12%", treat: "前三 +20.8% vs 后三 −7.4%", delta: "分化 28.2%", cls: "ev-pos" },
                { k: "趋势延续性（防电风扇）", ctrl: "假突破 ≤ 30% · 均续涨 ≥ 10%", treat: "均续涨 +4.1% · 假突破 54%", delta: "电风扇磨损", cls: "ev-gold" }
              ]
            : [
                { k: "赛道趋势宽度", ctrl: "阈值 ≥ 35%", treat: "7 / 12 赛道上行 (58%)", delta: "多赛道顺风", cls: "ev-pos" },
                { k: "赛道强弱分化度", ctrl: "阈值 ≥ 12%", treat: "前三 +21.4% vs 后三 −8.3%", delta: "分化 29.7%", cls: "ev-pos" },
                { k: "趋势延续性（防电风扇）", ctrl: "假突破 ≤ 30% · 均续涨 ≥ 10%", treat: "均续涨 +16.4% · 假突破 18%", delta: "延续良好", cls: "ev-pos" }
              ];

        const allTracks = d.regimeTracks;
        const boughtCnt = allTracks.filter((r) => r.bought).length;
        const unboughtCnt = allTracks.length - boughtCnt;
        const whipCnt = allTracks.filter((r) => r.status === "whipsaw").length;
        const visTracks = allTracks.filter((r) => {
          if (regimeFilter === "bought") return r.bought;
          if (regimeFilter === "unbought") return !r.bought;
          if (regimeFilter === "whipsaw") return r.status === "whipsaw";
          return true;
        });

        const tagClsOf = (st) => st === "hit" ? "up" : st === "miss" ? "gold" : st === "whipsaw" ? "flat" : "down";

        evHead =
          '<div style="display:flex;align-items:center;gap:8px;"><strong>① 市场环境复盘（全池 ' + allTracks.length + ' 标的波段极值 vs 策略捕获）</strong></div>' +
          '<div class="ev-seg" role="group" aria-label="全池标的快筛">' +
            '<button type="button" class="ev-seg-btn" data-regime-filter="all" aria-pressed="' + (regimeFilter === "all") + '">全部 ' + allTracks.length + "</button>" +
            '<button type="button" class="ev-seg-btn" data-regime-filter="bought" aria-pressed="' + (regimeFilter === "bought") + '">已买到 ' + boughtCnt + "</button>" +
            '<button type="button" class="ev-seg-btn" data-regime-filter="unbought" aria-pressed="' + (regimeFilter === "unbought") + '">未买到 ' + unboughtCnt + "</button>" +
            '<button type="button" class="ev-seg-btn" data-regime-filter="whipsaw" aria-pressed="' + (regimeFilter === "whipsaw") + '">电风扇 ' + whipCnt + "</button>" +
          "</div>";

        evBody =
          '<div class="ev-rule-cards">' +
            regimeCards.map((rc) =>
              '<div class="ev-rule-card">' +
                '<div class="ev-rule-card-top"><span>' + rc.k + '</span><strong class="' + rc.cls + '">' + rc.delta + "</strong></div>" +
                '<div class="ev-rule-card-val"><span class="ev-muted">' + rc.ctrl + "</span><span>→ <strong>" + rc.treat + "</strong></span></div>" +
              "</div>"
            ).join("") +
          "</div>" +
          '<table class="ev-table ev-table--fixed">' +
            '<colgroup><col style="width:21%;"><col style="width:10%;"><col style="width:10%;"><col style="width:10%;"><col style="width:23%;"><col style="width:10%;"><col style="width:16%;"></colgroup>' +
            '<thead><tr><th>跟踪标的</th><th class="ev-num">起止涨跌</th><th class="ev-num">最大涨幅</th><th class="ev-num">最大跌幅</th><th>实际参与</th><th class="ev-num">策略收益</th><th>周期捕获结论</th></tr></thead><tbody>' +
            visTracks.map((r) =>
              "<tr>" +
                "<td><strong>" + escapeHtml(r.name) + '</strong> <span class="ev-muted">' + r.code + "</span></td>" +
                '<td class="ev-num ' + (r.ret.startsWith("+") ? "ev-pos" : "ev-neg") + '"><strong>' + r.ret + "</strong></td>" +
                '<td class="ev-num ev-pos">' + r.maxUp + "</td>" +
                '<td class="ev-num ev-neg">' + r.maxDn + "</td>" +
                '<td class="ev-muted">' + escapeHtml(r.activity) + "</td>" +
                '<td class="ev-num ' + (r.stratRet.startsWith("+") ? "ev-pos" : r.stratRet.startsWith("−") ? "ev-neg" : "ev-muted") + '"><strong>' + r.stratRet + "</strong></td>" +
                '<td><span class="ev-regime-tag ev-regime-tag--' + tagClsOf(r.status) + '">' + r.statusLbl + "</span></td>" +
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

    /* ===== 策略 B · 趋势突破 v1.1（MAX_ADD=3）独立评估视图（R 倍数主线 + 单笔脉冲 + 4 层对称归因） ===== */
    function fmtR(v, digits) {
      const d = digits != null ? digits : 1;
      const n = Number(v) || 0;
      if (Math.abs(n) < 0.005) return "0." + "0".repeat(d) + "R";
      return (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(d) + "R";
    }

    function calcBreakoutStats(list, field) {
      const n = list.length;
      if (!n) {
        return { n: 0, totalR: 0, expR: 0, ex3R: 0, wr: 0, payoff: 0, pf: 0, mddR: 0, maxConsecLoss: 0, avgWin: 0, avgLoss: 0, bigCnt: 0, bigShare: 0, wins: 0, losses: 0 };
      }
      const vals = list.map((t) => Number(t[field]) || 0);
      const totalR = vals.reduce((s, v) => s + v, 0);
      const wins = vals.filter((v) => v > 0);
      const losses = vals.filter((v) => v < 0);
      const grossWin = wins.reduce((s, v) => s + v, 0);
      const grossLoss = Math.abs(losses.reduce((s, v) => s + v, 0));
      const avgWin = wins.length ? grossWin / wins.length : 0;
      const avgLoss = losses.length ? grossLoss / losses.length : 0;
      const payoff = avgLoss > 0 ? avgWin / avgLoss : (avgWin > 0 ? 9.9 : 0);
      const pf = grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? 9.9 : 0);
      const wr = (wins.length / n) * 100;
      const expR = totalR / n;

      // 剔除前 3 笔最大盈利后的期望 ex3（检验去掉极值后是否依然正期望）
      const sortedDesc = vals.slice().sort((a, b) => b - a);
      const ex3Arr = sortedDesc.length > 3 ? sortedDesc.slice(3) : [];
      const ex3R = ex3Arr.length ? ex3Arr.reduce((s, v) => s + v, 0) / ex3Arr.length : expR;

      let cum = 0, peak = 0, mddR = 0, consec = 0, maxConsecLoss = 0;
      for (let i = 0; i < vals.length; i++) {
        const v = vals[i];
        cum += v;
        if (cum > peak) peak = cum;
        const dd = peak - cum;
        if (dd > mddR) mddR = dd;
        if (v < 0) {
          consec++;
          if (consec > maxConsecLoss) maxConsecLoss = consec;
        } else {
          consec = 0;
        }
      }
      const bigWins = vals.filter((v) => v >= 3.0);
      const bigSum = bigWins.reduce((s, v) => s + v, 0);
      const bigShare = grossWin > 0 ? (bigSum / grossWin) * 100 : 0;

      return {
        n, totalR, expR, ex3R, wr, payoff, pf, mddR, maxConsecLoss,
        avgWin, avgLoss, bigCnt: bigWins.length, bigShare,
        wins: wins.length, losses: losses.length
      };
    }

    function getBreakoutSlice(startDate, endDate, subFilter) {
      const sDate = startDate || "2022-01-04";
      const eDate = endDate || "2026-12-01";
      const allInWindow = BRK_TRADES.filter((t) => t.date >= sDate && t.date <= eDate);
      const filtered = subFilter && subFilter !== "all"
        ? allInWindow.filter((t) => t.sub === subFilter)
        : allInWindow;
      const live = filtered.filter((t) => t.status === "live");
      const skipped = filtered.filter((t) => t.status === "skipped");
      const missed = filtered.filter((t) => t.status === "missed");

      const liveStats = calcBreakoutStats(live, "r");
      const shadowStats = calcBreakoutStats(filtered, "mechR");
      const skippedStats = calcBreakoutStats(skipped, "mechR");

      // 构建同时间轴双线（按 filtered 信号推进，记录实盘累计 R / 纯底仓无加仓 R / 机器影子基准 R / 水下回撤 R）
      let cumLive = 0, cumBase = 0, cumShadow = 0, peakLive = 0;
      const timeline = filtered.map((t) => {
        if (t.status === "live") {
          cumLive = Number((cumLive + t.r).toFixed(2));
          cumBase = Number((cumBase + t.baseR).toFixed(2));
        }
        cumShadow = Number((cumShadow + t.mechR).toFixed(2));
        if (cumLive > peakLive) peakLive = cumLive;
        const ddLive = Number((cumLive - peakLive).toFixed(2));
        return Object.assign({}, t, { cumLive, cumBase, cumShadow, ddLive });
      });

      const sYm = sDate.slice(0, 7);
      const eYm = eDate.slice(0, 7);
      const winMonths = OV_MONTHS.filter((m) => m.ym >= sYm && m.ym <= eYm).map((m) => ({
        ym: m.ym,
        macro: BRK_MACRO_BY_YM[m.ym] || "channel"
      }));

      return {
        sDate, eDate, subFilter: subFilter || "all",
        allInWindow, filtered, live, skipped, missed,
        liveStats, shadowStats, skippedStats,
        timeline, winMonths
      };
    }

    function buildBreakoutDistCard(sl) {
      const live = sl.live;
      const st = sl.liveStats;
      const defs = [
        { id: "breach", lbl: "≤ −1.1R 穿仓",    test: (r) => r < -1.1,                 color: "#a62f36", hot: false },
        { id: "stop",   lbl: "−1.1 ~ 0R 止损",  test: (r) => r >= -1.1 && r < 0,       color: "#3e5c6e", hot: false },
        { id: "small",  lbl: "0 ~ +1R 微盈",    test: (r) => r >= 0 && r < 1,          color: "#c8b496", hot: false },
        { id: "mid",    lbl: "+1 ~ +3R 波段",   test: (r) => r >= 1 && r < 3,          color: "#b07c3e", hot: false },
        { id: "run",    lbl: "+3 ~ +5R 主升",   test: (r) => r >= 3 && r < 5,          color: "#a63a47", hot: true  },
        { id: "home",   lbl: "≥ +5R 大肉",      test: (r) => r >= 5,                   color: "#7c1f2b", hot: true  }
      ];
      const bins = defs.map((d) => {
        const items = live.filter((t) => d.test(t.r));
        const sumR = items.reduce((s, t) => s + t.r, 0);
        return Object.assign({}, d, { cnt: items.length, sumR });
      });
      const maxCnt = Math.max(1, ...bins.map((b) => b.cnt));
      const breachCnt = bins[0].cnt;

      const addSumBase = live.reduce((s, t) => s + t.baseR, 0);
      const addSum1 = live.reduce((s, t) => s + t.add1R, 0);
      const addSum2 = live.reduce((s, t) => s + t.add2R, 0);
      const addSum3 = live.reduce((s, t) => s + t.add3R, 0);
      const addTotal = addSum1 + addSum2 + addSum3;
      const posDen = Math.max(0.1, Math.max(0, addSumBase) + Math.max(0, addSum1) + Math.max(0, addSum2) + Math.max(0, addSum3));
      const pBase = Math.max(0, Math.round((Math.max(0, addSumBase) / posDen) * 100));
      const p1 = Math.max(0, Math.round((Math.max(0, addSum1) / posDen) * 100));
      const p2 = Math.max(0, Math.round((Math.max(0, addSum2) / posDen) * 100));
      const p3 = Math.max(0, 100 - pBase - p1 - p2);
      const addShare = st.totalR > 0 ? Math.round((addTotal / st.totalR) * 100) : 0;

      return (
        '<aside class="ev-brk-dist-card" data-role="brk-dist-card">' +
          '<div class="ev-brk-dist-head">' +
            '<span class="ev-brk-dist-title">单笔 R 分布 · 非对称右尾</span>' +
            '<span class="ev-brk-dist-pill">≥3R 占盈 ' + st.bigShare.toFixed(0) + "%</span>" +
          "</div>" +
          '<div class="ev-brk-asym-strip">' +
            '<div class="ev-brk-asym-box"><span>左尾均亏（止损墙）</span><strong class="ev-neg">' + fmtR(-st.avgLoss, 2) + (breachCnt === 0 ? ' <em style="font-style:normal;font-size:10px;color:var(--success);font-weight:600;">0穿仓</em>' : "") + "</strong></div>" +
            '<div class="ev-brk-asym-box"><span>右尾大肉（≥3R）</span><strong class="ev-pos">' + st.bigCnt + ' 笔 · ' + (live.length ? Math.round((st.bigCnt / live.length) * 100) : 0) + "%</strong></div>" +
          "</div>" +
          '<div class="ev-brk-bins">' +
            bins.map((b) => {
              const pct = b.cnt ? Math.max(6, Math.round((b.cnt / maxCnt) * 100)) : 0;
              const valHtml = b.id === "breach" && b.cnt === 0
                ? '<span style="color:var(--success);font-weight:600;">0 笔 · 守住底线</span>'
                : '<strong>' + b.cnt + ' 笔</strong> · <strong class="' + (b.sumR >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtR(b.sumR, 1) + "</strong>";
              return (
                '<div class="ev-brk-bin-row">' +
                  '<div class="ev-brk-bin-top">' +
                    '<span class="ev-brk-bin-lbl' + (b.hot ? " is-hot" : "") + '">' + b.lbl + "</span>" +
                    '<span class="ev-brk-bin-val">' + valHtml + "</span>" +
                  "</div>" +
                  '<div class="ev-brk-bin-track"><div class="ev-brk-bin-fill" style="width:' + pct + "%;background:" + b.color + ';"></div></div>' +
                "</div>"
              );
            }).join("") +
          "</div>" +
          '<div class="ev-brk-dist-foot">' +
            '<div class="ev-brk-foot-row"><span>v1.1 实盈加仓增厚</span><strong>' + fmtR(addTotal, 1) + "（占总 R " + addShare + "%）</strong></div>" +
            '<div class="ev-brk-stack-bar" title="底仓 ' + pBase + '% / 1加 ' + p1 + '% / 2加 ' + p2 + '% / 3加 ' + p3 + '%">' +
              '<span class="ev-brk-stack-seg--base" style="width:' + pBase + '%;"></span>' +
              '<span class="ev-brk-stack-seg--add1" style="width:' + p1 + '%;"></span>' +
              '<span class="ev-brk-stack-seg--add2" style="width:' + p2 + '%;"></span>' +
              '<span class="ev-brk-stack-seg--add3" style="width:' + p3 + '%;"></span>' +
            "</div>" +
            '<div class="ev-brk-foot-sub"><span>底仓 ' + fmtR(addSumBase, 1) + "</span><span>1加 " + fmtR(addSum1, 1) + " · 2加 " + fmtR(addSum2, 1) + " · 3加 " + fmtR(addSum3, 1) + "</span></div>" +
          "</div>" +
        "</aside>"
      );
    }

    function buildBreakoutDualStage(sl, gS, gE, gIsZoomed) {
      const W = 760, H = 406;
      const padL = 44, padR = 66, pw = W - padL - padR;
      const topT = 26, topB = 248, topH = topB - topT;
      const botT = 276, botB = 378, botH = botB - botT;

      const pts = sl.timeline;
      const n = pts.length;
      const isAddonRef = brkRefMode === "addon";
      const refValOf = (p) => (isAddonRef ? p.cumBase : p.cumShadow);
      const tStartMs = new Date(sl.sDate + "T00:00:00Z").getTime();
      const tEndMs = Math.max(tStartMs + 86400000, new Date(sl.eDate + "T00:00:00Z").getTime());
      const xOfDate = (dateStr) => {
        const ms = new Date(dateStr + "T00:00:00Z").getTime();
        const frac = Math.max(0, Math.min(1, (ms - tStartMs) / (tEndMs - tStartMs)));
        return padL + frac * pw;
      };

      // 顶沿 4px 宏观环境状态丝带（干净克制，不糊满背景）
      const months = sl.winMonths;
      let macroStripSvg = "";
      if (months.length) {
        const bandW = pw / months.length;
        months.forEach((m, i) => {
          const bx = padL + i * bandW;
          const fill = m.macro === "ebbing" ? "#5c7a8c" : m.macro === "freezing" ? "#c99b52" : "#e5e7eb";
          const op = m.macro === "channel" ? "0.45" : "0.72";
          macroStripSvg += '<rect x="' + bx.toFixed(1) + '" y="10" width="' + Math.max(1, bandW - 0.5).toFixed(1) + '" height="4" rx="1" fill="' + fill + '" opacity="' + op + '" />';
        });
      }

      // 上轨 Y 轴刻度（包容实盘累计 R 与对比基准线）
      let maxTop = 6, minTop = -2;
      pts.forEach((p) => {
        const rv = refValOf(p);
        if (p.cumLive > maxTop) maxTop = p.cumLive;
        if (rv > maxTop) maxTop = rv;
        if (p.cumLive < minTop) minTop = p.cumLive;
        if (rv < minTop) minTop = rv;
      });
      const yTopMax = Math.ceil((maxTop + 4) / 10) * 10;
      const yTopMin = Math.floor((minTop - 1) / 5) * 5;
      const yTopSpan = Math.max(10, yTopMax - yTopMin);
      const yTop = (v) => topB - ((v - yTopMin) / yTopSpan) * topH;

      const rawTopTicks = [yTopMin, 0, Math.round(yTopMax * 0.5), yTopMax]
        .filter((v, idx, arr) => arr.indexOf(v) === idx)
        .sort((a, b) => a - b);
      const topTicks = rawTopTicks.filter((v) => !(v < 0 && Math.abs(yTop(0) - yTop(v)) < 16));
      const topGridSvg = topTicks.map((v) => {
        const y = yTop(v);
        const isZero = v === 0;
        return (
          '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="' + (isZero ? "rgba(100,116,139,0.45)" : "#eef0f4") + '" stroke-width="' + (isZero ? "1.05" : "1") + '"' + (isZero ? "" : ' stroke-dasharray="3 3"') + " />" +
          '<text x="' + (padL - 8) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" font-size="9.6" fill="' + (isZero ? "var(--text-secondary)" : "var(--chart-axis)") + '">' + (v > 0 ? "+" + v : v) + "R</text>"
        );
      }).join("");

      // 真实阶梯路径（水平潜伏 → 平仓跃升，原汁原味还原趋势突破节奏）
      function buildStepCoords(valueFn) {
        const arr = [{ x: padL, y: yTop(0), v: 0 }];
        let prevY = yTop(0), prevV = 0;
        pts.forEach((p) => {
          const cx = xOfDate(p.date);
          const cy = yTop(valueFn(p));
          arr.push({ x: cx, y: prevY, v: prevV });
          arr.push({ x: cx, y: cy, v: valueFn(p) });
          prevY = cy;
          prevV = valueFn(p);
        });
        arr.push({ x: W - padR, y: prevY, v: prevV });
        return arr;
      }

      const liveStep = buildStepCoords((p) => p.cumLive);
      const refStep = buildStepCoords(refValOf);
      const livePoly = liveStep.map((p) => p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ");
      const refPoly = refStep.map((p) => p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ");

      // 实盈加仓增厚带（liveStep 与 baseStep 之间的暖金填充）或 影子模式下的极淡面积
      const bandPoly = isAddonRef
        ? livePoly + " " + refStep.slice().reverse().map((p) => p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ")
        : livePoly + " " + (W - padR).toFixed(1) + "," + yTop(0).toFixed(1) + " " + padL.toFixed(1) + "," + yTop(0).toFixed(1);

      const lastLive = n ? pts[n - 1].cumLive : 0;
      const lastRef = n ? refValOf(pts[n - 1]) : 0;

      // 每年年度净 R 小胶囊（自动防重叠）
      const byYr = {};
      pts.forEach((p) => {
        const yr = p.date.slice(0, 4);
        if (!byYr[yr]) byYr[yr] = { yr, sumR: 0, lastP: p };
        if (p.status === "live") byYr[yr].sumR += p.r;
        byYr[yr].lastP = p;
      });
      const yrList = Object.values(byYr);
      let yrBadgesSvg = "";
      let lastBadgeX = -999;
      if (yrList.length >= 2) {
        yrList.forEach((yObj) => {
          const cx = xOfDate(yObj.lastP.date);
          if (cx - lastBadgeX < 74 || cx > W - padR - 44 || cx < padL + 26) return;
          lastBadgeX = cx;
          const cy = Math.max(topT + 14, yTop(yObj.lastP.cumLive) - 14);
          const lbl = yObj.yr.slice(2) + "年 " + fmtR(yObj.sumR, 0);
          const bw = lbl.length * 6.2 + 12;
          yrBadgesSvg +=
            '<g><rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + (cy - 8).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="15" rx="7.5" fill="#ffffff" stroke="rgba(140,45,56,0.34)" stroke-width="0.9" />' +
            '<text x="' + cx.toFixed(1) + '" y="' + (cy + 3).toFixed(1) + '" text-anchor="middle" font-size="9.1" font-weight="600" fill="#8c2d38">' + lbl + "</text></g>";
        });
      }

      // 标出区间内最大 2 笔 ≥5R 阶梯跃升星标
      const monsterStars = sl.live
        .filter((t) => t.r >= 5.0)
        .slice()
        .sort((a, b) => b.r - a.r)
        .slice(0, 2);
      let starsSvg = "";
      monsterStars.forEach((m) => {
        const pt = pts.find((p) => p.id === m.id);
        if (!pt) return;
        const cx = xOfDate(pt.date);
        const cy = yTop(pt.cumLive);
        starsSvg +=
          '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="4.2" fill="#8c2d38" stroke="#ffffff" stroke-width="1.6" />' +
          '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="7.5" fill="rgba(140,45,56,0.14)" />';
      });

      // 右端收口数值胶囊（自动防碰撞）
      const endX = W - padR + 5;
      let yPillL = Math.max(topT + 10, Math.min(topB - 10, yTop(lastLive)));
      let yPillR = Math.max(topT + 10, Math.min(topB - 10, yTop(lastRef)));
      if (Math.abs(yPillL - yPillR) < 20) {
        if (lastLive >= lastRef) {
          yPillL = Math.max(topT + 10, yPillL - 10);
          yPillR = Math.min(topB - 10, yPillL + 20);
        } else {
          yPillR = Math.max(topT + 10, yPillR - 10);
          yPillL = Math.min(topB - 10, yPillR + 20);
        }
      }
      const endPillsSvg =
        '<g><rect x="' + endX + '" y="' + (yPillR - 8.5).toFixed(1) + '" width="58" height="17" rx="4" fill="#fbf5ea" stroke="#b07c3e" stroke-width="0.9" />' +
          '<text x="' + (endX + 29) + '" y="' + (yPillR + 3.3).toFixed(1) + '" text-anchor="middle" font-size="9.4" font-weight="600" fill="#8c5d28">' + fmtR(lastRef, 1) + "</text></g>" +
        '<g><rect x="' + endX + '" y="' + (yPillL - 8.5).toFixed(1) + '" width="58" height="17" rx="4" fill="#8c2d38" />' +
          '<text x="' + (endX + 29) + '" y="' + (yPillL + 3.3).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="#ffffff">' + fmtR(lastLive, 1) + "</text></g>";

      // 下轨：水下 R 回撤深坑（阶梯面积图 + 最深回撤标注）
      const mddAbs = Math.max(2.0, sl.liveStats.mddR);
      const ddFloor = Math.ceil(mddAbs + 1);
      const yDdZero = botT + 10;
      const yDd = (negV) => yDdZero + (Math.min(ddFloor, Math.abs(negV)) / ddFloor) * (botB - yDdZero - 10);

      const ddStep = [{ x: padL, y: yDdZero }];
      let prevDdY = yDdZero;
      let troughPt = null;
      pts.forEach((p) => {
        const cx = xOfDate(p.date);
        const cy = yDd(p.ddLive);
        ddStep.push({ x: cx, y: prevDdY });
        ddStep.push({ x: cx, y: cy });
        prevDdY = cy;
        if (!troughPt || p.ddLive < troughPt.ddLive) troughPt = p;
      });
      ddStep.push({ x: W - padR, y: prevDdY });
      const ddLinePoly = ddStep.map((p) => p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ");
      const ddAreaPoly = padL.toFixed(1) + "," + yDdZero.toFixed(1) + " " + ddLinePoly + " " + (W - padR).toFixed(1) + "," + yDdZero.toFixed(1);

      const midDd = Math.round(ddFloor / 2);
      const botGridSvg =
        '<line x1="' + padL + '" y1="' + yDdZero.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yDdZero.toFixed(1) + '" stroke="rgba(100,116,139,0.5)" stroke-width="1" />' +
        '<text x="' + (padL - 8) + '" y="' + (yDdZero + 3.5).toFixed(1) + '" text-anchor="end" font-size="9.4" font-weight="600" fill="var(--text-secondary)">0R</text>' +
        '<line x1="' + padL + '" y1="' + yDd(-midDd).toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yDd(-midDd).toFixed(1) + '" stroke="#e8ecf2" stroke-width="1" stroke-dasharray="3 3" />' +
        '<text x="' + (padL - 8) + '" y="' + (yDd(-midDd) + 3.5).toFixed(1) + '" text-anchor="end" font-size="9.2" fill="var(--chart-axis)">−' + midDd + "R</text>" +
        '<line x1="' + padL + '" y1="' + yDd(-ddFloor).toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yDd(-ddFloor).toFixed(1) + '" stroke="#e8ecf2" stroke-width="1" stroke-dasharray="3 3" />' +
        '<text x="' + (padL - 8) + '" y="' + (yDd(-ddFloor) + 3.5).toFixed(1) + '" text-anchor="end" font-size="9.2" fill="var(--mkt-down)">−' + ddFloor + "R</text>";

      let troughSvg = "";
      if (troughPt && troughPt.ddLive < -0.5) {
        const tx = xOfDate(troughPt.date);
        const ty = yDd(troughPt.ddLive);
        const anchor = tx > W - padR - 130 ? "end" : "start";
        const lx = anchor === "end" ? tx - 7 : tx + 7;
        troughSvg =
          '<circle cx="' + tx.toFixed(1) + '" cy="' + ty.toFixed(1) + '" r="3.5" fill="#3e5c6e" stroke="#ffffff" stroke-width="1.3" />' +
          '<text x="' + lx.toFixed(1) + '" y="' + Math.min(botB - 3, ty + 3).toFixed(1) + '" text-anchor="' + anchor + '" font-size="9.5" font-weight="600" fill="#3e5c6e">最深 ' + fmtR(troughPt.ddLive, 1) + " · 最长连亏 " + sl.liveStats.maxConsecLoss + " 笔</text>";
      }

      // X 轴标签
      const xAxisSvg = [];
      const xTicks = 5;
      for (let k = 0; k <= xTicks; k++) {
        const ms = tStartMs + ((tEndMs - tStartMs) * k) / xTicks;
        const dObj = new Date(ms);
        const lbl = dObj.getUTCFullYear() + "-" + String(dObj.getUTCMonth() + 1).padStart(2, "0");
        const tx = padL + (pw * k) / xTicks;
        xAxisSvg.push('<text x="' + tx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (k === 0 ? "start" : k === xTicks ? "end" : "middle") + '" font-size="10" fill="var(--chart-axis)">' + lbl + "</text>");
      }

      const selX1 = padL + (gS / OV_MAX) * pw;
      const selX2 = padL + (gE / OV_MAX) * pw;
      const selW = Math.max(16, selX2 - selX1);
      const winFill = gIsZoomed ? "rgba(140, 45, 56, 0.20)" : "rgba(148, 163, 184, 0.30)";
      const winStroke = gIsZoomed ? "#8c2d38" : "#94a3b8";

      const subSegHtml =
        '<div class="ev-seg" role="group" aria-label="子策略切换">' +
          ["all", "platform", "relay", "reversal"].map((k) =>
            '<button type="button" class="ev-seg-btn" data-brk-sub="' + k + '" aria-pressed="' + (brkSubFilter === k) + '">' + BRK_SUB_META[k].short + "</button>"
          ).join("") +
        "</div>";

      const refToggleHtml =
        '<button type="button" class="ev-chip-toggle" data-brk-ref="' + (isAddonRef ? "shadow" : "addon") + '" aria-pressed="' + (!isAddonRef) + '">' +
          (isAddonRef ? "对照：纯底仓（含加仓带）" : "对照：机器影子基准") +
        "</button>";

      const legendHtml =
        '<span class="ev-leg-item"><span class="ev-leg-line"></span>实盘阶梯 R</span>' +
        (isAddonRef
          ? '<span class="ev-leg-item"><span style="display:inline-block;width:12px;height:8px;border-radius:2px;background:rgba(176,124,62,0.22);border-bottom:1.5px dashed #9a6e32;"></span>加仓增厚带 vs 底仓</span>'
          : '<span class="ev-leg-item"><span class="ev-leg-line ev-leg-line--shadow"></span>机器影子基准</span>') +
        '<span class="ev-leg-item"><span style="display:inline-block;width:10px;height:4px;border-radius:2px;background:#5c7a8c;"></span>退潮 / <span style="display:inline-block;width:10px;height:4px;border-radius:2px;background:#c99b52;"></span>冰点</span>';

      const leftChartHtml =
        '<div class="ev-chart-shell" data-chart="brk-dual" data-brk-count="' + sl.live.length + '" data-brk-ref-mode="' + brkRefMode + '">' +
          '<div class="ev-chart-top">' +
            '<div class="ev-legend">' + legendHtml + "</div>" +
            '<div class="ev-chart-controls">' +
              refToggleHtml +
              subSegHtml +
            "</div>" +
          "</div>" +
          '<div class="ev-svg-wrap" data-role="brk-svg-wrap">' +
            '<svg class="ev-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="策略 B 阶梯 R 曲线与水下回撤深坑">' +
              "<defs>" +
                '<linearGradient id="evBrkAddonBand" x1="0" y1="0" x2="0" y2="1">' +
                  '<stop offset="0%" stop-color="#c48a3a" stop-opacity="0.26" />' +
                  '<stop offset="100%" stop-color="#c48a3a" stop-opacity="0.06" />' +
                "</linearGradient>" +
                '<linearGradient id="evBrkShadowArea" x1="0" y1="0" x2="0" y2="1">' +
                  '<stop offset="0%" stop-color="#8c2d38" stop-opacity="0.14" />' +
                  '<stop offset="100%" stop-color="#8c2d38" stop-opacity="0.01" />' +
                "</linearGradient>" +
                '<linearGradient id="evBrkDdGrad" x1="0" y1="0" x2="0" y2="1">' +
                  '<stop offset="0%" stop-color="#3e5c6e" stop-opacity="0.06" />' +
                  '<stop offset="100%" stop-color="#3e5c6e" stop-opacity="0.28" />' +
                "</linearGradient>" +
              "</defs>" +
              macroStripSvg +
              topGridSvg +
              '<polygon points="' + bandPoly + '" fill="' + (isAddonRef ? "url(#evBrkAddonBand)" : "url(#evBrkShadowArea)") + '" />' +
              '<polyline fill="none" stroke="#9a6e32" stroke-width="1.45" stroke-dasharray="4 3" points="' + refPoly + '" />' +
              '<polyline fill="none" stroke="#8c2d38" stroke-width="2.2" points="' + livePoly + '" />' +
              starsSvg +
              yrBadgesSvg +
              endPillsSvg +
              '<text x="' + padL + '" y="' + (botT - 8) + '" font-size="10.2" font-weight="600" fill="var(--text-muted)">水下 R 回撤深坑（检验连亏耐受度 · 策略 B 实盘）</text>' +
              '<rect class="ev-dd-trough" x="' + padL + '" y="' + botT + '" width="' + pw + '" height="' + botH + '" rx="4" fill="#f7f8fa" stroke="#e6e9ef" stroke-width="0.9" />' +
              botGridSvg +
              '<polygon points="' + ddAreaPoly + '" fill="url(#evBrkDdGrad)" />' +
              '<polyline fill="none" stroke="#3e5c6e" stroke-width="1.5" points="' + ddLinePoly + '" />' +
              troughSvg +
              '<line data-role="brk-xhair" x1="0" y1="' + topT + '" x2="0" y2="' + botB + '" stroke="var(--gray-400)" stroke-width="1" stroke-dasharray="3 2" visibility="hidden" />' +
              '<circle data-role="brk-dot-l" cx="0" cy="0" r="3.8" fill="#8c2d38" stroke="#fff" stroke-width="1.5" visibility="hidden" />' +
              '<circle data-role="brk-dot-s" cx="0" cy="0" r="3.2" fill="#9a6e32" stroke="#fff" stroke-width="1.3" visibility="hidden" />' +
              '<circle data-role="brk-dot-d" cx="0" cy="0" r="3.2" fill="#3e5c6e" stroke="#fff" stroke-width="1.3" visibility="hidden" />' +
              xAxisSvg.join("") +
              '<rect data-role="brk-hit" x="' + padL + '" y="' + topT + '" width="' + pw + '" height="' + (botB - topT) + '" fill="transparent" style="cursor:' + (gIsZoomed ? "grab" : "crosshair") + ';" />' +
            "</svg>" +
            '<div class="ev-tooltip" data-role="brk-tip"></div>' +
          "</div>" +
          '<div class="ev-brush-wrap" data-brk-brush>' +
            '<svg class="ev-brush-svg" viewBox="0 0 ' + W + ' 16" preserveAspectRatio="xMidYMid meet" role="region" aria-label="策略 B 时间轴拖动与缩放条">' +
              '<rect data-brush-part="track" x="' + padL + '" y="5" width="' + pw + '" height="6" rx="3" fill="#e4e4e7" style="cursor:pointer;"/>' +
              '<rect data-brush-part="move" x="' + selX1.toFixed(1) + '" y="5" width="' + selW.toFixed(1) + '" height="6" rx="3" fill="' + winFill + '" stroke="' + winStroke + '" stroke-width="1" style="cursor:grab;"/>' +
              '<rect data-brush-part="left" x="' + (selX1 - 4).toFixed(1) + '" y="2" width="8" height="12" rx="3" fill="#ffffff" stroke="' + winStroke + '" stroke-width="1.3" style="cursor:ew-resize;"/>' +
              '<rect data-brush-part="right" x="' + (selX1 + selW - 4).toFixed(1) + '" y="2" width="8" height="12" rx="3" fill="#ffffff" stroke="' + winStroke + '" stroke-width="1.3" style="cursor:ew-resize;"/>' +
            "</svg>" +
          "</div>" +
        "</div>";

      return {
        html: '<div class="ev-twin-row">' + leftChartHtml + buildBreakoutDistCard(sl) + "</div>",
        meta: { W, padL, pw, pts, xOfDate, yTop, yDd, isAddonRef, isZoomed: gIsZoomed }
      };
    }

    function renderBreakoutDiag(sl) {
      const live = sl.live;
      const skipped = sl.skipped;
      const missed = sl.missed;
      const ls = sl.liveStats;
      const sks = sl.skippedStats;

      // ① 市场环境（外部 β）：沪深 300 宏观阶段分布 + 三子策略分拆
      const mCnt = { channel: 0, freezing: 0, ebbing: 0 };
      sl.winMonths.forEach((m) => { mCnt[m.macro] = (mCnt[m.macro] || 0) + 1; });
      const totalM = Math.max(1, sl.winMonths.length);
      const chanPct = Math.round((mCnt.channel / totalM) * 100);
      const quietPct = Math.round(((mCnt.freezing + mCnt.ebbing) / totalM) * 100);

      // ② 规则本身（策略 α）：左尾止损 −1R、右尾 ex3、v1.1 MAX_ADD=3 分阶贡献
      const avgLossNeg = -ls.avgLoss;
      const lossOk = ls.avgLoss <= 1.05;
      const addSumBase = live.reduce((s, t) => s + t.baseR, 0);
      const addSum1 = live.reduce((s, t) => s + t.add1R, 0);
      const addSum2 = live.reduce((s, t) => s + t.add2R, 0);
      const addSum3 = live.reduce((s, t) => s + t.add3R, 0);
      const addTotal = addSum1 + addSum2 + addSum3;
      const addPct = ls.totalR > 0 ? Math.round((addTotal / ls.totalR) * 100) : 0;

      // ③ 执行摩擦（纯客观落地损耗）：+2% 限价踏空 + 资金不足等比降 R + 实盘滑点费用
      const scaledTrades = live.filter((t) => (t.cashScaleR || 0) < 0);
      const cashScaleTotalR = scaledTrades.reduce((s, t) => s + (t.cashScaleR || 0), 0);
      const slipTotalR = live.reduce((s, t) => s + (t.slipR || 0), 0);
      const missedTotalR = missed.reduce((s, t) => s + (t.mechR || 0), 0);
      const frictionTotalR = cashScaleTotalR + slipTotalR;

      // ④ 主观判断（人的 Alpha）：开仓把关（影子账本 + A/B/C 分级） + 持仓干预（提前减仓 & 主观弃加仓 vs 原策略持仓规则）
      const alphaExp = ls.expR - sks.expR;
      const gradeMap = { A: [], B: [], C: [] };
      live.forEach((t) => { if (gradeMap[t.grade]) gradeMap[t.grade].push(t); });
      const gA = calcBreakoutStats(gradeMap.A, "r");
      const gB = calcBreakoutStats(gradeMap.B, "r");
      const gC = calcBreakoutStats(gradeMap.C, "r");
      const gradeMonotonic = gA.expR >= gB.expR && gB.expR >= gC.expR;

      const earlyTrades = live.filter((t) => t.holdAct === "early_trim");
      const skipAddTrades = live.filter((t) => t.holdAct === "skip_add");
      const earlyDeltaR = earlyTrades.reduce((s, t) => s + (t.r - t.mechR), 0);
      const skipAddDeltaR = skipAddTrades.reduce((s, t) => s + (t.r - t.mechR), 0);
      const holdJudgeNetR = earlyDeltaR + skipAddDeltaR;

      const layers = [
        {
          id: "env",
          step: "① 市场环境",
          tag: { label: chanPct >= 50 ? "顺风通道" : "逆风蛰伏", cls: chanPct >= 50 ? "ok" : "info" },
          val: "通道 " + chanPct + "%",
          valCls: "ev-gold",
          desc: "冰点/退潮占 " + quietPct + "% · 区分大盘静默 vs 失效"
        },
        {
          id: "rule",
          step: "② 规则本身",
          tag: { label: lossOk && ls.ex3R > 0 ? "结构健康" : "规则待查", cls: lossOk && ls.ex3R > 0 ? "ok" : "warn" },
          val: "均亏 " + fmtR(avgLossNeg, 2),
          valCls: lossOk ? "ev-pos" : "ev-neg",
          desc: "ex3 " + fmtR(ls.ex3R, 2) + " · v1.1 加仓贡献 +" + addTotal.toFixed(1) + "R"
        },
        {
          id: "exec",
          step: "③ 执行摩擦",
          tag: { label: Math.abs(frictionTotalR) <= 5 ? "摩擦受控" : "资金偏紧", cls: "info" },
          val: fmtR(frictionTotalR, 2),
          valCls: "ev-neg",
          desc: "+2% 踏空 " + missed.length + " 笔 · 资金降 R " + scaledTrades.length + " 笔"
        },
        {
          id: "judge",
          step: "④ 主观判断",
          tag: { label: alphaExp >= 0 && holdJudgeNetR >= -0.5 ? "整体增厚" : "局部误杀", cls: alphaExp >= 0 && holdJudgeNetR >= -0.5 ? "ok" : "warn" },
          val: fmtR(alphaExp, 2) + "/笔",
          valCls: alphaExp >= 0 ? "ev-pos" : "ev-neg",
          desc: "开仓影子差 " + fmtR(alphaExp, 2) + " · 持仓干预 " + fmtR(holdJudgeNetR, 2)
        }
      ];

      let evHead = "";
      let evBody = "";

      if (brkDiagLayer === "env") {
        const subKeys = ["platform", "relay", "reversal"];
        const allLive = sl.allInWindow.filter((t) => t.status === "live");
        const subRows = subKeys.map((k) => {
          const sLive = allLive.filter((t) => t.sub === k);
          const sAll = sl.allInWindow.filter((t) => t.sub === k);
          const st = calcBreakoutStats(sLive, "r");
          return {
            name: BRK_SUB_META[k].label,
            gate: k === "relay" ? "仅通道期开放" : "通道 + 冰点开放",
            nLive: sLive.length,
            nSkip: sAll.filter((t) => t.status === "skipped").length,
            wr: st.wr.toFixed(1) + "%",
            expR: st.expR,
            ex3R: st.ex3R,
            totalR: st.totalR,
            mddR: st.mddR
          };
        });
        const totSt = calcBreakoutStats(allLive, "r");

        const envCards = [
          { k: "沪深 300 宏观阶段分布", ctrl: "冰点 " + mCnt.freezing + " 月 · 退潮 " + mCnt.ebbing + " 月", treat: "通道 " + mCnt.channel + " / " + totalM + " 月", delta: chanPct + "% 顺风", cls: "ev-gold" },
          { k: "退潮静默期纪律护城河", ctrl: "退潮期强行休战", treat: "0 笔误开仓", delta: "避开假突破", cls: "ev-pos" },
          { k: "三合一实盘 vs 机器影子", ctrl: "机器基准 " + fmtR(sl.shadowStats.totalR, 1), treat: "实盘 " + fmtR(ls.totalR, 1), delta: "PF " + ls.pf.toFixed(2), cls: "ev-pos" }
        ];

        evHead = "<strong>① 市场环境与三子策略分拆（天时 β · 先排除大盘逆风休战再谈策略修改）</strong><span>区间 " + sl.sDate + " ～ " + sl.eDate + "</span>";
        evBody =
          '<div class="ev-rule-cards">' +
            envCards.map((c) =>
              '<div class="ev-rule-card"><div class="ev-rule-card-top"><span>' + c.k + '</span><strong class="' + c.cls + '">' + c.delta + '</strong></div><div class="ev-rule-card-val"><span class="ev-muted">' + c.ctrl + "</span><span>→ <strong>" + c.treat + "</strong></span></div></div>"
            ).join("") +
          "</div>" +
          '<table class="ev-table ev-table--fixed">' +
            '<colgroup><col style="width:14%;"><col style="width:18%;"><col style="width:11%;"><col style="width:10%;"><col style="width:11%;"><col style="width:12%;"><col style="width:12%;"><col style="width:12%;"></colgroup>' +
            '<thead><tr><th>子策略</th><th>宏观放行规则</th><th class="ev-num">实盘 / 放弃</th><th class="ev-num">胜率</th><th class="ev-num">单笔期望</th><th class="ev-num">去前三 ex3</th><th class="ev-num">累计净 R</th><th class="ev-num">最大回撤</th></tr></thead><tbody>' +
            subRows.map((r) =>
              "<tr><td><strong>" + r.name + '</strong></td><td class="ev-muted">' + r.gate + '</td><td class="ev-num">' + r.nLive + " / " + r.nSkip + '</td><td class="ev-num">' + r.wr +
              '</td><td class="ev-num ' + (r.expR >= 0 ? "ev-pos" : "ev-neg") + '"><strong>' + fmtR(r.expR, 2) + "</strong></td>" +
              '<td class="ev-num ' + (r.ex3R >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtR(r.ex3R, 2) + "</td>" +
              '<td class="ev-num ' + (r.totalR >= 0 ? "ev-pos" : "ev-neg") + '"><strong>' + fmtR(r.totalR, 1) + "</strong></td>" +
              '<td class="ev-num ev-neg">−' + r.mddR.toFixed(1) + "R</td></tr>"
            ).join("") +
            '<tr><td><strong>三合一合计</strong></td><td class="ev-muted">v1.1 统一最多加 3 次</td><td class="ev-num"><strong>' + allLive.length + " / " + sl.allInWindow.filter((t) => t.status === "skipped").length + '</strong></td><td class="ev-num"><strong>' + totSt.wr.toFixed(1) + '%</strong></td><td class="ev-num ev-pos"><strong>' + fmtR(totSt.expR, 2) + '</strong></td><td class="ev-num ev-pos"><strong>' + fmtR(totSt.ex3R, 2) + '</strong></td><td class="ev-num ev-pos"><strong>' + fmtR(totSt.totalR, 1) + '</strong></td><td class="ev-num ev-neg"><strong>−' + totSt.mddR.toFixed(1) + "R</strong></td></tr>" +
          "</tbody></table>";
      } else if (brkDiagLayer === "rule") {
        const ruleCards = [
          {
            k: "左尾止损护栏（红线 ≥ −1.05R）",
            ctrl: "亏损 " + ls.losses + " 笔 · 0 穿仓",
            treat: "均亏 " + fmtR(avgLossNeg, 2),
            delta: lossOk ? "止损墙守住" : "止损穿仓",
            cls: lossOk ? "ev-pos" : "ev-neg"
          },
          {
            k: "右尾结构 & 剔除前三 ex3",
            ctrl: "≥3R 共 " + ls.bigCnt + " 笔（占总盈 " + ls.bigShare.toFixed(0) + "%）",
            treat: "ex3 " + fmtR(ls.ex3R, 2),
            delta: ls.ex3R > 0 ? "非偶然暴击" : "过度依赖极值",
            cls: ls.ex3R > 0 ? "ev-pos" : "ev-neg"
          },
          {
            k: "v1.1 实盈加仓上限（MAX_ADD=3）",
            ctrl: "单笔在险锁死 ≤ 1R",
            treat: "加仓增厚 +" + addTotal.toFixed(1) + "R（" + addPct + "%）",
            delta: "≤3 次合规",
            cls: "ev-gold"
          }
        ];

        const baseCnt = live.length;
        const a1Cnt = live.filter((t) => t.adds >= 1).length;
        const a2Cnt = live.filter((t) => t.adds >= 2).length;
        const a3Cnt = live.filter((t) => t.adds >= 3).length;
        const safeDen = Math.max(0.1, Math.abs(ls.totalR));
        const stepRows = [
          { step: "底仓（首次开仓）",   cnt: baseCnt, avg: baseCnt ? addSumBase / baseCnt : 0, sum: addSumBase, share: Math.round((addSumBase / safeDen) * 100) + "%", note: "控制左尾 −1R，捕捉趋势启动" },
          { step: "第 1 次实盈加仓",    cnt: a1Cnt,   avg: a1Cnt ? addSum1 / a1Cnt : 0,        sum: addSum1,    share: Math.round((addSum1 / safeDen) * 100) + "%",    note: "实盈覆盖新增止损后首次放大利润" },
          { step: "第 2 次实盈加仓",    cnt: a2Cnt,   avg: a2Cnt ? addSum2 / a2Cnt : 0,        sum: addSum2,    share: Math.round((addSum2 / safeDen) * 100) + "%",    note: "主升中段顺势加码，不放大净风险" },
          { step: "第 3 次加仓（封顶）", cnt: a3Cnt,   avg: a3Cnt ? addSum3 / a3Cnt : 0,        sum: addSum3,    share: Math.round((addSum3 / safeDen) * 100) + "%",    note: "v1.1 上限封顶，避免高位过重回撤" }
        ];

        evHead = "<strong>② 规则本身审计（武器 α · 检验左尾 −1R / 右尾 ex3 / MAX_ADD=3 分阶贡献）</strong><span>盈亏因子 PF " + ls.pf.toFixed(2) + "</span>";
        evBody =
          '<div class="ev-rule-cards">' +
            ruleCards.map((c) =>
              '<div class="ev-rule-card"><div class="ev-rule-card-top"><span>' + c.k + '</span><strong class="' + c.cls + '">' + c.delta + '</strong></div><div class="ev-rule-card-val"><span class="ev-muted">' + c.ctrl + "</span><span>→ <strong>" + c.treat + "</strong></span></div></div>"
            ).join("") +
          "</div>" +
          '<table class="ev-table ev-table--fixed">' +
            '<colgroup><col style="width:20%;"><col style="width:12%;"><col style="width:13%;"><col style="width:14%;"><col style="width:11%;"><col style="width:30%;"></colgroup>' +
            '<thead><tr><th>仓位层级</th><th class="ev-num">触发笔数</th><th class="ev-num">单次均献</th><th class="ev-num">累计贡献 R</th><th class="ev-num">占比</th><th>风控角色说明</th></tr></thead><tbody>' +
            stepRows.map((r) =>
              "<tr><td><strong>" + r.step + '</strong></td><td class="ev-num">' + r.cnt + ' 笔</td><td class="ev-num ' + (r.avg >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtR(r.avg, 2) +
              '</td><td class="ev-num ' + (r.sum >= 0 ? "ev-pos" : "ev-neg") + '"><strong>' + fmtR(r.sum, 1) + '</strong></td><td class="ev-num">' + r.share + '</td><td class="ev-muted">' + r.note + "</td></tr>"
            ).join("") +
            '<tr><td><strong>合计（实盘平仓）</strong></td><td class="ev-num"><strong>' + baseCnt + ' 笔</strong></td><td class="ev-num ev-pos"><strong>' + fmtR(ls.expR, 2) + '</strong></td><td class="ev-num ev-pos"><strong>' + fmtR(ls.totalR, 1) + '</strong></td><td class="ev-num"><strong>100%</strong></td><td class="ev-muted">与顶栏累计净 R 严格一致</td></tr>' +
          "</tbody></table>";
      } else if (brkDiagLayer === "exec") {
        const execCards = [
          {
            k: "次日 +2% 限价踏空",
            ctrl: "严格不追高开 > +2%",
            treat: "踏空 " + missed.length + " 笔（影子 " + fmtR(missedTotalR, 1) + "）",
            delta: "纪律成本",
            cls: "ev-gold"
          },
          {
            k: "资金不足等比降 R 损耗",
            ctrl: "单日多信号现金约束",
            treat: scaledTrades.length + " 笔缩放 · 少拿 " + fmtR(cashScaleTotalR, 2),
            delta: scaledTrades.length <= 4 ? "资金充裕" : "留意体量",
            cls: "ev-gold"
          },
          {
            k: "挂单滑点与费用损耗",
            ctrl: live.length + " 笔实盘交割单",
            treat: "累计 " + fmtR(slipTotalR, 2) + "（约 " + (live.length ? (slipTotalR / live.length).toFixed(2) : "0.00") + "R/笔）",
            delta: "摩擦极低",
            cls: "ev-pos"
          }
        ];

        const execLogRows = missed.map((t) => ({
          date: t.date,
          kind: "+2% 踏空",
          cls: "gold",
          name: t.name + " (" + BRK_SUB_META[t.sub].short + ")",
          ruleRes: fmtR(t.mechR, 2),
          liveRes: "未成交",
          delta: -t.mechR,
          note: t.note || "次日高开超 +2% 限价撤单"
        })).concat(scaledTrades.map((t) => ({
          date: t.date,
          kind: "资金降 R",
          cls: "flat",
          name: t.name + " (" + BRK_SUB_META[t.sub].short + ")",
          ruleRes: fmtR(t.r - t.cashScaleR, 2),
          liveRes: fmtR(t.r, 2),
          delta: t.cashScaleR,
          note: t.note || "同日多信号现金约束等比降 R"
        }))).sort((a, b) => (a.date < b.date ? 1 : -1));

        evHead = "<strong>③ 客观执行摩擦审计（落地损耗 · 仅统计 +2% 限价踏空 / 资金降 R / 滑点，不含主观干预）</strong><span>共 " + execLogRows.length + " 条记录</span>";
        evBody =
          '<div class="ev-rule-cards">' +
            execCards.map((c) =>
              '<div class="ev-rule-card"><div class="ev-rule-card-top"><span>' + c.k + '</span><strong class="' + c.cls + '">' + c.delta + '</strong></div><div class="ev-rule-card-val"><span class="ev-muted">' + c.ctrl + "</span><span>→ <strong>" + c.treat + "</strong></span></div></div>"
            ).join("") +
          "</div>" +
          (!execLogRows.length
            ? '<div class="ev-empty" style="padding:24px 0;">当前区间内无踏空或资金降 R 记录。</div>'
            : '<table class="ev-table ev-table--fixed">' +
                '<colgroup><col style="width:11%;"><col style="width:11%;"><col style="width:16%;"><col style="width:11%;"><col style="width:11%;"><col style="width:11%;"><col style="width:29%;"></colgroup>' +
                '<thead><tr><th>日期</th><th>摩擦类型</th><th>标的</th><th class="ev-num">满 R 规则</th><th class="ev-num">实盘落地</th><th class="ev-num">摩擦损耗</th><th>客观原因</th></tr></thead><tbody>' +
                execLogRows.map((r) =>
                  "<tr><td>" + r.date + '</td><td><span class="ev-regime-tag ev-regime-tag--' + r.cls + '">' + r.kind + "</span></td><td><strong>" + escapeHtml(r.name) + '</strong></td><td class="ev-num ev-muted">' + r.ruleRes +
                  '</td><td class="ev-num"><strong>' + r.liveRes + '</strong></td><td class="ev-num ev-neg"><strong>' + fmtR(r.delta, 2) + '</strong></td><td class="ev-muted">' + escapeHtml(r.note) + "</td></tr>"
                ).join("") +
              "</tbody></table>");
      } else {
        /* ④ 主观判断（人的 Alpha）：切签 1 开仓把关（影子证伪 + A/B/C 分级） | 切签 2 持仓干预（提前减仓 + 主观弃加仓 vs 原策略持仓规则） */
        const holdAll = earlyTrades.concat(skipAddTrades).sort((a, b) => (a.date < b.date ? 1 : -1));
        evHead =
          '<div style="display:flex;align-items:center;gap:8px;"><strong>④ 主观判断证伪（人的 Alpha · 对照原策略规则，量化开仓与持仓干预）</strong></div>' +
          '<div class="ev-seg" role="group" aria-label="主观判断切签">' +
            '<button type="button" class="ev-seg-btn" data-brk-judge-sub="open" aria-pressed="' + (brkJudgeSub === "open") + '">开仓把关 (' + skipped.length + ")</button>" +
            '<button type="button" class="ev-seg-btn" data-brk-judge-sub="hold" aria-pressed="' + (brkJudgeSub === "hold") + '">持仓干预 (' + holdAll.length + ")</button>" +
          "</div>";

        if (brkJudgeSub === "hold") {
          const holdCards = [
            {
              k: "异常 K 线提前减仓",
              ctrl: "触发 " + earlyTrades.length + " 笔 · 对照原策略持仓规则",
              treat: "净差 " + fmtR(earlyDeltaR, 2),
              delta: earlyDeltaR >= 0 ? "锁定利润" : "轻微早卖",
              cls: earlyDeltaR >= 0 ? "ev-pos" : "ev-neg"
            },
            {
              k: "大阳 / 大阴次日主观弃加仓",
              ctrl: "跳过 " + skipAddTrades.length + " 笔加仓 · 对照按规则加仓",
              treat: "净差 " + fmtR(skipAddDeltaR, 2),
              delta: skipAddDeltaR >= 0 ? "有效避坑" : "错失加速",
              cls: skipAddDeltaR >= 0 ? "ev-pos" : "ev-neg"
            },
            {
              k: "持仓主观干预合计净效应",
              ctrl: "提前减仓 + 主观弃加仓共 " + holdAll.length + " 笔",
              treat: "总净差 " + fmtR(holdJudgeNetR, 2),
              delta: holdJudgeNetR >= 0 ? "持仓增厚" : "偏向机械持有",
              cls: holdJudgeNetR >= 0 ? "ev-pos" : "ev-neg"
            }
          ];

          evBody =
            '<div class="ev-rule-cards">' +
              holdCards.map((c) =>
                '<div class="ev-rule-card"><div class="ev-rule-card-top"><span>' + c.k + '</span><strong class="' + c.cls + '">' + c.delta + '</strong></div><div class="ev-rule-card-val"><span class="ev-muted">' + c.ctrl + "</span><span>→ <strong>" + c.treat + "</strong></span></div></div>"
              ).join("") +
            "</div>" +
            (!holdAll.length
              ? '<div class="ev-empty" style="padding:24px 0;">当前区间内无提前减仓或主观弃加仓记录。</div>'
              : '<table class="ev-table ev-table--fixed">' +
                  '<colgroup><col style="width:11%;"><col style="width:12%;"><col style="width:15%;"><col style="width:12%;"><col style="width:11%;"><col style="width:10%;"><col style="width:29%;"></colgroup>' +
                  '<thead><tr><th>日期</th><th>干预类型</th><th>标的</th><th class="ev-num">原策略规则</th><th class="ev-num">实盘结果</th><th class="ev-num">主观净差</th><th>异常 K 线与复盘备注</th></tr></thead><tbody>' +
                  holdAll.map((t) => {
                    const isTrim = t.holdAct === "early_trim";
                    const delta = t.r - t.mechR;
                    return (
                      "<tr><td>" + t.date + '</td><td><span class="ev-regime-tag ev-regime-tag--' + (isTrim ? "up" : "gold") + '">' + (isTrim ? "提前减仓" : "主观弃加仓") + "</span></td>" +
                      "<td><strong>" + escapeHtml(t.name) + "</strong> (" + BRK_SUB_META[t.sub].short + ")</td>" +
                      '<td class="ev-num ev-muted">' + fmtR(t.mechR, 2) + "</td>" +
                      '<td class="ev-num"><strong>' + fmtR(t.r, 2) + "</strong></td>" +
                      '<td class="ev-num ' + (delta >= 0 ? "ev-pos" : "ev-neg") + '"><strong>' + fmtR(delta, 2) + "</strong></td>" +
                      '<td class="ev-muted">' + escapeHtml(t.note) + "</td></tr>"
                    );
                  }).join("") +
                "</tbody></table>");
        } else {
          const tagKeys = ["hard_mine", "messy_chart", "bg_pressure", "crowded_pick"];
          const tagRows = tagKeys.map((tk) => {
            const list = skipped.filter((t) => t.skipTag === tk);
            const st = calcBreakoutStats(list, "mechR");
            let verdict = "样本较少", cls = "flat";
            if (list.length > 0) {
              if (st.expR <= 0.1) { verdict = "有效避坑"; cls = "gold"; }
              else if (st.expR < ls.expR * 0.75) { verdict = "中性观察"; cls = "flat"; }
              else { verdict = "疑似误杀·改降R"; cls = "up"; }
            }
            return {
              label: BRK_SKIP_TAG_META[tk].label,
              desc: BRK_SKIP_TAG_META[tk].desc,
              n: list.length,
              wr: list.length ? st.wr.toFixed(1) + "%" : "—",
              expR: list.length ? fmtR(st.expR, 2) : "—",
              expNum: st.expR,
              totalR: list.length ? fmtR(st.totalR, 1) : "—",
              verdict, cls
            };
          });

          const shadowCards = [
            {
              k: "实盘 vs 主观放弃期望",
              ctrl: "放弃 " + fmtR(sks.expR, 2) + "(" + skipped.length + "笔)",
              treat: "实盘 " + fmtR(ls.expR, 2) + "(" + live.length + "笔)",
              delta: "把关差 " + fmtR(alphaExp, 2),
              cls: alphaExp >= 0 ? "ev-pos" : "ev-neg"
            },
            {
              k: "A / B / C 评级单调性",
              ctrl: "B " + fmtR(gB.expR, 2) + " · C " + fmtR(gC.expR, 2),
              treat: "A级 " + fmtR(gA.expR, 2) + "(" + gA.n + "笔)",
              delta: gradeMonotonic ? "单调有效" : "评级待校准",
              cls: gradeMonotonic ? "ev-pos" : "ev-neg"
            },
            {
              k: "开仓把关行动结论",
              ctrl: "硬雷/杂乱均负期望",
              treat: "拥挤择优易放走主线",
              delta: "优先一键降 R",
              cls: "ev-gold"
            }
          ];

          evBody =
            '<div class="ev-rule-cards">' +
              shadowCards.map((c) =>
                '<div class="ev-rule-card"><div class="ev-rule-card-top"><span>' + c.k + '</span><strong class="' + c.cls + '">' + c.delta + '</strong></div><div class="ev-rule-card-val"><span class="ev-muted">' + c.ctrl + "</span><span>→ <strong>" + c.treat + "</strong></span></div></div>"
              ).join("") +
            "</div>" +
            '<table class="ev-table ev-table--fixed">' +
              '<colgroup><col style="width:13%;"><col style="width:31%;"><col style="width:10%;"><col style="width:11%;"><col style="width:11%;"><col style="width:10%;"><col style="width:14%;"></colgroup>' +
              '<thead><tr><th>放弃标签</th><th>系统设置释义（把关标准）</th><th class="ev-num">放弃笔数</th><th class="ev-num">影子胜率</th><th class="ev-num">影子期望</th><th class="ev-num">影子总 R</th><th>证伪结论</th></tr></thead><tbody>' +
              tagRows.map((r) =>
                "<tr><td><strong>" + r.label + '</strong></td><td class="ev-muted">' + r.desc + '</td><td class="ev-num">' + r.n + '</td><td class="ev-num">' + r.wr +
                '</td><td class="ev-num ' + (r.n && r.expNum <= 0.1 ? "ev-pos" : r.n && r.expNum > 1.0 ? "ev-neg" : "") + '"><strong>' + r.expR + "</strong></td>" +
                '<td class="ev-num">' + r.totalR + '</td><td><span class="ev-regime-tag ev-regime-tag--' + r.cls + '">' + r.verdict + "</span></td></tr>"
              ).join("") +
            "</tbody></table>";
        }
      }

      return (
        '<div class="ev-diag-grid">' +
          layers.map((l) =>
            '<button type="button" class="ev-diag-card" data-brk-diag="' + l.id + '" aria-selected="' + (brkDiagLayer === l.id) + '">' +
              '<div class="ev-diag-top"><span class="ev-diag-step">' + l.step + '</span><span class="ev-diag-tag ev-diag-tag--' + l.tag.cls + '">' + l.tag.label + "</span></div>" +
              '<div class="ev-diag-val ' + l.valCls + '">' + l.val + "</div>" +
              '<div class="ev-diag-desc">' + l.desc + "</div>" +
            "</button>"
          ).join("") +
        "</div>" +
        '<div class="ev-evidence"><div class="ev-evidence-bar">' + evHead + '</div><div class="ev-evidence-body">' + evBody + "</div></div>"
      );
    }

    function renderBreakoutEval(isWarn, startDate, endDate, gS, gE, gIsZoomed) {
      const sl = getBreakoutSlice(startDate, endDate, brkSubFilter);
      const st = sl.liveStats;
      const healthy = !isWarn && st.expR > 0.2 && st.pf >= 1.4;

      const verdictHtml =
        '<div class="ev-verdict-bar ev-verdict-bar--brk"><div class="ev-verdict-left">' +
          '<span class="ev-pill-verdict ' + (healthy ? "ev-pill-verdict--ok" : "ev-pill-verdict--warn") + '">' + (healthy ? "策略有效" : "留意：期望与连亏") + "</span>" +
          '<div class="ev-hero-metrics">' +
            '<span class="ev-hm">累计净 R <strong class="' + (st.totalR >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtR(st.totalR, 1) + "</strong></span>" +
            '<span class="ev-hm ev-hm--sub">单笔期望 <strong class="' + (st.expR >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtR(st.expR, 2) + '</strong><span style="font-size:10.5px;color:var(--text-muted);">(ex3 ' + fmtR(st.ex3R, 2) + ")</span></span>" +
            '<span class="ev-hm ev-hm--sub">胜率 / 盈亏比 <strong>' + st.wr.toFixed(1) + "%/" + st.payoff.toFixed(1) + "</strong></span>" +
            '<span class="ev-hm ev-hm--sub">最大回撤 <strong class="ev-neg">−' + st.mddR.toFixed(1) + "R</strong>·连亏" + st.maxConsecLoss + "</span>" +
            '<span class="ev-hm ev-hm--sub">盈亏因子 PF <strong class="ev-gold">' + st.pf.toFixed(2) + "</strong></span>" +
          "</div>" +
        '</div><div class="ev-verdict-right">' +
          '<div class="ev-view-tabs" role="tablist">' +
            '<button type="button" class="ev-view-tab" role="tab" data-view="main" aria-selected="' + (activeView === "main") + '">R 曲线 &amp; 盈亏分布</button>' +
            '<button type="button" class="ev-view-tab" role="tab" data-view="diag" aria-selected="' + (activeView === "diag") + '">失效归因诊断</button>' +
          "</div>" +
        "</div></div>";

      if (activeView === "diag") {
        return { html: verdictHtml + '<div class="ev-stage">' + renderBreakoutDiag(sl) + "</div>", meta: null };
      }
      const chart = buildBreakoutDualStage(sl, gS, gE, gIsZoomed);
      return { html: verdictHtml + '<div class="ev-stage">' + chart.html + "</div>", meta: chart.meta };
    }

    function bindBreakoutInteractions(meta) {
      if (!meta) return;
      const shell = root.querySelector('.ev-chart-shell[data-chart="brk-dual"]');
      if (!shell) return;
      const svg = shell.querySelector(".ev-svg");
      const hit = shell.querySelector('[data-role="brk-hit"]');
      const tip = shell.querySelector('[data-role="brk-tip"]');
      const xhair = shell.querySelector('[data-role="brk-xhair"]');
      const dotL = shell.querySelector('[data-role="brk-dot-l"]');
      const dotS = shell.querySelector('[data-role="brk-dot-s"]');
      const dotD = shell.querySelector('[data-role="brk-dot-d"]');
      const { W, padL, pw, pts, xOfDate, yTop, yDd, isAddonRef, isZoomed } = meta;

      function svgXFromClient(clientX, targetSvg) {
        const s = targetSvg || svg;
        const ctm = s.getScreenCTM();
        if (ctm) { const pt = s.createSVGPoint(); pt.x = clientX; pt.y = 0; return pt.matrixTransform(ctm.inverse()).x; }
        const r = s.getBoundingClientRect();
        return ((clientX - r.left) / r.width) * W;
      }

      if (hit && svg && tip) {
        hit.addEventListener("mousemove", (e) => {
          if (!pts.length) return;
          const rect = svg.getBoundingClientRect();
          const relX = svgXFromClient(e.clientX, svg);
          let best = pts[0], bestDist = Infinity;
          for (let i = 0; i < pts.length; i++) {
            const dist = Math.abs(xOfDate(pts[i].date) - relX);
            if (dist < bestDist) { bestDist = dist; best = pts[i]; }
          }
          const cx = xOfDate(best.date);
          const refVal = isAddonRef ? best.cumBase : best.cumShadow;
          if (xhair) { xhair.setAttribute("x1", cx.toFixed(1)); xhair.setAttribute("x2", cx.toFixed(1)); xhair.setAttribute("visibility", "visible"); }
          if (dotL)  { dotL.setAttribute("cx", cx.toFixed(1)); dotL.setAttribute("cy", yTop(best.cumLive).toFixed(1)); dotL.setAttribute("visibility", "visible"); }
          if (dotS)  { dotS.setAttribute("cx", cx.toFixed(1)); dotS.setAttribute("cy", yTop(refVal).toFixed(1)); dotS.setAttribute("visibility", "visible"); }
          if (dotD)  { dotD.setAttribute("cx", cx.toFixed(1)); dotD.setAttribute("cy", yDd(best.ddLive).toFixed(1)); dotD.setAttribute("visibility", "visible"); }

          const statusTxt = best.status === "live"
            ? ("实盘 " + best.grade + " 级 · 加仓 " + best.adds + "/3")
            : best.status === "skipped"
              ? ("主观放弃 · " + (BRK_SKIP_TAG_META[best.skipTag] ? BRK_SKIP_TAG_META[best.skipTag].label : "影子"))
              : "次日高开 > +2% 踏空";
          const singleRHtml = best.status === "live"
            ? '<strong class="' + (best.r >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtR(best.r, 2) + (best.adds > 0 ? "（底 " + fmtR(best.baseR, 1) + " / 加 " + fmtR(best.r - best.baseR, 1) + "）" : "") + "</strong>"
            : '<strong class="ev-gold">影子 ' + fmtR(best.mechR, 2) + "</strong>";

          tip.innerHTML =
            '<div class="ev-tt-date">' + best.date + " · " + escapeHtml(best.name) + "（" + BRK_SUB_META[best.sub].short + "）</div>" +
            '<div class="ev-tt-row"><span>状态</span><strong>' + statusTxt + "</strong></div>" +
            '<div class="ev-tt-row"><span>宏观环境</span><span>' + (BRK_MACRO_LABEL[best.macro] || "通道") + "</span></div>" +
            '<div class="ev-tt-row"><span>单笔结果</span>' + singleRHtml + "</div>" +
            '<div class="ev-tt-row"><span>实盘累计 R</span><strong style="color:#8c2d38;">' + fmtR(best.cumLive, 1) + "</strong></div>" +
            '<div class="ev-tt-row"><span>' + (isAddonRef ? "纯底仓累计 R" : "机器影子基准") + '</span><strong class="ev-gold">' + fmtR(refVal, 1) + "</strong></div>" +
            '<div class="ev-tt-row"><span>当前水下回撤</span><strong class="ev-neg">' + fmtR(best.ddLive, 1) + "</strong></div>" +
            (best.note ? '<div class="ev-tt-row" style="margin-top:3px;padding-top:3px;border-top:1px solid var(--border);color:var(--text-muted);"><span>' + escapeHtml(best.note) + "</span></div>" : "");

          const pxX = (cx / W) * rect.width;
          tip.style.left = (pxX > rect.width * 0.56) ? Math.max(8, pxX - 252) + "px" : Math.min(rect.width - 246, pxX + 14) + "px";
          tip.style.right = "";
          tip.classList.add("is-show");
        });

        hit.addEventListener("mouseleave", () => {
          tip.classList.remove("is-show");
          if (xhair) xhair.setAttribute("visibility", "hidden");
          if (dotL) dotL.setAttribute("visibility", "hidden");
          if (dotS) dotS.setAttribute("visibility", "hidden");
          if (dotD) dotD.setAttribute("visibility", "hidden");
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
          if (!isZoomed) return;
          e.preventDefault();
          const r = svg.getBoundingClientRect();
          ovDrag = { kind: "pan", startX: e.clientX, s0: ovStart, e0: ovEnd, trackW: r.width * (pw / W) };
        });

        hit.addEventListener("dblclick", () => {
          if (ovStart !== 0 || ovEnd !== OV_MAX) { ovStart = 0; ovEnd = OV_MAX; render(); }
        });
      }

      const brushWrap = shell.querySelector("[data-brk-brush]");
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
    }

    /* 策略 C · 永续红利独立评估视图（60 个月高频时间序列 · 单画布上下共轴双轨 + 6px 极简滑轨 + 4 层对称归因） */
    let divDiagLayer = "env"; // env | buy | delist | exec

    const DIV_DELIST_RECORDS = [
      { year: "2026", ym: "2026-05", name: "北方路桥", code: "600105", cost: 7.37, proceeds: 6.72, capPnl: -0.65, divHeld: 1.42, reason: "连续 2 年常规 DPS 较峰值降幅超红线" }
    ];

    /* 历史买点质量核查明细（脱敏回测口径：同时记录近 5 年绝对分位 + 近 10 年超国债利差分位 + 买入/当前股息率对照） */
    const DIV_BUY_RECORDS = [
      { ym: "2026-09", name: "华南港口",   track: "基建交运", buyYld: 4.25, curYld: "3.92%", p5: 93,  spread: 2.57, p10: 89, tag: "击球达标" },
      { ym: "2026-07", name: "通信运营 B", track: "通信网络", buyYld: 5.16, curYld: "4.68%", p5: 99,  spread: 3.42, p10: 96, tag: "极值击球" },
      { ym: "2026-06", name: "通信运营 A", track: "通信网络", buyYld: 5.13, curYld: "4.72%", p5: 100, spread: 3.40, p10: 95, tag: "极值击球" },
      { ym: "2026-05", name: "通信运营 A", track: "通信网络", buyYld: 4.86, curYld: "4.72%", p5: 95,  spread: 3.09, p10: 90, tag: "除名回流换仓" },
      { ym: "2025-09", name: "大型银行 A", track: "国有金融", buyYld: 5.57, curYld: "4.88%", p5: 28,  spread: 3.70, p10: 86, tag: "高息直通" },
      { ym: "2025-02", name: "北方路桥",   track: "基建交运", buyYld: 4.82, curYld: "已除名", p5: 25,  spread: 3.05, p10: 74, tag: "高息直通" },
      { ym: "2024-07", name: "东南高速",   track: "基建交运", buyYld: 5.25, curYld: "4.54%", p5: 43,  spread: 3.00, p10: 81, tag: "高息直通" },
      { ym: "2024-01", name: "大型银行 A", track: "国有金融", buyYld: 6.45, curYld: "4.88%", p5: 40,  spread: 3.89, p10: 92, tag: "高息直通" },
      { ym: "2023-01", name: "东南高速",   track: "基建交运", buyYld: 7.35, curYld: "4.54%", p5: 85,  spread: 4.52, p10: 97, tag: "双极值低买" },
      { ym: "2022-07", name: "大型银行 B", track: "国有金融", buyYld: 7.39, curYld: "4.76%", p5: 100, spread: 4.60, p10: 99, tag: "双极值低买" }
    ];

    function getDividendMonthlySlice(startDate, endDate) {
      const sYm = String(startDate || "2022-01-04").slice(0, 7);
      const eYm = String(endDate || "2026-12-01").slice(0, 7);
      const rows = OV_DIV_MONTHLY.filter((d) => d.ym >= sYm && d.ym <= eYm);
      return rows.length ? rows : OV_DIV_MONTHLY.slice(-12);
    }

    function summarizeDividendMonths(months) {
      let runAct = 0, runDelist = 0;
      const enriched = months.map((d) => {
        runAct = Number((runAct + d.actual).toFixed(3));
        runDelist = Number((runDelist + (d.delistPnl || 0)).toFixed(3));
        return Object.assign({}, d, {
          cumActual: runAct,
          cumNet: Number((runAct + runDelist).toFixed(3)),
          cumDelist: runDelist
        });
      });
      const first = enriched[0];
      const latest = enriched[enriched.length - 1];
      const totalActual = runAct;
      const totalDelist = runDelist;
      const delistCount = enriched.reduce((s, d) => s + (d.delistCount || 0), 0);
      const offsetPct = totalActual > 0 && totalDelist < 0
        ? (Math.abs(totalDelist) / totalActual) * 100
        : 0;
      const yrObj = OV_DIVIDENDS.find((y) => y.year === latest.year) || OV_DIVIDENDS[OV_DIVIDENDS.length - 1];
      return {
        rows: enriched,
        first,
        latest,
        totalActual,
        totalDelist,
        delistCount,
        offsetPct,
        latestExpectedAnnual: yrObj.expected
      };
    }

    function buildDividendDualStage(sum, gS, gE, gIsZoomed) {
      const rows = sum.rows;
      const W = 1040, H = 388;
      const padL = 44, padR = 66, pw = W - padL - padR;
      const topT = 14, topB = 212, topH = topB - topT;
      const botT = 244, botB = 366, botH = botB - botT;

      const n = rows.length;
      const slotW = pw / Math.max(1, n);
      const xOf = (i) => padL + slotW * (i + 0.5);
      const barW = Math.max(4, Math.min(22, Math.floor(slotW * 0.56)));
      const latest = sum.latest;
      const endX = xOf(n - 1);
      const pillX = W - padR + 8;

      /* ===== 上轨：60 个月「预期年分红」阶梯面积曲线 + 目标线 + 3 类因果事件 + 线上 YoC 胶囊 ===== */
      const maxExpRaw = Math.max(DIV_ANNUAL_GOAL, Math.max.apply(null, rows.map((r) => r.expectedAnnual)));
      const maxExp = Math.ceil((maxExpRaw + 0.4) * 2) / 2;
      const yExp = (v) => topT + ((maxExp - v) / maxExp) * topH;

      const topTicks = [];
      const expStep = maxExp > 5 ? 1.5 : 1;
      for (let t = 0; t <= maxExp + 0.001; t += expStep) topTicks.push(Number(t.toFixed(1)));
      const topGridSvg = topTicks.map((t) =>
        '<line x1="' + padL + '" y1="' + yExp(t).toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yExp(t).toFixed(1) + '" stroke="' + (t === 0 ? "rgba(148,163,184,0.40)" : "#eff1f5") + '" stroke-width="1"' + (t === 0 ? "" : ' stroke-dasharray="3 3"') + " />" +
        '<text x="' + (padL - 8) + '" y="' + (yExp(t) + 3.5).toFixed(1) + '" text-anchor="end" font-size="10" fill="var(--chart-axis)">' + (Number.isInteger(t) ? t : t.toFixed(1)) + "万</text>"
      ).join("");

      /* 年度目标参考线（¥6.00万） */
      const yGoal = yExp(DIV_ANNUAL_GOAL);
      const goalPct = Math.round((latest.expectedAnnual / DIV_ANNUAL_GOAL) * 100);
      const goalLineSvg =
        '<line x1="' + padL + '" y1="' + yGoal.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yGoal.toFixed(1) + '" stroke="rgba(154,110,50,0.48)" stroke-width="1.1" stroke-dasharray="4 3" />' +
        '<text x="' + (padL + 6) + '" y="' + (yGoal - 5).toFixed(1) + '" font-size="9.6" font-weight="600" fill="#9a6e32">目标 ¥' + DIV_ANNUAL_GOAL.toFixed(2) + "万 · " + goalPct + "%</text>";

      const ptsExp = rows.map((r, i) => xOf(i).toFixed(1) + "," + yExp(r.expectedAnnual).toFixed(1));
      const areaExp = xOf(0).toFixed(1) + "," + yExp(0).toFixed(1) + " " + ptsExp.join(" ") + " " + endX.toFixed(1) + "," + yExp(0).toFixed(1);

      /* 按分红金额随时间递增加深色度（严格横向渐变：垂直方向颜色均匀，绝非“离实线越近越深”） */
      const minE = Math.min.apply(null, rows.map((r) => r.expectedAnnual));
      const maxE = Math.max.apply(null, rows.map((r) => r.expectedAnnual));
      const eSpan = Math.max(0.5, maxE - minE);
      const areaStopsSvg = rows.map((r, i) => {
        const off = n <= 1 ? "0%" : ((i / (n - 1)) * 100).toFixed(2) + "%";
        const lv = Math.max(0, Math.min(1, (r.expectedAnnual - minE) / eSpan));
        const op = (0.045 + lv * 0.235).toFixed(3);
        return '<stop offset="' + off + '" stop-color="#8c2d38" stop-opacity="' + op + '" />';
      }).join("");
      const strokeStopsSvg = rows.map((r, i) => {
        const off = n <= 1 ? "0%" : ((i / (n - 1)) * 100).toFixed(2) + "%";
        const lv = Math.max(0, Math.min(1, (r.expectedAnnual - minE) / eSpan));
        const rCh = Math.round(186 - lv * 72);
        const gCh = Math.round(108 - lv * 74);
        const bCh = Math.round(116 - lv * 72);
        return '<stop offset="' + off + '" stop-color="rgb(' + rCh + "," + gCh + "," + bCh + ')" />';
      }).join("");

      /* 3 类因果事件加强标识（带外圈光晕 + 除名竖向因果虚线贯通下轨） */
      let eventsSvg = "";
      let delistDropSvg = "";
      rows.forEach((r, i) => {
        if (!r.event) return;
        const cx = xOf(i);
        const cy = yExp(r.expectedAnnual);
        if (r.event.kind === "buy") {
          eventsSvg +=
            '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="7.2" fill="rgba(140,45,56,0.16)" style="pointer-events:none;" />' +
            '<circle data-div-ev="buy" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="4.3" fill="#8c2d38" stroke="#ffffff" stroke-width="1.6" style="pointer-events:none;" />';
        } else if (r.event.kind === "raise") {
          const p1 = cx.toFixed(1) + "," + (cy - 6.0).toFixed(1);
          const p2 = (cx - 5.2).toFixed(1) + "," + (cy + 3.8).toFixed(1);
          const p3 = (cx + 5.2).toFixed(1) + "," + (cy + 3.8).toFixed(1);
          eventsSvg +=
            '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="7.8" fill="rgba(154,110,50,0.18)" style="pointer-events:none;" />' +
            '<polygon data-div-ev="raise" points="' + p1 + " " + p2 + " " + p3 + '" fill="#9a6e32" stroke="#ffffff" stroke-width="1.3" stroke-linejoin="round" style="pointer-events:none;" />';
        } else if (r.event.kind === "delist") {
          const p1 = (cx - 5.6).toFixed(1) + "," + (cy - 3.8).toFixed(1);
          const p2 = (cx + 5.6).toFixed(1) + "," + (cy - 3.8).toFixed(1);
          const p3 = cx.toFixed(1) + "," + (cy + 6.2).toFixed(1);
          delistDropSvg += '<line x1="' + cx.toFixed(1) + '" y1="' + (cy + 6).toFixed(1) + '" x2="' + cx.toFixed(1) + '" y2="' + botB + '" stroke="rgba(62,92,110,0.34)" stroke-width="1.1" stroke-dasharray="3 2.5" style="pointer-events:none;" />';
          eventsSvg +=
            '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="8.8" fill="rgba(62,92,110,0.20)" style="pointer-events:none;" />' +
            '<polygon data-div-ev="delist" points="' + p1 + " " + p2 + " " + p3 + '" fill="#3e5c6e" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round" style="pointer-events:none;" />' +
            '<rect x="' + (cx - 24).toFixed(1) + '" y="' + Math.max(topT + 2, cy - 26).toFixed(1) + '" width="48" height="15" rx="4" fill="#eef3f6" stroke="rgba(62,92,110,0.38)" stroke-width="0.9" />' +
            '<text x="' + cx.toFixed(1) + '" y="' + (Math.max(topT + 2, cy - 26) + 10.5).toFixed(1) + '" text-anchor="middle" font-size="8.8" font-weight="600" fill="#3e5c6e">除名换仓</text>';
        }
      });

      /* 每年年末节点上方极简 YoC 微胶囊（直标当时整体实际股息率） */
      let yocBadgesSvg = "";
      let lastBadgeX = -999;
      rows.forEach((r, i) => {
        if (r.month !== 12 || i === n - 1) return;
        const cx = xOf(i);
        if (cx - lastBadgeX < 84 || endX - cx < 58) return;
        lastBadgeX = cx;
        const cy = yExp(r.expectedAnnual);
        const by = Math.max(topT + 14, cy - 17);
        yocBadgesSvg +=
          '<rect x="' + (cx - 19).toFixed(1) + '" y="' + (by - 7).toFixed(1) + '" width="38" height="14" rx="7" fill="#fffaf7" stroke="rgba(140,45,56,0.22)" stroke-width="0.9" />' +
          '<text x="' + cx.toFixed(1) + '" y="' + (by + 3.1).toFixed(1) + '" text-anchor="middle" font-size="8.8" font-weight="600" fill="#8c2d38">' + r.yocPct.toFixed(1) + "%</text>";
      });

      /* 右侧末端数值胶囊（对齐策略 A 右轴胶囊风格） */
      const endExpY = yExp(latest.expectedAnnual);
      const topPillsSvg =
        '<circle cx="' + endX.toFixed(1) + '" cy="' + endExpY.toFixed(1) + '" r="3.4" fill="#8c2d38" stroke="#fff" stroke-width="1.4" />' +
        '<rect x="' + pillX.toFixed(1) + '" y="' + (endExpY - 8.5).toFixed(1) + '" width="54" height="16" rx="4" fill="#8c2d38" />' +
        '<text x="' + (pillX + 27).toFixed(1) + '" y="' + (endExpY + 2.8).toFixed(1) + '" text-anchor="middle" font-size="9.4" font-weight="600" fill="#ffffff">¥' + latest.expectedAnnual.toFixed(2) + "万</text>" +
        '<rect x="' + pillX.toFixed(1) + '" y="' + (endExpY + 11).toFixed(1) + '" width="54" height="15" rx="4" fill="var(--surface-muted)" stroke="var(--border)" />' +
        '<text x="' + (pillX + 27).toFixed(1) + '" y="' + (endExpY + 21.5).toFixed(1) + '" text-anchor="middle" font-size="9.0" font-weight="600" fill="#8c2d38">' + latest.yocPct.toFixed(1) + "% 息</text>";

      const legendHtml =
        '<span class="ev-leg-item"><span class="ev-leg-line" style="background:#8c2d38;"></span>预期年分红</span>' +
        '<span class="ev-leg-item"><i class="ev-ml-buy"></i>买入</span>' +
        '<span class="ev-leg-item"><i class="ev-ml-raise"></i>提息</span>' +
        '<span class="ev-leg-item"><i class="ev-ml-sell"></i>除名</span>' +
        '<span class="ev-leg-item"><i class="ev-leg-sq" style="background:#9a6e32;"></i>月实收</span>' +
        '<span class="ev-leg-item"><i class="ev-leg-sq" style="background:#3e5c6e;"></i>除名损益</span>';

      /* ===== 下轨：独立冷灰底板 · 月度实收脉冲（向上）vs 除名损益（向下） ===== */
      const maxBarVal = Math.max(0.5, Math.max.apply(null, rows.map((d) => d.actual + (d.pending || 0))));
      const maxDiv = Math.max(0.6, Math.ceil(maxBarVal * 5) / 5);
      const maxNegAbs = Math.max(0.14, Math.max.apply(null, rows.map((d) => Math.abs(Math.min(0, d.delistPnl || 0)))));
      const negFloor = Math.max(0.2, Math.ceil(maxNegAbs * 5) / 5);

      const posZoneH = Math.round(botH * 0.72);
      const negZoneH = botH - posZoneH;
      const yZero = botT + posZoneH;
      const yPos = (v) => yZero - (v / maxDiv) * (posZoneH - 10);
      const yNeg = (v) => yZero + (Math.abs(v) / negFloor) * (negZoneH - 10);

      const botGridSvg =
        '<line x1="' + padL + '" y1="' + yPos(maxDiv).toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yPos(maxDiv).toFixed(1) + '" stroke="#e9ecf1" stroke-width="1" stroke-dasharray="3 3" />' +
        '<text x="' + (padL - 8) + '" y="' + (yPos(maxDiv) + 3.5).toFixed(1) + '" text-anchor="end" font-size="9.6" fill="var(--chart-axis)">' + maxDiv.toFixed(1) + "万</text>" +
        '<line x1="' + padL + '" y1="' + yPos(maxDiv / 2).toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yPos(maxDiv / 2).toFixed(1) + '" stroke="#e9ecf1" stroke-width="1" stroke-dasharray="3 3" />' +
        '<text x="' + (padL - 8) + '" y="' + (yPos(maxDiv / 2) + 3.5).toFixed(1) + '" text-anchor="end" font-size="9.6" fill="var(--chart-axis)">' + (maxDiv / 2).toFixed(1) + "万</text>" +
        '<line x1="' + padL + '" y1="' + yZero.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yZero.toFixed(1) + '" stroke="rgba(100,116,139,0.48)" stroke-width="1.05" />' +
        '<text x="' + (padL - 8) + '" y="' + (yZero + 3.5).toFixed(1) + '" text-anchor="end" font-size="9.6" font-weight="600" fill="var(--text-secondary)">0万</text>' +
        '<text x="' + (padL - 8) + '" y="' + (yNeg(-negFloor) + 3.5).toFixed(1) + '" text-anchor="end" font-size="9.2" fill="var(--mkt-down)">−' + negFloor.toFixed(1) + "万</text>";

      let barsSvg = "";
      rows.forEach((d, i) => {
        const cx = xOf(i);
        const bx = (cx - barW / 2).toFixed(1);
        if (d.actual > 0.005) {
          const yAct = yPos(d.actual);
          const hAct = Math.max(2, yZero - yAct);
          barsSvg += '<rect x="' + bx + '" y="' + yAct.toFixed(1) + '" width="' + barW + '" height="' + hAct.toFixed(1) + '" rx="1.8" fill="url(#evDivBarGrad)" />';
        }
        if ((d.pending || 0) > 0.005) {
          const yBase = d.actual > 0.005 ? yPos(d.actual) : yZero;
          const yPend = yPos(d.actual + d.pending);
          const hPend = Math.max(3, yBase - yPend);
          barsSvg += '<rect x="' + bx + '" y="' + yPend.toFixed(1) + '" width="' + barW + '" height="' + hPend.toFixed(1) + '" rx="1.8" fill="rgba(154,110,50,0.16)" stroke="#9a6e32" stroke-width="1" stroke-dasharray="2.5 2" />';
        }
        if ((d.delistPnl || 0) < 0) {
          const yEnd = yNeg(d.delistPnl);
          const hNeg = Math.max(6, yEnd - yZero);
          const nBarW = Math.max(barW, 7);
          const nbx = (cx - nBarW / 2).toFixed(1);
          const lblAnchor = cx > W - padR - 86 ? "end" : "start";
          const lblX = lblAnchor === "end" ? (cx - nBarW / 2 - 4) : (cx + nBarW / 2 + 4);
          barsSvg +=
            '<rect x="' + nbx + '" y="' + yZero.toFixed(1) + '" width="' + nBarW + '" height="' + hNeg.toFixed(1) + '" rx="1.6" fill="#3e5c6e" />' +
            '<text x="' + lblX.toFixed(1) + '" y="' + Math.min(botB - 3, yZero + hNeg + 2).toFixed(1) + '" text-anchor="' + lblAnchor + '" font-size="9.2" font-weight="600" fill="#3e5c6e">−' + Math.abs(d.delistPnl).toFixed(2) + "万</text>";
        }
      });

      const xCount = Math.min(6, Math.max(1, n - 1));
      const xLabels = [];
      for (let k = 0; k <= xCount; k++) {
        const idx = n === 1 ? 0 : Math.round((k / xCount) * (n - 1));
        if (!xLabels.some((x) => x.idx === idx)) xLabels.push({ idx, lbl: rows[idx].ym });
      }
      const xAxisSvg = xLabels.map((xl, idx) =>
        '<text x="' + xOf(xl.idx).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (idx === 0 ? "start" : idx === xLabels.length - 1 ? "end" : "middle") + '" font-size="10" fill="var(--chart-axis)">' + xl.lbl + "</text>"
      ).join("");

      const selX1 = padL + (gS / OV_MAX) * pw;
      const selX2 = padL + (gE / OV_MAX) * pw;
      const selW = Math.max(16, selX2 - selX1);
      const winFill = gIsZoomed ? "rgba(140, 45, 56, 0.20)" : "rgba(148, 163, 184, 0.30)";
      const winStroke = gIsZoomed ? "#8c2d38" : "#94a3b8";

      return {
        html:
          '<div class="ev-chart-shell" data-chart="div-dual" data-div-months="' + n + '">' +
            '<div class="ev-chart-top">' +
              '<div class="ev-legend">' + legendHtml + "</div>" +
              '<span class="ev-div-span">' + n + " 个月 · 胶囊为整体股息率</span>" +
            "</div>" +
            '<div class="ev-svg-wrap" data-role="div-svg-wrap">' +
              '<svg class="ev-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="永续红利预期年分红与月度实收除名损益">' +
                "<defs>" +
                  '<linearGradient id="evDivProgArea" gradientUnits="userSpaceOnUse" x1="' + padL + '" y1="0" x2="' + (W - padR) + '" y2="0">' +
                    areaStopsSvg +
                  "</linearGradient>" +
                  '<linearGradient id="evDivProgStroke" gradientUnits="userSpaceOnUse" x1="' + padL + '" y1="0" x2="' + (W - padR) + '" y2="0">' +
                    strokeStopsSvg +
                  "</linearGradient>" +
                  '<linearGradient id="evDivBarGrad" x1="0" y1="0" x2="0" y2="1">' +
                    '<stop offset="0%" stop-color="#b07c3e" stop-opacity="0.90" />' +
                    '<stop offset="100%" stop-color="#8c5d28" stop-opacity="0.98" />' +
                  "</linearGradient>" +
                "</defs>" +
                topGridSvg +
                goalLineSvg +
                delistDropSvg +
                '<polygon points="' + areaExp + '" fill="url(#evDivProgArea)" />' +
                (n >= 2 ? '<polyline fill="none" stroke="url(#evDivProgStroke)" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round" points="' + ptsExp.join(" ") + '" />' : "") +
                eventsSvg +
                yocBadgesSvg +
                topPillsSvg +
                '<text x="' + padL + '" y="' + (botT - 8) + '" font-size="10.2" font-weight="600" fill="var(--text-muted)">月度实收 &amp; 除名损益</text>' +
                '<rect class="ev-dd-trough" x="' + padL + '" y="' + botT + '" width="' + pw + '" height="' + botH + '" rx="4" fill="#f7f8fa" stroke="#e6e9ef" stroke-width="0.9" />' +
                botGridSvg +
                barsSvg +
                '<line data-role="div-xhair" x1="0" y1="' + topT + '" x2="0" y2="' + botB + '" stroke="var(--gray-400)" stroke-width="1" stroke-dasharray="3 2" visibility="hidden" />' +
                '<circle data-role="div-dot-a" cx="0" cy="0" r="3.8" fill="#8c2d38" stroke="#fff" stroke-width="1.5" visibility="hidden" />' +
                xAxisSvg +
                '<rect class="ev-div-hit" data-role="div-hit" x="' + padL + '" y="' + topT + '" width="' + pw + '" height="' + (botB - topT) + '" fill="transparent" style="cursor:' + (gIsZoomed ? "grab" : "crosshair") + ';" />' +
              "</svg>" +
              '<div class="ev-tooltip" data-role="div-tip"></div>' +
            "</div>" +
            '<div class="ev-brush-wrap" data-div-brush>' +
              '<svg class="ev-brush-svg" viewBox="0 0 ' + W + ' 16" preserveAspectRatio="xMidYMid meet" role="region" aria-label="策略 C 时间轴拖动与缩放条">' +
                '<rect data-brush-part="track" x="' + padL + '" y="5" width="' + pw + '" height="6" rx="3" fill="#e4e4e7" style="cursor:pointer;"/>' +
                '<rect data-brush-part="move" x="' + selX1.toFixed(1) + '" y="5" width="' + selW.toFixed(1) + '" height="6" rx="3" fill="' + winFill + '" stroke="' + winStroke + '" stroke-width="1" style="cursor:grab;"/>' +
                '<rect data-brush-part="left" x="' + (selX1 - 4).toFixed(1) + '" y="2" width="8" height="12" rx="3" fill="#ffffff" stroke="' + winStroke + '" stroke-width="1.3" style="cursor:ew-resize;"/>' +
                '<rect data-brush-part="right" x="' + (selX1 + selW - 4).toFixed(1) + '" y="2" width="8" height="12" rx="3" fill="#ffffff" stroke="' + winStroke + '" stroke-width="1.3" style="cursor:ew-resize;"/>' +
              "</svg>" +
            "</div>" +
          "</div>",
        meta: { W, padL, padR, pw, n, rows, xOf, yExp, isZoomed: gIsZoomed }
      };
    }

    function renderDividendDiag(sum) {
      const rows = sum.rows;
      const first = sum.first;
      const latest = sum.latest;
      const ymSet = {};
      rows.forEach((d) => { ymSet[d.ym] = true; });

      const visBuys = DIV_BUY_RECORDS.filter((r) => ymSet[r.ym]);
      const buySample = visBuys.length ? visBuys : DIV_BUY_RECORDS;
      const avgBuyYld = buySample.reduce((s, r) => s + r.buyYld, 0) / buySample.length;
      const avgSpread = buySample.reduce((s, r) => s + r.spread, 0) / buySample.length;
      const avgP5 = Math.round(buySample.reduce((s, r) => s + r.p5, 0) / buySample.length);
      const avgP10 = Math.round(buySample.reduce((s, r) => s + r.p10, 0) / buySample.length);

      const dRows = DIV_DELIST_RECORDS.filter((r) => ymSet[r.ym]);
      const delistVal = sum.totalDelist < 0 ? ("−¥" + Math.abs(sum.totalDelist).toFixed(2) + "万") : "¥0.00万";
      const delistTotalNet = dRows.reduce((s, r) => s + r.capPnl + r.divHeld, 0);

      let maxPoolPct = 0, maxPoolYm = latest.ym;
      rows.forEach((r) => {
        const pct = (r.poolCash / Math.max(1, r.cost)) * 100;
        if (pct > maxPoolPct) { maxPoolPct = pct; maxPoolYm = r.ym; }
      });
      const buyMonthCnt = rows.filter((r) => r.event && r.event.kind === "buy").length;
      const winPct = Math.round((buyMonthCnt / Math.max(1, rows.length)) * 100);
      const curSpread = latest.yocPct - latest.rf10y;
      const rfDiffBp = Math.round((latest.rf10y - first.rf10y) * 100);

      const layers = [
        {
          id: "env",
          step: "① 利率与买点环境",
          tag: maxPoolPct >= 30 ? { label: "阶段偏贵", cls: "info" } : { label: "环境友好", cls: "ok" },
          val: "+" + curSpread.toFixed(2) + "%",
          valCls: "ev-pos",
          desc: "10Y 国债 " + first.rf10y.toFixed(2) + "% → " + latest.rf10y.toFixed(2) + "% · 待投峰值 " + Math.round(maxPoolPct) + "%"
        },
        {
          id: "buy",
          step: "② 买点质量与股息成长",
          tag: { label: "低价高息", cls: "ok" },
          val: avgBuyYld.toFixed(2) + "% 均买",
          valCls: "ev-gold",
          desc: "5 年分位 " + avgP5 + "% · 10 年利差 " + avgP10 + "%"
        },
        {
          id: "delist",
          step: "③ 除名排雷与本金损耗",
          tag: dRows.length === 0 ? { label: "0 笔除名", cls: "ok" } : (sum.offsetPct <= 10 ? { label: "损耗极低", cls: "ok" } : { label: "损耗偏高", cls: "warn" }),
          val: delistVal,
          valCls: sum.totalDelist < 0 ? "ev-neg" : "ev-gold",
          desc: dRows.length === 0
            ? "区间内 0 笔除名 · 0.0% 抵消收息"
            : ("仅抵消实收 " + sum.offsetPct.toFixed(1) + "% · 单笔本息净益 " + (delistTotalNet >= 0 ? "+" : "−") + "¥" + Math.abs(delistTotalNet).toFixed(2) + "万")
        },
        {
          id: "exec",
          step: "④ 执行纪律与主观改选",
          tag: { label: "严守纪律", cls: "ok" },
          val: "+0.35% YoC",
          valCls: "ev-pos",
          desc: "0 笔追高/违纪卖 · 满 1 年免税 72%"
        }
      ];

      let evHead = "", evBody = "";
      if (divDiagLayer === "env") {
        const envCards = [
          {
            k: "10Y 国债无风险锚",
            ctrl: "期初 " + first.rf10y.toFixed(2) + "%",
            treat: "期末 " + latest.rf10y.toFixed(2) + "%",
            delta: (rfDiffBp >= 0 ? "+" : "−") + Math.abs(rfDiffBp) + "bp",
            cls: rfDiffBp <= 0 ? "ev-gold" : "ev-neg"
          },
          {
            k: "达买点成交节奏",
            ctrl: "区间 " + rows.length + " 个月",
            treat: buyMonthCnt + " 个击球月（" + winPct + "%）",
            delta: winPct >= 15 ? "窗口充裕" : "偏贵等待",
            cls: winPct >= 15 ? "ev-pos" : "ev-gold"
          },
          {
            k: "待投池峰值占比",
            ctrl: "峰值月 " + maxPoolYm,
            treat: "最高闲置 " + maxPoolPct.toFixed(1) + "%",
            delta: maxPoolPct >= 30 ? "估值偏贵蓄水" : "资金高效",
            cls: "ev-gold"
          }
        ];
        const envRows = [
          { track: "通信网络", avgYld: "4.85%", thresh: "3.80%", p5: "93%", p10: "91%", buys: "3 笔", state: "击球区", cls: "up" },
          { track: "基建交运", avgYld: "5.12%", thresh: "3.80%", p5: "68%", p10: "84%", buys: "4 笔", state: "达标可买", cls: "gold" },
          { track: "国有金融", avgYld: "4.96%", thresh: "4.20%", p5: "42%", p10: "78%", buys: "3 笔", state: "绝对低分位·利差厚", cls: "gold" },
          { track: "公共能源", avgYld: "3.64%", thresh: "3.80%", p5: "28%", p10: "61%", buys: "0 笔", state: "偏贵等待", cls: "flat" }
        ];
        evHead = "<strong>① 利率与全池买点环境（区分外部偏贵等待 vs 规则失效）</strong><span>10Y 国债 " + latest.rf10y.toFixed(2) + "%</span>";
        evBody =
          '<div class="ev-rule-cards">' +
            envCards.map((c) =>
              '<div class="ev-rule-card"><div class="ev-rule-card-top"><span>' + c.k + '</span><strong class="' + c.cls + '">' + c.delta + '</strong></div><div class="ev-rule-card-val"><span class="ev-muted">' + c.ctrl + "</span><span>→ <strong>" + c.treat + "</strong></span></div></div>"
            ).join("") +
          "</div>" +
          '<table class="ev-table ev-table--fixed">' +
            '<colgroup><col style="width:14%;"><col style="width:12%;"><col style="width:12%;"><col style="width:12%;"><col style="width:14%;"><col style="width:12%;"><col style="width:24%;"></colgroup>' +
            '<thead><tr><th>特许赛道</th><th class="ev-num">当前均息</th><th class="ev-num">买点门槛</th><th class="ev-num">5 年分位</th><th class="ev-num">10 年利差分位</th><th class="ev-num">区间买点</th><th>估值状态</th></tr></thead><tbody>' +
            envRows.map((r) =>
              "<tr><td><strong>" + r.track + '</strong></td><td class="ev-num"><strong class="ev-gold">' + r.avgYld + '</strong></td><td class="ev-num">' + r.thresh + '</td><td class="ev-num">' + r.p5 + '</td><td class="ev-num ev-pos"><strong>' + r.p10 + '</strong></td><td class="ev-num">' + r.buys + '</td><td><span class="ev-regime-tag ev-regime-tag--' + r.cls + '">' + r.state + "</span></td></tr>"
            ).join("") +
          "</tbody></table>";
      } else if (divDiagLayer === "buy") {
        const buyCards = [
          {
            k: "区间均买股息率",
            ctrl: "均超国债 +" + avgSpread.toFixed(2) + "%",
            treat: "均买 " + avgBuyYld.toFixed(2) + "%",
            delta: visBuys.length + " 笔成交",
            cls: "ev-gold"
          },
          {
            k: "双周期估值分位",
            ctrl: "近 5 年绝对 " + avgP5 + "%",
            treat: "10 年利差 " + avgP10 + "%",
            delta: avgP10 >= 75 ? "跨周期低买" : "中性区间",
            cls: avgP10 >= 75 ? "ev-pos" : "ev-gold"
          },
          {
            k: "赛道上限与 DPS 成长",
            ctrl: "单赛道上限 ≤ 35%",
            treat: "最高 34.6% · DPS +4.4%/年",
            delta: "4 赛道合规",
            cls: "ev-pos"
          }
        ];

        evHead =
          '<div style="display:flex;align-items:center;gap:8px;"><strong>② 买点质量与股息成长（5 年分位 + 10 年超国债利差分位）</strong></div>' +
          '<div class="ev-seg" role="group" aria-label="买点与赛道视图">' +
            '<button type="button" class="ev-seg-btn" data-div-buy-sub="buys" aria-pressed="' + (divBuySub === "buys") + '">历史买点 (' + visBuys.length + ")</button>" +
            '<button type="button" class="ev-seg-btn" data-div-buy-sub="tracks" aria-pressed="' + (divBuySub === "tracks") + '">赛道与 DPS</button>' +
          "</div>";

        if (divBuySub === "tracks") {
          /* 四赛道预期年分红精确加总 = ¥4.86万（100.0%），与第一页及工作台单一事实源一致 */
          const sRows = [
            { track: "基建交运", annual: "¥1.68万", share: "34.6%", yoc: "6.8%", dps3y: "+4.5%/年", status: "≤35% 合规", cls: "gold" },
            { track: "国有金融", annual: "¥1.46万", share: "30.0%", yoc: "6.4%", dps3y: "+2.6%/年", status: "≤35% 合规", cls: "gold" },
            { track: "通信网络", annual: "¥1.14万", share: "23.5%", yoc: "5.1%", dps3y: "+6.4%/年", status: "≤35% 合规", cls: "gold" },
            { track: "公共能源", annual: "¥0.58万", share: "11.9%", yoc: "5.6%", dps3y: "+4.1%/年", status: "低配待补",  cls: "flat" }
          ];
          evBody =
            '<div class="ev-rule-cards">' +
              buyCards.map((c) =>
                '<div class="ev-rule-card"><div class="ev-rule-card-top"><span>' + c.k + '</span><strong class="' + c.cls + '">' + c.delta + '</strong></div><div class="ev-rule-card-val"><span class="ev-muted">' + c.ctrl + "</span><span>→ <strong>" + c.treat + "</strong></span></div></div>"
              ).join("") +
            "</div>" +
            '<table class="ev-table ev-table--fixed">' +
              '<colgroup><col style="width:16%;"><col style="width:15%;"><col style="width:14%;"><col style="width:14%;"><col style="width:18%;"><col style="width:23%;"></colgroup>' +
              '<thead><tr><th>特许赛道</th><th class="ev-num">预期年分红</th><th class="ev-num">现金流占比</th><th class="ev-num">赛道 YoC</th><th class="ev-num">3 年 DPS 增速</th><th>上限校验 (≤35%)</th></tr></thead><tbody>' +
              sRows.map((r) =>
                "<tr><td><strong>" + r.track + '</strong></td><td class="ev-num"><strong class="ev-gold">' + r.annual + '</strong></td><td class="ev-num">' + r.share + '</td><td class="ev-num">' + r.yoc + '</td><td class="ev-num ev-pos"><strong>' + r.dps3y + '</strong></td><td><span class="ev-regime-tag ev-regime-tag--' + r.cls + '">' + r.status + "</span></td></tr>"
              ).join("") +
              '<tr><td><strong>合计</strong></td><td class="ev-num"><strong class="ev-gold">¥4.86万</strong></td><td class="ev-num"><strong>100.0%</strong></td><td class="ev-num">—</td><td class="ev-num ev-pos"><strong>+4.4%/年</strong></td><td class="ev-muted">与顶栏预期年分红一致</td></tr>' +
            "</tbody></table>";
        } else {
          evBody =
            '<div class="ev-rule-cards">' +
              buyCards.map((c) =>
                '<div class="ev-rule-card"><div class="ev-rule-card-top"><span>' + c.k + '</span><strong class="' + c.cls + '">' + c.delta + '</strong></div><div class="ev-rule-card-val"><span class="ev-muted">' + c.ctrl + "</span><span>→ <strong>" + c.treat + "</strong></span></div></div>"
              ).join("") +
            "</div>" +
            (!visBuys.length
              ? '<div class="ev-empty" style="padding:24px 0;">当前所选区间内无买入成交记录。</div>'
              : '<table class="ev-table ev-table--fixed">' +
                  '<colgroup><col style="width:9%;"><col style="width:14%;"><col style="width:11%;"><col style="width:10%;"><col style="width:10%;"><col style="width:10%;"><col style="width:11%;"><col style="width:12%;"><col style="width:13%;"></colgroup>' +
                  '<thead><tr><th>买入月</th><th>标的</th><th>赛道</th><th class="ev-num">买点股息</th><th class="ev-num">当前股息</th><th class="ev-num">5 年分位</th><th class="ev-num">超国债利差</th><th class="ev-num">10年利差分位</th><th>触发通道</th></tr></thead><tbody>' +
                  visBuys.map((r) =>
                    "<tr><td>" + r.ym + "</td><td><strong>" + escapeHtml(r.name) + "</strong></td><td>" + r.track +
                    '</td><td class="ev-num"><strong class="ev-gold">' + r.buyYld.toFixed(2) + '%</strong></td>' +
                    '<td class="ev-num ev-muted">' + r.curYld + '</td>' +
                    '<td class="ev-num">' + r.p5 + '%</td>' +
                    '<td class="ev-num ev-pos">+' + r.spread.toFixed(2) + '%</td>' +
                    '<td class="ev-num ev-pos"><strong>' + r.p10 + '%</strong></td>' +
                    '<td><span class="ev-regime-tag ev-regime-tag--' + (r.p10 >= 90 ? "up" : "gold") + '">' + r.tag + "</span></td></tr>"
                  ).join("") +
                "</tbody></table>");
        }
      } else if (divDiagLayer === "delist") {
        const delistCards = [
          {
            k: "区间除名频次",
            ctrl: "核心在持约 10 只",
            treat: dRows.length + " 笔除名",
            delta: dRows.length === 0 ? "0 踩雷" : "低换手排雷",
            cls: "ev-pos"
          },
          {
            k: "资本损益抵消实收",
            ctrl: "区间实收 ¥" + sum.totalActual.toFixed(2) + "万",
            treat: delistVal + "（抵消 " + sum.offsetPct.toFixed(1) + "%）",
            delta: sum.offsetPct <= 10 ? "极低损耗" : "需复核",
            cls: sum.offsetPct <= 10 ? "ev-gold" : "ev-neg"
          },
          {
            k: "除名标的本息总净益",
            ctrl: "资本盈亏 + 持有期收息",
            treat: dRows.length ? ((delistTotalNet >= 0 ? "+" : "−") + "¥" + Math.abs(delistTotalNet).toFixed(2) + "万") : "¥0.00万",
            delta: dRows.length ? (delistTotalNet >= 0 ? "本息仍为正" : "本息净亏") : "区间无除名",
            cls: dRows.length && delistTotalNet < 0 ? "ev-neg" : "ev-pos"
          }
        ];
        evHead =
          "<strong>③ 除名清仓资本损益 vs 收息抵消核算（核心失效检验）</strong>" +
          "<span>实收 ¥" + sum.totalActual.toFixed(2) + "万 · 除名损益 " + delistVal + "（抵消 " + sum.offsetPct.toFixed(1) + "%）</span>";
        evBody =
          '<div class="ev-rule-cards">' +
            delistCards.map((c) =>
              '<div class="ev-rule-card"><div class="ev-rule-card-top"><span>' + c.k + '</span><strong class="' + c.cls + '">' + c.delta + '</strong></div><div class="ev-rule-card-val"><span class="ev-muted">' + c.ctrl + "</span><span>→ <strong>" + c.treat + "</strong></span></div></div>"
            ).join("") +
          "</div>" +
          (!dRows.length
            ? '<div class="ev-empty" style="padding:24px 0;">当前所选日期区间内无除名清仓记录（资本损耗 ¥0.00万，0.0% 抵消收息）。</div>'
            : '<table class="ev-table ev-table--fixed">' +
                '<colgroup><col style="width:9%;"><col style="width:13%;"><col style="width:10%;"><col style="width:10%;"><col style="width:11%;"><col style="width:10%;"><col style="width:11%;"><col style="width:26%;"></colgroup>' +
                '<thead><tr><th>清仓月</th><th>除名标的</th><th class="ev-num">投入成本</th><th class="ev-num">清仓净得</th><th class="ev-num">资本盈亏</th><th class="ev-num">持有收息</th><th class="ev-num">单笔总净益</th><th>触发红线</th></tr></thead><tbody>' +
                dRows.map((r) => {
                  const net = r.capPnl + r.divHeld;
                  return (
                    "<tr><td>" + r.ym + "</td><td><strong>" + escapeHtml(r.name) + '</strong></td>' +
                    '<td class="ev-num">¥' + r.cost.toFixed(2) + "万</td>" +
                    '<td class="ev-num">¥' + r.proceeds.toFixed(2) + "万</td>" +
                    '<td class="ev-num ev-neg"><strong>−¥' + Math.abs(r.capPnl).toFixed(2) + "万</strong></td>" +
                    '<td class="ev-num ev-gold">+¥' + r.divHeld.toFixed(2) + "万</td>" +
                    '<td class="ev-num ' + (net >= 0 ? "ev-pos" : "ev-neg") + '"><strong>' + (net >= 0 ? "+" : "−") + "¥" + Math.abs(net).toFixed(2) + "万</strong></td>" +
                    '<td class="ev-muted">' + escapeHtml(r.reason) + "</td></tr>"
                  );
                }).join("") +
              "</tbody></table>");
      } else {
        const execCards = [
          { k: "纪律底线校验", ctrl: "追高买入 / 违纪止损卖", treat: "0 笔违纪", delta: "严守铁律", cls: "ev-pos" },
          { k: "红利税负沉淀", ctrl: "满 1 年免税持仓", treat: "72%（7 / 10 只免税）", delta: "税损极低", cls: "ev-gold" },
          { k: "主观池内改选", ctrl: "仅限达买点池内替换", treat: "1 笔替换 · +0.35% YoC", delta: "正向加分", cls: "ev-pos" }
        ];
        const jRows = [
          { date: "2026-07-22", paper: "规则推荐：通信运营 B (5.16%)", live: "次日限价成交", delta: "0 偏离", tag: "合规执行", cls: "gold" },
          { date: "2026-05-06", paper: "年度体检：北方路桥除名",      live: "次日清仓并回流 C 池", delta: "0 偏离", tag: "按规除名", cls: "down" },
          { date: "2025-06-12", paper: "规则原推：华南港口 (5.74%)",   live: "池内改选：东南高速 (6.09%)", delta: "+0.35% YoC", tag: "池内改选", cls: "up" }
        ];
        evHead = "<strong>④ 执行纪律、税负沉淀与主观改选留痕（实盘 vs 纸面）</strong><span>0 笔追高 · 0 笔情绪化卖出</span>";
        evBody =
          '<div class="ev-rule-cards">' +
            execCards.map((c) =>
              '<div class="ev-rule-card"><div class="ev-rule-card-top"><span>' + c.k + '</span><strong class="' + c.cls + '">' + c.delta + '</strong></div><div class="ev-rule-card-val"><span class="ev-muted">' + c.ctrl + "</span><span>→ <strong>" + c.treat + "</strong></span></div></div>"
            ).join("") +
          "</div>" +
          '<table class="ev-table ev-table--fixed">' +
            '<colgroup><col style="width:13%;"><col style="width:27%;"><col style="width:27%;"><col style="width:15%;"><col style="width:18%;"></colgroup>' +
            '<thead><tr><th>日期</th><th>纸面规则推荐</th><th>实盘执行动作</th><th class="ev-num">YoC / 偏离</th><th>系统分类</th></tr></thead><tbody>' +
            jRows.map((r) => "<tr><td>" + r.date + '</td><td class="ev-muted">' + r.paper + "</td><td><strong>" + r.live + '</strong></td><td class="ev-num ev-pos"><strong>' + r.delta + '</strong></td><td><span class="ev-regime-tag ev-regime-tag--' + r.cls + '">' + r.tag + "</span></td></tr>").join("") +
          "</tbody></table>";
      }

      return (
        '<div class="ev-diag-grid">' +
          layers.map((l) =>
            '<button type="button" class="ev-diag-card" data-div-diag="' + l.id + '" aria-selected="' + (divDiagLayer === l.id) + '">' +
              '<div class="ev-diag-top"><span class="ev-diag-step">' + l.step + '</span><span class="ev-diag-tag ev-diag-tag--' + l.tag.cls + '">' + l.tag.label + "</span></div>" +
              '<div class="ev-diag-val ' + l.valCls + '">' + l.val + "</div>" +
              '<div class="ev-diag-desc">' + l.desc + "</div>" +
            "</button>"
          ).join("") +
        "</div>" +
        '<div class="ev-evidence"><div class="ev-evidence-bar">' + evHead + '</div><div class="ev-evidence-body">' + evBody + "</div></div>"
      );
    }

    function renderDividendEval(isWarn, startDate, endDate, gS, gE, gIsZoomed) {
      const months = getDividendMonthlySlice(startDate, endDate);
      const sum = summarizeDividendMonths(months);
      const latest = sum.latest;
      const delistDisp = sum.totalDelist < 0 ? ("−¥" + Math.abs(sum.totalDelist).toFixed(2) + "万") : "¥0.00万";

      const verdictHtml =
        '<div class="ev-verdict-bar"><div class="ev-verdict-left">' +
          '<span class="ev-pill-verdict ' + (isWarn ? "ev-pill-verdict--warn" : "ev-pill-verdict--ok") + '">' + (isWarn ? "留意：1 只触发除名" : "收息有效") + "</span>" +
          '<div class="ev-hero-metrics">' +
            '<span class="ev-hm">预期年分红 <strong class="ev-gold">¥' + latest.expectedAnnual.toFixed(2) + "万</strong></span>" +
            '<span class="ev-hm ev-hm--sub">投入本金 <strong>¥' + latest.cost.toFixed(1) + "万</strong></span>" +
            '<span class="ev-hm ev-hm--sub">实际股息率 <strong>' + latest.yocPct.toFixed(1) + "%</strong></span>" +
            '<span class="ev-hm ev-hm--sub">区间实收 <strong class="ev-gold">¥' + sum.totalActual.toFixed(2) + "万</strong></span>" +
            '<span class="ev-hm ev-hm--sub">除名损益 <strong class="' + (sum.totalDelist < 0 ? "ev-neg" : "") + '">' + delistDisp + "</strong>（抵消 " + sum.offsetPct.toFixed(1) + "%）</span>" +
          "</div>" +
        '</div><div class="ev-verdict-right">' +
          '<div class="ev-view-tabs" role="tablist">' +
            '<button type="button" class="ev-view-tab" role="tab" data-view="main" aria-selected="' + (activeView === "main") + '">收息走势</button>' +
            '<button type="button" class="ev-view-tab" role="tab" data-view="diag" aria-selected="' + (activeView === "diag") + '">失效归因诊断</button>' +
          "</div>" +
        "</div></div>";

      if (activeView === "diag") {
        return { html: verdictHtml + '<div class="ev-stage">' + renderDividendDiag(sum) + "</div>", meta: null };
      }
      const chart = buildDividendDualStage(sum, gS, gE, gIsZoomed);
      return { html: verdictHtml + '<div class="ev-stage">' + chart.html + "</div>", meta: chart.meta };
    }

    function bindDividendInteractions(meta) {
      if (!meta) return;
      const shell = root.querySelector('.ev-chart-shell[data-chart="div-dual"]');
      if (!shell) return;
      const svg = shell.querySelector(".ev-svg");
      const hit = shell.querySelector('[data-role="div-hit"]');
      const tip = shell.querySelector('[data-role="div-tip"]');
      const xhair = shell.querySelector('[data-role="div-xhair"]');
      const dotA = shell.querySelector('[data-role="div-dot-a"]');
      const { W, padL, pw, n, rows, xOf, yExp, isZoomed } = meta;

      function svgXFromClient(clientX, targetSvg) {
        const s = targetSvg || svg;
        const ctm = s.getScreenCTM();
        if (ctm) { const pt = s.createSVGPoint(); pt.x = clientX; pt.y = 0; return pt.matrixTransform(ctm.inverse()).x; }
        const r = s.getBoundingClientRect();
        return ((clientX - r.left) / r.width) * W;
      }

      if (hit && svg && tip) {
        hit.addEventListener("mousemove", (e) => {
          const rect = svg.getBoundingClientRect();
          const relX = svgXFromClient(e.clientX, svg);
          const frac = Math.max(0, Math.min(0.9999, (relX - padL) / pw));
          const idx = Math.max(0, Math.min(n - 1, Math.floor(frac * n)));
          const d = rows[idx];
          if (!d) return;
          const cx = xOf(idx);
          if (xhair) {
            xhair.setAttribute("x1", cx.toFixed(1));
            xhair.setAttribute("x2", cx.toFixed(1));
            xhair.setAttribute("visibility", "visible");
          }
          if (dotA) {
            dotA.setAttribute("cx", cx.toFixed(1));
            dotA.setAttribute("cy", yExp(d.expectedAnnual).toFixed(1));
            dotA.setAttribute("visibility", "visible");
          }
          const sp = (d.yocPct - d.rf10y).toFixed(2);
          const actLine = d.actual > 0.005
            ? '<strong class="ev-gold">+¥' + d.actual.toFixed(2) + "万</strong>"
            : d.pending > 0.005
              ? '<strong class="ev-gold">待收 ¥' + d.pending.toFixed(2) + "万</strong>"
              : '<span class="ev-muted">¥0.00万（淡季）</span>';
          const delistLine = d.delistPnl < 0
            ? '<strong class="ev-neg">−¥' + Math.abs(d.delistPnl).toFixed(2) + "万（" + d.delistName + "）</strong>"
            : '<span class="ev-muted">¥0.00万</span>';
          const evSym = d.event ? (d.event.kind === "buy" ? "●" : d.event.kind === "raise" ? "▲" : "▼") : "";
          const evCol = d.event ? (d.event.kind === "buy" ? "#8c2d38" : d.event.kind === "raise" ? "#9a6e32" : "#3e5c6e") : "";
          tip.innerHTML =
            '<div class="ev-tt-date">' + d.ym + (d.ym === "2026-12" ? " · 12 月待派息" : "") + "</div>" +
            '<div class="ev-tt-row"><span>净投入本金 / 待投池</span><strong>¥' + d.cost.toFixed(1) + "万 / ¥" + d.poolCash.toFixed(1) + "万</strong></div>" +
            '<div class="ev-tt-row"><span>预期年分红 / YoC</span><strong style="color:#8c2d38;">¥' + d.expectedAnnual.toFixed(2) + "万（" + d.yocPct.toFixed(2) + "%）</strong></div>" +
            '<div class="ev-tt-row"><span>超 10Y 国债利差</span><strong class="ev-pos">+' + sp + "%（国债 " + d.rf10y.toFixed(2) + "%）</strong></div>" +
            '<div class="ev-tt-row"><span>当月实际收息</span>' + actLine + "</div>" +
            (d.delistPnl < 0 ? '<div class="ev-tt-row"><span>当月除名本金损益</span>' + delistLine + "</div>" : "") +
            '<div class="ev-tt-row"><span>区间累计实收 / 净留存</span><strong>¥' + d.cumActual.toFixed(2) + "万 / ¥" + d.cumNet.toFixed(2) + "万</strong></div>" +
            (d.event ? '<div class="ev-tt-row" style="margin-top:3px;padding-top:3px;border-top:1px solid var(--border);color:' + evCol + ';"><span>' + evSym + " " + d.event.label + " · " + d.event.detail + "</span></div>" : "");
          const pxX = (cx / W) * rect.width;
          tip.style.left = (pxX > rect.width * 0.58) ? Math.max(8, pxX - 246) + "px" : Math.min(rect.width - 242, pxX + 14) + "px";
          tip.style.right = "";
          tip.classList.add("is-show");
        });

        hit.addEventListener("mouseleave", () => {
          tip.classList.remove("is-show");
          if (xhair) xhair.setAttribute("visibility", "hidden");
          if (dotA) dotA.setAttribute("visibility", "hidden");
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
          if (!isZoomed) return;
          e.preventDefault();
          const r = svg.getBoundingClientRect();
          ovDrag = { kind: "pan", startX: e.clientX, s0: ovStart, e0: ovEnd, trackW: r.width * (pw / W) };
        });

        hit.addEventListener("dblclick", () => {
          if (ovStart !== 0 || ovEnd !== OV_MAX) { ovStart = 0; ovEnd = OV_MAX; render(); }
        });
      }

      const brushWrap = shell.querySelector("[data-div-brush]");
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
    }

    function render() {
      root.dataset.stale = String(mode === "stale");
      root.dataset.viewMode = viewMode;
      root.classList.remove("is-expanded");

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
            '<button type="button" class="ev-tab" role="tab" data-scope="breakout" aria-selected="' + (scope === "breakout") + '">策略 B · 趋势突破</button>' +
            '<button type="button" class="ev-tab" role="tab" data-scope="dividend" aria-selected="' + (scope === "dividend") + '">策略 C · 永续红利</button>' +
          "</div>" +
          '<div class="ev-head-right">' + headRightHtml + "</div>" +
        "</header>";

      if (mode === "empty") {
        root.innerHTML = '<div class="ev-card">' + headHtml + '<div class="ev-empty">暂无已结算成交记录，完成首月调仓后自动生成净值曲线与归因诊断。</div></div>';
        bindEvents();
        return;
      }

      if (scope === "breakout") {
        const brkRes = renderBreakoutEval(isWarn, gStartDate, gEndDate, gS, gE, gIsZoomed);
        root.innerHTML = '<div class="ev-card">' + headHtml + brkRes.html + "</div>";
        bindEvents();
        if (activeView === "main") bindBreakoutInteractions(brkRes.meta);
        return;
      }

      if (scope === "dividend") {
        const divRes = renderDividendEval(isWarn, gStartDate, gEndDate, gS, gE, gIsZoomed);
        root.innerHTML = '<div class="ev-card">' + headHtml + divRes.html + "</div>";
        bindEvents();
        if (activeView === "main") bindDividendInteractions(divRes.meta);
        return;
      }

      if (scope === "all") {
        const sl = computeOverviewSlice();
        const fs = sl.focusStats;
        const latestDiv = OV_DIVIDENDS[OV_DIVIDENDS.length - 1];

        const fmHead = filterMeta();
        const ovTwrLbl = marked ? marked.label : (fs.isTwrAnn ? "净值年化(TWR)" : "净值区间(TWR)");
        const ovTwrVal = marked ? fs.totalVal : fs.twrAnnVal;
        const ovTwrTip = fmHead.label + "份额法单位净值（当前净值 " + fs.endNav.toFixed(4) + "，区间累计 " + fmtPct(fs.totalVal) + "，剥离不定期外部入金影响）";
        const ovXirrDisp = fs.xirrVal === null ? "—" : fmtPct(fs.xirrVal);
        const ovXirrCls = fs.xirrVal === null ? "" : (fs.xirrVal >= 0 ? "ev-pos" : "ev-neg");
        const verdictHtml =
          '<div class="ev-verdict-bar">' +
            '<div class="ev-verdict-left">' +
              '<span class="ev-pill-verdict ' + (isWarn ? "ev-pill-verdict--warn" : "ev-pill-verdict--ok") + '">' + (isWarn ? "警惕：观察回撤" : "系统有效") + "</span>" +
              '<div class="ev-hero-metrics">' +
                '<span class="ev-hm" title="' + escapeHtml(ovTwrTip) + '">' + ovTwrLbl + ' <strong class="' + (ovTwrVal >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(ovTwrVal) + "</strong></span>" +
                '<span class="ev-hm ev-hm--sub" title="按不定期外部入金日期求解的资金加权年化收益率（XIRR），衡量实际投入资金的复利年化；区间不足 90 天显示 —">资金年化(XIRR) <strong class="' + ovXirrCls + '">' + ovXirrDisp + "</strong></span>" +
                '<span class="ev-hm ev-hm--sub" title="份额法净值区间收益 − 沪深 300 同期收益">超额 α <strong class="' + (fs.alphaVal >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(fs.alphaVal) + "</strong></span>" +
                '<span class="ev-hm ev-hm--sub">最大回撤 <strong class="ev-neg">' + fmtDd(fs.maxDd) + "</strong></span>" +
                '<span class="ev-hm ev-hm--sub">正收益 <strong>' + fs.posMonths + "/" + fs.totalMonths + "月</strong></span>" +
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
      const rotaXirrDisp = c.xirrVal === null ? "—" : fmtPct(c.xirrVal);
      const rotaXirrCls = c.xirrVal === null ? "" : (c.xirrVal >= 0 ? "ev-pos" : "ev-neg");
      const verdictHtml =
        '<div class="ev-verdict-bar"><div class="ev-verdict-left">' +
          '<span class="ev-pill-verdict ' + (isWarn ? "ev-pill-verdict--warn" : "ev-pill-verdict--ok") + '">' + (isWarn ? "警惕：规则 α 走弱" : "策略有效") + "</span>" +
          '<div class="ev-hero-metrics">' +
            '<span class="ev-hm" title="份额法单位净值几何年化（TWR CAGR），剥离不定期入金时机，与卡玛比率及沪深 300 同口径">' + (c.isCagr ? "净值年化(TWR)" : "净值区间(TWR)") + ' <strong class="' + (c.cagrVal >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(c.cagrVal) + "</strong></span>" +
            '<span class="ev-hm">最大回撤 <strong class="ev-neg">' + fmtDd(c.ddMin.val) + "</strong></span>" +
            '<span class="ev-hm ev-hm--sub" title="净值年化 (TWR) ÷ |最大回撤|">卡玛 <strong>' + c.calmar + "</strong></span>" +
            '<span class="ev-hm ev-hm--sub" title="份额法净值区间收益 − 沪深 300 同期收益">超额 α <strong class="' + (c.alphaVal >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(c.alphaVal) + "</strong></span>" +
            '<span class="ev-hm ev-hm--sub">纸面 <strong class="ev-gold">' + fmtPct(c.shadowVal) + "</strong></span>" +
            '<span class="ev-hm ev-hm--sub" title="含不定期外部入金时点的资金加权年化收益率（XIRR），仅作资金复利对照，不用于对标基准">资金年化(XIRR) <strong class="' + rotaXirrCls + '">' + rotaXirrDisp + "</strong></span>" +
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
      root.querySelectorAll("[data-regime-filter]").forEach((btn) => { btn.addEventListener("click", () => { regimeFilter = btn.dataset.regimeFilter; render(); }); });
      root.querySelectorAll("[data-div-diag]").forEach((btn) => { btn.addEventListener("click", () => { divDiagLayer = btn.dataset.divDiag; render(); }); });
      root.querySelectorAll("[data-brk-diag]").forEach((btn) => { btn.addEventListener("click", () => { brkDiagLayer = btn.dataset.brkDiag; render(); }); });
      root.querySelectorAll("[data-brk-sub]").forEach((btn) => { btn.addEventListener("click", () => { brkSubFilter = btn.dataset.brkSub; render(); }); });
      root.querySelectorAll("[data-brk-ref]").forEach((btn) => { btn.addEventListener("click", () => { brkRefMode = btn.dataset.brkRef; render(); }); });
      root.querySelectorAll("[data-brk-judge-sub]").forEach((btn) => { btn.addEventListener("click", () => { brkJudgeSub = btn.dataset.brkJudgeSub; render(); }); });
      root.querySelectorAll("[data-div-buy-sub]").forEach((btn) => { btn.addEventListener("click", () => { divBuySub = btn.dataset.divBuySub; render(); }); });
      root.querySelectorAll("[data-rule-sub]").forEach((btn) => { btn.addEventListener("click", () => { ruleSub = btn.dataset.ruleSub; render(); }); });
      const dS = root.querySelector("[data-eval-start]"), dE = root.querySelector("[data-eval-end]");
      if (dS) dS.addEventListener("change", () => { const ns = findClosestDateIdx(dS.value, ovStart, "start"); ovStart = ns < ovEnd - OV_MIN_SPAN ? ns : Math.max(0, ovEnd - OV_MIN_SPAN); render(); });
      if (dE) dE.addEventListener("change", () => { const ne = findClosestDateIdx(dE.value, ovEnd, "end"); ovEnd = ne > ovStart + OV_MIN_SPAN ? ne : Math.min(OV_MAX, ovStart + OV_MIN_SPAN); render(); });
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

  window.PPBModules.strategyEvalHub = {
    mount,
    math: { calcTwrAnnualized, calcXirr, simulateUnitizedBook }
  };
})();

/* 06 策略评估中枢（Strategy Evaluation Hub · 极简因果诊断版）· 单一事实源组件
 * 暴露：window.PPBModules.strategyEvalHub.mount(container, options)
 * 设计哲学（第一性原理：回答「还有效吗？若失效，为什么？」且绝不跨层级重复）：
 * - 全盘总览：系统级体检 —— 日频级真实净值曲线 + 月/年收益网格（双主角），辅以「三账本健康度」；
 *   不放影子对照、不放规则检验（避免与单策略重复）。
 * - 策略 A · 周期轮动：单策略诊断 —— 年化 × 最大回撤共轴日频走势 + 3 项有效性核验条，
 *   切签 2 为「4 层因果归因诊断（市场β → 规则α → 执行纪律 → 主观判断）」，逐层锁定失效病灶。
 * - 策略 B / C（规划态）：明确核心有效性红线 + 未来失效归因路径。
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

  /* 确定性生成逼真的日频级净值曲线（~132 个交易日，严格经过月度关键节点与真实回撤波段） */
  function buildDailySeries(anchors, seed, volScale) {
    let s = seed;
    function rnd() {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296 - 0.5;
    }
    const pts = [];
    const segLen = 11;
    for (let k = 0; k < anchors.length - 1; k++) {
      const a = anchors[k];
      const b = anchors[k + 1];
      for (let j = 0; j < segLen; j++) {
        const t = j / segLen;
        /* 平滑插值 + 符合真实行情节奏的微幅震荡（桥接噪声在两端归零保证精准过锚点） */
        const base = a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * t));
        const bridge = Math.sin(Math.PI * t);
        const wave = Math.sin(t * Math.PI * 2.5 + k * 1.7) * volScale * 0.42 + rnd() * volScale * 0.95;
        pts.push(Number((base + wave * bridge).toFixed(2)));
      }
    }
    pts.push(Number(anchors[anchors.length - 1].toFixed(2)));
    return pts;
  }

  function buildTradingDates(yearStart, count) {
    const out = [];
    const start = new Date(yearStart + "-01-02T00:00:00").getTime();
    const end = new Date("2026-12-01T00:00:00").getTime();
    for (let i = 0; i < count; i++) {
      const d = new Date(start + (i / (count - 1)) * (end - start));
      if (d.getDay() === 0) d.setDate(d.getDate() + 1);
      if (d.getDay() === 6) d.setDate(d.getDate() - 1);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      out.push(y + "-" + m + "-" + day);
    }
    out[0] = yearStart + "-01-02";
    out[out.length - 1] = "2026-12-01";
    return out;
  }

  /* 精确计算日频水下回撤（与净值曲线 100% 数学自洽） */
  function computeDrawdown(retPctArr) {
    let peak = 1;
    return retPctArr.map((r) => {
      const nav = 1 + r / 100;
      if (nav > peak) peak = nav;
      return Number((((nav / peak) - 1) * 100).toFixed(2));
    });
  }

  /* 2026 本年（13 个关键节奏锚点：年初、1~12 月含 4 月震荡坑与 11 月急撤风控点） */
  const ALL_LIVE_YTD   = buildDailySeries([0, 1.4, 3.1, 4.4, 0.9, 5.2, 7.6, 8.8, 10.7, 12.6, 15.8, 8.9, 14.3, 16.8], 101, 1.05);
  const ALL_BENCH_YTD  = buildDailySeries([0, 0.9, 2.3, 2.8, -3.4, 1.5, 3.8, 3.2, 5.4, 6.7, 8.4, 0.8, 6.4, 8.6], 202, 1.45);
  const DATES_YTD      = buildTradingDates("2026", ALL_LIVE_YTD.length);

  /* 2025~2026 全部（近 2 年跨周期曲线） */
  const ALL_LIVE_2Y    = buildDailySeries([0, 1.8, 0.4, 3.6, 5.4, 4.1, 7.3, 9.8, 8.1, 11.4, 13.2, 14.8, 17.1, 12.8, 20.6, 24.4, 29.8, 23.2, 32.2], 303, 1.25);
  const ALL_BENCH_2Y   = buildDailySeries([0, 1.1, -1.9, 1.4, 2.5, -0.6, 3.1, 5.2, 1.8, 4.9, 6.7, 7.8, 9.2, 2.8, 8.5, 11.2, 14.5, 7.1, 15.9], 404, 1.75);
  const DATES_2Y       = buildTradingDates("2025", ALL_LIVE_2Y.length);

  /* 策略 A 2026 本年（精准构造 4 月小撤、11 月中旬触发 −10% 移动风控止损，最大回撤 −7.6%） */
  const ROTA_LIVE_YTD   = buildDailySeries([0, 1.8, 3.8, 5.4, 1.4, 6.6, 9.4, 10.6, 12.8, 14.9, 18.6, 9.8, 15.6, 18.4], 505, 1.15);
  const ROTA_SHADOW_YTD = buildDailySeries([0, 1.9, 3.9, 5.6, 1.1, 6.3, 9.0, 10.2, 12.1, 14.3, 18.1, 9.3, 15.0, 17.9], 505, 1.10);
  const ROTA_BENCH_YTD  = buildDailySeries([0, 0.9, 2.4, 3.1, -3.6, 1.7, 4.1, 3.5, 5.8, 7.2, 8.9, 0.6, 6.8, 9.2], 606, 1.50);
  const ROTA_DD_YTD     = computeDrawdown(ROTA_LIVE_YTD);
  const ROTA_DDB_YTD    = computeDrawdown(ROTA_BENCH_YTD);

  const ROTA_LIVE_2Y    = buildDailySeries([0, 2.2, 0.6, 4.5, 6.9, 5.1, 8.8, 11.9, 9.7, 13.8, 15.1, 17.2, 20.1, 14.6, 23.8, 28.4, 34.2, 25.1, 36.3], 707, 1.35);
  const ROTA_SHADOW_2Y  = buildDailySeries([0, 2.3, 0.5, 4.4, 6.7, 4.8, 8.4, 11.4, 9.1, 13.1, 14.5, 16.5, 19.3, 13.8, 22.8, 27.3, 33.1, 23.9, 35.2], 707, 1.30);
  const ROTA_BENCH_2Y   = ALL_BENCH_2Y;
  const ROTA_DD_2Y      = computeDrawdown(ROTA_LIVE_2Y);
  const ROTA_DDB_2Y     = computeDrawdown(ROTA_BENCH_2Y);

  function minStat(arr, dates) {
    let minV = 0, minI = 0;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] < minV) { minV = arr[i]; minI = i; }
    }
    return { val: minV, idx: minI, date: dates[minI] || "" };
  }

  const ROTA_MIN_YTD = minStat(ROTA_DD_YTD, DATES_YTD);
  const ROTA_MIN_2Y  = minStat(ROTA_DD_2Y, DATES_2Y);
  const ALL_MIN_YTD  = minStat(computeDrawdown(ALL_LIVE_YTD), DATES_YTD);
  const ALL_MIN_2Y   = minStat(computeDrawdown(ALL_LIVE_2Y), DATES_2Y);

  const DATA = {
    all: {
      title: "全盘总览",
      heatYears: [
        { year: "2026", cells: [1.4, 1.7, 1.3, -1.6, 2.6, 2.2, 1.2, 1.8, 1.7, 2.4, -1.1, 2.1], total: "+16.8%", alpha: "+8.2%" },
        { year: "2025", cells: [0.8, -1.2, 2.4, 1.5, -0.6, 1.9, 2.1, -1.4, 3.2, 1.6, 0.9, 1.4], total: "+13.2%", alpha: "+6.5%" }
      ],
      books: [
        {
          id: "rotation", name: "账本 A · 周期轮动", tag: "策略 A",
          status: { cls: "ok", label: "有效运行" },
          weight: "65.1%", contrib: "+11.2%", contribPct: 67, dd: "−7.6%",
          note: "年化 +18.4% 跑赢目标，−10% 移动风控有效守住回撤",
          barCls: "", canDrill: true
        },
        {
          id: "breakout", name: "账本 B · 趋势突破", tag: "策略 B",
          status: { cls: "info", label: "待实盘评估" },
          weight: "19.4%", contrib: "+3.4%", contribPct: 20, dd: "−5.2%",
          note: "已归集独立专户资金（上限 30%），待首笔实盘后开启单笔稳定性检验",
          barCls: "ev-bar-fill--gold", canDrill: true
        },
        {
          id: "dividend", name: "账本 C · 永续红利", tag: "策略 C",
          status: { cls: "info", label: "待实盘评估" },
          weight: "15.5%", contrib: "+2.2%", contribPct: 13, dd: "−2.1%",
          note: "只进不出单向沉淀池已运行，待配置高息标的池后跟踪买入股息率 YOC",
          barCls: "ev-bar-fill--slate", canDrill: true
        }
      ]
    },
    rotation: {
      title: "策略 A · 周期轮动",
      ddRedline: -12,
      ab: { total: "+18.4%", beta: "+9.2%", alpha: "+9.2%", shadow: "+17.9%" },
      shadowFormula: { paper: "+17.9%", exec: "−0.8%", judge: "+1.3%", live: "+18.4%" },
      diagLayers: [
        {
          id: "beta", step: "① 市场环境 (β)", val: "+9.2%", valCls: "ev-pos",
          tag: { cls: "ok", label: "环境正常" },
          desc: "宽基震荡上行，结构分化大，适合轮动"
        },
        {
          id: "rule", step: "② 规则本身 (纸面 α)", val: "+8.7%", valCls: "ev-pos",
          tag: { cls: "ok", label: "规则有效" },
          desc: "纯按 ±15% 趋势与风控执行，仍稳赢基准"
        },
        {
          id: "exec", step: "③ 执行纪律 (摩擦)", val: "−0.8%", valCls: "ev-neg",
          tag: { cls: "warn", label: "轻度摩擦" },
          desc: "2 次延迟操作产生滑点，已补 T-2 提醒"
        },
        {
          id: "judge", step: "④ 主观判断 (偏离)", val: "+1.3%", valCls: "ev-gold",
          tag: { cls: "ok", label: "正向加分" },
          desc: "3 次主动微调配额 2 胜 1 负，净增超额"
        }
      ],
      etfRows: [
        { id: "bank", name: "银行 ETF", code: "516310", weight: "25.0%", ret: "+24.2%", dd: "−5.8%", alpha: "+15.0%", verdict: "核心领涨 · 趋势强" },
        { id: "div",  name: "央企红利", code: "561580", weight: "22.0%", ret: "+21.5%", dd: "−4.9%", alpha: "+12.3%", verdict: "稳健压舱 · 低回撤" },
        { id: "semi", name: "芯片 ETF", code: "516350", weight: "18.0%", ret: "+16.8%", dd: "−9.1%", alpha: "+7.6%",  verdict: "弹性高 · 需严守风控" },
        { id: "gold", name: "黄金 ETF", code: "518880", weight: "15.0%", ret: "+12.4%", dd: "−4.1%", alpha: "+3.2%",  verdict: "避险对冲 · 弱相关" },
        { id: "home", name: "家电龙头", code: "159730", weight: "10.0%", ret: "−1.2%",  dd: "−8.6%", alpha: "−10.4%", verdict: "已转弱 · 关注风控线" }
      ],
      ruleChecks: [
        {
          id: "risk", label: "−10% 移动风控",
          cards: [
            { k: "收益率", ctrl: "无风控 +15.1%", treat: "现行 +18.4%", delta: "+3.3%", cls: "ev-pos" },
            { k: "最大回撤", ctrl: "无风控 −13.8%", treat: "现行 −7.6%", delta: "少跌 6.2%", cls: "ev-gold" },
            { k: "假止损代价", ctrl: "0 次", treat: "1 次（踏空 1.1%）", delta: "净利远大于代价", cls: "ev-gold" }
          ],
          rows: [
            { date: "2026-11-12", obj: "日经 (513880)", ctrl: "死扛回撤至 −15.4%", treat: "跌破 −10% 及时止损", delta: "+5.4%" },
            { date: "2026-07-18", obj: "芯片 (516350)", ctrl: "深跌 −10.8% 后反弹", treat: "触发风控微损离场（假信号）", delta: "−1.1%" },
            { date: "2026-04-09", obj: "家电 (159730)", ctrl: "续跌 −12.9%", treat: "减仓规避主跌段", delta: "+3.8%" }
          ]
        },
        {
          id: "trend", label: "±15% 趋势轮动",
          cards: [
            { k: "收益率", ctrl: "等权定投 +11.9%", treat: "趋势轮动 +18.4%", delta: "+6.5%", cls: "ev-pos" },
            { k: "最大回撤", ctrl: "等权定投 −11.2%", treat: "趋势轮动 −7.6%", delta: "少跌 3.6%", cls: "ev-gold" },
            { k: "空仓避险率", ctrl: "始终满仓", treat: "均仓位 78%", delta: "资金效率更高", cls: "ev-gold" }
          ],
          rows: [
            { date: "2026-Q3", obj: "银行 / 央企红利", ctrl: "固定 20% 均配", treat: "上行波段集中至 47%", delta: "+4.2%" },
            { date: "2026-Q2", obj: "医药 / 消费", ctrl: "下跌趋势继续定投", treat: "判定下行波段暂停定投", delta: "+2.3%" }
          ]
        }
      ],
      execLogs: [
        { date: "2026-11-12", target: "日经 (513880)", paper: "跌破 −10% 当日收盘清仓", live: "次日早盘延迟卖出", delta: -0.4, note: "盘中忙碌漏看预警 → 已加设盘中提醒" },
        { date: "2026-07-01", target: "银行 (516310)", paper: "月初首个交易日买入", live: "未提前赎回停泊债，晚买 1 日", delta: -0.4, note: "错失首日 +1.4% 涨幅 → 已在系统设置加 T-2 周期待办" }
      ],
      judgeLogs: [
        { date: "2026-09-01", target: "央企红利 (561580)", paper: "规则等权配 18%", live: "主动增配至 25%（股息安全垫厚）", delta: +0.9, note: "红利板块领涨，顺势倾斜贡献正 α" },
        { date: "2026-10-09", target: "芯片 (516350)", paper: "入选赛道配 20%", live: "主动减半至 10%（短期涨幅过陡）", delta: +0.7, note: "随后两周高位回吐，控仓避险有效" },
        { date: "2026-05-06", target: "医药龙头 (512010)", paper: "转上行触发买入", live: "主动放弃该次信号（担忧政策）", delta: -0.3, note: "后续反弹 +6.2%，提醒自己不过度主观过滤" }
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
    let range = "ytd";             /* ytd (本年) | all (近2年) */
    let activeView = "main";       /* 全盘: main | books；策略 A: main | diag */
    let diagLayer = "beta";        /* 策略 A 归因层: beta | rule | exec | judge */
    let ruleSub = "risk";          /* 策略 A 规则检验子项: risk | trend */
    let expanded = false;
    let mode = opts.mode || "normal";
    let viewMode = opts.viewMode || "example";

    const root = document.createElement("div");
    root.className = "ev" + (opts.fixedHeight ? " ev--fixed" : "");
    container.innerHTML = "";
    container.appendChild(root);

    function fmtPct(v) {
      return (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1) + "%";
    }

    function fmtDd(v) {
      return v === 0 ? "0.0%" : "−" + Math.abs(v).toFixed(1) + "%";
    }

    function getActiveCurves() {
      const is2y = range === "all";
      if (scope === "all") {
        return {
          dates: is2y ? DATES_2Y : DATES_YTD,
          live:  is2y ? ALL_LIVE_2Y : ALL_LIVE_YTD,
          bench: is2y ? ALL_BENCH_2Y : ALL_BENCH_YTD,
          ddMin: is2y ? ALL_MIN_2Y : ALL_MIN_YTD,
          totalStr: is2y ? "+32.2%" : "+16.8%",
          benchStr: is2y ? "+15.9%" : "+8.6%",
          alphaStr: is2y ? "+16.3%" : "+8.2%",
          winStr:   is2y ? "19 / 24 月" : "10 / 12 月"
        };
      }
      return {
        dates:  is2y ? DATES_2Y : DATES_YTD,
        live:   is2y ? ROTA_LIVE_2Y : ROTA_LIVE_YTD,
        shadow: is2y ? ROTA_SHADOW_2Y : ROTA_SHADOW_YTD,
        bench:  is2y ? ROTA_BENCH_2Y : ROTA_BENCH_YTD,
        ddLive: is2y ? ROTA_DD_2Y : ROTA_DD_YTD,
        ddBench:is2y ? ROTA_DDB_2Y : ROTA_DDB_YTD,
        ddMin:  is2y ? ROTA_MIN_2Y : ROTA_MIN_YTD,
        annStr: is2y ? "+16.7%" : "+18.4%",
        totalStr: is2y ? "+36.3%" : "+18.4%",
        shadowStr: is2y ? "+35.2%" : "+17.9%",
        benchStr: is2y ? "+15.9%" : "+9.2%",
        alphaStr: is2y ? "+20.4%" : "+9.2%",
        calmar: is2y ? "2.18" : "2.42"
      };
    }

    /* 绘制高颜值、逼真日频收益率曲线（全盘总览） */
    function buildOverviewChart(c) {
      const W = 880;
      const H = expanded ? 420 : 300;
      const padL = 44, padR = 60, padT = 14, padB = 24;
      const pw = W - padL - padR, ph = H - padT - padB;
      const n = c.live.length;
      const allV = c.live.concat(c.bench);
      const minV = Math.floor((Math.min.apply(null, allV) - 1) / 5) * 5;
      const maxV = Math.ceil((Math.max.apply(null, allV) + 1.5) / 5) * 5;
      const span = Math.max(10, maxV - minV);
      const xOf = (i) => padL + (i / (n - 1)) * pw;
      const yOf = (v) => padT + ((maxV - v) / span) * ph;

      const ptsLive = c.live.map((v, i) => xOf(i).toFixed(1) + "," + yOf(v).toFixed(1)).join(" ");
      const ptsBench = c.bench.map((v, i) => xOf(i).toFixed(1) + "," + yOf(v).toFixed(1)).join(" ");
      const yZero = yOf(0);
      const areaLive = padL + "," + yZero.toFixed(1) + " " + ptsLive + " " + xOf(n - 1).toFixed(1) + "," + yZero.toFixed(1);

      const step = span > 25 ? 10 : 5;
      const ticks = [];
      for (let t = minV; t <= maxV; t += step) ticks.push(t);

      /* X 轴稀疏月标（6-8 个，简洁清爽） */
      const xLabels = [];
      const xStep = Math.max(1, Math.floor((n - 1) / 6));
      for (let i = 0; i < n; i += xStep) {
        xLabels.push({ i, lbl: c.dates[i].slice(range === "all" ? 2 : 5, 7) + (range === "all" ? "" : "月") });
      }
      if (xLabels[xLabels.length - 1].i < n - 6) {
        xLabels.push({ i: n - 1, lbl: c.dates[n - 1].slice(range === "all" ? 2 : 5, 7) + (range === "all" ? "" : "月") });
      }

      const endX = xOf(n - 1);
      const endLiveY = yOf(c.live[n - 1]);
      const endBenchY = yOf(c.bench[n - 1]);
      const adjBenchY = Math.abs(endBenchY - endLiveY) < 18 ? endLiveY + 18 : endBenchY;

      return (
        '<div class="ev-chart-shell" data-chart="overview">' +
          '<div class="ev-chart-top">' +
            '<div class="ev-legend">' +
              '<span class="ev-leg-item"><span class="ev-leg-line"></span>全盘实盘 <strong class="ev-pos">' + c.totalStr + "</strong></span>" +
              '<span class="ev-leg-item"><span class="ev-leg-line ev-leg-line--bench"></span>沪深 300 <strong>' + c.benchStr + "</strong></span>" +
            "</div>" +
            '<span class="ev-chart-hint">悬停曲线查看每日净值与超额 α</span>' +
          "</div>" +
          '<div class="ev-svg-wrap">' +
            '<svg class="ev-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet">' +
              '<defs><linearGradient id="evOvArea" x1="0" y1="0" x2="0" y2="1">' +
                '<stop offset="0%" stop-color="#7c2d36" stop-opacity="0.14"/>' +
                '<stop offset="85%" stop-color="#7c2d36" stop-opacity="0.01"/>' +
                '<stop offset="100%" stop-color="#7c2d36" stop-opacity="0"/>' +
              "</linearGradient></defs>" +
              ticks.map((t) => {
                const y = yOf(t).toFixed(1);
                const isZero = t === 0;
                return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="' + (isZero ? "var(--border-strong)" : "#edf0f4") + '" stroke-width="1"' + (isZero ? "" : ' stroke-dasharray="3 3"') + "/>" +
                  '<text x="' + (padL - 8) + '" y="' + (Number(y) + 3.5) + '" text-anchor="end" font-size="10.5" fill="var(--chart-axis)">' + (t > 0 ? "+" : "") + t + "%</text>";
              }).join("") +
              '<polygon points="' + areaLive + '" fill="url(#evOvArea)"/>' +
              '<polyline points="' + ptsBench + '" fill="none" stroke="var(--mkt-down)" stroke-width="1.35" stroke-opacity="0.72" stroke-dasharray="2.5 3" stroke-linejoin="round"/>' +
              '<polyline points="' + ptsLive + '" fill="none" stroke="var(--btn-primary-bg)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
              /* 右端直标胶囊 */
              '<circle cx="' + endX.toFixed(1) + '" cy="' + endLiveY.toFixed(1) + '" r="3.5" fill="var(--btn-primary-bg)" stroke="#fff" stroke-width="1.5"/>' +
              '<rect x="' + (endX + 6).toFixed(1) + '" y="' + (endLiveY - 9).toFixed(1) + '" width="48" height="18" rx="4" fill="var(--btn-primary-bg)"/>' +
              '<text x="' + (endX + 30).toFixed(1) + '" y="' + (endLiveY + 3.5).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="600" fill="#fff">' + c.totalStr + "</text>" +
              '<circle cx="' + endX.toFixed(1) + '" cy="' + endBenchY.toFixed(1) + '" r="2.8" fill="var(--mkt-down)"/>' +
              '<rect x="' + (endX + 6).toFixed(1) + '" y="' + (adjBenchY - 8.5).toFixed(1) + '" width="48" height="17" rx="4" fill="var(--surface-muted)" stroke="var(--border)"/>' +
              '<text x="' + (endX + 30).toFixed(1) + '" y="' + (adjBenchY + 3.5).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="600" fill="var(--mkt-down)">' + c.benchStr + "</text>" +
              /* 十字准星（默认隐藏，悬停动态更新） */
              '<line class="ev-xhair-line" x1="0" y1="' + padT + '" x2="0" y2="' + (H - padB) + '" stroke="var(--gray-400)" stroke-width="1" stroke-dasharray="3 2" visibility="hidden"/>' +
              '<circle class="ev-xhair-live" cx="0" cy="0" r="4.2" fill="var(--btn-primary-bg)" stroke="#fff" stroke-width="1.6" visibility="hidden"/>' +
              '<circle class="ev-xhair-bench" cx="0" cy="0" r="3.2" fill="var(--mkt-down)" stroke="#fff" stroke-width="1.4" visibility="hidden"/>' +
              xLabels.map((xl) =>
                '<text x="' + xOf(xl.i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10.5" fill="var(--chart-axis)">' + xl.lbl + "</text>"
              ).join("") +
              '<rect class="ev-hit-rect" x="' + padL + '" y="' + padT + '" width="' + pw + '" height="' + ph + '" fill="transparent" style="cursor:crosshair;"/>' +
            "</svg>" +
            '<div class="ev-tooltip" data-tt></div>' +
          "</div>" +
        "</div>"
      );
    }

    /* 绘制策略 A 日频共轴双图（上 64% 收益三线 + 下 36% 水下回撤与 −12% 红线） */
    function buildDualChart(c, redline) {
      const W = 880;
      const H = expanded ? 440 : 396;
      const padL = 44, padR = 60;
      const pw = W - padL - padR;
      const n = c.live.length;
      const xOf = (i) => padL + (i / (n - 1)) * pw;

      const topT = 10, topB = Math.round(H * 0.61), topH = topB - topT;
      const botT = topB + 24, botB = H - 22, botH = botB - botT;

      const allV = c.live.concat(c.shadow, c.bench);
      const minV = Math.floor((Math.min.apply(null, allV) - 1) / 5) * 5;
      const maxV = Math.ceil((Math.max.apply(null, allV) + 1.5) / 5) * 5;
      const span = Math.max(10, maxV - minV);
      const yTop = (v) => topT + ((maxV - v) / span) * topH;

      const minDd = -15;
      const yBot = (v) => botT + ((0 - v) / (0 - minDd)) * botH;

      const ptsLive = c.live.map((v, i) => xOf(i).toFixed(1) + "," + yTop(v).toFixed(1)).join(" ");
      const ptsShadow = c.shadow.map((v, i) => xOf(i).toFixed(1) + "," + yTop(v).toFixed(1)).join(" ");
      const ptsBench = c.bench.map((v, i) => xOf(i).toFixed(1) + "," + yTop(v).toFixed(1)).join(" ");
      const yZero = yTop(0);
      const areaLive = padL + "," + yZero.toFixed(1) + " " + ptsLive + " " + xOf(n - 1).toFixed(1) + "," + yZero.toFixed(1);

      const ptsDdLive = c.ddLive.map((v, i) => xOf(i).toFixed(1) + "," + yBot(v).toFixed(1)).join(" ");
      const ptsDdBench = c.ddBench.map((v, i) => xOf(i).toFixed(1) + "," + yBot(v).toFixed(1)).join(" ");
      const areaDd = padL + "," + yBot(0).toFixed(1) + " " + ptsDdLive + " " + xOf(n - 1).toFixed(1) + "," + yBot(0).toFixed(1);
      const yRed = yBot(redline);

      const step = span > 25 ? 10 : 5;
      const topTicks = [];
      for (let t = minV; t <= maxV; t += step) topTicks.push(t);
      const botTicks = [0, -6, -12];

      const xLabels = [];
      const xStep = Math.max(1, Math.floor((n - 1) / 6));
      for (let i = 0; i < n; i += xStep) {
        xLabels.push({ i, lbl: c.dates[i].slice(range === "all" ? 2 : 5, 7) + (range === "all" ? "" : "月") });
      }
      if (xLabels[xLabels.length - 1].i < n - 6) {
        xLabels.push({ i: n - 1, lbl: c.dates[n - 1].slice(range === "all" ? 2 : 5, 7) + (range === "all" ? "" : "月") });
      }

      const endX = xOf(n - 1);
      const endLiveY = yTop(c.live[n - 1]);
      const endBenchY = yTop(c.bench[n - 1]);
      const adjBenchY = Math.abs(endBenchY - endLiveY) < 18 ? endLiveY + 18 : endBenchY;

      const minX = xOf(c.ddMin.idx);
      const minY = yBot(c.ddMin.val);
      const minLabelRight = minX > W * 0.72;

      return (
        '<div class="ev-chart-shell" data-chart="dual">' +
          '<div class="ev-chart-top">' +
            '<div class="ev-legend">' +
              '<span class="ev-leg-item"><span class="ev-leg-line"></span>策略 A 实盘 <strong class="ev-pos">' + c.totalStr + "</strong></span>" +
              '<span class="ev-leg-item"><span class="ev-leg-line ev-leg-line--shadow"></span>纸面规则 <strong>' + c.shadowStr + "</strong></span>" +
              '<span class="ev-leg-item"><span class="ev-leg-line ev-leg-line--bench"></span>沪深 300 <strong>' + c.benchStr + "</strong></span>" +
              '<span class="ev-leg-item"><span class="ev-leg-line ev-leg-line--dd"></span>水下回撤</span>' +
            "</div>" +
            '<span class="ev-chart-hint">悬停同步查看收益、纸面影子与水下回撤</span>' +
          "</div>" +
          '<div class="ev-svg-wrap">' +
            '<svg class="ev-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet">' +
              '<defs>' +
                '<linearGradient id="evDualArea" x1="0" y1="0" x2="0" y2="1">' +
                  '<stop offset="0%" stop-color="#7c2d36" stop-opacity="0.14"/>' +
                  '<stop offset="100%" stop-color="#7c2d36" stop-opacity="0"/>' +
                "</linearGradient>" +
                '<linearGradient id="evDdArea" x1="0" y1="0" x2="0" y2="1">' +
                  '<stop offset="0%" stop-color="#3e5c6e" stop-opacity="0.06"/>' +
                  '<stop offset="100%" stop-color="#3e5c6e" stop-opacity="0.24"/>' +
                "</linearGradient>" +
              "</defs>" +
              /* 上图：收益率三线 */
              topTicks.map((t) => {
                const y = yTop(t).toFixed(1);
                const isZero = t === 0;
                return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="' + (isZero ? "var(--border-strong)" : "#edf0f4") + '" stroke-width="1"' + (isZero ? "" : ' stroke-dasharray="3 3"') + "/>" +
                  '<text x="' + (padL - 8) + '" y="' + (Number(y) + 3.5) + '" text-anchor="end" font-size="10.5" fill="var(--chart-axis)">' + (t > 0 ? "+" : "") + t + "%</text>";
              }).join("") +
              '<polygon points="' + areaLive + '" fill="url(#evDualArea)"/>' +
              '<polyline points="' + ptsBench + '" fill="none" stroke="var(--mkt-down)" stroke-width="1.25" stroke-opacity="0.7" stroke-dasharray="2.5 3" stroke-linejoin="round"/>' +
              '<polyline points="' + ptsShadow + '" fill="none" stroke="var(--success)" stroke-width="1.4" stroke-dasharray="5 3" stroke-linejoin="round"/>' +
              '<polyline points="' + ptsLive + '" fill="none" stroke="var(--btn-primary-bg)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
              /* 上图右端直标 */
              '<circle cx="' + endX.toFixed(1) + '" cy="' + endLiveY.toFixed(1) + '" r="3.5" fill="var(--btn-primary-bg)" stroke="#fff" stroke-width="1.5"/>' +
              '<rect x="' + (endX + 6).toFixed(1) + '" y="' + (endLiveY - 9).toFixed(1) + '" width="48" height="18" rx="4" fill="var(--btn-primary-bg)"/>' +
              '<text x="' + (endX + 30).toFixed(1) + '" y="' + (endLiveY + 3.5).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="600" fill="#fff">' + c.totalStr + "</text>" +
              '<rect x="' + (endX + 6).toFixed(1) + '" y="' + (adjBenchY - 8.5).toFixed(1) + '" width="48" height="17" rx="4" fill="var(--surface-muted)" stroke="var(--border)"/>' +
              '<text x="' + (endX + 30).toFixed(1) + '" y="' + (adjBenchY + 3.5).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="600" fill="var(--mkt-down)">' + c.benchStr + "</text>" +
              /* 下图：共轴水下回撤 */
              '<text x="' + padL + '" y="' + (botT - 6) + '" font-size="10.5" font-weight="600" fill="var(--text-muted)">共轴水下回撤（相对净值前高）</text>' +
              botTicks.map((t) => {
                const y = yBot(t).toFixed(1);
                return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="' + (t === 0 ? "var(--border-strong)" : "#edf0f4") + '" stroke-width="1"/>' +
                  '<text x="' + (padL - 8) + '" y="' + (Number(y) + 3.5) + '" text-anchor="end" font-size="10.5" fill="var(--chart-axis)">' + t + "%</text>";
              }).join("") +
              '<line x1="' + padL + '" y1="' + yRed.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yRed.toFixed(1) + '" stroke="var(--danger)" stroke-width="1.15" stroke-dasharray="4 3"/>' +
              '<text x="' + (endX + 6).toFixed(1) + '" y="' + (yRed + 3.5).toFixed(1) + '" font-size="10" font-weight="600" fill="var(--danger)">红线 ' + redline + "%</text>" +
              '<polygon points="' + areaDd + '" fill="url(#evDdArea)"/>' +
              '<polyline points="' + ptsDdBench + '" fill="none" stroke="var(--gray-400)" stroke-width="1.15" stroke-dasharray="2 3" stroke-linejoin="round"/>' +
              '<polyline points="' + ptsDdLive + '" fill="none" stroke="var(--mkt-down)" stroke-width="1.75" stroke-linejoin="round"/>' +
              /* 最大回撤波谷自然标注（替代浮夸的 E1-E3 盒子） */
              '<circle cx="' + minX.toFixed(1) + '" cy="' + minY.toFixed(1) + '" r="3.4" fill="var(--mkt-down)" stroke="#fff" stroke-width="1.4"/>' +
              '<text x="' + (minLabelRight ? minX - 8 : minX + 8).toFixed(1) + '" y="' + (minY + 13).toFixed(1) + '" text-anchor="' + (minLabelRight ? "end" : "start") + '" font-size="10" font-weight="600" fill="var(--mkt-down)">最大回撤 ' + fmtDd(c.ddMin.val) + "（" + c.ddMin.date.slice(5) + " 风控触发）</text>" +
              /* 十字准星 */
              '<line class="ev-xhair-line" x1="0" y1="' + topT + '" x2="0" y2="' + botB + '" stroke="var(--gray-400)" stroke-width="1" stroke-dasharray="3 2" visibility="hidden"/>' +
              '<circle class="ev-xhair-live" cx="0" cy="0" r="4" fill="var(--btn-primary-bg)" stroke="#fff" stroke-width="1.5" visibility="hidden"/>' +
              '<circle class="ev-xhair-shadow" cx="0" cy="0" r="3.2" fill="var(--success)" stroke="#fff" stroke-width="1.3" visibility="hidden"/>' +
              '<circle class="ev-xhair-dd" cx="0" cy="0" r="3.4" fill="var(--mkt-down)" stroke="#fff" stroke-width="1.3" visibility="hidden"/>' +
              xLabels.map((xl) =>
                '<text x="' + xOf(xl.i).toFixed(1) + '" y="' + (H - 5) + '" text-anchor="middle" font-size="10.5" fill="var(--chart-axis)">' + xl.lbl + "</text>"
              ).join("") +
              '<rect class="ev-hit-rect" x="' + padL + '" y="' + topT + '" width="' + pw + '" height="' + (botB - topT) + '" fill="transparent" style="cursor:crosshair;"/>' +
            "</svg>" +
            '<div class="ev-tooltip" data-tt></div>' +
          "</div>" +
        "</div>"
      );
    }

    function bindChartHover(c) {
      const shell = root.querySelector(".ev-chart-shell");
      if (!shell) return;
      const svg = shell.querySelector(".ev-svg");
      const hit = shell.querySelector(".ev-hit-rect");
      const tt = shell.querySelector("[data-tt]");
      const xLine = shell.querySelector(".ev-xhair-line");
      const dotLive = shell.querySelector(".ev-xhair-live");
      const dotBench = shell.querySelector(".ev-xhair-bench");
      const dotShadow = shell.querySelector(".ev-xhair-shadow");
      const dotDd = shell.querySelector(".ev-xhair-dd");
      if (!svg || !hit || !tt || !xLine) return;

      const isDual = shell.dataset.chart === "dual";
      const W = 880;
      const H = isDual ? (expanded ? 440 : 396) : (expanded ? 420 : 300);
      const padL = 44, padR = 60, pw = W - padL - padR;
      const n = c.live.length;
      const xOf = (i) => padL + (i / (n - 1)) * pw;

      const allV = isDual ? c.live.concat(c.shadow, c.bench) : c.live.concat(c.bench);
      const minV = Math.floor((Math.min.apply(null, allV) - 1) / 5) * 5;
      const maxV = Math.ceil((Math.max.apply(null, allV) + 1.5) / 5) * 5;
      const span = Math.max(10, maxV - minV);

      const topT = isDual ? 10 : 14;
      const topB = isDual ? Math.round(H * 0.61) : (H - 24);
      const topH = topB - topT;
      const botT = topB + 24, botB = H - 22, botH = botB - botT;
      const yTop = (v) => topT + ((maxV - v) / span) * topH;
      const yBot = (v) => botT + ((0 - v) / 15) * botH;

      hit.addEventListener("mousemove", (e) => {
        const rect = svg.getBoundingClientRect();
        const ctm = svg.getScreenCTM();
        let relX;
        if (ctm) {
          const pt = svg.createSVGPoint();
          pt.x = e.clientX;
          pt.y = e.clientY;
          relX = pt.matrixTransform(ctm.inverse()).x;
        } else {
          relX = ((e.clientX - rect.left) / rect.width) * W;
        }
        const t = Math.max(0, Math.min(1, (relX - padL) / pw));
        const idx = Math.round(t * (n - 1));
        const cx = xOf(idx);

        xLine.setAttribute("x1", cx.toFixed(1));
        xLine.setAttribute("x2", cx.toFixed(1));
        xLine.setAttribute("visibility", "visible");

        if (dotLive) {
          dotLive.setAttribute("cx", cx.toFixed(1));
          dotLive.setAttribute("cy", yTop(c.live[idx]).toFixed(1));
          dotLive.setAttribute("visibility", "visible");
        }
        if (dotBench) {
          dotBench.setAttribute("cx", cx.toFixed(1));
          dotBench.setAttribute("cy", yTop(c.bench[idx]).toFixed(1));
          dotBench.setAttribute("visibility", "visible");
        }
        if (dotShadow && c.shadow) {
          dotShadow.setAttribute("cx", cx.toFixed(1));
          dotShadow.setAttribute("cy", yTop(c.shadow[idx]).toFixed(1));
          dotShadow.setAttribute("visibility", "visible");
        }
        if (dotDd && c.ddLive) {
          dotDd.setAttribute("cx", cx.toFixed(1));
          dotDd.setAttribute("cy", yBot(c.ddLive[idx]).toFixed(1));
          dotDd.setAttribute("visibility", "visible");
        }

        const alpha = c.live[idx] - c.bench[idx];
        tt.innerHTML =
          '<div class="ev-tt-date">' + c.dates[idx] + "</div>" +
          '<div class="ev-tt-row"><span>实盘净值</span><strong class="' + (c.live[idx] >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(c.live[idx]) + "</strong></div>" +
          (isDual ? '<div class="ev-tt-row"><span>纸面规则</span><strong class="ev-gold">' + fmtPct(c.shadow[idx]) + "</strong></div>" : "") +
          '<div class="ev-tt-row"><span>沪深 300</span><span>' + fmtPct(c.bench[idx]) + "</span></div>" +
          '<div class="ev-tt-row"><span>超额 α</span><strong class="' + (alpha >= 0 ? "ev-pos" : "ev-neg") + '">' + fmtPct(alpha) + "</strong></div>" +
          (isDual ? '<div class="ev-tt-row"><span>水下回撤</span><strong class="ev-neg">' + fmtDd(c.ddLive[idx]) + "</strong></div>" : "");

        const pxX = (cx / W) * rect.width;
        const placeLeft = pxX > rect.width * 0.66;
        tt.style.left = placeLeft ? Math.max(8, pxX - 182) + "px" : Math.min(rect.width - 178, pxX + 14) + "px";
        tt.classList.add("is-show");
      });

      hit.addEventListener("mouseleave", () => {
        xLine.setAttribute("visibility", "hidden");
        if (dotLive) dotLive.setAttribute("visibility", "hidden");
        if (dotBench) dotBench.setAttribute("visibility", "hidden");
        if (dotShadow) dotShadow.setAttribute("visibility", "hidden");
        if (dotDd) dotDd.setAttribute("visibility", "hidden");
        tt.classList.remove("is-show");
      });
    }

    function buildHeatGridHtml() {
      const months = ["01月","02月","03月","04月","05月","06月","07月","08月","09月","10月","11月","12月"];
      const hdrs = ["年份"].concat(months).concat(["全年", "超额 α"]);
      return (
        '<div class="ev-grid-card">' +
          '<div class="ev-grid-head">' +
            "<strong>月 / 年收益热力网格（稳定盈利检视）</strong>" +
            '<span>2026 正收益月 <strong>10 / 12</strong> · A 股红涨冷石青跌</span>' +
          "</div>" +
          '<table class="ev-heat-table">' +
            "<thead><tr>" + hdrs.map((h) => "<th>" + h + "</th>").join("") + "</tr></thead>" +
            "<tbody>" +
              DATA.all.heatYears.map((row) =>
                "<tr><td><strong>" + row.year + "</strong></td>" +
                row.cells.map((v) => {
                  const cls = v >= 2.2 ? "ev-heat-pos-hi" : v > 0 ? "ev-heat-pos" : v < 0 ? "ev-heat-neg" : "ev-heat-flat";
                  return '<td class="' + cls + '">' + (v > 0 ? "+" : "−") + Math.abs(v).toFixed(1) + "%</td>";
                }).join("") +
                '<td class="ev-pos"><strong>' + row.total + "</strong></td>" +
                '<td class="ev-pos">' + row.alpha + "</td></tr>"
              ).join("") +
            "</tbody>" +
          "</table>" +
        "</div>"
      );
    }

    function renderOverviewBooks() {
      return (
        '<div class="ev-books-intro">' +
          "<span>系统级拆解：只看三大账本谁在贡献收益、谁出现异常；点击任意账本进入单策略深度诊断。</span>" +
          '<button type="button" class="ev-link-btn" data-open-ledger="all">查看全盘成交台账 ↗</button>' +
        "</div>" +
        '<div class="ev-books-list">' +
          DATA.all.books.map((b) =>
            '<div class="ev-book-card">' +
              '<div class="ev-book-name">' +
                '<div style="display:flex;align-items:center;gap:6px;"><strong>' + escapeHtml(b.name) + '</strong><span class="ev-diag-tag ev-diag-tag--' + b.status.cls + '">' + b.status.label + "</span></div>" +
                "<span>资金占比 " + b.weight + "</span>" +
              "</div>" +
              '<div class="ev-book-bar-col">' +
                '<div class="ev-book-bar-meta"><span>' + escapeHtml(b.note) + '</span><span>收益贡献占比 ' + b.contribPct + "%</span></div>" +
                '<div class="ev-bar-track"><div class="ev-bar-fill ' + b.barCls + '" style="width:' + b.contribPct + '%;"></div></div>' +
              "</div>" +
              '<div class="ev-book-stat"><span>区间贡献</span><strong class="ev-pos">' + b.contrib + "</strong></div>" +
              '<div class="ev-book-stat"><span>最大回撤</span><strong class="ev-neg">' + b.dd + "</strong></div>" +
              '<div style="text-align:right;"><button type="button" class="ev-btn" data-jump-scope="' + b.id + '">进入诊断 →</button></div>' +
            "</div>"
          ).join("") +
        "</div>"
      );
    }

    function renderRotationDiag() {
      const d = DATA.rotation;
      const isFail = mode === "fail";
      const layers = d.diagLayers.map((l) => {
        if (isFail && l.id === "rule") {
          return Object.assign({}, l, { val: "+1.4%", valCls: "ev-warn", tag: { cls: "warn", label: "疑似走弱" }, desc: "近 3 月规则 α 明显收窄，需检查轮动阈值" });
        }
        return l;
      });

      let evHead = "";
      let evBody = "";

      if (diagLayer === "beta") {
        evHead = "<strong>① 市场与赛道分解</strong><span>排查是不是整体市场或特定行业逆风拖累</span>";
        evBody =
          '<table class="ev-table">' +
            '<thead><tr><th>ETF 标的</th><th>仓位</th><th class="ev-num">区间收益</th><th class="ev-num">最大回撤</th><th class="ev-num">跑赢沪深 300</th><th>状态</th><th class="ev-num">下钻</th></tr></thead>' +
            "<tbody>" +
              d.etfRows.map((r) =>
                "<tr>" +
                  "<td><strong>" + escapeHtml(r.name) + '</strong> <span class="ev-muted">' + r.code + "</span></td>" +
                  "<td>" + r.weight + "</td>" +
                  '<td class="ev-num ' + (r.ret.startsWith("+") ? "ev-pos" : "ev-neg") + '"><strong>' + r.ret + "</strong></td>" +
                  '<td class="ev-num ev-neg">' + r.dd + "</td>" +
                  '<td class="ev-num ' + (r.alpha.startsWith("+") ? "ev-pos" : "ev-neg") + '">' + r.alpha + "</td>" +
                  '<td class="ev-muted">' + escapeHtml(r.verdict) + "</td>" +
                  '<td class="ev-num"><button type="button" class="ev-link-btn" data-drill-etf="' + r.id + '">看趋势 ↗</button></td>' +
                "</tr>"
              ).join("") +
            "</tbody>" +
          "</table>";
      } else if (diagLayer === "rule") {
        const rc = d.ruleChecks.find((x) => x.id === ruleSub) || d.ruleChecks[0];
        evHead =
          '<div style="display:flex;align-items:center;gap:8px;"><strong>② 规则机制对照（同样本 A/B）</strong>' +
            '<div class="ev-seg" role="group">' +
              d.ruleChecks.map((x) =>
                '<button type="button" class="ev-seg-btn" data-rule-sub="' + x.id + '" aria-pressed="' + (x.id === rc.id) + '">' + x.label + "</button>"
              ).join("") +
            "</div>" +
          "</div>" +
          "<span>回答：纯按规则跑，这套机制本身还赚不赚钱？</span>";
        evBody =
          '<div class="ev-rule-cards">' +
            rc.cards.map((c) =>
              '<div class="ev-rule-card">' +
                '<div class="ev-rule-card-top"><span>' + c.k + '</span><strong class="' + c.cls + '">' + c.delta + "</strong></div>" +
                '<div class="ev-rule-card-val"><span class="ev-muted">' + c.ctrl + '</span><span>→ <strong>' + c.treat + "</strong></span></div>" +
              "</div>"
            ).join("") +
          "</div>" +
          '<table class="ev-table">' +
            '<thead><tr><th>时期</th><th>分歧样本</th><th>对照组（无该规则）</th><th>现行规则</th><th class="ev-num">规则净效应</th></tr></thead>' +
            "<tbody>" +
              rc.rows.map((r) =>
                "<tr>" +
                  "<td>" + r.date + "</td>" +
                  "<td><strong>" + escapeHtml(r.obj) + "</strong></td>" +
                  '<td class="ev-muted">' + escapeHtml(r.ctrl) + "</td>" +
                  "<td>" + escapeHtml(r.treat) + "</td>" +
                  '<td class="ev-num ' + (r.delta.startsWith("+") ? "ev-pos" : "ev-neg") + '"><strong>' + r.delta + "</strong></td>" +
                "</tr>"
              ).join("") +
            "</tbody>" +
          "</table>";
      } else {
        const isExec = diagLayer === "exec";
        const logs = isExec ? d.execLogs : d.judgeLogs;
        evHead =
          "<strong>" + (isExec ? "③ 被动执行摩擦明细（实盘 vs 纸面）" : "④ 主动主观判断明细（实盘 vs 纸面）") + "</strong>" +
          "<span>" + (isExec ? "排查漏单、延迟、滑点等纪律问题" : "检验主动偏离规则是帮了忙还是帮了倒忙") + "</span>";
        evBody =
          '<table class="ev-table">' +
            '<thead><tr><th>日期</th><th>标的</th><th>纸面规则应做</th><th>实盘实际动作</th><th class="ev-num">净影响</th><th>复盘与改进</th></tr></thead>' +
            "<tbody>" +
              logs.map((r, i) =>
                "<tr>" +
                  "<td>" + r.date + "</td>" +
                  "<td><strong>" + escapeHtml(r.target) + "</strong></td>" +
                  '<td class="ev-muted">' + escapeHtml(r.paper) + "</td>" +
                  "<td>" + escapeHtml(r.live) + "</td>" +
                  '<td class="ev-num ' + (r.delta >= 0 ? "ev-pos" : "ev-neg") + '"><strong>' + fmtPct(r.delta) + "</strong></td>" +
                  '<td class="ev-muted">' + escapeHtml(r.note) + ' <button type="button" class="ev-link-btn" data-review-log="' + (isExec ? "exec:" : "judge:") + i + '">记复盘 ↗</button></td>' +
                "</tr>"
              ).join("") +
            "</tbody>" +
          "</table>";
      }

      return (
        '<div class="ev-diag-head">' +
          '<span class="ev-diag-formula">拆解公式：<strong>实盘 +18.4%</strong> = 市场 β <strong>+9.2%</strong> + 规则 α <strong>+8.7%</strong> + 执行 <strong class="ev-neg">−0.8%</strong> + 判断 <strong class="ev-gold">+1.3%</strong></span>' +
          "<span>点击任意一层查看对应证据，锁定失效根因</span>" +
        "</div>" +
        '<div class="ev-diag-grid">' +
          layers.map((l) =>
            '<button type="button" class="ev-diag-card" data-diag="' + l.id + '" aria-selected="' + (diagLayer === l.id) + '">' +
              '<div class="ev-diag-top"><span class="ev-diag-step">' + l.step + '</span><span class="ev-diag-tag ev-diag-tag--' + l.tag.cls + '">' + l.tag.label + "</span></div>" +
              '<div class="ev-diag-val ' + l.valCls + '">' + l.val + "</div>" +
              '<div class="ev-diag-desc">' + l.desc + "</div>" +
            "</button>"
          ).join("") +
        "</div>" +
        '<div class="ev-evidence">' +
          '<div class="ev-evidence-bar">' + evHead + "</div>" +
          '<div class="ev-evidence-body">' + evBody + "</div>" +
        "</div>"
      );
    }

    function renderPlanned(d) {
      return (
        '<div class="ev-planned">' +
          '<div class="ev-planned-head">' +
            '<span class="ev-pill-verdict ev-pill-verdict--ok">' + escapeHtml(d.verdict) + "</span>" +
            '<span class="ev-planned-title">' + escapeHtml(d.title) + "</span>" +
          "</div>" +
          '<div class="ev-planned-sub">' + escapeHtml(d.sub) + "</div>" +
          '<div class="ev-planned-cols">' +
            '<div class="ev-planned-box ev-planned-box--hero">' +
              "<h4>" + escapeHtml(d.heroTitle) + "</h4>" +
              '<ul class="ev-planned-list">' + d.heroItems.map((it) => "<li>" + it + "</li>").join("") + "</ul>" +
            "</div>" +
            '<div class="ev-planned-box">' +
              "<h4>" + escapeHtml(d.diagTitle) + "</h4>" +
              '<ul class="ev-planned-list">' + d.diagItems.map((it) => "<li>" + it + "</li>").join("") + "</ul>" +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }

    function render() {
      root.dataset.stale = String(mode === "stale");
      root.dataset.viewMode = viewMode;
      root.classList.toggle("is-expanded", expanded);

      const isPlanned = scope === "breakout" || scope === "dividend";
      const isWarn = mode === "fail";

      const headHtml =
        '<header class="ev-head">' +
          '<div class="ev-tabs" role="tablist">' +
            '<button type="button" class="ev-tab" role="tab" data-scope="all" aria-selected="' + (scope === "all") + '">全盘总览</button>' +
            '<button type="button" class="ev-tab" role="tab" data-scope="rotation" aria-selected="' + (scope === "rotation") + '">策略 A · 周期轮动</button>' +
            '<button type="button" class="ev-tab" role="tab" data-scope="breakout" aria-selected="' + (scope === "breakout") + '">策略 B · 趋势突破 <span class="ev-tab-tag">规划</span></button>' +
            '<button type="button" class="ev-tab" role="tab" data-scope="dividend" aria-selected="' + (scope === "dividend") + '">策略 C · 永续红利 <span class="ev-tab-tag">规划</span></button>' +
          "</div>" +
          '<div class="ev-head-right">' +
            (!isPlanned
              ? '<div class="ev-seg" role="group">' +
                  '<button type="button" class="ev-seg-btn" data-range="ytd" aria-pressed="' + (range === "ytd") + '">本年</button>' +
                  '<button type="button" class="ev-seg-btn" data-range="all" aria-pressed="' + (range === "all") + '">近 2 年</button>' +
                "</div>"
              : "") +
            '<button type="button" class="ev-btn ev-btn--primary" data-review="1">写复盘 ↗</button>' +
          "</div>" +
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

      const c = getActiveCurves();
      let verdictHtml = "";
      let stageHtml = "";

      if (scope === "all") {
        verdictHtml =
          '<div class="ev-verdict-bar">' +
            '<div class="ev-verdict-left">' +
              '<span class="ev-pill-verdict ' + (isWarn ? "ev-pill-verdict--warn" : "ev-pill-verdict--ok") + '">' + (isWarn ? "警惕：观察回撤" : "系统有效") + "</span>" +
              '<div class="ev-hero-metrics">' +
                '<span class="ev-hm">累计 <strong class="ev-pos">' + c.totalStr + "</strong></span>" +
                '<span class="ev-hm ev-hm--sub">超额 α <strong class="ev-pos">' + c.alphaStr + "</strong></span>" +
                '<span class="ev-hm ev-hm--sub">最大回撤 <strong class="ev-neg">' + fmtDd(c.ddMin.val) + "</strong></span>" +
                '<span class="ev-hm ev-hm--sub">正收益 <strong>' + c.winStr + "</strong></span>" +
              "</div>" +
            "</div>" +
            '<div class="ev-verdict-right">' +
              '<div class="ev-view-tabs" role="tablist">' +
                '<button type="button" class="ev-view-tab" role="tab" data-view="main" aria-selected="' + (activeView === "main") + '">盈利曲线 &amp; 网格</button>' +
                '<button type="button" class="ev-view-tab" role="tab" data-view="books" aria-selected="' + (activeView === "books") + '">三账本健康度</button>' +
              "</div>" +
              (activeView === "main" ? '<button type="button" class="ev-btn" data-expand="1" title="放大走势图">' + (expanded ? "✕ 还原" : "⛶") + "</button>" : "") +
            "</div>" +
          "</div>";

        stageHtml = activeView === "books"
          ? renderOverviewBooks()
          : (buildOverviewChart(c) + (expanded ? "" : buildHeatGridHtml()));
      } else {
        verdictHtml =
          '<div class="ev-verdict-bar">' +
            '<div class="ev-verdict-left">' +
              '<span class="ev-pill-verdict ' + (isWarn ? "ev-pill-verdict--warn" : "ev-pill-verdict--ok") + '">' + (isWarn ? "警惕：规则 α 走弱" : "策略有效") + "</span>" +
              '<div class="ev-hero-metrics">' +
                '<span class="ev-hm">年化 <strong class="ev-pos">' + c.annStr + "</strong></span>" +
                '<span class="ev-hm">最大回撤 <strong class="ev-neg">' + fmtDd(c.ddMin.val) + "</strong></span>" +
                '<span class="ev-hm ev-hm--sub">卡玛 <strong>' + c.calmar + "</strong></span>" +
                '<span class="ev-hm ev-hm--sub">超额 α <strong class="ev-pos">' + c.alphaStr + "</strong></span>" +
              "</div>" +
            "</div>" +
            '<div class="ev-verdict-right">' +
              '<div class="ev-view-tabs" role="tablist">' +
                '<button type="button" class="ev-view-tab" role="tab" data-view="main" aria-selected="' + (activeView === "main") + '">收益 &amp; 回撤走势</button>' +
                '<button type="button" class="ev-view-tab" role="tab" data-view="diag" aria-selected="' + (activeView === "diag") + '">失效归因诊断</button>' +
              "</div>" +
              (activeView === "main" ? '<button type="button" class="ev-btn" data-expand="1" title="放大走势图">' + (expanded ? "✕ 还原" : "⛶") + "</button>" : "") +
            "</div>" +
          "</div>";

        stageHtml = activeView === "diag"
          ? renderRotationDiag()
          : (
              buildDualChart(c, DATA.rotation.ddRedline) +
              (expanded ? "" :
                '<div class="ev-health-bar">' +
                  '<div class="ev-health-checks">' +
                    '<span class="ev-hcheck"><span class="ev-hdot ev-hdot--ok"></span>年化 <strong>' + c.annStr + "</strong> ≥ 15% 目标</span>" +
                    '<span class="ev-hcheck"><span class="ev-hdot ev-hdot--ok"></span>回撤 <strong>' + fmtDd(c.ddMin.val) + "</strong> 未破 −12% 红线</span>" +
                    '<span class="ev-hcheck"><span class="ev-hdot ' + (isWarn ? "ev-hdot--warn" : "ev-hdot--ok") + '"></span>' + (isWarn ? "近 3 月规则 α 收窄，建议排查" : "规则纸面 <strong>" + c.shadowStr + "</strong> 仍稳赢基准") + "</span>" +
                  "</div>" +
                  '<button type="button" class="ev-link-btn" data-view="diag">若疑似失效，查 4 层归因 →</button>' +
                "</div>"
              )
            );
      }

      root.innerHTML =
        '<div class="ev-card">' +
          headHtml +
          verdictHtml +
          '<div class="ev-stage">' + stageHtml + "</div>" +
        "</div>";

      bindEvents();
      if (activeView === "main") bindChartHover(c);
    }

    function bindEvents() {
      root.querySelectorAll("[data-scope]").forEach((btn) => {
        btn.addEventListener("click", () => {
          scope = btn.dataset.scope;
          activeView = "main";
          expanded = false;
          render();
        });
      });

      root.querySelectorAll("[data-jump-scope]").forEach((btn) => {
        btn.addEventListener("click", () => {
          scope = btn.dataset.jumpScope;
          activeView = scope === "rotation" ? "diag" : "main";
          expanded = false;
          render();
        });
      });

      root.querySelectorAll("[data-range]").forEach((btn) => {
        btn.addEventListener("click", () => {
          range = btn.dataset.range;
          render();
        });
      });

      root.querySelectorAll("[data-view]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeView = btn.dataset.view;
          if (activeView !== "main") expanded = false;
          render();
        });
      });

      root.querySelectorAll("[data-diag]").forEach((btn) => {
        btn.addEventListener("click", () => {
          diagLayer = btn.dataset.diag;
          render();
        });
      });

      root.querySelectorAll("[data-rule-sub]").forEach((btn) => {
        btn.addEventListener("click", () => {
          ruleSub = btn.dataset.ruleSub;
          render();
        });
      });

      root.querySelectorAll("[data-expand]").forEach((btn) => {
        btn.addEventListener("click", () => {
          expanded = !expanded;
          render();
        });
      });

      root.querySelectorAll("[data-open-ledger]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (typeof opts.onOpenLedger === "function") opts.onOpenLedger(btn.dataset.openLedger);
        });
      });

      root.querySelectorAll("[data-drill-etf]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (typeof opts.onDrillEtf === "function") opts.onDrillEtf(btn.dataset.drillEtf);
        });
      });

      root.querySelectorAll("[data-review]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (typeof opts.onOpenReview === "function") {
            const c = scope === "all" || scope === "rotation" ? getActiveCurves() : null;
            opts.onOpenReview({
              scope,
              title: DATA[scope].title,
              ab: c ? { total: c.totalStr, beta: c.benchStr, alpha: c.alphaStr } : null,
              shadowFormula: scope === "rotation" ? DATA.rotation.shadowFormula : null
            });
          }
        });
      });

      root.querySelectorAll("[data-review-log]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (typeof opts.onOpenReview === "function") {
            const parts = btn.dataset.reviewLog.split(":");
            const list = parts[0] === "exec" ? DATA.rotation.execLogs : DATA.rotation.judgeLogs;
            const item = list[Number(parts[1])];
            opts.onOpenReview({
              scope: "rotation",
              title: DATA.rotation.title,
              ab: DATA.rotation.ab,
              shadowFormula: DATA.rotation.shadowFormula,
              focusItem: item
            });
          }
        });
      });
    }

    function onKeyDown(e) {
      if (e.key === "Escape" && expanded) {
        expanded = false;
        render();
      }
    }
    document.addEventListener("keydown", onKeyDown);

    render();

    return {
      setScope(s) { scope = s || "all"; activeView = "main"; expanded = false; render(); },
      setMode(m) { mode = m || "normal"; render(); },
      setViewMode(vm) { viewMode = vm || "example"; render(); },
      destroy() { document.removeEventListener("keydown", onKeyDown); }
    };
  }

  window.PPBModules.strategyEvalHub = { mount };
})();

/* 04 对象详情 · 演示用波段划分引擎（通用教科书 ZigZag 演示内核 · 零 DOM 依赖）
 * 暴露：window.PPBModules.detailTrendEngine
 * 说明：
 * 1. 保留公开市场历史日频行情样本（real-etf-data.js：银行 516310 / 芯片 516350 / 医药龙头 512010）以呈现真实平滑走势，
 *    其余演示标的采用确定性模拟曲线；
 * 2. 使用通用教科书式 ZigZag 拐点识别（演示阈值 ±15%）生成波段顶底与月度观察点，仅用于前端交互与可视化演示，
 *    不包含任何真实交易策略算法、实盘阈值或持仓风控规则。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const DATA_AS_OF = "2026-12-10";
  const DEFAULT_THRESHOLD = 0.15;

  /* 10 大行业/资产分组定义（演示用公开 ETF 分类） */
  const TRACKS = [
    { id: "fin", nameEx: "金融地产", nameAbs: "分组 01 · 金融权重" },
    { id: "consumer", nameEx: "消费", nameAbs: "分组 02 · 稳定内需" },
    { id: "health", nameEx: "医药", nameAbs: "分组 03 · 周期防守" },
    { id: "tech", nameEx: "科技", nameAbs: "分组 04 · 高弹成长" },
    { id: "overseas", nameEx: "海外综合", nameAbs: "分组 05 · 跨境权益" },
    { id: "gold", nameEx: "贵金属", nameAbs: "分组 06 · 避险商品" },
    { id: "resource", nameEx: "资源", nameAbs: "分组 07 · 资源周期" },
    { id: "newenergy", nameEx: "新能源", nameAbs: "分组 08 · 景气制造" },
    { id: "broad", nameEx: "宽基", nameAbs: "分组 09 · 宽基核心" },
    { id: "fixed", nameEx: "红利低波", nameAbs: "分组 10 · 红利低波" }
  ];

  /* 旧版演示代码兼容映射（避免历史链接失效） */
  const LEGACY_ID_MAP = {
    "512480": "516350",
    "513130": "159741",
    "512890": "561580",
    "518880": "518850",
    "513100": "159696",
    "562500": "515000"
  };

  /* 25 只公开 ETF 演示目录（每个对象固定单一基准口径：跟踪指数 或 ETF复权） */
  const ETF_CATALOG = [
    /* 1. 金融地产 (3) */
    {
      id: "516310", code: "516310.SH", nameEx: "银行", nameAbs: "对象 #01 · 行情样本 A",
      trackId: "fin", indexName: "中证银行指数 (399986.SZ)", indexBase: 3774, navBase: 0.994,
      defaultSource: "index", navStartIdx: 0, navListDate: "2021-05-28", noise: 0.012, seed: 631,
      anchors: [1.00, 1.48, 1.24, 1.72, 1.38, 1.85, 1.46, 2.24, 1.76, 2.18, 2.13]
    },
    {
      id: "515010", code: "515010.SH", nameEx: "券商", nameAbs: "对象 #02 · 金融权重 B",
      trackId: "fin", indexName: "中证全指证券 (399975.SZ)", indexBase: 860, navBase: 1.12,
      defaultSource: "index", navStartIdx: 0, noise: 0.024, seed: 501,
      anchors: [1.00, 0.72, 0.94, 0.71, 0.96, 0.72, 1.18, 0.85, 1.16, 0.89, 0.92]
    },
    {
      id: "512200", code: "512200.SH", nameEx: "房地产", nameAbs: "对象 #03 · 金融权重 C",
      trackId: "fin", indexName: "中证全指房地产 (931775.CSI)", indexBase: 4120, navBase: 1.09,
      defaultSource: "index", navStartIdx: 0, noise: 0.023, seed: 220,
      anchors: [1.00, 0.75, 0.96, 0.64, 0.78, 0.46, 0.66, 0.50, 0.68, 0.52, 0.57]
    },

    /* 2. 消费 (3) */
    {
      id: "510150", code: "510150.SH", nameEx: "消费综合", nameAbs: "对象 #04 · 稳定内需 A",
      trackId: "consumer", indexName: "上证消费80 (000069.SH)", indexBase: 6180, navBase: 0.52,
      defaultSource: "index", navStartIdx: 0, noise: 0.017, seed: 150,
      anchors: [1.00, 0.76, 0.96, 0.71, 0.88, 0.64, 0.84, 0.68, 0.86, 0.67, 0.76]
    },
    {
      id: "159996", code: "159996.SZ", nameEx: "家电", nameAbs: "对象 #05 · 稳定内需 B",
      trackId: "consumer", indexName: "中证家用电器 (930697.CSI)", indexBase: 14200, navBase: 1.42,
      defaultSource: "index", navStartIdx: 0, noise: 0.016, seed: 996,
      anchors: [1.00, 0.78, 0.96, 0.75, 0.98, 0.84, 1.14, 0.92, 1.24, 0.97, 1.05]
    },
    {
      id: "512690", code: "512690.SH", nameEx: "白酒", nameAbs: "对象 #06 · 稳定内需 C",
      trackId: "consumer", indexName: "中证酒指数 (399987.SZ)", indexBase: 7620, navBase: 0.485,
      defaultSource: "index", navStartIdx: 0, noise: 0.019, seed: 269,
      anchors: [1.00, 0.73, 0.95, 0.68, 0.86, 0.61, 0.78, 0.55, 0.79, 0.56, 0.70]
    },

    /* 3. 医药 (3) */
    {
      id: "512010", code: "512010.SH", nameEx: "医药龙头", nameAbs: "对象 #07 · 行情样本 B",
      trackId: "health", indexName: "沪深300医药 (000913.SH)", indexBase: 5231, navBase: 0.876,
      defaultSource: "index", navStartIdx: 0, navListDate: "2014-08-07", noise: 0.019, seed: 201,
      anchors: [1.00, 0.71, 0.92, 0.66, 0.84, 0.55, 0.72, 0.56, 0.81, 0.62, 0.76]
    },
    {
      id: "512290", code: "512290.SH", nameEx: "生物医药", nameAbs: "对象 #08 · 周期防守 B",
      trackId: "health", indexName: "中证生物医药 (930726.CSI)", indexBase: 3890, navBase: 0.992,
      defaultSource: "index", navStartIdx: 0, noise: 0.021, seed: 229,
      anchors: [1.00, 0.69, 0.88, 0.64, 0.81, 0.54, 0.68, 0.52, 0.82, 0.64, 0.74]
    },
    {
      id: "560080", code: "560080.SH", nameEx: "中药", nameAbs: "对象 #09 · 周期防守 C",
      trackId: "health", indexName: "中证中药指数 (930641.CSI)", indexBase: 11200, navBase: 0.978,
      defaultSource: "index", navStartIdx: 95, navListDate: "2023-11-15", noise: 0.016, seed: 608,
      anchors: [1.00, 0.80, 1.05, 0.79, 1.08, 0.82, 1.02, 0.74, 0.96, 0.76, 0.85]
    },

    /* 4. 科技 (3) */
    {
      id: "515000", code: "515000.SH", nameEx: "科技龙头", nameAbs: "对象 #10 · 高弹成长 A",
      trackId: "tech", indexName: "中证科技龙头 (931087.CSI)", indexBase: 4120, navBase: 0.955,
      defaultSource: "index", navStartIdx: 0, noise: 0.022, seed: 500,
      anchors: [1.00, 0.70, 0.96, 0.72, 1.04, 0.68, 0.91, 0.71, 1.15, 0.82, 0.93]
    },
    {
      id: "516350", code: "516350.SH", nameEx: "芯片", nameAbs: "对象 #11 · 行情样本 C",
      trackId: "tech", indexName: "中证芯片产业 (H30007.CSI)", indexBase: 1000, navBase: 1.012,
      defaultSource: "index", navStartIdx: 0, navListDate: "2021-12-23", noise: 0.025, seed: 635,
      anchors: [1.00, 0.66, 0.92, 0.64, 0.89, 0.56, 0.78, 0.60, 1.08, 0.79, 1.24]
    },
    {
      id: "159998", code: "159998.SZ", nameEx: "计算机", nameAbs: "对象 #12 · 高弹成长 C",
      trackId: "tech", indexName: "中证计算机 (930651.CSI)", indexBase: 4650, navBase: 0.849,
      defaultSource: "index", navStartIdx: 0, noise: 0.024, seed: 998,
      anchors: [1.00, 0.68, 0.94, 0.68, 1.14, 0.76, 1.02, 0.72, 1.18, 0.79, 0.92]
    },

    /* 5. 海外综合 (3) */
    {
      id: "513500", code: "513500.SH", nameEx: "标普", nameAbs: "对象 #13 · 跨境权益 A",
      trackId: "overseas", indexName: "ETF复权 (标普500)", indexBase: 4520, navBase: 1.72,
      defaultSource: "nav", navStartIdx: 0, noise: 0.013, seed: 350,
      anchors: [1.00, 0.78, 0.90, 0.76, 1.02, 0.92, 1.22, 1.08, 1.36, 1.18, 1.48]
    },
    {
      id: "159696", code: "159696.SZ", nameEx: "纳指", nameAbs: "对象 #14 · 跨境权益 B",
      trackId: "overseas", indexName: "ETF复权 (纳斯达克100)", indexBase: 14800, navBase: 1.16,
      defaultSource: "nav", navStartIdx: 0, noise: 0.015, seed: 696,
      anchors: [1.00, 0.71, 0.86, 0.68, 0.98, 0.89, 1.20, 1.06, 1.42, 1.24, 1.70]
    },
    {
      id: "513880", code: "513880.SH", nameEx: "日经", nameAbs: "对象 #15 · 跨境权益 C",
      trackId: "overseas", indexName: "ETF复权 (日经225)", indexBase: 28500, navBase: 1.42,
      defaultSource: "nav", navStartIdx: 0, noise: 0.016, seed: 388,
      anchors: [1.00, 0.88, 1.04, 0.92, 1.18, 1.06, 1.36, 1.12, 1.54, 1.22, 1.26]
    },

    /* 6. 贵金属 (1) */
    {
      id: "518850", code: "518850.SH", nameEx: "黄金", nameAbs: "对象 #16 · 避险商品 A",
      trackId: "gold", indexName: "ETF复权 (黄金)", indexBase: 374, navBase: 4.55,
      defaultSource: "nav", navStartIdx: 0, noise: 0.011, seed: 885,
      anchors: [1.00, 1.08, 1.02, 1.16, 1.28, 1.42, 1.62, 1.48, 1.88, 1.50, 1.61]
    },

    /* 7. 资源 (2) */
    {
      id: "515220", code: "515220.SH", nameEx: "煤炭", nameAbs: "对象 #17 · 资源周期 A",
      trackId: "resource", indexName: "中证煤炭指数 (399998.SZ)", indexBase: 2680, navBase: 1.174,
      defaultSource: "index", navStartIdx: 0, noise: 0.017, seed: 522,
      anchors: [1.00, 1.26, 0.98, 1.28, 1.04, 1.38, 1.54, 1.18, 1.46, 1.22, 1.32]
    },
    {
      id: "512400", code: "512400.SH", nameEx: "有色", nameAbs: "对象 #18 · 资源周期 B",
      trackId: "resource", indexName: "中证有色金属 (000819.SH)", indexBase: 5620, navBase: 1.343,
      defaultSource: "index", navStartIdx: 0, noise: 0.021, seed: 240,
      anchors: [1.00, 0.78, 1.04, 0.80, 0.98, 0.76, 1.08, 0.82, 1.16, 0.88, 0.97]
    },

    /* 8. 新能源 (2) */
    {
      id: "516160", code: "516160.SH", nameEx: "新能源", nameAbs: "对象 #19 · 景气制造 A",
      trackId: "newenergy", indexName: "中证新能源 (399808.SZ)", indexBase: 4860, navBase: 1.834,
      defaultSource: "index", navStartIdx: 0, noise: 0.023, seed: 616,
      anchors: [1.00, 0.66, 0.98, 0.68, 0.84, 0.54, 0.68, 0.48, 0.78, 0.56, 0.59]
    },
    {
      id: "159715", code: "159715.SZ", nameEx: "稀土", nameAbs: "对象 #20 · 景气制造 B",
      trackId: "newenergy", indexName: "中证稀土产业 (930598.CSI)", indexBase: 2450, navBase: 0.923,
      defaultSource: "index", navStartIdx: 0, noise: 0.024, seed: 715,
      anchors: [1.00, 0.70, 1.02, 0.72, 0.90, 0.58, 0.74, 0.54, 0.88, 0.62, 0.69]
    },

    /* 9. 宽基 (3) */
    {
      id: "512100", code: "512100.SH", nameEx: "中证1000", nameAbs: "对象 #21 · 宽基核心 A",
      trackId: "broad", indexName: "中证1000指数 (000852.SH)", indexBase: 7180, navBase: 2.518,
      defaultSource: "index", navStartIdx: 0, noise: 0.019, seed: 210,
      anchors: [1.00, 0.73, 0.92, 0.75, 0.94, 0.62, 0.84, 0.70, 1.08, 0.80, 0.89]
    },
    {
      id: "513600", code: "513600.SH", nameEx: "恒生指数", nameAbs: "对象 #22 · 宽基核心 B",
      trackId: "broad", indexName: "ETF复权 (恒生指数)", indexBase: 23400, navBase: 2.436,
      defaultSource: "nav", navStartIdx: 0, noise: 0.021, seed: 360,
      anchors: [1.00, 0.72, 0.90, 0.64, 0.88, 0.66, 0.84, 0.68, 0.98, 0.76, 0.78]
    },
    {
      id: "159741", code: "159741.SZ", nameEx: "恒生科技", nameAbs: "对象 #23 · 宽基核心 C",
      trackId: "broad", indexName: "ETF复权 (恒生科技)", indexBase: 5640, navBase: 0.443,
      defaultSource: "nav", navStartIdx: 0, noise: 0.026, seed: 741,
      anchors: [1.00, 0.62, 0.88, 0.52, 0.84, 0.58, 0.74, 0.56, 0.96, 0.70, 0.74]
    },

    /* 10. 红利低波 (2) */
    {
      id: "561580", code: "561580.SH", nameEx: "央企红利", nameAbs: "对象 #24 · 红利低波 A",
      trackId: "fixed", indexName: "中证央企红利 (000825.CSI)", indexBase: 2420, navBase: 0.88,
      defaultSource: "index", navStartIdx: 42, navListDate: "2023-05-15", noise: 0.012, seed: 615,
      anchors: [1.00, 0.86, 1.08, 0.92, 1.16, 0.96, 1.28, 1.06, 1.38, 1.14, 1.47]
    },
    {
      id: "511380", code: "511380.SH", nameEx: "中证转债", nameAbs: "对象 #25 · 红利低波 B",
      trackId: "fixed", indexName: "ETF复权 (中证转债)", indexBase: 412, navBase: 11.4,
      defaultSource: "nav", navStartIdx: 0, noise: 0.009, seed: 138,
      anchors: [1.00, 0.90, 1.04, 0.95, 1.06, 0.88, 1.10, 1.02, 1.22, 0.98, 1.02]
    }
  ];

  /* 确定性伪随机生成器（用于未导入历史日频的其余演示标的） */
  function createRng(seed) {
    let s = (seed * 9301 + 49297) % 233280;
    return function () {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
  }

  /* 演示标的日期序列：2022-01-04 至 2026-12-10 周频交易日 */
  const DATES = (function buildDates() {
    const out = [];
    const start = new Date(2022, 0, 4);
    const end = new Date(2026, 11, 10);
    const cur = new Date(start.getTime());
    while (cur <= end) {
      const y = cur.getFullYear();
      const m = String(cur.getMonth() + 1).padStart(2, "0");
      const d = String(cur.getDate()).padStart(2, "0");
      out.push(y + "-" + m + "-" + d);
      cur.setDate(cur.getDate() + 7);
    }
    if (out[out.length - 1] !== DATA_AS_OF) out[out.length - 1] = DATA_AS_OF;
    return out;
  })();

  function approxTradingDays(d1, d2) {
    const t1 = new Date(d1 + "T00:00:00").getTime();
    const t2 = new Date(d2 + "T00:00:00").getTime();
    const calDays = Math.max(0, Math.round((t2 - t1) / 86400000));
    return Math.max(1, Math.round(calDays * (5 / 7)));
  }

  function median(arr) {
    if (!arr.length) return null;
    const sorted = arr.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function hasRealData(etfId) {
    const real = window.PPBModules.detailRealEtfData;
    return Boolean(real && real[etfId] && real[etfId].rows && real[etfId].rows.length > 10);
  }

  /* 读取公开市场历史日频样本或生成演示曲线并缓存 */
  const rawSeriesCache = {};
  function getRawSeries(etf) {
    if (rawSeriesCache[etf.id]) return rawSeriesCache[etf.id];

    const realPkg = window.PPBModules.detailRealEtfData && window.PPBModules.detailRealEtfData[etf.id];
    if (realPkg && realPkg.rows && realPkg.rows.length) {
      const rows = realPkg.rows.map((item) => ({
        date: item[0],
        indexPrice: item[1],
        navPrice: item[2],
        rawEtfPrice: item[3]
      }));
      rawSeriesCache[etf.id] = rows;
      return rows;
    }

    const rng = createRng(etf.seed);
    const n = DATES.length;
    const anchors = etf.anchors;
    const segCount = anchors.length - 1;
    const rows = [];
    let driftNav = 1.0;

    for (let i = 0; i < n; i++) {
      const pos = (i / (n - 1)) * segCount;
      const seg = Math.min(segCount - 1, Math.floor(pos));
      const t = pos - seg;
      const smooth = (1 - Math.cos(t * Math.PI)) / 2;
      let rel = anchors[seg] + (anchors[seg + 1] - anchors[seg]) * smooth;
      const edgeWeight = Math.sin(t * Math.PI);
      const jitter = (rng() - 0.5) * 2 * etf.noise * (0.25 + 0.75 * edgeWeight);
      if (i > 0 && i < n - 1) rel = Math.max(0.22, rel * (1 + jitter));

      driftNav *= 1 + (0.00014 + (rng() - 0.5) * 0.002);
      const indexPrice = Number((etf.indexBase * rel).toFixed(2));
      const hasNav = i >= (etf.navStartIdx || 0);
      const navPrice = hasNav ? Number((etf.navBase * rel * driftNav).toFixed(4)) : null;

      rows.push({
        date: DATES[i],
        indexPrice,
        navPrice,
        rawEtfPrice: navPrice
      });
    }
    rawSeriesCache[etf.id] = rows;
    return rows;
  }

  /* 通用教科书式 ZigZag 拐点识别（仅用于 UI 趋势可视化演示，实际生产环境由后端算法下发） */
  function computeZigZagDemo(etf, source, thresholdPct) {
    const R = typeof thresholdPct === "number" ? thresholdPct : DEFAULT_THRESHOLD;
    const useSource = source === "nav" ? "nav" : "index";
    const isReal = hasRealData(etf.id);
    const raw = getRawSeries(etf);

    const activeRaw = raw.filter((r) => (useSource === "nav" ? r.navPrice !== null : r.indexPrice !== null));
    if (!activeRaw.length) return null;

    const p0 = useSource === "nav" ? activeRaw[0].navPrice : activeRaw[0].indexPrice;

    let dir = 0; // 0 = 下行段, 1 = 上行段
    let swingHigh = p0;
    let swingHighIdx = 0;
    let swingLow = p0;
    let swingLowIdx = 0;

    let waveStartIdx = 0;
    let waveSeq = 1;

    const rows = [];
    const confirmedWaves = [];

    for (let i = 0; i < activeRaw.length; i++) {
      const r = activeRaw[i];
      const price = useSource === "nav" ? r.navPrice : r.indexPrice;

      let confirmSignal = null;
      let confirmedExtDate = null;
      let confirmedExtPrice = null;

      if (i > 0) {
        const prevDir = dir;
        const prevHigh = swingHigh;
        const prevHighIdx = swingHighIdx;
        const prevLow = swingLow;
        const prevLowIdx = swingLowIdx;

        if (prevDir === 1) {
          if (price >= prevHigh) {
            swingHigh = price;
            swingHighIdx = i;
          } else if (price <= prevHigh * (1 - R)) {
            dir = 0;
            swingLow = price;
            swingLowIdx = i;
            confirmSignal = "top_confirmed";
            confirmedExtDate = activeRaw[prevHighIdx].date;
            confirmedExtPrice = prevHigh;
            const startRow = activeRaw[waveStartIdx];
            const startPrice = useSource === "nav" ? startRow.navPrice : startRow.indexPrice;
            confirmedWaves.push({
              id: "W" + String(waveSeq).padStart(2, "0"),
              seq: waveSeq,
              dir: "up",
              ongoing: false,
              startIdx: waveStartIdx,
              startDate: startRow.date,
              startPrice,
              endIdx: prevHighIdx,
              endDate: confirmedExtDate,
              endPrice: confirmedExtPrice,
              confirmIdx: i,
              confirmDate: r.date,
              confirmPrice: price,
              returnPct: (confirmedExtPrice - startPrice) / startPrice,
              tradingDays: isReal ? Math.max(1, prevHighIdx - waveStartIdx) : approxTradingDays(startRow.date, confirmedExtDate),
              lagDays: isReal ? Math.max(1, i - prevHighIdx) : approxTradingDays(confirmedExtDate, r.date)
            });
            waveSeq += 1;
            waveStartIdx = prevHighIdx;
          }
        } else {
          if (price <= prevLow) {
            swingLow = price;
            swingLowIdx = i;
          } else if (price >= prevLow * (1 + R)) {
            dir = 1;
            swingHigh = price;
            swingHighIdx = i;
            confirmSignal = "bottom_confirmed";
            confirmedExtDate = activeRaw[prevLowIdx].date;
            confirmedExtPrice = prevLow;
            const startRow = activeRaw[waveStartIdx];
            const startPrice = useSource === "nav" ? startRow.navPrice : startRow.indexPrice;
            confirmedWaves.push({
              id: "W" + String(waveSeq).padStart(2, "0"),
              seq: waveSeq,
              dir: "down",
              ongoing: false,
              startIdx: waveStartIdx,
              startDate: startRow.date,
              startPrice,
              endIdx: prevLowIdx,
              endDate: confirmedExtDate,
              endPrice: confirmedExtPrice,
              confirmIdx: i,
              confirmDate: r.date,
              confirmPrice: price,
              returnPct: (confirmedExtPrice - startPrice) / startPrice,
              tradingDays: isReal ? Math.max(1, prevLowIdx - waveStartIdx) : approxTradingDays(startRow.date, confirmedExtDate),
              lagDays: isReal ? Math.max(1, i - prevLowIdx) : approxTradingDays(confirmedExtDate, r.date)
            });
            waveSeq += 1;
            waveStartIdx = prevLowIdx;
          }
        }
      }

      const state = dir === 1 ? "up" : "down";
      const curExtPrice = dir === 1 ? swingHigh : swingLow;
      const curExtIdx = dir === 1 ? swingHighIdx : swingLowIdx;
      const pctFromExt = curExtPrice > 0 ? (price - curExtPrice) / curExtPrice : 0;
      const pctFromLow = swingLow > 0 ? (price - swingLow) / swingLow : 0;

      rows.push({
        idx: i,
        date: r.date,
        indexPrice: r.indexPrice,
        navPrice: r.navPrice,
        rawEtfPrice: r.rawEtfPrice,
        price,
        state,
        inUpSwing: dir === 1,
        swingHigh,
        swingLow,
        pctFromLow,
        extPrice: curExtPrice,
        extDate: activeRaw[curExtIdx].date,
        pctFromExt,
        confirmSignal,
        confirmedExtDate,
        confirmedExtPrice,
        waveNo: "W" + String(waveSeq).padStart(2, "0")
      });
    }

    /* 标记上行阶段内的月度观察节点（仅用于图表点位交互演示） */
    let prevYm = "";
    const monthMarkers = [];
    rows.forEach((r) => {
      const ym = r.date.slice(0, 7);
      const isMonthStart = ym !== prevYm;
      if (isMonthStart) prevYm = ym;
      const isMarker = isMonthStart && r.inUpSwing;
      r.isMonthStart = isMonthStart;
      r.isMonthMarker = isMarker;
      if (isMarker) monthMarkers.push(r);
    });

    const lastIdx = activeRaw.length - 1;
    const lastRow = rows[lastIdx];
    const curStartRow = activeRaw[waveStartIdx];
    const curStartPrice = useSource === "nav" ? curStartRow.navPrice : curStartRow.indexPrice;
    const curExtIdx = dir === 1 ? swingHighIdx : swingLowIdx;
    const curExtPrice = dir === 1 ? swingHigh : swingLow;

    const ongoingWave = {
      id: "W" + String(waveSeq).padStart(2, "0"),
      seq: waveSeq,
      dir: dir === 1 ? "up" : "down",
      ongoing: true,
      startIdx: waveStartIdx,
      startDate: curStartRow.date,
      startPrice: curStartPrice,
      endIdx: lastIdx,
      endDate: lastRow.date,
      endPrice: lastRow.price,
      extIdx: curExtIdx,
      extDate: activeRaw[curExtIdx].date,
      extPrice: curExtPrice,
      confirmIdx: null,
      confirmDate: null,
      confirmPrice: null,
      returnPct: (lastRow.price - curStartPrice) / curStartPrice,
      tradingDays: isReal ? Math.max(1, lastIdx - waveStartIdx) : approxTradingDays(curStartRow.date, lastRow.date),
      lagDays: null
    };

    const allWaves = confirmedWaves.concat([ongoingWave]);

    const state = dir === 1 ? "up" : "down";
    const triggerPrice = dir === 1 ? swingHigh * (1 - R) : swingLow * (1 + R);
    const absMove = Math.abs(lastRow.pctFromExt);
    const remainToTriggerPct = Math.max(0, R - absMove);
    const progressPct = Math.min(100, (absMove / R) * 100);
    const isNearReversal = remainToTriggerPct <= 0.04;

    const upWaves = confirmedWaves.filter((w) => w.dir === "up");
    const downWaves = confirmedWaves.filter((w) => w.dir === "down");
    const avgLagDays = confirmedWaves.length
      ? Math.round(confirmedWaves.reduce((s, w) => s + w.lagDays, 0) / confirmedWaves.length)
      : null;

    const stats = {
      confirmedCount: confirmedWaves.length,
      upCount: upWaves.length,
      downCount: downWaves.length,
      upMedianRet: median(upWaves.map((w) => w.returnPct)),
      upMedianDays: median(upWaves.map((w) => w.tradingDays)),
      downMedianRet: median(downWaves.map((w) => w.returnPct)),
      downMedianDays: median(downWaves.map((w) => w.tradingDays)),
      avgLagDays,
      ongoingDays: ongoingWave.tradingDays,
      ongoingRet: ongoingWave.returnPct,
      markerCount: monthMarkers.length,
      shortHistory: useSource === "nav" && confirmedWaves.length < 3
    };

    const track = TRACKS.find((t) => t.id === etf.trackId) || TRACKS[0];

    return {
      etf,
      track,
      isRealData: isReal,
      source: useSource,
      thresholdPct: R,
      dataAsOf: lastRow.date || DATA_AS_OF,
      decimals: useSource === "nav" ? 4 : 2,
      rows,
      monthMarkers,
      confirmedWaves,
      ongoingWave,
      waves: allWaves,
      stats,
      current: {
        state,
        inUpSwing: lastRow.inUpSwing,
        pctFromLow: lastRow.pctFromLow,
        swingHigh: lastRow.swingHigh,
        swingLow: lastRow.swingLow,
        price: lastRow.price,
        rawEtfPrice: lastRow.rawEtfPrice,
        date: lastRow.date,
        extPrice: curExtPrice,
        extDate: activeRaw[curExtIdx].date,
        pctFromExt: lastRow.pctFromExt,
        triggerPrice,
        remainToTriggerPct,
        progressPct,
        isNearReversal,
        waveNo: ongoingWave.id
      }
    };
  }

  function resolveId(etfId) {
    if (!etfId) return ETF_CATALOG[0].id;
    const mapped = LEGACY_ID_MAP[etfId] || etfId;
    return ETF_CATALOG.some((e) => e.id === mapped) ? mapped : ETF_CATALOG[0].id;
  }

  function createStore() {
    const catalog = ETF_CATALOG.map((e) => Object.assign({}, e, { enabled: true }));
    const sourceMap = {};
    catalog.forEach((e) => {
      sourceMap[e.id] = e.defaultSource || "index";
    });
    let threshold = DEFAULT_THRESHOLD;
    let computedCache = {};

    function resolveStoreId(etfId) {
      if (!etfId) return (catalog.find((e) => e.enabled) || catalog[0]).id;
      const mapped = LEGACY_ID_MAP[etfId] || etfId;
      return catalog.some((e) => e.id === mapped) ? mapped : (catalog.find((e) => e.enabled) || catalog[0]).id;
    }

    function getThreshold() {
      return threshold;
    }

    function setThreshold(pct) {
      const next = Math.max(0.05, Math.min(0.35, Number(pct) || DEFAULT_THRESHOLD));
      threshold = Number(next.toFixed(3));
      computedCache = {};
      return threshold;
    }

    function getSource(etfId) {
      const id = resolveStoreId(etfId);
      return sourceMap[id] || "index";
    }

    function setSource(etfId, nextSource) {
      const id = resolveStoreId(etfId);
      const s = nextSource === "nav" ? "nav" : "index";
      sourceMap[id] = s;
      const target = catalog.find((e) => e.id === id);
      if (target) target.defaultSource = s;
      delete computedCache[id + ":index"];
      delete computedCache[id + ":nav"];
      return compute(id);
    }

    function getTracks() {
      return TRACKS.map((t) => Object.assign({}, t));
    }

    function addTrack(nameEx) {
      const clean = String(nameEx || "").trim();
      if (!clean) return { ok: false, error: "请输入新赛道名称" };
      if (clean.length > 16) return { ok: false, error: "赛道名称不超过 16 字" };
      if (TRACKS.some((t) => t.nameEx === clean)) return { ok: false, error: "赛道「" + clean + "」已存在" };
      const id = "trk_" + Date.now().toString(36).slice(-4) + "_" + (TRACKS.length + 1);
      const seq = String(TRACKS.length + 1).padStart(2, "0");
      const item = { id, nameEx: clean, nameAbs: "分组 " + seq + " · " + clean };
      TRACKS.push(item);
      computedCache = {};
      return { ok: true, item: Object.assign({}, item) };
    }

    function renameTrack(trackId, nextName) {
      const target = TRACKS.find((t) => t.id === trackId);
      if (!target) return { ok: false, error: "未找到该赛道" };
      const clean = String(nextName || "").trim();
      if (!clean) return { ok: false, error: "赛道名称不能为空" };
      if (clean.length > 16) return { ok: false, error: "赛道名称不超过 16 字" };
      if (TRACKS.some((t) => t.id !== trackId && t.nameEx === clean)) {
        return { ok: false, error: "赛道「" + clean + "」已存在" };
      }
      const oldName = target.nameEx;
      if (oldName === clean) return { ok: true, unchanged: true, oldName, item: Object.assign({}, target) };
      target.nameEx = clean;
      const prefix = (target.nameAbs || "").split(" · ")[0] || "分组";
      target.nameAbs = prefix + " · " + clean;
      computedCache = {};
      return { ok: true, oldName, item: Object.assign({}, target) };
    }

    function deleteTrack(trackId) {
      const idx = TRACKS.findIndex((t) => t.id === trackId);
      if (idx === -1) return { ok: false, error: "未找到该赛道" };
      const count = catalog.filter((e) => e.trackId === trackId).length;
      if (count > 0) {
        return { ok: false, error: "该赛道下仍有 " + count + " 只标的，请先将其移至其他赛道后再删除" };
      }
      const removed = TRACKS.splice(idx, 1)[0];
      computedCache = {};
      return { ok: true, removed };
    }

    function getCatalog() {
      return catalog.map((e) => Object.assign({}, e, { source: sourceMap[e.id] || e.defaultSource || "index" }));
    }

    function setEtfEnabled(etfId, enabled) {
      const target = catalog.find((e) => e.id === resolveStoreId(etfId));
      if (!target) return false;
      target.enabled = Boolean(enabled);
      return true;
    }

    function replaceEtf(etfId, patch) {
      const idx = catalog.findIndex((e) => e.id === resolveStoreId(etfId));
      if (idx === -1) return null;
      const old = catalog[idx];
      const p = patch || {};
      const nextCode = String(p.code || old.code).trim().toUpperCase();
      const nextId = nextCode.replace(/\.(SH|SZ)$/i, "") || old.id;
      const nextSrc = p.defaultSource === "nav" ? "nav" : (p.defaultSource === "index" ? "index" : (sourceMap[old.id] || old.defaultSource || "index"));
      const updated = Object.assign({}, old, {
        id: nextId,
        code: nextCode.includes(".") ? nextCode : (nextId + (nextId.startsWith("15") ? ".SZ" : ".SH")),
        nameEx: String(p.nameEx || old.nameEx).trim() || old.nameEx,
        trackId: TRACKS.some((t) => t.id === p.trackId) ? p.trackId : old.trackId,
        indexName: String(p.indexName !== undefined ? p.indexName : old.indexName).trim() || old.indexName,
        defaultSource: nextSrc,
        enabled: p.enabled !== undefined ? Boolean(p.enabled) : old.enabled
      });
      catalog[idx] = updated;
      delete sourceMap[old.id];
      sourceMap[updated.id] = nextSrc;
      computedCache = {};
      return updated;
    }

    function addEtf(item) {
      const p = item || {};
      const rawCode = String(p.code || "").trim().toUpperCase();
      const id = rawCode.replace(/\.(SH|SZ)$/i, "");
      const nameEx = String(p.nameEx || "").trim();
      if (!id || !nameEx) return { ok: false, error: "请填写 ETF 代码与简称" };
      if (catalog.some((e) => e.id === id)) return { ok: false, error: "该 ETF 代码已在标的池中" };
      const code = rawCode.includes(".") ? rawCode : (id + (id.startsWith("15") ? ".SZ" : ".SH"));
      const trackId = TRACKS.some((t) => t.id === p.trackId) ? p.trackId : "broad";
      const src = p.defaultSource === "nav" ? "nav" : "index";
      let seed = 0;
      for (let i = 0; i < id.length; i += 1) seed = (seed * 31 + id.charCodeAt(i)) % 997;
      const newObj = {
        id,
        code,
        nameEx,
        nameAbs: "对象 #" + String(catalog.length + 1).padStart(2, "0") + " · 新增标的",
        trackId,
        indexName: String(p.indexName || "").trim() || (nameEx + "跟踪指数"),
        indexBase: 3200 + (seed % 1800),
        navBase: Number((0.85 + (seed % 90) / 100).toFixed(3)),
        defaultSource: src,
        navStartIdx: 0,
        noise: 0.016,
        seed: seed || 317,
        anchors: [1.00, 0.82, 1.04, 0.78, 0.98, 0.85, 1.16, 0.92, 1.22, 0.96, 1.14],
        enabled: true
      };
      catalog.push(newObj);
      sourceMap[id] = src;
      return { ok: true, item: newObj };
    }

    function compute(etfId) {
      const id = resolveStoreId(etfId);
      const etf = catalog.find((e) => e.id === id) || catalog[0];
      const src = getSource(etf.id);
      const key = etf.id + ":" + src + ":" + threshold;
      if (!computedCache[key]) {
        computedCache[key] = computeZigZagDemo(etf, src, threshold);
      }
      return computedCache[key];
    }

    function getAllSummaries(opts) {
      const includeDisabled = Boolean(opts && opts.includeDisabled);
      return catalog
        .filter((e) => includeDisabled || e.enabled !== false)
        .map((etf, idx) => {
          const res = compute(etf.id);
          return {
            index: idx,
            id: etf.id,
            code: etf.code,
            nameEx: etf.nameEx,
            nameAbs: etf.nameAbs,
            trackId: etf.trackId,
            trackEx: res.track.nameEx,
            trackAbs: res.track.nameAbs,
            isRealData: res.isRealData,
            source: res.source,
            enabled: etf.enabled !== false,
            state: res.current.state,
            inUpSwing: res.current.inUpSwing,
            pctFromLow: res.current.pctFromLow,
            pctFromExt: res.current.pctFromExt,
            remainToTriggerPct: res.current.remainToTriggerPct,
            isNearReversal: res.current.isNearReversal
          };
        });
    }

    return {
      TRACKS,
      CATALOG: catalog,
      DATA_AS_OF,
      DEFAULT_THRESHOLD,
      resolveId: resolveStoreId,
      getThreshold,
      setThreshold,
      getSource,
      setSource,
      getTracks,
      addTrack,
      renameTrack,
      deleteTrack,
      getCatalog,
      setEtfEnabled,
      replaceEtf,
      addEtf,
      compute,
      getAllSummaries
    };
  }

  function fmtPrice(v, decimals) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    const d = decimals === 4 ? 4 : 2;
    return Number(v).toLocaleString("zh-CN", {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  function fmtPct(v, digits) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    const d = digits === undefined ? 1 : digits;
    const p = v * 100;
    const sign = p > 0.0001 ? "+" : p < -0.0001 ? "−" : "";
    return sign + Math.abs(p).toFixed(d) + "%";
  }

  window.PPBModules.detailTrendEngine = {
    TRACKS,
    CATALOG: ETF_CATALOG,
    DATA_AS_OF,
    DEFAULT_THRESHOLD,
    createStore,
    fmtPrice,
    fmtPct
  };
})();

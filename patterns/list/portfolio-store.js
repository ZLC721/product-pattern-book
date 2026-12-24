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
    { id: "breakout", labelEx: "策略 B · 趋势突破", labelAbs: "业务线 B", planned: false, assetNote: "个股突破 · 固定 1R / 单票最多加 3 次", supportsLots: false, supportsTrend: false, supportsExit: false, supportsBreakoutView: true },
    { id: "dividend", labelEx: "策略 C · 永续红利", labelAbs: "业务线 C", planned: false, assetNote: "个股收租 · L1–L4 股息漏斗", supportsLots: false, supportsTrend: false, supportsExit: false, supportsDividendView: true }
  ];

  const STRATEGY_SHORT = {
    rotation: "策略 A",
    breakout: "策略 B",
    dividend: "策略 C"
  };

  function getStrategyMeta(id) {
    return STRATEGIES.find((s) => s.id === id) || STRATEGIES[0];
  }

  /* 可配置的三账本资金流转规则参数（默认对齐个人投资框架 v4，支持在设置/台账参数浮层动态调整） */
  const DEFAULT_FUNDING_POLICY = {
    externalA: 0.60,        // 外部结余注入：账本 A 占比（60%）
    externalB: 0.25,        // 外部结余注入：账本 B 占比（25%）
    externalC: 0.15,        // 外部结余注入：账本 C 直供占比（15%）
    bCapOfOffense: 0.30,    // 账本 B 占进攻盘 (A+B) 上限（30%，达到则 B 份额改道 A）
    bQuarterToC: 0.50,      // B 季末超前高水位利润 -> C 待投池（50%）
    bQuarterToA: 0.20,      // B 季末超前高水位利润 -> A 反哺（20%，余 30% 留 B）
    aYearToC: 0.20,         // A 年末超前高水位利润 -> C 待投池（20%，余 80% 留 A）
    lockCNoOutflow: true,   // 单向阀一：C 仓只进不出，绝不回流 A/B
    lockNoBailoutB: true    // 单向阀二：禁止从 A/C 向 B 补亏划转
  };

  const DEFAULT_SYSTEM_PREFS = {
    preCloseRemindDays: 2,     // 月底倒数第 N 个交易日提醒停泊债变现
    quarterWindowRemind: true, // 季末结算窗自动提醒账本 B 分流
    yearWindowRemind: true,    // 年末结算窗自动提醒账本 A/B 分流
    staleAlertHours: 24,       // 行情同步超 N 小时标记数据过期
    /* 策略 A 核心参数（真实配置骨架 · 公开仓库采用通用脱敏口径与占位默认值） */
    entryThresholdPct: 15,     // 入场判定阈值（%）
    releaseDivisor: 8,         // 现金池释放分母（释放比例 = 入选组数 / 分母）
    releaseMinYuan: 5000,      // 单期释放金额下限（元，不超过可用现金池）
    riskLinePct: 10,           // 单标风控 / 破位线（%）
    cooldownMonths: 1,         // 触发风控后冷却期（月）
    parkingBonds: ["低波债券 A", "国债指数 B", "货币增强 C"],
    /* 策略 A 高级统计参数（默认折叠 · 年度复盘低频调整） */
    statWinShortDays: 15,      // 短期统计窗口（交易日）
    statWinWeightDays: 45,     // 权重统计窗口（交易日）
    scaleFloorPct: 40,         // 仓位缩放下限（%，上限恒为 100% 不加杠杆）
    minSampleMonths: 6,        // 最小统计样本期（月）
    baseMetricPresetPct: 12,   // 基准参考预置值（% 年化，留空则样本不足时取 1）
    evalSampleCount: 8,        // 状态评估样本数（个）
    evalFloor: 0.0             // 状态系数下限（倍，0 表示不设下限）
  };

  /* 策略 C · 永续红利参数骨架（公开仓库使用脱敏占位默认值，不代表任何实盘参数） */
  const DEFAULT_DIVIDEND_PARAMS = {
    l1TopPct: 20,           // L1 规模底线：全市场总市值前 N%
    l2DivYears: 5,          // L2 连续正现金分红财年数
    l2MaxDpsDropPct: 30,    // L2 常规 DPS 相对近 5 年峰值允许最大降幅（%）
    l2RoeMinPct: 6,         // L2 近 5 年平均 ROE 底线（%）
    l2PayoutBankPct: 25,    // L2 金融类近 3 年平均分红率底线（%）
    l2PayoutNonFinPct: 35,  // L2 非金融类近 3 年平均分红率底线（%）
    l3BankFloorPct: 4.2,    // L3 金融股息率绝对底线（%）
    l3NonFinFloorPct: 3.8,  // L3 非金融股息率绝对底线（%）
    l3BankSpreadPct: 2.0,   // L3 金融较 10Y 国债利差（%）
    l3NonFinSpreadPct: 1.5, // L3 非金融较 10Y 国债利差（%）
    l3PctileMin: 60,        // L3 自身近 5 年分位门槛（%）
    l3MaxStocks: 10,        // L3 总持仓家数上限
    l3MaxPerTrack: 3,       // L3 单赛道家数上限
    l3TrackCapPct: 35,      // L3 单赛道投入成本上限（%）
    l3StockCapPct: 20,      // L3 单标投入成本上限（%）
    l3CooldownDays: 30,     // L3 同标冷却期（交易日）
    l3MonthlyCap: 2,        // L3 每月最多成交笔数
    l3MinCashYuan: 10000,   // L3 待投池起买线（元）
    l4ConsecYears: 2,       // L4 连续恶化确认财年数
    l4DpsDropPct: 40        // L4 连续较峰值下滑除名红线（%）
  };

  const DEFAULT_ROUTINE_SCHEDULES = [
    { id: "rt-rot-monthly", title: "策略 A · 本月配置决策与买入回填", cadence: "每月第 1 交易日", freq: "month", archetype: "交易决策", target: "月度决策", enabled: true },
    { id: "rt-funds-inject", title: "资金台账 · 外部结余注入与三策略切分", cadence: "每月末交易日", freq: "month", archetype: "资金注入", target: "资金台账", enabled: true },
    { id: "rt-funds-div", title: "资金台账 · 统一核对并录入到账股息分红", cadence: "每月 1 日", freq: "month", archetype: "分红登记", target: "股息分红", enabled: true },
    { id: "rt-rot-trend", title: "策略 A · 巡检标的池趋势阶段变化", cadence: "每周五", freq: "week", archetype: "趋势巡检", target: "趋势划分", enabled: true },
    { id: "rt-q-hwm", title: "策略 B · 季末超前高分流复核", cadence: "每季末交易日", freq: "quarter", archetype: "利润分流", target: "资金台账", enabled: true },
    { id: "rt-y-hwm", title: "策略 A · 年末超前高分流与系统参数复核", cadence: "每年末交易日", freq: "year", archetype: "系统复盘", target: "资金台账", enabled: true },
    { id: "rt-div-annual", title: "策略 C · 年度目标池与特许权核验", cadence: "每年 5 月 1 日", freq: "year", archetype: "年度体检", target: "永续红利", enabled: true }
  ];

  const DEFAULT_INTEGRATION_PREFS = {
    /* 行情数据接口（纯 API 协议，不绑定特定服务商） */
    marketBaseUrl: "http://127.0.0.1:8080/api/market",
    marketToken: "",
    autoSyncEnabled: true,
    autoSyncTime: "15:35",
    /* AI 模型接口（OpenAI 兼容协议，支持任意云端或本地模型） */
    aiBaseUrl: "https://api.openai.com/v1",
    aiModel: "gpt-4.1",
    aiApiKey: "",
    aiWebSearch: true,
    aiReadOnlyGuard: true
  };

  const CURRENT_CYCLE_START = "2026-11-30";

  function createInitialState() {
    return {
      fundingPolicy: Object.assign({}, DEFAULT_FUNDING_POLICY),
      systemPrefs: Object.assign({}, DEFAULT_SYSTEM_PREFS, { parkingBonds: DEFAULT_SYSTEM_PREFS.parkingBonds.slice() }),
      dividendParams: Object.assign({}, DEFAULT_DIVIDEND_PARAMS),
      routineSchedules: DEFAULT_ROUTINE_SCHEDULES.map((r) => Object.assign({}, r)),
      integrationPrefs: Object.assign({}, DEFAULT_INTEGRATION_PREFS),
      ruleVersionMinor: 0,
      ruleRevisions: [
        {
          id: "REV-400",
          version: "v4.0",
          date: "2026-01-05",
          domain: "三策略资金规则",
          summary: "确立 60/25/15 外部注入切分、策略 B 占进攻盘 30% 上限与双单向阀铁律",
          reason: "2026 年度投资框架定稿，启用三策略物理隔离与净值高水位分流机制",
          changes: ["外部注入切分 60% / 25% / 15%", "策略 B 占进攻盘上限 30%", "双单向阀启用（只进不出 / 禁补亏）"]
        },
        {
          id: "REV-320",
          version: "v3.2",
          date: "2025-07-02",
          domain: "策略 A · 标的与口径",
          summary: "锁定 25 只 ETF 各自单一基准口径（指数或复权），取消页面内随意切换",
          reason: "半年复盘确认同一标的混用双口径会导致波段顶底漂移，改为设置页统一固化",
          changes: ["固化 25 只标的各自单一基准口径", "默认停泊债清单纳入 3 只低波品种"]
        }
      ],
      openingCalibration: {
        calibratedAt: "2026-09-01",
        note: "初始三账本冷启动开账基线（脱敏演示数据）"
      },
      settlementWindow: "normal", // normal（日常非结算） | quarter_end（季末窗） | year_end（年末窗）
      settledBatches: { a_year: null, b_quarter: null, b_shave: null },
      cashByStrategy: {
        rotation: 2000,
        breakout: 11500,
        dividend: 18200
      },
      /* 各账本历史最高水位线（High-Water Mark，仅突破 HWM 的新增净利润可分流） */
      hwmByStrategy: {
        rotation: 768000,
        breakout: 10200,
        dividend: 18200
      },
      breakoutMeta: {
        baseRisk1R: 2000,
        maxAddCount: 3,
        totalLockedProfitYuan: 0,
        totalLockedProfitR: 0,
        totalOccupiedRiskYuan: 0,
        totalOccupiedRiskR: 0,
        totalPnlR: 0
      },
      lots: [
        /* 策略 A · 周期轮动（独立批次 ETF + 1 笔现金停泊债券；量级对齐真实三账本进攻盘占比） */
        { lotId: "2026-11-银行", strategyId: "rotation", etfId: "516310", name: "银行", code: "516310.SH", track: "金融地产", buyDate: "2026-11-02", shares: 140000, buyPrice: 1.450, curPrice: 1.494, peakPrice: 1.520, riskLine: 1.368, isParking: false },
        { lotId: "2026-10-银行", strategyId: "rotation", etfId: "516310", name: "银行", code: "516310.SH", track: "金融地产", buyDate: "2026-10-09", shares: 90000, buyPrice: 1.412, curPrice: 1.494, peakPrice: 1.520, riskLine: 1.368, isParking: false },
        { lotId: "2026-10-芯片", strategyId: "rotation", etfId: "516350", name: "芯片", code: "516350.SH", track: "科技", buyDate: "2026-10-09", shares: 100000, buyPrice: 1.290, curPrice: 1.350, peakPrice: 1.410, riskLine: 1.269, isParking: false },
        { lotId: "2026-10-央企红利", strategyId: "rotation", etfId: "561580", name: "央企红利", code: "561580.SH", track: "红利低波", buyDate: "2026-10-09", shares: 140000, buyPrice: 1.260, curPrice: 1.288, peakPrice: 1.310, riskLine: 1.179, isParking: false },
        { lotId: "2026-11-医药龙头", strategyId: "rotation", etfId: "512010", name: "医药龙头", code: "512010.SH", track: "医药", buyDate: "2026-11-02", shares: 290000, buyPrice: 0.375, curPrice: 0.387, peakPrice: 0.398, riskLine: 0.358, isParking: false },
        { lotId: "2026-10-家电", strategyId: "rotation", etfId: "159996", name: "家电", code: "159996.SZ", track: "消费", buyDate: "2026-10-09", shares: 5000, buyPrice: 1.410, curPrice: 1.372, peakPrice: 1.542, riskLine: 1.388, stickyStopSince: "2026-11-27", stickyStopOverdue: 2, isParking: false },
        { lotId: "停泊-低波债券A", strategyId: "rotation", etfId: "511380", name: "低波债券 A", code: "511010.SH", track: "现金停泊", buyDate: "2026-09-15", shares: 300, buyPrice: 9.960, curPrice: 10.000, peakPrice: 10.010, riskLine: null, isParking: true },
        /* 策略 C · 永续红利（脱敏示例收租个股 · 永不止损，按常规 DPS 核算预期年分红与 YoC） */
        { lotId: "C-600101", strategyId: "dividend", etfId: "600101", name: "东南高速", code: "600101.SH", track: "基建交运", assetType: "高息个股", buyDate: "2025-06-12", shares: 2000, buyPrice: 9.200, curPrice: 9.850, peakPrice: 10.100, riskLine: null, dps: 0.56, l4Status: "ok", l4Note: "特许路产余期 14 年 · 体检正常", isParking: false },
        { lotId: "C-601001", strategyId: "dividend", etfId: "601001", name: "大型银行 A", code: "601001.SH", track: "国有金融", assetType: "高息个股", buyDate: "2025-09-18", shares: 3000, buyPrice: 6.100, curPrice: 6.550, peakPrice: 6.720, riskLine: null, dps: 0.36, l4Status: "ok", l4Note: "不良率与拨备覆盖均在安全线内", isParking: false },
        { lotId: "C-600201", strategyId: "dividend", etfId: "600201", name: "清洁水电 A", code: "600201.SH", track: "公共能源", assetType: "高息个股", buyDate: "2026-03-10", shares: 800, buyPrice: 24.500, curPrice: 25.800, peakPrice: 26.400, riskLine: null, dps: 1.15, l4Status: "ok", l4Note: "主力电站装机稳定 · 现金流充沛", isParking: false },
        { lotId: "C-600301", strategyId: "dividend", etfId: "600301", name: "通信运营 A", code: "600301.SH", track: "通信网络", assetType: "高息个股", buyDate: "2026-07-22", shares: 1500, buyPrice: 6.400, curPrice: 6.680, peakPrice: 6.900, riskLine: null, dps: 0.33, l4Status: "ok", l4Note: "牌照稳固 · 分红比例持续提升", isParking: false },
        { lotId: "C-600105", strategyId: "dividend", etfId: "600105", name: "北方路桥", code: "600105.SH", track: "基建交运", assetType: "高息个股", buyDate: "2024-11-05", shares: 1200, buyPrice: 7.500, curPrice: 6.800, peakPrice: 7.950, riskLine: null, dps: 0.18, l4Status: "alert", l4Note: "连续 2 年常规 DPS 较峰值下滑超红线，建议年度体检除名清仓", isParking: false }
      ],
      trades: [
        { id: "TR-1008", date: "2026-11-26", strategyId: "breakout", type: "buy", name: "自动化装备 F", code: "300811.SZ", lotId: "B-300811", price: 26.95, shares: 300, grossAmt: 8085.00, fee: 1.21, netCashflow: -8086.21, realizedPnl: null, note: "中继突破·实盈加仓 (2/3)", reversed: false, reversalOf: null },
        { id: "TR-1007", date: "2026-11-21", strategyId: "breakout", type: "buy", name: "海洋工程 G", code: "601822.SH", lotId: "B-601822", price: 20.12, shares: 200, grossAmt: 4024.00, fee: 1.00, netCashflow: -4025.00, realizedPnl: null, note: "平台突破·实盈加仓 (3/3 满额)", reversed: false, reversalOf: null },
        { id: "TR-1006", date: "2026-11-05", strategyId: "breakout", type: "buy", name: "自动化装备 F", code: "300811.SZ", lotId: "B-300811", price: 22.72, shares: 1300, grossAmt: 29536.00, fee: 4.43, netCashflow: -29540.43, realizedPnl: null, note: "中继突破·首次开仓 (1R)", reversed: false, reversalOf: null },
        { id: "TR-1005", date: "2026-11-12", strategyId: "rotation", type: "sell", name: "日经", code: "513880.SH", lotId: "2026-09-日经", price: 1.415, shares: 4000, grossAmt: 5660.00, fee: 0.57, netCashflow: 5659.43, realizedPnl: -320.57, note: "触发风控预警清仓", reversed: false, reversalOf: null },
        { id: "TR-1004", date: "2026-11-02", strategyId: "rotation", type: "buy", name: "银行", code: "516310.SH", lotId: "2026-11-银行", price: 1.450, shares: 5000, grossAmt: 7250.00, fee: 0.73, netCashflow: -7250.73, realizedPnl: null, note: "周期配置买入", reversed: false, reversalOf: null },
        { id: "TR-1003", date: "2026-11-02", strategyId: "rotation", type: "buy", name: "医药龙头", code: "512010.SH", lotId: "2026-11-医药龙头", price: 0.375, shares: 8000, grossAmt: 3000.00, fee: 0.30, netCashflow: -3000.30, realizedPnl: null, note: "周期配置买入", reversed: false, reversalOf: null },
        { id: "TR-1002", date: "2026-10-30", strategyId: "rotation", type: "bond_redeem", name: "低波债券 A", code: "511010.SH", lotId: "停泊-低波债券A", price: 9.990, shares: 200, grossAmt: 1998.00, fee: 0.20, netCashflow: 1997.80, realizedPnl: 5.80, note: "月底前变现补足活期现金", reversed: false, reversalOf: null },
        { id: "TR-1001", date: "2026-10-09", strategyId: "rotation", type: "buy", name: "央企红利", code: "561580.SH", lotId: "2026-10-央企红利", price: 1.260, shares: 6000, grossAmt: 7560.00, fee: 0.76, netCashflow: -7560.76, realizedPnl: null, note: "周期配置买入", reversed: false, reversalOf: null }
      ],
      dividends: [
        { id: "DV-2004", date: "2026-07-18", strategyId: "dividend", name: "大型银行 A", code: "601001.SH", shares: 3000, dps: 0.360, grossAmt: 1080.00, tax: 0.00, netAmt: 1080.00, dest: "策略 C 待投池", note: "年度现金分红（持股满 1 年免税）", reversed: false, reversalOf: null },
        { id: "DV-2003", date: "2026-06-28", strategyId: "dividend", name: "东南高速", code: "600101.SH", shares: 2000, dps: 0.560, grossAmt: 1120.00, tax: 0.00, netAmt: 1120.00, dest: "策略 C 待投池", note: "年度现金分红（持股满 1 年免税）", reversed: false, reversalOf: null },
        { id: "DV-2002", date: "2026-11-18", strategyId: "rotation", name: "央企红利", code: "561580.SH", shares: 6000, dps: 0.070, grossAmt: 420.00, tax: 0.00, netAmt: 420.00, dest: "策略 A 现金池", note: "ETF 季度分红到账（按策略归属独立计入）", reversed: false, reversalOf: null },
        { id: "DV-2001", date: "2026-09-25", strategyId: "rotation", name: "银行", code: "516310.SH", shares: 3000, dps: 0.045, grossAmt: 135.00, tax: 0.00, netAmt: 135.00, dest: "策略 A 现金池", note: "ETF 年度现金分红", reversed: false, reversalOf: null }
      ],
      transfers: [
        { id: "CF-3008", date: "2026-11-30", type: "deposit", ruleTag: "ext_split", batchId: "IN-2611", strategyId: "dividend", fromStrategyId: null, toStrategyId: "dividend", fromAccount: "场外结余", toAccount: "账本 C · 永续红利", amount: 3000.00, note: "12月场外注入 ¥20,000（按 60/25/15 切分 · C 15%）", reversed: false, reversalOf: null },
        { id: "CF-3007", date: "2026-11-30", type: "deposit", ruleTag: "ext_split", batchId: "IN-2611", strategyId: "breakout", fromStrategyId: null, toStrategyId: "breakout", fromAccount: "场外结余", toAccount: "账本 B · 趋势突破", amount: 5000.00, note: "12月场外注入 ¥20,000（按 60/25/15 切分 · B 25%）", reversed: false, reversalOf: null },
        { id: "CF-3006", date: "2026-11-30", type: "deposit", ruleTag: "ext_split", batchId: "IN-2611", strategyId: "rotation", fromStrategyId: null, toStrategyId: "rotation", fromAccount: "场外结余", toAccount: "账本 A · 周期轮动", amount: 12000.00, note: "12月场外注入 ¥20,000（按 60/25/15 切分 · A 60%）", reversed: false, reversalOf: null },
        { id: "CF-3005", date: "2026-09-30", type: "transfer", ruleTag: "b_quarter", batchId: "HWM-26Q3", strategyId: "breakout", fromStrategyId: "breakout", toStrategyId: "rotation", fromAccount: "账本 B · 趋势突破", toAccount: "账本 A · 周期轮动", amount: 800.00, note: "Q3 账本 B 超高水位利润 ¥4,000 分流（20% 反哺 A）", reversed: false, reversalOf: null },
        { id: "CF-3004", date: "2026-09-30", type: "transfer", ruleTag: "b_quarter", batchId: "HWM-26Q3", strategyId: "breakout", fromStrategyId: "breakout", toStrategyId: "dividend", fromAccount: "账本 B · 趋势突破", toAccount: "账本 C · 永续红利", amount: 2000.00, note: "Q3 账本 B 超高水位利润 ¥4,000 分流（50% 单向进 C）", reversed: false, reversalOf: null },
        { id: "CF-3003", date: "2026-09-01", type: "deposit", ruleTag: "ext_split", batchId: "IN-2609", strategyId: "dividend", fromStrategyId: null, toStrategyId: "dividend", fromAccount: "场外结余", toAccount: "账本 C · 永续红利", amount: 4200.00, note: "初始三账本建仓注入 ¥28,000（C 15% 直供）", reversed: false, reversalOf: null },
        { id: "CF-3002", date: "2026-09-01", type: "deposit", ruleTag: "ext_split", batchId: "IN-2609", strategyId: "breakout", fromStrategyId: null, toStrategyId: "breakout", fromAccount: "场外结余", toAccount: "账本 B · 趋势突破", amount: 7000.00, note: "初始三账本建仓注入 ¥28,000（B 25%）", reversed: false, reversalOf: null },
        { id: "CF-3001", date: "2026-09-01", type: "deposit", ruleTag: "ext_split", batchId: "IN-2609", strategyId: "rotation", fromStrategyId: null, toStrategyId: "rotation", fromAccount: "场外结余", toAccount: "账本 A · 周期轮动", amount: 16800.00, note: "初始三账本建仓注入 ¥28,000（A 60%）", reversed: false, reversalOf: null }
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
      const stickyStop = Boolean(l.stickyStopSince && !l.isParking);
      const stickyRebounded = Boolean(stickyStop && l.riskLine && l.curPrice >= l.riskLine);
      const breachedRisk = Boolean(l.stopTriggered) || (distToRiskPct !== null && distToRiskPct < 0) || stickyStop;
      const meta = getStrategyMeta(l.strategyId);
      const assetType = l.isParking
        ? "现金停泊"
        : (l.assetType || (meta && meta.id === "rotation" ? "ETF 基金" : meta && meta.id === "breakout" ? "突破个股" : "个股"));
      const dps = Number(l.dps || 0);
      const expectedAnnualDiv = dps > 0 ? Number((l.shares * dps).toFixed(2)) : 0;
      const yocPct = costVal > 0 && expectedAnnualDiv > 0 ? expectedAnnualDiv / costVal : 0;
      const buyMs = Date.parse(l.buyDate || "2026-12-01");
      const refMs = Date.parse("2026-12-01");
      const heldDays = Number.isFinite(buyMs) ? Math.max(0, Math.round((refMs - buyMs) / 86400000)) : 0;
      const taxFree = heldDays >= 365;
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
        stickyStop,
        stickyRebounded,
        breachedRisk,
        dps,
        expectedAnnualDiv,
        yocPct,
        heldDays,
        taxFree,
        l4Status: l.l4Status || "ok",
        l4Note: l.l4Note || "",
        sub: l.sub || "",
        subShort: l.subShort || "",
        industry: l.industry || "",
        firstEntryPrice: l.firstEntryPrice || l.buyPrice,
        riskUnitR: l.riskUnitR || 0,
        addCount: l.addCount || 0,
        maxAddCount: l.maxAddCount || 3,
        stopTriggered: Boolean(l.stopTriggered),
        breakeven: Boolean(l.breakeven),
        lockedProfitYuan: l.lockedProfitYuan || 0,
        lockedProfitR: l.lockedProfitR || 0,
        occupiedRiskYuan: l.occupiedRiskYuan || 0,
        freeRiskYuan: l.freeRiskYuan || 0,
        canAddNow: Boolean(l.canAddNow),
        releasedShares: l.releasedShares || 0,
        pnlR: l.pnlR || 0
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

      const strategyLots = lots.filter((l) => !l.isParking);
      const strategyCostVal = strategyLots.reduce((s, l) => s + l.costVal, 0);
      const expectedAnnualDiv = Number(strategyLots.reduce((s, l) => s + (l.expectedAnnualDiv || 0), 0).toFixed(2));
      const portfolioYocPct = strategyCostVal > 0 ? (expectedAnnualDiv / strategyCostVal) : 0;
      const bm = state.breakoutMeta || {};
      const baseRisk1R = Number(bm.baseRisk1R || 2000);
      const breakoutLots = strategyLots.filter((l) => l.strategyId === "breakout");
      const totalLockedProfitYuan = Number(breakoutLots.reduce((s, l) => s + Math.max(0, l.lockedProfitYuan || 0), 0).toFixed(2));
      const totalOccupiedRiskYuan = Number(breakoutLots.reduce((s, l) => s + Math.max(0, l.occupiedRiskYuan || 0), 0).toFixed(2));
      const totalPnlR = baseRisk1R > 0 ? Number((breakoutLots.reduce((s, l) => s + l.pnlAmt, 0) / baseRisk1R).toFixed(2)) : 0;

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
        expectedAnnualDiv,
        portfolioYocPct,
        baseRisk1R,
        maxAddCount: Number(bm.maxAddCount || 3),
        totalLockedProfitYuan,
        totalLockedProfitR: baseRisk1R > 0 ? Number((totalLockedProfitYuan / baseRisk1R).toFixed(2)) : 0,
        totalOccupiedRiskYuan,
        totalOccupiedRiskR: baseRisk1R > 0 ? Number((totalOccupiedRiskYuan / baseRisk1R).toFixed(2)) : 0,
        totalPnlR,
        totalFees: Number(Math.max(0, totalFees).toFixed(2)),
        realizedPnl: Number(realizedPnl.toFixed(2)),
        netExternal: Number(netExternal.toFixed(2)),
        lotCount: strategyLots.length,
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
        const l4Alert = g.lots.some((l) => !l.isParking && l.l4Status === "alert");
        const isDividendOnly = g.strategyIds.size === 1 && g.strategyIds.has("dividend");
        const isBreakoutOnly = g.strategyIds.size === 1 && g.strategyIds.has("breakout");
        const firstLot = g.lots[0] || {};
        const expectedAnnualDiv = Number(g.lots.reduce((s, l) => s + (l.expectedAnnualDiv || 0), 0).toFixed(2));
        const yocPct = g.costVal > 0 ? (expectedAnnualDiv / g.costVal) : 0;
        const canOpenTrend = Boolean(!g.isParking && g.lots.some((l) => l.canOpenTrend));
        return {
          key: g.key,
          etfId: g.etfId,
          name: g.name,
          code: g.code,
          track: g.track,
          assetType: g.assetType,
          isParking: g.isParking,
          isDividendOnly,
          isBreakoutOnly,
          canOpenTrend,
          strategyLabel: Array.from(g.strategies).join(" / "),
          strategyIds: Array.from(g.strategyIds),
          lotCount: g.lots.length,
          shares: g.shares,
          avgCost,
          curPrice: g.curPrice,
          peakPrice: g.peakPrice,
          riskLine: g.riskLine,
          drawdownPct,
          nearRisk,
          breachedRisk,
          l4Alert,
          dps: firstLot.dps || 0,
          expectedAnnualDiv,
          yocPct,
          taxFree: Boolean(firstLot.taxFree),
          heldDays: firstLot.heldDays || 0,
          buyDate: firstLot.buyDate || "",
          l4Status: l4Alert ? "alert" : (firstLot.l4Status || "ok"),
          l4Note: firstLot.l4Note || "",
          holdingId: firstLot.lotId || "",
          subShort: firstLot.subShort || "",
          addCount: firstLot.addCount || 0,
          maxAddCount: firstLot.maxAddCount || 3,
          stopTriggered: Boolean(firstLot.stopTriggered),
          breakeven: Boolean(firstLot.breakeven),
          lockedProfitYuan: firstLot.lockedProfitYuan || 0,
          lockedProfitR: firstLot.lockedProfitR || 0,
          canAddNow: Boolean(firstLot.canAddNow),
          releasedShares: firstLot.releasedShares || 0,
          pnlR: firstLot.pnlR || 0,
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

    /* 资产构成堆叠条数据：
     * - 全盘汇总（scope="all"）：支持按策略（strategy）或按资产大类（asset），绝不混用策略 A 专属赛道；
     * - 单策略内（如策略 A）：按策略内部赛道（track）分类。
     */
    function getComposition(scope, mode) {
      const summary = getSummary(scope);
      const total = summary.totalAssets > 0 ? summary.totalAssets : 1;
      const activeLots = state.lots
        .filter((l) => l.shares > 0 && !l.isParking && matchScope(l.strategyId, scope))
        .map(enrichLot);
      const isAll = !scope || scope === "all";
      const effMode = isAll ? (mode === "asset" ? "asset" : "strategy") : "track";

      const buckets = new Map();
      activeLots.forEach((l) => {
        const key = effMode === "strategy"
          ? l.strategyLabel
          : effMode === "asset"
            ? l.assetType
            : (l.track || l.assetType);
        const filterKind = effMode === "strategy"
          ? "strategy"
          : effMode === "asset"
            ? "assetType"
            : "track";
        if (!buckets.has(key)) {
          buckets.set(key, {
            id: filterKind + ":" + key,
            label: key,
            filterKind,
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
      const bookFilter = o.bookFilter || null;
      return state.transfers
        .filter((x) => {
          if (!scope || scope === "all") return true;
          return x.strategyId === scope || x.fromStrategyId === scope || x.toStrategyId === scope;
        })
        .filter((x) => {
          if (!bookFilter) return true;
          if (bookFilter === "external") return x.type === "deposit" || x.type === "withdraw";
          return x.strategyId === bookFilter || x.fromStrategyId === bookFilter || x.toStrategyId === bookFilter;
        })
        .filter((x) => {
          if (typeFilter === "all") return true;
          if (typeFilter === "hwm") return x.ruleTag === "b_quarter" || x.ruleTag === "a_year" || x.ruleTag === "b_shave";
          return x.type === typeFilter;
        })
        .filter((x) => !q || (x.fromAccount + " " + x.toAccount + " " + x.note + " " + (x.batchId || "")).toLowerCase().includes(q))
        .map((x) => Object.assign({}, x, { strategyLabel: STRATEGY_SHORT[x.strategyId] || x.strategyId }));
    }

    /* ===== 三账本资金总账与可配置规则引擎 ===== */
    function getFundingPolicy() {
      return Object.assign({}, state.fundingPolicy);
    }

    function recordRuleRevision(entry) {
      const e = entry || {};
      state.ruleVersionMinor = (state.ruleVersionMinor || 0) + 1;
      const version = "v4." + state.ruleVersionMinor;
      const item = {
        id: nextId("REV"),
        version,
        date: e.date || "2026-12-10",
        domain: e.domain || "系统配置",
        summary: e.summary || "更新系统参数",
        reason: String(e.reason || "").trim() || "常规参数调整",
        changes: Array.isArray(e.changes) ? e.changes.slice() : []
      };
      state.ruleRevisions.unshift(item);
      return item;
    }

    function getRuleRevisions() {
      return state.ruleRevisions.map((r) => Object.assign({}, r, { changes: (r.changes || []).slice() }));
    }

    function getSystemPrefs() {
      return Object.assign({}, state.systemPrefs, {
        parkingBonds: (state.systemPrefs.parkingBonds || []).slice()
      });
    }

    function setSystemPrefs(patch, meta) {
      const prev = getSystemPrefs();
      const next = Object.assign({}, prev, patch || {});
      next.preCloseRemindDays = Math.max(1, Math.min(5, Math.round(Number(next.preCloseRemindDays) || 2)));
      next.quarterWindowRemind = Boolean(next.quarterWindowRemind);
      next.yearWindowRemind = Boolean(next.yearWindowRemind);
      next.staleAlertHours = Math.max(1, Math.min(168, Math.round(Number(next.staleAlertHours) || 24)));

      next.entryThresholdPct = Math.max(5, Math.min(40, Math.round(Number(next.entryThresholdPct) || 15)));
      next.releaseDivisor = Math.max(1, Math.min(30, Math.round(Number(next.releaseDivisor) || 8)));
      next.releaseMinYuan = Math.max(0, Math.round(Number(next.releaseMinYuan) || 0));
      next.riskLinePct = Math.max(3, Math.min(35, Number(Number(next.riskLinePct || 10).toFixed(1))));
      next.cooldownMonths = Math.max(0, Math.min(12, Math.round(Number(next.cooldownMonths) || 0)));

      next.statWinShortDays = Math.max(5, Math.min(120, Math.round(Number(next.statWinShortDays) || 15)));
      next.statWinWeightDays = Math.max(10, Math.min(250, Math.round(Number(next.statWinWeightDays) || 45)));
      next.scaleFloorPct = Math.max(0, Math.min(100, Math.round(Number(next.scaleFloorPct) || 40)));
      next.minSampleMonths = Math.max(1, Math.min(36, Math.round(Number(next.minSampleMonths) || 6)));
      next.baseMetricPresetPct = (next.baseMetricPresetPct === "" || next.baseMetricPresetPct === null || next.baseMetricPresetPct === undefined)
        ? ""
        : Math.max(1, Math.min(60, Number(Number(next.baseMetricPresetPct).toFixed(1))));
      next.evalSampleCount = Math.max(1, Math.min(50, Math.round(Number(next.evalSampleCount) || 8)));
      next.evalFloor = Math.max(0, Math.min(1, Number(Number(next.evalFloor || 0).toFixed(2))));

      if (Array.isArray(next.parkingBonds)) {
        next.parkingBonds = next.parkingBonds.map((s) => String(s || "").trim()).filter(Boolean);
        if (!next.parkingBonds.length) next.parkingBonds = DEFAULT_SYSTEM_PREFS.parkingBonds.slice();
      }
      state.systemPrefs = next;
      if (meta && meta.recordRevision !== false) {
        const changes = [];
        if (prev.entryThresholdPct !== next.entryThresholdPct) changes.push("入场阈值 " + prev.entryThresholdPct + "% → " + next.entryThresholdPct + "%");
        if (prev.releaseDivisor !== next.releaseDivisor) changes.push("释放分母 " + prev.releaseDivisor + " → " + next.releaseDivisor);
        if (prev.releaseMinYuan !== next.releaseMinYuan) changes.push("释放下限 ¥" + fmtMoney(prev.releaseMinYuan) + " → ¥" + fmtMoney(next.releaseMinYuan));
        if (prev.riskLinePct !== next.riskLinePct) changes.push("单标风控/破位线 " + prev.riskLinePct + "% → " + next.riskLinePct + "%");
        if (prev.cooldownMonths !== next.cooldownMonths) changes.push("冷却期 " + prev.cooldownMonths + " → " + next.cooldownMonths + " 月");
        if (prev.statWinShortDays !== next.statWinShortDays) changes.push("短期统计窗口 " + prev.statWinShortDays + " → " + next.statWinShortDays + " 日");
        if (prev.statWinWeightDays !== next.statWinWeightDays) changes.push("权重统计窗口 " + prev.statWinWeightDays + " → " + next.statWinWeightDays + " 日");
        if (prev.scaleFloorPct !== next.scaleFloorPct) changes.push("缩放下限 " + prev.scaleFloorPct + "% → " + next.scaleFloorPct + "%");
        if (prev.minSampleMonths !== next.minSampleMonths) changes.push("最小样本期 " + prev.minSampleMonths + " → " + next.minSampleMonths + " 月");
        if (String(prev.baseMetricPresetPct) !== String(next.baseMetricPresetPct)) {
          changes.push("基准预置值 " + (prev.baseMetricPresetPct === "" ? "留空" : prev.baseMetricPresetPct + "%") + " → " + (next.baseMetricPresetPct === "" ? "留空" : next.baseMetricPresetPct + "%"));
        }
        if (prev.evalSampleCount !== next.evalSampleCount) changes.push("评估样本数 " + prev.evalSampleCount + " → " + next.evalSampleCount);
        if (prev.evalFloor !== next.evalFloor) changes.push("状态系数下限 " + prev.evalFloor.toFixed(2) + " → " + next.evalFloor.toFixed(2));
        if (prev.preCloseRemindDays !== next.preCloseRemindDays) changes.push("备资提前提醒 倒数第 " + next.preCloseRemindDays + " 交易日");
        if (prev.quarterWindowRemind !== next.quarterWindowRemind) changes.push("季末窗提醒 " + (next.quarterWindowRemind ? "开启" : "关闭"));
        if (prev.yearWindowRemind !== next.yearWindowRemind) changes.push("年末窗提醒 " + (next.yearWindowRemind ? "开启" : "关闭"));
        if (prev.staleAlertHours !== next.staleAlertHours) changes.push("行情过期阈值 " + next.staleAlertHours + "h");
        if (prev.parkingBonds.join(",") !== next.parkingBonds.join(",")) changes.push("停泊债清单更新为 " + next.parkingBonds.length + " 只");
        if (changes.length) {
          recordRuleRevision({
            domain: (meta && meta.domain) || "策略与提醒偏好",
            summary: (meta && meta.summary) || ("更新 " + changes.length + " 项配置参数"),
            reason: (meta && meta.reason) || "参数微调",
            changes
          });
        }
      }
      emit();
      return getSystemPrefs();
    }

    function getRoutineSchedules() {
      return (state.routineSchedules || []).map((r) => Object.assign({}, r));
    }

    function setRoutineSchedules(nextList, meta) {
      const prev = getRoutineSchedules();
      const cleaned = (Array.isArray(nextList) ? nextList : [])
        .map((r) => ({
          id: String(r.id || nextId("RT")),
          title: String(r.title || "").trim(),
          cadence: String(r.cadence || "每月 1 日").trim(),
          freq: ["week", "month", "quarter", "year"].includes(r.freq) ? r.freq : "month",
          archetype: String(r.archetype || "周期巡检").trim(),
          target: String(r.target || "工作台").trim(),
          enabled: r.enabled !== false
        }))
        .filter((r) => r.title);
      state.routineSchedules = cleaned;
      if (meta && meta.recordRevision !== false) {
        const changes = [];
        const prevMap = {};
        prev.forEach((p) => { prevMap[p.id] = p; });
        cleaned.forEach((n) => {
          const o = prevMap[n.id];
          if (!o) changes.push("新增定期项「" + n.title + "」(" + n.cadence + ")");
          else {
            if (o.enabled !== n.enabled) changes.push("「" + n.title + "」" + (n.enabled ? "恢复启用" : "已暂停"));
            if (o.cadence !== n.cadence) changes.push("「" + n.title + "」节拍 " + o.cadence + " → " + n.cadence);
          }
        });
        prev.forEach((o) => {
          if (!cleaned.some((n) => n.id === o.id)) changes.push("移除定期项「" + o.title + "」");
        });
        if (changes.length) {
          recordRuleRevision({
            domain: (meta && meta.domain) || "定期与提醒",
            summary: (meta && meta.summary) || ("调整 " + changes.length + " 项定期例行计划"),
            reason: (meta && meta.reason) || "更新工作台定期节拍",
            changes
          });
        }
      }
      emit();
      return getRoutineSchedules();
    }

    function getIntegrationPrefs() {
      return Object.assign({}, state.integrationPrefs || DEFAULT_INTEGRATION_PREFS);
    }

    function setIntegrationPrefs(patch, meta) {
      const prev = getIntegrationPrefs();
      const next = Object.assign({}, prev, patch || {});
      next.marketBaseUrl = String(next.marketBaseUrl || "").trim();
      next.marketToken = String(next.marketToken || "").trim();
      next.autoSyncEnabled = Boolean(next.autoSyncEnabled);
      next.autoSyncTime = String(next.autoSyncTime || "15:35").trim();
      next.aiBaseUrl = String(next.aiBaseUrl || "").trim();
      next.aiModel = String(next.aiModel || "").trim();
      next.aiApiKey = String(next.aiApiKey || "").trim();
      next.aiWebSearch = Boolean(next.aiWebSearch);
      next.aiReadOnlyGuard = true;
      state.integrationPrefs = next;
      if (meta && meta.recordRevision !== false) {
        const changes = [];
        if (prev.marketBaseUrl !== next.marketBaseUrl) changes.push("更新行情 API Base URL");
        if (prev.marketToken !== next.marketToken) changes.push(next.marketToken ? "更新行情 API Token（已脱敏）" : "清空行情 API Token");
        if (prev.autoSyncEnabled !== next.autoSyncEnabled || prev.autoSyncTime !== next.autoSyncTime) {
          changes.push("收盘自动同步：" + (next.autoSyncEnabled ? ("每日 " + next.autoSyncTime) : "关闭"));
        }
        if (prev.aiBaseUrl !== next.aiBaseUrl) changes.push("更新 AI 接口 Base URL");
        if (prev.aiModel !== next.aiModel) changes.push("AI Model 切换为 " + (next.aiModel || "默认"));
        if (prev.aiApiKey !== next.aiApiKey) changes.push(next.aiApiKey ? "更新 AI API Key（已脱敏）" : "清空 AI API Key");
        if (Boolean(prev.aiWebSearch) !== Boolean(next.aiWebSearch)) changes.push("联网检索外部热点：" + (next.aiWebSearch ? "开启" : "关闭"));
        if (changes.length) {
          recordRuleRevision({
            domain: "数据与 AI",
            summary: "更新 " + changes.length + " 项接口接入配置",
            reason: (meta && meta.reason) || "维护行情接口与 AI 模型配置",
            changes
          });
        }
      }
      emit();
      return getIntegrationPrefs();
    }

    function getOpeningCalibration() {
      return {
        calibratedAt: state.openingCalibration.calibratedAt,
        note: state.openingCalibration.note,
        cashByStrategy: Object.assign({}, state.cashByStrategy),
        hwmByStrategy: Object.assign({}, state.hwmByStrategy),
        lotCount: state.lots.filter((l) => l.shares > 0).length
      };
    }

    function applyOpeningCalibration(payload) {
      const p = payload || {};
      const changes = [];
      ["rotation", "breakout", "dividend"].forEach((sid) => {
        if (p.cashByStrategy && p.cashByStrategy[sid] !== undefined) {
          const nv = Math.max(0, Number(Number(p.cashByStrategy[sid]).toFixed(2)) || 0);
          if (Math.abs((state.cashByStrategy[sid] || 0) - nv) > 0.005) {
            changes.push(STRATEGY_SHORT[sid] + " 初始活期 ¥" + fmtMoney(state.cashByStrategy[sid]) + " → ¥" + fmtMoney(nv));
            state.cashByStrategy[sid] = nv;
          }
        }
        if (p.hwmByStrategy && p.hwmByStrategy[sid] !== undefined) {
          const nh = Math.max(0, Number(Number(p.hwmByStrategy[sid]).toFixed(2)) || 0);
          if (Math.abs((state.hwmByStrategy[sid] || 0) - nh) > 0.005) {
            changes.push(STRATEGY_SHORT[sid] + " 初始高水位 ¥" + fmtMoney(state.hwmByStrategy[sid]) + " → ¥" + fmtMoney(nh));
            state.hwmByStrategy[sid] = nh;
          }
        }
      });
      if (Array.isArray(p.openingLots) && p.openingLots.length > 0) {
        p.openingLots.forEach((lot) => {
          const shares = Math.max(0, Math.round(Number(lot.shares) || 0));
          const buyPrice = Number(lot.buyPrice) || 0;
          if (!shares || !buyPrice) return;
          const curPrice = Number(lot.curPrice) || buyPrice;
          const sid = lot.strategyId || "rotation";
          const code = String(lot.code || "").trim() || "516310.SH";
          const etfId = lot.etfId || code.replace(/\.(SH|SZ)$/i, "");
          const name = String(lot.name || "").trim() || etfId;
          const lotId = String(lot.lotId || "").trim() || ((lot.buyDate || "2026-12-01").slice(0, 7) + "-" + name + "-期初");
          state.lots.push({
            lotId,
            strategyId: sid,
            etfId,
            name,
            code,
            track: lot.track || "期初导入",
            buyDate: lot.buyDate || "2026-12-01",
            shares,
            buyPrice,
            curPrice,
            peakPrice: Math.max(buyPrice, curPrice),
            riskLine: lot.isParking ? null : Number((Math.max(buyPrice, curPrice) * (1 - (state.systemPrefs.riskLinePct || 10) / 100)).toFixed(3)),
            isParking: Boolean(lot.isParking),
            openingBaseline: true
          });
          changes.push("导入期初批次「" + lotId + "」(" + shares + "股 @ " + buyPrice.toFixed(3) + ")");
        });
      }
      if (!changes.length) return { ok: false, error: "未检测到期初基线变更" };
      const reason = String(p.reason || "").trim() || "冷启动期初基线校准";
      state.openingCalibration = { calibratedAt: "2026-12-10", note: reason };
      const rev = recordRuleRevision({
        domain: "账本期初校准",
        summary: "完成冷启动期初现金 / HWM / 批次校准（" + changes.length + " 项）",
        reason,
        changes
      });
      emit();
      return { ok: true, revision: rev, changes };
    }

    function setFundingPolicy(patch, meta) {
      const prev = getFundingPolicy();
      const p = Object.assign({}, state.fundingPolicy, patch || {});
      const a = Math.max(0, Number(p.externalA) || 0);
      const b = Math.max(0, Number(p.externalB) || 0);
      const c = Math.max(0, Number(p.externalC) || 0);
      const sumExt = a + b + c;
      if (sumExt > 0) {
        p.externalA = Number((a / sumExt).toFixed(4));
        p.externalB = Number((b / sumExt).toFixed(4));
        p.externalC = Number((1 - p.externalA - p.externalB).toFixed(4));
      }
      p.bCapOfOffense = Math.max(0.05, Math.min(0.80, Number(p.bCapOfOffense) || 0.30));
      p.bQuarterToC = Math.max(0, Math.min(1, Number(p.bQuarterToC) || 0.50));
      p.bQuarterToA = Math.max(0, Math.min(1 - p.bQuarterToC, Number(p.bQuarterToA) || 0.20));
      p.aYearToC = Math.max(0, Math.min(1, Number(p.aYearToC) || 0.20));
      p.lockCNoOutflow = Boolean(p.lockCNoOutflow);
      p.lockNoBailoutB = Boolean(p.lockNoBailoutB);
      state.fundingPolicy = p;

      const changes = [];
      const oldSplit = Math.round(prev.externalA * 100) + "/" + Math.round(prev.externalB * 100) + "/" + Math.round(prev.externalC * 100);
      const newSplit = Math.round(p.externalA * 100) + "/" + Math.round(p.externalB * 100) + "/" + Math.round(p.externalC * 100);
      if (oldSplit !== newSplit) changes.push("外部注入切分 " + oldSplit + " → " + newSplit);
      if (Math.round(prev.bCapOfOffense * 100) !== Math.round(p.bCapOfOffense * 100)) {
        changes.push("B 占进攻盘上限 " + Math.round(prev.bCapOfOffense * 100) + "% → " + Math.round(p.bCapOfOffense * 100) + "%");
      }
      if (Math.round(prev.bQuarterToC * 100) !== Math.round(p.bQuarterToC * 100) || Math.round(prev.bQuarterToA * 100) !== Math.round(p.bQuarterToA * 100)) {
        changes.push("B 季末分流 " + Math.round(prev.bQuarterToC * 100) + "C/" + Math.round(prev.bQuarterToA * 100) + "A → " + Math.round(p.bQuarterToC * 100) + "C/" + Math.round(p.bQuarterToA * 100) + "A");
      }
      if (Math.round(prev.aYearToC * 100) !== Math.round(p.aYearToC * 100)) {
        changes.push("A 年末分流 " + Math.round(prev.aYearToC * 100) + "%→C → " + Math.round(p.aYearToC * 100) + "%→C");
      }
      if (prev.lockCNoOutflow !== p.lockCNoOutflow) changes.push("单向阀一（C只进不出）" + (p.lockCNoOutflow ? "重新锁定" : "已解除"));
      if (prev.lockNoBailoutB !== p.lockNoBailoutB) changes.push("单向阀二（禁向B补亏）" + (p.lockNoBailoutB ? "重新锁定" : "已解除"));

      if (changes.length && (!meta || meta.recordRevision !== false)) {
        recordRuleRevision({
          domain: "三账本资金规则",
          summary: "调整 " + changes.length + " 项资金规则（仅影响后续注入与分流）",
          reason: (meta && meta.reason) || "资金规则调整",
          changes
        });
      }
      emit();
      return getFundingPolicy();
    }

    function resetFundingPolicy(meta) {
      return setFundingPolicy(DEFAULT_FUNDING_POLICY, {
        reason: (meta && meta.reason) || "恢复默认三账本资金框架（60/25/15）"
      });
    }

    function getBookAccountName(sid) {
      if (sid === "rotation") return "账本 A · 周期轮动";
      if (sid === "breakout") return "账本 B · 趋势突破";
      if (sid === "dividend") return "账本 C · 永续红利";
      return (STRATEGY_SHORT[sid] || sid);
    }

    function getFundingOverview() {
      const p = getFundingPolicy();
      const sA = getSummary("rotation");
      const sB = getSummary("breakout");
      const sC = getSummary("dividend");
      const offenseTotal = Number((sA.totalAssets + sB.totalAssets).toFixed(2));
      const grandTotal = Number((sA.totalAssets + sB.totalAssets + sC.totalAssets).toFixed(2));
      const bOffensePct = offenseTotal > 0 ? sB.totalAssets / offenseTotal : 0;
      const bCapTriggered = bOffensePct >= p.bCapOfOffense - 0.0001;
      const bExcessAmt = Math.max(0, Number((sB.totalAssets - offenseTotal * p.bCapOfOffense).toFixed(2)));

      const hwmA = state.hwmByStrategy.rotation || sA.totalAssets;
      const hwmB = state.hwmByStrategy.breakout || sB.totalAssets;
      const hwmC = state.hwmByStrategy.dividend || sC.totalAssets;
      const aboveHwmA = Math.max(0, Number((sA.totalAssets - hwmA).toFixed(2)));
      const aboveHwmB = Math.max(0, Number((sB.totalAssets - hwmB).toFixed(2)));

      const activeXfers = state.transfers.filter((x) => !x.reversed && !x.reversalOf);
      const totalExternalNet = activeXfers
        .filter((x) => x.type === "deposit" || x.type === "withdraw")
        .reduce((s, x) => s + x.amount, 0);
      const cFromExternal = activeXfers
        .filter((x) => x.type === "deposit" && (x.toStrategyId === "dividend" || x.strategyId === "dividend"))
        .reduce((s, x) => s + x.amount, 0);
      const cFromShunt = activeXfers
        .filter((x) => x.type === "transfer" && x.toStrategyId === "dividend")
        .reduce((s, x) => s + Math.abs(x.amount), 0);

      const periodInflowByStrategy = { rotation: 0, breakout: 0, dividend: 0 };
      activeXfers.forEach((x) => {
        if (x.date >= CURRENT_CYCLE_START) {
          const toSid = x.toStrategyId || (x.type === "deposit" ? x.strategyId : null);
          if (toSid && periodInflowByStrategy[toSid] !== undefined) {
            periodInflowByStrategy[toSid] += Math.abs(x.amount);
          }
        }
      });

      return {
        policy: p,
        grandTotal,
        offenseTotal,
        bOffensePct,
        bCapTriggered,
        bExcessAmt,
        totalExternalNet: Number(totalExternalNet.toFixed(2)),
        cFromExternal: Number(cFromExternal.toFixed(2)),
        cFromShunt: Number(cFromShunt.toFixed(2)),
        settlementWindow: state.settlementWindow || "normal",
        periodInflowByStrategy,
        books: {
          rotation: {
            id: "rotation", label: "账本 A · 周期轮动", short: "策略 A",
            totalAssets: sA.totalAssets, strategyMv: sA.strategyMv,
            liquidCash: sA.liquidCash, parkingMv: sA.parkingMv, idlePool: sA.idlePoolTotal,
            dividends: sA.totalDividends, hwm: hwmA, aboveHwm: aboveHwmA,
            periodInflow: Number(periodInflowByStrategy.rotation.toFixed(2))
          },
          breakout: {
            id: "breakout", label: "账本 B · 趋势突破", short: "策略 B",
            totalAssets: sB.totalAssets, strategyMv: sB.strategyMv,
            liquidCash: sB.liquidCash, parkingMv: sB.parkingMv, idlePool: sB.idlePoolTotal,
            dividends: sB.totalDividends, hwm: hwmB, aboveHwm: aboveHwmB,
            periodInflow: Number(periodInflowByStrategy.breakout.toFixed(2))
          },
          dividend: {
            id: "dividend", label: "账本 C · 永续红利", short: "策略 C",
            totalAssets: sC.totalAssets, strategyMv: sC.strategyMv,
            liquidCash: sC.liquidCash, parkingMv: sC.parkingMv, idlePool: sC.idlePoolTotal,
            dividends: sC.totalDividends, hwm: hwmC, aboveHwm: 0,
            periodInflow: Number(periodInflowByStrategy.dividend.toFixed(2))
          }
        }
      };
    }

    function previewExternalDeposit(amount) {
      const amt = Math.max(0, Number(amount) || 0);
      const ov = getFundingOverview();
      const p = ov.policy;
      const capTriggered = ov.bCapTriggered;
      const pctC = p.externalC;
      const pctA = capTriggered ? Number((p.externalA + p.externalB).toFixed(4)) : p.externalA;
      const pctB = capTriggered ? 0 : p.externalB;
      const toC = Math.round(amt * pctC);
      const toB = Math.round(amt * pctB);
      const toA = Number((amt - toC - toB).toFixed(2));
      return { amount: amt, capTriggered, bOffensePct: ov.bOffensePct, bCap: p.bCapOfOffense, pctA, pctB, pctC, toA, toB, toC };
    }

    function recordExternalDeposit(amount, date, note) {
      const prev = previewExternalDeposit(amount);
      if (prev.amount <= 0) return null;
      const d = date || "2026-12-01";
      const batchId = nextId("IN");
      const tag = prev.capTriggered ? "ext_cap_redirect" : "ext_split";
      const ratioTxt = prev.capTriggered
        ? ("B已达" + Math.round(prev.bCap * 100) + "%上限·改道 " + Math.round(prev.pctA * 100) + "/" + Math.round(prev.pctC * 100))
        : ("按 " + Math.round(prev.pctA * 100) + "/" + Math.round(prev.pctB * 100) + "/" + Math.round(prev.pctC * 100) + " 切分");
      const baseNote = (note ? note + " · " : "") + "场外注入 ¥" + fmtMoney(prev.amount) + "（" + ratioTxt + "）";

      const legs = [
        { sid: "rotation", amt: prev.toA, pct: prev.pctA },
        { sid: "breakout", amt: prev.toB, pct: prev.pctB },
        { sid: "dividend", amt: prev.toC, pct: prev.pctC }
      ].filter((x) => x.amt > 0);

      legs.forEach((leg) => {
        state.cashByStrategy[leg.sid] = Number(((state.cashByStrategy[leg.sid] || 0) + leg.amt).toFixed(2));
        state.hwmByStrategy[leg.sid] = Number(((state.hwmByStrategy[leg.sid] || 0) + leg.amt).toFixed(2));
        state.transfers.unshift({
          id: nextId("CF"),
          date: d,
          type: "deposit",
          ruleTag: tag,
          batchId,
          strategyId: leg.sid,
          fromStrategyId: null,
          toStrategyId: leg.sid,
          fromAccount: "场外结余",
          toAccount: getBookAccountName(leg.sid),
          amount: leg.amt,
          note: baseNote + " · " + STRATEGY_SHORT[leg.sid] + " " + Math.round(leg.pct * 100) + "%",
          reversed: false,
          reversalOf: null
        });
      });
      emit();
      return Object.assign({ batchId }, prev);
    }

    function previewHwmShunt(kind) {
      const ov = getFundingOverview();
      const p = ov.policy;
      const win = state.settlementWindow || "normal";
      const alreadySettled = Boolean(state.settledBatches && state.settledBatches[kind]);

      if (kind === "b_quarter") {
        const windowOpen = win === "quarter_end" || win === "year_end";
        const excess = ov.books.breakout.aboveHwm;
        const toC = Math.round(excess * p.bQuarterToC);
        const toA = Math.round(excess * p.bQuarterToA);
        const keepB = Math.max(0, Number((excess - toC - toA).toFixed(2)));
        const maxCash = ov.books.breakout.liquidCash;
        const cashOk = (toC + toA) <= maxCash;
        const canRun = windowOpen && !alreadySettled && excess > 0 && (toC + toA) > 0 && cashOk;
        const blockReason = alreadySettled
          ? "本期季末分流已完成"
          : excess <= 0
            ? "未突破历史高水位（¥" + fmtMoney(ov.books.breakout.hwm) + "），按规则不抽血"
            : !windowOpen
              ? "未到季末结算窗口（仅 3/6/9/12 月末解锁执行）"
              : !cashOk
                ? "账本 B 活期现金不足 ¥" + fmtMoney(toC + toA) + "，请先变现停泊债"
                : "";
        return {
          kind, title: "账本 B 季末高水位分流",
          sourceId: "breakout", equity: ov.books.breakout.totalAssets, hwm: ov.books.breakout.hwm,
          excess, windowOpen, windowTag: "待季末结算", alreadySettled, cashOk, canRun, blockReason,
          legs: [
            { toId: "dividend", label: "→ 账本 C (" + Math.round(p.bQuarterToC * 100) + "%)", amt: toC },
            { toId: "rotation", label: "→ 账本 A (" + Math.round(p.bQuarterToA * 100) + "%)", amt: toA }
          ].filter((x) => x.amt > 0),
          keepAmt: keepB,
          keepLabel: "留 B 复利 ¥" + fmtMoney(keepB) + " (" + Math.round((1 - p.bQuarterToC - p.bQuarterToA) * 100) + "%)"
        };
      }
      if (kind === "a_year") {
        const windowOpen = win === "year_end";
        const excess = ov.books.rotation.aboveHwm;
        const toC = Math.round(excess * p.aYearToC);
        const keepA = Math.max(0, Number((excess - toC).toFixed(2)));
        const maxCash = ov.books.rotation.liquidCash;
        const cashOk = toC <= maxCash;
        const canRun = windowOpen && !alreadySettled && excess > 0 && toC > 0 && cashOk;
        const blockReason = alreadySettled
          ? "本期年末分流已完成"
          : excess <= 0
            ? "未突破历史高水位（¥" + fmtMoney(ov.books.rotation.hwm) + "），按规则不抽血"
            : !windowOpen
              ? "未到年末结算窗口（仅每年 12 月末解锁执行）"
              : !cashOk
                ? "账本 A 活期现金不足 ¥" + fmtMoney(toC) + "，请先变现停泊债"
                : "";
        return {
          kind, title: "账本 A 年末高水位分流",
          sourceId: "rotation", equity: ov.books.rotation.totalAssets, hwm: ov.books.rotation.hwm,
          excess, windowOpen, windowTag: "待年末结算", alreadySettled, cashOk, canRun, blockReason,
          legs: [{ toId: "dividend", label: "→ 账本 C (" + Math.round(p.aYearToC * 100) + "%)", amt: toC }].filter((x) => x.amt > 0),
          keepAmt: keepA,
          keepLabel: "留 A 复利 ¥" + fmtMoney(keepA) + " (" + Math.round((1 - p.aYearToC) * 100) + "%)"
        };
      }
      const windowOpen = win === "year_end";
      const excess = ov.bExcessAmt;
      const toC = Math.round(excess * 0.5);
      const toA = Math.max(0, Number((excess - toC).toFixed(2)));
      const cashOk = excess <= ov.books.breakout.liquidCash;
      const canRun = windowOpen && !alreadySettled && excess > 0 && cashOk;
      const blockReason = alreadySettled
        ? "本期年末削峰已完成"
        : excess <= 0
          ? "账本 B 当前占进攻盘 " + (ov.bOffensePct * 100).toFixed(1) + "%，未超过 " + Math.round(p.bCapOfOffense * 100) + "% 上限"
          : !windowOpen
            ? "未到年末核对窗口（仅每年 12 月末执行削峰）"
            : "账本 B 活期现金不足，请先变现停泊债";
      return {
        kind: "b_shave", title: "账本 B 年末超上限削峰",
        sourceId: "breakout", equity: ov.books.breakout.totalAssets, hwm: ov.books.breakout.hwm,
        excess, windowOpen, windowTag: "待年末核对", alreadySettled, cashOk, canRun, blockReason,
        legs: [
          { toId: "dividend", label: "→ 账本 C (50%)", amt: toC },
          { toId: "rotation", label: "→ 账本 A (50%)", amt: toA }
        ].filter((x) => x.amt > 0),
        keepAmt: 0,
        keepLabel: "削峰后 B 回归 " + Math.round(p.bCapOfOffense * 100) + "% 上限"
      };
    }

    function recordHwmShunt(kind, date, note) {
      const prev = previewHwmShunt(kind);
      if (!prev.canRun || !prev.legs.length) return { ok: false, reason: prev.blockReason };
      const d = date || "2026-12-01";
      const batchId = nextId("HWM");
      const src = prev.sourceId;
      let totalOut = 0;

      const prevSrcHwm = state.hwmByStrategy[src];
      prev.legs.forEach((leg) => {
        totalOut += leg.amt;
        state.cashByStrategy[src] = Math.max(0, Number(((state.cashByStrategy[src] || 0) - leg.amt).toFixed(2)));
        state.cashByStrategy[leg.toId] = Number(((state.cashByStrategy[leg.toId] || 0) + leg.amt).toFixed(2));
        state.hwmByStrategy[leg.toId] = Number(((state.hwmByStrategy[leg.toId] || 0) + leg.amt).toFixed(2));
        state.transfers.unshift({
          id: nextId("CF"),
          date: d,
          type: "transfer",
          ruleTag: prev.kind,
          batchId,
          prevSrcHwm,
          strategyId: src,
          fromStrategyId: src,
          toStrategyId: leg.toId,
          fromAccount: getBookAccountName(src),
          toAccount: getBookAccountName(leg.toId),
          amount: leg.amt,
          note: (note ? note + " · " : "") + prev.title + "（超前高 ¥" + fmtMoney(prev.excess) + "，" + leg.label + "）",
          reversed: false,
          reversalOf: null
        });
      });

      state.hwmByStrategy[src] = Number(Math.max(0, prev.equity - totalOut).toFixed(2));
      if (state.settledBatches) state.settledBatches[kind] = batchId;
      emit();
      return { ok: true, batchId, totalOut, preview: prev };
    }

    /* ===== 业务回写与补录接口 ===== */
    function recordDecisionBuys(execDate, rows, note) {
      const active = (rows || []).filter((r) => r.included && r.lotShares > 0);
      if (!active.length) return [];
      const date = execDate || "2026-12-01";
      const totalOutlay = active.reduce((s, r) => s + Number(r.rowOutlay || r.paidAmt || 0), 0);
      const createdTradeIds = [];
      const prevCash = Number(state.cashByStrategy.rotation || 0);
      const actualDeducted = totalOutlay > 0 ? Math.min(prevCash, Number(totalOutlay.toFixed(2))) : 0;
      let remDeduct = actualDeducted;
      active.forEach((r, idx) => {
        const outlay = Number(r.rowOutlay || r.paidAmt || 0);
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
        const tid = nextId("TR");
        createdTradeIds.push(tid);
        const devNote = r.isDeviated && r.deviationLabel ? ("[" + r.deviationLabel + "] ") : "";
        const baseNote = note ? ("05 月度决策回写 · " + note) : "05 月度决策回写买入";
        const partDeduct = idx === active.length - 1
          ? Number(remDeduct.toFixed(2))
          : Number(Math.min(remDeduct, totalOutlay > 0 ? (actualDeducted * (outlay / totalOutlay)) : 0).toFixed(2));
        remDeduct = Math.max(0, Number((remDeduct - partDeduct).toFixed(2)));
        state.trades.unshift({
          id: tid,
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
          cashDeducted: partDeduct,
          realizedPnl: null,
          deviationTag: r.isDeviated ? (r.deviationTag || null) : null,
          deviationLabel: r.isDeviated ? (r.deviationLabel || null) : null,
          note: devNote + baseNote,
          reversed: false,
          reversalOf: null
        });
      });
      if (actualDeducted > 0) {
        state.cashByStrategy.rotation = Math.max(0, Number((prevCash - actualDeducted).toFixed(2)));
      }
      emit();
      return createdTradeIds;
    }

    function reverseDecisionBuys(tradeIds) {
      if (!Array.isArray(tradeIds) || !tradeIds.length) return;
      const idSet = new Set(tradeIds);
      let refund = 0;
      const remaining = [];
      state.trades.forEach((t) => {
        if (idSet.has(t.id) && !t.reversed) {
          refund += (typeof t.cashDeducted === "number") ? t.cashDeducted : Math.abs(Number(t.netCashflow) || 0);
          const lot = state.lots.find((l) => l.lotId === t.lotId && l.strategyId === t.strategyId);
          if (lot) {
            lot.shares = Math.max(0, lot.shares - t.shares);
          }
        } else {
          remaining.push(t);
        }
      });
      state.trades = remaining;
      if (refund > 0) {
        state.cashByStrategy.rotation = Number(((state.cashByStrategy.rotation || 0) + refund).toFixed(2));
      }
      emit();
    }

    function applyDailySyncStep(syncInfo) {
      const info = syncInfo || {};
      const lot = state.lots.find((l) => l.lotId === "2026-10-家电" && l.shares > 0);
      if (lot && info.applianceClose) {
        lot.curPrice = Number(info.applianceClose);
        lot.stickyStopSince = lot.stickyStopSince || "2026-11-27";
        lot.stickyStopOverdue = (lot.stickyStopOverdue || 2) + 1;
      }
      emit();
    }

    /* ===== 策略 C · 永续红利参数与买卖回写（严格遵守单向阀一：L4 除名资金 100% 回流 C 待投池） ===== */
    function getDividendParams() {
      return Object.assign({}, state.dividendParams);
    }

    function setDividendParams(patch, meta) {
      const prev = getDividendParams();
      const next = Object.assign({}, prev, patch || {});
      const changes = [];
      const labels = {
        l1TopPct: "市值入选前 N%",
        l2DivYears: "连续派息年限",
        l2MaxDpsDropPct: "历史 DPS 最大降幅%",
        l2RoeMinPct: "5 年均 ROE 底线%",
        l2PayoutBankPct: "金融最低分红率%",
        l2PayoutNonFinPct: "非金融最低分红率%",
        l3BankFloorPct: "金融股息底线%",
        l3NonFinFloorPct: "非金融股息底线%",
        l3BankSpreadPct: "金融超国债利差%",
        l3NonFinSpreadPct: "非金融超国债利差%",
        l3PctileMin: "5 年历史分位门槛%",
        l3MaxStocks: "总持仓家数上限",
        l3MaxPerTrack: "单赛道家数上限",
        l3TrackCapPct: "单赛道现金流上限%",
        l3StockCapPct: "单标的持仓上限%",
        l3CooldownDays: "同标的买入冷却日",
        l3MonthlyCap: "每月最多出手笔数",
        l3MinCashYuan: "待投池起买门槛",
        l4ConsecYears: "连续恶化观察年数",
        l4DpsDropPct: "常规 DPS 除名降幅%"
      };
      Object.keys(labels).forEach((k) => {
        if (next[k] !== undefined && Number(next[k]) !== Number(prev[k])) {
          next[k] = Number(next[k]);
          changes.push(labels[k] + " " + prev[k] + " → " + next[k]);
        }
      });
      state.dividendParams = next;
      if (changes.length && (!meta || meta.recordRevision !== false)) {
        recordRuleRevision({
          domain: "策略 C · 永续红利参数",
          summary: "调整 " + changes.length + " 项红利漏斗与买点参数",
          reason: (meta && meta.reason) || "策略 C 参数维护",
          changes
        });
      }
      emit();
      return getDividendParams();
    }

    function recordDividendBuy(entry) {
      if (!entry) return { ok: false, reason: "缺少买入记录" };
      const shares = Math.max(100, Math.floor((Number(entry.shares) || 0) / 100) * 100);
      const price = Math.max(0.01, Number(entry.price) || 0);
      const fee = Math.max(0, Number(entry.fee) || 0);
      const gross = Number((shares * price).toFixed(2));
      const outlay = Number((gross + fee).toFixed(2));
      const avail = Number((state.cashByStrategy.dividend || 0).toFixed(2));
      if (outlay > avail + 0.01) {
        return { ok: false, reason: "红利待投池余额 ¥" + fmtMoney(avail) + " 不足本次买入含费 ¥" + fmtMoney(outlay) };
      }
      const date = entry.date || "2026-12-01";
      const code = String(entry.code || "").trim();
      const shortId = code.replace(/\.(SH|SZ)$/i, "");
      const lotId = "C-" + shortId;
      const exist = state.lots.find((l) => l.strategyId === "dividend" && (l.code === code || l.lotId === lotId));
      const prevLotSnapshot = exist
        ? { existed: true, shares: exist.shares, buyPrice: exist.buyPrice, curPrice: exist.curPrice, dps: exist.dps }
        : { existed: false };
      if (exist) {
        const nextShares = exist.shares + shares;
        exist.buyPrice = Number(((exist.shares * exist.buyPrice + gross) / nextShares).toFixed(3));
        exist.shares = nextShares;
        exist.curPrice = price;
        if (entry.dps !== undefined) exist.dps = Number(entry.dps) || exist.dps;
      } else {
        state.lots.push({
          lotId,
          strategyId: "dividend",
          etfId: shortId,
          name: entry.name || shortId,
          code,
          track: entry.track || "公共能源",
          assetType: "高息个股",
          buyDate: date,
          shares,
          buyPrice: price,
          curPrice: price,
          peakPrice: price,
          riskLine: null,
          dps: Number(entry.dps) || 0,
          l4Status: "ok",
          l4Note: "L3 绿灯限价买入建仓",
          isParking: false
        });
      }
      state.cashByStrategy.dividend = Math.max(0, Number((avail - outlay).toFixed(2)));
      const tid = nextId("TR");
      state.trades.unshift({
        id: tid,
        date,
        strategyId: "dividend",
        type: "buy",
        name: entry.name || shortId,
        code,
        lotId,
        price,
        shares,
        grossAmt: gross,
        fee: Number(fee.toFixed(2)),
        netCashflow: Number((-outlay).toFixed(2)),
        realizedPnl: null,
        note: entry.note || "策略 C · 绿灯限价买入",
        prevBuyPrice: prevLotSnapshot.existed ? prevLotSnapshot.buyPrice : null,
        reversed: false,
        reversalOf: null
      });
      emit();
      return { ok: true, tradeId: tid, outlay, lotId, prevLotSnapshot };
    }

    function undoDividendBuy(undoInfo) {
      if (!undoInfo || !undoInfo.tradeId || !undoInfo.lotId) return { ok: false };
      const idx = state.lots.findIndex((l) => l.strategyId === "dividend" && l.lotId === undoInfo.lotId);
      if (idx !== -1) {
        const snap = undoInfo.prevLotSnapshot;
        if (snap && snap.existed) {
          state.lots[idx].shares = snap.shares;
          state.lots[idx].buyPrice = snap.buyPrice;
          state.lots[idx].curPrice = snap.curPrice;
          state.lots[idx].dps = snap.dps;
        } else {
          state.lots.splice(idx, 1);
        }
      }
      const tIdx = state.trades.findIndex((t) => t.id === undoInfo.tradeId);
      if (tIdx !== -1) state.trades.splice(tIdx, 1);
      const outlay = Number(undoInfo.outlay) || 0;
      state.cashByStrategy.dividend = Number(((state.cashByStrategy.dividend || 0) + outlay).toFixed(2));
      emit();
      return { ok: true };
    }

    function recordDividendDelist(entry) {
      if (!entry || !entry.code) return { ok: false, reason: "未指定除名标的" };
      const lot = state.lots.find((l) => l.strategyId === "dividend" && l.code === entry.code && l.shares > 0);
      if (!lot) return { ok: false, reason: "未找到该策略 C 在途持仓" };
      const sellShares = lot.shares;
      const price = Math.max(0.01, Number(entry.price) || lot.curPrice);
      const gross = Number((sellShares * price).toFixed(2));
      const fee = entry.fee !== undefined ? Math.max(0, Number(entry.fee) || 0) : Number(Math.max(1, gross * 0.00115).toFixed(2));
      const netProceeds = Math.max(0, Number((gross - fee).toFixed(2)));
      const realizedPnl = Number((netProceeds - sellShares * lot.buyPrice).toFixed(2));
      lot.shares = 0;
      /* 严守单向阀一：L4 除名清仓资金 100% 回流策略 C 红利待投池，绝不流出 */
      state.cashByStrategy.dividend = Number(((state.cashByStrategy.dividend || 0) + netProceeds).toFixed(2));
      const tid = nextId("TR");
      state.trades.unshift({
        id: tid,
        date: entry.date || "2026-12-01",
        strategyId: "dividend",
        type: "sell",
        name: lot.name,
        code: lot.code,
        lotId: lot.lotId,
        price,
        shares: sellShares,
        grossAmt: gross,
        fee,
        netCashflow: netProceeds,
        realizedPnl,
        note: entry.note || "策略 C · L4 年度体检除名清仓（资金全额回流红利待投池）",
        reversed: false,
        reversalOf: null
      });
      emit();
      return { ok: true, tradeId: tid, fee, netProceeds, realizedPnl, shares: sellShares, price, name: lot.name, code: lot.code };
    }

    function undoDividendDelist(undoInfo) {
      if (!undoInfo || !undoInfo.code || !undoInfo.tradeId) return { ok: false };
      const lot = state.lots.find((l) => l.strategyId === "dividend" && l.code === undoInfo.code);
      if (lot) lot.shares = Number(undoInfo.shares) || 0;
      const idx = state.trades.findIndex((t) => t.id === undoInfo.tradeId);
      if (idx !== -1) state.trades.splice(idx, 1);
      const netProceeds = Number(undoInfo.netProceeds) || 0;
      state.cashByStrategy.dividend = Math.max(0, Number(((state.cashByStrategy.dividend || 0) - netProceeds).toFixed(2)));
      emit();
      return { ok: true };
    }

    function setDividendLotL4Status(code, status, note) {
      const lot = state.lots.find((l) => l.strategyId === "dividend" && l.code === code && l.shares > 0);
      if (!lot) return false;
      lot.l4Status = status === "alert" ? "alert" : "ok";
      if (note !== undefined) lot.l4Note = note;
      emit();
      return true;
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
      if (amt <= 0) return { ok: false, reason: "金额需大于 0" };
      const p = state.fundingPolicy;
      const validIds = ["rotation", "breakout", "dividend"];
      const sid = validIds.includes(entry.strategyId) ? entry.strategyId : "rotation";
      const toSid = validIds.includes(entry.toStrategyId) ? entry.toStrategyId : "";

      if (type === "transfer") {
        if (!toSid) return { ok: false, reason: "请选择转入目标账本" };
        if (toSid === sid) return { ok: false, reason: "转出账本与转入账本不能相同" };
      }

      if (p.lockCNoOutflow && sid === "dividend" && (type === "withdraw" || type === "transfer")) {
        return { ok: false, reason: "触发单向阀一：账本 C 只进不出，禁止外部提现或回流至 A/B" };
      }
      if (p.lockNoBailoutB && type === "transfer" && toSid === "breakout" && (sid === "rotation" || sid === "dividend")) {
        return { ok: false, reason: "触发单向阀二：禁止从账本 A/C 向账本 B 划转补亏" };
      }

      if (type === "withdraw" || type === "transfer") {
        const availCash = Number((state.cashByStrategy[sid] || 0).toFixed(2));
        if (amt > availCash + 0.005) {
          const bk = STRATEGY_SHORT[sid] || sid;
          return {
            ok: false,
            reason: bk + " 当前可用活期仅 ¥" + fmtMoney(availCash) + "，超出余额（如需更大额度请先执行停泊债变现）"
          };
        }
      }

      let signedAmt = amt;
      let fromAcc = "场外结余";
      let toAcc = getBookAccountName(sid);
      let fromSid = null;
      let targetSid = sid;
      let prevSrcHwm = null;

      if (type === "deposit") {
        state.cashByStrategy[sid] = Number(((state.cashByStrategy[sid] || 0) + amt).toFixed(2));
        state.hwmByStrategy[sid] = Number(((state.hwmByStrategy[sid] || 0) + amt).toFixed(2));
      } else if (type === "withdraw") {
        signedAmt = -amt;
        fromSid = sid;
        targetSid = null;
        fromAcc = getBookAccountName(sid);
        toAcc = "外部银行卡";
        prevSrcHwm = state.hwmByStrategy[sid] || 0;
        state.cashByStrategy[sid] = Math.max(0, Number(((state.cashByStrategy[sid] || 0) - amt).toFixed(2)));
        state.hwmByStrategy[sid] = Math.max(0, Number(((state.hwmByStrategy[sid] || 0) - amt).toFixed(2)));
      } else {
        fromSid = sid;
        targetSid = toSid;
        fromAcc = getBookAccountName(sid);
        toAcc = getBookAccountName(toSid);
        prevSrcHwm = state.hwmByStrategy[sid] || 0;
        state.cashByStrategy[sid] = Math.max(0, Number(((state.cashByStrategy[sid] || 0) - amt).toFixed(2)));
        state.cashByStrategy[toSid] = Number(((state.cashByStrategy[toSid] || 0) + amt).toFixed(2));
        state.hwmByStrategy[sid] = Math.max(0, Number(((state.hwmByStrategy[sid] || 0) - amt).toFixed(2)));
        state.hwmByStrategy[toSid] = Number(((state.hwmByStrategy[toSid] || 0) + amt).toFixed(2));
      }

      state.transfers.unshift({
        id: nextId("CF"),
        date: entry.date || "2026-12-01",
        type,
        ruleTag: type === "transfer" ? "manual_xfer" : type,
        batchId: null,
        strategyId: sid,
        fromStrategyId: fromSid,
        toStrategyId: targetSid,
        fromAccount: fromAcc,
        toAccount: toAcc,
        amount: signedAmt,
        prevSrcHwm,
        note: entry.note || (type === "transfer" ? "跨账本资金划转" : type === "withdraw" ? "外部资金提取" : "场外单账本定向转入"),
        reversed: false,
        reversalOf: null
      });
      emit();
      return { ok: true };
    }

    /* 不可变台账冲正（红冲留痕，绝不硬删原记录；同批切分资金联动整批冲正防账不平） */
    function reverseEntry(kind, id) {
      const arr = kind === "dividends" ? state.dividends : kind === "transfers" ? state.transfers : state.trades;
      const orig = arr.find((x) => x.id === id);
      if (!orig || orig.reversed || orig.reversalOf) return false;

      if (kind === "dividends") {
        orig.reversed = true;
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
        const targets = orig.batchId
          ? arr.filter((x) => x.batchId === orig.batchId && !x.reversed && !x.reversalOf)
          : [orig];
        targets.forEach((item) => {
          item.reversed = true;
          if (item.type === "deposit") {
            const toSid = item.toStrategyId || item.strategyId;
            state.cashByStrategy[toSid] = Math.max(0, Number(((state.cashByStrategy[toSid] || 0) - Math.abs(item.amount)).toFixed(2)));
            state.hwmByStrategy[toSid] = Math.max(0, Number(((state.hwmByStrategy[toSid] || 0) - Math.abs(item.amount)).toFixed(2)));
          } else if (item.type === "withdraw") {
            const fromSid = item.fromStrategyId || item.strategyId;
            state.cashByStrategy[fromSid] = Number(((state.cashByStrategy[fromSid] || 0) + Math.abs(item.amount)).toFixed(2));
            if (typeof item.prevSrcHwm === "number") {
              state.hwmByStrategy[fromSid] = item.prevSrcHwm;
            } else {
              state.hwmByStrategy[fromSid] = Number(((state.hwmByStrategy[fromSid] || 0) + Math.abs(item.amount)).toFixed(2));
            }
          } else if (item.type === "transfer") {
            if (item.fromStrategyId) {
              state.cashByStrategy[item.fromStrategyId] = Number(((state.cashByStrategy[item.fromStrategyId] || 0) + Math.abs(item.amount)).toFixed(2));
              if (typeof item.prevSrcHwm === "number") {
                state.hwmByStrategy[item.fromStrategyId] = item.prevSrcHwm;
              }
            }
            if (item.toStrategyId) {
              state.cashByStrategy[item.toStrategyId] = Math.max(0, Number(((state.cashByStrategy[item.toStrategyId] || 0) - Math.abs(item.amount)).toFixed(2)));
              if (item.ruleTag === "b_quarter" || item.ruleTag === "a_year" || item.ruleTag === "b_shave" || item.ruleTag === "manual_xfer") {
                state.hwmByStrategy[item.toStrategyId] = Math.max(0, Number(((state.hwmByStrategy[item.toStrategyId] || 0) - Math.abs(item.amount)).toFixed(2)));
                if (state.settledBatches && state.settledBatches[item.ruleTag] === item.batchId) {
                  state.settledBatches[item.ruleTag] = null;
                }
              }
            }
          }
          arr.unshift(Object.assign({}, item, {
            id: nextId("CF"),
            amount: -item.amount,
            note: "[红冲] 冲正原单 " + item.id + (item.batchId ? ("（联动批次 " + item.batchId + "）") : ""),
            reversed: false,
            reversalOf: item.id
          }));
        });
      } else {
        orig.reversed = true;
        const sid = orig.strategyId;
        const deltaCash = -(Number(orig.netCashflow) || 0);
        if (sid && Object.prototype.hasOwnProperty.call(state.cashByStrategy, sid)) {
          state.cashByStrategy[sid] = Math.max(0, Number(((state.cashByStrategy[sid] || 0) + deltaCash).toFixed(2)));
        }
        const absShares = Math.abs(Number(orig.shares) || 0);
        if (orig.type === "bond_park" || orig.type === "bond_redeem") {
          const pLot = state.lots.find((l) => l.strategyId === sid && l.isParking && (l.lotId === orig.lotId || l.code === orig.code));
          if (pLot) {
            pLot.shares = orig.type === "bond_park"
              ? Math.max(0, pLot.shares - absShares)
              : pLot.shares + absShares;
          }
        } else if (orig.type === "buy") {
          const bLot = state.lots.find((l) => l.strategyId === sid && !l.isParking && ((orig.lotId && l.lotId === orig.lotId) || l.code === orig.code));
          if (bLot) {
            bLot.shares = Math.max(0, bLot.shares - absShares);
            if (bLot.shares > 0 && typeof orig.prevBuyPrice === "number") {
              bLot.buyPrice = orig.prevBuyPrice;
            }
          }
        } else if (orig.type === "sell") {
          const sLot = state.lots.find((l) => l.strategyId === sid && !l.isParking && ((orig.lotId && l.lotId === orig.lotId) || l.code === orig.code));
          if (sLot) {
            sLot.shares += absShares;
          } else if (absShares > 0) {
            state.lots.push({
              lotId: orig.lotId || ((orig.date || "2026-12-01").slice(0, 7) + "-" + (orig.name || "恢复批次")),
              strategyId: sid || "rotation",
              etfId: String(orig.code || "").replace(/\.(SH|SZ)$/i, ""),
              name: orig.name || "恢复持仓",
              code: orig.code || "—",
              track: "已恢复",
              buyDate: orig.date || "2026-12-01",
              shares: absShares,
              buyPrice: Number(orig.price) || 1,
              curPrice: Number(orig.price) || 1,
              peakPrice: Number(orig.price) || 1,
              riskLine: null,
              isParking: false
            });
          }
        }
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

    function getSettlementWindow() {
      return state.settlementWindow || "normal";
    }

    function setSettlementWindow(win) {
      if (["normal", "quarter_end", "year_end"].includes(win)) {
        state.settlementWindow = win;
        emit();
      }
    }

    function reverseBatch(batchId) {
      if (!batchId) return false;
      const first = state.transfers.find((x) => x.batchId === batchId && !x.reversed && !x.reversalOf);
      if (!first) return false;
      return reverseEntry("transfers", first.id);
    }

    /* 同步策略 B（趋势突破）实时在途持仓与现金池，确保「当前持仓 / 全盘汇总」与策略 B 作业台单一事实源一致 */
    function syncBreakoutSnapshot(snap) {
      if (!snap) return;
      const kept = state.lots.filter((l) => l.strategyId !== "breakout" || l.isParking);
      const brkLots = (snap.holdings || [])
        .filter((h) => h.shares > 0)
        .map((h) => {
          const bars = h.bars || [];
          const startIdx = Math.max(0, h.entryBarIdx || 0);
          let peakP = Math.max(h.curPrice || 0, h.avgCost || 0);
          for (let i = startIdx; i < bars.length; i++) {
            const bh = Number(bars[i].h || bars[i].c || 0);
            if (bh > peakP) peakP = bh;
          }
          return {
            lotId: h.id,
            strategyId: "breakout",
            etfId: h.code,
            name: h.name,
            code: h.code,
            track: h.subLabel || "平台突破",
            assetType: "突破个股",
            buyDate: h.entryDate || "2026-11-01",
            shares: h.shares,
            buyPrice: h.avgCost,
            curPrice: h.curPrice,
            peakPrice: Number(peakP.toFixed(2)),
            riskLine: h.curStop,
            isParking: false,
            sub: h.sub || "platform",
            subShort: h.subShort || "平台",
            industry: h.industry || "",
            firstEntryPrice: h.firstEntryPrice || h.avgCost,
            riskUnitR: h.riskUnitR || snap.baseRisk1R || 2000,
            addCount: h.addCount || 0,
            maxAddCount: h.maxAddCount || snap.maxAddCount || 3,
            stopTriggered: Boolean(h.stopTriggered),
            breakeven: Boolean(h.breakeven),
            lockedProfitYuan: h.lockedProfitYuan || 0,
            lockedProfitR: h.lockedProfitR || 0,
            occupiedRiskYuan: h.occupiedRiskYuan || 0,
            freeRiskYuan: h.freeRiskYuan || 0,
            canAddNow: Boolean(h.fourGates && h.fourGates.allPass),
            releasedShares: (h.fourGates && h.fourGates.releasedShares) || 0,
            pnlR: h.pnlR || 0
          };
        });
      state.lots = kept.concat(brkLots);
      if (snap.cashPool !== undefined && snap.cashPool !== null) {
        state.cashByStrategy.breakout = Number(Number(snap.cashPool).toFixed(2));
      }
      const totalOcc = brkLots.reduce((s, l) => s + Math.max(0, l.occupiedRiskYuan || 0), 0);
      const r1 = Number(snap.baseRisk1R || 2000);
      state.breakoutMeta = {
        baseRisk1R: r1,
        maxAddCount: Number(snap.maxAddCount || 3),
        totalLockedProfitYuan: Number(snap.totalLockedProfitYuan || 0),
        totalLockedProfitR: Number(snap.totalLockedProfitR || 0),
        totalOccupiedRiskYuan: Number(totalOcc.toFixed(2)),
        totalOccupiedRiskR: r1 > 0 ? Number((totalOcc / r1).toFixed(2)) : 0,
        totalPnlR: Number(snap.totalPnlR || 0)
      };
      if (state.hwmByStrategy.breakout <= 12000 && snap.totalAssets > 50000) {
        state.hwmByStrategy.breakout = Math.round(snap.totalAssets * 0.96);
      }
      emit();
    }

    /* 记录策略 B 作业台确认成交（开仓/加仓/止损平仓/提前减仓），现金与持仓由 syncBreakoutSnapshot 原子同步 */
    function recordBreakoutTrade(entry) {
      if (!entry) return null;
      const id = nextId("TR");
      state.trades.unshift({
        id,
        date: entry.date || "2026-12-01",
        strategyId: "breakout",
        type: entry.type || "buy",
        name: entry.name || "策略 B 标的",
        code: entry.code || "",
        lotId: entry.lotId || "",
        ticketId: entry.ticketId || null,
        price: Number(Number(entry.price || 0).toFixed(2)),
        shares: Math.max(0, Math.round(Number(entry.shares || 0))),
        grossAmt: Number(Number(entry.grossAmt || 0).toFixed(2)),
        fee: Number(Number(entry.fee || 0).toFixed(2)),
        netCashflow: Number(Number(entry.netCashflow || 0).toFixed(2)),
        realizedPnl: entry.realizedPnl === null || entry.realizedPnl === undefined ? null : Number(Number(entry.realizedPnl).toFixed(2)),
        note: entry.note || "策略 B 作业台执行",
        reversed: false,
        reversalOf: null
      });
      emit();
      return id;
    }

    /* 策略 B 作业台撤销执行票时同步红冲对应成交流水（不重复改动现金，由 syncBreakoutSnapshot 统一对齐） */
    function reverseBreakoutTrade(tradeId) {
      if (!tradeId) return false;
      const orig = state.trades.find((t) => t.id === tradeId);
      if (!orig || orig.reversed || orig.reversalOf) return false;
      orig.reversed = true;
      state.trades.unshift(Object.assign({}, orig, {
        id: nextId("TR"),
        shares: -orig.shares,
        grossAmt: -orig.grossAmt,
        netCashflow: -orig.netCashflow,
        realizedPnl: orig.realizedPnl !== null && orig.realizedPnl !== undefined ? -orig.realizedPnl : null,
        note: "[红冲] 策略 B 撤销原单 " + orig.id,
        reversed: false,
        reversalOf: orig.id
      }));
      emit();
      return true;
    }

    return {
      STRATEGIES,
      STRATEGY_SHORT,
      DEFAULT_FUNDING_POLICY,
      DEFAULT_SYSTEM_PREFS,
      getStrategyMeta,
      subscribe(fn) {
        if (typeof fn === "function") listeners.push(fn);
        return () => {
          const i = listeners.indexOf(fn);
          if (i !== -1) listeners.splice(i, 1);
        };
      },
      syncBreakoutSnapshot,
      recordBreakoutTrade,
      reverseBreakoutTrade,
      getSummary,
      getComposition,
      getFundingPolicy,
      setFundingPolicy,
      resetFundingPolicy,
      getSystemPrefs,
      setSystemPrefs,
      getRoutineSchedules,
      setRoutineSchedules,
      getIntegrationPrefs,
      setIntegrationPrefs,
      getRuleRevisions,
      recordRuleRevision,
      getOpeningCalibration,
      applyOpeningCalibration,
      getSettlementWindow,
      setSettlementWindow,
      getFundingOverview,
      previewExternalDeposit,
      recordExternalDeposit,
      previewHwmShunt,
      recordHwmShunt,
      getHoldingsByLot,
      getHoldingsBySymbol,
      getTrades,
      getDividends,
      getTransfers,
      recordDecisionBuys,
      reverseDecisionBuys,
      recordDecisionExit,
      applyDailySyncStep,
      DEFAULT_DIVIDEND_PARAMS,
      getDividendParams,
      setDividendParams,
      recordDividendBuy,
      undoDividendBuy,
      recordDividendDelist,
      undoDividendDelist,
      setDividendLotL4Status,
      recordDividend,
      recordBondTransfer,
      addManualTrade,
      addTransfer,
      reverseEntry,
      reverseBatch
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

/* 02 多视图集合舞台（Collection Stage）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.listCollectionStage.{
 *   mount, createDefaultItems, createLedgerItems, recalcItem,
 *   STAGES, LEDGER_TYPES, CURATED_COLUMNS, LEDGER_COLUMNS, CANDIDATE_CATALOG, renderSparkSvg
 * }
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const STAGES = [
    { key: "triggered", labelEx: "触发待买", labelAbs: "触发态", tagEx: "已入击球区", tagAbs: "已触发", warnDot: true },
    { key: "near", labelEx: "近击球区", labelAbs: "临近阈", tagEx: "近击球区", tagAbs: "临近线", warnDot: false },
    { key: "tracking", labelEx: "深度跟踪", labelAbs: "跟踪中", tagEx: "等待买点", tagAbs: "跟踪中", warnDot: false },
    { key: "paused", labelEx: "暂缓观察", labelAbs: "已暂缓", tagEx: "暂缓观察", tagAbs: "已暂缓", warnDot: false }
  ];

  const LEDGER_TYPES = [
    { key: "buy", labelEx: "买入建仓", labelAbs: "正向派生", tagEx: "买入" },
    { key: "sell", labelEx: "卖出止盈/止损", labelAbs: "反向派生", tagEx: "卖出" },
    { key: "dividend", labelEx: "现金分红", labelAbs: "收益事件", tagEx: "分红" },
    { key: "adjust", labelEx: "纠错红冲", labelAbs: "冲正留痕", tagEx: "纠错红冲" }
  ];

  /* 策展型（观察池）可配置表格列：默认 6 业务列（含微走势）无横向滚动；勾选扩展列后自动进入首列冻结宽表 */
  const CURATED_COLUMNS = [
    { key: "ident", labelEx: "标的标识（复合列）", labelAbs: "对象标识（复合列）", locked: true, defaultVisible: true },
    { key: "rule", labelEx: "规则位置", labelAbs: "规则位置标尺", defaultVisible: true },
    { key: "gapPct", labelEx: "距买点", labelAbs: "距触发线", defaultVisible: true, sortable: true },
    { key: "valPct", labelEx: "估值分位", labelAbs: "核心指标 A", defaultVisible: true, sortable: true },
    { key: "divYield", labelEx: "股息率", labelAbs: "核心指标 B", defaultVisible: true, sortable: true },
    { key: "spark", labelEx: "近60日走势", labelAbs: "趋势微图", defaultVisible: true },
    { key: "pe", labelEx: "动态 PE", labelAbs: "扩展指标 C", defaultVisible: false, wideOnly: true, sortable: true },
    { key: "roe", labelEx: "ROE", labelAbs: "扩展指标 D", defaultVisible: false, wideOnly: true, sortable: true },
    { key: "mcap", labelEx: "总市值(亿)", labelAbs: "规模体量", defaultVisible: false, wideOnly: true, sortable: true },
    { key: "thesis", labelEx: "核心关注理由", labelAbs: "定性摘要", defaultVisible: false, wideOnly: true },
    { key: "updatedAt", labelEx: "最近更新", labelAbs: "更新时间", defaultVisible: false, wideOnly: true }
  ];

  /* 派生只读型（交易流水）表格列 */
  const LEDGER_COLUMNS = [
    { key: "ident", labelEx: "标的与流水号", labelAbs: "对象与流水号", locked: true, defaultVisible: true },
    { key: "eventType", labelEx: "事件类型", labelAbs: "派生类型", defaultVisible: true },
    { key: "date", labelEx: "发生日期", labelAbs: "发生时间", defaultVisible: true },
    { key: "amount", labelEx: "发生金额(元)", labelAbs: "发生量值", defaultVisible: true, sortable: true },
    { key: "price", labelEx: "成交均价", labelAbs: "执行价", defaultVisible: true },
    { key: "ruleCheck", labelEx: "规则核对状态", labelAbs: "校验状态", defaultVisible: true },
    { key: "summary", labelEx: "派生摘要 / 备注", labelAbs: "事件摘要", defaultVisible: false, wideOnly: true }
  ];

  /* 候选标的库（供两步「搜索选标 → 设规则线 → 入池」弹窗检索使用） */
  const CANDIDATE_CATALOG = [
    {
      code: "CZ-J", nameEx: "成长样本 J", nameAbs: "候选对象 #10",
      sectorEx: "科技制造", sectorAbs: "分类 II", defaultStrategy: "策略 A · 周期轮动",
      price: 34.2, suggestedTrigger: 32.0, valPct: 26, divYield: 1.8, pe: 19.4, roe: 17.6, mcap: 640,
      spark: [38, 37.2, 36.5, 36.8, 35.9, 35.4, 34.9, 35.2, 34.6, 34.4, 34.1, 34.2],
      thesisEx: "国产替代订单可见度高，等待回踩 32.00 安全边际。"
    },
    {
      code: "DL-K", nameEx: "电力样本 K", nameAbs: "候选对象 #11",
      sectorEx: "能源公用", sectorAbs: "分类 III", defaultStrategy: "策略 C · 永续红利",
      price: 15.8, suggestedTrigger: 16.0, valPct: 22, divYield: 5.4, pe: 11.8, roe: 13.2, mcap: 1820,
      spark: [17.1, 16.9, 16.8, 16.5, 16.4, 16.3, 16.1, 16.0, 15.9, 15.8, 15.7, 15.8],
      thesisEx: "水电来水修复 + 稳健分红承诺，已触及红利压舱买点线。"
    },
    {
      code: "XF-L", nameEx: "食品样本 L", nameAbs: "候选对象 #12",
      sectorEx: "消费蓝筹", sectorAbs: "分类 I", defaultStrategy: "策略 A · 周期轮动",
      price: 52.6, suggestedTrigger: 48.0, valPct: 33, divYield: 3.6, pe: 21.5, roe: 22.8, mcap: 980,
      spark: [49.2, 50.1, 51.0, 50.8, 51.6, 52.2, 52.0, 52.9, 53.1, 52.7, 52.5, 52.6],
      thesisEx: "渠道库存健康、ROE 稳居 20%+，等待情绪回调入池。"
    },
    {
      code: "HG-M", nameEx: "化工样本 M", nameAbs: "候选对象 #13",
      sectorEx: "周期材料", sectorAbs: "分类 IV", defaultStrategy: "策略 B · 趋势突破",
      price: 21.4, suggestedTrigger: 20.5, valPct: 29, divYield: 3.1, pe: 14.2, roe: 11.4, mcap: 420,
      spark: [23.8, 23.1, 22.6, 22.9, 22.2, 21.9, 21.7, 21.5, 21.8, 21.5, 21.3, 21.4],
      thesisEx: "行业资本开支见顶回落，距底部区间仅差 +4.4%。"
    },
    {
      code: "YL-N", nameEx: "器械样本 N", nameAbs: "候选对象 #14",
      sectorEx: "消费蓝筹", sectorAbs: "分类 I", defaultStrategy: "策略 A · 周期轮动",
      price: 76.5, suggestedTrigger: 68.0, valPct: 44, divYield: 2.1, pe: 24.8, roe: 19.5, mcap: 1150,
      spark: [72.0, 73.1, 73.8, 74.5, 74.0, 75.2, 75.8, 76.1, 75.9, 76.4, 76.2, 76.5],
      thesisEx: "海外装机持续放量，先入深度跟踪等待估值消化。"
    },
    {
      code: "YH-P", nameEx: "银行样本 P", nameAbs: "候选对象 #15",
      sectorEx: "能源公用", sectorAbs: "分类 III", defaultStrategy: "策略 C · 永续红利",
      price: 7.45, suggestedTrigger: 7.20, valPct: 19, divYield: 6.1, pe: 5.4, roe: 10.8, mcap: 3260,
      spark: [7.8, 7.75, 7.7, 7.62, 7.6, 7.55, 7.52, 7.5, 7.48, 7.46, 7.44, 7.45],
      thesisEx: "高股息防御底仓候选，股息率超 6%，息差企稳观察。"
    }
  ];

  function recalcItem(item) {
    const gapPct = Number((((item.price - item.triggerPrice) / item.triggerPrice) * 100).toFixed(1));
    item.gapPct = gapPct;
    /* 标尺坐标：tick=72% 为触发买点线；越低于买点越靠右（进入击球区） */
    let pos = 72 - gapPct * 2.1;
    pos = Math.max(10, Math.min(92, Math.round(pos)));
    item.gaugePos = pos;
    item.gaugeTick = 72;
    return item;
  }

  function renderSparkSvg(points, stage) {
    const arr = Array.isArray(points) && points.length >= 2 ? points : [10, 10.2, 10.1, 10.3];
    const min = Math.min.apply(null, arr);
    const max = Math.max.apply(null, arr);
    const span = max - min || 1;
    const w = 78;
    const h = 22;
    const pad = 2.5;
    const coords = arr.map((v, i) => {
      const x = pad + (i / (arr.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return x.toFixed(1) + "," + y.toFixed(1);
    });
    const stroke = stage === "triggered"
      ? "#16a34a"
      : (stage === "near" ? "#b45309" : "#71717a");
    const last = coords[coords.length - 1].split(",");
    return (
      '<svg class="ls-cs-spark" viewBox="0 0 ' + w + " " + h + '" aria-hidden="true">' +
        '<polyline fill="none" stroke="' + stroke + '" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" points="' + coords.join(" ") + '" />' +
        '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="2.2" fill="' + stroke + '" />' +
      "</svg>"
    );
  }

  function createDefaultItems() {
    const raw = [
      {
        id: "w-1", code: "LC-A", nameEx: "蓝筹样本 A", nameAbs: "对象 #01",
        strategyEx: "策略 A · 周期轮动", strategyAbs: "归属 A", sectorEx: "消费蓝筹", sectorAbs: "分类 I",
        stage: "triggered", price: 42.8, triggerPrice: 43.5, valPct: 18, divYield: 4.2,
        pe: 14.6, roe: 21.4, mcap: 2140, updatedAt: "12-03",
        spark: [47.2, 46.8, 46.1, 45.9, 45.2, 44.8, 44.5, 44.0, 43.7, 43.2, 43.0, 42.8],
        thesisEx: "现金流稳健、历史估值 18% 低分位，回落至 43.50 击球区等待核对分批建仓。",
        thesisAbs: "满足核心定性条件 A，当前指标已回落至预设触发带。",
        ruleSummaryEx: "估值分位 ≤ 25% 且回踩买点线 43.50 触发分批建仓",
        ruleSummaryAbs: "满足核心阈值条件 A 且价格落入触发带",
        notes: [
          { date: "12-03", text: "今日盘中回落至 42.80，已落入击球区，等待核对单复核仓位上限。" },
          { date: "11-26", text: "三季报现金流稳健，维持买点线 43.50 不变。" }
        ]
      },
      {
        id: "w-2", code: "KJ-D", nameEx: "科技样本 D", nameAbs: "对象 #02",
        strategyEx: "策略 A · 周期轮动", strategyAbs: "归属 A", sectorEx: "科技制造", sectorAbs: "分类 II",
        stage: "triggered", price: 68.2, triggerPrice: 69.0, valPct: 24, divYield: 1.4,
        pe: 22.8, roe: 18.9, mcap: 1380, updatedAt: "12-03",
        spark: [74.5, 73.9, 73.2, 72.1, 71.8, 71.0, 70.6, 70.1, 69.5, 69.1, 68.6, 68.2],
        thesisEx: "核心订单增速 > 20%，与蓝筹样本 A 同日触发，需核对单一行业仓位约束后择优。",
        thesisAbs: "成长指标达标且触及预设边界线，需与同日触发对象横向权衡。",
        ruleSummaryEx: "订单增速 > 20% 且回落至 69.00 触发首笔试探仓",
        ruleSummaryAbs: "满足成长条件且指标触发边界线",
        notes: [
          { date: "12-03", text: "与蓝筹样本 A 同日触发，需核对单一行业仓位约束后择优。" },
          { date: "11-18", text: "毛利率企稳，上调跟踪优先级。" }
        ]
      },
      {
        id: "w-3", code: "GX-E", nameEx: "高息样本 E", nameAbs: "对象 #03",
        strategyEx: "策略 C · 永续红利", strategyAbs: "归属 C", sectorEx: "能源公用", sectorAbs: "分类 III",
        stage: "near", price: 18.6, triggerPrice: 18.0, valPct: 28, divYield: 5.6,
        pe: 9.8, roe: 14.5, mcap: 2890, updatedAt: "12-01",
        spark: [19.8, 19.6, 19.4, 19.5, 19.2, 19.0, 18.9, 18.8, 18.9, 18.7, 18.6, 18.6],
        thesisEx: "自由现金流覆盖分红 1.8 倍，距买点仅 +3.3%，继续耐心等待不提前伸手。",
        thesisAbs: "距阈值线不足 5%，处于临近观察带，维持纪律等待。",
        ruleSummaryEx: "股息率 ≥ 5.8%（对应 18.00）触发红利压舱加仓",
        ruleSummaryAbs: "距阈值线不足 5%，处于临近观察带",
        notes: [
          { date: "12-01", text: "距买点仅差 +3.3%，继续耐心等待不提前伸手。" }
        ]
      },
      {
        id: "w-4", code: "GY-F", nameEx: "公用样本 F", nameAbs: "对象 #04",
        strategyEx: "策略 C · 永续红利", strategyAbs: "归属 C", sectorEx: "能源公用", sectorAbs: "分类 III",
        stage: "near", price: 12.4, triggerPrice: 11.9, valPct: 31, divYield: 5.1,
        pe: 11.2, roe: 12.8, mcap: 1520, updatedAt: "11-29",
        spark: [13.1, 13.0, 12.9, 12.85, 12.8, 12.7, 12.6, 12.65, 12.55, 12.5, 12.42, 12.4],
        thesisEx: "长协落地后盈利确定性提升，回撤至 11.90 附近可分两批配置压舱位。",
        thesisAbs: "距阈值线 +4.2%，进入临近提示区间。",
        ruleSummaryEx: "回撤至 11.90 附近且分红承诺稳定时分两批建仓",
        ruleSummaryAbs: "距阈值线 +4.2%，进入临近提示区间",
        notes: [
          { date: "11-29", text: "电价长协落地，现金流确定性高。" }
        ]
      },
      {
        id: "w-5", code: "ZQ-B", nameEx: "周期样本 B", nameAbs: "对象 #05",
        strategyEx: "策略 B · 趋势突破", strategyAbs: "归属 B", sectorEx: "周期材料", sectorAbs: "分类 IV",
        stage: "tracking", price: 26.5, triggerPrice: 23.5, valPct: 46, divYield: 2.8,
        pe: 15.4, roe: 10.6, mcap: 760, updatedAt: "11-24",
        spark: [24.2, 24.8, 25.1, 25.9, 26.4, 27.0, 26.8, 26.6, 26.9, 26.7, 26.4, 26.5],
        thesisEx: "上月延迟止损造成 −2.1% 拖累，本轮严格等库存拐点与 23.50 买点线。",
        thesisAbs: "常态跟踪中，距离触发线尚有空间。",
        ruleSummaryEx: "库存周期拐点确认且价格 ≤ 23.50 方可启动波段仓",
        ruleSummaryAbs: "常态跟踪中，距离触发线尚有空间",
        notes: [
          { date: "11-24", text: "上月延迟止损造成 −2.1% 拖累，本轮严格等买点线。" }
        ]
      },
      {
        id: "w-6", code: "XF-C", nameEx: "消费样本 C", nameAbs: "对象 #06",
        strategyEx: "策略 B · 趋势突破", strategyAbs: "归属 B", sectorEx: "消费蓝筹", sectorAbs: "分类 I",
        stage: "tracking", price: 35.1, triggerPrice: 30.8, valPct: 52, divYield: 2.2,
        pe: 23.1, roe: 16.2, mcap: 890, updatedAt: "11-20",
        spark: [33.8, 34.1, 34.5, 34.9, 35.2, 35.6, 35.4, 35.0, 35.3, 35.2, 35.0, 35.1],
        thesisEx: "渠道去库存尚未完全结束，禁止未过核对单提前补仓，继续跟踪动销。",
        thesisAbs: "常态跟踪中，等待关键指标收敛。",
        ruleSummaryEx: "渠道去库存完成且估值回落至 35% 分位以下",
        ruleSummaryAbs: "常态跟踪中，等待估值收敛",
        notes: [
          { date: "11-20", text: "渠道动销仍偏弱，禁止未过核对单提前补仓。" }
        ]
      },
      {
        id: "w-7", code: "YY-G", nameEx: "医药样本 G", nameAbs: "对象 #07",
        strategyEx: "策略 A · 周期轮动", strategyAbs: "归属 A", sectorEx: "消费蓝筹", sectorAbs: "分类 II",
        stage: "tracking", price: 54.9, triggerPrice: 46.0, valPct: 39, divYield: 1.9,
        pe: 26.4, roe: 15.8, mcap: 1120, updatedAt: "11-20",
        spark: [50.4, 51.2, 52.0, 52.8, 53.5, 54.1, 54.6, 54.2, 54.8, 55.1, 54.7, 54.9],
        thesisEx: "核心创新管线将于 Q1 读出数据，若回踩 46.00 附近再纳入买入观察。",
        thesisAbs: "常态跟踪中，等待关键里程碑事件。",
        ruleSummaryEx: "核心管线读出数据后，若回踩 46.00 附近纳入买点",
        ruleSummaryAbs: "常态跟踪中，等待关键里程碑事件",
        notes: [
          { date: "11-20", text: "等待 Q1 临床进展公告，保持常规跟踪。" }
        ]
      },
      {
        id: "w-8", code: "ZZ-H", nameEx: "制造样本 H", nameAbs: "对象 #08",
        strategyEx: "策略 B · 趋势突破", strategyAbs: "归属 B", sectorEx: "科技制造", sectorAbs: "分类 II",
        stage: "paused", price: 81.4, triggerPrice: 62.0, valPct: 74, divYield: 0.8,
        pe: 36.2, roe: 13.4, mcap: 680, updatedAt: "11-15",
        spark: [65.2, 67.5, 69.8, 71.2, 73.4, 75.0, 76.8, 78.2, 79.1, 80.4, 80.9, 81.4],
        thesisEx: "短期涨幅过大、估值达 74% 分位，跌回 62.00 前移入暂缓观察以节省注意力。",
        thesisAbs: "显著远离规则区，已归档暂缓观察。",
        ruleSummaryEx: "估值偏高（74% 分位），跌回 62.00 前暂缓精力投入",
        ruleSummaryAbs: "显著远离规则区，已归档暂缓观察",
        notes: [
          { date: "11-15", text: "短期涨幅过大，性价比不足，移入暂缓观察。" }
        ]
      },
      {
        id: "w-9", code: "JR-I", nameEx: "金融样本 I", nameAbs: "对象 #09",
        strategyEx: "策略 C · 永续红利", strategyAbs: "归属 C", sectorEx: "能源公用", sectorAbs: "分类 III",
        stage: "paused", price: 9.85, triggerPrice: 8.1, valPct: 61, divYield: 4.8,
        pe: 6.9, roe: 11.1, mcap: 4120, updatedAt: "11-10",
        spark: [8.9, 9.05, 9.2, 9.3, 9.45, 9.5, 9.6, 9.72, 9.78, 9.8, 9.82, 9.85],
        thesisEx: "同组已有高息样本 E 与公用样本 F 优先级更高，PB 回落至 0.65x 再重估。",
        thesisAbs: "条件暂未就绪，维持暂缓状态。",
        ruleSummaryEx: "PB 回落至 0.65x（约 8.10）以内再重新评估",
        ruleSummaryAbs: "条件暂未就绪，维持暂缓状态",
        notes: [
          { date: "11-10", text: "优先配置高息样本 E 与公用样本 F，此处暂缓。" }
        ]
      }
    ];
    return raw.map(recalcItem);
  }

  /* 派生只读型（C 类）示例：交易与事件流水（禁止手动加行与物理删行，仅允许复盘备注与纠错冲正） */
  function createLedgerItems() {
    return [
      {
        id: "lg-1", ledgerNo: "TX-20261202-01", code: "LC-A", nameEx: "蓝筹样本 A", nameAbs: "对象 #01",
        strategyEx: "策略 A · 周期轮动", strategyAbs: "归属 A", eventType: "buy", stage: "buy",
        date: "2026-12-02", amount: 42900, qty: 1000, price: 42.90, ruleCheck: "已过核对单",
        summaryEx: "回踩买点线执行首笔 1/3 试探仓，单票仓位 6.4% 符合规则。",
        summaryAbs: "由上游决策核对单派生生成，校验通过，不可物理删除。",
        notes: [{ date: "12-02", text: "核对单编号 #CHK-109 审核通过，纪律执行良好。" }]
      },
      {
        id: "lg-2", ledgerNo: "TX-20261128-04", code: "ZQ-B", nameEx: "周期样本 B", nameAbs: "对象 #05",
        strategyEx: "策略 B · 趋势突破", strategyAbs: "归属 B", eventType: "sell", stage: "sell",
        date: "2026-11-28", amount: -31800, qty: 1200, price: 26.50, ruleCheck: "延迟止损",
        summaryEx: "跌破波段止损线后延迟 2 日才清仓，造成 −2.1% 额外拖累。",
        summaryAbs: "反向派生记录，标记为规则偏离样本以供复盘。",
        notes: [{ date: "11-28", text: "复盘教训：触发止损线必须当日执行，不得抱有反弹幻想。" }]
      },
      {
        id: "lg-3", ledgerNo: "TX-20261125-02", code: "GX-E", nameEx: "高息样本 E", nameAbs: "对象 #03",
        strategyEx: "策略 C · 永续红利", strategyAbs: "归属 C", eventType: "dividend", stage: "dividend",
        date: "2026-11-25", amount: 3640, qty: 0, price: 0, ruleCheck: "自动入账",
        summaryEx: "中期现金分红自动入账，已计入策略 C 现金流收益口径。",
        summaryAbs: "周期性收益事件，由底层账户流水自动派生。",
        notes: [{ date: "11-25", text: "现金分红留作后续红利压舱池再平衡资金。" }]
      },
      {
        id: "lg-4", ledgerNo: "TX-20261119-07", code: "XF-C", nameEx: "消费样本 C", nameAbs: "对象 #06",
        strategyEx: "策略 B · 趋势突破", strategyAbs: "归属 B", eventType: "adjust", stage: "adjust",
        date: "2026-11-19", amount: 0, qty: 0, price: 34.80, ruleCheck: "纠错红冲",
        summaryEx: "原流水 TX-20261118-03 成交价误录为 35.80，已通过红冲留痕更正为 34.80。",
        summaryAbs: "C 类事实流水严禁物理删除，错误通过冲正记录保留审计轨迹。",
        notes: [{ date: "11-19", text: "保持原始记录可追溯，仅以红冲方式修正成本。" }]
      },
      {
        id: "lg-5", ledgerNo: "TX-20261114-01", code: "GY-F", nameEx: "公用样本 F", nameAbs: "对象 #04",
        strategyEx: "策略 C · 永续红利", strategyAbs: "归属 C", eventType: "buy", stage: "buy",
        date: "2026-11-14", amount: 24400, qty: 2000, price: 12.20, ruleCheck: "已过核对单",
        summaryEx: "红利压舱常规加仓，股息率 5.2% 满足建仓底线。",
        summaryAbs: "由上游决策核对单派生生成，校验通过。",
        notes: [{ date: "11-14", text: "分红确定性高，按计划建仓完毕。" }]
      }
    ];
  }

  function fmtGap(v) {
    return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%";
  }

  function fmtMoney(v) {
    const abs = Math.abs(Number(v) || 0).toLocaleString("zh-CN");
    return v > 0 ? "+" + abs : (v < 0 ? "−" + abs : "0");
  }

  function stageMeta(stageKey) {
    return STAGES.find((s) => s.key === stageKey) || STAGES[2];
  }

  function ledgerMeta(typeKey) {
    return LEDGER_TYPES.find((s) => s.key === typeKey) || LEDGER_TYPES[0];
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function mount(container, options) {
    const opts = options || {};
    let collectionMode = opts.collectionMode || "curated"; // curated | ledger
    let items = Array.isArray(opts.items) ? opts.items : createDefaultItems();
    let totalCount = typeof opts.totalCount === "number" ? opts.totalCount : items.length;
    let currentView = opts.view || "table"; // table | board | cards | timeline
    let visibleColumns = Array.isArray(opts.visibleColumns)
      ? opts.visibleColumns.slice()
      : CURATED_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.key);
    let activeId = opts.activeId || null;
    let selectedIds = new Set(Array.isArray(opts.selectedIds) ? opts.selectedIds : []);
    let sortBy = opts.sortBy || "gapPct";
    let sortDir = opts.sortDir || "asc";
    let currentViewMode = opts.viewMode || "example";
    let stageMenuOpen = false;

    function getSortedItems() {
      const list = items.slice();
      if (collectionMode === "ledger") {
        list.sort((a, b) => {
          if (sortBy === "amount") {
            return sortDir === "asc" ? (a.amount - b.amount) : (b.amount - a.amount);
          }
          return String(b.date || "").localeCompare(String(a.date || ""));
        });
        return list;
      }
      list.sort((a, b) => {
        const av = Number(a[sortBy] || 0);
        const bv = Number(b[sortBy] || 0);
        return sortDir === "asc" ? av - bv : bv - av;
      });
      return list;
    }

    function getSelectedItems() {
      return items.filter((it) => selectedIds.has(it.id));
    }

    function notifySelection() {
      if (typeof opts.onSelectionChange === "function") {
        opts.onSelectionChange(Array.from(selectedIds), getSelectedItems());
      }
    }

    function renderGaugeHtml(it) {
      return (
        '<div class="ls-cs-gauge" aria-hidden="true">' +
          '<span class="ls-cs-gauge__tick" style="left:' + it.gaugeTick + '%;"></span>' +
          '<span class="ls-cs-gauge__dot" data-stage="' + it.stage + '" style="left:' + it.gaugePos + '%;"></span>' +
        "</div>"
      );
    }

    function renderSortHead(colKey, label) {
      const isSorted = sortBy === colKey;
      const arrow = isSorted ? (sortDir === "asc" ? "↑" : "↓") : "↕";
      return (
        '<button type="button" class="ls-cs-sort-btn" data-sort="' + colKey + '" data-sorted="' + (isSorted ? "true" : "false") + '">' +
          "<span>" + label + "</span>" +
          '<span class="ls-cs-sort-arrow" aria-hidden="true">' + arrow + "</span>" +
        "</button>"
      );
    }

    function isWideTable() {
      if (collectionMode === "ledger") {
        return visibleColumns.includes("summary");
      }
      return visibleColumns.some((k) => ["pe", "roe", "mcap", "thesis", "updatedAt"].includes(k));
    }

    function renderCuratedTable(sorted, isAbs) {
      const allChecked = sorted.length > 0 && sorted.every((x) => selectedIds.has(x.id));
      const wide = isWideTable();
      const show = (k) => k === "ident" || visibleColumns.includes(k);

      let headHtml =
        '<th class="ls-cs-check-cell ls-cs-sticky-0"><input type="checkbox" class="ls-cs-checkbox" data-role="check-all"' + (allChecked ? " checked" : "") + ' aria-label="全选当前列表" /></th>' +
        '<th class="ls-cs-sticky-1">' + (isAbs ? "对象标识（复合列）" : "标的") + "</th>";
      if (show("rule")) headHtml += "<th>" + (isAbs ? "规则位置标尺" : "规则位置") + "</th>";
      if (show("gapPct")) headHtml += '<th class="ls-cs-num-col">' + renderSortHead("gapPct", isAbs ? "距触发线" : "距买点") + "</th>";
      if (show("valPct")) headHtml += '<th class="ls-cs-num-col">' + renderSortHead("valPct", isAbs ? "核心指标 A" : "估值分位") + "</th>";
      if (show("divYield")) headHtml += '<th class="ls-cs-num-col">' + renderSortHead("divYield", isAbs ? "核心指标 B" : "股息率") + "</th>";
      if (show("spark")) headHtml += "<th>" + (isAbs ? "趋势微图" : "近60日") + "</th>";
      if (show("pe")) headHtml += '<th class="ls-cs-num-col">' + renderSortHead("pe", isAbs ? "扩展指标 C" : "动态 PE") + "</th>";
      if (show("roe")) headHtml += '<th class="ls-cs-num-col">' + renderSortHead("roe", isAbs ? "扩展指标 D" : "ROE") + "</th>";
      if (show("mcap")) headHtml += '<th class="ls-cs-num-col">' + renderSortHead("mcap", isAbs ? "规模体量" : "市值(亿)") + "</th>";
      if (show("thesis")) headHtml += "<th>" + (isAbs ? "定性摘要" : "核心关注理由") + "</th>";
      if (show("updatedAt")) headHtml += "<th>" + (isAbs ? "更新时间" : "更新") + "</th>";
      headHtml += "<th></th>";

      const rowsHtml = sorted
        .map((it) => {
          const sm = stageMeta(it.stage);
          const isSel = selectedIds.has(it.id);
          const isAct = it.id === activeId;
          const gapCls = it.stage === "triggered"
            ? "ls-cs-num-main ls-cs-num-main--hit"
            : (it.stage === "near" ? "ls-cs-num-main ls-cs-num-main--near" : "ls-cs-num-main");
          const actBtn = it.stage === "triggered"
            ? '<button type="button" class="ls-cs-row-btn ls-cs-row-btn--hit" data-quick-act="' + it.id + '">' + (isAbs ? "去处置 ↗" : "核对 ↗") + "</button>"
            : '<button type="button" class="ls-cs-row-btn" data-inspect-btn="' + it.id + '">检视 ›</button>';

          let tds =
            '<td class="ls-cs-check-cell ls-cs-sticky-0">' +
              '<input type="checkbox" class="ls-cs-checkbox" data-check-id="' + it.id + '"' + (isSel ? " checked" : "") + ' aria-label="选择 ' + escapeHtml(isAbs ? it.nameAbs : it.nameEx) + '" />' +
            "</td>" +
            '<td class="ls-cs-sticky-1">' +
              '<div class="ls-cs-ident">' +
                '<span class="ls-cs-ident__name">' + escapeHtml(isAbs ? it.nameAbs : it.nameEx) + "</span>" +
                '<span class="ls-cs-ident__sub">' + escapeHtml(it.code + " · " + (isAbs ? it.strategyAbs : it.strategyEx.split(" · ")[0]) + " · " + (isAbs ? it.sectorAbs : it.sectorEx)) + "</span>" +
              "</div>" +
            "</td>";

          if (show("rule")) {
            tds +=
              "<td>" +
                '<div class="ls-cs-rule">' +
                  '<div class="ls-cs-rule__top">' +
                    '<span class="ls-cs-stage-tag" data-stage="' + it.stage + '">' + (isAbs ? sm.tagAbs : sm.tagEx) + "</span>" +
                  "</div>" +
                  renderGaugeHtml(it) +
                "</div>" +
              "</td>";
          }
          if (show("gapPct")) {
            tds +=
              '<td class="ls-cs-num-cell">' +
                '<span class="' + gapCls + '">' + fmtGap(it.gapPct) + "</span>" +
                '<span class="ls-cs-num-sub">' + it.price.toFixed(2) + " / " + it.triggerPrice.toFixed(2) + "</span>" +
              "</td>";
          }
          if (show("valPct")) tds += '<td class="ls-cs-num-cell"><span class="ls-cs-num-main">' + it.valPct + "%</span></td>";
          if (show("divYield")) tds += '<td class="ls-cs-num-cell"><span class="ls-cs-num-main">' + it.divYield.toFixed(1) + "%</span></td>";
          if (show("spark")) tds += '<td class="ls-cs-spark-cell">' + renderSparkSvg(it.spark, it.stage) + "</td>";
          if (show("pe")) tds += '<td class="ls-cs-num-cell"><span class="ls-cs-num-main">' + (it.pe ? it.pe.toFixed(1) + "x" : "—") + "</span></td>";
          if (show("roe")) tds += '<td class="ls-cs-num-cell"><span class="ls-cs-num-main">' + (it.roe ? it.roe.toFixed(1) + "%" : "—") + "</span></td>";
          if (show("mcap")) tds += '<td class="ls-cs-num-cell"><span class="ls-cs-num-main">' + (it.mcap ? it.mcap.toLocaleString("zh-CN") : "—") + "</span></td>";
          if (show("thesis")) tds += '<td class="ls-cs-thesis-cell">' + escapeHtml(isAbs ? it.thesisAbs : it.thesisEx) + "</td>";
          if (show("updatedAt")) tds += '<td class="ls-cs-date-cell">' + escapeHtml(it.updatedAt || "12-03") + "</td>";
          tds += '<td class="ls-cs-act-cell">' + actBtn + "</td>";

          return '<tr data-row-id="' + it.id + '" data-selected="' + (isSel ? "true" : "false") + '" data-active="' + (isAct ? "true" : "false") + '">' + tds + "</tr>";
        })
        .join("");

      const trigCnt = sorted.filter((x) => x.stage === "triggered").length;
      const avgVal = sorted.length ? Math.round(sorted.reduce((s, x) => s + x.valPct, 0) / sorted.length) : 0;
      const avgDiv = sorted.length ? (sorted.reduce((s, x) => s + x.divYield, 0) / sorted.length).toFixed(1) : "0.0";

      return (
        '<div class="ls-cs-table-card">' +
          '<div class="ls-cs-table-scroll" data-role="table-scroll">' +
            '<table class="ls-cs-table' + (wide ? " ls-cs-table--wide" : "") + '">' +
              "<thead><tr>" + headHtml + "</tr></thead>" +
              "<tbody>" + rowsHtml + "</tbody>" +
            "</table>" +
          "</div>" +
          '<div class="ls-cs-summary-foot">' +
            "<span>" +
              (isAbs
                ? "汇总行 · 当前 <strong>" + sorted.length + "</strong> 项 · 触发态 <strong>" + trigCnt + "</strong> · 均指标 A <strong>" + avgVal + "%</strong> · 均指标 B <strong>" + avgDiv + "%</strong>"
                : "当前 <strong>" + sorted.length + "</strong> 只 · 已触发 <strong>" + trigCnt + "</strong> · 平均估值分位 <strong>" + avgVal + "%</strong> · 平均股息率 <strong>" + avgDiv + "%</strong>") +
            "</span>" +
            '<span class="ls-cs-wide-hint">' +
              (wide ? "宽表模式 · 首列已冻结，可横向拖动对比扩展字段" : "可在右上「列 ▾」展开扩展字段体验宽表横向滚动") +
            "</span>" +
          "</div>" +
        "</div>"
      );
    }

    function renderLedgerTable(sorted, isAbs) {
      const allChecked = sorted.length > 0 && sorted.every((x) => selectedIds.has(x.id));
      const wide = isWideTable();
      const show = (k) => k === "ident" || visibleColumns.includes(k);

      let headHtml =
        '<th class="ls-cs-check-cell ls-cs-sticky-0"><input type="checkbox" class="ls-cs-checkbox" data-role="check-all"' + (allChecked ? " checked" : "") + ' aria-label="全选当前流水" /></th>' +
        '<th class="ls-cs-sticky-1">' + (isAbs ? "对象与流水号" : "标的与流水号") + "</th>";
      if (show("eventType")) headHtml += "<th>" + (isAbs ? "派生类型" : "事件类型") + "</th>";
      if (show("date")) headHtml += "<th>" + (isAbs ? "发生时间" : "发生日期") + "</th>";
      if (show("amount")) headHtml += '<th class="ls-cs-num-col">' + renderSortHead("amount", isAbs ? "发生量值" : "发生金额(元)") + "</th>";
      if (show("price")) headHtml += '<th class="ls-cs-num-col">' + (isAbs ? "执行价" : "成交均价") + "</th>";
      if (show("ruleCheck")) headHtml += "<th>" + (isAbs ? "校验状态" : "规则核对") + "</th>";
      if (show("summary")) headHtml += "<th>" + (isAbs ? "事件摘要" : "派生摘要 / 备注") + "</th>";
      headHtml += "<th></th>";

      const rowsHtml = sorted
        .map((it) => {
          const lm = ledgerMeta(it.eventType);
          const isSel = selectedIds.has(it.id);
          const isAct = it.id === activeId;
          let tds =
            '<td class="ls-cs-check-cell ls-cs-sticky-0">' +
              '<input type="checkbox" class="ls-cs-checkbox" data-check-id="' + it.id + '"' + (isSel ? " checked" : "") + ' aria-label="选择流水" />' +
            "</td>" +
            '<td class="ls-cs-sticky-1">' +
              '<div class="ls-cs-ident">' +
                '<span class="ls-cs-ident__name">' + escapeHtml(isAbs ? it.nameAbs : it.nameEx) + "</span>" +
                '<span class="ls-cs-ident__sub">' + escapeHtml(it.ledgerNo + " · " + (isAbs ? it.strategyAbs : it.strategyEx.split(" · ")[0])) + "</span>" +
              "</div>" +
            "</td>";

          if (show("eventType")) tds += '<td><span class="ls-cs-stage-tag" data-stage="' + it.eventType + '">' + (isAbs ? lm.labelAbs : lm.tagEx) + "</span></td>";
          if (show("date")) tds += '<td class="ls-cs-date-cell">' + escapeHtml(it.date) + "</td>";
          if (show("amount")) tds += '<td class="ls-cs-num-cell"><span class="ls-cs-num-main">' + fmtMoney(it.amount) + "</span></td>";
          if (show("price")) tds += '<td class="ls-cs-num-cell"><span class="ls-cs-num-main">' + (it.price > 0 ? it.price.toFixed(2) : "—") + "</span></td>";
          if (show("ruleCheck")) tds += '<td style="font-size:12px;color:var(--text-secondary);">' + escapeHtml(it.ruleCheck) + "</td>";
          if (show("summary")) tds += '<td class="ls-cs-thesis-cell">' + escapeHtml(isAbs ? it.summaryAbs : it.summaryEx) + "</td>";
          tds += '<td class="ls-cs-act-cell"><button type="button" class="ls-cs-row-btn" data-inspect-btn="' + it.id + '">详单 ›</button></td>';

          return '<tr data-row-id="' + it.id + '" data-selected="' + (isSel ? "true" : "false") + '" data-active="' + (isAct ? "true" : "false") + '">' + tds + "</tr>";
        })
        .join("");

      const netAmt = sorted.reduce((s, x) => s + (Number(x.amount) || 0), 0);

      return (
        '<div class="ls-cs-table-card">' +
          '<div class="ls-cs-table-scroll" data-role="table-scroll">' +
            '<table class="ls-cs-table' + (wide ? " ls-cs-table--wide" : "") + '">' +
              "<thead><tr>" + headHtml + "</tr></thead>" +
              "<tbody>" + rowsHtml + "</tbody>" +
            "</table>" +
          "</div>" +
          '<div class="ls-cs-summary-foot">' +
            "<span>C 类派生事实流水 · 共 <strong>" + sorted.length + "</strong> 条 · 净发生额 <strong>" + fmtMoney(netAmt) + "</strong> 元</span>" +
            '<span class="ls-cs-wide-hint">禁止手动加行与物理删行 · 错误仅通过纠错红冲留痕</span>' +
          "</div>" +
        "</div>"
      );
    }

    function renderBoardView(sorted, isAbs) {
      const colsHtml = STAGES.map((st) => {
        const colItems = sorted.filter((it) => it.stage === st.key);
        const cardsHtml = colItems.length
          ? colItems
              .map((it) => {
                const isSel = selectedIds.has(it.id);
                const isAct = it.id === activeId;
                const gapCls = it.stage === "triggered"
                  ? "ls-cs-num-main--hit"
                  : (it.stage === "near" ? "ls-cs-num-main--near" : "");
                return (
                  '<div class="ls-cs-card" data-row-id="' + it.id + '" data-selected="' + (isSel ? "true" : "false") + '" data-active="' + (isAct ? "true" : "false") + '">' +
                    '<div class="ls-cs-card__top">' +
                      "<div>" +
                        '<div class="ls-cs-card__name">' + escapeHtml(isAbs ? it.nameAbs : it.nameEx) + "</div>" +
                        '<div class="ls-cs-card__sub">' + escapeHtml(it.code + " · " + (isAbs ? it.strategyAbs : it.strategyEx.split(" · ")[0])) + "</div>" +
                      "</div>" +
                      '<input type="checkbox" class="ls-cs-checkbox" data-check-id="' + it.id + '"' + (isSel ? " checked" : "") + ' aria-label="选择 ' + escapeHtml(isAbs ? it.nameAbs : it.nameEx) + '" />' +
                    "</div>" +
                    renderGaugeHtml(it) +
                    '<div class="ls-cs-card__metrics">' +
                      '<span><span class="ls-cs-card__k">' + (isAbs ? "距线 " : "距买点 ") + '</span><strong class="' + gapCls + '">' + fmtGap(it.gapPct) + "</strong></span>" +
                      '<span><span class="ls-cs-card__k">' + (isAbs ? "分位 " : "估值 ") + "</span><strong>" + it.valPct + "%</strong></span>" +
                    "</div>" +
                  "</div>"
                );
              })
              .join("")
          : '<div class="ls-cs-col__empty">该阶段暂无对象</div>';

        return (
          '<div class="ls-cs-col">' +
            '<div class="ls-cs-col__head">' +
              '<span class="ls-cs-col__title">' +
                "<span>" + (isAbs ? st.labelAbs : st.labelEx) + "</span>" +
                (st.warnDot && colItems.length > 0 ? '<span class="ls-cs-col__dot" aria-hidden="true"></span>' : "") +
              "</span>" +
              '<span class="ls-cs-col__count">' + colItems.length + "</span>" +
            "</div>" +
            '<div class="ls-cs-col__list">' + cardsHtml + "</div>" +
          "</div>"
        );
      }).join("");

      return '<div class="ls-cs-board">' + colsHtml + "</div>";
    }

    function renderCardsView(sorted, isAbs) {
      const html = sorted
        .map((it) => {
          const sm = stageMeta(it.stage);
          const isSel = selectedIds.has(it.id);
          const isAct = it.id === activeId;
          const gapCls = it.stage === "triggered"
            ? "ls-cs-num-main--hit"
            : (it.stage === "near" ? "ls-cs-num-main--near" : "");
          return (
            '<article class="ls-cs-gcard" data-row-id="' + it.id + '" data-selected="' + (isSel ? "true" : "false") + '" data-active="' + (isAct ? "true" : "false") + '">' +
              '<div class="ls-cs-gcard__head">' +
                "<div>" +
                  '<div class="ls-cs-ident__name">' + escapeHtml(isAbs ? it.nameAbs : it.nameEx) + "</div>" +
                  '<div class="ls-cs-ident__sub">' + escapeHtml(it.code + " · " + (isAbs ? it.strategyAbs : it.strategyEx.split(" · ")[0]) + " · " + (isAbs ? it.sectorAbs : it.sectorEx)) + "</div>" +
                "</div>" +
                '<input type="checkbox" class="ls-cs-checkbox" data-check-id="' + it.id + '"' + (isSel ? " checked" : "") + ' aria-label="选择 ' + escapeHtml(isAbs ? it.nameAbs : it.nameEx) + '" />' +
              "</div>" +
              '<div class="ls-cs-gcard__mid">' +
                '<span class="ls-cs-stage-tag" data-stage="' + it.stage + '">' + (isAbs ? sm.tagAbs : sm.tagEx) + "</span>" +
                renderSparkSvg(it.spark, it.stage) +
              "</div>" +
              '<div class="ls-cs-gcard__thesis">' + escapeHtml(isAbs ? it.thesisAbs : it.thesisEx) + "</div>" +
              '<div class="ls-cs-gcard__foot">' +
                '<div class="ls-cs-gcard__kv"><span>' + (isAbs ? "距触发线" : "距买点") + '</span><strong class="' + gapCls + '">' + fmtGap(it.gapPct) + "</strong></div>" +
                '<div class="ls-cs-gcard__kv"><span>' + (isAbs ? "核心指标 A" : "估值分位") + "</span><strong>" + it.valPct + "%</strong></div>" +
                '<div class="ls-cs-gcard__kv"><span>' + (isAbs ? "核心指标 B" : "股息率") + "</span><strong>" + it.divYield.toFixed(1) + "%</strong></div>" +
              "</div>" +
            "</article>"
          );
        })
        .join("");

      return '<div class="ls-cs-cards">' + html + "</div>";
    }

    function renderTimelineView(sorted, isAbs) {
      const events = [];
      if (collectionMode === "ledger") {
        sorted.forEach((it) => {
          const lm = ledgerMeta(it.eventType);
          events.push({
            date: it.date,
            stage: it.eventType,
            tag: isAbs ? lm.labelAbs : lm.tagEx,
            obj: (isAbs ? it.nameAbs : it.nameEx) + " · " + it.code,
            text: isAbs ? it.summaryAbs : it.summaryEx,
            meta: fmtMoney(it.amount) + " 元",
            rowId: it.id
          });
        });
      } else {
        sorted.forEach((it) => {
          const sm = stageMeta(it.stage);
          const list = it.notes && it.notes.length ? it.notes : [{ date: it.updatedAt || "12-03", text: it.thesisEx }];
          list.forEach((n) => {
            events.push({
              date: "2026-" + n.date,
              stage: it.stage,
              tag: isAbs ? sm.tagAbs : sm.tagEx,
              obj: (isAbs ? it.nameAbs : it.nameEx) + " · " + it.code,
              text: n.text,
              meta: (isAbs ? "距线 " : "距买点 ") + fmtGap(it.gapPct),
              rowId: it.id
            });
          });
        });
      }

      events.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const groups = new Map();
      events.forEach((ev) => {
        if (!groups.has(ev.date)) groups.set(ev.date, []);
        groups.get(ev.date).push(ev);
      });

      const groupsHtml = Array.from(groups.entries())
        .map(([dateStr, list]) => {
          const itemsHtml = list
            .map((ev) => {
              const isAct = ev.rowId === activeId;
              return (
                '<div class="ls-cs-tl-item" data-row-id="' + ev.rowId + '" data-active="' + (isAct ? "true" : "false") + '">' +
                  '<span class="ls-cs-tl-dot" data-stage="' + ev.stage + '"></span>' +
                  '<span class="ls-cs-stage-tag" data-stage="' + ev.stage + '">' + escapeHtml(ev.tag) + "</span>" +
                  '<span class="ls-cs-tl-obj">' + escapeHtml(ev.obj) + "</span>" +
                  '<span class="ls-cs-tl-text">' + escapeHtml(ev.text) + "</span>" +
                  '<span class="ls-cs-tl-meta">' + escapeHtml(ev.meta) + "</span>" +
                "</div>"
              );
            })
            .join("");
          return (
            '<div class="ls-cs-tl-group">' +
              '<div class="ls-cs-tl-date">' + escapeHtml(dateStr) + " · " + list.length + " 条动态</div>" +
              itemsHtml +
            "</div>"
          );
        })
        .join("");

      return '<div class="ls-cs-timeline" data-role="table-scroll">' + groupsHtml + "</div>";
    }

    function render() {
      const isAbs = currentViewMode === "abstract";
      const sorted = getSortedItems();

      /* 清理不在当前列表中的勾选 */
      const visibleSet = new Set(sorted.map((x) => x.id));
      selectedIds.forEach((id) => {
        if (!visibleSet.has(id)) selectedIds.delete(id);
      });

      let stageBodyHtml = "";

      if (totalCount === 0) {
        stageBodyHtml =
          '<div class="ls-cs-empty">' +
            '<h3 class="ls-cs-empty__title">' + (isAbs ? "集合为空 · 尚未录入对象" : (collectionMode === "ledger" ? "暂无派生交易流水" : "观察池还没有标的")) + "</h3>" +
            '<p class="ls-cs-empty__desc">' +
              (isAbs
                ? "冷启动无数据态：保留预置页签与集合骨架，给出明确的一步主引导，绝不展示空白表格或「一切正常」。"
                : (collectionMode === "ledger"
                    ? "C 类流水由上游买入核对或成交动作自动派生生成，无需手动新增空行。"
                    : "从候选库搜索选择关注的标的并设好目标买点线后，系统会自动按规则距离排序并在触线时提醒。")) +
            "</p>" +
            (collectionMode === "ledger"
              ? ""
              : '<button type="button" class="ls-cs-empty__btn" data-role="create-first">' + (isAbs ? "+ 搜索并录入首个对象" : "+ 搜索并加入首只标的") + "</button>") +
          "</div>";
      } else if (sorted.length === 0) {
        stageBodyHtml =
          '<div class="ls-cs-empty">' +
            '<h3 class="ls-cs-empty__title">' + (isAbs ? "当前筛选条件下无匹配对象" : "当前筛选条件下暂无匹配对象") + "</h3>" +
            '<p class="ls-cs-empty__desc">' +
              (isAbs
                ? "筛选无命中态：与冷启动空态严格区分，直接提供一键清空筛选恢复集合列表。"
                : "可以放宽搜索词、策略或估值上限条件，或一键恢复完整集合。") +
            "</p>" +
            '<button type="button" class="ls-cs-empty__btn ls-cs-empty__btn--ghost" data-role="clear-filters">清空筛选条件</button>' +
          "</div>";
      } else if (currentView === "table") {
        stageBodyHtml = collectionMode === "ledger"
          ? renderLedgerTable(sorted, isAbs)
          : renderCuratedTable(sorted, isAbs);
      } else if (currentView === "board" && collectionMode === "curated") {
        stageBodyHtml = renderBoardView(sorted, isAbs);
      } else if (currentView === "cards" && collectionMode === "curated") {
        stageBodyHtml = renderCardsView(sorted, isAbs);
      } else {
        stageBodyHtml = renderTimelineView(sorted, isAbs);
      }

      /* 底部勾选批量操作胶囊栏（按策展型 / 派生只读型适配动作） */
      const selCount = selectedIds.size;
      const stageMenuBtns = STAGES.map(
        (st) => '<button type="button" data-batch-stage="' + st.key + '">' + (isAbs ? st.labelAbs : st.labelEx) + "</button>"
      ).join("");

      const curatedBatchBtns = collectionMode === "curated"
        ? '<button type="button" class="ls-cs-selbar-btn" data-role="batch-stage-btn" aria-expanded="' + (stageMenuOpen ? "true" : "false") + '">调整阶段 ▾</button>' +
          '<button type="button" class="ls-cs-selbar-btn ls-cs-selbar-btn--danger" data-role="batch-remove">' + (isAbs ? "移出集合" : "移出观察池") + "</button>"
        : '<span style="font-size:11px;color:rgba(255,255,255,0.68);">只读流水不可批量删除</span>';

      const selBarHtml =
        '<div class="ls-cs-selbar-wrap"' + (selCount === 0 ? " hidden" : "") + ">" +
          '<div class="ls-cs-selbar" role="region" aria-label="批量操作栏">' +
            '<span class="ls-cs-selbar__count">已选 ' + selCount + " 项</span>" +
            '<span class="ls-cs-selbar__sep" aria-hidden="true"></span>' +
            '<button type="button" class="ls-cs-selbar-btn ls-cs-selbar-btn--ai" data-role="batch-ai">' +
              "✦ " + (collectionMode === "ledger"
                ? "交给 AI 副驾复盘流水"
                : (isAbs ? "交给 AI 副驾横向对比" : (selCount >= 2 ? "交给 AI 副驾横向择优" : "交给 AI 副驾快评"))) +
            "</button>" +
            curatedBatchBtns +
            '<button type="button" class="ls-cs-selbar-cancel" data-role="clear-sel">取消</button>' +
            (collectionMode === "curated"
              ? '<div class="ls-cs-stage-menu" data-role="stage-menu"' + (stageMenuOpen ? "" : " hidden") + ">" + stageMenuBtns + "</div>"
              : "") +
          "</div>" +
        "</div>";

      container.innerHTML =
        '<div class="ls-cs" aria-label="02 多视图集合舞台">' +
          stageBodyHtml +
          selBarHtml +
        "</div>";

      /* 绑定事件 */
      const checkAll = container.querySelector('[data-role="check-all"]');
      if (checkAll) {
        checkAll.addEventListener("change", () => {
          if (checkAll.checked) sorted.forEach((x) => selectedIds.add(x.id));
          else selectedIds.clear();
          stageMenuOpen = false;
          render();
          notifySelection();
        });
      }

      container.querySelectorAll("[data-check-id]").forEach((cb) => {
        cb.addEventListener("click", (e) => e.stopPropagation());
        cb.addEventListener("change", () => {
          const id = cb.getAttribute("data-check-id");
          if (cb.checked) selectedIds.add(id);
          else selectedIds.delete(id);
          if (selectedIds.size === 0) stageMenuOpen = false;
          render();
          notifySelection();
        });
      });

      container.querySelectorAll("[data-sort]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const col = btn.getAttribute("data-sort");
          if (sortBy === col) sortDir = sortDir === "asc" ? "desc" : "asc";
          else {
            sortBy = col;
            sortDir = (col === "divYield" || col === "roe" || col === "mcap") ? "desc" : "asc";
          }
          render();
          if (typeof opts.onSortChange === "function") opts.onSortChange(sortBy, sortDir);
        });
      });

      container.querySelectorAll("[data-quick-act]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const id = btn.getAttribute("data-quick-act");
          const item = items.find((x) => x.id === id);
          if (item && typeof opts.onQuickAction === "function") opts.onQuickAction(item);
        });
      });

      container.querySelectorAll("[data-row-id]").forEach((row) => {
        row.addEventListener("click", () => {
          const id = row.getAttribute("data-row-id");
          const item = items.find((x) => x.id === id);
          if (!item) return;
          activeId = id;
          render();
          if (typeof opts.onInspect === "function") opts.onInspect(item);
        });
      });

      const batchAiBtn = container.querySelector('[data-role="batch-ai"]');
      if (batchAiBtn) {
        batchAiBtn.addEventListener("click", () => {
          if (typeof opts.onBatchAI === "function") opts.onBatchAI(getSelectedItems());
        });
      }

      const batchStageBtn = container.querySelector('[data-role="batch-stage-btn"]');
      if (batchStageBtn) {
        batchStageBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          stageMenuOpen = !stageMenuOpen;
          render();
        });
      }

      container.querySelectorAll("[data-batch-stage]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const nextStage = btn.getAttribute("data-batch-stage");
          const ids = Array.from(selectedIds);
          stageMenuOpen = false;
          selectedIds.clear();
          render();
          notifySelection();
          if (typeof opts.onBatchStageChange === "function") opts.onBatchStageChange(ids, nextStage);
        });
      });

      const batchRemoveBtn = container.querySelector('[data-role="batch-remove"]');
      if (batchRemoveBtn) {
        batchRemoveBtn.addEventListener("click", () => {
          const ids = Array.from(selectedIds);
          stageMenuOpen = false;
          if (typeof opts.onBatchRemove === "function") opts.onBatchRemove(ids, getSelectedItems());
        });
      }

      const clearSelBtn = container.querySelector('[data-role="clear-sel"]');
      if (clearSelBtn) {
        clearSelBtn.addEventListener("click", () => {
          selectedIds.clear();
          stageMenuOpen = false;
          render();
          notifySelection();
        });
      }

      const clearFiltersBtn = container.querySelector('[data-role="clear-filters"]');
      if (clearFiltersBtn) {
        clearFiltersBtn.addEventListener("click", () => {
          if (typeof opts.onClearFilters === "function") opts.onClearFilters();
        });
      }

      const createFirstBtn = container.querySelector('[data-role="create-first"]');
      if (createFirstBtn) {
        createFirstBtn.addEventListener("click", () => {
          if (typeof opts.onCreateFirst === "function") opts.onCreateFirst();
        });
      }
    }

    render();

    return {
      setItems(nextItems, nextTotalCount) {
        items = Array.isArray(nextItems) ? nextItems : [];
        if (typeof nextTotalCount === "number") totalCount = nextTotalCount;
        render();
      },
      setView(v) {
        currentView = v || "table";
        render();
      },
      setVisibleColumns(cols) {
        if (Array.isArray(cols)) {
          visibleColumns = cols.slice();
          render();
        }
      },
      setCollectionMode(mode, cols) {
        collectionMode = mode === "ledger" ? "ledger" : "curated";
        selectedIds.clear();
        stageMenuOpen = false;
        activeId = null;
        if (Array.isArray(cols)) visibleColumns = cols.slice();
        sortBy = collectionMode === "ledger" ? "date" : "gapPct";
        sortDir = collectionMode === "ledger" ? "desc" : "asc";
        render();
      },
      setActiveId(id) {
        activeId = id || null;
        render();
      },
      clearSelection() {
        selectedIds.clear();
        stageMenuOpen = false;
        render();
        notifySelection();
      },
      setViewMode(m) {
        currentViewMode = m;
        render();
      },
      getScrollPos() {
        const el = container.querySelector('[data-role="table-scroll"]');
        return el ? { top: el.scrollTop, left: el.scrollLeft } : { top: 0, left: 0 };
      },
      setScrollPos(pos) {
        const el = container.querySelector('[data-role="table-scroll"]');
        if (el && pos) {
          el.scrollTop = pos.top || 0;
          el.scrollLeft = pos.left || 0;
        }
      },
      getOrderedItems: getSortedItems,
      destroy() {
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.listCollectionStage = {
    mount,
    createDefaultItems,
    createLedgerItems,
    recalcItem,
    renderSparkSvg,
    STAGES,
    LEDGER_TYPES,
    CURATED_COLUMNS,
    LEDGER_COLUMNS,
    CANDIDATE_CATALOG
  };
})();

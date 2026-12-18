/* 06 全局实时纪要与 AI 副驾 Agent（Global Live Journal & AI Agent Dock）· 独立可复用模块（单一事实源）
 * 定位：位于「个人投资系统」正下方的全局常驻底座，跨全站页面可见。
 * 支持：实时打字机操作纪要 + 自动 Agent 开关 + 事件感知建议 + 透明工具调用链 + 下方宽幅结构化决策报告 + 一键回写复盘。
 * 暴露：window.PPBModules.aiCopilot.mount(container, options)
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  function nowHHMM() {
    const d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  /* 预置 Agent 结构化报告模板（与 02/03 业务数据 100% 一致，并支持 abstract 普适视角） */
  function buildReportData(scenario, payload, viewMode) {
    const isAbs = viewMode === "abstract";
    const targetName = (payload && payload.target) || "蓝筹样本 A";

    if (scenario === "multi-signal") {
      if (isAbs) {
        return {
          scenario,
          title: "多信号择优排序 Agent 报告（宽幅决策矩阵范式）",
          meta: "跨页上下文读取 · 同日 ≥2 个候选信号横向裁决",
          steps: [
            { name: "① 读取全局约束", detail: "总暴露、单维度上限与当前承压业务线" },
            { name: "② 拉取候选因子", detail: "并行对齐 N 个触发对象的估值 / 胜率 / 相关性" },
            { name: "③ 核对规则库", detail: "筛查冲突约束与历史同类执行记录" },
            { name: "④ 生成择优报告", detail: "输出综合排序、配额建议与一键回写草案" }
          ],
          verdict: "外环 Agent 充分利用底部全宽空间（1280px）输出多对象横向对比矩阵与全局约束提示，帮助用户在同日多信号并发时避免「凭感觉挑一个或全买导致仓位失控」。",
          leftTitle: "同日并发信号横向对比矩阵",
          leftSub: "按规则契合度 × 全局组合增益综合排序",
          kind: "matrix",
          columns: ["候选对象", "触发强度", "历史胜率", "全局约束校验", "综合排序"],
          rows: [
            ["候选信号 #1（稳健型）", "阈值余量 +1.5%", "历史 3/3 有效", "低相关 · 无冲突", { rank: 1, label: "首选 · 88 分" }],
            ["候选信号 #2（进攻型）", "估值分位 12%", "历史 3/4 有效", "受单维度上限约束", { rank: 2, label: "次选 · 74 分" }]
          ],
          rightTitle: "全局约束与资源分配建议",
          rightSub: "避免局部最优破坏整体稳健度",
          allocs: [
            { label: "首选信号建议配额", value: "优先足额执行（100%）", pct: 80, hl: true },
            { label: "次选信号建议配额", value: "降档试探（25%～50%）", pct: 38, hl: false }
          ],
          bullets: [
            "<strong>为什么不并行满额执行：</strong>系统当前已存在高优承压项，需先解除局部风险再扩大总暴露。",
            "<strong>闭环回写：</strong>点击下方按钮可将排序理由直接带入《05 决策工作》留档，形成未来复盘依据。"
          ],
          exportTitle: "多信号择优 Agent 决策草稿",
          exportText: "【Agent 多信号择优结论】优先执行候选信号 #1；候选信号 #2 因受全局仓位与风险上限约束，降档为小步试探执行，待承压项解除后再按计划补齐。"
        };
      }

      return {
        scenario,
        title: "同日多信号择优选股报告 · 2026-12-01",
        meta: "已自动读取：总账户配比（权益 75.4%）· 策略 B 回撤（−4.8%）· 今日 2 个窗口捕捉信号",
        steps: [
          { name: "① 读取账户仓位", detail: "权益占比 75.4%（偏高 +5.4%），策略 B 距红线仅余 0.2%" },
          { name: "② 拉取 2 标的因子", detail: "蓝筹样本 A（PE 11.4x） vs 红利指数（股息率 5.58%）" },
          { name: "③ 核对交易纪律", detail: "命中单行业 26.3%（超 25% 舒适上限）与回撤防线约束" },
          { name: "④ 合成择优方案", detail: "输出优先级排序、分批资金配额与复盘草稿" }
        ],
        verdict: "综合当前账户风控状态，今日 2 个同向机会建议【首选执行：红利指数上调定投至 1.2x】（低波、补现金流、不突破单行业上限）；【次选：蓝筹样本 A】虽已落入 11.4x 击球区，但建议将首批建仓由 50% 压缩至 25% 试探，待策略 B 降仓腾挪出权益空间后再补齐第二批。",
        leftTitle: "今日 2 个同向开仓/加码信号横向评估",
        leftSub: "结合估值赔率、历史胜率与当前账户风险敞口",
        kind: "matrix",
        columns: ["候选标的", "触发指标与余量", "历史同类胜率", "账户风控契合度", "Agent 排序"],
        rows: [
          ["红利指数（定投加码）", "股息率 5.58%（超 5.5% 线）", "3 次加码 3 次增厚年息", "降波动 · 不撞行业上限", { rank: 1, label: "首选 · 89 分" }],
          ["蓝筹样本 A（首次建仓）", "PE 11.4x（低于 12x 线 5%）", "4 次触发出手 3 次 +18.2%", "受权益偏高与策略 B 承压制约", { rank: 2, label: "次选 · 76 分" }]
        ],
        rightTitle: "组合级风控约束与建议仓位分配",
        rightSub: "先守住整盘底线，再拿击球区赔率",
        allocs: [
          { label: "红利指数 · 本月定投系数", value: "1.0x → 1.2x（按原计划执行）", pct: 86, hl: true },
          { label: "蓝筹样本 A · 首批建仓比例", value: "50% → 暂降为 25% 观察底仓", pct: 42, hl: false }
        ],
        bullets: [
          "<strong>关键制约 1：</strong>策略 B 当月回撤已达 −4.8%，若同时满额新开进攻仓，权益暴露将推升至 78%+。",
          "<strong>关键制约 2：</strong>当前单行业敞口 26.3%（舒适线 25%），红利指数宽基分散度更优，不加剧单一行业集中。"
        ],
        exportTitle: "同日多信号择优决策记录（蓝筹样本 A vs 红利指数）",
        exportText: "【Agent 多信号择优审计 · 2026-12-01】\n1. 首选执行：红利指数股息率 5.58% 触发加码线，本月定投系数上调至 1.2x（低波增厚被动收入，不突破行业上限）；\n2. 次选降档：蓝筹样本 A（PE 11.4x）已进击球区，但受策略 B 月回撤 −4.8% 与权益占比 75.4% 约束，首批仓位由 50% 调整为 25% 试探建仓，待策略 B 降仓后再评估补齐。"
      };
    }

    if (scenario === "risk-audit") {
      if (isAbs) {
        return {
          scenario,
          title: "开仓前风险审计 Agent 报告（魔鬼代言人范式）",
          meta: "监听到关键执行动作 · 自动充当冷静风控官扫描红黄绿灯",
          steps: [
            { name: "① 读取执行对象", detail: "捕获当前待执行标的与预设动作意图" },
            { name: "② 扫描全局红线", detail: "检查总暴露、单维度集中度与连亏状态" },
            { name: "③ 检索事件日历", detail: "核查财报、解禁等外生不确定窗口" },
            { name: "④ 生成风控审计", detail: "输出红黄绿灯清单与魔鬼代言人反问" }
          ],
          verdict: "在用户即将按下确认按钮前，外环风控 Agent 自动扮演「冷静的反方」：既肯定符合原定规则的绿灯项，又把当下最容易被情绪忽略的全局红灯与黄灯摊在台面上。",
          leftTitle: "执行前红 / 黄 / 绿灯风险核对单",
          leftSub: "逐项比对个人纪律库与当前系统实时快照",
          kind: "risk",
          risks: [
            { level: "red", tag: "红灯拦截", title: "关联业务线正处回撤红线边缘", desc: "当前存在未消解 P0 防线待办，叠加新仓会放大组合短期回撤斜率。" },
            { level: "amber", tag: "黄灯提示", title: "总体权益配置已高于目标中枢", desc: "建议缩小单笔建仓步长，或先完成存量减仓腾挪。" },
            { level: "green", tag: "绿灯通过", title: "目标估值与赔率严格命中当初原话", desc: "并非盘中情绪追高，属于计划内的击球区触发。" }
          ],
          rightTitle: "魔鬼代言人 · 开仓前 3 问",
          rightSub: "若 3 题均可坦然作答，再执行下单",
          bullets: [
            "<strong>反问 1：</strong>如果买入后两周内继续回撤 −8%，你的止损或二批加仓线是否已提前写清？",
            "<strong>反问 2：</strong>这笔资金是来自「新增计划资金」，还是挤占了原定防御/固收缓冲垫？",
            "<strong>安全仓位上限测算：</strong>当前全局约束下，建议单次建仓上限控制在原计划的 <strong>50%（即 25% 试探仓）</strong>。"
          ],
          exportTitle: "开仓前风险审计留档草稿",
          exportText: "【Agent 开仓前风险审计】已核查红黄绿灯项：估值命中计划（绿灯），但组合权益偏高且存在 P0 回撤承压（红/黄灯）。决策：严格执行降档试探仓位并预设二批触发条件。"
        };
      }

      return {
        scenario,
        title: "开仓前决策风险审计报告 · " + targetName,
        meta: "Agent 角色：冷静风控官（Devil's Advocate）· 数据快照 2026-12-01 收盘",
        steps: [
          { name: "① 捕获开仓上下文", detail: "目标：" + targetName + " · 拟执行首批建仓 / 调仓" },
          { name: "② 扫描全局敞口", detail: "总权益 75.4%（+5.4%）、策略 B 月回撤 −4.8%" },
          { name: "③ 校验规则与日历", detail: "比对当初埋伏原话、行业上限 25% 与财报窗口" },
          { name: "④ 输出风控核对单", detail: "标出 1 红灯 / 1 黄灯 / 2 绿灯及安全仓位上限" }
        ],
        verdict: "【可买，但不宜满额首批】「" + targetName + "」本身完全满足当初写下的估值与股息击球条件（2 项绿灯），但当下账户层面的最大风险来自「组合共振」——策略 B 距月度回撤红线仅差 0.2% 且总权益已偏高 +5.4%。建议先将策略 B 减仓 20% 腾挪敞口，或将本次开仓降档为 25% 轻仓试探。",
        leftTitle: "红 / 黄 / 绿灯风险核对清单（4 项）",
        leftSub: "基于《个人投资纪律》与当前实时持仓快照自动审计",
        kind: "risk",
        risks: [
          { level: "red", tag: "红灯警告", title: "组合层存在未解 P0 回撤压力（策略 B −4.8% / 红线 −5.0%）", desc: "在未先解除策略 B 逼近红线的风险前直接放大总仓位，若明日市场共振下跌，极易触发心理防线失守。" },
          { level: "amber", tag: "黄灯提示", title: "总权益占比 75.4% 已偏离目标中枢 +5.4%，单行业 26.3%", desc: "当前缺乏足够现金缓冲垫，若本次按原计划直接打入 50% 首批仓位，权益占比将进一步推高至 77.8%。" },
          { level: "green", tag: "绿灯通过", title: "严格命中当初冷静期原话（PE 11.4x ≤ 12.0x · 股息 > 4.8%）", desc: "属于纪律内击球区机会，非情绪追高；历史同类 4 次信号 1 年后均值 +18.2%。" },
          { level: "green", tag: "绿灯通过", title: "近 30 日无财报变脸窗口与大额解禁冲击", desc: "近期基本面与筹码结构稳定，无明显短期外生事件地雷。" }
        ],
        rightTitle: "魔鬼代言人反问 & 安全仓位边界",
        rightSub: "开仓前用 30 秒回答以下三题",
        bullets: [
          "<strong>反问 1（最坏情境）：</strong>如果建仓后遇大盘拖累先跌 −8%，你能稳住按计划分批接，还是会被策略 B 的浮亏一起吓出局？",
          "<strong>反问 2（操作次序）：</strong>是否应该「先执行策略 B 减仓 20% 锁住防线」，再用腾出来的仓位买「" + targetName + "」？",
          "<strong>安全仓位建议：</strong>在策略 B 未降仓前，本次开仓上限建议锁定在 <strong>25% 试探仓</strong>；若先完成策略 B 降仓，可恢复原计划 <strong>50% 首批</strong>。"
        ],
        exportTitle: "「" + targetName + "」开仓前风控审计记录",
        exportText: "【Agent 开仓前风险审计 · " + targetName + "】\n- 红灯：策略 B 月回撤 −4.8% 逼近红线，需防组合共振；\n- 黄灯：权益占比已达 75.4%（超中枢 +5.4%）；\n- 绿灯：PE 11.4x 与股息率严格符合当初埋伏原话，近 30 日无解禁/财报雷；\n- 最终风控约束：优先完成策略 B 降仓 20% 腾挪敞口，或首批降档为 25% 轻仓试探。"
      };
    }

    /* 静默态复盘 / 巡检报告 */
    return {
      scenario: "weekly-review",
      title: isAbs ? "静默态周期复盘与窗口巡检报告" : "本周策略复盘要点与近击球区巡检 · 2026-W48",
      meta: isAbs ? "零应急触发态 · 协同 04 定期待办生成结构化复盘底稿" : "综合本周成交流水、持仓归因与观察池 9 只标的估值快照",
      steps: [
        { name: "① 汇总本周净值", detail: isAbs ? "拉取周期绩效与基准对照" : "本周组合跑赢沪深300 +0.8%，波动率低于均值" },
        { name: "② 复核纪律执行", detail: isAbs ? "核对计划内/外操作比例" : "计划内买入 2 笔、止盈 1 笔，0 次情绪追高" },
        { name: "③ 扫描观察池", detail: isAbs ? "测算候选对象距触发线距离" : "9 只观察标的中 2 只进入 5% 警戒带" },
        { name: "④ 起草复盘底稿", detail: isAbs ? "合成可直接写入专题页的要点" : "生成 3 条核心复盘与下周条件单预案" }
      ],
      verdict: isAbs
        ? "静默态下外环 Agent 从「应急选股/风控」自动切换为「复盘起草与前瞻巡检」，与中环 04 定期待办形成合力，直接输出可一键导入复盘页的结构化底稿。"
        : "本周整体执行纪律优秀（0 次情绪化偏离），建议趁静默窗口完成《周度策略复盘》归档，并为观察池中距击球线 < 5% 的 2 只标的提前挂好条件单，避免下周盘中临时决策。",
      leftTitle: isAbs ? "观察池临近触发窗口清单" : "观察池近击球区前瞻扫描（2 只进入 5% 警戒带）",
      leftSub: isAbs ? "提前设定条件单，减少盘中盯盘消耗" : "按距目标击球线距离由近到远排序",
      kind: "matrix",
      columns: isAbs ? ["候选对象", "当前观测值", "预设窗口线", "距触发余量", "建议动作"] : ["观察标的", "当前估值/股息", "预设击球线", "距触发余量", "下周预案"],
      rows: isAbs
        ? [
            ["候选对象 A", "观测值接近下沿", "目标阈值 A", "差 1.8%", { rank: 1, label: "预置条件单" }],
            ["候选对象 B", "观测值逼近下沿", "目标阈值 B", "差 4.2%", { rank: 2, label: "持续观察" }]
          ]
        : [
            ["高息样本 D", "股息率 5.10%", "≥ 5.20%", "仅差 1.8%", { rank: 1, label: "提前挂条件单" }],
            ["消费样本 E", "PE 16.7x", "≤ 16.0x", "差 4.2%", { rank: 2, label: "等季报后确认" }]
          ],
      rightTitle: isAbs ? "本周复盘 3 条核心提炼" : "本周策略复盘底稿（3 条要点）",
      rightSub: "可直接一键带入《决策复盘》页",
      bullets: isAbs
        ? [
            "<strong>绩效归因：</strong>核心稳健策略贡献主要正超额，防线规则未发生击穿。",
            "<strong>纪律复盘：</strong>所有动作均有前置规则记录，无临时冲动操作。",
            "<strong>下周准备：</strong>对临近窗口的 2 个候选提前写好分批执行原话。"
          ]
        : [
            "<strong>收益与稳健：</strong>本周跑赢基准 +0.8%，策略 C · 永续红利持续贡献稳健安全垫。",
            "<strong>纪律零偏离：</strong>完成 2 笔计划内操作与 1 笔按约止盈，守住连续 6 周稳健执舵记录。",
            "<strong>下周预埋：</strong>为「高息样本 D」预埋 5.2% 股息触发提醒，周日完成估值表例行更新。"
          ],
      exportTitle: "2026-W48 周度策略复盘草稿",
      exportText: "【Agent 起草 · 2026-W48 周度策略复盘】\n1. 绩效表现：本周跑赢沪深300 +0.8%，策略 C · 永续红利发挥稳定；\n2. 纪律执行：完成计划内 2 买 1 止盈，0 次情绪追高；\n3. 下周预案：紧盯观察池中「高息样本 D」（距 5.2% 股息线仅差 1.8%），提前写好首批买入条件单。"
    };
  }

  function mount(container, options) {
    const opts = options || {};
    let viewMode = opts.viewMode || "example";
    let contextMode = opts.contextMode || "action";
    let autoAgent = opts.autoAgent !== undefined ? !!opts.autoAgent : false;
    let activePage = opts.activePage || { key: "workbench", label: "工作台", route: "/workbench" };

    let stageMode = null; // null | "report" | "logs" | "chat"
    let traceCollapsed = false;
    let activeReport = null;
    let pendingBanner = null;

    let typeTimer = null;
    let replyTimer = null;
    const stepTimers = [];
    const logs = [];
    const messages = [];

    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    container.innerHTML =
      '<section data-role="dock" class="ai-dock" data-expanded="false" aria-label="全局实时纪要与 AI 副驾 Agent">' +
        '<div class="ai-feed">' +
          '<div class="ai-feed__main">' +
            '<span data-role="dot" class="ai-feed__dot" data-typing="false" aria-hidden="true"></span>' +
            '<span data-role="time" class="ai-feed__time"></span>' +
            '<span data-role="feed-text" class="ai-feed__text"></span>' +
          "</div>" +
          '<div class="ai-feed__ops">' +
            '<span data-role="page-pill" class="ai-page-pill">感知中：工作台</span>' +
            '<button type="button" data-role="toggle-logs" class="ai-link-btn">实时纪要 (0) ▸</button>' +
          "</div>" +
        "</div>" +
        '<form data-role="form" class="ai-bar">' +
          '<button type="button" data-role="auto-toggle" class="ai-auto-btn" aria-pressed="false" title="开启后：检测到同日多信号或进入开仓评估页时，自动在下方运行 Agent 并输出决策报告">' +
            '<span class="ai-auto-dot" aria-hidden="true"></span>' +
            '<span data-role="auto-label">自动 Agent：关</span>' +
          "</button>" +
          '<span class="ai-bar__sep" aria-hidden="true"></span>' +
          '<svg class="ai-spark" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8l1.4 3.8L13.2 7l-3.8 1.4L8 12.2 6.6 8.4 2.8 7l3.8-1.4L8 1.8z"/><path d="M12.8 11.2l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5.5-1.3z"/></svg>' +
          '<input data-role="input" class="ai-input" type="text" autocomplete="off" placeholder="向全局 AI 副驾提问，或点击右侧芯片运行多信号择优 / 开仓风险审计 Agent…" />' +
          '<div data-role="chips" class="ai-chips"></div>' +
          '<button type="submit" class="ai-send">运行</button>' +
        "</form>" +
        '<div data-role="banner" class="ai-banner" hidden>' +
          '<div class="ai-banner__left">' +
            '<span class="ai-banner__badge">AGENT 感知</span>' +
            '<span data-role="banner-text"></span>' +
          "</div>" +
          '<div class="ai-banner__ops">' +
            '<button type="button" data-role="banner-go" class="ai-banner__go">在下方生成报告</button>' +
            '<button type="button" data-role="banner-dismiss" class="ai-link-btn">忽略</button>' +
          "</div>" +
        "</div>" +
        '<div data-role="stage" class="ai-stage" hidden></div>' +
      "</section>";

    const q = (r) => container.querySelector('[data-role="' + r + '"]');

    function clearStepTimers() {
      while (stepTimers.length) window.clearTimeout(stepTimers.pop());
    }

    function syncExpandedAttr() {
      q("dock").setAttribute("data-expanded", stageMode ? "true" : "false");
    }

    function renderAutoToggle() {
      const btn = q("auto-toggle");
      btn.setAttribute("aria-pressed", autoAgent ? "true" : "false");
      q("auto-label").textContent = viewMode === "abstract"
        ? (autoAgent ? "自动 Agent：开（事件自驱）" : "自动 Agent：关（主动建议）")
        : (autoAgent ? "自动 Agent：开" : "自动 Agent：关");
    }

    function renderPagePill() {
      q("page-pill").textContent = (viewMode === "abstract" ? "全局上下文：" : "感知中：") + activePage.label;
    }

    function renderChips() {
      const wrap = q("chips");
      wrap.innerHTML = "";
      const isAbs = viewMode === "abstract";
      const list = contextMode === "calm"
        ? [
            { label: isAbs ? "✦ 起草周期复盘" : "✦ 起草本周复盘", accent: true, run: () => runAgent("weekly-review", null, false) },
            { label: isAbs ? "✦ 扫描备选窗口" : "✦ 巡检近击球区", accent: false, run: () => runAgent("weekly-review", null, false) }
          ]
        : [
            { label: isAbs ? "✦ 多信号择优 Agent" : "✦ 同日多信号选股", accent: true, run: () => runAgent("multi-signal", null, false) },
            { label: isAbs ? "✦ 开仓风控审计 Agent" : "✦ 开仓风险审计", accent: true, run: () => runAgent("risk-audit", { target: "蓝筹样本 A" }, false) }
          ];

      list.forEach((c) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ai-chip" + (c.accent ? " ai-chip--accent" : "");
        b.textContent = c.label;
        b.addEventListener("click", c.run);
        wrap.appendChild(b);
      });

      q("input").placeholder = isAbs
        ? "全局 AI 副驾指令槽：随时跨页提问，或在下方展开自动 Agent 决策报告…"
        : "问全局 AI 副驾（如：今天两个买入信号怎么选？或帮我审一下现在开仓的风险）…";
    }

    function renderBanner() {
      const el = q("banner");
      if (!pendingBanner) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      q("banner-text").textContent = pendingBanner.text;
      q("banner-go").textContent = pendingBanner.cta || "在下方生成报告";
    }

    function updateLogBtn() {
      q("toggle-logs").textContent = stageMode === "logs"
        ? "收起纪要 ▾"
        : "实时纪要 (" + logs.length + ") ▸";
    }

    function typeIntoFeed(text, recordToHistory) {
      if (typeTimer) window.clearInterval(typeTimer);
      const timeStr = nowHHMM();
      if (recordToHistory !== false) {
        logs.push({ time: timeStr, text });
        if (logs.length > 40) logs.shift();
      }
      q("time").textContent = timeStr;
      updateLogBtn();
      if (stageMode === "logs") renderStage();

      const textEl = q("feed-text");
      const dotEl = q("dot");

      if (reducedMotion) {
        textEl.textContent = text;
        dotEl.setAttribute("data-typing", "false");
        return;
      }

      dotEl.setAttribute("data-typing", "true");
      let i = 0;
      textEl.innerHTML = '<span data-stream></span><span class="ai-caret" aria-hidden="true"></span>';
      const span = textEl.querySelector("[data-stream]");
      const stepMs = text.length > 46 ? 18 : 26;
      typeTimer = window.setInterval(() => {
        i += 1;
        span.textContent = text.slice(0, i);
        if (i >= text.length) {
          window.clearInterval(typeTimer);
          typeTimer = null;
          window.setTimeout(() => {
            const caret = textEl.querySelector(".ai-caret");
            if (caret) caret.remove();
            dotEl.setAttribute("data-typing", "false");
          }, 850);
        }
      }, stepMs);
    }

    function renderStage() {
      const stage = q("stage");
      syncExpandedAttr();
      updateLogBtn();

      if (!stageMode) {
        stage.hidden = true;
        stage.innerHTML = "";
        return;
      }
      stage.hidden = false;

      if (stageMode === "logs") {
        stage.innerHTML =
          '<div class="ai-stage__head">' +
            '<div class="ai-stage__title-wrap">' +
              '<span class="ai-stage__tag">LIVE JOURNAL</span>' +
              '<h3 class="ai-stage__title">' + (viewMode === "abstract" ? "全局实时操作纪要（跨全系统页面持续沉淀）" : "本轮全局操作纪要") + "</h3>" +
            "</div>" +
            '<button type="button" data-action="close-stage" class="ai-link-btn">收起 ✕</button>' +
          "</div>" +
          '<div class="ai-log-list">' +
            logs.slice().reverse().map((item) =>
              '<div class="ai-log-row"><span class="ai-log-row__time">' + item.time + "</span><span>" + item.text + "</span></div>"
            ).join("") +
          "</div>";
        stage.querySelector('[data-action="close-stage"]').addEventListener("click", () => {
          stageMode = null;
          renderStage();
        });
        return;
      }

      if (stageMode === "chat") {
        stage.innerHTML =
          '<div class="ai-stage__head">' +
            '<div class="ai-stage__title-wrap">' +
              '<span class="ai-stage__tag">COPILOT</span>' +
              '<h3 class="ai-stage__title">' + (viewMode === "abstract" ? "AI 副驾对话区（读取全局上下文）" : "AI 副驾即时推演") + "</h3>" +
            "</div>" +
            '<button type="button" data-action="close-stage" class="ai-link-btn">收起 ✕</button>' +
          "</div>" +
          '<div data-role="chat-list" class="ai-msg-list"></div>';

        const list = stage.querySelector('[data-role="chat-list"]');
        messages.forEach((m, idx) => {
          const div = document.createElement("div");
          div.className = "ai-msg " + (m.role === "user" ? "ai-msg--user" : "ai-msg--assistant");
          if (m.role === "assistant") {
            div.innerHTML = '<span class="ai-msg__meta">AI 副驾 · 已注入「' + activePage.label + '」与全局账户上下文</span><span data-msg-idx="' + idx + '" style="white-space:pre-line;"></span>';
            div.querySelector("[data-msg-idx]").textContent = m.rendered;
          } else {
            div.textContent = m.text;
          }
          list.appendChild(div);
        });
        stage.querySelector('[data-action="close-stage"]').addEventListener("click", () => {
          stageMode = null;
          renderStage();
        });
        return;
      }

      if (stageMode === "report" && activeReport) {
        const r = activeReport.data;
        const doneCount = activeReport.stepStates.filter((s) => s === "done").length;
        const isReady = activeReport.ready;

        const stepsHtml = r.steps.map((st, idx) => {
          const stStatus = activeReport.stepStates[idx] || "pending";
          const stLabel = stStatus === "done" ? "✓ 完成" : (stStatus === "running" ? "推演中…" : "待执行");
          return (
            '<div class="ai-step" data-status="' + stStatus + '">' +
              '<div class="ai-step__top"><span>' + st.name + '</span><span class="ai-step__state">' + stLabel + "</span></div>" +
              '<div class="ai-step__detail">' + st.detail + "</div>" +
            "</div>"
          );
        }).join("");

        let leftBodyHtml = "";
        if (r.kind === "matrix") {
          leftBodyHtml =
            '<table class="ai-matrix"><thead><tr>' +
            r.columns.map((c) => "<th>" + c + "</th>").join("") +
            "</tr></thead><tbody>" +
            r.rows.map((row) =>
              "<tr>" + row.map((cell) => {
                if (cell && typeof cell === "object") {
                  return '<td><span class="ai-rank-pill ai-rank-pill--' + cell.rank + '">' + cell.label + "</span></td>";
                }
                return "<td>" + cell + "</td>";
              }).join("") + "</tr>"
            ).join("") +
            "</tbody></table>";
        } else {
          leftBodyHtml =
            '<div class="ai-risk-list">' +
            r.risks.map((rk) =>
              '<div class="ai-risk-row">' +
                '<span class="ai-light ai-light--' + rk.level + '">' + rk.tag + "</span>" +
                '<div class="ai-risk-row__body">' +
                  '<span class="ai-risk-row__title">' + rk.title + "</span>" +
                  '<span class="ai-risk-row__desc">' + rk.desc + "</span>" +
                "</div>" +
              "</div>"
            ).join("") +
            "</div>";
        }

        const allocHtml = r.allocs
          ? '<div class="ai-alloc-bar">' + r.allocs.map((a) =>
              '<div class="ai-alloc-row">' +
                '<div class="ai-alloc-row__head"><span>' + a.label + "</span><strong>" + a.value + "</strong></div>" +
                '<div class="ai-alloc-track"><div class="ai-alloc-fill' + (a.hl ? " ai-alloc-fill--hl" : "") + '" style="width:' + a.pct + '%;"></div></div>' +
              "</div>"
            ).join("") + "</div>"
          : "";

        const bodyHtml = isReady
          ? '<div class="ai-verdict">' +
              '<span class="ai-verdict__label">AGENT 综合裁决建议</span>' +
              '<p class="ai-verdict__text">' + r.verdict + "</p>" +
            "</div>" +
            '<div class="ai-grid">' +
              '<div class="ai-panel">' +
                '<div class="ai-panel__head"><h4 class="ai-panel__title">' + r.leftTitle + '</h4><span class="ai-panel__sub">' + r.leftSub + "</span></div>" +
                leftBodyHtml +
              "</div>" +
              '<div class="ai-panel">' +
                '<div class="ai-panel__head"><h4 class="ai-panel__title">' + r.rightTitle + '</h4><span class="ai-panel__sub">' + r.rightSub + "</span></div>" +
                allocHtml +
                '<ul class="ai-bullet-list">' + r.bullets.map((b) => "<li>" + b + "</li>").join("") + "</ul>" +
              "</div>" +
            "</div>" +
            '<div class="ai-report-foot">' +
              '<span class="ai-report-foot__hint">报告位于系统窗口正下方（全宽展开），不挤压上方业务页面，支持一键回写《决策复盘》闭环。</span>' +
              '<div class="ai-report-foot__ops">' +
                '<button type="button" data-action="copy-report" class="ai-btn">复制结论要点</button>' +
                '<button type="button" data-action="export-decision" class="ai-btn ai-btn--primary">写入《决策复盘》草稿 ↗</button>' +
              "</div>" +
            "</div>"
          : '<div style="font-size:12px;color:var(--text-muted);padding:4px 2px;">Agent 正在并行调用系统内部持仓、规则库与标的因子生成结构化报告…</div>';

        stage.innerHTML =
          '<div class="ai-stage__head">' +
            '<div class="ai-stage__title-wrap">' +
              '<span class="ai-stage__tag' + (activeReport.triggeredByAuto ? " ai-stage__tag--auto" : "") + '">' + (activeReport.triggeredByAuto ? "AUTO AGENT" : "AGENT REPORT") + "</span>" +
              '<h3 class="ai-stage__title">' + r.title + "</h3>" +
              '<span class="ai-stage__meta">· ' + r.meta + "</span>" +
            "</div>" +
            '<div class="ai-feed__ops">' +
              '<button type="button" data-action="toggle-trace" class="ai-link-btn">' + (traceCollapsed ? "展开推理链 (" + doneCount + "/4) ▸" : "折叠推理链 ▾") + "</button>" +
              '<button type="button" data-action="close-stage" class="ai-link-btn">收起报告 ✕</button>' +
            "</div>" +
          "</div>" +
          '<div class="ai-trace"' + (traceCollapsed ? " hidden" : "") + ">" +
            '<div class="ai-trace__head">' +
              '<span>Agent 工具调用与推理链（透明可溯源）</span>' +
              '<span>' + (isReady ? "4 / 4 步已完成 · 耗时 1.2s" : "执行进度 " + doneCount + " / 4") + "</span>" +
            "</div>" +
            '<div class="ai-trace__steps">' + stepsHtml + "</div>" +
          "</div>" +
          bodyHtml;

        stage.querySelector('[data-action="close-stage"]').addEventListener("click", () => {
          stageMode = null;
          renderStage();
        });
        stage.querySelector('[data-action="toggle-trace"]').addEventListener("click", () => {
          traceCollapsed = !traceCollapsed;
          renderStage();
        });
        const copyBtn = stage.querySelector('[data-action="copy-report"]');
        if (copyBtn) {
          copyBtn.addEventListener("click", () => {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(r.exportText).catch(() => {});
            }
            copyBtn.textContent = "✓ 已复制结论";
            window.setTimeout(() => { copyBtn.textContent = "复制结论要点"; }, 1800);
          });
        }
        const expBtn = stage.querySelector('[data-action="export-decision"]');
        if (expBtn) {
          expBtn.addEventListener("click", () => {
            if (typeof opts.onExportToDecision === "function") {
              opts.onExportToDecision({
                title: r.exportTitle,
                text: r.exportText,
                scenario: r.scenario
              });
            }
            typeIntoFeed("已将 Agent 报告结论一键回写至中间系统《决策复盘》草稿。", true);
          });
        }
      }
    }

    function runAgent(scenario, payload, triggeredByAuto) {
      clearStepTimers();
      pendingBanner = null;
      renderBanner();

      const data = buildReportData(scenario, payload, viewMode);
      traceCollapsed = false;
      activeReport = {
        scenario,
        payload,
        triggeredByAuto: !!triggeredByAuto,
        data,
        stepStates: reducedMotion ? ["done", "done", "done", "done"] : ["running", "pending", "pending", "pending"],
        ready: reducedMotion
      };
      stageMode = "report";
      renderStage();

      typeIntoFeed(
        (triggeredByAuto ? "【自动 Agent 触发】" : "【Agent 启动】") +
        "正在下方生成「" + data.title + "」…",
        true
      );

      if (typeof opts.onReportExpand === "function") opts.onReportExpand();

      if (reducedMotion) return;

      [0, 1, 2, 3].forEach((idx) => {
        const t = window.setTimeout(() => {
          if (!activeReport || activeReport.data !== data) return;
          activeReport.stepStates[idx] = "done";
          if (idx + 1 < 4) {
            activeReport.stepStates[idx + 1] = "running";
          } else {
            activeReport.ready = true;
            typeIntoFeed("Agent 报告已就绪：「" + data.title + "」，支持一键写入《决策复盘》。", true);
          }
          renderStage();
        }, (idx + 1) * 300);
        stepTimers.push(t);
      });
    }

    function askFreeText(query) {
      const cleanQ = (query || "").trim();
      if (!cleanQ) return;

      /* 若提问明显命中选股或风控关键词，直接启动结构化 Agent 报告 */
      if (/选股|多信号|两个|对比|怎么选/.test(cleanQ)) {
        runAgent("multi-signal", null, false);
        return;
      }
      if (/风险|开仓|审计|风控|能买吗/.test(cleanQ)) {
        runAgent("risk-audit", { target: "蓝筹样本 A" }, false);
        return;
      }

      if (replyTimer) window.clearInterval(replyTimer);
      const reply = viewMode === "abstract"
        ? "已收到全局提问「" + cleanQ + "」。当前上下文位于「" + activePage.label + "」，正式产品中此处将结合整站数据与规则库给出结构化研判，也可直接触发多信号择优或开仓风控 Agent 报告。"
        : "结合当前页面「" + activePage.label + "」与全局账户状态（策略 B 月回撤 −4.8%、权益占比 75.4%）：针对「" + cleanQ + "」，建议先处理 P0 防线守卫待办，再结合右侧「同日多信号选股」或「开仓风险审计」在下方拉出完整对比报告。";

      messages.push({ role: "user", text: cleanQ });
      const msgObj = { role: "assistant", text: reply, rendered: reducedMotion ? reply : "" };
      messages.push(msgObj);
      stageMode = "chat";
      renderStage();
      typeIntoFeed("已向全局 AI 副驾提问：「" + cleanQ + "」", true);

      if (reducedMotion) return;
      let pos = 0;
      const targetIdx = messages.length - 1;
      replyTimer = window.setInterval(() => {
        pos += 3;
        msgObj.rendered = reply.slice(0, pos);
        const el = q("stage").querySelector('[data-msg-idx="' + targetIdx + '"]');
        if (el) el.textContent = msgObj.rendered;
        if (pos >= reply.length) {
          window.clearInterval(replyTimer);
          replyTimer = null;
        }
      }, 18);
    }

    function notifySystemEvent(evt) {
      if (!evt) return;
      if (evt.type === "multi-signal") {
        const bannerText = viewMode === "abstract"
          ? "检测到同日并发 2 个同向候选信号，可启动「多信号择优 Agent」在下方生成横向对比报告。"
          : "检测到今日存在 2 个同向开仓/加码信号（蓝筹样本 A、红利指数），是否启动「多信号择优 Agent」？";
        if (autoAgent) {
          runAgent("multi-signal", evt, true);
        } else {
          pendingBanner = {
            scenario: "multi-signal",
            payload: evt,
            text: bannerText,
            cta: "启动多信号择优报告"
          };
          renderBanner();
        }
      } else if (evt.type === "open-position") {
        const tgt = evt.target || "蓝筹样本 A";
        const bannerText = viewMode === "abstract"
          ? "感知到正在评估关键开仓/执行动作，是否先运行「开仓风险审计 Agent」核查红黄绿灯？"
          : "感知到你正在评估「" + tgt + "」建仓/调仓，是否先运行「开仓前风险审计 Agent」核查仓位与红线？";
        if (autoAgent) {
          runAgent("risk-audit", { target: tgt }, true);
        } else {
          pendingBanner = {
            scenario: "risk-audit",
            payload: { target: tgt },
            text: bannerText,
            cta: "运行开仓风险审计"
          };
          renderBanner();
        }
      }
    }

    /* 事件绑定 */
    q("auto-toggle").addEventListener("click", () => {
      autoAgent = !autoAgent;
      renderAutoToggle();
      if (autoAgent) {
        typeIntoFeed("已开启「自动 Agent 模式」：后续检测到多信号并发或进入开仓页时，将在下方自动推演并出报告。", true);
        if (pendingBanner) {
          const b = pendingBanner;
          runAgent(b.scenario, b.payload, true);
        }
      } else {
        typeIntoFeed("已切换为「主动建议模式」：Agent 仅在感知到关键节点时亮条提示，由你点击触发。", true);
      }
    });

    q("toggle-logs").addEventListener("click", () => {
      stageMode = stageMode === "logs" ? null : "logs";
      renderStage();
    });

    q("banner-go").addEventListener("click", () => {
      if (!pendingBanner) return;
      runAgent(pendingBanner.scenario, pendingBanner.payload, false);
    });

    q("banner-dismiss").addEventListener("click", () => {
      pendingBanner = null;
      renderBanner();
    });

    q("form").addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = q("input");
      const val = inp.value.trim();
      if (!val) return;
      inp.value = "";
      askFreeText(val);
    });

    renderAutoToggle();
    renderPagePill();
    renderChips();
    typeIntoFeed(
      viewMode === "abstract"
        ? "外环全局纪要与 AI Agent 底座就绪：跨全站页面常驻，持续监听中环系统事件并在下方按需出报告。"
        : "全局驾驶舱已同步 12-01 收盘数据 · 监测到策略 B 回撤逼近红线及今日 2 个同向开仓/加码信号。",
      true
    );

    /* 默认在行动态轻提示检测到同日 2 个信号（用户可点开或直接开自动 Agent） */
    if (contextMode === "action") {
      notifySystemEvent({ type: "multi-signal", count: 2 });
    }

    return {
      logEvent(text) {
        if (text) typeIntoFeed(text, true);
      },
      setActivePage(pageInfo) {
        if (pageInfo && pageInfo.label) {
          activePage = pageInfo;
          renderPagePill();
        }
      },
      setContextMode(mode) {
        contextMode = mode === "calm" ? "calm" : "action";
        if (contextMode === "calm") {
          pendingBanner = null;
          renderBanner();
        }
        renderChips();
      },
      setAutoAgent(flag) {
        autoAgent = !!flag;
        renderAutoToggle();
      },
      notifySystemEvent,
      runAgent(scenario, payload) {
        runAgent(scenario, payload, false);
      },
      setViewMode(mode) {
        viewMode = mode;
        renderAutoToggle();
        renderPagePill();
        renderChips();
        if (activeReport) {
          activeReport.data = buildReportData(activeReport.scenario, activeReport.payload, viewMode);
        }
        if (stageMode) renderStage();
      },
      destroy() {
        if (typeTimer) window.clearInterval(typeTimer);
        if (replyTimer) window.clearInterval(replyTimer);
        clearStepTimers();
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.aiCopilot = { mount };
})();

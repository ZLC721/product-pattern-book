/* 03 触发待办（Trigger Todo）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.triggerTodo.mount(container, options)
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const SAMPLE_ITEMS = [
    {
      id: "trig-p0",
      typeLabel: "防线守卫",
      pillClass: "tt-pill--p0",
      icon: "!",
      title: "策略 B 当月最大回撤逼近红线",
      time: "11-30 同步",
      current: "−4.8%",
      currentDanger: true,
      rule: "/ 红线 −5.0%",
      gap: "· 余 0.2%",
      quoteTag: "规则提示",
      quote: "击穿 −5.0% 须核查趋势是否破坏并执行降仓，防止单月回撤失控扩大。",
      historyStat: "历史同类 3 次 · 执行 2 / 观望 1 · 14日后均值 −2.4%",
      historyRecords: [
        { date: "2026-08-14", choice: "按规则减仓 20%", outcome: "14 日后标的续跌 −4.3%，成功将当月回撤锁在 −4.9% 内。" },
        { date: "2026-05-09", choice: "明确观望（等缩量确认）", outcome: "第 9 个交易日重回安全线，期间最大浮亏 −6.1%。" },
        { date: "2026-02-21", choice: "按规则减仓 25%", outcome: "避开随后 −3.5% 二次下探，2 周后按窗口规则接回。" }
      ],
      mode: "jump",
      primaryAction: "去调仓并记录 ↗",
      targetPage: "策略 B · 持仓与调仓记录页",
      targetSub: "已自动定位至策略 B 仓位风控面板，保存调仓记录后自动消解工作台待办",
      spokeActions: ["按规则减仓 20%", "按规则减仓 30%", "切换防御仓位"],
      followUpTemplate: "派生窗口捕捉：回撤修复至 −3.5% 以内或破 −5.0% 时唤醒（14 天有效）"
    },
    {
      id: "trig-p1",
      typeLabel: "窗口捕捉",
      pillClass: "tt-pill--p1",
      icon: "◆",
      title: "观察标的「蓝筹样本 A」进入预设击球区",
      time: "11-30 同步",
      current: "PE 11.4x",
      currentDanger: false,
      rule: "/ 击球线 ≤ 12.0x",
      gap: "· 低于 5.0%",
      quoteTag: "当初原话",
      quote: "股息率超 4.8% 且估值落入近 5 年 15% 分位以下，分 2 批建底仓，切忌临场胆怯。",
      historyStat: "历史同类 4 次 · 出手 3 / 观望 1 · 1年后均值 +18.2%",
      historyRecords: [
        { date: "2026-04-18", choice: "按计划买入首批 50%", outcome: "6 个月上涨 +16.4%，期间最大浮亏 −2.8%。" },
        { date: "2025-11-06", choice: "因大盘恐慌放弃出手", outcome: "3 周后反弹 +14%，此后 8 个月未再给到击球价。" }
      ],
      mode: "jump",
      primaryAction: "去建仓并记录 ↗",
      targetPage: "蓝筹样本 A · 标的详情与交易记录页",
      targetSub: "已带入击球区估值与当初埋伏理由，录入建仓记录后自动消解待办",
      spokeActions: ["按计划买入首批 50%", "小仓位试探 25%", "调整目标估值线"],
      followUpTemplate: "派生窗口捕捉：等站回 20 日线回踩确认再唤醒（14 天有效）"
    },
    {
      id: "trig-review",
      typeLabel: "契约重审",
      pillClass: "tt-pill--review",
      icon: "◷",
      title: "14 天前「暂缓止盈消费样本 C」到期回访",
      time: "11-30 到期",
      current: "+19.6%",
      currentDanger: false,
      rule: "/ 14天前 +16.2%",
      gap: "· 期间 +3.4%",
      quoteTag: "11-16 观望原话",
      quote: "动量未走弱，先多拿 14 天看季度数据；若增速不及预期即执行分批止盈。",
      historyStat: "近半年重审 5 次 · 按约执行 4 / 续持 1",
      historyRecords: [
        { date: "2026-09-20", choice: "核对原话后按约止盈半仓", outcome: "锁定 +21% 收益，随后标的回吐 −8%。" },
        { date: "2026-07-05", choice: "核心假设强化，解除预警", outcome: "继续持有并上调止盈防线。" }
      ],
      mode: "jump",
      primaryAction: "去止盈并记录 ↗",
      secondaryInlineAction: "确认维持",
      targetPage: "消费样本 C · 持仓与止盈操作页",
      targetSub: "继承自 14 天前「止盈触发」上下文：已自动定位高亮消费样本 C 持仓条目，保存止盈记录后自动消解",
      spokeActions: ["按约分批止盈 50%", "全仓止盈落袋", "上移趋势止盈防线"],
      followUpTemplate: "派生窗口捕捉：改盯跌破趋势止盈线 −4% 时唤醒（21 天有效）"
    },
    {
      id: "trig-p2",
      typeLabel: "状态失衡",
      pillClass: "tt-pill--p2",
      icon: "●",
      title: "权益与固收配比偏离目标中枢 +5.4%",
      time: "11-30 同步",
      current: "75.4%",
      currentDanger: false,
      rule: "/ 目标 70%（±5%）",
      gap: "· 偏离 +5.4%",
      quoteTag: "校准建议",
      quote: "可用下月新增资金优先补入固收端平滑回归，无需频繁卖出调仓。",
      historyStat: "历史再平衡 2 次 · 均用新增资金补齐 · 0 交易损耗",
      historyRecords: [
        { date: "2026-06-30", choice: "用新增储蓄补齐固收端", outcome: "2 周内配比回归 70.6%。" }
      ],
      mode: "jump",
      primaryAction: "去再平衡并记录 ↗",
      targetPage: "资产配比 · 再平衡计划页",
      targetSub: "已自动计算当前偏离与建议补入金额，确认方案后自动消解待办",
      spokeActions: ["用下月新增资金补固收端", "卖出 5% 权益划转固收"],
      followUpTemplate: "派生窗口捕捉：权益占比继续漂移超 78% 时升级提醒（30 天有效）"
    },
    {
      id: "trig-extra-1",
      typeLabel: "窗口捕捉",
      pillClass: "tt-pill--p1",
      icon: "◆",
      title: "红利指数股息率突破 5.5% 加码线",
      time: "11-30 同步",
      current: "5.58%",
      currentDanger: false,
      rule: "/ 观察线 ≥ 5.50%",
      gap: "· 超 +0.08%",
      quoteTag: "当初原话",
      quote: "股息率突破 5.5% 时将本月定投系数从 1.0x 上调至 1.2x。",
      historyStat: "历史同类 3 次 · 加码 3 / 观望 0 · 年息均增 +¥2,100",
      historyRecords: [
        { date: "2026-01-19", choice: "上调定投系数至 1.2x", outcome: "年度预期被动收入增厚 +¥2,400。" }
      ],
      mode: "jump",
      primaryAction: "去调整定投 ↗",
      targetPage: "红利压舱 · 定投计划页",
      targetSub: "已定位定投系数设置项，保存后自动消解工作台待办",
      spokeActions: ["本月定投系数上调至 1.2x", "追加单笔补仓"],
      followUpTemplate: "派生窗口捕捉：股息率破 6.0% 时二次唤醒（30 天有效）"
    },
    {
      id: "trig-extra-2",
      typeLabel: "状态失衡",
      pillClass: "tt-pill--p2",
      icon: "●",
      title: "单行业敞口略超 25% 舒适上限",
      time: "11-29 同步",
      current: "26.3%",
      currentDanger: false,
      rule: "/ 上限 25.0%",
      gap: "· 超 +1.3%",
      quoteTag: "规则提示",
      quote: "近期暂停同方向继续加仓，随新增资金自然稀释回 25% 以内。",
      historyStat: "历史同类 2 次 · 冻结加仓 2 · 均在 1 月内回落",
      historyRecords: [
        { date: "2026-03-15", choice: "暂停该方向加仓 1 个月", outcome: "自然稀释回 23.8%。" }
      ],
      mode: "inline",
      primaryAction: "确认冻结加仓",
      targetPage: "行业敞口分布页",
      targetSub: "查看各行业权重明细",
      spokeActions: ["冻结该行业加仓 30 天"],
      followUpTemplate: "派生窗口捕捉：占比突破 28% 时升级为防线守卫（30 天有效）"
    },
    {
      id: "trig-extra-3",
      typeLabel: "契约重审",
      pillClass: "tt-pill--review",
      icon: "◷",
      title: "季度「观察单瘦身」节点到期",
      time: "11-28 到期",
      current: "14 只",
      currentDanger: false,
      rule: "/ 上限 ≤ 10 只",
      gap: "· 待精简 4 只",
      quoteTag: "当初约定",
      quote: "定期剔除基本面逻辑失效的旧标的，保持单只标的研究深度。",
      historyStat: "历史同类 3 次 · 精简 3 · 平均维持 9 只",
      historyRecords: [
        { date: "2026-08-30", choice: "剔除 3 只弱逻辑标的", outcome: "观察单保持 9 只。" }
      ],
      mode: "jump",
      primaryAction: "去清理观察单 ↗",
      secondaryInlineAction: "确认维持",
      targetPage: "观察单管理页",
      targetSub: "勾选并移出弱逻辑标的，保存后自动消解待办",
      spokeActions: ["移出 4 只已失效标的", "仅移出 2 只、其余延期观察"],
      followUpTemplate: "派生窗口捕捉：观察单再次超过 12 只时提醒（60 天有效）"
    }
  ];

  const ABSTRACT_TYPE_MAP = {
    "防线守卫": {
      typeLabel: "P0 异常防线类",
      title: "规则模板标题：目标对象核心防线指标逼近底线",
      current: "当前观测值",
      rule: "/ 预设红线阈值",
      gap: "· 距底线偏差",
      quoteTag: "建规则原话",
      quote: "触及底线时回放当初冷静期写下的处置规则，防止临场情绪化拖延。"
    },
    "窗口捕捉": {
      typeLabel: "P1 机会窗口类",
      title: "规则模板标题：重点关注对象进入预设机会窗口",
      current: "当前触发值",
      rule: "/ 预设窗口线",
      gap: "· 满足余量",
      quoteTag: "埋伏原话",
      quote: "回放设立该机会规则时的入场理由与分批执行前提。"
    },
    "契约重审": {
      typeLabel: "到期契约重审类",
      title: "规则模板标题：上次「明确观望」定时到期自动回访",
      current: "当前变化值",
      rule: "/ 上次暂缓时基准",
      gap: "· 期间变化",
      quoteTag: "上次观望原话",
      quote: "原样带回上次选择「定时重审」时留下的判断前提，对照当前事实复核。"
    },
    "状态失衡": {
      typeLabel: "P2 温水漂移类",
      title: "规则模板标题：结构配比或容量指标缓慢偏离舒适区间",
      current: "当前占比/计数",
      rule: "/ 目标中枢区间",
      gap: "· 偏离幅度",
      quoteTag: "校准建议",
      quote: "低频结构偏离提示，引导用温和方式平滑校准，不制造紧急焦虑。"
    }
  };

  function nowTimeStr() {
    const d = new Date();
    const pad = (n) => (n < 10 ? "0" + n : "" + n);
    return "今日 " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function mount(container, options) {
    const opts = options || {};
    let currentViewMode = opts.viewMode || "example";
    let isMain = opts.isMain !== undefined ? !!opts.isMain : true;
    let items = [];
    let focusedId = null;
    let opLogs = [];
    let lastLogId = null;
    let inspectMode = false;
    let toastTimer = null;
    let deferState = { reasonKey: "info", exit: "timer", days: "14 天后" };

    container.innerHTML =
      '<div data-role="active-view" class="tt-wrap">' +
        '<div class="tt-head">' +
          '<div class="tt-head__left">' +
            '<h2 class="tt-head__title">触发待办</h2>' +
            '<span data-role="count-pill" class="tt-pill tt-pill--p0">待处理 4 条</span>' +
          "</div>" +
          '<button type="button" data-role="open-log-active" class="tt-log-btn">操作日志 ▸</button>' +
        "</div>" +
        '<div data-role="inspect-view" class="tt-inspect" hidden>' +
          "<strong>✓ 今日 18:30 巡检完成 · 零触发信号</strong>" +
          "<span>全部 12 条哨兵规则均在安全线内，正在切换至「定期待办」…</span>" +
        "</div>" +
        '<article data-role="focus-card" class="tt-focus" aria-label="当前聚焦待办">' +
          '<div class="tt-focus__top">' +
            '<div class="tt-focus__meta">' +
              '<div class="tt-focus__tags">' +
                '<span data-role="type-pill" class="tt-pill tt-pill--p0"><span class="tt-ic" aria-hidden="true">!</span><span>防线守卫</span></span>' +
              "</div>" +
              '<span data-role="time" class="tt-focus__time">11-30 同步</span>' +
            "</div>" +
            '<h3 data-role="title" class="tt-focus__title"></h3>' +
            '<div class="tt-data-line">' +
              '<span data-role="cur" class="tt-data-now"></span>' +
              '<span data-role="rule" class="tt-data-rule"></span>' +
              '<span data-role="gap" class="tt-data-gap"></span>' +
            "</div>" +
            '<p class="tt-quote">' +
              '<span data-role="quote-tag" class="tt-quote__tag"></span><span data-role="rationale"></span>' +
            "</p>" +
            '<div data-role="sop-bar" class="tt-sop" hidden>' +
              '<span class="tt-sop__tag">操作指引</span>' +
              '<span data-role="sop-text" class="tt-sop__text"></span>' +
            "</div>" +
            '<div class="tt-hist-bar">' +
              '<span data-role="history" class="tt-hist-bar__text"></span>' +
              '<button type="button" data-role="open-hist" class="tt-inline-link">明细 ▸</button>' +
            "</div>" +
          "</div>" +
          '<div class="tt-actions">' +
            '<div class="tt-actions__main">' +
              '<button type="button" data-role="btn-primary" class="btn btn--primary">去处理并记录 ↗</button>' +
              '<button type="button" data-role="btn-keep" class="btn" hidden>确认维持</button>' +
              '<button type="button" data-role="btn-defer" class="btn">明确观望</button>' +
            "</div>" +
            '<button type="button" data-role="btn-rule" class="btn btn--ghost tt-rule-jump">改规则 ↗</button>' +
          "</div>" +
        "</article>" +
        '<div data-role="queue-wrap" class="tt-queue">' +
          '<div data-role="qlist" class="tt-qlist"></div>' +
          '<div data-role="qcap" class="tt-qcap" hidden>' +
            '<span data-role="qcap-text"></span>' +
            '<button type="button" data-role="open-allq" class="tt-inline-link">全部队列 ▸</button>' +
          "</div>" +
        "</div>" +
      "</div>" +
      '<div data-role="sub-view" class="tt-sub-summary" hidden>' +
        '<div class="tt-head">' +
          '<div class="tt-head__left">' +
            '<h2 class="tt-head__title">触发待办</h2>' +
            '<span data-role="sub-count" class="tt-pill tt-pill--p0">待处理 4 条</span>' +
          "</div>" +
          '<button type="button" data-role="open-log-sub" class="tt-log-btn">操作日志 ▸</button>' +
        "</div>" +
        "<div>" +
          '<p data-role="sub-title" class="tt-sub-summary__title"></p>' +
          '<p data-role="sub-meta" class="tt-sub-summary__meta"></p>' +
        "</div>" +
      "</div>" +
      '<div data-role="calm-view" class="tt-calm" hidden>' +
        '<div class="tt-head">' +
          '<div class="tt-head__left">' +
            '<h2 class="tt-head__title">触发待办</h2>' +
            '<span class="tt-pill tt-pill--ok"><span class="tt-ic" aria-hidden="true">✓</span><span>零触发</span></span>' +
          "</div>" +
          '<button type="button" data-role="open-log-calm" class="tt-log-btn">操作日志 ▸</button>' +
        "</div>" +
        "<div>" +
          '<p class="tt-calm__msg">全部 12 条哨兵规则均在安全线内</p>' +
          '<p data-role="calm-desc" class="tt-calm__sub">全部哨兵规则运行在安全线内，无需应急介入。</p>' +
        "</div>" +
        '<div class="tt-calm__foot"><span>上次巡检：11-30 18:30</span></div>' +
      "</div>";

    /* 弹窗 A：明确观望 / 暂缓（严格对齐 ef972f7） */
    const dfMask = document.createElement("div");
    dfMask.className = "tt-modal-backdrop";
    dfMask.hidden = true;
    dfMask.innerHTML =
      '<div class="tt-modal" role="dialog" aria-modal="true" aria-label="明确观望 / 暂缓处理">' +
        '<div class="tt-modal__head">' +
          "<div>" +
            "<h2>明确观望 / 暂缓处理</h2>" +
            '<p data-role="df-sub" class="tt-modal__sub"></p>' +
          "</div>" +
          '<button type="button" data-role="df-close" class="btn">取消</button>' +
        "</div>" +
        '<div class="tt-modal__body">' +
          "<div>" +
            '<span class="tt-df-label">1. 观望理由（跨行业 4 类普适骨架，存入日志作未来重审原话）</span>' +
            '<div class="tt-df-chips" role="group" aria-label="快捷观望理由">' +
              '<button type="button" class="tt-df-chip" data-reason-key="info" data-example="等待二次确认 / 数据落地" data-abstract="1. 信息未齐 · 等确认" aria-pressed="true">等待二次确认 / 数据落地</button>' +
              '<button type="button" class="tt-df-chip" data-reason-key="noise" data-example="短期波动先冷静一拍" data-abstract="2. 短期噪音 · 先冷静" aria-pressed="false">短期波动先冷静一拍</button>' +
              '<button type="button" class="tt-df-chip" data-reason-key="resource" data-example="资金 / 节奏暂未匹配" data-abstract="3. 资源受限 · 节奏不配" aria-pressed="false">资金 / 节奏暂未匹配</button>' +
              '<button type="button" class="tt-df-chip" data-reason-key="rule" data-example="规则阈值偏敏感（待调）" data-abstract="4. 规则过敏 · 阈值待调" aria-pressed="false">规则阈值偏敏感（待调）</button>' +
            "</div>" +
          "</div>" +
          "<div>" +
            '<span class="tt-df-label">2. 暂缓出口</span>' +
            '<div class="tt-df-exits" role="group" aria-label="暂缓出口">' +
              '<button type="button" class="tt-df-exit" data-exit="timer" aria-pressed="true">' +
                '<span class="tt-df-exit__title">定时重审</span>' +
                '<span class="tt-df-exit__desc">到期以「契约重审」带回原话敲门</span>' +
              "</button>" +
              '<button type="button" class="tt-df-exit" data-exit="ignore" aria-pressed="false">' +
                '<span class="tt-df-exit__title">本轮忽略</span>' +
                '<span class="tt-df-exit__desc">条件自然解除前不再提示</span>' +
              "</button>" +
            "</div>" +
          "</div>" +
          '<div data-role="df-timer-opt" class="tt-df-sub">' +
            "<span>到期时间：</span>" +
            '<div class="tt-df-chips" role="group" aria-label="重审时间">' +
              '<button type="button" class="tt-df-chip" data-days="7 天后" aria-pressed="false">7 天后</button>' +
              '<button type="button" class="tt-df-chip" data-days="14 天后" aria-pressed="true">14 天后</button>' +
              '<button type="button" class="tt-df-chip" data-days="本月底" aria-pressed="false">本月底</button>' +
            "</div>" +
          "</div>" +
          "<div>" +
            '<input data-role="df-note" class="tt-df-input" type="text" placeholder="可选补充一句给未来自己的短句（不填则使用上方理由）" />' +
          "</div>" +
        "</div>" +
        '<div class="tt-modal__foot">' +
          '<button type="button" data-role="df-new-window" class="tt-inline-link">或去新建窗口规则 ↗</button>' +
          '<div class="tt-modal__foot-actions">' +
            '<button type="button" data-role="df-cancel" class="btn btn--ghost">取消</button>' +
            '<button type="button" data-role="df-confirm" class="btn btn--primary">确认暂缓并消解</button>' +
          "</div>" +
        "</div>" +
      "</div>";
    const modalHost = opts.modalHost || document.body;
    if (modalHost !== document.body) dfMask.setAttribute("data-scoped", "true");
    modalHost.appendChild(dfMask);

    /* 弹窗 B：操作日志 / 历史明细 / 全部队列 / 规则跳转 */
    const infoMask = document.createElement("div");
    infoMask.className = "tt-modal-backdrop";
    infoMask.hidden = true;
    infoMask.innerHTML =
      '<div class="tt-modal" role="dialog" aria-modal="true" aria-label="详情弹窗">' +
        '<div class="tt-modal__head">' +
          "<div>" +
            '<h2 data-role="info-title"></h2>' +
            '<p data-role="info-sub" class="tt-modal__sub"></p>' +
          "</div>" +
          '<button type="button" data-role="info-close" class="btn">关闭</button>' +
        "</div>" +
        '<div data-role="info-body" class="tt-modal__body"></div>' +
      "</div>";
    if (modalHost !== document.body) infoMask.setAttribute("data-scoped", "true");
    modalHost.appendChild(infoMask);

    /* 底部可撤销 Toast */
    const toastEl = document.createElement("div");
    toastEl.className = "tt-undo-toast";
    toastEl.setAttribute("role", "status");
    toastEl.setAttribute("aria-live", "polite");
    toastEl.hidden = true;
    toastEl.innerHTML =
      '<span data-role="toast-text"></span>' +
      '<button type="button" data-role="toast-undo" class="tt-undo-toast__btn" hidden>撤销</button>';
    if (modalHost !== document.body) toastEl.setAttribute("data-scoped", "true");
    modalHost.appendChild(toastEl);

    const q = (r) => container.querySelector('[data-role="' + r + '"]');
    const dq = (r) => dfMask.querySelector('[data-role="' + r + '"]');
    const iq = (r) => infoMask.querySelector('[data-role="' + r + '"]');
    const tq = (r) => toastEl.querySelector('[data-role="' + r + '"]');

    const logBtns = [q("open-log-active"), q("open-log-sub"), q("open-log-calm")];
    const dfReasonChips = dfMask.querySelectorAll("button[data-reason-key]");
    const dfExitBtns = dfMask.querySelectorAll("button[data-exit]");
    const dfDayChips = dfMask.querySelectorAll("button[data-days]");

    function viewItem(it) {
      if (currentViewMode !== "abstract") return it;
      const m = ABSTRACT_TYPE_MAP[it.typeLabel] || ABSTRACT_TYPE_MAP["防线守卫"];
      return Object.assign({}, it, {
        typeLabel: m.typeLabel,
        title: m.title,
        time: "触发时间槽",
        current: m.current,
        rule: m.rule,
        gap: m.gap,
        quoteTag: m.quoteTag,
        quote: m.quote,
        historyStat: "日志自动聚合：历史同类 N 次 · 执行 / 观望分布 · 后续均效",
        primaryAction: it.mode === "jump"
          ? (it.secondaryInlineAction ? "按约跳原定位页并联动消解 ↗" : "跳目标页原生保存联动消解 ↗")
          : "原地确认并消解",
        secondaryInlineAction: it.secondaryInlineAction ? "确认维持（原地消解）" : null
      });
    }

    function getSummary() {
      return {
        count: items.length,
        hasAlert: items.some((it) => it.id === "trig-p0"),
        resolvedCount: opLogs.filter((l) => !l.undone).length
      };
    }

    function notifyState() {
      if (typeof opts.onStateChange === "function") opts.onStateChange(getSummary());
    }

    function showToast(msg, canUndo) {
      if (toastTimer) window.clearTimeout(toastTimer);
      tq("toast-text").textContent = msg;
      tq("toast-undo").hidden = !canUndo;
      toastEl.hidden = false;
      toastTimer = window.setTimeout(() => { toastEl.hidden = true; }, 6500);
    }

    function updateLogButtonLabels() {
      const activeCount = opLogs.filter((l) => !l.undone).length;
      const text = activeCount > 0 ? "操作日志 (" + activeCount + ") ▸" : "操作日志 ▸";
      logBtns.forEach((b) => { b.textContent = text; });
    }

    function render() {
      updateLogButtonLabels();

      if (inspectMode) {
        q("active-view").hidden = false;
        q("sub-view").hidden = true;
        q("calm-view").hidden = true;
        q("inspect-view").hidden = false;
        q("focus-card").hidden = true;
        q("queue-wrap").hidden = true;
        q("count-pill").textContent = "巡检中";
        q("count-pill").className = "tt-pill tt-pill--ok";
        return;
      }

      q("inspect-view").hidden = true;

      if (items.length === 0) {
        q("active-view").hidden = true;
        q("sub-view").hidden = true;
        q("calm-view").hidden = false;
        const doneCount = opLogs.filter((l) => !l.undone).length;
        q("calm-desc").textContent = doneCount > 0
          ? "本轮 " + doneCount + " 条触发待办已全部消解，全部哨兵规则运行在安全线内。"
          : "全部哨兵规则运行在安全线内，无需应急介入。";
        return;
      }

      const curItem = items.find((it) => it.id === focusedId) || items[0];
      focusedId = curItem.id;
      const vCur = viewItem(curItem);

      if (!isMain) {
        q("active-view").hidden = true;
        q("calm-view").hidden = true;
        q("sub-view").hidden = false;
        q("sub-count").textContent = "待处理 " + items.length + " 条";
        q("sub-count").className = vCur.pillClass === "tt-pill--p0" ? "tt-pill tt-pill--p0" : "tt-pill tt-pill--p1";
        q("sub-title").textContent = "[" + vCur.typeLabel + "] " + vCur.title;
        q("sub-meta").textContent = vCur.current + " " + vCur.rule + " " + vCur.gap;
        return;
      }

      q("active-view").hidden = false;
      q("sub-view").hidden = true;
      q("calm-view").hidden = true;
      q("focus-card").hidden = false;

      q("count-pill").textContent = "待处理 " + items.length + " 条";
      q("count-pill").className = vCur.pillClass === "tt-pill--p0" ? "tt-pill tt-pill--p0" : "tt-pill tt-pill--p1";

      q("type-pill").className = "tt-pill " + vCur.pillClass;
      q("type-pill").innerHTML = '<span class="tt-ic" aria-hidden="true">' + vCur.icon + "</span><span>" + vCur.typeLabel + "</span>";
      q("time").textContent = vCur.time;
      q("title").textContent = vCur.title;

      q("cur").textContent = vCur.current;
      q("cur").className = vCur.currentDanger ? "tt-data-now tt-data-now--danger" : "tt-data-now";
      q("rule").textContent = vCur.rule;
      q("gap").textContent = vCur.gap;
      q("quote-tag").textContent = vCur.quoteTag;
      q("rationale").textContent = vCur.quote;
      if (vCur.sopSteps && currentViewMode !== "abstract") {
        q("sop-bar").hidden = false;
        q("sop-text").textContent = vCur.sopSteps;
        q("sop-text").title = vCur.sopSteps;
      } else if (currentViewMode === "abstract") {
        q("sop-bar").hidden = false;
        q("sop-text").textContent = "微指引槽：① 进入目标执行页 → ② 核对关键数值 → ③ 原生确认并自动消解";
      } else {
        q("sop-bar").hidden = true;
      }
      q("history").textContent = vCur.historyStat;
      q("open-hist").textContent = "明细 (" + vCur.historyRecords.length + ") ▸";
      q("btn-primary").textContent = vCur.primaryAction;

      if (vCur.secondaryInlineAction) {
        q("btn-keep").hidden = false;
        q("btn-keep").textContent = vCur.secondaryInlineAction;
      } else {
        q("btn-keep").hidden = true;
      }

      const rest = items.filter((it) => it.id !== curItem.id);
      if (rest.length === 0) {
        q("queue-wrap").hidden = true;
      } else {
        q("queue-wrap").hidden = false;
        const visible = rest.slice(0, 2);
        const hiddenCount = rest.length - visible.length;

        const qlist = q("qlist");
        qlist.innerHTML = "";
        visible.forEach((it) => {
          const vIt = viewItem(it);
          const row = document.createElement("button");
          row.type = "button";
          row.className = "tt-qrow";
          row.innerHTML =
            '<span class="tt-qrow__left">' +
              '<span class="tt-pill ' + vIt.pillClass + '">' + vIt.typeLabel + "</span>" +
              '<span class="tt-qrow__title">' + vIt.title + "</span>" +
            "</span>" +
            '<span class="tt-qrow__gap">' + vIt.current + "</span>";
          row.addEventListener("click", () => {
            focusedId = it.id;
            render();
          });
          qlist.appendChild(row);
        });

        if (hiddenCount > 0) {
          q("qcap").hidden = false;
          q("qcap-text").textContent = "其余 " + hiddenCount + " 项按优先级排队";
        } else {
          q("qcap").hidden = true;
        }
      }
    }

    function resolveItemById(targetId, kind, summary, detail, fromSpokePage) {
      const idx = items.findIndex((it) => it.id === targetId);
      if (idx === -1) return null;
      const removed = items.splice(idx, 1)[0];

      const logId = "log-" + Date.now() + "-" + Math.random().toString(16).slice(2, 6);
      opLogs.unshift({
        logId,
        item: removed,
        index: idx,
        timeStr: nowTimeStr(),
        kind,
        summary,
        detail,
        undone: false
      });
      lastLogId = logId;
      focusedId = items.length > 0 ? items[0].id : null;

      notifyState();

      if (fromSpokePage) {
        updateLogButtonLabels();
        return logId;
      }

      render();
      if (items.length === 0) {
        if (typeof opts.onAllCleared === "function") {
          window.setTimeout(() => {
            opts.onAllCleared();
            showToast(summary + " · 全部清零，已切至「定期待办」", true);
          }, 160);
        } else {
          showToast(summary + " · 全部清零", true);
        }
      } else {
        showToast(summary + "（还剩 " + items.length + " 条）", true);
      }
      return logId;
    }

    function undoLogEntry(logId) {
      const entry = opLogs.find((l) => l.logId === logId && !l.undone);
      if (!entry) return;
      entry.undone = true;

      const wasZero = items.length === 0;
      if (!items.some((it) => it.id === entry.item.id)) {
        items.splice(Math.min(entry.index, items.length), 0, entry.item);
      }
      focusedId = entry.item.id;
      toastEl.hidden = true;

      notifyState();
      if (wasZero && !isMain && typeof opts.onRestoredFromZero === "function") {
        opts.onRestoredFromZero();
      } else {
        render();
      }

      if (!infoMask.hidden) openLogModal();
      showToast("已撤销操作，待办已恢复至队列", false);
    }

    function syncDeferModal(item) {
      const isAbs = currentViewMode === "abstract";
      dfReasonChips.forEach((c) => {
        c.textContent = isAbs ? c.getAttribute("data-abstract") : c.getAttribute("data-example");
        c.setAttribute("aria-pressed", c.getAttribute("data-reason-key") === deferState.reasonKey ? "true" : "false");
      });
      dfExitBtns.forEach((b) => {
        b.setAttribute("aria-pressed", b.getAttribute("data-exit") === deferState.exit ? "true" : "false");
      });
      dfDayChips.forEach((c) => {
        c.setAttribute("aria-pressed", c.getAttribute("data-days") === deferState.days ? "true" : "false");
      });
      dq("df-timer-opt").hidden = deferState.exit !== "timer";
      if (item) {
        const v = viewItem(item);
        dq("df-sub").textContent = "[" + v.typeLabel + "] " + v.title;
      }
    }

    function openDeferModal() {
      const cur = items.find((it) => it.id === focusedId);
      if (!cur) return;
      dq("df-note").value = "";
      syncDeferModal(cur);
      dfMask.hidden = false;
    }

    function closeDeferModal() { dfMask.hidden = true; }

    function openInfoModal(title, sub, html) {
      iq("info-title").textContent = title;
      iq("info-sub").textContent = sub;
      iq("info-body").innerHTML = html;
      infoMask.hidden = false;
    }

    function closeInfoModal() { infoMask.hidden = true; }

    function openLogModal() {
      if (opLogs.length === 0) {
        openInfoModal(
          "触发待办 · 操作日志",
          "记录每次执行、观望或撤销的完整留痕",
          '<div class="tt-hist-row"><p class="tt-hist-row__outcome">本轮暂无已处理记录。处理或观望任意待办后，将在此留存具体动作并支持撤销。</p></div>'
        );
        return;
      }

      const html = opLogs.map((l) => {
        const badge = l.undone
          ? '<span class="tt-pill">已撤销</span>'
          : (l.kind === "record"
            ? '<span class="tt-pill tt-pill--ok">已记业务</span>'
            : '<span class="tt-pill">已消解</span>');

        const undoControl = l.undone
          ? "<span>已恢复至待办队列</span>"
          : (l.kind === "record"
            ? '<span>已关联专题页业务记录（撤销时需同步核对账务）</span><button type="button" class="btn" data-undo-log="' + l.logId + '">撤销并恢复待办</button>'
            : '<span>纯状态消解，可随时一键撤回</span><button type="button" class="btn" data-undo-log="' + l.logId + '">撤销消解</button>');

        return (
          '<div class="tt-hist-row">' +
            '<div class="tt-hist-row__top">' +
              '<span class="tt-hist-row__choice">[' + l.item.typeLabel + "] " + l.item.title + "</span>" +
              '<span class="tt-hist-row__date">' + l.timeStr + " " + badge + "</span>" +
            "</div>" +
            '<p class="tt-hist-row__outcome"><strong>' + l.summary + "</strong> · " + l.detail + "</p>" +
            '<div class="tt-hist-row__foot">' + undoControl + "</div>" +
          "</div>"
        );
      }).join("");

      openInfoModal("触发待办 · 操作日志", "查看本次所有处理与观望详情，支持随时撤销恢复至待办队列", html);
      iq("info-body").querySelectorAll("button[data-undo-log]").forEach((btn) => {
        btn.addEventListener("click", () => undoLogEntry(btn.getAttribute("data-undo-log")));
      });
    }

    function openHistoryModal() {
      const cur = items.find((it) => it.id === focusedId);
      if (!cur) return;
      const html = cur.historyRecords.map((r) =>
        '<div class="tt-hist-row">' +
          '<div class="tt-hist-row__top"><span class="tt-hist-row__choice">' + r.choice + '</span><span class="tt-hist-row__date">' + r.date + "</span></div>" +
          '<p class="tt-hist-row__outcome">' + r.outcome + "</p>" +
        "</div>"
      ).join("");
      openInfoModal("历史同类触发参照 · " + cur.typeLabel, cur.historyStat, html);
    }

    function openAllQueueModal() {
      const html = items.map((it) => {
        const vIt = viewItem(it);
        const active = it.id === focusedId;
        return (
          '<button type="button" class="tt-qrow" data-pick-id="' + it.id + '" style="height:auto;padding:9px 11px;">' +
            '<span class="tt-qrow__left">' +
              '<span class="tt-pill ' + vIt.pillClass + '">' + vIt.typeLabel + "</span>" +
              '<span class="tt-qrow__title">' + vIt.title + "</span>" +
            "</span>" +
            '<span class="tt-qrow__gap">' + (active ? "当前聚焦" : vIt.current) + "</span>" +
          "</button>"
        );
      }).join("");
      openInfoModal("全部触发待办队列（" + items.length + " 条）", "按优先级与紧迫度排序，点击任意一项即可原地切为主聚焦", html);
      iq("info-body").querySelectorAll("button[data-pick-id]").forEach((b) => {
        b.addEventListener("click", () => {
          focusedId = b.getAttribute("data-pick-id");
          closeInfoModal();
          render();
        });
      });
    }

    /* 事件绑定 */
    logBtns.forEach((b) => b.addEventListener("click", openLogModal));
    q("open-hist").addEventListener("click", openHistoryModal);
    q("open-allq").addEventListener("click", openAllQueueModal);
    q("btn-defer").addEventListener("click", openDeferModal);

    q("btn-primary").addEventListener("click", () => {
      const cur = items.find((it) => it.id === focusedId);
      if (!cur) return;
      if (cur.mode === "jump") {
        if (typeof opts.onNavigateSpoke === "function") opts.onNavigateSpoke(cur);
      } else {
        resolveItemById(cur.id, "inline", cur.primaryAction, "原地确认并消解，无新增业务记录", false);
      }
    });

    q("btn-keep").addEventListener("click", () => {
      const cur = items.find((it) => it.id === focusedId);
      if (!cur) return;
      resolveItemById(cur.id, "inline", "复核后确认维持现状", "到期核对原话后决定维持不变，无新增业务记录", false);
    });

    q("btn-rule").addEventListener("click", () => {
      const cur = items.find((it) => it.id === focusedId);
      if (!cur) return;
      if (typeof opts.onOpenRule === "function") {
        opts.onOpenRule(cur);
      } else {
        openInfoModal(
          "规则与提醒中心（模拟跳转 ↗）",
          "工作台内不嵌复杂规则表单，改阈值、暂停或调外呼策略统一收口在此",
          '<div class="tt-hist-row"><div class="tt-hist-row__top"><span class="tt-hist-row__choice">' + cur.title + '</span><span class="tt-hist-row__date">' + cur.typeLabel + '</span></div><p class="tt-hist-row__outcome">当前规则线：' + cur.rule + "。修改阈值保存后，将立即重算工作台触发状态。</p></div>"
        );
      }
    });

    dq("df-close").addEventListener("click", closeDeferModal);
    dq("df-cancel").addEventListener("click", closeDeferModal);
    dfMask.addEventListener("click", (e) => { if (e.target === dfMask) closeDeferModal(); });

    dfReasonChips.forEach((c) => {
      c.addEventListener("click", () => {
        deferState.reasonKey = c.getAttribute("data-reason-key");
        syncDeferModal(items.find((it) => it.id === focusedId));
      });
    });

    dfExitBtns.forEach((b) => {
      b.addEventListener("click", () => {
        deferState.exit = b.getAttribute("data-exit");
        syncDeferModal(items.find((it) => it.id === focusedId));
      });
    });

    dfDayChips.forEach((c) => {
      c.addEventListener("click", () => {
        deferState.days = c.getAttribute("data-days");
        syncDeferModal(items.find((it) => it.id === focusedId));
      });
    });

    dq("df-new-window").addEventListener("click", () => {
      const cur = items.find((it) => it.id === focusedId);
      closeDeferModal();
      openInfoModal(
        "前往「窗口捕捉」新建条件规则 ↗",
        "规则创建与条件配置统一收口在「规则与提醒中心」，不塞进观望弹窗",
        '<div class="tt-hist-row"><div class="tt-hist-row__top"><span class="tt-hist-row__choice">已带入标的与触发上下文</span><span class="tt-hist-row__date">外跳预填</span></div><p class="tt-hist-row__outcome">' + (cur ? cur.followUpTemplate : "新建条件触发规则") + "</p></div>"
      );
    });

    dq("df-confirm").addEventListener("click", () => {
      const cur = items.find((it) => it.id === focusedId);
      if (!cur) return;
      const selChip = Array.from(dfReasonChips).find((c) => c.getAttribute("data-reason-key") === deferState.reasonKey);
      const reasonText = dq("df-note").value.trim() || (selChip ? selChip.getAttribute("data-example") : "明确观望");
      const summary = deferState.exit === "timer"
        ? "明确观望 · " + deferState.days + "契约重审"
        : "明确观望 · 本轮忽略";
      closeDeferModal();
      resolveItemById(cur.id, "defer", summary, "理由：" + reasonText, false);
    });

    iq("info-close").addEventListener("click", closeInfoModal);
    infoMask.addEventListener("click", (e) => { if (e.target === infoMask) closeInfoModal(); });

    tq("toast-undo").addEventListener("click", () => {
      if (lastLogId) undoLogEntry(lastLogId);
    });

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        if (!dfMask.hidden) closeDeferModal();
        if (!infoMask.hidden) closeInfoModal();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    function loadPreset(preset) {
      closeDeferModal();
      closeInfoModal();
      toastEl.hidden = true;
      opLogs = [];
      lastLogId = null;
      inspectMode = false;

      const sourcePool = Array.isArray(opts.customItems) && opts.customItems.length ? opts.customItems : SAMPLE_ITEMS;

      if (preset === "queue") {
        items = sourcePool.map((x) => Object.assign({}, x));
        focusedId = items[0].id;
      } else if (preset === "active4") {
        items = sourcePool.slice(0, 4).map((x) => Object.assign({}, x));
        focusedId = items[0].id;
      } else if (preset === "last1") {
        items = [Object.assign({}, sourcePool[0])];
        focusedId = items[0].id;
      } else if (preset === "firstCalm") {
        items = [];
        focusedId = null;
        inspectMode = true;
      } else {
        items = [];
        focusedId = null;
      }
      render();
      notifyState();
    }

    loadPreset(opts.preset || "active4");

    return {
      loadPreset,
      setInspectMode(flag) {
        inspectMode = !!flag;
        render();
      },
      setIsMain(flag) {
        isMain = !!flag;
        render();
      },
      setViewMode(mode) {
        currentViewMode = mode;
        render();
      },
      completeFromSpoke(itemId, actionLabel, note) {
        const target = items.find((it) => it.id === itemId);
        if (!target) return items.length;
        resolveItemById(
          itemId,
          "record",
          actionLabel,
          "目标页「" + (target.targetPage || target.title) + "」· " + (note || "按既定规则执行并完成归档"),
          true
        );
        render();
        return items.length;
      },
      upsertItem(newItem, prepend) {
        if (!newItem || !newItem.id) return items.length;
        const idx = items.findIndex((it) => it.id === newItem.id);
        if (idx !== -1) {
          items[idx] = Object.assign({}, items[idx], newItem);
          if (prepend) focusedId = newItem.id;
        } else if (prepend) {
          items.unshift(Object.assign({}, newItem));
          focusedId = newItem.id;
        } else {
          items.push(Object.assign({}, newItem));
          if (!focusedId) focusedId = newItem.id;
        }
        render();
        notifyState();
        return items.length;
      },
      showReturnedClearToast() {
        showToast("业务记录已归档，全部触发待办清零，已切至「定期待办」", true);
      },
      render,
      getSummary,
      destroy() {
        document.removeEventListener("keydown", onKeyDown);
        dfMask.remove();
        infoMask.remove();
        toastEl.remove();
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.triggerTodo = { mount, SAMPLE_ITEMS };
})();

/* 01 个人状态（Personal Status）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.personalStatus.mount(container, options)
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const AVATAR_STORAGE_KEY = "ppb_avatar_text";

  const TIERS = [
    { lv: "Lv.1", name: "建账启程", rule: "完成期初资金建账与首笔纪律成交" },
    { lv: "Lv.2", name: "节拍养成", rule: "连续完成 3 期月度执行 · 账实核对零漏记" },
    { lv: "Lv.3", name: "稳健执舵者", rule: "年度收益为正且近 3 月规则执行率 ≥ 90%" },
    { lv: "Lv.4", name: "纪律守门人", rule: "跨过 66 天习惯线 · 触线风控零拖延" },
    { lv: "Lv.5", name: "复利筑堤者", rule: "首次高水位向稳健账本分流 · 守住回撤底线" },
    { lv: "Lv.6", name: "现金流耕耘者", rule: "年度股息达成 ≥ 80% · 长期坚持满 66 周" },
    { lv: "Lv.7", name: "穿越周期者", rule: "连续 2 年实现正收益且严守单向资金阀" },
    { lv: "Lv.8", name: "长期主义大师", rule: "体系稳定运行超 100 周 · 复利与收息双轮驱动" }
  ];

  const BASE_OPS = [
    1,2,1,0,2,3,1,2,1,2,0,1,2,1,3,2,1,1,2,0,1,2,
    1,2,1,2,3,1,2,2,1,3,2,1,2,2,1,3,2,1,2,3,2,1,
    2,1,3,2,1,2,2,3,1,2,2,1,3,2,2,1,3,2,1,2,3,2
  ];

  const ABSTRACT_OUTCOME_LABELS = [
    "核心结果指标（非打卡数）",
    "连续守纪周期",
    "规则执行率"
  ];

  function buildMedals(flags) {
    return [
      { type: "active", short: "✓", title: "月度执行零偏离", rule: "主动目标：当月定投配置、资金切分与分红录入 100% 按时完成", earned: flags[0], progress: flags[0] ? "已达成 · 11-18" : "进行中" },
      { type: "active", short: "66", title: "66 天习惯冲刺", rule: "主动目标：连续 66 天保持收盘巡检与守纪记录", earned: flags[1], progress: flags[1] ? "已达成" : flags.dayText },
      { type: "passive", short: "盾", title: "触线必清零拖延", rule: "被动解锁：累计 5 次按风控底线果断清仓，零情绪化死扛", earned: flags[2], progress: flags[2] ? "已解锁" : "待触发" },
      { type: "passive", short: "阀", title: "单向阀铁律", rule: "被动解锁：连续 6 个月严守三账本单向资金流，无逆向挪用", earned: flags[3], progress: flags[3] ? "已解锁" : "待触发" },
      { type: "active", short: "备", title: "T-2 提前备资", rule: "主动目标：连续 3 个月在月末倒数第 2 交易日提前变现停泊债", earned: flags[4], progress: flags[4] ? "已达成" : "2 / 3 月" },
      { type: "active", short: "账", title: "账实一致无差错", rule: "主动目标：连续 12 周成交台账与券商对账单零遗漏、零错账", earned: flags[5], progress: flags[5] ? "已达成" : "9 / 12 周" },
      { type: "active", short: "W", title: "66 周长期坚持", rule: "主动目标：累计按周完成趋势巡检与复盘满 66 周", earned: flags[6], progress: flags[6] ? "已达成" : flags.weekText },
      { type: "active", short: "季", title: "季度规则体检", rule: "主动目标：连续 4 个季度在系统设置完成参数与目标复核", earned: flags[7], progress: flags[7] ? "已达成" : "2 / 4 季" },
      { type: "passive", short: "峰", title: "首次高水位分流", rule: "被动解锁：账本收益创新高并完成利润向稳健账本锁定", earned: flags[8], progress: flags[8] ? "已解锁" : "待触发" },
      { type: "passive", short: "息", title: "股息破万里程碑", rule: "被动解锁：年度到账股息分红累计突破 ¥10,000", earned: flags[9], progress: flags[9] ? "已解锁" : "待触发" },
      { type: "passive", short: "韧", title: "回撤守纪韧性", rule: "被动解锁：极端波动期全程未超最大回撤警戒线", earned: flags[10], progress: flags[10] ? "已解锁" : "待触发" },
      { type: "passive", short: "年", title: "跨年稳健复利", rule: "被动解锁：完整自然年录得正收益并完成年度系统复盘", earned: flags[11], progress: flags[11] ? "已解锁" : "待触发" }
    ];
  }

  function createStates() {
    return {
      building: {
        tierIdx: 2,
        title: "稳健执舵者",
        tierLabel: "Lv.3 / 8",
        rule: "判定：年度收益为正且近 3 月规则执行率 ≥ 90%",
        next: "下档「纪律守门人」：跨过 66 天习惯线 · 触线风控零拖延",
        days: 42,
        weeks: 18,
        d66: false,
        w66: false,
        d66Text: "66天",
        w66Text: "66周",
        best: "51天 / 24周",
        streak: 42,
        weekVal: 18,
        matText: "42 / 66",
        outcomes: [
          { label: "年度累计收益", value: "+12.1%" },
          { label: "连续守纪周期", value: "18 周" },
          { label: "规则执行率", value: "96%（24/25）" }
        ],
        medals: buildMedals(Object.assign(
          [true, false, true, true, false, true, false, false, true, true, false, false],
          { dayText: "42/66 天", weekText: "18/66 周" }
        ))
      },
      day66: {
        tierIdx: 3,
        title: "纪律守门人",
        tierLabel: "Lv.4 / 8",
        rule: "判定：已跨过 66 天习惯线且触线风控零拖延",
        next: "下档「复利筑堤者」：完成首次高水位分流并守住回撤底线",
        days: 66,
        weeks: 24,
        d66: true,
        w66: false,
        d66Text: "66天 ✓",
        w66Text: "66周",
        best: "66天 / 24周",
        streak: 66,
        weekVal: 24,
        matText: "66 / 66 ✓",
        outcomes: [
          { label: "年度累计收益", value: "+18.4%" },
          { label: "连续守纪周期", value: "24 周" },
          { label: "规则执行率", value: "97%（31/32）" }
        ],
        medals: buildMedals(Object.assign(
          [true, true, true, true, true, true, false, false, true, true, true, false],
          { dayText: "已达成", weekText: "24/66 周" }
        ))
      },
      week66: {
        tierIdx: 5,
        title: "现金流耕耘者",
        tierLabel: "Lv.6 / 8",
        rule: "判定：达成 66 天与 66 周双节点 · 年度股息达成 ≥ 80%",
        next: "下档「穿越周期者」：连续 2 年实现正收益且严守单向资金阀",
        days: 84,
        weeks: 66,
        d66: true,
        w66: true,
        d66Text: "66天 ✓",
        w66Text: "66周 ✓",
        best: "112天 / 66周",
        streak: 66,
        weekVal: 66,
        matText: "66 / 66 ✓",
        outcomes: [
          { label: "累计复合收益", value: "+46.2%" },
          { label: "连续守纪周期", value: "66 周" },
          { label: "规则执行率", value: "98%（51/52）" }
        ],
        medals: buildMedals(Object.assign(
          [true, true, true, true, true, true, true, true, true, true, true, true],
          { dayText: "已达成", weekText: "已达成" }
        ))
      },
      paused: {
        tierIdx: 2,
        title: "稳健执舵者",
        tierLabel: "Lv.3 / 8",
        rule: "单日中断不降档，真实成果与周节奏完整保留",
        next: "今日完成 1 次巡检或记录即可重续连续天数",
        days: 0,
        weeks: 18,
        d66: false,
        w66: false,
        d66Text: "66天",
        w66Text: "66周",
        best: "51天 / 24周",
        streak: 0,
        weekVal: 18,
        matText: "待重续（最佳 51）",
        outcomes: [
          { label: "年度累计收益", value: "+12.1%" },
          { label: "连续守纪周期", value: "18 周（未断）" },
          { label: "规则执行率", value: "96%（24/25）" }
        ],
        medals: buildMedals(Object.assign(
          [true, false, true, true, false, true, false, false, true, true, false, false],
          { dayText: "重续中", weekText: "18/66 周" }
        ))
      },
      cold: {
        tierIdx: 0,
        title: "建账启程",
        tierLabel: "Lv.1 / 8",
        rule: "完成期初建账与首次记录后，系统自动统计长期结果",
        next: "下档「节拍养成」：连续完成 3 期月度执行",
        days: 0,
        weeks: 0,
        d66: false,
        w66: false,
        d66Text: "66天",
        w66Text: "66周",
        best: "待开启",
        streak: 0,
        weekVal: 0,
        matText: "0 / 66（点亮第1格）",
        outcomes: [
          { label: "年度累计收益", value: "待首次建账" },
          { label: "连续守纪周期", value: "第 1 周起步" },
          { label: "规则执行率", value: "样本积累中" }
        ],
        medals: buildMedals(Object.assign(
          [false, false, false, false, false, false, false, false, false, false, false, false],
          { dayText: "0/66 天", weekText: "0/66 周" }
        ))
      }
    };
  }

  function normalizeAvatarText(raw) {
    const s = String(raw || "").trim();
    if (/^[\u4e00-\u9fa5]{1,2}$/.test(s)) return s;
    if (/^[A-Za-z]{1,3}$/.test(s)) return s.toUpperCase();
    return null;
  }

  function loadAvatarText(fallback) {
    try {
      const saved = window.localStorage.getItem(AVATAR_STORAGE_KEY);
      const valid = normalizeAvatarText(saved);
      if (valid) return valid;
    } catch (_) {}
    return normalizeAvatarText(fallback) || "ZL";
  }

  function mount(container, options) {
    const opts = options || {};
    const STATES = createStates();
    let currentStateKey = opts.stateKey || "building";
    let currentViewMode = opts.viewMode || "example";
    let currentMedalFilter = "all";
    let dayBonus = 0;
    let avatarText = loadAvatarText(opts.avatarText);

    container.innerHTML =
      '<div class="ps-shell" role="region" aria-label="01 个人状态">' +
        '<button type="button" data-role="avatar-btn" class="ps-avatar" title="点击自定义头像文字（2 个汉字或 3 个字母）" aria-label="自定义头像文字"></button>' +
        '<div data-role="avatar-pop" class="ps-avatar-pop" hidden>' +
          '<div class="ps-avatar-pop__head">' +
            '<span>自定义头像文字</span>' +
            '<span class="ps-avatar-pop__hint">2 汉字 / 3 字母</span>' +
          '</div>' +
          '<div class="ps-avatar-pop__row">' +
            '<input type="text" data-role="avatar-input" class="ps-avatar-pop__input" maxlength="3" placeholder="如：知行 / ZLC" />' +
            '<button type="button" data-role="avatar-save" class="btn btn--primary" style="height:30px;padding:0 11px;">保存</button>' +
          '</div>' +
          '<span data-role="avatar-err" class="ps-avatar-pop__err" hidden></span>' +
        '</div>' +
        '<div class="ps-xs-row">' +
          '<div class="ps-xs-main">' +
            '<div class="ps-tip-anchor">' +
              '<button type="button" data-role="title" class="ps-title-trigger">稳健执舵者</button>' +
              '<div class="ps-tip-pop" role="tooltip">' +
                '<span data-role="tip-head" class="ps-tip-pop__title"></span>' +
                '<span data-role="tip-rule" class="ps-tip-pop__meta"></span>' +
                '<span data-role="tip-next" class="ps-tip-pop__meta"></span>' +
              "</div>" +
            "</div>" +
            '<span class="ps-sep" aria-hidden="true"></span>' +
            '<div class="ps-metrics">' +
              '<span><span data-role="days-prefix">坚持</span> <span data-role="days" class="ps-num">42</span> <span>天</span></span>' +
              '<span data-role="d66" class="ps-ms-tag" data-hit="false">66天</span>' +
              '<span>· <span data-role="weeks" class="ps-num">18</span> <span>周</span></span>' +
              '<span data-role="w66" class="ps-ms-tag" data-hit="false">66周</span>' +
            "</div>" +
            '<span class="ps-sep" aria-hidden="true"></span>' +
            '<span class="ps-best"><span data-role="best-prefix">最佳</span> <span data-role="best-val" class="ps-num">51天 / 24周</span></span>' +
          "</div>" +
          '<div class="ps-xs-right">' +
            '<div class="ps-medals-row" data-role="medals-mini" aria-label="代表勋章（封顶4枚）"></div>' +
            '<button type="button" data-role="more-pill" class="ps-more-pill" aria-label="查看全部勋章与称谓体系">+8</button>' +
            '<button type="button" data-role="expand-btn" class="btn btn--ghost ps-expand-btn" aria-expanded="false">' +
              '<span data-role="expand-text">展开</span>' +
              '<span class="ps-expand-arrow" aria-hidden="true">▼</span>' +
            "</button>" +
          "</div>" +
        "</div>" +
        '<div data-role="expand-body" class="ps-body" hidden>' +
          '<div class="ps-col">' +
            '<div class="ps-col-head">' +
              '<span data-role="col1-title">成就达成 · 实际结果</span>' +
              '<span data-role="tier-label" class="num">Lv.3 / 8</span>' +
            "</div>" +
            '<div class="ps-list" data-role="outcomes"></div>' +
            '<button type="button" data-role="tier-link" class="ps-link-btn">查看 8 档称谓阶梯 →</button>' +
          "</div>" +
          '<div class="ps-col ps-col--mid">' +
            '<div class="ps-col-head">' +
              '<span data-role="col2-title">66 天习惯微矩阵（3×22）</span>' +
              '<span data-role="mat-ratio" class="ps-num">42 / 66</span>' +
            "</div>" +
            '<div class="ps-matrix-wrap">' +
              '<div data-role="grid66" class="ps-grid66" aria-label="66天习惯微矩阵"></div>' +
            "</div>" +
            '<div class="ps-weekbar">' +
              '<div class="ps-col-head">' +
                '<span data-role="col2-week-title">66 周长期坚持</span>' +
                '<span data-role="week-ratio" class="num">18 / 66 周</span>' +
              "</div>" +
              '<div class="ps-track" role="progressbar" data-role="week-prog" aria-label="66周进度" aria-valuemin="0" aria-valuemax="66" aria-valuenow="18">' +
                '<div data-role="week-fill" class="ps-fill" data-hit="false" style="transform: scaleX(0.273);"></div>' +
              "</div>" +
            "</div>" +
          "</div>" +
          '<div class="ps-col">' +
            '<div class="ps-col-head">' +
              '<span data-role="col3-title">目标勋章（○ 主动 · ⬡ 被动）</span>' +
              '<span data-role="medal-ratio" class="num">7 / 12</span>' +
            "</div>" +
            '<div class="ps-list" data-role="goal-preview"></div>' +
            '<button type="button" data-role="medal-link" class="ps-link-btn">查看全部 12 枚勋章 →</button>' +
          "</div>" +
        "</div>" +
      "</div>";

    const modalBackdrop = document.createElement("div");
    modalBackdrop.className = "ps-modal-backdrop";
    modalBackdrop.hidden = true;
    modalBackdrop.innerHTML =
      '<div class="ps-modal" role="dialog" aria-modal="true" aria-label="个人荣誉墙">' +
        '<div class="ps-modal__head">' +
          "<div>" +
            "<h2>个人荣誉墙</h2>" +
            '<p class="ps-modal__sub">结果称谓阶梯与长期纪律勋章</p>' +
          "</div>" +
          '<button type="button" data-role="modal-close" class="btn">关闭</button>' +
        "</div>" +
        '<div class="ps-modal__sec">' +
          '<div class="ps-modal__sec-bar">' +
            '<h3 class="ps-modal__sec-title">成就称谓阶梯（8 档）</h3>' +
            '<div class="ps-modal__nav-btns" aria-label="左右滑动称谓阶梯">' +
              '<button type="button" data-role="tier-prev" class="btn ps-modal__icon-btn" aria-label="向左滑动称谓">‹</button>' +
              '<button type="button" data-role="tier-next" class="btn ps-modal__icon-btn" aria-label="向右滑动称谓">›</button>' +
            "</div>" +
          "</div>" +
          '<div data-role="modal-tiers" class="ps-tier-track" tabindex="0"></div>' +
        "</div>" +
        '<div class="ps-modal__sec ps-modal__sec--medals">' +
          '<div class="ps-modal__sec-bar">' +
            '<h3 data-role="modal-medal-heading" class="ps-modal__sec-title">荣誉勋章（12 枚）</h3>' +
            '<div class="ps-medal-filters" role="group" aria-label="筛选勋章类型">' +
              '<button type="button" class="btn" data-mfilter="all" aria-pressed="true">全部</button>' +
              '<button type="button" class="btn" data-mfilter="active" aria-pressed="false">○ 主动</button>' +
              '<button type="button" class="btn" data-mfilter="passive" aria-pressed="false">⬡ 被动</button>' +
            "</div>" +
          "</div>" +
          '<div class="ps-medal-scroll" tabindex="0">' +
            '<div data-role="modal-medals" class="ps-medal-wall"></div>' +
          "</div>" +
        "</div>" +
      "</div>";
    const modalHost = opts.modalHost || document.body;
    if (modalHost !== document.body) modalBackdrop.setAttribute("data-scoped", "true");
    modalHost.appendChild(modalBackdrop);

    const q = (r) => container.querySelector('[data-role="' + r + '"]');
    const mq = (r) => modalBackdrop.querySelector('[data-role="' + r + '"]');

    const grid66El = q("grid66");
    const cells = [];
    for (let i = 0; i < 66; i++) {
      const c = document.createElement("span");
      c.className = "ps-cell";
      if (i === 65) c.setAttribute("data-last", "true");
      grid66El.appendChild(c);
      cells.push(c);
    }

    const modalTiers = mq("modal-tiers");
    const modalMedals = mq("modal-medals");
    const modalMedalHeading = mq("modal-medal-heading");
    const filterBtns = modalBackdrop.querySelectorAll("button[data-mfilter]");

    function render() {
      const d = STATES[currentStateKey] || STATES.building;
      const isAbs = currentViewMode === "abstract";
      const displayDays = currentStateKey === "building" ? d.days + dayBonus : d.days;
      const displayStreak = currentStateKey === "building" ? Math.min(66, d.streak + dayBonus) : d.streak;

      q("title").textContent = isAbs ? "结果型称谓 · " + TIERS[d.tierIdx].lv : d.title;
      q("tip-head").textContent = isAbs
        ? "抽象槽位：结果型成就称谓（" + TIERS[d.tierIdx].lv + "）"
        : d.title + " · " + TIERS[d.tierIdx].lv;
      q("tip-rule").textContent = isAbs
        ? "规则口径：绑定真实正向成果与纪律指标，而非纯打卡次数"
        : d.rule;
      q("tip-next").textContent = isAbs
        ? "下一档晋级条件：提示明确阈值，引导长期主义"
        : d.next;

      q("days-prefix").textContent = isAbs ? "短期连续" : "坚持";
      q("best-prefix").textContent = isAbs ? "历史最佳" : "最佳";
      q("col1-title").textContent = isAbs ? "左栏 · 结果型达成指标" : "成就达成 · 实际结果";
      q("col2-title").textContent = isAbs ? "中栏 · 66天微矩阵（3×22）" : "66 天习惯微矩阵（3×22）";
      q("col2-week-title").textContent = isAbs ? "长期习惯节点（66周）" : "66 周长期坚持";
      q("col3-title").textContent = isAbs ? "右栏 · ○主动目标 / ⬡被动解锁" : "目标勋章（○ 主动 · ⬡ 被动）";
      q("tier-link").textContent = isAbs ? "打开虚化弹窗：称谓阶梯 →" : "查看 8 档称谓阶梯 →";
      q("medal-link").textContent = isAbs ? "打开虚化弹窗：全部勋章 →" : "查看全部 12 枚勋章 →";

      const daysEl = q("days");
      daysEl.textContent = String(displayDays);
      daysEl.className = d.d66 ? "ps-num ps-num--hit" : "ps-num";

      const weeksEl = q("weeks");
      weeksEl.textContent = String(d.weeks);
      weeksEl.className = d.w66 ? "ps-num ps-num--hit" : "ps-num";

      q("d66").textContent = d.d66Text;
      q("d66").setAttribute("data-hit", d.d66 ? "true" : "false");
      q("w66").textContent = d.w66Text;
      q("w66").setAttribute("data-hit", d.w66 ? "true" : "false");
      q("best-val").textContent = d.best;
      q("tier-label").textContent = d.tierLabel;

      const earnedTotal = d.medals.filter((m) => m.earned).length;
      q("medal-ratio").textContent = earnedTotal + " / " + d.medals.length;
      q("more-pill").textContent = "+" + (d.medals.length - 4);

      const medalsMini = q("medals-mini");
      medalsMini.innerHTML = "";
      d.medals.slice(0, 4).forEach((m, idx) => {
        const wrap = document.createElement("div");
        wrap.className = "ps-tip-anchor";

        const mTitle = isAbs
          ? (m.type === "active" ? "主动目标勋章 #" + (idx + 1) : "被动解锁勋章 #" + (idx + 1))
          : m.title;
        const mRule = isAbs
          ? (m.type === "active" ? "圆形 ○：用户显式设定的可追踪阶段目标" : "六边形 ⬡：系统长期监测达成后自动惊喜解锁")
          : m.rule;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ps-medal " + (m.type === "active" ? "ps-medal--act" : "ps-medal--pas");
        btn.setAttribute("data-earned", m.earned ? "true" : "false");
        btn.setAttribute("aria-label", mTitle + "，" + m.progress);
        btn.textContent = m.short;
        btn.addEventListener("click", openModal);

        const pop = document.createElement("div");
        pop.className = "ps-tip-pop";
        pop.setAttribute("role", "tooltip");
        pop.innerHTML =
          '<span class="ps-tip-pop__title">' + mTitle + "</span>" +
          '<span class="ps-tip-pop__meta">' + mRule + "</span>" +
          '<span class="ps-tip-pop__meta">状态：' + m.progress + "</span>";

        wrap.appendChild(btn);
        wrap.appendChild(pop);
        medalsMini.appendChild(wrap);
      });

      const outcomesEl = q("outcomes");
      outcomesEl.innerHTML = "";
      d.outcomes.forEach((o, idx) => {
        const row = document.createElement("div");
        row.className = "ps-row";
        const label = isAbs ? (ABSTRACT_OUTCOME_LABELS[idx] || "结果型指标") : o.label;
        row.innerHTML = '<span class="ps-row__label">' + label + '</span><span class="ps-num">' + o.value + "</span>";
        outcomesEl.appendChild(row);
      });

      q("mat-ratio").textContent = currentStateKey === "building" && dayBonus > 0 ? displayDays + " / 66" : d.matText;
      q("week-ratio").textContent = d.weekVal + " / 66 周";
      q("week-prog").setAttribute("aria-valuenow", String(d.weekVal));
      q("week-fill").setAttribute("data-hit", d.w66 ? "true" : "false");
      q("week-fill").style.transform = "scaleX(" + Math.min(1, d.weekVal / 66).toFixed(3) + ")";

      for (let i = 0; i < 66; i++) {
        const cell = cells[i];
        const inStreak = i < displayStreak;
        let lv = BASE_OPS[i];
        if (currentStateKey === "cold") {
          lv = 0;
        } else if (currentStateKey === "paused" && i >= 42) {
          lv = 0;
        } else if (inStreak && lv === 0) {
          lv = 1;
        }
        cell.setAttribute("data-lv", String(lv));
        cell.setAttribute("data-streak", inStreak ? "true" : "false");
        cell.title = "第 " + (i + 1) + " 天 · 关键动作 " + (lv === 0 ? "0" : lv) + " 次";
      }

      const goalPreviewEl = q("goal-preview");
      goalPreviewEl.innerHTML = "";
      d.medals.slice(0, 4).forEach((m, idx) => {
        const row = document.createElement("div");
        row.className = "ps-row";
        const dotClass = m.type === "active" ? "ps-dot-act" : "ps-dot-pas";
        const mLabel = isAbs
          ? (m.type === "active" ? "主动设定目标 #" + (idx + 1) : "系统被动解锁 #" + (idx + 1))
          : m.title;
        row.innerHTML =
          '<span class="ps-goal-left"><span class="' + dotClass + '" data-earned="' + (m.earned ? "true" : "false") + '"></span><span class="ps-row__label">' + mLabel + "</span></span>" +
          '<span class="num" style="font-size:11px;color:var(--text-muted)">' + m.progress + "</span>";
        goalPreviewEl.appendChild(row);
      });
    }

    function renderModalMedals() {
      const d = STATES[currentStateKey] || STATES.building;
      const filtered = currentMedalFilter === "all"
        ? d.medals
        : d.medals.filter((m) => m.type === currentMedalFilter);

      modalMedalHeading.textContent = "目标勋章墙（显示 " + filtered.length + " 枚 · 可上下滚动）";
      modalMedals.innerHTML = "";
      filtered.forEach((m) => {
        const card = document.createElement("div");
        card.className = "ps-medal-card";
        card.setAttribute("data-earned", m.earned ? "true" : "false");
        const shapeClass = m.type === "active" ? "ps-medal--act" : "ps-medal--pas";
        card.innerHTML =
          '<span class="ps-medal ' + shapeClass + '" data-earned="' + (m.earned ? "true" : "false") + '">' + m.short + "</span>" +
          '<div class="ps-medal-card__info">' +
            '<div class="ps-medal-card__top"><strong>' + m.title + '</strong><span class="num" style="color:var(--text-muted);font-size:11px">' + m.progress + "</span></div>" +
            '<span class="ps-medal-card__rule">' + m.rule + "</span>" +
          "</div>";
        modalMedals.appendChild(card);
      });

      filterBtns.forEach((b) => {
        b.setAttribute("aria-pressed", b.getAttribute("data-mfilter") === currentMedalFilter ? "true" : "false");
      });
    }

    function renderModal() {
      const d = STATES[currentStateKey] || STATES.building;
      modalTiers.innerHTML = "";
      let currentCard = null;
      TIERS.forEach((t, idx) => {
        const card = document.createElement("div");
        card.className = "ps-tier-item";
        if (idx === d.tierIdx) {
          card.setAttribute("data-current", "true");
          currentCard = card;
        }
        if (idx < d.tierIdx) card.setAttribute("data-passed", "true");
        card.innerHTML =
          '<span class="ps-tier-item__lv">' + t.lv + (idx === d.tierIdx ? " · 当前" : idx < d.tierIdx ? " · 已达" : "") + "</span>" +
          '<span class="ps-tier-item__name">' + t.name + "</span>" +
          '<span class="ps-tier-item__rule">' + t.rule + "</span>";
        modalTiers.appendChild(card);
      });

      renderModalMedals();
    }

    function openModal() {
      renderModal();
      modalBackdrop.hidden = false;
      modalTiers.scrollLeft = 0;
    }

    const avatarBtn = q("avatar-btn");
    const avatarPop = q("avatar-pop");
    const avatarInput = q("avatar-input");
    const avatarSave = q("avatar-save");
    const avatarErr = q("avatar-err");

    function renderAvatar() {
      avatarBtn.textContent = avatarText;
      avatarBtn.setAttribute("data-len", String(avatarText.length));
    }

    function closeAvatarPop() {
      avatarPop.hidden = true;
      avatarErr.hidden = true;
    }

    function commitAvatar() {
      const valid = normalizeAvatarText(avatarInput.value);
      if (!valid) {
        avatarErr.textContent = "请输入 1～2 个汉字，或 1～3 个英文字母";
        avatarErr.hidden = false;
        avatarInput.focus();
        return;
      }
      avatarText = valid;
      try { window.localStorage.setItem(AVATAR_STORAGE_KEY, avatarText); } catch (_) {}
      renderAvatar();
      closeAvatarPop();
    }

    renderAvatar();
    avatarBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = avatarPop.hidden;
      if (willOpen) {
        avatarInput.value = avatarText;
        avatarErr.hidden = true;
        avatarPop.hidden = false;
        window.setTimeout(() => { avatarInput.focus(); avatarInput.select(); }, 20);
      } else {
        closeAvatarPop();
      }
    });
    avatarSave.addEventListener("click", commitAvatar);
    avatarInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); commitAvatar(); }
      if (e.key === "Escape") { e.preventDefault(); closeAvatarPop(); }
    });
    avatarPop.addEventListener("click", (e) => e.stopPropagation());
    const onDocClickAvatar = () => {
      if (!avatarPop.hidden) closeAvatarPop();
    };
    document.addEventListener("click", onDocClickAvatar);

    function closeModal() {
      modalBackdrop.hidden = true;
    }

    const expandBtn = q("expand-btn");
    const expandText = q("expand-text");
    const expandBody = q("expand-body");

    expandBtn.addEventListener("click", () => {
      const open = expandBody.hidden;
      expandBody.hidden = !open;
      expandBtn.setAttribute("aria-expanded", open ? "true" : "false");
      expandText.textContent = open ? "收起" : "展开";
      if (typeof opts.onExpandChange === "function") opts.onExpandChange(open);
    });

    q("more-pill").addEventListener("click", openModal);
    q("tier-link").addEventListener("click", openModal);
    q("medal-link").addEventListener("click", openModal);

    mq("tier-prev").addEventListener("click", () => modalTiers.scrollBy({ left: -240, behavior: "smooth" }));
    mq("tier-next").addEventListener("click", () => modalTiers.scrollBy({ left: 240, behavior: "smooth" }));
    filterBtns.forEach((b) => {
      b.addEventListener("click", () => {
        currentMedalFilter = b.getAttribute("data-mfilter");
        renderModalMedals();
      });
    });

    mq("modal-close").addEventListener("click", closeModal);
    modalBackdrop.addEventListener("click", (e) => {
      if (e.target === modalBackdrop) closeModal();
    });

    const onKeyDown = (e) => {
      if (e.key === "Escape" && !modalBackdrop.hidden) closeModal();
    };
    document.addEventListener("keydown", onKeyDown);

    render();

    return {
      setStateKey(key) {
        currentStateKey = key;
        render();
      },
      setViewMode(mode) {
        currentViewMode = mode;
        render();
      },
      bumpStreak(bonus) {
        dayBonus = bonus ? 1 : 0;
        render();
      },
      openModal,
      destroy() {
        document.removeEventListener("keydown", onKeyDown);
        document.removeEventListener("click", onDocClickAvatar);
        modalBackdrop.remove();
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.personalStatus = { mount };
})();

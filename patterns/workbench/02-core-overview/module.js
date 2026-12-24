/* 02 核心态势（Core Overview）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.coreOverview.mount(container, options)
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  function setTrendPill(el, label, val, dir) {
    const up = dir === "up";
    el.className = up ? "co-pill co-pill--trend co-pill--up" : "co-pill co-pill--trend co-pill--down";
    el.innerHTML = '<span class="co-ic" aria-hidden="true">' + (up ? "▲" : "▼") + "</span><span>" + label + " " + val + "</span>";
  }

  function setAuxPill(el, icon, isBang, text, isWarn) {
    el.className = isWarn ? "co-pill co-pill--help co-pill--warn" : "co-pill co-pill--help";
    el.innerHTML =
      '<span class="co-ic' + (isBang ? " co-ic--bang" : "") + '" aria-hidden="true">' + icon + "</span>" +
      "<span>" + text + "</span>";
  }

  function mount(container, options) {
    const opts = options || {};
    let currentMode = opts.mode || "normal";
    let currentViewMode = opts.viewMode || "example";

    container.innerHTML =
      '<div class="co-card" role="region" aria-label="02 核心态势纵排双层卡">' +
        '<div class="co-pane">' +
          '<div class="co-top-row">' +
            '<div class="co-tip-anchor">' +
              '<button type="button" data-role="ns-name" class="co-name">总账户资金年化 (XIRR)</button>' +
              '<div class="co-tip-pop" role="tooltip">' +
                '<span class="co-tip-pop__head">北极星指标 · 成立以来资金年化 (XIRR)</span>' +
                '<span class="co-tip-pop__body">按外部不定期入金/提现真实日期求解的资金加权年化收益率，衡量个人真实财富复利速度（建账未满 90 天自动降级为成立以来累计 TWR）；右侧同步对照当年走势与策略净值年化。</span>' +
              "</div>" +
            "</div>" +
            '<button type="button" data-role="open-tracks" class="co-tracks-btn" data-alert="none" aria-label="打开三大策略核心态势弹窗">' +
              '<span class="co-dots" aria-hidden="true">' +
                '<span class="co-dot" data-state="ok"></span>' +
                '<span data-role="dot-b" class="co-dot" data-state="ok"></span>' +
                '<span class="co-dot" data-state="ok"></span>' +
              "</span>" +
              '<span data-role="tracks-text">三大策略</span>' +
              '<span class="co-caret" aria-hidden="true">▸</span>' +
            "</button>" +
          "</div>" +
          '<div class="co-hero-row">' +
            '<span data-role="ns-val" class="co-val co-val--xl">+12.4%</span>' +
            '<div class="co-pills">' +
              '<span data-role="ns-mom" class="co-pill co-pill--trend co-pill--up" title="年初至今全盘（A+B+C）份额法单位净值累计收益（TWR YTD）"><span class="co-ic" aria-hidden="true">▲</span><span>今年(TWR) +16.8%</span></span>' +
              '<span data-role="ns-yoy" class="co-pill co-pill--trend co-pill--up" title="成立以来全盘份额法净值几何年化（TWR CAGR）；与左侧资金年化(XIRR)对照可检验加钱节奏"><span class="co-ic" aria-hidden="true">▲</span><span>净值年化 +11.8%</span></span>' +
            "</div>" +
          "</div>" +
          '<div class="co-aux-wrap">' +
            '<div class="co-tip-anchor">' +
              '<span data-role="aux-pos" class="co-pill co-pill--help" tabindex="0"><span class="co-ic" aria-hidden="true">●</span><span>仓位 68%</span></span>' +
              '<div class="co-tip-pop" role="tooltip">' +
                '<span class="co-tip-pop__head">辅助指标 · 投入水位</span>' +
                '<span class="co-tip-pop__body">当前有效风险敞口占总资金比例；目标舒适运行区间为 60%–75%。</span>' +
              "</div>" +
            "</div>" +
            '<div class="co-tip-anchor">' +
              '<span data-role="aux-dd" class="co-pill co-pill--help" tabindex="0"><span class="co-ic" aria-hidden="true">●</span><span>最大回撤 · 史 −11.4% / 年 −6.2% / 月 −3.2%</span></span>' +
              '<div class="co-tip-pop" role="tooltip">' +
                '<span class="co-tip-pop__head">辅助指标 · 最大回撤防线（史 / 年 / 月）</span>' +
                '<span class="co-tip-pop__body">分别统计历史极值、当年高点回落（红线 −8%）与当月高点回落（红线 −5%）；不涉及涨跌，常态保持纯灰阶，当年或当月任一逼近红线时变色预警。</span>' +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>" +
        '<div class="co-pane co-pane--lt">' +
          '<div class="co-top-row">' +
            '<div class="co-tip-anchor">' +
              '<button type="button" data-role="lt-name" class="co-name">年度预期被动收入</button>' +
              '<div class="co-tip-pop" role="tooltip">' +
                '<span class="co-tip-pop__head">长期主义指标 · 慢变量压舱石</span>' +
                '<span class="co-tip-pop__body">按当前持仓测算的年度预期股息与利息现金流，抗短期波动。外显优先看跨年同比（+14.2%）；月环比 +1.1% · 较年初增厚 +¥6,040。</span>' +
              "</div>" +
            "</div>" +
          "</div>" +
          '<div class="co-hero-row">' +
            '<span data-role="lt-val" class="co-val co-val--lg">¥48,600</span>' +
            '<span data-role="lt-yoy" class="co-pill co-pill--trend co-pill--up"><span class="co-ic" aria-hidden="true">▲</span><span>同比 +14.2%</span></span>' +
          "</div>" +
          '<div class="co-prog">' +
            '<div class="co-prog__meta">' +
              '<span data-role="lt-target">目标 ¥60,000</span>' +
              '<span class="co-prog__pct">81%</span>' +
            "</div>" +
            '<div class="co-track" role="progressbar" aria-label="年度预期被动收入目标进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="81">' +
              '<div class="co-fill" style="transform: scaleX(0.81);"></div>' +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>";

    /* 三大策略核心态势弹窗（背景虚化遮罩 + 4 列卡片行） */
    const modalMask = document.createElement("div");
    modalMask.className = "co-modal-backdrop";
    modalMask.hidden = true;
    modalMask.innerHTML =
      '<div class="co-modal" role="dialog" aria-modal="true" aria-label="三大策略核心态势">' +
        '<div class="co-modal__head">' +
          "<div>" +
            "<h2>三大策略核心态势</h2>" +
            '<p class="co-modal__sub">按各策略专属考核口径横览表现（A 看份额净值 · B 看净 R · C 看预期年息）、投入水位与风险回撤</p>' +
          "</div>" +
          '<button type="button" data-role="modal-close" class="btn">关闭</button>' +
        "</div>" +
        '<div class="co-modal__body">' +
          '<div class="co-track-row" data-alert="none">' +
            '<div class="co-track-kv">' +
              '<span class="co-track-title"><span class="co-dot" data-state="ok"></span><span>策略 A</span></span>' +
              '<span class="co-track-kv__label">周期轮动</span>' +
            "</div>" +
            '<div class="co-track-kv">' +
              '<span class="co-track-kv__label">净值年化(TWR) / 今年</span>' +
              '<span class="co-track-kv__val">+11.8% · 今年 +14.6%</span>' +
            "</div>" +
            '<div class="co-track-kv">' +
              '<span class="co-track-kv__label">仓位</span>' +
              '<span class="co-track-kv__val">72%</span>' +
            "</div>" +
            '<div class="co-track-kv">' +
              '<span class="co-track-kv__label">最大回撤（历史 / 年 / 月）</span>' +
              '<span class="co-track-kv__val">−12.1% / −7.8% / −2.4%</span>' +
            "</div>" +
          "</div>" +
          '<div data-role="row-b" class="co-track-row" data-alert="none">' +
            '<div class="co-track-kv">' +
              '<span class="co-track-title"><span data-role="rowb-dot" class="co-dot" data-state="ok"></span><span>策略 B</span></span>' +
              '<span class="co-track-kv__label">趋势突破</span>' +
            "</div>" +
            '<div class="co-track-kv">' +
              '<span class="co-track-kv__label">累计净 R / 今年</span>' +
              '<span data-role="rowb-perf" class="co-track-kv__val">+48.6R · 今年 +11.4R</span>' +
            "</div>" +
            '<div class="co-track-kv">' +
              '<span class="co-track-kv__label">仓位</span>' +
              '<span data-role="rowb-pos" class="co-track-kv__val">54%</span>' +
            "</div>" +
            '<div class="co-track-kv">' +
              '<span class="co-track-kv__label">最大回撤（历史 / 年 / 月）</span>' +
              '<span data-role="rowb-dd" class="co-track-kv__val">−10.2R / −5.4R / −2.1R</span>' +
            "</div>" +
          "</div>" +
          '<div class="co-track-row" data-alert="none">' +
            '<div class="co-track-kv">' +
              '<span class="co-track-title"><span class="co-dot" data-state="ok"></span><span>策略 C</span></span>' +
              '<span class="co-track-kv__label">永续红利</span>' +
            "</div>" +
            '<div class="co-track-kv">' +
              '<span class="co-track-kv__label">预期年息 / 净投入 YoC</span>' +
              '<span class="co-track-kv__val">¥48,600 · YoC 7.8%</span>' +
            "</div>" +
            '<div class="co-track-kv">' +
              '<span class="co-track-kv__label">投入水位</span>' +
              '<span class="co-track-kv__val">82%</span>' +
            "</div>" +
            '<div class="co-track-kv">' +
              '<span class="co-track-kv__label">除名损益 / 本金回撤（史 / 年）</span>' +
              '<span class="co-track-kv__val">−¥0.65万 · −5.8% / −2.3%</span>' +
            "</div>" +
          "</div>" +
        "</div>" +
        '<div data-role="jump-toast" class="co-modal__toast" hidden>' +
          "已模拟跳转至统一「策略评估」（内含全盘总览 / 策略 A / 策略 B / 策略 C 分页签，并保留一键返回工作台入口）。" +
        "</div>" +
        '<div class="co-modal__foot">' +
          '<span class="co-modal__foot-note">深度收益曲线、R 倍数分布与 4 层归因诊断统一收敛至策略评估</span>' +
          '<button type="button" data-role="jump-btn" class="btn btn--primary">进入策略评估 ↗</button>' +
        "</div>" +
      "</div>";
    const modalHost = opts.modalHost || document.body;
    if (modalHost !== document.body) modalMask.setAttribute("data-scoped", "true");
    modalHost.appendChild(modalMask);

    const q = (r) => container.querySelector('[data-role="' + r + '"]');
    const mq = (r) => modalMask.querySelector('[data-role="' + r + '"]');

    function render() {
      const w = currentMode === "warn";
      const isAbs = currentViewMode === "abstract";

      q("ns-name").textContent = isAbs ? "唯一北极星指标（综合结果型）" : "总账户资金年化 (XIRR)";
      q("ns-val").textContent = isAbs ? (w ? "结果值 ↓" : "结果主值") : (w ? "+11.2%" : "+12.4%");
      setTrendPill(q("ns-mom"), isAbs ? "当年走势" : "今年(TWR)", isAbs ? (w ? "回落" : "正向") : (w ? "+12.1%" : "+16.8%"), w ? "down" : "up");
      setTrendPill(q("ns-yoy"), isAbs ? "策略年化" : "净值年化", isAbs ? "正向" : (w ? "+10.9%" : "+11.8%"), "up");

      setAuxPill(
        q("aux-pos"),
        "●",
        false,
        isAbs ? "辅助胶囊 · 投入水位（中性）" : (w ? "仓位 73%" : "仓位 68%"),
        false
      );
      setAuxPill(
        q("aux-dd"),
        w ? "!" : "●",
        w,
        isAbs
          ? (w ? "防线复合胶囊 · 近红线预警" : "防线复合胶囊 · 史/年/月（纯灰阶）")
          : (w ? "最大回撤 · 史 −11.4% / 年 −7.4% / 月 −4.8%" : "最大回撤 · 史 −11.4% / 年 −6.2% / 月 −3.2%"),
        w
      );

      q("lt-name").textContent = isAbs ? "长期主义慢变量（必填底盘）" : "年度预期被动收入";
      q("lt-val").textContent = isAbs ? "复利积累值" : "¥48,600";
      setTrendPill(q("lt-yoy"), "同比", isAbs ? "跨年正向" : "+14.2%", "up");
      q("lt-target").textContent = isAbs ? "唯一目标值（全卡仅此有进度条）" : "目标 ¥60,000";

      q("open-tracks").setAttribute("data-alert", w ? "warn" : "none");
      q("dot-b").setAttribute("data-state", w ? "warn" : "ok");
      q("tracks-text").textContent = isAbs
        ? (w ? "N 条业务线 · 1 触线" : "N 条业务线弹窗")
        : (w ? "三大策略 · 1 预警" : "三大策略");

      mq("row-b").setAttribute("data-alert", w ? "warn" : "none");
      mq("rowb-dot").setAttribute("data-state", w ? "warn" : "ok");
      mq("rowb-perf").textContent = w ? "+42.4R · 今年 +6.2R" : "+48.6R · 今年 +11.4R";
      mq("rowb-perf").className = w ? "co-track-kv__val co-track-kv__val--warn" : "co-track-kv__val";
      mq("rowb-pos").textContent = w ? "64%" : "54%";
      mq("rowb-dd").textContent = w ? "−10.2R / −8.8R / −5.8R（近线）" : "−10.2R / −5.4R / −2.1R";
      mq("rowb-dd").className = w ? "co-track-kv__val co-track-kv__val--warn" : "co-track-kv__val";
    }

    function openModal() {
      mq("jump-toast").hidden = true;
      modalMask.hidden = false;
    }

    function closeModal() {
      modalMask.hidden = true;
    }

    q("open-tracks").addEventListener("click", openModal);
    mq("modal-close").addEventListener("click", closeModal);
    modalMask.addEventListener("click", (e) => {
      if (e.target === modalMask) closeModal();
    });
    mq("jump-btn").addEventListener("click", () => {
      if (typeof opts.onJumpMetrics === "function") {
        closeModal();
        opts.onJumpMetrics();
      } else {
        mq("jump-toast").hidden = false;
      }
    });

    const onKeyDown = (e) => {
      if (e.key === "Escape" && !modalMask.hidden) closeModal();
    };
    document.addEventListener("keydown", onKeyDown);

    render();

    return {
      setMode(mode) {
        currentMode = mode;
        render();
      },
      setViewMode(mode) {
        currentViewMode = mode;
        render();
      },
      openModal,
      destroy() {
        document.removeEventListener("keydown", onKeyDown);
        modalMask.remove();
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.coreOverview = { mount };
})();

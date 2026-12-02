/* 01 视角与口径栏（Scope Bar）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.analyticsScopeBar.mount(container, options)
 * 规范：统一页面级下划线页签（无绿点，仅异常态亮克制琥珀点）+ 自然周期分段器（本月/本年/近1年/全部）+ 自定义区间浮层。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const SCOPES_BASE = [
    {
      id: "all",
      labelEx: "总览",
      labelAbs: "全局总览",
      thesisAbs: "定位层（主逻辑骨架 × 三类判断标准）→ 分析层（向下拆 / 横向切 / 纵向拉 / 对照比）",
      defaultHealth: "ok"
    },
    {
      id: "strategy-a",
      labelEx: "策略 A · 核心趋势",
      labelAbs: "业务线 A",
      thesisAbs: "定性驱动主逻辑 + 对象切片（横向切）",
      defaultHealth: "ok"
    },
    {
      id: "strategy-b",
      labelEx: "策略 B · 波段轮动",
      labelAbs: "业务线 B",
      thesisAbs: "有序链路主逻辑 + 纵向走势与事件回放 / 机制对照比",
      defaultHealth: "ok",
      warnHealth: "warn"
    },
    {
      id: "strategy-c",
      labelEx: "策略 C · 红利压舱",
      labelAbs: "业务线 C",
      thesisAbs: "严格数学恒等主逻辑 + 对象二维张力象限",
      defaultHealth: "ok"
    },
    {
      id: "strategy-d",
      labelEx: "策略 D · 实验舱",
      labelAbs: "业务线 D（新建）",
      thesisAbs: "冷启动空态：先保留逻辑骨架与标准，再等数据注入",
      defaultHealth: "empty",
      emptyOnly: true
    }
  ];

  /* 自然周期优先：本月(MTD) / 本年(YTD) / 近 1 年 / 全部 */
  const RANGES = [
    { id: "mtd", labelEx: "本月", labelAbs: "本月" },
    { id: "ytd", labelEx: "本年", labelAbs: "本年" },
    { id: "1y", labelEx: "近 1 年", labelAbs: "近 1 年" },
    { id: "all", labelEx: "全部", labelAbs: "全周期" }
  ];

  const CUSTOM_PRESETS = [
    { label: "上月", start: "2026-11-01", end: "2026-11-30" },
    { label: "上季度", start: "2026-07-01", end: "2026-09-30" },
    { label: "2025 全年", start: "2025-01-01", end: "2025-12-31" }
  ];

  function fmtShortRange(s, e) {
    if (!s || !e) return "自定义";
    const fmt = (d) => d.slice(2, 7).replace("-", "/");
    return fmt(s) + "–" + fmt(e);
  }

  function mount(container, options) {
    const opts = options || {};
    let currentScope = opts.scope || "all";
    let currentRange = opts.range === "1m" ? "mtd" : (opts.range || "ytd");
    let customStart = opts.customStart || "2026-03-01";
    let customEnd = opts.customEnd || "2026-09-30";
    let popOpen = false;
    let currentMode = opts.mode || "normal"; // normal | warn | stale | empty
    let currentViewMode = opts.viewMode || "example"; // example | abstract
    let retrying = false;
    let retryTimer = null;

    container.innerHTML =
      '<div class="an-sb" role="region" aria-label="01 视角与口径栏">' +
        '<div class="an-sb-bar">' +
          '<div class="an-sb-main">' +
            '<div class="an-sb-tabs" role="tablist" aria-label="业务线视角切换" data-role="tabs"></div>' +
            '<div class="an-sb-controls">' +
              '<div class="an-sb-seg" role="group" aria-label="时间周期选择" data-role="ranges"></div>' +
              '<div class="an-sb-custom-wrap">' +
                '<button type="button" class="an-sb-custom-btn" data-role="custom-btn" aria-pressed="false" aria-expanded="false">' +
                  '<span data-role="custom-label">自定义</span><span aria-hidden="true">▾</span>' +
                "</button>" +
                '<div class="an-sb-popover" data-role="popover" hidden>' +
                  '<div class="an-sb-pop-quick" data-role="pop-quick"></div>' +
                  '<div class="an-sb-pop-inputs">' +
                    '<input type="date" class="an-sb-date" data-role="date-start" aria-label="开始日期" />' +
                    "<span>至</span>" +
                    '<input type="date" class="an-sb-date" data-role="date-end" aria-label="结束日期" />' +
                  "</div>" +
                  '<div class="an-sb-pop-foot">' +
                    '<button type="button" class="an-sb-pop-btn" data-role="pop-cancel">取消</button>' +
                    '<button type="button" class="an-sb-pop-btn an-sb-pop-btn--primary" data-role="pop-apply">应用</button>' +
                  "</div>" +
                "</div>" +
              "</div>" +
            "</div>" +
          "</div>" +
          '<div class="an-sb-thesis" data-role="thesis-row" hidden></div>' +
        "</div>" +
        '<div class="an-sb-stale" data-role="stale-bar" role="status" hidden>' +
          '<div class="an-sb-stale__main">' +
            '<span class="an-sb-stale__ic" aria-hidden="true">!</span>' +
            '<span class="an-sb-stale__text" data-role="stale-text"></span>' +
          "</div>" +
          '<div class="an-sb-stale__ops">' +
            '<button type="button" class="an-sb-retry" data-role="retry-btn">立即重试同步</button>' +
          "</div>" +
        "</div>" +
      "</div>";

    const q = (r) => container.querySelector('[data-role="' + r + '"]');
    const tabsEl = q("tabs");
    const rangesEl = q("ranges");
    const customBtn = q("custom-btn");
    const customLabel = q("custom-label");
    const popover = q("popover");
    const popQuick = q("pop-quick");
    const dateStart = q("date-start");
    const dateEnd = q("date-end");
    const popCancel = q("pop-cancel");
    const popApply = q("pop-apply");
    const thesisRow = q("thesis-row");
    const staleBar = q("stale-bar");
    const staleText = q("stale-text");
    const retryBtn = q("retry-btn");

    function getVisibleScopes() {
      return SCOPES_BASE.filter((s) => !s.emptyOnly || currentMode === "empty");
    }

    function getScopeObj(id) {
      const list = getVisibleScopes();
      return list.find((s) => s.id === id) || list[0];
    }

    function resolveHealth(s) {
      if (s.defaultHealth === "empty") return "empty";
      if ((currentMode === "warn" || currentMode === "stale") && s.warnHealth) {
        return s.warnHealth;
      }
      return s.defaultHealth;
    }

    function getRangeLabel(isAbs) {
      if (currentRange === "custom") return fmtShortRange(customStart, customEnd);
      const r = RANGES.find((x) => x.id === currentRange) || RANGES[1];
      return isAbs ? r.labelAbs : r.labelEx;
    }

    function getSummary() {
      const isAbs = currentViewMode === "abstract";
      const s = getScopeObj(currentScope);
      const health = resolveHealth(s);
      return {
        scope: s.id,
        scopeLabel: isAbs ? s.labelAbs : s.labelEx,
        range: currentRange,
        rangeLabel: getRangeLabel(isAbs),
        customStart: currentRange === "custom" ? customStart : null,
        customEnd: currentRange === "custom" ? customEnd : null,
        mode: currentMode,
        isStale: currentMode === "stale",
        isEmpty: currentMode === "empty" && health === "empty",
        activeTabHealth: health
      };
    }

    function emitState(trigger, val) {
      const summary = getSummary();
      if (trigger === "scope" && typeof opts.onScopeChange === "function") {
        opts.onScopeChange(val, summary);
      } else if (trigger === "range" && typeof opts.onRangeChange === "function") {
        opts.onRangeChange(val, summary);
      } else if (trigger === "retry" && typeof opts.onRetrySync === "function") {
        opts.onRetrySync(summary);
      }
      if (typeof opts.onStateChange === "function") {
        opts.onStateChange(summary);
      }
    }

    function render() {
      const isAbs = currentViewMode === "abstract";
      const scopes = getVisibleScopes();
      if (!scopes.some((s) => s.id === currentScope)) {
        currentScope = scopes[0].id;
      }

      /* 1. 左侧全站统一页面级页签（彻底去掉正常态绿点，仅预警态亮 5px 琥珀点） */
      tabsEl.innerHTML = scopes
        .map((s) => {
          const selected = s.id === currentScope;
          const health = resolveHealth(s);
          const label = isAbs ? s.labelAbs : s.labelEx;
          const warnDot = health === "warn"
            ? '<span class="an-sb-warn-dot" title="存在偏离或预警项" aria-label="预警"></span>'
            : "";
          const emptyTag = health === "empty"
            ? '<span class="an-sb-tab-tag">' + (isAbs ? "无数据" : "待初始化") + "</span>"
            : "";
          return (
            '<button type="button" class="an-sb-tab" role="tab" ' +
            'data-scope="' + s.id + '" ' +
            'aria-selected="' + (selected ? "true" : "false") + '" ' +
            'tabindex="' + (selected ? "0" : "-1") + '">' +
            "<span>" + label + "</span>" +
            warnDot +
            emptyTag +
            "</button>"
          );
        })
        .join("");

      /* 2. 右侧自然周期分段器 + 自定义日期按钮 */
      rangesEl.innerHTML = RANGES.map((r) => {
        const pressed = r.id === currentRange;
        return (
          '<button type="button" class="an-sb-seg-btn" ' +
          'data-range="' + r.id + '" ' +
          'aria-pressed="' + (pressed ? "true" : "false") + '">' +
          (isAbs ? r.labelAbs : r.labelEx) +
          "</button>"
        );
      }).join("");

      const isCustom = currentRange === "custom";
      customBtn.setAttribute("aria-pressed", isCustom ? "true" : "false");
      customBtn.setAttribute("aria-expanded", popOpen ? "true" : "false");
      customLabel.textContent = isCustom ? fmtShortRange(customStart, customEnd) : "自定义";
      popover.hidden = !popOpen;

      if (popOpen) {
        popQuick.innerHTML = CUSTOM_PRESETS.map(
          (p, i) => '<button type="button" class="an-sb-pop-chip" data-cpreset="' + i + '">' + p.label + "</button>"
        ).join("");
        dateStart.value = customStart;
        dateEnd.value = customEnd;
      }

      /* 3. 仅普适设计逻辑模式下显示一行结构注记；业务示例模式彻底干净 */
      const activeScope = getScopeObj(currentScope);
      if (isAbs) {
        thesisRow.hidden = false;
        thesisRow.textContent = "结构标注：" + activeScope.thesisAbs;
      } else {
        thesisRow.hidden = true;
      }

      /* 4. 横切数据过期警示条 */
      const isStale = currentMode === "stale";
      staleBar.hidden = !isStale;
      if (isStale) {
        staleText.innerHTML = isAbs
          ? "<strong>数据过期横切态：</strong>保留上次有效截止时间与历史图表，并给出就地重试入口。"
          : "<strong>数据同步延迟：</strong>当前截至 <strong>2026-11-26 收盘</strong>（落后 3 个交易日），请勿按今日结论拍板。";
        retryBtn.disabled = retrying;
        retryBtn.textContent = retrying ? "同步中…" : (isAbs ? "模拟刷新恢复" : "立即重试同步");
      }
    }

    /* 事件绑定 */
    tabsEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".an-sb-tab");
      if (!btn) return;
      const next = btn.getAttribute("data-scope");
      if (!next || next === currentScope) return;
      currentScope = next;
      render();
      emitState("scope", currentScope);
    });

    tabsEl.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const scopes = getVisibleScopes();
      const idx = scopes.findIndex((s) => s.id === currentScope);
      if (idx < 0) return;
      e.preventDefault();
      const nextIdx = e.key === "ArrowRight" ? (idx + 1) % scopes.length : (idx - 1 + scopes.length) % scopes.length;
      currentScope = scopes[nextIdx].id;
      render();
      const activeEl = tabsEl.querySelector('[data-scope="' + currentScope + '"]');
      if (activeEl) activeEl.focus();
      emitState("scope", currentScope);
    });

    rangesEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".an-sb-seg-btn");
      if (!btn) return;
      const next = btn.getAttribute("data-range");
      if (!next || next === currentRange) return;
      currentRange = next;
      popOpen = false;
      render();
      emitState("range", currentRange);
    });

    customBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      popOpen = !popOpen;
      render();
    });

    popQuick.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-cpreset]");
      if (!chip) return;
      const p = CUSTOM_PRESETS[Number(chip.getAttribute("data-cpreset"))];
      if (!p) return;
      customStart = p.start;
      customEnd = p.end;
      currentRange = "custom";
      popOpen = false;
      render();
      emitState("range", "custom");
    });

    popCancel.addEventListener("click", () => {
      popOpen = false;
      render();
    });

    popApply.addEventListener("click", () => {
      if (dateStart.value && dateEnd.value) {
        customStart = dateStart.value <= dateEnd.value ? dateStart.value : dateEnd.value;
        customEnd = dateStart.value <= dateEnd.value ? dateEnd.value : dateStart.value;
      }
      currentRange = "custom";
      popOpen = false;
      render();
      emitState("range", "custom");
    });

    function onDocClick(e) {
      if (popOpen && !container.contains(e.target)) {
        popOpen = false;
        render();
      }
    }
    document.addEventListener("click", onDocClick);

    retryBtn.addEventListener("click", () => {
      if (retrying) return;
      retrying = true;
      render();
      retryTimer = setTimeout(() => {
        retrying = false;
        currentMode = "normal";
        render();
        emitState("retry", true);
      }, 650);
    });

    render();

    return {
      setViewMode(mode) {
        currentViewMode = mode;
        render();
        emitState("view", mode);
      },
      setMode(mode) {
        currentMode = mode;
        if (mode === "empty") {
          currentScope = "strategy-d";
        } else if (currentScope === "strategy-d") {
          currentScope = mode === "warn" ? "strategy-b" : "all";
        }
        render();
        emitState("mode", mode);
      },
      setScope(scopeId) {
        currentScope = scopeId;
        render();
        emitState("scope", currentScope);
      },
      setRange(rangeId) {
        currentRange = rangeId === "1m" ? "mtd" : rangeId;
        popOpen = false;
        render();
        emitState("range", currentRange);
      },
      getSummary,
      destroy() {
        document.removeEventListener("click", onDocClick);
        if (retryTimer) clearTimeout(retryTimer);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.analyticsScopeBar = { mount };
})();

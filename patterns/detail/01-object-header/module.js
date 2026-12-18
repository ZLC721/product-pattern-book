/* 01 对象身份与单行状态顶栏（Object Header & Switcher）· 单一事实源组件
 * 暴露：window.PPBModules.detailObjectHeader.mount(container, options)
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

  function mount(container, options) {
    const opts = options || {};
    const ENG = window.PPBModules.detailTrendEngine;

    let data = opts.data || null;
    let summaries = opts.summaries || [];
    let backContext = opts.backContext || null;
    let compact = Boolean(opts.compact);
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal"; // normal | stale | empty
    let holdingCount = Number(opts.holdingCount) || 0;

    let pickerOpen = false;
    let popFilter = "all"; // all | up | down | near
    let popQuery = "";

    function fmtPrice(v, dec) {
      return ENG ? ENG.fmtPrice(v, dec) : String(v);
    }

    function fmtPct(v, d) {
      return ENG ? ENG.fmtPct(v, d) : String(v);
    }

    function onDocClick(e) {
      if (!pickerOpen) return;
      const wrap = container.querySelector('[data-role="picker-wrap"]');
      if (wrap && !wrap.contains(e.target)) {
        pickerOpen = false;
        renderPopoverState();
      }
    }

    function onDocKeydown(e) {
      if (e.key === "Escape" && pickerOpen) {
        pickerOpen = false;
        renderPopoverState();
        return;
      }
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!container.offsetParent) return;
      if (e.key === "[") {
        e.preventDefault();
        if (opts.onStep) opts.onStep(-1);
      } else if (e.key === "]") {
        e.preventDefault();
        if (opts.onStep) opts.onStep(1);
      }
    }

    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onDocKeydown);

    function renderPopoverList() {
      const body = container.querySelector('[data-role="pop-body"]');
      if (!body) return;
      const isAbs = viewMode === "abstract";
      const q = popQuery.trim().toLowerCase();

      const filtered = summaries.filter((it) => {
        if (popFilter === "up" && !it.inUpSwing) return false;
        if (popFilter === "down" && it.inUpSwing) return false;
        if (popFilter === "near" && !it.isNearReversal) return false;
        if (q) {
          const hay = (it.nameEx + " " + it.nameAbs + " " + it.code + " " + it.trackEx + " " + it.trackAbs).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      if (!filtered.length) {
        body.innerHTML = '<div class="dt-hd-pop-empty">未匹配到符合条件的对象，请清空搜索或切换筛选</div>';
        return;
      }

      const trackOrder = (ENG && ENG.TRACKS) || [];
      const groupsMap = {};
      filtered.forEach((it) => {
        if (!groupsMap[it.trackId]) groupsMap[it.trackId] = [];
        groupsMap[it.trackId].push(it);
      });

      const activeId = data && data.etf ? data.etf.id : "";
      const html = trackOrder
        .filter((tr) => groupsMap[tr.id] && groupsMap[tr.id].length)
        .map((tr) => {
          const items = groupsMap[tr.id];
          const itemsHtml = items
            .map((it) => {
              const name = isAbs ? it.nameAbs : it.nameEx;
              const isUp = it.inUpSwing;
              const stLabel = isAbs ? (isUp ? "阶段α" : "阶段β") : (isUp ? "上行" : "下行");
              const srcTag = isAbs ? (it.source === "nav" ? "B" : "A") : (it.source === "nav" ? "净" : "指");
              return (
                '<button type="button" class="dt-hd-opt" data-pick-id="' + escapeHtml(it.id) + '" aria-selected="' + (it.id === activeId ? "true" : "false") + '">' +
                  '<span class="dt-hd-opt-left">' +
                    '<span class="dt-hd-opt-name">' + escapeHtml(name) + "</span>" +
                    '<span class="dt-hd-opt-code">' + escapeHtml(it.code) + "</span>" +
                    '<span class="dt-hd-opt-src" title="该标的固定基准口径">' + srcTag + "</span>" +
                  "</span>" +
                  '<span class="dt-hd-opt-right">' +
                    '<span class="dt-hd-opt-st ' + (isUp ? "dt-hd-opt-st--up" : "") + '">' + stLabel + "</span>" +
                    '<span class="dt-hd-opt-pct ' + (it.isNearReversal ? "dt-hd-opt-pct--warn" : "") + '">' + fmtPct(it.pctFromExt, 1) + "</span>" +
                  "</span>" +
                "</button>"
              );
            })
            .join("");
          return (
            '<div class="dt-hd-group">' +
              '<div class="dt-hd-group-title">' + escapeHtml(isAbs ? tr.nameAbs : tr.nameEx) + " (" + items.length + ")</div>" +
              itemsHtml +
            "</div>"
          );
        })
        .join("");

      body.innerHTML = html;
      body.querySelectorAll("[data-pick-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-pick-id");
          pickerOpen = false;
          renderPopoverState();
          if (opts.onSelectEtf) opts.onSelectEtf(id);
        });
      });
    }

    function renderPopoverState() {
      const pop = container.querySelector('[data-role="popover"]');
      const btn = container.querySelector('[data-role="picker-btn"]');
      if (pop) pop.hidden = !pickerOpen;
      if (btn) btn.setAttribute("aria-expanded", pickerOpen ? "true" : "false");
      if (pickerOpen) {
        renderPopoverList();
        const inp = container.querySelector('[data-role="pop-search"]');
        if (inp) {
          inp.value = popQuery;
          setTimeout(() => inp.focus(), 10);
        }
      }
    }

    function render() {
      if (!data) {
        container.innerHTML = "";
        return;
      }
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";
      const cur = data.current;
      const isUp = cur.inUpSwing;
      const total = summaries.length || 25;
      const curPos = Math.max(1, summaries.findIndex((s) => s.id === data.etf.id) + 1);

      const upCount = summaries.filter((s) => s.inUpSwing).length;
      const downCount = summaries.filter((s) => !s.inUpSwing).length;
      const nearCount = summaries.filter((s) => s.isNearReversal).length;

      const backDone = Boolean(backContext && backContext.done);
      const hasGuideBar = Boolean(backContext && backContext.guideText);
      const backBtnHtml = backContext
        ? '<button type="button" class="dt-hd-back' + (backDone ? " dt-hd-back--done" : "") + '" data-role="back-btn">' +
            escapeHtml(isAbs ? (backContext.labelAbstract || "← 返回来源页") : (backContext.labelExample || "← 返回上一页")) +
          "</button>"
        : "";
      const contextBarHtml = hasGuideBar
        ? '<div class="dt-hd-context-bar">' +
            '<div class="dt-hd-context-left">' +
              backBtnHtml +
              '<span class="dt-hd-guide" title="' + escapeHtml(backContext.guideText) + '（悬停可暂停滚动）">' +
                '<span class="dt-hd-guide__tag">指引</span>' +
                '<span class="dt-hd-guide__view"><span class="dt-hd-guide__rail"><span>' + escapeHtml(backContext.guideText) + '</span><span aria-hidden="true">' + escapeHtml(backContext.guideText) + "</span></span></span>" +
              "</span>" +
            "</div>" +
          "</div>"
        : "";
      const backHtml = backContext && !hasGuideBar
        ? backBtnHtml + '<span class="dt-hd-sep" aria-hidden="true"></span>'
        : "";

      const nameText = isAbs ? data.etf.nameAbs : data.etf.nameEx;
      const trackText = isAbs ? data.track.nameAbs : data.track.nameEx;
      const thresholdText = Math.round(data.thresholdPct * 100) + "%";

      const stateTitle = isEmpty
        ? "—"
        : isAbs
          ? (isUp ? "↗ 阶段 α（上行段）" : "↘ 阶段 β（下行段）")
          : (isUp ? "↗ 上行阶段" : "↘ 下行阶段");

      const stateSub = isEmpty
        ? "导入行情后自动划分波段阶段"
        : (cur.waveNo + (isAbs ? " · 当前演化波段" : (" · 已运行 " + data.stats.ongoingDays + " 交易日")));

      const extLabel = isUp
        ? (isAbs ? "本段运行高点" : "本波段阶段高点")
        : (isAbs ? "本段运行低点" : "本波段阶段低点");
      const extVal = isEmpty ? "—" : fmtPrice(cur.extPrice, data.decimals);
      const extSub = isEmpty ? "—" : ("极值日 " + cur.extDate + " · " + (data.source === "nav" ? (isAbs ? "副口径 B" : "ETF复权") : (isAbs ? "主口径 A" : data.etf.indexName)));

      const progVal = isEmpty ? "—" : ("较极值 " + fmtPct(cur.pctFromExt, 1));
      const nextStateTxt = isAbs ? (isUp ? "切阶段 β" : "切阶段 α") : (isUp ? "转下行" : "转上行");
      const progTarget = isEmpty
        ? "演示波段阈值 ±" + thresholdText
        : ("距 " + (isUp ? "−" : "+") + thresholdText + " 差 " + (cur.remainToTriggerPct * 100).toFixed(1) + "% " + nextStateTxt);

      const latestVal = isEmpty ? "—" : fmtPrice(cur.price, data.decimals);
      const latestSub = isEmpty
        ? "等待行情同步"
        : ("参考价 · 截至 " + cur.date.slice(5));

      const staleHtml = isStale
        ? '<div class="dt-hd-stale">' +
            "<span>⚠ 行情数据同步延迟 · 当前展示截至 <strong>" + data.dataAsOf + "</strong> 收盘结果（非今日最新）</span>" +
            '<button type="button" class="dt-hd-stale-btn" data-role="retry-sync">重试同步</button>' +
          "</div>"
        : "";

      if (compact) {
        const stageHtml = isEmpty
          ? '<span class="dt-hd-c-val">—</span>'
          : '<span class="dt-hd-c-val ' + (isUp ? "dt-hd-c-val--up" : "") + '">' + (isAbs ? (isUp ? "↗ α" : "↘ β") : (isUp ? "↗ 上行" : "↘ 下行")) + "</span>";
        const moveText = isEmpty ? "—" : fmtPct(cur.pctFromLow, 1);
        const waveText = isEmpty ? "—" : cur.waveNo;

        const shortCode = String(data.etf.code || "").replace(/\.(SH|SZ)$/i, "");
        const fixedSrcLabel = data.source === "nav"
          ? (isAbs ? "口径：副口径" : "ETF复权")
          : (isAbs ? "口径：主口径" : "跟踪指数");
        const fixedSrcTitle = data.source === "nav"
          ? "该标的固定采用 ETF 后复权净值划分波段（单一标准，在系统设置中维护）"
          : ("该标的固定采用跟踪指数划分波段：" + (data.etf.indexName || "") + "（单一标准，在系统设置中维护）");
        const holdBadgeHtml = !isEmpty && holdingCount > 0
          ? '<span class="dt-hd-c-hold" title="当前策略 A 持仓中有该标的 ' + holdingCount + ' 个独立批次">在持 ' + holdingCount + " 批</span>"
          : "";
        container.innerHTML =
          '<div class="dt-hd dt-hd--compact">' +
            contextBarHtml +
            '<div class="dt-hd-c-row">' +
              '<div class="dt-hd-c-id">' +
                backHtml +
                '<span class="dt-hd-c-name">' + escapeHtml(nameText) + "</span>" +
                '<span class="dt-hd-c-code">' + escapeHtml(shortCode) + "</span>" +
                holdBadgeHtml +
              "</div>" +
              '<div class="dt-hd-c-metrics" data-stale="' + (isStale ? "true" : "false") + '">' +
                '<span class="dt-hd-c-kv">' + stageHtml + "</span>" +
                '<span class="dt-hd-c-div"></span>' +
                '<span class="dt-hd-c-kv"><span class="dt-hd-c-k">较阶段低点</span><span class="dt-hd-c-val ' + (!isEmpty && isUp ? "dt-hd-c-val--up" : "") + '">' + moveText + "</span></span>" +
                '<span class="dt-hd-c-div"></span>' +
                '<span class="dt-hd-c-kv"><span class="dt-hd-c-k">波段</span><span class="dt-hd-c-val">' + waveText + "</span></span>" +
                '<span class="dt-hd-c-div"></span>' +
                '<span class="dt-hd-c-kv"><span class="dt-hd-c-k">最新</span><span class="dt-hd-c-val">' + escapeHtml(latestVal) + "</span></span>" +
              "</div>" +
              '<div class="dt-hd-c-right">' +
                '<span class="dt-hd-c-src" title="' + escapeHtml(fixedSrcTitle) + '">' + escapeHtml(fixedSrcLabel) + "</span>" +
              "</div>" +
            "</div>" +
            staleHtml +
          "</div>";

        const backBtnC = container.querySelector('[data-role="back-btn"]');
        if (backBtnC) backBtnC.addEventListener("click", () => { if (opts.onBack) opts.onBack(); });
        const ruleBtnC = container.querySelector('[data-role="jump-settings"]');
        if (ruleBtnC) ruleBtnC.addEventListener("click", () => { if (opts.onJumpSettings) opts.onJumpSettings(); });
        const retryBtnC = container.querySelector('[data-role="retry-sync"]');
        if (retryBtnC) retryBtnC.addEventListener("click", () => { if (opts.onRetrySync) opts.onRetrySync(); });
        return;
      }

      container.innerHTML =
        '<div class="dt-hd">' +
          contextBarHtml +
          '<div class="dt-hd-top">' +
            '<div class="dt-hd-left">' +
              backHtml +
              '<div class="dt-hd-picker-wrap" data-role="picker-wrap">' +
                '<button type="button" class="dt-hd-picker-btn" data-role="picker-btn" aria-haspopup="listbox" aria-expanded="' + (pickerOpen ? "true" : "false") + '">' +
                  (cur.isNearReversal && !isEmpty ? '<span class="dt-hd-picker-dot" title="临近波段切换"></span>' : "") +
                  '<span class="dt-hd-picker-name">' + escapeHtml(nameText) + "</span>" +
                  '<span class="dt-hd-picker-code">' + escapeHtml(data.etf.code) + "</span>" +
                  '<span class="dt-hd-picker-track">· ' + escapeHtml(trackText) + "</span>" +
                  '<span class="dt-hd-picker-idx">' + curPos + "/" + total + "</span>" +
                  '<span class="dt-hd-picker-caret" aria-hidden="true">▾</span>' +
                "</button>" +
                '<div class="dt-hd-popover" data-role="popover" ' + (pickerOpen ? "" : "hidden") + ">" +
                  '<div class="dt-hd-pop-head">' +
                    '<div class="dt-hd-pop-search-row">' +
                      '<input type="text" class="dt-hd-pop-search" data-role="pop-search" placeholder="' + (isAbs ? "搜索对象名、编号或分组…" : "搜索 25 只 ETF 名称、代码或分组…") + '" />' +
                    "</div>" +
                    '<div class="dt-hd-pop-filters" role="group" aria-label="状态快筛">' +
                      '<button type="button" class="dt-hd-pop-pill" data-pop-filter="all" aria-pressed="' + (popFilter === "all") + '">全部 (' + total + ")</button>" +
                      '<button type="button" class="dt-hd-pop-pill" data-pop-filter="up" aria-pressed="' + (popFilter === "up") + '">' + (isAbs ? "阶段 α" : "上行段") + " (" + upCount + ")</button>" +
                      '<button type="button" class="dt-hd-pop-pill" data-pop-filter="down" aria-pressed="' + (popFilter === "down") + '">' + (isAbs ? "阶段 β" : "下行段") + " (" + downCount + ")</button>" +
                      '<button type="button" class="dt-hd-pop-pill" data-pop-filter="near" aria-pressed="' + (popFilter === "near") + '">● 临近切换 (' + nearCount + ")</button>" +
                    "</div>" +
                  "</div>" +
                  '<div class="dt-hd-pop-body" data-role="pop-body"></div>' +
                  '<div class="dt-hd-pop-foot">' +
                    "<span>" + (isAbs ? "右端标签 [A/B] 标识对象固定口径" : "标的旁 [指/净] 表示该基金固定基准口径") + "</span>" +
                    "<span>快捷键 [ / ] 连续翻阅</span>" +
                  "</div>" +
                "</div>" +
              "</div>" +
              '<div class="dt-hd-steps" role="group" aria-label="连续切换对象">' +
                '<button type="button" class="dt-hd-step" data-role="step-prev" title="上一只 ([)">‹</button>' +
                '<button type="button" class="dt-hd-step" data-role="step-next" title="下一只 (])">›</button>' +
              "</div>" +
            "</div>" +

            '<div class="dt-hd-right">' +
              '<span class="dt-hd-c-src" title="每个标的固定单一计算口径，防止出现两套顶底标准">' +
                (isAbs
                  ? (data.source === "nav" ? "固定口径 · 副口径 B" : "固定口径 · 主口径 A")
                  : (data.source === "nav" ? "固定口径 · ETF复权" : "固定口径 · 跟踪指数")) +
              "</span>" +
              '<button type="button" class="dt-hd-rule-link" data-role="jump-settings" title="全局参数统一在系统设置中维护">' +
                "<span>" + (isAbs ? "全局阈值" : "演示阈值") + " <strong>±" + thresholdText + "</strong> · " + (isAbs ? "改配置 ↗" : "改参数 ↗") + "</span>" +
              "</button>" +
            "</div>" +
          "</div>" +

          staleHtml +

          '<div class="dt-hd-snap" data-stale="' + (isStale ? "true" : "false") + '">' +
            '<div class="dt-hd-cell">' +
              '<div class="dt-hd-label"><span>' + (isAbs ? "当前演化阶段" : "当前趋势阶段") + "</span></div>" +
              '<div class="dt-hd-val-row"><span class="dt-hd-val ' + (!isEmpty && isUp ? "dt-hd-val--up" : "") + '">' + escapeHtml(stateTitle) + "</span></div>" +
              '<div class="dt-hd-sub dt-hd-sub--muted">' + escapeHtml(stateSub) + "</div>" +
            "</div>" +

            '<div class="dt-hd-cell">' +
              '<div class="dt-hd-label"><span>' + escapeHtml(extLabel) + "</span></div>" +
              '<div class="dt-hd-val-row"><span class="dt-hd-val">' + escapeHtml(extVal) + "</span></div>" +
              '<div class="dt-hd-sub dt-hd-sub--muted">' + escapeHtml(extSub) + "</div>" +
            "</div>" +

            '<div class="dt-hd-cell">' +
              '<div class="dt-hd-label"><span>' + (isAbs ? "距状态切换进度" : "距 ±" + thresholdText + " 拐点标尺") + "</span>" +
                (!isEmpty && cur.isNearReversal ? '<span style="color:var(--warn);font-weight:600;">临近切态</span>' : "") +
              "</div>" +
              '<div class="dt-hd-val-row">' +
                '<span class="dt-hd-val ' + (!isEmpty && cur.isNearReversal ? "dt-hd-val--warn" : "") + '">' + escapeHtml(progVal) + "</span>" +
                '<span class="dt-hd-sub">' + escapeHtml(progTarget) + "</span>" +
              "</div>" +
              '<div class="dt-hd-bar-track"><div class="dt-hd-bar-fill ' + (!isEmpty && cur.isNearReversal ? "dt-hd-bar-fill--warn" : "") + '" style="width:' + (isEmpty ? 0 : cur.progressPct.toFixed(1)) + '%;"></div></div>' +
            "</div>" +

            '<div class="dt-hd-cell">' +
              '<div class="dt-hd-label"><span>' + (isAbs ? "最新值" : "最新收盘") + "</span></div>" +
              '<div class="dt-hd-val-row"><span class="dt-hd-val">' + escapeHtml(latestVal) + "</span></div>" +
              '<div class="dt-hd-sub dt-hd-sub--muted">' + escapeHtml(latestSub) + "</div>" +
            "</div>" +
          "</div>" +
        "</div>";

      const backBtn = container.querySelector('[data-role="back-btn"]');
      if (backBtn) backBtn.addEventListener("click", () => { if (opts.onBack) opts.onBack(); });

      const pickerBtn = container.querySelector('[data-role="picker-btn"]');
      if (pickerBtn) {
        pickerBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          pickerOpen = !pickerOpen;
          renderPopoverState();
        });
      }

      const prevBtn = container.querySelector('[data-role="step-prev"]');
      const nextBtn = container.querySelector('[data-role="step-next"]');
      if (prevBtn) prevBtn.addEventListener("click", () => { if (opts.onStep) opts.onStep(-1); });
      if (nextBtn) nextBtn.addEventListener("click", () => { if (opts.onStep) opts.onStep(1); });

      const ruleBtn = container.querySelector('[data-role="jump-settings"]');
      if (ruleBtn) ruleBtn.addEventListener("click", () => { if (opts.onJumpSettings) opts.onJumpSettings(); });

      const retryBtn = container.querySelector('[data-role="retry-sync"]');
      if (retryBtn) retryBtn.addEventListener("click", () => { if (opts.onRetrySync) opts.onRetrySync(); });

      const searchInp = container.querySelector('[data-role="pop-search"]');
      if (searchInp) {
        searchInp.addEventListener("input", (e) => {
          popQuery = e.target.value;
          renderPopoverList();
        });
      }

      container.querySelectorAll("[data-pop-filter]").forEach((pb) => {
        pb.addEventListener("click", () => {
          popFilter = pb.getAttribute("data-pop-filter");
          container.querySelectorAll("[data-pop-filter]").forEach((x) => {
            x.setAttribute("aria-pressed", x === pb ? "true" : "false");
          });
          renderPopoverList();
        });
      });

      if (pickerOpen) renderPopoverList();
    }

    render();

    return {
      setData(nextData, nextSummaries) {
        data = nextData;
        if (nextSummaries) summaries = nextSummaries;
        render();
      },
      setBackContext(ctx) {
        backContext = ctx || null;
        render();
      },
      setViewMode(m) {
        viewMode = m || "example";
        render();
      },
      setMode(m) {
        mode = m || "normal";
        render();
      },
      setHoldingCount(n) {
        holdingCount = Number(n) || 0;
      },
      closePicker() {
        pickerOpen = false;
        renderPopoverState();
      },
      destroy() {
        document.removeEventListener("click", onDocClick);
        document.removeEventListener("keydown", onDocKeydown);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.detailObjectHeader = { mount };
})();

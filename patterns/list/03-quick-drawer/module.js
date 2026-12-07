/* 03 快速预览抽屉（Quick Drawer）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.listQuickDrawer.mount(container, options)
 * 能力：右侧滑出、↑/↓ 键盘连翻、策展型原地微调与安全软移出（内联二次确认）、派生只读型纠错留痕、直达 04/05 出口
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const STAGE_OPTS = [
    { key: "triggered", labelEx: "触发待买", labelAbs: "触发态" },
    { key: "near", labelEx: "近击球区", labelAbs: "临近阈" },
    { key: "tracking", labelEx: "深度跟踪", labelAbs: "跟踪中" },
    { key: "paused", labelEx: "暂缓观察", labelAbs: "已暂缓" }
  ];

  function fmtGap(v) {
    return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%";
  }

  function fmtMoney(v) {
    const abs = Math.abs(Number(v) || 0).toLocaleString("zh-CN");
    return v > 0 ? "+" + abs : (v < 0 ? "−" + abs : "0");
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
    let collectionMode = opts.collectionMode || "curated";
    let currentItem = null;
    let currentIndex = 0;
    let totalCount = 0;
    let openState = false;
    let confirmRemove = false;
    let currentViewMode = opts.viewMode || "example";

    const overlay = document.createElement("div");
    overlay.className = "ls-qd-overlay";
    overlay.hidden = true;
    container.appendChild(overlay);

    function renderCuratedBody(it, isAbs) {
      const gapCls = it.stage === "triggered"
        ? "ls-qd-metric__v ls-qd-metric__v--hit"
        : (it.stage === "near" ? "ls-qd-metric__v ls-qd-metric__v--near" : "ls-qd-metric__v");

      const stageOptionsHtml = STAGE_OPTS.map(
        (s) => '<option value="' + s.key + '"' + (s.key === it.stage ? " selected" : "") + ">" + (isAbs ? s.labelAbs : s.labelEx) + "</option>"
      ).join("");

      const notesHtml = (it.notes && it.notes.length)
        ? it.notes
            .map(
              (n) =>
                '<div class="ls-qd-note-item">' +
                  '<span class="ls-qd-note-date">' + escapeHtml(n.date) + "</span>" +
                  "<span>" + escapeHtml(n.text) + "</span>" +
                "</div>"
            )
            .join("")
        : '<div class="ls-qd-note-item" style="color:var(--text-muted);">暂无观察记录</div>';

      const removeZoneHtml = confirmRemove
        ? '<div class="ls-qd-confirm-box">' +
            "<div>确认将「<strong>" + escapeHtml(isAbs ? it.nameAbs : it.nameEx) + "</strong>」移出当前列表？仅移出清单，不删除标的本体档案与历史笔记，移出后 5 秒内可撤销。</div>" +
            '<div class="ls-qd-confirm-acts">' +
              '<button type="button" class="ls-qd-mini-btn" data-role="cancel-remove">取消</button>' +
              '<button type="button" class="ls-qd-confirm-btn" data-role="confirm-remove">确认移出</button>' +
            "</div>" +
          "</div>"
        : '<div class="ls-qd-remove-row">' +
            "<span>" + (isAbs ? "A 类策展集合 · 支持软移出（不删本体）" : "不再关注此标的？仅从观察池移出") + "</span>" +
            '<button type="button" class="ls-qd-remove-trigger" data-role="ask-remove">' + (isAbs ? "移出集合" : "移出观察池") + "</button>" +
          "</div>";

      return (
        '<div class="ls-qd-body">' +
          '<div class="ls-qd-head">' +
            "<div>" +
              '<h3 class="ls-qd-title">' + escapeHtml(isAbs ? it.nameAbs : it.nameEx) + "</h3>" +
              '<div class="ls-qd-sub">' + escapeHtml(it.code + " · " + (isAbs ? it.strategyAbs : it.strategyEx) + " · " + (isAbs ? it.sectorAbs : it.sectorEx)) + "</div>" +
            "</div>" +
            '<select class="ls-qd-stage-select" data-role="stage-select" data-stage="' + it.stage + '" aria-label="调整当前阶段">' +
              stageOptionsHtml +
            "</select>" +
          "</div>" +

          '<div class="ls-qd-rule-card">' +
            '<div class="ls-qd-metrics">' +
              '<div class="ls-qd-metric">' +
                '<span class="ls-qd-metric__k">' + (isAbs ? "距触发线" : "距买点") + "</span>" +
                '<span class="' + gapCls + '">' + fmtGap(it.gapPct) + "</span>" +
              "</div>" +
              '<div class="ls-qd-metric">' +
                '<span class="ls-qd-metric__k">' + (isAbs ? "核心指标 A" : "估值分位") + "</span>" +
                '<span class="ls-qd-metric__v">' + it.valPct + "%</span>" +
              "</div>" +
              '<div class="ls-qd-metric">' +
                '<span class="ls-qd-metric__k">' + (isAbs ? "核心指标 B" : "股息率") + "</span>" +
                '<span class="ls-qd-metric__v">' + it.divYield.toFixed(1) + "%</span>" +
              "</div>" +
            "</div>" +

            '<div class="ls-qd-gauge-row">' +
              '<div class="ls-qd-gauge-head">' +
                "<span>" + (isAbs ? "当前值 " : "现价 ") + "<strong>" + it.price.toFixed(2) + "</strong></span>" +
                "<span>" + (isAbs ? "阈值线 " : "买点线 ") + "<strong>" + it.triggerPrice.toFixed(2) + "</strong></span>" +
              "</div>" +
              '<div class="ls-qd-gauge" aria-hidden="true">' +
                '<span class="ls-qd-gauge__tick" style="left:' + it.gaugeTick + '%;"></span>' +
                '<span class="ls-qd-gauge__dot" data-stage="' + it.stage + '" style="left:' + it.gaugePos + '%;"></span>' +
              "</div>" +
            "</div>" +

            '<div class="ls-qd-rule-text">' + escapeHtml(isAbs ? it.ruleSummaryAbs : it.ruleSummaryEx) + "</div>" +

            '<div class="ls-qd-trigger-edit">' +
              '<span style="color:var(--text-muted);">' + (isAbs ? "原地调整阈值线" : "微调目标买点线") + "</span>" +
              '<div class="ls-qd-trigger-inputs">' +
                '<input type="number" step="0.1" class="ls-qd-num-input" data-role="trigger-input" value="' + it.triggerPrice.toFixed(2) + '" aria-label="目标买点价" />' +
                '<button type="button" class="ls-qd-mini-btn" data-role="save-trigger">更新</button>' +
              "</div>" +
            "</div>" +
          "</div>" +

          "<div>" +
            '<h4 class="ls-qd-sec-title">' + (isAbs ? "观察与操作记录" : "观察笔记") + "</h4>" +
            '<form class="ls-qd-note-form" data-role="note-form">' +
              '<input type="text" class="ls-qd-note-input" data-role="note-input" placeholder="' + (isAbs ? "原地追加一条记录…" : "写一句最新观察，回车保存…") + '" />' +
              '<button type="submit" class="ls-qd-mini-btn">记录</button>' +
            "</form>" +
            '<div class="ls-qd-notes">' + notesHtml + "</div>" +
          "</div>" +

          '<div class="ls-qd-danger-zone">' + removeZoneHtml + "</div>" +
        "</div>"
      );
    }

    function renderLedgerBody(it, isAbs) {
      const notesHtml = (it.notes && it.notes.length)
        ? it.notes
            .map(
              (n) =>
                '<div class="ls-qd-note-item">' +
                  '<span class="ls-qd-note-date">' + escapeHtml(n.date) + "</span>" +
                  "<span>" + escapeHtml(n.text) + "</span>" +
                "</div>"
            )
            .join("")
        : '<div class="ls-qd-note-item" style="color:var(--text-muted);">暂无复盘备注</div>';

      return (
        '<div class="ls-qd-body">' +
          '<div class="ls-qd-head">' +
            "<div>" +
              '<h3 class="ls-qd-title">' + escapeHtml(isAbs ? it.nameAbs : it.nameEx) + "</h3>" +
              '<div class="ls-qd-sub">' + escapeHtml(it.ledgerNo + " · " + it.date + " · " + (isAbs ? it.strategyAbs : it.strategyEx)) + "</div>" +
            "</div>" +
            '<span class="ls-qd-ro-pill">只读事实记录</span>' +
          "</div>" +

          '<div class="ls-qd-rule-card">' +
            '<div class="ls-qd-metrics">' +
              '<div class="ls-qd-metric">' +
                '<span class="ls-qd-metric__k">发生金额</span>' +
                '<span class="ls-qd-metric__v">' + fmtMoney(it.amount) + "</span>" +
              "</div>" +
              '<div class="ls-qd-metric">' +
                '<span class="ls-qd-metric__k">执行均价</span>' +
                '<span class="ls-qd-metric__v">' + (it.price > 0 ? it.price.toFixed(2) : "—") + "</span>" +
              "</div>" +
              '<div class="ls-qd-metric">' +
                '<span class="ls-qd-metric__k">规则校验</span>' +
                '<span class="ls-qd-metric__v" style="font-size:12.5px;">' + escapeHtml(it.ruleCheck) + "</span>" +
              "</div>" +
            "</div>" +
            '<div class="ls-qd-rule-text">' + escapeHtml(isAbs ? it.summaryAbs : it.summaryEx) + "</div>" +
            '<div style="font-size:11.5px;color:var(--text-muted);padding-top:6px;border-top:1px dashed var(--border);">' +
              "C 类派生流水严禁物理删改核心金额与成交价；若记录有误，请点击底部「发起纠错红冲」生成冲正留痕。" +
            "</div>" +
          "</div>" +

          "<div>" +
            '<h4 class="ls-qd-sec-title">复盘备注（可追加，不改原始流水）</h4>' +
            '<form class="ls-qd-note-form" data-role="note-form">' +
              '<input type="text" class="ls-qd-note-input" data-role="note-input" placeholder="补充一条事后复盘备注…" />' +
              '<button type="submit" class="ls-qd-mini-btn">追加</button>' +
            "</form>" +
            '<div class="ls-qd-notes">' + notesHtml + "</div>" +
          "</div>" +
        "</div>"
      );
    }

    function render() {
      overlay.hidden = !openState || !currentItem;
      if (!openState || !currentItem) {
        overlay.innerHTML = "";
        return;
      }

      const isAbs = currentViewMode === "abstract";
      const it = currentItem;
      const isLedger = collectionMode === "ledger";

      const decisionBtnCls = it.stage === "triggered"
        ? "ls-qd-foot-btn ls-qd-foot-btn--hit"
        : "ls-qd-foot-btn ls-qd-foot-btn--primary";

      const footHtml = isLedger
        ? '<div class="ls-qd-foot">' +
            '<button type="button" class="ls-qd-foot-btn" data-role="open-detail">查看标的档案 ↗</button>' +
            '<button type="button" class="ls-qd-foot-btn ls-qd-foot-btn--primary" data-role="correct-ledger">发起纠错红冲</button>' +
          "</div>"
        : '<div class="ls-qd-foot">' +
            '<button type="button" class="ls-qd-foot-btn" data-role="open-detail">' + (isAbs ? "进入 04 对象详情 ↗" : "进入完整档案 ↗") + "</button>" +
            '<button type="button" class="' + decisionBtnCls + '" data-role="open-decision">' + (isAbs ? "进入 05 决策工作 ↗" : "发起买入核对 ↗") + "</button>" +
          "</div>";

      overlay.innerHTML =
        '<aside class="ls-qd-panel" role="dialog" aria-label="快速预览抽屉">' +
          '<div class="ls-qd-top">' +
            '<div class="ls-qd-nav">' +
              '<button type="button" class="ls-qd-nav-btn" data-role="prev"' + (currentIndex <= 0 ? " disabled" : "") + ">‹ 上一条</button>" +
              '<span class="ls-qd-pos">' + (currentIndex + 1) + " / " + Math.max(1, totalCount) + "</span>" +
              '<button type="button" class="ls-qd-nav-btn" data-role="next"' + (currentIndex >= totalCount - 1 ? " disabled" : "") + ">下一条 ›</button>" +
            "</div>" +
            '<div class="ls-qd-top-right">' +
              '<span class="ls-qd-kbd">↑ ↓</span>' +
              '<button type="button" class="ls-qd-close" data-role="close" aria-label="关闭抽屉">✕</button>' +
            "</div>" +
          "</div>" +
          (isLedger ? renderLedgerBody(it, isAbs) : renderCuratedBody(it, isAbs)) +
          footHtml +
        "</aside>";

      const q = (r) => overlay.querySelector('[data-role="' + r + '"]');
      q("prev").addEventListener("click", () => { if (typeof opts.onNavigate === "function") opts.onNavigate(-1); });
      q("next").addEventListener("click", () => { if (typeof opts.onNavigate === "function") opts.onNavigate(1); });
      q("close").addEventListener("click", close);

      const stageSel = q("stage-select");
      if (stageSel) {
        stageSel.addEventListener("change", (e) => {
          if (typeof opts.onUpdateStage === "function") opts.onUpdateStage(it.id, e.target.value);
        });
      }

      const saveTrig = q("save-trigger");
      if (saveTrig) {
        saveTrig.addEventListener("click", () => {
          const val = parseFloat(q("trigger-input").value);
          if (!Number.isFinite(val) || val <= 0) return;
          if (typeof opts.onUpdateTrigger === "function") opts.onUpdateTrigger(it.id, val);
        });
      }

      const noteForm = q("note-form");
      if (noteForm) {
        noteForm.addEventListener("submit", (e) => {
          e.preventDefault();
          const txt = q("note-input").value.trim();
          if (!txt) return;
          if (typeof opts.onAddNote === "function") opts.onAddNote(it.id, txt);
        });
      }

      const askRemove = q("ask-remove");
      if (askRemove) {
        askRemove.addEventListener("click", () => {
          confirmRemove = true;
          render();
        });
      }

      const cancelRemove = q("cancel-remove");
      if (cancelRemove) {
        cancelRemove.addEventListener("click", () => {
          confirmRemove = false;
          render();
        });
      }

      const doRemove = q("confirm-remove");
      if (doRemove) {
        doRemove.addEventListener("click", () => {
          confirmRemove = false;
          if (typeof opts.onRemove === "function") opts.onRemove(it);
        });
      }

      const openDetail = q("open-detail");
      if (openDetail) {
        openDetail.addEventListener("click", () => {
          if (typeof opts.onOpenDetail === "function") opts.onOpenDetail(it);
        });
      }

      const openDecision = q("open-decision");
      if (openDecision) {
        openDecision.addEventListener("click", () => {
          if (typeof opts.onOpenDecision === "function") opts.onOpenDecision(it);
        });
      }

      const correctLedger = q("correct-ledger");
      if (correctLedger) {
        correctLedger.addEventListener("click", () => {
          if (typeof opts.onCorrectLedger === "function") opts.onCorrectLedger(it);
        });
      }
    }

    function close() {
      if (!openState) return;
      openState = false;
      confirmRemove = false;
      render();
      if (typeof opts.onClose === "function") opts.onClose();
    }

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });

    function onKeyDown(e) {
      if (!openState) return;
      const tag = document.activeElement ? document.activeElement.tagName : "";
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (!typing && e.key === "ArrowUp") {
        e.preventDefault();
        if (typeof opts.onNavigate === "function") opts.onNavigate(-1);
      } else if (!typing && e.key === "ArrowDown") {
        e.preventDefault();
        if (typeof opts.onNavigate === "function") opts.onNavigate(1);
      }
    }
    document.addEventListener("keydown", onKeyDown);

    return {
      open(item, index, total) {
        const changed = !currentItem || !item || currentItem.id !== item.id;
        if (changed) confirmRemove = false;
        currentItem = item;
        currentIndex = typeof index === "number" ? index : 0;
        totalCount = typeof total === "number" ? total : 1;
        openState = Boolean(item);
        render();
      },
      setCollectionMode(mode) {
        collectionMode = mode === "ledger" ? "ledger" : "curated";
        confirmRemove = false;
        close();
      },
      close,
      isOpen() {
        return openState;
      },
      setViewMode(m) {
        currentViewMode = m;
        render();
      },
      destroy() {
        document.removeEventListener("keydown", onKeyDown);
        overlay.remove();
      }
    };
  }

  window.PPBModules.listQuickDrawer = { mount };
})();

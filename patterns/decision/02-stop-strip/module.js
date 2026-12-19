/* 02 弹性风控与清仓带（Risk & Exit Strip）· 单一事实源组件
 * 暴露：window.PPBModules.decisionStopStrip.mount(container, options)
 * 职责：
 * - 无触发常态压成 32px 单行安心确认，右侧保留极轻「+ 手动清仓」入口（0 额外占高）；
 * - 有风控触发或主动清仓/减仓时，展开紧凑退出处置条，支持原地回填「卖出价」与「手续费」，实时联动净回流与扣费盈亏。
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
    const ENG = window.PPBModules.decisionEngine;

    let data = opts.data || null;
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal";
    let manualPopOpen = false;
    let expanded = false;
    let pickedLotId = "";
    let pickedMode = "all"; // all | partial

    function onDocKeydown(e) {
      if (e.key === "Escape") {
        if (manualPopOpen) { manualPopOpen = false; render(); }
        else if (expanded) { expanded = false; render(); }
      }
    }
    document.addEventListener("keydown", onDocKeydown);

    function fmtMoney(v) { return ENG ? ENG.fmtMoney(v) : String(v); }
    function fmtFee(v) { return ENG ? ENG.fmtFee(v) : String(v); }
    function fmtPrice(v) { return ENG ? ENG.fmtPrice(v) : String(v); }

    /* 原地同步单条清仓行的净回流、手续费估算与盈亏（不重建 input，避免丢焦点） */
    function syncRowValues() {
      if (!data) return;
      (data.riskAlerts || []).forEach((a) => {
        const row = container.querySelector('[data-exit-row="' + a.lotId + '"]');
        if (!row) return;
        const netEl = row.querySelector('[data-exit-val="net"]');
        const pnlEl = row.querySelector('[data-exit-val="pnl"]');
        const feeInp = row.querySelector('[data-fee-lot]');
        if (netEl) netEl.textContent = "¥" + fmtMoney(a.netProceeds);
        if (pnlEl) {
          const pnlTxt = (a.pnlPct >= 0 ? "+" : "−") + (Math.abs(a.pnlPct) * 100).toFixed(1) + "%";
          pnlEl.textContent = pnlTxt;
        }
        if (feeInp && !a.feeEdited && document.activeElement !== feeInp) {
          feeInp.value = fmtFee(a.sellFee);
        }
      });
    }

    function renderManualPop() {
      if (!manualPopOpen || !data || mode === "empty") return "";
      const lots = data.availableHoldingLots || [];
      if (!lots.length) {
        return (
          '<div class="dc-st-manual-pop">' +
            '<span class="dc-st-muted">当前全部在途批次均已在卖出队列中</span>' +
            '<button type="button" class="dc-st-pop-cancel" data-role="pop-cancel">关闭</button>' +
          "</div>"
        );
      }
      const curLot = lots.find((l) => l.lotId === pickedLotId) || lots[0];
      pickedLotId = curLot.lotId;

      const optionsHtml = lots
        .map((l) =>
          '<option value="' + escapeHtml(l.lotId) + '" ' + (l.lotId === curLot.lotId ? "selected" : "") + ">" +
            escapeHtml(l.lotId) + " · 持 " + l.totalShares.toLocaleString("zh-CN") + " 股（现价 " + fmtPrice(l.refPrice) + "）" +
          "</option>"
        )
        .join("");

      const partialVal = Math.max(100, Math.floor((curLot.totalShares / 2) / 100) * 100);

      return (
        '<div class="dc-st-manual-pop">' +
          '<span class="dc-st-pop-badge">主动清仓 / 减仓</span>' +
          '<label class="dc-st-pop-field"><span>选择持仓批次</span><select data-role="pop-lot">' + optionsHtml + "</select></label>" +
          '<label class="dc-st-pop-field"><span>卖出方式</span><select data-role="pop-mode">' +
            '<option value="all" ' + (pickedMode === "all" ? "selected" : "") + '>全部清仓（' + curLot.totalShares.toLocaleString("zh-CN") + " 股）</option>" +
            '<option value="partial" ' + (pickedMode === "partial" ? "selected" : "") + ">手动减仓（填股数）</option>" +
          "</select></label>" +
          (pickedMode === "partial"
            ? '<label class="dc-st-pop-field"><span>卖出股数（100 整数倍）</span>' +
                '<input type="number" step="100" min="100" max="' + curLot.totalShares + '" value="' + partialVal + '" data-role="pop-shares" />' +
              "</label>"
            : "") +
          '<div class="dc-st-pop-acts">' +
            '<button type="button" class="dc-st-pop-confirm" data-role="pop-add">加入卖出队列</button>' +
            '<button type="button" class="dc-st-pop-cancel" data-role="pop-cancel">取消</button>' +
          "</div>" +
        "</div>"
      );
    }

    function bindPopEvents() {
      const addBtn = container.querySelector('[data-role="open-manual-exit"]');
      if (addBtn) {
        addBtn.addEventListener("click", () => {
          manualPopOpen = !manualPopOpen;
          render();
        });
      }
      const expBtn = container.querySelector('[data-role="toggle-expand"]');
      if (expBtn) {
        expBtn.addEventListener("click", () => {
          expanded = !expanded;
          render();
        });
      }
      const lotSel = container.querySelector('[data-role="pop-lot"]');
      if (lotSel) {
        lotSel.addEventListener("change", () => {
          pickedLotId = lotSel.value;
          render();
        });
      }
      const modeSel = container.querySelector('[data-role="pop-mode"]');
      if (modeSel) {
        modeSel.addEventListener("change", () => {
          pickedMode = modeSel.value;
          render();
        });
      }
      const confirmPop = container.querySelector('[data-role="pop-add"]');
      if (confirmPop) {
        confirmPop.addEventListener("click", () => {
          const lots = (data && data.availableHoldingLots) || [];
          const lot = lots.find((l) => l.lotId === pickedLotId) || lots[0];
          if (!lot) return;
          let shares = lot.totalShares;
          if (pickedMode === "partial") {
            const shInp = container.querySelector('[data-role="pop-shares"]');
            shares = Number(shInp && shInp.value) || shares;
          }
          manualPopOpen = false;
          pickedMode = "all";
          if (opts.onAddManualExit) opts.onAddManualExit(lot.lotId, shares);
        });
      }
      const cancelPop = container.querySelector('[data-role="pop-cancel"]');
      if (cancelPop) {
        cancelPop.addEventListener("click", () => {
          manualPopOpen = false;
          render();
        });
      }
    }

    function render() {
      if (!data) {
        container.innerHTML = "";
        return;
      }
      /* 重渲染前保存滚动位置，点击底部确认卖出/撤销时绝不跳回顶部 */
      const prevList = container.querySelector(".dc-st-list");
      const savedScroll = prevList ? prevList.scrollTop : 0;

      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const alerts = isEmpty ? [] : (data.riskAlerts || []);
      const canAddManual = !isEmpty && !data.committed && (data.availableHoldingLots || []).length > 0;
      const expBtnHtml = '<button type="button" class="dc-st-add-btn" data-role="toggle-expand">' + (expanded ? "✕ 还原" : "⛶ 放大") + "</button>";

      if (!alerts.length) {
        const sf = data.safeSummary || { holdingCount: 0, minMarginPct: 0, closestLot: "" };
        container.innerHTML =
          '<div class="dc-st' + (expanded ? " is-expanded" : "") + '">' +
            '<div class="dc-st-calm-card">' +
              '<div class="dc-st-head">' +
                '<span><strong>清仓 / 减仓处置</strong>（<span class="dc-st-ok">✓ 0 笔待处理</span> · ' + (isAbs ? "示例风控线 −10%" : "移动风控线 −10%") + "）</span>" +
                '<div class="dc-st-head-acts">' +
                  '<button type="button" class="dc-st-add-btn" data-role="open-manual-exit" ' + (canAddManual ? "" : "disabled") + ">+ 手动清仓 / 减仓</button>" +
                  expBtnHtml +
                "</div>" +
              "</div>" +
              '<div class="dc-st-calm-body">' +
                '<div class="dc-st-calm-left">' +
                  '<span class="dc-st-ok">✓</span>' +
                  (isEmpty
                    ? "<span>风控状态待同步 · 每日收盘后自动巡检移动风控线</span>"
                    : isAbs
                      ? ("<span>在途 " + sf.holdingCount + " 个执行批次均在风控安全区内（最近余量 " + (sf.minMarginPct * 100).toFixed(1) + "%）· 无强制退出信号</span>")
                      : ("<span>在途 <strong>" + sf.holdingCount + "</strong> 批持仓均在安全区内（最近距预警线 " + (sf.minMarginPct * 100).toFixed(1) + "% · " + escapeHtml(sf.closestLot) + "）· 无待处置风控信号</span>")) +
                "</div>" +
              "</div>" +
            "</div>" +
            renderManualPop() +
          "</div>";
        bindPopEvents();
        return;
      }

      const allDone = alerts.every((a) => a.confirmed);
      const pendingCnt = alerts.filter((a) => !a.confirmed).length;
      const rowsHtml = alerts
        .map((a) => {
          const pnlTxt = (a.pnlPct >= 0 ? "+" : "−") + (Math.abs(a.pnlPct) * 100).toFixed(1) + "%";
          const isManual = a.kind === "manual";
          const badgeCls = a.confirmed
            ? "dc-st-badge--done"
            : isManual
              ? "dc-st-badge--manual"
              : "";
          const sigShort = a.firstSignalDate ? a.firstSignalDate.slice(5) : "";
          const badgeTxt = a.confirmed
            ? (isManual ? "✓ 已确认卖出" : "✓ 已确认清仓 · 冷静期")
            : isManual
              ? (a.isPartial ? "主动减仓" : "主动清仓")
              : sigShort
                ? ("次日平仓 · 信号 " + sigShort + " 起")
                : (isAbs ? "触线强制退出" : "风控清仓");

          const stickyPillHtml = !a.confirmed && !isManual && a.stickyRebounded
            ? '<span class="dc-st-sticky-pill" title="该批次历史收盘已跌破移动止损线，即便现价反弹回预警线上方，按纪律仍锁定次日平仓">已反弹 · 仍须平仓</span>'
            : (!a.confirmed && !isManual && a.overdueDays > 0
                ? '<span class="dc-st-overdue-pill" title="自首次触发止损信号起已跨 ' + a.overdueDays + ' 个交易日未平仓，状态持续挂起">挂起 ' + a.overdueDays + " 日</span>"
                : "");

          const metaDetail = isManual
            ? ("卖出 " + a.shares.toLocaleString("zh-CN") + "/" + a.totalShares.toLocaleString("zh-CN") + " 股 · 成本 " + fmtPrice(a.buyPrice))
            : a.stickyRebounded
              ? ("现价 " + fmtPrice(a.closePrice) + " &gt; 预警线 <strong>" + fmtPrice(a.riskLine) + "</strong>（触发已锁）· " + a.shares.toLocaleString("zh-CN") + " 股")
              : ("高点 " + fmtPrice(a.peakPrice) + " · 预警线 <strong>" + fmtPrice(a.riskLine) + "</strong> · " + a.shares.toLocaleString("zh-CN") + " 股");

          return (
            '<div class="dc-st-row" data-exit-row="' + escapeHtml(a.lotId) + '" data-confirmed="' + (a.confirmed ? "true" : "false") + '" data-kind="' + (isManual ? "manual" : "risk") + '">' +
              '<div class="dc-st-info">' +
                '<span class="dc-st-badge ' + badgeCls + '">' + badgeTxt + "</span>" +
                stickyPillHtml +
                '<button type="button" class="dc-st-lot-btn" data-open-etf="' + escapeHtml(a.etfId) + '" title="点击查看对象详情">' +
                  escapeHtml(a.lotId) + " (" + escapeHtml(a.code) + ")" +
                "</button>" +
                '<span class="dc-st-meta">' +
                  metaDetail +
                  ' · 净回流 <strong data-exit-val="net">¥' + fmtMoney(a.netProceeds) + "</strong>" +
                  ' (<span data-exit-val="pnl">' + pnlTxt + "</span>)" +
                "</span>" +
              "</div>" +
              '<div class="dc-st-actions">' +
                '<label class="dc-st-fill-label">卖出价' +
                  '<input type="number" step="0.001" min="0.001" class="dc-st-input" data-stop-lot="' + escapeHtml(a.lotId) + '" value="' + a.fillPrice.toFixed(3) + '" ' + (a.confirmed ? "disabled" : "") + " />" +
                "</label>" +
                '<label class="dc-st-fill-label">手续费' +
                  '<input type="number" step="0.1" min="0" class="dc-st-input dc-st-input--fee" data-fee-lot="' + escapeHtml(a.lotId) + '" value="' + fmtFee(a.sellFee) + '" title="卖出手续费（默认按演示费率预估，可原地改填交割单实收费用）" ' + (a.confirmed ? "disabled" : "") + " />" +
                "</label>" +
                (a.confirmed
                  ? '<button type="button" class="dc-st-btn dc-st-btn--undo" data-undo-lot="' + escapeHtml(a.lotId) + '">撤销</button>' +
                    '<span class="dc-st-rm-spacer" aria-hidden="true"></span>'
                  : '<button type="button" class="dc-st-btn" data-confirm-lot="' + escapeHtml(a.lotId) + '">确认卖出</button>' +
                    (isManual
                      ? '<button type="button" class="dc-st-btn--rm" data-rm-lot="' + escapeHtml(a.lotId) + '" title="移出手动卖出队列">×</button>'
                      : '<span class="dc-st-rm-spacer" aria-hidden="true"></span>')) +
              "</div>" +
            "</div>"
          );
        })
        .join("");

      container.innerHTML =
        '<div class="dc-st' + (expanded ? " is-expanded" : "") + '">' +
          '<div class="dc-st-alert" data-all-done="' + (allDone ? "true" : "false") + '">' +
            '<div class="dc-st-head">' +
              "<span><strong>清仓 / 减仓处置</strong>（" + (pendingCnt > 0 ? ("待确认 " + pendingCnt + " 笔") : ("全部 " + alerts.length + " 笔已确认")) + " · 含卖出手续费净回流）</span>" +
              '<div class="dc-st-head-acts">' +
                '<button type="button" class="dc-st-add-btn" data-role="open-manual-exit" ' + (canAddManual ? "" : "disabled") + ">+ 手动清仓 / 减仓</button>" +
                expBtnHtml +
              "</div>" +
            "</div>" +
            '<div class="dc-st-list">' + rowsHtml + "</div>" +
          "</div>" +
          renderManualPop() +
        "</div>";

      if (savedScroll > 0) {
        const nextList = container.querySelector(".dc-st-list");
        if (nextList) nextList.scrollTop = savedScroll;
      }

      bindPopEvents();

      container.querySelectorAll("[data-open-etf]").forEach((b) => {
        b.addEventListener("click", () => {
          if (opts.onOpenTrend) opts.onOpenTrend(b.getAttribute("data-open-etf"));
        });
      });

      container.querySelectorAll("[data-stop-lot]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const v = Number(inp.value);
          if (v > 0 && Number.isFinite(v) && opts.onChangeFillPrice) {
            opts.onChangeFillPrice(inp.getAttribute("data-stop-lot"), v);
          }
        });
      });

      container.querySelectorAll("[data-fee-lot]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const v = Number(inp.value);
          if (v >= 0 && Number.isFinite(v) && opts.onChangeSellFee) {
            opts.onChangeSellFee(inp.getAttribute("data-fee-lot"), v);
          }
        });
      });

      container.querySelectorAll("[data-confirm-lot]").forEach((b) => {
        b.addEventListener("click", () => {
          if (opts.onConfirmStop) opts.onConfirmStop(b.getAttribute("data-confirm-lot"));
        });
      });

      container.querySelectorAll("[data-undo-lot]").forEach((b) => {
        b.addEventListener("click", () => {
          if (opts.onUndoStop) opts.onUndoStop(b.getAttribute("data-undo-lot"));
        });
      });

      container.querySelectorAll("[data-rm-lot]").forEach((b) => {
        b.addEventListener("click", () => {
          if (opts.onRemoveManualExit) opts.onRemoveManualExit(b.getAttribute("data-rm-lot"));
        });
      });
    }

    render();

    return {
      setData(nextData, inPlace) {
        data = nextData;
        if (inPlace && container.querySelector('[data-exit-row]')) {
          syncRowValues();
        } else {
          render();
        }
      },
      setViewMode(m) {
        viewMode = m || "example";
        render();
      },
      setMode(m) {
        mode = m || "normal";
        render();
      },
      destroy() {
        document.removeEventListener("keydown", onDocKeydown);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.decisionStopStrip = { mount };
})();

/* 02 弹性风控预警带（Risk Alert Strip）· 单一事实源组件
 * 暴露：window.PPBModules.decisionStopStrip.mount(container, options)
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

    function fmtMoney(v) { return ENG ? ENG.fmtMoney(v) : String(v); }
    function fmtPrice(v) { return ENG ? ENG.fmtPrice(v) : String(v); }

    function render() {
      if (!data) {
        container.innerHTML = "";
        return;
      }
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const alerts = isEmpty ? [] : (data.riskAlerts || []);

      if (!alerts.length) {
        const sf = data.safeSummary || { holdingCount: 0, minMarginPct: 0, closestLot: "" };
        container.innerHTML =
          '<div class="dc-st">' +
            '<div class="dc-st-calm">' +
              '<div class="dc-st-calm-left">' +
                '<span class="dc-st-ok">✓</span>' +
                (isEmpty
                  ? "<span>风控状态待同步 · 每日收盘后自动巡检移动风控线</span>"
                  : isAbs
                    ? ("<span>在途 " + sf.holdingCount + " 个执行批次均在风控安全区内（最近余量 " + (sf.minMarginPct * 100).toFixed(1) + "%）· 无次日强制退出信号</span>")
                    : ("<span>在途 <strong>" + sf.holdingCount + "</strong> 批持仓均在安全区内（最近距预警线 " + (sf.minMarginPct * 100).toFixed(1) + "% · " + escapeHtml(sf.closestLot) + "）· 无待处置风控信号</span>")) +
              "</div>" +
              '<span class="dc-st-muted">' + (isAbs ? "示例风控线 −10%" : "移动风控线（演示 −10%）") + "</span>" +
            "</div>" +
          "</div>";
        return;
      }

      const allDone = alerts.every((a) => a.confirmed);
      const rowsHtml = alerts
        .map((a) => {
          const pnlTxt = (a.pnlPct >= 0 ? "+" : "−") + (Math.abs(a.pnlPct) * 100).toFixed(1) + "%";
          return (
            '<div class="dc-st-row">' +
              '<div class="dc-st-info">' +
                '<span class="dc-st-badge ' + (a.confirmed ? "dc-st-badge--done" : "") + '">' +
                  (a.confirmed ? "✓ 已确认退出 · 进入冷静期" : (isAbs ? "触线强制退出" : "触发风控预警")) +
                "</span>" +
                '<button type="button" class="dc-st-lot-btn" data-open-etf="' + escapeHtml(a.etfId) + '" title="点击查看对象详情">' +
                  escapeHtml(a.lotId) + " (" + escapeHtml(a.code) + ")" +
                "</button>" +
                '<span class="dc-st-meta">' +
                  "阶段高点 " + fmtPrice(a.peakPrice) +
                  " · 预警线 <strong>" + fmtPrice(a.riskLine) + "</strong>" +
                  " · 收盘 " + fmtPrice(a.closePrice) +
                  " · " + a.shares.toLocaleString("zh-CN") + " 股" +
                  "（回流 ¥" + fmtMoney(a.estProceeds) + " / " + pnlTxt + "）" +
                "</span>" +
              "</div>" +
              '<div class="dc-st-actions">' +
                '<label class="dc-st-fill-label">退出价 ' +
                  '<input type="number" step="0.001" class="dc-st-input" data-stop-lot="' + escapeHtml(a.lotId) + '" value="' + a.fillPrice.toFixed(3) + '" ' + (a.confirmed ? "disabled" : "") + " />" +
                "</label>" +
                (a.confirmed
                  ? '<button type="button" class="dc-st-btn dc-st-btn--undo" data-undo-lot="' + escapeHtml(a.lotId) + '">撤销</button>'
                  : '<button type="button" class="dc-st-btn" data-confirm-lot="' + escapeHtml(a.lotId) + '">确认退出</button>') +
              "</div>" +
            "</div>"
          );
        })
        .join("");

      container.innerHTML =
        '<div class="dc-st">' +
          '<div class="dc-st-alert" data-all-done="' + (allDone ? "true" : "false") + '">' +
            rowsHtml +
          "</div>" +
        "</div>";

      container.querySelectorAll("[data-open-etf]").forEach((b) => {
        b.addEventListener("click", () => {
          if (opts.onOpenTrend) opts.onOpenTrend(b.getAttribute("data-open-etf"));
        });
      });

      container.querySelectorAll("[data-stop-lot]").forEach((inp) => {
        inp.addEventListener("change", () => {
          const v = Number(inp.value);
          if (v > 0 && opts.onChangeFillPrice) opts.onChangeFillPrice(inp.getAttribute("data-stop-lot"), v);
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
    }

    render();

    return {
      setData(nextData) {
        data = nextData;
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
      destroy() {
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.decisionStopStrip = { mount };
})();

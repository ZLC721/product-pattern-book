/* 04 定高内滚明细页签（Structured Detail Tabs）· 单一事实源组件
 * 暴露：window.PPBModules.detailTabs.mount(container, options)
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const PAGE_SIZE = 50;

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
    let activeTab = opts.activeTab === "io" ? "io" : "waves"; // waves | io
    let selectedWaveId = opts.selectedWaveId || null;
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal";
    let fixedHeight = Boolean(opts.fixedHeight);
    let expanded = false;

    let ioFilter = "all"; // all | marker | signals
    let ioDesc = true;
    let ioPage = 1;

    function onDocKeydown(e) {
      if (e.key === "Escape" && expanded) {
        expanded = false;
        render(true);
      }
    }
    document.addEventListener("keydown", onDocKeydown);

    function fmtPrice(v, dec) {
      return ENG ? ENG.fmtPrice(v, dec) : String(v);
    }

    function fmtPct(v, d) {
      return ENG ? ENG.fmtPct(v, d) : String(v);
    }

    function exportCsv() {
      if (!data || !data.rows.length) return;
      const priceCol = data.source === "nav" ? "ETF复权" : "跟踪指数";
      const headers = [
        "交易日期",
        priceCol,
        "阶段",
        "较阶段低点%",
        "阶段低点",
        "阶段高点",
        "拐点信号",
        "波段号"
      ];
      const lines = [headers.join(",")];
      data.rows.forEach((r) => {
        const st = r.inUpSwing ? "上行" : "下行";
        const sig = r.confirmSignal === "top_confirmed"
          ? "确认顶(极值日" + r.confirmedExtDate + ")"
          : r.confirmSignal === "bottom_confirmed"
            ? "确认底(极值日" + r.confirmedExtDate + ")"
            : "";
        lines.push([
          r.date,
          r.price.toFixed(data.decimals),
          st,
          (r.pctFromLow * 100).toFixed(2) + "%",
          r.swingLow.toFixed(data.decimals),
          r.swingHigh.toFixed(data.decimals),
          sig,
          r.waveNo
        ].join(","));
      });
      const filename = data.etf.code + "_" + data.etf.nameEx.replace(/\s+/g, "") + "_" + data.source + "_趋势明细.csv";
      try {
        const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (e) {
        /* 忽略受限环境下载异常，仅触发回调通知 */
      }
      if (opts.onExportCsv) opts.onExportCsv(filename, data.rows.length);
    }

    function renderWavesTab(isAbs) {
      const waves = data.waves.slice().reverse();
      const rowsHtml = waves
        .map((w) => {
          const isUp = w.dir === "up";
          const isSel = selectedWaveId === w.id;
          const dirLabel = isAbs ? (isUp ? "↗ 阶段 α" : "↘ 阶段 β") : (isUp ? "↗ 上升段" : "↘ 下降段");
          const endCell = w.ongoing
            ? '<span class="dt-tb-muted">运行极值 ' + fmtPrice(w.extPrice, data.decimals) + " (" + w.extDate.slice(2) + ")</span>"
            : w.endDate + ' <span class="dt-tb-muted">· ' + fmtPrice(w.endPrice, data.decimals) + "</span>";
          return (
            '<tr class="dt-tb-wave-row" data-wave-id="' + w.id + '" data-selected="' + (isSel ? "true" : "false") + '">' +
              '<td><strong>' + w.id + "</strong>" + (w.ongoing ? '<span class="dt-tb-live">进行中</span>' : "") + "</td>" +
              '<td><span class="dt-tb-dir ' + (isUp ? "dt-tb-dir--up" : "dt-tb-dir--down") + '">' + dirLabel + "</span></td>" +
              "<td>" + w.startDate + ' <span class="dt-tb-muted">· ' + fmtPrice(w.startPrice, data.decimals) + "</span></td>" +
              "<td>" + endCell + "</td>" +
              '<td class="dt-tb-num ' + (w.returnPct >= 0 ? "dt-tb-pos" : "dt-tb-neg") + '">' + fmtPct(w.returnPct, 1) + "</td>" +
              '<td class="dt-tb-num">' + w.tradingDays + " 日</td>" +
            "</tr>"
          );
        })
        .join("");

      return (
        '<div class="dt-tb-wrap">' +
          '<table class="dt-tb-table">' +
            "<thead><tr>" +
              "<th>波段</th>" +
              "<th>方向</th>" +
              "<th>起点</th>" +
              "<th>极值终点</th>" +
              '<th class="dt-tb-num">幅度</th>' +
              '<th class="dt-tb-num">周期</th>' +
            "</tr></thead>" +
            "<tbody>" + rowsHtml + "</tbody>" +
          "</table>" +
        "</div>"
      );
    }

    function renderIoTab(isAbs) {
      const baseList = ioFilter === "signals"
        ? data.rows.filter((r) => Boolean(r.confirmSignal))
        : ioFilter === "marker"
          ? data.rows.filter((r) => Boolean(r.isMonthMarker))
          : data.rows;
      const ordered = ioDesc ? baseList.slice().reverse() : baseList.slice();
      const total = ordered.length;
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      if (ioPage > totalPages) ioPage = totalPages;
      if (ioPage < 1) ioPage = 1;
      const start = (ioPage - 1) * PAGE_SIZE;
      const pageRows = ordered.slice(start, start + PAGE_SIZE);

      const isIdxActive = data.source === "index";
      const priceColTitle = isIdxActive
        ? (isAbs ? "主口径价" : "跟踪指数")
        : (isAbs ? "副口径价" : "ETF复权");
      const rowsHtml = pageRows.length
        ? pageRows
            .map((r) => {
              const isUp = r.inUpSwing;
              const stTxt = isAbs ? (isUp ? "阶段 α" : "阶段 β") : (isUp ? "上行" : "下行");
              const markHtml = r.isMonthMarker
                ? '<span class="dt-tb-dca-pill">● 月度节点</span>'
                : '<span class="dt-tb-muted">—</span>';
              let sigHtml = '<span class="dt-tb-muted">—</span>';
              if (r.confirmSignal === "top_confirmed") {
                sigHtml = '<span class="dt-tb-sig-pill dt-tb-sig-pill--top">━ 确认顶（' + r.confirmedExtDate.slice(2) + "）</span>";
              } else if (r.confirmSignal === "bottom_confirmed") {
                sigHtml = '<span class="dt-tb-sig-pill dt-tb-sig-pill--bot">━ 确认底（' + r.confirmedExtDate.slice(2) + "）</span>";
              }
              return (
                '<tr class="' + (r.confirmSignal ? "dt-tb-sig-row" : "") + '">' +
                  "<td>" + r.date + "</td>" +
                  '<td class="dt-tb-num">' + fmtPrice(r.price, data.decimals) + "</td>" +
                  '<td class="dt-tb-io-split"><span class="dt-tb-dir ' + (isUp ? "dt-tb-dir--up" : "dt-tb-dir--down") + '">' + stTxt + "</span></td>" +
                  '<td class="dt-tb-num ' + (isUp ? "dt-tb-pos" : "") + '">' + fmtPct(r.pctFromLow, 1) + "</td>" +
                  "<td>" + markHtml + "</td>" +
                  '<td class="dt-tb-num">' + fmtPrice(r.swingLow, data.decimals) + "</td>" +
                  '<td class="dt-tb-num">' + fmtPrice(r.swingHigh, data.decimals) + "</td>" +
                  "<td>" + sigHtml + "</td>" +
                "</tr>"
              );
            })
            .join("")
        : '<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-muted);">当前筛选下无记录</td></tr>';

      return (
        '<div class="dt-tb-wrap">' +
          '<table class="dt-tb-table">' +
            "<thead>" +
              "<tr>" +
                "<th>交易日期</th>" +
                '<th class="dt-tb-num">' + priceColTitle + "</th>" +
                '<th class="dt-tb-io-split">阶段</th>' +
                '<th class="dt-tb-num">较阶段低点</th>' +
                "<th>月度节点</th>" +
                '<th class="dt-tb-num">阶段低点</th>' +
                '<th class="dt-tb-num">阶段高点</th>' +
                "<th>拐点信号</th>" +
              "</tr>" +
            "</thead>" +
            "<tbody>" + rowsHtml + "</tbody>" +
          "</table>" +
        "</div>" +
        '<div class="dt-tb-pager">' +
          "<span>共 <strong>" + total + "</strong> 条 · 第 " + ioPage + " / " + totalPages + " 页（每页 " + PAGE_SIZE + " 条）</span>" +
          '<div class="dt-tb-pager-btns">' +
            '<button type="button" class="dt-tb-btn" data-role="pg-prev" ' + (ioPage <= 1 ? "disabled" : "") + ">← 上页</button>" +
            '<button type="button" class="dt-tb-btn" data-role="pg-next" ' + (ioPage >= totalPages ? "disabled" : "") + ">下页 →</button>" +
          "</div>" +
        "</div>"
      );
    }

    /* 原地同步波段行高亮态（不重建 DOM，绝不导致滚动条回跳顶部） */
    function syncWaveSelectionDom(scrollIntoView) {
      const rows = container.querySelectorAll(".dt-tb-wave-row");
      let matched = null;
      rows.forEach((tr) => {
        const isSel = tr.getAttribute("data-wave-id") === selectedWaveId;
        tr.setAttribute("data-selected", isSel ? "true" : "false");
        if (isSel) matched = tr;
      });
      if (scrollIntoView && matched && typeof matched.scrollIntoView === "function") {
        matched.scrollIntoView({ block: "nearest" });
      }
    }

    function render(preserveScroll) {
      if (!data) {
        container.innerHTML = "";
        return;
      }
      const prevWrap = preserveScroll ? container.querySelector(".dt-tb-wrap") : null;
      const savedScrollTop = prevWrap ? prevWrap.scrollTop : 0;
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";
      const sigCount = data.rows.filter((r) => Boolean(r.confirmSignal)).length;
      const markerCount = data.monthMarkers ? data.monthMarkers.length : 0;

      let rightControls = "";
      if (!isEmpty) {
        if (activeTab === "waves") {
          rightControls = '<span class="dt-tb-hint">点击行联动主图</span>';
        } else {
          rightControls =
            '<div class="dt-tb-seg" role="group" aria-label="明细行筛选">' +
              '<button type="button" class="dt-tb-seg-btn" data-io-filter="all" aria-pressed="' + (ioFilter === "all") + '">全部</button>' +
              '<button type="button" class="dt-tb-seg-btn" data-io-filter="marker" aria-pressed="' + (ioFilter === "marker") + '">月点 ' + markerCount + "</button>" +
              '<button type="button" class="dt-tb-seg-btn" data-io-filter="signals" aria-pressed="' + (ioFilter === "signals") + '">拐点 ' + sigCount + "</button>" +
            "</div>" +
            '<button type="button" class="dt-tb-btn" data-role="io-sort" title="切换正序/倒序">' + (ioDesc ? "新→旧" : "旧→新") + "</button>" +
            '<button type="button" class="dt-tb-btn" data-role="export-csv">CSV</button>';
        }
        if (fixedHeight) {
          rightControls +=
            '<button type="button" class="dt-tb-btn" data-role="toggle-expand" title="' + (expanded ? "还原默认区域 (Esc)" : "放大至工作台区域查看明细") + '">' +
              (expanded ? "✕ 还原" : "⛶ 放大") +
            "</button>";
        }
      }

      let bodyHtml = "";
      if (isEmpty) {
        bodyHtml = '<div style="padding:14px;"><div class="dt-tb-empty">暂无行情与波段台账 · 完成数据同步后自动生成波段顶底与逐日明细</div></div>';
      } else if (activeTab === "waves") {
        bodyHtml = renderWavesTab(isAbs);
      } else {
        bodyHtml = renderIoTab(isAbs);
      }

      container.innerHTML =
        '<div class="dt-tb' + (fixedHeight ? " dt-tb--fixed" : "") + (expanded ? " is-expanded" : "") + '" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="dt-tb-bar">' +
            '<div class="dt-tb-tabs" role="tablist">' +
              '<button type="button" class="dt-tb-tab" role="tab" data-tab="waves" aria-selected="' + (activeTab === "waves") + '">' +
                "<span>" + (isAbs ? "阶段台账" : "波段顶底") + "</span>" +
                '<span class="dt-tb-count">(' + (isEmpty ? 0 : data.waves.length) + ")</span>" +
              "</button>" +
              '<button type="button" class="dt-tb-tab" role="tab" data-tab="io" aria-selected="' + (activeTab === "io") + '">' +
                "<span>" + (isAbs ? "逐期明细" : "逐日明细") + "</span>" +
                '<span class="dt-tb-count">(' + (isEmpty ? 0 : data.rows.length) + ")</span>" +
              "</button>" +
            "</div>" +
            '<div class="dt-tb-bar-right">' + rightControls + "</div>" +
          "</div>" +
          '<div class="dt-tb-content">' + bodyHtml + "</div>" +
        "</div>";

      if (preserveScroll && savedScrollTop > 0) {
        const nextWrap = container.querySelector(".dt-tb-wrap");
        if (nextWrap) nextWrap.scrollTop = savedScrollTop;
      }

      container.querySelectorAll("[data-tab]").forEach((t) => {
        t.addEventListener("click", () => {
          activeTab = t.getAttribute("data-tab");
          render(false);
          if (opts.onTabChange) opts.onTabChange(activeTab);
        });
      });

      container.querySelectorAll(".dt-tb-wave-row").forEach((tr) => {
        tr.addEventListener("click", () => {
          const wid = tr.getAttribute("data-wave-id");
          selectedWaveId = selectedWaveId === wid ? null : wid;
          syncWaveSelectionDom(false);
          if (opts.onSelectWave) opts.onSelectWave(selectedWaveId);
        });
      });

      container.querySelectorAll("[data-io-filter]").forEach((fb) => {
        fb.addEventListener("click", () => {
          ioFilter = fb.getAttribute("data-io-filter");
          ioPage = 1;
          render(false);
        });
      });

      const sortBtn = container.querySelector('[data-role="io-sort"]');
      if (sortBtn) sortBtn.addEventListener("click", () => { ioDesc = !ioDesc; ioPage = 1; render(false); });

      const csvBtn = container.querySelector('[data-role="export-csv"]');
      if (csvBtn) csvBtn.addEventListener("click", exportCsv);

      const prevPg = container.querySelector('[data-role="pg-prev"]');
      const nextPg = container.querySelector('[data-role="pg-next"]');
      if (prevPg) prevPg.addEventListener("click", () => { ioPage -= 1; render(false); });
      if (nextPg) nextPg.addEventListener("click", () => { ioPage += 1; render(false); });

      const expBtn = container.querySelector('[data-role="toggle-expand"]');
      if (expBtn) expBtn.addEventListener("click", () => { expanded = !expanded; render(true); });
    }

    render(false);

    return {
      setData(nextData) {
        data = nextData;
        selectedWaveId = null;
        ioPage = 1;
        render(false);
      },
      setTab(tab) {
        if (["waves", "io"].includes(tab)) {
          activeTab = tab;
          render(false);
        }
      },
      setSelectedWave(waveId) {
        selectedWaveId = waveId || null;
        if (activeTab === "waves" && container.querySelector(".dt-tb-wave-row")) {
          syncWaveSelectionDom(true);
        } else {
          render(true);
        }
      },
      setViewMode(m) {
        viewMode = m || "example";
        render(true);
      },
      setMode(m) {
        mode = m || "normal";
        render(true);
      },
      destroy() {
        document.removeEventListener("keydown", onDocKeydown);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.detailTabs = { mount };
})();

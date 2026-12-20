/* 策略 B · 趋势突破专属作业页（开仓审图 & 持仓管理）· 单一事实源组件
 * 暴露：window.PPBModules.breakoutDeskView.mount(container, options)
 * 架构规范：
 * - 628px 固定高度空间稳态；
 * - 局部静稳（table-layout: fixed + 显式 colgroup + 原位切换确认/撤销零位移）；
 * - 顶部返航条严格复用 patterns/shared/context-bar.js + tokens.css `.ppb-ctx-*`。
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

  function fmtMoney(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return Math.round(v).toLocaleString("zh-CN");
  }

  function fmtSignedR(r) {
    if (r === null || r === undefined || Number.isNaN(r)) return "—";
    const n = Number(r);
    return (n > 0 ? "+" : "") + n.toFixed(1) + "R";
  }

  function buildCandlestickSvg(sig) {
    const bars = sig && sig.bars ? sig.bars : [];
    if (!bars.length) {
      return '<div class="brk-chart-empty">暂无 K 线数据</div>';
    }
    const W = 640;
    const H = 372;
    const padL = 12;
    const padR = 54;
    const pTop = 18;
    const pBot = 266;
    const vTop = 286;
    const vBot = 348;
    const plotW = W - padL - padR;

    let minP = Infinity;
    let maxP = -Infinity;
    let maxV = 1;
    bars.forEach((b) => {
      if (b.l < minP) minP = b.l;
      if (b.h > maxP) maxP = b.h;
      if (b.ma20 !== null && b.ma20 < minP) minP = b.ma20;
      if (b.ma20 !== null && b.ma20 > maxP) maxP = b.ma20;
      if (b.v > maxV) maxV = b.v;
    });
    if (sig.initStop) {
      minP = Math.min(minP, sig.initStop);
      maxP = Math.max(maxP, sig.initStop);
    }
    if (sig.railR) maxP = Math.max(maxP, sig.railR);
    if (sig.railS) minP = Math.min(minP, sig.railS);
    if (sig.pivotHigh) maxP = Math.max(maxP, sig.pivotHigh);

    const pPad = Math.max(0.2, (maxP - minP) * 0.08);
    minP -= pPad;
    maxP += pPad;
    const pSpan = Math.max(0.01, maxP - minP);

    const xOf = (i) => padL + ((i + 0.5) / bars.length) * plotW;
    const yOf = (p) => pTop + ((maxP - p) / pSpan) * (pBot - pTop);
    const vYOf = (v) => vBot - (v / maxV) * (vBot - vTop);
    const barW = Math.max(3, Math.min(6.4, (plotW / bars.length) * 0.64));

    /* 网格与右侧刻度 */
    let gridHtml = "";
    const gridSteps = 4;
    for (let g = 0; g <= gridSteps; g++) {
      const val = minP + (pSpan * g) / gridSteps;
      const y = yOf(val);
      gridHtml +=
        '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="var(--chart-grid)" stroke-width="1"/>' +
        '<text x="' + (W - padR + 6) + '" y="' + (y + 3.5).toFixed(1) + '" font-size="10.5" fill="var(--chart-axis)">' + val.toFixed(2) + "</text>";
    }

    /* 形态结构覆盖层 */
    let overlayHtml = "";
    const n = bars.length;
    if (sig.sub === "platform" && sig.railR && sig.railS) {
      const x1 = xOf(12) - barW / 2;
      const x2 = xOf(n - 2) + barW / 2;
      const yR = yOf(sig.railR);
      const yS = yOf(sig.railS);
      overlayHtml +=
        '<rect x="' + x1.toFixed(1) + '" y="' + yR.toFixed(1) + '" width="' + Math.max(4, x2 - x1).toFixed(1) + '" height="' + Math.max(2, yS - yR).toFixed(1) + '" fill="rgba(124,45,54,0.05)"/>' +
        '<line x1="' + x1.toFixed(1) + '" y1="' + yR.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yR.toFixed(1) + '" stroke="#7c2d36" stroke-width="1.1" stroke-dasharray="4 3"/>' +
        '<line x1="' + x1.toFixed(1) + '" y1="' + yS.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yS.toFixed(1) + '" stroke="#3e5c6e" stroke-width="1.1" stroke-dasharray="4 3"/>' +
        '<text x="' + (x1 + 4).toFixed(1) + '" y="' + (yR - 4).toFixed(1) + '" font-size="10" font-weight="600" fill="#7c2d36">上轨 R ' + sig.railR.toFixed(2) + "</text>" +
        '<text x="' + (x1 + 4).toFixed(1) + '" y="' + (yS + 11).toFixed(1) + '" font-size="10" font-weight="600" fill="#3e5c6e">下轨 S ' + sig.railS.toFixed(2) + "</text>";
      /* 尾部 6 根收敛高亮 */
      const cx1 = xOf(n - 7) - barW / 2;
      const cx2 = xOf(n - 2) + barW / 2;
      overlayHtml +=
        '<rect x="' + cx1.toFixed(1) + '" y="' + pTop + '" width="' + Math.max(4, cx2 - cx1).toFixed(1) + '" height="' + (pBot - pTop) + '" fill="rgba(181,123,50,0.09)"/>' +
        '<text x="' + ((cx1 + cx2) / 2).toFixed(1) + '" y="' + (pTop + 11) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="#94632c">收敛 6 根</text>';
    } else if (sig.sub === "relay" && sig.pivotHigh) {
      const px1 = xOf(44);
      const yPk = yOf(sig.pivotHigh);
      overlayHtml +=
        '<line x1="' + px1.toFixed(1) + '" y1="' + yPk.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yPk.toFixed(1) + '" stroke="#7c2d36" stroke-width="1.2" stroke-dasharray="4 3"/>' +
        '<text x="' + (px1 + 4).toFixed(1) + '" y="' + (yPk - 4).toFixed(1) + '" font-size="10" font-weight="600" fill="#7c2d36">前高枢轴 ' + sig.pivotHigh.toFixed(2) + "</text>";
      const cx1 = xOf(n - 7) - barW / 2;
      const cx2 = xOf(n - 2) + barW / 2;
      overlayHtml +=
        '<rect x="' + cx1.toFixed(1) + '" y="' + pTop + '" width="' + Math.max(4, cx2 - cx1).toFixed(1) + '" height="' + (pBot - pTop) + '" fill="rgba(181,123,50,0.09)"/>' +
        '<text x="' + ((cx1 + cx2) / 2).toFixed(1) + '" y="' + (pTop + 11) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="#94632c">VCP 压缩</text>';
    } else if (sig.sub === "reversal") {
      const ax1 = xOf(n - 5) - barW / 2;
      const ax2 = xOf(n - 2) + barW / 2;
      overlayHtml +=
        '<rect x="' + ax1.toFixed(1) + '" y="' + pTop + '" width="' + Math.max(4, ax2 - ax1).toFixed(1) + '" height="' + (pBot - pTop) + '" fill="rgba(62,92,110,0.10)"/>' +
        '<text x="' + ((ax1 + ax2) / 2).toFixed(1) + '" y="' + (pTop + 11) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="#3e5c6e">加速急跌 4 根</text>';
    }

    /* 初始止损横线 + 20 日均轨曲线 */
    const yStop = yOf(sig.initStop);
    overlayHtml +=
      '<line x1="' + padL + '" y1="' + yStop.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yStop.toFixed(1) + '" stroke="#b57b32" stroke-width="1.2" stroke-dasharray="3 3"/>' +
      '<rect x="' + (W - padR + 2) + '" y="' + (yStop - 8).toFixed(1) + '" width="50" height="16" rx="3" fill="#b57b32"/>' +
      '<text x="' + (W - padR + 27) + '" y="' + (yStop + 3.5).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">' + sig.initStop.toFixed(2) + "</text>";

    let maPath = "";
    if (sig.sub !== "reversal") {
      bars.forEach((b, i) => {
        if (b.ma20 === null) return;
        const cmd = maPath ? "L" : "M";
        maPath += cmd + xOf(i).toFixed(1) + " " + yOf(b.ma20).toFixed(1) + " ";
      });
    }

    /* K 线实体与成交量柱 */
    let candlesHtml = "";
    let volsHtml = "";
    bars.forEach((b, i) => {
      const cx = xOf(i);
      const isUp = b.c >= b.o;
      const isLast = i === n - 1;
      const col = isUp ? "var(--mkt-up)" : "var(--mkt-down)";
      const yH = yOf(b.h);
      const yL = yOf(b.l);
      const yTop = yOf(Math.max(b.o, b.c));
      const yBot = yOf(Math.min(b.o, b.c));
      const bodyH = Math.max(1.5, yBot - yTop);
      candlesHtml +=
        '<line x1="' + cx.toFixed(1) + '" y1="' + yH.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y2="' + yL.toFixed(1) + '" stroke="' + col + '" stroke-width="1"/>' +
        '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + yTop.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bodyH.toFixed(1) + '" fill="' + (isUp ? col : col) + '" fill-opacity="' + (isLast ? "1" : (isUp ? "0.86" : "0.82")) + '" stroke="' + (isLast ? "#12141a" : "none") + '" stroke-width="' + (isLast ? "0.9" : "0") + '"/>';

      const vy = vYOf(b.v);
      volsHtml +=
        '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + vy.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(1.5, vBot - vy).toFixed(1) + '" fill="' + col + '" fill-opacity="' + (isLast ? "0.95" : "0.36") + '"/>';
    });

    /* 信号日高亮三角标记 */
    const lastX = xOf(n - 1);
    const lastLowY = yOf(bars[n - 1].l);
    const sigArrow =
      '<path d="M' + lastX.toFixed(1) + " " + (lastLowY + 5).toFixed(1) + " L" + (lastX - 4.5).toFixed(1) + " " + (lastLowY + 12).toFixed(1) + " L" + (lastX + 4.5).toFixed(1) + " " + (lastLowY + 12).toFixed(1) + ' Z" fill="#7c2d36"/>';

    /* X 轴日期刻度 */
    const tickIdxs = [0, 18, 36, 54, n - 1];
    let xTicksHtml = "";
    tickIdxs.forEach((idx) => {
      if (!bars[idx]) return;
      xTicksHtml += '<text x="' + xOf(idx).toFixed(1) + '" y="364" text-anchor="middle" font-size="10" fill="var(--chart-axis)">' + bars[idx].date.slice(5) + "</text>";
    });

    return (
      '<svg class="brk-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" data-role="brk-chart-svg">' +
        gridHtml +
        overlayHtml +
        (maPath ? '<path d="' + maPath.trim() + '" fill="none" stroke="#b57b32" stroke-width="1.35" stroke-opacity="0.88"/>' : "") +
        candlesHtml +
        sigArrow +
        '<line x1="' + padL + '" y1="' + (vTop - 6) + '" x2="' + (W - padR) + '" y2="' + (vTop - 6) + '" stroke="var(--border)" stroke-width="1"/>' +
        '<text x="' + padL + '" y="' + (vTop + 4) + '" font-size="9.5" fill="var(--text-muted)">成交量（末根信号日高亮）</text>' +
        volsHtml +
        xTicksHtml +
        '<line class="brk-xhair" data-role="xhair-v" x1="0" y1="' + pTop + '" x2="0" y2="' + vBot + '" stroke="var(--gray-400)" stroke-width="1" stroke-dasharray="3 3" style="display:none;"/>' +
      "</svg>"
    );
  }

  function mount(container, options) {
    const opts = options || {};
    const store = opts.store;
    const BE = window.PPBModules.breakoutEngine;
    let activeTab = opts.activeTab === "holdings" ? "holdings" : "open"; // open（开仓审图） | holdings（持仓管理）
    let selectedCode = null;
    let backContext = opts.backContext || null;
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal"; // normal | stale | empty
    let inlineErr = "";
    let ticketErrMap = {};

    function pickActiveSignal(d) {
      if (!d.signals.length) return null;
      const found = selectedCode ? d.signals.find((s) => s.code === selectedCode) : null;
      if (found) return found;
      selectedCode = d.signals[0].code;
      return d.signals[0];
    }

    function renderOpenTab(d) {
      if (!d.signals.length) {
        return (
          '<div class="brk-calm-empty">' +
            "<strong>今日无需开仓 · 宏观阶段「" + escapeHtml(d.macro.label) + "」</strong>" +
            "<p>" + escapeHtml(d.macro.desc) + "。当前无满足开火条件的开仓信号，可切至「持仓管理」核对在途持仓移动止损与加仓票。</p>" +
          "</div>"
        );
      }

      const sig = pickActiveSignal(d);
      const dec = sig.decision;
      const isAdopted = Boolean(dec && dec.kind === "adopted");
      const isSkipped = Boolean(dec && dec.kind === "skipped");
      const lockedAttr = dec ? " disabled" : "";

      const listHtml = d.signals
        .map((s) => {
          const active = s.code === sig.code;
          const stChip = s.decision && s.decision.kind === "adopted"
            ? '<span class="brk-chip brk-chip--ok">✓ 已采纳</span>'
            : s.decision && s.decision.kind === "skipped"
              ? '<span class="brk-chip brk-chip--muted">已放弃</span>'
              : '<span class="brk-chip brk-chip--pending">待审</span>';
          const subCls = s.sub === "platform" ? "brk-sub--plat" : s.sub === "relay" ? "brk-sub--relay" : "brk-sub--rev";
          return (
            '<button type="button" class="brk-sig-item' + (active ? " is-active" : "") + '" data-sig-code="' + escapeHtml(s.code) + '">' +
              '<div class="brk-sig-top">' +
                '<span class="brk-sub ' + subCls + '">' + escapeHtml(s.subShort) + "</span>" +
                stChip +
              "</div>" +
              '<div class="brk-sig-name"><strong>' + escapeHtml(s.name) + '</strong><span>' + escapeHtml(s.code.replace(/\.(SH|SZ)$/i, "")) + "</span></div>" +
              '<div class="brk-sig-meta">' +
                "<span>收 ¥" + s.entryPrice.toFixed(2) + "</span>" +
                "<span>止损 −" + s.sizing.stopDistPct.toFixed(1) + "%</span>" +
              "</div>" +
            "</button>"
          );
        })
        .join("");

      const tagsHtml = (BE ? BE.VISUAL_TAGS : [])
        .map((t) => {
          const pressed = sig.tags.includes(t.id);
          return '<button type="button" class="brk-vtag' + (t.tone === "warn" ? " brk-vtag--warn" : "") + '" data-vtag="' + escapeHtml(t.id) + '" aria-pressed="' + pressed + '">' + escapeHtml(t.label) + "</button>";
        })
        .join("");

      const actionHtml = isAdopted
        ? '<span class="brk-dec-badge brk-dec-badge--ok" data-role="sig-status">✓ 已采纳 · 已入持仓管理</span>' +
          '<button type="button" class="brk-btn-ghost" data-role="undo-sig">撤销</button>'
        : isSkipped
          ? '<span class="brk-dec-badge brk-dec-badge--muted" data-role="sig-status">已放弃 · 影子追踪</span>' +
            '<button type="button" class="brk-btn-ghost" data-role="undo-sig">撤销</button>'
          : '<button type="button" class="brk-btn-ghost" data-role="skip-sig">放弃</button>' +
            '<button type="button" class="brk-btn-primary" data-role="adopt-sig">采纳生成开仓票</button>';

      const overCash = sig.sizing.estCapital > d.cashPool;

      return (
        '<div class="brk-open-grid">' +
          /* 左栏：今日待审信号队列 */
          '<aside class="brk-rail" aria-label="今日突破信号列表">' +
            '<div class="brk-rail-head">' +
              "<span>今日开火信号 (" + d.signals.length + ")</span>" +
              '<span class="brk-rail-cnt">已采纳 ' + d.adoptedCount + "</span>" +
            "</div>" +
            '<div class="brk-rail-list">' + listHtml + "</div>" +
          "</aside>" +

          /* 中栏：形态结构 K 线图 */
          '<div class="brk-chart-pane">' +
            '<div class="brk-chart-head">' +
              '<div class="brk-chart-title">' +
                "<strong>" + escapeHtml(sig.name) + "</strong>" +
                '<span class="brk-code">' + escapeHtml(sig.code) + "</span>" +
                '<span class="brk-ind-pill">' + escapeHtml(sig.industry) + " · 60日 " + (sig.ind60Pct >= 0 ? "+" : "") + sig.ind60Pct.toFixed(1) + "%</span>" +
              "</div>" +
              '<div class="brk-chart-hover" data-role="chart-hover-info">悬停 K 线查看日线 OHLC 与止损轨</div>' +
            "</div>" +
            '<div class="brk-chart-wrap" data-role="brk-chart-wrap">' +
              buildCandlestickSvg(sig) +
            "</div>" +
            '<div class="brk-chart-foot">' +
              "<span>" + escapeHtml(sig.summaryNote) + "</span>" +
              '<span class="brk-order-rule">' + escapeHtml(sig.orderRule) + "</span>" +
            "</div>" +
          "</div>" +

          /* 右栏：客观指标 + 独立 1R 调仓 + 视觉复核 + 采纳/放弃 */
          '<div class="brk-panel">' +
            '<div class="brk-panel-sec">' +
              '<div class="brk-panel-title">客观结构测量</div>' +
              '<div class="brk-kv-4">' +
                '<div class="brk-kv"><span>信号收盘</span><strong>¥' + sig.entryPrice.toFixed(2) + "</strong></div>" +
                '<div class="brk-kv"><span>初始止损 (' + escapeHtml(sig.stopBasis) + ')</span><strong class="brk-gold">¥' + sig.initStop.toFixed(2) + "</strong></div>" +
                '<div class="brk-kv"><span>每股止损距</span><strong>¥' + sig.sizing.stopDist.toFixed(2) + " (−" + sig.sizing.stopDistPct.toFixed(1) + "%)</strong></div>" +
                '<div class="brk-kv"><span>子策略</span><strong>' + escapeHtml(sig.subLabel) + "</strong></div>" +
              "</div>" +
              '<div class="brk-metric-pills">' +
                sig.metrics.map((m) => '<span class="brk-mpill">' + escapeHtml(m.k) + " <strong>" + escapeHtml(m.v) + "</strong></span>").join("") +
              "</div>" +
            "</div>" +

            '<div class="brk-panel-sec brk-panel-sec--risk">' +
              '<div class="brk-risk-head">' +
                '<span class="brk-panel-title">独立单笔风险（1R 自调）</span>' +
                '<div class="brk-presets">' +
                  '<button type="button" class="brk-pre-btn" data-risk-preset="1000"' + lockedAttr + ">1k</button>" +
                  '<button type="button" class="brk-pre-btn" data-risk-preset="3000"' + lockedAttr + ">3k</button>" +
                  '<button type="button" class="brk-pre-btn" data-risk-preset="5000"' + lockedAttr + ">5k</button>" +
                "</div>" +
              "</div>" +
              '<div class="brk-risk-input-row">' +
                '<label class="brk-risk-lbl">单笔风险 1R<div class="brk-num-box"><span>¥</span><input type="number" min="0" step="500" data-role="risk-input" value="' + sig.riskYuan + '"' + lockedAttr + " /></div></label>" +
              "</div>" +
              '<div class="brk-calc-grid">' +
                '<div class="brk-calc-cell"><span>自动算股数</span><strong data-role="brk-shares">' + sig.sizing.shares.toLocaleString("zh-CN") + " 股</strong></div>" +
                '<div class="brk-calc-cell"><span>预计占用资金</span><strong data-role="brk-capital" class="' + (overCash ? "brk-warn-txt" : "") + '">¥' + fmtMoney(sig.sizing.estCapital) + "</strong></div>" +
                '<div class="brk-calc-cell"><span>整手实际风险</span><strong data-role="brk-actual-risk">¥' + fmtMoney(sig.sizing.actualRisk) + "</strong></div>" +
              "</div>" +
              '<div class="brk-cash-hint" data-role="brk-cash-warn"' + (overCash ? "" : " hidden") + ">⚠ 预计资金超出当前账本可用资金 ¥" + fmtMoney(d.cashPool) + "</div>" +
            "</div>" +

            '<div class="brk-panel-sec">' +
              '<div class="brk-panel-title">视觉复核标签（可选 · 留痕归因）</div>' +
              '<div class="brk-vtags">' + tagsHtml + "</div>" +
            "</div>" +

            '<div class="brk-panel-foot">' +
              '<div class="brk-inline-err" data-role="sig-error"' + (inlineErr ? "" : " hidden") + ">" + escapeHtml(inlineErr) + "</div>" +
              '<div class="brk-panel-acts">' + actionHtml + "</div>" +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }

    function renderHoldingsTab(d) {
      const kindMap = {
        stop_exit: { label: "止损平仓", cls: "brk-tk--stop", act: "确认平仓", skip: "跳过", priceLbl: "卖出价", showShares: false },
        add_pos: { label: "释放加仓", cls: "brk-tk--add", act: "确认加仓", skip: "跳过", priceLbl: "加仓价", showShares: true },
        open_buy: { label: "待成交开仓", cls: "brk-tk--open", act: "确认开仓", skip: "未成交作废", priceLbl: "成交价", showShares: true },
        bigk_half: { label: "大 K 确认", cls: "brk-tk--bigk", act: "确认平一半", skip: "忽略持有", priceLbl: "卖出价", showShares: true }
      };

      const tkRowsHtml = d.tickets.length
        ? d.tickets
            .map((tk) => {
              const km = kindMap[tk.kind] || kindMap.open_buy;
              const subLbl = (BE && BE.SUB_STRATEGIES[tk.sub]) ? BE.SUB_STRATEGIES[tk.sub].short : tk.sub;
              const isExec = tk.status === "executed";
              const isSkip = tk.status === "skipped";
              const locked = isExec || isSkip ? " disabled" : "";
              const priceVal = isExec && tk.execSnapshot ? tk.execSnapshot.fillPrice : tk.refPrice;
              const sharesVal = isExec && tk.execSnapshot ? tk.execSnapshot.shares : tk.shares;
              const tkErr = ticketErrMap[tk.id] || "";

              let actCell = "";
              if (isExec) {
                const doneExtra = tk.execSnapshot && tk.execSnapshot.realizedR !== undefined
                  ? (" · " + fmtSignedR(tk.execSnapshot.realizedR))
                  : "";
                actCell =
                  '<span class="brk-row-acts">' +
                    '<span class="brk-done-txt">✓ 已确认' + doneExtra + "</span>" +
                    '<button type="button" class="brk-btn-ghost brk-btn-sm" data-tk-undo="' + escapeHtml(tk.id) + '">撤销</button>' +
                  "</span>";
              } else if (isSkip) {
                actCell =
                  '<span class="brk-row-acts">' +
                    '<span class="brk-done-txt brk-done-txt--muted">' + (tk.kind === "open_buy" ? "已作废" : "已跳过") + "</span>" +
                    '<button type="button" class="brk-btn-ghost brk-btn-sm" data-tk-undo="' + escapeHtml(tk.id) + '">撤销</button>' +
                  "</span>";
              } else {
                actCell =
                  '<span class="brk-row-acts">' +
                    '<button type="button" class="brk-btn-ghost brk-btn-sm" data-tk-skip="' + escapeHtml(tk.id) + '">' + escapeHtml(km.skip) + "</button>" +
                    '<button type="button" class="' + (tk.kind === "stop_exit" ? "brk-btn-danger" : "brk-btn-primary") + ' brk-btn-sm" data-tk-exec="' + escapeHtml(tk.id) + '">' + escapeHtml(km.act) + "</button>" +
                  "</span>";
              }

              return (
                '<tr data-tk-row="' + escapeHtml(tk.id) + '" data-tk-status="' + escapeHtml(tk.status) + '">' +
                  '<td><span class="brk-tk-pill ' + km.cls + '">' + escapeHtml(km.label) + "</span></td>" +
                  '<td class="brk-ellipsis"><strong>' + escapeHtml(tk.name) + '</strong><span class="brk-code">' + escapeHtml(tk.code.replace(/\.(SH|SZ)$/i, "")) + '</span><span class="brk-sub-mini">' + escapeHtml(subLbl) + "</span></td>" +
                  '<td class="brk-ellipsis" title="' + escapeHtml(tk.triggerText) + '">' + escapeHtml(tk.triggerText) + (tkErr ? (' <span class="brk-err-mini">⚠ ' + escapeHtml(tkErr) + "</span>") : "") + "</td>" +
                  '<td class="brk-num">' +
                    '<span class="brk-tk-inputs">' +
                      '<label class="brk-inp-lbl">' + km.priceLbl + '<input type="number" step="0.01" min="0.01" class="brk-inp" data-tk-price="' + escapeHtml(tk.id) + '" value="' + Number(priceVal).toFixed(2) + '"' + locked + " /></label>" +
                      (km.showShares
                        ? '<label class="brk-inp-lbl">股数<input type="number" step="100" min="100" class="brk-inp brk-inp--sh" data-tk-shares="' + escapeHtml(tk.id) + '" value="' + sharesVal + '"' + locked + " /></label>"
                        : '<span class="brk-muted">' + sharesVal.toLocaleString("zh-CN") + " 股</span>") +
                    "</span>" +
                  "</td>" +
                  '<td class="brk-num">' + actCell + "</td>" +
                "</tr>"
              );
            })
            .join("")
        : '<tr><td colspan="5" class="brk-empty">当前无待执行开仓、加仓或平仓票据</td></tr>';

      const holdRowsHtml = d.holdings.length
        ? d.holdings
            .map((h) => {
              const pnlCls = h.pnlAmt >= 0 ? "brk-pos" : "brk-neg";
              const stopCls = h.distStopPct <= 0 ? "brk-pos" : h.distStopPct <= 3 ? "brk-warn-txt" : "";
              const stTag = h.status === "stop_alert"
                ? '<span class="brk-tk-pill brk-tk--stop">触止损线</span>'
                : h.status === "add_ready"
                  ? '<span class="brk-tk-pill brk-tk--add">可释放加仓</span>'
                  : h.bigKAlert
                    ? '<span class="brk-tk-pill brk-tk--bigk">大 K 待核</span>'
                    : h.breakeven
                      ? '<span class="brk-chip brk-chip--ok">已保本</span>'
                      : '<span class="brk-chip brk-chip--muted">持仓中</span>';
              return (
                '<tr data-hold-id="' + escapeHtml(h.id) + '">' +
                  '<td class="brk-ellipsis"><strong>' + escapeHtml(h.name) + '</strong><span class="brk-code">' + escapeHtml(h.code.replace(/\.(SH|SZ)$/i, "")) + "</span></td>" +
                  "<td>" + escapeHtml(h.subShort) + (h.addCount > 0 ? (' <span class="brk-muted">+' + h.addCount + "加</span>") : "") + "</td>" +
                  '<td class="brk-num">' + h.holdDays + " 天</td>" +
                  '<td class="brk-num">' + h.shares.toLocaleString("zh-CN") + "</td>" +
                  '<td class="brk-num">¥' + h.avgCost.toFixed(2) + "</td>" +
                  '<td class="brk-num">¥' + h.curPrice.toFixed(2) + "</td>" +
                  '<td class="brk-num"><strong>¥' + h.curStop.toFixed(2) + "</strong></td>" +
                  '<td class="brk-num ' + stopCls + '">' + (h.distStopPct >= 0 ? "+" : "") + h.distStopPct.toFixed(1) + "%</td>" +
                  '<td class="brk-num ' + pnlCls + '"><strong>' + fmtSignedR(h.pnlR) + "</strong></td>" +
                  "<td>" + stTag + "</td>" +
                "</tr>"
              );
            })
            .join("")
        : '<tr><td colspan="10" class="brk-empty">当前策略 B 无在途持仓（在「开仓审图」采纳并在上方确认开仓后自动入表）</td></tr>';

      return (
        '<div class="brk-hold-stack">' +
          '<div class="brk-section brk-section--tickets">' +
            '<div class="brk-subbar">' +
              "<span><strong>明日待执行票据</strong>（平仓 / 释放加仓 / 大 K 确认 / 开仓审图采纳回填）</span>" +
              "<span>待执行 <strong>" + d.pendingTicketsCount + "</strong> 笔 · 共 " + d.tickets.length + " 笔</span>" +
            "</div>" +
            '<div class="brk-tbl-scroll">' +
              '<table class="brk-table brk-table--fixed" data-role="tickets-table">' +
                "<colgroup>" +
                  '<col style="width:98px;">' +
                  '<col style="width:196px;">' +
                  "<col>" +
                  '<col style="width:244px;">' +
                  '<col style="width:176px;">' +
                "</colgroup>" +
                "<thead><tr>" +
                  "<th>票据类型</th>" +
                  "<th>标的</th>" +
                  "<th>触发依据与机械规则</th>" +
                  '<th class="brk-num">执行价 / 股数</th>' +
                  '<th class="brk-num">回填操作</th>' +
                "</tr></thead>" +
                "<tbody>" + tkRowsHtml + "</tbody>" +
              "</table>" +
            "</div>" +
          "</div>" +

          '<div class="brk-section brk-section--holdings">' +
            '<div class="brk-subbar">' +
              "<span><strong>策略 B 在途持仓</strong>（每笔独立 1R 核算 · 20 日均轨只上移不下移）</span>" +
              '<span>在途 <strong>' + d.holdings.length + "</strong> 只 · 持仓市值 <strong>¥" + fmtMoney(d.totalMv) + '</strong> · 浮盈 <strong class="' + (d.totalPnlAmt >= 0 ? "brk-pos" : "brk-neg") + '">' + (d.totalPnlAmt >= 0 ? "+" : "−") + "¥" + fmtMoney(Math.abs(d.totalPnlAmt)) + " (" + fmtSignedR(d.totalPnlR) + ")</strong></span>" +
            "</div>" +
            '<div class="brk-tbl-scroll">' +
              '<table class="brk-table brk-table--fixed" data-role="holdings-table">' +
                "<colgroup>" +
                  '<col style="width:168px;">' +
                  '<col style="width:88px;">' +
                  '<col style="width:74px;">' +
                  '<col style="width:80px;">' +
                  '<col style="width:84px;">' +
                  '<col style="width:84px;">' +
                  '<col style="width:96px;">' +
                  '<col style="width:80px;">' +
                  '<col style="width:84px;">' +
                  "<col>" +
                "</colgroup>" +
                "<thead><tr>" +
                  "<th>标的</th>" +
                  "<th>子策略</th>" +
                  '<th class="brk-num">持有</th>' +
                  '<th class="brk-num">股数</th>' +
                  '<th class="brk-num">成本价</th>' +
                  '<th class="brk-num">现价</th>' +
                  '<th class="brk-num">移动止损线</th>' +
                  '<th class="brk-num">距止损</th>' +
                  '<th class="brk-num">浮盈(R)</th>' +
                  "<th>状态</th>" +
                "</tr></thead>" +
                "<tbody>" + holdRowsHtml + "</tbody>" +
              "</table>" +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }

    function bindChartHover(sig) {
      const wrap = container.querySelector('[data-role="brk-chart-wrap"]');
      const svg = container.querySelector('[data-role="brk-chart-svg"]');
      const xh = container.querySelector('[data-role="xhair-v"]');
      const info = container.querySelector('[data-role="chart-hover-info"]');
      if (!wrap || !svg || !sig || !sig.bars || !sig.bars.length) return;
      const bars = sig.bars;
      const padL = 12;
      const padR = 54;
      const W = 640;
      const plotW = W - padL - padR;

      svg.addEventListener("mousemove", (e) => {
        const rect = svg.getBoundingClientRect();
        if (!rect.width) return;
        const sx = ((e.clientX - rect.left) / rect.width) * W;
        const rel = (sx - padL) / plotW;
        const idx = Math.max(0, Math.min(bars.length - 1, Math.floor(rel * bars.length)));
        const b = bars[idx];
        const cx = padL + ((idx + 0.5) / bars.length) * plotW;
        if (xh) {
          xh.setAttribute("x1", cx.toFixed(1));
          xh.setAttribute("x2", cx.toFixed(1));
          xh.style.display = "";
        }
        if (info && b) {
          info.textContent =
            b.date + "  开 " + b.o.toFixed(2) + "  高 " + b.h.toFixed(2) + "  低 " + b.l.toFixed(2) + "  收 " + b.c.toFixed(2) +
            (b.ma20 !== null ? ("  轨 " + b.ma20.toFixed(2)) : "");
        }
      });
      svg.addEventListener("mouseleave", () => {
        if (xh) xh.style.display = "none";
        if (info) info.textContent = "悬停 K 线查看日线 OHLC 与止损轨";
      });
    }

    function render() {
      if (!store) {
        container.innerHTML = "";
        return;
      }
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";
      const d = store.compute();

      const CB = window.PPBModules && window.PPBModules.contextBar;
      const backBarHtml = backContext && CB
        ? CB.renderBarHtml(backContext, {
            isAbs,
            defaultLabelExample: "← 返回工作台",
            defaultLabelAbstract: "← 返回 01 工作台"
          })
        : "";

      const openBadge = d.pendingSignalCount > 0
        ? '<span class="brk-tab-badge">待审 ' + d.pendingSignalCount + "</span>"
        : d.adoptedCount > 0
          ? '<span class="brk-tab-badge brk-tab-badge--ok">已采 ' + d.adoptedCount + "</span>"
          : '<span class="brk-tab-badge brk-tab-badge--muted">静默</span>';

      const holdBadge = d.pendingTicketsCount > 0
        ? '<span class="brk-tab-badge brk-tab-badge--alert">待办 ' + d.pendingTicketsCount + "</span>"
        : '<span class="brk-tab-badge brk-tab-badge--muted">' + d.holdings.length + " 只</span>";

      const firePillsHtml = d.subStrategies
        .map((s) =>
          '<span class="brk-fire-pill' + (s.fired ? " is-fired" : "") + '">' +
            '<span class="brk-fire-dot"></span>' +
            escapeHtml(s.label) + " · " + (s.fired ? "开火" : "静默") +
          "</span>"
        )
        .join("");

      const macroBtnsHtml = (BE ? BE.MACRO_STAGES : [])
        .map((m) =>
          '<button type="button" class="brk-mstage-btn" data-macro-stage="' + escapeHtml(m.id) + '" aria-pressed="' + (d.macro.id === m.id) + '">' + escapeHtml(m.label) + "</button>"
        )
        .join("");

      const bodyHtml = isEmpty
        ? '<div class="brk-calm-empty"><strong>冷启动空态</strong><p>接入日终行情后自动判定沪深 300 宏观阶段、筛出三栖突破信号并滚动在途持仓移动止损线。</p></div>'
        : activeTab === "holdings"
          ? renderHoldingsTab(d)
          : renderOpenTab(d);

      container.innerHTML =
        '<div class="brk-wrap" data-stale="' + (isStale ? "true" : "false") + '">' +
          backBarHtml +
          '<div class="brk-head">' +
            '<div class="brk-tabs" role="tablist">' +
              '<button type="button" class="brk-tab" role="tab" data-brk-tab="open" aria-selected="' + (activeTab === "open") + '">' +
                "<span>" + (isAbs ? "开仓形态审图" : "开仓审图") + "</span>" +
                openBadge +
              "</button>" +
              '<button type="button" class="brk-tab" role="tab" data-brk-tab="holdings" aria-selected="' + (activeTab === "holdings") + '">' +
                "<span>" + (isAbs ? "持仓与执行票" : "持仓管理") + "</span>" +
                holdBadge +
              "</button>" +
            "</div>" +
            '<div class="brk-head-right">' +
              '<span class="brk-stat">可用资金 <strong>¥' + (isEmpty ? "—" : fmtMoney(d.cashPool)) + "</strong></span>" +
              '<span class="brk-sep"></span>' +
              '<span class="brk-stat">今日采纳 <strong>' + (isEmpty ? "—" : (d.adoptedCount + " 只 / ¥" + fmtMoney(d.adoptedCapitalTotal))) + "</strong></span>" +
              '<span class="brk-sep"></span>' +
              '<span class="brk-stat">在途浮盈 <strong class="' + (d.totalPnlAmt >= 0 ? "brk-pos" : "brk-neg") + '">' + (isEmpty ? "—" : fmtSignedR(d.totalPnlR)) + "</strong></span>" +
            "</div>" +
          "</div>" +
          '<div class="brk-macro-bar">' +
            '<div class="brk-macro-left">' +
              '<span class="brk-macro-lbl">沪深 300 阶段</span>' +
              '<span class="brk-macro-stage" data-role="macro-stage-label">' + escapeHtml(d.macro.label) + "</span>" +
              '<div class="brk-fire-list">' + firePillsHtml + "</div>" +
            "</div>" +
            '<div class="brk-macro-right" title="切换演示大盘阶段，实时预览三子策略开火/静默门控">' +
              '<span class="brk-macro-switch-lbl">模拟阶段</span>' +
              '<div class="brk-seg" role="group" aria-label="模拟大盘阶段">' + macroBtnsHtml + "</div>" +
            "</div>" +
          "</div>" +
          '<div class="brk-body">' + bodyHtml + "</div>" +
        "</div>";

      /* 绑定顶栏与返航事件 */
      const backBtn = container.querySelector('[data-role="back-btn"]');
      if (backBtn) backBtn.addEventListener("click", () => { if (opts.onBack) opts.onBack(); });

      container.querySelectorAll("[data-brk-tab]").forEach((b) => {
        b.addEventListener("click", () => {
          activeTab = b.getAttribute("data-brk-tab");
          inlineErr = "";
          render();
        });
      });

      container.querySelectorAll("[data-macro-stage]").forEach((b) => {
        b.addEventListener("click", () => {
          store.setMacroStage(b.getAttribute("data-macro-stage"));
          inlineErr = "";
          render();
        });
      });

      /* 绑定 Tab 1：开仓审图交互 */
      if (activeTab === "open" && !isEmpty && d.signals.length) {
        const sig = pickActiveSignal(d);
        bindChartHover(sig);

        container.querySelectorAll("[data-sig-code]").forEach((b) => {
          b.addEventListener("click", () => {
            selectedCode = b.getAttribute("data-sig-code");
            inlineErr = "";
            render();
          });
        });

        const riskInp = container.querySelector('[data-role="risk-input"]');
        const shEl = container.querySelector('[data-role="brk-shares"]');
        const capEl = container.querySelector('[data-role="brk-capital"]');
        const actRiskEl = container.querySelector('[data-role="brk-actual-risk"]');
        const cashWarnEl = container.querySelector('[data-role="brk-cash-warn"]');
        const syncLiveSizing = (val) => {
          store.setSignalRisk(sig.code, val);
          const sizing = BE.calcRiskSizing(sig.entryPrice, sig.initStop, val);
          if (shEl) shEl.textContent = sizing.shares.toLocaleString("zh-CN") + " 股";
          if (capEl) {
            capEl.textContent = "¥" + fmtMoney(sizing.estCapital);
            capEl.className = sizing.estCapital > d.cashPool ? "brk-warn-txt" : "";
          }
          if (actRiskEl) actRiskEl.textContent = "¥" + fmtMoney(sizing.actualRisk);
          if (cashWarnEl) cashWarnEl.hidden = !(sizing.estCapital > d.cashPool);
          inlineErr = "";
          const errEl = container.querySelector('[data-role="sig-error"]');
          if (errEl) { errEl.textContent = ""; errEl.hidden = true; }
        };
        if (riskInp) {
          riskInp.addEventListener("input", () => syncLiveSizing(Number(riskInp.value)));
        }

        container.querySelectorAll("[data-risk-preset]").forEach((b) => {
          b.addEventListener("click", () => {
            const v = Number(b.getAttribute("data-risk-preset"));
            if (riskInp) riskInp.value = String(v);
            syncLiveSizing(v);
          });
        });

        container.querySelectorAll("[data-vtag]").forEach((b) => {
          b.addEventListener("click", () => {
            store.toggleVisualTag(sig.code, b.getAttribute("data-vtag"));
            render();
          });
        });

        const adoptBtn = container.querySelector('[data-role="adopt-sig"]');
        if (adoptBtn) {
          adoptBtn.addEventListener("click", () => {
            const res = store.adoptSignal(sig.code);
            if (!res.ok) {
              inlineErr = res.reason || "采纳失败";
              render();
              return;
            }
            inlineErr = "";
            if (opts.onMutate) opts.onMutate("策略 B 已采纳「" + sig.name + "」（1R ¥" + sig.riskYuan + "），已自动生成开仓票送入持仓管理。");
            render();
          });
        }

        const skipBtn = container.querySelector('[data-role="skip-sig"]');
        if (skipBtn) {
          skipBtn.addEventListener("click", () => {
            store.skipSignal(sig.code);
            inlineErr = "";
            if (opts.onMutate) opts.onMutate("策略 B 已放弃「" + sig.name + "」，后台继续滚动机械影子单供评估对照。");
            render();
          });
        }

        const undoSigBtn = container.querySelector('[data-role="undo-sig"]');
        if (undoSigBtn) {
          undoSigBtn.addEventListener("click", () => {
            const res = store.undoSignalDecision(sig.code);
            if (!res.ok) {
              inlineErr = res.reason || "无法撤销";
              render();
              return;
            }
            inlineErr = "";
            render();
          });
        }
      }

      /* 绑定 Tab 2：持仓管理与执行票回填 */
      if (activeTab === "holdings" && !isEmpty) {
        container.querySelectorAll("[data-tk-exec]").forEach((b) => {
          b.addEventListener("click", () => {
            const id = b.getAttribute("data-tk-exec");
            const pEl = container.querySelector('[data-tk-price="' + id + '"]');
            const sEl = container.querySelector('[data-tk-shares="' + id + '"]');
            const res = store.executeTicket(id, {
              fillPrice: pEl ? Number(pEl.value) : undefined,
              shares: sEl ? Number(sEl.value) : undefined
            });
            if (!res.ok) {
              ticketErrMap[id] = res.reason || "执行失败";
              render();
              return;
            }
            delete ticketErrMap[id];
            if (opts.onMutate) opts.onMutate("策略 B 执行票 " + id + " 已确认成交并更新在途持仓。");
            render();
          });
        });

        container.querySelectorAll("[data-tk-skip]").forEach((b) => {
          b.addEventListener("click", () => {
            const id = b.getAttribute("data-tk-skip");
            store.skipTicket(id);
            delete ticketErrMap[id];
            render();
          });
        });

        container.querySelectorAll("[data-tk-undo]").forEach((b) => {
          b.addEventListener("click", () => {
            const id = b.getAttribute("data-tk-undo");
            store.undoTicket(id);
            delete ticketErrMap[id];
            render();
          });
        });
      }
    }

    render();

    return {
      refresh() { render(); },
      setTab(tab) {
        if (tab === "open" || tab === "holdings") {
          activeTab = tab;
          inlineErr = "";
          render();
        }
      },
      setBackContext(ctx) { backContext = ctx || null; render(); },
      setViewMode(m) { viewMode = m || "example"; render(); },
      setMode(m) { mode = m || "normal"; render(); },
      destroy() { container.innerHTML = ""; }
    };
  }

  window.PPBModules.breakoutDeskView = { mount };
})();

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

  const ZOOM_LEVELS = [90, 180, 250];

  function buildCandlestickSvg(sig, winBars, isModal) {
    const fullBars = sig && sig.bars ? sig.bars : [];
    if (!fullBars.length) {
      return '<div class="brk-chart-empty">暂无 K 线数据</div>';
    }
    const targetWin = Math.max(60, Math.min(250, Number(winBars) || 180));
    const offset = Math.max(0, fullBars.length - targetWin);
    const bars = fullBars.slice(offset);
    const n = bars.length;

    const W = isModal ? 1040 : 860;
    const H = isModal ? 490 : 426;
    const padL = 12;
    const padR = 58;
    const pTop = 26;
    const pBot = isModal ? 364 : 312;
    const vTop = isModal ? 384 : 332;
    const vBot = isModal ? 464 : 400;
    const plotW = W - padL - padR;
    const anno = sig.anno || {};

    let minP = Infinity;
    let maxP = -Infinity;
    let maxV = 1;
    bars.forEach((b) => {
      if (b.l < minP) minP = b.l;
      if (b.h > maxP) maxP = b.h;
      if (b.ma20 !== null && b.ma20 !== undefined) {
        if (b.ma20 < minP) minP = b.ma20;
        if (b.ma20 > maxP) maxP = b.ma20;
      }
      if (sig.sub === "relay") {
        if (b.ma60 !== null && b.ma60 !== undefined) {
          if (b.ma60 < minP) minP = b.ma60;
          if (b.ma60 > maxP) maxP = b.ma60;
        }
        if (b.ma120 !== null && b.ma120 !== undefined) {
          if (b.ma120 < minP) minP = b.ma120;
          if (b.ma120 > maxP) maxP = b.ma120;
        }
      }
      if (b.v > maxV) maxV = b.v;
    });
    if (sig.initStop) {
      minP = Math.min(minP, sig.initStop);
      maxP = Math.max(maxP, sig.initStop);
    }
    if (sig.sizing && sig.sizing.limitPrice && !sig.isIceOpen) {
      maxP = Math.max(maxP, sig.sizing.limitPrice);
    }
    if (anno.railR) maxP = Math.max(maxP, anno.railR);
    if (anno.railS) minP = Math.min(minP, anno.railS);
    if (anno.pivotHigh) maxP = Math.max(maxP, anno.pivotHigh);
    if (anno.fitY0) maxP = Math.max(maxP, anno.fitY0);

    const pPad = Math.max(0.2, (maxP - minP) * 0.08);
    minP -= pPad;
    maxP += pPad;
    const pSpan = Math.max(0.01, maxP - minP);

    const xOf = (i) => padL + ((i + 0.5) / n) * plotW;
    const yOf = (p) => pTop + ((maxP - p) / pSpan) * (pBot - pTop);
    const vYOf = (v) => vBot - (v / maxV) * (vBot - vTop);
    const stepX = plotW / n;
    const barW = Math.max(1.8, Math.min(6.4, stepX * 0.68));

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

    /* 形态结构覆盖层 + 精简去重图内参数 */
    let overlayHtml = "";
    let labelLayerHtml = "";
    const hudParts = [];
    if (sig.sub === "platform" && anno.railR && anno.railS) {
      const pStartRaw = anno.platStart !== undefined ? anno.platStart : fullBars.length - 70;
      const pStart = Math.max(0, pStartRaw - offset);
      const x1 = xOf(pStart) - barW / 2;
      const x2 = xOf(n - 2) + barW / 2;
      const yR = yOf(anno.railR);
      const yS = yOf(anno.railS);
      overlayHtml +=
        '<rect x="' + x1.toFixed(1) + '" y="' + yR.toFixed(1) + '" width="' + Math.max(4, x2 - x1).toFixed(1) + '" height="' + Math.max(2, yS - yR).toFixed(1) + '" fill="rgba(124,45,54,0.06)"/>' +
        '<line x1="' + x1.toFixed(1) + '" y1="' + yR.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yR.toFixed(1) + '" stroke="#7c2d36" stroke-width="1.15" stroke-dasharray="4 3"/>' +
        '<line x1="' + x1.toFixed(1) + '" y1="' + yS.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yS.toFixed(1) + '" stroke="#3e5c6e" stroke-width="1.15" stroke-dasharray="4 3"/>';
      labelLayerHtml +=
        '<text x="' + (x1 + 5).toFixed(1) + '" y="' + (yR - 5).toFixed(1) + '" font-size="10.5" font-weight="600" fill="#7c2d36" paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">R ' + anno.railR.toFixed(2) + "</text>" +
        '<text x="' + (x1 + 5).toFixed(1) + '" y="' + (yS + 12).toFixed(1) + '" font-size="10.5" font-weight="600" fill="#3e5c6e" paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">S ' + anno.railS.toFixed(2) + "</text>";
      const cx1 = xOf(n - 7) - barW / 2;
      const cx2 = xOf(n - 2) + barW / 2;
      overlayHtml +=
        '<rect x="' + cx1.toFixed(1) + '" y="' + pTop + '" width="' + Math.max(4, cx2 - cx1).toFixed(1) + '" height="' + (pBot - pTop) + '" fill="rgba(181,123,50,0.10)"/>' +
        '<text x="' + ((cx1 + cx2) / 2).toFixed(1) + '" y="' + (pTop + 12) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="#94632c">收敛 6 根</text>';
      hudParts.push("平台 " + anno.platLen + "根", "宽 " + anno.widthPct + "%", "量 " + anno.volRatio + "×", "实体 " + anno.bodyPct + "%");
    } else if (sig.sub === "relay" && anno.pivotHigh) {
      const pkIdxRaw = anno.pivotIdx !== undefined ? anno.pivotIdx : fullBars.length - 33;
      const pkIdx = Math.max(0, pkIdxRaw - offset);
      const px1 = xOf(pkIdx);
      const yPk = yOf(anno.pivotHigh);
      overlayHtml +=
        '<line x1="' + px1.toFixed(1) + '" y1="' + yPk.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yPk.toFixed(1) + '" stroke="#7c2d36" stroke-width="1.2" stroke-dasharray="4 3"/>' +
        '<text x="' + (px1 - 6).toFixed(1) + '" y="' + (yPk + 3.5).toFixed(1) + '" text-anchor="end" font-size="10.5" font-weight="600" fill="#7c2d36">前高 ' + anno.pivotHigh.toFixed(2) + "</text>";
      if (anno.pbLowIdx !== undefined && anno.pullbackLow) {
        const lIdx = Math.max(0, anno.pbLowIdx - offset);
        const lx = xOf(lIdx);
        const ly = yOf(anno.pullbackLow);
        overlayHtml +=
          '<circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="3.5" fill="#3e5c6e"/>' +
          '<text x="' + (lx + 6).toFixed(1) + '" y="' + (ly + 11).toFixed(1) + '" font-size="10" font-weight="600" fill="#3e5c6e">低点 ' + anno.pullbackLow.toFixed(2) + " (−" + anno.pbDepthPct + "%)</text>";
      }
      const cx1 = xOf(n - 7) - barW / 2;
      const cx2 = xOf(n - 2) + barW / 2;
      overlayHtml +=
        '<rect x="' + cx1.toFixed(1) + '" y="' + pTop + '" width="' + Math.max(4, cx2 - cx1).toFixed(1) + '" height="' + (pBot - pTop) + '" fill="rgba(181,123,50,0.10)"/>' +
        '<text x="' + ((cx1 + cx2) / 2).toFixed(1) + '" y="' + (pTop + 12) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="#94632c">VCP 6 根</text>';
      hudParts.push("整理 " + anno.pbLen + "根", "回撤 −" + anno.pbDepthPct + "%", "波幅 " + anno.trRatio + "×", "量 " + anno.volRatio + "×", "实体 " + anno.bodyPct + "%");
    } else if (sig.sub === "reversal") {
      if (anno.fitStart !== undefined && anno.fitEnd !== undefined && anno.fitY0 && anno.fitY1) {
        const f0 = Math.max(0, anno.fitStart - offset);
        const f1 = Math.max(0, anno.fitEnd - offset);
        const fx0 = xOf(f0);
        const fx1 = xOf(f1);
        const fy0 = yOf(anno.fitY0);
        const fy1 = yOf(anno.fitY1);
        overlayHtml +=
          '<line x1="' + fx0.toFixed(1) + '" y1="' + fy0.toFixed(1) + '" x2="' + fx1.toFixed(1) + '" y2="' + fy1.toFixed(1) + '" stroke="#3e5c6e" stroke-width="1.5" stroke-dasharray="5 3"/>' +
          '<text x="' + ((fx0 + fx1) / 2).toFixed(1) + '" y="' + ((fy0 + fy1) / 2 - 8).toFixed(1) + '" font-size="10.5" font-weight="600" fill="#3e5c6e">回归 ' + anno.downWin + " 根 · R² " + anno.r2 + "</text>";
      }
      const ax1 = xOf(n - 5) - barW / 2;
      const ax2 = xOf(n - 2) + barW / 2;
      overlayHtml +=
        '<rect x="' + ax1.toFixed(1) + '" y="' + pTop + '" width="' + Math.max(6, ax2 - ax1).toFixed(1) + '" height="' + (pBot - pTop) + '" fill="rgba(62,92,110,0.12)"/>' +
        '<text x="' + (ax1 - 5).toFixed(1) + '" y="' + (pTop + 13) + '" text-anchor="end" font-size="10" font-weight="600" fill="#3e5c6e">急跌 4 根 (' + anno.slope4Pct + "%/根)</text>";
      hudParts.push("下跌 " + anno.downWin + "根", "R² " + anno.r2, "加速 " + anno.slope4Pct + "%/根", "实体 " + anno.bodyPct + "%", "量 " + anno.volRatio + "×");
    }

    /* 初始止损线 + 次日限价线（右侧价格轴徽章） */
    const yStop = yOf(sig.initStop);
    overlayHtml +=
      '<line x1="' + padL + '" y1="' + yStop.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yStop.toFixed(1) + '" stroke="#b57b32" stroke-width="1.2" stroke-dasharray="3 3"/>' +
      '<rect x="' + (W - padR + 2) + '" y="' + (yStop - 8).toFixed(1) + '" width="54" height="16" rx="3" fill="#b57b32"/>' +
      '<text x="' + (W - padR + 29) + '" y="' + (yStop + 3.5).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">' + sig.initStop.toFixed(2) + "</text>";

    if (sig.sizing && sig.sizing.limitPrice && !sig.isIceOpen) {
      const yLim = yOf(sig.sizing.limitPrice);
      const yLimBox = Math.abs(yLim - yStop) < 17 ? (yStop - 18) : yLim;
      overlayHtml +=
        '<line x1="' + xOf(Math.max(0, n - 20)).toFixed(1) + '" y1="' + yLim.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yLim.toFixed(1) + '" stroke="#7c2d36" stroke-width="1" stroke-dasharray="2 2" stroke-opacity="0.7"/>' +
        '<rect x="' + (W - padR + 2) + '" y="' + (yLimBox - 8).toFixed(1) + '" width="54" height="16" rx="3" fill="#7c2d36"/>' +
        '<text x="' + (W - padR + 29) + '" y="' + (yLimBox + 3.5).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">' + sig.sizing.limitPrice.toFixed(2) + "</text>";
    }

    function buildMaPath(key) {
      let d = "";
      bars.forEach((b, i) => {
        if (b[key] === null || b[key] === undefined) return;
        d += (d ? "L" : "M") + xOf(i).toFixed(1) + " " + yOf(b[key]).toFixed(1) + " ";
      });
      return d.trim();
    }
    let maLinesHtml = "";
    if (sig.sub !== "reversal") {
      const p20 = buildMaPath("ma20");
      if (p20) maLinesHtml += '<path d="' + p20 + '" fill="none" stroke="#b57b32" stroke-width="1.35" stroke-opacity="0.9"/>';
    }
    if (sig.sub === "relay") {
      const p60 = buildMaPath("ma60");
      const p120 = buildMaPath("ma120");
      if (p60) maLinesHtml += '<path d="' + p60 + '" fill="none" stroke="#3e5c6e" stroke-width="1.2" stroke-opacity="0.8"/>';
      if (p120) maLinesHtml += '<path d="' + p120 + '" fill="none" stroke="#8a9199" stroke-width="1.15" stroke-dasharray="4 3" stroke-opacity="0.75"/>';
    }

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
      const bodyH = Math.max(1.4, yBot - yTop);
      candlesHtml +=
        '<line x1="' + cx.toFixed(1) + '" y1="' + yH.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y2="' + yL.toFixed(1) + '" stroke="' + col + '" stroke-width="0.9"/>' +
        '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + yTop.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bodyH.toFixed(1) + '" fill="' + col + '" fill-opacity="' + (isLast ? "1" : (isUp ? "0.86" : "0.82")) + '" stroke="' + (isLast ? "#12141a" : "none") + '" stroke-width="' + (isLast ? "0.9" : "0") + '"/>';

      const vy = vYOf(b.v);
      volsHtml +=
        '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + vy.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(1.2, vBot - vy).toFixed(1) + '" fill="' + col + '" fill-opacity="' + (isLast ? "0.98" : "0.38") + '"/>';
    });

    const lastX = xOf(n - 1);
    const lastLowY = yOf(bars[n - 1].l);
    const sigArrow =
      '<path d="M' + lastX.toFixed(1) + " " + (lastLowY + 4).toFixed(1) + " L" + (lastX - 4.5).toFixed(1) + " " + (lastLowY + 11).toFixed(1) + " L" + (lastX + 4.5).toFixed(1) + " " + (lastLowY + 11).toFixed(1) + ' Z" fill="#7c2d36"/>';

    const tickCount = 5;
    let xTicksHtml = "";
    for (let k = 0; k <= tickCount; k++) {
      const idx = Math.min(n - 1, Math.round((k * (n - 1)) / tickCount));
      if (!bars[idx]) continue;
      xTicksHtml += '<text x="' + xOf(idx).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="var(--chart-axis)">' + bars[idx].date.slice(5) + "</text>";
    }

    const hudText = hudParts.join("  ·  ");
    const maLegend = sig.sub === "relay"
      ? "MA20(金) / MA60(蓝) / MA120(灰) · 限价(红) / 止损(金)"
      : sig.sub === "platform"
        ? "MA20(金) · 限价(红) / 止损(金)"
        : "回归(蓝) · 限价(红) / 前低止损(金)";

    return (
      '<svg class="brk-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" data-role="' + (isModal ? "brk-modal-svg" : "brk-chart-svg") + '">' +
        gridHtml +
        overlayHtml +
        maLinesHtml +
        candlesHtml +
        labelLayerHtml +
        sigArrow +
        '<text x="' + (padL + 2) + '" y="15" font-size="11" font-weight="600" fill="var(--text-primary)" data-role="' + (isModal ? "modal-hud" : "chart-hud") + '" data-default-hud="' + escapeHtml(hudText) + '">' + escapeHtml(hudText) + "</text>" +
        '<text x="' + (W - padR - 4) + '" y="15" text-anchor="end" font-size="10" fill="var(--text-muted)">' + escapeHtml(maLegend) + "</text>" +
        '<line x1="' + padL + '" y1="' + (vTop - 6) + '" x2="' + (W - padR) + '" y2="' + (vTop - 6) + '" stroke="var(--border)" stroke-width="1"/>' +
        '<text x="' + padL + '" y="' + (vTop + 4) + '" font-size="9.5" fill="var(--text-muted)">成交量</text>' +
        volsHtml +
        xTicksHtml +
        '<line class="brk-xhair" data-role="' + (isModal ? "modal-xhair-v" : "xhair-v") + '" x1="0" y1="' + pTop + '" x2="0" y2="' + vBot + '" stroke="var(--gray-400)" stroke-width="1" stroke-dasharray="3 3" style="display:none;"/>' +
      "</svg>"
    );
  }

  function mount(container, options) {
    const opts = options || {};
    const store = opts.store;
    const BE = window.PPBModules.breakoutEngine;
    let activeTab = opts.activeTab === "holdings" ? "holdings" : "open"; // open（开仓审图） | holdings（持仓管理）
    let selectedCode = null;
    let barWindow = 180; // 默认 180 根，支持缩放到 90 / 180 / 250 根
    let chartModalOpen = false;
    let pendingOnly = false;
    let sigPopoverOpen = false;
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

    function renderCalmNoSignal(d) {
      const m = d.macro;
      const pendingStop = d.tickets.filter((t) => t.status === "pending" && t.kind === "stop_exit").length;
      const pendingAdd = d.tickets.filter((t) => t.status === "pending" && t.kind === "add_pos").length;
      const detailParts = [];
      if (pendingStop) detailParts.push("止损 " + pendingStop);
      if (pendingAdd) detailParts.push("加仓 " + pendingAdd);
      const holdSummary = d.pendingTicketsCount > 0
        ? ("待执行 " + d.pendingTicketsCount + " 笔" + (detailParts.length ? "（" + detailParts.join(" · ") + "）" : ""))
        : "在途持仓无异常触发";

      return (
        '<div class="brk-nosig-wrap" data-role="brk-nosig-view">' +
          '<div class="brk-nosig-hero">' +
            '<span class="brk-nosig-badge">今日空仓静默</span>' +
            '<h3>今日无开仓信号 · 沪深 300 处于「' + escapeHtml(m.label) + "」阶段</h3>" +
            "<p>" + escapeHtml(m.desc) + "。空仓避开弱势与过热窗口是策略 B 控制回撤的核心纪律。</p>" +
          "</div>" +
          '<div class="brk-nosig-cards">' +
            '<div class="brk-nosig-card">' +
              '<div class="brk-nosig-card-title">宏观滤网状态</div>' +
              '<div class="brk-nosig-kv"><span>指数位置</span><strong>' + escapeHtml(m.hsPos || "—") + "</strong></div>" +
              '<div class="brk-nosig-kv"><span>中轨方向</span><strong>' + escapeHtml(m.ma150Dir || "—") + "</strong></div>" +
              '<div class="brk-nosig-kv"><span>子策略开关</span><strong>平台 / 中继 / 反转全静默</strong></div>' +
            "</div>" +
            '<div class="brk-nosig-card">' +
              '<div class="brk-nosig-card-title">在途持仓守护</div>' +
              '<div class="brk-nosig-kv"><span>在途持仓</span><strong>' + d.holdings.length + " 只 · ¥" + fmtMoney(d.totalMv) + "</strong></div>" +
              '<div class="brk-nosig-kv"><span>机械票据</span><strong class="' + (d.pendingTicketsCount > 0 ? "brk-gold" : "") + '">' + escapeHtml(holdSummary) + "</strong></div>" +
              '<div class="brk-nosig-card-foot"><button type="button" class="brk-btn-primary brk-btn-sm" data-role="goto-holdings">前往持仓管理 →</button></div>' +
            "</div>" +
            '<div class="brk-nosig-card">' +
              '<div class="brk-nosig-card-title">策略 B 账本资金</div>' +
              '<div class="brk-nosig-kv"><span>可用现金</span><strong>¥' + fmtMoney(d.cashPool) + "</strong></div>" +
              '<div class="brk-nosig-kv"><span>在途浮盈</span><strong class="' + (d.totalPnlAmt >= 0 ? "brk-pos" : "brk-neg") + '">' + (d.totalPnlAmt >= 0 ? "+" : "−") + "¥" + fmtMoney(Math.abs(d.totalPnlAmt)) + " (" + fmtSignedR(d.totalPnlR) + ")</strong></div>" +
              '<div class="brk-nosig-kv"><span>基准 1R</span><strong>¥' + fmtMoney(d.baseRisk1R) + "（系统设置）</strong></div>" +
            "</div>" +
          "</div>" +
          '<div class="brk-nosig-foot">规则之外不出手 · 在途仓位仍严格按 20 日均轨移动止损与四闸释放加仓执行</div>' +
        "</div>"
      );
    }

    function renderZoomControls(prefix) {
      const isCustom = !ZOOM_LEVELS.includes(barWindow);
      return (
        '<div class="brk-zoom-bar" role="group" aria-label="K线窗口缩放">' +
          (prefix === "modal" && isCustom
            ? '<span class="brk-zoom-cur" data-role="modal-bar-count">' + barWindow + "根</span>"
            : "") +
          ZOOM_LEVELS.map((z) =>
            '<button type="button" class="brk-zoom-btn" data-chart-zoom="' + z + '" aria-pressed="' + (barWindow === z) + '">' + z + "根</button>"
          ).join("") +
          (prefix === "inline"
            ? '<button type="button" class="brk-zoom-btn brk-zoom-btn--expand" data-role="open-chart-modal" title="放大看图（弹窗内支持滚轮缩放）">⤢ 放大</button>'
            : '<button type="button" class="brk-zoom-btn brk-zoom-btn--expand" data-role="close-chart-modal">× 关闭</button>') +
        "</div>"
      );
    }

    function renderOpenTab(d) {
      if (!d.signals.length) {
        return renderCalmNoSignal(d);
      }

      const visibleSignals = pendingOnly ? d.signals.filter((s) => !s.decision) : d.signals;
      const stripSignals = visibleSignals.length ? visibleSignals : d.signals;
      const sig = pickActiveSignal({ signals: stripSignals });
      const dec = sig.decision;
      const isAdopted = Boolean(dec && dec.kind === "adopted");
      const isSkipped = Boolean(dec && dec.kind === "skipped");
      const lockedAttr = dec ? " disabled" : "";

      const stripHtml = stripSignals
        .map((s) => {
          const active = s.code === sig.code;
          let stDot = '<span class="brk-chip brk-chip--pending">待审</span>';
          if (s.decision && s.decision.kind === "adopted") {
            if (s.ticketStatus === "executed") stDot = '<span class="brk-chip brk-chip--ok">已入仓</span>';
            else if (s.isScaled) stDot = '<span class="brk-chip brk-pill-st--gold">缩 ' + s.riskRatioR.toFixed(2).replace(/0$/, "") + "R</span>";
            else stDot = '<span class="brk-chip brk-chip--ok">待开·' + escapeHtml(s.grade) + "</span>";
          } else if (s.decision && s.decision.kind === "skipped") {
            stDot = '<span class="brk-chip brk-chip--muted">放弃</span>';
          }
          const subCls = s.sub === "platform" ? "brk-sub--plat" : s.sub === "relay" ? "brk-sub--relay" : "brk-sub--rev";
          return (
            '<button type="button" class="brk-sig-pill' + (active ? " is-active" : "") + '" data-sig-code="' + escapeHtml(s.code) + '" title="' + escapeHtml(s.name + " " + s.code + " · " + s.industry) + '">' +
              '<span class="brk-sub ' + subCls + '">' + escapeHtml(s.subShort) + "</span>" +
              "<strong>" + escapeHtml(s.name) + "</strong>" +
              stDot +
            "</button>"
          );
        })
        .join("");

      const popoverHtml = sigPopoverOpen
        ? '<div class="brk-sig-popover" data-role="brk-sig-popover">' +
            '<div class="brk-pop-head">' +
              "<span>今日全部突破信号（" + d.signals.length + " 只 · 待审 " + d.pendingSignalCount + " 只）</span>" +
              '<button type="button" class="brk-btn-ghost brk-btn-xs" data-role="close-sig-popover">关闭</button>' +
            "</div>" +
            '<div class="brk-pop-grid">' +
              d.signals.map((s) => {
                const active = s.code === sig.code;
                const subCls = s.sub === "platform" ? "brk-sub--plat" : s.sub === "relay" ? "brk-sub--relay" : "brk-sub--rev";
                const stTxt = s.decision
                  ? s.decision.kind === "adopted"
                    ? (s.isScaled ? ("缩配 " + s.riskRatioR.toFixed(2) + "R") : ("拟开 · " + s.grade + "级"))
                    : "已放弃"
                  : "待审";
                return (
                  '<button type="button" class="brk-pop-item' + (active ? " is-active" : "") + '" data-pop-code="' + escapeHtml(s.code) + '">' +
                    '<div class="brk-pop-top">' +
                      '<span class="brk-sub ' + subCls + '">' + escapeHtml(s.subShort) + "</span>" +
                      "<strong>" + escapeHtml(s.name) + "</strong>" +
                      '<span class="brk-pop-code">' + escapeHtml(s.code.replace(/\.(SH|SZ)$/i, "")) + "</span>" +
                    "</div>" +
                    '<div class="brk-pop-meta">' +
                      "<span>" + escapeHtml(s.industry) + " · 止损 −" + s.sizing.stopDistPct.toFixed(1) + "%</span>" +
                      '<span class="brk-pop-st">' + escapeHtml(stTxt) + "</span>" +
                    "</div>" +
                  "</button>"
                );
              }).join("") +
            "</div>" +
          "</div>"
        : "";

      const tagsHtml = (d.visualTags || [])
        .map((t) => {
          const pressed = sig.tags.includes(t.id);
          return (
            '<button type="button" class="brk-vtag' + (t.tone === "warn" ? " brk-vtag--warn" : "") + '" data-vtag="' + escapeHtml(t.id) + '" data-vtag-desc="' + escapeHtml(t.desc || "") + '" title="' + escapeHtml((t.label || "") + "：" + (t.desc || "")) + '" aria-pressed="' + pressed + '">' +
              escapeHtml(t.label) +
            "</button>"
          );
        })
        .join("");

      const gradeBtnsHtml = (BE && BE.RISK_GRADES ? BE.RISK_GRADES : [])
        .map((g) => {
          const yuan = Math.round((d.baseRisk1R * g.mult) / 100) * 100;
          return (
            '<button type="button" class="brk-grade-btn' + (sig.grade === g.id ? " is-active" : "") + '" data-risk-grade="' + escapeHtml(g.id) + '"' + lockedAttr + ">" +
              "<strong>" + escapeHtml(g.label) + "</strong>" +
              "<span>¥" + fmtMoney(yuan) + "</span>" +
            "</button>"
          );
        })
        .join("");

      let actionHtml = "";
      if (isAdopted) {
        if (sig.ticketStatus === "executed") {
          actionHtml =
            '<span class="brk-dec-badge brk-dec-badge--ok" data-role="sig-status">✓ 已入在途持仓</span>' +
            '<button type="button" class="brk-btn-ghost" data-role="goto-holdings">持仓页</button>';
        } else {
          actionHtml =
            '<span class="brk-dec-badge brk-dec-badge--ok" data-role="sig-status">✓ 已采纳 · 已送持仓页</span>' +
            '<button type="button" class="brk-btn-ghost" data-role="undo-sig">撤销</button>';
        }
      } else if (isSkipped) {
        actionHtml =
          '<span class="brk-dec-badge brk-dec-badge--muted" data-role="sig-status">已放弃 · 影子对照中</span>' +
          '<button type="button" class="brk-btn-ghost" data-role="undo-sig">撤销</button>';
      } else {
        actionHtml =
          '<button type="button" class="brk-btn-ghost" data-role="skip-sig">放弃</button>' +
          '<button type="button" class="brk-btn-primary" data-role="adopt-sig">采纳生成开仓票</button>';
      }

      const overRemCash = !isAdopted && !isSkipped && sig.sizing.estCapital > Math.max(0, d.remainingCash);

      const modalHtml = chartModalOpen
        ? '<div class="brk-modal-mask" data-role="brk-chart-modal">' +
            '<div class="brk-modal-card">' +
              '<div class="brk-chart-head">' +
                '<div class="brk-chart-title">' +
                  "<strong>" + escapeHtml(sig.name) + "</strong>" +
                  '<span class="brk-code">' + escapeHtml(sig.code) + "</span>" +
                  '<span class="brk-ind-pill">' + escapeHtml(sig.industry) + " · 60日 " + (sig.ind60Pct >= 0 ? "+" : "") + sig.ind60Pct.toFixed(1) + "%</span>" +
                  '<span class="brk-modal-hint">滚轮缩放 (60–250根) · 双击复原</span>' +
                "</div>" +
                '<div class="brk-chart-tools">' +
                  renderZoomControls("modal") +
                "</div>" +
              "</div>" +
              '<div class="brk-modal-body" data-role="brk-modal-body">' + buildCandlestickSvg(sig, barWindow, true) + "</div>" +
            "</div>" +
          "</div>"
        : "";

      const activeTagObjs = (d.visualTags || []).filter((t) => sig.tags.includes(t.id));
      const defaultTagDesc = activeTagObjs.length
        ? (activeTagObjs[activeTagObjs.length - 1].label + "：" + (activeTagObjs[activeTagObjs.length - 1].desc || ""))
        : "悬停标签看释义 · 增删与释义在系统设置维护";

      return (
        '<div class="brk-open-shell">' +
          '<div class="brk-sig-strip" aria-label="今日突破信号切换">' +
            '<span class="brk-strip-lbl">今日信号 (' + d.signals.length + ")</span>" +
            '<button type="button" class="brk-strip-arrow" data-strip-scroll="-1" title="向左滚动">‹</button>' +
            '<div class="brk-strip-list" data-role="brk-strip-list">' + stripHtml + "</div>" +
            '<button type="button" class="brk-strip-arrow" data-strip-scroll="1" title="向右滚动">›</button>' +
            '<div class="brk-strip-tools">' +
              '<button type="button" class="brk-strip-tool-btn" data-role="toggle-pending-only" aria-pressed="' + pendingOnly + '" title="仅显示尚未拍板的信号">待审 (' + d.pendingSignalCount + ")</button>" +
              '<button type="button" class="brk-strip-tool-btn" data-role="toggle-all-sigs" aria-expanded="' + sigPopoverOpen + '" title="平铺查看今日全部信号">全部 ▾</button>' +
            "</div>" +
          "</div>" +

          '<div class="brk-open-grid brk-open-grid--wide">' +
            '<div class="brk-chart-pane">' +
              popoverHtml +
              '<div class="brk-chart-head">' +
                '<div class="brk-chart-title">' +
                  "<strong>" + escapeHtml(sig.name) + "</strong>" +
                  '<span class="brk-code">' + escapeHtml(sig.code) + "</span>" +
                  '<span class="brk-ind-pill">' + escapeHtml(sig.industry) + " · 60日 " + (sig.ind60Pct >= 0 ? "+" : "") + sig.ind60Pct.toFixed(1) + "%</span>" +
                "</div>" +
                '<div class="brk-chart-tools">' +
                  renderZoomControls("inline") +
                "</div>" +
              "</div>" +
              '<div class="brk-chart-wrap" data-role="brk-chart-wrap">' +
                buildCandlestickSvg(sig, barWindow, false) +
              "</div>" +
            "</div>" +

            '<div class="brk-panel">' +
              '<div class="brk-panel-sec">' +
                '<div class="brk-panel-title">开仓口径</div>' +
                '<div class="brk-kv-4">' +
                  '<div class="brk-kv"><span>信号收盘</span><strong>¥' + sig.entryPrice.toFixed(2) + "</strong></div>" +
                  '<div class="brk-kv"><span>' + (sig.isIceOpen ? "次日入场 (冰点)" : "次日限价 (+2%)") + '</span><strong class="brk-gold">' + (sig.isIceOpen ? "开盘成交" : ("¥" + sig.sizing.limitPrice.toFixed(2))) + "</strong></div>" +
                  '<div class="brk-kv"><span>初始止损 · ' + escapeHtml(sig.stopBasis.replace(/\s+/g, "")) + "</span><strong>¥" + sig.initStop.toFixed(2) + "</strong></div>" +
                  '<div class="brk-kv"><span>止损空间</span><strong>−' + sig.sizing.stopDistPct.toFixed(1) + "%</strong></div>" +
                "</div>" +
              "</div>" +

              '<div class="brk-panel-sec brk-panel-sec--risk">' +
                '<div class="brk-risk-head">' +
                  '<span class="brk-panel-title">评级定仓</span>' +
                  (sig.isScaled
                    ? '<span class="brk-scale-pill" data-role="sig-scale-pill">缩配 ' + sig.riskRatioR.toFixed(2) + "R · ¥" + fmtMoney(sig.riskYuan) + "</span>"
                    : '<span class="brk-base-hint">基准 1R ¥' + fmtMoney(d.baseRisk1R) + "（系统设置）</span>") +
                "</div>" +
                '<div class="brk-presets brk-presets--grades">' + gradeBtnsHtml + "</div>" +
                '<div class="brk-calc-grid">' +
                  '<div class="brk-calc-cell"><span>建议股数</span><strong data-role="brk-shares">' + sig.sizing.shares.toLocaleString("zh-CN") + " 股</strong></div>" +
                  '<div class="brk-calc-cell"><span>预计资金</span><strong data-role="brk-capital" class="' + (overRemCash ? "brk-warn-txt" : "") + '">¥' + fmtMoney(sig.sizing.estCapital) + "</strong></div>" +
                  '<div class="brk-calc-cell"><span>实际风险</span><strong data-role="brk-actual-risk">¥' + fmtMoney(sig.sizing.actualRisk) + "</strong></div>" +
                "</div>" +
                '<div class="brk-cash-hint" data-role="brk-cash-warn"' + (overRemCash ? "" : " hidden") + ">⚠ 超剩余可用资金 ¥" + fmtMoney(Math.max(0, d.remainingCash)) + "（采纳后可顶栏等比降 R）</div>" +
              "</div>" +

              '<div class="brk-panel-sec">' +
                '<div class="brk-risk-head">' +
                  '<span class="brk-panel-title">把关清单</span>' +
                  '<span class="brk-base-hint">全量默认入影子</span>' +
                "</div>" +
                '<div class="brk-vtags">' + tagsHtml + "</div>" +
                '<div class="brk-tag-desc" data-role="tag-desc-line" data-default-desc="' + escapeHtml(defaultTagDesc) + '">' + escapeHtml(defaultTagDesc) + "</div>" +
              "</div>" +

              '<div class="brk-panel-foot">' +
                '<div class="brk-inline-err" data-role="sig-error"' + (inlineErr ? "" : " hidden") + ">" + escapeHtml(inlineErr) + "</div>" +
                '<div class="brk-panel-acts">' + actionHtml + "</div>" +
              "</div>" +
            "</div>" +
          "</div>" +
          modalHtml +
        "</div>"
      );
    }

    function renderHoldingsTab(d) {
      const kindMap = {
        stop_exit: { label: "止损平仓", cls: "brk-tk--stop", act: "确认平仓", skip: "跳过", priceLbl: "卖出价", showShares: false },
        add_pos: { label: "释放加仓", cls: "brk-tk--add", act: "确认加仓", skip: "跳过", priceLbl: "加仓价", showShares: true },
        open_buy: { label: "待成交开仓", cls: "brk-tk--open", act: "确认开仓", skip: "未成交作废", priceLbl: "成交价", showShares: true }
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
              "<span><strong>明日机械执行票据</strong>（先查开盘 ≤ 止损清仓不加仓 → 否则执行四闸释放加仓 · 严守 T+1）</span>" +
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

    function bindChartHover(sig, isModal) {
      const svg = container.querySelector(isModal ? '[data-role="brk-modal-svg"]' : '[data-role="brk-chart-svg"]');
      const xh = container.querySelector(isModal ? '[data-role="modal-xhair-v"]' : '[data-role="xhair-v"]');
      const hud = container.querySelector(isModal ? '[data-role="modal-hud"]' : '[data-role="chart-hud"]');
      if (!svg || !sig || !sig.bars || !sig.bars.length) return;
      const offset = Math.max(0, sig.bars.length - barWindow);
      const bars = sig.bars.slice(offset);
      const padL = 12;
      const padR = 58;
      const W = isModal ? 1040 : 860;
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
        if (hud && b) {
          hud.textContent =
            b.date + "  开 " + b.o.toFixed(2) + "  高 " + b.h.toFixed(2) + "  低 " + b.l.toFixed(2) + "  收 " + b.c.toFixed(2) +
            (b.ma20 !== null && b.ma20 !== undefined ? ("  MA20 " + b.ma20.toFixed(2)) : "") +
            (sig.sub === "relay" && b.ma60 !== null && b.ma60 !== undefined ? ("  MA60 " + b.ma60.toFixed(2)) : "");
        }
      });
      svg.addEventListener("mouseleave", () => {
        if (xh) xh.style.display = "none";
        if (hud) hud.textContent = hud.getAttribute("data-default-hud") || "";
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

      let headCashActHtml = "";
      if (!isEmpty) {
        if (d.cashShortfall > 0 && d.floorShortfall === 0) {
          headCashActHtml = '<button type="button" class="brk-btn-primary brk-btn-xs" data-role="scale-cash-btn" title="按可用资金等比缩配并同步持仓票（单票严格 ≥0.5R）">等比降 R</button>';
        } else if (d.floorShortfall > 0 && !d.allAtFloor) {
          headCashActHtml =
            '<span class="brk-head-drop-hint" data-role="floor-drop-hint">弃≥' + d.needDropCount + "只</span>" +
            '<button type="button" class="brk-btn-primary brk-btn-xs" data-role="scale-cash-btn" title="全降 0.5R 仍不足，先压至 0.5R 底线再手动放弃较弱标的">降至 0.5R</button>';
        } else if (d.floorShortfall > 0 && d.allAtFloor) {
          headCashActHtml =
            '<span class="brk-head-drop-hint" data-role="floor-drop-hint">0.5R底线·弃≥' + d.needDropCount + "只</span>" +
            (d.isScaled ? '<button type="button" class="brk-btn-ghost brk-btn-xs" data-role="reset-scale-btn">还原原 R</button>' : "");
        } else if (d.isScaled) {
          headCashActHtml = '<button type="button" class="brk-btn-ghost brk-btn-xs" data-role="reset-scale-btn" title="已等比缩配并同步持仓票，点击恢复原始 A/B/C 评级">还原原 R</button>';
        }
      }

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
              '<span class="brk-stat brk-stat--cash" data-role="cash-summary">' +
                (isEmpty
                  ? "可用资金 <strong>—</strong>"
                  : d.cashShortfall > 0
                    ? '资金缺口 <strong class="brk-warn-txt">−¥' + fmtMoney(d.cashShortfall) + "</strong>"
                    : (d.adoptedCount > 0 ? "剩余可用 " : "可用资金 ") + "<strong>¥" + fmtMoney(d.remainingCash) + "</strong>") +
                headCashActHtml +
              "</span>" +
              '<span class="brk-sep"></span>' +
              '<span class="brk-stat" data-role="adopted-summary">拟开 <strong>' + (isEmpty ? "—" : (d.adoptedCount + " 只 · " + d.adoptedRTotal.toFixed(1) + "R / ¥" + fmtMoney(d.adoptedCapitalTotal))) + "</strong></span>" +
              '<span class="brk-sep"></span>' +
              '<span class="brk-stat">放弃 <strong data-role="skipped-count">' + (isEmpty ? "—" : (d.skippedCount + " 只")) + "</strong></span>" +
              '<span class="brk-sep"></span>' +
              '<span class="brk-stat">浮盈 <strong class="' + (d.totalPnlAmt >= 0 ? "brk-pos" : "brk-neg") + '">' + (isEmpty ? "—" : fmtSignedR(d.totalPnlR)) + "</strong></span>" +
            "</div>" +
          "</div>" +
          '<div class="brk-macro-bar">' +
            '<div class="brk-macro-left">' +
              '<span class="brk-macro-lbl">沪深 300 阶段</span>' +
              '<span class="brk-macro-stage" data-role="macro-stage-label">' + escapeHtml(d.macro.label) + "</span>" +
              '<div class="brk-fire-list">' + firePillsHtml + "</div>" +
              (d.softWarnings && d.softWarnings.length
                ? '<span class="brk-soft-warn" data-role="brk-soft-warn">⚠ ' + escapeHtml(d.softWarnings[0]) + "</span>"
                : "") +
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
          chartModalOpen = false;
          inlineErr = "";
          render();
        });
      });

      container.querySelectorAll('[data-role="goto-holdings"]').forEach((b) => {
        b.addEventListener("click", () => {
          activeTab = "holdings";
          chartModalOpen = false;
          sigPopoverOpen = false;
          render();
        });
      });

      const scaleBtn = container.querySelector('[data-role="scale-cash-btn"]');
      if (scaleBtn) {
        scaleBtn.addEventListener("click", () => {
          const res = store.scaleAdoptedToCash();
          if (res.ok && opts.onMutate) {
            opts.onMutate(
              res.floorBreached
                ? ("已全员压至 0.5R 最小底线并同步持仓票，仍缺 ¥" + fmtMoney(res.remainingShortfall) + "，请放弃至少 " + res.needDropCount + " 只较弱信号。")
                : "已按剩余可用资金等比缩配今日拟开仓位（≥0.5R），并同步更新持仓管理待开仓票股数。"
            );
          }
          render();
        });
      }

      const resetScaleBtn = container.querySelector('[data-role="reset-scale-btn"]');
      if (resetScaleBtn) {
        resetScaleBtn.addEventListener("click", () => {
          store.resetAdoptedScale();
          if (opts.onMutate) opts.onMutate("已还原今日拟开信号原始评级 R，并同步恢复持仓管理开仓票股数。");
          render();
        });
      }

      /* 绑定 Tab 1：开仓审图交互 */
      if (activeTab === "open" && !isEmpty && d.signals.length) {
        const visibleSigs = pendingOnly ? d.signals.filter((s) => !s.decision) : d.signals;
        const sig = pickActiveSignal({ signals: visibleSigs.length ? visibleSigs : d.signals });
        bindChartHover(sig, false);
        if (chartModalOpen) bindChartHover(sig, true);

        const stripListEl = container.querySelector('[data-role="brk-strip-list"]');
        if (stripListEl) {
          stripListEl.addEventListener("wheel", (ev) => {
            if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX)) {
              ev.preventDefault();
              stripListEl.scrollLeft += ev.deltaY;
            }
          }, { passive: false });
        }
        container.querySelectorAll("[data-strip-scroll]").forEach((b) => {
          b.addEventListener("click", () => {
            if (!stripListEl) return;
            const dir = Number(b.getAttribute("data-strip-scroll")) || 1;
            stripListEl.scrollBy({ left: dir * 240, behavior: "smooth" });
          });
        });

        const pendingOnlyBtn = container.querySelector('[data-role="toggle-pending-only"]');
        if (pendingOnlyBtn) {
          pendingOnlyBtn.addEventListener("click", () => {
            pendingOnly = !pendingOnly;
            sigPopoverOpen = false;
            render();
          });
        }

        const allSigsBtn = container.querySelector('[data-role="toggle-all-sigs"]');
        if (allSigsBtn) {
          allSigsBtn.addEventListener("click", () => {
            sigPopoverOpen = !sigPopoverOpen;
            render();
          });
        }
        const closePopBtn = container.querySelector('[data-role="close-sig-popover"]');
        if (closePopBtn) {
          closePopBtn.addEventListener("click", () => {
            sigPopoverOpen = false;
            render();
          });
        }
        container.querySelectorAll("[data-pop-code]").forEach((b) => {
          b.addEventListener("click", () => {
            selectedCode = b.getAttribute("data-pop-code");
            pendingOnly = false;
            sigPopoverOpen = false;
            inlineErr = "";
            render();
          });
        });

        container.querySelectorAll("[data-chart-zoom]").forEach((b) => {
          b.addEventListener("click", () => {
            barWindow = Number(b.getAttribute("data-chart-zoom")) || 180;
            render();
          });
        });

        const openModalBtn = container.querySelector('[data-role="open-chart-modal"]');
        if (openModalBtn) {
          openModalBtn.addEventListener("click", () => {
            chartModalOpen = true;
            sigPopoverOpen = false;
            render();
          });
        }
        const closeModalBtn = container.querySelector('[data-role="close-chart-modal"]');
        if (closeModalBtn) {
          closeModalBtn.addEventListener("click", () => {
            chartModalOpen = false;
            render();
          });
        }
        const maskEl = container.querySelector('[data-role="brk-chart-modal"]');
        if (maskEl) {
          maskEl.addEventListener("click", (ev) => {
            if (ev.target === maskEl) {
              chartModalOpen = false;
              render();
            }
          });
        }

        const modalBodyEl = container.querySelector('[data-role="brk-modal-body"]');
        if (modalBodyEl) {
          modalBodyEl.addEventListener("wheel", (ev) => {
            ev.preventDefault();
            const step = ev.deltaY < 0 ? -20 : 20;
            const next = Math.max(60, Math.min(250, barWindow + step));
            if (next !== barWindow) {
              barWindow = next;
              render();
            }
          }, { passive: false });
          modalBodyEl.addEventListener("dblclick", () => {
            if (barWindow !== 180) {
              barWindow = 180;
              render();
            }
          });
        }

        container.querySelectorAll("[data-sig-code]").forEach((b) => {
          b.addEventListener("click", () => {
            selectedCode = b.getAttribute("data-sig-code");
            sigPopoverOpen = false;
            inlineErr = "";
            render();
          });
        });

        container.querySelectorAll("[data-risk-grade]").forEach((b) => {
          b.addEventListener("click", () => {
            const gid = b.getAttribute("data-risk-grade");
            const res = store.setSignalGrade(sig.code, gid);
            if (res.ok) render();
          });
        });

        const tagDescEl = container.querySelector('[data-role="tag-desc-line"]');
        container.querySelectorAll("[data-vtag]").forEach((b) => {
          b.addEventListener("click", () => {
            store.toggleVisualTag(sig.code, b.getAttribute("data-vtag"));
            render();
          });
          b.addEventListener("mouseenter", () => {
            if (tagDescEl) {
              const desc = b.getAttribute("data-vtag-desc") || "";
              tagDescEl.textContent = b.textContent.trim() + "：" + desc;
            }
          });
          b.addEventListener("mouseleave", () => {
            if (tagDescEl) tagDescEl.textContent = tagDescEl.getAttribute("data-default-desc") || "";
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

    const onKeyDown = (ev) => {
      if (ev.key === "Escape") {
        if (chartModalOpen) {
          ev.stopPropagation();
          chartModalOpen = false;
          render();
          return;
        }
        if (sigPopoverOpen) {
          ev.stopPropagation();
          sigPopoverOpen = false;
          render();
          return;
        }
      }
      if (activeTab === "open" && !chartModalOpen && (ev.key === "ArrowLeft" || ev.key === "ArrowRight")) {
        const tag = ev.target && ev.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const pageSec = container.closest(".app-page");
        if (pageSec && pageSec.hidden) return;
        const d = store.compute();
        const list = pendingOnly ? d.signals.filter((s) => !s.decision) : d.signals;
        if (list.length <= 1) return;
        const curIdx = list.findIndex((s) => s.code === selectedCode);
        const step = ev.key === "ArrowRight" ? 1 : -1;
        const nextIdx = (curIdx < 0 ? 0 : curIdx + step + list.length) % list.length;
        selectedCode = list[nextIdx].code;
        render();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);

    render();

    return {
      refresh() { render(); },
      setTab(tab) {
        if (tab === "open" || tab === "holdings") {
          activeTab = tab;
          chartModalOpen = false;
          inlineErr = "";
          render();
        }
      },
      setBackContext(ctx) { backContext = ctx || null; render(); },
      setViewMode(m) { viewMode = m || "example"; render(); },
      setMode(m) { mode = m || "normal"; render(); },
      destroy() {
        document.removeEventListener("keydown", onKeyDown, true);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.breakoutDeskView = { mount };
})();

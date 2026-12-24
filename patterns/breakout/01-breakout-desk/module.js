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
  const HOLD_ZOOM_LEVELS = [60, 120, 250];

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

  /* 在途持仓复盘 K 线图：聚焦持仓期（默认 60 根）· 仅留 2 条主线（成本虚线 + 金色止损线）+ 暖金已锁实盈带 + 底部仓位阶梯 */
  function buildHoldingChartSvg(h, barCount, isModal) {
    const fullBars = h && h.bars ? h.bars : [];
    if (!fullBars.length) {
      return '<div class="brk-calm-empty"><strong>暂无持仓 K 线数据</strong></div>';
    }
    const win = Math.max(30, Math.min(fullBars.length, Number(barCount) || 60));
    const offset = Math.max(0, fullBars.length - win);
    const bars = fullBars.slice(offset);
    const n = bars.length;

    const W = isModal ? 760 : 860;
    const H = isModal ? 500 : 410;
    const padL = 12;
    const padR = 58;
    const pTop = 28;
    const pBot = isModal ? 378 : 302;
    const vTop = pBot + 16;
    const vBot = H - 22;
    const plotW = W - padL - padR;

    let minP = Infinity;
    let maxP = -Infinity;
    let maxV = 1;
    bars.forEach((b) => {
      if (b.l < minP) minP = b.l;
      if (b.h > maxP) maxP = b.h;
      if (b.trail && b.trail < minP) minP = b.trail;
      if (b.v > maxV) maxV = b.v;
    });
    if (h.curStop < minP) minP = h.curStop;
    if (h.avgCost < minP) minP = h.avgCost;
    if (h.avgCost > maxP) maxP = h.avgCost;

    const span = Math.max(0.1, maxP - minP);
    minP -= span * 0.08;
    maxP += span * 0.12;

    const xOf = (i) => padL + ((i + 0.5) / n) * plotW;
    const yOf = (p) => pTop + ((maxP - p) / (maxP - minP)) * (pBot - pTop);
    const vYOf = (v) => vBot - (v / maxV) * (vBot - vTop);
    const barW = Math.max(1.8, Math.min(isModal ? 7.6 : 6.4, (plotW / n) * 0.62));

    const stopTagY = yOf(h.curStop);
    const costTagY = yOf(h.avgCost);
    let gridHtml = "";
    for (let k = 0; k <= 4; k++) {
      const p = minP + ((maxP - minP) * k) / 4;
      const y = yOf(p);
      const hideTick = Math.abs(y - stopTagY) < 13 || Math.abs(y - costTagY) < 13;
      gridHtml +=
        '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="var(--chart-grid)" stroke-width="1"/>' +
        (hideTick ? "" : '<text x="' + (W - padR + 6) + '" y="' + (y + 3.5).toFixed(1) + '" font-size="10" fill="var(--chart-axis)">' + p.toFixed(2) + "</text>");
    }

    /* 极简 2 线 + 1 色带：仅在止损线爬过成本线时铺暖金色「保底实盈区」，彻底对齐 A 股视觉直觉 */
    const avgSeriesFull = h.avgCostSeries || [];
    const shSeriesFull = h.sharesSeries || [];

    let linesHtml = "";
    let ribbonHtml = "";
    let costPath = "";
    let lastCostY = null;
    for (let i = 0; i < n; i++) {
      const tr = bars[i].trail;
      const ac = avgSeriesFull[offset + i];
      if (ac !== null && ac !== undefined) {
        const cx = xOf(i);
        const cy = yOf(ac);
        costPath += (costPath ? " L" : "M") + cx.toFixed(1) + " " + cy.toFixed(1);
        lastCostY = cy;
      }
      if (i > 0 && tr !== null && tr !== undefined && ac !== null && ac !== undefined) {
        const tr0 = bars[i - 1].trail;
        const ac0 = avgSeriesFull[offset + i - 1];
        if (tr0 !== null && tr0 !== undefined && ac0 !== null && ac0 !== undefined && (tr > ac || tr0 > ac0)) {
          const x0 = xOf(i - 1);
          const x1 = xOf(i);
          const top0 = Math.max(tr0, ac0);
          const top1 = Math.max(tr, ac);
          ribbonHtml +=
            '<polygon data-role="locked-ribbon" points="' +
              x0.toFixed(1) + "," + yOf(top0).toFixed(1) + " " +
              x1.toFixed(1) + "," + yOf(top1).toFixed(1) + " " +
              x1.toFixed(1) + "," + yOf(ac).toFixed(1) + " " +
              x0.toFixed(1) + "," + yOf(ac0).toFixed(1) +
            '" fill="rgba(181, 123, 50, 0.20)"/>';
        }
      }
    }
    linesHtml += ribbonHtml;
    if (costPath && lastCostY !== null) {
      costPath += " L" + (W - padR).toFixed(1) + " " + lastCostY.toFixed(1);
      linesHtml += '<path d="' + costPath + '" fill="none" stroke="#7c2d36" stroke-width="1.25" stroke-dasharray="4 3" stroke-opacity="0.72"/>';
    }

    /* 平滑连续移动止损轨 trail */
    let trailPath = "";
    let lastTrailY = null;
    bars.forEach((b, i) => {
      if (b.trail === null || b.trail === undefined) return;
      const x = xOf(i);
      const y = yOf(b.trail);
      trailPath += (trailPath ? " L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
      lastTrailY = y;
    });
    if (trailPath && lastTrailY !== null) {
      trailPath += " L" + (W - padR).toFixed(1) + " " + lastTrailY.toFixed(1);
      linesHtml += '<path d="' + trailPath + '" fill="none" stroke="#b57b32" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>';
    }

    /* 右侧价格轴徽章：当前移动止损 + 持仓成本线 */
    const yStop = yOf(h.curStop);
    const yCost = yOf(h.avgCost);
    const yCostBox = Math.abs(yCost - yStop) < 17 ? (yCost < yStop ? yStop - 18 : yStop + 18) : yCost;
    linesHtml +=
      '<rect x="' + (W - padR + 2) + '" y="' + (yCostBox - 8).toFixed(1) + '" width="54" height="16" rx="3" fill="#7c2d36" fill-opacity="0.88"/>' +
      '<text x="' + (W - padR + 29) + '" y="' + (yCostBox + 3.5).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">' + h.avgCost.toFixed(2) + "</text>" +
      '<rect x="' + (W - padR + 2) + '" y="' + (yStop - 8).toFixed(1) + '" width="54" height="16" rx="3" fill="#b57b32"/>' +
      '<text x="' + (W - padR + 29) + '" y="' + (yStop + 3.5).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">' + h.curStop.toFixed(2) + "</text>";

    /* K 线、成交量与底部仓位变化阶梯轨 */
    let candlesHtml = "";
    let volsHtml = "";
    const abnormalSet = new Set((h.abnormalCandles || []).map((a) => a.idx - offset));
    let maxSh = 0;
    let firstSh = null;
    let lastSh = null;
    bars.forEach((b, i) => {
      const sh = shSeriesFull[offset + i];
      if (sh && sh > maxSh) maxSh = sh;
      if (sh && firstSh === null) firstSh = sh;
      if (sh) lastSh = sh;
      const cx = xOf(i);
      const isUp = b.c >= b.o;
      const isAbn = abnormalSet.has(i);
      const col = isUp ? "var(--mkt-up)" : "var(--mkt-down)";
      const yH = yOf(b.h);
      const yL = yOf(b.l);
      const yTop = yOf(Math.max(b.o, b.c));
      const yBot = yOf(Math.min(b.o, b.c));
      const bodyH = Math.max(1.4, yBot - yTop);
      candlesHtml +=
        '<line x1="' + cx.toFixed(1) + '" y1="' + yH.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y2="' + yL.toFixed(1) + '" stroke="' + col + '" stroke-width="' + (isAbn ? "1.35" : "0.9") + '"/>' +
        '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + yTop.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bodyH.toFixed(1) + '" fill="' + col + '" fill-opacity="' + (isAbn ? "1" : "0.84") + '" stroke="' + (isAbn ? "#94632c" : "none") + '" stroke-width="' + (isAbn ? "1" : "0") + '"/>';
      const vy = vYOf(b.v);
      volsHtml +=
        '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + vy.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(1.2, vBot - vy).toFixed(1) + '" fill="' + col + '" fill-opacity="' + (isAbn ? "0.95" : "0.30") + '"/>';
    });

    /* 底部副图叠加：持仓股数阶梯变化曲线（蓝灰实线 + 轻底填充，直观展示实盈滚仓过程） */
    let posTrackHtml = "";
    if (maxSh > 0) {
      const shYOf = (sh) => vBot - (sh / (maxSh * 1.12)) * (vBot - vTop);
      let pPath = "";
      let pArea = "";
      let firstPx = null;
      let prevPy = null;
      let lastPx = null;
      for (let i = 0; i < n; i++) {
        const sh = shSeriesFull[offset + i];
        if (!sh) continue;
        const px = xOf(i);
        const py = shYOf(sh);
        if (!pPath) {
          pPath = "M" + px.toFixed(1) + " " + py.toFixed(1);
          pArea = "M" + px.toFixed(1) + " " + vBot.toFixed(1) + " L" + px.toFixed(1) + " " + py.toFixed(1);
          firstPx = px;
        } else {
          pPath += " L" + px.toFixed(1) + " " + prevPy.toFixed(1) + " L" + px.toFixed(1) + " " + py.toFixed(1);
          pArea += " L" + px.toFixed(1) + " " + prevPy.toFixed(1) + " L" + px.toFixed(1) + " " + py.toFixed(1);
        }
        prevPy = py;
        lastPx = px;
      }
      if (pPath && firstPx !== null && lastPx !== null) {
        pArea += " L" + lastPx.toFixed(1) + " " + vBot.toFixed(1) + " Z";
        posTrackHtml +=
          '<path d="' + pArea + '" fill="rgba(62, 92, 110, 0.14)"/>' +
          '<path d="' + pPath + '" fill="none" stroke="#3e5c6e" stroke-width="1.6"/>' +
          '<text x="' + (W - padR - 4) + '" y="' + (vTop + 4) + '" text-anchor="end" font-size="9.5" font-weight="600" fill="#3e5c6e">仓位阶梯：' +
            (firstSh ? firstSh.toLocaleString("zh-CN") : "—") + " → " + (lastSh ? lastSh.toLocaleString("zh-CN") : "—") + " 股" +
          "</text>";
      }
    }

    /* 标注层：建仓点、加仓点（带股数增幅）、异常 K 线闪电标 */
    let markersHtml = "";
    const eLocal = (h.entryBarIdx || 0) - offset;
    if (eLocal >= 0 && eLocal < n) {
      const ex = xOf(eLocal);
      const ey = yOf(bars[eLocal].l);
      markersHtml +=
        '<path d="M' + ex.toFixed(1) + " " + (ey + 4).toFixed(1) + " L" + (ex - 4.5).toFixed(1) + " " + (ey + 11).toFixed(1) + " L" + (ex + 4.5).toFixed(1) + " " + (ey + 11).toFixed(1) + ' Z" fill="#7c2d36"/>' +
        '<text x="' + ex.toFixed(1) + '" y="' + (ey + 22).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#7c2d36" paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">建仓 ' + h.firstEntryPrice.toFixed(2) + "</text>";
    }
    const addPts = h.addPoints && h.addPoints.length
      ? h.addPoints
      : (h.addBarIndices || []).map((idx) => ({ idx, shares: null }));
    const addGap = n <= 80 ? 3 : 6;
    let lastAddLabelLocal = -99;
    addPts.forEach((ap) => {
      const aLocal = ap.idx - offset;
      if (aLocal >= 0 && aLocal < n) {
        const ax = xOf(aLocal);
        const ay = yOf(bars[aLocal].l);
        markersHtml +=
          '<path d="M' + ax.toFixed(1) + " " + (ay + 4).toFixed(1) + " L" + (ax - 3.6).toFixed(1) + " " + (ay + 9.5).toFixed(1) + " L" + (ax + 3.6).toFixed(1) + " " + (ay + 9.5).toFixed(1) + ' Z" fill="#94632c"/>';
        if (aLocal - lastAddLabelLocal >= addGap && Math.abs(aLocal - eLocal) >= 3) {
          const addLbl = ap.shares ? ("+" + ap.shares) : "加仓";
          markersHtml +=
            '<text x="' + ax.toFixed(1) + '" y="' + (ay + 19.5).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="#94632c" paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">' + addLbl + "</text>";
          lastAddLabelLocal = aLocal;
        }
      }
    });
    (h.abnormalCandles || []).forEach((ab) => {
      const local = ab.idx - offset;
      if (local < 0 || local >= n) return;
      const ax = xOf(local);
      const ay = Math.max(pTop + 14, yOf(bars[local].h) - 8);
      const anchor = local > n - 12 ? "end" : "middle";
      const tx = local > n - 12 ? ax + 2 : ax;
      const fill = ab.tone === "danger" ? "#9f1239" : "#94632c";
      markersHtml +=
        '<text x="' + tx.toFixed(1) + '" y="' + ay.toFixed(1) + '" text-anchor="' + anchor + '" font-size="10.5" font-weight="700" fill="' + fill + '" paint-order="stroke" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round">⚡ ' + escapeHtml(ab.label) + "</text>";
    });

    const tickCount = 5;
    let xTicksHtml = "";
    for (let k = 0; k <= tickCount; k++) {
      const idx = Math.min(n - 1, Math.round((k * (n - 1)) / tickCount));
      if (!bars[idx]) continue;
      xTicksHtml += '<text x="' + xOf(idx).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="var(--chart-axis)">' + bars[idx].date.slice(5) + "</text>";
    }

    const hudDefault =
      "持有 " + h.holdDays + " 天 · 建仓 ¥" + h.firstEntryPrice.toFixed(2) +
      " · 止损 ¥" + h.curStop.toFixed(2) +
      (h.stopTriggered
        ? (" · 已触止损（触价 ≈+" + h.stopTriggerLockedR.toFixed(2) + "R）")
        : (h.lockedProfitYuan > 0 ? (" · 已锁实盈 +" + h.lockedProfitR.toFixed(2) + "R") : (" · 在险 ¥" + fmtMoney(h.occupiedRiskYuan)))) +
      (h.abnormalCandles && h.abnormalCandles.length ? (" · ⚡ " + h.abnormalCandles[h.abnormalCandles.length - 1].label) : "");
    const legendTxt = "止损线(金) · 成本线(暗红虚) · 金色区 = 止损保底已锁实盈";

    return (
      '<svg class="brk-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" data-role="' + (isModal ? "brk-modal-svg" : "brk-chart-svg") + '">' +
        gridHtml +
        linesHtml +
        candlesHtml +
        markersHtml +
        '<text x="' + (padL + 2) + '" y="15" font-size="11" font-weight="600" fill="var(--text-primary)" data-role="' + (isModal ? "modal-hud" : "chart-hud") + '" data-default-hud="' + escapeHtml(hudDefault) + '">' + escapeHtml(hudDefault) + "</text>" +
        '<text x="' + (W - padR - 4) + '" y="15" text-anchor="end" font-size="10" fill="var(--text-muted)">' + escapeHtml(legendTxt) + "</text>" +
        '<line x1="' + padL + '" y1="' + (vTop - 6) + '" x2="' + (W - padR) + '" y2="' + (vTop - 6) + '" stroke="var(--border)" stroke-width="1"/>' +
        '<text x="' + padL + '" y="' + (vTop + 4) + '" font-size="9.5" fill="var(--text-muted)">成交量 / 仓位变化</text>' +
        volsHtml +
        posTrackHtml +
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
    let holdModalId = null; // 持仓复盘大浮窗当前展示的标的 id（null 表示关闭）
    let holdTodoOnly = false;
    let trimRatio = 0.5;
    let trimNote = "";
    let trimErr = "";
    let askingSkipAddId = null; // 正在就地选择「暂不加仓」原因的加仓票 id
    let skipReasonMap = {}; // { [ticketId]: reasonTagId }
    let skipNoteMap = {}; // { [ticketId]: note }
    let barWindow = 180; // 开仓审图默认 180 根，支持缩放到 90 / 180 / 250 根
    let holdBarWindow = 60; // 持仓复盘图默认聚焦近 60 根（建仓前后+完整持仓期），支持 60 / 120 / 250 根与滚轮缩放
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
          '<div class="brk-nosig-foot">规则之外不出手 · 在途仓位仍严格按 20 日均轨移动止损与释放额度加仓（单票最多加 3 次）执行</div>' +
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

      const gradeBtnsHtml = (d.riskGrades || (BE && BE.RISK_GRADES) || [])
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
                '<input type="text" class="brk-note-inp" data-role="sig-note" maxlength="80" placeholder="主观备注（选填，记入影子复盘）…" value="' + escapeHtml(sig.note || "") + '" />' +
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

    function renderHoldingChartModal(d) {
      if (!holdModalId) return "";
      const list = d.boardHoldings || d.holdings || [];
      const h = list.find((x) => x.id === holdModalId) || list[0];
      if (!h) return "";
      const abnList = h.abnormalCandles || [];
      const latestAbn = abnList.length ? abnList[abnList.length - 1] : null;
      const g = h.fourGates || {};
      const sellSharesPreview = trimRatio >= 0.99
        ? h.shares
        : Math.max(100, Math.min(h.shares, Math.floor((h.shares * trimRatio) / 100) * 100));
      const lockedPositive = h.lockedProfitYuan > 0;
      const riskUsedPct = Math.max(0, 100 - (h.freeRiskPct || 0));
      const pendTrim = h.pendingManualTrim;
      const abnShortMap = { long_upper_shadow: "长上影", heavy_drop: "巨阴", accel_above_upper: "离轨", huge_vol_stall: "滞涨" };

      const switcherHtml = list.map((item) => {
        const active = item.id === h.id;
        const ab = item.abnormalCandles && item.abnormalCandles.length ? item.abnormalCandles[item.abnormalCandles.length - 1] : null;
        return (
          '<button type="button" class="brk-sig-pill' + (active ? " is-active" : "") + '" data-open-hold-modal="' + escapeHtml(item.id) + '">' +
            "<strong>" + escapeHtml(item.name) + "</strong>" +
            (ab ? '<span class="brk-chip brk-pill-st--gold">⚡' + escapeHtml(abnShortMap[ab.kind] || ab.label) + "</span>" : "") +
          "</button>"
        );
      }).join("");

      const planActionHtml = h.shares <= 0
        ? '<div class="brk-abn-calm">该标的今日已清仓结清</div>'
        : h.stopTriggered
          ? '<div class="brk-abn-box brk-abn-box--danger" data-role="stop-triggered-note"><strong>已跌破止损条件单 ¥' + h.curStop.toFixed(2) + "</strong><span>盘中触价锁盈 ≈+¥" + fmtMoney(h.stopTriggerLockedYuan) + " (+" + h.stopTriggerLockedR.toFixed(2) + "R)，请回主屏核对实际卖出价平仓。</span></div>" +
            '<button type="button" class="brk-btn-danger brk-btn-block" data-role="close-hold-modal">回主屏确认止损平仓 →</button>'
          : pendTrim
            ? '<div class="brk-trim-done">' +
                "<span>✓ 已加入主屏减仓待办（" + pendTrim.shares + "股）</span>" +
                '<button type="button" class="brk-btn-ghost brk-btn-xs" data-cancel-trim="' + escapeHtml(pendTrim.id) + '">撤销</button>' +
              "</div>" +
              '<button type="button" class="brk-btn-primary brk-btn-block" data-role="close-hold-modal">返回主屏填实际卖出价 →</button>'
            : '<div class="brk-trim-ratios">' +
                [
                  { v: 1 / 3, lbl: "减 1/3" },
                  { v: 0.5, lbl: "减 1/2" },
                  { v: 1, lbl: "提前全平" }
                ].map((opt) =>
                  '<button type="button" class="brk-pre-btn' + (Math.abs(trimRatio - opt.v) < 0.02 ? " is-active" : "") + '" data-trim-ratio="' + opt.v + '">' + opt.lbl + "</button>"
                ).join("") +
              "</div>" +
              '<input type="text" class="brk-note-inp" data-role="trim-note" maxlength="80" placeholder="减仓备注（选填，记入主观复盘）…" value="' + escapeHtml(trimNote) + '" />' +
              '<button type="button" class="brk-btn-primary brk-btn-block" data-role="plan-trim-btn">加入主屏提前减仓待办（' + sellSharesPreview.toLocaleString("zh-CN") + " 股）</button>";

      const lotBreakdownHtml = (!h.stopTriggered && h.addCount > 0 && h.lotLockedGrossYuan > 0)
        ? '<div class="brk-lock-breakdown" data-role="locked-breakdown">' +
            (h.occupiedRiskYuan > 0
              ? ('<span>盈利批次 <strong>+¥' + fmtMoney(h.lotLockedGrossYuan) + '</strong></span><span>在险加仓 <strong class="brk-warn-txt">−¥' + fmtMoney(h.occupiedRiskYuan) + "</strong></span>")
              : '<span>全仓零在险</span><span>止损覆盖全部批次</span>') +
          "</div>"
        : "";

      const pyramidSecHtml = h.stopTriggered
        ? '<div class="brk-panel-sec brk-panel-sec--risk" data-role="pyramid-card">' +
            '<div class="brk-risk-head">' +
              '<span class="brk-panel-title">条件单止损状态</span>' +
              '<span class="brk-base-hint brk-warn-txt">待平仓</span>' +
            "</div>" +
            '<div class="brk-lock-row">' +
              '<div class="brk-lock-cell">' +
                "<span>触发价 ¥" + h.curStop.toFixed(2) + " 预计锁盈</span>" +
                '<strong class="brk-gold" data-role="locked-profit-val">+¥' + fmtMoney(h.stopTriggerLockedYuan) + " (+" + h.stopTriggerLockedR.toFixed(2) + "R)</strong>" +
              "</div>" +
              '<div class="brk-lock-cell brk-lock-cell--right">' +
                "<span>收盘价口径</span>" +
                '<strong class="' + (h.pnlAmt >= 0 ? "brk-pos" : "brk-neg") + '">+¥' + fmtMoney(h.pnlAmt) + " (" + fmtSignedR(h.pnlR) + ")</strong>" +
              "</div>" +
            "</div>" +
            '<div class="brk-lock-breakdown">已触发平仓信号，停止加仓释放 · 实际盈亏以券商成交价为准</div>' +
          "</div>"
        : '<div class="brk-panel-sec brk-panel-sec--risk" data-role="pyramid-card">' +
            '<div class="brk-risk-head">' +
              '<span class="brk-panel-title">实盈与加仓</span>' +
              '<span class="brk-base-hint">' +
                (!g.underAddCap
                  ? ("已满 " + (h.addCount || 0) + "/" + (h.maxAddCount || 3) + "次")
                  : (g.allPass
                      ? ((h.addCount || 0) + "/" + (h.maxAddCount || 3) + "次 · ✦ 可加 " + g.releasedShares.toLocaleString("zh-CN") + "股")
                      : ((h.addCount || 0) + "/" + (h.maxAddCount || 3) + "次 · 1R ¥" + fmtMoney(h.riskUnitR)))) +
              "</span>" +
            "</div>" +
            '<div class="brk-lock-row">' +
              '<div class="brk-lock-cell">' +
                "<span>" + (lockedPositive ? "止损保底已锁实盈" : "当前在险风险") + "</span>" +
                '<strong class="' + (lockedPositive ? "brk-pos" : "brk-warn-txt") + '" data-role="locked-profit-val">' +
                  (lockedPositive
                    ? ("+¥" + fmtMoney(h.lockedProfitYuan) + " (+" + h.lockedProfitR.toFixed(2) + "R)")
                    : ("¥" + fmtMoney(h.occupiedRiskYuan))) +
                "</strong>" +
              "</div>" +
              '<div class="brk-lock-cell brk-lock-cell--right">' +
                "<span>释放可加风险</span>" +
                '<strong class="brk-gold" data-role="free-risk-val">¥' + fmtMoney(h.freeRiskYuan) + " (" + h.freeRiskR.toFixed(2) + "R)</strong>" +
              "</div>" +
            "</div>" +
            '<div class="brk-risk-bar" title="在险风险占红段，随移动止损上移释放的实盈加仓额度占金段；单票最多加 3 次，总风险恒 ≤ 1R">' +
              '<span class="brk-risk-bar-used" style="width:' + riskUsedPct + '%"></span>' +
              '<span class="brk-risk-bar-free" style="width:' + (h.freeRiskPct || 0) + '%"></span>' +
            "</div>" +
            lotBreakdownHtml +
            '<div class="brk-gates-grid">' +
              '<span class="brk-gate-pill' + (g.breakeven ? " is-pass" : "") + '">' + (g.breakeven ? "✓" : "·") + " 保本闸</span>" +
              '<span class="brk-gate-pill' + (g.denGuard ? " is-pass" : "") + '">' + (g.denGuard ? "✓" : "·") + " 分母≥0.5d₀</span>" +
              '<span class="brk-gate-pill' + (g.belowUpper ? " is-pass" : "") + '">' + (g.belowUpper ? "✓" : "·") + " 昨收<上轨</span>" +
              '<span class="brk-gate-pill' + (g.hasReleasedLot ? " is-pass" : "") + '">' + (g.hasReleasedLot ? "✓" : "·") + " 释放≥1手</span>" +
            "</div>" +
          "</div>";

      const addTk = (h.myTickets || []).find((t) => t.kind === "add_pos") || null;
      const skipReasons = d.addSkipReasons || (BE && BE.ADD_SKIP_REASON_TAGS) || [];
      const curModalSkipReason = addTk ? (skipReasonMap[addTk.id] || (latestAbn && skipReasons.some((r) => r.id === latestAbn.kind) ? latestAbn.kind : (skipReasons[0] ? skipReasons[0].id : "big_yang_accel"))) : "big_yang_accel";
      const curModalSkipNote = addTk ? (skipNoteMap[addTk.id] || "") : "";
      const modalSkipAddHtml = !addTk || h.stopTriggered || addTk.status === "executed"
        ? ""
        : addTk.status === "skipped"
          ? '<div class="brk-skip-add-box" data-role="modal-skip-add-box">' +
              '<span class="brk-muted">' + (addTk.skipCategory === "subjective" ? "已主观暂不加仓" : "已标未成交") + " · <strong>" + escapeHtml(addTk.skipReasonLabel || "已跳过") + "</strong>" + (addTk.skipNote ? ("（" + escapeHtml(addTk.skipNote) + "）") : "") + "</span>" +
              '<button type="button" class="brk-btn-ghost brk-btn-xs" data-tk-undo="' + escapeHtml(addTk.id) + '">撤销</button>' +
            "</div>"
          : '<div class="brk-skip-add-box" data-role="modal-skip-add-box">' +
              '<div class="brk-skip-add-top"><span>待加仓 ' + addTk.shares.toLocaleString("zh-CN") + '股 · 异常可暂不加</span></div>' +
              '<div class="brk-skip-add-row">' +
                '<select class="brk-sel-mini" data-modal-skip-reason="' + escapeHtml(addTk.id) + '">' +
                  skipReasons.map((r) => '<option value="' + escapeHtml(r.id) + '"' + (r.id === curModalSkipReason ? " selected" : "") + ">" + escapeHtml(r.label) + (r.category === "subjective" ? "（主观）" : "（客观）") + "</option>").join("") +
                "</select>" +
                '<button type="button" class="brk-btn-ghost brk-btn-xs" data-modal-skip-add="' + escapeHtml(addTk.id) + '">暂不加仓</button>' +
              "</div>" +
              '<input type="text" class="brk-note-inp" data-modal-skip-note="' + escapeHtml(addTk.id) + '" maxlength="80" placeholder="暂不加仓备注（选填）…" value="' + escapeHtml(curModalSkipNote) + '" />' +
            "</div>";

      return (
        '<div class="brk-modal-mask" data-role="brk-hold-modal">' +
          '<div class="brk-modal-card">' +
            '<div class="brk-chart-head">' +
              '<div class="brk-chart-title">' +
                '<div class="brk-modal-switch">' + switcherHtml + "</div>" +
                '<span class="brk-modal-hint">滚轮缩放 (30–250根) · 双击复原 60根</span>' +
              "</div>" +
              '<div class="brk-chart-tools">' +
                '<div class="brk-zoom-bar" role="group" aria-label="持仓图缩放">' +
                  (!HOLD_ZOOM_LEVELS.includes(holdBarWindow) ? '<span class="brk-zoom-cur" data-role="modal-bar-count">' + holdBarWindow + "根</span>" : "") +
                  HOLD_ZOOM_LEVELS.map((z) =>
                    '<button type="button" class="brk-zoom-btn" data-hold-zoom="' + z + '" aria-pressed="' + (holdBarWindow === z) + '">' + z + "根</button>"
                  ).join("") +
                  '<button type="button" class="brk-zoom-btn brk-zoom-btn--expand" data-role="close-hold-modal">× 关闭</button>' +
                "</div>" +
              "</div>" +
            "</div>" +

            '<div class="brk-hold-modal-grid">' +
              '<div class="brk-modal-body" data-role="brk-modal-body">' +
                buildHoldingChartSvg(h, holdBarWindow, true) +
              "</div>" +

              '<div class="brk-panel brk-panel--modal">' +
                '<div class="brk-panel-sec">' +
                  '<div class="brk-risk-head">' +
                    '<span class="brk-panel-title">' + escapeHtml(h.name) + ' <span class="brk-code">' + escapeHtml(h.code.replace(/\.(SH|SZ)$/i, "")) + "</span></span>" +
                    '<span class="brk-base-hint">' + h.shares.toLocaleString("zh-CN") + "股 · " + h.holdDays + "天</span>" +
                  "</div>" +
                  '<div class="brk-kv-4">' +
                    '<div class="brk-kv"><span>成本 / 现价</span><strong>¥' + h.avgCost.toFixed(2) + " / " + h.curPrice.toFixed(2) + "</strong></div>" +
                    '<div class="brk-kv"><span>浮动盈亏</span><strong class="' + (h.pnlAmt >= 0 ? "brk-pos" : "brk-neg") + '">' + fmtSignedR(h.pnlR) + " (" + (h.pnlPct >= 0 ? "+" : "") + h.pnlPct.toFixed(1) + "%)</strong></div>" +
                    '<div class="brk-kv"><span>移动止损 trail</span><strong class="brk-gold">¥' + h.curStop.toFixed(2) + "</strong></div>" +
                    '<div class="brk-kv"><span>距止损安全垫</span><strong class="' + (h.distStopPct <= 0 ? "brk-warn-txt" : "") + '">' + (h.distStopPct >= 0 ? "+" : "") + h.distStopPct.toFixed(1) + "%</strong></div>" +
                  "</div>" +
                "</div>" +

                pyramidSecHtml +

                '<div class="brk-panel-sec">' +
                  '<div class="brk-risk-head">' +
                    '<span class="brk-panel-title">' + (h.stopTriggered ? "平仓处置" : "异常 K 线与主观持仓干预") + "</span>" +
                    '<span class="brk-base-hint">' + (h.stopTriggered ? "条件单优先" : "减仓 / 暂不加仓") + "</span>" +
                  "</div>" +
                  (!h.stopTriggered
                    ? (latestAbn
                        ? '<div class="brk-abn-box brk-abn-box--' + escapeHtml(latestAbn.tone) + '" data-role="abn-alert"><strong>⚡ ' + escapeHtml(latestAbn.label) + "</strong><span>" + escapeHtml(latestAbn.detail) + "</span></div>"
                        : '<div class="brk-abn-calm">' + (d.abnormalRadarEnabled === false ? "已关闭角标提醒 · 纯视觉看图判断" : "近 3 日无异常 K 线 · 建议继续守条件单") + "</div>")
                    : "") +
                  modalSkipAddHtml +
                  planActionHtml +
                  (trimErr ? '<div class="brk-inline-err">' + escapeHtml(trimErr) + "</div>" : "") +
                "</div>" +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }

    function renderHoldingActionRow(tk, h, addSkipReasons) {
      const isExec = tk.status === "executed";
      const isSkip = tk.status === "skipped";
      const isAskingSkip = tk.kind === "add_pos" && tk.status === "pending" && askingSkipAddId === tk.id;
      const locked = isExec || isSkip ? " disabled" : "";
      const priceVal = isExec && tk.execSnapshot ? tk.execSnapshot.fillPrice : tk.refPrice;
      const sharesVal = isExec && tk.execSnapshot ? tk.execSnapshot.shares : tk.shares;
      const isSellKind = tk.kind === "stop_exit" || tk.kind === "manual_trim";
      const feeRate = isSellKind ? 0.00115 : 0.00015;
      const feeVal = isExec && tk.execSnapshot && tk.execSnapshot.fee !== undefined
        ? Number(tk.execSnapshot.fee)
        : Number(Math.max(1, Number(priceVal) * Number(sharesVal) * feeRate).toFixed(2));
      const tkErr = ticketErrMap[tk.id] || "";
      const reasons = addSkipReasons || (BE && BE.ADD_SKIP_REASON_TAGS) || [];
      const curReason = skipReasonMap[tk.id] || (reasons[0] ? reasons[0].id : "big_yang_accel");

      const kindMeta = {
        stop_exit: { tag: "止损平仓", cls: "brk-tk--stop", priceLbl: "卖", showShInp: false, execBtn: "确认平仓", skipBtn: "未触发", doneLbl: "已平仓", skipLbl: "未触发", danger: true },
        add_pos: { tag: "实盈加仓", cls: "brk-tk--add", priceLbl: "买", showShInp: true, execBtn: "确认加仓", skipBtn: "暂不加", doneLbl: "已加仓", skipLbl: "已暂跳过", danger: false },
        manual_trim: { tag: "提前减仓", cls: "brk-tk--trim", priceLbl: "卖", showShInp: true, execBtn: "确认减仓", skipBtn: "撤销", doneLbl: "已减仓", skipLbl: "已撤销", danger: false }
      }[tk.kind] || { tag: "待办", cls: "brk-tk--open", priceLbl: "价", showShInp: true, execBtn: "确认", skipBtn: "跳过", doneLbl: "已确认", skipLbl: "已跳过", danger: false };

      let descCellHtml = escapeHtml(tk.triggerText) + (tkErr ? (' <span class="brk-err-mini">⚠ ' + escapeHtml(tkErr) + "</span>") : "");
      if (isAskingSkip) {
        const curSkipNote = skipNoteMap[tk.id] || "";
        descCellHtml =
          '<span class="brk-skip-inline">' +
            '<select class="brk-sel-mini brk-sel-inline" data-skip-reason="' + escapeHtml(tk.id) + '">' +
              reasons.map((r) => '<option value="' + escapeHtml(r.id) + '"' + (r.id === curReason ? " selected" : "") + ">" + escapeHtml(r.label) + (r.category === "subjective" ? "（主观）" : "（客观）") + "</option>").join("") +
            "</select>" +
            '<input type="text" class="brk-note-inp brk-note-inline" data-skip-note="' + escapeHtml(tk.id) + '" maxlength="80" placeholder="备注（选填）…" value="' + escapeHtml(curSkipNote) + '" />' +
          "</span>";
      } else if (isSkip && tk.kind === "add_pos" && tk.skipReasonLabel) {
        const badgeCls = tk.skipCategory === "subjective" ? "brk-pill-st--gold" : "brk-chip--muted";
        const badgePrefix = tk.skipCategory === "subjective" ? "主观暂不加 · " : "客观摩擦 · ";
        descCellHtml += ' <span class="brk-chip ' + badgeCls + '" data-role="skip-reason-badge">' + badgePrefix + escapeHtml(tk.skipReasonLabel) + "</span>" +
          (tk.skipNote ? (' <span class="brk-muted" title="' + escapeHtml(tk.skipNote) + '">（' + escapeHtml(tk.skipNote) + "）</span>") : "");
      }

      let actCell = "";
      if (isExec) {
        const doneExtra = tk.execSnapshot && tk.execSnapshot.realizedR !== undefined ? (" · " + fmtSignedR(tk.execSnapshot.realizedR)) : "";
        actCell =
          '<span class="brk-row-acts">' +
            '<span class="brk-done-txt">✓ ' + kindMeta.doneLbl + doneExtra + "</span>" +
            '<button type="button" class="brk-btn-ghost brk-btn-sm" data-tk-undo="' + escapeHtml(tk.id) + '">撤销</button>' +
          "</span>";
      } else if (isSkip) {
        actCell =
          '<span class="brk-row-acts">' +
            '<span class="brk-done-txt brk-done-txt--muted">' + kindMeta.skipLbl + "</span>" +
            '<button type="button" class="brk-btn-ghost brk-btn-sm" data-tk-undo="' + escapeHtml(tk.id) + '">撤销</button>' +
          "</span>";
      } else if (isAskingSkip) {
        actCell =
          '<span class="brk-row-acts">' +
            '<button type="button" class="brk-btn-ghost brk-btn-sm" data-tk-skip-cancel="' + escapeHtml(tk.id) + '">取消</button>' +
            '<button type="button" class="brk-btn-primary brk-btn-sm brk-btn-act" data-tk-skip-confirm="' + escapeHtml(tk.id) + '">确认跳过</button>' +
          "</span>";
      } else {
        const skipAttr = tk.kind === "manual_trim"
          ? ('data-cancel-trim="' + escapeHtml(tk.id) + '"')
          : tk.kind === "add_pos"
            ? ('data-tk-skip-ask="' + escapeHtml(tk.id) + '"')
            : ('data-tk-skip="' + escapeHtml(tk.id) + '"');
        actCell =
          '<span class="brk-row-acts">' +
            '<button type="button" class="brk-btn-ghost brk-btn-sm" ' + skipAttr + ">" + kindMeta.skipBtn + "</button>" +
            '<button type="button" class="' + (kindMeta.danger ? "brk-btn-danger" : "brk-btn-primary") + ' brk-btn-sm brk-btn-act" data-tk-exec="' + escapeHtml(tk.id) + '">' + kindMeta.execBtn + "</button>" +
          "</span>";
      }

      return (
        '<tr class="brk-hold-child" data-tk-row="' + escapeHtml(tk.id) + '" data-tk-kind="' + escapeHtml(tk.kind) + '" data-tk-status="' + escapeHtml(tk.status) + '" data-hold-ref="' + escapeHtml(h.id) + '" data-card-for="' + escapeHtml(h.id) + '">' +
          '<td class="brk-child-tag-cell"><span class="brk-tree-branch" aria-hidden="true">↳</span><span class="brk-tk-pill ' + kindMeta.cls + '">' + kindMeta.tag + "</span></td>" +
          '<td colspan="3" class="brk-ellipsis brk-child-desc" title="' + escapeHtml(tk.triggerText) + '">' + descCellHtml + "</td>" +
          '<td class="brk-num">' +
            (kindMeta.showShInp
              ? '<input type="number" step="100" min="100" class="brk-inp brk-inp--sh" data-tk-shares="' + escapeHtml(tk.id) + '" value="' + sharesVal + '"' + locked + " />"
              : '<span class="brk-muted">' + sharesVal.toLocaleString("zh-CN") + " 股</span>") +
          "</td>" +
          '<td class="brk-num">' +
            '<span class="brk-pf-pair">' +
              '<label class="brk-inp-lbl">' + kindMeta.priceLbl + '<input type="number" step="0.01" min="0.01" class="brk-inp brk-inp--px" data-tk-price="' + escapeHtml(tk.id) + '" data-tk-rate="' + feeRate + '" value="' + Number(priceVal).toFixed(2) + '"' + locked + " /></label>" +
              '<label class="brk-inp-lbl" title="' + (isSellKind ? "卖出总费用（佣金+印花税，默认 0.115%，可改填交割单实收）" : "买入手续费（默认 0.015%，可改填交割单实收）") + '">费<input type="number" step="0.01" min="0" class="brk-inp brk-inp--fee" data-tk-fee="' + escapeHtml(tk.id) + '" value="' + feeVal.toFixed(2) + '"' + locked + " /></label>" +
            "</span>" +
          "</td>" +
          '<td class="brk-num">' + actCell + "</td>" +
        "</tr>"
      );
    }

    function renderHoldingsTab(d) {
      const abnShortMap = { long_upper_shadow: "长上影", heavy_drop: "巨阴", accel_above_upper: "离轨", huge_vol_stall: "滞涨" };
      const allBoard = d.boardHoldings || d.holdings || [];
      const shownBoard = holdTodoOnly
        ? allBoard.filter((h) => (h.needStopUpdate && !h.stopUpdateConfirmed) || h.myTickets.some((t) => t.status === "pending"))
        : allBoard;

      const stopOrderPend = d.pendingStopUpdatesCount + d.tickets.filter((t) => t.kind === "stop_exit" && t.status === "pending").length;
      const addPend = d.tickets.filter((t) => t.kind === "add_pos" && t.status === "pending").length;
      const trimPend = d.tickets.filter((t) => t.kind === "manual_trim" && t.status === "pending").length;
      const openList = d.tickets.filter((t) => t.kind === "open_buy");
      const openPend = openList.filter((t) => t.status === "pending").length;

      const holdRowsHtml = shownBoard.length
        ? shownBoard.map((h, idx) => {
            const subCls = h.sub === "platform" ? "brk-sub--plat" : h.sub === "relay" ? "brk-sub--relay" : "brk-sub--rev";
            const abn = h.abnormalCandles && h.abnormalCandles.length ? h.abnormalCandles[h.abnormalCandles.length - 1] : null;
            const isClosed = h.shares <= 0;
            const lockedPos = h.lockedProfitYuan > 0;

            /* 归集该只股票名下的全部待办/今日留痕子行（紧迫度：平仓 → 改价 → 加仓 → 减仓） */
            const exitTks = h.myTickets.filter((t) => t.kind === "stop_exit");
            const addTks = h.myTickets.filter((t) => t.kind === "add_pos");
            const trimTks = h.myTickets.filter((t) => t.kind === "manual_trim");

            const stopUpdRowHtml = h.needStopUpdate
              ? '<tr class="brk-hold-child" data-stop-upd-row="' + escapeHtml(h.id) + '" data-card-for="' + escapeHtml(h.id) + '">' +
                  '<td class="brk-child-tag-cell"><span class="brk-tree-branch" aria-hidden="true">↳</span><span class="brk-tk-pill brk-tk--upd">条件改价</span></td>' +
                  '<td colspan="3" class="brk-ellipsis brk-child-desc">止损上移 +¥' + h.stopUpdateDelta.toFixed(2) + "</td>" +
                  '<td class="brk-num brk-muted">全仓</td>' +
                  '<td class="brk-num"><span class="brk-muted">' + h.prevBrokerStopPrice.toFixed(2) + ' → </span><strong class="brk-gold">' + h.curStop.toFixed(2) + "</strong></td>" +
                  '<td class="brk-num">' +
                    (h.stopUpdateConfirmed
                      ? '<span class="brk-row-acts"><span class="brk-done-txt">✓ 已改价</span><button type="button" class="brk-btn-ghost brk-btn-sm" data-stop-undo="' + escapeHtml(h.id) + '">撤销</button></span>'
                      : '<span class="brk-row-acts"><button type="button" class="brk-btn-primary brk-btn-sm brk-btn-act" data-stop-confirm="' + escapeHtml(h.id) + '">已改价</button></span>') +
                  "</td>" +
                "</tr>"
              : "";

            const actionRowsHtml =
              exitTks.map((tk) => renderHoldingActionRow(tk, h, d.addSkipReasons)).join("") +
              stopUpdRowHtml +
              addTks.map((tk) => renderHoldingActionRow(tk, h, d.addSkipReasons)).join("") +
              trimTks.map((tk) => renderHoldingActionRow(tk, h, d.addSkipReasons)).join("");

            const hasActions = Boolean(actionRowsHtml);

            return (
              '<tr class="brk-hold-parent' + (isClosed ? " is-closed" : "") + (idx > 0 ? " is-next-group" : "") + '" data-hold-card="' + escapeHtml(h.id) + '">' +
                '<td class="brk-ellipsis">' +
                  '<span class="brk-parent-id">' +
                    '<span class="brk-sub ' + subCls + '">' + escapeHtml(h.subShort) + "</span>" +
                    '<button type="button" class="brk-link-btn brk-hcard-name" data-open-hold-modal="' + escapeHtml(h.id) + '" title="展开持仓复盘大浮窗">' + escapeHtml(h.name) + "</button>" +
                    '<span class="brk-code">' + escapeHtml(h.code.replace(/\.(SH|SZ)$/i, "")) + "</span>" +
                    (abn && !isClosed ? '<span class="brk-chip brk-pill-st--gold">⚡' + escapeHtml(abnShortMap[abn.kind] || abn.label) + "</span>" : "") +
                    (isClosed ? '<span class="brk-chip brk-chip--muted">今日已清仓</span>' : "") +
                  "</span>" +
                "</td>" +
                '<td class="brk-ellipsis">' + (isClosed ? '<span class="brk-muted">0 股</span>' : ("<strong>" + h.shares.toLocaleString("zh-CN") + "股</strong>" + '<span class="brk-muted"> · ' + h.holdDays + "天</span>")) + "</td>" +
                '<td class="brk-num">' + h.avgCost.toFixed(2) + " / <strong>" + h.curPrice.toFixed(2) + "</strong></td>" +
                '<td class="brk-num"><strong class="' + (h.pnlAmt >= 0 ? "brk-pos" : "brk-neg") + '">' + (isClosed ? "—" : fmtSignedR(h.pnlR)) + "</strong></td>" +
                '<td class="brk-num">' + (isClosed ? '<span class="brk-muted">—</span>' : h.stopTriggered ? '<strong class="brk-warn-txt">已触止损</strong>' : ('<strong class="' + (lockedPos ? "brk-gold" : "brk-muted") + '">' + (lockedPos ? ("+" + h.lockedProfitR.toFixed(2) + "R") : ("在险 ¥" + fmtMoney(h.occupiedRiskYuan))) + "</strong>")) + "</td>" +
                '<td class="brk-num"><strong class="brk-gold">¥' + h.curStop.toFixed(2) + "</strong></td>" +
                '<td class="brk-num">' +
                  '<span class="brk-row-acts">' +
                    (!hasActions && !isClosed ? '<span class="brk-base-hint">✓ 守护中</span>' : "") +
                    '<button type="button" class="brk-btn-ghost brk-btn-sm brk-btn-act" data-open-hold-modal="' + escapeHtml(h.id) + '">看图</button>' +
                  "</span>" +
                "</td>" +
              "</tr>" +
              actionRowsHtml
            );
          }).join("")
        : '<tr><td colspan="7" class="brk-empty">暂无匹配在途持仓</td></tr>';

      const holdTableSecHtml =
        '<div class="brk-exec-sec">' +
          '<table class="brk-table brk-table--fixed brk-hold-unified" data-role="brk-hold-table">' +
            "<colgroup>" +
              '<col style="width:236px;">' +
              "<col>" +
              '<col style="width:124px;">' +
              '<col style="width:72px;">' +
              '<col style="width:96px;">' +
              '<col style="width:176px;">' +
              '<col style="width:184px;">' +
            "</colgroup>" +
            "<thead><tr>" +
              "<th>标的</th>" +
              "<th>持仓 / 事项</th>" +
              '<th class="brk-num">成本 / 现价</th>' +
              '<th class="brk-num">浮盈</th>' +
              '<th class="brk-num">实盈 / 股数</th>' +
              '<th class="brk-num">止损 / 实价·费</th>' +
              '<th class="brk-num">操作</th>' +
            "</tr></thead>" +
            "<tbody>" + holdRowsHtml + "</tbody>" +
          "</table>" +
        "</div>";

      /* 下方精简区：首次开仓回写（列宽与上方完全同轴对齐） */
      const openRowsHtml = openList.map((tk) => {
        const subLbl = (BE && BE.SUB_STRATEGIES[tk.sub]) ? BE.SUB_STRATEGIES[tk.sub].short : tk.sub;
        const isExec = tk.status === "executed";
        const isSkip = tk.status === "skipped";
        const locked = isExec || isSkip ? " disabled" : "";
        const priceVal = isExec && tk.execSnapshot ? tk.execSnapshot.fillPrice : tk.refPrice;
        const sharesVal = isExec && tk.execSnapshot ? tk.execSnapshot.shares : tk.shares;
        const feeVal = isExec && tk.execSnapshot && tk.execSnapshot.fee !== undefined
          ? Number(tk.execSnapshot.fee)
          : Number(Math.max(1, Number(priceVal) * Number(sharesVal) * 0.00015).toFixed(2));
        const tkErr = ticketErrMap[tk.id] || "";
        const actCell = isExec
          ? '<span class="brk-row-acts"><span class="brk-done-txt">✓ 已入仓</span><button type="button" class="brk-btn-ghost brk-btn-sm" data-tk-undo="' + escapeHtml(tk.id) + '">撤销</button></span>'
          : isSkip
            ? '<span class="brk-row-acts"><span class="brk-done-txt brk-done-txt--muted">已作废</span><button type="button" class="brk-btn-ghost brk-btn-sm" data-tk-undo="' + escapeHtml(tk.id) + '">撤销</button></span>'
            : '<span class="brk-row-acts"><button type="button" class="brk-btn-ghost brk-btn-sm" data-tk-skip="' + escapeHtml(tk.id) + '">作废</button><button type="button" class="brk-btn-primary brk-btn-sm brk-btn-act" data-tk-exec="' + escapeHtml(tk.id) + '">确认开仓</button></span>';
        return (
          '<tr data-tk-row="' + escapeHtml(tk.id) + '" data-tk-kind="open_buy" data-tk-status="' + escapeHtml(tk.status) + '">' +
            '<td class="brk-ellipsis"><strong>' + escapeHtml(tk.name) + '</strong><span class="brk-code">' + escapeHtml(tk.code.replace(/\.(SH|SZ)$/i, "")) + '</span><span class="brk-sub-mini">' + escapeHtml(subLbl) + "</span></td>" +
            '<td class="brk-ellipsis" title="' + escapeHtml(tk.triggerText) + '">' + escapeHtml(tk.triggerText) + (tkErr ? (' <span class="brk-err-mini">⚠ ' + escapeHtml(tkErr) + "</span>") : "") + "</td>" +
            '<td class="brk-num"><input type="number" step="100" min="100" class="brk-inp brk-inp--sh" data-tk-shares="' + escapeHtml(tk.id) + '" value="' + sharesVal + '"' + locked + " /></td>" +
            '<td class="brk-num">' +
              '<span class="brk-pf-pair">' +
                '<label class="brk-inp-lbl">买<input type="number" step="0.01" min="0.01" class="brk-inp brk-inp--px" data-tk-price="' + escapeHtml(tk.id) + '" data-tk-rate="0.00015" value="' + Number(priceVal).toFixed(2) + '"' + locked + " /></label>" +
                '<label class="brk-inp-lbl" title="买入手续费（默认 0.015%，可改填交割单实收）">费<input type="number" step="0.01" min="0" class="brk-inp brk-inp--fee" data-tk-fee="' + escapeHtml(tk.id) + '" value="' + feeVal.toFixed(2) + '"' + locked + " /></label>" +
              "</span>" +
            "</td>" +
            '<td class="brk-num">' + actCell + "</td>" +
          "</tr>"
        );
      }).join("");

      const openSecHtml = !openList.length
        ? '<div class="brk-exec-sec brk-exec-sec--empty">' +
            '<span class="brk-exec-sec-title"><span class="brk-sec-dot brk-sec-dot--open"></span>首次开仓回写</span>' +
            '<span class="brk-exec-empty-txt">暂无待确认开仓票</span>' +
          "</div>"
        : '<div class="brk-exec-sec">' +
            '<div class="brk-exec-sec-head">' +
              '<span class="brk-exec-sec-title"><span class="brk-sec-dot brk-sec-dot--open"></span><strong>首次开仓回写</strong></span>' +
              '<span class="brk-exec-cnt">' + (openPend > 0 ? ('待办 <strong>' + openPend + "</strong> / " + openList.length) : ('✓ ' + openList.length + " 已处理")) + "</span>" +
            "</div>" +
            '<table class="brk-table brk-table--fixed" data-role="open-buy-table">' +
              "<colgroup>" +
                '<col style="width:236px;">' +
                "<col>" +
                '<col style="width:96px;">' +
                '<col style="width:176px;">' +
                '<col style="width:184px;">' +
              "</colgroup>" +
              "<thead><tr>" +
                "<th>标的</th>" +
                "<th>开仓口径</th>" +
                '<th class="brk-num">股数</th>' +
                '<th class="brk-num">成交价 / 费</th>' +
                '<th class="brk-num">操作</th>' +
              "</tr></thead>" +
              "<tbody>" + openRowsHtml + "</tbody>" +
            "</table>" +
          "</div>";

      return (
        '<div class="brk-open-shell">' +
          '<div class="brk-sig-strip brk-hold-subbar">' +
            '<div class="brk-exec-bar-summary">' +
              "<span>在途 <strong>" + d.holdings.length + " 只 · ¥" + fmtMoney(d.totalMv) + "</strong></span>" +
              '<span class="brk-sep"></span>' +
              '<span>已锁实盈 <strong class="brk-gold">+¥' + fmtMoney(d.totalLockedProfitYuan) + " (+" + d.totalLockedProfitR.toFixed(2) + "R)</strong></span>" +
            "</div>" +
            '<div class="brk-exec-bar-summary">' +
              "<span>条件单 <strong>" + stopOrderPend + "</strong></span>" +
              '<span class="brk-sep"></span>' +
              "<span>加仓 <strong>" + addPend + "</strong></span>" +
              (trimPend > 0 ? ('<span class="brk-sep"></span><span>减仓 <strong>' + trimPend + "</strong></span>") : "") +
              '<span class="brk-sep"></span>' +
              "<span>首开 <strong>" + openPend + "</strong></span>" +
              '<button type="button" class="brk-strip-tool-btn" data-role="toggle-hold-todo" aria-pressed="' + holdTodoOnly + '">仅看待办</button>' +
            "</div>" +
          "</div>" +
          '<div class="brk-exec-scroll" data-role="brk-hold-board">' +
            holdTableSecHtml +
            openSecHtml +
          "</div>" +
          renderHoldingChartModal(d) +
        "</div>"
      );
    }

    function bindChartHover(sig, isModal, winCount, svgWidth) {
      const svg = container.querySelector(isModal ? '[data-role="brk-modal-svg"]' : '[data-role="brk-chart-svg"]');
      const xh = container.querySelector(isModal ? '[data-role="modal-xhair-v"]' : '[data-role="xhair-v"]');
      const hud = container.querySelector(isModal ? '[data-role="modal-hud"]' : '[data-role="chart-hud"]');
      if (!svg || !sig || !sig.bars || !sig.bars.length) return;
      const useWin = Number(winCount) || barWindow;
      const offset = Math.max(0, sig.bars.length - useWin);
      const bars = sig.bars.slice(offset);
      const padL = 12;
      const padR = 58;
      const W = Number(svgWidth) || (isModal ? 1040 : 860);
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
          const isHoldingObj = sig.entryBarIdx !== undefined;
          const shVal = isHoldingObj && sig.sharesSeries ? sig.sharesSeries[offset + idx] : null;
          const acVal = isHoldingObj && sig.avgCostSeries ? sig.avgCostSeries[offset + idx] : null;
          hud.textContent =
            b.date + "  开 " + b.o.toFixed(2) + "  高 " + b.h.toFixed(2) + "  低 " + b.l.toFixed(2) + "  收 " + b.c.toFixed(2) +
            (isHoldingObj
              ? ((acVal ? ("  成本 " + acVal.toFixed(2)) : "") +
                 (b.trail !== null && b.trail !== undefined ? ("  止损 " + b.trail.toFixed(2)) : "") +
                 (shVal ? ("  持仓 " + shVal.toLocaleString("zh-CN") + "股") : ""))
              : ((b.ma20 !== null && b.ma20 !== undefined ? ("  MA20 " + b.ma20.toFixed(2)) : "") +
                 (sig.sub === "relay" && b.ma60 !== null && b.ma60 !== undefined ? ("  MA60 " + b.ma60.toFixed(2)) : "")));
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

      const holdBadge = d.pendingActionsCount > 0
        ? '<span class="brk-tab-badge brk-tab-badge--alert">待办 ' + d.pendingActionsCount + "</span>"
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

      const prevHoldScroll = container.querySelector(".brk-exec-scroll");
      const prevHoldScrollTop = prevHoldScroll ? prevHoldScroll.scrollTop : 0;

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

      const nextHoldScroll = container.querySelector(".brk-exec-scroll");
      if (nextHoldScroll && prevHoldScrollTop > 0) {
        nextHoldScroll.scrollTop = prevHoldScrollTop;
      }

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

      function notifyMutate(msg, action, extra) {
        if (opts.onMutate) {
          opts.onMutate(msg, Object.assign({ action: action || "mutate", data: store.compute() }, extra || {}));
        }
      }

      container.querySelectorAll("[data-macro-stage]").forEach((b) => {
        b.addEventListener("click", () => {
          store.setMacroStage(b.getAttribute("data-macro-stage"));
          chartModalOpen = false;
          inlineErr = "";
          notifyMutate("已切换沪深 300 模拟阶段。", "macro-stage");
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

        const sigNoteInp = container.querySelector('[data-role="sig-note"]');
        if (sigNoteInp) {
          sigNoteInp.addEventListener("input", () => {
            if (store.setSignalNote) store.setSignalNote(sig.code, sigNoteInp.value);
          });
        }

        const adoptBtn = container.querySelector('[data-role="adopt-sig"]');
        if (adoptBtn) {
          adoptBtn.addEventListener("click", () => {
            const noteVal = sigNoteInp ? sigNoteInp.value : "";
            const res = store.adoptSignal(sig.code, { note: noteVal });
            if (!res.ok) {
              inlineErr = res.reason || "采纳失败";
              render();
              return;
            }
            inlineErr = "";
            notifyMutate("策略 B 已采纳「" + sig.name + "」（1R ¥" + sig.riskYuan + "），已自动生成开仓票送入持仓管理。", "adopt");
            render();
          });
        }

        const skipBtn = container.querySelector('[data-role="skip-sig"]');
        if (skipBtn) {
          skipBtn.addEventListener("click", () => {
            const noteVal = sigNoteInp ? sigNoteInp.value : "";
            store.skipSignal(sig.code, { note: noteVal });
            inlineErr = "";
            notifyMutate("策略 B 已放弃「" + sig.name + "」，后台继续滚动机械影子单供评估对照。", "skip");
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
            notifyMutate("已撤销「" + sig.name + "」开仓拍板。", "undo-sig");
            render();
          });
        }
      }

      /* 绑定 Tab 2：持仓管理（按股票单主屏 + 持仓复盘大浮窗） */
      if (activeTab === "holdings" && !isEmpty) {
        const todoBtn = container.querySelector('[data-role="toggle-hold-todo"]');
        if (todoBtn) {
          todoBtn.addEventListener("click", () => {
            holdTodoOnly = !holdTodoOnly;
            render();
          });
        }

        container.querySelectorAll("[data-open-hold-modal]").forEach((b) => {
          b.addEventListener("click", () => {
            holdModalId = b.getAttribute("data-open-hold-modal");
            trimErr = "";
            render();
          });
        });

        container.querySelectorAll('[data-role="close-hold-modal"]').forEach((b) => {
          b.addEventListener("click", () => {
            holdModalId = null;
            trimErr = "";
            render();
          });
        });

        const holdMaskEl = container.querySelector('[data-role="brk-hold-modal"]');
        if (holdMaskEl) {
          holdMaskEl.addEventListener("click", (ev) => {
            if (ev.target === holdMaskEl) {
              holdModalId = null;
              trimErr = "";
              render();
            }
          });
        }

        /* 改条件单止损价核对与撤销 */
        container.querySelectorAll("[data-stop-confirm]").forEach((b) => {
          b.addEventListener("click", () => {
            store.confirmStopOrderUpdate(b.getAttribute("data-stop-confirm"));
            notifyMutate("已核对并更新券商条件单止损价。", "stop-confirm");
            render();
          });
        });
        container.querySelectorAll("[data-stop-undo]").forEach((b) => {
          b.addEventListener("click", () => {
            store.undoStopOrderUpdate(b.getAttribute("data-stop-undo"));
            notifyMutate("已撤销条件单改价核对。", "stop-undo");
            render();
          });
        });

        /* 手续费输入框：改价/改股数时若未手改过手续费，自动按参考费率重算预估值 */
        container.querySelectorAll("[data-tk-fee]").forEach((inp) => {
          inp.addEventListener("input", () => {
            inp.setAttribute("data-fee-edited", "true");
          });
        });
        const recalcTkFee = (id) => {
          const fEl = container.querySelector('[data-tk-fee="' + id + '"]');
          if (!fEl || fEl.getAttribute("data-fee-edited") === "true") return;
          const pEl = container.querySelector('[data-tk-price="' + id + '"]');
          const sEl = container.querySelector('[data-tk-shares="' + id + '"]');
          const tkObj = d.tickets.find((x) => x.id === id);
          const px = pEl ? Number(pEl.value) : (tkObj ? tkObj.refPrice : 0);
          const sh = sEl ? Number(sEl.value) : (tkObj ? tkObj.shares : 0);
          const rate = pEl && Number(pEl.getAttribute("data-tk-rate")) > 0 ? Number(pEl.getAttribute("data-tk-rate")) : 0.00015;
          if (px > 0 && sh > 0) {
            fEl.value = Math.max(1, px * sh * rate).toFixed(2);
          }
        };
        container.querySelectorAll("[data-tk-price]").forEach((inp) => {
          inp.addEventListener("input", () => recalcTkFee(inp.getAttribute("data-tk-price")));
        });
        container.querySelectorAll("[data-tk-shares]").forEach((inp) => {
          inp.addEventListener("input", () => recalcTkFee(inp.getAttribute("data-tk-shares")));
        });

        /* 平仓 / 加仓 / 减仓 / 首开 回写与撤销 */
        container.querySelectorAll("[data-tk-exec]").forEach((b) => {
          b.addEventListener("click", () => {
            const id = b.getAttribute("data-tk-exec");
            const pEl = container.querySelector('[data-tk-price="' + id + '"]');
            const sEl = container.querySelector('[data-tk-shares="' + id + '"]');
            const fEl = container.querySelector('[data-tk-fee="' + id + '"]');
            const res = store.executeTicket(id, {
              fillPrice: pEl ? Number(pEl.value) : undefined,
              shares: sEl ? Number(sEl.value) : undefined,
              fee: fEl && fEl.value !== "" ? Number(fEl.value) : undefined
            });
            if (!res.ok) {
              ticketErrMap[id] = res.reason || "执行失败";
              render();
              return;
            }
            delete ticketErrMap[id];
            notifyMutate("策略 B 执行票 " + id + " 已确认成交并沉淀至资金台账。", "tk-exec", { ticketId: id, tradeMeta: res.tradeMeta || null });
            render();
          });
        });

        container.querySelectorAll("[data-tk-skip-ask]").forEach((b) => {
          b.addEventListener("click", () => {
            askingSkipAddId = b.getAttribute("data-tk-skip-ask");
            render();
          });
        });

        container.querySelectorAll("[data-tk-skip-cancel]").forEach((b) => {
          b.addEventListener("click", () => {
            askingSkipAddId = null;
            render();
          });
        });

        container.querySelectorAll("[data-skip-reason]").forEach((sel) => {
          sel.addEventListener("change", () => {
            skipReasonMap[sel.getAttribute("data-skip-reason")] = sel.value;
          });
        });

        container.querySelectorAll("[data-skip-note]").forEach((inp) => {
          inp.addEventListener("input", () => {
            skipNoteMap[inp.getAttribute("data-skip-note")] = inp.value;
          });
        });

        container.querySelectorAll("[data-tk-skip-confirm]").forEach((b) => {
          b.addEventListener("click", () => {
            const id = b.getAttribute("data-tk-skip-confirm");
            const sel = container.querySelector('[data-skip-reason="' + id + '"]');
            const noteInp = container.querySelector('[data-skip-note="' + id + '"]');
            const reasonTag = sel ? sel.value : (skipReasonMap[id] || "big_yang_accel");
            const noteVal = noteInp ? noteInp.value : (skipNoteMap[id] || "");
            skipReasonMap[id] = reasonTag;
            skipNoteMap[id] = noteVal;
            askingSkipAddId = null;
            store.skipTicket(id, { reasonTag, note: noteVal });
            delete ticketErrMap[id];
            notifyMutate("已记录本次加仓暂不执行（沉淀至策略评估归因复盘）。", "tk-skip-add");
            render();
          });
        });

        container.querySelectorAll("[data-modal-skip-reason]").forEach((sel) => {
          sel.addEventListener("change", () => {
            skipReasonMap[sel.getAttribute("data-modal-skip-reason")] = sel.value;
          });
        });

        container.querySelectorAll("[data-modal-skip-note]").forEach((inp) => {
          inp.addEventListener("input", () => {
            skipNoteMap[inp.getAttribute("data-modal-skip-note")] = inp.value;
          });
        });

        container.querySelectorAll("[data-modal-skip-add]").forEach((b) => {
          b.addEventListener("click", () => {
            const id = b.getAttribute("data-modal-skip-add");
            const sel = container.querySelector('[data-modal-skip-reason="' + id + '"]');
            const noteInp = container.querySelector('[data-modal-skip-note="' + id + '"]');
            const reasonTag = sel ? sel.value : (skipReasonMap[id] || "big_yang_accel");
            const noteVal = noteInp ? noteInp.value : (skipNoteMap[id] || "");
            skipReasonMap[id] = reasonTag;
            skipNoteMap[id] = noteVal;
            askingSkipAddId = null;
            store.skipTicket(id, { reasonTag, note: noteVal });
            delete ticketErrMap[id];
            notifyMutate("已记录该标的本次暂不加仓（沉淀至策略评估第 ④ 层持仓干预复盘）。", "tk-skip-add");
            render();
          });
        });

        container.querySelectorAll("[data-tk-skip]").forEach((b) => {
          b.addEventListener("click", () => {
            const id = b.getAttribute("data-tk-skip");
            store.skipTicket(id);
            delete ticketErrMap[id];
            notifyMutate("策略 B 执行票 " + id + " 已标记跳过/作废。", "tk-skip");
            render();
          });
        });

        container.querySelectorAll("[data-tk-undo]").forEach((b) => {
          b.addEventListener("click", () => {
            const id = b.getAttribute("data-tk-undo");
            if (askingSkipAddId === id) askingSkipAddId = null;
            const res = store.undoTicket(id);
            delete ticketErrMap[id];
            notifyMutate("已撤销策略 B 执行票 " + id + " 并同步红冲台账流水。", "tk-undo", { ticketId: id, reversedTradeId: res && res.reversedTradeId ? res.reversedTradeId : null });
            render();
          });
        });

        container.querySelectorAll("[data-cancel-trim]").forEach((b) => {
          b.addEventListener("click", () => {
            store.cancelManualTrim(b.getAttribute("data-cancel-trim"));
            notifyMutate("已撤销主观提前减仓计划。", "cancel-trim");
            render();
          });
        });

        /* 持仓复盘大浮窗内交互：缩放、滚轮、OHLC 悬停、发起主屏减仓计划 */
        if (holdModalId) {
          const list = d.boardHoldings || d.holdings || [];
          const h = list.find((x) => x.id === holdModalId) || list[0];
          if (h) {
            const latestAbn = h.abnormalCandles && h.abnormalCandles.length ? h.abnormalCandles[h.abnormalCandles.length - 1] : null;
            bindChartHover(h, true, holdBarWindow, 760);

            container.querySelectorAll("[data-hold-zoom]").forEach((b) => {
              b.addEventListener("click", () => {
                holdBarWindow = Number(b.getAttribute("data-hold-zoom")) || 60;
                render();
              });
            });
            const modalBodyEl = container.querySelector('[data-role="brk-modal-body"]');
            if (modalBodyEl) {
              modalBodyEl.addEventListener("wheel", (ev) => {
                ev.preventDefault();
                const step = ev.deltaY < 0 ? -15 : 15;
                const next = Math.max(30, Math.min(250, holdBarWindow + step));
                if (next !== holdBarWindow) { holdBarWindow = next; render(); }
              }, { passive: false });
              modalBodyEl.addEventListener("dblclick", () => {
                if (holdBarWindow !== 60) { holdBarWindow = 60; render(); }
              });
            }
            container.querySelectorAll("[data-trim-ratio]").forEach((b) => {
              b.addEventListener("click", () => {
                trimRatio = Number(b.getAttribute("data-trim-ratio")) || 0.5;
                trimErr = "";
                render();
              });
            });
            const trimNoteInp = container.querySelector('[data-role="trim-note"]');
            if (trimNoteInp) {
              trimNoteInp.addEventListener("input", () => { trimNote = trimNoteInp.value; });
            }
            const planTrimBtn = container.querySelector('[data-role="plan-trim-btn"]');
            if (planTrimBtn) {
              planTrimBtn.addEventListener("click", () => {
                const autoReason = latestAbn ? latestAbn.kind : "manual_lock";
                const noteVal = trimNoteInp ? trimNoteInp.value : trimNote;
                const res = store.planManualTrim(h.id, { ratio: trimRatio, reasonTag: autoReason, note: noteVal });
                if (!res.ok) {
                  trimErr = res.reason || "发起计划失败";
                  render();
                  return;
                }
                trimErr = "";
                trimNote = "";
                notifyMutate("已将「" + h.name + "」提前减仓计划送入主屏待办，成交后在主屏填实际卖出价回写。", "plan-trim");
                render();
              });
            }
          }
        }
      }
    }

    const onKeyDown = (ev) => {
      if (ev.key === "Escape") {
        if (holdModalId) {
          ev.stopPropagation();
          holdModalId = null;
          trimErr = "";
          render();
          return;
        }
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

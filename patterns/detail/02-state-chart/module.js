/* 02 无级缩放趋势主图（State-Machine Chart）· 单一事实源组件
 * 暴露：window.PPBModules.detailStateChart.mount(container, options)
 * 交互与视觉：
 * - 极简金融级画布（蓝线曲线 + 红顶横杠 + 绿底横杠 + 橙色月度观察点）
 * - 支持滚轮缩放 + 画布拖拽平移 + 16px 极简窄缩放条 + 工作台内放大
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  let uidCounter = 1;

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
    const uid = "dtch" + uidCounter++;

    let data = opts.data || null;
    let selectedWaveId = opts.selectedWaveId || null;
    let showDca = opts.showDca !== false; // 默认展示可定投月初交易日
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal"; // normal | stale | empty
    let basePlotHeight = opts.plotHeight || 316;
    let expanded = false;

    /* 缩放和平移视窗（以 rows 的浮点索引表示，支持任意无级缩放与左右拖拽） */
    let viewStart = 0;
    let viewEnd = 0;

    let measuredWidth = 0;
    let resizeObserver = null;
    let rafId = null;

    /* 拖拽状态管理（支持画布平移、缩略图平移、缩略图左/右缩放手柄） */
    let activeDrag = null;
    let lastPlotMeta = null; // { W, H, padL, padR, padT, padB, plotW, plotH, xOf, yOf, startIdx, endIdx, visRows }

    function resetViewport() {
      const maxIdx = data && data.rows ? Math.max(1, data.rows.length - 1) : 1;
      viewStart = 0;
      viewEnd = maxIdx;
    }

    function getMinSpan() {
      const maxIdx = data && data.rows ? Math.max(1, data.rows.length - 1) : 1;
      return Math.min(maxIdx, Math.max(15, Math.min(35, Math.round(maxIdx * 0.03))));
    }

    /* 大样本（如 3,000 日频交易日）最小-最大桶抽稀，保持 60fps 丝滑且 100% 保留每像素高低极值 */
    function decimateRows(rows, maxBuckets) {
      if (rows.length <= maxBuckets * 2) return rows;
      const out = [rows[0]];
      const innerLen = rows.length - 2;
      const bucketSize = innerLen / maxBuckets;
      for (let b = 0; b < maxBuckets; b++) {
        const s = 1 + Math.floor(b * bucketSize);
        const e = Math.min(rows.length - 1, 1 + Math.floor((b + 1) * bucketSize));
        if (s >= e) continue;
        let minR = rows[s];
        let maxR = rows[s];
        for (let k = s + 1; k < e; k++) {
          if (rows[k].price < minR.price) minR = rows[k];
          if (rows[k].price > maxR.price) maxR = rows[k];
        }
        if (minR.idx < maxR.idx) {
          out.push(minR, maxR);
        } else if (maxR.idx < minR.idx) {
          out.push(maxR, minR);
        } else {
          out.push(minR);
        }
      }
      out.push(rows[rows.length - 1]);
      return out;
    }

    function clampViewport(s, e) {
      const maxIdx = data && data.rows ? Math.max(1, data.rows.length - 1) : 1;
      const minSpan = getMinSpan();
      let span = Math.max(minSpan, Math.min(maxIdx, e - s));
      let ns = s;
      let ne = ns + span;
      if (ns < 0) {
        ns = 0;
        ne = span;
      }
      if (ne > maxIdx) {
        ne = maxIdx;
        ns = Math.max(0, ne - span);
      }
      return [ns, ne];
    }

    function setViewport(s, e) {
      const next = clampViewport(s, e);
      if (Math.abs(next[0] - viewStart) < 1e-4 && Math.abs(next[1] - viewEnd) < 1e-4) {
        return false;
      }
      viewStart = next[0];
      viewEnd = next[1];
      return true;
    }

    function zoomBy(factor, anchorFrac) {
      if (!data || !data.rows || data.rows.length < 2) return;
      const maxIdx = data.rows.length - 1;
      const anchor = anchorFrac === undefined ? 0.5 : Math.max(0, Math.min(1, anchorFrac));
      const curSpan = viewEnd - viewStart;
      const center = viewStart + curSpan * anchor;
      const nextSpan = Math.max(getMinSpan(), Math.min(maxIdx, curSpan * factor));
      const ns = center - nextSpan * anchor;
      if (setViewport(ns, ns + nextSpan)) {
        updateChart();
      }
    }

    function isZoomed() {
      if (!data || !data.rows || data.rows.length < 2) return false;
      const maxIdx = data.rows.length - 1;
      return viewEnd - viewStart < maxIdx - 0.25;
    }

    function ensureWaveVisible(waveId) {
      if (!waveId || !data || !data.waves) return;
      const w = data.waves.find((x) => x.id === waveId);
      if (!w) return;
      if (w.endIdx >= viewStart && w.startIdx <= viewEnd) return;
      const maxIdx = data.rows.length - 1;
      const curSpan = viewEnd - viewStart;
      const waveSpan = Math.max(getMinSpan(), (w.endIdx - w.startIdx) * 1.6);
      const targetSpan = Math.min(maxIdx, Math.max(curSpan, waveSpan));
      const mid = (w.startIdx + w.endIdx) / 2;
      setViewport(mid - targetSpan / 2, mid + targetSpan / 2);
    }

    function fmtPrice(v, dec) {
      return ENG ? ENG.fmtPrice(v, dec) : String(v);
    }

    function fmtPct(v, d) {
      return ENG ? ENG.fmtPct(v, d) : String(v);
    }

    function getChartWidth() {
      const stage = container.querySelector('[data-role="stage"]');
      const raw = (stage && stage.clientWidth ? stage.clientWidth - 20 : 0) ||
        (container.clientWidth ? container.clientWidth - 22 : 0) ||
        measuredWidth ||
        960;
      return Math.max(460, Math.round(raw));
    }

    /* 索引查询表：快速判断某交易日是否为确认顶 / 确认底 */
    function buildExtremumMap() {
      const topMap = {};
      const botMap = {};
      if (!data || !data.confirmedWaves) return { topMap, botMap };
      data.confirmedWaves.forEach((w) => {
        if (w.dir === "up") topMap[w.endIdx] = w;
        else botMap[w.endIdx] = w;
      });
      return { topMap, botMap };
    }

    /* 原地同步波段聚焦胶囊（绝不重建整棵 DOM，避免触发表格滚动条回弹） */
    function updateFocusPill() {
      const slot = container.querySelector('[data-role="focus-slot"]');
      if (!slot || !data) return;
      const selectedWave = selectedWaveId
        ? data.waves.find((w) => w.id === selectedWaveId) || null
        : null;
      if (!selectedWave) {
        slot.innerHTML = "";
        return;
      }
      slot.innerHTML =
        '<button type="button" class="dt-ch-focus-pill" data-role="clear-wave" title="点击取消聚焦该波段">' +
          "<span>聚焦 " + selectedWave.id + " · " + (selectedWave.dir === "up" ? "上升" : "下降") + " " + fmtPct(selectedWave.returnPct, 1) + "</span>" +
          "<span>×</span>" +
        "</button>";
      const clearBtn = slot.querySelector('[data-role="clear-wave"]');
      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          selectedWaveId = null;
          updateFocusPill();
          updateChart();
          if (opts.onSelectWave) opts.onSelectWave(null);
        });
      }
    }

    /* 渲染外层壳体（头部工具栏、画布宿主、底部图例） */
    function renderShell() {
      if (!data) {
        container.innerHTML = "";
        return;
      }
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";
      const markerCount = data.monthMarkers ? data.monthMarkers.length : 0;

      const srcDesc = data.source === "nav"
        ? (isAbs ? "副口径 B" : "ETF复权")
        : (isAbs ? "主口径 A" : ("跟踪指数 · " + data.etf.indexName));

      const compactSub = opts.compact
        ? ""
        : '<span class="dt-ch-sub">' + escapeHtml(srcDesc) + "</span>";

      container.innerHTML =
        '<div class="dt-ch' + (expanded ? " is-expanded" : "") + (opts.compact ? " dt-ch--compact" : "") + '">' +
          '<div class="dt-ch-head">' +
            '<div class="dt-ch-head-left">' +
              '<span class="dt-ch-title" title="' + escapeHtml(srcDesc) + '">' + (isAbs ? "趋势主图" : "趋势图") + "</span>" +
              compactSub +
              '<span class="dt-ch-focus-slot" data-role="focus-slot"></span>' +
            "</div>" +
            '<div class="dt-ch-controls">' +
              '<div class="dt-ch-zoom" role="group" aria-label="图表缩放">' +
                '<button type="button" class="dt-ch-zoom-btn" data-role="zoom-out" title="缩小视图（查看更多历史）">−</button>' +
                '<button type="button" class="dt-ch-zoom-reset" data-role="zoom-reset" title="点击重置为全部历史">全景</button>' +
                '<button type="button" class="dt-ch-zoom-btn" data-role="zoom-in" title="放大视图（查看局部细节）">+</button>' +
              "</div>" +
              '<button type="button" class="dt-ch-toggle dt-ch-toggle--dca" data-role="toggle-dca" aria-pressed="' + (showDca ? "true" : "false") + '" title="显示或隐藏上行阶段内的月度观察点">' +
                '<span class="dt-ch-tog-dot dt-ch-tog-dot--dca"></span>' +
                (isAbs ? "月点" : "月度节点") +
                (isEmpty ? "" : ' <span class="dt-ch-tog-num">' + markerCount + "</span>") +
              "</button>" +
              '<button type="button" class="dt-ch-toggle" data-role="toggle-expand" aria-pressed="' + (expanded ? "true" : "false") + '" title="' + (expanded ? "还原默认视窗大小 (Esc)" : "放大至工作台区域查看细节") + '">' +
                (expanded ? "✕ 还原" : "⛶ 放大") +
              "</button>" +
            "</div>" +
          "</div>" +

          '<div class="dt-ch-stage" data-role="stage" data-stale="' + (isStale ? "true" : "false") + '">' +
            (isEmpty
              ? '<div class="dt-ch-empty"><strong>逻辑先于数据 · 趋势图表已就绪</strong><span>当前对象尚未导入历史行情序列，同步后将自动绘制曲线、顶底标识与月度观察点</span></div>'
              : '<div class="dt-ch-plot-wrap" data-role="svg-host" style="min-height:' + basePlotHeight + 'px;"></div>' +
                '<div class="dt-ch-brush-wrap" data-role="brush-host" style="min-height:16px;"></div>' +
                '<div class="dt-ch-tip" data-role="tip" hidden></div>') +
          "</div>" +

          '<div class="dt-ch-foot">' +
            '<div class="dt-ch-legend">' +
              '<span class="dt-ch-leg-item"><span class="dt-ch-leg-line"></span>' + (data.source === "nav" ? (isAbs ? "副口径曲线" : "ETF复权") : (isAbs ? "主口径曲线" : "指数")) + "</span>" +
              '<span class="dt-ch-leg-item"><span class="dt-ch-leg-bar dt-ch-leg-bar--top"></span>顶部（前高）</span>' +
              '<span class="dt-ch-leg-item"><span class="dt-ch-leg-bar dt-ch-leg-bar--bot"></span>底部（前低）</span>' +
              (showDca ? '<span class="dt-ch-leg-item"><span class="dt-ch-leg-dca"></span>' + (isAbs ? "周期观察点（月初）" : "月度节点（月初交易日）") + "</span>" : "") +
            "</div>" +
            '<div class="dt-ch-foot-right">' +
              '<button type="button" class="dt-ch-ai-btn" data-role="ask-ai">' +
                (isAbs ? "交棒外环 AI 解读 ↓" : "AI 解读本标的波段 ↓") +
              "</button>" +
            "</div>" +
          "</div>" +
        "</div>";

      /* 绑定顶部控制事件 */
      const zIn = container.querySelector('[data-role="zoom-in"]');
      const zOut = container.querySelector('[data-role="zoom-out"]');
      const zReset = container.querySelector('[data-role="zoom-reset"]');
      if (zIn) zIn.addEventListener("click", () => zoomBy(0.68, 0.5));
      if (zOut) zOut.addEventListener("click", () => zoomBy(1 / 0.68, 0.5));
      if (zReset) {
        zReset.addEventListener("click", () => {
          resetViewport();
          updateChart();
        });
      }

      const dcaBtn = container.querySelector('[data-role="toggle-dca"]');
      if (dcaBtn) dcaBtn.addEventListener("click", () => { showDca = !showDca; renderShell(); });

      const expandBtn = container.querySelector('[data-role="toggle-expand"]');
      if (expandBtn) {
        expandBtn.addEventListener("click", () => {
          expanded = !expanded;
          renderShell();
          if (expanded) requestAnimationFrame(() => updateChart());
        });
      }

      const aiBtn = container.querySelector('[data-role="ask-ai"]');
      if (aiBtn) aiBtn.addEventListener("click", () => { if (opts.onAskAi) opts.onAskAi(data); });

      updateFocusPill();

      if (!isEmpty) {
        bindStageInteractions();
        updateChart();
      }
      ensureObserver();
    }

    /* 同步头部缩放比例按钮状态（零整棵树重渲染，60fps 丝滑） */
    function updateHeaderMeta() {
      if (!data || !data.rows || !data.rows.length) return;
      const maxIdx = data.rows.length - 1;

      const zoomRatio = maxIdx / Math.max(1, viewEnd - viewStart);
      const zoomed = isZoomed();
      const atMinSpan = (viewEnd - viewStart) <= getMinSpan() + 0.15;

      const zReset = container.querySelector('[data-role="zoom-reset"]');
      if (zReset) {
        zReset.textContent = zoomed ? (zoomRatio.toFixed(1) + "× · 重置") : "全景";
        zReset.classList.toggle("is-zoomed", zoomed);
      }
      const zOut = container.querySelector('[data-role="zoom-out"]');
      if (zOut) zOut.disabled = !zoomed;
      const zIn = container.querySelector('[data-role="zoom-in"]');
      if (zIn) zIn.disabled = atMinSpan;
    }

    /* 绘制主图 SVG + 底部窄缩放条 SVG */
    function updateChart() {
      if (!data || mode === "empty") return;
      drawMainSvg();
      drawBrushSvg();
      updateHeaderMeta();
    }

    function drawMainSvg() {
      const host = container.querySelector('[data-role="svg-host"]');
      if (!host || !data || !data.rows || data.rows.length < 2) return;

      const W = getChartWidth();
      measuredWidth = W;
      let H = basePlotHeight;
      if (expanded) {
        const stageEl = container.querySelector('[data-role="stage"]');
        const availH = stageEl && stageEl.clientHeight ? stageEl.clientHeight - 28 : 500;
        H = Math.max(360, Math.min(560, Math.round(availH)));
      }
      const padL = 58;
      const padR = 20;
      const padT = 28;
      const padB = 28;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const allRows = data.rows;
      const maxIdx = allRows.length - 1;
      const span = Math.max(1, viewEnd - viewStart);

      /* 留出左右各 1 个邻居点，确保边缘折线平滑穿出裁切框 */
      const sliceStart = Math.max(0, Math.floor(viewStart) - 1);
      const sliceEnd = Math.min(maxIdx, Math.ceil(viewEnd) + 1);
      const visStart = Math.max(0, Math.floor(viewStart));
      const visEnd = Math.min(maxIdx, Math.ceil(viewEnd));
      const visRows = allRows.slice(visStart, visEnd + 1);
      const drawRows = allRows.slice(sliceStart, sliceEnd + 1);
      if (visRows.length < 2) return;

      /* 动态计算当前视窗内的 Y 轴范围，保证红顶/绿底横杠与标签上下都有充足留白 */
      let minY = Infinity;
      let maxY = -Infinity;
      visRows.forEach((r) => {
        if (r.price < minY) minY = r.price;
        if (r.price > maxY) maxY = r.price;
      });
      const origMinY = minY;
      const rawSpanY = Math.max(0.001, maxY - minY);
      minY -= rawSpanY * 0.16;
      if (origMinY > 0 && minY < 0) minY = 0;
      maxY += rawSpanY * 0.17;

      const xOf = (idx) => padL + ((idx - viewStart) / span) * plotW;
      const yOf = (val) => padT + ((maxY - val) / (maxY - minY)) * plotH;

      lastPlotMeta = {
        W, H, padL, padR, padT, padB, plotW, plotH,
        xOf, yOf, startIdx: visStart, endIdx: visEnd, visRows
      };

      const clipId = uid + "-clip";
      const gradId = uid + "-area";

      function readTok(name, fb) {
        try {
          const v = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
          return v || fb;
        } catch (e) { return fb; }
      }
      const C = {
        line: readTok("--chart-line", "#3b82f6"),
        dot: readTok("--chart-dot", "#2563eb"),
        high: readTok("--chart-high", "#ef4444"),
        highText: readTok("--chart-high-text", "#dc2626"),
        low: readTok("--chart-low", "#16a34a"),
        lowText: readTok("--chart-low-text", "#15803d"),
        month: readTok("--chart-month", "#f97316"),
        grid: readTok("--chart-grid", "#f1f5f9"),
        gridBase: readTok("--chart-grid-base", "#e2e8f0"),
        axis: readTok("--chart-axis", "#64748b")
      };

      /* 1. 仅当选中特定波段时渲染柔和的聚焦高亮带（默认保持洁净白底） */
      let focusBandHtml = "";
      if (selectedWaveId) {
        const sw = data.waves.find((w) => w.id === selectedWaveId);
        if (sw && sw.endIdx >= viewStart && sw.startIdx <= viewEnd) {
          const bx1 = Math.max(padL, xOf(sw.startIdx));
          const bx2 = Math.min(padL + plotW, xOf(sw.endIdx));
          const bw = Math.max(3, bx2 - bx1);
          const isUp = sw.dir === "up";
          const bar = isUp ? C.low : C.high;
          focusBandHtml =
            '<g style="pointer-events:none;">' +
              '<rect x="' + bx1.toFixed(1) + '" y="' + padT + '" width="' + bw.toFixed(1) + '" height="' + plotH + '" fill="' + bar + '" opacity="0.08" />' +
              '<rect x="' + bx1.toFixed(1) + '" y="' + padT + '" width="' + bw.toFixed(1) + '" height="2.5" fill="' + bar + '" opacity="0.7" />' +
            "</g>";
        }
      }

      /* 2. 水平网格线与左侧 Y 轴刻度 */
      const yTicks = 5;
      let gridHtml = "";
      for (let i = 0; i < yTicks; i++) {
        const ratio = i / (yTicks - 1);
        const val = maxY - ratio * (maxY - minY);
        const y = padT + ratio * plotH;
        const isBase = i === yTicks - 1;
        gridHtml +=
          '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (padL + plotW) + '" y2="' + y.toFixed(1) + '" stroke="' + (isBase ? C.gridBase : C.grid) + '" stroke-width="1" />' +
          '<text x="' + (padL - 8) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" font-size="11" fill="' + C.axis + '" font-variant-numeric="tabular-nums">' +
            fmtPrice(val, data.decimals) +
          "</text>";
      }

      /* 3. X 轴动态时间刻度 */
      const xTickCount = Math.min(Math.max(4, Math.floor(plotW / 135)), visRows.length);
      let xAxisHtml = "";
      for (let i = 0; i < xTickCount; i++) {
        const frac = i / Math.max(1, xTickCount - 1);
        const idx = Math.round(visStart + frac * (visEnd - visStart));
        const r = allRows[idx];
        if (!r) continue;
        const x = Math.max(padL, Math.min(padL + plotW, xOf(r.idx)));
        const anchor = i === 0 ? "start" : i === xTickCount - 1 ? "end" : "middle";
        const lbl = span <= 52 ? r.date : r.date.slice(0, 7);
        xAxisHtml +=
          '<line x1="' + x.toFixed(1) + '" y1="' + (padT + plotH) + '" x2="' + x.toFixed(1) + '" y2="' + (padT + plotH + 4) + '" stroke="' + C.gridBase + '" stroke-width="1" />' +
          '<text x="' + x.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + anchor + '" font-size="11" fill="' + C.axis + '" font-variant-numeric="tabular-nums">' +
            lbl +
          "</text>";
      }

      /* 4. 主曲线与极浅渐变填充 */
      const plotSeries = decimateRows(drawRows, Math.max(320, Math.round(plotW * 0.75)));
      const lineCoords = plotSeries.map((r) => [xOf(r.idx), yOf(r.price)]);
      const linePath = lineCoords
        .map((p, i) => (i === 0 ? "M" : "L") + p[0].toFixed(1) + "," + p[1].toFixed(1))
        .join(" ");
      const firstX = lineCoords[0][0].toFixed(1);
      const lastX = lineCoords[lineCoords.length - 1][0].toFixed(1);
      const baseY = (padT + plotH).toFixed(1);
      const areaPath = linePath + " L" + lastX + "," + baseY + " L" + firstX + "," + baseY + " Z";

      const curveHtml =
        '<g clip-path="url(#' + clipId + ')" style="pointer-events:none;">' +
          '<path d="' + areaPath + '" fill="url(#' + gradId + ')" />' +
          '<path d="' + linePath + '" fill="none" stroke="' + C.line + '" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" />' +
        "</g>";

      /* 5. 月度观察节点 */
      let dcaHtml = "";
      if (showDca && data.monthMarkers && data.monthMarkers.length) {
        const dotR = span <= 70 ? 4.2 : 3.5;
        const pts = data.monthMarkers
          .filter((r) => r.idx >= viewStart && r.idx <= viewEnd)
          .map((r) => {
            const x = xOf(r.idx);
            const y = yOf(r.price);
            return (
              '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + dotR + '" fill="' + C.month + '" stroke="#ffffff" stroke-width="1.35" />'
            );
          })
          .join("");
        dcaHtml = '<g style="pointer-events:none;">' + pts + "</g>";
      }

      /* 6. 顶部（前高 · 红色横杠）与 底部（前低 · 绿色横杠）醒目标识 + 二维避让全量数字标注 */
      let extremaHtml = "";
      const barW = span <= 80 ? 24 : 20;
      const placedBoxes = [];

      function overlapsAny(box) {
        for (let k = 0; k < placedBoxes.length; k++) {
          const b = placedBoxes[k];
          if (box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1) return true;
        }
        return false;
      }

      function placeLabel(cx, baseY, text, isTop) {
        const estW = Math.max(28, text.length * 6.0 + 4);
        const estH = 12;
        const halfW = estW / 2;
        const minCx = padL + halfW + 1;
        const maxCx = padL + plotW - halfW - 1;
        const clampedCx = Math.max(minCx, Math.min(maxCx, cx));

        /* 优先居中贴近横杠，仅在二维碰撞时小幅上下/左右微调，确保每个顶底都清晰标出数字 */
        const offsets = isTop
          ? [[0, 0], [0, -11], [-14, -5], [14, -5], [0, -21], [-20, -13], [20, -13]]
          : [[0, 0], [0, 11], [-14, 5], [14, 5], [0, 21], [-20, 13], [20, 13]];

        let chosen = null;
        for (let i = 0; i < offsets.length; i++) {
          const tx = Math.max(minCx, Math.min(maxCx, clampedCx + offsets[i][0]));
          const ty = Math.max(10, Math.min(H - 18, baseY + offsets[i][1]));
          const box = { x1: tx - halfW - 2, x2: tx + halfW + 2, y1: ty - estH + 1, y2: ty + 2 };
          if (!overlapsAny(box)) {
            chosen = { x: tx, y: ty, box };
            break;
          }
        }
        if (!chosen) {
          const tx = clampedCx;
          const ty = Math.max(10, Math.min(H - 18, baseY));
          chosen = { x: tx, y: ty, box: { x1: tx - halfW, x2: tx + halfW, y1: ty - estH + 1, y2: ty + 2 } };
        }
        placedBoxes.push(chosen.box);
        return chosen;
      }

      data.confirmedWaves.forEach((w) => {
        if (w.endIdx < viewStart || w.endIdx > viewEnd) return;
        const isTop = w.dir === "up";
        const xe = xOf(w.endIdx);
        const ye = yOf(w.endPrice);
        const barCenterX = Math.max(padL + barW / 2 + 1, Math.min(padL + plotW - barW / 2 - 1, xe));
        const barX = barCenterX - barW / 2;
        const valStr = fmtPrice(w.endPrice, data.decimals);

        if (isTop) {
          const barY = Math.max(padT + 8, ye - 10);
          const pos = placeLabel(barCenterX, barY - 4.5, valStr, true);
          extremaHtml +=
            '<g style="pointer-events:none;">' +
              '<line x1="' + xe.toFixed(1) + '" y1="' + (ye - 3).toFixed(1) + '" x2="' + xe.toFixed(1) + '" y2="' + (barY + 3.5).toFixed(1) + '" stroke="' + C.high + '" opacity="0.42" stroke-width="1" />' +
              '<circle cx="' + xe.toFixed(1) + '" cy="' + ye.toFixed(1) + '" r="3.2" fill="' + C.high + '" stroke="#ffffff" stroke-width="1.3" />' +
              '<rect x="' + barX.toFixed(1) + '" y="' + barY.toFixed(1) + '" width="' + barW + '" height="3.6" rx="1.8" fill="' + C.high + '" />' +
              '<text x="' + pos.x.toFixed(1) + '" y="' + pos.y.toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + C.highText + '" font-variant-numeric="tabular-nums" class="dt-ch-val-halo">' +
                valStr +
              "</text>" +
            "</g>";
        } else {
          const barY = Math.min(padT + plotH - 12, ye + 7);
          const pos = placeLabel(barCenterX, barY + 13, valStr, false);
          extremaHtml +=
            '<g style="pointer-events:none;">' +
              '<line x1="' + xe.toFixed(1) + '" y1="' + (ye + 3).toFixed(1) + '" x2="' + xe.toFixed(1) + '" y2="' + barY.toFixed(1) + '" stroke="' + C.low + '" opacity="0.42" stroke-width="1" />' +
              '<circle cx="' + xe.toFixed(1) + '" cy="' + ye.toFixed(1) + '" r="3.2" fill="' + C.low + '" stroke="#ffffff" stroke-width="1.3" />' +
              '<rect x="' + barX.toFixed(1) + '" y="' + barY.toFixed(1) + '" width="' + barW + '" height="3.6" rx="1.8" fill="' + C.low + '" />' +
              '<text x="' + pos.x.toFixed(1) + '" y="' + pos.y.toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + C.lowText + '" font-variant-numeric="tabular-nums" class="dt-ch-val-halo">' +
                valStr +
              "</text>" +
            "</g>";
        }
      });

      /* 当前进行中波段的运行极值（虚线空心帽标识，区分已确认顶底） */
      const ow = data.ongoingWave;
      if (ow && ow.extIdx >= viewStart && ow.extIdx <= viewEnd) {
        const isSeekingTop = ow.dir === "up";
        const xoe = xOf(ow.extIdx);
        const yoe = yOf(ow.extPrice);
        const capCol = isSeekingTop ? C.high : C.low;
        const barCenterX = Math.max(padL + barW / 2 + 1, Math.min(padL + plotW - barW / 2 - 1, xoe));
        const barX = barCenterX - barW / 2;
        const barY = isSeekingTop ? Math.max(padT + 10, yoe - 11) : Math.min(padT + plotH - 13, yoe + 7.5);
        extremaHtml +=
          '<g style="pointer-events:none;" opacity="0.82">' +
            '<circle cx="' + xoe.toFixed(1) + '" cy="' + yoe.toFixed(1) + '" r="3.5" fill="#ffffff" stroke="' + capCol + '" stroke-width="1.5" stroke-dasharray="2,1.5" />' +
            '<rect x="' + barX.toFixed(1) + '" y="' + barY.toFixed(1) + '" width="' + barW + '" height="3.6" rx="1.8" fill="#ffffff" stroke="' + capCol + '" stroke-width="1.3" stroke-dasharray="3,2" />' +
          "</g>";
      }

      /* 最新收盘价终点光晕圆点 */
      const lastRow = allRows[maxIdx];
      if (lastRow && lastRow.idx >= viewStart && lastRow.idx <= viewEnd) {
        const lx = xOf(lastRow.idx);
        const ly = yOf(lastRow.price);
        extremaHtml +=
          '<g style="pointer-events:none;">' +
            '<circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="6.5" fill="' + C.line + '" opacity="0.18" />' +
            '<circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="3.4" fill="' + C.dot + '" stroke="#ffffff" stroke-width="1.5" />' +
          "</g>";
      }

      const cursorStyle = activeDrag && activeDrag.type === "pan"
        ? "grabbing"
        : isZoomed()
          ? "grab"
          : "crosshair";

      host.innerHTML =
        '<svg class="dt-ch-svg" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="趋势主图">' +
          "<defs>" +
            '<clipPath id="' + clipId + '"><rect x="' + padL + '" y="' + padT + '" width="' + plotW + '" height="' + plotH + '" /></clipPath>' +
            '<linearGradient id="' + gradId + '" x1="0" y1="0" x2="0" y2="1">' +
              '<stop offset="0%" stop-color="' + C.line + '" stop-opacity="0.13" />' +
              '<stop offset="100%" stop-color="' + C.line + '" stop-opacity="0.005" />' +
            "</linearGradient>" +
          "</defs>" +
          focusBandHtml +
          gridHtml +
          xAxisHtml +
          curveHtml +
          dcaHtml +
          extremaHtml +
          '<g data-role="crosshair" style="display:none;pointer-events:none;">' +
            '<line data-role="ch-v" x1="0" y1="' + padT + '" x2="0" y2="' + (padT + plotH) + '" stroke="' + C.axis + '" stroke-width="1" stroke-dasharray="3,2.5" />' +
            '<line data-role="ch-h" x1="' + padL + '" y1="0" x2="' + (padL + plotW) + '" y2="0" stroke="' + C.gridBase + '" stroke-width="1" stroke-dasharray="3,2.5" />' +
            '<circle data-role="ch-halo" cx="0" cy="0" r="7.5" fill="' + C.line + '" opacity="0.18" />' +
            '<circle data-role="ch-dot" cx="0" cy="0" r="4.2" fill="' + C.dot + '" stroke="#ffffff" stroke-width="1.6" />' +
          "</g>" +
          '<rect data-role="hit" x="' + padL + '" y="' + padT + '" width="' + plotW + '" height="' + plotH + '" fill="transparent" style="cursor:' + cursorStyle + ';" />' +
        "</svg>";
    }

    /* 绘制极简窄缩放条（去缩略图、去红绿点与年份文字，仅保留清爽可拖拽滑动窗口与左右手柄） */
    function drawBrushSvg() {
      const brushHost = container.querySelector('[data-role="brush-host"]');
      if (!brushHost || !data || !data.rows || data.rows.length < 2) return;

      const W = measuredWidth || getChartWidth();
      const H = 16;
      const padL = 58;
      const padR = 20;
      const plotW = W - padL - padR;
      const trackY = 5;
      const trackH = 6;

      const maxIdx = data.rows.length - 1;
      const bxOf = (idx) => padL + (idx / maxIdx) * plotW;

      const selX1 = bxOf(viewStart);
      const selX2 = bxOf(viewEnd);
      const selW = Math.max(16, selX2 - selX1);
      const handleY = 2;
      const handleH = 12;
      const winFill = isZoomed() ? "rgba(59,130,246,0.28)" : "rgba(148,163,184,0.34)";
      const winStroke = isZoomed() ? "#3b82f6" : "#94a3b8";

      brushHost.innerHTML =
        '<svg class="dt-ch-brush-svg" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" role="region" aria-label="时间轴拖动与缩放条">' +
          '<rect data-brush="track" x="' + padL + '" y="' + trackY + '" width="' + plotW + '" height="' + trackH + '" rx="3" fill="#e4e4e7" style="cursor:pointer;" />' +
          '<rect data-brush="window" x="' + selX1.toFixed(1) + '" y="' + trackY + '" width="' + selW.toFixed(1) + '" height="' + trackH + '" rx="3" fill="' + winFill + '" stroke="' + winStroke + '" stroke-width="1" style="cursor:grab;" />' +
          '<g data-brush="handle-l" style="cursor:ew-resize;">' +
            '<rect x="' + (selX1 - 4).toFixed(1) + '" y="' + handleY + '" width="8" height="' + handleH + '" rx="3" fill="#ffffff" stroke="' + winStroke + '" stroke-width="1.3" />' +
          "</g>" +
          '<g data-brush="handle-r" style="cursor:ew-resize;">' +
            '<rect x="' + (selX1 + selW - 4).toFixed(1) + '" y="' + handleY + '" width="8" height="' + handleH + '" rx="3" fill="#ffffff" stroke="' + winStroke + '" stroke-width="1.3" />' +
          "</g>" +
        "</svg>";
    }

    /* 统一绑定交互：滚轮缩放、横向滚动平移、画布拖拽平移、双击缩放/重置、十字准线与缩略图拖拽 */
    function bindStageInteractions() {
      const svgHost = container.querySelector('[data-role="svg-host"]');
      const brushHost = container.querySelector('[data-role="brush-host"]');
      const tip = container.querySelector('[data-role="tip"]');
      if (!svgHost || !brushHost) return;

      function hideCrosshair() {
        const ch = svgHost.querySelector('[data-role="crosshair"]');
        if (ch) ch.style.display = "none";
        if (tip) tip.hidden = true;
      }

      function getRowAtClientX(clientX) {
        const svg = svgHost.querySelector("svg");
        if (!svg || !lastPlotMeta || !data) return null;
        const rect = svg.getBoundingClientRect();
        if (!rect.width) return null;
        const mx = ((clientX - rect.left) / rect.width) * lastPlotMeta.W;
        const frac = (mx - lastPlotMeta.padL) / lastPlotMeta.plotW;
        if (frac < -0.02 || frac > 1.02) return null;
        const clamped = Math.max(0, Math.min(1, frac));
        const idx = Math.round(viewStart + clamped * (viewEnd - viewStart));
        const maxIdx = data.rows.length - 1;
        return data.rows[Math.max(0, Math.min(maxIdx, idx))];
      }

      /* 主图：Hover 十字准线 + 智能浮泡 */
      svgHost.addEventListener("mousemove", (e) => {
        if (activeDrag) return;
        const r = getRowAtClientX(e.clientX);
        if (!r || !lastPlotMeta) {
          hideCrosshair();
          return;
        }
        const ch = svgHost.querySelector('[data-role="crosshair"]');
        const chV = svgHost.querySelector('[data-role="ch-v"]');
        const chH = svgHost.querySelector('[data-role="ch-h"]');
        const chDot = svgHost.querySelector('[data-role="ch-dot"]');
        const chHalo = svgHost.querySelector('[data-role="ch-halo"]');
        if (!ch || !chV || !chH || !chDot || !chHalo) return;

        const x = lastPlotMeta.xOf(r.idx);
        const y = lastPlotMeta.yOf(r.price);
        const { topMap, botMap } = buildExtremumMap();
        const isTop = Boolean(topMap[r.idx]);
        const isBot = Boolean(botMap[r.idx]);
        const isDca = showDca && Boolean(r.isMonthMarker);

        const dotColor = isTop ? "#ef4444" : isBot ? "#16a34a" : isDca ? "#f97316" : "#2563eb";
        const haloColor = isTop
          ? "rgba(239,68,68,0.22)"
          : isBot
            ? "rgba(22,163,74,0.22)"
            : isDca
              ? "rgba(249,115,22,0.24)"
              : "rgba(59,130,246,0.20)";

        ch.style.display = "";
        chV.setAttribute("x1", x.toFixed(1));
        chV.setAttribute("x2", x.toFixed(1));
        chH.setAttribute("y1", y.toFixed(1));
        chH.setAttribute("y2", y.toFixed(1));
        chDot.setAttribute("cx", x.toFixed(1));
        chDot.setAttribute("cy", y.toFixed(1));
        chDot.setAttribute("fill", dotColor);
        chHalo.setAttribute("cx", x.toFixed(1));
        chHalo.setAttribute("cy", y.toFixed(1));
        chHalo.setAttribute("fill", haloColor);

        if (tip) {
          const isAbs = viewMode === "abstract";
          const isUp = r.inUpSwing;
          const stTxt = isAbs
            ? (isUp ? "阶段 α（上行）" : "阶段 β（下行）")
            : (isUp ? "↗ 上行阶段" : "↘ 下行阶段");

          let badgeHtml = "";
          if (isTop) {
            badgeHtml += '<div class="dt-ch-tip-badge dt-ch-tip-badge--top">━ 确认顶部（前高 · ' + topMap[r.idx].id + "）</div>";
          } else if (isBot) {
            badgeHtml += '<div class="dt-ch-tip-badge dt-ch-tip-badge--bot">━ 确认底部（前低 · ' + botMap[r.idx].id + "）</div>";
          }
          if (isDca) {
            badgeHtml += '<div class="dt-ch-tip-badge dt-ch-tip-badge--dca">● 月度节点（月初交易日）</div>';
          }

          tip.innerHTML =
            '<div class="dt-ch-tip-head">' +
              '<span class="dt-ch-tip-date">' + r.date + "</span>" +
              '<span class="dt-ch-tip-wave">' + r.waveNo + "</span>" +
            "</div>" +
            badgeHtml +
            '<div class="dt-ch-tip-row"><span class="dt-ch-tip-k">' + (data.source === "nav" ? (isAbs ? "副口径值" : "ETF复权") : (isAbs ? "主口径值" : "跟踪指数")) + '</span><span class="dt-ch-tip-v">' + fmtPrice(r.price, data.decimals) + "</span></div>" +
            '<div class="dt-ch-tip-row"><span class="dt-ch-tip-k">阶段状态</span><span class="dt-ch-tip-v ' + (isUp ? "dt-ch-tip-v--up" : "") + '">' + stTxt + "</span></div>" +
            '<div class="dt-ch-tip-row"><span class="dt-ch-tip-k">较阶段低点</span><span class="dt-ch-tip-v ' + (isUp ? "dt-ch-tip-v--up" : "") + '">' + fmtPct(r.pctFromLow, 1) + "</span></div>" +
            '<div class="dt-ch-tip-row"><span class="dt-ch-tip-k">阶段低点</span><span class="dt-ch-tip-v">' + fmtPrice(r.swingLow, data.decimals) + "</span></div>" +
            '<div class="dt-ch-tip-row"><span class="dt-ch-tip-k">阶段高点</span><span class="dt-ch-tip-v">' + fmtPrice(r.swingHigh, data.decimals) + "</span></div>";

          tip.hidden = false;
          const flipLeft = x > lastPlotMeta.W * 0.62;
          tip.style.left = flipLeft
            ? Math.max(14, x - 224) + "px"
            : Math.min(lastPlotMeta.W - 224, x + 16) + "px";
        }
      });

      svgHost.addEventListener("mouseleave", () => {
        if (!activeDrag) hideCrosshair();
      });

      /* 主图：滚轮无级缩放 + 触控板双指横向平移 */
      svgHost.addEventListener("wheel", (e) => {
        if (!lastPlotMeta || !data || data.rows.length < 2) return;
        const svg = svgHost.querySelector("svg");
        if (!svg) return;
        e.preventDefault();
        hideCrosshair();

        /* 触控板横向滑动优先用于左右平移 */
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && isZoomed()) {
          const span = viewEnd - viewStart;
          const dIdx = (e.deltaX / lastPlotMeta.plotW) * span * 1.1;
          if (setViewport(viewStart + dIdx, viewEnd + dIdx)) {
            updateChart();
          }
          return;
        }

        const rect = svg.getBoundingClientRect();
        const mx = ((e.clientX - rect.left) / rect.width) * lastPlotMeta.W;
        const anchor = Math.max(0, Math.min(1, (mx - lastPlotMeta.padL) / lastPlotMeta.plotW));
        const clampedDelta = Math.max(-120, Math.min(120, e.deltaY));
        const factor = Math.pow(1.0018, clampedDelta);
        zoomBy(factor, anchor);
      }, { passive: false });

      /* 主图：按下左键拖拽左右平移（未移动时作为点击切换波段聚焦） */
      svgHost.addEventListener("mousedown", (e) => {
        if (e.button !== 0 || !lastPlotMeta) return;
        e.preventDefault();
        activeDrag = {
          type: "pan",
          startX: e.clientX,
          origStart: viewStart,
          origEnd: viewEnd,
          plotW: lastPlotMeta.plotW,
          moved: false
        };
      });

      /* 主图：双击快速重置全景（若已在全景，则围绕鼠标位置放大 2.2 倍） */
      svgHost.addEventListener("dblclick", (e) => {
        if (!lastPlotMeta) return;
        if (isZoomed()) {
          resetViewport();
          updateChart();
        } else {
          const svg = svgHost.querySelector("svg");
          if (!svg) return;
          const rect = svg.getBoundingClientRect();
          const mx = ((e.clientX - rect.left) / rect.width) * lastPlotMeta.W;
          const anchor = Math.max(0, Math.min(1, (mx - lastPlotMeta.padL) / lastPlotMeta.plotW));
          zoomBy(1 / 2.2, anchor);
        }
      });

      /* 底部缩略图导航条：拖拽窗口平移、拖拽左/右手柄缩放、点击轨道跳转 */
      brushHost.addEventListener("mousedown", (e) => {
        if (e.button !== 0 || !data || data.rows.length < 2) return;
        const target = e.target.closest("[data-brush]");
        if (!target) return;
        e.preventDefault();
        hideCrosshair();

        const role = target.getAttribute("data-brush");
        const svg = brushHost.querySelector("svg");
        const rect = svg.getBoundingClientRect();
        const W = measuredWidth || getChartWidth();
        const padL = 58;
        const padR = 20;
        const plotW = W - padL - padR;
        const maxIdx = data.rows.length - 1;

        if (role === "track") {
          const mx = ((e.clientX - rect.left) / rect.width) * W;
          const clickIdx = ((mx - padL) / plotW) * maxIdx;
          const span = viewEnd - viewStart;
          if (setViewport(clickIdx - span / 2, clickIdx + span / 2)) {
            updateChart();
          }
          activeDrag = {
            type: "brush-move",
            startX: e.clientX,
            origStart: viewStart,
            origEnd: viewEnd,
            scale: maxIdx / (plotW * (rect.width / W)),
            moved: true
          };
          return;
        }

        const dragType = role === "handle-l"
          ? "brush-left"
          : role === "handle-r"
            ? "brush-right"
            : "brush-move";

        activeDrag = {
          type: dragType,
          startX: e.clientX,
          origStart: viewStart,
          origEnd: viewEnd,
          scale: maxIdx / (plotW * (rect.width / W)),
          moved: false
        };
      });
    }

    function onWindowMouseMove(e) {
      if (!activeDrag || !data || data.rows.length < 2) return;
      const dx = e.clientX - activeDrag.startX;
      if (Math.abs(dx) > 3) {
        activeDrag.moved = true;
        const tip = container.querySelector('[data-role="tip"]');
        if (tip) tip.hidden = true;
        const ch = container.querySelector('[data-role="crosshair"]');
        if (ch) ch.style.display = "none";
      }

      const maxIdx = data.rows.length - 1;
      const minSpan = getMinSpan();

      if (activeDrag.type === "pan") {
        const span = activeDrag.origEnd - activeDrag.origStart;
        if (span >= maxIdx - 0.1) return; // 全景状态无需平移
        const svg = container.querySelector('[data-role="svg-host"] svg');
        const rectW = svg ? svg.getBoundingClientRect().width : activeDrag.plotW;
        const pxPerPlot = (activeDrag.plotW / (measuredWidth || 960)) * rectW;
        const dIdx = -(dx / Math.max(1, pxPerPlot)) * span;
        if (setViewport(activeDrag.origStart + dIdx, activeDrag.origEnd + dIdx)) {
          updateChart();
        }
      } else if (activeDrag.type === "brush-move") {
        const dIdx = dx * activeDrag.scale;
        if (setViewport(activeDrag.origStart + dIdx, activeDrag.origEnd + dIdx)) {
          updateChart();
        }
      } else if (activeDrag.type === "brush-left") {
        const dIdx = dx * activeDrag.scale;
        const nextS = Math.max(0, Math.min(activeDrag.origEnd - minSpan, activeDrag.origStart + dIdx));
        if (setViewport(nextS, activeDrag.origEnd)) {
          updateChart();
        }
      } else if (activeDrag.type === "brush-right") {
        const dIdx = dx * activeDrag.scale;
        const nextE = Math.min(maxIdx, Math.max(activeDrag.origStart + minSpan, activeDrag.origEnd + dIdx));
        if (setViewport(activeDrag.origStart, nextE)) {
          updateChart();
        }
      }
    }

    function onWindowMouseUp(e) {
      if (!activeDrag) return;
      const finished = activeDrag;
      activeDrag = null;

      /* 若在主图按下后未拖拽，视为单击波段切换高亮 */
      if (finished.type === "pan" && !finished.moved && lastPlotMeta && data) {
        const svg = container.querySelector('[data-role="svg-host"] svg');
        if (svg) {
          const rect = svg.getBoundingClientRect();
          const mx = ((e.clientX - rect.left) / rect.width) * lastPlotMeta.W;
          const frac = Math.max(0, Math.min(1, (mx - lastPlotMeta.padL) / lastPlotMeta.plotW));
          const idx = Math.round(viewStart + frac * (viewEnd - viewStart));
          const hitWave = data.waves.find((w) => idx >= w.startIdx && idx <= w.endIdx);
          if (hitWave) {
            selectedWaveId = selectedWaveId === hitWave.id ? null : hitWave.id;
            updateFocusPill();
            updateChart();
            if (opts.onSelectWave) opts.onSelectWave(selectedWaveId);
            return;
          }
        }
      }
      /* 恢复光标样式 */
      const hit = container.querySelector('[data-role="hit"]');
      if (hit) hit.style.cursor = isZoomed() ? "grab" : "crosshair";
    }

    function onDocKeydown(e) {
      if (e.key === "Escape" && expanded) {
        expanded = false;
        renderShell();
      }
    }

    window.addEventListener("mousemove", onWindowMouseMove);
    window.addEventListener("mouseup", onWindowMouseUp);
    document.addEventListener("keydown", onDocKeydown);

    function ensureObserver() {
      if (resizeObserver || typeof ResizeObserver === "undefined") return;
      const stage = container.querySelector('[data-role="stage"]');
      if (!stage) return;
      resizeObserver = new ResizeObserver(() => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          const w = getChartWidth();
          if (Math.abs(w - measuredWidth) >= 8 && mode !== "empty") {
            updateChart();
          }
        });
      });
      resizeObserver.observe(stage);
    }

    resetViewport();
    renderShell();

    return {
      setData(nextData) {
        data = nextData;
        selectedWaveId = null;
        resetViewport();
        renderShell();
      },
      setSelectedWave(waveId) {
        selectedWaveId = waveId || null;
        if (selectedWaveId) ensureWaveVisible(selectedWaveId);
        updateFocusPill();
        updateChart();
      },
      setViewMode(m) {
        viewMode = m || "example";
        renderShell();
      },
      setMode(m) {
        mode = m || "normal";
        renderShell();
      },
      destroy() {
        window.removeEventListener("mousemove", onWindowMouseMove);
        window.removeEventListener("mouseup", onWindowMouseUp);
        document.removeEventListener("keydown", onDocKeydown);
        if (resizeObserver) { resizeObserver.disconnect(); resizeObserver = null; }
        if (rafId) cancelAnimationFrame(rafId);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.detailStateChart = { mount };
})();

/* 04 纵向拉 · 时间拐点、事件回放与月/年收益矩阵（Time Trajectory）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.analyticsTimeTrajectory.mount(container, options)
 * 视图：累计走势（全宽自适应 SVG + 历史带 + 事件锚点 + 可切换加高扩展附图槽）/ 水下回撤 / 月·年收益矩阵
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const LABELS = ["01月", "02月", "03月", "04月", "05月", "06月", "07月", "08月", "09月", "10月", "11月", "12月"];
  const MONTHS_SHORT = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];

  const SERIES = {
    normal: {
      ret: [0.0, 2.1, 4.4, 3.6, 6.2, 8.9, 10.4, 9.8, 12.6, 14.5, 15.2, 16.8],
      bench: [0.0, 1.4, 2.8, 1.9, 3.5, 5.1, 6.0, 5.2, 6.8, 7.6, 8.3, 9.2],
      dd: [0.0, -0.8, -1.2, -2.9, -1.4, -0.9, -1.6, -3.4, -1.8, -1.5, -3.2, -2.1],
      posPct: [64, 66, 68, 65, 69, 70, 71, 68, 73, 72, 75, 73],
      events: [
        { id: "ev1", idx: 5, code: "E1", date: "06-14", labelEx: "止损线收紧至 −5%", labelAbs: "规则变更 E1", tone: "ok", deltaEx: "动作后 2 期回撤收敛 1.5%", deltaAbs: "动作后指标改善 +1.5%" },
        { id: "ev2", idx: 8, code: "E2", date: "09-18", labelEx: "策略 A 按单加仓", labelAbs: "决策动作 E2", tone: "ok", deltaEx: "动作后 2 期收益 +4.2%", deltaAbs: "动作后指标上升 +4.2%" },
        { id: "ev3", idx: 10, code: "E3", date: "11-12", labelEx: "策略 B 未走核对单加仓", labelAbs: "偏离事件 E3", tone: "warn", deltaEx: "动作后单月回撤扩大至 −3.2%", deltaAbs: "动作后指标偏离 −1.7%" }
      ],
      calendar: [
        { year: "2026", months: [1.8, 2.1, 2.2, -0.8, 2.5, 2.5, 1.4, -0.5, 2.6, 1.7, -0.7, 1.4], total: 16.8 },
        { year: "2025", months: [1.2, -1.4, 2.4, 1.9, 0.8, -0.9, 2.8, -2.1, 3.4, 1.6, 0.9, 1.5], total: 12.6 },
        { year: "2024", months: [-1.8, 2.6, 1.1, 0.7, -0.6, 1.4, -1.2, 0.9, 3.8, 1.2, 0.6, 0.8], total: 9.8 }
      ]
    },
    warn: {
      ret: [0.0, 2.1, 4.4, 3.6, 6.2, 8.9, 10.4, 9.8, 12.6, 14.5, 13.8, 12.1],
      bench: [0.0, 1.4, 2.8, 1.9, 3.5, 5.1, 6.0, 5.2, 6.8, 7.6, 8.1, 8.4],
      dd: [0.0, -0.8, -1.2, -2.9, -1.4, -0.9, -1.6, -3.4, -1.8, -1.5, -4.1, -4.8],
      posPct: [64, 66, 68, 65, 69, 70, 71, 68, 73, 74, 78, 75],
      events: [
        { id: "ev1", idx: 5, code: "E1", date: "06-14", labelEx: "止损线收紧至 −5%", labelAbs: "规则变更 E1", tone: "ok", deltaEx: "动作后 2 期回撤收敛 1.5%", deltaAbs: "动作后指标改善 +1.5%" },
        { id: "ev2", idx: 9, code: "E2", date: "10-20", labelEx: "暂缓消费样本 C 止盈", labelAbs: "决策动作 E2", tone: "neutral", deltaEx: "动作后 1 期横盘 −0.7%", deltaAbs: "动作后区间横盘 −0.7%" },
        { id: "ev3", idx: 10, code: "E3", date: "11-24", labelEx: "策略 B 延迟执行止损", labelAbs: "偏离事件 E3", tone: "warn", deltaEx: "动作后当月回撤扩至 −4.8%（逼近 −5% 红线）", deltaAbs: "动作后越界逼近红线" }
      ],
      calendar: [
        { year: "2026", months: [1.8, 2.1, 2.2, -0.8, 2.5, 2.5, 1.4, -0.5, 2.6, 1.7, -1.9, -1.5], total: 12.1 },
        { year: "2025", months: [1.2, -1.4, 2.4, 1.9, 0.8, -0.9, 2.8, -2.1, 3.4, 1.6, 0.9, 1.5], total: 12.6 },
        { year: "2024", months: [-1.8, 2.6, 1.1, 0.7, -0.6, 1.4, -1.2, 0.9, 3.8, 1.2, 0.6, 0.8], total: 9.8 }
      ]
    }
  };

  function toPath(pts) {
    return pts.map((p, i) => (i === 0 ? "M" : "L") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
  }

  function fmtPct(v) {
    if (v === null || v === undefined) return "—";
    return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%";
  }

  function cellTone(v) {
    if (v === null || v === undefined) return "an-tt-mcell--none";
    if (v >= 2.2) return "an-tt-mcell--pos2";
    if (v >= 0) return "an-tt-mcell--pos1";
    if (v <= -1.5) return "an-tt-mcell--neg2";
    return "an-tt-mcell--neg1";
  }

  function mount(container, options) {
    const opts = options || {};
    let currentMetric = ["return", "drawdown", "calendar"].includes(opts.metric) ? opts.metric : "return";
    let benchmarkOn = opts.benchmarkOn !== false;
    let tallChart = !!opts.tallChart;
    let currentMode = opts.mode || "normal";
    let currentViewMode = opts.viewMode || "example";
    let selectedEvId = "ev3";
    let selectedMonthKey = "2026-11";
    let measuredWidth = 0;
    let resizeObserver = null;
    let rafId = null;

    function getChartWidth() {
      const box = container.querySelector(".an-tt-chart");
      const raw = (box && box.clientWidth ? box.clientWidth - 24 : 0) ||
        (container.clientWidth ? container.clientWidth - 58 : 0) ||
        measuredWidth ||
        1060;
      return Math.max(520, Math.round(raw));
    }

    function getData() {
      return currentMode === "warn" ? SERIES.warn : SERIES.normal;
    }

    function getSummary() {
      const d = getData();
      const ev = d.events.find((e) => e.id === selectedEvId) || d.events[d.events.length - 1];
      return { metric: currentMetric, benchmarkOn, tallChart, mode: currentMode, selectedEventId: ev.id, selectedMonthKey };
    }

    function render() {
      const isAbs = currentViewMode === "abstract";
      const isStale = currentMode === "stale";
      const isEmpty = currentMode === "empty";
      const data = getData();
      const ev = data.events.find((e) => e.id === selectedEvId) || data.events[data.events.length - 1];
      selectedEvId = ev.id;

      let mainHtml = "";
      let eventsHtml = "";
      let footHtml = "";

      if (isEmpty) {
        mainHtml =
          '<div class="an-tt-empty">' +
            (isAbs ? "暂无时间序列数据 · 积累 2 期以上数据后生成走势与周期矩阵" : "当前业务线尚未积累净值序列 · 产生 2 期以上数据后自动生成走势与月/年收益表") +
          "</div>";
      } else if (currentMetric === "calendar") {
        /* 视图 3：月 / 年收益热力矩阵（离散周期成绩单） */
        const allMonths = [];
        data.calendar.forEach((row) => {
          row.months.forEach((v) => {
            if (v !== null && v !== undefined) allMonths.push(v);
          });
        });
        const posCount = allMonths.filter((v) => v > 0).length;
        const winRate = Math.round((posCount / allMonths.length) * 100);
        const bestVal = Math.max.apply(null, allMonths);
        const worstVal = Math.min.apply(null, allMonths);

        let selRow = data.calendar[0];
        let selMonthIdx = 10;
        data.calendar.forEach((r) => {
          r.months.forEach((v, idx) => {
            const key = r.year + "-" + String(idx + 1).padStart(2, "0");
            if (key === selectedMonthKey) {
              selRow = r;
              selMonthIdx = idx;
            }
          });
        });
        const selVal = selRow.months[selMonthIdx];
        const selTone = selVal < 0 ? "warn" : "ok";

        const headCols = MONTHS_SHORT.map((m) => "<th>" + m + "</th>").join("");
        const bodyRows = data.calendar
          .map((row) => {
            const cells = row.months
              .map((v, idx) => {
                const mKey = row.year + "-" + String(idx + 1).padStart(2, "0");
                const pressed = mKey === selectedMonthKey;
                return (
                  '<td><button type="button" class="an-tt-mcell ' + cellTone(v) + '" data-mkey="' + mKey + '" aria-pressed="' + (pressed ? "true" : "false") + '">' +
                    fmtPct(v) +
                  "</button></td>"
                );
              })
              .join("");
            const totCls = row.total >= 0 ? "an-tt-cal-total an-tt-cal-total--pos" : "an-tt-cal-total an-tt-cal-total--neg";
            return (
              "<tr>" +
                '<td class="an-tt-cal-yr">' + row.year + "</td>" +
                cells +
                '<td class="' + totCls + '">' + fmtPct(row.total) + "</td>" +
              "</tr>"
            );
          })
          .join("");

        mainHtml =
          '<div class="an-tt-cal">' +
            '<div class="an-tt-cal-meta">' +
              "<span>月度胜率 <strong>" + winRate + "%</strong>（" + posCount + "/" + allMonths.length + " 月为正）</span>" +
              "<span>最佳单月 <strong>" + fmtPct(bestVal) + "</strong> · 最差单月 <strong>" + fmtPct(worstVal) + "</strong></span>" +
            "</div>" +
            '<table class="an-tt-cal-table">' +
              "<thead><tr><th>年份</th>" + headCols + "<th>全年</th></tr></thead>" +
              "<tbody>" + bodyRows + "</tbody>" +
            "</table>" +
          "</div>";

        const noteText = selectedMonthKey === "2026-11"
          ? "· 当月存在决策偏离事件（E3：策略 B 未按核对单/延迟止损）"
          : selVal < 0
            ? "· 当月为负收益周期，点击右侧核查当月交易与市场环境"
            : "· 当月正收益，符合预期节奏";

        footHtml =
          '<div class="an-tt-foot" data-tone="' + selTone + '">' +
            '<div class="an-tt-foot__fact">' +
              "<strong>" + selRow.year + "年" + (selMonthIdx + 1) + "月</strong>" +
              "<span>单月收益 " + fmtPct(selVal) + "</span>" +
              "<span>" + noteText + "</span>" +
            "</div>" +
            '<button type="button" class="an-tt-btn" data-role="open-month">' +
              (isAbs ? "打开当期原始记录 ↗" : "打开该月《决策复盘》 ↗") +
            "</button>" +
          "</div>";
      } else {
        /* 视图 1 & 2：全宽自适应原生 SVG 走势 / 水下回撤（支持标准 248px / 加高 360px 含扩展附图槽） */
        const W = getChartWidth();
        measuredWidth = W;
        const padL = 48;
        const padR = 22;
        const padT = 22;
        const padB = 24;
        const subGap = 20;
        const subH = tallChart ? 78 : 0;
        const mainPlotH = tallChart ? 216 : 202;
        const H = padT + mainPlotH + (tallChart ? subGap + subH : 0) + padB;
        const plotW = W - padL - padR;
        const n = LABELS.length;
        const xAt = (i) => padL + (i / (n - 1)) * plotW;

        const isDD = currentMetric === "drawdown";
        const vals = isDD ? data.dd : data.ret;
        const minY = isDD ? -6.5 : -2;
        const maxY = isDD ? 0.5 : 20;
        const yAt = (v) => padT + ((maxY - v) / (maxY - minY)) * mainPlotH;

        const mainPts = vals.map((v, i) => [xAt(i), yAt(v)]);
        const benchPts = data.bench.map((v, i) => [xAt(i), yAt(v)]);

        const yTicks = isDD ? [0, -2.5, -5.0] : [0, 5, 10, 15, 20];
        const gridSvg = yTicks
          .map((t) => {
            const y = yAt(t).toFixed(1);
            const isRed = isDD && t === -5.0;
            return (
              '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" ' +
                'stroke="' + (isRed ? "#b45309" : "#e4e4e7") + '" ' +
                'stroke-width="' + (isRed ? "1.2" : "1") + '" ' +
                (isRed ? 'stroke-dasharray="5 3"' : "") + "/>" +
              '<text x="' + (padL - 8) + '" y="' + (parseFloat(y) + 3.5).toFixed(1) + '" text-anchor="end" font-size="11" fill="' + (isRed ? "#b45309" : "#71717a") + '">' +
                (t > 0 ? "+" : t < 0 ? "−" : "") + Math.abs(t).toFixed(isDD ? 1 : 0) + "%" +
              "</text>"
            );
          })
          .join("");

        const bandSvg = !isDD
          ? '<rect x="' + padL + '" y="' + yAt(13).toFixed(1) + '" width="' + plotW + '" height="' + (yAt(6) - yAt(13)).toFixed(1) + '" fill="#e4e4e7" opacity="0.42"/>'
          : '<path d="' + toPath(mainPts) + " L" + xAt(n - 1).toFixed(1) + "," + yAt(0).toFixed(1) + " L" + xAt(0).toFixed(1) + "," + yAt(0).toFixed(1) + ' Z" fill="#fef3c7" opacity="0.55"/>';

        const evX1 = xAt(ev.idx);
        const evX2 = xAt(Math.min(n - 1, ev.idx + 1));
        const fullPlotBottom = padT + mainPlotH + (tallChart ? subGap + subH : 0);
        const postWinSvg =
          '<rect x="' + evX1.toFixed(1) + '" y="' + padT + '" width="' + Math.max(22, evX2 - evX1).toFixed(1) + '" height="' + (fullPlotBottom - padT) + '" ' +
            'fill="' + (ev.tone === "warn" ? "#fde68a" : "#dcfce7") + '" opacity="0.4"/>';

        const benchSvg = !isDD && benchmarkOn
          ? '<path d="' + toPath(benchPts) + '" fill="none" stroke="#a1a1aa" stroke-width="1.6" stroke-dasharray="5 3"/>'
          : "";

        const mainLineSvg =
          '<path d="' + toPath(mainPts) + '" fill="none" stroke="' + (isDD ? "#b45309" : "#18181b") + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>';

        /* 加高模式下的底部共轴附图槽（示例：同期权益仓位水位 % + 70% 中枢线） */
        let subPlotSvg = "";
        if (tallChart) {
          const subTop = padT + mainPlotH + subGap;
          const subBottom = subTop + subH;
          const ySub = (p) => subBottom - ((p - 50) / 35) * subH;
          const midY = ySub(70).toFixed(1);
          const barW = Math.min(28, Math.max(12, Math.floor((plotW / n) * 0.42)));
          const bars = data.posPct
            .map((p, i) => {
              const bx = (xAt(i) - barW / 2).toFixed(1);
              const by = ySub(p).toFixed(1);
              const bh = Math.max(2, subBottom - ySub(p)).toFixed(1);
              const fill = p > 75 ? "#f59e0b" : "#a1a1aa";
              return '<rect x="' + bx + '" y="' + by + '" width="' + barW + '" height="' + bh + '" rx="2" fill="' + fill + '" opacity="0.65"/>';
            })
            .join("");

          subPlotSvg =
            '<line x1="' + padL + '" y1="' + (subTop - 8) + '" x2="' + (W - padR) + '" y2="' + (subTop - 8) + '" stroke="#e4e4e7" stroke-width="1"/>' +
            '<text x="' + padL + '" y="' + (subTop + 3) + '" font-size="10.5" font-weight="600" fill="#71717a">' +
              (isAbs ? "扩展附图槽（共轴叠加仓位 / 成交量 / 波动率等副图）" : "扩展附图 · 同期权益仓位水位（中枢 70%）") +
            "</text>" +
            '<line x1="' + padL + '" y1="' + midY + '" x2="' + (W - padR) + '" y2="' + midY + '" stroke="#71717a" stroke-width="1" stroke-dasharray="4 3"/>' +
            '<text x="' + (padL - 8) + '" y="' + (parseFloat(midY) + 3.5).toFixed(1) + '" text-anchor="end" font-size="10" fill="#71717a">70%</text>' +
            '<line x1="' + padL + '" y1="' + subBottom + '" x2="' + (W - padR) + '" y2="' + subBottom + '" stroke="#e4e4e7" stroke-width="1"/>' +
            bars;
        }

        const showEveryMonth = W >= 820;
        const xLabelsSvg = LABELS.map((lb, i) => {
          if (!showEveryMonth && i % 2 !== 0 && i !== n - 1) return "";
          return '<text x="' + xAt(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="11" fill="#71717a">' + lb + "</text>";
        }).join("");

        const pinsSvg = data.events
          .map((item) => {
            const cx = xAt(item.idx).toFixed(1);
            const cy = yAt(vals[item.idx]).toFixed(1);
            const isSel = item.id === selectedEvId;
            const col = item.tone === "warn" ? "#b45309" : (item.tone === "ok" ? "#15803d" : "#52525b");
            return (
              '<g class="an-tt-pin" data-ev="' + item.id + '">' +
                '<line x1="' + cx + '" y1="' + padT + '" x2="' + cx + '" y2="' + fullPlotBottom + '" stroke="' + col + '" stroke-width="1" stroke-dasharray="2 2" opacity="' + (isSel ? "0.9" : "0.38") + '"/>' +
                (isSel ? '<circle cx="' + cx + '" cy="' + cy + '" r="8" fill="' + col + '" opacity="0.18"/>' : "") +
                '<circle cx="' + cx + '" cy="' + cy + '" r="4.5" fill="' + col + '" stroke="#ffffff" stroke-width="1.6"/>' +
                '<rect x="' + (parseFloat(cx) - 11).toFixed(1) + '" y="' + (padT - 15) + '" width="22" height="15" rx="4" fill="' + (isSel ? col : "#ffffff") + '" stroke="' + col + '" stroke-width="1"/>' +
                '<text x="' + cx + '" y="' + (padT - 4.5) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="' + (isSel ? "#ffffff" : col) + '">' + item.code + "</text>" +
              "</g>"
            );
          })
          .join("");

        const legendItems = !isDD
          ? '<span class="an-tt-leg"><span class="an-tt-leg__solid"></span>' + (isAbs ? "核心指标走势" : "累计收益") + "</span>" +
            '<button type="button" class="an-tt-leg-btn" data-role="toggle-bench" aria-pressed="' + (benchmarkOn ? "true" : "false") + '" title="点击显隐参考基准线">' +
              '<span class="an-tt-leg__dash"></span>' + (isAbs ? "外部基准" : "沪深 300") +
            "</button>" +
            '<span class="an-tt-leg"><span class="an-tt-leg__band"></span>' + (isAbs ? "历史正常带" : "近 3 年区间带") + "</span>"
          : '<span class="an-tt-leg"><span class="an-tt-leg__solid" style="background:var(--warn);"></span>' + (isAbs ? "水下回撤" : "组合回撤") + "</span>" +
            '<span class="an-tt-leg"><span class="an-tt-leg__warn"></span>−5.0% 红线</span>';

        mainHtml =
          '<div class="an-tt-chart">' +
            '<div class="an-tt-legend">' +
              '<div class="an-tt-legend__items">' + legendItems + "</div>" +
              '<div class="an-tt-legend__items">' +
                "<span>点击 E1–E3 回放动作后窗口</span>" +
                '<button type="button" class="an-tt-size-btn" data-role="toggle-tall" aria-pressed="' + (tallChart ? "true" : "false") + '" title="切换加高画布与共轴扩展附图槽">' +
                  (tallChart ? "收起附图 · 恢复标准" : "加高画布 · 展开附图槽 ⤢") +
                "</button>" +
              "</div>" +
            "</div>" +
            '<svg class="an-tt-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="纵向时间走势与决策事件打点图">' +
              bandSvg + postWinSvg + gridSvg + benchSvg + mainLineSvg + subPlotSvg + xLabelsSvg + pinsSvg +
            "</svg>" +
          "</div>";

        eventsHtml =
          '<div class="an-tt-events" role="group" aria-label="关键决策与规则事件锚点">' +
            data.events
              .map(
                (item) =>
                  '<button type="button" class="an-tt-ev-chip" data-ev="' + item.id + '" data-tone="' + item.tone + '" aria-pressed="' + (item.id === selectedEvId ? "true" : "false") + '">' +
                    "<strong>" + item.code + "</strong>" +
                    "<span>" + item.date + " · " + (isAbs ? item.labelAbs : item.labelEx) + "</span>" +
                  "</button>"
              )
              .join("") +
          "</div>";

        footHtml =
          '<div class="an-tt-foot" data-tone="' + ev.tone + '">' +
            '<div class="an-tt-foot__fact">' +
              "<strong>" + ev.code + " · " + ev.date + " " + (isAbs ? ev.labelAbs : ev.labelEx) + "</strong>" +
              "<span>· " + (isAbs ? ev.deltaAbs : ev.deltaEx) + "</span>" +
            "</div>" +
            '<button type="button" class="an-tt-btn" data-role="open-ev">' +
              (isAbs ? "查看决策日志 ↗" : "打开该日《决策复盘》 ↗") +
            "</button>" +
          "</div>";
      }

      container.innerHTML =
        '<section class="an-tt" data-stale="' + (isStale ? "true" : "false") + '" aria-label="04 纵向拉时间拐点与周期成绩单">' +
          '<div class="an-tt-head">' +
            '<div class="an-tt-head__left">' +
              '<h2 class="an-tt-title">' +
                (isAbs ? "纵向拉 · 时间演化与周期分布" : (currentMetric === "calendar" ? "月 / 年收益成绩单" : "收益走势与事件回放")) +
              "</h2>" +
              (isAbs ? '<span class="an-tt-chip">时间维度</span>' : "") +
              (isStale ? '<span class="an-tt-chip an-tt-chip--warn">截至 11-26</span>' : "") +
            "</div>" +
            '<div class="an-tt-seg" role="group" aria-label="切换时间视图">' +
              '<button type="button" class="an-tt-seg-btn" data-metric="return" aria-pressed="' + (currentMetric === "return" ? "true" : "false") + '">累计走势</button>' +
              '<button type="button" class="an-tt-seg-btn" data-metric="drawdown" aria-pressed="' + (currentMetric === "drawdown" ? "true" : "false") + '">水下回撤</button>' +
              '<button type="button" class="an-tt-seg-btn" data-metric="calendar" aria-pressed="' + (currentMetric === "calendar" ? "true" : "false") + '">月/年收益</button>' +
            "</div>" +
          "</div>" +
          mainHtml +
          eventsHtml +
          footHtml +
        "</section>";

      container.querySelectorAll("[data-metric]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = btn.getAttribute("data-metric");
          if (!next || next === currentMetric) return;
          currentMetric = next;
          render();
        });
      });

      const toggleBench = container.querySelector('[data-role="toggle-bench"]');
      if (toggleBench) {
        toggleBench.addEventListener("click", () => {
          benchmarkOn = !benchmarkOn;
          render();
        });
      }

      const toggleTall = container.querySelector('[data-role="toggle-tall"]');
      if (toggleTall) {
        toggleTall.addEventListener("click", () => {
          tallChart = !tallChart;
          render();
        });
      }

      container.querySelectorAll("[data-ev]").forEach((el) => {
        el.addEventListener("click", () => {
          const id = el.getAttribute("data-ev");
          if (!id || id === selectedEvId) return;
          selectedEvId = id;
          render();
        });
      });

      container.querySelectorAll("[data-mkey]").forEach((el) => {
        el.addEventListener("click", () => {
          const key = el.getAttribute("data-mkey");
          if (!key || key === selectedMonthKey) return;
          selectedMonthKey = key;
          render();
        });
      });

      const openEv = container.querySelector('[data-role="open-ev"]');
      if (openEv) {
        openEv.addEventListener("click", () => {
          if (typeof opts.onOpenEventRecord === "function") opts.onOpenEventRecord(ev);
        });
      }

      const openMonth = container.querySelector('[data-role="open-month"]');
      if (openMonth) {
        openMonth.addEventListener("click", () => {
          if (typeof opts.onOpenEventRecord === "function") {
            opts.onOpenEventRecord({ date: selectedMonthKey, labelEx: selectedMonthKey + " 月度复盘", labelAbs: selectedMonthKey });
          }
        });
      }
    }

    render();

    /* 容器宽度变化或从隐藏切换为可见时自动重算 SVG 真实宽度，彻底贴边拉满 */
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(() => {
        if (currentMetric === "calendar" || currentMode === "empty") return;
        const nextW = getChartWidth();
        if (Math.abs(nextW - measuredWidth) >= 12) {
          if (rafId) window.cancelAnimationFrame(rafId);
          rafId = window.requestAnimationFrame(() => {
            rafId = null;
            render();
          });
        }
      });
      resizeObserver.observe(container);
    }

    return {
      setMetric(m) {
        if (!["return", "drawdown", "calendar"].includes(m)) return;
        currentMetric = m;
        render();
      },
      setBenchmark(on) {
        benchmarkOn = !!on;
        render();
      },
      setTall(flag) {
        tallChart = !!flag;
        render();
      },
      setMode(m) {
        currentMode = m;
        render();
      },
      setViewMode(m) {
        currentViewMode = m;
        render();
      },
      getSummary,
      destroy() {
        if (resizeObserver) resizeObserver.disconnect();
        if (rafId) window.cancelAnimationFrame(rafId);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.analyticsTimeTrajectory = { mount };
})();

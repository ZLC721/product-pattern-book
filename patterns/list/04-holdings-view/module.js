/* 04 当前持仓视图（Holdings View · 派生只读双视角）· 单一事实源组件
 * 暴露：window.PPBModules.portfolioHoldingsView.mount(container, options)
 * 特性：
 * - A 股红涨绿跌语义（红=盈利/上涨，绿=亏损/回撤）
 * - 顶部资产构成堆叠条（点击联动筛选下方持仓）
 * - 表头一键排序 + 盈利/亏损/风控预警快筛 + 当前回撤列
 * - 全盘汇总去策略A化（资产类别 + 归属策略）；策略 A 去多余策略列并合并标的/批次去重
 * - 右侧详情抽屉内嵌近 60 日迷你持仓轨迹图（含成本线与移动风控止损线）
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  /* 私行级低饱和莫兰迪阶梯色（酒红 → 玫棕 → 暗香槟铜 → 冷雾石板蓝 → 蓝灰 → 暖灰棕） */
  const SEG_COLORS = ["#7c2d36", "#a8525b", "#9e7540", "#4d677a", "#6b7888", "#88766c", "#5b6c7a"];

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* 确定性哈希种子（用于抽屉迷你轨迹图稳定复现，不随重渲染抖动） */
  function hashSeed(str) {
    let h = 2166136261;
    const s = String(str || "x");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h) % 233280;
  }

  /* 生成从建仓成本 -> 阶段高点 -> 最新现价的确定性迷你价格轨迹（28 个采样点） */
  function buildSparkSeries(seedKey, startP, peakP, curP) {
    const n = 28;
    const peakIdx = Math.max(8, Math.min(n - 5, 11 + (hashSeed(seedKey) % 10)));
    let s = (hashSeed(seedKey + "p") * 9301 + 49297) % 233280;
    const rng = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    const pts = [];
    const span = Math.max(0.002, peakP - Math.min(startP, curP));
    for (let i = 0; i < n; i++) {
      let base;
      if (i <= peakIdx) {
        const t = i / peakIdx;
        const ease = (1 - Math.cos(t * Math.PI)) / 2;
        base = startP + (peakP - startP) * ease;
      } else {
        const t = (i - peakIdx) / (n - 1 - peakIdx);
        const ease = (1 - Math.cos(t * Math.PI)) / 2;
        base = peakP + (curP - peakP) * ease;
      }
      const edge = i === 0 || i === peakIdx || i === n - 1 ? 0 : Math.sin((i / (n - 1)) * Math.PI);
      const jitter = (rng() - 0.5) * 0.24 * span * edge;
      let val = base + jitter;
      if (i !== peakIdx && val > peakP) val = peakP - span * 0.02;
      if (i === 0) val = startP;
      if (i === peakIdx) val = peakP;
      if (i === n - 1) val = curP;
      pts.push(val);
    }
    return { pts, peakIdx };
  }

  /* 抽屉内嵌迷你持仓轨迹图（SVG Sparkline + 成本虚线 + 移动止损线） */
  function renderDrawerSparkline(opts) {
    const { seedKey, costPrice, curPrice, peakPrice, riskLine, isParking, fmtPrice } = opts;
    if (!curPrice || curPrice <= 0) return "";
    const W = 286;
    const H = 82;
    const padL = 8;
    const padR = 64;
    const padT = 14;
    const padB = 12;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const { pts, peakIdx } = buildSparkSeries(seedKey, costPrice || curPrice, peakPrice || curPrice, curPrice);
    let minV = Math.min.apply(null, pts);
    let maxV = Math.max.apply(null, pts);
    if (costPrice) {
      minV = Math.min(minV, costPrice);
      maxV = Math.max(maxV, costPrice);
    }
    if (!isParking && riskLine) {
      minV = Math.min(minV, riskLine);
      maxV = Math.max(maxV, riskLine);
    }
    const span = Math.max(0.004, maxV - minV);
    minV -= span * 0.14;
    maxV += span * 0.16;

    const xOf = (i) => padL + (i / (pts.length - 1)) * plotW;
    const yOf = (v) => padT + ((maxV - v) / (maxV - minV)) * plotH;

    const pathD = pts.map((v, i) => (i === 0 ? "M" : "L") + xOf(i).toFixed(1) + "," + yOf(v).toFixed(1)).join(" ");
    const areaD = pathD + " L" + (padL + plotW).toFixed(1) + "," + (padT + plotH).toFixed(1) + " L" + padL + "," + (padT + plotH).toFixed(1) + " Z";
    const isGain = curPrice >= (costPrice || curPrice);
    const strokeCol = isParking ? "#64748b" : isGain ? "#8a2f39" : "#3e5c6e";
    const fillCol = isParking ? "rgba(100,116,139,0.10)" : isGain ? "rgba(138,47,57,0.10)" : "rgba(62,92,110,0.10)";

    const costY = yOf(costPrice);
    const riskY = !isParking && riskLine ? yOf(riskLine) : null;
    /* 若成本线与止损线文字靠太近，轻微分开避免重叠 */
    let costLblY = costY + 3;
    let riskLblY = riskY !== null ? riskY + 3 : null;
    if (riskLblY !== null && Math.abs(costLblY - riskLblY) < 11) {
      if (costLblY <= riskLblY) {
        costLblY -= 5;
        riskLblY += 5;
      } else {
        riskLblY -= 5;
        costLblY += 5;
      }
    }

    const peakX = xOf(peakIdx);
    const peakY = yOf(pts[peakIdx]);
    const endX = xOf(pts.length - 1);
    const endY = yOf(curPrice);
    const breached = !isParking && riskLine && curPrice < riskLine;

    return (
      '<div class="pf-hd-spark-box">' +
        '<div class="pf-hd-spark-head">' +
          "<span>建仓以来轨迹</span>" +
          '<span class="pf-hd-spark-meta">高 ' + fmtPrice(peakPrice) + " · 现 " + fmtPrice(curPrice) + "</span>" +
        "</div>" +
        '<svg class="pf-hd-spark-svg" viewBox="0 0 ' + W + " " + H + '" width="100%" height="' + H + '" role="img" aria-label="持仓迷你走势与风控线">' +
          '<path d="' + areaD + '" fill="' + fillCol + '" />' +
          '<line x1="' + padL + '" y1="' + costY.toFixed(1) + '" x2="' + (padL + plotW) + '" y2="' + costY.toFixed(1) + '" stroke="#94a3b8" stroke-width="1" stroke-dasharray="3,2.5" />' +
          '<text x="' + (padL + plotW + 4) + '" y="' + Math.max(10, Math.min(H - 3, costLblY)).toFixed(1) + '" font-size="9.5" fill="#64748b" font-variant-numeric="tabular-nums">成本 ' + fmtPrice(costPrice) + "</text>" +
          (riskY !== null
            ? '<line x1="' + padL + '" y1="' + riskY.toFixed(1) + '" x2="' + (padL + plotW) + '" y2="' + riskY.toFixed(1) + '" stroke="' + (breached ? "#9f1239" : "#b57b32") + '" stroke-width="1.15" stroke-dasharray="2.5,2" />' +
              '<text x="' + (padL + plotW + 4) + '" y="' + Math.max(10, Math.min(H - 3, riskLblY)).toFixed(1) + '" font-size="9.5" font-weight="600" fill="' + (breached ? "#9f1239" : "#94632c") + '" font-variant-numeric="tabular-nums">止损 ' + fmtPrice(riskLine) + "</text>"
            : "") +
          '<path d="' + pathD + '" fill="none" stroke="' + strokeCol + '" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" />' +
          '<circle cx="' + peakX.toFixed(1) + '" cy="' + peakY.toFixed(1) + '" r="2.6" fill="#ffffff" stroke="#64748b" stroke-width="1.2" />' +
          '<circle cx="' + endX.toFixed(1) + '" cy="' + endY.toFixed(1) + '" r="3.4" fill="' + strokeCol + '" stroke-width="1.4" stroke="#ffffff" />' +
        "</svg>" +
      "</div>"
    );
  }

  /* 提取紧凑批次标签（如 "2026-11-银行" -> "26-11"，避免与标的列重复显示名称） */
  function shortBatchTag(lot) {
    if (lot.isParking) return "停泊";
    const m = String(lot.lotId || "").match(/^(\d{4}-\d{2})/);
    if (m) return m[1].slice(2);
    return lot.buyDate ? lot.buyDate.slice(2, 7) : lot.lotId;
  }

  function mount(container, options) {
    const opts = options || {};
    const PS = window.PPBModules.portfolioStore;
    const store = opts.store || (PS ? PS.createStore() : null);

    let scope = opts.scope || "all";
    let groupBy = opts.groupBy || (scope === "rotation" ? "lots" : "symbol"); // lots | symbol
    let showParking = opts.showParking !== false;
    let query = "";
    let statusFilter = "all"; // all | profit | loss | risk
    let compMode = "strategy"; // 全盘汇总分类口径：strategy（按策略） | asset（按资产大类）
    let compFilter = null; // { id, label, filterKind, filterVal } | null
    let sortKey = "marketVal"; // marketVal | pnlAmt | pnlPct | drawdownPct | weightPct | distToRiskPct | buyDate
    let sortDir = "desc"; // asc | desc
    let selectedKey = null;
    let expanded = false;
    let fixedHeight = Boolean(opts.fixedHeight);
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal";

    const fmtMoney = (v) => (PS ? PS.fmtMoney(v) : String(v));
    const fmtSigned = (v) => (PS ? PS.fmtSignedMoney(v) : String(v));
    const fmtPrice = (v) => (PS ? PS.fmtPrice(v) : String(v));
    const fmtAssetPrice = (v, assetType) => {
      if (v === null || v === undefined || Number.isNaN(v)) return "—";
      return String(assetType || "").indexOf("股") !== -1 ? Number(v).toFixed(2) : fmtPrice(v);
    };
    const fmtPct = (v, d) => (PS ? PS.fmtPct(v, d) : String(v));

    const unsub = store && store.subscribe ? store.subscribe(() => render(true)) : null;

    function onDocKeydown(e) {
      if (e.key === "Escape") {
        if (selectedKey) {
          selectedKey = null;
          render(true);
        } else if (expanded) {
          expanded = false;
          render(true);
        }
      }
    }
    document.addEventListener("keydown", onDocKeydown);

    function applyCompAndStatusFilter(list) {
      return list.filter((item) => {
        if (compFilter) {
          if (compFilter.filterKind === "parking") {
            if (!item.isParking) return false;
          } else if (compFilter.filterKind === "track") {
            if (item.isParking || item.track !== compFilter.filterVal) return false;
          } else if (compFilter.filterKind === "strategy") {
            if (item.isParking || item.strategyLabel.indexOf(compFilter.filterVal) === -1) return false;
          } else if (compFilter.filterKind === "assetType") {
            if (item.isParking || item.assetType !== compFilter.filterVal) return false;
          }
        }
        if (scope === "dividend") {
          if (statusFilter === "taxfree") return !item.isParking && Boolean(item.taxFree);
          if (statusFilter === "taxed") return !item.isParking && !item.taxFree;
          if (statusFilter === "alert") return !item.isParking && item.l4Status === "alert";
          return true;
        }
        if (scope === "breakout") {
          if (statusFilter === "add_ready") return !item.isParking && Boolean(item.canAddNow);
          if (statusFilter === "breakeven") return !item.isParking && Boolean(item.breakeven) && !item.stopTriggered;
          if (statusFilter === "stop_hit") return !item.isParking && Boolean(item.stopTriggered || item.breachedRisk);
          return true;
        }
        if (statusFilter === "profit") return !item.isParking && item.pnlAmt > 0;
        if (statusFilter === "loss") return !item.isParking && item.pnlAmt < 0;
        if (statusFilter === "risk") return !item.isParking && (item.nearRisk || item.breachedRisk || item.stopTriggered || item.l4Alert || item.l4Status === "alert");
        return true;
      });
    }

    function sortItems(list) {
      const copy = list.slice();
      const mult = sortDir === "asc" ? 1 : -1;
      copy.sort((a, b) => {
        /* 非停泊筛选下，现金停泊始终置底，不干扰进攻持仓排序 */
        if (!compFilter || compFilter.filterKind !== "parking") {
          if (a.isParking !== b.isParking) return a.isParking ? 1 : -1;
        }
        if (sortKey === "buyDate") {
          return String(a.buyDate || "").localeCompare(String(b.buyDate || "")) * mult;
        }
        const getVal = (x) => {
          if (sortKey === "drawdownPct") return x.drawdownPct === null || x.drawdownPct === undefined ? 999 : x.drawdownPct;
          if (sortKey === "distToRiskPct") return x.distToRiskPct === null || x.distToRiskPct === undefined ? 999 : x.distToRiskPct;
          return Number(x[sortKey] || 0);
        };
        const va = getVal(a);
        const vb = getVal(b);
        if (va === vb) return b.marketVal - a.marketVal;
        return (va - vb) * mult;
      });
      return copy;
    }

    function thSort(key, label, isNum) {
      const active = sortKey === key;
      const arrow = active ? (sortDir === "asc" ? "↑" : "↓") : "⇅";
      return (
        '<th class="' + (isNum ? "pf-hd-num " : "") + 'pf-hd-th-sort" data-sort-key="' + key + '" data-sort-active="' + (active ? "true" : "false") + '" title="点击按「' + label + '」排序">' +
          "<span>" + label + '</span><span class="pf-hd-sort-ic">' + arrow + "</span>" +
        "</th>"
      );
    }

    function renderDrawdownCell(dd, peakPrice, isParking) {
      if (isParking || dd === null || dd === undefined) {
        return '<span class="pf-hd-muted">—</span>';
      }
      const pctTxt = dd < -0.0005 ? ("−" + (Math.abs(dd) * 100).toFixed(1) + "%") : "0.0%";
      const cls = dd <= -0.08 ? "pf-hd-dd--deep" : dd < -0.005 ? "pf-hd-neg" : "pf-hd-muted";
      return '<span class="' + cls + '" title="较阶段高点 ' + fmtPrice(peakPrice) + ' 回撤">' + pctTxt + "</span>";
    }

    function renderCompositionBar(comp, hideNums) {
      if (hideNums || !comp || !comp.segments || !comp.segments.length) return "";
      let colorIdx = 0;
      const segsWithColor = comp.segments.map((s) => {
        let col;
        if (s.kind === "cash") col = "#d8dde6";
        else if (s.kind === "parking") col = "#aeb6c4";
        else {
          col = SEG_COLORS[colorIdx % SEG_COLORS.length];
          colorIdx += 1;
        }
        return Object.assign({}, s, { color: col });
      });

      const barHtml = segsWithColor
        .map((s) => {
          const clickable = s.kind !== "cash";
          const isSel = compFilter && compFilter.id === s.id;
          const isDim = compFilter && !isSel;
          const pctStr = (s.pct * 100).toFixed(1) + "%";
          return (
            '<button type="button" class="pf-hd-comp-seg' + (isSel ? " is-active" : "") + (isDim ? " is-dim" : "") + '" ' +
              (clickable ? ('data-comp-id="' + escapeHtml(s.id) + '"') : "disabled") +
              ' style="width:' + Math.max(1.2, s.pct * 100).toFixed(2) + "%;background:" + s.color + ';" ' +
              'title="' + escapeHtml(s.label + " · ¥" + fmtMoney(s.amount) + " (" + pctStr + ")" + (clickable ? " · 点击筛选" : "")) + '">' +
            "</button>"
          );
        })
        .join("");

      const legHtml = segsWithColor
        .map((s) => {
          const clickable = s.kind !== "cash";
          const isSel = compFilter && compFilter.id === s.id;
          const isDim = compFilter && !isSel;
          return (
            '<button type="button" class="pf-hd-comp-leg' + (isSel ? " is-active" : "") + (isDim ? " is-dim" : "") + '" ' +
              (clickable ? ('data-comp-id="' + escapeHtml(s.id) + '"') : "disabled") + ">" +
              '<span class="pf-hd-comp-dot" style="background:' + s.color + ';"></span>' +
              "<span>" + escapeHtml(s.label) + "</span>" +
              '<span class="pf-hd-comp-pct">' + (s.pct * 100).toFixed(0) + "%</span>" +
            "</button>"
          );
        })
        .join("");

      const modeSwitchHtml = scope === "all"
        ? '<div class="pf-hd-seg" role="group" aria-label="全盘资产分类方式" style="height:22px;">' +
            '<button type="button" class="pf-hd-seg-btn" style="height:16px;font-size:11px;padding:0 6px;" data-comp-mode="strategy" aria-pressed="' + (compMode === "strategy") + '">按策略</button>' +
            '<button type="button" class="pf-hd-seg-btn" style="height:16px;font-size:11px;padding:0 6px;" data-comp-mode="asset" aria-pressed="' + (compMode === "asset") + '">按资产大类</button>' +
          "</div>"
        : "";

      return (
        '<div class="pf-hd-comp">' +
          '<div class="pf-hd-comp-bar" role="group" aria-label="资产构成占比条">' + barHtml + "</div>" +
          '<div class="pf-hd-comp-row">' +
            '<div class="pf-hd-comp-legs">' + legHtml + "</div>" +
            '<div style="display:inline-flex;align-items:center;gap:6px;flex-shrink:0;">' +
              (compFilter
                ? '<button type="button" class="pf-hd-comp-clear" data-role="clear-comp">筛选：' + escapeHtml(compFilter.label) + " ×</button>"
                : "") +
              modeSwitchHtml +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }

    function renderDividendDrawerBody(item, showExpectedSummary) {
      if (item.isParking) {
        return '<div class="pf-hd-dw-note">策略 C 闲置待投池停泊债券，不参与股息率考核；可随时在「资金台账 → 停泊债调配」变现供达买点挂单使用。</div>';
      }
      const isAlert = item.l4Status === "alert" || item.l4Alert;
      const divLogs = store && store.getDividends
        ? store.getDividends("dividend").filter((d) => d.code === item.code && !d.reversed && !d.reversalOf)
        : [];
      const divRowsHtml = divLogs.length
        ? divLogs
            .map((d) =>
              '<div class="pf-hd-dw-lot-row">' +
                "<span><strong>" + escapeHtml(d.date) + "</strong> · 每股 ¥" + Number(d.dps || 0).toFixed(2) + "</span>" +
                '<span style="color:#94632c;font-weight:600;">+¥' + fmtMoney(d.netAmt) + (d.tax > 0 ? (" (税¥" + fmtMoney(d.tax) + ")") : " · 免税") + "</span>" +
              "</div>"
            )
            .join("")
        : '<div class="pf-hd-dw-empty">尚无历史到账分红记录，派息入账后自动归集</div>';

      const refBuyPrice = item.buyPrice !== undefined ? item.buyPrice : item.avgCost;
      return (
        '<div class="pf-hd-dw-note' + (isAlert ? " pf-hd-dw-note--alert" : "") + '">' +
          "<strong>" + (isAlert ? "⚠ 年度体检除名提示：" : "年度体检与特许权备注：") + "</strong>" +
          escapeHtml(item.l4Note || "特许经营与财务体检正常，继续长期持有收息") +
        "</div>" +
        '<div class="pf-hd-dw-grid">' +
          (showExpectedSummary
            ? '<div class="pf-hd-dw-kv"><span>预期年分红 / YoC</span><strong style="color:#94632c;">¥' + fmtMoney(item.expectedAnnualDiv || 0) + " (" + ((item.yocPct || 0) * 100).toFixed(2) + "%)</strong></div>" +
              '<div class="pf-hd-dw-kv"><span>满 1 年免税</span><strong>' + (item.taxFree ? "✓ 已满 1 年免税" : ((item.heldDays || 0) + " 天 (10%税)")) + "</strong></div>"
            : '<div class="pf-hd-dw-kv"><span>建仓日期</span><strong>' + escapeHtml(item.buyDate || "—") + " · 持 " + (item.heldDays || 0) + " 天</strong></div>" +
              '<div class="pf-hd-dw-kv"><span>成本均价 / 现价</span><strong>¥' + Number(refBuyPrice || 0).toFixed(2) + " / ¥" + Number(item.curPrice || 0).toFixed(2) + "</strong></div>") +
        "</div>" +
        '<div class="pf-hd-dw-lots">' +
          '<span class="pf-hd-dw-sec-lbl">历史实收分红（' + divLogs.length + " 笔）</span>" +
          divRowsHtml +
        "</div>"
      );
    }

    function renderDrawer(lotsList, symList, activeGroupBy) {
      if (!selectedKey || mode === "empty" || activeGroupBy === "breakout") return "";
      let item = null;
      if (activeGroupBy === "lots" || activeGroupBy === "dividend") {
        item = lotsList.find((x) => x.lotId === selectedKey) || null;
      } else {
        item = symList.find((x) => x.key === selectedKey) || null;
      }
      if (!item || item.isBreakoutOnly) return "";

      /* 策略 C · 瘦身去重抽屉：仅展示表格看不到的体检全文、均价参考与历次实收分红 + 跨页直达 */
      if (activeGroupBy === "dividend") {
        const isAlert = !item.isParking && item.l4Status === "alert";
        return (
          '<aside class="pf-hd-drawer" aria-label="永续红利持仓详情">' +
            '<div class="pf-hd-dw-head">' +
              '<div><span class="pf-hd-dw-title">' + escapeHtml(item.name) + ' <span class="pf-hd-code">' + escapeHtml(item.code) + "</span></span>" +
                (item.isParking
                  ? '<span class="pf-hd-badge pf-hd-badge--park">现金停泊</span>'
                  : isAlert
                    ? '<span class="pf-hd-badge pf-hd-badge--risk">待除名</span>'
                    : "") +
              "</div>" +
              '<button type="button" class="pf-hd-btn" data-role="close-drawer">✕</button>' +
            "</div>" +
            '<div class="pf-hd-dw-body">' +
              renderDividendDrawerBody(item, false) +
            "</div>" +
            '<div class="pf-hd-dw-foot">' +
              '<button type="button" class="pf-hd-btn" data-dw-ledger="' + escapeHtml(item.name) + '">看流水 ↗</button>' +
              (!item.isParking
                ? (isAlert
                    ? '<button type="button" class="pf-hd-dw-primary" data-dw-div="annual">去年度池清仓 ↗</button>'
                    : '<button type="button" class="pf-hd-btn" data-dw-div="l3">去策略 C ↗</button>')
                : "") +
            "</div>" +
          "</aside>"
        );
      }

      /* 策略 A · 瘦身去重抽屉：聚焦迷你止损轨迹图 + 移动风控线上下文 + 快捷出口，不重复抄表格字段 */
      if (activeGroupBy === "lots") {
        const riskTxt = item.isParking
          ? "现金停泊资产（不设风控止损线）"
          : item.riskLine
            ? (item.stickyRebounded
                ? (fmtPrice(item.riskLine) + "（挂起平仓 · 已反弹）")
                : item.breachedRisk
                  ? (fmtPrice(item.riskLine) + "（已触线 −" + (Math.abs(item.distToRiskPct) * 100).toFixed(1) + "%）")
                  : (fmtPrice(item.riskLine) + "（余 " + (item.distToRiskPct * 100).toFixed(1) + "%）"))
            : "长期持有（无移动止损线）";
        const sparkHtml = renderDrawerSparkline({
          seedKey: item.lotId,
          costPrice: item.buyPrice,
          curPrice: item.curPrice,
          peakPrice: item.peakPrice,
          riskLine: item.riskLine,
          isParking: item.isParking,
          fmtPrice
        });

        return (
          '<aside class="pf-hd-drawer" aria-label="持仓批次详情">' +
            '<div class="pf-hd-dw-head">' +
              '<div><span class="pf-hd-dw-title">' + escapeHtml(item.name) + ' <span class="pf-hd-batch-pill">' + escapeHtml(shortBatchTag(item)) + "</span></span>" +
                (item.isParking ? '<span class="pf-hd-badge pf-hd-badge--park">现金停泊</span>' : "") +
              "</div>" +
              '<button type="button" class="pf-hd-btn" data-role="close-drawer">✕</button>' +
            "</div>" +
            '<div class="pf-hd-dw-body">' +
              sparkHtml +
              '<div class="pf-hd-dw-grid">' +
                '<div class="pf-hd-dw-kv"><span>批次号 · 赛道</span><strong>' + escapeHtml(item.lotId + " · " + item.track) + "</strong></div>" +
                '<div class="pf-hd-dw-kv"><span>移动风控线</span><strong>' + riskTxt + "</strong></div>" +
              "</div>" +
            "</div>" +
            '<div class="pf-hd-dw-foot">' +
              '<button type="button" class="pf-hd-btn" data-dw-ledger="' + escapeHtml(item.name) + '">看流水 ↗</button>' +
              (item.canOpenTrend ? '<button type="button" class="pf-hd-btn" data-dw-trend="' + escapeHtml(item.etfId) + '">看趋势图 ↗</button>' : "") +
              (item.canOpenExit
                ? '<button type="button" class="pf-hd-dw-primary" data-dw-exit="' + escapeHtml(item.lotId) + '">去卖出 / 减仓 ↗</button>'
                : "") +
            "</div>" +
          "</aside>"
        );
      }

      /* 全盘汇总（按标的）瘦身去重抽屉：策略 C 个股看收息与体检；策略 A / 多批次标的看轨迹图与底层批次拆解 */
      if (item.isDividendOnly && !item.isParking) {
        const isAlert = Boolean(item.l4Alert || item.l4Status === "alert");
        return (
          '<aside class="pf-hd-drawer" aria-label="标的汇总持仓详情">' +
            '<div class="pf-hd-dw-head">' +
              '<div><span class="pf-hd-dw-title">' + escapeHtml(item.name) + ' <span class="pf-hd-code">' + escapeHtml(item.code) + "</span></span>" +
                (isAlert ? '<span class="pf-hd-badge pf-hd-badge--risk">待除名</span>' : "") +
              "</div>" +
              '<button type="button" class="pf-hd-btn" data-role="close-drawer">✕</button>' +
            "</div>" +
            '<div class="pf-hd-dw-body">' +
              renderDividendDrawerBody(item, true) +
            "</div>" +
            '<div class="pf-hd-dw-foot">' +
              '<button type="button" class="pf-hd-btn" data-dw-ledger="' + escapeHtml(item.name) + '">看流水 ↗</button>' +
              (isAlert
                ? '<button type="button" class="pf-hd-dw-primary" data-dw-div="annual">去年度池清仓 ↗</button>'
                : '<button type="button" class="pf-hd-dw-primary" data-dw-div="l3">看策略 C ↗</button>') +
            "</div>" +
          "</aside>"
        );
      }

      const sparkHtml = renderDrawerSparkline({
        seedKey: item.code,
        costPrice: item.avgCost,
        curPrice: item.curPrice,
        peakPrice: item.peakPrice,
        riskLine: item.riskLine,
        isParking: item.isParking,
        fmtPrice
      });
      const subLotsHtml = item.lots
        .map((l) => {
          const c = l.pnlAmt >= 0 ? "pf-hd-pos" : "pf-hd-neg";
          return (
            '<div class="pf-hd-dw-lot-row">' +
              "<span><strong>" + escapeHtml(l.lotId) + "</strong> · " + l.shares.toLocaleString("zh-CN") + " 股</span>" +
              '<span class="' + c + '">' + fmtPct(l.pnlPct, 1) + " · ¥" + fmtMoney(l.marketVal) + "</span>" +
            "</div>"
          );
        })
        .join("");

      return (
        '<aside class="pf-hd-drawer" aria-label="标的汇总持仓详情">' +
          '<div class="pf-hd-dw-head">' +
            '<div><span class="pf-hd-dw-title">' + escapeHtml(item.name) + ' <span class="pf-hd-code">' + escapeHtml(item.code) + "</span></span>" +
              (item.isParking ? '<span class="pf-hd-badge pf-hd-badge--park">现金停泊</span>' : "") +
            "</div>" +
            '<button type="button" class="pf-hd-btn" data-role="close-drawer">✕</button>' +
          "</div>" +
          '<div class="pf-hd-dw-body">' +
            sparkHtml +
            (item.lots.length > 0
              ? '<div class="pf-hd-dw-lots"><span class="pf-hd-dw-sec-lbl">底层持仓批次拆解（' + item.lotCount + " 批）</span>" + subLotsHtml + "</div>"
              : "") +
          "</div>" +
          '<div class="pf-hd-dw-foot">' +
            '<button type="button" class="pf-hd-btn" data-dw-ledger="' + escapeHtml(item.name) + '">看流水 ↗</button>' +
            (item.canOpenTrend ? '<button type="button" class="pf-hd-dw-primary" data-dw-trend="' + escapeHtml(item.etfId) + '">看趋势图 ↗</button>' : "") +
          "</div>" +
        "</aside>"
      );
    }

    /* 策略 A · 按独立批次（风控视角）：去掉多余「策略」列，合并「标的/批次」去重，新增「当前回撤」列 */
    function renderLotsTable(list, isAbs, hasFilter) {
      if (!list.length) {
        return '<div class="pf-hd-empty"><strong>当前筛选下暂无在途持仓</strong><span>可清空顶部色块筛选、状态快筛或搜索条件</span></div>';
      }
      const totMv = list.reduce((s, l) => s + l.marketVal, 0);
      const totPnl = list.reduce((s, l) => s + l.pnlAmt, 0);
      const rowsHtml = list
        .map((l) => {
          const pnlCls = l.pnlAmt >= 0 ? "pf-hd-pos" : "pf-hd-neg";
          let riskCell = '<span class="pf-hd-muted">—</span>';
          if (l.isParking) {
            riskCell = '<span class="pf-hd-badge pf-hd-badge--park">现金停泊</span>';
          } else if (l.distToRiskPct !== null) {
            if (l.stickyRebounded) {
              riskCell = '<span class="pf-hd-badge pf-hd-badge--risk" title="信号 ' + escapeHtml(l.stickyStopSince) + ' 起挂起未卖，虽已反弹回止损线上方，按纪律仍须平仓">挂起平仓(已反弹)</span>';
            } else if (l.breachedRisk) {
              riskCell = '<span class="pf-hd-badge pf-hd-badge--risk" title="' + (l.stickyStopSince ? ("信号 " + escapeHtml(l.stickyStopSince) + " 起已挂起未卖") : "跌破移动止损线") + '">已触线 ' + (l.distToRiskPct * 100).toFixed(1) + "%</span>";
            } else {
              const span = l.riskSpanPct || 0.10;
              const usedPct = Math.max(0, Math.min(100, (1 - l.distToRiskPct / span) * 100));
              const fillCls = l.nearRisk ? "pf-hd-fill--warn" : "";
              riskCell =
                '<span class="pf-hd-bar-cell" title="移动止损线 ' + fmtPrice(l.riskLine) + '">' +
                  '<span class="pf-hd-track"><span class="pf-hd-fill ' + fillCls + '" style="width:' + usedPct.toFixed(0) + '%;"></span></span>' +
                  '<span class="' + (l.nearRisk ? "pf-hd-warn" : "") + '">余 ' + (l.distToRiskPct * 100).toFixed(1) + "%</span>" +
                "</span>";
            }
          }
          return (
            '<tr data-row-key="' + escapeHtml(l.lotId) + '" data-selected="' + (selectedKey === l.lotId ? "true" : "false") + '" data-parking="' + (l.isParking ? "true" : "false") + '"' + (l.breachedRisk ? ' data-risk="breached"' : "") + ">" +
              '<td>' +
                '<span class="pf-hd-name">' + escapeHtml(l.name) + "</span>" +
                '<span class="pf-hd-code">' + escapeHtml(l.code.replace(/\.(SH|SZ)$/i, "")) + "</span>" +
                (l.isParking
                  ? '<span class="pf-hd-badge pf-hd-badge--park">停泊</span>'
                  : '<span class="pf-hd-batch-pill" title="批次号 ' + escapeHtml(l.lotId) + '">' + escapeHtml(shortBatchTag(l)) + "</span>") +
              "</td>" +
              "<td>" + escapeHtml(l.track) + "</td>" +
              "<td>" + escapeHtml(l.buyDate) + "</td>" +
              '<td class="pf-hd-num">' + l.shares.toLocaleString("zh-CN") + "</td>" +
              '<td class="pf-hd-num">' + fmtPrice(l.buyPrice) + "</td>" +
              '<td class="pf-hd-num">' + fmtPrice(l.curPrice) + "</td>" +
              '<td class="pf-hd-num">' + renderDrawdownCell(l.drawdownPct, l.peakPrice, l.isParking) + "</td>" +
              '<td class="pf-hd-num">' + riskCell + "</td>" +
              '<td class="pf-hd-num ' + pnlCls + '">' + fmtSigned(l.pnlAmt) + " (" + fmtPct(l.pnlPct, 1) + ")</td>" +
              '<td class="pf-hd-num"><strong>¥' + fmtMoney(l.marketVal) + "</strong></td>" +
            "</tr>"
          );
        })
        .join("");

      const stratLotCnt = list.filter((l) => !l.isParking).length;
      const parkLotCnt = list.filter((l) => l.isParking).length;
      const lotFootText = (hasFilter ? "当前筛选合计" : "合计") + "（策略持仓 " + stratLotCnt + " 批" + (parkLotCnt > 0 ? (" · 现金停泊 " + parkLotCnt + " 笔") : "") + "）";
      return (
        '<table class="pf-hd-table">' +
          "<colgroup>" +
            '<col style="width:21%;"><col style="width:9%;"><col style="width:10%;">' +
            '<col style="width:7%;"><col style="width:7.5%;"><col style="width:7.5%;">' +
            '<col style="width:8.5%;"><col style="width:11%;"><col style="width:10.5%;"><col style="width:8%;">' +
          "</colgroup>" +
          "<thead><tr>" +
            "<th>" + (isAbs ? "标的 / 批次" : "标的 / 批次") + "</th>" +
            "<th>赛道</th>" +
            thSort("buyDate", "建仓日", false) +
            '<th class="pf-hd-num">股数</th>' +
            '<th class="pf-hd-num">成本价</th>' +
            '<th class="pf-hd-num">现价</th>' +
            thSort("drawdownPct", "当前回撤", true) +
            thSort("distToRiskPct", "距风控余量", true) +
            thSort("pnlAmt", "浮动盈亏", true) +
            thSort("marketVal", "当前市值", true) +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
          "<tfoot><tr>" +
            '<td colspan="8">' + lotFootText + "</td>" +
            '<td class="pf-hd-num ' + (totPnl >= 0 ? "pf-hd-pos" : "pf-hd-neg") + '">¥' + fmtSigned(totPnl) + "</td>" +
            '<td class="pf-hd-num">¥' + fmtMoney(totMv) + "</td>" +
          "</tr></tfoot>" +
        "</table>"
      );
    }

    /* 按标的汇总（仓位视角）：全盘汇总用通用「资产类别 + 归属策略」且去掉策略A专属批次数列；单策略内去掉冗余归属策略列改显赛道 */
    function renderSymbolTable(list, isAbs, hasFilter) {
      if (!list.length) {
        return '<div class="pf-hd-empty"><strong>当前筛选下暂无在途持仓</strong><span>可清空顶部色块筛选、状态快筛或搜索条件</span></div>';
      }
      const isAllScope = scope === "all";
      const totMv = list.reduce((s, x) => s + x.marketVal, 0);
      const totPnl = list.reduce((s, x) => s + x.pnlAmt, 0);
      const totW = list.reduce((s, x) => s + x.weightPct, 0);
      const maxWeight = Math.max(0.32, Math.max.apply(null, list.map((x) => x.weightPct || 0)));

      const rowsHtml = list
        .map((x) => {
          const pnlCls = x.pnlAmt >= 0 ? "pf-hd-pos" : "pf-hd-neg";
          const barW = Math.max(3, Math.min(100, (x.weightPct / maxWeight) * 100));
          const multiLotPill = !x.isParking && x.lotCount > 1
            ? '<span class="pf-hd-batch-pill" title="包含 ' + x.lotCount + ' 个独立批次">' + x.lotCount + "批</span>"
            : "";
          const catCells = isAllScope
            ? "<td>" + escapeHtml(x.assetType) + "</td><td>" + escapeHtml(x.strategyLabel) + "</td>"
            : "<td>" + escapeHtml(x.track) + "</td>";
          const alertTag = !x.isParking && x.isBreakoutOnly && x.stopTriggered
            ? '<span class="pf-hd-badge pf-hd-badge--risk">⚠ 已触止损</span>'
            : !x.isParking && x.isBreakoutOnly && x.canAddNow
              ? '<span class="pf-hd-badge pf-hd-badge--park" style="background:var(--highlight-soft);color:var(--highlight-text);border-color:var(--highlight-light);">✦ 可加仓</span>'
              : !x.isParking && x.breachedRisk
                ? '<span class="pf-hd-badge pf-hd-badge--risk">⚠ 止损挂起</span>'
                : !x.isParking && x.l4Alert
                  ? '<span class="pf-hd-badge pf-hd-badge--risk">⚠ 待除名</span>'
                  : "";
          const rowBreached = Boolean(x.breachedRisk || x.stopTriggered || x.l4Alert);
          const brkNavAttr = (!x.isParking && x.isBreakoutOnly)
            ? (' data-brk-jump="' + escapeHtml(x.holdingId || x.code) + '" title="点击直达策略 B 持仓管理查看 60 根 K 线与分批明细"')
            : "";

          return (
            '<tr data-row-key="' + escapeHtml(x.key) + '"' + brkNavAttr + ' data-selected="' + (selectedKey === x.key ? "true" : "false") + '" data-parking="' + (x.isParking ? "true" : "false") + '"' + (rowBreached ? ' data-risk="breached"' : "") + ">" +
              '<td>' +
                '<span class="pf-hd-name">' + escapeHtml(x.name) + "</span>" +
                '<span class="pf-hd-code">' + escapeHtml(x.code.replace(/\.(SH|SZ)$/i, "")) + "</span>" +
                multiLotPill +
                alertTag +
                (x.isParking ? '<span class="pf-hd-badge pf-hd-badge--park">现金停泊</span>' : "") +
              "</td>" +
              catCells +
              '<td class="pf-hd-num">' + x.shares.toLocaleString("zh-CN") + "</td>" +
              '<td class="pf-hd-num">' + fmtAssetPrice(x.avgCost, x.assetType) + "</td>" +
              '<td class="pf-hd-num">' + fmtAssetPrice(x.curPrice, x.assetType) + "</td>" +
              '<td class="pf-hd-num">' + renderDrawdownCell(x.drawdownPct, x.peakPrice, x.isParking) + "</td>" +
              '<td class="pf-hd-num">' +
                '<span class="pf-hd-bar-cell">' +
                  '<span class="pf-hd-track"><span class="pf-hd-fill" style="width:' + barW.toFixed(0) + '%;"></span></span>' +
                  "<span>" + (x.weightPct * 100).toFixed(1) + "%</span>" +
                "</span>" +
              "</td>" +
              '<td class="pf-hd-num ' + pnlCls + '">' + fmtSigned(x.pnlAmt) + " (" + fmtPct(x.pnlPct, 1) + ")</td>" +
              '<td class="pf-hd-num"><strong>¥' + fmtMoney(x.marketVal) + "</strong></td>" +
            "</tr>"
          );
        })
        .join("");

      const footSpan = isAllScope ? 7 : 6;
      const stratSymCnt = list.filter((x) => !x.isParking).length;
      const parkSymCnt = list.filter((x) => x.isParking).length;
      const symFootText = (hasFilter ? "当前筛选合计" : "合计") + "（策略标的 " + stratSymCnt + " 只" + (parkSymCnt > 0 ? (" · 现金停泊 " + parkSymCnt + " 只") : "") + "）";
      const symColgroup = isAllScope
        ? "<colgroup>" +
            '<col style="width:22%;"><col style="width:9%;"><col style="width:8%;">' +
            '<col style="width:8%;"><col style="width:8%;"><col style="width:8%;">' +
            '<col style="width:8.5%;"><col style="width:10.5%;"><col style="width:10%;"><col style="width:8%;">' +
          "</colgroup>"
        : "<colgroup>" +
            '<col style="width:23%;"><col style="width:10%;"><col style="width:8.5%;">' +
            '<col style="width:8.5%;"><col style="width:8.5%;"><col style="width:9%;">' +
            '<col style="width:12%;"><col style="width:11.5%;"><col style="width:9%;">' +
          "</colgroup>";
      return (
        '<table class="pf-hd-table">' +
          symColgroup +
          "<thead><tr>" +
            "<th>标的</th>" +
            (isAllScope
              ? "<th>资产类别</th><th>" + (isAbs ? "归属业务线" : "归属策略") + "</th>"
              : "<th>赛道</th>") +
            '<th class="pf-hd-num">总股数</th>' +
            '<th class="pf-hd-num">加权均价</th>' +
            '<th class="pf-hd-num">现价</th>' +
            thSort("drawdownPct", "当前回撤", true) +
            thSort("weightPct", "占总资产", true) +
            thSort("pnlAmt", "浮动盈亏", true) +
            thSort("marketVal", "当前市值", true) +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
          "<tfoot><tr>" +
            '<td colspan="' + footSpan + '">' + symFootText + "</td>" +
            '<td class="pf-hd-num">' + (totW * 100).toFixed(1) + "%</td>" +
            '<td class="pf-hd-num ' + (totPnl >= 0 ? "pf-hd-pos" : "pf-hd-neg") + '">¥' + fmtSigned(totPnl) + "</td>" +
            '<td class="pf-hd-num">¥' + fmtMoney(totMv) + "</td>" +
          "</tr></tfoot>" +
        "</table>"
      );
    }

    /* 策略 C · 永续红利专属持仓视角（永不止损，支持停泊债置底；聚焦常规 DPS、预期年分红、YoC、满 1 年免税与年度体检） */
    function renderDividendHoldingsTable(list, hasFilter) {
      if (!list.length) {
        return '<div class="pf-hd-empty"><strong>当前筛选下暂无在途持仓</strong><span>可清空顶部色块筛选、状态快筛或搜索条件</span></div>';
      }
      const stratList = list.filter((l) => !l.isParking);
      const parkCount = list.length - stratList.length;
      const totCost = list.reduce((s, l) => s + l.costVal, 0);
      const stratCost = stratList.reduce((s, l) => s + l.costVal, 0);
      const totMv = list.reduce((s, l) => s + l.marketVal, 0);
      const totExpDiv = stratList.reduce((s, l) => s + (l.expectedAnnualDiv || 0), 0);
      const avgYoc = stratCost > 0 ? (totExpDiv / stratCost) : 0;

      const rowsHtml = list
        .map((l) => {
          if (l.isParking) {
            return (
              '<tr data-row-key="' + escapeHtml(l.lotId) + '" data-selected="' + (selectedKey === l.lotId ? "true" : "false") + '" data-parking="true">' +
                '<td><span class="pf-hd-name">' + escapeHtml(l.name) + '</span><span class="pf-hd-code">' + escapeHtml(l.code.replace(/\.(SH|SZ)$/i, "")) + '</span><span class="pf-hd-badge pf-hd-badge--park">停泊</span></td>' +
                "<td>现金停泊</td>" +
                '<td class="pf-hd-num">' + l.shares.toLocaleString("zh-CN") + "</td>" +
                '<td class="pf-hd-num">¥' + fmtMoney(l.costVal) + "</td>" +
                '<td class="pf-hd-num pf-hd-muted">—</td>' +
                '<td class="pf-hd-num pf-hd-muted">—</td>' +
                '<td class="pf-hd-num pf-hd-muted">—</td>' +
                '<td class="pf-hd-num pf-hd-muted">—</td>' +
                '<td class="pf-hd-num"><span class="pf-hd-badge pf-hd-badge--park">停泊债</span></td>' +
                '<td class="pf-hd-num"><strong>¥' + fmtMoney(l.marketVal) + "</strong></td>" +
              "</tr>"
            );
          }
          const isAlert = l.l4Status === "alert";
          const taxBadge = l.taxFree
            ? '<span class="pf-hd-badge pf-hd-badge--park" style="background:var(--highlight-soft);color:var(--highlight-text);border-color:var(--highlight-light);">✓ 满1年免税</span>'
            : '<span class="pf-hd-muted">' + l.heldDays + "天 (10%税)</span>";
          const l4Badge = isAlert
            ? '<span class="pf-hd-badge pf-hd-badge--risk" title="' + escapeHtml(l.l4Note) + '">⚠ 待除名</span>'
            : '<span class="pf-hd-muted" title="' + escapeHtml(l.l4Note) + '">✓ 正常</span>';
          return (
            '<tr data-row-key="' + escapeHtml(l.lotId) + '" data-selected="' + (selectedKey === l.lotId ? "true" : "false") + '"' + (isAlert ? ' data-risk="breached"' : "") + ">" +
              '<td>' +
                '<span class="pf-hd-name">' + escapeHtml(l.name) + "</span>" +
                '<span class="pf-hd-code">' + escapeHtml(l.code.replace(/\.(SH|SZ)$/i, "")) + "</span>" +
              "</td>" +
              "<td>" + escapeHtml(l.track) + "</td>" +
              '<td class="pf-hd-num">' + l.shares.toLocaleString("zh-CN") + "</td>" +
              '<td class="pf-hd-num">¥' + fmtMoney(l.costVal) + "</td>" +
              '<td class="pf-hd-num">¥' + Number(l.dps || 0).toFixed(2) + "</td>" +
              '<td class="pf-hd-num"><strong style="color:#94632c;">¥' + fmtMoney(l.expectedAnnualDiv || 0) + "</strong></td>" +
              '<td class="pf-hd-num"><strong>' + ((l.yocPct || 0) * 100).toFixed(2) + "%</strong></td>" +
              '<td class="pf-hd-num">' + taxBadge + "</td>" +
              '<td class="pf-hd-num">' + l4Badge + "</td>" +
              '<td class="pf-hd-num"><strong>¥' + fmtMoney(l.marketVal) + "</strong></td>" +
            "</tr>"
          );
        })
        .join("");

      const footText = (hasFilter ? "当前筛选合计" : "合计") + "（永续红利 " + stratList.length + " 只" + (parkCount > 0 ? (" · 现金停泊 " + parkCount + " 只") : "") + "）";
      return (
        '<table class="pf-hd-table">' +
          "<colgroup>" +
            '<col style="width:17%;"><col style="width:9%;"><col style="width:7.5%;">' +
            '<col style="width:9.5%;"><col style="width:8%;"><col style="width:10%;">' +
            '<col style="width:10%;"><col style="width:10.5%;"><col style="width:8.5%;"><col style="width:10%;">' +
          "</colgroup>" +
          "<thead><tr>" +
            "<th>标的</th>" +
            "<th>赛道归类</th>" +
            '<th class="pf-hd-num">持股数</th>' +
            thSort("costVal", "投入成本", true) +
            '<th class="pf-hd-num">常规 DPS</th>' +
            thSort("expectedAnnualDiv", "预期年分红", true) +
            thSort("yocPct", "成本股息率 YoC", true) +
            '<th class="pf-hd-num">满 1 年免税</th>' +
            '<th class="pf-hd-num">年度体检</th>' +
            thSort("marketVal", "当前市值", true) +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
          "<tfoot><tr>" +
            '<td colspan="3">' + footText + "</td>" +
            '<td class="pf-hd-num">¥' + fmtMoney(totCost) + "</td>" +
            '<td class="pf-hd-num pf-hd-muted">—</td>' +
            '<td class="pf-hd-num" style="color:#94632c;">¥' + fmtMoney(totExpDiv) + "</td>" +
            '<td class="pf-hd-num">' + (avgYoc * 100).toFixed(2) + "%</td>" +
            '<td colspan="2" class="pf-hd-num pf-hd-muted">—</td>' +
            '<td class="pf-hd-num">¥' + fmtMoney(totMv) + "</td>" +
          "</tr></tfoot>" +
        "</table>"
      );
    }

    /* 策略 B · 趋势突破专属只读持仓视角（固定 1R / 最多加 3 次；无重复抽屉，点击行直达策略 B 持仓管理） */
    function renderBreakoutHoldingsTable(list, hasFilter) {
      if (!list.length) {
        return '<div class="pf-hd-empty"><strong>当前筛选下暂无策略 B 在途持仓</strong><span>可清空顶部色块筛选、状态快筛或搜索条件</span></div>';
      }
      const stratList = list.filter((l) => !l.isParking);
      const parkCount = list.length - stratList.length;
      const totMv = list.reduce((s, l) => s + l.marketVal, 0);
      const totPnl = list.reduce((s, l) => s + l.pnlAmt, 0);
      const totLocked = stratList.reduce((s, l) => s + Math.max(0, l.lockedProfitYuan || 0), 0);
      const ref1R = (stratList[0] && stratList[0].riskUnitR) || 2000;
      const totPnlR = ref1R > 0 ? totPnl / ref1R : 0;
      const totLockedR = ref1R > 0 ? totLocked / ref1R : 0;

      const rowsHtml = list
        .map((l) => {
          if (l.isParking) {
            return (
              '<tr data-row-key="' + escapeHtml(l.lotId) + '" data-parking="true">' +
                '<td><span class="pf-hd-name">' + escapeHtml(l.name) + '</span><span class="pf-hd-code">' + escapeHtml(l.code.replace(/\.(SH|SZ)$/i, "")) + '</span><span class="pf-hd-badge pf-hd-badge--park">停泊</span></td>' +
                "<td>现金停泊</td>" +
                '<td class="pf-hd-num pf-hd-muted">—</td>' +
                '<td class="pf-hd-num">' + l.shares.toLocaleString("zh-CN") + "</td>" +
                '<td class="pf-hd-num">' + fmtPrice(l.buyPrice) + " / " + fmtPrice(l.curPrice) + "</td>" +
                '<td class="pf-hd-num"><span class="pf-hd-badge pf-hd-badge--park">停泊债</span></td>' +
                '<td class="pf-hd-num pf-hd-muted">—</td>' +
                '<td class="pf-hd-num ' + (l.pnlAmt >= 0 ? "pf-hd-pos" : "pf-hd-neg") + '">' + fmtSigned(l.pnlAmt) + "</td>" +
                '<td class="pf-hd-num"><strong>¥' + fmtMoney(l.marketVal) + "</strong></td>" +
              "</tr>"
            );
          }
          const pnlCls = l.pnlAmt >= 0 ? "pf-hd-pos" : "pf-hd-neg";
          const maxAdd = l.maxAddCount || 3;
          const addCnt = l.addCount || 0;
          const isCapped = addCnt >= maxAdd;
          const addBadge = isCapped
            ? '<span class="pf-hd-badge pf-hd-badge--park" title="已达单票最大加仓上限（1 底仓 + 3 次加仓）">' + addCnt + "/" + maxAdd + "满</span>"
            : '<span style="font-variant-numeric:tabular-nums;">' + addCnt + "/" + maxAdd + "次</span>";
          const statusBadge = l.stopTriggered
            ? '<span class="pf-hd-badge pf-hd-badge--risk">⚠ 已触止损</span>'
            : l.canAddNow
              ? '<span class="pf-hd-badge pf-hd-badge--park" style="background:var(--highlight-soft);color:var(--highlight-text);border-color:var(--highlight-light);" title="五闸全过 · 释放可加 ' + (l.releasedShares || 0) + ' 股">✦ 可加仓</span>'
              : "";
          let stopCell = '<span class="pf-hd-muted">—</span>';
          if (l.riskLine) {
            if (l.stopTriggered || (l.distToRiskPct !== null && l.distToRiskPct <= 0)) {
              stopCell = '<span class="pf-hd-badge pf-hd-badge--risk" title="收盘价已跌破移动止损价 ¥' + Number(l.riskLine).toFixed(2) + '">已触 ¥' + Number(l.riskLine).toFixed(2) + "</span>";
            } else {
              const distPct = l.distToRiskPct || 0;
              const usedPct = Math.max(0, Math.min(100, (1 - distPct / 0.12) * 100));
              const fillCls = l.nearRisk ? "pf-hd-fill--warn" : "";
              stopCell =
                '<span class="pf-hd-bar-cell" title="移动止损价 ¥' + Number(l.riskLine).toFixed(2) + '（距现价余 ' + (distPct * 100).toFixed(1) + '%）">' +
                  '<span class="pf-hd-track"><span class="pf-hd-fill ' + fillCls + '" style="width:' + usedPct.toFixed(0) + '%;"></span></span>' +
                  '<span class="' + (l.nearRisk ? "pf-hd-warn" : "") + '">¥' + Number(l.riskLine).toFixed(2) + "</span>" +
                "</span>";
            }
          }
          const lockedCell = l.lockedProfitYuan > 0.5
            ? '<span style="color:#94632c;font-weight:600;">+¥' + fmtMoney(l.lockedProfitYuan) + " (+" + Number(l.lockedProfitR || 0).toFixed(1) + "R)</span>"
            : '<span class="pf-hd-warn">在险 ¥' + fmtMoney(l.occupiedRiskYuan || 0) + "</span>";
          const pnlRStr = (l.pnlR >= 0 ? "+" : "−") + Math.abs(l.pnlR || 0).toFixed(1) + "R";
          return (
            '<tr data-row-key="' + escapeHtml(l.lotId) + '" data-brk-jump="' + escapeHtml(l.lotId) + '"' + (l.stopTriggered ? ' data-risk="breached"' : "") + ' title="点击直达策略 B 持仓管理查看 60 根 K 线与分批明细">' +
              '<td>' +
                '<span class="pf-hd-name">' + escapeHtml(l.name) + "</span>" +
                '<span class="pf-hd-code">' + escapeHtml(l.code.replace(/\.(SH|SZ)$/i, "")) + "</span>" +
                statusBadge +
              "</td>" +
              "<td>" + escapeHtml(l.subShort || l.track) + "</td>" +
              '<td class="pf-hd-num">' + addBadge + "</td>" +
              '<td class="pf-hd-num">' + l.shares.toLocaleString("zh-CN") + "</td>" +
              '<td class="pf-hd-num">' + Number(l.buyPrice).toFixed(2) + " / " + Number(l.curPrice).toFixed(2) + "</td>" +
              '<td class="pf-hd-num">' + stopCell + "</td>" +
              '<td class="pf-hd-num">' + lockedCell + "</td>" +
              '<td class="pf-hd-num ' + pnlCls + '">' + fmtSigned(l.pnlAmt) + " (" + pnlRStr + ")</td>" +
              '<td class="pf-hd-num"><strong>¥' + fmtMoney(l.marketVal) + "</strong></td>" +
            "</tr>"
          );
        })
        .join("");

      const footText = (hasFilter ? "当前筛选合计" : "合计") + "（突破持仓 " + stratList.length + " 只" + (parkCount > 0 ? (" · 现金停泊 " + parkCount + " 只") : "") + " · 点击任意行直达持仓管理 ↗）";
      return (
        '<table class="pf-hd-table">' +
          "<colgroup>" +
            '<col style="width:20%;"><col style="width:7.5%;"><col style="width:8%;">' +
            '<col style="width:7.5%;"><col style="width:11.5%;"><col style="width:13%;">' +
            '<col style="width:11.5%;"><col style="width:11.5%;"><col style="width:9.5%;">' +
          "</colgroup>" +
          "<thead><tr>" +
            "<th>标的</th>" +
            "<th>子策略</th>" +
            thSort("addCount", "加仓进度", true) +
            '<th class="pf-hd-num">持股数</th>' +
            '<th class="pf-hd-num">均价 / 现价</th>' +
            thSort("distToRiskPct", "移动止损", true) +
            thSort("lockedProfitYuan", "已锁实盈", true) +
            thSort("pnlAmt", "浮动盈亏 (R)", true) +
            thSort("marketVal", "当前市值", true) +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
          "<tfoot><tr>" +
            '<td colspan="6">' + footText + "</td>" +
            '<td class="pf-hd-num" style="color:#94632c;">+¥' + fmtMoney(totLocked) + " (+" + totLockedR.toFixed(1) + "R)</td>" +
            '<td class="pf-hd-num ' + (totPnl >= 0 ? "pf-hd-pos" : "pf-hd-neg") + '">¥' + fmtSigned(totPnl) + " (" + (totPnlR >= 0 ? "+" : "−") + Math.abs(totPnlR).toFixed(1) + "R)</td>" +
            '<td class="pf-hd-num">¥' + fmtMoney(totMv) + "</td>" +
          "</tr></tfoot>" +
        "</table>"
      );
    }

    function render(preserveScroll) {
      if (!store) {
        container.innerHTML = "";
        return;
      }
      const prevBody = preserveScroll ? container.querySelector(".pf-hd-body") : null;
      const savedScroll = prevBody ? prevBody.scrollTop : 0;
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";
      const scopeMeta = store.getStrategyMeta ? store.getStrategyMeta(scope) : { id: scope, planned: false, supportsLots: scope === "rotation" };
      const isPlanned = Boolean(scopeMeta.planned);
      const canToggleLots = Boolean(scopeMeta.supportsLots);
      const isDividendScope = scope === "dividend";
      const isBreakoutScope = scope === "breakout";
      const effectiveGroupBy = isDividendScope ? "dividend" : isBreakoutScope ? "breakout" : (canToggleLots ? groupBy : "symbol");

      const sum = store.getSummary(scope);
      const comp = store.getComposition ? store.getComposition(scope, scope === "all" ? compMode : "track") : { segments: [] };
      const rawLots = (isEmpty || isPlanned) ? [] : store.getHoldingsByLot(scope, { query, showParking });
      const rawSyms = (isEmpty || isPlanned) ? [] : store.getHoldingsBySymbol(scope, { query, showParking });

      const baseActive = (effectiveGroupBy === "lots" || effectiveGroupBy === "dividend" || effectiveGroupBy === "breakout") ? rawLots : rawSyms;
      const riskCount = isDividendScope
        ? baseActive.filter((x) => !x.isParking && x.l4Status === "alert").length
        : isBreakoutScope
          ? baseActive.filter((x) => !x.isParking && (x.stopTriggered || x.breachedRisk)).length
          : baseActive.filter((x) => !x.isParking && (x.nearRisk || x.breachedRisk || x.stopTriggered || x.l4Alert || x.l4Status === "alert")).length;
      const addReadyCount = isBreakoutScope
        ? baseActive.filter((x) => !x.isParking && x.canAddNow).length
        : 0;

      const lotsList = sortItems(applyCompAndStatusFilter(rawLots));
      const symList = sortItems(applyCompAndStatusFilter(rawSyms));

      /* 若当前筛选隐藏了已展开抽屉的行，自动关闭抽屉防止信息错位 */
      if (selectedKey) {
        const curVisible = (effectiveGroupBy === "lots" || effectiveGroupBy === "dividend")
          ? lotsList.some((x) => x.lotId === selectedKey)
          : symList.some((x) => x.key === selectedKey);
        if (!curVisible) selectedKey = null;
      }

      const hasFilter = Boolean(compFilter || statusFilter !== "all" || query.trim());

      const scopeTabsHtml = store.STRATEGIES
        .map((st) =>
          '<button type="button" class="pf-hd-tab" data-scope="' + st.id + '" aria-selected="' + (scope === st.id ? "true" : "false") + '">' +
            escapeHtml(isAbs ? st.labelAbs : st.labelEx) +
          "</button>"
        )
        .join("");

      const hideNums = isEmpty || isPlanned;
      const pnlCls = sum.unrealizedPnl >= 0 ? "pf-hd-pos" : "pf-hd-neg";
      const bodyHtml = isPlanned
        ? '<div class="pf-hd-empty">' +
            "<strong>" + escapeHtml(isAbs ? scopeMeta.labelAbs : scopeMeta.labelEx) + " · 暂未接入</strong>" +
            "<span>" + escapeHtml(scopeMeta.assetNote || "策略规则与持仓口径待后续独立设计") + "（不复用策略 A 的 ETF 趋势图或批次止损列）</span>" +
            '<button type="button" class="pf-hd-btn" data-role="goto-rot" style="margin-top:4px;">切到策略 A 查看当前持仓</button>' +
          "</div>"
        : isEmpty
          ? '<div class="pf-hd-empty"><strong>尚无在途持仓数据</strong><span>在「05 决策工作」确认首笔买入或于「资金台账」补录历史成交后，此处自动派生实时持仓</span></div>'
          : isDividendScope
            ? renderDividendHoldingsTable(lotsList, hasFilter)
            : isBreakoutScope
              ? renderBreakoutHoldingsTable(lotsList, hasFilter)
              : effectiveGroupBy === "lots"
                ? renderLotsTable(lotsList, isAbs, hasFilter)
                : renderSymbolTable(symList, isAbs, hasFilter);

      const statusFiltersHtml = (!isPlanned && !isEmpty)
        ? (isDividendScope
            ? '<div class="pf-hd-seg" role="group" aria-label="永续红利持仓快筛">' +
                '<button type="button" class="pf-hd-seg-btn" data-status="all" aria-pressed="' + (statusFilter === "all") + '">全部</button>' +
                '<button type="button" class="pf-hd-seg-btn" data-status="taxfree" aria-pressed="' + (statusFilter === "taxfree") + '">满1年免税</button>' +
                '<button type="button" class="pf-hd-seg-btn" data-status="taxed" aria-pressed="' + (statusFilter === "taxed") + '">未满1年</button>' +
                '<button type="button" class="pf-hd-seg-btn' + (riskCount > 0 ? " pf-hd-seg-btn--risk" : "") + '" data-status="alert" aria-pressed="' + (statusFilter === "alert") + '">待除名' + (riskCount > 0 ? " " + riskCount : "") + "</button>" +
              "</div>"
            : isBreakoutScope
              ? '<div class="pf-hd-seg" role="group" aria-label="趋势突破持仓快筛">' +
                  '<button type="button" class="pf-hd-seg-btn" data-status="all" aria-pressed="' + (statusFilter === "all") + '">全部</button>' +
                  '<button type="button" class="pf-hd-seg-btn" data-status="add_ready" aria-pressed="' + (statusFilter === "add_ready") + '">可加仓' + (addReadyCount > 0 ? " " + addReadyCount : "") + "</button>" +
                  '<button type="button" class="pf-hd-seg-btn" data-status="breakeven" aria-pressed="' + (statusFilter === "breakeven") + '">已保本</button>' +
                  '<button type="button" class="pf-hd-seg-btn' + (riskCount > 0 ? " pf-hd-seg-btn--risk" : "") + '" data-status="stop_hit" aria-pressed="' + (statusFilter === "stop_hit") + '">已触止损' + (riskCount > 0 ? " " + riskCount : "") + "</button>" +
                "</div>"
              : '<div class="pf-hd-seg" role="group" aria-label="盈亏与风控快筛">' +
                  '<button type="button" class="pf-hd-seg-btn" data-status="all" aria-pressed="' + (statusFilter === "all") + '">全部</button>' +
                  '<button type="button" class="pf-hd-seg-btn" data-status="profit" aria-pressed="' + (statusFilter === "profit") + '">盈利</button>' +
                  '<button type="button" class="pf-hd-seg-btn" data-status="loss" aria-pressed="' + (statusFilter === "loss") + '">亏损</button>' +
                  '<button type="button" class="pf-hd-seg-btn' + (riskCount > 0 ? " pf-hd-seg-btn--risk" : "") + '" data-status="risk" aria-pressed="' + (statusFilter === "risk") + '">预警' + (riskCount > 0 ? " " + riskCount : "") + "</button>" +
                "</div>")
        : "";

      const leftBarHtml = isPlanned
        ? '<div class="pf-hd-view-cue">策略规划留白态 <span>待设计完成后挂载专属口径与出口</span></div>'
        : isDividendScope
          ? '<div class="pf-hd-view-cue">永续红利 · 永不止损</div>' + statusFiltersHtml
          : isBreakoutScope
            ? '<div class="pf-hd-view-cue">固定 1R · 最多加 ' + (sum.maxAddCount || 3) + " 次</div>" + statusFiltersHtml
            : (canToggleLots
                ? '<div class="pf-hd-seg" role="group" aria-label="持仓聚合粒度">' +
                    '<button type="button" class="pf-hd-seg-btn" data-group="lots" aria-pressed="' + (effectiveGroupBy === "lots") + '">按独立批次</button>' +
                    '<button type="button" class="pf-hd-seg-btn" data-group="symbol" aria-pressed="' + (effectiveGroupBy === "symbol") + '">按标的汇总</button>' +
                  "</div>"
                : '<div class="pf-hd-view-cue">按标的汇总</div>') +
              statusFiltersHtml;

      const kpisHtml = isDividendScope
        ? '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">总资产</span><span class="pf-hd-kpi-v pf-hd-kpi-v--strong">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.totalAssets))) + "</span></div>" +
          '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">策略持仓</span><span class="pf-hd-kpi-v">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.strategyMv) + " (" + (sum.totalAssets > 0 ? Math.round((sum.strategyMv / sum.totalAssets) * 100) : 0) + "%)")) + "</span></div>" +
          '<div class="pf-hd-kpi" title="活期现金 ¥' + fmtMoney(sum.liquidCash) + ' + 停泊债券 ¥' + fmtMoney(sum.parkingMv) + '"><span class="pf-hd-kpi-k">待投池(活+债)</span><span class="pf-hd-kpi-v">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.idlePoolTotal))) + "</span></div>" +
          '<div class="pf-hd-kpi" title="按常规 DPS 核算，策略 C 唯一考核指标"><span class="pf-hd-kpi-k">预期年分红</span><span class="pf-hd-kpi-v" style="color:#94632c;">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.expectedAnnualDiv || 0) + " (YoC " + ((sum.portfolioYocPct || 0) * 100).toFixed(1) + "%)")) + "</span></div>" +
          '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">累计实收分红</span><span class="pf-hd-kpi-v">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.totalDividends))) + "</span></div>"
        : isBreakoutScope
          ? '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">总资产</span><span class="pf-hd-kpi-v pf-hd-kpi-v--strong">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.totalAssets))) + "</span></div>" +
            '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">策略持仓</span><span class="pf-hd-kpi-v">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.strategyMv) + " (" + (sum.totalAssets > 0 ? Math.round((sum.strategyMv / sum.totalAssets) * 100) : 0) + "%)")) + "</span></div>" +
            '<div class="pf-hd-kpi" title="活期现金 ¥' + fmtMoney(sum.liquidCash) + ' + 停泊债券 ¥' + fmtMoney(sum.parkingMv) + '"><span class="pf-hd-kpi-k">可用现金池</span><span class="pf-hd-kpi-v">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.idlePoolTotal))) + "</span></div>" +
            '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">浮动盈亏</span><span class="pf-hd-kpi-v ' + (hideNums ? "" : pnlCls) + '">' + (hideNums ? "—" : ("¥" + fmtSigned(sum.unrealizedPnl) + " (" + (sum.totalPnlR >= 0 ? "+" : "−") + Math.abs(sum.totalPnlR || 0).toFixed(1) + "R)")) + "</span></div>" +
            '<div class="pf-hd-kpi" title="移动止损保底已锁实盈 +¥' + fmtMoney(sum.totalLockedProfitYuan || 0) + ' (+' + Number(sum.totalLockedProfitR || 0).toFixed(1) + 'R) · 当前在险 ¥' + fmtMoney(sum.totalOccupiedRiskYuan || 0) + ' (' + Number(sum.totalOccupiedRiskR || 0).toFixed(1) + 'R) · 基准 1R ¥' + fmtMoney(sum.baseRisk1R || 2000) + '"><span class="pf-hd-kpi-k">已锁实盈 / 在险</span><span class="pf-hd-kpi-v" style="color:#94632c;">' + (hideNums ? "—" : ("+" + Number(sum.totalLockedProfitR || 0).toFixed(1) + "R / " + Number(sum.totalOccupiedRiskR || 0).toFixed(1) + "R")) + "</span></div>"
          : '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">总资产</span><span class="pf-hd-kpi-v pf-hd-kpi-v--strong">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.totalAssets))) + "</span></div>" +
          '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">策略持仓</span><span class="pf-hd-kpi-v">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.strategyMv) + " (" + (sum.totalAssets > 0 ? Math.round((sum.strategyMv / sum.totalAssets) * 100) : 0) + "%)")) + "</span></div>" +
          '<div class="pf-hd-kpi" title="活期现金 ¥' + fmtMoney(sum.liquidCash) + ' + 停泊债券 ¥' + fmtMoney(sum.parkingMv) + '"><span class="pf-hd-kpi-k">现金池(活+债)</span><span class="pf-hd-kpi-v">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.idlePoolTotal))) + "</span></div>" +
          '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">浮动盈亏</span><span class="pf-hd-kpi-v ' + (hideNums ? "" : pnlCls) + '">' + (hideNums ? "—" : ("¥" + fmtSigned(sum.unrealizedPnl) + " (" + fmtPct(sum.unrealizedPct, 1) + ")")) + "</span></div>" +
          '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">累计分红</span><span class="pf-hd-kpi-v">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.totalDividends))) + "</span></div>";

      container.innerHTML =
        '<div class="pf-hd' + (fixedHeight ? " pf-hd--fixed" : "") + '" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="pf-hd-top">' +
            '<div class="pf-hd-scope-row">' +
              '<div class="pf-hd-tabs" role="tablist">' + scopeTabsHtml + "</div>" +
            "</div>" +
            '<div class="pf-hd-kpis">' + kpisHtml + "</div>" +
            renderCompositionBar(comp, hideNums) +
          "</div>" +

          '<div class="pf-hd-card' + (expanded ? " is-expanded" : "") + '">' +
            '<div class="pf-hd-bar">' +
              '<div class="pf-hd-bar-left">' + leftBarHtml + "</div>" +
              '<div class="pf-hd-bar-right">' +
                (!isPlanned
                  ? '<input type="search" class="pf-hd-search" data-role="search" placeholder="搜标的 / 代码…" value="' + escapeHtml(query) + '" />' +
                    (isBreakoutScope
                      ? '<button type="button" class="pf-hd-btn" data-role="goto-breakout-desk">持仓管理 ↗</button>'
                      : '<button type="button" class="pf-hd-btn pf-hd-btn--park" data-role="toggle-parking" aria-pressed="' + (showParking ? "true" : "false") + '" title="显示或隐藏现金停泊类债券">' +
                          (showParking ? "✓ 含停泊(" + sum.parkingCount + ")" : "不含停泊") +
                        "</button>")
                  : "") +
              "</div>" +
            "</div>" +
            '<div class="pf-hd-body">' + bodyHtml + "</div>" +
            (isPlanned ? "" : renderDrawer(lotsList, symList, effectiveGroupBy)) +
          "</div>" +
        "</div>";

      if (preserveScroll && savedScroll > 0) {
        const nb = container.querySelector(".pf-hd-body");
        if (nb) nb.scrollTop = savedScroll;
      }

      /* 绑定事件 */
      container.querySelectorAll("[data-scope]").forEach((b) => {
        b.addEventListener("click", () => {
          const next = b.getAttribute("data-scope");
          scope = next;
          groupBy = next === "rotation" ? "lots" : "symbol";
          compFilter = null;
          statusFilter = "all";
          sortKey = "marketVal";
          sortDir = "desc";
          selectedKey = null;
          render(false);
          if (opts.onScopeChange) opts.onScopeChange(scope);
        });
      });

      container.querySelectorAll("[data-group]").forEach((b) => {
        b.addEventListener("click", () => {
          groupBy = b.getAttribute("data-group");
          sortKey = "marketVal";
          sortDir = "desc";
          selectedKey = null;
          render(false);
        });
      });

      container.querySelectorAll("[data-status]").forEach((b) => {
        b.addEventListener("click", () => {
          statusFilter = b.getAttribute("data-status");
          render(false);
        });
      });

      container.querySelectorAll("[data-comp-id]").forEach((b) => {
        b.addEventListener("click", () => {
          const cid = b.getAttribute("data-comp-id");
          if (compFilter && compFilter.id === cid) {
            compFilter = null;
          } else {
            const seg = (comp.segments || []).find((s) => s.id === cid);
            if (seg) {
              compFilter = seg;
              if (seg.filterKind === "parking" && !showParking) showParking = true;
            }
          }
          render(false);
        });
      });

      container.querySelectorAll("[data-comp-mode]").forEach((b) => {
        b.addEventListener("click", () => {
          const nextMode = b.getAttribute("data-comp-mode");
          if (nextMode && nextMode !== compMode) {
            compMode = nextMode;
            compFilter = null;
            render(false);
          }
        });
      });

      const clearCompBtn = container.querySelector('[data-role="clear-comp"]');
      if (clearCompBtn) clearCompBtn.addEventListener("click", () => { compFilter = null; render(false); });

      container.querySelectorAll("[data-sort-key]").forEach((th) => {
        th.addEventListener("click", () => {
          const k = th.getAttribute("data-sort-key");
          if (sortKey === k) {
            sortDir = sortDir === "desc" ? "asc" : "desc";
          } else {
            sortKey = k;
            /* 回撤、风控余量默认升序（最危险/回撤最深排最前），其余默认降序 */
            sortDir = (k === "drawdownPct" || k === "distToRiskPct") ? "asc" : "desc";
          }
          render(false);
        });
      });

      const sInp = container.querySelector('[data-role="search"]');
      if (sInp) {
        sInp.addEventListener("input", () => {
          query = sInp.value;
          const curPos = sInp.selectionStart;
          render(false);
          const nextInp = container.querySelector('[data-role="search"]');
          if (nextInp) {
            nextInp.focus();
            if (curPos !== null) nextInp.setSelectionRange(curPos, curPos);
          }
        });
      }

      const parkBtn = container.querySelector('[data-role="toggle-parking"]');
      if (parkBtn) {
        parkBtn.addEventListener("click", () => {
          showParking = !showParking;
          if (!showParking && compFilter && compFilter.filterKind === "parking") compFilter = null;
          selectedKey = null;
          render(false);
        });
      }

      const expBtn = container.querySelector('[data-role="toggle-expand"]');
      if (expBtn) expBtn.addEventListener("click", () => { expanded = !expanded; render(true); });

      const toRot = container.querySelector('[data-role="goto-rot"]');
      if (toRot) {
        toRot.addEventListener("click", () => {
          scope = "rotation";
          groupBy = "lots";
          compFilter = null;
          statusFilter = "all";
          selectedKey = null;
          render(false);
        });
      }

      const toBrkDesk = container.querySelector('[data-role="goto-breakout-desk"]');
      if (toBrkDesk) {
        toBrkDesk.addEventListener("click", () => {
          if (opts.onOpenBreakout) opts.onOpenBreakout(null, scope);
        });
      }

      container.querySelectorAll("tr[data-row-key]").forEach((tr) => {
        tr.addEventListener("click", () => {
          const brkId = tr.getAttribute("data-brk-jump");
          if (brkId) {
            if (opts.onOpenBreakout) opts.onOpenBreakout(brkId, scope);
            return;
          }
          const k = tr.getAttribute("data-row-key");
          selectedKey = selectedKey === k ? null : k;
          render(true);
        });
      });

      const closeDw = container.querySelector('[data-role="close-drawer"]');
      if (closeDw) closeDw.addEventListener("click", () => { selectedKey = null; render(true); });

      container.querySelectorAll("[data-dw-trend]").forEach((b) => {
        b.addEventListener("click", () => { if (opts.onOpenTrend) opts.onOpenTrend(b.getAttribute("data-dw-trend")); });
      });

      container.querySelectorAll("[data-dw-exit]").forEach((b) => {
        b.addEventListener("click", () => {
          const lid = b.getAttribute("data-dw-exit");
          const lot = lotsList.find((x) => x.lotId === lid);
          if (lot && opts.onOpenExit) opts.onOpenExit(lot);
        });
      });

      container.querySelectorAll("[data-dw-ledger]").forEach((b) => {
        b.addEventListener("click", () => { if (opts.onOpenLedger) opts.onOpenLedger(b.getAttribute("data-dw-ledger"), scope); });
      });

      container.querySelectorAll("[data-dw-div]").forEach((b) => {
        b.addEventListener("click", () => { if (opts.onOpenDividend) opts.onOpenDividend(b.getAttribute("data-dw-div")); });
      });
    }

    render(false);

    return {
      setScope(nextScope, autoGroup) {
        scope = nextScope || "all";
        if (autoGroup !== false) groupBy = scope === "rotation" ? "lots" : "symbol";
        compFilter = null;
        statusFilter = "all";
        sortKey = "marketVal";
        sortDir = "desc";
        selectedKey = null;
        render(false);
      },
      refresh() {
        render(true);
      },
      setViewMode(m) {
        viewMode = m || "example";
        render(true);
      },
      setMode(m) {
        mode = m || "normal";
        render(true);
      },
      closeDrawer() {
        selectedKey = null;
        render(true);
      },
      destroy() {
        if (unsub) unsub();
        document.removeEventListener("keydown", onDocKeydown);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.portfolioHoldingsView = { mount };
})();

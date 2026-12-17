/* 04 当前持仓视图（Holdings View · 派生只读双视角）· 单一事实源组件
 * 暴露：window.PPBModules.portfolioHoldingsView.mount(container, options)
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
    const PS = window.PPBModules.portfolioStore;
    const store = opts.store || (PS ? PS.createStore() : null);

    let scope = opts.scope || "all";
    let groupBy = opts.groupBy || (scope === "rotation" ? "lots" : "symbol"); // lots | symbol
    let showParking = opts.showParking !== false;
    let query = "";
    let selectedKey = null;
    let expanded = false;
    let fixedHeight = Boolean(opts.fixedHeight);
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal";

    const fmtMoney = (v) => (PS ? PS.fmtMoney(v) : String(v));
    const fmtSigned = (v) => (PS ? PS.fmtSignedMoney(v) : String(v));
    const fmtPrice = (v) => (PS ? PS.fmtPrice(v) : String(v));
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

    function renderDrawer(lotsList, symList, activeGroupBy) {
      if (!selectedKey || mode === "empty") return "";
      let item = null;
      if (activeGroupBy === "lots") {
        item = lotsList.find((x) => x.lotId === selectedKey) || null;
      } else {
        item = symList.find((x) => x.key === selectedKey) || null;
      }
      if (!item) return "";

      if (activeGroupBy === "lots") {
        const pnlCls = item.pnlAmt >= 0 ? "pf-hd-pos" : "pf-hd-neg";
        const riskTxt = item.isParking
          ? "现金停泊资产（不设风控止损线）"
          : item.riskLine
            ? (fmtPrice(item.riskLine) + "（余 " + (item.distToRiskPct * 100).toFixed(1) + "%）")
            : "长期持有（无移动止损线）";

        return (
          '<aside class="pf-hd-drawer" aria-label="持仓批次详情">' +
            '<div class="pf-hd-dw-head">' +
              '<div><span class="pf-hd-dw-title">' + escapeHtml(item.lotId) + '</span>' +
                (item.isParking ? '<span class="pf-hd-badge pf-hd-badge--park">现金停泊</span>' : "") +
              "</div>" +
              '<button type="button" class="pf-hd-btn" data-role="close-drawer">✕</button>' +
            "</div>" +
            '<div class="pf-hd-dw-body">' +
              '<div class="pf-hd-dw-grid">' +
                '<div class="pf-hd-dw-kv"><span>所属策略 / 赛道</span><strong>' + escapeHtml(item.strategyLabel + " · " + item.track) + "</strong></div>" +
                '<div class="pf-hd-dw-kv"><span>建仓日期</span><strong>' + escapeHtml(item.buyDate) + "</strong></div>" +
                '<div class="pf-hd-dw-kv"><span>持仓股数</span><strong>' + item.shares.toLocaleString("zh-CN") + " 股</strong></div>" +
                '<div class="pf-hd-dw-kv"><span>当前市值</span><strong>¥' + fmtMoney(item.marketVal) + "</strong></div>" +
                '<div class="pf-hd-dw-kv"><span>建仓成本 / 现价</span><strong>' + fmtPrice(item.buyPrice) + " / " + fmtPrice(item.curPrice) + "</strong></div>" +
                '<div class="pf-hd-dw-kv"><span>浮动盈亏</span><strong class="' + pnlCls + '">¥' + fmtSigned(item.pnlAmt) + " (" + fmtPct(item.pnlPct, 1) + ")</strong></div>" +
              "</div>" +
              '<div class="pf-hd-dw-kv"><span>阶段高点 / 移动风控线</span><strong>' + fmtPrice(item.peakPrice) + " · " + riskTxt + "</strong></div>" +
              '<div class="pf-hd-dw-note">派生只读原则：持仓由成交台账自动派生，严禁在此手动改股数或删除。如需卖出/减仓，请前往「05 决策工作」走标准退出与手续费回写流程。</div>' +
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

      /* 按标的汇总抽屉 */
      const pnlCls = item.pnlAmt >= 0 ? "pf-hd-pos" : "pf-hd-neg";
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
            '<div class="pf-hd-dw-grid">' +
              '<div class="pf-hd-dw-kv"><span>持仓总股数</span><strong>' + item.shares.toLocaleString("zh-CN") + " 股（" + item.lotCount + " 批）</strong></div>" +
              '<div class="pf-hd-dw-kv"><span>占总资产比例</span><strong>' + (item.weightPct * 100).toFixed(1) + "%</strong></div>" +
              '<div class="pf-hd-dw-kv"><span>加权均价 / 现价</span><strong>' + fmtPrice(item.avgCost) + " / " + fmtPrice(item.curPrice) + "</strong></div>" +
              '<div class="pf-hd-dw-kv"><span>合计浮盈亏</span><strong class="' + pnlCls + '">¥' + fmtSigned(item.pnlAmt) + " (" + fmtPct(item.pnlPct, 1) + ")</strong></div>" +
            "</div>" +
            '<div class="pf-hd-dw-lots"><span style="font-size:11px;color:var(--text-muted);font-weight:600;">包含独立持仓批次</span>' + subLotsHtml + "</div>" +
            '<div class="pf-hd-dw-note">派生只读原则：汇总持仓由底层批次自动聚合，所有增减仓均需在执行页或成交台账留痕。</div>' +
          "</div>" +
          '<div class="pf-hd-dw-foot">' +
            '<button type="button" class="pf-hd-btn" data-dw-ledger="' + escapeHtml(item.name) + '">看流水 ↗</button>' +
            (item.canOpenTrend ? '<button type="button" class="pf-hd-dw-primary" data-dw-trend="' + escapeHtml(item.etfId) + '">看趋势图 ↗</button>' : "") +
          "</div>" +
        "</aside>"
      );
    }

    function renderLotsTable(list, isAbs) {
      if (!list.length) {
        return '<div class="pf-hd-empty"><strong>当前筛选下暂无在途持仓</strong><span>可切换其他策略视图、开启「含现金停泊」或清空搜索条件</span></div>';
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
            if (l.breachedRisk) {
              riskCell = '<span class="pf-hd-badge pf-hd-badge--risk">已触线 ' + (l.distToRiskPct * 100).toFixed(1) + "%</span>";
            } else {
              const usedPct = Math.max(0, Math.min(100, (1 - l.distToRiskPct / 0.10) * 100));
              const fillCls = l.nearRisk ? "pf-hd-fill--warn" : "";
              riskCell =
                '<span class="pf-hd-bar-cell">' +
                  '<span class="pf-hd-track"><span class="pf-hd-fill ' + fillCls + '" style="width:' + usedPct.toFixed(0) + '%;"></span></span>' +
                  '<span class="' + (l.nearRisk ? "pf-hd-warn" : "") + '">余 ' + (l.distToRiskPct * 100).toFixed(1) + "%</span>" +
                "</span>";
            }
          }
          return (
            '<tr data-row-key="' + escapeHtml(l.lotId) + '" data-selected="' + (selectedKey === l.lotId ? "true" : "false") + '" data-parking="' + (l.isParking ? "true" : "false") + '">' +
              "<td><strong>" + escapeHtml(l.lotId) + "</strong></td>" +
              "<td>" + escapeHtml(l.strategyLabel) + "</td>" +
              '<td><span class="pf-hd-name">' + escapeHtml(l.name) + '</span><span class="pf-hd-code">' + escapeHtml(l.code.replace(/\.(SH|SZ)$/i, "")) + "</span>" +
                (l.isParking ? '<span class="pf-hd-badge pf-hd-badge--park">停泊</span>' : "") + "</td>" +
              "<td>" + escapeHtml(l.buyDate) + "</td>" +
              '<td class="pf-hd-num">' + l.shares.toLocaleString("zh-CN") + "</td>" +
              '<td class="pf-hd-num">' + fmtPrice(l.buyPrice) + "</td>" +
              '<td class="pf-hd-num">' + fmtPrice(l.curPrice) + "</td>" +
              '<td class="pf-hd-num">' + (l.isParking ? "—" : fmtPrice(l.peakPrice)) + "</td>" +
              '<td class="pf-hd-num">' + riskCell + "</td>" +
              '<td class="pf-hd-num ' + pnlCls + '">' + fmtSigned(l.pnlAmt) + " (" + fmtPct(l.pnlPct, 1) + ")</td>" +
              '<td class="pf-hd-num"><strong>¥' + fmtMoney(l.marketVal) + "</strong></td>" +
            "</tr>"
          );
        })
        .join("");

      return (
        '<table class="pf-hd-table">' +
          "<thead><tr>" +
            "<th>" + (isAbs ? "执行批次" : "批次号") + "</th>" +
            "<th>" + (isAbs ? "业务线" : "策略") + "</th>" +
            "<th>标的</th>" +
            "<th>建仓日</th>" +
            '<th class="pf-hd-num">持仓股数</th>' +
            '<th class="pf-hd-num">成本价</th>' +
            '<th class="pf-hd-num">现价</th>' +
            '<th class="pf-hd-num">阶段高点</th>' +
            '<th class="pf-hd-num">距风控余量</th>' +
            '<th class="pf-hd-num">浮动盈亏</th>' +
            '<th class="pf-hd-num">当前市值</th>' +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
          "<tfoot><tr>" +
            '<td colspan="9">合计（' + list.length + " 个独立批次 · 点击任意行查看只读详情抽屉）</td>" +
            '<td class="pf-hd-num ' + (totPnl >= 0 ? "pf-hd-pos" : "pf-hd-neg") + '">¥' + fmtSigned(totPnl) + "</td>" +
            '<td class="pf-hd-num">¥' + fmtMoney(totMv) + "</td>" +
          "</tr></tfoot>" +
        "</table>"
      );
    }

    function renderSymbolTable(list, isAbs) {
      if (!list.length) {
        return '<div class="pf-hd-empty"><strong>当前筛选下暂无在途持仓</strong><span>可切换其他策略视图、开启「含现金停泊」或清空搜索条件</span></div>';
      }
      const totMv = list.reduce((s, x) => s + x.marketVal, 0);
      const totPnl = list.reduce((s, x) => s + x.pnlAmt, 0);
      const totW = list.reduce((s, x) => s + x.weightPct, 0);

      const rowsHtml = list
        .map((x) => {
          const pnlCls = x.pnlAmt >= 0 ? "pf-hd-pos" : "pf-hd-neg";
          return (
            '<tr data-row-key="' + escapeHtml(x.key) + '" data-selected="' + (selectedKey === x.key ? "true" : "false") + '" data-parking="' + (x.isParking ? "true" : "false") + '">' +
              '<td><span class="pf-hd-name">' + escapeHtml(x.name) + '</span><span class="pf-hd-code">' + escapeHtml(x.code) + "</span>" +
                (x.isParking ? '<span class="pf-hd-badge pf-hd-badge--park">现金停泊</span>' : "") + "</td>" +
              "<td>" + escapeHtml(x.track) + "</td>" +
              "<td>" + escapeHtml(x.strategyLabel) + "</td>" +
              '<td class="pf-hd-num">' + x.lotCount + " 批</td>" +
              '<td class="pf-hd-num">' + x.shares.toLocaleString("zh-CN") + "</td>" +
              '<td class="pf-hd-num">' + fmtPrice(x.avgCost) + "</td>" +
              '<td class="pf-hd-num">' + fmtPrice(x.curPrice) + "</td>" +
              '<td class="pf-hd-num">' +
                '<span class="pf-hd-bar-cell">' +
                  '<span class="pf-hd-track"><span class="pf-hd-fill" style="width:' + Math.min(100, x.weightPct * 240).toFixed(0) + '%;"></span></span>' +
                  "<span>" + (x.weightPct * 100).toFixed(1) + "%</span>" +
                "</span>" +
              "</td>" +
              '<td class="pf-hd-num ' + pnlCls + '">' + fmtSigned(x.pnlAmt) + " (" + fmtPct(x.pnlPct, 1) + ")</td>" +
              '<td class="pf-hd-num"><strong>¥' + fmtMoney(x.marketVal) + "</strong></td>" +
            "</tr>"
          );
        })
        .join("");

      return (
        '<table class="pf-hd-table">' +
          "<thead><tr>" +
            "<th>标的</th>" +
            "<th>分组</th>" +
            "<th>" + (isAbs ? "归属业务线" : "归属策略") + "</th>" +
            '<th class="pf-hd-num">批次数</th>' +
            '<th class="pf-hd-num">总股数</th>' +
            '<th class="pf-hd-num">加权均价</th>' +
            '<th class="pf-hd-num">现价</th>' +
            '<th class="pf-hd-num">占总资产</th>' +
            '<th class="pf-hd-num">合计浮盈亏</th>' +
            '<th class="pf-hd-num">当前市值</th>' +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
          "<tfoot><tr>" +
            '<td colspan="7">合计（' + list.length + " 只标的 · 含停泊与现金占比见顶部总览条）</td>" +
            '<td class="pf-hd-num">' + (totW * 100).toFixed(1) + "%</td>" +
            '<td class="pf-hd-num ' + (totPnl >= 0 ? "pf-hd-pos" : "pf-hd-neg") + '">¥' + fmtSigned(totPnl) + "</td>" +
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
      const effectiveGroupBy = canToggleLots ? groupBy : "symbol";

      const sum = store.getSummary(scope);
      const lotsList = (isEmpty || isPlanned) ? [] : store.getHoldingsByLot(scope, { query, showParking });
      const symList = (isEmpty || isPlanned) ? [] : store.getHoldingsBySymbol(scope, { query, showParking });

      const scopeTabsHtml = store.STRATEGIES
        .map((st) =>
          '<button type="button" class="pf-hd-tab" data-scope="' + st.id + '" aria-selected="' + (scope === st.id ? "true" : "false") + '">' +
            escapeHtml(isAbs ? st.labelAbs : st.labelEx) +
            (st.planned ? '<span class="pf-hd-tab-tag">待设计</span>' : "") +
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
          ? '<div class="pf-hd-empty"><strong>尚无在途持仓数据</strong><span>在「05 决策工作」确认首笔买入或于「交易台账」补录历史成交后，此处自动派生实时持仓</span></div>'
          : effectiveGroupBy === "lots"
            ? renderLotsTable(lotsList, isAbs)
            : renderSymbolTable(symList, isAbs);

      const leftBarHtml = isPlanned
        ? '<div class="pf-hd-view-cue">策略规划留白态 <span>待设计完成后挂载专属口径与出口</span></div>'
        : canToggleLots
          ? '<div class="pf-hd-seg" role="group" aria-label="持仓聚合粒度">' +
              '<button type="button" class="pf-hd-seg-btn" data-group="lots" aria-pressed="' + (effectiveGroupBy === "lots") + '">按独立批次（风控视角）</button>' +
              '<button type="button" class="pf-hd-seg-btn" data-group="symbol" aria-pressed="' + (effectiveGroupBy === "symbol") + '">按标的汇总（仓位视角）</button>' +
            "</div>"
          : '<div class="pf-hd-view-cue">按标的汇总（仓位视角） <span>仅支持独立批次风控的策略开放双粒度切换</span></div>';

      container.innerHTML =
        '<div class="pf-hd' + (fixedHeight ? " pf-hd--fixed" : "") + '" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="pf-hd-top">' +
            '<div class="pf-hd-scope-row">' +
              '<div class="pf-hd-tabs" role="tablist">' + scopeTabsHtml + "</div>" +
              '<div style="display:flex;align-items:center;gap:6px;">' +
                '<button type="button" class="pf-hd-btn" data-role="goto-ledger">查看交易台账 ↗</button>' +
              "</div>" +
            "</div>" +
            '<div class="pf-hd-kpis">' +
              '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">总资产</span><span class="pf-hd-kpi-v pf-hd-kpi-v--strong">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.totalAssets))) + "</span></div>" +
              '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">策略持仓</span><span class="pf-hd-kpi-v">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.strategyMv) + " (" + (sum.totalAssets > 0 ? Math.round((sum.strategyMv / sum.totalAssets) * 100) : 0) + "%)")) + "</span></div>" +
              '<div class="pf-hd-kpi" title="活期现金 ¥' + fmtMoney(sum.liquidCash) + ' + 停泊债券 ¥' + fmtMoney(sum.parkingMv) + '"><span class="pf-hd-kpi-k">现金池(活+债)</span><span class="pf-hd-kpi-v">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.idlePoolTotal))) + "</span></div>" +
              '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">浮动盈亏</span><span class="pf-hd-kpi-v ' + (hideNums ? "" : pnlCls) + '">' + (hideNums ? "—" : ("¥" + fmtSigned(sum.unrealizedPnl) + " (" + fmtPct(sum.unrealizedPct, 1) + ")")) + "</span></div>" +
              '<div class="pf-hd-kpi"><span class="pf-hd-kpi-k">累计分红</span><span class="pf-hd-kpi-v">' + (hideNums ? "—" : ("¥" + fmtMoney(sum.totalDividends))) + "</span></div>" +
            "</div>" +
          "</div>" +

          '<div class="pf-hd-card' + (expanded ? " is-expanded" : "") + '">' +
            '<div class="pf-hd-bar">' +
              '<div class="pf-hd-bar-left">' + leftBarHtml + "</div>" +
              '<div class="pf-hd-bar-right">' +
                (!isPlanned
                  ? '<input type="search" class="pf-hd-search" data-role="search" placeholder="搜标的 / 代码 / 批次…" value="' + escapeHtml(query) + '" />' +
                    '<button type="button" class="pf-hd-btn" data-role="toggle-parking" aria-pressed="' + (showParking ? "true" : "false") + '" title="显示或隐藏现金停泊类债券">' +
                      (showParking ? "✓ 含现金停泊 (" + sum.parkingCount + ")" : "已隐藏现金停泊") +
                    "</button>"
                  : "") +
                (fixedHeight
                  ? '<button type="button" class="pf-hd-btn" data-role="toggle-expand">' + (expanded ? "✕ 还原" : "⛶ 放大") + "</button>"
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
          selectedKey = null;
          render(false);
          if (opts.onScopeChange) opts.onScopeChange(scope);
        });
      });

      container.querySelectorAll("[data-group]").forEach((b) => {
        b.addEventListener("click", () => {
          groupBy = b.getAttribute("data-group");
          selectedKey = null;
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
      if (parkBtn) parkBtn.addEventListener("click", () => { showParking = !showParking; selectedKey = null; render(false); });

      const expBtn = container.querySelector('[data-role="toggle-expand"]');
      if (expBtn) expBtn.addEventListener("click", () => { expanded = !expanded; render(true); });

      const toLedger = container.querySelector('[data-role="goto-ledger"]');
      if (toLedger) toLedger.addEventListener("click", () => { if (opts.onOpenLedger) opts.onOpenLedger("", scope); });

      const toRot = container.querySelector('[data-role="goto-rot"]');
      if (toRot) toRot.addEventListener("click", () => { scope = "rotation"; groupBy = "lots"; selectedKey = null; render(false); });

      container.querySelectorAll("tr[data-row-key]").forEach((tr) => {
        tr.addEventListener("click", () => {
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
    }

    render(false);

    return {
      setScope(nextScope, autoGroup) {
        scope = nextScope || "all";
        if (autoGroup !== false) groupBy = scope === "rotation" ? "lots" : "symbol";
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

/* 05 交易台账视图（Ledger View · 三联不可变流水与红冲留痕）· 单一事实源组件
 * 暴露：window.PPBModules.portfolioLedgerView.mount(container, options)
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
    let activeTab = ["trades", "dividends", "transfers"].includes(opts.activeTab) ? opts.activeTab : "trades";
    let typeFilter = "all";
    let query = "";
    let entryOpen = false;
    let confirmReverseId = null;
    let expanded = false;
    let fixedHeight = Boolean(opts.fixedHeight);
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal";

    const fmtMoney = (v) => (PS ? PS.fmtMoney(v) : String(v));
    const fmtSigned = (v) => (PS ? PS.fmtSignedMoney(v) : String(v));
    const fmtFee = (v) => (PS ? PS.fmtFee(v) : String(v));
    const fmtPrice = (v) => (PS ? PS.fmtPrice(v) : String(v));

    const unsub = store && store.subscribe ? store.subscribe(() => render(true)) : null;

    function onDocKeydown(e) {
      if (e.key === "Escape") {
        if (entryOpen) { entryOpen = false; render(true); }
        else if (expanded) { expanded = false; render(true); }
      }
    }
    document.addEventListener("keydown", onDocKeydown);

    function exportCsv() {
      if (!store) return;
      let headers = [];
      let rows = [];
      let suffix = "";
      if (activeTab === "trades") {
        suffix = "成交台账";
        headers = ["流水号", "日期", "策略", "类型", "标的", "代码", "批次号", "成交价", "股数", "成交额", "手续费", "净现金流", "已实现盈亏", "备注"];
        rows = store.getTrades(scope, { typeFilter, query }).map((t) => [
          t.id, t.date, t.strategyLabel, t.type, t.name, t.code, t.lotId,
          t.price, t.shares, t.grossAmt, t.fee, t.netCashflow, t.realizedPnl === null ? "" : t.realizedPnl, t.note
        ]);
      } else if (activeTab === "dividends") {
        suffix = "股息分红";
        headers = ["流水号", "派息日", "策略", "标的", "代码", "持股数", "每股派息", "应发金额", "税费", "实到金额", "入账去向", "备注"];
        rows = store.getDividends(scope, { query }).map((d) => [
          d.id, d.date, d.strategyLabel, d.name, d.code, d.shares, d.dps, d.grossAmt, d.tax, d.netAmt, d.dest, d.note
        ]);
      } else {
        suffix = "出入金与划转";
        headers = ["流水号", "日期", "类型", "转出账户", "转入账户", "金额", "备注"];
        rows = store.getTransfers(scope, { typeFilter, query }).map((x) => [
          x.id, x.date, x.type, x.fromAccount, x.toAccount, x.amount, x.note
        ]);
      }
      const csv = [headers.join(",")].concat(rows.map((r) => r.map((v) => '"' + String(v || "").replace(/"/g, '""') + '"').join(","))).join("\n");
      const filename = "台账_" + scope + "_" + suffix + ".csv";
      try {
        const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (e) {}
      if (opts.onExportCsv) opts.onExportCsv(filename, rows.length);
    }

    function renderReverseCell(id, reversed, reversalOf) {
      if (reversalOf) return '<span class="pf-lg-pill pf-lg-pill--contra">红冲</span>';
      if (reversed) return '<span class="pf-lg-muted">已冲正</span>';
      if (confirmReverseId === id) {
        return (
          '<button type="button" class="pf-lg-btn pf-lg-btn--danger" data-do-rev="' + escapeHtml(id) + '">确认冲正</button> ' +
          '<button type="button" class="pf-lg-rev-btn" data-cancel-rev="1">取消</button>'
        );
      }
      return '<button type="button" class="pf-lg-rev-btn" data-ask-rev="' + escapeHtml(id) + '" title="不可变台账原则：不直接删除，通过生成反向红冲记录纠错">冲正</button>';
    }

    function renderEntryForm() {
      if (!entryOpen || mode === "empty") return "";
      const stratOpts =
        '<option value="rotation" selected>策略 A</option>' +
        '<option value="breakout" disabled>策略 B（待设计）</option>' +
        '<option value="dividend" disabled>策略 C（待设计）</option>';

      if (activeTab === "trades") {
        return (
          '<div class="pf-lg-entry-bar">' +
            "<strong>手工补录成交</strong>" +
            '<select data-f="strategyId">' + stratOpts + "</select>" +
            '<select data-f="type"><option value="buy">买入</option><option value="sell">卖出</option></select>' +
            '<input type="text" data-f="name" value="银行" style="width:82px;" placeholder="标的名称" />' +
            '<input type="text" data-f="code" value="516310.SH" style="width:86px;" placeholder="代码" />' +
            '<input type="number" step="0.001" data-f="price" value="1.494" style="width:70px;text-align:right;" title="成交价" />' +
            '<input type="number" step="100" data-f="shares" value="1000" style="width:74px;text-align:right;" title="股数" />' +
            '<input type="number" step="0.1" data-f="fee" value="0.20" style="width:62px;text-align:right;" title="手续费" />' +
            '<input type="text" data-f="note" placeholder="备注（选填）" style="width:130px;" />' +
            '<button type="button" class="pf-lg-btn pf-lg-btn--primary" data-role="save-entry">保存入账</button>' +
            '<button type="button" class="pf-lg-btn" data-role="close-entry">取消</button>' +
          "</div>"
        );
      }

      if (activeTab === "dividends") {
        return (
          '<div class="pf-lg-entry-bar">' +
            "<strong>记一笔股息分红</strong>" +
            '<select data-f="strategyId">' + stratOpts + "</select>" +
            '<input type="text" data-f="name" value="央企红利" style="width:86px;" placeholder="标的名称" />' +
            '<input type="text" data-f="code" value="561580.SH" style="width:86px;" placeholder="代码" />' +
            '<input type="number" step="100" data-f="shares" value="6000" style="width:74px;text-align:right;" title="分红持股数" />' +
            '<input type="number" step="0.001" data-f="dps" value="0.050" style="width:68px;text-align:right;" title="每股派息" />' +
            '<input type="number" step="10" data-f="netAmt" value="300" style="width:76px;text-align:right;" title="实到金额(¥)" />' +
            '<input type="number" step="1" data-f="tax" value="0" style="width:58px;text-align:right;" title="红利税(¥)" />' +
            '<button type="button" class="pf-lg-btn pf-lg-btn--primary" data-role="save-entry">确认入账</button>' +
            '<button type="button" class="pf-lg-btn" data-role="close-entry">取消</button>' +
          "</div>"
        );
      }

      return (
        '<div class="pf-lg-entry-bar">' +
          "<strong>记一笔出入金 / 跨策略划转</strong>" +
          '<select data-f="type"><option value="deposit">外部转入（入金）</option><option value="withdraw">外部提现（出金）</option><option value="transfer">跨策略划转</option></select>' +
          '<select data-f="strategyId" title="主/转出策略">' + stratOpts + "</select>" +
          '<select data-f="toStrategyId" title="转入目标策略（划转时生效）">' +
            '<option value="dividend">→ 策略 C</option><option value="rotation">→ 策略 A</option><option value="breakout">→ 策略 B</option>' +
          "</select>" +
          '<input type="number" step="500" data-f="amount" value="5000" style="width:84px;text-align:right;" title="金额(¥)" />' +
          '<input type="text" data-f="note" placeholder="说明（如月度新增资金）" style="width:160px;" />' +
          '<button type="button" class="pf-lg-btn pf-lg-btn--primary" data-role="save-entry">确认入账</button>' +
          '<button type="button" class="pf-lg-btn" data-role="close-entry">取消</button>' +
        "</div>"
      );
    }

    function renderTradesTable(list) {
      if (!list.length) return '<div class="pf-lg-empty"><strong>暂无匹配成交流水</strong><span>在「05 决策工作」确认买入/卖出，或点击上方「+ 补录成交」写入首笔记录</span></div>';
      const typePill = (t) => {
        if (t === "buy") return '<span class="pf-lg-pill pf-lg-pill--buy">买入</span>';
        if (t === "sell") return '<span class="pf-lg-pill pf-lg-pill--sell">卖出</span>';
        if (t === "bond_redeem") return '<span class="pf-lg-pill pf-lg-pill--bond">债券变现</span>';
        return '<span class="pf-lg-pill pf-lg-pill--bond">转入债券</span>';
      };

      const rowsHtml = list
        .map((t) => {
          const cfCls = t.netCashflow >= 0 ? "pf-lg-pos" : "";
          const pnlHtml = t.realizedPnl === null || t.realizedPnl === undefined
            ? '<span class="pf-lg-muted">—</span>'
            : '<span class="' + (t.realizedPnl >= 0 ? "pf-lg-pos" : "pf-lg-neg") + '">¥' + fmtSigned(t.realizedPnl) + "</span>";
          return (
            '<tr data-reversed="' + (t.reversed ? "true" : "false") + '" data-contra="' + (t.reversalOf ? "true" : "false") + '">' +
              "<td>" + escapeHtml(t.date) + "</td>" +
              "<td>" + typePill(t.type) + "</td>" +
              "<td>" + escapeHtml(t.strategyLabel) + "</td>" +
              "<td><strong>" + escapeHtml(t.name) + '</strong> <span class="pf-lg-muted" style="font-size:11px;">' + escapeHtml(t.lotId) + "</span></td>" +
              '<td class="pf-lg-num">' + fmtPrice(t.price) + "</td>" +
              '<td class="pf-lg-num">' + t.shares.toLocaleString("zh-CN") + "</td>" +
              '<td class="pf-lg-num">' + fmtMoney(t.grossAmt) + "</td>" +
              '<td class="pf-lg-num">' + fmtFee(t.fee) + "</td>" +
              '<td class="pf-lg-num ' + cfCls + '">' + fmtSigned(t.netCashflow) + "</td>" +
              '<td class="pf-lg-num">' + pnlHtml + "</td>" +
              '<td style="color:var(--text-secondary);max-width:170px;overflow:hidden;text-overflow:ellipsis;" title="' + escapeHtml(t.note) + '">' + escapeHtml(t.note) + "</td>" +
              '<td class="pf-lg-num">' + renderReverseCell(t.id, t.reversed, t.reversalOf) + "</td>" +
            "</tr>"
          );
        })
        .join("");

      return (
        '<table class="pf-lg-table">' +
          "<thead><tr>" +
            "<th>日期</th><th>类型</th><th>策略</th><th>标的 / 批次</th>" +
            '<th class="pf-lg-num">成交价</th><th class="pf-lg-num">股数</th><th class="pf-lg-num">成交额</th>' +
            '<th class="pf-lg-num">手续费</th><th class="pf-lg-num">净现金流</th><th class="pf-lg-num">已实现盈亏</th>' +
            "<th>备注</th><th class=\"pf-lg-num\">操作</th>" +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
        "</table>"
      );
    }

    function renderDividendsTable(list) {
      if (!list.length) return '<div class="pf-lg-empty"><strong>暂无股息分红记录</strong><span>点击右上角「+ 记一笔分红」或在「05 决策工作」补录分红后将自动沉淀至此</span></div>';
      const rowsHtml = list
        .map((d) =>
          '<tr data-reversed="' + (d.reversed ? "true" : "false") + '" data-contra="' + (d.reversalOf ? "true" : "false") + '">' +
            "<td>" + escapeHtml(d.date) + "</td>" +
            '<td><span class="pf-lg-pill pf-lg-pill--div">分红到账</span></td>' +
            "<td>" + escapeHtml(d.strategyLabel) + "</td>" +
            "<td><strong>" + escapeHtml(d.name) + '</strong> <span class="pf-lg-muted" style="font-size:11px;">' + escapeHtml(d.code) + "</span></td>" +
            '<td class="pf-lg-num">' + (d.shares ? d.shares.toLocaleString("zh-CN") : "—") + "</td>" +
            '<td class="pf-lg-num">' + (d.dps ? d.dps.toFixed(3) : "—") + "</td>" +
            '<td class="pf-lg-num">' + fmtFee(d.tax) + "</td>" +
            '<td class="pf-lg-num pf-lg-pos">¥' + fmtSigned(d.netAmt) + "</td>" +
            "<td>" + escapeHtml(d.dest) + "</td>" +
            '<td style="color:var(--text-secondary);">' + escapeHtml(d.note) + "</td>" +
            '<td class="pf-lg-num">' + renderReverseCell(d.id, d.reversed, d.reversalOf) + "</td>" +
          "</tr>"
        )
        .join("");

      return (
        '<table class="pf-lg-table">' +
          "<thead><tr>" +
            "<th>派息日</th><th>类型</th><th>策略</th><th>标的</th>" +
            '<th class="pf-lg-num">持股数</th><th class="pf-lg-num">每股派息</th><th class="pf-lg-num">红利税</th>' +
            '<th class="pf-lg-num">实到金额</th><th>入账去向</th><th>备注</th><th class="pf-lg-num">操作</th>' +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
        "</table>"
      );
    }

    function renderTransfersTable(list) {
      if (!list.length) return '<div class="pf-lg-empty"><strong>暂无出入金 / 资金划转记录</strong><span>点击右上角「+ 记出入金」记录外部新增本金、提现或跨策略资金调拨</span></div>';
      const pill = (t) => {
        if (t === "deposit") return '<span class="pf-lg-pill pf-lg-pill--div">外部转入</span>';
        if (t === "withdraw") return '<span class="pf-lg-pill pf-lg-pill--sell">外部提现</span>';
        return '<span class="pf-lg-pill pf-lg-pill--bond">跨策略划转</span>';
      };

      const rowsHtml = list
        .map((x) => {
          const amtCls = x.type === "deposit" ? "pf-lg-pos" : x.type === "withdraw" ? "pf-lg-neg" : "";
          return (
            '<tr data-reversed="' + (x.reversed ? "true" : "false") + '" data-contra="' + (x.reversalOf ? "true" : "false") + '">' +
              "<td>" + escapeHtml(x.date) + "</td>" +
              "<td>" + pill(x.type) + "</td>" +
              "<td>" + escapeHtml(x.fromAccount) + "</td>" +
              "<td>→ " + escapeHtml(x.toAccount) + "</td>" +
              '<td class="pf-lg-num ' + amtCls + '">¥' + (x.type === "transfer" ? fmtMoney(Math.abs(x.amount)) : fmtSigned(x.amount)) + "</td>" +
              '<td style="color:var(--text-secondary);">' + escapeHtml(x.note) + "</td>" +
              '<td class="pf-lg-num">' + renderReverseCell(x.id, x.reversed, x.reversalOf) + "</td>" +
            "</tr>"
          );
        })
        .join("");

      return (
        '<table class="pf-lg-table">' +
          "<thead><tr>" +
            "<th>日期</th><th>类型</th><th>转出账户</th><th>转入账户</th>" +
            '<th class="pf-lg-num">金额</th><th>备注</th><th class="pf-lg-num">操作</th>' +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
        "</table>"
      );
    }

    function render(preserveScroll) {
      if (!store) {
        container.innerHTML = "";
        return;
      }
      const prevBody = preserveScroll ? container.querySelector(".pf-lg-body") : null;
      const savedScroll = prevBody ? prevBody.scrollTop : 0;
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";
      const scopeMeta = store.getStrategyMeta ? store.getStrategyMeta(scope) : { id: scope, planned: false };
      const isPlanned = Boolean(scopeMeta.planned);
      const isBlank = isEmpty || isPlanned;

      const sum = store.getSummary(scope);
      const trades = isBlank ? [] : store.getTrades(scope, { typeFilter, query });
      const divs = isBlank ? [] : store.getDividends(scope, { query });
      const xfers = isBlank ? [] : store.getTransfers(scope, { typeFilter, query });

      const allTradesCnt = isBlank ? 0 : store.getTrades(scope, {}).length;
      const allDivsCnt = isBlank ? 0 : store.getDividends(scope, {}).length;
      const allXfersCnt = isBlank ? 0 : store.getTransfers(scope, {}).length;

      const scopeTabsHtml = store.STRATEGIES
        .map((st) =>
          '<button type="button" class="pf-lg-tab" data-scope="' + st.id + '" aria-selected="' + (scope === st.id ? "true" : "false") + '">' +
            escapeHtml(isAbs ? st.labelAbs : st.labelEx) +
            (st.planned ? '<span class="pf-lg-tab-tag">待设计</span>' : "") +
          "</button>"
        )
        .join("");

      const topStatsHtml = isPlanned
        ? "<span>策略规则待接入</span>"
        : isEmpty
          ? "<span>等待账本同步</span>"
          : activeTab === "trades"
            ? '<span>累计手续费 <strong>¥' + fmtFee(sum.totalFees) + '</strong></span><span>已实现盈亏 <strong class="' + (sum.realizedPnl >= 0 ? "pf-lg-pos" : "pf-lg-neg") + '">¥' + fmtSigned(sum.realizedPnl) + "</strong></span>"
            : activeTab === "dividends"
              ? '<span>累计实到分红 <strong class="pf-lg-pos">¥' + fmtMoney(sum.totalDividends) + '</strong></span><span style="color:var(--text-muted);">按归属策略独立计入</span>'
              : '<span>外部净转入 <strong>¥' + fmtSigned(sum.netExternal) + "</strong></span>";

      let segHtml = "";
      if (!isBlank && activeTab === "trades") {
        segHtml =
          '<div class="pf-lg-seg">' +
            '<button type="button" class="pf-lg-seg-btn" data-tf="all" aria-pressed="' + (typeFilter === "all") + '">全部</button>' +
            '<button type="button" class="pf-lg-seg-btn" data-tf="buy" aria-pressed="' + (typeFilter === "buy") + '">买入</button>' +
            '<button type="button" class="pf-lg-seg-btn" data-tf="sell" aria-pressed="' + (typeFilter === "sell") + '">卖出</button>' +
            '<button type="button" class="pf-lg-seg-btn" data-tf="bond" aria-pressed="' + (typeFilter === "bond") + '">债券</button>' +
          "</div>";
      } else if (!isBlank && activeTab === "transfers") {
        segHtml =
          '<div class="pf-lg-seg">' +
            '<button type="button" class="pf-lg-seg-btn" data-tf="all" aria-pressed="' + (typeFilter === "all") + '">全部</button>' +
            '<button type="button" class="pf-lg-seg-btn" data-tf="deposit" aria-pressed="' + (typeFilter === "deposit") + '">转入</button>' +
            '<button type="button" class="pf-lg-seg-btn" data-tf="withdraw" aria-pressed="' + (typeFilter === "withdraw") + '">提现</button>' +
            '<button type="button" class="pf-lg-seg-btn" data-tf="transfer" aria-pressed="' + (typeFilter === "transfer") + '">划转</button>' +
          "</div>";
      }

      const addLabel = activeTab === "trades" ? "+ 补录成交" : activeTab === "dividends" ? "+ 记一笔分红" : "+ 记出入金";

      const bodyHtml = isPlanned
        ? '<div class="pf-lg-empty">' +
            "<strong>" + escapeHtml(isAbs ? scopeMeta.labelAbs : scopeMeta.labelEx) + " · 流水待接入</strong>" +
            "<span>" + escapeHtml(scopeMeta.assetNote || "策略规则待后续独立设计") + "；接入后其成交与分红将按「策略」列与策略 A 清晰区分统计</span>" +
            '<button type="button" class="pf-lg-btn" data-role="goto-rot" style="margin-top:4px;">切到策略 A 查看当前台账</button>' +
          "</div>"
        : isEmpty
          ? '<div class="pf-lg-empty"><strong>台账尚无流水记录</strong><span>系统采用不可变红冲账本：所有买卖成交、股息到账与出入金均在此永久留痕</span></div>'
          : activeTab === "trades"
            ? renderTradesTable(trades)
            : activeTab === "dividends"
              ? renderDividendsTable(divs)
              : renderTransfersTable(xfers);

      container.innerHTML =
        '<div class="pf-lg' + (fixedHeight ? " pf-lg--fixed" : "") + '" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="pf-lg-top">' +
            '<div class="pf-lg-tabs" role="tablist">' + scopeTabsHtml + "</div>" +
            '<div class="pf-lg-top-right">' +
              topStatsHtml +
              '<button type="button" class="pf-lg-btn" data-role="goto-holdings">查看当前持仓 ↗</button>' +
            "</div>" +
          "</div>" +

          '<div class="pf-lg-card' + (expanded ? " is-expanded" : "") + '">' +
            '<div class="pf-lg-bar">' +
              '<div class="pf-lg-tabs" role="tablist">' +
                '<button type="button" class="pf-lg-tab" data-ltab="trades" aria-selected="' + (activeTab === "trades") + '">成交台账 <span class="pf-lg-cnt">(' + allTradesCnt + ")</span></button>" +
                '<button type="button" class="pf-lg-tab" data-ltab="dividends" aria-selected="' + (activeTab === "dividends") + '">股息分红 <span class="pf-lg-cnt">(' + allDivsCnt + ")</span></button>" +
                '<button type="button" class="pf-lg-tab" data-ltab="transfers" aria-selected="' + (activeTab === "transfers") + '">出入金 / 划转 <span class="pf-lg-cnt">(' + allXfersCnt + ")</span></button>" +
              "</div>" +
              '<div class="pf-lg-bar-right">' +
                segHtml +
                '<input type="search" class="pf-lg-search" data-role="search" placeholder="搜标的 / 备注…" value="' + escapeHtml(query) + '" />' +
                '<button type="button" class="pf-lg-btn pf-lg-btn--primary" data-role="open-entry" ' + (isBlank ? "disabled" : "") + ">" + addLabel + "</button>" +
                '<button type="button" class="pf-lg-btn" data-role="export-csv" ' + (isBlank ? "disabled" : "") + ">CSV</button>" +
                (fixedHeight ? '<button type="button" class="pf-lg-btn" data-role="toggle-expand">' + (expanded ? "✕ 还原" : "⛶ 放大") + "</button>" : "") +
              "</div>" +
            "</div>" +
            (isBlank ? "" : renderEntryForm()) +
            '<div class="pf-lg-body">' + bodyHtml + "</div>" +
          "</div>" +
        "</div>";

      if (preserveScroll && savedScroll > 0) {
        const nb = container.querySelector(".pf-lg-body");
        if (nb) nb.scrollTop = savedScroll;
      }

      /* 绑定事件 */
      container.querySelectorAll("[data-scope]").forEach((b) => {
        b.addEventListener("click", () => {
          scope = b.getAttribute("data-scope");
          entryOpen = false;
          confirmReverseId = null;
          render(false);
          if (opts.onScopeChange) opts.onScopeChange(scope);
        });
      });

      container.querySelectorAll("[data-ltab]").forEach((b) => {
        b.addEventListener("click", () => {
          activeTab = b.getAttribute("data-ltab");
          typeFilter = "all";
          entryOpen = false;
          confirmReverseId = null;
          render(false);
        });
      });

      container.querySelectorAll("[data-tf]").forEach((b) => {
        b.addEventListener("click", () => {
          typeFilter = b.getAttribute("data-tf");
          render(false);
        });
      });

      const sInp = container.querySelector('[data-role="search"]');
      if (sInp) {
        sInp.addEventListener("input", () => {
          query = sInp.value;
          const pos = sInp.selectionStart;
          render(false);
          const next = container.querySelector('[data-role="search"]');
          if (next) { next.focus(); if (pos !== null) next.setSelectionRange(pos, pos); }
        });
      }

      const openEntry = container.querySelector('[data-role="open-entry"]');
      if (openEntry) openEntry.addEventListener("click", () => { entryOpen = !entryOpen; render(true); });

      const closeEntry = container.querySelector('[data-role="close-entry"]');
      if (closeEntry) closeEntry.addEventListener("click", () => { entryOpen = false; render(true); });

      const saveEntry = container.querySelector('[data-role="save-entry"]');
      if (saveEntry) {
        saveEntry.addEventListener("click", () => {
          const val = (k) => {
            const el = container.querySelector('[data-f="' + k + '"]');
            return el ? el.value : "";
          };
          if (activeTab === "trades") {
            store.addManualTrade({
              strategyId: val("strategyId"),
              type: val("type"),
              name: val("name"),
              code: val("code"),
              price: val("price"),
              shares: val("shares"),
              fee: val("fee"),
              note: val("note")
            });
            if (opts.onLedgerMutate) opts.onLedgerMutate("已手工补录成交记录至成交台账。");
          } else if (activeTab === "dividends") {
            store.recordDividend({
              strategyId: val("strategyId"),
              name: val("name"),
              code: val("code"),
              shares: val("shares"),
              dps: val("dps"),
              netAmt: val("netAmt"),
              tax: val("tax")
            });
            if (opts.onLedgerMutate) opts.onLedgerMutate("已记录一笔股息分红并同步更新对应策略现金池。");
          } else {
            store.addTransfer({
              type: val("type"),
              strategyId: val("strategyId"),
              toStrategyId: val("toStrategyId"),
              amount: val("amount"),
              note: val("note")
            });
            if (opts.onLedgerMutate) opts.onLedgerMutate("已记录出入金 / 跨策略资金划转并更新现金池余额。");
          }
          entryOpen = false;
          render(false);
        });
      }

      const csvBtn = container.querySelector('[data-role="export-csv"]');
      if (csvBtn) csvBtn.addEventListener("click", exportCsv);

      const expBtn = container.querySelector('[data-role="toggle-expand"]');
      if (expBtn) expBtn.addEventListener("click", () => { expanded = !expanded; render(true); });

      const toHoldings = container.querySelector('[data-role="goto-holdings"]');
      if (toHoldings) toHoldings.addEventListener("click", () => { if (opts.onOpenHoldings) opts.onOpenHoldings(scope); });

      const toRot = container.querySelector('[data-role="goto-rot"]');
      if (toRot) toRot.addEventListener("click", () => { scope = "rotation"; entryOpen = false; render(false); });

      container.querySelectorAll("[data-ask-rev]").forEach((b) => {
        b.addEventListener("click", () => {
          confirmReverseId = b.getAttribute("data-ask-rev");
          render(true);
        });
      });

      container.querySelectorAll("[data-cancel-rev]").forEach((b) => {
        b.addEventListener("click", () => { confirmReverseId = null; render(true); });
      });

      container.querySelectorAll("[data-do-rev]").forEach((b) => {
        b.addEventListener("click", () => {
          const id = b.getAttribute("data-do-rev");
          confirmReverseId = null;
          store.reverseEntry(activeTab, id);
          if (opts.onLedgerMutate) opts.onLedgerMutate("已对流水 " + id + " 执行红冲留痕（原记录保留并生成反向冲正记录）。");
          render(true);
        });
      });
    }

    render(false);

    return {
      setScope(nextScope) {
        scope = nextScope || "all";
        render(false);
      },
      setTab(tab) {
        if (["trades", "dividends", "transfers"].includes(tab)) {
          activeTab = tab;
          typeFilter = "all";
          entryOpen = false;
          render(false);
        }
      },
      setQuery(q) {
        query = String(q || "");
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
      destroy() {
        if (unsub) unsub();
        document.removeEventListener("keydown", onDocKeydown);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.portfolioLedgerView = { mount };
})();

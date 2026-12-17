/* 03 全宽配额执行单（Allocation Sheet）· 单一事实源组件
 * 暴露：window.PPBModules.decisionAllocationSheet.mount(container, options)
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
    let activeTab = opts.activeTab === "signals" ? "signals" : "plan"; // plan | signals
    let signalFilter = "all"; // all | selected | cooling
    let fixedHeight = Boolean(opts.fixedHeight);
    let expanded = false;
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal";

    function fmtMoney(v) { return ENG ? ENG.fmtMoney(v) : String(v); }
    function fmtPrice(v) { return ENG ? ENG.fmtPrice(v) : String(v); }
    function fmtPct(v, d) { return ENG ? ENG.fmtPct(v, d) : String(v); }

    function onDocKeydown(e) {
      if (e.key === "Escape" && expanded) {
        expanded = false;
        render(true);
      }
    }
    document.addEventListener("keydown", onDocKeydown);

    /* 原地同步计算列（用户回填成交价或改本期新增资金时，不重建 input，零丢焦点、零滚动回弹） */
    function syncComputedDom() {
      if (!data || activeTab !== "plan") return;
      data.rows.forEach((r) => {
        const tr = container.querySelector('tr[data-etf-row="' + r.id + '"]');
        if (!tr) return;
        const setCell = (role, txt) => {
          const el = tr.querySelector('[data-cell="' + role + '"]');
          if (el) el.textContent = txt;
        };
        setCell("weight", fmtPct(r.weight, 1));
        setCell("alloc", fmtMoney(r.allocAmt));
        setCell("targetShares", r.targetShares.toLocaleString("zh-CN"));
        setCell("lotShares", r.lotShares.toLocaleString("zh-CN"));
        setCell("paid", fmtMoney(r.paidAmt));

        const diffEl = tr.querySelector('[data-cell="diff"]');
        if (diffEl) {
          if (r.edited) {
            const sign = r.priceDiffPct >= 0 ? "+" : "−";
            diffEl.textContent = sign + (Math.abs(r.priceDiffPct) * 100).toFixed(1) + "%";
            diffEl.hidden = false;
          } else {
            diffEl.textContent = "";
            diffEl.hidden = true;
          }
        }
        const inp = tr.querySelector(".dc-as-price-input");
        if (inp) inp.setAttribute("data-edited", r.edited ? "true" : "false");
      });

      const setTot = (role, txt) => {
        const el = container.querySelector('[data-tot="' + role + '"]');
        if (el) el.textContent = txt;
      };
      setTot("alloc", fmtMoney(data.totalTargetAmt));
      setTot("paid", fmtMoney(data.totalPaid));
      setTot("footPaid", "¥" + fmtMoney(data.totalPaid));
      setTot("footRemain", "¥" + fmtMoney(data.remainCash));

      const resetBtn = container.querySelector('[data-role="reset-prices"]');
      if (resetBtn) resetBtn.hidden = data.editedCount === 0 || data.committed;
    }

    function renderPlanTab(isAbs) {
      if (!data.rows.length) {
        return (
          '<div class="dc-as-empty">' +
            "<strong>" + (isAbs ? "本期无触发入场对象（N = 0）" : "本期无符合入场条件的赛道（N = 0）") + "</strong>" +
            "<span>" +
              (isAbs
                ? ("按规则空仓等待，本期新增资金 ¥" + fmtMoney(data.cashflow) + " 自动滚入闲置现金池，无需下单。")
                : ("当前所有赛道均处于观望或冷静期。本期新增资金 ¥" + fmtMoney(data.cashflow) + " 自动滚入待配现金池（新余额 ¥" + fmtMoney(data.idleCash + data.cashflow) + "），本期不建仓。")) +
            "</span>" +
          "</div>"
        );
      }

      const rowsHtml = data.rows
        .map((r) => {
          const diffTxt = r.edited
            ? ((r.priceDiffPct >= 0 ? "+" : "−") + (Math.abs(r.priceDiffPct) * 100).toFixed(1) + "%")
            : "";
          return (
            '<tr data-etf-row="' + escapeHtml(r.id) + '">' +
              "<td>" + escapeHtml(r.track) + "</td>" +
              "<td>" +
                '<button type="button" class="dc-as-etf-link" data-open-etf="' + escapeHtml(r.id) + '" title="前往 04 对象详情查看趋势图">' +
                  "<span>" + escapeHtml(r.name) + '</span><span class="dc-as-etf-arrow">↗</span>' +
                "</button>" +
              "</td>" +
              '<td class="dc-as-code">' + escapeHtml(r.code) + "</td>" +
              '<td class="dc-as-num">' +
                '<span class="dc-as-price-wrap">' +
                  '<span class="dc-as-diff" data-cell="diff" ' + (r.edited ? "" : "hidden") + ">" + diffTxt + "</span>" +
                  '<input type="number" step="0.001" min="0.001" class="dc-as-price-input" data-price-id="' + escapeHtml(r.id) + '" data-edited="' + (r.edited ? "true" : "false") + '" value="' + r.entryPrice.toFixed(3) + '" title="参考收盘价 ' + r.refPrice.toFixed(3) + '；成交后可直接回填实际成交价" ' + (data.committed ? "disabled" : "") + " />" +
                "</span>" +
              "</td>" +
              '<td class="dc-as-num">' + fmtPct(r.volRef, 1) + "</td>" +
              '<td class="dc-as-num">' +
                '<span class="dc-as-weight-bar">' +
                  '<span class="dc-as-wtrack"><span class="dc-as-wfill" style="width:' + Math.min(100, r.weight * 260).toFixed(0) + '%;"></span></span>' +
                  '<span data-cell="weight">' + fmtPct(r.weight, 1) + "</span>" +
                "</span>" +
              "</td>" +
              '<td class="dc-as-num" data-cell="alloc">' + fmtMoney(r.allocAmt) + "</td>" +
              '<td class="dc-as-num dc-as-muted" data-cell="targetShares">' + r.targetShares.toLocaleString("zh-CN") + "</td>" +
              '<td class="dc-as-num dc-as-lot" data-cell="lotShares">' + r.lotShares.toLocaleString("zh-CN") + "</td>" +
              '<td class="dc-as-num" data-cell="paid">' + fmtMoney(r.paidAmt) + "</td>" +
            "</tr>"
          );
        })
        .join("");

      return (
        '<table class="dc-as-table">' +
          "<thead><tr>" +
            "<th>" + (isAbs ? "分组" : "赛道") + "</th>" +
            "<th>" + (isAbs ? "入选对象" : "领域") + "</th>" +
            "<th>" + (isAbs ? "代码" : "ETF代码") + "</th>" +
            '<th class="dc-as-num" title="暖底支持原地回填实际成交价">入场价（回填）</th>' +
            '<th class="dc-as-num">波动参考</th>' +
            '<th class="dc-as-num">目标权重</th>' +
            '<th class="dc-as-num">配置金额</th>' +
            '<th class="dc-as-num">目标份额</th>' +
            '<th class="dc-as-num">取整份额(手)</th>' +
            '<th class="dc-as-num">实付金额</th>' +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
          "<tfoot><tr>" +
            '<td colspan="5">合计（' + data.rows.length + " 只入场 · 按 100 股/手向下取整）</td>" +
            '<td class="dc-as-num">100.0%</td>' +
            '<td class="dc-as-num" data-tot="alloc">' + fmtMoney(data.totalTargetAmt) + "</td>" +
            '<td class="dc-as-num dc-as-muted">—</td>' +
            '<td class="dc-as-num dc-as-muted">—</td>' +
            '<td class="dc-as-num" data-tot="paid">' + fmtMoney(data.totalPaid) + "</td>" +
          "</tr></tfoot>" +
        "</table>"
      );
    }

    function renderSignalsTab(isAbs) {
      const list = (data.allSignals || []).filter((it) => {
        if (signalFilter === "selected") return it.status === "selected";
        if (signalFilter === "cooling") return it.status === "cooling";
        return true;
      });

      const statusBadge = (s) => {
        if (s === "selected") return '<span class="dc-as-pill dc-as-pill--sel">✓ 入选执行</span>';
        if (s === "runner_up") return '<span class="dc-as-pill dc-as-pill--sub">同组备选</span>';
        if (s === "cooling") return '<span class="dc-as-pill dc-as-pill--cool">冷静期</span>';
        return '<span class="dc-as-pill dc-as-pill--watch">观望</span>';
      };

      const rowsHtml = list
        .map((it) => {
          const stTxt = it.stage === "up" ? "↗ 上行阶段" : "↘ 下行阶段";
          return (
            "<tr>" +
              "<td>" + escapeHtml(it.track) + "</td>" +
              "<td>" +
                '<button type="button" class="dc-as-etf-link" data-open-etf="' + escapeHtml(it.id) + '" title="前往 04 对象详情看图">' +
                  "<span>" + escapeHtml(it.name) + '</span><span class="dc-as-etf-arrow">↗</span>' +
                "</button>" +
              "</td>" +
              '<td class="dc-as-code">' + escapeHtml(it.code) + "</td>" +
              "<td>" + stTxt + "</td>" +
              '<td class="dc-as-num">' + fmtPct(it.changePct, 1) + "</td>" +
              '<td class="dc-as-num">' + it.score + "</td>" +
              '<td class="dc-as-num">' + fmtPct(it.volRef, 1) + "</td>" +
              "<td>" + statusBadge(it.status) + "</td>" +
              '<td style="white-space:normal;min-width:190px;color:var(--text-secondary);">' + escapeHtml(it.reason) + "</td>" +
            "</tr>"
          );
        })
        .join("");

      return (
        '<table class="dc-as-table">' +
          "<thead><tr>" +
            "<th>" + (isAbs ? "分组" : "赛道") + "</th>" +
            "<th>" + (isAbs ? "对象" : "领域") + "</th>" +
            "<th>代码</th>" +
            "<th>阶段</th>" +
            '<th class="dc-as-num">区间变动</th>' +
            '<th class="dc-as-num">综合评分</th>' +
            '<th class="dc-as-num">波动参考</th>' +
            "<th>当期结论</th>" +
            "<th>筛选依据（后端评分择优下发）</th>" +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
        "</table>"
      );
    }

    function render(preserveScroll) {
      if (!data) {
        container.innerHTML = "";
        return;
      }
      const prevBody = preserveScroll ? container.querySelector(".dc-as-body") : null;
      const savedScrollTop = prevBody ? prevBody.scrollTop : 0;
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";
      const cooledCount = (data.allSignals || []).filter((x) => x.status === "cooling").length;

      let rightControls = "";
      if (!isEmpty) {
        if (activeTab === "plan") {
          rightControls +=
            '<button type="button" class="dc-as-btn" data-role="reset-prices" ' + (data.editedCount > 0 && !data.committed ? "" : "hidden") + ">重置参考价</button>";
        } else {
          rightControls +=
            '<div class="dc-as-seg" role="group" aria-label="信号筛选">' +
              '<button type="button" class="dc-as-seg-btn" data-sig-f="all" aria-pressed="' + (signalFilter === "all") + '">全部 ' + data.allSignals.length + "</button>" +
              '<button type="button" class="dc-as-seg-btn" data-sig-f="selected" aria-pressed="' + (signalFilter === "selected") + '">入选 ' + data.signalCount + "</button>" +
              '<button type="button" class="dc-as-seg-btn" data-sig-f="cooling" aria-pressed="' + (signalFilter === "cooling") + '">冷静 ' + cooledCount + "</button>" +
            "</div>";
        }
        if (fixedHeight) {
          rightControls +=
            '<button type="button" class="dc-as-btn" data-role="toggle-expand" title="' + (expanded ? "还原默认区域 (Esc)" : "放大至工作台区域查看") + '">' +
              (expanded ? "✕ 还原" : "⛶ 放大") +
            "</button>";
        }
      }

      const bodyHtml = isEmpty
        ? '<div class="dc-as-empty"><strong>等待数据同步</strong><span>接入最新行情与后端规则结果后，自动渲染本期配额执行单与全池筛选总览</span></div>'
        : activeTab === "plan"
          ? renderPlanTab(isAbs)
          : renderSignalsTab(isAbs);

      const footSummaryHtml = isEmpty
        ? '<span class="dc-as-summary">待数据同步后生成执行单</span>'
        : data.rows.length
          ? '<span class="dc-as-summary">实付 <strong data-tot="footPaid">¥' + fmtMoney(data.totalPaid) + '</strong> · 零头留存 <strong data-tot="footRemain">¥' + fmtMoney(data.remainCash) + "</strong></span>"
          : '<span class="dc-as-summary">本期空仓（N = 0）· 新增资金 <strong>¥' + fmtMoney(data.cashflow) + "</strong> 滚入现金池</span>";

      const commitActionHtml = data.committed
        ? '<span class="dc-as-done-tag">✓ 已回写台账（' + (data.commitTime || "刚刚") + "）</span>" +
          '<button type="button" class="dc-as-btn" data-role="uncommit">撤销修改</button>'
        : '<button type="button" class="dc-as-commit-btn" data-role="commit" ' + (isEmpty ? "disabled" : "") + ">" +
            (data.rows.length ? (isAbs ? "确认执行并回写" : "确认执行并回写台账") : "确认本期空仓归档") +
          "</button>";

      container.innerHTML =
        '<div class="dc-as' + (fixedHeight ? " dc-as--fixed" : "") + (expanded ? " is-expanded" : "") + '" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="dc-as-bar">' +
            '<div class="dc-as-tabs" role="tablist">' +
              '<button type="button" class="dc-as-tab" role="tab" data-tab="plan" aria-selected="' + (activeTab === "plan") + '">' +
                "<span>" + (isAbs ? "本期配额执行单" : "本期配置执行单") + "</span>" +
                '<span class="dc-as-cnt">(' + (isEmpty ? 0 : data.signalCount) + ")</span>" +
              "</button>" +
              '<button type="button" class="dc-as-tab" role="tab" data-tab="signals" aria-selected="' + (activeTab === "signals") + '">' +
                "<span>" + (isAbs ? "全对象池筛选总览" : "全池筛选总览") + "</span>" +
                '<span class="dc-as-cnt">(' + (isEmpty ? 0 : data.allSignals.length) + ")</span>" +
              "</button>" +
            "</div>" +
            '<div class="dc-as-bar-right">' + rightControls + "</div>" +
          "</div>" +

          '<div class="dc-as-body">' + bodyHtml + "</div>" +

          '<div class="dc-as-foot">' +
            '<div class="dc-as-foot-left">' +
              footSummaryHtml +
              '<input type="text" class="dc-as-note" data-role="note-input" placeholder="执行备注（选填，如滑点或备资说明）…" value="' + escapeHtml(data.note) + '" ' + (isEmpty || data.committed ? "disabled" : "") + " />" +
            "</div>" +
            '<div class="dc-as-foot-right">' +
              '<button type="button" class="dc-as-btn" data-role="ask-ai" ' + (isEmpty ? "disabled" : "") + ">" + (isAbs ? "外环 AI 复核 ↓" : "AI 风险复核 ↓") + "</button>" +
              commitActionHtml +
            "</div>" +
          "</div>" +
        "</div>";

      if (preserveScroll && savedScrollTop > 0) {
        const nextBody = container.querySelector(".dc-as-body");
        if (nextBody) nextBody.scrollTop = savedScrollTop;
      }

      /* 绑定事件 */
      container.querySelectorAll("[data-tab]").forEach((t) => {
        t.addEventListener("click", () => {
          activeTab = t.getAttribute("data-tab");
          render(false);
        });
      });

      container.querySelectorAll("[data-sig-f]").forEach((b) => {
        b.addEventListener("click", () => {
          signalFilter = b.getAttribute("data-sig-f");
          render(false);
        });
      });

      container.querySelectorAll("[data-open-etf]").forEach((b) => {
        b.addEventListener("click", () => {
          if (opts.onOpenTrend) opts.onOpenTrend(b.getAttribute("data-open-etf"));
        });
      });

      container.querySelectorAll("[data-price-id]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const val = Number(inp.value);
          if (val > 0 && Number.isFinite(val) && opts.onChangeEntryPrice) {
            opts.onChangeEntryPrice(inp.getAttribute("data-price-id"), val);
          }
        });
      });

      const resetBtn = container.querySelector('[data-role="reset-prices"]');
      if (resetBtn) resetBtn.addEventListener("click", () => { if (opts.onResetPrices) opts.onResetPrices(); });

      const expBtn = container.querySelector('[data-role="toggle-expand"]');
      if (expBtn) expBtn.addEventListener("click", () => { expanded = !expanded; render(true); });

      const noteInp = container.querySelector('[data-role="note-input"]');
      if (noteInp) noteInp.addEventListener("input", () => { if (opts.onChangeNote) opts.onChangeNote(noteInp.value); });

      const aiBtn = container.querySelector('[data-role="ask-ai"]');
      if (aiBtn) aiBtn.addEventListener("click", () => { if (opts.onAskAi) opts.onAskAi(data); });

      const commitBtn = container.querySelector('[data-role="commit"]');
      if (commitBtn) commitBtn.addEventListener("click", () => { if (opts.onCommit) opts.onCommit(); });

      const uncommitBtn = container.querySelector('[data-role="uncommit"]');
      if (uncommitBtn) uncommitBtn.addEventListener("click", () => { if (opts.onUncommit) opts.onUncommit(); });
    }

    render(false);

    return {
      setData(nextData, inPlace) {
        data = nextData;
        if (inPlace && activeTab === "plan" && container.querySelector('tr[data-etf-row]')) {
          syncComputedDom();
        } else {
          render(true);
        }
      },
      setTab(tab) {
        if (["plan", "signals"].includes(tab)) {
          activeTab = tab;
          render(false);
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

  window.PPBModules.decisionAllocationSheet = { mount };
})();

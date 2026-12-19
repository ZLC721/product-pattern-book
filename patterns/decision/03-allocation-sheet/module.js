/* 03 全宽配额执行单（Allocation Sheet）· 单一事实源组件
 * 暴露：window.PPBModules.decisionAllocationSheet.mount(container, options)
 * 职责：
 * - 支持行首勾选参与执行、按余下权重一键重分、原地修改配置金额 / 入场价 / 买入手续费，
 *   并实时联动买入份额(手)、实付含费、超预算校验与台账可逆回写。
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
    function fmtFee(v) { return ENG ? ENG.fmtFee(v) : String(v); }
    function fmtPct(v, d) { return ENG ? ENG.fmtPct(v, d) : String(v); }

    function onDocKeydown(e) {
      if (e.key === "Escape" && expanded) {
        expanded = false;
        render(true);
      }
    }
    document.addEventListener("keydown", onDocKeydown);

    /* 原地同步计算列（用户改新增资金、配置金额、成交价或手续费时，绝不重建当前聚焦 input，零丢焦点、零滚动回弹） */
    function syncComputedDom() {
      if (!data || activeTab !== "plan") return;
      data.rows.forEach((r) => {
        const tr = container.querySelector('tr[data-etf-row="' + r.id + '"]');
        if (!tr) return;
        tr.setAttribute("data-included", r.included ? "true" : "false");

        const setCell = (role, txt, title) => {
          const el = tr.querySelector('[data-cell="' + role + '"]');
          if (!el) return;
          el.textContent = txt;
          if (title !== undefined) el.title = title;
        };
        setCell("weight", fmtPct(r.weight, 1));
        setCell(
          "lotShares",
          r.included ? r.lotShares.toLocaleString("zh-CN") : "0",
          r.included ? ("理论目标 " + r.targetShares.toLocaleString("zh-CN") + " 股 · 按 100 股/手向下取整") : "未勾选参与本期执行"
        );
        setCell("outlay", r.included ? fmtMoney(r.rowOutlay) : "0");

        const amtInp = tr.querySelector('[data-amt-id]');
        if (amtInp && document.activeElement !== amtInp) {
          amtInp.value = String(Math.round(r.allocAmt));
          amtInp.disabled = !r.included || data.committed;
          amtInp.setAttribute("data-edited", r.amtEdited ? "true" : "false");
        }

        const priceInp = tr.querySelector('[data-price-id]');
        if (priceInp) {
          priceInp.disabled = !r.included || data.committed;
          priceInp.setAttribute("data-edited", r.priceEdited ? "true" : "false");
        }

        const feeInp = tr.querySelector('[data-fee-id]');
        if (feeInp && document.activeElement !== feeInp) {
          feeInp.value = fmtFee(r.buyFee);
          feeInp.disabled = !r.included || data.committed;
          feeInp.setAttribute("data-edited", r.feeEdited ? "true" : "false");
        }

        const devWrap = tr.querySelector('[data-cell="dev-wrap"]');
        if (devWrap) {
          if (r.isDeviated) {
            devWrap.hidden = false;
            const sel = devWrap.querySelector('[data-dev-id]');
            if (sel && document.activeElement !== sel) {
              sel.value = r.deviationTag || (r.included ? "subjective" : "cash_limit");
              sel.disabled = data.committed;
            }
          } else {
            devWrap.hidden = true;
          }
        }
      });

      const setTot = (role, txt) => {
        const el = container.querySelector('[data-tot="' + role + '"]');
        if (el) el.textContent = txt;
      };
      setTot("count", "合计（已选 " + data.includedCount + "/" + data.rows.length + " 只 · 按 100 股/手取整）");
      setTot("alloc", fmtMoney(data.totalTargetAmt));
      setTot("fee", fmtFee(data.totalBuyFee));
      setTot("outlay", fmtMoney(data.totalOutlay));

      const footSummary = container.querySelector('[data-role="foot-summary"]');
      if (footSummary && data.rows.length) {
        footSummary.innerHTML = buildFootSummaryHtml();
      }

      const redBtn = container.querySelector('[data-role="redistribute"]');
      if (redBtn) redBtn.hidden = !(data.excludedCount > 0 && data.includedCount > 0 && !data.committed);

      const resetBtn = container.querySelector('[data-role="reset-plan"]');
      if (resetBtn) resetBtn.hidden = !(data.hasManualEdits && !data.committed);
    }

    function buildFootSummaryHtml() {
      if (!data.rows.length) {
        return '本期空仓（N = 0）· 新增资金 <strong>¥' + fmtMoney(data.cashflow) + "</strong> 滚入现金池";
      }
      const avail = Number(data.availLiquidCash);
      const liquidShort = !data.committed && isFinite(avail) && data.totalOutlay > avail + 0.01
        ? Math.ceil(data.totalOutlay - avail)
        : 0;
      const tail = data.overBudget
        ? ' · <span class="dc-as-over">⚠ 超出预算 ¥' + fmtMoney(data.overBudgetAmt) + "</span>"
        : liquidShort > 0
          ? ' · <span class="dc-as-liquid-warn" title="当前可用活期 ¥' + fmtMoney(avail) + '，请前往「资金台账 → 停泊债调配」变现停泊债或调低买入金额">活期缺 ¥' + fmtMoney(liquidShort) + "</span>"
          : " · 留存 <strong>¥" + fmtMoney(data.remainCash) + "</strong>";
      return (
        "实付含费 <strong>¥" + fmtMoney(data.totalOutlay) + "</strong>" +
        "（成交 ¥" + fmtMoney(data.totalPaid) + " + 费 ¥" + fmtFee(data.totalBuyFee) + "）" +
        tail
      );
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

      const devReasons = (ENG && ENG.DEVIATION_REASONS) || [
        { key: "cash_limit", label: "资金不足跳过" },
        { key: "subjective", label: "主动减仓/增配" },
        { key: "exec_delay", label: "执行顺延" },
        { key: "rule_adjust", label: "规则微调" }
      ];

      const rowsHtml = data.rows
        .map((r) => {
          const disRow = !r.included || data.committed;
          const devVal = r.deviationTag || (r.included ? "subjective" : "cash_limit");
          const devOptsHtml = devReasons
            .map((dr) => '<option value="' + escapeHtml(dr.key) + '" ' + (dr.key === devVal ? "selected" : "") + ">" + escapeHtml(dr.label) + "</option>")
            .join("");
          return (
            '<tr data-etf-row="' + escapeHtml(r.id) + '" data-included="' + (r.included ? "true" : "false") + '">' +
              '<td class="dc-as-chk-col">' +
                '<input type="checkbox" class="dc-as-chk" data-chk-id="' + escapeHtml(r.id) + '" ' + (r.included ? "checked" : "") + ' ' + (data.committed ? "disabled" : "") + ' title="勾选参与本期买入；资金不足时可取消勾选个别标的" />' +
              "</td>" +
              "<td>" + escapeHtml(r.track) + "</td>" +
              "<td>" +
                '<span class="dc-as-etf-cell">' +
                  '<button type="button" class="dc-as-etf-link" data-open-etf="' + escapeHtml(r.id) + '" title="前往 04 对象详情查看趋势图">' +
                    "<span>" + escapeHtml(r.name) + '</span><span class="dc-as-etf-arrow">↗</span>' +
                  "</button>" +
                  '<span class="dc-as-code">' + escapeHtml(r.code.replace(/\.(SH|SZ)$/i, "")) + "</span>" +
                  '<span class="dc-as-dev-wrap" data-cell="dev-wrap" ' + (r.isDeviated ? "" : "hidden") + ">" +
                    '<select class="dc-as-dev-sel" data-dev-id="' + escapeHtml(r.id) + '" title="标记偏离原因，自动沉淀至策略评估归因（区分资金约束与主观判断）" ' + (data.committed ? "disabled" : "") + ">" +
                      devOptsHtml +
                    "</select>" +
                  "</span>" +
                "</span>" +
              "</td>" +
              '<td class="dc-as-num" title="60日波动率 ' + fmtPct(r.volRef, 1) + '">' +
                '<span class="dc-as-weight-bar">' +
                  '<span class="dc-as-wtrack"><span class="dc-as-wfill" style="width:' + Math.min(100, r.weight * 260).toFixed(0) + '%;"></span></span>' +
                  '<span data-cell="weight">' + fmtPct(r.weight, 1) + "</span>" +
                "</span>" +
              "</td>" +
              '<td class="dc-as-num">' +
                '<input type="number" step="100" min="0" class="dc-as-price-input dc-as-amt-input" data-amt-id="' + escapeHtml(r.id) + '" data-edited="' + (r.amtEdited ? "true" : "false") + '" value="' + Math.round(r.allocAmt) + '" title="系统建议 ¥' + fmtMoney(r.suggestedAmt) + '；资金紧张时可直接修改单只投入金额" ' + (disRow ? "disabled" : "") + " />" +
              "</td>" +
              '<td class="dc-as-num">' +
                '<input type="number" step="0.001" min="0.001" class="dc-as-price-input" data-price-id="' + escapeHtml(r.id) + '" data-edited="' + (r.priceEdited ? "true" : "false") + '" value="' + r.entryPrice.toFixed(3) + '" title="参考收盘价 ' + r.refPrice.toFixed(3) + '；成交后可直接回填实际成交价" ' + (disRow ? "disabled" : "") + " />" +
              "</td>" +
              '<td class="dc-as-num dc-as-lot" data-cell="lotShares" title="' + (r.included ? ("理论目标 " + r.targetShares.toLocaleString("zh-CN") + " 股 · 按 100 股/手向下取整") : "未勾选参与本期执行") + '">' +
                (r.included ? r.lotShares.toLocaleString("zh-CN") : "0") +
              "</td>" +
              '<td class="dc-as-num">' +
                '<input type="number" step="0.1" min="0" class="dc-as-price-input dc-as-fee-input" data-fee-id="' + escapeHtml(r.id) + '" data-edited="' + (r.feeEdited ? "true" : "false") + '" value="' + fmtFee(r.buyFee) + '" title="买入手续费（默认按演示费率预估，可原地回填交割单实收费用）" ' + (disRow ? "disabled" : "") + " />" +
              "</td>" +
              '<td class="dc-as-num" data-cell="outlay">' + (r.included ? fmtMoney(r.rowOutlay) : "0") + "</td>" +
            "</tr>"
          );
        })
        .join("");

      return (
        '<table class="dc-as-table dc-as-table--fixed">' +
          "<colgroup>" +
            '<col style="width:34px;">' +
            '<col style="width:94px;">' +
            "<col>" +
            '<col style="width:120px;">' +
            '<col style="width:118px;">' +
            '<col style="width:108px;">' +
            '<col style="width:100px;">' +
            '<col style="width:84px;">' +
            '<col style="width:94px;">' +
          "</colgroup>" +
          "<thead><tr>" +
            '<th class="dc-as-chk-col" title="勾选参与本期买入">✓</th>' +
            "<th>" + (isAbs ? "分组" : "赛道") + "</th>" +
            "<th>" + (isAbs ? "入选对象" : "标的") + "</th>" +
            '<th class="dc-as-num">' + (isAbs ? "目标权重" : "逆波动率权重") + "</th>" +
            '<th class="dc-as-num" title="支持原地修改单只配置金额">配置金额（可改）</th>' +
            '<th class="dc-as-num" title="支持原地回填实际成交价">入场价（回填）</th>' +
            '<th class="dc-as-num" title="按 100 股/手向下取整">买入份额(手)</th>' +
            '<th class="dc-as-num" title="支持回填买入手续费">手续费</th>' +
            '<th class="dc-as-num">实付含费</th>' +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
          "<tfoot><tr>" +
            '<td colspan="3" data-tot="count">合计（已选 ' + data.includedCount + "/" + data.rows.length + " 只 · 按 100 股/手取整）</td>" +
            '<td class="dc-as-num">100.0%</td>' +
            '<td class="dc-as-num" data-tot="alloc">' + fmtMoney(data.totalTargetAmt) + "</td>" +
            '<td class="dc-as-num dc-as-muted">—</td>' +
            '<td class="dc-as-num dc-as-muted">—</td>' +
            '<td class="dc-as-num" data-tot="fee">' + fmtFee(data.totalBuyFee) + "</td>" +
            '<td class="dc-as-num" data-tot="outlay">' + fmtMoney(data.totalOutlay) + "</td>" +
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
        '<table class="dc-as-table dc-as-table--fixed">' +
          "<colgroup>" +
            '<col style="width:94px;">' +
            '<col style="width:116px;">' +
            '<col style="width:94px;">' +
            '<col style="width:96px;">' +
            '<col style="width:82px;">' +
            '<col style="width:76px;">' +
            '<col style="width:92px;">' +
            '<col style="width:92px;">' +
            "<col>" +
          "</colgroup>" +
          "<thead><tr>" +
            "<th>" + (isAbs ? "分组" : "赛道") + "</th>" +
            "<th>" + (isAbs ? "对象" : "领域") + "</th>" +
            "<th>代码</th>" +
            "<th>阶段</th>" +
            '<th class="dc-as-num">区间变动</th>' +
            '<th class="dc-as-num">综合评分</th>' +
            '<th class="dc-as-num">' + (isAbs ? "波动参考" : "60日波动率") + "</th>" +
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
            '<button type="button" class="dc-as-btn dc-as-btn--accent" data-role="redistribute" ' +
              (data.excludedCount > 0 && data.includedCount > 0 && !data.committed ? "" : "hidden") +
              ' title="将本期计划投入按剩余已勾选标的权重比例重新分配">按余下权重重分</button>' +
            '<button type="button" class="dc-as-btn" data-role="reset-plan" ' +
              (data.hasManualEdits && !data.committed ? "" : "hidden") +
              ' title="恢复全部勾选、建议金额、参考价与估算手续费">还原建议方案</button>';
        } else {
          rightControls +=
            '<div class="dc-as-seg" role="group" aria-label="信号筛选">' +
              '<button type="button" class="dc-as-seg-btn" data-sig-f="all" aria-pressed="' + (signalFilter === "all") + '">全部 ' + data.allSignals.length + "</button>" +
              '<button type="button" class="dc-as-seg-btn" data-sig-f="selected" aria-pressed="' + (signalFilter === "selected") + '">入选 ' + data.includedCount + "</button>" +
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
        : '<span class="dc-as-summary" data-role="foot-summary">' + buildFootSummaryHtml() + "</span>";

      const stageBadgeHtml = isEmpty
        ? ""
        : data.committed
          ? '<span class="dc-as-stage dc-as-stage--filled">✓ 已成交锁定 · ' + escapeHtml(data.commitTime || "刚刚") + "</span>"
          : data.stage === "staged"
            ? '<span class="dc-as-stage dc-as-stage--staged" title="已保存为待确认预填单；同晚可修改覆盖重算，次日开盘成交后回填实盘价再锁定">待确认预填 · ' + escapeHtml(data.stagedAt || "刚刚") + "（可覆盖）</span>"
            : "";

      const commitActionHtml = data.committed
        ? '<span class="dc-as-done-tag">✓ 本月已成交锁定（' + (data.commitTime || "刚刚") + "）</span>" +
          '<button type="button" class="dc-as-btn" data-role="uncommit">撤销并重开</button>'
        : (data.rows.length
            ? '<button type="button" class="dc-as-btn dc-as-btn--stage" data-role="stage-plan" ' + (isEmpty ? "disabled" : "") + ' title="月末收盘后先暂存为待确认预填单（同晚可反复重算覆盖），次日开盘成交后再填真实价锁定">' +
                (data.stage === "staged" ? "覆盖重算" : "暂存待确认") +
              "</button>"
            : "") +
          '<button type="button" class="dc-as-commit-btn" data-role="commit" ' + (isEmpty ? "disabled" : "") + ">" +
            (data.rows.length
              ? (data.includedCount > 0 ? (isAbs ? "确认成交并锁定" : "确认已成交并锁定") : "确认本期暂不买入")
              : "确认本期空仓归档") +
          "</button>";

      container.innerHTML =
        '<div class="dc-as' + (fixedHeight ? " dc-as--fixed" : "") + (expanded ? " is-expanded" : "") + '" data-stale="' + (isStale ? "true" : "false") + '" data-stage="' + escapeHtml(data.stage || "draft") + '">' +
          '<div class="dc-as-bar">' +
            '<div class="dc-as-tabs" role="tablist">' +
              '<button type="button" class="dc-as-tab" role="tab" data-tab="plan" aria-selected="' + (activeTab === "plan") + '">' +
                "<span>" + (isAbs ? "本期配额执行单" : "本期配置执行单") + "</span>" +
                '<span class="dc-as-cnt">(' + (isEmpty ? 0 : (data.excludedCount > 0 ? (data.includedCount + "/" + data.signalCount) : data.signalCount)) + ")</span>" +
              "</button>" +
              '<button type="button" class="dc-as-tab" role="tab" data-tab="signals" aria-selected="' + (activeTab === "signals") + '">' +
                "<span>" + (isAbs ? "全对象池筛选总览" : "全池筛选总览") + "</span>" +
                '<span class="dc-as-cnt">(' + (isEmpty ? 0 : data.allSignals.length) + ")</span>" +
              "</button>" +
              stageBadgeHtml +
            "</div>" +
            '<div class="dc-as-bar-right">' + rightControls + "</div>" +
          "</div>" +

          '<div class="dc-as-body">' + bodyHtml + "</div>" +

          '<div class="dc-as-foot">' +
            '<div class="dc-as-foot-left">' +
              footSummaryHtml +
              '<input type="text" class="dc-as-note" data-role="note-input" placeholder="执行备注（选填，如部分买入原因或滑点说明）…" value="' + escapeHtml(data.note) + '" ' + (isEmpty || data.committed ? "disabled" : "") + " />" +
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

      container.querySelectorAll("[data-chk-id]").forEach((chk) => {
        chk.addEventListener("change", () => {
          if (opts.onToggleRow) opts.onToggleRow(chk.getAttribute("data-chk-id"));
        });
      });

      container.querySelectorAll("[data-amt-id]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const val = Number(inp.value);
          if (val >= 0 && Number.isFinite(val) && opts.onChangeAllocAmt) {
            opts.onChangeAllocAmt(inp.getAttribute("data-amt-id"), val);
          }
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

      container.querySelectorAll("[data-fee-id]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const val = Number(inp.value);
          if (val >= 0 && Number.isFinite(val) && opts.onChangeBuyFee) {
            opts.onChangeBuyFee(inp.getAttribute("data-fee-id"), val);
          }
        });
      });

      container.querySelectorAll("[data-dev-id]").forEach((sel) => {
        sel.addEventListener("change", () => {
          if (opts.onChangeDeviationTag) opts.onChangeDeviationTag(sel.getAttribute("data-dev-id"), sel.value);
        });
      });

      const stageBtn = container.querySelector('[data-role="stage-plan"]');
      if (stageBtn) stageBtn.addEventListener("click", () => { if (opts.onStagePlan) opts.onStagePlan(); });

      const redBtn = container.querySelector('[data-role="redistribute"]');
      if (redBtn) redBtn.addEventListener("click", () => { if (opts.onRedistribute) opts.onRedistribute(); });

      const resetBtn = container.querySelector('[data-role="reset-plan"]');
      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          if (opts.onResetPlan) opts.onResetPlan();
          else if (opts.onResetPrices) opts.onResetPrices();
        });
      }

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

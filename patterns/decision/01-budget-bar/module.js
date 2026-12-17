/* 01 节奏与资金预算核算带（Budget Bar）· 单一事实源组件
 * 暴露：window.PPBModules.decisionBudgetBar.mount(container, options)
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
    let backContext = opts.backContext || null;
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal"; // normal | stale | empty

    function fmtMoney(v) {
      return ENG ? ENG.fmtMoney(v) : String(v);
    }

    function fmtPct(v, d) {
      return ENG ? ENG.fmtPct(v, d) : String(v);
    }

    /* 原地同步计算值（当用户输入本期新增资金时，不重建 input 元素，避免丢焦点） */
    function syncComputedValues() {
      if (!data) return;
      const isEmpty = mode === "empty";
      const setVal = (role, txt, cls) => {
        const el = container.querySelector('[data-val="' + role + '"]');
        if (!el) return;
        el.textContent = txt;
        if (cls !== undefined) el.className = cls;
      };
      setVal("prevReturn", isEmpty ? "—" : fmtMoney(data.prevReturn));
      setVal("idleCash", isEmpty ? "—" : fmtMoney(data.idleCash));
      setVal("budget", isEmpty ? "—" : ("¥" + fmtMoney(data.budget)));
      setVal("actual", isEmpty ? "—" : ("¥" + fmtMoney(data.actualInvest)));
      setVal("sigN", isEmpty ? "—" : String(data.signalCount));
      setVal(
        "refMetric",
        isEmpty ? "—" : (data.refMetric === null ? "待校准" : fmtPct(data.refMetric, 1)),
        "dc-bd-v " + (data.refMetric === null ? "dc-bd-v--muted" : "")
      );
      setVal("curMetric", isEmpty || data.curMetric === null ? "—" : fmtPct(data.curMetric, 1));
      setVal(
        "posCoef",
        isEmpty ? "—" : data.posCoef.toFixed(2),
        "dc-bd-v " + (!isEmpty && data.posCoef < 0.99 ? "dc-bd-v--warn" : "")
      );
      setVal(
        "adjCoef",
        isEmpty ? "—" : data.adjCoef.toFixed(2),
        "dc-bd-v " + (!isEmpty && data.adjCoef < 0.99 ? "dc-bd-v--warn" : "")
      );

      const prepAmt = container.querySelector('[data-role="prep-amt"]');
      if (prepAmt) prepAmt.textContent = "¥" + fmtMoney(data.actualInvest);
    }

    function render() {
      if (!data) {
        container.innerHTML = "";
        return;
      }
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";

      const backHtml = backContext
        ? '<button type="button" class="dc-bd-back" data-role="back-btn">' +
            escapeHtml(isAbs ? (backContext.labelAbstract || "← 返回来源页") : (backContext.labelExample || "← 返回工作台")) +
          '</button><span class="dc-bd-sep"></span>'
        : "";

      const showPrep = !isEmpty && data.phase === "prep_remind";
      const prepHtml = showPrep
        ? '<span class="dc-bd-t2" data-done="' + (data.fundsReady ? "true" : "false") + '">' +
            (data.fundsReady
              ? '<span>✓ 已确认备资到位，预计可用 <strong data-role="prep-amt">¥' + fmtMoney(data.actualInvest) + "</strong></span>"
              : '<span>备资提醒：请提前确认本期可用资金约 <strong data-role="prep-amt">¥' + fmtMoney(data.actualInvest) + "</strong>（保证执行日到位）</span>") +
            '<button type="button" class="dc-bd-t2-btn" data-role="toggle-ready">' + (data.fundsReady ? "撤销" : "确认到位") + "</button>" +
          "</span>"
        : "";

      const formulaTip =
        "演示算式：本期预算 = 本期新增(" + fmtMoney(data.cashflow) + ") + 结转释放(" + fmtMoney(data.poolRelease) + ") = " + fmtMoney(data.budget) +
        "；计划投入 = 预算 × 仓位系数(" + data.posCoef.toFixed(2) + ")（实际规则由后端策略服务下发）。";

      container.innerHTML =
        '<div class="dc-bd" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="dc-bd-top">' +
            '<div class="dc-bd-left">' +
              backHtml +
              '<span class="dc-bd-title">' + (isAbs ? "周期配额决策" : "本期配置决策") + "</span>" +
              '<span class="dc-bd-sep"></span>' +
              '<span class="dc-bd-meta">决策日 <strong>' + (isEmpty ? "—" : data.decisionDate) + "</strong></span>" +
              '<span class="dc-bd-meta">· 执行日 <strong>' + (isEmpty ? "—" : data.execDate) + "</strong></span>" +
              prepHtml +
            "</div>" +
            '<div class="dc-bd-right">' +
              '<button type="button" class="dc-bd-rule-btn" data-role="jump-settings" title="策略级风控与配置参数统一在系统设置中维护">' +
                (isAbs ? "风控规则只读 · 改配置 ↗" : "风控阈值 · 冷静期 · 改参数 ↗") +
              "</button>" +
            "</div>" +
          "</div>" +

          '<div class="dc-bd-grid">' +
            /* 第一行：资金与预算核心（暖底标识唯一手填项） */
            '<div class="dc-bd-cell dc-bd-cell--input" title="手填项：本期新增投入资金，修改后全表实时重算">' +
              '<span class="dc-bd-k">' + (isAbs ? "本期新增资金" : "本期新增资金") + "</span>" +
              '<input type="number" step="1000" min="0" class="dc-bd-input" data-role="cashflow-input" value="' + (isEmpty ? 0 : data.cashflow) + '" ' + (isEmpty || data.committed ? "disabled" : "") + " />" +
            "</div>" +
            '<div class="dc-bd-cell">' +
              '<span class="dc-bd-k">' + (isAbs ? "上期退出回流" : "上期退出回流") + "</span>" +
              '<span class="dc-bd-v" data-val="prevReturn">' + (isEmpty ? "—" : fmtMoney(data.prevReturn)) + "</span>" +
            "</div>" +
            '<div class="dc-bd-cell">' +
              '<span class="dc-bd-k">' + (isAbs ? "闲置现金池" : "待配现金池") + "</span>" +
              '<span class="dc-bd-v" data-val="idleCash">' + (isEmpty ? "—" : fmtMoney(data.idleCash)) + "</span>" +
            "</div>" +
            '<div class="dc-bd-cell dc-bd-cell--key" title="' + escapeHtml(formulaTip) + '">' +
              '<span class="dc-bd-k">本期预算 ⓘ</span>' +
              '<span class="dc-bd-v dc-bd-v--strong" data-val="budget">' + (isEmpty ? "—" : ("¥" + fmtMoney(data.budget))) + "</span>" +
            "</div>" +
            '<div class="dc-bd-cell dc-bd-cell--key" title="' + escapeHtml(formulaTip) + '">' +
              '<span class="dc-bd-k">' + (isAbs ? "调节后实投" : "计划投入") + "</span>" +
              '<span class="dc-bd-v dc-bd-v--strong" data-val="actual">' + (isEmpty ? "—" : ("¥" + fmtMoney(data.actualInvest))) + "</span>" +
            "</div>" +

            /* 第二行：后端下发的信号广度与风险调节指标（前端只读展示） */
            '<div class="dc-bd-cell">' +
              '<span class="dc-bd-k">' + (isAbs ? "入选分组数 N" : "入选赛道数 N") + "</span>" +
              '<span class="dc-bd-v" data-val="sigN">' + (isEmpty ? "—" : data.signalCount) + "</span>" +
            "</div>" +
            '<div class="dc-bd-cell">' +
              '<span class="dc-bd-k">基准参考</span>' +
              '<span class="dc-bd-v ' + (data.refMetric === null ? "dc-bd-v--muted" : "") + '" data-val="refMetric">' + (isEmpty ? "—" : (data.refMetric === null ? "待校准" : fmtPct(data.refMetric, 1))) + "</span>" +
            "</div>" +
            '<div class="dc-bd-cell">' +
              '<span class="dc-bd-k">当前波动参考</span>' +
              '<span class="dc-bd-v" data-val="curMetric">' + (isEmpty || data.curMetric === null ? "—" : fmtPct(data.curMetric, 1)) + "</span>" +
            "</div>" +
            '<div class="dc-bd-cell">' +
              '<span class="dc-bd-k">仓位系数</span>' +
              '<span class="dc-bd-v ' + (!isEmpty && data.posCoef < 0.99 ? "dc-bd-v--warn" : "") + '" data-val="posCoef">' + (isEmpty ? "—" : data.posCoef.toFixed(2)) + "</span>" +
            "</div>" +
            '<div class="dc-bd-cell">' +
              '<span class="dc-bd-k">动态调节系数</span>' +
              '<span class="dc-bd-v ' + (!isEmpty && data.adjCoef < 0.99 ? "dc-bd-v--warn" : "") + '" data-val="adjCoef">' + (isEmpty ? "—" : data.adjCoef.toFixed(2)) + "</span>" +
            "</div>" +
          "</div>" +
        "</div>";

      const backBtn = container.querySelector('[data-role="back-btn"]');
      if (backBtn) backBtn.addEventListener("click", () => { if (opts.onBack) opts.onBack(); });

      const ruleBtn = container.querySelector('[data-role="jump-settings"]');
      if (ruleBtn) ruleBtn.addEventListener("click", () => { if (opts.onJumpSettings) opts.onJumpSettings(); });

      const readyBtn = container.querySelector('[data-role="toggle-ready"]');
      if (readyBtn) readyBtn.addEventListener("click", () => {
        if (opts.onToggleFundsReady) opts.onToggleFundsReady();
        else if (opts.onToggleParked) opts.onToggleParked();
      });

      const cfInput = container.querySelector('[data-role="cashflow-input"]');
      if (cfInput) {
        cfInput.addEventListener("input", () => {
          const val = Number(cfInput.value);
          if (Number.isFinite(val) && val >= 0 && opts.onChangeCashflow) {
            opts.onChangeCashflow(val);
          }
        });
      }
    }

    render();

    return {
      setData(nextData, inPlace) {
        data = nextData;
        if (inPlace && container.querySelector('[data-role="cashflow-input"]')) {
          syncComputedValues();
        } else {
          render();
        }
      },
      setBackContext(ctx) {
        backContext = ctx || null;
        render();
      },
      setViewMode(m) {
        viewMode = m || "example";
        render();
      },
      setMode(m) {
        mode = m || "normal";
        render();
      },
      destroy() {
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.decisionBudgetBar = { mount };
})();

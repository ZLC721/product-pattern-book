/* 05 交易台账视图（Ledger View · 三账本资金总账与不可变红冲流水）· 单一事实源组件
 * 暴露：window.PPBModules.portfolioLedgerView.mount(container, options)
 * 特性：
 * - 统一 A 股红涨绿跌；去掉与侧栏重复的「查看当前持仓」按钮；单策略内自动隐藏冗余策略列；
 * - 「资金流向 / 划转」页签内置三账本（A/B/C）实时资金流向拓扑条、可配置资金规则参数浮层、
 *   外部结余自动切分（含 B 30% 上限护栏）、高水位线盈利分流与双单向阀硬约束。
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
    let bookFilter = null; // null | "external" | "rotation" | "breakout" | "dividend"
    let query = "";
    let entryOpen = false;
    let fundingEntryMode = "ext_split"; // ext_split | hwm | manual
    let extDraftAmt = 20000;
    let hwmDraftKind = "b_quarter";
    let entryError = "";
    let policyOpen = false;
    let flowCollapsed = false;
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
        if (policyOpen) { policyOpen = false; render(true); }
        else if (entryOpen) { entryOpen = false; entryError = ""; render(true); }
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
        suffix = "资金流向与划转";
        headers = ["流水号", "批次号", "日期", "规则类型", "转出账户", "转入账户", "金额", "备注"];
        rows = store.getTransfers(scope, { typeFilter, bookFilter, query }).map((x) => [
          x.id, x.batchId || "", x.date, x.ruleTag || x.type, x.fromAccount, x.toAccount, x.amount, x.note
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

    function renderReverseCell(id, reversed, reversalOf, batchId) {
      if (reversalOf) return '<span class="pf-lg-pill pf-lg-pill--contra">红冲</span>';
      if (reversed) return '<span class="pf-lg-muted">已冲正</span>';
      if (confirmReverseId === id) {
        return (
          '<button type="button" class="pf-lg-btn pf-lg-btn--danger" data-do-rev="' + escapeHtml(id) + '">' +
            (batchId ? "确认整批冲正" : "确认冲正") +
          "</button> " +
          '<button type="button" class="pf-lg-rev-btn" data-cancel-rev="1">取消</button>'
        );
      }
      return '<button type="button" class="pf-lg-rev-btn" data-ask-rev="' + escapeHtml(id) + '" title="' +
        (batchId ? "不可变台账：同批次切分记录将联动整批红冲，确保三账本平衡" : "不可变台账原则：不直接删除，通过生成反向红冲记录纠错") +
      '">冲正</button>';
    }

    /* 三账本资金流向拓扑条（仅在「资金流向 / 划转」页签顶部呈现，可一键折叠） */
    function renderFundingTopology(ov) {
      if (!ov || activeTab !== "transfers" || mode === "empty") return "";
      const p = ov.policy;
      const bA = ov.books.rotation;
      const bB = ov.books.breakout;
      const bC = ov.books.dividend;
      const extRatioTxt = Math.round(p.externalA * 100) + "/" + Math.round(p.externalB * 100) + "/" + Math.round(p.externalC * 100);
      const bPctStr = (ov.bOffensePct * 100).toFixed(1) + "%";
      const bCapStr = Math.round(p.bCapOfOffense * 100) + "%";
      const bBarW = Math.min(100, (ov.bOffensePct / Math.max(0.01, p.bCapOfOffense)) * 100);
      const valvesTxt = (p.lockCNoOutflow && p.lockNoBailoutB)
        ? "🔒 双单向阀已锁"
        : (p.lockCNoOutflow ? "🔒 C只进不出" : p.lockNoBailoutB ? "🔒 禁补亏B" : "⚠ 单向阀未锁");

      const filterLabelMap = { external: "场外活水", rotation: "账本 A", breakout: "账本 B", dividend: "账本 C" };

      if (flowCollapsed) {
        return (
          '<div class="pf-lg-flow pf-lg-flow--collapsed">' +
            '<div class="pf-lg-flow-foot">' +
              '<div class="pf-lg-flow-rules">' +
                "<span>三账本总权益 <strong>¥" + fmtMoney(ov.grandTotal) + "</strong></span>" +
                "<span>· A ¥" + fmtMoney(bA.totalAssets) + " / B ¥" + fmtMoney(bB.totalAssets) + " (进攻 " + bPctStr + ") / C ¥" + fmtMoney(bC.totalAssets) + "</span>" +
                "<span>· 切分 " + extRatioTxt + "</span>" +
              "</div>" +
              '<div class="pf-lg-flow-actions">' +
                '<button type="button" class="pf-lg-mini-btn" data-role="toggle-policy">⚙ 调参数</button>' +
                '<button type="button" class="pf-lg-mini-btn" data-role="toggle-flow">展开流向 ▾</button>' +
              "</div>" +
            "</div>" +
          "</div>"
        );
      }

      return (
        '<div class="pf-lg-flow">' +
          '<div class="pf-lg-flow-grid">' +
            /* 1. 场外活水节点 */
            '<button type="button" class="pf-lg-node pf-lg-node--ext' + (bookFilter === "external" ? " is-active" : "") + '" data-book-filter="external" title="点击筛选外部注入与提现流水">' +
              '<div class="pf-lg-node-hd"><span>场外活水</span><span class="pf-lg-node-tag">' + (ov.bCapTriggered ? "护栏改道" : extRatioTxt) + "</span></div>" +
              '<div class="pf-lg-node-val">¥' + fmtMoney(ov.totalExternalNet) + "</div>" +
              '<div class="pf-lg-node-sub">' + (ov.bCapTriggered
                ? ('<span class="pf-lg-warn-txt">B已达' + bCapStr + "上限 → " + Math.round((p.externalA + p.externalB) * 100) + "A/" + Math.round(p.externalC * 100) + "C</span>")
                : ("按 A " + Math.round(p.externalA * 100) + "% · B " + Math.round(p.externalB * 100) + "% · C " + Math.round(p.externalC * 100) + "%")) + "</div>" +
            "</button>" +

            '<div class="pf-lg-arrow" aria-hidden="true">' +
              '<svg viewBox="0 0 32 48" width="28" height="44"><path d="M2,24 L26,24 M20,18 L26,24 L20,30" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
              '<span>自动切分</span>' +
            "</div>" +

            /* 2. 进攻阵营（账本 A + 账本 B 独立双卡） */
            '<div class="pf-lg-offense">' +
              '<button type="button" class="pf-lg-node pf-lg-node--a' + (bookFilter === "rotation" ? " is-active" : "") + '" data-book-filter="rotation" title="点击筛选账本 A 相关资金流水">' +
                '<div class="pf-lg-node-line">' +
                  '<span class="pf-lg-node-name">账本 A · 轮动</span>' +
                  '<span class="pf-lg-node-num">权益 <strong>¥' + fmtMoney(bA.totalAssets) + "</strong></span>" +
                "</div>" +
                '<div class="pf-lg-node-meta">' +
                  "<span>现金池 ¥" + fmtMoney(bA.idlePool) + "（活¥" + fmtMoney(bA.liquidCash) + "）</span>" +
                  (bA.aboveHwm > 0
                    ? '<span class="pf-lg-hwm-chip">超HWM +¥' + fmtMoney(bA.aboveHwm) + "</span>"
                    : "<span>年末" + Math.round(p.aYearToC * 100) + "%→C</span>") +
                "</div>" +
              "</button>" +

              '<button type="button" class="pf-lg-node pf-lg-node--b' + (bookFilter === "breakout" ? " is-active" : "") + '" data-book-filter="breakout" title="点击筛选账本 B 相关资金流水">' +
                '<div class="pf-lg-node-line">' +
                  '<span class="pf-lg-node-name">账本 B · 奇兵</span>' +
                  '<span class="pf-lg-node-num">权益 <strong>¥' + fmtMoney(bB.totalAssets) + "</strong></span>" +
                "</div>" +
                '<div class="pf-lg-node-meta">' +
                  '<span class="pf-lg-cap-wrap">' +
                    '<span class="pf-lg-cap-track"><span class="pf-lg-cap-fill' + (ov.bCapTriggered ? " is-full" : "") + '" style="width:' + bBarW.toFixed(0) + '%;"></span></span>' +
                    '<span class="' + (ov.bCapTriggered ? "pf-lg-warn-txt" : "") + '">进攻 ' + bPctStr + "/" + bCapStr + "</span>" +
                  "</span>" +
                  (bB.aboveHwm > 0
                    ? '<span class="pf-lg-hwm-chip">超HWM +¥' + fmtMoney(bB.aboveHwm) + "</span>"
                    : "<span>季末" + Math.round(p.bQuarterToC * 100) + "C/" + Math.round(p.bQuarterToA * 100) + "A</span>") +
                "</div>" +
              "</button>" +
            "</div>" +

            '<div class="pf-lg-arrow" aria-hidden="true">' +
              '<svg viewBox="0 0 32 48" width="28" height="44"><path d="M2,14 C14,14 14,24 26,24 M2,34 C14,34 14,24 26,24 M20,18 L26,24 L20,30" fill="none" stroke="#3b82f6" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
              '<span>高水位分流</span>' +
            "</div>" +

            /* 3. 终局沉淀池：账本 C */
            '<button type="button" class="pf-lg-node pf-lg-node--c' + (bookFilter === "dividend" ? " is-active" : "") + '" data-book-filter="dividend" title="点击筛选账本 C 沉淀流水">' +
              '<div class="pf-lg-node-hd"><span>账本 C · 红利沉淀池</span><span class="pf-lg-lock-tag">' + (p.lockCNoOutflow ? "🔒 只进不出" : "未锁") + "</span></div>" +
              '<div class="pf-lg-node-val">¥' + fmtMoney(bC.totalAssets) + "</div>" +
              '<div class="pf-lg-node-sub">直供 ¥' + fmtMoney(ov.cFromExternal) + " · 盈利分流 ¥" + fmtMoney(ov.cFromShunt) + "</div>" +
            "</button>" +
          "</div>" +

          '<div class="pf-lg-flow-foot">' +
            '<div class="pf-lg-flow-rules">' +
              "<span>规则：外部 <strong>" + extRatioTxt + "</strong></span>" +
              "<span>· B上限 <strong>" + bCapStr + "</strong></span>" +
              "<span>· B季末 <strong>" + Math.round(p.bQuarterToC * 100) + "C/" + Math.round(p.bQuarterToA * 100) + "A</strong></span>" +
              "<span>· A年末 <strong>" + Math.round(p.aYearToC * 100) + "C</strong></span>" +
              "<span>· " + valvesTxt + "</span>" +
            "</div>" +
            '<div class="pf-lg-flow-actions">' +
              (bookFilter
                ? '<button type="button" class="pf-lg-filter-chip" data-role="clear-book-filter">筛选：' + escapeHtml(filterLabelMap[bookFilter] || bookFilter) + " ×</button>"
                : '<span class="pf-lg-flow-hint">点节点筛流水</span>') +
              '<button type="button" class="pf-lg-mini-btn' + (policyOpen ? " is-open" : "") + '" data-role="toggle-policy">⚙ 调参数</button>' +
              '<button type="button" class="pf-lg-mini-btn" data-role="toggle-flow">收起 ▴</button>' +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }

    /* 可配置资金参数浮层（预留与 06 系统设置同源，支持实时修改验证） */
    function renderPolicyPanel(ov) {
      if (!policyOpen || !ov || activeTab !== "transfers") return "";
      const p = ov.policy;
      return (
        '<div class="pf-lg-policy-bar">' +
          '<div class="pf-lg-policy-row">' +
            "<strong>资金规则参数（可配置 · 预留对接 06 系统设置）</strong>" +
            '<div class="pf-lg-policy-fields">' +
              '<label>外部A% <input type="number" step="5" min="0" max="100" data-pf="externalA" value="' + Math.round(p.externalA * 100) + '" /></label>' +
              '<label>外部B% <input type="number" step="5" min="0" max="100" data-pf="externalB" value="' + Math.round(p.externalB * 100) + '" /></label>' +
              '<label>C直供% <input type="number" step="5" min="0" max="100" data-pf="externalC" value="' + Math.round(p.externalC * 100) + '" /></label>' +
              '<label>B上限% <input type="number" step="5" min="10" max="60" data-pf="bCapOfOffense" value="' + Math.round(p.bCapOfOffense * 100) + '" /></label>' +
              '<label>B季→C% <input type="number" step="5" min="0" max="100" data-pf="bQuarterToC" value="' + Math.round(p.bQuarterToC * 100) + '" /></label>' +
              '<label>B季→A% <input type="number" step="5" min="0" max="100" data-pf="bQuarterToA" value="' + Math.round(p.bQuarterToA * 100) + '" /></label>' +
              '<label>A年→C% <input type="number" step="5" min="0" max="100" data-pf="aYearToC" value="' + Math.round(p.aYearToC * 100) + '" /></label>' +
            "</div>" +
          "</div>" +
          '<div class="pf-lg-policy-row">' +
            '<div class="pf-lg-policy-checks">' +
              '<label><input type="checkbox" data-pf="lockCNoOutflow" ' + (p.lockCNoOutflow ? "checked" : "") + " /> 🔒 单向阀一（C 仓只进不出）</label>" +
              '<label><input type="checkbox" data-pf="lockNoBailoutB" ' + (p.lockNoBailoutB ? "checked" : "") + " /> 🔒 单向阀二（禁止 A/C 给 B 补亏）</label>" +
            "</div>" +
            '<div style="display:flex;gap:6px;">' +
              '<button type="button" class="pf-lg-btn pf-lg-btn--primary" data-role="save-policy">应用参数</button>' +
              '<button type="button" class="pf-lg-btn" data-role="reset-policy">恢复框架默认</button>' +
              '<button type="button" class="pf-lg-btn" data-role="close-policy">取消</button>' +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }

    function renderEntryForm(ov) {
      if (!entryOpen || mode === "empty") return "";
      const stratOpts =
        '<option value="rotation" selected>策略 A · 轮动</option>' +
        '<option value="breakout" disabled>策略 B（待设计）</option>' +
        '<option value="dividend" disabled>策略 C（待设计）</option>';

      if (activeTab === "trades") {
        return (
          '<div class="pf-lg-entry-bar">' +
            "<strong>手工补录成交</strong>" +
            '<select data-f="strategyId">' + stratOpts + "</select>" +
            '<select data-f="type"><option value="buy">买入</option><option value="sell">卖出</option></select>' +
            '<input type="text" data-f="name" value="银行" style="width:78px;" placeholder="标的名称" />' +
            '<input type="text" data-f="code" value="516310.SH" style="width:82px;" placeholder="代码" />' +
            '<input type="number" step="0.001" data-f="price" value="1.494" style="width:68px;text-align:right;" title="成交价" />' +
            '<input type="number" step="100" data-f="shares" value="1000" style="width:70px;text-align:right;" title="股数" />' +
            '<input type="number" step="0.1" data-f="fee" value="0.20" style="width:58px;text-align:right;" title="手续费" />' +
            '<input type="text" data-f="note" placeholder="备注（选填）" style="width:120px;" />' +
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
            '<input type="text" data-f="name" value="央企红利" style="width:82px;" placeholder="标的名称" />' +
            '<input type="text" data-f="code" value="561580.SH" style="width:82px;" placeholder="代码" />' +
            '<input type="number" step="100" data-f="shares" value="6000" style="width:70px;text-align:right;" title="分红持股数" />' +
            '<input type="number" step="0.001" data-f="dps" value="0.050" style="width:64px;text-align:right;" title="每股派息" />' +
            '<input type="number" step="10" data-f="netAmt" value="300" style="width:72px;text-align:right;" title="实到金额(¥)" />' +
            '<input type="number" step="1" data-f="tax" value="0" style="width:54px;text-align:right;" title="红利税(¥)" />' +
            '<button type="button" class="pf-lg-btn pf-lg-btn--primary" data-role="save-entry">确认入账</button>' +
            '<button type="button" class="pf-lg-btn" data-role="close-entry">取消</button>' +
          "</div>"
        );
      }

      /* 资金流向 / 划转：3 种规则化入账动作 */
      const p = ov ? ov.policy : store.getFundingPolicy();
      const modeTabs =
        '<div class="pf-lg-seg" role="group" aria-label="资金流转模式">' +
          '<button type="button" class="pf-lg-seg-btn" data-fmode="ext_split" aria-pressed="' + (fundingEntryMode === "ext_split") + '">外部结余自动切分</button>' +
          '<button type="button" class="pf-lg-seg-btn" data-fmode="hwm" aria-pressed="' + (fundingEntryMode === "hwm") + '">高水位盈利分流</button>' +
          '<button type="button" class="pf-lg-seg-btn" data-fmode="manual" aria-pressed="' + (fundingEntryMode === "manual") + '">提现 / 常规划转</button>' +
        "</div>";

      let body = "";
      if (fundingEntryMode === "ext_split") {
        const prev = store.previewExternalDeposit(extDraftAmt);
        const splitPreview = prev.capTriggered
          ? '<span class="pf-lg-prev-pill pf-lg-prev-pill--warn">⚠ B 已达 ' + Math.round(prev.bCap * 100) + "% 上限，自动改道 → A ¥" + fmtMoney(prev.toA) + " (" + Math.round(prev.pctA * 100) + "%) · C ¥" + fmtMoney(prev.toC) + " (" + Math.round(prev.pctC * 100) + "%)</span>"
          : '<span class="pf-lg-prev-pill">实时切分：→ A <strong>¥' + fmtMoney(prev.toA) + "</strong> (" + Math.round(prev.pctA * 100) + "%) · → B <strong>¥" + fmtMoney(prev.toB) + "</strong> (" + Math.round(prev.pctB * 100) + "%) · → C <strong>¥" + fmtMoney(prev.toC) + "</strong> (" + Math.round(prev.pctC * 100) + "%)</span>";
        body =
          '<label>转入总额 ¥ <input type="number" step="1000" min="100" data-f="extAmt" value="' + extDraftAmt + '" style="width:92px;text-align:right;" /></label>' +
          '<input type="text" data-f="note" placeholder="备注（如 12 月薪资结余）" style="width:140px;" />' +
          '<span data-role="ext-preview">' + splitPreview + "</span>" +
          '<button type="button" class="pf-lg-btn pf-lg-btn--primary" data-role="save-entry">确认切分入账</button>';
      } else if (fundingEntryMode === "hwm") {
        const prev = store.previewHwmShunt(hwmDraftKind);
        const legTxt = prev.legs.map((l) => l.label + " ¥" + fmtMoney(l.amt)).join(" · ");
        const prevHtml = prev.canRun
          ? '<span class="pf-lg-prev-pill">超前高 ¥' + fmtMoney(prev.excess) + " → " + legTxt + " · " + prev.keepLabel + "</span>"
          : '<span class="pf-lg-prev-pill pf-lg-prev-pill--warn">🔒 ' + escapeHtml(prev.blockReason) + "</span>";
        body =
          '<select data-f="hwmKind">' +
            '<option value="b_quarter"' + (hwmDraftKind === "b_quarter" ? " selected" : "") + ">账本 B 季末高水位分流 (" + Math.round(p.bQuarterToC * 100) + "C/" + Math.round(p.bQuarterToA * 100) + "A)</option>" +
            '<option value="a_year"' + (hwmDraftKind === "a_year" ? " selected" : "") + ">账本 A 年末高水位分流 (" + Math.round(p.aYearToC * 100) + "C)</option>" +
            '<option value="b_shave"' + (hwmDraftKind === "b_shave" ? " selected" : "") + ">账本 B 年末超 " + Math.round(p.bCapOfOffense * 100) + "% 上限削峰</option>" +
          "</select>" +
          prevHtml +
          '<button type="button" class="pf-lg-btn pf-lg-btn--primary" data-role="save-entry" ' + (prev.canRun ? "" : "disabled") + ">执行分流入账</button>";
      } else {
        body =
          '<select data-f="type"><option value="withdraw">外部提现（出金）</option><option value="transfer">跨账本划转</option><option value="deposit">单账本定向转入</option></select>' +
          '<select data-f="strategyId" title="主/转出账本">' +
            '<option value="rotation">账本 A · 轮动</option>' +
            '<option value="breakout">账本 B · 奇兵</option>' +
            '<option value="dividend"' + (p.lockCNoOutflow ? " disabled" : "") + ">账本 C · 红利" + (p.lockCNoOutflow ? "（🔒只进不出）" : "") + "</option>" +
          "</select>" +
          '<select data-f="toStrategyId" title="划转目标账本（仅跨账本划转生效）">' +
            '<option value="dividend">→ 账本 C · 红利</option>' +
            '<option value="rotation">→ 账本 A · 轮动</option>' +
            '<option value="breakout"' + (p.lockNoBailoutB ? " disabled" : "") + ">→ 账本 B · 奇兵" + (p.lockNoBailoutB ? "（🔒禁补亏）" : "") + "</option>" +
          "</select>" +
          '<input type="number" step="500" data-f="amount" value="2000" style="width:82px;text-align:right;" title="金额(¥)" />' +
          '<input type="text" data-f="note" placeholder="说明（选填）" style="width:128px;" />' +
          '<button type="button" class="pf-lg-btn pf-lg-btn--primary" data-role="save-entry">确认入账</button>';
      }

      return (
        '<div class="pf-lg-entry-bar pf-lg-entry-bar--funding">' +
          '<div class="pf-lg-entry-line">' +
            modeTabs +
            '<button type="button" class="pf-lg-btn" data-role="close-entry" style="margin-left:auto;">取消</button>' +
          "</div>" +
          '<div class="pf-lg-entry-line">' + body + "</div>" +
          (entryError ? '<div class="pf-lg-entry-err">⚠ ' + escapeHtml(entryError) + "</div>" : "") +
        "</div>"
      );
    }

    function renderTradesTable(list) {
      if (!list.length) return '<div class="pf-lg-empty"><strong>暂无匹配成交流水</strong><span>在「05 决策工作」确认买入/卖出，或点击上方「+ 补录成交」写入首笔记录</span></div>';
      const showStratCol = scope === "all";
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
              (showStratCol ? "<td>" + escapeHtml(t.strategyLabel) + "</td>" : "") +
              "<td><strong>" + escapeHtml(t.name) + '</strong> <span class="pf-lg-muted" style="font-size:11px;">' + escapeHtml(t.lotId) + "</span></td>" +
              '<td class="pf-lg-num">' + fmtPrice(t.price) + "</td>" +
              '<td class="pf-lg-num">' + t.shares.toLocaleString("zh-CN") + "</td>" +
              '<td class="pf-lg-num">' + fmtMoney(t.grossAmt) + "</td>" +
              '<td class="pf-lg-num">' + fmtFee(t.fee) + "</td>" +
              '<td class="pf-lg-num ' + cfCls + '">' + fmtSigned(t.netCashflow) + "</td>" +
              '<td class="pf-lg-num">' + pnlHtml + "</td>" +
              '<td style="color:var(--text-secondary);max-width:170px;overflow:hidden;text-overflow:ellipsis;" title="' + escapeHtml(t.note) + '">' + escapeHtml(t.note) + "</td>" +
              '<td class="pf-lg-num">' + renderReverseCell(t.id, t.reversed, t.reversalOf, null) + "</td>" +
            "</tr>"
          );
        })
        .join("");

      return (
        '<table class="pf-lg-table">' +
          "<thead><tr>" +
            "<th>日期</th><th>类型</th>" +
            (showStratCol ? "<th>策略</th>" : "") +
            "<th>标的 / 批次</th>" +
            '<th class="pf-lg-num">成交价</th><th class="pf-lg-num">股数</th><th class="pf-lg-num">成交额</th>' +
            '<th class="pf-lg-num">手续费</th><th class="pf-lg-num">净现金流</th><th class="pf-lg-num">已实现盈亏</th>' +
            '<th>备注</th><th class="pf-lg-num">操作</th>' +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
        "</table>"
      );
    }

    function renderDividendsTable(list) {
      if (!list.length) return '<div class="pf-lg-empty"><strong>暂无股息分红记录</strong><span>点击右上角「+ 记一笔分红」或在「05 决策工作」补录分红后将自动沉淀至此</span></div>';
      const showStratCol = scope === "all";
      const rowsHtml = list
        .map((d) =>
          '<tr data-reversed="' + (d.reversed ? "true" : "false") + '" data-contra="' + (d.reversalOf ? "true" : "false") + '">' +
            "<td>" + escapeHtml(d.date) + "</td>" +
            '<td><span class="pf-lg-pill pf-lg-pill--div">分红到账</span></td>' +
            (showStratCol ? "<td>" + escapeHtml(d.strategyLabel) + "</td>" : "") +
            "<td><strong>" + escapeHtml(d.name) + '</strong> <span class="pf-lg-muted" style="font-size:11px;">' + escapeHtml(d.code) + "</span></td>" +
            '<td class="pf-lg-num">' + (d.shares ? d.shares.toLocaleString("zh-CN") : "—") + "</td>" +
            '<td class="pf-lg-num">' + (d.dps ? d.dps.toFixed(3) : "—") + "</td>" +
            '<td class="pf-lg-num">' + fmtFee(d.tax) + "</td>" +
            '<td class="pf-lg-num pf-lg-pos">¥' + fmtSigned(d.netAmt) + "</td>" +
            "<td>" + escapeHtml(d.dest) + "</td>" +
            '<td style="color:var(--text-secondary);">' + escapeHtml(d.note) + "</td>" +
            '<td class="pf-lg-num">' + renderReverseCell(d.id, d.reversed, d.reversalOf, null) + "</td>" +
          "</tr>"
        )
        .join("");

      return (
        '<table class="pf-lg-table">' +
          "<thead><tr>" +
            "<th>派息日</th><th>类型</th>" +
            (showStratCol ? "<th>策略</th>" : "") +
            "<th>标的</th>" +
            '<th class="pf-lg-num">持股数</th><th class="pf-lg-num">每股派息</th><th class="pf-lg-num">红利税</th>' +
            '<th class="pf-lg-num">实到金额</th><th>入账去向</th><th>备注</th><th class="pf-lg-num">操作</th>' +
          "</tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
        "</table>"
      );
    }

    function renderTransfersTable(list) {
      if (!list.length) return '<div class="pf-lg-empty"><strong>暂无资金流向 / 划转记录</strong><span>点击右上角「+ 记资金流转」执行外部结余切分或高水位盈利分流</span></div>';
      const rulePill = (x) => {
        if (x.ruleTag === "ext_split") return '<span class="pf-lg-pill pf-lg-pill--ext">外部切分</span>';
        if (x.ruleTag === "ext_cap_redirect") return '<span class="pf-lg-pill pf-lg-pill--sell">护栏改道</span>';
        if (x.ruleTag === "b_quarter") return '<span class="pf-lg-pill pf-lg-pill--hwm">B季末分流</span>';
        if (x.ruleTag === "a_year") return '<span class="pf-lg-pill pf-lg-pill--hwm">A年末分流</span>';
        if (x.ruleTag === "b_shave") return '<span class="pf-lg-pill pf-lg-pill--sell">B超限削峰</span>';
        if (x.type === "deposit") return '<span class="pf-lg-pill pf-lg-pill--ext">外部转入</span>';
        if (x.type === "withdraw") return '<span class="pf-lg-pill pf-lg-pill--neg">外部提现</span>';
        return '<span class="pf-lg-pill pf-lg-pill--bond">跨账本划转</span>';
      };

      const rowsHtml = list
        .map((x) => {
          const amtCls = x.type === "deposit" ? "pf-lg-pos" : x.type === "withdraw" ? "pf-lg-neg" : "";
          const batchHtml = x.batchId ? '<span class="pf-lg-batch-tag">' + escapeHtml(x.batchId) + "</span>" : "";
          return (
            '<tr data-reversed="' + (x.reversed ? "true" : "false") + '" data-contra="' + (x.reversalOf ? "true" : "false") + '">' +
              "<td>" + escapeHtml(x.date) + batchHtml + "</td>" +
              "<td>" + rulePill(x) + "</td>" +
              "<td>" + escapeHtml(x.fromAccount) + "</td>" +
              "<td>→ <strong>" + escapeHtml(x.toAccount) + "</strong></td>" +
              '<td class="pf-lg-num ' + amtCls + '">¥' + (x.type === "transfer" ? fmtMoney(Math.abs(x.amount)) : fmtSigned(x.amount)) + "</td>" +
              '<td style="color:var(--text-secondary);max-width:250px;overflow:hidden;text-overflow:ellipsis;" title="' + escapeHtml(x.note) + '">' + escapeHtml(x.note) + "</td>" +
              '<td class="pf-lg-num">' + renderReverseCell(x.id, x.reversed, x.reversalOf, x.batchId) + "</td>" +
            "</tr>"
          );
        })
        .join("");

      return (
        '<table class="pf-lg-table">' +
          "<thead><tr>" +
            "<th>日期 / 批次</th><th>规则类型</th><th>转出账户</th><th>转入账户</th>" +
            '<th class="pf-lg-num">金额</th><th>说明</th><th class="pf-lg-num">操作</th>' +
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
      /* 资金流向总账对 A/B/C 三本账全量开放；成交/分红页签仍保留 B/C 待设计态 */
      const isPlanned = Boolean(scopeMeta.planned) && activeTab !== "transfers";
      const isBlank = isEmpty || isPlanned;

      const sum = store.getSummary(scope);
      const ov = store.getFundingOverview ? store.getFundingOverview() : null;
      const trades = isBlank ? [] : store.getTrades(scope, { typeFilter, query });
      const divs = isBlank ? [] : store.getDividends(scope, { query });
      const xfers = isEmpty ? [] : store.getTransfers(scope, { typeFilter, bookFilter, query });

      const allTradesCnt = (isEmpty || scopeMeta.planned) ? 0 : store.getTrades(scope, {}).length;
      const allDivsCnt = (isEmpty || scopeMeta.planned) ? 0 : store.getDividends(scope, {}).length;
      const allXfersCnt = isEmpty ? 0 : store.getTransfers(scope, {}).length;

      const scopeTabsHtml = store.STRATEGIES
        .map((st) =>
          '<button type="button" class="pf-lg-tab" data-scope="' + st.id + '" aria-selected="' + (scope === st.id ? "true" : "false") + '">' +
            escapeHtml(isAbs ? st.labelAbs : st.labelEx) +
            (st.planned && activeTab !== "transfers" ? '<span class="pf-lg-tab-tag">待设计</span>' : "") +
          "</button>"
        )
        .join("");

      const topStatsHtml = isPlanned
        ? "<span>持仓与成交待接入（可切至「资金流向」查看现金池）</span>"
        : isEmpty
          ? "<span>等待账本同步</span>"
          : activeTab === "trades"
            ? '<span>累计手续费 <strong>¥' + fmtFee(sum.totalFees) + '</strong></span><span>已实现盈亏 <strong class="' + (sum.realizedPnl >= 0 ? "pf-lg-pos" : "pf-lg-neg") + '">¥' + fmtSigned(sum.realizedPnl) + "</strong></span>"
            : activeTab === "dividends"
              ? '<span>累计实到分红 <strong class="pf-lg-pos">¥' + fmtMoney(sum.totalDividends) + '</strong></span><span style="color:var(--text-muted);">按归属策略独立计入</span>'
              : ov
                ? '<span>三账本总权益 <strong>¥' + fmtMoney(ov.grandTotal) + '</strong></span><span>场外累计净入 <strong class="pf-lg-pos">¥' + fmtSigned(ov.totalExternalNet) + "</strong></span>"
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
      } else if (!isEmpty && activeTab === "transfers") {
        segHtml =
          '<div class="pf-lg-seg">' +
            '<button type="button" class="pf-lg-seg-btn" data-tf="all" aria-pressed="' + (typeFilter === "all") + '">全部</button>' +
            '<button type="button" class="pf-lg-seg-btn" data-tf="deposit" aria-pressed="' + (typeFilter === "deposit") + '">注入</button>' +
            '<button type="button" class="pf-lg-seg-btn" data-tf="hwm" aria-pressed="' + (typeFilter === "hwm") + '">高水位分流</button>' +
            '<button type="button" class="pf-lg-seg-btn" data-tf="withdraw" aria-pressed="' + (typeFilter === "withdraw") + '">提现</button>' +
          "</div>";
      }

      const addLabel = activeTab === "trades" ? "+ 补录成交" : activeTab === "dividends" ? "+ 记一笔分红" : "+ 记资金流转";

      const bodyHtml = isPlanned
        ? '<div class="pf-lg-empty">' +
            "<strong>" + escapeHtml(isAbs ? scopeMeta.labelAbs : scopeMeta.labelEx) + " · 提单与成交待接入</strong>" +
            "<span>" + escapeHtml(scopeMeta.assetNote || "策略规则待后续独立设计") + "；其独立现金池与跨账本资金流转已在「资金流向 / 划转」页签就绪</span>" +
            '<div style="display:flex;gap:8px;margin-top:4px;">' +
              '<button type="button" class="pf-lg-btn pf-lg-btn--primary" data-role="goto-transfers">查看本账本资金流向</button>' +
              '<button type="button" class="pf-lg-btn" data-role="goto-rot">切到策略 A 看成交</button>' +
            "</div>" +
          "</div>"
        : isEmpty
          ? '<div class="pf-lg-empty"><strong>台账尚无流水记录</strong><span>系统采用不可变红冲账本：所有买卖成交、股息到账与三账本资金流转均在此永久留痕</span></div>'
          : activeTab === "trades"
            ? renderTradesTable(trades)
            : activeTab === "dividends"
              ? renderDividendsTable(divs)
              : renderTransfersTable(xfers);

      container.innerHTML =
        '<div class="pf-lg' + (fixedHeight ? " pf-lg--fixed" : "") + '" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="pf-lg-top">' +
            '<div class="pf-lg-tabs" role="tablist">' + scopeTabsHtml + "</div>" +
            '<div class="pf-lg-top-right">' + topStatsHtml + "</div>" +
          "</div>" +

          '<div class="pf-lg-card' + (expanded ? " is-expanded" : "") + '">' +
            '<div class="pf-lg-bar">' +
              '<div class="pf-lg-tabs" role="tablist">' +
                '<button type="button" class="pf-lg-tab" data-ltab="trades" aria-selected="' + (activeTab === "trades") + '">成交台账 <span class="pf-lg-cnt">(' + allTradesCnt + ")</span></button>" +
                '<button type="button" class="pf-lg-tab" data-ltab="dividends" aria-selected="' + (activeTab === "dividends") + '">股息分红 <span class="pf-lg-cnt">(' + allDivsCnt + ")</span></button>" +
                '<button type="button" class="pf-lg-tab" data-ltab="transfers" aria-selected="' + (activeTab === "transfers") + '">资金流向 / 划转 <span class="pf-lg-cnt">(' + allXfersCnt + ")</span></button>" +
              "</div>" +
              '<div class="pf-lg-bar-right">' +
                segHtml +
                '<input type="search" class="pf-lg-search" data-role="search" placeholder="搜标的 / 批次 / 备注…" value="' + escapeHtml(query) + '" />' +
                '<button type="button" class="pf-lg-btn pf-lg-btn--primary" data-role="open-entry" ' + (isBlank ? "disabled" : "") + ">" + addLabel + "</button>" +
                '<button type="button" class="pf-lg-btn" data-role="export-csv" ' + (isBlank ? "disabled" : "") + ">CSV</button>" +
                (fixedHeight ? '<button type="button" class="pf-lg-btn" data-role="toggle-expand">' + (expanded ? "✕ 还原" : "⛶ 放大") + "</button>" : "") +
              "</div>" +
            "</div>" +
            renderFundingTopology(ov) +
            renderPolicyPanel(ov) +
            (isBlank ? "" : renderEntryForm(ov)) +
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
          bookFilter = null;
          entryOpen = false;
          entryError = "";
          confirmReverseId = null;
          render(false);
          if (opts.onScopeChange) opts.onScopeChange(scope);
        });
      });

      container.querySelectorAll("[data-ltab]").forEach((b) => {
        b.addEventListener("click", () => {
          activeTab = b.getAttribute("data-ltab");
          typeFilter = "all";
          bookFilter = null;
          entryOpen = false;
          policyOpen = false;
          entryError = "";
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

      container.querySelectorAll("[data-book-filter]").forEach((b) => {
        b.addEventListener("click", () => {
          const bf = b.getAttribute("data-book-filter");
          bookFilter = bookFilter === bf ? null : bf;
          render(false);
        });
      });

      const clearBf = container.querySelector('[data-role="clear-book-filter"]');
      if (clearBf) clearBf.addEventListener("click", () => { bookFilter = null; render(false); });

      const togFlow = container.querySelector('[data-role="toggle-flow"]');
      if (togFlow) togFlow.addEventListener("click", () => { flowCollapsed = !flowCollapsed; render(true); });

      const togPol = container.querySelector('[data-role="toggle-policy"]');
      if (togPol) togPol.addEventListener("click", () => { policyOpen = !policyOpen; if (policyOpen) entryOpen = false; render(true); });

      const closePol = container.querySelector('[data-role="close-policy"]');
      if (closePol) closePol.addEventListener("click", () => { policyOpen = false; render(true); });

      const resetPol = container.querySelector('[data-role="reset-policy"]');
      if (resetPol) {
        resetPol.addEventListener("click", () => {
          store.resetFundingPolicy();
          policyOpen = false;
          if (opts.onLedgerMutate) opts.onLedgerMutate("已恢复资金规则参数为框架默认值（60/25/15 · B上限 30% · 双单向阀）。");
        });
      }

      const savePol = container.querySelector('[data-role="save-policy"]');
      if (savePol) {
        savePol.addEventListener("click", () => {
          const pNum = (k) => {
            const el = container.querySelector('[data-pf="' + k + '"]');
            return el ? (Number(el.value) || 0) / 100 : 0;
          };
          const pChk = (k) => {
            const el = container.querySelector('[data-pf="' + k + '"]');
            return el ? el.checked : false;
          };
          store.setFundingPolicy({
            externalA: pNum("externalA"),
            externalB: pNum("externalB"),
            externalC: pNum("externalC"),
            bCapOfOffense: pNum("bCapOfOffense"),
            bQuarterToC: pNum("bQuarterToC"),
            bQuarterToA: pNum("bQuarterToA"),
            aYearToC: pNum("aYearToC"),
            lockCNoOutflow: pChk("lockCNoOutflow"),
            lockNoBailoutB: pChk("lockNoBailoutB")
          });
          policyOpen = false;
          if (opts.onLedgerMutate) opts.onLedgerMutate("已更新三账本资金流转规则参数，外部切分与高水位分流已按新口径生效。");
        });
      }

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
      if (openEntry) {
        openEntry.addEventListener("click", () => {
          entryOpen = !entryOpen;
          entryError = "";
          if (entryOpen) policyOpen = false;
          render(true);
        });
      }

      const closeEntry = container.querySelector('[data-role="close-entry"]');
      if (closeEntry) closeEntry.addEventListener("click", () => { entryOpen = false; entryError = ""; render(true); });

      container.querySelectorAll("[data-fmode]").forEach((b) => {
        b.addEventListener("click", () => {
          fundingEntryMode = b.getAttribute("data-fmode");
          entryError = "";
          render(true);
        });
      });

      const extAmtInp = container.querySelector('[data-f="extAmt"]');
      if (extAmtInp) {
        extAmtInp.addEventListener("input", () => {
          extDraftAmt = Math.max(0, Number(extAmtInp.value) || 0);
          const prev = store.previewExternalDeposit(extDraftAmt);
          const slot = container.querySelector('[data-role="ext-preview"]');
          if (slot) {
            slot.innerHTML = prev.capTriggered
              ? '<span class="pf-lg-prev-pill pf-lg-prev-pill--warn">⚠ B 已达 ' + Math.round(prev.bCap * 100) + "% 上限，自动改道 → A ¥" + fmtMoney(prev.toA) + " (" + Math.round(prev.pctA * 100) + "%) · C ¥" + fmtMoney(prev.toC) + " (" + Math.round(prev.pctC * 100) + "%)</span>"
              : '<span class="pf-lg-prev-pill">实时切分：→ A <strong>¥' + fmtMoney(prev.toA) + "</strong> (" + Math.round(prev.pctA * 100) + "%) · → B <strong>¥" + fmtMoney(prev.toB) + "</strong> (" + Math.round(prev.pctB * 100) + "%) · → C <strong>¥" + fmtMoney(prev.toC) + "</strong> (" + Math.round(prev.pctC * 100) + "%)</span>";
          }
        });
      }

      const hwmSel = container.querySelector('[data-f="hwmKind"]');
      if (hwmSel) {
        hwmSel.addEventListener("change", () => {
          hwmDraftKind = hwmSel.value;
          entryError = "";
          render(true);
        });
      }

      const saveEntry = container.querySelector('[data-role="save-entry"]');
      if (saveEntry) {
        saveEntry.addEventListener("click", () => {
          const val = (k) => {
            const el = container.querySelector('[data-f="' + k + '"]');
            return el ? el.value : "";
          };
          entryError = "";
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
          } else if (fundingEntryMode === "ext_split") {
            const res = store.recordExternalDeposit(val("extAmt"), "2026-12-01", val("note"));
            if (!res) { entryError = "转入总额需大于 0"; render(true); return; }
            if (opts.onLedgerMutate) {
              opts.onLedgerMutate(
                "已按规则切分入账 ¥" + fmtMoney(res.amount) + "（A +¥" + fmtMoney(res.toA) + " · B +¥" + fmtMoney(res.toB) + " · C +¥" + fmtMoney(res.toC) + "），策略 A 月度决策预算已同步更新。"
              );
            }
          } else if (fundingEntryMode === "hwm") {
            const res = store.recordHwmShunt(hwmDraftKind, "2026-12-01", "");
            if (!res.ok) { entryError = res.reason || "当前不满足高水位分流条件"; render(true); return; }
            if (opts.onLedgerMutate) {
              opts.onLedgerMutate("已完成「" + res.preview.title + "」，合计分流 ¥" + fmtMoney(res.totalOut) + " 并刷新历史高水位线。");
            }
          } else {
            const res = store.addTransfer({
              type: val("type"),
              strategyId: val("strategyId"),
              toStrategyId: val("toStrategyId"),
              amount: val("amount"),
              note: val("note")
            });
            if (res && !res.ok) { entryError = res.reason; render(true); return; }
            if (opts.onLedgerMutate) opts.onLedgerMutate("已记录资金流转并同步更新账本现金池余额。");
          }
          entryOpen = false;
          render(false);
        });
      }

      const csvBtn = container.querySelector('[data-role="export-csv"]');
      if (csvBtn) csvBtn.addEventListener("click", exportCsv);

      const expBtn = container.querySelector('[data-role="toggle-expand"]');
      if (expBtn) expBtn.addEventListener("click", () => { expanded = !expanded; render(true); });

      const toRot = container.querySelector('[data-role="goto-rot"]');
      if (toRot) toRot.addEventListener("click", () => { scope = "rotation"; entryOpen = false; render(false); });

      const toXfers = container.querySelector('[data-role="goto-transfers"]');
      if (toXfers) toXfers.addEventListener("click", () => { activeTab = "transfers"; entryOpen = false; render(false); });

      container.querySelectorAll("[data-ask-rev]").forEach((b) => {
        b.addEventListener("click", () => { confirmReverseId = b.getAttribute("data-ask-rev"); render(true); });
      });

      container.querySelectorAll("[data-cancel-rev]").forEach((b) => {
        b.addEventListener("click", () => { confirmReverseId = null; render(true); });
      });

      container.querySelectorAll("[data-do-rev]").forEach((b) => {
        b.addEventListener("click", () => {
          const id = b.getAttribute("data-do-rev");
          confirmReverseId = null;
          store.reverseEntry(activeTab, id);
          if (opts.onLedgerMutate) opts.onLedgerMutate("已对流水 " + id + " 执行红冲留痕（同批资金已联动冲正）。");
          render(true);
        });
      });
    }

    render(false);

    return {
      setScope(nextScope) {
        scope = nextScope || "all";
        bookFilter = null;
        render(false);
      },
      setTab(tab) {
        if (["trades", "dividends", "transfers"].includes(tab)) {
          activeTab = tab;
          typeFilter = "all";
          bookFilter = null;
          entryOpen = false;
          policyOpen = false;
          render(false);
        }
      },
      openFundingEntry(fMode) {
        activeTab = "transfers";
        typeFilter = "all";
        bookFilter = null;
        policyOpen = false;
        fundingEntryMode = fMode || "ext_split";
        entryOpen = true;
        entryError = "";
        render(false);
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

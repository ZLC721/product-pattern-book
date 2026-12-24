/* 05 资金台账视图（Funds & Ledger Hub · 三账本资金分配中枢 + 精简流水）· 单一事实源组件
 * 暴露：window.PPBModules.portfolioLedgerView.mount(container, options)
 * 设计原则：
 * - 单层顶栏（资金分配与流向 | 成交台账 | 股息分红），杜绝双排页签堆叠与重复；
 * - 规则参数统一收口于「06 系统设置」，台账只读展示并给外链，绝不把配置面板塞进台账；
 * - 视觉主角是「外部结余直出切分（含即时撤销）」与「三账本分流金额直出卡片」，底层流水表退居次席。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const LOCK_SVG =
    '<svg class="pf-lg-ico-lock" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="3" y="7" width="10" height="7" rx="1.6"/>' +
      '<path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>' +
    "</svg>";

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

    let scope = opts.scope || "all"; // 成交/分红的策略过滤；在资金页与三账本卡片联动
    let activeTab = ["transfers", "trades", "dividends"].includes(opts.activeTab) ? opts.activeTab : "transfers";
    let typeFilter = "all";
    let query = "";
    let extDraftAmt = 20000;
    let extDraftNote = "";
    let lastUndoAction = null; // { batchId, summary }
    let entryOpen = false; // 用于「停泊债调配」「提现/划转」或「录入分红」
    let entryMode = "transfer"; // transfer | bond | dividend
    let xferDraft = { type: "withdraw", fromId: "rotation", toId: "dividend", amount: 2000, note: "" };
    let bondDraft = { strategyId: "rotation", dir: "redeem", name: "", amount: 3000, fee: "0.20" };
    let divDraft = { strategyId: "rotation", presetKey: "", name: "", code: "", shares: 0, dps: 0, tax: 0, netAmt: 0, taxHint: "" };
    let entryError = "";
    let confirmReverseId = null;
    let backContext = opts.backContext || null;
    let fixedHeight = Boolean(opts.fixedHeight);
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal";

    const fmtMoney = (v) => (PS ? PS.fmtMoney(v) : String(v));
    const fmtSigned = (v) => (PS ? PS.fmtSignedMoney(v) : String(v));
    const fmtFee = (v) => (PS ? PS.fmtFee(v) : String(v));
    const fmtPrice = (v) => (PS ? PS.fmtPrice(v) : String(v));
    const fmtTradePrice = (v, sid, type) => {
      if (v === null || v === undefined || Number.isNaN(v)) return "—";
      if ((sid === "dividend" || sid === "breakout") && type !== "bond_park" && type !== "bond_redeem") return Number(v).toFixed(2);
      return fmtPrice(v);
    };

    function syncBondDraftForBook(sid, keepDir) {
      const ov = store && store.getFundingOverview ? store.getFundingOverview() : null;
      const b = ov && ov.books && ov.books[sid] ? ov.books[sid] : { liquidCash: 0, parkingMv: 0 };
      bondDraft.strategyId = sid || "rotation";
      if (!keepDir) {
        bondDraft.dir = b.parkingMv > 0 ? "redeem" : "park";
      }
      bondDraft.amount = bondDraft.dir === "redeem"
        ? (b.parkingMv > 0 ? Math.min(Math.round(b.parkingMv), 3000) : 0)
        : (b.liquidCash > 0 ? Math.min(Math.round(b.liquidCash), 5000) : 0);
    }

    function syncDivDraftForStrategy(sid, targetCode) {
      const s = sid || "rotation";
      const syms = store && store.getHoldingsBySymbol ? store.getHoldingsBySymbol(s, { showParking: false }) : [];
      const pick = targetCode
        ? syms.find((x) => x.code === targetCode)
        : syms[0];
      if (pick) {
        const isStockStrat = s === "dividend" || s === "breakout";
        const dps = s === "dividend" ? Number(pick.dps || 0.30) : s === "breakout" ? 0.20 : 0.05;
        const gross = Number((pick.shares * dps).toFixed(2));
        const held = Number(pick.heldDays || 0);
        const taxRate = s === "dividend"
          ? (pick.taxFree ? 0 : 0.10)
          : s === "breakout"
            ? (held >= 365 ? 0 : held < 30 ? 0.20 : 0.10)
            : 0;
        const tax = taxRate > 0 ? Number((gross * taxRate).toFixed(2)) : 0;
        const netAmt = Math.max(0, Number((gross - tax).toFixed(2)));
        divDraft = {
          strategyId: s,
          presetKey: pick.code,
          name: pick.name,
          code: pick.code,
          shares: pick.shares,
          dps: isStockStrat ? Number(dps.toFixed(2)) : Number(dps.toFixed(3)),
          tax,
          netAmt,
          taxHint: s === "dividend"
            ? (pick.taxFree ? "持股满 1 年免税 (0%)" : ("持股 " + held + " 天 · 未满 1 年预估 10% 红利税"))
            : s === "breakout"
              ? (held >= 365
                  ? "个股持股满 1 年免红利税 (0%)"
                  : held < 30
                    ? ("个股持股 " + held + " 天（不足 1 月预估 20% 红利税）")
                    : ("个股持股 " + held + " 天（1 月~1 年预估 10% 红利税）"))
              : "ETF 基金分红免红利税"
        };
      } else {
        divDraft = {
          strategyId: s,
          presetKey: "__custom__",
          name: "",
          code: "",
          shares: 0,
          dps: 0,
          tax: 0,
          netAmt: 0,
          taxHint: "手动录入标的与分红金额"
        };
      }
    }

    const unsub = store && store.subscribe ? store.subscribe(() => render(true)) : null;

    function onDocKeydown(e) {
      if (e.key === "Escape") {
        if (entryOpen) { entryOpen = false; entryError = ""; render(true); }
        else if (lastUndoAction) { lastUndoAction = null; render(true); }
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
        suffix = "资金流向与分配";
        headers = ["流水号", "批次号", "日期", "规则类型", "转出账户", "转入账户", "金额", "备注"];
        rows = store.getTransfers(scope, { typeFilter, query }).map((x) => [
          x.id, x.batchId || "", x.date, x.ruleTag || x.type, x.fromAccount, x.toAccount, x.amount, x.note
        ]);
      }
      const csv = [headers.join(",")].concat(rows.map((r) => r.map((v) => '"' + String(v || "").replace(/"/g, '""') + '"').join(","))).join("\n");
      const filename = "资金台账_" + scope + "_" + suffix + ".csv";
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

    function buildSplitPreviewHtml(prev) {
      if (!prev || prev.amount <= 0) {
        return '<span class="pf-lg-split-prev">输入外部结余金额，实时预览三账本分配</span>';
      }
      if (prev.capTriggered) {
        return (
          '<span class="pf-lg-split-prev pf-lg-split-prev--warn">' +
            "B 达 " + Math.round(prev.bCap * 100) + "% 上限自动改道 → " +
            '<span class="pf-lg-split-dot pf-lg-split-dot--a"></span><strong>A ¥' + fmtMoney(prev.toA) + "</strong> (" + Math.round(prev.pctA * 100) + "%) · " +
            '<span class="pf-lg-split-dot pf-lg-split-dot--c"></span><strong>C ¥' + fmtMoney(prev.toC) + "</strong> (" + Math.round(prev.pctC * 100) + "%)" +
          "</span>"
        );
      }
      return (
        '<span class="pf-lg-split-prev">' +
          "按规则切分 → " +
          '<span class="pf-lg-split-dot pf-lg-split-dot--a"></span><strong>A ¥' + fmtMoney(prev.toA) + "</strong> (" + Math.round(prev.pctA * 100) + "%) · " +
          '<span class="pf-lg-split-dot pf-lg-split-dot--b"></span><strong>B ¥' + fmtMoney(prev.toB) + "</strong> (" + Math.round(prev.pctB * 100) + "%) · " +
          '<span class="pf-lg-split-dot pf-lg-split-dot--c"></span><strong>C ¥' + fmtMoney(prev.toC) + "</strong> (" + Math.round(prev.pctC * 100) + "%)" +
        "</span>"
      );
    }

    function renderReverseCell(id, reversed, reversalOf, batchId) {
      if (reversalOf) return '<span class="pf-lg-act-cell"><span class="pf-lg-pill pf-lg-pill--contra">已撤销</span></span>';
      if (reversed) return '<span class="pf-lg-act-cell"><span class="pf-lg-muted">已冲正</span></span>';
      if (confirmReverseId === id) {
        return (
          '<span class="pf-lg-act-cell">' +
            '<button type="button" class="pf-lg-btn pf-lg-btn--sm pf-lg-btn--danger" data-do-rev="' + escapeHtml(id) + '">' +
              (batchId ? "确认撤销" : "确认冲正") +
            "</button>" +
            '<button type="button" class="pf-lg-rev-btn" data-cancel-rev="1">取消</button>' +
          "</span>"
        );
      }
      return (
        '<span class="pf-lg-act-cell">' +
          '<button type="button" class="pf-lg-rev-btn" data-ask-rev="' + escapeHtml(id) + '" title="' +
            (batchId ? "整批撤销本次注入/分流，三账本现金与高水位同步回退" : "不可变台账：生成反向红冲记录") +
          '">' + (batchId ? "撤销" : "冲正") + "</button>" +
        "</span>"
      );
    }

    /* 主角区：外部结余直出注入条 + 三账本资金与可分流金额卡片 */
    function renderFundingHub(ov) {
      if (!ov || activeTab !== "transfers" || mode === "empty") return "";
      const p = ov.policy;
      const bA = ov.books.rotation;
      const bB = ov.books.breakout;
      const bC = ov.books.dividend;

      const extPrev = store.previewExternalDeposit(extDraftAmt);
      const aShunt = store.previewHwmShunt("a_year");
      const bShunt = store.previewHwmShunt("b_quarter");
      const bShave = store.previewHwmShunt("b_shave");

      const bPctStr = (ov.bOffensePct * 100).toFixed(1) + "%";
      const bCapStr = Math.round(p.bCapOfOffense * 100) + "%";
      const bBarW = Math.min(100, (ov.bOffensePct / Math.max(0.01, p.bCapOfOffense)) * 100);

      /* 账本 A 分流金额直出块（3 条件硬门控：年末窗口 + 超前高 + 活期充足） */
      let aShuntHtml = "";
      if (aShunt.alreadySettled) {
        aShuntHtml =
          '<div class="pf-lg-shunt-box pf-lg-shunt-box--done">' +
            '<div class="pf-lg-shunt-text">' +
              '<span class="pf-lg-shunt-main"><strong>✓ 本期年末分流已完成</strong></span>' +
              '<span class="pf-lg-shunt-sub">新高水位 ¥' + fmtMoney(bA.hwm) + " · 可在流水表整批撤销</span>" +
            "</div>" +
          "</div>";
      } else if (aShunt.excess > 0) {
        const legC = aShunt.legs[0] ? aShunt.legs[0].amt : 0;
        const keepA = Math.max(0, aShunt.excess - legC);
        const boxCls = aShunt.canRun ? "pf-lg-shunt-box--ready" : (aShunt.windowOpen && !aShunt.cashOk ? "pf-lg-shunt-box--warn" : "");
        const actionHtml = aShunt.canRun
          ? '<button type="button" class="pf-lg-shunt-btn" data-run-shunt="a_year">执行分流</button>'
          : '<span class="pf-lg-shunt-lock" title="' + escapeHtml(aShunt.blockReason) + '">' + LOCK_SVG + escapeHtml(aShunt.windowOpen ? "活期不足" : aShunt.windowTag) + "</span>";
        aShuntHtml =
          '<div class="pf-lg-shunt-box ' + boxCls + '">' +
            '<div class="pf-lg-shunt-text">' +
              '<span class="pf-lg-shunt-main">超前高 <strong>+¥' + fmtMoney(aShunt.excess) + "</strong> · " + (aShunt.windowOpen ? "年末窗已开" : "年末 20%→C") + "</span>" +
              '<span class="pf-lg-shunt-sub">' + (aShunt.windowOpen ? "可分流" : "预计") + " → C <strong>¥" + fmtMoney(legC) + "</strong> · 留 A ¥" + fmtMoney(keepA) + "</span>" +
            "</div>" +
            actionHtml +
          "</div>";
      } else {
        aShuntHtml =
          '<div class="pf-lg-shunt-box">' +
            '<div class="pf-lg-shunt-text"><span class="pf-lg-shunt-main">前高水位 ¥' + fmtMoney(bA.hwm) + ' · 尚未突破</span><span class="pf-lg-shunt-sub">年末分流：未超前高不抽血</span></div>' +
          "</div>";
      }

      /* 账本 B 分流 / 削峰金额直出块（3 条件硬门控：季末/年末窗口 + 超前高/超限 + 活期充足） */
      let bShuntHtml = "";
      if (bShunt.alreadySettled) {
        bShuntHtml =
          '<div class="pf-lg-shunt-box pf-lg-shunt-box--done">' +
            '<div class="pf-lg-shunt-text">' +
              '<span class="pf-lg-shunt-main"><strong>✓ 本期季末分流已完成</strong></span>' +
              '<span class="pf-lg-shunt-sub">新高水位 ¥' + fmtMoney(bB.hwm) + " · 可在流水表整批撤销</span>" +
            "</div>" +
          "</div>";
      } else if (bShunt.excess > 0) {
        const legC = (bShunt.legs.find((l) => l.toId === "dividend") || { amt: 0 }).amt;
        const legA = (bShunt.legs.find((l) => l.toId === "rotation") || { amt: 0 }).amt;
        const keepB = Math.max(0, bShunt.excess - legC - legA);
        const boxCls = bShunt.canRun ? "pf-lg-shunt-box--ready" : (bShunt.windowOpen && !bShunt.cashOk ? "pf-lg-shunt-box--warn" : "");
        const actionHtml = bShunt.canRun
          ? '<button type="button" class="pf-lg-shunt-btn" data-run-shunt="b_quarter">执行分流</button>'
          : '<span class="pf-lg-shunt-lock" title="' + escapeHtml(bShunt.blockReason) + '">' + LOCK_SVG + escapeHtml(bShunt.windowOpen ? "活期不足" : bShunt.windowTag) + "</span>";
        bShuntHtml =
          '<div class="pf-lg-shunt-box ' + boxCls + '">' +
            '<div class="pf-lg-shunt-text">' +
              '<span class="pf-lg-shunt-main">超前高 <strong>+¥' + fmtMoney(bShunt.excess) + "</strong> · " + (bShunt.windowOpen ? "季末窗已开" : "季末 50C/20A") + "</span>" +
              '<span class="pf-lg-shunt-sub">' + (bShunt.windowOpen ? "可分流" : "预计") + " → C <strong>¥" + fmtMoney(legC) + "</strong> · A <strong>¥" + fmtMoney(legA) + "</strong> · 留 B ¥" + fmtMoney(keepB) + "</span>" +
            "</div>" +
            actionHtml +
          "</div>";
      } else if (bShave.excess > 0) {
        const legC = (bShave.legs.find((l) => l.toId === "dividend") || { amt: 0 }).amt;
        const legA = (bShave.legs.find((l) => l.toId === "rotation") || { amt: 0 }).amt;
        const actionHtml = bShave.canRun
          ? '<button type="button" class="pf-lg-shunt-btn" data-run-shunt="b_shave">执行削峰</button>'
          : '<span class="pf-lg-shunt-lock" title="' + escapeHtml(bShave.blockReason) + '">' + LOCK_SVG + escapeHtml(bShave.windowOpen ? "活期不足" : bShave.windowTag) + "</span>";
        bShuntHtml =
          '<div class="pf-lg-shunt-box pf-lg-shunt-box--warn">' +
            '<div class="pf-lg-shunt-text">' +
              '<span class="pf-lg-shunt-main">超 ' + bCapStr + " 上限 <strong>¥" + fmtMoney(bShave.excess) + "</strong></span>" +
              '<span class="pf-lg-shunt-sub">削峰 → C <strong>¥' + fmtMoney(legC) + "</strong> · A <strong>¥" + fmtMoney(legA) + "</strong></span>" +
            "</div>" +
            actionHtml +
          "</div>";
      } else {
        bShuntHtml =
          '<div class="pf-lg-shunt-box">' +
            '<div class="pf-lg-shunt-text"><span class="pf-lg-shunt-main">前高水位 ¥' + fmtMoney(bB.hwm) + ' · 尚未突破</span><span class="pf-lg-shunt-sub">季末分流：未超前高不抽血（禁补亏）</span></div>' +
          "</div>";
      }

      /* 账本 C 沉淀构成块 */
      const cBoxHtml =
        '<div class="pf-lg-shunt-box">' +
          '<div class="pf-lg-shunt-text">' +
            '<span class="pf-lg-shunt-main">外部直供 <strong>¥' + fmtMoney(ov.cFromExternal) + "</strong> · 盈利分流 <strong>¥" + fmtMoney(ov.cFromShunt) + "</strong></span>" +
            '<span class="pf-lg-shunt-sub">单向阀已锁：资金与分红永不回流 A / B</span>' +
          "</div>" +
        "</div>";

      const sumB = store.getSummary ? store.getSummary("breakout") : null;
      const b1R = (sumB && sumB.baseRisk1R) || 2000;
      const b1RPctStr = bB.totalAssets > 0 ? ((b1R / bB.totalAssets) * 100).toFixed(1) + "%" : "—";
      const bRoleTitle = "持仓 ¥" + fmtMoney(bB.strategyMv) + " · 活期 ¥" + fmtMoney(bB.liquidCash) + " · 停泊债 ¥" + fmtMoney(bB.parkingMv) + " · 基准 1R ¥" + fmtMoney(b1R) + "（占账本 B 总资产 " + b1RPctStr + "，建议安全带 1.0% ~ 2.0%）";

      return (
        '<div class="pf-lg-hub">' +
          /* 1. 外部结余注入直出条 */
          '<div class="pf-lg-inject">' +
            '<div class="pf-lg-inject-left">' +
              '<span class="pf-lg-inject-title">外部结余注入</span>' +
              '<label class="pf-lg-amt-wrap">¥<input type="number" step="1000" min="0" data-f="extAmt" value="' + extDraftAmt + '" aria-label="外部结余金额" /></label>' +
              '<input type="text" class="pf-lg-note-inp" data-f="extNote" value="' + escapeHtml(extDraftNote) + '" placeholder="备注（如 12月结余）" />' +
              '<span data-role="ext-preview">' + buildSplitPreviewHtml(extPrev) + "</span>" +
            "</div>" +
            '<div class="pf-lg-inject-right">' +
              '<button type="button" class="pf-lg-btn pf-lg-btn--primary" data-role="do-inject">确认注入分配</button>' +
            "</div>" +
          "</div>" +

          /* 2. 三账本并排大卡（统一四行基线 + 顶部角色眉线） */
          '<div class="pf-lg-books">' +
            '<div class="pf-lg-book pf-lg-book--a' + (scope === "rotation" ? " is-active" : "") + '" data-book-pick="rotation" title="点击按账本 A 筛选下方流水">' +
              '<div class="pf-lg-book-hd">' +
                '<span class="pf-lg-book-name">账本 A · 周期轮动</span>' +
                '<span class="pf-lg-book-role">进攻主力 · 持仓 ¥' + fmtMoney(bA.strategyMv) + "</span>" +
              "</div>" +
              '<div class="pf-lg-book-main">' +
                '<span class="pf-lg-book-eq">¥' + fmtMoney(bA.totalAssets) + "</span>" +
                '<span class="pf-lg-book-pool">可用池 <strong>¥' + fmtMoney(bA.idlePool) + "</strong></span>" +
              "</div>" +
              '<div class="pf-lg-book-sub">' +
                "<span>活期 ¥" + fmtMoney(bA.liquidCash) + " · 停泊债 ¥" + fmtMoney(bA.parkingMv) + "</span>" +
                '<span class="pf-lg-book-inflow">本期分入 ¥' + fmtMoney(bA.periodInflow) + "</span>" +
              "</div>" +
              aShuntHtml +
            "</div>" +

            '<div class="pf-lg-book pf-lg-book--b' + (scope === "breakout" ? " is-active" : "") + '" data-book-pick="breakout" title="点击按账本 B 筛选下方流水">' +
              '<div class="pf-lg-book-hd">' +
                '<span class="pf-lg-book-name">账本 B · 趋势突破</span>' +
                '<span class="pf-lg-book-role" title="' + escapeHtml(bRoleTitle) + '">持仓 ¥' + fmtMoney(bB.strategyMv) + " · 1R " + b1RPctStr + "</span>" +
              "</div>" +
              '<div class="pf-lg-book-main">' +
                '<span class="pf-lg-book-eq">¥' + fmtMoney(bB.totalAssets) + "</span>" +
                '<span class="pf-lg-book-pool">可用池 <strong>¥' + fmtMoney(bB.idlePool) + "</strong></span>" +
              "</div>" +
              '<div class="pf-lg-book-sub">' +
                '<span class="pf-lg-cap-wrap">' +
                  '<span class="pf-lg-cap-track"><span class="pf-lg-cap-fill' + (ov.bCapTriggered ? " is-full" : "") + '" style="width:' + bBarW.toFixed(0) + '%;"></span></span>' +
                  '<span class="' + (ov.bCapTriggered ? "pf-lg-warn-txt" : "") + '">占进攻盘 ' + bPctStr + " / " + bCapStr + "</span>" +
                "</span>" +
                '<span class="pf-lg-book-inflow">本期分入 ¥' + fmtMoney(bB.periodInflow) + "</span>" +
              "</div>" +
              bShuntHtml +
            "</div>" +

            '<div class="pf-lg-book pf-lg-book--c' + (scope === "dividend" ? " is-active" : "") + '" data-book-pick="dividend" title="点击按账本 C 筛选下方流水">' +
              '<div class="pf-lg-book-hd">' +
                '<span class="pf-lg-book-name">账本 C · 永续红利</span>' +
                '<span class="pf-lg-book-role">持仓 ¥' + fmtMoney(bC.strategyMv) + ' · <span class="pf-lg-lock-tag">' + (p.lockCNoOutflow ? (LOCK_SVG + "只进不出") : "未锁") + "</span></span>" +
              "</div>" +
              '<div class="pf-lg-book-main">' +
                '<span class="pf-lg-book-eq">¥' + fmtMoney(bC.totalAssets) + "</span>" +
                '<span class="pf-lg-book-pool">可用池 <strong>¥' + fmtMoney(bC.idlePool) + "</strong></span>" +
              "</div>" +
              '<div class="pf-lg-book-sub">' +
                "<span>活期 ¥" + fmtMoney(bC.liquidCash) + " · 停泊债 ¥" + fmtMoney(bC.parkingMv) + "</span>" +
                '<span class="pf-lg-book-inflow">本期分入 ¥' + fmtMoney(bC.periodInflow) + "</span>" +
              "</div>" +
              cBoxHtml +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }

    function renderEntryForm(ov) {
      if (!entryOpen || mode === "empty" || activeTab === "trades") return "";
      const p = ov ? ov.policy : store.getFundingPolicy();
      const defSid = scope === "all" ? "rotation" : scope;

      if (activeTab === "dividends") {
        const dSid = divDraft.strategyId || defSid;
        const dStratOpts =
          '<option value="rotation"' + (dSid === "rotation" ? " selected" : "") + ">策略 A · 周期轮动</option>" +
          '<option value="breakout"' + (dSid === "breakout" ? " selected" : "") + ">策略 B · 趋势突破</option>" +
          '<option value="dividend"' + (dSid === "dividend" ? " selected" : "") + ">策略 C · 永续红利</option>";
        const heldSyms = store.getHoldingsBySymbol ? store.getHoldingsBySymbol(dSid, { showParking: false }) : [];
        const presetOpts = heldSyms
          .map((h) => '<option value="' + escapeHtml(h.code) + '"' + (divDraft.presetKey === h.code ? " selected" : "") + ">" + escapeHtml(h.name + " (" + h.code.replace(/\.(SH|SZ)$/i, "") + ")") + "</option>")
          .join("") +
          '<option value="__custom__"' + (divDraft.presetKey === "__custom__" ? " selected" : "") + ">手动填写其他标的</option>";
        return (
          '<div class="pf-lg-entry-bar">' +
            '<div class="pf-lg-entry-head">' +
              '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                '<span class="pf-lg-pop-badge">统一录入股息分红</span>' +
                '<span class="pf-lg-entry-hint">' + escapeHtml(divDraft.taxHint || "按归属策略自动计入对应现金池并实时同步") + "</span>" +
              "</div>" +
            "</div>" +
            '<div class="pf-lg-form-row">' +
              '<label class="pf-lg-field"><span>归属策略</span><select data-f="strategyId">' + dStratOpts + "</select></label>" +
              '<label class="pf-lg-field"><span>在途持仓速选</span><select data-f="divPreset">' + presetOpts + "</select></label>" +
              '<label class="pf-lg-field"><span>标的名称</span><input type="text" data-f="name" value="' + escapeHtml(divDraft.name) + '" style="width:84px;" placeholder="名称" /></label>' +
              '<label class="pf-lg-field"><span>标的代码</span><input type="text" data-f="code" value="' + escapeHtml(divDraft.code) + '" style="width:82px;" placeholder="代码" /></label>' +
              '<label class="pf-lg-field"><span>分红持股数</span><input type="number" step="100" min="0" data-f="shares" value="' + escapeHtml(divDraft.shares) + '" style="width:74px;text-align:right;" /></label>' +
              '<label class="pf-lg-field"><span>每股派息 (¥)</span><input type="number" step="0.001" min="0" data-f="dps" value="' + escapeHtml(divDraft.dps) + '" style="width:70px;text-align:right;" /></label>' +
              '<label class="pf-lg-field"><span>红利税 (¥)</span><input type="number" step="0.01" min="0" data-f="tax" value="' + escapeHtml(divDraft.tax) + '" style="width:64px;text-align:right;" /></label>' +
              '<label class="pf-lg-field"><span>实到金额 (¥)</span><input type="number" step="0.01" min="0" data-f="netAmt" value="' + escapeHtml(divDraft.netAmt) + '" style="width:80px;text-align:right;font-weight:600;" /></label>' +
              '<div class="pf-lg-form-acts">' +
                '<button type="button" class="pf-lg-btn pf-lg-btn--sm pf-lg-btn--primary" data-role="save-entry">确认入账</button>' +
                '<button type="button" class="pf-lg-btn pf-lg-btn--sm" data-role="close-entry">取消</button>' +
              "</div>" +
            "</div>" +
          "</div>"
        );
      }

      if (activeTab === "transfers" && entryMode === "bond") {
        const bSid = bondDraft.strategyId || "rotation";
        const curBook = (ov && ov.books && ov.books[bSid]) || { label: "账本 A · 周期轮动", liquidCash: 0, parkingMv: 0 };
        const bonds = (store.getSystemPrefs && store.getSystemPrefs().parkingBonds) || ["低波债券 A", "国债指数 B", "货币增强 C"];
        const selBond = bondDraft.name || bonds[0];
        const bondOpts = bonds.map((bn) => '<option value="' + escapeHtml(bn) + '"' + (selBond === bn ? " selected" : "") + ">" + escapeHtml(bn) + "</option>").join("");
        return (
          '<div class="pf-lg-entry-bar">' +
            '<div class="pf-lg-entry-head">' +
              '<div style="display:flex;align-items:center;gap:8px;">' +
                '<span class="pf-lg-pop-badge">停泊债调配</span>' +
                '<span class="pf-lg-entry-hint" data-role="bond-hint">' + escapeHtml(curBook.label) + " 当前活期 ¥" + fmtMoney(curBook.liquidCash) + " · 停泊债 ¥" + fmtMoney(curBook.parkingMv) + "（确认后实时同步策略与持仓）</span>" +
              "</div>" +
            "</div>" +
            '<div class="pf-lg-form-row">' +
              '<label class="pf-lg-field"><span>所属账本</span><select data-f="bondStrategy">' +
                '<option value="rotation"' + (bSid === "rotation" ? " selected" : "") + ">账本 A · 周期轮动</option>" +
                '<option value="breakout"' + (bSid === "breakout" ? " selected" : "") + ">账本 B · 趋势突破</option>" +
                '<option value="dividend"' + (bSid === "dividend" ? " selected" : "") + ">账本 C · 永续红利</option>" +
              "</select></label>" +
              '<label class="pf-lg-field"><span>调配方向</span><select data-f="bondDir">' +
                '<option value="redeem"' + (bondDraft.dir === "redeem" ? " selected" : "") + ">债券变现 → 活期</option>" +
                '<option value="park"' + (bondDraft.dir === "park" ? " selected" : "") + ">活期转入 → 停泊债券</option>" +
              "</select></label>" +
              '<label class="pf-lg-field"><span>停泊标的</span><select data-f="bondName">' + bondOpts + "</select></label>" +
              '<label class="pf-lg-field"><span>调配金额 (¥)</span><input type="number" step="100" min="0" data-f="bondAmt" value="' + escapeHtml(bondDraft.amount) + '" style="width:88px;text-align:right;font-weight:600;" /></label>' +
              '<label class="pf-lg-field"><span>手续费 (¥)</span><input type="number" step="0.1" min="0" data-f="bondFee" value="' + escapeHtml(bondDraft.fee) + '" style="width:66px;text-align:right;" /></label>' +
              '<div class="pf-lg-form-acts">' +
                '<button type="button" class="pf-lg-btn pf-lg-btn--sm pf-lg-btn--primary" data-role="save-entry">确认调配</button>' +
                '<button type="button" class="pf-lg-btn pf-lg-btn--sm" data-role="close-entry">取消</button>' +
              "</div>" +
            "</div>" +
            (entryError ? '<div class="pf-lg-entry-err">⚠ ' + escapeHtml(entryError) + "</div>" : "") +
          "</div>"
        );
      }

      /* 资金页的次级浮框：提现 / 跨账本划转 / 单账本定向转入（按操作类型动态切换源与目标 + 双单向阀 & 活期校验） */
      const books = (ov && ov.books) || {};
      const cashOf = (id) => (books[id] ? books[id].liquidCash : 0);
      const bookOptLabel = (id, withCash) => {
        const base = id === "rotation" ? "账本 A · 周期轮动" : id === "breakout" ? "账本 B · 趋势突破" : "账本 C · 永续红利";
        return withCash ? (base + "（活期 ¥" + fmtMoney(cashOf(id)) + "）") : base;
      };

      /* 保证当前草稿下的源/目标始终合法（避免同名互转或选到锁定项） */
      const xType = xferDraft.type || "withdraw";
      if ((xType === "withdraw" || xType === "transfer") && p.lockCNoOutflow && xferDraft.fromId === "dividend") {
        xferDraft.fromId = "rotation";
      }
      const isValidTransferTarget = (fromId, toId) => {
        if (!toId || toId === fromId) return false;
        if (p.lockNoBailoutB && toId === "breakout" && (fromId === "rotation" || fromId === "dividend")) return false;
        return true;
      };
      if (xType === "transfer" && !isValidTransferTarget(xferDraft.fromId, xferDraft.toId)) {
        const candidates = ["dividend", "rotation", "breakout"];
        xferDraft.toId = candidates.find((c) => isValidTransferTarget(xferDraft.fromId, c)) || "dividend";
      }

      const modeHint = xType === "withdraw"
        ? "从单个进攻账本提取活期至外部银行卡（账本 C 受单向阀保护只进不出）"
        : xType === "transfer"
          ? "账本间活期内部划转（受双单向阀保护：禁 C 流出 · 禁 A/C 向 B 补亏）"
          : (xferDraft.toId === "breakout" && ov && ov.bCapTriggered
              ? "跳过 60/25/15 切分直充单账本（提醒：账本 B 占进攻盘已达上限，请确认是否破例直充）"
              : "跳过 60/25/15 切分，由场外银行卡直接定向转入指定账本（A / B / C 均可转入）");

      const submitTxt = xType === "withdraw" ? "确认提现" : xType === "transfer" ? "确认划转" : "确认转入";
      const notePh = xType === "withdraw" ? "如：临时生活提现" : xType === "transfer" ? "如：手动锁利转入 C" : "如：定向追加红利底仓";

      let routeFieldsHtml = "";
      if (xType === "withdraw") {
        routeFieldsHtml =
          '<label class="pf-lg-field"><span>转出账本（从活期扣减）</span><select data-f="xferFrom">' +
            '<option value="rotation"' + (xferDraft.fromId === "rotation" ? " selected" : "") + ">" + escapeHtml(bookOptLabel("rotation", true)) + "</option>" +
            '<option value="breakout"' + (xferDraft.fromId === "breakout" ? " selected" : "") + ">" + escapeHtml(bookOptLabel("breakout", true)) + "</option>" +
            '<option value="dividend"' + (xferDraft.fromId === "dividend" ? " selected" : "") + (p.lockCNoOutflow ? " disabled" : "") + ">" +
              escapeHtml(bookOptLabel("dividend", true)) + (p.lockCNoOutflow ? " [已锁·只进不出]" : "") +
            "</option>" +
          "</select></label>" +
          '<span class="pf-lg-form-arrow" aria-hidden="true">→</span>' +
          '<div class="pf-lg-field"><span>转入去向</span><span class="pf-lg-static-val">外部银行卡</span></div>';
      } else if (xType === "transfer") {
        const toOpts = ["dividend", "rotation", "breakout"]
          .filter((id) => id !== xferDraft.fromId)
          .map((id) => {
            const blocked = p.lockNoBailoutB && id === "breakout" && (xferDraft.fromId === "rotation" || xferDraft.fromId === "dividend");
            return '<option value="' + id + '"' + (xferDraft.toId === id ? " selected" : "") + (blocked ? " disabled" : "") + ">" +
              escapeHtml(bookOptLabel(id, false)) + (blocked ? " [已锁·禁补亏]" : "") +
            "</option>";
          })
          .join("");
        routeFieldsHtml =
          '<label class="pf-lg-field"><span>转出账本</span><select data-f="xferFrom">' +
            '<option value="rotation"' + (xferDraft.fromId === "rotation" ? " selected" : "") + ">" + escapeHtml(bookOptLabel("rotation", true)) + "</option>" +
            '<option value="breakout"' + (xferDraft.fromId === "breakout" ? " selected" : "") + ">" + escapeHtml(bookOptLabel("breakout", true)) + "</option>" +
            '<option value="dividend"' + (xferDraft.fromId === "dividend" ? " selected" : "") + (p.lockCNoOutflow ? " disabled" : "") + ">" +
              escapeHtml(bookOptLabel("dividend", true)) + (p.lockCNoOutflow ? " [已锁·只进不出]" : "") +
            "</option>" +
          "</select></label>" +
          '<span class="pf-lg-form-arrow" aria-hidden="true">→</span>' +
          '<label class="pf-lg-field"><span>转入账本</span><select data-f="xferTo">' + toOpts + "</select></label>";
      } else {
        routeFieldsHtml =
          '<div class="pf-lg-field"><span>资金来源</span><span class="pf-lg-static-val">场外结余 / 银行卡</span></div>' +
          '<span class="pf-lg-form-arrow" aria-hidden="true">→</span>' +
          '<label class="pf-lg-field"><span>转入账本（A / B / C 均可）</span><select data-f="xferTo">' +
            '<option value="rotation"' + (xferDraft.toId === "rotation" ? " selected" : "") + ">" + escapeHtml(bookOptLabel("rotation", false)) + "</option>" +
            '<option value="breakout"' + (xferDraft.toId === "breakout" ? " selected" : "") + ">" + escapeHtml(bookOptLabel("breakout", false)) + "</option>" +
            '<option value="dividend"' + (xferDraft.toId === "dividend" ? " selected" : "") + ">" + escapeHtml(bookOptLabel("dividend", false)) + "</option>" +
          "</select></label>";
      }

      return (
        '<div class="pf-lg-entry-bar">' +
          '<div class="pf-lg-entry-head">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<span class="pf-lg-pop-badge">资金手动操作</span>' +
              '<div class="pf-lg-seg" role="group" aria-label="资金操作类型">' +
                '<button type="button" class="pf-lg-seg-btn" data-xtype="withdraw" aria-pressed="' + (xType === "withdraw") + '">外部提现</button>' +
                '<button type="button" class="pf-lg-seg-btn" data-xtype="transfer" aria-pressed="' + (xType === "transfer") + '">跨账本划转</button>' +
                '<button type="button" class="pf-lg-seg-btn" data-xtype="deposit" aria-pressed="' + (xType === "deposit") + '">单账本定向转入</button>' +
              "</div>" +
              '<span class="pf-lg-entry-hint">' + escapeHtml(modeHint) + "</span>" +
            "</div>" +
          "</div>" +
          '<div class="pf-lg-form-row">' +
            routeFieldsHtml +
            '<label class="pf-lg-field"><span>金额 (¥)</span><input type="number" step="500" min="0" data-f="amount" value="' + escapeHtml(xferDraft.amount) + '" style="width:92px;text-align:right;font-weight:600;" /></label>' +
            '<label class="pf-lg-field"><span>说明（选填）</span><input type="text" data-f="note" value="' + escapeHtml(xferDraft.note) + '" placeholder="' + escapeHtml(notePh) + '" style="width:142px;" /></label>' +
            '<div class="pf-lg-form-acts">' +
              '<button type="button" class="pf-lg-btn pf-lg-btn--sm pf-lg-btn--primary" data-role="save-entry">' + submitTxt + "</button>" +
              '<button type="button" class="pf-lg-btn pf-lg-btn--sm" data-role="close-entry">取消</button>' +
            "</div>" +
          "</div>" +
          (entryError ? '<div class="pf-lg-entry-err">⚠ ' + escapeHtml(entryError) + "</div>" : "") +
        "</div>"
      );
    }

    function renderTradesTable(list) {
      if (!list.length) return '<div class="pf-lg-empty"><strong>暂无匹配成交流水</strong><span>所有买卖与债券调配成交均由各策略决策页确认执行后自动沉淀至此</span></div>';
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
              "<td><strong>" + escapeHtml(t.name) + '</strong><span class="pf-lg-code">' + escapeHtml(t.lotId) + "</span></td>" +
              '<td class="pf-lg-num">' + fmtTradePrice(t.price, t.strategyId, t.type) + "</td>" +
              '<td class="pf-lg-num">' + t.shares.toLocaleString("zh-CN") + "</td>" +
              '<td class="pf-lg-num">' + fmtMoney(t.grossAmt) + "</td>" +
              '<td class="pf-lg-num">' + fmtFee(t.fee) + "</td>" +
              '<td class="pf-lg-num ' + cfCls + '">' + fmtSigned(t.netCashflow) + "</td>" +
              '<td class="pf-lg-num">' + pnlHtml + "</td>" +
              '<td class="pf-lg-note-cell" title="' + escapeHtml(t.note) + '">' + escapeHtml(t.note) + "</td>" +
              '<td class="pf-lg-num">' + renderReverseCell(t.id, t.reversed, t.reversalOf, null) + "</td>" +
            "</tr>"
          );
        })
        .join("");

      const trCols = showStratCol
        ? "<colgroup>" +
            '<col style="width:8.5%;"><col style="width:7%;"><col style="width:5.5%;"><col style="width:15.5%;">' +
            '<col style="width:6.5%;"><col style="width:6%;"><col style="width:7.5%;"><col style="width:5.5%;">' +
            '<col style="width:7.5%;"><col style="width:8%;"><col style="width:11%;"><col style="width:11.5%;">' +
          "</colgroup>"
        : "<colgroup>" +
            '<col style="width:9%;"><col style="width:7.5%;"><col style="width:17%;">' +
            '<col style="width:7%;"><col style="width:6.5%;"><col style="width:8%;"><col style="width:6%;">' +
            '<col style="width:8%;"><col style="width:8.5%;"><col style="width:11%;"><col style="width:11.5%;">' +
          "</colgroup>";

      return (
        '<table class="pf-lg-table pf-lg-table--dense">' +
          trCols +
          "<thead><tr>" +
            "<th>日期</th><th>类型</th>" + (showStratCol ? "<th>策略</th>" : "") + "<th>标的 / 批次</th>" +
            '<th class="pf-lg-num">成交价</th><th class="pf-lg-num">股数</th><th class="pf-lg-num">成交额</th>' +
            '<th class="pf-lg-num">手续费</th><th class="pf-lg-num">净现金流</th><th class="pf-lg-num">已实现盈亏</th>' +
            '<th>备注</th><th class="pf-lg-num">操作</th>' +
          "</tr></thead><tbody>" + rowsHtml + "</tbody></table>"
      );
    }

    function renderDividendsTable(list) {
      if (!list.length) return '<div class="pf-lg-empty"><strong>暂无股息分红记录</strong><span>点击「+ 记一笔分红」或在「05 决策工作」补录分红后将沉淀至此</span></div>';
      const showStratCol = scope === "all";
      const rowsHtml = list
        .map((d) =>
          '<tr data-reversed="' + (d.reversed ? "true" : "false") + '" data-contra="' + (d.reversalOf ? "true" : "false") + '">' +
            "<td>" + escapeHtml(d.date) + "</td>" +
            '<td><span class="pf-lg-pill pf-lg-pill--div">分红到账</span></td>' +
            (showStratCol ? "<td>" + escapeHtml(d.strategyLabel) + "</td>" : "") +
            "<td><strong>" + escapeHtml(d.name) + '</strong><span class="pf-lg-code">' + escapeHtml(d.code) + "</span></td>" +
            '<td class="pf-lg-num">' + (d.shares ? d.shares.toLocaleString("zh-CN") : "—") + "</td>" +
            '<td class="pf-lg-num">' + (d.dps ? ((d.strategyId === "dividend" || d.strategyId === "breakout") ? Number(d.dps).toFixed(2) : Number(d.dps).toFixed(3)) : "—") + "</td>" +
            '<td class="pf-lg-num">' + fmtFee(d.tax) + "</td>" +
            '<td class="pf-lg-num pf-lg-pos">¥' + fmtSigned(d.netAmt) + "</td>" +
            "<td>" + escapeHtml(d.dest) + "</td>" +
            '<td class="pf-lg-note-cell" title="' + escapeHtml(d.note) + '">' + escapeHtml(d.note) + "</td>" +
            '<td class="pf-lg-num">' + renderReverseCell(d.id, d.reversed, d.reversalOf, null) + "</td>" +
          "</tr>"
        )
        .join("");

      const divCols = showStratCol
        ? "<colgroup>" +
            '<col style="width:9%;"><col style="width:7.5%;"><col style="width:6%;"><col style="width:14.5%;">' +
            '<col style="width:6.5%;"><col style="width:7%;"><col style="width:6%;"><col style="width:8%;">' +
            '<col style="width:10.5%;"><col style="width:13.5%;"><col style="width:11.5%;">' +
          "</colgroup>"
        : "<colgroup>" +
            '<col style="width:9.5%;"><col style="width:8%;"><col style="width:15.5%;">' +
            '<col style="width:7%;"><col style="width:7.5%;"><col style="width:6.5%;"><col style="width:8.5%;">' +
            '<col style="width:11%;"><col style="width:15%;"><col style="width:11.5%;">' +
          "</colgroup>";

      return (
        '<table class="pf-lg-table pf-lg-table--dense">' +
          divCols +
          "<thead><tr>" +
            "<th>派息日</th><th>类型</th>" + (showStratCol ? "<th>策略</th>" : "") + "<th>标的</th>" +
            '<th class="pf-lg-num">持股数</th><th class="pf-lg-num">每股派息</th><th class="pf-lg-num">红利税</th>' +
            '<th class="pf-lg-num">实到金额</th><th>入账去向</th><th>备注</th><th class="pf-lg-num">操作</th>' +
          "</tr></thead><tbody>" + rowsHtml + "</tbody></table>"
      );
    }

    function renderTransfersTable(list) {
      if (!list.length) return '<div class="pf-lg-empty"><strong>暂无资金流转流水</strong><span>在上方输入外部结余金额确认注入，或执行账本高水位分流</span></div>';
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
        .map((x, idx) => {
          const amtCls = x.type === "deposit" ? "pf-lg-pos" : x.type === "withdraw" ? "pf-lg-neg" : "";
          const bid = x.batchId || "";
          const prevBid = idx > 0 ? (list[idx - 1].batchId || "") : "";
          const nextBid = idx < list.length - 1 ? (list[idx + 1].batchId || "") : "";
          let batchPos = "single";
          if (bid) {
            const samePrev = prevBid === bid;
            const sameNext = nextBid === bid;
            if (!samePrev && sameNext) batchPos = "first";
            else if (samePrev && sameNext) batchPos = "mid";
            else if (samePrev && !sameNext) batchPos = "last";
          }
          const isHwmBatch = x.ruleTag === "b_quarter" || x.ruleTag === "a_year" || x.ruleTag === "b_shave";
          const batchKind = bid && batchPos !== "single" ? (isHwmBatch ? "hwm" : "ext") : "";
          const batchHtml = bid ? '<span class="pf-lg-batch-tag">' + escapeHtml(bid) + "</span>" : "";
          return (
            '<tr data-reversed="' + (x.reversed ? "true" : "false") + '" data-contra="' + (x.reversalOf ? "true" : "false") + '"' +
              (bid ? ' data-batch="' + escapeHtml(bid) + '" data-batch-pos="' + batchPos + '"' : "") +
              (batchKind ? ' data-batch-kind="' + batchKind + '"' : "") +
            ">" +
              '<td><span class="pf-lg-date-txt">' + escapeHtml(x.date) + "</span>" + batchHtml + "</td>" +
              "<td>" + rulePill(x) + "</td>" +
              '<td><span class="pf-lg-from">' + escapeHtml(x.fromAccount) + '</span><span class="pf-lg-flow-arr">→</span><strong class="pf-lg-to">' + escapeHtml(x.toAccount) + "</strong></td>" +
              '<td class="pf-lg-num ' + amtCls + '">¥' + (x.type === "transfer" ? fmtMoney(Math.abs(x.amount)) : fmtSigned(x.amount)) + "</td>" +
              '<td class="pf-lg-note-cell" title="' + escapeHtml(x.note) + '">' + escapeHtml(x.note) + "</td>" +
              '<td class="pf-lg-num">' + renderReverseCell(x.id, x.reversed, x.reversalOf, x.batchId) + "</td>" +
            "</tr>"
          );
        })
        .join("");

      return (
        '<table class="pf-lg-table">' +
          "<colgroup>" +
            '<col style="width:16%;">' +
            '<col style="width:9%;">' +
            '<col style="width:28%;">' +
            '<col style="width:10%;">' +
            '<col style="width:22%;">' +
            '<col style="width:15%;">' +
          "</colgroup>" +
          "<thead><tr>" +
            "<th>日期 / 批次</th><th>规则类型</th><th>资金流向</th>" +
            '<th class="pf-lg-num">金额</th><th>说明</th><th class="pf-lg-num">操作</th>' +
          "</tr></thead><tbody>" + rowsHtml + "</tbody></table>"
      );
    }

    function render(preserveScroll) {
      if (!store) { container.innerHTML = ""; return; }
      const prevBody = preserveScroll ? container.querySelector(".pf-lg-body") : null;
      const savedScroll = prevBody ? prevBody.scrollTop : 0;
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";
      const scopeMeta = store.getStrategyMeta ? store.getStrategyMeta(scope) : { id: scope, planned: false };
      const isPlanned = Boolean(scopeMeta.planned) && activeTab !== "transfers";
      const isBlank = isEmpty || isPlanned;

      const sum = store.getSummary(scope);
      const ov = store.getFundingOverview ? store.getFundingOverview() : null;
      const trades = isBlank ? [] : store.getTrades(scope, { typeFilter, query });
      const divs = isBlank ? [] : store.getDividends(scope, { query });
      const xfers = isEmpty ? [] : store.getTransfers(scope, { typeFilter, query });

      const allTradesCnt = isEmpty ? 0 : store.getTrades("all", {}).length;
      const allDivsCnt = isEmpty ? 0 : store.getDividends("all", {}).length;
      const allXfersCnt = isEmpty ? 0 : store.getTransfers("all", {}).length;

      const headRightStats = isEmpty
        ? "<span>等待账本同步</span>"
        : activeTab === "transfers"
          ? (ov ? '<span class="pf-lg-head-kpi"><span>三账本总权益 <strong>¥' + fmtMoney(ov.grandTotal) + '</strong></span><span>·</span><span>场外净入 <strong class="pf-lg-pos">¥' + fmtSigned(ov.totalExternalNet) + "</strong></span></span>" : "")
          : activeTab === "trades"
            ? '<span class="pf-lg-head-kpi"><span>累计手续费 <strong>¥' + fmtFee(sum.totalFees) + '</strong></span><span>·</span><span>已实现盈亏 <strong class="' + (sum.realizedPnl >= 0 ? "pf-lg-pos" : "pf-lg-neg") + '">¥' + fmtSigned(sum.realizedPnl) + "</strong></span></span>"
            : '<span class="pf-lg-head-kpi"><span>累计实到分红 <strong class="pf-lg-pos">¥' + fmtMoney(sum.totalDividends) + "</strong></span></span>";

      /* 次级工具条（资金页放精简流水筛选 + 提现划转；成交/分红页放策略筛选 + 补录） */
      const bookNames = { rotation: "账本 A", breakout: "账本 B", dividend: "账本 C" };
      let subLeftHtml = "";
      if (activeTab === "transfers") {
        subLeftHtml =
          '<span class="pf-lg-subbar-label">资金流水</span>' +
          (scope !== "all"
            ? '<button type="button" class="pf-lg-filter-chip" data-role="clear-scope">仅看 ' + escapeHtml(bookNames[scope] || scope) + " ×</button>"
            : "") +
          (!isEmpty
            ? '<div class="pf-lg-seg">' +
                '<button type="button" class="pf-lg-seg-btn" data-tf="all" aria-pressed="' + (typeFilter === "all") + '">全部</button>' +
                '<button type="button" class="pf-lg-seg-btn" data-tf="deposit" aria-pressed="' + (typeFilter === "deposit") + '">注入</button>' +
                '<button type="button" class="pf-lg-seg-btn" data-tf="hwm" aria-pressed="' + (typeFilter === "hwm") + '">分流</button>' +
                '<button type="button" class="pf-lg-seg-btn" data-tf="withdraw" aria-pressed="' + (typeFilter === "withdraw") + '">提现</button>' +
              "</div>"
            : "");
      } else {
        const stratSeg =
          '<div class="pf-lg-seg" role="group" aria-label="策略筛选">' +
            store.STRATEGIES.map((st) =>
              '<button type="button" class="pf-lg-seg-btn" data-scope="' + st.id + '" aria-pressed="' + (scope === st.id) + '">' +
                escapeHtml(st.id === "all" ? "全部" : (isAbs ? st.labelAbs : (store.STRATEGY_SHORT[st.id] || st.labelEx))) +
                (st.planned ? "(待设计)" : "") +
              "</button>"
            ).join("") +
          "</div>";
        const tradeTypeSeg = activeTab === "trades" && !isBlank
          ? '<div class="pf-lg-seg">' +
              '<button type="button" class="pf-lg-seg-btn" data-tf="all" aria-pressed="' + (typeFilter === "all") + '">全部</button>' +
              '<button type="button" class="pf-lg-seg-btn" data-tf="buy" aria-pressed="' + (typeFilter === "buy") + '">买入</button>' +
              '<button type="button" class="pf-lg-seg-btn" data-tf="sell" aria-pressed="' + (typeFilter === "sell") + '">卖出</button>' +
              '<button type="button" class="pf-lg-seg-btn" data-tf="bond" aria-pressed="' + (typeFilter === "bond") + '">债券</button>' +
            "</div>"
          : "";
        subLeftHtml = stratSeg + tradeTypeSeg;
      }

      const subActionHtml = activeTab === "trades"
        ? '<span class="pf-lg-readonly-hint">由策略决策页执行后自动沉淀</span>'
        : activeTab === "dividends"
          ? '<button type="button" class="pf-lg-btn pf-lg-btn--sm pf-lg-btn--primary" data-role="open-entry" ' + (isBlank ? "disabled" : "") + ">+ 记一笔分红</button>"
          : '<button type="button" class="pf-lg-btn pf-lg-btn--sm" data-role="open-bond" ' + (isBlank ? "disabled" : "") + ">停泊债调配</button>" +
            '<button type="button" class="pf-lg-btn pf-lg-btn--sm" data-role="open-entry" ' + (isBlank ? "disabled" : "") + ">提现 / 划转</button>";

      const bodyHtml = isPlanned
        ? '<div class="pf-lg-empty">' +
            "<strong>" + escapeHtml(isAbs ? scopeMeta.labelAbs : scopeMeta.labelEx) + " · 成交与分红待接入</strong>" +
            "<span>" + escapeHtml(scopeMeta.assetNote || "策略规则待后续独立设计") + "；其独立资金池已在「资金分配与流向」就绪</span>" +
            '<div style="display:flex;gap:8px;margin-top:4px;">' +
              '<button type="button" class="pf-lg-btn pf-lg-btn--sm pf-lg-btn--primary" data-role="goto-transfers">查看本账本资金</button>' +
              '<button type="button" class="pf-lg-btn pf-lg-btn--sm" data-role="goto-rot">切到策略 A</button>' +
            "</div>" +
          "</div>"
        : isEmpty
          ? '<div class="pf-lg-empty"><strong>台账尚无流水记录</strong><span>系统采用不可变红冲账本：所有资金注入、高水位分流与买卖成交均在此留痕</span></div>'
          : activeTab === "trades"
            ? renderTradesTable(trades)
            : activeTab === "dividends"
              ? renderDividendsTable(divs)
              : renderTransfersTable(xfers);

      const undoToastHtml = lastUndoAction
        ? '<div class="pf-lg-undo-toast" role="status">' +
            "<span>✓ " + escapeHtml(lastUndoAction.summary) + "</span>" +
            '<div class="pf-lg-undo-actions">' +
              '<button type="button" class="pf-lg-undo-btn" data-role="undo-last">撤销本次操作</button>' +
              '<button type="button" class="pf-lg-undo-btn pf-lg-undo-btn--close" data-role="dismiss-undo" aria-label="关闭提示">✕</button>' +
            "</div>" +
          "</div>"
        : "";

      const curWin = (ov && ov.settlementWindow) || "normal";
      const winSwitchHtml = activeTab === "transfers" && !isEmpty
        ? '<span class="pf-lg-head-sep" aria-hidden="true"></span>' +
          '<span class="pf-lg-win-wrap" title="演示切换结算窗口：平时仅展示预估分流金额并锁定执行；季末窗解锁 B 分流；年末窗解锁 A/B 分流与削峰">' +
            "<span>模拟窗</span>" +
            '<span class="pf-lg-seg" role="group" aria-label="演示结算时间窗口">' +
              '<button type="button" class="pf-lg-seg-btn" data-win="normal" aria-pressed="' + (curWin === "normal") + '">平时</button>' +
              '<button type="button" class="pf-lg-seg-btn" data-win="quarter_end" aria-pressed="' + (curWin === "quarter_end") + '">季末</button>' +
              '<button type="button" class="pf-lg-seg-btn" data-win="year_end" aria-pressed="' + (curWin === "year_end") + '">年末</button>' +
            "</span>" +
          "</span>"
        : "";

      const CB = window.PPBModules && window.PPBModules.contextBar;
      const contextBarHtml = backContext && CB
        ? CB.renderBarHtml(backContext, {
            isAbs,
            defaultLabelExample: "← 返回工作台",
            defaultLabelAbstract: "← 返回工作台",
            defaultDoneText: "已核销待办"
          })
        : "";

      container.innerHTML =
        '<div class="pf-lg' + (fixedHeight ? " pf-lg--fixed" : "") + '" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="pf-lg-card">' +
            contextBarHtml +
            /* 唯一顶栏：三页签 + 摘要 + 演示窗口切换 + 06设置外链（单行定高，不换行变形） */
            '<div class="pf-lg-head">' +
              '<div class="pf-lg-tabs" role="tablist">' +
                '<button type="button" class="pf-lg-tab" data-ltab="transfers" aria-selected="' + (activeTab === "transfers") + '">' +
                  (isAbs ? "跨账本资金分配" : "资金分配与流向") + ' <span class="pf-lg-cnt">(' + allXfersCnt + ")</span>" +
                "</button>" +
                '<button type="button" class="pf-lg-tab" data-ltab="trades" aria-selected="' + (activeTab === "trades") + '">成交台账 <span class="pf-lg-cnt">(' + allTradesCnt + ")</span></button>" +
                '<button type="button" class="pf-lg-tab" data-ltab="dividends" aria-selected="' + (activeTab === "dividends") + '">股息分红 <span class="pf-lg-cnt">(' + allDivsCnt + ")</span></button>" +
              "</div>" +
              '<div class="pf-lg-head-right">' +
                headRightStats +
                winSwitchHtml +
              "</div>" +
            "</div>" +

            /* 主角区（仅资金分配页签） */
            renderFundingHub(ov) +

            /* 次级精简工具条 */
            '<div class="pf-lg-subbar">' +
              '<div class="pf-lg-subbar-left">' + subLeftHtml + "</div>" +
              '<div class="pf-lg-subbar-right">' +
                '<input type="search" class="pf-lg-search" data-role="search" placeholder="搜流水 / 批次 / 备注…" value="' + escapeHtml(query) + '" />' +
                subActionHtml +
                '<button type="button" class="pf-lg-btn pf-lg-btn--sm" data-role="export-csv" ' + (isBlank ? "disabled" : "") + ">CSV</button>" +
              "</div>" +
            "</div>" +

            '<div class="pf-lg-body-wrap">' +
              (isBlank ? "" : renderEntryForm(ov)) +
              '<div class="pf-lg-body">' + bodyHtml + "</div>" +
            "</div>" +
            undoToastHtml +
          "</div>" +
        "</div>";

      if (preserveScroll && savedScroll > 0) {
        const nb = container.querySelector(".pf-lg-body");
        if (nb) nb.scrollTop = savedScroll;
      }

      /* ===== 绑定事件 ===== */
      container.querySelectorAll("[data-ltab]").forEach((b) => {
        b.addEventListener("click", () => {
          activeTab = b.getAttribute("data-ltab");
          typeFilter = "all";
          entryOpen = false;
          entryError = "";
          confirmReverseId = null;
          render(false);
        });
      });

      container.querySelectorAll("[data-scope]").forEach((b) => {
        b.addEventListener("click", () => {
          scope = b.getAttribute("data-scope");
          entryOpen = false;
          confirmReverseId = null;
          render(false);
          if (opts.onScopeChange) opts.onScopeChange(scope);
        });
      });

      container.querySelectorAll("[data-tf]").forEach((b) => {
        b.addEventListener("click", () => { typeFilter = b.getAttribute("data-tf"); render(false); });
      });

      const backBtn = container.querySelector('[data-role="back-btn"]');
      if (backBtn) backBtn.addEventListener("click", () => { if (opts.onBack) opts.onBack(); });

      const jumpSet = container.querySelector('[data-role="jump-settings"]');
      if (jumpSet) jumpSet.addEventListener("click", () => { if (opts.onJumpSettings) opts.onJumpSettings(); });

      container.querySelectorAll("[data-win]").forEach((b) => {
        b.addEventListener("click", () => {
          if (store.setSettlementWindow) store.setSettlementWindow(b.getAttribute("data-win"));
        });
      });

      /* 外部结余金额实时试算（不重建 input，保焦点） */
      const extAmtInp = container.querySelector('[data-f="extAmt"]');
      if (extAmtInp) {
        extAmtInp.addEventListener("input", () => {
          extDraftAmt = Math.max(0, Number(extAmtInp.value) || 0);
          const slot = container.querySelector('[data-role="ext-preview"]');
          if (slot) slot.innerHTML = buildSplitPreviewHtml(store.previewExternalDeposit(extDraftAmt));
        });
      }
      const extNoteInp = container.querySelector('[data-f="extNote"]');
      if (extNoteInp) {
        extNoteInp.addEventListener("input", () => { extDraftNote = extNoteInp.value; });
      }

      /* 确认注入外部结余（带即时撤销条） */
      const doInject = container.querySelector('[data-role="do-inject"]');
      if (doInject) {
        doInject.addEventListener("click", () => {
          const res = store.recordExternalDeposit(extDraftAmt, "2026-12-01", extDraftNote);
          if (!res) return;
          extDraftNote = "";
          lastUndoAction = {
            batchId: res.batchId,
            summary: "已注入 ¥" + fmtMoney(res.amount) + "（A +¥" + fmtMoney(res.toA) + " · B +¥" + fmtMoney(res.toB) + " · C +¥" + fmtMoney(res.toC) + "），策略 A 月度决策「本期分入」已同步更新"
          };
          if (opts.onLedgerMutate) opts.onLedgerMutate(lastUndoAction.summary + "。");
          render(false);
        });
      }

      /* 一键执行高水位分流 / 削峰（带即时撤销条） */
      container.querySelectorAll("[data-run-shunt]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const kind = b.getAttribute("data-run-shunt");
          const res = store.recordHwmShunt(kind, "2026-12-01", "");
          if (!res || !res.ok) return;
          lastUndoAction = {
            batchId: res.batchId,
            summary: "已完成「" + res.preview.title + "」（分流 ¥" + fmtMoney(res.totalOut) + "），各账本现金池与高水位线已同步刷新"
          };
          if (opts.onLedgerMutate) opts.onLedgerMutate(lastUndoAction.summary + "。");
          render(false);
        });
      });

      /* 撤销最近一次注入 / 分流 */
      const undoBtn = container.querySelector('[data-role="undo-last"]');
      if (undoBtn) {
        undoBtn.addEventListener("click", () => {
          if (!lastUndoAction) return;
          const bid = lastUndoAction.batchId;
          lastUndoAction = null;
          if (store.reverseBatch) store.reverseBatch(bid);
          if (opts.onLedgerMutate) opts.onLedgerMutate("已撤销批次 " + bid + "，三账本现金池、高水位线与策略 A 本期分入已同步回退。");
          render(false);
        });
      }
      const dismissUndo = container.querySelector('[data-role="dismiss-undo"]');
      if (dismissUndo) dismissUndo.addEventListener("click", () => { lastUndoAction = null; render(true); });

      /* 点三账本卡片联动筛选下方流水 */
      container.querySelectorAll("[data-book-pick]").forEach((card) => {
        card.addEventListener("click", () => {
          const bk = card.getAttribute("data-book-pick");
          scope = scope === bk ? "all" : bk;
          render(false);
        });
      });

      const clearSc = container.querySelector('[data-role="clear-scope"]');
      if (clearSc) clearSc.addEventListener("click", () => { scope = "all"; render(false); });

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

      const openBond = container.querySelector('[data-role="open-bond"]');
      if (openBond) {
        openBond.addEventListener("click", () => {
          if (entryOpen && entryMode === "bond") {
            entryOpen = false;
          } else {
            entryOpen = true;
            entryMode = "bond";
            syncBondDraftForBook(scope !== "all" ? scope : "rotation", false);
          }
          entryError = "";
          render(true);
        });
      }

      const openEntry = container.querySelector('[data-role="open-entry"]');
      if (openEntry) {
        openEntry.addEventListener("click", () => {
          const targetMode = activeTab === "dividends" ? "dividend" : "transfer";
          if (entryOpen && entryMode === targetMode) {
            entryOpen = false;
          } else {
            entryOpen = true;
            entryMode = targetMode;
            if (targetMode === "dividend") {
              syncDivDraftForStrategy(scope !== "all" ? scope : "rotation");
            }
          }
          entryError = "";
          render(true);
        });
      }

      const closeEntry = container.querySelector('[data-role="close-entry"]');
      if (closeEntry) closeEntry.addEventListener("click", () => { entryOpen = false; entryError = ""; render(true); });

      /* 停泊债调配浮框内动态联动（切换所属账本 / 调配方向时实时刷新对应账本活期与停泊债余额） */
      if (activeTab === "transfers" && entryOpen && entryMode === "bond") {
        const bStratSel = container.querySelector('[data-f="bondStrategy"]');
        const bDirSel = container.querySelector('[data-f="bondDir"]');
        const bNameSel = container.querySelector('[data-f="bondName"]');
        const bFeeInp = container.querySelector('[data-f="bondFee"]');
        if (bStratSel) {
          bStratSel.addEventListener("change", () => {
            if (bNameSel) bondDraft.name = bNameSel.value;
            if (bFeeInp) bondDraft.fee = bFeeInp.value;
            syncBondDraftForBook(bStratSel.value, false);
            entryError = "";
            render(true);
          });
        }
        if (bDirSel) {
          bDirSel.addEventListener("change", () => {
            if (bNameSel) bondDraft.name = bNameSel.value;
            if (bFeeInp) bondDraft.fee = bFeeInp.value;
            bondDraft.dir = bDirSel.value;
            syncBondDraftForBook(bondDraft.strategyId, true);
            entryError = "";
            render(true);
          });
        }
      }

      /* 提现 / 划转 / 定向转入浮框内动态联动（切换类型或源账本时原地刷新合法源/目标并保留已填草稿） */
      if (activeTab === "transfers" && entryOpen && entryMode === "transfer") {
        const syncXferDraftInputs = () => {
          const amtEl = container.querySelector('[data-f="amount"]');
          const noteEl = container.querySelector('[data-f="note"]');
          if (amtEl) xferDraft.amount = amtEl.value;
          if (noteEl) xferDraft.note = noteEl.value;
        };
        container.querySelectorAll("[data-xtype]").forEach((btn) => {
          btn.addEventListener("click", () => {
            syncXferDraftInputs();
            xferDraft.type = btn.getAttribute("data-xtype");
            entryError = "";
            render(true);
          });
        });
        const fromSel = container.querySelector('[data-f="xferFrom"]');
        if (fromSel) {
          fromSel.addEventListener("change", () => {
            syncXferDraftInputs();
            xferDraft.fromId = fromSel.value;
            entryError = "";
            render(true);
          });
        }
        const toSel = container.querySelector('[data-f="xferTo"]');
        if (toSel) {
          toSel.addEventListener("change", () => {
            syncXferDraftInputs();
            xferDraft.toId = toSel.value;
            entryError = "";
            render(true);
          });
        }
      }

      /* 分红浮框内联动：切换归属策略或持仓速选自动带出代码/股数/DPS/免税预估；手改仍自动推算实到 */
      if (activeTab === "dividends" && entryOpen) {
        const dStratSel = container.querySelector('[data-f="strategyId"]');
        const dPresetSel = container.querySelector('[data-f="divPreset"]');
        if (dStratSel) {
          dStratSel.addEventListener("change", () => {
            syncDivDraftForStrategy(dStratSel.value);
            render(true);
          });
        }
        if (dPresetSel) {
          dPresetSel.addEventListener("change", () => {
            if (dPresetSel.value === "__custom__") {
              divDraft.presetKey = "__custom__";
              divDraft.name = "";
              divDraft.code = "";
              divDraft.shares = 0;
              divDraft.dps = 0;
              divDraft.tax = 0;
              divDraft.netAmt = 0;
              divDraft.taxHint = "手动录入标的与分红金额";
            } else {
              syncDivDraftForStrategy(divDraft.strategyId, dPresetSel.value);
            }
            render(true);
          });
        }
        const recalcDiv = () => {
          const sh = Number((container.querySelector('[data-f="shares"]') || {}).value) || 0;
          const dps = Number((container.querySelector('[data-f="dps"]') || {}).value) || 0;
          const tax = Number((container.querySelector('[data-f="tax"]') || {}).value) || 0;
          const netEl = container.querySelector('[data-f="netAmt"]');
          if (netEl && sh > 0 && dps > 0) {
            netEl.value = Math.max(0, Number((sh * dps - tax).toFixed(2)));
          }
        };
        ["shares", "dps", "tax"].forEach((k) => {
          const el = container.querySelector('[data-f="' + k + '"]');
          if (el) el.addEventListener("input", recalcDiv);
        });
      }

      const saveEntry = container.querySelector('[data-role="save-entry"]');
      if (saveEntry) {
        saveEntry.addEventListener("click", () => {
          const val = (k) => { const el = container.querySelector('[data-f="' + k + '"]'); return el ? el.value : ""; };
          entryError = "";
          if (activeTab === "dividends") {
            store.recordDividend({
              strategyId: val("strategyId"), name: val("name"), code: val("code"),
              shares: val("shares"), dps: val("dps"), netAmt: val("netAmt"), tax: val("tax")
            });
            if (opts.onLedgerMutate) opts.onLedgerMutate("已记录股息分红并同步更新对应策略现金池（策略 A 月度决策已自动刷新）。");
          } else if (activeTab === "transfers" && entryMode === "bond") {
            const sid = val("bondStrategy") || "rotation";
            const dir = val("bondDir") || "redeem";
            const name = val("bondName") || "低波债券 A";
            const amt = Math.max(0, Number(val("bondAmt")) || 0);
            const fee = Math.max(0, Number(val("bondFee")) || 0);
            const curOv = store.getFundingOverview ? store.getFundingOverview() : null;
            const curBook = curOv && curOv.books ? curOv.books[sid] : null;
            if (amt <= 0) { entryError = "请输入大于 0 的调配金额"; render(true); return; }
            if (dir === "redeem" && curBook && amt > curBook.parkingMv + 0.01) {
              entryError = "超出当前停泊债余额（¥" + fmtMoney(curBook.parkingMv) + "）";
              render(true);
              return;
            }
            if (dir === "park" && curBook && amt + fee > curBook.liquidCash + 0.01) {
              entryError = "超出当前可用活期余额（¥" + fmtMoney(curBook.liquidCash) + "）";
              render(true);
              return;
            }
            store.recordBondTransfer({ date: "2026-12-01", strategyId: sid, dir, name, amount: amt, fee });
            if (opts.onLedgerMutate) {
              opts.onLedgerMutate(
                "已记录停泊债" + (dir === "redeem" ? "变现" : "转入") + "「" + name + "」¥" + fmtMoney(amt) +
                "（手续费 ¥" + fmtFee(fee) + "），策略活期现金与持仓已同步刷新。"
              );
            }
          } else if (activeTab === "transfers") {
            const xType = xferDraft.type || "withdraw";
            const amtVal = val("amount");
            const noteVal = val("note");
            xferDraft.amount = amtVal;
            xferDraft.note = noteVal;
            const payload = xType === "deposit"
              ? { type: "deposit", strategyId: val("xferTo") || xferDraft.toId || "dividend", amount: amtVal, note: noteVal }
              : xType === "withdraw"
                ? { type: "withdraw", strategyId: val("xferFrom") || xferDraft.fromId || "rotation", amount: amtVal, note: noteVal }
                : {
                    type: "transfer",
                    strategyId: val("xferFrom") || xferDraft.fromId || "rotation",
                    toStrategyId: val("xferTo") || xferDraft.toId || "dividend",
                    amount: amtVal,
                    note: noteVal
                  };
            const res = store.addTransfer(payload);
            if (res && !res.ok) { entryError = res.reason; render(true); return; }
            xferDraft.note = "";
            const actName = xType === "withdraw" ? "外部提现" : xType === "transfer" ? "跨账本划转" : "单账本定向转入";
            if (opts.onLedgerMutate) opts.onLedgerMutate("已记录「" + actName + "」¥" + fmtMoney(Number(amtVal) || 0) + "，对应账本现金池与高水位已同步更新。");
          }
          entryOpen = false;
          render(false);
        });
      }

      const csvBtn = container.querySelector('[data-role="export-csv"]');
      if (csvBtn) csvBtn.addEventListener("click", exportCsv);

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
          const origTrade = activeTab === "trades"
            ? store.getTrades("all", {}).find((t) => t.id === id) || null
            : null;
          const ok = store.reverseEntry(activeTab, id);
          if (ok && opts.onReverseEntry) opts.onReverseEntry({ kind: activeTab, id, origTrade });
          if (opts.onLedgerMutate) opts.onLedgerMutate("已撤销/红冲流水 " + id + "（同批资金已同步回退）。");
          render(true);
        });
      });

      /* 同批次多行联动悬停高亮（原子切分/分流视觉成组） */
      const tbody = container.querySelector(".pf-lg-table tbody");
      if (tbody && activeTab === "transfers") {
        let hoveredBatch = "";
        const setBatchHover = (bid) => {
          if (hoveredBatch === bid) return;
          if (hoveredBatch) {
            tbody.querySelectorAll('tr[data-batch="' + hoveredBatch + '"]').forEach((r) => r.classList.remove("is-batch-hover"));
          }
          hoveredBatch = bid || "";
          if (hoveredBatch) {
            tbody.querySelectorAll('tr[data-batch="' + hoveredBatch + '"]').forEach((r) => r.classList.add("is-batch-hover"));
          }
        };
        tbody.addEventListener("mouseover", (e) => {
          const tr = e.target && e.target.closest ? e.target.closest("tr[data-batch]") : null;
          setBatchHover(tr ? tr.getAttribute("data-batch") : "");
        });
        tbody.addEventListener("mouseleave", () => setBatchHover(""));
      }
    }

    render(false);

    return {
      setScope(nextScope) {
        scope = nextScope || "all";
        render(false);
      },
      setTab(tab) {
        if (["transfers", "trades", "dividends"].includes(tab)) {
          activeTab = tab;
          typeFilter = "all";
          entryOpen = false;
          render(false);
        }
      },
      openFundingEntry() {
        activeTab = "transfers";
        typeFilter = "all";
        entryOpen = false;
        render(false);
        const inp = container.querySelector('[data-f="extAmt"]');
        if (inp) { inp.focus(); inp.select(); }
      },
      openBondEntry(targetScope) {
        activeTab = "transfers";
        scope = targetScope || "rotation";
        typeFilter = "all";
        entryOpen = true;
        entryMode = "bond";
        entryError = "";
        syncBondDraftForBook(scope !== "all" ? scope : "rotation", false);
        render(false);
      },
      openDividendEntry(targetScope) {
        activeTab = "dividends";
        scope = targetScope || "all";
        typeFilter = "all";
        entryOpen = true;
        entryMode = "dividend";
        entryError = "";
        syncDivDraftForStrategy(scope !== "all" ? scope : "rotation");
        render(false);
      },
      setQuery(q) {
        query = String(q || "");
        render(false);
      },
      setBackContext(ctx) {
        backContext = ctx || null;
        render(true);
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

/* 01 节奏与资金预算核算带（Budget Bar）· 单一事实源组件
 * 暴露：window.PPBModules.decisionBudgetBar.mount(container, options)
 * 职责：
 * - 顶行日期节奏 + 活期现金缺口自动提醒（当计划投入 > 立即可买活期现金时自动亮起并给「记赎回」入口）+ 全局参数外链 06；
 * - 紧凑 2 行资金核算矩阵：支持手填「本期新增资金」、「+分红」悬浮补录、以及待配现金池「活期 + 债券」双层拆解与「调配」悬浮条。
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
    let activePop = null; // null | "bond"
    let bondDir = "redeem"; // redeem | park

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
      setVal("cashflowVal", isEmpty ? "—" : ("¥" + fmtMoney(data.cashflow)));
      setVal("prevReturn", isEmpty ? "—" : fmtMoney(data.prevReturn));
      setVal("idleCash", isEmpty ? "—" : fmtMoney(data.idleCash));
      setVal("bondTag", !isEmpty && data.bondCash > 0 ? ("债" + fmtMoney(data.bondCash)) : "");
      setVal("budget", isEmpty ? "—" : ("¥" + fmtMoney(data.budget)));
      setVal("actual", isEmpty ? "—" : ("¥" + fmtMoney(data.actualInvest)));
      setVal("sigN", isEmpty ? "—" : (data.excludedCount > 0 ? (data.includedCount + "/" + data.signalCount) : String(data.signalCount)));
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

      /* 同步更新顶行流动性缺口胶囊（无需重建 input） */
      const gapSlot = container.querySelector('[data-role="gap-slot"]');
      if (gapSlot) {
        gapSlot.innerHTML = buildLiquidityPillHtml(isEmpty);
        bindGapPillBtn();
      }
      /* 同步总账同步/试算标记（无需重建 input） */
      const cfTag = container.querySelector('[data-role="cf-sync-slot"]');
      if (cfTag) {
        cfTag.innerHTML = buildCashflowSyncHtml(isEmpty);
        bindCashflowSyncBtns();
      }
    }

    function buildCashflowSyncHtml(isEmpty) {
      if (isEmpty || !data || !data.ledgerSynced) return "";
      return '<button type="button" class="dc-bd-mini-btn dc-bd-mini-btn--sync" data-role="open-funding" title="严格只读同步「资金台账」本周期分给策略 A 的到账金额，杜绝账本不一致；若需追加资金请前往资金台账统一注入">去注入 ↗</button>';
    }

    function bindCashflowSyncBtns() {
      const rBtn = container.querySelector('[data-role="reset-cf"]');
      if (rBtn) rBtn.addEventListener("click", () => { if (opts.onResetCashflow) opts.onResetCashflow(); });
      const fBtn = container.querySelector('[data-role="open-funding"]');
      if (fBtn) fBtn.addEventListener("click", () => { if (opts.onOpenFunding) opts.onOpenFunding(); });
    }

    function buildLiquidityPillHtml(isEmpty) {
      if (isEmpty || !data || data.signalCount === 0) return "";
      if (data.cashGap > 0) {
        const hasBond = data.bondCash > 0;
        const msg = hasBond
          ? ("活期现金差 <strong>¥" + fmtMoney(data.cashGap) + "</strong> · 需提前变现债券")
          : ("活期现金差 <strong>¥" + fmtMoney(data.cashGap) + "</strong> · 请补足资金");
        const canJumpBond = hasBond && typeof opts.onOpenBondLedger === "function";
        return canJumpBond
          ? '<button type="button" class="dc-bd-t2" style="cursor:pointer;" data-done="false" data-role="jump-bond-ledger" title="立即可买活期现金 ¥' + fmtMoney(data.availLiquidCash) + '，停泊债券 ¥' + fmtMoney(data.bondCash) + '；点击前往「资金台账 → 停泊债调配」变现">' +
              "<span>" + msg + " ↗</span>" +
            "</button>"
          : '<span class="dc-bd-t2" data-done="false" title="立即可买活期现金 ¥' + fmtMoney(data.availLiquidCash) + '（含本期分入 + 池内活期 + 已确认止损/分红），停泊债券 ¥' + fmtMoney(data.bondCash) + '">' +
              "<span>" + msg + "</span>" +
            "</span>";
      }
      if ((data.bondLogs && data.bondLogs.length > 0) || data.phase === "prep_remind") {
        return (
          '<span class="dc-bd-t2" data-done="true" title="立即可买活期现金 ¥' + fmtMoney(data.availLiquidCash) + '，已覆盖本期计划投入">' +
            "<span>✓ 活期现金（¥" + fmtMoney(data.availLiquidCash) + "）已覆盖本期投入</span>" +
          "</span>"
        );
      }
      return "";
    }

    function bindGapPillBtn() {
      const jb = container.querySelector('[data-role="jump-bond-ledger"]');
      if (jb) {
        jb.addEventListener("click", () => {
          if (opts.onOpenBondLedger) opts.onOpenBondLedger();
        });
      }
      const qr = container.querySelector('[data-role="quick-redeem"]');
      if (qr) {
        qr.addEventListener("click", () => {
          bondDir = "redeem";
          activePop = activePop === "bond" ? null : "bond";
          render();
        });
      }
    }

    function render() {
      if (!data) {
        container.innerHTML = "";
        return;
      }
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";

      const backDone = Boolean(backContext && backContext.done);
      const backGuideHtml = backContext && backContext.guideText
        ? (backDone
            ? '<span class="dc-bd-guide dc-bd-guide--done" title="' + escapeHtml(backContext.doneText || "已完成并自动核销工作台待办") + '">✓ ' + escapeHtml(backContext.doneText || "已核销工作台待办") + "</span>"
            : '<span class="dc-bd-guide" title="' + escapeHtml(backContext.guideText) + '（悬停可暂停滚动）">' +
                '<span class="dc-bd-guide__tag">指引</span>' +
                '<span class="dc-bd-guide__view"><span class="dc-bd-guide__rail"><span>' + escapeHtml(backContext.guideText) + '</span><span aria-hidden="true">' + escapeHtml(backContext.guideText) + "</span></span></span>" +
              "</span>")
        : "";
      const backHtml = backContext
        ? '<button type="button" class="dc-bd-back' + (backDone ? " dc-bd-back--done" : "") + '" data-role="back-btn">' +
            escapeHtml(isAbs ? (backContext.labelAbstract || "← 返回来源页") : (backContext.labelExample || "← 返回工作台")) +
          "</button>" + backGuideHtml + '<span class="dc-bd-sep"></span>'
        : "";

      const formulaTip =
        "演示算式：本期预算 = 本期新增(" + fmtMoney(data.cashflow) + ") + 结转释放(" + fmtMoney(data.poolRelease) + ") = " + fmtMoney(data.budget) +
        "；计划投入 = 预算 × 仓位系数(" + data.posCoef.toFixed(2) + ")" +
        (data.cashSafetyCap ? ("；含 99% 现金安全帽 ¥" + fmtMoney(data.cashSafetyCap)) : "") +
        (data.pendingExitEstProceeds > 0 ? ("（含待平仓预计回款 ¥" + fmtMoney(data.pendingExitEstProceeds) + "）") : "") +
        "（实际规则由后端策略服务下发）。";

      const returnTip =
        "含退出回流 ¥" + fmtMoney(data.exitReturnTotal || 0) +
        " + 期间分红 ¥" + fmtMoney(data.dividendTotal || 0) +
        "（所有策略分红统一在「资金台账 → 股息分红」录入，避免重复记账）。";

      const idleTip =
        "待配现金池总计 ¥" + fmtMoney(data.idleCash) +
        " = 活期现金 ¥" + fmtMoney(data.liquidCash) + "（立即可买）+ 停泊债券 ¥" + fmtMoney(data.bondCash) + "（停泊债变现与转入统一在「资金台账 → 停泊债调配」操作）。";

      let bondPopHtml = "";
      if (activePop === "bond" && !isEmpty && !data.committed) {
        const defAmt = bondDir === "redeem"
          ? Math.max(100, Math.min(data.bondCash, data.cashGap > 0 ? data.cashGap : data.bondCash))
          : Math.max(100, Math.min(data.liquidCash, 2000));
        const maxAmt = bondDir === "redeem" ? data.bondCash : data.liquidCash;
        bondPopHtml =
          '<div class="dc-bd-div-pop dc-bd-div-pop--bond" data-role="bond-pop">' +
            '<div class="dc-bd-pop-head">' +
              '<span class="dc-bd-pop-badge">现金池调配</span>' +
              '<span class="dc-bd-pop-meta">当前活期 ¥' + fmtMoney(data.liquidCash) + " · 停泊债券 ¥" + fmtMoney(data.bondCash) + "</span>" +
            "</div>" +
            '<div class="dc-bd-pop-row">' +
              '<label class="dc-bd-pop-field"><span>调配方向</span><select data-role="bond-dir">' +
                '<option value="redeem" ' + (bondDir === "redeem" ? "selected" : "") + ">债券变现 → 活期</option>" +
                '<option value="park" ' + (bondDir === "park" ? "selected" : "") + ">活期转入 → 停泊债券</option>" +
              "</select></label>" +
              '<label class="dc-bd-pop-field"><span>停泊标的</span><select data-role="bond-name">' +
                '<option value="低波债券 A">低波债券 A</option>' +
                '<option value="国债指数 B">国债指数 B</option>' +
                '<option value="货币增强 C">货币增强 C</option>' +
              "</select></label>" +
              '<label class="dc-bd-pop-field"><span>调配金额 (¥)</span>' +
                '<input type="number" step="100" min="0" max="' + maxAmt + '" value="' + (maxAmt > 0 ? defAmt : 0) + '" data-role="bond-amt" />' +
              "</label>" +
              '<label class="dc-bd-pop-field"><span>手续费 (¥)</span>' +
                '<input type="number" step="0.1" min="0" value="0.20" style="width:62px;" data-role="bond-fee" />' +
              "</label>" +
              '<button type="button" class="dc-bd-div-submit" data-role="bond-save" ' + (maxAmt <= 0 ? "disabled" : "") + ">确认记账</button>" +
              '<button type="button" class="dc-bd-div-cancel" data-role="pop-cancel">取消</button>' +
            "</div>" +
          "</div>";
      }

      let backfillPopHtml = "";
      if (activePop === "backfill" && !isEmpty && !data.committed) {
        const curYm = data.backfillMonth || "2026-11";
        const curExec = data.backfillMonth ? data.execDate : "2026-11-02";
        backfillPopHtml =
          '<div class="dc-bd-div-pop dc-bd-div-pop--backfill" data-role="backfill-pop">' +
            '<div class="dc-bd-pop-head">' +
              '<span class="dc-bd-pop-badge">补建仓 · 指定月份</span>' +
              '<span class="dc-bd-pop-meta">用于漏月补建或历史月核对（选择月份后自动推算月末决策日与批次号）</span>' +
            "</div>" +
            '<div class="dc-bd-pop-row">' +
              '<label class="dc-bd-pop-field"><span>目标月份</span>' +
                '<select data-role="bf-month">' +
                  '<option value="2026-11" ' + (curYm === "2026-11" ? "selected" : "") + '>2026-11（上月补建）</option>' +
                  '<option value="2026-10" ' + (curYm === "2026-10" ? "selected" : "") + '>2026-10（补建）</option>' +
                  '<option value="2026-09" ' + (curYm === "2026-09" ? "selected" : "") + '>2026-09（补建）</option>' +
                "</select>" +
              "</label>" +
              '<label class="dc-bd-pop-field"><span>成交回填日</span>' +
                '<input type="date" value="' + escapeHtml(curExec) + '" data-role="bf-exec-date" />' +
              "</label>" +
              '<button type="button" class="dc-bd-div-submit" data-role="bf-apply">切换至补建月</button>' +
              (data.backfillMonth ? '<button type="button" class="dc-bd-div-cancel" data-role="bf-reset">恢复当期</button>' : "") +
              '<button type="button" class="dc-bd-div-cancel" data-role="pop-cancel">取消</button>' +
            "</div>" +
          "</div>";
      }

      const sigText = isEmpty
        ? "—"
        : (data.excludedCount > 0 ? (data.includedCount + "/" + data.signalCount) : String(data.signalCount));

      const backfillPillHtml = !isEmpty && data.backfillMonth
        ? '<span class="dc-bd-bf-tag">补建仓 · ' + escapeHtml(data.backfillMonth) +
            (!data.committed ? '<button type="button" class="dc-bd-bf-x" data-role="bf-reset-inline" title="恢复当期月份">×</button>' : "") +
          "</span>"
        : "";

      const pendingExitHintHtml = !isEmpty && data.pendingExitEstProceeds > 0 && !data.committed
        ? '<span class="dc-bd-cap-hint" title="含未确认风控平仓预计回款 ¥' + fmtMoney(data.pendingExitEstProceeds) + '，并按 99% 现金安全帽防超买">含待平回款 ¥' + fmtMoney(data.pendingExitEstProceeds) + " · 99%帽</span>"
        : "";

      container.innerHTML =
        '<div class="dc-bd" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="dc-bd-top">' +
            '<div class="dc-bd-left">' +
              backHtml +
              '<span class="dc-bd-title">' + (isAbs ? "周期配额决策" : "本期配置决策") + "</span>" +
              backfillPillHtml +
              '<span class="dc-bd-sep"></span>' +
              '<span class="dc-bd-meta">决策日 <strong>' + (isEmpty ? "—" : data.decisionDate) + "</strong></span>" +
              '<span class="dc-bd-meta">· 执行日 <strong>' + (isEmpty ? "—" : data.execDate) + "</strong></span>" +
              '<span data-role="gap-slot">' + buildLiquidityPillHtml(isEmpty) + "</span>" +
            "</div>" +
            '<div class="dc-bd-right">' +
              pendingExitHintHtml +
              (!isEmpty && !data.committed
                ? '<button type="button" class="dc-bd-rule-btn" data-role="open-backfill" title="切换至历史漏建月份执行补建仓">' + (data.backfillMonth ? "切换补建月" : "补建仓") + "</button>"
                : "") +
            "</div>" +
          "</div>" +

          '<div class="dc-bd-grid">' +
            (data.ledgerSynced
              ? '<div class="dc-bd-cell dc-bd-cell--locked" title="来自「资金台账」统一分配给策略 A 的本周期到账资金（只读锁账；外部注入请在资金台账操作）">' +
                  '<span class="dc-bd-k">本期分入</span>' +
                  '<span class="dc-bd-v-wrap">' +
                    '<span class="dc-bd-v" data-val="cashflowVal">' + (isEmpty ? "—" : ("¥" + fmtMoney(data.cashflow))) + "</span>" +
                  "</span>" +
                "</div>"
              : '<div class="dc-bd-cell dc-bd-cell--input" title="手填项：本期新增投入资金，修改后全表实时重算">' +
                  '<span class="dc-bd-k">本期新增</span>' +
                  '<input type="number" step="1000" min="0" class="dc-bd-input" data-role="cashflow-input" value="' + (isEmpty ? 0 : data.cashflow) + '" ' + (isEmpty || data.committed ? "disabled" : "") + " />" +
                "</div>") +
            '<div class="dc-bd-cell" title="' + escapeHtml(returnTip) + '">' +
              '<span class="dc-bd-k">' + (isAbs ? "退出 / 分红 ⓘ" : "上月止损/分红回流 ⓘ") + "</span>" +
              '<span class="dc-bd-v-wrap">' +
                '<span class="dc-bd-v" data-val="prevReturn">' + (isEmpty ? "—" : fmtMoney(data.prevReturn)) + "</span>" +
              "</span>" +
            "</div>" +
            '<div class="dc-bd-cell" title="' + escapeHtml(idleTip) + '">' +
              '<span class="dc-bd-k">' + (isAbs ? "闲置现金池 ⓘ" : "待配现金池 ⓘ") + "</span>" +
              '<span class="dc-bd-v-wrap">' +
                '<span class="dc-bd-v" data-val="idleCash">' + (isEmpty ? "—" : fmtMoney(data.idleCash)) + "</span>" +
                (!isEmpty && data.bondCash > 0 ? '<span class="dc-bd-sub-tag" data-val="bondTag">债' + fmtMoney(data.bondCash) + "</span>" : '<span class="dc-bd-sub-tag" data-val="bondTag"></span>') +
              "</span>" +
            "</div>" +
            '<div class="dc-bd-cell dc-bd-cell--key" title="' + escapeHtml(formulaTip) + '">' +
              '<span class="dc-bd-k">本期预算 ⓘ</span>' +
              '<span class="dc-bd-v dc-bd-v--strong" data-val="budget">' + (isEmpty ? "—" : ("¥" + fmtMoney(data.budget))) + "</span>" +
            "</div>" +
            '<div class="dc-bd-cell dc-bd-cell--key" title="' + escapeHtml(formulaTip) + '">' +
              '<span class="dc-bd-k">' + (isAbs ? "调节后实投" : "计划投入") + "</span>" +
              '<span class="dc-bd-v dc-bd-v--strong" data-val="actual">' + (isEmpty ? "—" : ("¥" + fmtMoney(data.actualInvest))) + "</span>" +
            "</div>" +

            '<div class="dc-bd-cell">' +
              '<span class="dc-bd-k">' + (isAbs ? "执行分组数 N" : "勾选/入选赛道") + "</span>" +
              '<span class="dc-bd-v" data-val="sigN">' + sigText + "</span>" +
            "</div>" +
            '<div class="dc-bd-cell">' +
              '<span class="dc-bd-k">' + (isAbs ? "基准参考" : "目标波动率") + "</span>" +
              '<span class="dc-bd-v ' + (data.refMetric === null ? "dc-bd-v--muted" : "") + '" data-val="refMetric">' + (isEmpty ? "—" : (data.refMetric === null ? "待校准" : fmtPct(data.refMetric, 1))) + "</span>" +
            "</div>" +
            '<div class="dc-bd-cell">' +
              '<span class="dc-bd-k">' + (isAbs ? "当前波动参考" : "当前波动率") + "</span>" +
              '<span class="dc-bd-v" data-val="curMetric">' + (isEmpty || data.curMetric === null ? "—" : fmtPct(data.curMetric, 1)) + "</span>" +
            "</div>" +
            '<div class="dc-bd-cell">' +
              '<span class="dc-bd-k">' + (isAbs ? "仓位系数" : "缩放系数") + "</span>" +
              '<span class="dc-bd-v ' + (!isEmpty && data.posCoef < 0.99 ? "dc-bd-v--warn" : "") + '" data-val="posCoef">' + (isEmpty ? "—" : data.posCoef.toFixed(2)) + "</span>" +
            "</div>" +
            '<div class="dc-bd-cell">' +
              '<span class="dc-bd-k">' + (isAbs ? "动态调节系数" : "胜率系数") + "</span>" +
              '<span class="dc-bd-v ' + (!isEmpty && data.adjCoef < 0.99 ? "dc-bd-v--warn" : "") + '" data-val="adjCoef">' + (isEmpty ? "—" : data.adjCoef.toFixed(2)) + "</span>" +
            "</div>" +
          "</div>" +
          bondPopHtml +
          backfillPopHtml +
        "</div>";

      const backBtn = container.querySelector('[data-role="back-btn"]');
      if (backBtn) backBtn.addEventListener("click", () => { if (opts.onBack) opts.onBack(); });

      const ruleBtn = container.querySelector('[data-role="jump-settings"]');
      if (ruleBtn) ruleBtn.addEventListener("click", () => { if (opts.onJumpSettings) opts.onJumpSettings(); });

      bindGapPillBtn();
      bindCashflowSyncBtns();

      const openDivLedger = container.querySelector('[data-role="open-div-ledger"]');
      if (openDivLedger) {
        openDivLedger.addEventListener("click", () => {
          if (opts.onOpenDividendLedger) opts.onOpenDividendLedger();
        });
      }

      const openBondBtn = container.querySelector('[data-role="open-bond"]');
      if (openBondBtn) {
        openBondBtn.addEventListener("click", () => {
          bondDir = data.cashGap > 0 && data.bondCash > 0 ? "redeem" : (data.bondCash > 0 ? "redeem" : "park");
          activePop = activePop === "bond" ? null : "bond";
          render();
        });
      }

      const bondDirSel = container.querySelector('[data-role="bond-dir"]');
      if (bondDirSel) {
        bondDirSel.addEventListener("change", () => {
          bondDir = bondDirSel.value;
          render();
        });
      }

      const bondSave = container.querySelector('[data-role="bond-save"]');
      if (bondSave) {
        bondSave.addEventListener("click", () => {
          const nameEl = container.querySelector('[data-role="bond-name"]');
          const amtEl = container.querySelector('[data-role="bond-amt"]');
          const feeEl = container.querySelector('[data-role="bond-fee"]');
          const amt = Number(amtEl && amtEl.value);
          const fee = Math.max(0, Number(feeEl && feeEl.value) || 0);
          if (amt > 0) {
            activePop = null;
            if (bondDir === "redeem" && opts.onRedeemBond) {
              opts.onRedeemBond(nameEl ? nameEl.value : "低波债券 A", amt, fee);
            } else if (bondDir === "park" && opts.onParkToBond) {
              opts.onParkToBond(nameEl ? nameEl.value : "低波债券 A", amt, fee);
            }
          }
        });
      }

      const openBfBtn = container.querySelector('[data-role="open-backfill"]');
      if (openBfBtn) {
        openBfBtn.addEventListener("click", () => {
          activePop = activePop === "backfill" ? null : "backfill";
          render();
        });
      }

      const bfMonthSel = container.querySelector('[data-role="bf-month"]');
      const bfDateInp = container.querySelector('[data-role="bf-exec-date"]');
      if (bfMonthSel && bfDateInp) {
        bfMonthSel.addEventListener("change", () => {
          bfDateInp.value = bfMonthSel.value + "-02";
        });
      }

      const bfApply = container.querySelector('[data-role="bf-apply"]');
      if (bfApply) {
        bfApply.addEventListener("click", () => {
          const ym = bfMonthSel ? bfMonthSel.value : "2026-11";
          const ed = bfDateInp ? bfDateInp.value : (ym + "-02");
          activePop = null;
          if (opts.onSetBackfillMonth) opts.onSetBackfillMonth(ym, ed);
        });
      }

      container.querySelectorAll('[data-role="bf-reset"], [data-role="bf-reset-inline"]').forEach((b) => {
        b.addEventListener("click", () => {
          activePop = null;
          if (opts.onClearBackfillMonth) opts.onClearBackfillMonth();
        });
      });

      container.querySelectorAll('[data-role="pop-cancel"]').forEach((b) => {
        b.addEventListener("click", () => {
          activePop = null;
          render();
        });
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
      openBondPopover() {
        if (!data || mode === "empty" || data.committed) return;
        bondDir = data.bondCash > 0 ? "redeem" : "park";
        activePop = "bond";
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

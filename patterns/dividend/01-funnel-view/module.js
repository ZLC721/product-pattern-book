/* 策略 C · 永续红利（今日监测 & 年度目标池）· 单一事实源组件
 * 暴露：window.PPBModules.dividendFunnelView.mount(container, options)
 * 设计理念：
 * - 极简双页签（今日监测 / 年度目标池），空间稳态零跳动，无多余跳转与底部日志条；
 * - 「今日监测」100% 纯净日常买点监控：建议挂单卡（确认成交 / 作废均在原按钮位就地切换为状态+撤销，卡片信息与高度纹丝不动）+ 9 列对齐监测表；
 * - 「年度目标池（5 月）」承接年度体检、特许权人工核验与除名清仓（待清仓行置顶，原行内填写卖出价并原地完成清仓/撤销，极端多只除名也能从容展示）。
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

  function fmtMoney(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return Math.round(v).toLocaleString("zh-CN");
  }

  function mount(container, options) {
    const opts = options || {};
    const store = opts.store;
    let activeTab = opts.activeTab === "annual" ? "annual" : "l3"; // l3（今日监测） | annual（年度目标池）
    let monitorFilter = "actionable"; // actionable（默认仅看达买点/受限） | all（全部目标池）
    let backContext = opts.backContext || null;
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal"; // normal | stale | empty

    function renderBuyHero(d) {
      if (!d.canBuyToday || !d.topOrder) {
        const reason = d.cashPool < d.params.l3MinCashYuan
          ? ("红利待投池 ¥" + fmtMoney(d.cashPool) + " 未达起买线 ¥" + fmtMoney(d.params.l3MinCashYuan) + "，继续蓄水等待")
          : d.monthlyBuysUsed >= d.params.l3MonthlyCap
            ? ("本月已完成 " + d.monthlyBuysUsed + " / " + d.params.l3MonthlyCap + " 笔买单，触发月度节流")
            : "目标标的池今日无达买点标的，安心收息零操作";
        return (
          '<div class="dv-hero dv-hero--calm">' +
            "<span><strong>✓ 今日无需买入</strong> · " + escapeHtml(reason) + "</span>" +
          "</div>"
        );
      }

      const o = d.topOrder;
      const dec = d.todayDecision;
      const isBought = Boolean(dec && dec.kind === "bought");
      const isVoided = Boolean(dec && dec.kind === "voided");
      const lockedAttr = (isBought || isVoided) ? " disabled" : "";

      const qtrItem = o.qtrWarn
        ? '<li><span class="dv-rnum">3</span><span class="dv-warn-txt">⚠ 最新季报净利 ' + o.qtrProfitYoY.toFixed(1) + "%（建议核对分红持续性）</span></li>"
        : '<li><span class="dv-rnum">3</span><span>最新季报净利 <strong>' + (o.qtrProfitYoY >= 0 ? "+" : "") + o.qtrProfitYoY.toFixed(1) + "%</strong>（盈利稳定）</span></li>";

      const actionBtnsHtml = isBought
        ? '<span class="dv-done-badge dv-done-badge--ok" data-role="order-status">✓ 已成交</span>' +
          '<button type="button" class="dv-btn-ghost" data-role="undo-buy">撤销</button>'
        : isVoided
          ? '<span class="dv-done-badge dv-done-badge--muted" data-role="order-status">已作废</span>' +
            '<button type="button" class="dv-btn-ghost" data-role="undo-void">撤销</button>'
          : '<button type="button" class="dv-btn-ghost" data-role="void-order" title="次日盘中未触及限价时标记作废">未成交作废</button>' +
            '<button type="button" class="dv-btn-primary" data-role="exec-order">确认成交并入账</button>';

      const secondReason = o.isManualOverride
        ? '<li><span class="dv-rnum">2</span><span>主观改选自达买点池 · 赛道占比 <strong>' + escapeHtml(o.track) + " " + o.trackPct.toFixed(1) + "%</strong>（规则原推：" + escapeHtml(o.rulePickName) + "）</span></li>"
        : '<li><span class="dv-rnum">2</span><span>赛道占比最低（<strong>' + escapeHtml(o.track) + " " + o.trackPct.toFixed(1) + "%</strong>），优先补均衡</span></li>";

      const titleBadge = o.isManualOverride
        ? '<span class="dv-pill dv-pill--cool">主观改选</span>'
        : '<span class="dv-pill dv-pill--top">今日建议挂单</span>';

      const resetPickBtn = (o.isManualOverride && !isBought && !isVoided)
        ? '<button type="button" class="dv-link-reset" data-role="reset-pick">恢复规则推荐</button>'
        : "";

      return (
        '<div class="dv-hero" data-role="top-order-strip" data-state="' + (isBought ? "bought" : isVoided ? "voided" : "ready") + '">' +
          '<div class="dv-hero-col">' +
            '<div class="dv-hero-title-row">' +
              titleBadge +
              '<span class="dv-hero-name">' + escapeHtml(o.name) + "</span>" +
              '<span class="dv-code">' + escapeHtml(o.code) + "</span>" +
              '<span class="dv-pill dv-pill--muted">' + escapeHtml(o.track) + "</span>" +
              resetPickBtn +
            "</div>" +
            '<ul class="dv-reasons">' +
              '<li><span class="dv-rnum">1</span><span>股息率 <strong>' + o.yieldPct.toFixed(2) + "%</strong>（超门槛 <strong>+" + o.excessPct.toFixed(2) + "%</strong> · 5年分位 <strong>" + o.histPctile + "%</strong>）</span></li>" +
              secondReason +
              qtrItem +
            "</ul>" +
          "</div>" +

          '<div class="dv-hero-col dv-hero-col--right">' +
            '<div class="dv-calc-blocks" title="' + escapeHtml(o.capNote) + '">' +
              '<div class="dv-calc-box" title="活期 ¥' + fmtMoney(d.liquidCash) + " + 停泊债 ¥" + fmtMoney(d.parkingCash) + '"><span class="dv-calc-k">' + (d.parkingCash > 0 ? "待投池(活+债)" : "红利待投池") + '</span><span class="dv-calc-v">¥' + fmtMoney(d.cashPool) + "</span></div>" +
              '<div class="dv-calc-box"><span class="dv-calc-k">' + (o.wasCapTruncated ? "单笔预算(上限截断)" : "单笔预算") + '</span><span class="dv-calc-v">¥' + fmtMoney(o.stdBudget) + "</span></div>" +
              '<div class="dv-calc-box"><span class="dv-calc-k">预计新增年分红</span><span class="dv-calc-v dv-calc-v--gold" data-role="ord-add-div">+¥' + fmtMoney(o.addAnnualDiv) + "/年</span></div>" +
            "</div>" +
            '<div class="dv-exec-row">' +
              '<div class="dv-exec-inputs">' +
                '<label class="dv-inp-lbl">限价<input type="number" step="0.01" min="0.01" class="dv-inp dv-inp--px" data-role="ord-price" value="' + o.limitPrice.toFixed(2) + '"' + lockedAttr + " /></label>" +
                '<label class="dv-inp-lbl">股数<input type="number" step="100" min="100" class="dv-inp dv-inp--shares" data-role="ord-shares" value="' + o.shares + '"' + lockedAttr + " /></label>" +
                '<label class="dv-inp-lbl" title="买入手续费（默认按 0.025% 预估，可改填交割单实收费用）">费<input type="number" step="0.01" min="0" class="dv-inp dv-inp--fee" data-role="ord-fee" value="' + Number(o.estFee !== undefined ? o.estFee : Math.max(1, o.limitPrice * o.shares * 0.00025)).toFixed(2) + '"' + lockedAttr + " /></label>" +
              "</div>" +
              '<div class="dv-exec-btns">' + actionBtnsHtml + "</div>" +
            "</div>" +
            (o.needRedeemBond && !isBought && !isVoided
              ? '<div class="dv-inline-warn" data-role="bond-shortfall-bar" role="status">' +
                  "<span>⚠ 活期仅 ¥" + fmtMoney(d.liquidCash) + "，需先变现停泊债 ¥" + fmtMoney(o.cashShortfall) + "</span>" +
                  '<button type="button" class="dv-inline-warn-btn" data-role="redeem-bond-jump">去资金台账变现 ↗</button>' +
                "</div>"
              : "") +
            '<div class="dv-inline-err" data-role="order-error" role="alert" hidden></div>' +
          "</div>" +
        "</div>"
      );
    }

    function renderMonitorTab(d) {
      const topCode = d.topOrder ? d.topOrder.code : "";
      const dec = d.todayDecision;
      const activePool = d.rows.filter((r) => !r.l4Flag);
      const visibleList = monitorFilter === "all"
        ? activePool
        : activePool.filter((r) => r.status === "green" || r.status === "cooldown" || r.status === "capped" || r.status === "voided");

      const rowsHtml = visibleList.length
        ? visibleList
            .map((r) => {
              const isTop = topCode && r.code === topCode;
              const isRulePick = Boolean(d.topOrder && d.topOrder.rulePickCode === r.code);
              const canPickThis = !dec && !isTop && r.status === "green" && d.canBuyToday;
              const stPill = isTop && dec && dec.kind === "bought"
                ? '<span class="dv-pill dv-pill--ok">✓ 已成交</span>'
                : isTop && dec && dec.kind === "voided"
                  ? '<span class="dv-pill dv-pill--muted">已作废</span>'
                  : isTop
                    ? (d.topOrder && d.topOrder.isManualOverride
                        ? '<span class="dv-pill dv-pill--cool">当前改选</span>'
                        : '<span class="dv-pill dv-pill--top">#1 建议买</span>')
                    : canPickThis
                      ? '<button type="button" class="dv-pill dv-pill--green dv-pill--pick" data-pick-code="' + escapeHtml(r.code) + '" title="在达买点池内点击改选此股替换规则推荐">' + (isRulePick ? "规则原推 · 选回" : "达买点 · 改选") + "</button>"
                      : r.status === "green"
                        ? '<span class="dv-pill dv-pill--green">达买点</span>'
                        : r.status === "cooldown"
                          ? '<span class="dv-pill dv-pill--cool">' + escapeHtml(r.statusLabel) + "</span>"
                          : r.status === "capped"
                            ? '<span class="dv-pill dv-pill--muted">已达上限</span>'
                            : r.status === "voided"
                              ? '<span class="dv-pill dv-pill--muted">已作废</span>'
                              : '<span class="dv-pill dv-pill--muted">未到买点</span>';
              const exCls = r.excessPct >= 0 ? "dv-pos" : "dv-neg";
              const qtrTag = r.qtrWarn
                ? ' <span class="dv-pill dv-pill--alert" title="最新季报归母净利同比 ' + r.qtrProfitYoY.toFixed(1) + '%">⚠ 季报下滑</span>'
                : "";
              return (
                '<tr data-code="' + escapeHtml(r.code) + '" data-top-pick="' + (isTop ? "true" : "false") + '">' +
                  "<td>" + stPill + "</td>" +
                  "<td><strong>" + escapeHtml(r.name) + '</strong><span class="dv-code">' + escapeHtml(r.code.replace(/\.(SH|SZ)$/i, "")) + "</span>" + qtrTag + "</td>" +
                  "<td>" + escapeHtml(r.track) + "</td>" +
                  '<td class="dv-num">¥' + r.price.toFixed(2) + "</td>" +
                  '<td class="dv-num"><strong>' + r.yieldPct.toFixed(2) + "%</strong></td>" +
                  '<td class="dv-num ' + exCls + '">' + (r.excessPct >= 0 ? "+" : "") + r.excessPct.toFixed(2) + "%</td>" +
                  '<td class="dv-num">' +
                    '<span class="dv-bar-cell">' +
                      '<span class="dv-track"><span class="dv-fill ' + (r.histPctile >= d.params.l3PctileMin ? "" : "dv-fill--muted") + '" style="width:' + Math.min(100, r.histPctile) + '%;"></span></span>' +
                      "<span>" + r.histPctile + "%</span>" +
                    "</span>" +
                  "</td>" +
                  '<td class="dv-num">' + r.trackPct.toFixed(1) + "%</td>" +
                  '<td class="dv-num">' + (r.heldShares > 0 ? (r.heldShares.toLocaleString("zh-CN") + " 股") : '<span class="dv-muted">—</span>') + "</td>" +
                "</tr>"
              );
            })
            .join("")
        : '<tr><td colspan="9" class="dv-empty">今日无达买点标的（可点右侧「全部目标池」查看全部标的与买点距离）</td></tr>';

      return (
        renderBuyHero(d) +
        '<div class="dv-subbar">' +
          "<span>10Y 国债 <strong>" + d.rf10yPct.toFixed(2) + "%</strong> · 买点门槛：金融 <strong>" + d.bankThreshold.toFixed(2) + "%</strong> / 非金融 <strong>" + d.nonFinThreshold.toFixed(2) + "%</strong></span>" +
          '<div class="dv-seg" role="group" aria-label="监测标的筛选">' +
            '<button type="button" class="dv-seg-btn" data-mfilter="actionable" aria-pressed="' + (monitorFilter === "actionable") + '">达买点 / 受限 (' + d.actionableCount + ")</button>" +
            '<button type="button" class="dv-seg-btn" data-mfilter="all" aria-pressed="' + (monitorFilter === "all") + '">全部目标池 (' + activePool.length + ")</button>" +
          "</div>" +
        "</div>" +
        '<div class="dv-body">' +
          '<table class="dv-table dv-table--fixed dv-table--monitor">' +
            "<colgroup>" +
              '<col style="width:124px;">' +
              "<col>" +
              '<col style="width:94px;">' +
              '<col style="width:82px;">' +
              '<col style="width:94px;">' +
              '<col style="width:90px;">' +
              '<col style="width:116px;">' +
              '<col style="width:86px;">' +
              '<col style="width:96px;">' +
            "</colgroup>" +
            "<thead><tr>" +
              "<th>状态</th>" +
              "<th>标的</th>" +
              "<th>赛道</th>" +
              '<th class="dv-num">现价</th>' +
              '<th class="dv-num">静态股息率</th>' +
              '<th class="dv-num">超额利差</th>' +
              '<th class="dv-num">5 年分位</th>' +
              '<th class="dv-num">赛道占比</th>' +
              '<th class="dv-num">在途持仓</th>' +
            "</tr></thead>" +
            "<tbody>" + rowsHtml + "</tbody>" +
          "</table>" +
        "</div>"
      );
    }

    function renderAnnualTab(d) {
      const heldMap = new Map();
      (d.l4Lots || []).forEach((l) => heldMap.set(l.code, l));
      const doneMap = new Map();
      (d.completedDelistsToday || []).forEach((rec) => doneMap.set(rec.code, rec));

      /* 固定行序：遵循年度池稳定排序，标记除名或确认清仓绝不重排行位 */
      const annualRows = d.annualRows || d.rows;

      const rowsHtml = annualRows
        .map((r) => {
          const lot = heldMap.get(r.code) || null;
          const doneRec = doneMap.get(r.code) || null;
          const isHeld = Boolean(lot);
          const isPendingDelist = Boolean(r.l4Flag && isHeld);

          const rolePill = isPendingDelist
            ? '<span class="dv-pill dv-pill--alert">已除名 · 待清仓</span>'
            : doneRec
              ? '<span class="dv-pill dv-pill--ok">✓ 今日已清仓</span>'
              : isHeld
                ? '<span class="dv-pill dv-pill--ok">在途持仓</span>'
                : r.l4Flag
                  ? '<span class="dv-pill dv-pill--muted">已除名移出</span>'
                  : '<span class="dv-pill dv-pill--muted">候选池</span>';

          const checkSummary = isPendingDelist
            ? ("持 " + lot.shares.toLocaleString("zh-CN") + " 股 · " + (lot.l4Note || r.franchiseNote || "年度体检触发除名，清仓资金回流红利池"))
            : doneRec
              ? (doneRec.shares.toLocaleString("zh-CN") + " 股 @ ¥" + Number(doneRec.price || 0).toFixed(2) + " · 净回流 ¥" + fmtMoney(doneRec.netProceeds) + " 已入红利池（次日移除）")
              : r.isBank
                ? ("连派 " + r.l2.divYears + " 年 · 分红率 " + r.l2.payoutPct + "% · ROE " + r.l2.roe5y + "% · 风控达标")
                : ("连派 " + r.l2.divYears + " 年 · 降幅 " + r.l2.dpsDropPct + "% · 分红率 " + r.l2.payoutPct + "% · ROE " + r.l2.roe5y + "% · 现金比 " + r.l2.cashRatio.toFixed(2));

          let actionCell = '<span class="dv-muted">—</span>';
          if (isPendingDelist) {
            const delistPx = Number(lot.curPrice || r.price || 0);
            const estDelistFee = Number(Math.max(1, delistPx * (lot.shares || 0) * 0.00115).toFixed(2));
            actionCell =
              '<span class="dv-verify-acts" data-role="delist-row-actions" data-code="' + escapeHtml(r.code) + '">' +
                '<button type="button" class="dv-btn-ghost dv-btn-sm" data-undo-flag-delist="' + escapeHtml(r.code) + '" title="撤销除名标记，暂缓清仓并保留在途持仓">撤销除名</button>' +
                '<label class="dv-inp-lbl">卖<input type="number" step="0.01" min="0.01" class="dv-inp dv-inp--sm" data-delist-price="' + escapeHtml(r.code) + '" data-delist-shares="' + (lot.shares || 0) + '" value="' + delistPx.toFixed(2) + '" /></label>' +
                '<label class="dv-inp-lbl" title="卖出总费用（含印花税与佣金，默认按 0.115% 预估，可改填交割单实收）">费<input type="number" step="0.01" min="0" class="dv-inp dv-inp--fee-sm" data-delist-fee="' + escapeHtml(r.code) + '" value="' + estDelistFee.toFixed(2) + '" /></label>' +
                '<button type="button" class="dv-btn-danger dv-btn-sm" data-delist-code="' + escapeHtml(r.code) + '">确认清仓</button>' +
              "</span>";
          } else if (doneRec) {
            actionCell =
              '<span class="dv-verify-acts" data-role="delist-done" data-code="' + escapeHtml(r.code) + '">' +
                '<span class="dv-done-txt">已清仓</span>' +
                '<button type="button" class="dv-btn-ghost dv-btn-sm" data-undo-delist="' + escapeHtml(r.code) + '">撤销</button>' +
              "</span>";
          } else if (isHeld) {
            actionCell =
              '<span class="dv-verify-acts">' +
                '<button type="button" class="dv-btn-ghost dv-btn-sm" data-franchise-code="' + escapeHtml(r.code) + '" title="' + escapeHtml(r.franchiseNote) + '">' +
                  (r.franchiseChecked ? "✓ 2026 已核验" : "待年度核验") +
                "</button>" +
                '<button type="button" class="dv-btn-danger-ghost" data-flag-delist="' + escapeHtml(r.code) + '" title="若人工查出高速剩余收费期临近或失特许牌照，点此标记除名并在本行直接清仓">标记除名</button>' +
              "</span>";
          }

          const rowAttr = isPendingDelist ? ' data-l4="alert"' : doneRec ? ' data-l4="done"' : ' data-l4="ok"';
          return (
            '<tr data-code="' + escapeHtml(r.code) + '"' + rowAttr + ">" +
              '<td class="dv-ellipsis"><strong>' + escapeHtml(r.name) + '</strong><span class="dv-code">' + escapeHtml(r.code.replace(/\.(SH|SZ)$/i, "")) + "</span></td>" +
              "<td>" + escapeHtml(r.track) + "</td>" +
              "<td>" + rolePill + "</td>" +
              '<td class="dv-ellipsis" title="' + escapeHtml(checkSummary) + '">' + escapeHtml(checkSummary) + "</td>" +
              '<td class="dv-num">' + actionCell + "</td>" +
            "</tr>"
          );
        })
        .join("");

      return (
        '<div class="dv-subbar">' +
          "<span><strong>2026-05 年度目标标的池</strong>（4 大特许赛道 · 市值前 " + d.params.l1TopPct + "% · 合格 <strong>" + d.candidateCount + "</strong> 只）</span>" +
          "<span>" + (d.l4AlertCount > 0 ? ('<strong style="color:#9f1239;">⚠ ' + d.l4AlertCount + " 只持仓触发除名 · 请核对卖出价直接清仓回流红利池</strong>") : "✓ 在途持仓全部健康 · 永不止盈止损") + "</span>" +
        "</div>" +
        '<div class="dv-body">' +
          '<table class="dv-table dv-table--fixed dv-table--annual">' +
            "<colgroup>" +
              '<col style="width:170px;">' +
              '<col style="width:92px;">' +
              '<col style="width:136px;">' +
              "<col>" +
              '<col style="width:348px;">' +
            "</colgroup>" +
            "<thead><tr>" +
              "<th>标的</th>" +
              "<th>赛道</th>" +
              "<th>状态</th>" +
              "<th>年度财务体检与除名说明（每年 5 月首交易日刷新）</th>" +
              '<th class="dv-num" title="仅在途持仓需每年人工核验特许权/收费余期，触发除名后直接在本行清仓并回流红利池">特许权核验与清仓</th>' +
            "</tr></thead>" +
            "<tbody>" + rowsHtml + "</tbody>" +
          "</table>" +
        "</div>"
      );
    }

    function render() {
      if (!store) {
        container.innerHTML = "";
        return;
      }
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";
      const isAbs = viewMode === "abstract";
      const d = store.compute();

      const bodyHtml = isEmpty
        ? '<div class="dv-empty"><strong>冷启动空态</strong><br/>同步年度目标标的池与日终股价后，自动监测买点与年度除名清仓任务。</div>'
        : activeTab === "annual"
          ? renderAnnualTab(d)
          : renderMonitorTab(d);

      const monitorBadge = d.todayDecision && d.todayDecision.kind === "bought"
        ? '<span class="dv-tab-badge dv-tab-badge--ok">已成交</span>'
        : d.todayDecision && d.todayDecision.kind === "voided"
          ? '<span class="dv-tab-badge dv-tab-badge--muted">已作废</span>'
          : d.canBuyToday
            ? '<span class="dv-tab-badge">可买 1</span>'
            : "";

      const annualBadge = d.l4AlertCount > 0
        ? '<span class="dv-tab-badge dv-tab-badge--alert">待清 ' + d.l4AlertCount + "</span>"
        : '<span class="dv-tab-badge dv-tab-badge--muted">' + d.candidateCount + " 只</span>";

      const CB = window.PPBModules && window.PPBModules.contextBar;
      const backBarHtml = backContext && CB
        ? CB.renderBarHtml(backContext, {
            isAbs,
            defaultLabelExample: "← 返回工作台",
            defaultLabelAbstract: "← 返回 01 工作台",
            defaultDoneText: "已完成并核销工作台待办"
          })
        : "";

      container.innerHTML =
        '<div class="dv-wrap" data-stale="' + (isStale ? "true" : "false") + '">' +
          backBarHtml +
          '<div class="dv-head">' +
            '<div class="dv-tabs" role="tablist">' +
              '<button type="button" class="dv-tab" role="tab" data-dv-tab="l3" aria-selected="' + (activeTab === "l3") + '">' +
                "<span>" + (isAbs ? "每日监测与执行" : "今日监测") + "</span>" +
                monitorBadge +
              "</button>" +
              '<button type="button" class="dv-tab" role="tab" data-dv-tab="annual" aria-selected="' + (activeTab === "annual") + '">' +
                "<span>" + (isAbs ? "年度目标池（定期刷新）" : "年度目标池（5 月）") + "</span>" +
                annualBadge +
              "</button>" +
            "</div>" +
            '<div class="dv-head-right">' +
              '<span class="dv-stat" title="同步自资金台账策略 C（活期 ¥' + fmtMoney(d.liquidCash) + " + 停泊债 ¥" + fmtMoney(d.parkingCash) + '，只进不出）">待投池 <strong>¥' + (isEmpty ? "—" : fmtMoney(d.cashPool)) + "</strong></span>" +
              '<span class="dv-sep"></span>' +
              '<span class="dv-stat">本月 <strong>' + (isEmpty ? "—" : (d.monthlyBuysUsed + "/" + d.params.l3MonthlyCap + " 笔")) + "</strong></span>" +
              '<span class="dv-sep"></span>' +
              '<span class="dv-stat dv-stat--gold" title="策略 C 唯一考核指标">预期年分红 <strong>¥' + (isEmpty ? "—" : fmtMoney(d.expectedAnnualDiv)) + "</strong> (" + d.portfolioYocPct.toFixed(1) + "%)</span>" +
            "</div>" +
          "</div>" +
          bodyHtml +
        "</div>";

      const backBtn = container.querySelector('[data-role="back-btn"]');
      if (backBtn) {
        backBtn.addEventListener("click", () => {
          if (opts.onBack) opts.onBack();
        });
      }

      const redeemJumpBtn = container.querySelector('[data-role="redeem-bond-jump"]');
      if (redeemJumpBtn) {
        redeemJumpBtn.addEventListener("click", () => {
          if (opts.onOpenBondRedeem) opts.onOpenBondRedeem(d);
        });
      }

      container.querySelectorAll("[data-dv-tab]").forEach((b) => {
        b.addEventListener("click", () => {
          activeTab = b.getAttribute("data-dv-tab");
          render();
        });
      });

      container.querySelectorAll("[data-mfilter]").forEach((b) => {
        b.addEventListener("click", () => {
          monitorFilter = b.getAttribute("data-mfilter");
          render();
        });
      });

      const priceInp = container.querySelector('[data-role="ord-price"]');
      const sharesInp = container.querySelector('[data-role="ord-shares"]');
      const addDivEl = container.querySelector('[data-role="ord-add-div"]');
      const errEl = container.querySelector('[data-role="order-error"]');
      const syncLiveAddDiv = () => {
        if (errEl) { errEl.textContent = ""; errEl.hidden = true; }
        if (addDivEl && sharesInp && d.topOrder) {
          const sh = Math.max(0, Math.floor((Number(sharesInp.value) || 0) / 100) * 100);
          addDivEl.textContent = "+¥" + fmtMoney(sh * (Number(d.topOrder.dps) || 0)) + "/年";
        }
      };
      if (priceInp) priceInp.addEventListener("input", syncLiveAddDiv);
      if (sharesInp) sharesInp.addEventListener("input", syncLiveAddDiv);

      const ordPriceInp = container.querySelector('[data-role="ord-price"]');
      const ordSharesInp = container.querySelector('[data-role="ord-shares"]');
      const ordFeeInp = container.querySelector('[data-role="ord-fee"]');
      if (ordFeeInp) {
        ordFeeInp.addEventListener("input", () => ordFeeInp.setAttribute("data-fee-edited", "true"));
      }
      const syncOrdFee = () => {
        if (!ordFeeInp || ordFeeInp.getAttribute("data-fee-edited") === "true") return;
        const px = ordPriceInp ? Number(ordPriceInp.value) : 0;
        const sh = ordSharesInp ? Number(ordSharesInp.value) : 0;
        if (px > 0 && sh > 0) ordFeeInp.value = Math.max(1, px * sh * 0.00025).toFixed(2);
      };
      if (ordPriceInp) ordPriceInp.addEventListener("input", syncOrdFee);
      if (ordSharesInp) ordSharesInp.addEventListener("input", syncOrdFee);

      const execBtn = container.querySelector('[data-role="exec-order"]');
      if (execBtn) {
        execBtn.addEventListener("click", () => {
          const pEl = container.querySelector('[data-role="ord-price"]');
          const sEl = container.querySelector('[data-role="ord-shares"]');
          const fEl = container.querySelector('[data-role="ord-fee"]');
          const res = store.executeTopOrder({
            fillPrice: pEl ? Number(pEl.value) : undefined,
            shares: sEl ? Number(sEl.value) : undefined,
            fee: fEl && fEl.value !== "" ? Number(fEl.value) : undefined
          });
          if (res && !res.ok) {
            const msg = res.reason || "买入失败";
            if (errEl) {
              errEl.textContent = "⚠ " + msg;
              errEl.hidden = false;
            }
            if (opts.onNotify) opts.onNotify(msg);
            return;
          }
          if (res && res.ok && opts.onMutate) opts.onMutate(res.data.lastExecLog ? res.data.lastExecLog.text : "已完成策略 C 限价买入", { action: "buy", data: res.data });
          render();
        });
      }

      const voidBtn = container.querySelector('[data-role="void-order"]');
      if (voidBtn) {
        voidBtn.addEventListener("click", () => {
          const next = store.voidTopOrder();
          if (opts.onMutate && next.lastExecLog) opts.onMutate(next.lastExecLog.text, { action: "void", data: next });
          render();
        });
      }

      const undoBuyBtn = container.querySelector('[data-role="undo-buy"]');
      if (undoBuyBtn) {
        undoBuyBtn.addEventListener("click", () => {
          const res = store.undoDividendBuy();
          if (res && res.ok && opts.onMutate && res.data.lastExecLog) opts.onMutate(res.data.lastExecLog.text, { action: "undo-buy", data: res.data });
          render();
        });
      }

      const undoVoidBtn = container.querySelector('[data-role="undo-void"]');
      if (undoVoidBtn) {
        undoVoidBtn.addEventListener("click", () => {
          const res = store.undoVoidOrder();
          if (res && res.ok && opts.onMutate && res.data.lastExecLog) opts.onMutate(res.data.lastExecLog.text, { action: "undo-void", data: res.data });
          render();
        });
      }

      const resetPickBtn = container.querySelector('[data-role="reset-pick"]');
      if (resetPickBtn) {
        resetPickBtn.addEventListener("click", () => {
          store.clearManualPick();
          render();
        });
      }

      container.querySelectorAll("[data-pick-code]").forEach((btn) => {
        btn.addEventListener("click", () => {
          store.selectOrderCandidate(btn.getAttribute("data-pick-code"));
          render();
        });
      });

      container.querySelectorAll("[data-franchise-code]").forEach((btn) => {
        btn.addEventListener("click", () => {
          store.toggleFranchiseCheck(btn.getAttribute("data-franchise-code"));
          render();
        });
      });

      container.querySelectorAll("[data-flag-delist]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = store.markManualDelist(btn.getAttribute("data-flag-delist"));
          if (opts.onMutate && next.lastExecLog) opts.onMutate(next.lastExecLog.text);
          render();
        });
      });

      container.querySelectorAll("[data-undo-flag-delist]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const res = store.undoManualDelist(btn.getAttribute("data-undo-flag-delist"));
          if (res && res.ok && opts.onMutate && res.data.lastExecLog) opts.onMutate(res.data.lastExecLog.text);
          render();
        });
      });

      container.querySelectorAll("[data-delist-fee]").forEach((inp) => {
        inp.addEventListener("input", () => inp.setAttribute("data-fee-edited", "true"));
      });
      container.querySelectorAll("[data-delist-price]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const code = inp.getAttribute("data-delist-price");
          const fEl = container.querySelector('[data-delist-fee="' + code + '"]');
          if (!fEl || fEl.getAttribute("data-fee-edited") === "true") return;
          const px = Number(inp.value) || 0;
          const sh = Number(inp.getAttribute("data-delist-shares")) || 0;
          if (px > 0 && sh > 0) fEl.value = Math.max(1, px * sh * 0.00115).toFixed(2);
        });
      });

      container.querySelectorAll("[data-delist-code]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const code = btn.getAttribute("data-delist-code");
          const pInp = container.querySelector('[data-delist-price="' + code + '"]');
          const fInp = container.querySelector('[data-delist-fee="' + code + '"]');
          const fillPrice = pInp ? Number(pInp.value) : undefined;
          const fillFee = fInp && fInp.value !== "" ? Number(fInp.value) : undefined;
          const res = store.executeL4Delist(code, fillPrice, fillFee);
          if (res && res.ok && opts.onMutate) opts.onMutate(res.data.lastExecLog ? res.data.lastExecLog.text : "已完成除名清仓", { action: "delist", code, data: res.data });
          render();
        });
      });

      container.querySelectorAll("[data-undo-delist]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const res = store.undoL4Delist(btn.getAttribute("data-undo-delist"));
          if (res && res.ok && opts.onMutate && res.data.lastExecLog) opts.onMutate(res.data.lastExecLog.text, { action: "undo-delist", data: res.data });
          render();
        });
      });
    }

    render();

    return {
      refresh() { render(); },
      setTab(tab) {
        if (tab === "l3" || tab === "annual") { activeTab = tab; render(); }
      },
      setBackContext(ctx) { backContext = ctx || null; render(); },
      setViewMode(m) { viewMode = m || "example"; render(); },
      setMode(m) { mode = m || "normal"; render(); },
      destroy() { container.innerHTML = ""; }
    };
  }

  window.PPBModules.dividendFunnelView = { mount };
})();

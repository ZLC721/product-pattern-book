/* 06 录入与配置（System Settings Hub）· 单一事实源组件
 * 暴露：window.PPBModules.settingsHub.mount(container, options)
 * 5 大高频常驻分区（去冷启动一次性表单，纯配置与审计）：
 * - funding      : 资金规则（三账本 60/25/15 切分、B 上限、高水位分流、双单向阀二次确认）
 * - strategies   : 策略参数（策略 A 核心参数 / 标的池与固定口径分段切换，策略 B/C 占位）
 * - routines     : 周期待办（节点与过期提醒 + 周期例行任务全量管理：改节拍/启停/删除/新增，实时同步工作台）
 * - integrations : 数据与 AI（纯 API 配置：行情 Base URL + Token + 自动同步 / OpenAI 兼容 Base URL + Model + Key）
 * - audit        : 版本日志（独立不可变规则版本审计日志，带分类筛选）
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const LOCK_SVG =
    '<svg class="fm-st-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="3" y="7" width="10" height="7" rx="1.6"/>' +
      '<path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>' +
    "</svg>";

  const UNLOCK_SVG =
    '<svg class="fm-st-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="3" y="7" width="10" height="7" rx="1.6"/>' +
      '<path d="M5.5 7V5a2.5 2.5 0 0 1 4.7-1.2"/>' +
    "</svg>";

  const CADENCE_OPTIONS = [
    { cadence: "每周一", freq: "week" },
    { cadence: "每周五", freq: "week" },
    { cadence: "每周日", freq: "week" },
    { cadence: "每月 1 日", freq: "month" },
    { cadence: "每月结余", freq: "month" },
    { cadence: "每季末", freq: "quarter" },
    { cadence: "每年末", freq: "year" }
  ];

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
    const TE = window.PPBModules.detailTrendEngine;
    const pStore = opts.portfolioStore || (PS ? PS.createStore() : null);
    const tStore = opts.trendStore || (TE ? TE.createStore() : null);

    function normalizeSection(s) {
      if (s === "strategy-a" || s === "strategy" || s === "strategies") return "strategies";
      if (s === "routines" || s === "reminders") return "routines";
      if (s === "data" || s === "ai" || s === "integrations") return "integrations";
      if (s === "audit" || s === "logs") return "audit";
      return "funding";
    }
    let section = normalizeSection(opts.section);
    let strategyTab = "rotation"; // rotation | breakout | dividend
    let strategySubView = "params"; // params | pool
    let backContext = opts.backContext || null;
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal";
    let fixedHeight = Boolean(opts.fixedHeight);

    /* 各分区草稿态（脏状态追踪） */
    let fundingDraft = null;
    let fundingReason = "";
    let pendingValveConfirm = null;

    let stratDraft = null;
    let stratReason = "";
    let advOpen = false;
    let poolQuery = "";
    let poolTrackFilter = "all";
    let addEtfOpen = false;
    let addEtfError = "";
    let replaceEtfId = null;
    let replaceEtfError = "";

    let alertDraft = null;
    let routineDraft = null;
    let addRoutineOpen = false;
    let addRoutineError = "";
    let routineReason = "";

    let intDraft = null;
    let intReason = "";
    let showMarketToken = false;
    let showAiKey = false;
    let marketPing = null;
    let aiPing = null;

    let revDomainFilter = "all";

    let toastText = "";
    let toastTimer = null;

    const fmtMoney = (v) => (PS ? PS.fmtMoney(v) : String(v));

    function showToast(msg) {
      toastText = msg;
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastText = "";
        const el = container.querySelector('[data-role="toast-slot"]');
        if (el) el.innerHTML = "";
      }, 3600);
    }

    function syncDraftsFromStores(force) {
      if (pStore && (force || !fundingDraft)) {
        const p = pStore.getFundingPolicy();
        fundingDraft = {
          extA: Math.round(p.externalA * 100),
          extB: Math.round(p.externalB * 100),
          extC: Math.round(p.externalC * 100),
          bCap: Math.round(p.bCapOfOffense * 100),
          bQToC: Math.round(p.bQuarterToC * 100),
          bQToA: Math.round(p.bQuarterToA * 100),
          aYToC: Math.round(p.aYearToC * 100),
          lockCNoOutflow: Boolean(p.lockCNoOutflow),
          lockNoBailoutB: Boolean(p.lockNoBailoutB)
        };
      }
      if (pStore && (force || !stratDraft)) {
        const sp = pStore.getSystemPrefs();
        const th = tStore ? Math.round(tStore.getThreshold() * 100) : 15;
        stratDraft = {
          waveThresholdPct: th,
          entryThresholdPct: sp.entryThresholdPct,
          releaseDivisor: sp.releaseDivisor,
          releaseMinYuan: sp.releaseMinYuan,
          riskLinePct: sp.riskLinePct,
          cooldownMonths: sp.cooldownMonths,
          parkingBondsText: (sp.parkingBonds || []).join("，"),
          statWinShortDays: sp.statWinShortDays,
          statWinWeightDays: sp.statWinWeightDays,
          scaleFloorPct: sp.scaleFloorPct,
          minSampleMonths: sp.minSampleMonths,
          baseMetricPresetPct: sp.baseMetricPresetPct === "" ? "" : sp.baseMetricPresetPct,
          evalSampleCount: sp.evalSampleCount,
          evalFloor: sp.evalFloor
        };
      }
      if (pStore && (force || !alertDraft)) {
        const sp = pStore.getSystemPrefs();
        alertDraft = {
          preCloseRemindDays: sp.preCloseRemindDays,
          quarterWindowRemind: Boolean(sp.quarterWindowRemind),
          yearWindowRemind: Boolean(sp.yearWindowRemind),
          staleAlertHours: sp.staleAlertHours
        };
      }
      if (pStore && pStore.getRoutineSchedules && (force || !routineDraft)) {
        routineDraft = pStore.getRoutineSchedules().map((r) => Object.assign({}, r));
      }
      if (pStore && pStore.getIntegrationPrefs && (force || !intDraft)) {
        intDraft = pStore.getIntegrationPrefs();
      }
    }

    syncDraftsFromStores(true);

    function getFundingDiffs() {
      if (!pStore || !fundingDraft) return [];
      const p = pStore.getFundingPolicy();
      const diffs = [];
      const oA = Math.round(p.externalA * 100);
      const oB = Math.round(p.externalB * 100);
      const oC = Math.round(p.externalC * 100);
      if (oA !== fundingDraft.extA || oB !== fundingDraft.extB || oC !== fundingDraft.extC) {
        diffs.push("外部切分 " + oA + "/" + oB + "/" + oC + " → " + fundingDraft.extA + "/" + fundingDraft.extB + "/" + fundingDraft.extC);
      }
      if (Math.round(p.bCapOfOffense * 100) !== fundingDraft.bCap) {
        diffs.push("B 上限 " + Math.round(p.bCapOfOffense * 100) + "% → " + fundingDraft.bCap + "%");
      }
      if (Math.round(p.bQuarterToC * 100) !== fundingDraft.bQToC || Math.round(p.bQuarterToA * 100) !== fundingDraft.bQToA) {
        diffs.push("B 季末分流 " + Math.round(p.bQuarterToC * 100) + "C/" + Math.round(p.bQuarterToA * 100) + "A → " + fundingDraft.bQToC + "C/" + fundingDraft.bQToA + "A");
      }
      if (Math.round(p.aYearToC * 100) !== fundingDraft.aYToC) {
        diffs.push("A 年末分流 " + Math.round(p.aYearToC * 100) + "% → " + fundingDraft.aYToC + "%");
      }
      if (Boolean(p.lockCNoOutflow) !== fundingDraft.lockCNoOutflow) {
        diffs.push("单向阀一 " + (fundingDraft.lockCNoOutflow ? "锁定" : "解除"));
      }
      if (Boolean(p.lockNoBailoutB) !== fundingDraft.lockNoBailoutB) {
        diffs.push("单向阀二 " + (fundingDraft.lockNoBailoutB ? "锁定" : "解除"));
      }
      return diffs;
    }

    function getAdvStratDiffs() {
      if (!pStore || !stratDraft) return [];
      const sp = pStore.getSystemPrefs();
      const diffs = [];
      if (sp.statWinShortDays !== stratDraft.statWinShortDays) diffs.push("短期窗口 " + sp.statWinShortDays + " → " + stratDraft.statWinShortDays + " 日");
      if (sp.statWinWeightDays !== stratDraft.statWinWeightDays) diffs.push("权重窗口 " + sp.statWinWeightDays + " → " + stratDraft.statWinWeightDays + " 日");
      if (sp.scaleFloorPct !== stratDraft.scaleFloorPct) diffs.push("缩放下限 " + sp.scaleFloorPct + "% → " + stratDraft.scaleFloorPct + "%");
      if (sp.minSampleMonths !== stratDraft.minSampleMonths) diffs.push("最小样本期 " + sp.minSampleMonths + " → " + stratDraft.minSampleMonths + " 月");
      if (String(sp.baseMetricPresetPct) !== String(stratDraft.baseMetricPresetPct)) {
        diffs.push("基准预置值 " + (stratDraft.baseMetricPresetPct === "" ? "留空" : stratDraft.baseMetricPresetPct + "%"));
      }
      if (sp.evalSampleCount !== stratDraft.evalSampleCount) diffs.push("评估样本数 " + sp.evalSampleCount + " → " + stratDraft.evalSampleCount);
      if (Number(sp.evalFloor).toFixed(2) !== Number(stratDraft.evalFloor || 0).toFixed(2)) {
        diffs.push("状态系数下限 " + Number(sp.evalFloor).toFixed(2) + " → " + Number(stratDraft.evalFloor || 0).toFixed(2));
      }
      return diffs;
    }

    function getStratDiffs() {
      if (!pStore || !stratDraft) return [];
      const sp = pStore.getSystemPrefs();
      const th = tStore ? Math.round(tStore.getThreshold() * 100) : 15;
      const diffs = [];
      if (th !== stratDraft.waveThresholdPct) diffs.push("周期切换阈值 ±" + th + "% → ±" + stratDraft.waveThresholdPct + "%");
      if (sp.entryThresholdPct !== stratDraft.entryThresholdPct) diffs.push("入场阈值 " + sp.entryThresholdPct + "% → " + stratDraft.entryThresholdPct + "%");
      if (sp.releaseDivisor !== stratDraft.releaseDivisor) diffs.push("释放分母 " + sp.releaseDivisor + " → " + stratDraft.releaseDivisor);
      if (sp.releaseMinYuan !== stratDraft.releaseMinYuan) diffs.push("释放下限 ¥" + fmtMoney(sp.releaseMinYuan) + " → ¥" + fmtMoney(stratDraft.releaseMinYuan));
      if (Number(sp.riskLinePct) !== Number(stratDraft.riskLinePct)) diffs.push("单标风控/破位线 " + sp.riskLinePct + "% → " + stratDraft.riskLinePct + "%");
      if (sp.cooldownMonths !== stratDraft.cooldownMonths) diffs.push("冷却期 " + sp.cooldownMonths + " → " + stratDraft.cooldownMonths + " 月");
      const nextBonds = stratDraft.parkingBondsText.split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean);
      if (nextBonds.join(",") !== (sp.parkingBonds || []).join(",")) diffs.push("停泊债清单（" + nextBonds.length + " 只）");
      return diffs.concat(getAdvStratDiffs());
    }

    function getRoutineAndAlertDiffs() {
      if (!pStore || !alertDraft) return [];
      const sp = pStore.getSystemPrefs();
      const diffs = [];
      if (sp.preCloseRemindDays !== alertDraft.preCloseRemindDays) diffs.push("备资提前 " + alertDraft.preCloseRemindDays + " 交易日");
      if (Boolean(sp.quarterWindowRemind) !== alertDraft.quarterWindowRemind) diffs.push("季末窗提醒 " + (alertDraft.quarterWindowRemind ? "开" : "关"));
      if (Boolean(sp.yearWindowRemind) !== alertDraft.yearWindowRemind) diffs.push("年末窗提醒 " + (alertDraft.yearWindowRemind ? "开" : "关"));
      if (sp.staleAlertHours !== alertDraft.staleAlertHours) diffs.push("过期告警 " + alertDraft.staleAlertHours + "h");
      if (pStore.getRoutineSchedules && routineDraft) {
        const orig = pStore.getRoutineSchedules();
        const oMap = {};
        orig.forEach((o) => { oMap[o.id] = o; });
        routineDraft.forEach((n) => {
          const o = oMap[n.id];
          if (!o) diffs.push("新增「" + n.title + "」");
          else {
            if (o.enabled !== n.enabled) diffs.push("「" + n.title.slice(0, 8) + "…」" + (n.enabled ? "启用" : "暂停"));
            if (o.cadence !== n.cadence) diffs.push("节拍改至 " + n.cadence);
          }
        });
        orig.forEach((o) => {
          if (!routineDraft.some((n) => n.id === o.id)) diffs.push("删除「" + o.title.slice(0, 8) + "…」");
        });
      }
      return diffs;
    }

    function getIntegrationDiffs() {
      if (!pStore || !pStore.getIntegrationPrefs || !intDraft) return [];
      const cur = pStore.getIntegrationPrefs();
      const diffs = [];
      if (cur.marketBaseUrl !== intDraft.marketBaseUrl) diffs.push("行情 API 地址");
      if (cur.marketToken !== intDraft.marketToken) diffs.push("行情 API Token");
      if (Boolean(cur.autoSyncEnabled) !== Boolean(intDraft.autoSyncEnabled) || cur.autoSyncTime !== intDraft.autoSyncTime) {
        diffs.push("收盘自动拉取 " + (intDraft.autoSyncEnabled ? intDraft.autoSyncTime : "关"));
      }
      if (cur.aiBaseUrl !== intDraft.aiBaseUrl) diffs.push("AI Base URL");
      if (cur.aiModel !== intDraft.aiModel) diffs.push("AI Model " + (intDraft.aiModel || "默认"));
      if (cur.aiApiKey !== intDraft.aiApiKey) diffs.push("AI API Key");
      if (Boolean(cur.aiReadOnlyGuard) !== Boolean(intDraft.aiReadOnlyGuard)) diffs.push("AI 只读护栏");
      return diffs;
    }

    function markBackContextDone(msg) {
      if (backContext) {
        backContext = Object.assign({}, backContext, { done: true, doneText: msg || "配置已保存生效" });
      }
    }

    function buildFundingSplitSummaryHtml() {
      const sumExt = (fundingDraft.extA || 0) + (fundingDraft.extB || 0) + (fundingDraft.extC || 0);
      const sumOk = sumExt === 100;
      return (
        '<span class="fm-st-sum-pill ' + (sumOk ? "fm-st-sum-pill--ok" : "fm-st-sum-pill--err") + '">' +
          (sumOk ? "✓ 合计 100%" : ("⚠ 当前合计 " + sumExt + "%（须为 100%）")) +
        "</span>" +
        '<span class="fm-st-inline-note">演示 ¥2万注入 → ' +
          '<span class="fm-st-dot fm-st-dot--a"></span><strong>A ¥' + fmtMoney(20000 * fundingDraft.extA / 100) + "</strong> · " +
          '<span class="fm-st-dot fm-st-dot--b"></span><strong>B ¥' + fmtMoney(20000 * fundingDraft.extB / 100) + "</strong> · " +
          '<span class="fm-st-dot fm-st-dot--c"></span><strong>C ¥' + fmtMoney(20000 * fundingDraft.extC / 100) + "</strong>" +
        "</span>"
      );
    }

    function buildFundingRetentionHtml() {
      const bKeep = Math.max(0, 100 - (fundingDraft.bQToC || 0) - (fundingDraft.bQToA || 0));
      const bQOver = (fundingDraft.bQToC || 0) + (fundingDraft.bQToA || 0) > 100;
      const aKeep = Math.max(0, 100 - (fundingDraft.aYToC || 0));
      return bQOver
        ? '<strong style="color:var(--danger);">⚠ B 季末分流比例合计超过 100%</strong>'
        : ("超前高盈利留存：B 留 <strong>" + bKeep + "%</strong> · A 留 <strong>" + aKeep + "%</strong>");
    }

    function syncFundingLiveDom() {
      const bar = container.querySelector('[data-role="split-bar"]');
      if (bar) {
        const sA = bar.querySelector(".fm-st-split-seg--a");
        const sB = bar.querySelector(".fm-st-split-seg--b");
        const sC = bar.querySelector(".fm-st-split-seg--c");
        if (sA) sA.style.width = Math.max(0, fundingDraft.extA) + "%";
        if (sB) sB.style.width = Math.max(0, fundingDraft.extB) + "%";
        if (sC) sC.style.width = Math.max(0, fundingDraft.extC) + "%";
      }
      const foot = container.querySelector('[data-role="split-foot"]');
      if (foot) foot.innerHTML = buildFundingSplitSummaryHtml();
      const ret = container.querySelector('[data-role="hwm-retention"]');
      if (ret) ret.innerHTML = buildFundingRetentionHtml();
    }

    /* ========== 1. 资金规则（一屏完整无滚动 · 三账本工整命名零省略） ========== */
    function renderFundingSection(isAbs) {
      const valveConfirmHtml = pendingValveConfirm
        ? '<div class="fm-st-valve-warn" role="alert">' +
            "<p>⚠ 高危确认：您正准备解除「" +
              (pendingValveConfirm === "lockCNoOutflow" ? "单向阀一 · 账本 C 只进不出" : "单向阀二 · 禁止 A/C 向 B 补亏") +
            "」，这会打破核心资金物理隔离纪律，确认继续？</p>" +
            '<div class="fm-st-row" style="gap:6px;">' +
              '<button type="button" class="fm-st-btn fm-st-btn--danger" data-role="confirm-unlock-valve">确认解除铁律</button>' +
              '<button type="button" class="fm-st-btn" data-role="cancel-unlock-valve">保持锁定</button>' +
            "</div>" +
          "</div>"
        : "";

      return (
        '<div class="fm-st-sec-head">' +
          "<h3>" + (isAbs ? "01 跨账本资金分配规则" : "资金规则") + "</h3>" +
          '<span class="fm-st-sec-sub">修改仅对后续注入与分流生效，绝不回溯篡改历史流水</span>' +
        "</div>" +

        '<div class="fm-st-group">' +
          '<div class="fm-st-group-desc">' +
            "<h4>外部注入切分</h4>" +
            "<p>三账本合计 100%</p>" +
          "</div>" +
          '<div class="fm-st-group-body">' +
            '<div class="fm-st-kv-grid fm-st-kv-grid--3">' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-stack"><strong><span class="fm-st-dot fm-st-dot--a"></span>账本 A</strong><span>周期轮动</span></span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="0" max="100" step="1" data-f="extA" value="' + fundingDraft.extA + '" /><span class="fm-st-affix">%</span></div></label>' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-stack"><strong><span class="fm-st-dot fm-st-dot--b"></span>账本 B</strong><span>趋势突破</span></span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="0" max="100" step="1" data-f="extB" value="' + fundingDraft.extB + '" /><span class="fm-st-affix">%</span></div></label>' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-stack"><strong><span class="fm-st-dot fm-st-dot--c"></span>账本 C</strong><span>永续红利</span></span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="0" max="100" step="1" data-f="extC" value="' + fundingDraft.extC + '" /><span class="fm-st-affix">%</span></div></label>' +
            "</div>" +
            '<div class="fm-st-split-bar" data-role="split-bar" aria-hidden="true">' +
              '<div class="fm-st-split-seg--a" style="width:' + Math.max(0, fundingDraft.extA) + '%"></div>' +
              '<div class="fm-st-split-seg--b" style="width:' + Math.max(0, fundingDraft.extB) + '%"></div>' +
              '<div class="fm-st-split-seg--c" style="width:' + Math.max(0, fundingDraft.extC) + '%"></div>' +
            "</div>" +
            '<div class="fm-st-split-foot" data-role="split-foot">' + buildFundingSplitSummaryHtml() + "</div>" +
          "</div>" +
        "</div>" +

        '<div class="fm-st-group">' +
          '<div class="fm-st-group-desc">' +
            "<h4>上限与高水位分流</h4>" +
            "<p>结算窗且超前高触发</p>" +
          "</div>" +
          '<div class="fm-st-group-body">' +
            '<div class="fm-st-kv-grid">' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">B 占进攻盘上限</span><div class="fm-st-input-box"><input type="number" min="5" max="80" step="1" data-f="bCap" value="' + fundingDraft.bCap + '" /><span class="fm-st-affix">%</span></div></label>' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">A 年末分流 → C</span><div class="fm-st-input-box"><input type="number" min="0" max="100" step="5" data-f="aYToC" value="' + fundingDraft.aYToC + '" /><span class="fm-st-affix">%</span></div></label>' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">B 季末分流 → C</span><div class="fm-st-input-box"><input type="number" min="0" max="100" step="5" data-f="bQToC" value="' + fundingDraft.bQToC + '" /><span class="fm-st-affix">%</span></div></label>' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">B 季末分流 → A</span><div class="fm-st-input-box"><input type="number" min="0" max="100" step="5" data-f="bQToA" value="' + fundingDraft.bQToA + '" /><span class="fm-st-affix">%</span></div></label>' +
            "</div>" +
            '<span class="fm-st-inline-note" data-role="hwm-retention">' + buildFundingRetentionHtml() + "</span>" +
          "</div>" +
        "</div>" +

        '<div class="fm-st-group">' +
          '<div class="fm-st-group-desc">' +
            "<h4>双单向阀铁律</h4>" +
            "<p>解除需二次确认</p>" +
          "</div>" +
          '<div class="fm-st-group-body">' +
            '<div class="fm-st-toggle-item' + (fundingDraft.lockCNoOutflow ? "" : " fm-st-toggle-item--unlocked") + '">' +
              '<div class="fm-st-toggle-info"><strong>单向阀一：账本 C 只进不出</strong><span>禁止从账本 C · 永续红利外部提现或回流至 A / B</span></div>' +
              '<button type="button" class="fm-st-switch ' + (fundingDraft.lockCNoOutflow ? "fm-st-switch--lock" : "fm-st-switch--danger") + '" data-valve="lockCNoOutflow" aria-pressed="' + fundingDraft.lockCNoOutflow + '">' + (fundingDraft.lockCNoOutflow ? (LOCK_SVG + "已锁定") : (UNLOCK_SVG + "已解除")) + "</button>" +
            "</div>" +
            '<div class="fm-st-toggle-item' + (fundingDraft.lockNoBailoutB ? "" : " fm-st-toggle-item--unlocked") + '">' +
              '<div class="fm-st-toggle-info"><strong>单向阀二：禁止向 B 补亏</strong><span>禁止从账本 A / C 向账本 B · 趋势突破内部划转补亏</span></div>' +
              '<button type="button" class="fm-st-switch ' + (fundingDraft.lockNoBailoutB ? "fm-st-switch--lock" : "fm-st-switch--danger") + '" data-valve="lockNoBailoutB" aria-pressed="' + fundingDraft.lockNoBailoutB + '">' + (fundingDraft.lockNoBailoutB ? (LOCK_SVG + "已锁定") : (UNLOCK_SVG + "已解除")) + "</button>" +
            "</div>" +
            valveConfirmHtml +
          "</div>" +
        "</div>"
      );
    }

    /* ========== 2. 策略参数（核心参数 与 标的池 分段切换，零嵌套滚动） ========== */
    function renderStrategyASection(isAbs) {
      const catalog = tStore ? tStore.getCatalog() : [];
      const tracks = tStore ? tStore.TRACKS : [];
      const activeCnt = catalog.filter((e) => e.enabled !== false).length;

      const subTabsBarHtml =
        '<div class="fm-st-subtabs-bar">' +
          '<div class="fm-st-subtabs" role="tablist">' +
            '<button type="button" class="fm-st-subtab" data-stab="rotation" aria-selected="' + (strategyTab === "rotation") + '">' + (isAbs ? "业务线 A" : "策略 A · 周期轮动") + "</button>" +
            '<button type="button" class="fm-st-subtab" data-stab="breakout" aria-selected="' + (strategyTab === "breakout") + '">' + (isAbs ? "业务线 B" : "策略 B · 趋势突破") + "</button>" +
            '<button type="button" class="fm-st-subtab" data-stab="dividend" aria-selected="' + (strategyTab === "dividend") + '">' + (isAbs ? "业务线 C" : "策略 C · 永续红利") + "</button>" +
          "</div>" +
          (strategyTab === "rotation"
            ? '<div class="fm-st-seg" role="group" aria-label="策略 A 子视图" style="margin-bottom:5px;">' +
                '<button type="button" class="fm-st-seg-btn" data-sview="params" aria-pressed="' + (strategySubView === "params") + '">核心参数</button>' +
                '<button type="button" class="fm-st-seg-btn" data-sview="pool" aria-pressed="' + (strategySubView === "pool") + '">标的池与口径 (' + activeCnt + "/" + catalog.length + ")</button>" +
              "</div>"
            : "") +
        "</div>";

      if (strategyTab !== "rotation") {
        const sTitle = strategyTab === "breakout" ? "策略 B · 趋势突破" : "策略 C · 永续红利";
        return (
          '<div class="fm-st-sec-head">' +
            "<h3>" + (isAbs ? "02 业务线参数" : "策略参数") + "</h3>" +
          "</div>" +
          subTabsBarHtml +
          '<div class="fm-st-empty">' +
            "<strong>" + sTitle + " 参数待设计</strong>" +
            "<span>策略规则定稿后在此独立维护；资金池与分流比例已在「资金规则」就绪。</span>" +
          "</div>"
        );
      }

      if (strategySubView === "params") {
        const advDiffs = getAdvStratDiffs();
        const advCardHtml =
          '<div class="fm-st-adv-card">' +
            '<button type="button" class="fm-st-adv-head" data-role="toggle-adv" aria-expanded="' + advOpen + '">' +
              '<span class="fm-st-adv-title">' +
                "<span>" + (advOpen ? "▾" : "▸") + " 高级统计参数（7 项 · 年度复盘低频维护）</span>" +
                '<span data-role="adv-dirty-slot">' + (advDiffs.length ? '<span class="fm-st-adv-dirty">已改 ' + advDiffs.length + " 项</span>" : "") + "</span>" +
              "</span>" +
              '<span class="fm-st-adv-meta">' + (advOpen ? "收起" : "点击展开") + "</span>" +
            "</button>" +
            (advOpen
              ? '<div class="fm-st-adv-body">' +
                  '<div class="fm-st-kv-grid">' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">短期统计窗口</span><div class="fm-st-input-box"><input type="number" min="5" max="120" step="1" data-s="statWinShortDays" value="' + stratDraft.statWinShortDays + '" /><span class="fm-st-affix">日</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">权重统计窗口</span><div class="fm-st-input-box"><input type="number" min="10" max="250" step="5" data-s="statWinWeightDays" value="' + stratDraft.statWinWeightDays + '" /><span class="fm-st-affix">日</span></div></label>' +
                    '<label class="fm-st-kv-cell" title="上限恒为 100%（不加杠杆）"><span class="fm-st-kv-label">仓位缩放下限</span><div class="fm-st-input-box"><input type="number" min="0" max="100" step="5" data-s="scaleFloorPct" value="' + stratDraft.scaleFloorPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">最小统计样本期</span><div class="fm-st-input-box"><input type="number" min="1" max="36" step="1" data-s="minSampleMonths" value="' + stratDraft.minSampleMonths + '" /><span class="fm-st-affix">月</span></div></label>' +
                    '<label class="fm-st-kv-cell" title="样本不足时补足；留空则系数取 1"><span class="fm-st-kv-label">基准参考预置值</span><div class="fm-st-input-box"><input type="number" min="1" max="60" step="0.5" placeholder="留空" data-s="baseMetricPresetPct" value="' + escapeHtml(stratDraft.baseMetricPresetPct) + '" /><span class="fm-st-affix">%</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">状态评估样本数</span><div class="fm-st-input-box"><input type="number" min="1" max="50" step="1" data-s="evalSampleCount" value="' + stratDraft.evalSampleCount + '" /><span class="fm-st-affix">个</span></div></label>' +
                    '<label class="fm-st-kv-cell" title="0.00 表示不设下限"><span class="fm-st-kv-label">状态系数下限</span><div class="fm-st-input-box"><input type="number" min="0" max="1" step="0.05" data-s="evalFloor" value="' + Number(stratDraft.evalFloor || 0).toFixed(2) + '" /><span class="fm-st-affix">倍</span></div></label>' +
                  "</div>" +
                "</div>"
              : "") +
          "</div>";

        return (
          '<div class="fm-st-sec-head">' +
            "<h3>" + (isAbs ? "02 业务线参数" : "策略参数") + "</h3>" +
            '<span class="fm-st-sec-sub">所有业务线参数与标的口径均在此唯一维护</span>' +
          "</div>" +
          subTabsBarHtml +
          '<div class="fm-st-group">' +
            '<div class="fm-st-group-desc">' +
              "<h4>核心参数</h4>" +
              "<p>信号 · 释放 · 风控</p>" +
            "</div>" +
            '<div class="fm-st-group-body">' +
              '<div class="fm-st-kv-grid">' +
                '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">周期切换阈值</span><div class="fm-st-input-box"><span class="fm-st-affix fm-st-affix--pre">±</span><input type="number" min="5" max="35" step="1" data-s="waveThresholdPct" value="' + stratDraft.waveThresholdPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">入场判定阈值</span><div class="fm-st-input-box"><input type="number" min="5" max="40" step="1" data-s="entryThresholdPct" value="' + stratDraft.entryThresholdPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<label class="fm-st-kv-cell" title="释放比例 = 入选组数 / 分母"><span class="fm-st-kv-label">释放分母</span><div class="fm-st-input-box"><input type="number" min="1" max="30" step="1" data-s="releaseDivisor" value="' + stratDraft.releaseDivisor + '" /></div></label>' +
                '<label class="fm-st-kv-cell" title="单期最低释放金额，不超过可用现金池"><span class="fm-st-kv-label">单期释放下限</span><div class="fm-st-input-box fm-st-input-box--money"><span class="fm-st-affix fm-st-affix--pre">¥</span><input type="number" min="0" max="500000" step="1000" data-s="releaseMinYuan" value="' + stratDraft.releaseMinYuan + '" /></div></label>' +
                '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">单标风控 / 破位线</span><div class="fm-st-input-box"><span class="fm-st-affix fm-st-affix--pre">−</span><input type="number" min="3" max="35" step="0.5" data-s="riskLinePct" value="' + stratDraft.riskLinePct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">风控冷却期</span><div class="fm-st-input-box"><input type="number" min="0" max="12" step="1" data-s="cooldownMonths" value="' + stratDraft.cooldownMonths + '" /><span class="fm-st-affix">月</span></div></label>' +
                '<label class="fm-st-kv-cell fm-st-kv-cell--full"><span class="fm-st-kv-label">现金停泊债清单</span><div class="fm-st-input-box fm-st-input-box--text"><input type="text" data-s="parkingBondsText" value="' + escapeHtml(stratDraft.parkingBondsText) + '" /></div></label>' +
              "</div>" +
            "</div>" +
          "</div>" +
          advCardHtml
        );
      }

      /* 子视图 2：标的池与固定口径 */
      const q = poolQuery.trim().toLowerCase();
      const filtered = catalog.filter((e) => {
        if (poolTrackFilter !== "all" && e.trackId !== poolTrackFilter) return false;
        if (!q) return true;
        return (e.nameEx + " " + e.code + " " + e.indexName).toLowerCase().includes(q);
      });
      const trackOptions = tracks.map((t) => '<option value="' + t.id + '">' + escapeHtml(t.nameEx) + "</option>").join("");

      const addPanelHtml = addEtfOpen
        ? '<div class="fm-st-inline-panel" data-role="add-etf-panel">' +
            '<div class="fm-st-panel-head"><span class="fm-st-panel-badge">+ 新增标的至策略 A 标的池</span><span class="fm-st-inline-note">新增后固化单一基准口径并立即同步「趋势划分」</span></div>' +
            '<div class="fm-st-row">' +
              '<label class="fm-st-field"><span>ETF 代码</span><input type="text" class="fm-st-input" style="width:104px;" placeholder="512800.SH" data-role="add-code" /></label>' +
              '<label class="fm-st-field"><span>标的简称</span><input type="text" class="fm-st-input" style="width:104px;" placeholder="银行龙头" data-role="add-name" /></label>' +
              '<label class="fm-st-field"><span>所属赛道</span><select class="fm-st-select" data-role="add-track">' + trackOptions + "</select></label>" +
              '<label class="fm-st-field"><span>跟踪指数名</span><input type="text" class="fm-st-input" style="width:152px;" placeholder="中证银行指数" data-role="add-index" /></label>' +
              '<label class="fm-st-field"><span>固定口径</span><select class="fm-st-select" data-role="add-src"><option value="index">跟踪指数</option><option value="nav">ETF复权</option></select></label>' +
            "</div>" +
            '<div class="fm-st-row" style="justify-content:space-between;">' +
              '<span class="fm-st-error">' + escapeHtml(addEtfError) + "</span>" +
              '<div class="fm-st-row" style="gap:6px;">' +
                '<button type="button" class="fm-st-btn" data-role="cancel-add-etf">取消</button>' +
                '<button type="button" class="fm-st-btn fm-st-btn--primary" data-role="submit-add-etf">确认新增并留痕</button>' +
              "</div>" +
            "</div>" +
          "</div>"
        : "";

      const rowsHtml = filtered.map((e) => {
        const trackObj = tracks.find((t) => t.id === e.trackId);
        const trackLabel = trackObj ? trackObj.nameEx : e.trackId;
        const isPaused = e.enabled === false;

        if (replaceEtfId === e.id) {
          return (
            '<tr data-etf-row="' + escapeHtml(e.id) + '">' +
              '<td colspan="6" style="padding:8px;background:var(--surface-tint);white-space:normal;">' +
                '<div class="fm-st-inline-panel" style="box-shadow:none;">' +
                  '<div class="fm-st-panel-head"><span class="fm-st-panel-badge">替换标的 · ' + escapeHtml(e.nameEx) + ' (' + escapeHtml(e.code) + ')</span><span class="fm-st-inline-note">替换后自动留痕并同步趋势图</span></div>' +
                  '<div class="fm-st-row">' +
                    '<label class="fm-st-field"><span>新代码</span><input type="text" class="fm-st-input" style="width:100px;" data-role="rep-code" value="' + escapeHtml(e.code) + '" /></label>' +
                    '<label class="fm-st-field"><span>新简称</span><input type="text" class="fm-st-input" style="width:100px;" data-role="rep-name" value="' + escapeHtml(e.nameEx) + '" /></label>' +
                    '<label class="fm-st-field"><span>赛道</span><select class="fm-st-select" data-role="rep-track">' +
                      tracks.map((t) => '<option value="' + t.id + '"' + (t.id === e.trackId ? " selected" : "") + ">" + escapeHtml(t.nameEx) + "</option>").join("") +
                    "</select></label>" +
                    '<label class="fm-st-field"><span>跟踪指数</span><input type="text" class="fm-st-input" style="width:150px;" data-role="rep-index" value="' + escapeHtml(e.indexName) + '" /></label>' +
                    '<label class="fm-st-field"><span>固定口径</span><select class="fm-st-select" data-role="rep-src">' +
                      '<option value="index"' + (e.source === "index" ? " selected" : "") + '>跟踪指数</option>' +
                      '<option value="nav"' + (e.source === "nav" ? " selected" : "") + '>ETF复权</option>' +
                    "</select></label>" +
                  "</div>" +
                  '<div class="fm-st-row" style="justify-content:space-between;">' +
                    '<span class="fm-st-error">' + escapeHtml(replaceEtfError) + "</span>" +
                    '<div class="fm-st-row" style="gap:6px;">' +
                      '<button type="button" class="fm-st-btn" data-role="cancel-rep-etf">取消</button>' +
                      '<button type="button" class="fm-st-btn fm-st-btn--primary" data-role="submit-rep-etf" data-id="' + escapeHtml(e.id) + '">确认替换</button>' +
                    "</div>" +
                  "</div>" +
                "</div>" +
              "</td>" +
            "</tr>"
          );
        }

        return (
          '<tr class="' + (isPaused ? "is-paused" : "") + '">' +
            "<td>" + escapeHtml(trackLabel) + "</td>" +
            '<td><strong>' + escapeHtml(e.nameEx) + '</strong><span class="fm-st-mono">' + escapeHtml(e.code) + "</span></td>" +
            '<td><span class="fm-st-ellipsis" title="' + escapeHtml(e.indexName) + '">' + escapeHtml(e.indexName) + "</span></td>" +
            "<td>" +
              '<div class="fm-st-seg" role="group" aria-label="固定口径">' +
                '<button type="button" class="fm-st-seg-btn" data-etf-src="' + escapeHtml(e.id) + '" data-val="index" aria-pressed="' + (e.source === "index") + '">跟踪指数</button>' +
                '<button type="button" class="fm-st-seg-btn" data-etf-src="' + escapeHtml(e.id) + '" data-val="nav" aria-pressed="' + (e.source === "nav") + '">ETF复权</button>' +
              "</div>" +
            "</td>" +
            "<td>" +
              '<button type="button" class="fm-st-switch" style="height:24px;padding:0 8px;font-size:var(--fs-xs);" data-etf-toggle="' + escapeHtml(e.id) + '" aria-pressed="' + (!isPaused) + '">' + (isPaused ? "已停用" : "启用中") + "</button>" +
            "</td>" +
            "<td>" +
              '<button type="button" class="fm-st-btn fm-st-btn--ghost" style="height:24px;padding:0 7px;" data-etf-replace="' + escapeHtml(e.id) + '">替换</button>' +
            "</td>" +
          "</tr>"
        );
      }).join("");

      return (
        '<div class="fm-st-sec-head">' +
          "<h3>" + (isAbs ? "02 业务线参数" : "策略参数") + "</h3>" +
          '<span class="fm-st-sec-sub">固化每只标的单一统计口径，防止波段顶底漂移</span>' +
        "</div>" +
        subTabsBarHtml +
        '<div class="fm-st-group fm-st-group--full">' +
          '<div class="fm-st-pool-head">' +
            '<div class="fm-st-pool-left">' +
              '<select class="fm-st-select" style="height:28px;font-size:var(--fs-sm);" data-role="pool-track">' +
                '<option value="all"' + (poolTrackFilter === "all" ? " selected" : "") + '>全部赛道 (' + catalog.length + ")</option>" +
                tracks.map((t) => '<option value="' + t.id + '"' + (poolTrackFilter === t.id ? " selected" : "") + ">" + escapeHtml(t.nameEx) + "</option>").join("") +
              "</select>" +
              '<input type="search" class="fm-st-input" style="height:28px;width:176px;font-size:var(--fs-sm);" placeholder="搜名称 / 代码 / 指数…" data-role="pool-search" value="' + escapeHtml(poolQuery) + '" />' +
            "</div>" +
            '<button type="button" class="fm-st-btn fm-st-btn--primary" data-role="open-add-etf">+ 新增标的</button>' +
          "</div>" +
          addPanelHtml +
          '<div class="fm-st-table-wrap">' +
            '<table class="fm-st-table">' +
              '<thead><tr><th>赛道</th><th>标的 / 代码</th><th>跟踪指数</th><th>固定基准口径</th><th>状态</th><th>操作</th></tr></thead>' +
              "<tbody>" + (rowsHtml || '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:18px;">无匹配标的</td></tr>') + "</tbody>" +
            "</table>" +
          "</div>" +
        "</div>"
      );
    }

    /* ========== 3. 周期待办（节点提醒 + 周期例行任务全量管理，均支持删除） ========== */
    function renderRoutinesSection(isAbs) {
      const routines = routineDraft || [];
      const addRtPanel = addRoutineOpen
        ? '<div class="fm-st-inline-panel" data-role="add-rt-panel">' +
            '<div class="fm-st-panel-head"><span class="fm-st-panel-badge">+ 新增周期待办</span><span class="fm-st-inline-note">保存后自动同步工作台「定期待办」与「未来计划」</span></div>' +
            '<div class="fm-st-row">' +
              '<label class="fm-st-field"><span>任务名称</span><input type="text" class="fm-st-input" style="width:220px;" placeholder="如：每周核对场外闲置现金" data-role="rt-new-title" /></label>' +
              '<label class="fm-st-field"><span>触发节拍</span><select class="fm-st-select" data-role="rt-new-cadence">' +
                CADENCE_OPTIONS.map((c) => '<option value="' + escapeHtml(c.cadence) + '" data-freq="' + c.freq + '">' + escapeHtml(c.cadence) + "</option>").join("") +
              "</select></label>" +
              '<label class="fm-st-field"><span>任务类型</span><select class="fm-st-select" data-role="rt-new-type">' +
                '<option value="周期巡检">周期巡检</option><option value="核对补录">核对补录</option><option value="复盘保养">复盘保养</option><option value="资金分配">资金分配</option>' +
              "</select></label>" +
            "</div>" +
            '<div class="fm-st-row" style="justify-content:space-between;">' +
              '<span class="fm-st-error">' + escapeHtml(addRoutineError) + "</span>" +
              '<div class="fm-st-row" style="gap:6px;">' +
                '<button type="button" class="fm-st-btn" data-role="cancel-add-rt">取消</button>' +
                '<button type="button" class="fm-st-btn fm-st-btn--primary" data-role="submit-add-rt">加入计划</button>' +
              "</div>" +
            "</div>" +
          "</div>"
        : "";

      const rtRowsHtml = routines.length
        ? routines.map((r, idx) => {
            const cadOpts = CADENCE_OPTIONS.map((c) =>
              '<option value="' + escapeHtml(c.cadence) + '"' + (c.cadence === r.cadence ? " selected" : "") + ">" + escapeHtml(c.cadence) + "</option>"
            ).join("");
            return (
              '<tr class="' + (r.enabled ? "" : "is-paused") + '">' +
                "<td><strong>" + escapeHtml(r.title) + "</strong></td>" +
                '<td><span class="fm-st-pill">' + escapeHtml(r.archetype) + "</span></td>" +
                '<td><select class="fm-st-select" style="height:26px;font-size:var(--fs-sm);" data-rt-cadence="' + idx + '">' + cadOpts + "</select></td>" +
                '<td style="color:var(--text-secondary);">' + escapeHtml(r.target || "工作台") + "</td>" +
                '<td class="fm-st-num">' +
                  '<button type="button" class="fm-st-switch" style="height:24px;padding:0 8px;font-size:var(--fs-xs);" data-rt-toggle="' + idx + '" aria-pressed="' + r.enabled + '">' + (r.enabled ? "启用中" : "已暂停") + "</button>" +
                  ' <button type="button" class="fm-st-btn fm-st-btn--ghost" style="height:24px;padding:0 6px;" data-rt-del="' + idx + '" title="从周期待办计划中删除">删除</button>' +
                "</td>" +
              "</tr>"
            );
          }).join("")
        : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:18px;">暂无周期待办，点击右上角「+ 新增待办」添加</td></tr>';

      return (
        '<div class="fm-st-sec-head">' +
          "<h3>" + (isAbs ? "03 周期待办与提醒规则" : "周期待办") + "</h3>" +
          '<span class="fm-st-sec-sub">统一驱动工作台「定期待办」与「未来计划」</span>' +
        "</div>" +

        '<div class="fm-st-group">' +
          '<div class="fm-st-group-desc">' +
            "<h4>节点与过期提醒</h4>" +
            "<p>触发工作台预警</p>" +
          "</div>" +
          '<div class="fm-st-group-body">' +
            '<div class="fm-st-kv-grid">' +
              '<label class="fm-st-kv-cell" title="在每月月底倒数第 N 个交易日提醒变现停泊债以备次月买入"><span class="fm-st-kv-label">备资提醒（月底倒数）</span><div class="fm-st-input-box"><input type="number" min="1" max="5" step="1" data-a="preCloseRemindDays" value="' + alertDraft.preCloseRemindDays + '" /><span class="fm-st-affix">交易日</span></div></label>' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">行情过期告警</span><div class="fm-st-input-box"><input type="number" min="1" max="168" step="1" data-a="staleAlertHours" value="' + alertDraft.staleAlertHours + '" /><span class="fm-st-affix">小时</span></div></label>' +
            "</div>" +
            '<div class="fm-st-kv-grid">' +
              '<div class="fm-st-toggle-item">' +
                '<div class="fm-st-toggle-info"><strong>季末结算窗提醒</strong><span>季末检查账本 B 超前高分流</span></div>' +
                '<button type="button" class="fm-st-switch" data-atoggle="quarterWindowRemind" aria-pressed="' + alertDraft.quarterWindowRemind + '">' + (alertDraft.quarterWindowRemind ? "已开启" : "已关闭") + "</button>" +
              "</div>" +
              '<div class="fm-st-toggle-item">' +
                '<div class="fm-st-toggle-info"><strong>年末结算窗提醒</strong><span>年末检查账本 A / B 锁定盈利</span></div>' +
                '<button type="button" class="fm-st-switch" data-atoggle="yearWindowRemind" aria-pressed="' + alertDraft.yearWindowRemind + '">' + (alertDraft.yearWindowRemind ? "已开启" : "已关闭") + "</button>" +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>" +

        '<div class="fm-st-group fm-st-group--full">' +
          '<div class="fm-st-pool-head">' +
            '<div class="fm-st-pool-left">' +
              '<h4 class="fm-st-card-title">周期例行任务（' + routines.filter((r) => r.enabled).length + " / " + routines.length + " 启用）</h4>" +
              '<span class="fm-st-inline-note">支持调整节拍、启停、删除与新增，保存后同步工作台</span>' +
            "</div>" +
            '<button type="button" class="fm-st-btn fm-st-btn--primary" data-role="open-add-rt">+ 新增待办</button>' +
          "</div>" +
          addRtPanel +
          '<div class="fm-st-table-wrap">' +
            '<table class="fm-st-table">' +
              '<thead><tr><th>例行任务</th><th>类型</th><th>触发节拍</th><th>关联页面</th><th class="fm-st-num">操作</th></tr></thead>' +
              "<tbody>" + rtRowsHtml + "</tbody>" +
            "</table>" +
          "</div>" +
        "</div>"
      );
    }

    /* ========== 4. 数据与 AI（纯 API 配置，去服务商枚举，零耦合） ========== */
    function renderIntegrationsSection(isAbs) {
      const id = intDraft || {};
      const mPingHtml = marketPing
        ? '<span class="fm-st-ping-res ' + (marketPing.ok ? "fm-st-ping-res--ok" : "fm-st-ping-res--warn") + '">' + escapeHtml(marketPing.text) + "</span>"
        : '<span class="fm-st-inline-note">统一走自定义 HTTP 行情接口，Token 仅存本机环境</span>';
      const aPingHtml = aiPing
        ? '<span class="fm-st-ping-res ' + (aiPing.ok ? "fm-st-ping-res--ok" : "fm-st-ping-res--warn") + '">' + escapeHtml(aiPing.text) + "</span>"
        : '<span class="fm-st-inline-note">通用 OpenAI 兼容协议，支持任意云端代理或本地模型</span>';

      return (
        '<div class="fm-st-sec-head">' +
          "<h3>" + (isAbs ? "04 数据与 AI 接口配置" : "数据与 AI") + "</h3>" +
          '<span class="fm-st-sec-sub">纯 API 协议接入，不绑定特定服务商，密钥脱敏留痕</span>' +
        "</div>" +

        '<div class="fm-st-group">' +
          '<div class="fm-st-group-desc">' +
            "<h4>行情数据接口</h4>" +
            "<p>驱动指数与净值更新</p>" +
          "</div>" +
          '<div class="fm-st-group-body">' +
            '<div class="fm-st-kv-grid">' +
              '<label class="fm-st-kv-cell fm-st-kv-cell--full"><span class="fm-st-kv-label">接口 Base URL</span><div class="fm-st-input-box fm-st-input-box--wide fm-st-input-box--mono"><input type="text" data-i="marketBaseUrl" placeholder="http://127.0.0.1:8080/api/market" value="' + escapeHtml(id.marketBaseUrl || "") + '" /></div></label>' +
              '<label class="fm-st-kv-cell fm-st-kv-cell--full"><span class="fm-st-kv-label">API Token</span>' +
                '<div class="fm-st-input-box fm-st-input-box--wide fm-st-input-box--mono">' +
                  '<input type="' + (showMarketToken ? "text" : "password") + '" data-i="marketToken" placeholder="选填：行情接口鉴权 Token（本地服务可留空）" value="' + escapeHtml(id.marketToken || "") + '" autocomplete="off" />' +
                  '<button type="button" class="fm-st-affix-btn" data-role="toggle-m-token">' + (showMarketToken ? "隐藏" : "显示") + "</button>" +
                "</div>" +
              "</label>" +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">收盘自动拉取</span><div class="fm-st-input-box"><input type="text" data-i="autoSyncTime" value="' + escapeHtml(id.autoSyncTime || "15:35") + '" style="text-align:center;" /><span class="fm-st-affix">交易日</span></div></label>' +
              '<div class="fm-st-toggle-item">' +
                '<div class="fm-st-toggle-info"><strong>自动拉取并重算趋势</strong><span>关闭后需手动同步</span></div>' +
                '<button type="button" class="fm-st-switch" data-itoggle="autoSyncEnabled" aria-pressed="' + Boolean(id.autoSyncEnabled) + '">' + (id.autoSyncEnabled ? "已开启" : "已关闭") + "</button>" +
              "</div>" +
            "</div>" +
            '<div class="fm-st-row" style="justify-content:space-between;">' +
              mPingHtml +
              '<button type="button" class="fm-st-btn" data-role="ping-market">测试行情连通</button>' +
            "</div>" +
          "</div>" +
        "</div>" +

        '<div class="fm-st-group">' +
          '<div class="fm-st-group-desc">' +
            "<h4>AI 模型接口</h4>" +
            "<p>OpenAI 兼容协议</p>" +
          "</div>" +
          '<div class="fm-st-group-body">' +
            '<div class="fm-st-kv-grid">' +
              '<label class="fm-st-kv-cell fm-st-kv-cell--full"><span class="fm-st-kv-label">API Base URL</span><div class="fm-st-input-box fm-st-input-box--wide fm-st-input-box--mono"><input type="text" data-i="aiBaseUrl" placeholder="https://api.openai.com/v1 或自定义中转/本地地址" value="' + escapeHtml(id.aiBaseUrl || "") + '" /></div></label>' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">Model ID</span><div class="fm-st-input-box fm-st-input-box--mono" style="width:158px;"><input type="text" data-i="aiModel" placeholder="如 gemini-2.5-pro / deepseek-chat" value="' + escapeHtml(id.aiModel || "") + '" /></div></label>' +
              '<div class="fm-st-toggle-item">' +
                '<div class="fm-st-toggle-info"><strong>AI 只读安全护栏</strong><span>仅分析审计，禁自动下单</span></div>' +
                '<button type="button" class="fm-st-switch fm-st-switch--lock" data-itoggle="aiReadOnlyGuard" aria-pressed="' + Boolean(id.aiReadOnlyGuard) + '">' + (id.aiReadOnlyGuard ? (LOCK_SVG + "只读已锁") : (UNLOCK_SVG + "已放宽")) + "</button>" +
              "</div>" +
              '<label class="fm-st-kv-cell fm-st-kv-cell--full"><span class="fm-st-kv-label">API Key</span>' +
                '<div class="fm-st-input-box fm-st-input-box--wide fm-st-input-box--mono">' +
                  '<input type="' + (showAiKey ? "text" : "password") + '" data-i="aiApiKey" placeholder="输入模型 API Key（本地模型可留空）" value="' + escapeHtml(id.aiApiKey || "") + '" autocomplete="off" />' +
                  '<button type="button" class="fm-st-affix-btn" data-role="toggle-ai-key">' + (showAiKey ? "隐藏" : "显示") + "</button>" +
                "</div>" +
              "</label>" +
            "</div>" +
            '<div class="fm-st-row" style="justify-content:space-between;">' +
              aPingHtml +
              '<button type="button" class="fm-st-btn" data-role="ping-ai">测试 AI 连通</button>' +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }

    /* ========== 5. 版本日志（独立不可变审计页签，带领域轻筛） ========== */
    function renderAuditSection(isAbs) {
      const revsAll = pStore ? pStore.getRuleRevisions() : [];
      const revs = revsAll.filter((r) => {
        if (revDomainFilter === "all") return true;
        const d = String(r.domain || "");
        if (revDomainFilter === "funding") return d.includes("资金");
        if (revDomainFilter === "strategy") return d.includes("策略");
        if (revDomainFilter === "routines") return d.includes("待办") || d.includes("定期") || d.includes("提醒");
        return d.includes("数据") || d.includes("AI");
      });

      const revHtml = revs.length
        ? revs.map((r) =>
            '<div class="fm-st-rev-item">' +
              '<div class="fm-st-rev-top">' +
                '<div class="fm-st-rev-left">' +
                  '<span class="fm-st-rev-ver">' + escapeHtml(r.version) + "</span>" +
                  '<span class="fm-st-rev-domain">' + escapeHtml(r.domain) + "</span>" +
                  '<span class="fm-st-rev-summary">' + escapeHtml(r.summary) + "</span>" +
                "</div>" +
                '<span class="fm-st-rev-date">' + escapeHtml(r.date) + "</span>" +
              "</div>" +
              '<div class="fm-st-rev-reason">变更理由：' + escapeHtml(r.reason) + "</div>" +
              (r.changes && r.changes.length
                ? '<div class="fm-st-rev-diffs">' + r.changes.map((c) => '<span class="fm-st-rev-chip">' + escapeHtml(c) + "</span>").join("") + "</div>"
                : "") +
            "</div>"
          ).join("")
        : '<div class="fm-st-inline-note" style="padding:18px 0;text-align:center;">该分类下暂无规则变更记录。</div>';

      return (
        '<div class="fm-st-sec-head">' +
          "<h3>" + (isAbs ? "05 规则版本审计日志" : "版本日志") + "</h3>" +
          '<span class="fm-st-sec-sub">不可变规则演变留痕 · 每次保存递增版本，密钥自动脱敏</span>' +
        "</div>" +

        '<div class="fm-st-group fm-st-group--full">' +
          '<div class="fm-st-pool-head">' +
            '<h4 class="fm-st-card-title">全部规则变更记录（' + revs.length + " / " + revsAll.length + " 版）</h4>" +
            '<div class="fm-st-seg" role="group" aria-label="日志分类筛选">' +
              '<button type="button" class="fm-st-seg-btn" data-rdom="all" aria-pressed="' + (revDomainFilter === "all") + '">全部</button>' +
              '<button type="button" class="fm-st-seg-btn" data-rdom="funding" aria-pressed="' + (revDomainFilter === "funding") + '">资金规则</button>' +
              '<button type="button" class="fm-st-seg-btn" data-rdom="strategy" aria-pressed="' + (revDomainFilter === "strategy") + '">策略参数</button>' +
              '<button type="button" class="fm-st-seg-btn" data-rdom="routines" aria-pressed="' + (revDomainFilter === "routines") + '">周期待办</button>' +
              '<button type="button" class="fm-st-seg-btn" data-rdom="integrations" aria-pressed="' + (revDomainFilter === "integrations") + '">数据与 AI</button>' +
            "</div>" +
          "</div>" +
          '<div class="fm-st-rev-list">' + revHtml + "</div>" +
        "</div>"
      );
    }

    function getActiveDirtyState() {
      if (section === "funding") {
        const diffs = getFundingDiffs();
        const sumOk = (fundingDraft.extA + fundingDraft.extB + fundingDraft.extC) === 100;
        const bQOk = (fundingDraft.bQToC + fundingDraft.bQToA) <= 100;
        return {
          diffs,
          valid: sumOk && bQOk,
          invalidHint: !sumOk ? "外部切分合计须为 100%" : (!bQOk ? "B 分流比例合计不能超 100%" : ""),
          reason: fundingReason,
          requireReason: true,
          saveLabel: "保存为新版本"
        };
      }
      if (section === "strategies") {
        return {
          diffs: strategyTab === "rotation" ? getStratDiffs() : [],
          valid: true,
          invalidHint: "",
          reason: stratReason,
          requireReason: true,
          saveLabel: "保存参数并留痕"
        };
      }
      if (section === "routines") {
        return {
          diffs: getRoutineAndAlertDiffs(),
          valid: true,
          invalidHint: "",
          reason: routineReason,
          requireReason: false,
          saveLabel: "保存并同步工作台"
        };
      }
      if (section === "integrations") {
        return {
          diffs: getIntegrationDiffs(),
          valid: true,
          invalidHint: "",
          reason: intReason,
          requireReason: false,
          saveLabel: "保存接口配置"
        };
      }
      return { diffs: [], valid: true, invalidHint: "", reason: "", requireReason: false, saveLabel: "" };
    }

    function buildDirtyBarHtml() {
      const isEmpty = mode === "empty";
      const dirty = isEmpty ? { diffs: [] } : getActiveDirtyState();
      if (!dirty.diffs.length) return "";
      const canSave = dirty.diffs.length > 0 && dirty.valid && (!dirty.requireReason || String(dirty.reason || "").trim().length > 0);
      return (
        '<div class="fm-st-dirty-bar" role="region" aria-label="未保存配置变更">' +
          '<div class="fm-st-dirty-info">' +
            '<span class="fm-st-dirty-dot"></span>' +
            "<span><strong>待保存 " + dirty.diffs.length + " 项：</strong>" + escapeHtml(dirty.diffs.slice(0, 2).join("；") + (dirty.diffs.length > 2 ? " 等" : "")) + "</span>" +
          "</div>" +
          '<div class="fm-st-dirty-actions">' +
            (dirty.invalidHint
              ? '<span style="color:#fca5a5;font-size:var(--fs-xs);font-weight:600;">⚠ ' + escapeHtml(dirty.invalidHint) + "</span>"
              : '<input type="text" class="fm-st-reason-input" data-role="dirty-reason" placeholder="' + (dirty.requireReason ? "必填：填写本次变更理由（写入版本日志）…" : "选填：变更备注…") + '" value="' + escapeHtml(dirty.reason) + '" />') +
            '<button type="button" class="fm-st-dirty-cancel" data-role="dirty-discard">放弃</button>' +
            '<button type="button" class="fm-st-dirty-save" data-role="dirty-save" ' + (canSave ? "" : "disabled") + ">" + escapeHtml(dirty.saveLabel) + "</button>" +
          "</div>" +
        "</div>"
      );
    }

    function bindDirtyBarEvents() {
      const reasonInp = container.querySelector('[data-role="dirty-reason"]');
      if (reasonInp) {
        reasonInp.addEventListener("input", () => {
          if (section === "funding") fundingReason = reasonInp.value;
          else if (section === "strategies") stratReason = reasonInp.value;
          else if (section === "routines") routineReason = reasonInp.value;
          else if (section === "integrations") intReason = reasonInp.value;
          const saveBtn = container.querySelector('[data-role="dirty-save"]');
          const st = getActiveDirtyState();
          if (saveBtn) saveBtn.disabled = !(st.diffs.length > 0 && st.valid && (!st.requireReason || String(st.reason || "").trim().length > 0));
        });
      }

      const discardBtn = container.querySelector('[data-role="dirty-discard"]');
      if (discardBtn) {
        discardBtn.addEventListener("click", () => {
          if (section === "funding") { fundingReason = ""; pendingValveConfirm = null; syncDraftsFromStores(true); }
          else if (section === "strategies") { stratReason = ""; syncDraftsFromStores(true); }
          else if (section === "routines") { routineReason = ""; addRoutineOpen = false; syncDraftsFromStores(true); }
          else if (section === "integrations") { intReason = ""; marketPing = null; aiPing = null; syncDraftsFromStores(true); }
          render(true);
        });
      }

      const saveBtn = container.querySelector('[data-role="dirty-save"]');
      if (saveBtn) {
        saveBtn.addEventListener("click", () => {
          if (section === "funding" && pStore) {
            pStore.setFundingPolicy({
              externalA: fundingDraft.extA / 100,
              externalB: fundingDraft.extB / 100,
              externalC: fundingDraft.extC / 100,
              bCapOfOffense: fundingDraft.bCap / 100,
              bQuarterToC: fundingDraft.bQToC / 100,
              bQuarterToA: fundingDraft.bQToA / 100,
              aYearToC: fundingDraft.aYToC / 100,
              lockCNoOutflow: fundingDraft.lockCNoOutflow,
              lockNoBailoutB: fundingDraft.lockNoBailoutB
            }, { reason: fundingReason });
            fundingReason = "";
            pendingValveConfirm = null;
            syncDraftsFromStores(true);
            const ver = (pStore.getRuleRevisions()[0] || {}).version || "新版本";
            markBackContextDone("资金规则已保存为 " + ver + " 并同步至资金台账");
            showToast("资金规则已保存为 " + ver + "，仅对后续资金流生效");
            if (opts.onSaved) opts.onSaved({ section: "funding", version: ver });
          } else if (section === "strategies" && pStore) {
            const oldTh = tStore ? Math.round(tStore.getThreshold() * 100) : 15;
            if (tStore && oldTh !== stratDraft.waveThresholdPct) {
              tStore.setThreshold(stratDraft.waveThresholdPct / 100);
            }
            const bonds = stratDraft.parkingBondsText.split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean);
            pStore.setSystemPrefs({
              entryThresholdPct: stratDraft.entryThresholdPct,
              releaseDivisor: stratDraft.releaseDivisor,
              releaseMinYuan: stratDraft.releaseMinYuan,
              riskLinePct: stratDraft.riskLinePct,
              cooldownMonths: stratDraft.cooldownMonths,
              parkingBonds: bonds,
              statWinShortDays: stratDraft.statWinShortDays,
              statWinWeightDays: stratDraft.statWinWeightDays,
              scaleFloorPct: stratDraft.scaleFloorPct,
              minSampleMonths: stratDraft.minSampleMonths,
              baseMetricPresetPct: stratDraft.baseMetricPresetPct,
              evalSampleCount: stratDraft.evalSampleCount,
              evalFloor: stratDraft.evalFloor
            }, { domain: "策略 A · 策略参数", reason: stratReason, recordRevision: true });
            if (oldTh !== stratDraft.waveThresholdPct) {
              pStore.recordRuleRevision({
                domain: "策略 A · 信号门槛",
                summary: "调整周期切换阈值 ±" + oldTh + "% → ±" + stratDraft.waveThresholdPct + "%",
                reason: stratReason,
                changes: ["周期切换阈值 ±" + oldTh + "% → ±" + stratDraft.waveThresholdPct + "%"]
              });
            }
            stratReason = "";
            syncDraftsFromStores(true);
            markBackContextDone("策略 A 参数已保存并同步至决策与趋势页");
            showToast("策略 A 参数已保存并记入版本日志");
            if (opts.onSaved) opts.onSaved({ section: "strategy", type: "params" });
          } else if (section === "routines" && pStore) {
            pStore.setSystemPrefs({
              preCloseRemindDays: alertDraft.preCloseRemindDays,
              quarterWindowRemind: alertDraft.quarterWindowRemind,
              yearWindowRemind: alertDraft.yearWindowRemind,
              staleAlertHours: alertDraft.staleAlertHours
            }, { domain: "周期待办", reason: routineReason || "更新提醒节点偏好", recordRevision: true });
            if (pStore.setRoutineSchedules && routineDraft) {
              pStore.setRoutineSchedules(routineDraft, { domain: "周期待办", reason: routineReason || "更新工作台周期例行任务" });
            }
            routineReason = "";
            syncDraftsFromStores(true);
            markBackContextDone("周期待办与提醒已保存并同步工作台");
            showToast("周期待办与提醒已保存并同步工作台");
            if (opts.onSaved) opts.onSaved({ section: "routines" });
          } else if (section === "integrations" && pStore && pStore.setIntegrationPrefs) {
            pStore.setIntegrationPrefs(intDraft, { reason: intReason || "维护行情接口与 AI 模型配置" });
            intReason = "";
            syncDraftsFromStores(true);
            markBackContextDone("数据与 AI 接口配置已保存");
            showToast("数据与 AI 接口配置已保存（密钥已脱敏留痕）");
            if (opts.onSaved) opts.onSaved({ section: "integrations" });
          }
          render(true);
        });
      }
    }

    function syncDirtyBarInPlace() {
      const slot = container.querySelector('[data-role="dirty-slot"]');
      if (slot) {
        slot.innerHTML = buildDirtyBarHtml();
        bindDirtyBarEvents();
      }
      const advSlot = container.querySelector('[data-role="adv-dirty-slot"]');
      if (advSlot && section === "strategies") {
        const advDiffs = getAdvStratDiffs();
        advSlot.innerHTML = advDiffs.length ? '<span class="fm-st-adv-dirty">已改 ' + advDiffs.length + " 项</span>" : "";
      }
    }

    function render(preserveScroll) {
      const prevScroll = preserveScroll && container.querySelector(".fm-st-main") ? container.querySelector(".fm-st-main").scrollTop : 0;
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";

      const revs = pStore ? pStore.getRuleRevisions() : [];
      const curVer = revs[0] ? revs[0].version : "v4.0";

      const backDone = Boolean(backContext && backContext.done);
      const contextBarHtml = backContext
        ? '<div class="fm-st-context-bar">' +
            '<div class="fm-st-context-left">' +
              '<button type="button" class="fm-st-back' + (backDone ? " fm-st-back--done" : "") + '" data-role="back-btn">' +
                escapeHtml(isAbs ? (backContext.labelAbstract || "← 返回来源页") : (backContext.labelExample || "← 返回来源页")) +
              "</button>" +
              '<span class="fm-st-context-hint">' + escapeHtml(backDone ? (backContext.doneText || "配置已更新并生效，可返回查看") : (backContext.hint || "修改并保存后自动同步回来源页面")) + "</span>" +
            "</div>" +
            '<span class="fm-st-context-tag' + (backDone ? " fm-st-context-tag--done" : "") + '">' + (backDone ? "✓ 已生效 · 可返航" : "规则唯一真源") + "</span>" +
          "</div>"
        : "";

      let bodyHtml = "";
      if (isEmpty) {
        bodyHtml =
          '<div class="fm-st-empty">' +
            "<strong>尚未初始化系统规则</strong>" +
            "<span>建议先确认「资金规则」与「策略参数」，再启用工作台与月度决策。</span>" +
          "</div>";
      } else if (section === "funding") {
        bodyHtml = renderFundingSection(isAbs);
      } else if (section === "strategies") {
        bodyHtml = renderStrategyASection(isAbs);
      } else if (section === "routines") {
        bodyHtml = renderRoutinesSection(isAbs);
      } else if (section === "integrations") {
        bodyHtml = renderIntegrationsSection(isAbs);
      } else {
        bodyHtml = renderAuditSection(isAbs);
      }

      const dirtyBarHtml = buildDirtyBarHtml();
      const toastHtml = toastText && !dirtyBarHtml
        ? '<div class="fm-st-toast" role="status">✓ ' + escapeHtml(toastText) + "</div>"
        : "";
      const mainCls = "fm-st-main" + ((section === "funding" || section === "integrations") && !dirtyBarHtml && !pendingValveConfirm ? " fm-st-main--tight" : "");

      container.innerHTML =
        '<div class="fm-st' + (fixedHeight ? " fm-st--fixed" : "") + '" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="fm-st-card">' +
            contextBarHtml +
            '<div class="fm-st-shell">' +
              '<nav class="fm-st-nav" aria-label="系统设置分区">' +
                '<div class="fm-st-nav-title"><span>系统设置</span><span class="fm-st-ver-pill">' + escapeHtml(curVer) + "</span></div>" +
                '<button type="button" class="fm-st-nav-btn" data-sec="funding" aria-current="' + (section === "funding" ? "page" : "false") + '"><span>资金规则</span></button>' +
                '<button type="button" class="fm-st-nav-btn" data-sec="strategies" aria-current="' + (section === "strategies" ? "page" : "false") + '"><span>策略参数</span></button>' +
                '<button type="button" class="fm-st-nav-btn" data-sec="routines" aria-current="' + (section === "routines" ? "page" : "false") + '"><span>周期待办</span></button>' +
                '<button type="button" class="fm-st-nav-btn" data-sec="integrations" aria-current="' + (section === "integrations" ? "page" : "false") + '"><span>数据与 AI</span></button>' +
                '<button type="button" class="fm-st-nav-btn" data-sec="audit" aria-current="' + (section === "audit" ? "page" : "false") + '"><span>版本日志</span></button>' +
              "</nav>" +
              '<div class="fm-st-main-wrap">' +
                '<div class="' + mainCls + '">' + bodyHtml + "</div>" +
                '<div data-role="dirty-slot">' + dirtyBarHtml + "</div>" +
                '<div data-role="toast-slot">' + toastHtml + "</div>" +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>";

      bindEvents();
      if (preserveScroll) {
        const m = container.querySelector(".fm-st-main");
        if (m) m.scrollTop = prevScroll;
      }
    }

    function bindEvents() {
      const backBtn = container.querySelector('[data-role="back-btn"]');
      if (backBtn) backBtn.addEventListener("click", () => { if (opts.onBack) opts.onBack(); });

      container.querySelectorAll("[data-sec]").forEach((btn) => {
        btn.addEventListener("click", () => {
          section = normalizeSection(btn.getAttribute("data-sec"));
          pendingValveConfirm = null;
          render(false);
        });
      });

      container.querySelectorAll("[data-stab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          strategyTab = btn.getAttribute("data-stab") || "rotation";
          render(false);
        });
      });

      container.querySelectorAll("[data-sview]").forEach((btn) => {
        btn.addEventListener("click", () => {
          strategySubView = btn.getAttribute("data-sview") || "params";
          render(false);
        });
      });

      /* 1. 资金规则输入联动（原地更新，绝不丢光标） */
      container.querySelectorAll("[data-f]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const k = inp.getAttribute("data-f");
          fundingDraft[k] = Math.max(0, Math.min(100, Math.round(Number(inp.value) || 0)));
          syncFundingLiveDom();
          syncDirtyBarInPlace();
        });
      });

      container.querySelectorAll("[data-valve]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const k = btn.getAttribute("data-valve");
          if (fundingDraft[k]) {
            pendingValveConfirm = k;
            render(true);
          } else {
            fundingDraft[k] = true;
            pendingValveConfirm = null;
            render(true);
          }
        });
      });

      const confirmUnlock = container.querySelector('[data-role="confirm-unlock-valve"]');
      if (confirmUnlock) {
        confirmUnlock.addEventListener("click", () => {
          if (pendingValveConfirm) fundingDraft[pendingValveConfirm] = false;
          pendingValveConfirm = null;
          render(true);
        });
      }
      const cancelUnlock = container.querySelector('[data-role="cancel-unlock-valve"]');
      if (cancelUnlock) {
        cancelUnlock.addEventListener("click", () => {
          pendingValveConfirm = null;
          render(true);
        });
      }

      /* 2. 策略 A 参数 & 标的池 */
      const toggleAdv = container.querySelector('[data-role="toggle-adv"]');
      if (toggleAdv) {
        toggleAdv.addEventListener("click", () => {
          advOpen = !advOpen;
          render(true);
        });
      }

      container.querySelectorAll("[data-s]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const k = inp.getAttribute("data-s");
          if (k === "parkingBondsText") stratDraft[k] = inp.value;
          else if (k === "baseMetricPresetPct") stratDraft[k] = inp.value.trim() === "" ? "" : (Number(inp.value) || 0);
          else if (k === "riskLinePct" || k === "evalFloor") stratDraft[k] = Number(inp.value) || 0;
          else stratDraft[k] = Math.round(Number(inp.value) || 0);
          syncDirtyBarInPlace();
        });
      });

      const poolTrack = container.querySelector('[data-role="pool-track"]');
      if (poolTrack) poolTrack.addEventListener("change", () => { poolTrackFilter = poolTrack.value; render(true); });

      const poolSearch = container.querySelector('[data-role="pool-search"]');
      if (poolSearch) {
        poolSearch.addEventListener("input", () => {
          poolQuery = poolSearch.value;
          const pos = poolSearch.selectionStart;
          render(true);
          const ref = container.querySelector('[data-role="pool-search"]');
          if (ref) { ref.focus(); if (pos !== null) ref.setSelectionRange(pos, pos); }
        });
      }

      container.querySelectorAll("[data-etf-src]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!tStore) return;
          const id = btn.getAttribute("data-etf-src");
          const val = btn.getAttribute("data-val");
          const old = tStore.getSource(id);
          if (old === val) return;
          tStore.setSource(id, val);
          const catItem = tStore.getCatalog().find((e) => e.id === id);
          if (pStore) {
            pStore.recordRuleRevision({
              domain: "策略 A · 标的口径",
              summary: "调整「" + (catItem ? catItem.nameEx : id) + "」单一基准口径",
              reason: "在系统设置维护单一固定口径",
              changes: [(catItem ? catItem.nameEx : id) + " " + (old === "nav" ? "ETF复权" : "跟踪指数") + " → " + (val === "nav" ? "ETF复权" : "跟踪指数")]
            });
          }
          markBackContextDone("标的口径已更新并同步趋势图");
          showToast("已固化「" + (catItem ? catItem.nameEx : id) + "」口径为" + (val === "nav" ? " ETF 复权" : "跟踪指数"));
          if (opts.onSaved) opts.onSaved({ section: "strategy", type: "etf-source", id, val });
          render(true);
        });
      });

      container.querySelectorAll("[data-etf-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!tStore) return;
          const id = btn.getAttribute("data-etf-toggle");
          const catItem = tStore.getCatalog().find((e) => e.id === id);
          if (!catItem) return;
          const next = catItem.enabled === false;
          tStore.setEtfEnabled(id, next);
          if (pStore) {
            pStore.recordRuleRevision({
              domain: "策略 A · 标的池",
              summary: (next ? "启用" : "停用") + "标的「" + catItem.nameEx + "」",
              reason: "标的池日常启停维护",
              changes: [catItem.nameEx + " (" + catItem.code + ") " + (next ? "恢复启用" : "设为停用")]
            });
          }
          markBackContextDone("标的池状态已更新");
          showToast("已" + (next ? "启用" : "停用") + "「" + catItem.nameEx + "」并同步趋势划分");
          if (opts.onSaved) opts.onSaved({ section: "strategy", type: "etf-toggle", id, enabled: next });
          render(true);
        });
      });

      const openAddBtn = container.querySelector('[data-role="open-add-etf"]');
      if (openAddBtn) openAddBtn.addEventListener("click", () => { addEtfOpen = !addEtfOpen; replaceEtfId = null; addEtfError = ""; render(true); });
      const cancelAddBtn = container.querySelector('[data-role="cancel-add-etf"]');
      if (cancelAddBtn) cancelAddBtn.addEventListener("click", () => { addEtfOpen = false; addEtfError = ""; render(true); });
      const submitAddBtn = container.querySelector('[data-role="submit-add-etf"]');
      if (submitAddBtn) {
        submitAddBtn.addEventListener("click", () => {
          if (!tStore) return;
          const code = (container.querySelector('[data-role="add-code"]') || {}).value || "";
          const nameEx = (container.querySelector('[data-role="add-name"]') || {}).value || "";
          const trackId = (container.querySelector('[data-role="add-track"]') || {}).value || "broad";
          const indexName = (container.querySelector('[data-role="add-index"]') || {}).value || "";
          const defaultSource = (container.querySelector('[data-role="add-src"]') || {}).value || "index";
          const res = tStore.addEtf({ code, nameEx, trackId, indexName, defaultSource });
          if (!res.ok) { addEtfError = res.error; render(true); return; }
          if (pStore) {
            pStore.recordRuleRevision({
              domain: "策略 A · 标的池",
              summary: "新增标的「" + res.item.nameEx + " (" + res.item.code + ")」",
              reason: "策略 A 标的池扩容",
              changes: ["新增 " + res.item.nameEx + " · 口径 " + (defaultSource === "nav" ? "ETF复权" : "跟踪指数")]
            });
          }
          addEtfOpen = false;
          addEtfError = "";
          markBackContextDone("新增标的已同步至趋势划分");
          showToast("已新增「" + res.item.nameEx + "」至标的池并同步趋势图");
          if (opts.onSaved) opts.onSaved({ section: "strategy", type: "etf-add", item: res.item });
          render(true);
        });
      }

      container.querySelectorAll("[data-etf-replace]").forEach((btn) => {
        btn.addEventListener("click", () => {
          replaceEtfId = btn.getAttribute("data-etf-replace");
          addEtfOpen = false;
          replaceEtfError = "";
          render(true);
        });
      });
      const cancelRepBtn = container.querySelector('[data-role="cancel-rep-etf"]');
      if (cancelRepBtn) cancelRepBtn.addEventListener("click", () => { replaceEtfId = null; replaceEtfError = ""; render(true); });
      const submitRepBtn = container.querySelector('[data-role="submit-rep-etf"]');
      if (submitRepBtn) {
        submitRepBtn.addEventListener("click", () => {
          if (!tStore) return;
          const oldId = submitRepBtn.getAttribute("data-id");
          const oldItem = tStore.getCatalog().find((e) => e.id === oldId);
          const code = ((container.querySelector('[data-role="rep-code"]') || {}).value || "").trim();
          const nameEx = ((container.querySelector('[data-role="rep-name"]') || {}).value || "").trim();
          const trackId = (container.querySelector('[data-role="rep-track"]') || {}).value || "broad";
          const indexName = ((container.querySelector('[data-role="rep-index"]') || {}).value || "").trim();
          const defaultSource = (container.querySelector('[data-role="rep-src"]') || {}).value || "index";
          if (!code || !nameEx) { replaceEtfError = "代码与简称不能为空"; render(true); return; }
          const updated = tStore.replaceEtf(oldId, { code, nameEx, trackId, indexName, defaultSource });
          if (pStore && updated) {
            pStore.recordRuleRevision({
              domain: "策略 A · 标的池",
              summary: "替换标的「" + (oldItem ? oldItem.nameEx : oldId) + " → " + updated.nameEx + "」",
              reason: "标的池成份替换",
              changes: [(oldItem ? oldItem.code : oldId) + " → " + updated.code + " (" + updated.nameEx + ")"]
            });
          }
          replaceEtfId = null;
          replaceEtfError = "";
          markBackContextDone("标的替换已同步至趋势划分");
          showToast("已替换为「" + updated.nameEx + " (" + updated.code + ")」");
          if (opts.onSaved) opts.onSaved({ section: "strategy", type: "etf-replace", item: updated });
          render(true);
        });
      }

      /* 3. 周期待办与提醒（全量任务支持改节拍 / 启停 / 删除 / 新增） */
      container.querySelectorAll("[data-a]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const k = inp.getAttribute("data-a");
          alertDraft[k] = Math.round(Number(inp.value) || 0);
          syncDirtyBarInPlace();
        });
      });
      container.querySelectorAll("[data-atoggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const k = btn.getAttribute("data-atoggle");
          alertDraft[k] = !alertDraft[k];
          render(true);
        });
      });

      container.querySelectorAll("[data-rt-cadence]").forEach((sel) => {
        sel.addEventListener("change", () => {
          const idx = Number(sel.getAttribute("data-rt-cadence"));
          if (routineDraft && routineDraft[idx]) {
            const opt = CADENCE_OPTIONS.find((c) => c.cadence === sel.value) || { cadence: sel.value, freq: "month" };
            routineDraft[idx].cadence = opt.cadence;
            routineDraft[idx].freq = opt.freq;
            syncDirtyBarInPlace();
          }
        });
      });
      container.querySelectorAll("[data-rt-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.getAttribute("data-rt-toggle"));
          if (routineDraft && routineDraft[idx]) {
            routineDraft[idx].enabled = !routineDraft[idx].enabled;
            render(true);
          }
        });
      });
      container.querySelectorAll("[data-rt-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.getAttribute("data-rt-del"));
          if (routineDraft) {
            routineDraft.splice(idx, 1);
            render(true);
          }
        });
      });

      const openAddRt = container.querySelector('[data-role="open-add-rt"]');
      if (openAddRt) openAddRt.addEventListener("click", () => { addRoutineOpen = !addRoutineOpen; addRoutineError = ""; render(true); });
      const cancelAddRt = container.querySelector('[data-role="cancel-add-rt"]');
      if (cancelAddRt) cancelAddRt.addEventListener("click", () => { addRoutineOpen = false; addRoutineError = ""; render(true); });
      const submitAddRt = container.querySelector('[data-role="submit-add-rt"]');
      if (submitAddRt) {
        submitAddRt.addEventListener("click", () => {
          const title = ((container.querySelector('[data-role="rt-new-title"]') || {}).value || "").trim();
          const cadSel = container.querySelector('[data-role="rt-new-cadence"]');
          const cadence = cadSel ? cadSel.value : "每月 1 日";
          const opt = CADENCE_OPTIONS.find((c) => c.cadence === cadence) || { freq: "month" };
          const archetype = (container.querySelector('[data-role="rt-new-type"]') || {}).value || "周期巡检";
          if (!title) { addRoutineError = "请输入待办名称"; render(true); return; }
          if (!routineDraft) routineDraft = [];
          routineDraft.push({
            id: "custom-" + Date.now(),
            title,
            cadence,
            freq: opt.freq,
            archetype,
            target: "工作台",
            enabled: true
          });
          addRoutineOpen = false;
          addRoutineError = "";
          render(true);
        });
      }

      /* 4. 数据与 AI 纯 API 配置与连通测试 */
      container.querySelectorAll("[data-i]").forEach((el) => {
        const k = el.getAttribute("data-i");
        el.addEventListener("input", () => {
          if (!intDraft) return;
          intDraft[k] = el.value;
          syncDirtyBarInPlace();
        });
      });

      container.querySelectorAll("[data-itoggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const k = btn.getAttribute("data-itoggle");
          if (intDraft) {
            intDraft[k] = !intDraft[k];
            render(true);
          }
        });
      });

      const togMTok = container.querySelector('[data-role="toggle-m-token"]');
      if (togMTok) togMTok.addEventListener("click", () => { showMarketToken = !showMarketToken; render(true); });
      const togAiKey = container.querySelector('[data-role="toggle-ai-key"]');
      if (togAiKey) togAiKey.addEventListener("click", () => { showAiKey = !showAiKey; render(true); });

      const pingMkt = container.querySelector('[data-role="ping-market"]');
      if (pingMkt) {
        pingMkt.addEventListener("click", () => {
          const url = String(intDraft.marketBaseUrl || "").trim();
          if (!url) {
            marketPing = { ok: false, text: "请先填入行情接口 Base URL 后测试" };
          } else {
            marketPing = { ok: true, text: "✓ 模拟连通成功（" + url + " · 36ms）" };
          }
          render(true);
        });
      }

      const pingAi = container.querySelector('[data-role="ping-ai"]');
      if (pingAi) {
        pingAi.addEventListener("click", () => {
          const url = String(intDraft.aiBaseUrl || "").trim();
          const isLocal = /127\.0\.0\.1|localhost/i.test(url);
          if (!url) {
            aiPing = { ok: false, text: "请先填入 API Base URL 后测试" };
          } else if (!isLocal && !String(intDraft.aiApiKey || "").trim()) {
            aiPing = { ok: false, text: "请先填入 API Key 后测试（本地 localhost 接口可留空）" };
          } else {
            aiPing = { ok: true, text: "✓ 模拟连通成功（" + (intDraft.aiModel || "默认模型") + " · 只读模式）" };
          }
          render(true);
        });
      }

      /* 5. 版本日志分类筛选 */
      container.querySelectorAll("[data-rdom]").forEach((btn) => {
        btn.addEventListener("click", () => {
          revDomainFilter = btn.getAttribute("data-rdom") || "all";
          render(true);
        });
      });

      bindDirtyBarEvents();
    }

    render(false);

    return {
      setSection(nextSec) {
        section = normalizeSection(nextSec);
        if (nextSec === "strategy-a") { strategyTab = "rotation"; strategySubView = "params"; }
        pendingValveConfirm = null;
        syncDraftsFromStores(true);
        render(false);
      },
      setBackContext(ctx) {
        backContext = ctx || null;
        render(true);
      },
      setViewMode(vm) {
        viewMode = vm === "abstract" ? "abstract" : "example";
        render(true);
      },
      setMode(m) {
        mode = m || "normal";
        render(true);
      },
      refresh() {
        syncDraftsFromStores(true);
        render(true);
      },
      destroy() {
        if (toastTimer) clearTimeout(toastTimer);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.settingsHub = { mount };
})();

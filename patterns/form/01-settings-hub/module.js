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

  const WEEKDAY_LABELS = ["一", "二", "三", "四", "五", "六", "日"];
  const ROUTINE_TYPE_PRESETS = ["交易决策", "趋势巡检", "资金注入", "利润分流", "分红登记", "年度体检", "系统复盘"];
  const ROUTINE_TARGET_OPTIONS = ["月度决策", "趋势划分", "永续红利", "资金台账", "股息分红", "策略评估", "工作台", "系统设置"];

  function parseCadenceRule(r) {
    if (r && r.rule && r.rule.unit) {
      return Object.assign({
        unit: "month", interval: 1, weekdays: [5],
        monthMode: "day", monthDay: 1,
        quarterMode: "last_td",
        yearMode: "last_td", yearMonth: 12, yearDay: 31
      }, r.rule, { weekdays: Array.isArray(r.rule.weekdays) ? r.rule.weekdays.slice() : [5] });
    }
    const s = String((r && r.cadence) || "每月 1 日").trim();
    const base = {
      unit: "month", interval: 1, weekdays: [5],
      monthMode: "day", monthDay: 1,
      quarterMode: "last_td",
      yearMode: "last_td", yearMonth: 12, yearDay: 31
    };
    if (s.includes("周")) {
      base.unit = "week";
      const wk = [];
      WEEKDAY_LABELS.forEach((lbl, idx) => { if (s.includes("周" + lbl)) wk.push(idx + 1); });
      base.weekdays = wk.length ? wk : [5];
      return base;
    }
    if (s.includes("季")) {
      base.unit = "quarter";
      if (s.includes("末交易日")) base.quarterMode = "last_td";
      else if (s.includes("初")) base.quarterMode = "first";
      else base.quarterMode = "last";
      return base;
    }
    if (s.includes("年")) {
      base.unit = "year";
      const m = s.match(/(\d+)\s*月\s*(\d+)\s*日/);
      if (m) { base.yearMode = "date"; base.yearMonth = Number(m[1]); base.yearDay = Number(m[2]); }
      else if (s.includes("末交易日")) base.yearMode = "last_td";
      else base.yearMode = "last";
      return base;
    }
    base.unit = "month";
    if (s.includes("第 1 交易日") || s.includes("首交易日")) base.monthMode = "first_td";
    else if (s.includes("末交易日")) base.monthMode = "last_td";
    else if (s.includes("月末")) base.monthMode = "last";
    else {
      base.monthMode = "day";
      const dm = s.match(/(\d+)\s*日/);
      base.monthDay = dm ? Math.max(1, Math.min(31, Number(dm[1]))) : 1;
    }
    return base;
  }

  function formatCadenceRule(rule) {
    const iv = Math.max(1, Math.min(12, Math.round(Number(rule.interval) || 1)));
    const pfx = iv === 1 ? "每" : ("每 " + iv + " ");
    if (rule.unit === "week") {
      const days = (rule.weekdays && rule.weekdays.length ? rule.weekdays : [5]).slice().sort((a, b) => a - b);
      if (days.length === 5 && days.join(",") === "1,2,3,4,5") return iv === 1 ? "每工作日" : (pfx + "周 · 工作日");
      if (days.length === 7) return iv === 1 ? "每日" : (pfx + "周 · 每日");
      const lbl = days.map((d) => "周" + WEEKDAY_LABELS[d - 1]).join("、");
      return iv === 1 ? ("每" + lbl) : (pfx + "周 · " + lbl);
    }
    if (rule.unit === "quarter") {
      const qp = iv === 1 ? "每季" : (pfx + "季");
      if (rule.quarterMode === "first") return qp + "初 1 日";
      if (rule.quarterMode === "last_td") return qp + "末交易日";
      return qp + "末";
    }
    if (rule.unit === "year") {
      const yp = iv === 1 ? "每年" : (pfx + "年");
      if (rule.yearMode === "date") return yp + " " + (rule.yearMonth || 12) + " 月 " + (rule.yearDay || 25) + " 日";
      if (rule.yearMode === "last_td") return yp + "末交易日";
      return yp + "末";
    }
    const mp = iv === 1 ? "每月" : (pfx + "个月");
    if (rule.monthMode === "last") return iv === 1 ? "每月末" : (mp + "末");
    if (rule.monthMode === "first_td") return mp + "第 1 交易日";
    if (rule.monthMode === "last_td") return mp + "末交易日";
    return mp + " " + Math.max(1, Math.min(31, Number(rule.monthDay) || 1)) + " 日";
  }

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
    const BE = window.PPBModules.breakoutEngine;
    const pStore = opts.portfolioStore || (PS ? PS.createStore() : null);
    const tStore = opts.trendStore || (TE ? TE.createStore() : null);
    const bStore = opts.breakoutStore || (BE ? BE.createStore() : null);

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
    let divDraft = null;
    let divReason = "";
    let divAdvOpen = true;
    let divSubView = "params"; // params | tracks
    let brkDraft = null;
    let brkReason = "";
    let brkSubView = "params"; // params | tags
    let brkTagTab = "open"; // open (开仓把关) | trim (提前减仓) | skip_add (暂不加仓)
    let brkNewTagLabel = "";
    let brkNewTagAttr = "subjective";
    let brkNewTagDesc = "";
    let brkTagErr = "";
    let poolQuery = "";
    let poolTrackFilter = "all";
    let addEtfOpen = false;
    let addEtfError = "";
    let replaceEtfId = null;
    let replaceEtfError = "";
    let trackMgrOpen = false;
    let editingTrackId = null;
    let trackMgrError = "";

    let alertDraft = null;
    let routineDraft = null;
    let addRoutineOpen = false;
    let addRoutineError = "";
    let routineReason = "";
    let newRtTitle = "";
    let newRtType = "趋势巡检";
    let newRtRule = parseCadenceRule({ cadence: "每月第 1 交易日" });
    let newRtTarget = "工作台";
    let activePopover = null; /* { kind: "type" | "cadence", target: "new" | idx, rect: { left, top, bottom, width }, draftRule? } */

    let intDraft = null;
    let intReason = "";
    let showMarketToken = false;
    let showAiKey = false;
    let marketPing = null;
    let aiPing = null;

    let revDomainFilter = "all";
    let revQuery = "";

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
      if (pStore && pStore.getDividendParams && (force || !divDraft)) {
        divDraft = Object.assign({}, pStore.getDividendParams());
      }
      if (bStore && bStore.getBreakoutParams && (force || !brkDraft)) {
        const bp = bStore.getBreakoutParams();
        const mfCopy = {};
        if (bp.macroFires) {
          Object.keys(bp.macroFires).forEach((k) => { mfCopy[k] = (bp.macroFires[k] || []).slice(); });
        }
        brkDraft = Object.assign({}, bp, { macroFires: mfCopy });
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

    function getDivAdvDiffs() {
      if (!pStore || !pStore.getDividendParams || !divDraft) return [];
      const cur = pStore.getDividendParams();
      const diffs = [];
      if (cur.l1TopPct !== divDraft.l1TopPct) diffs.push("市值前 " + cur.l1TopPct + "% → " + divDraft.l1TopPct + "%");
      if (cur.l2DivYears !== divDraft.l2DivYears) diffs.push("连派年限 " + cur.l2DivYears + " → " + divDraft.l2DivYears + " 年");
      if (cur.l2MaxDpsDropPct !== divDraft.l2MaxDpsDropPct) diffs.push("DPS 最大降幅 " + cur.l2MaxDpsDropPct + "% → " + divDraft.l2MaxDpsDropPct + "%");
      if (Number(cur.l2RoeMinPct) !== Number(divDraft.l2RoeMinPct)) diffs.push("5年均 ROE " + cur.l2RoeMinPct + "% → " + divDraft.l2RoeMinPct + "%");
      if (cur.l2PayoutBankPct !== divDraft.l2PayoutBankPct) diffs.push("金融分红率 " + cur.l2PayoutBankPct + "% → " + divDraft.l2PayoutBankPct + "%");
      if (cur.l2PayoutNonFinPct !== divDraft.l2PayoutNonFinPct) diffs.push("非金融分红率 " + cur.l2PayoutNonFinPct + "% → " + divDraft.l2PayoutNonFinPct + "%");
      if (cur.l3MaxStocks !== divDraft.l3MaxStocks) diffs.push("总持仓上限 " + cur.l3MaxStocks + " → " + divDraft.l3MaxStocks + " 只");
      if (cur.l3MaxPerTrack !== divDraft.l3MaxPerTrack) diffs.push("单赛道家数 " + cur.l3MaxPerTrack + " → " + divDraft.l3MaxPerTrack + " 只");
      return diffs;
    }

    function getDivDiffs() {
      if (!pStore || !pStore.getDividendParams || !divDraft) return [];
      const cur = pStore.getDividendParams();
      const diffs = [];
      if (Number(cur.l3BankFloorPct) !== Number(divDraft.l3BankFloorPct)) diffs.push("金融底线 " + cur.l3BankFloorPct + "% → " + divDraft.l3BankFloorPct + "%");
      if (Number(cur.l3NonFinFloorPct) !== Number(divDraft.l3NonFinFloorPct)) diffs.push("非金融底线 " + cur.l3NonFinFloorPct + "% → " + divDraft.l3NonFinFloorPct + "%");
      if (Number(cur.l3BankSpreadPct) !== Number(divDraft.l3BankSpreadPct)) diffs.push("金融利差 " + cur.l3BankSpreadPct + "% → " + divDraft.l3BankSpreadPct + "%");
      if (Number(cur.l3NonFinSpreadPct) !== Number(divDraft.l3NonFinSpreadPct)) diffs.push("非金融利差 " + cur.l3NonFinSpreadPct + "% → " + divDraft.l3NonFinSpreadPct + "%");
      if (cur.l3PctileMin !== divDraft.l3PctileMin) diffs.push("5年分位门槛 " + cur.l3PctileMin + "% → " + divDraft.l3PctileMin + "%");
      if (cur.l3TrackCapPct !== divDraft.l3TrackCapPct) diffs.push("单赛道上限 " + cur.l3TrackCapPct + "% → " + divDraft.l3TrackCapPct + "%");
      if (cur.l3StockCapPct !== divDraft.l3StockCapPct) diffs.push("单标上限 " + cur.l3StockCapPct + "% → " + divDraft.l3StockCapPct + "%");
      if (cur.l3MinCashYuan !== divDraft.l3MinCashYuan) diffs.push("起买门槛 ¥" + fmtMoney(cur.l3MinCashYuan) + " → ¥" + fmtMoney(divDraft.l3MinCashYuan));
      if (cur.l3CooldownDays !== divDraft.l3CooldownDays) diffs.push("冷却期 " + cur.l3CooldownDays + " → " + divDraft.l3CooldownDays + " 日");
      if (cur.l3MonthlyCap !== divDraft.l3MonthlyCap) diffs.push("月度出手上限 " + cur.l3MonthlyCap + " → " + divDraft.l3MonthlyCap + " 笔");
      if (cur.l4ConsecYears !== divDraft.l4ConsecYears) diffs.push("除名观察 " + cur.l4ConsecYears + " → " + divDraft.l4ConsecYears + " 年");
      if (cur.l4DpsDropPct !== divDraft.l4DpsDropPct) diffs.push("除名降幅 " + cur.l4DpsDropPct + "% → " + divDraft.l4DpsDropPct + "%");
      return diffs.concat(getDivAdvDiffs());
    }

    function getBrkDiffs() {
      if (!bStore || !bStore.getBreakoutParams || !brkDraft) return [];
      const cur = bStore.getBreakoutParams();
      const diffs = [];
      if (cur.baseRisk1R !== brkDraft.baseRisk1R) diffs.push("基准 1R ¥" + fmtMoney(cur.baseRisk1R) + " → ¥" + fmtMoney(brkDraft.baseRisk1R));
      if (Number(cur.minRiskMult).toFixed(1) !== Number(brkDraft.minRiskMult).toFixed(1)) diffs.push("单票底线 " + cur.minRiskMult + "R → " + brkDraft.minRiskMult + "R");
      if (cur.maxAddCount !== brkDraft.maxAddCount) diffs.push("最大加仓 " + cur.maxAddCount + " → " + brkDraft.maxAddCount + " 次");
      if (
        Number(cur.gradeMultA).toFixed(1) !== Number(brkDraft.gradeMultA).toFixed(1) ||
        Number(cur.gradeMultB).toFixed(1) !== Number(brkDraft.gradeMultB).toFixed(1) ||
        Number(cur.gradeMultC).toFixed(1) !== Number(brkDraft.gradeMultC).toFixed(1)
      ) {
        diffs.push("A/B/C 系数 " + brkDraft.gradeMultA + "/" + brkDraft.gradeMultB + "/" + brkDraft.gradeMultC + "R");
      }
      if (Number(cur.limitMultPct).toFixed(1) !== Number(brkDraft.limitMultPct).toFixed(1)) diffs.push("次日限价 +" + cur.limitMultPct + "% → +" + brkDraft.limitMultPct + "%");
      if (Boolean(cur.iceOpenBuy) !== Boolean(brkDraft.iceOpenBuy)) diffs.push("冰点开盘买 " + (brkDraft.iceOpenBuy ? "开" : "关"));
      if (Boolean(cur.abnormalRadarEnabled) !== Boolean(brkDraft.abnormalRadarEnabled)) diffs.push("异常 K 线提醒 " + (brkDraft.abnormalRadarEnabled ? "开" : "关"));
      const stageMeta = [
        { id: "channel", lbl: "通道" },
        { id: "freezing", lbl: "冰点" },
        { id: "downtrend", lbl: "阴跌" },
        { id: "ebbing", lbl: "退潮" },
        { id: "overheat", lbl: "过热" }
      ];
      const subShort = { platform: "平台", relay: "中继", reversal: "反转" };
      const curMf = cur.macroFires || {};
      const nextMf = brkDraft.macroFires || {};
      stageMeta.forEach((st) => {
        const a = (curMf[st.id] || []).slice().sort().join(",");
        const b = (nextMf[st.id] || []).slice().sort().join(",");
        if (a !== b) {
          const toLbl = (nextMf[st.id] || []).length ? (nextMf[st.id] || []).map((k) => subShort[k] || k).join("+") : "全静默";
          diffs.push(st.lbl + "放行→" + toLbl);
        }
      });
      return diffs;
    }

    function getRoutineAndAlertDiffs() {
      if (!pStore || !alertDraft) return [];
      const sp = pStore.getSystemPrefs();
      const diffs = [];
      if (sp.preCloseRemindDays !== alertDraft.preCloseRemindDays) diffs.push("备资提前 " + alertDraft.preCloseRemindDays + " 交易日");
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
            if (o.archetype !== n.archetype) diffs.push("类型改至 " + n.archetype);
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
      const sp = pStore.getSystemPrefs();
      const diffs = [];
      if (cur.marketBaseUrl !== intDraft.marketBaseUrl) diffs.push("行情 API 地址");
      if (cur.marketToken !== intDraft.marketToken) diffs.push("行情 API Token");
      if (Boolean(cur.autoSyncEnabled) !== Boolean(intDraft.autoSyncEnabled) || cur.autoSyncTime !== intDraft.autoSyncTime) {
        diffs.push("收盘自动拉取 " + (intDraft.autoSyncEnabled ? intDraft.autoSyncTime : "关"));
      }
      if (alertDraft && sp.staleAlertHours !== alertDraft.staleAlertHours) diffs.push("行情过期告警 " + alertDraft.staleAlertHours + "h");
      if (cur.aiBaseUrl !== intDraft.aiBaseUrl) diffs.push("AI Base URL");
      if (cur.aiModel !== intDraft.aiModel) diffs.push("AI Model " + (intDraft.aiModel || "默认"));
      if (cur.aiApiKey !== intDraft.aiApiKey) diffs.push("AI API Key");
      if (Boolean(cur.aiWebSearch) !== Boolean(intDraft.aiWebSearch)) diffs.push("联网检索热点 " + (intDraft.aiWebSearch ? "开" : "关"));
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
          (sumOk ? "✓ 合计 100%" : ("⚠ 合计 " + sumExt + "%")) +
        "</span>"
      );
    }

    function buildFundingARetentionHtml() {
      const aKeep = Math.max(0, 100 - (fundingDraft.aYToC || 0));
      return "超前高盈利留存策略 A <strong>" + aKeep + "%</strong>";
    }

    function buildFundingBRetentionHtml() {
      const bQOver = (fundingDraft.bQToC || 0) + (fundingDraft.bQToA || 0) > 100;
      const bKeep = Math.max(0, 100 - (fundingDraft.bQToC || 0) - (fundingDraft.bQToA || 0));
      return bQOver
        ? '<strong style="color:var(--danger);">⚠ 分流合计超 100%</strong>'
        : ("超前高盈利留存策略 B <strong>" + bKeep + "%</strong>");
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
      const sumSlot = container.querySelector('[data-role="split-sum"]');
      if (sumSlot) sumSlot.innerHTML = buildFundingSplitSummaryHtml();
      const retA = container.querySelector('[data-role="hwm-ret-a"]');
      if (retA) retA.innerHTML = buildFundingARetentionHtml();
      const retB = container.querySelector('[data-role="hwm-ret-b"]');
      if (retB) retB.innerHTML = buildFundingBRetentionHtml();

      /* 同步流向管道与终点沉淀池上的实时百分比 */
      const map = {
        extA: fundingDraft.extA + "%",
        extB: fundingDraft.extB + "%",
        extC: "外部直供策略 C · " + fundingDraft.extC + "% →",
        "extC-sink": fundingDraft.extC + "%",
        aToC: "年末 " + fundingDraft.aYToC + "%",
        "aToC-sink": fundingDraft.aYToC + "%",
        bToC: "季末 " + fundingDraft.bQToC + "%",
        "bToC-sink": fundingDraft.bQToC + "%",
        bToA: "季末超前高反哺策略 A · " + fundingDraft.bQToA + "%"
      };
      Object.keys(map).forEach((k) => {
        container.querySelectorAll('[data-flow-lbl="' + k + '"]').forEach((el) => {
          el.textContent = map[k];
        });
      });
    }

    /* ========== 1. 资金规则（交互式资金流向逻辑图 · 三策略统一命名 · 平面零交叉） ========== */
    function renderFundingSection(isAbs) {
      const valveConfirmHtml = pendingValveConfirm
        ? '<div class="fm-st-valve-warn" role="alert">' +
            "<p>⚠ 高危确认：您正准备解除「" +
              (pendingValveConfirm === "lockCNoOutflow" ? "单向阀一 · 策略 C · 永续红利只进不出" : "单向阀二 · 禁止向策略 B · 趋势突破补亏") +
            "」，这会打破核心资金物理隔离纪律，确认继续？</p>" +
            '<div class="fm-st-row" style="gap:6px;">' +
              '<button type="button" class="fm-st-btn fm-st-btn--danger" data-role="confirm-unlock-valve">确认解除铁律</button>' +
              '<button type="button" class="fm-st-btn" data-role="cancel-unlock-valve">保持锁定</button>' +
            "</div>" +
          "</div>"
        : "";

      /* 左侧 SVG 管道：userSpaceOnUse 精准居中箭头 + 贝塞尔中点挂载百分比标签（152.3 / 193.3 / 234.3 → 71 / 274 / 388） */
      const leftPipesSvg =
        '<svg class="fm-st-pipe-svg" viewBox="0 0 58 410" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
          '<defs>' +
            '<marker id="fmArrA" markerUnits="userSpaceOnUse" viewBox="0 0 12 12" refX="10.5" refY="6" markerWidth="12" markerHeight="12" orient="auto"><path d="M1,1.5 L11,6 L1,10.5 Z" fill="#8c2d38"/></marker>' +
            '<marker id="fmArrB" markerUnits="userSpaceOnUse" viewBox="0 0 12 12" refX="10.5" refY="6" markerWidth="12" markerHeight="12" orient="auto"><path d="M1,1.5 L11,6 L1,10.5 Z" fill="#c26732"/></marker>' +
            '<marker id="fmArrC" markerUnits="userSpaceOnUse" viewBox="0 0 12 12" refX="10.5" refY="6" markerWidth="12" markerHeight="12" orient="auto"><path d="M1,1.5 L11,6 L1,10.5 Z" fill="#9a6e32"/></marker>' +
          "</defs>" +
          '<path d="M 0 152.3 C 28 152.3, 24 71, 57 71" fill="none" stroke="#8c2d38" stroke-width="2" marker-end="url(#fmArrA)"/>' +
          '<path d="M 0 193.3 C 28 193.3, 24 274, 57 274" fill="none" stroke="#c26732" stroke-width="2" marker-end="url(#fmArrB)"/>' +
          '<path d="M 0 234.3 C 26 234.3, 18 388, 58 388" fill="none" stroke="#9a6e32" stroke-width="2" stroke-opacity="0.78"/>' +
          '<rect x="7.5" y="102.5" width="38" height="18" rx="9" fill="#ffffff" stroke="#8c2d38" stroke-width="1"/>' +
          '<text data-flow-lbl="extA" x="26.5" y="115.0" text-anchor="middle" font-size="10.5" font-weight="700" fill="#8c2d38">' + fundingDraft.extA + "%</text>" +
          '<rect x="7.5" y="224.5" width="38" height="18" rx="9" fill="#ffffff" stroke="#c26732" stroke-width="1"/>' +
          '<text data-flow-lbl="extB" x="26.5" y="237.0" text-anchor="middle" font-size="10.5" font-weight="700" fill="#c26732">' + fundingDraft.extB + "%</text>" +
        "</svg>";

      /* 右侧 SVG 管道：策略 C 与中间列上下齐平（0..366），年末 20% / 季末 50% 精准落在各自曲线正中，箭头 0 偏移居中 */
      const rightPipesSvg =
        '<svg class="fm-st-pipe-svg" viewBox="0 0 86 410" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
          '<path d="M 0 71 C 40 71, 44 98.7, 85 98.7" fill="none" stroke="#8c2d38" stroke-width="2" marker-end="url(#fmArrA)"/>' +
          '<path d="M 0 274 C 44 274, 42 180.1, 85 180.1" fill="none" stroke="#c26732" stroke-width="2" marker-end="url(#fmArrB)"/>' +
          '<path d="M 0 388 C 44 388, 44 261.5, 85 261.5" fill="none" stroke="#9a6e32" stroke-width="2" stroke-opacity="0.82" marker-end="url(#fmArrC)"/>' +
          (fundingDraft.lockCNoOutflow
            ? '<line x1="74" y1="60" x2="74" y2="302" stroke="#9a6e32" stroke-width="1.2" stroke-dasharray="3 3" stroke-opacity="0.55"/>'
            : "") +
          '<rect x="13" y="75.9" width="58" height="18" rx="9" fill="#ffffff" stroke="#8c2d38" stroke-width="1"/>' +
          '<text data-flow-lbl="aToC" x="42" y="88.4" text-anchor="middle" font-size="10" font-weight="700" fill="#8c2d38">年末 ' + fundingDraft.aYToC + "%</text>" +
          '<rect x="14" y="218.0" width="58" height="18" rx="9" fill="#ffffff" stroke="#c26732" stroke-width="1"/>' +
          '<text data-flow-lbl="bToC" x="43" y="230.5" text-anchor="middle" font-size="10" font-weight="700" fill="#c26732">季末 ' + fundingDraft.bQToC + "%</text>" +
        "</svg>";

      return (
        '<div class="fm-st-flow-board" aria-label="三策略资金流向逻辑图">' +
          '<div class="fm-st-flow-grid">' +
            /* 列 1：源头 —— 外部结余注入 */
            '<div class="fm-st-flow-col-left">' +
              '<div class="fm-st-fnode fm-st-fnode--src">' +
                '<div class="fm-st-fnode-head">' +
                  '<span class="fm-st-fnode-title">' + (isAbs ? "外部资金源" : "外部结余注入") + "</span>" +
                  '<span data-role="split-sum">' + buildFundingSplitSummaryHtml() + "</span>" +
                "</div>" +
                '<div class="fm-st-src-rows">' +
                  '<label class="fm-st-src-row"><span class="fm-st-src-lbl"><span class="fm-st-dot fm-st-dot--a"></span>策略 A · 周期轮动</span><div class="fm-st-finput"><input type="number" min="0" max="100" step="1" data-f="extA" value="' + fundingDraft.extA + '" /><span>%</span></div></label>' +
                  '<label class="fm-st-src-row"><span class="fm-st-src-lbl"><span class="fm-st-dot fm-st-dot--b"></span>策略 B · 趋势突破</span><div class="fm-st-finput"><input type="number" min="0" max="100" step="1" data-f="extB" value="' + fundingDraft.extB + '" /><span>%</span></div></label>' +
                  '<label class="fm-st-src-row"><span class="fm-st-src-lbl"><span class="fm-st-dot fm-st-dot--c"></span>策略 C · 永续红利</span><div class="fm-st-finput"><input type="number" min="0" max="100" step="1" data-f="extC" value="' + fundingDraft.extC + '" /><span>%</span></div></label>' +
                "</div>" +
                '<div class="fm-st-split-bar" data-role="split-bar" aria-hidden="true">' +
                  '<div class="fm-st-split-seg--a" style="width:' + Math.max(0, fundingDraft.extA) + '%"></div>' +
                  '<div class="fm-st-split-seg--b" style="width:' + Math.max(0, fundingDraft.extB) + '%"></div>' +
                  '<div class="fm-st-split-seg--c" style="width:' + Math.max(0, fundingDraft.extC) + '%"></div>' +
                "</div>" +
              "</div>" +
            "</div>" +

            /* 列 2：左侧切分管道 SVG */
            '<div class="fm-st-flow-pipe-col">' + leftPipesSvg + "</div>" +

            /* 列 3：进攻双引擎（策略 A + 反哺/防补亏桥 + 策略 B + 策略 C 直供通道） */
            '<div class="fm-st-flow-col-mid">' +
              '<div class="fm-st-fnode fm-st-fnode--a">' +
                '<div class="fm-st-fnode-head">' +
                  '<span class="fm-st-fnode-title"><span class="fm-st-dot fm-st-dot--a"></span>策略 A · 周期轮动</span>' +
                  '<span class="fm-st-fnode-role">进攻主力</span>' +
                "</div>" +
                '<label class="fm-st-frule-row"><span>年末超前高利润 → <strong>策略 C · 永续红利</strong></span><div class="fm-st-finput"><input type="number" min="0" max="100" step="5" data-f="aYToC" value="' + fundingDraft.aYToC + '" /><span>%</span></div></label>' +
                '<div class="fm-st-fnode-foot"><span data-role="hwm-ret-a">' + buildFundingARetentionHtml() + "</span><span>仅创净盈利新高时触发</span></div>" +
              "</div>" +

              '<div class="fm-st-flow-bridge">' +
                '<span class="fm-st-bridge-up"><span class="fm-st-bridge-arrow">↑</span><span data-flow-lbl="bToA">季末超前高反哺策略 A · ' + fundingDraft.bQToA + "%</span></span>" +
                '<span class="fm-st-bridge-lock' + (fundingDraft.lockNoBailoutB ? "" : " fm-st-bridge-lock--warn") + '">' +
                  (fundingDraft.lockNoBailoutB ? (LOCK_SVG + "禁策略 A→B 补亏") : (UNLOCK_SVG + "补亏锁已解除")) +
                "</span>" +
              "</div>" +

              '<div class="fm-st-fnode fm-st-fnode--b">' +
                '<div class="fm-st-fnode-head">' +
                  '<span class="fm-st-fnode-title"><span class="fm-st-dot fm-st-dot--b"></span>策略 B · 趋势突破</span>' +
                  '<span class="fm-st-fnode-role">进攻奇兵 · 独立限额</span>' +
                "</div>" +
                '<label class="fm-st-frule-row"><span>占进攻盘（A+B）资金上限</span><div class="fm-st-finput"><input type="number" min="5" max="80" step="1" data-f="bCap" value="' + fundingDraft.bCap + '" /><span>%</span></div></label>' +
                '<div class="fm-st-frule-pair">' +
                  '<label class="fm-st-frule-row"><span>季末 → <strong>策略 C</strong></span><div class="fm-st-finput"><input type="number" min="0" max="100" step="5" data-f="bQToC" value="' + fundingDraft.bQToC + '" /><span>%</span></div></label>' +
                  '<label class="fm-st-frule-row"><span>季末 → <strong>策略 A</strong></span><div class="fm-st-finput"><input type="number" min="0" max="100" step="5" data-f="bQToA" value="' + fundingDraft.bQToA + '" /><span>%</span></div></label>' +
                "</div>" +
                '<div class="fm-st-fnode-foot"><span data-role="hwm-ret-b">' + buildFundingBRetentionHtml() + "</span><span>季末且超前高触发</span></div>" +
              "</div>" +

              '<div class="fm-st-flow-express">' +
                '<span class="fm-st-express-pill" data-flow-lbl="extC">外部直供策略 C · ' + fundingDraft.extC + "% →</span>" +
              "</div>" +
            "</div>" +

            /* 列 4：右侧止盈沉淀管道 SVG */
            '<div class="fm-st-flow-pipe-col">' + rightPipesSvg + "</div>" +

            /* 列 5：终点沉淀池 —— 策略 C · 永续红利 */
            '<div class="fm-st-flow-col-right">' +
              '<div class="fm-st-fnode fm-st-fnode--c">' +
                '<div class="fm-st-fnode-head">' +
                  '<span class="fm-st-fnode-title"><span class="fm-st-dot fm-st-dot--c"></span>策略 C · 永续红利</span>' +
                  '<span class="fm-st-fnode-role ' + (fundingDraft.lockCNoOutflow ? "fm-st-fnode-role--lock" : "fm-st-fnode-role--warn") + '">' +
                    (fundingDraft.lockCNoOutflow ? (LOCK_SVG + "只进不出") : (UNLOCK_SVG + "已解锁")) +
                  "</span>" +
                "</div>" +
                '<div class="fm-st-sink-list">' +
                  '<div class="fm-st-sink-slot"><span><span class="fm-st-dot fm-st-dot--a"></span>策略 A 年末超前高</span><strong data-flow-lbl="aToC-sink">' + fundingDraft.aYToC + "%</strong></div>" +
                  '<div class="fm-st-sink-slot"><span><span class="fm-st-dot fm-st-dot--b"></span>策略 B 季末超前高</span><strong data-flow-lbl="bToC-sink">' + fundingDraft.bQToC + "%</strong></div>" +
                  '<div class="fm-st-sink-slot"><span><span class="fm-st-dot fm-st-dot--c"></span>外部结余直供</span><strong data-flow-lbl="extC-sink">' + fundingDraft.extC + "%</strong></div>" +
                "</div>" +
                '<div class="fm-st-sink-foot"><span>终点现金流沉淀池</span><span>永不回流 A / B</span></div>' +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>" +

        /* 底部双单向阀铁律（2 列并排，保持二次确认护栏） */
        '<div class="fm-st-valves-row">' +
          '<div class="fm-st-toggle-item' + (fundingDraft.lockCNoOutflow ? "" : " fm-st-toggle-item--unlocked") + '">' +
            '<div class="fm-st-toggle-info"><strong>单向阀一：策略 C · 永续红利 只进不出</strong><span>禁止从策略 C 外部提现或回流至策略 A / B</span></div>' +
            '<button type="button" class="fm-st-switch ' + (fundingDraft.lockCNoOutflow ? "fm-st-switch--lock" : "fm-st-switch--danger") + '" data-valve="lockCNoOutflow" aria-pressed="' + fundingDraft.lockCNoOutflow + '">' + (fundingDraft.lockCNoOutflow ? (LOCK_SVG + "已锁定") : (UNLOCK_SVG + "已解除")) + "</button>" +
          "</div>" +
          '<div class="fm-st-toggle-item' + (fundingDraft.lockNoBailoutB ? "" : " fm-st-toggle-item--unlocked") + '">' +
            '<div class="fm-st-toggle-info"><strong>单向阀二：禁止向策略 B · 趋势突破 补亏</strong><span>禁止从策略 A / C 向策略 B 内部划转补亏</span></div>' +
            '<button type="button" class="fm-st-switch ' + (fundingDraft.lockNoBailoutB ? "fm-st-switch--lock" : "fm-st-switch--danger") + '" data-valve="lockNoBailoutB" aria-pressed="' + fundingDraft.lockNoBailoutB + '">' + (fundingDraft.lockNoBailoutB ? (LOCK_SVG + "已锁定") : (UNLOCK_SVG + "已解除")) + "</button>" +
          "</div>" +
        "</div>" +
        valveConfirmHtml
      );
    }

    /* ========== 2. 策略参数（去重复标题 · 3 阶段语义卡 + 3 列高级参数 + 标的池内联赛道管理） ========== */
    function renderStrategyASection(isAbs) {
      const catalog = tStore ? tStore.getCatalog() : [];
      const tracks = tStore ? (tStore.getTracks ? tStore.getTracks() : tStore.TRACKS) : [];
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
            : strategyTab === "breakout"
              ? (function () {
                  const snap = bStore ? bStore.compute() : null;
                  const totalTags = snap ? ((snap.visualTags || []).length + (snap.trimReasons || []).length + (snap.addSkipReasons || []).length) : 0;
                  return (
                    '<div class="fm-st-seg" role="group" aria-label="策略 B 子视图" style="margin-bottom:5px;">' +
                      '<button type="button" class="fm-st-seg-btn" data-bview="params" aria-pressed="' + (brkSubView === "params") + '">核心参数</button>' +
                      '<button type="button" class="fm-st-seg-btn" data-bview="tags" aria-pressed="' + (brkSubView === "tags") + '">主观情形与标签 (' + totalTags + ")</button>" +
                    "</div>"
                  );
                })()
              : strategyTab === "dividend"
                ? '<div class="fm-st-seg" role="group" aria-label="策略 C 子视图" style="margin-bottom:5px;">' +
                    '<button type="button" class="fm-st-seg-btn" data-cview="params" aria-pressed="' + (divSubView === "params") + '">核心参数</button>' +
                    '<button type="button" class="fm-st-seg-btn" data-cview="tracks" aria-pressed="' + (divSubView === "tracks") + '">特许赛道口径 (4)</button>' +
                  "</div>"
                : "") +
        "</div>";

      if (strategyTab === "breakout") {
        const bp = brkDraft || (bStore && bStore.getBreakoutParams ? bStore.getBreakoutParams() : {
          baseRisk1R: 2000, minRiskMult: 0.5, maxAddCount: 3,
          gradeMultA: 1.0, gradeMultB: 0.7, gradeMultC: 0.5,
          limitMultPct: 2.0, iceOpenBuy: false, abnormalRadarEnabled: true
        });
        const bSnap = bStore ? bStore.compute() : { visualTags: [], trimReasons: [], addSkipReasons: [] };

        if (brkSubView === "tags") {
          const openTags = bSnap.visualTags || [];
          const trimTags = bSnap.trimReasons || [];
          const skipAddTags = bSnap.addSkipReasons || [];
          const activeList = brkTagTab === "open" ? openTags : brkTagTab === "trim" ? trimTags : skipAddTags;
          const attrOptsHtml = brkTagTab === "open"
            ? '<select data-role="brk-new-attr" aria-label="归因属性">' +
                '<option value="subjective"' + (brkNewTagAttr === "subjective" ? " selected" : "") + '>主观放弃（计入 ④ 主观）</option>' +
                '<option value="objective"' + (brkNewTagAttr === "objective" ? " selected" : "") + '>客观限制（计入 ③ 摩擦）</option>' +
                '<option value="adopt"' + (brkNewTagAttr === "adopt" ? " selected" : "") + ">采纳加分（开仓参考）</option>" +
              "</select>"
            : brkTagTab === "skip_add"
              ? '<select data-role="brk-new-attr" aria-label="归因属性">' +
                  '<option value="subjective"' + (brkNewTagAttr !== "objective" ? " selected" : "") + '>主观暂不加（计入 ④ 主观）</option>' +
                  '<option value="objective"' + (brkNewTagAttr === "objective" ? " selected" : "") + ">客观未成交（计入 ③ 摩擦）</option>" +
                "</select>"
              : "";
          const tabHint = brkTagTab === "open"
            ? "同步至「开仓审图」把关清单；区分「主观放弃 ④」与「客观限制 ③」，不让资金不足冤枉看图水平"
            : brkTagTab === "trim"
              ? "同步至「持仓管理」异常 K 线提前减仓（未触止损主动卖，全部计入「策略评估 ④ 持仓干预」）"
              : "同步至「持仓管理」暂不加仓下拉；区分「主观暂不加 ④」与「客观未成交 ③」";

          return (
            subTabsBarHtml +
            '<div class="fm-st-group fm-st-group--full" data-role="brk-tags-panel">' +
              '<div class="fm-st-pool-head">' +
                '<div class="fm-st-pool-left">' +
                  '<div class="fm-st-seg" role="group" aria-label="主观情形分组">' +
                    '<button type="button" class="fm-st-seg-btn" data-btagtab="open" aria-pressed="' + (brkTagTab === "open") + '">开仓把关 (' + openTags.length + ")</button>" +
                    '<button type="button" class="fm-st-seg-btn" data-btagtab="trim" aria-pressed="' + (brkTagTab === "trim") + '">提前减仓 (' + trimTags.length + ")</button>" +
                    '<button type="button" class="fm-st-seg-btn" data-btagtab="skip_add" aria-pressed="' + (brkTagTab === "skip_add") + '">暂不加仓 (' + skipAddTags.length + ")</button>" +
                  "</div>" +
                  '<span class="fm-st-inline-note">' + tabHint + "</span>" +
                "</div>" +
              "</div>" +
              '<div class="fm-st-brk-addbar">' +
                '<input type="text" style="width:150px;" data-role="brk-new-label" maxlength="14" placeholder="新增情形名称…" value="' + escapeHtml(brkNewTagLabel) + '" />' +
                attrOptsHtml +
                '<input type="text" style="flex:1 1 auto;min-width:160px;" data-role="brk-new-desc" maxlength="60" placeholder="填写判断标准 / 触发特征说明（前台悬停可见）…" value="' + escapeHtml(brkNewTagDesc) + '" />' +
                '<button type="button" class="fm-st-btn fm-st-btn--primary" data-role="brk-add-tag">+ 新增情形</button>' +
                (brkTagErr ? '<span style="font-size:11px;color:var(--danger);font-weight:600;">' + escapeHtml(brkTagErr) + "</span>" : "") +
              "</div>" +
              '<div class="fm-st-table-wrap">' +
                '<table class="fm-st-table" style="table-layout:fixed;" data-role="brk-tags-table">' +
                  '<colgroup><col style="width:18%;"><col style="width:16%;"><col style="width:54%;"><col style="width:12%;"></colgroup>' +
                  '<thead><tr><th>情形 / 标签名</th><th>归因属性</th><th>判断标准与复盘释义</th><th style="text-align:right;">操作</th></tr></thead><tbody>' +
                  activeList.map((item) => {
                    const openCat = item.category || (item.tone === "pos" ? "adopt" : item.tone === "muted" ? "objective" : "subjective");
                    const attrBadge = brkTagTab === "open"
                      ? (openCat === "adopt"
                          ? '<span class="fm-st-brk-tag-pill fm-st-brk-tag-pill--pos">采纳加分</span>'
                          : openCat === "objective"
                            ? '<span class="fm-st-brk-tag-pill fm-st-brk-tag-pill--muted">客观限制 · ③层</span>'
                            : '<span class="fm-st-brk-tag-pill fm-st-brk-tag-pill--warn">主观放弃 · ④层</span>')
                      : brkTagTab === "trim"
                        ? '<span class="fm-st-brk-tag-pill fm-st-brk-tag-pill--warn">主观减仓 · ④层</span>'
                        : (item.category === "objective"
                            ? '<span class="fm-st-brk-tag-pill fm-st-brk-tag-pill--muted">客观未成交 · ③层</span>'
                            : '<span class="fm-st-brk-tag-pill fm-st-brk-tag-pill--warn">主观暂不加 · ④层</span>');
                    return (
                      "<tr>" +
                        "<td><strong>" + escapeHtml(item.label) + "</strong></td>" +
                        "<td>" + attrBadge + "</td>" +
                        '<td style="color:var(--text-secondary);">' + escapeHtml(item.desc || "—") + "</td>" +
                        '<td style="text-align:right;"><button type="button" class="fm-st-track-act fm-st-track-act--danger" data-brk-del-tag="' + escapeHtml(item.id) + '">删除</button></td>' +
                      "</tr>"
                    );
                  }).join("") +
                "</tbody></table>" +
              "</div>" +
            "</div>"
          );
        }

        return (
          subTabsBarHtml +
          '<div class="fm-st-phase-grid" data-role="brk-params-grid">' +
            '<div class="fm-st-phase-card fm-st-phase-card--entry">' +
              '<div class="fm-st-phase-head"><h4>① 风险与定仓</h4><span>v1.1 阶梯固定 1R</span></div>' +
              '<div class="fm-st-phase-body">' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">基准单笔风险 1R</span><div class="fm-st-input-box" style="width:112px;"><span class="fm-st-affix fm-st-affix--pre">¥</span><input type="number" min="500" max="50000" step="100" data-b="baseRisk1R" value="' + bp.baseRisk1R + '" /></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">单票最小风险底线</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="0.2" max="1.0" step="0.1" data-b="minRiskMult" value="' + bp.minRiskMult + '" /><span class="fm-st-affix">R</span></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">单票最大加仓次数</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="0" max="6" step="1" data-b="maxAddCount" value="' + bp.maxAddCount + '" /><span class="fm-st-affix">次</span></div></label>' +
                '<div style="display:flex;flex-direction:column;gap:4px;margin-top:2px;">' +
                  '<span class="fm-st-kv-label">A / B / C 分级开仓系数</span>' +
                  '<div class="fm-st-brk-grades">' +
                    '<label class="fm-st-brk-gcell"><span>A级</span><input type="number" min="0.5" max="2.0" step="0.1" data-b="gradeMultA" value="' + bp.gradeMultA + '" /><span>R</span></label>' +
                    '<label class="fm-st-brk-gcell"><span>B级</span><input type="number" min="0.3" max="1.5" step="0.1" data-b="gradeMultB" value="' + bp.gradeMultB + '" /><span>R</span></label>' +
                    '<label class="fm-st-brk-gcell"><span>C级</span><input type="number" min="0.2" max="1.0" step="0.1" data-b="gradeMultC" value="' + bp.gradeMultC + '" /><span>R</span></label>' +
                  "</div>" +
                "</div>" +
              "</div>" +
            "</div>" +

            '<div class="fm-st-phase-card fm-st-phase-card--sizing">' +
              '<div class="fm-st-phase-head"><h4>② 挂单与宏观门控</h4><span>点击胶囊实时配放行策略</span></div>' +
              '<div class="fm-st-phase-body">' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">次日统一限价上限</span><div class="fm-st-input-box" style="width:94px;"><span class="fm-st-affix fm-st-affix--pre">+</span><input type="number" min="0" max="10" step="0.5" data-b="limitMultPct" value="' + bp.limitMultPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<div class="fm-st-phase-row"><span class="fm-st-kv-label">冰点阶段开盘买</span><button type="button" class="fm-st-switch ' + (bp.iceOpenBuy ? "fm-st-switch--lock" : "") + '" data-btoggle="iceOpenBuy" aria-pressed="' + Boolean(bp.iceOpenBuy) + '">' + (bp.iceOpenBuy ? "已开启" : "已关闭") + "</button></div>" +
                '<div class="fm-st-brk-matrix" role="group" aria-label="宏观阶段放行策略配置">' +
                  [
                    { id: "channel", lbl: "通道" },
                    { id: "freezing", lbl: "冰点" },
                    { id: "downtrend", lbl: "阴跌" },
                    { id: "ebbing", lbl: "退潮" },
                    { id: "overheat", lbl: "过热" }
                  ].map((st) => {
                    const fires = (bp.macroFires && bp.macroFires[st.id]) || [];
                    return (
                      '<div class="fm-st-brk-mrow">' +
                        '<span class="fm-st-brk-mstage">' + st.lbl + "</span>" +
                        '<span class="fm-st-brk-mpills">' +
                          [
                            { id: "platform", lbl: "平台" },
                            { id: "relay", lbl: "中继" },
                            { id: "reversal", lbl: "反转" }
                          ].map((sub) =>
                            '<button type="button" class="fm-st-brk-mpill" data-bmf="' + st.id + ":" + sub.id + '" aria-pressed="' + fires.includes(sub.id) + '">' + sub.lbl + "</button>"
                          ).join("") +
                        "</span>" +
                      "</div>"
                    );
                  }).join("") +
                "</div>" +
              "</div>" +
            "</div>" +

            '<div class="fm-st-phase-card fm-st-phase-card--risk">' +
              '<div class="fm-st-phase-head"><h4>③ 看图哨兵提醒</h4><span>视觉判断为主 · 不自动卖</span></div>' +
              '<div class="fm-st-phase-body">' +
                '<div class="fm-st-phase-row"><span class="fm-st-kv-label">异常 K 线角标提醒</span><button type="button" class="fm-st-switch ' + (bp.abnormalRadarEnabled ? "fm-st-switch--lock" : "") + '" data-btoggle="abnormalRadarEnabled" aria-pressed="' + bp.abnormalRadarEnabled + '">' + (bp.abnormalRadarEnabled ? "已开启" : "已关闭") + "</button></div>" +
                '<div class="fm-st-inline-note" style="padding:8px 10px;border-radius:var(--radius-sm);background:var(--surface-tint);border:1px solid var(--border);line-height:1.55;">' +
                  "开启后仅在持仓列表旁亮 <code>⚡巨阴 / ⚡长上影</code> 哨兵角标，提示优先点开看图；具体是否提前减仓或暂不加仓由盘后视觉拍板，不搞细碎阈值调参。" +
                "</div>" +
                '<div class="fm-st-inline-note" style="margin-top:auto;padding:8px 10px;border-radius:var(--radius-sm);background:var(--surface-tint);border:1px solid var(--border);line-height:1.5;">' +
                  "主观把关、提前减仓与暂不加仓的情形清单，请切至右上角 <strong>「主观情形与标签」</strong> 统一增删维护。" +
                "</div>" +
              "</div>" +
            "</div>" +
          "</div>"
        );
      }

      if (strategyTab === "dividend") {
        const dp = divDraft || ((pStore && pStore.getDividendParams) ? pStore.getDividendParams() : {});
        if (divSubView === "tracks") {
          const cTracks = [
            { name: "基建交运", moat: "高速公路 / 枢纽港口（自然垄断特许经营）", floor: dp.l3NonFinFloorPct + "% · 利差 +" + dp.l3NonFinSpreadPct + "%", cap: dp.l3TrackCapPct + "%", check: "核心路产收费余期 ≥ 10 年 · 资本开支可控" },
            { name: "国有金融", moat: "大型国有商业银行（系统重要性牌照）", floor: dp.l3BankFloorPct + "% · 利差 +" + dp.l3BankSpreadPct + "%", cap: dp.l3TrackCapPct + "%", check: "不良率 / 拨备覆盖率 / 核心一级资本达标" },
            { name: "通信网络", moat: "基础电信运营商（全国骨干网寡头）", floor: dp.l3NonFinFloorPct + "% · 利差 +" + dp.l3NonFinSpreadPct + "%", cap: dp.l3TrackCapPct + "%", check: "自由现金流覆盖分红 · 派息率稳步提升" },
            { name: "公共能源", moat: "梯级水电 / 核电（长期稳定上网现金流）", floor: dp.l3NonFinFloorPct + "% · 利差 +" + dp.l3NonFinSpreadPct + "%", cap: dp.l3TrackCapPct + "%", check: "来水与利用小时正常 · 无大额稀释扩产" }
          ];
          return (
            subTabsBarHtml +
            '<div class="fm-st-group fm-st-group--full">' +
              '<div class="fm-st-pool-head">' +
                '<div class="fm-st-pool-left"><strong style="font-size:var(--fs-md);color:var(--text-primary);">四大特许经营赛道白名单口径</strong><span class="fm-st-inline-note">每年 5 月首交易日按年度财报自动刷新目标池，仅限此四类基础设施赛道入选</span></div>' +
              "</div>" +
              '<div class="fm-st-table-wrap">' +
                '<table class="fm-st-table" style="table-layout:fixed;">' +
                  '<colgroup><col style="width:13%;"><col style="width:28%;"><col style="width:18%;"><col style="width:11%;"><col style="width:30%;"></colgroup>' +
                  '<thead><tr><th>特许赛道</th><th>商业模式与护城河</th><th>买点底线口径</th><th>单赛道上限</th><th>年度人工复核要点（5 月）</th></tr></thead><tbody>' +
                  cTracks.map((t) =>
                    "<tr><td><strong>" + t.name + '</strong></td><td>' + t.moat + '</td><td class="fm-st-mono">' + t.floor + '</td><td><strong>' + t.cap + '</strong></td><td style="color:var(--text-secondary);">' + t.check + "</td></tr>"
                  ).join("") +
                "</tbody></table>" +
              "</div>" +
            "</div>"
          );
        }

        const divAdvDiffs = getDivAdvDiffs();
        const divAdvCardHtml =
          '<div class="fm-st-adv-card">' +
            '<button type="button" class="fm-st-adv-head" data-role="toggle-div-adv" aria-expanded="' + divAdvOpen + '">' +
              '<span class="fm-st-adv-title">' +
                "<span>" + (divAdvOpen ? "▾" : "▸") + " 年度筛选、排雷与组合家数上限（8 项 · 每年 5 月首交易日刷新）</span>" +
                '<span data-role="div-adv-dirty-slot">' + (divAdvDiffs.length ? '<span class="fm-st-adv-dirty">已改 ' + divAdvDiffs.length + " 项</span>" : "") + "</span>" +
              "</span>" +
              '<span class="fm-st-adv-meta">' + (divAdvOpen ? "收起" : "点击展开") + "</span>" +
            "</button>" +
            (divAdvOpen
              ? '<div class="fm-st-adv-body">' +
                  '<div class="fm-st-kv-grid fm-st-kv-grid--3">' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">市值入选前 N%</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="5" max="50" step="5" data-c="l1TopPct" value="' + dp.l1TopPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">连续派息年限</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="3" max="10" step="1" data-c="l2DivYears" value="' + dp.l2DivYears + '" /><span class="fm-st-affix">年</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">历史 DPS 最大降幅</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="10" max="60" step="5" data-c="l2MaxDpsDropPct" value="' + dp.l2MaxDpsDropPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">5 年均 ROE 底线</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="3" max="20" step="0.5" data-c="l2RoeMinPct" value="' + dp.l2RoeMinPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">金融最低分红率</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="15" max="60" step="1" data-c="l2PayoutBankPct" value="' + dp.l2PayoutBankPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">非金融最低分红率</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="20" max="80" step="5" data-c="l2PayoutNonFinPct" value="' + dp.l2PayoutNonFinPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">总持仓家数上限</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="4" max="20" step="1" data-c="l3MaxStocks" value="' + dp.l3MaxStocks + '" /><span class="fm-st-affix">只</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">单赛道家数上限</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="1" max="6" step="1" data-c="l3MaxPerTrack" value="' + dp.l3MaxPerTrack + '" /><span class="fm-st-affix">只</span></div></label>' +
                  "</div>" +
                "</div>"
              : "") +
          "</div>";

        return (
          subTabsBarHtml +
          '<div class="fm-st-phase-grid">' +
            '<div class="fm-st-phase-card fm-st-phase-card--entry">' +
              '<div class="fm-st-phase-head"><h4>① 买点定价</h4><span>每日盘后监测</span></div>' +
              '<div class="fm-st-phase-body">' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">金融股息底线</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="2" max="10" step="0.1" data-c="l3BankFloorPct" value="' + dp.l3BankFloorPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">非金融股息底线</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="2" max="10" step="0.1" data-c="l3NonFinFloorPct" value="' + dp.l3NonFinFloorPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">金融超国债利差</span><div class="fm-st-input-box" style="width:94px;"><span class="fm-st-affix fm-st-affix--pre">+</span><input type="number" min="0.5" max="5" step="0.1" data-c="l3BankSpreadPct" value="' + dp.l3BankSpreadPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">非金融超国债利差</span><div class="fm-st-input-box" style="width:94px;"><span class="fm-st-affix fm-st-affix--pre">+</span><input type="number" min="0.5" max="5" step="0.1" data-c="l3NonFinSpreadPct" value="' + dp.l3NonFinSpreadPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">5 年历史分位门槛</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="30" max="90" step="5" data-c="l3PctileMin" value="' + dp.l3PctileMin + '" /><span class="fm-st-affix">%</span></div></label>' +
              "</div>" +
            "</div>" +

            '<div class="fm-st-phase-card fm-st-phase-card--sizing">' +
              '<div class="fm-st-phase-head"><h4>② 仓位上限与节奏</h4><span>分散与建仓约束</span></div>' +
              '<div class="fm-st-phase-body">' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">单赛道现金流上限</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="15" max="60" step="5" data-c="l3TrackCapPct" value="' + dp.l3TrackCapPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">单标的持仓上限</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="5" max="40" step="5" data-c="l3StockCapPct" value="' + dp.l3StockCapPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">待投池起买门槛</span><div class="fm-st-input-box" style="width:112px;"><span class="fm-st-affix fm-st-affix--pre">¥</span><input type="number" min="1000" max="100000" step="1000" data-c="l3MinCashYuan" value="' + dp.l3MinCashYuan + '" /></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">同标的买入冷却期</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="5" max="120" step="5" data-c="l3CooldownDays" value="' + dp.l3CooldownDays + '" /><span class="fm-st-affix">日</span></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">每月最多出手笔数</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="1" max="5" step="1" data-c="l3MonthlyCap" value="' + dp.l3MonthlyCap + '" /><span class="fm-st-affix">笔</span></div></label>' +
              "</div>" +
            "</div>" +

            '<div class="fm-st-phase-card fm-st-phase-card--risk">' +
              '<div class="fm-st-phase-head"><h4>③ 除名红线</h4><span>永不止损 · 仅基本面除名</span></div>' +
              '<div class="fm-st-phase-body">' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">连续恶化观察期</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="1" max="5" step="1" data-c="l4ConsecYears" value="' + dp.l4ConsecYears + '" /><span class="fm-st-affix">年</span></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">常规 DPS 除名降幅</span><div class="fm-st-input-box" style="width:94px;"><span class="fm-st-affix fm-st-affix--pre">−</span><input type="number" min="20" max="80" step="5" data-c="l4DpsDropPct" value="' + dp.l4DpsDropPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<div class="fm-st-inline-note" style="margin-top:auto;padding:8px 10px;border-radius:var(--radius-sm);background:var(--surface-tint);border:1px solid var(--border);line-height:1.5;">不设价格止损；仅年度体检触发除名时清仓，资金 100% 回流策略 C 待投池。</div>' +
              "</div>" +
            "</div>" +
          "</div>" +
          divAdvCardHtml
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
                  '<div class="fm-st-kv-grid fm-st-kv-grid--3">' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">短期统计窗口</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="5" max="120" step="1" data-s="statWinShortDays" value="' + stratDraft.statWinShortDays + '" /><span class="fm-st-affix">日</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">权重统计窗口</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="10" max="250" step="5" data-s="statWinWeightDays" value="' + stratDraft.statWinWeightDays + '" /><span class="fm-st-affix">日</span></div></label>' +
                    '<label class="fm-st-kv-cell" title="上限恒为 100%（不加杠杆）"><span class="fm-st-kv-label">仓位缩放下限</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="0" max="100" step="5" data-s="scaleFloorPct" value="' + stratDraft.scaleFloorPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">最小统计样本期</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="1" max="36" step="1" data-s="minSampleMonths" value="' + stratDraft.minSampleMonths + '" /><span class="fm-st-affix">月</span></div></label>' +
                    '<label class="fm-st-kv-cell" title="样本不足时补足；留空则系数取 1"><span class="fm-st-kv-label">基准参考预置值</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="1" max="60" step="0.5" placeholder="留空" data-s="baseMetricPresetPct" value="' + escapeHtml(stratDraft.baseMetricPresetPct) + '" /><span class="fm-st-affix">%</span></div></label>' +
                    '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">状态评估样本数</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="1" max="50" step="1" data-s="evalSampleCount" value="' + stratDraft.evalSampleCount + '" /><span class="fm-st-affix">个</span></div></label>' +
                    '<label class="fm-st-kv-cell" title="0.00 表示不设下限"><span class="fm-st-kv-label">状态系数下限</span><div class="fm-st-input-box fm-st-input-box--sm"><input type="number" min="0" max="1" step="0.05" data-s="evalFloor" value="' + Number(stratDraft.evalFloor || 0).toFixed(2) + '" /><span class="fm-st-affix">倍</span></div></label>' +
                  "</div>" +
                "</div>"
              : "") +
          "</div>";

        return (
          subTabsBarHtml +
          '<div class="fm-st-phase-grid">' +
            '<div class="fm-st-phase-card fm-st-phase-card--entry">' +
              '<div class="fm-st-phase-head"><h4>① 趋势与入场</h4><span>波段判型</span></div>' +
              '<div class="fm-st-phase-body">' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">周期切换阈值</span><div class="fm-st-input-box" style="width:94px;"><span class="fm-st-affix fm-st-affix--pre">±</span><input type="number" min="5" max="35" step="1" data-s="waveThresholdPct" value="' + stratDraft.waveThresholdPct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">入场判定阈值</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="5" max="40" step="1" data-s="entryThresholdPct" value="' + stratDraft.entryThresholdPct + '" /><span class="fm-st-affix">%</span></div></label>' +
              "</div>" +
            "</div>" +

            '<div class="fm-st-phase-card fm-st-phase-card--sizing">' +
              '<div class="fm-st-phase-head"><h4>② 释放与停泊</h4><span>月度定投节奏</span></div>' +
              '<div class="fm-st-phase-body">' +
                '<label class="fm-st-phase-row" title="释放比例 = 入选组数 / 分母"><span class="fm-st-kv-label">释放分母</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="1" max="30" step="1" data-s="releaseDivisor" value="' + stratDraft.releaseDivisor + '" /></div></label>' +
                '<label class="fm-st-phase-row" title="单期最低释放金额，不超过可用现金池"><span class="fm-st-kv-label">单期释放下限</span><div class="fm-st-input-box" style="width:112px;"><span class="fm-st-affix fm-st-affix--pre">¥</span><input type="number" min="0" max="500000" step="1000" data-s="releaseMinYuan" value="' + stratDraft.releaseMinYuan + '" /></div></label>' +
                '<label class="fm-st-phase-row fm-st-phase-row--stack"><span class="fm-st-kv-label">现金停泊债清单</span><div class="fm-st-input-box fm-st-input-box--wide"><input type="text" data-s="parkingBondsText" value="' + escapeHtml(stratDraft.parkingBondsText) + '" /></div></label>' +
              "</div>" +
            "</div>" +

            '<div class="fm-st-phase-card fm-st-phase-card--risk">' +
              '<div class="fm-st-phase-head"><h4>③ 风控与冷却</h4><span>回撤护栏</span></div>' +
              '<div class="fm-st-phase-body">' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">单标风控 / 破位线</span><div class="fm-st-input-box" style="width:94px;"><span class="fm-st-affix fm-st-affix--pre">−</span><input type="number" min="3" max="35" step="0.5" data-s="riskLinePct" value="' + stratDraft.riskLinePct + '" /><span class="fm-st-affix">%</span></div></label>' +
                '<label class="fm-st-phase-row"><span class="fm-st-kv-label">风控冷却期</span><div class="fm-st-input-box" style="width:94px;"><input type="number" min="0" max="12" step="1" data-s="cooldownMonths" value="' + stratDraft.cooldownMonths + '" /><span class="fm-st-affix">月</span></div></label>' +
              "</div>" +
            "</div>" +
          "</div>" +
          advCardHtml
        );
      }

      /* 子视图 2：标的池与固定口径（含内联「管理赛道」面板） */
      const q = poolQuery.trim().toLowerCase();
      const filtered = catalog.filter((e) => {
        if (poolTrackFilter !== "all" && e.trackId !== poolTrackFilter) return false;
        if (!q) return true;
        return (e.nameEx + " " + e.code + " " + e.indexName).toLowerCase().includes(q);
      });
      const trackOptions = tracks.map((t) => '<option value="' + t.id + '">' + escapeHtml(t.nameEx) + "</option>").join("");

      const trackMgrHtml = trackMgrOpen
        ? '<div class="fm-st-inline-panel" data-role="track-mgr-panel">' +
            '<div class="fm-st-track-bar">' +
              '<div class="fm-st-panel-head" style="margin:0;"><span class="fm-st-panel-badge">赛道分组管理 (' + tracks.length + ')</span><span class="fm-st-inline-note">新增或改名后立即同步「趋势划分」左侧栏；仅空赛道可删除</span></div>' +
              '<div class="fm-st-track-add">' +
                '<input type="text" class="fm-st-input" style="height:26px;width:154px;font-size:var(--fs-sm);" placeholder="输入新赛道名称…" data-role="new-track-name" />' +
                '<button type="button" class="fm-st-btn fm-st-btn--primary" style="height:26px;" data-role="submit-add-track">+ 新增赛道</button>' +
              "</div>" +
            "</div>" +
            '<div class="fm-st-track-grid">' +
              tracks.map((t) => {
                const cnt = catalog.filter((e) => e.trackId === t.id).length;
                if (editingTrackId === t.id) {
                  return (
                    '<div class="fm-st-track-chip fm-st-track-chip--edit" data-track-chip="' + escapeHtml(t.id) + '">' +
                      '<input type="text" class="fm-st-track-edit-inp" data-role="edit-track-inp" data-id="' + escapeHtml(t.id) + '" value="' + escapeHtml(t.nameEx) + '" />' +
                      '<div class="fm-st-track-acts">' +
                        '<button type="button" class="fm-st-track-act" data-save-track="' + escapeHtml(t.id) + '" title="保存">✓</button>' +
                        '<button type="button" class="fm-st-track-act" data-cancel-track="1" title="取消">✕</button>' +
                      "</div>" +
                    "</div>"
                  );
                }
                return (
                  '<div class="fm-st-track-chip" data-track-chip="' + escapeHtml(t.id) + '">' +
                    '<span class="fm-st-track-name" title="' + escapeHtml(t.nameEx) + '">' + escapeHtml(t.nameEx) + '<span class="fm-st-track-cnt">(' + cnt + ")</span></span>" +
                    '<div class="fm-st-track-acts">' +
                      '<button type="button" class="fm-st-track-act" data-edit-track="' + escapeHtml(t.id) + '">改名</button>' +
                      (cnt === 0 ? '<button type="button" class="fm-st-track-act fm-st-track-act--danger" data-del-track="' + escapeHtml(t.id) + '">删</button>' : "") +
                    "</div>" +
                  "</div>"
                );
              }).join("") +
            "</div>" +
            (trackMgrError ? '<span class="fm-st-error">' + escapeHtml(trackMgrError) + "</span>" : "") +
          "</div>"
        : "";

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
            '<div class="fm-st-row" style="gap:6px;">' +
              '<button type="button" class="fm-st-btn" data-role="toggle-track-mgr" aria-pressed="' + trackMgrOpen + '">管理赛道 (' + tracks.length + ")</button>" +
              '<button type="button" class="fm-st-btn fm-st-btn--primary" data-role="open-add-etf">+ 新增标的</button>' +
            "</div>" +
          "</div>" +
          trackMgrHtml +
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

    /* ========== 3. 周期待办（单一任务表 + 自绘任务类型浮层 + 滴答清单式灵活重复选择器） ========== */
    function getAllRoutineTypes() {
      const list = ROUTINE_TYPE_PRESETS.slice();
      (routineDraft || []).forEach((r) => {
        const t = String(r.archetype || "").trim();
        if (t && list.indexOf(t) === -1) list.push(t);
      });
      if (newRtType && list.indexOf(newRtType) === -1) list.push(newRtType);
      return list;
    }

    function buildRoutinePopoverHtml() {
      if (!activePopover || section !== "routines") return "";
      const rect = activePopover.rect || { left: 400, top: 300, bottom: 330 };
      const popW = activePopover.kind === "type" ? 236 : 296;
      const popEstH = activePopover.kind === "type" ? 168 : 238;
      const vw = window.innerWidth || 1440;
      const vh = window.innerHeight || 900;
      const left = Math.max(12, Math.min(vw - popW - 12, rect.left));
      const flipUp = rect.bottom + popEstH + 12 > vh && rect.top - popEstH - 8 > 12;
      const top = flipUp ? Math.max(12, rect.top - popEstH - 6) : (rect.bottom + 6);
      const posStyle = "left:" + Math.round(left) + "px;top:" + Math.round(top) + "px;";

      if (activePopover.kind === "type") {
        const curType = activePopover.target === "new"
          ? newRtType
          : ((routineDraft && routineDraft[activePopover.target]) ? routineDraft[activePopover.target].archetype : "");
        const types = getAllRoutineTypes();
        return (
          '<div class="fm-st-popover fm-st-popover--type" data-role="rt-popover" style="' + posStyle + '" role="dialog" aria-label="选择或自定义任务类型">' +
            '<div class="fm-st-pop-title"><span>选择任务类型</span><button type="button" class="fm-st-track-act" data-pop-close="1" title="关闭">✕</button></div>' +
            '<div class="fm-st-pop-chips">' +
              types.map((t) => '<button type="button" class="fm-st-pop-chip" data-pop-pick-type="' + escapeHtml(t) + '" aria-pressed="' + (t === curType) + '">' + escapeHtml(t) + "</button>").join("") +
            "</div>" +
            '<div class="fm-st-pop-add">' +
              '<input type="text" class="fm-st-input" style="flex:1;height:26px;font-size:12px;" placeholder="输入自定义类型…" data-role="pop-custom-type" />' +
              '<button type="button" class="fm-st-btn fm-st-btn--primary" style="height:26px;padding:0 9px;" data-role="pop-apply-type">确定</button>' +
            "</div>" +
          "</div>"
        );
      }

      /* 滴答清单式灵活重复周期选择器 */
      const rule = activePopover.draftRule || parseCadenceRule({});
      const unitLbl = rule.unit === "week" ? "周" : rule.unit === "quarter" ? "季" : rule.unit === "year" ? "年" : "个月";
      let detailHtml = "";

      if (rule.unit === "week") {
        const wSet = rule.weekdays || [5];
        detailHtml =
          '<div class="fm-st-wk-grid">' +
            WEEKDAY_LABELS.map((lbl, idx) => {
              const d = idx + 1;
              return '<button type="button" class="fm-st-wk-btn" data-cad-wk="' + d + '" aria-pressed="' + (wSet.indexOf(d) !== -1) + '">' + lbl + "</button>";
            }).join("") +
          "</div>" +
          '<div class="fm-st-pop-chips">' +
            '<button type="button" class="fm-st-pop-chip" data-cad-wk-preset="workday" aria-pressed="' + (wSet.length === 5 && wSet.join(",") === "1,2,3,4,5") + '">工作日（周一至五）</button>' +
          "</div>";
      } else if (rule.unit === "month") {
        detailHtml =
          '<div class="fm-st-pop-chips">' +
            '<button type="button" class="fm-st-pop-chip" data-cad-mmode="day" aria-pressed="' + (rule.monthMode === "day") + '">指定日期</button>' +
            '<button type="button" class="fm-st-pop-chip" data-cad-mmode="last" aria-pressed="' + (rule.monthMode === "last") + '">月末最后一日</button>' +
            '<button type="button" class="fm-st-pop-chip" data-cad-mmode="first_td" aria-pressed="' + (rule.monthMode === "first_td") + '">第 1 交易日</button>' +
            '<button type="button" class="fm-st-pop-chip" data-cad-mmode="last_td" aria-pressed="' + (rule.monthMode === "last_td") + '">末交易日</button>' +
          "</div>" +
          (rule.monthMode === "day"
            ? '<div class="fm-st-pop-row"><span>每月第</span><div class="fm-st-input-box" style="width:94px;height:26px;"><input type="number" min="1" max="31" step="1" data-cad-mday="1" value="' + (rule.monthDay || 1) + '" /><span class="fm-st-affix">日</span></div></div>'
            : "");
      } else if (rule.unit === "quarter") {
        detailHtml =
          '<div class="fm-st-pop-chips">' +
            '<button type="button" class="fm-st-pop-chip" data-cad-qmode="first" aria-pressed="' + (rule.quarterMode === "first") + '">季初 1 日</button>' +
            '<button type="button" class="fm-st-pop-chip" data-cad-qmode="last" aria-pressed="' + (rule.quarterMode === "last") + '">季末最后一日</button>' +
            '<button type="button" class="fm-st-pop-chip" data-cad-qmode="last_td" aria-pressed="' + (rule.quarterMode === "last_td") + '">季末交易日</button>' +
          "</div>";
      } else {
        detailHtml =
          '<div class="fm-st-pop-chips">' +
            '<button type="button" class="fm-st-pop-chip" data-cad-ymode="last" aria-pressed="' + (rule.yearMode === "last") + '">年末最后一日</button>' +
            '<button type="button" class="fm-st-pop-chip" data-cad-ymode="last_td" aria-pressed="' + (rule.yearMode === "last_td") + '">年末交易日</button>' +
            '<button type="button" class="fm-st-pop-chip" data-cad-ymode="date" aria-pressed="' + (rule.yearMode === "date") + '">指定月日</button>' +
          "</div>" +
          (rule.yearMode === "date"
            ? '<div class="fm-st-pop-row">' +
                '<div class="fm-st-input-box" style="width:96px;height:26px;"><input type="number" min="1" max="12" step="1" data-cad-ymonth="1" value="' + (rule.yearMonth || 12) + '" /><span class="fm-st-affix">月</span></div>' +
                '<div class="fm-st-input-box" style="width:96px;height:26px;"><input type="number" min="1" max="31" step="1" data-cad-yday="1" value="' + (rule.yearDay || 25) + '" /><span class="fm-st-affix">日</span></div>' +
              "</div>"
            : "");
      }

      return (
        '<div class="fm-st-popover fm-st-popover--cad" data-role="rt-popover" style="' + posStyle + '" role="dialog" aria-label="设置重复节拍">' +
          '<div class="fm-st-pop-title"><span>重复周期设置</span><button type="button" class="fm-st-track-act" data-pop-close="1" title="关闭">✕</button></div>' +
          '<div class="fm-st-seg" style="width:100%;justify-content:space-between;" role="group">' +
            '<button type="button" class="fm-st-seg-btn" style="flex:1;" data-cad-unit="week" aria-pressed="' + (rule.unit === "week") + '">按周</button>' +
            '<button type="button" class="fm-st-seg-btn" style="flex:1;" data-cad-unit="month" aria-pressed="' + (rule.unit === "month") + '">按月</button>' +
            '<button type="button" class="fm-st-seg-btn" style="flex:1;" data-cad-unit="quarter" aria-pressed="' + (rule.unit === "quarter") + '">按季</button>' +
            '<button type="button" class="fm-st-seg-btn" style="flex:1;" data-cad-unit="year" aria-pressed="' + (rule.unit === "year") + '">按年</button>' +
          "</div>" +
          '<div class="fm-st-pop-row">' +
            "<span>重复间隔</span>" +
            '<div class="fm-st-input-box" style="width:112px;height:26px;"><span class="fm-st-affix fm-st-affix--pre">每</span><input type="number" min="1" max="12" step="1" data-cad-interval="1" value="' + (rule.interval || 1) + '" /><span class="fm-st-affix">' + unitLbl + "</span></div>" +
          "</div>" +
          detailHtml +
          '<div class="fm-st-pop-foot">' +
            '<span class="fm-st-pop-preview" data-role="cad-preview">' + escapeHtml(formatCadenceRule(rule)) + "</span>" +
            '<button type="button" class="fm-st-btn fm-st-btn--primary" style="height:26px;padding:0 11px;" data-role="pop-apply-cad">确定</button>' +
          "</div>" +
        "</div>"
      );
    }

    function renderRoutinesSection(isAbs) {
      const routines = routineDraft || [];
      const newCadLbl = formatCadenceRule(newRtRule);

      const addRtPanel = addRoutineOpen
        ? '<div class="fm-st-inline-panel" data-role="add-rt-panel">' +
            '<div class="fm-st-panel-head"><span class="fm-st-panel-badge">+ 新增周期待办</span><span class="fm-st-inline-note">支持自定义任务类型与灵活重复周期，保存后同步工作台</span></div>' +
            '<div class="fm-st-row">' +
              '<label class="fm-st-field"><span>任务名称</span><input type="text" class="fm-st-input" style="width:210px;" placeholder="如：每月核对场外闲置现金" data-role="rt-new-title" value="' + escapeHtml(newRtTitle) + '" /></label>' +
              '<div class="fm-st-field"><span>任务类型</span><button type="button" class="fm-st-pill-btn" style="height:30px;border-radius:var(--radius-sm);padding:0 10px;" data-open-type="new" aria-expanded="' + Boolean(activePopover && activePopover.kind === "type" && activePopover.target === "new") + '"><span>' + escapeHtml(newRtType) + '</span><span class="fm-st-caret">▾</span></button></div>' +
              '<div class="fm-st-field"><span>重复周期</span><button type="button" class="fm-st-cad-btn" style="height:30px;" data-open-cad="new" aria-expanded="' + Boolean(activePopover && activePopover.kind === "cadence" && activePopover.target === "new") + '"><span>' + escapeHtml(newCadLbl) + '</span><span class="fm-st-caret">▾</span></button></div>' +
              '<label class="fm-st-field"><span>关联页面</span><select class="fm-st-select" data-role="rt-new-target">' +
                ROUTINE_TARGET_OPTIONS.map((t) => '<option value="' + escapeHtml(t) + '"' + (t === newRtTarget ? " selected" : "") + ">" + escapeHtml(t) + "</option>").join("") +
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
            const isTypeOpen = Boolean(activePopover && activePopover.kind === "type" && activePopover.target === idx);
            const isCadOpen = Boolean(activePopover && activePopover.kind === "cadence" && activePopover.target === idx);
            return (
              '<tr class="' + (r.enabled ? "" : "is-paused") + '">' +
                "<td><strong>" + escapeHtml(r.title) + "</strong></td>" +
                '<td><button type="button" class="fm-st-pill-btn" data-open-type="' + idx + '" aria-expanded="' + isTypeOpen + '"><span>' + escapeHtml(r.archetype) + '</span><span class="fm-st-caret">▾</span></button></td>' +
                '<td><button type="button" class="fm-st-cad-btn" data-open-cad="' + idx + '" aria-expanded="' + isCadOpen + '"><span>' + escapeHtml(r.cadence) + '</span><span class="fm-st-caret">▾</span></button></td>' +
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
        '<div class="fm-st-group fm-st-group--full">' +
          '<div class="fm-st-pool-head">' +
            '<div class="fm-st-pool-left">' +
              '<h4 class="fm-st-card-title">周期例行任务（' + routines.filter((r) => r.enabled).length + " / " + routines.length + " 启用）</h4>" +
              '<span class="fm-st-inline-note">点击类型或节拍即可灵活配置 · 支持按周/月/季/年与交易日自定义</span>' +
            "</div>" +
            '<div class="fm-st-row" style="gap:10px;">' +
              '<label class="fm-st-inline-param" title="每月月底倒数第 N 个交易日提醒变现停泊债以备次月买入">' +
                "<span>备资提前</span>" +
                '<div class="fm-st-input-box" style="width:94px;height:28px;"><input type="number" min="1" max="5" step="1" data-a="preCloseRemindDays" value="' + alertDraft.preCloseRemindDays + '" /><span class="fm-st-affix">交易日</span></div>' +
              "</label>" +
              '<button type="button" class="fm-st-btn fm-st-btn--primary" data-role="open-add-rt">+ 新增待办</button>' +
            "</div>" +
          "</div>" +
          addRtPanel +
          '<div class="fm-st-table-wrap">' +
            '<table class="fm-st-table">' +
              '<thead><tr><th>例行任务</th><th>任务类型</th><th>重复周期</th><th>关联页面</th><th class="fm-st-num">操作</th></tr></thead>' +
              "<tbody>" + rtRowsHtml + "</tbody>" +
            "</table>" +
          "</div>" +
        "</div>" +
        buildRoutinePopoverHtml()
      );
    }

    /* ========== 4. 数据与 AI（左右 50:50 双卡并排 + 联网热点开关 + 本地数据备份条） ========== */
    function renderIntegrationsSection(isAbs) {
      const id = intDraft || {};
      const mPingHtml = marketPing
        ? '<span class="fm-st-ping-res ' + (marketPing.ok ? "fm-st-ping-res--ok" : "fm-st-ping-res--warn") + '">' + escapeHtml(marketPing.text) + "</span>"
        : '<span class="fm-st-inline-note">HTTP 行情协议 · Token 仅存本机</span>';
      const aPingHtml = aiPing
        ? '<span class="fm-st-ping-res ' + (aiPing.ok ? "fm-st-ping-res--ok" : "fm-st-ping-res--warn") + '">' + escapeHtml(aiPing.text) + "</span>"
        : '<span class="fm-st-inline-note">OpenAI 兼容协议 · 支持云端或本地模型</span>';

      return (
        '<div class="fm-st-int-grid">' +
          /* 左卡：行情数据接口 */
          '<div class="fm-st-int-card fm-st-int-card--mkt">' +
            '<div class="fm-st-phase-head"><h4>行情数据接口</h4><span>驱动指数与净值更新</span></div>' +
            '<div class="fm-st-int-fields">' +
              '<label class="fm-st-int-field"><span>接口 Base URL</span><div class="fm-st-input-box fm-st-input-box--wide fm-st-input-box--mono"><input type="text" data-i="marketBaseUrl" placeholder="http://127.0.0.1:8080/api/market" value="' + escapeHtml(id.marketBaseUrl || "") + '" /></div></label>' +
              '<label class="fm-st-int-field"><span>API Token</span>' +
                '<div class="fm-st-input-box fm-st-input-box--wide fm-st-input-box--mono">' +
                  '<input type="' + (showMarketToken ? "text" : "password") + '" data-i="marketToken" placeholder="选填：本地行情服务可留空" value="' + escapeHtml(id.marketToken || "") + '" autocomplete="off" />' +
                  '<button type="button" class="fm-st-affix-btn" data-role="toggle-m-token">' + (showMarketToken ? "隐藏" : "显示") + "</button>" +
                "</div>" +
              "</label>" +
              '<div class="fm-st-int-pair">' +
                '<label class="fm-st-int-field"><span>收盘自动拉取</span><div class="fm-st-input-box fm-st-input-box--wide"><input type="text" data-i="autoSyncTime" value="' + escapeHtml(id.autoSyncTime || "15:35") + '" style="text-align:center;" /><span class="fm-st-affix">交易日</span></div></label>' +
                '<label class="fm-st-int-field" title="超过 N 小时未同步行情时在顶栏与工作台触发数据过期提醒"><span>行情过期告警</span><div class="fm-st-input-box fm-st-input-box--wide"><input type="number" min="1" max="168" step="1" data-a="staleAlertHours" value="' + (alertDraft ? alertDraft.staleAlertHours : 24) + '" /><span class="fm-st-affix">小时</span></div></label>' +
              "</div>" +
              '<div class="fm-st-toggle-item">' +
                '<div class="fm-st-toggle-info"><strong>自动拉取并重算趋势</strong><span>关闭后需手动触发同步</span></div>' +
                '<button type="button" class="fm-st-switch" data-itoggle="autoSyncEnabled" aria-pressed="' + Boolean(id.autoSyncEnabled) + '">' + (id.autoSyncEnabled ? "已开启" : "已关闭") + "</button>" +
              "</div>" +
            "</div>" +
            '<div class="fm-st-int-foot">' +
              mPingHtml +
              '<button type="button" class="fm-st-btn" data-role="ping-market">测试行情连通</button>' +
            "</div>" +
          "</div>" +

          /* 右卡：AI 审稿模型接口 */
          '<div class="fm-st-int-card fm-st-int-card--ai">' +
            '<div class="fm-st-phase-head"><h4>AI 审稿模型接口</h4><span class="fm-st-fnode-role fm-st-fnode-role--lock">' + LOCK_SVG + "只读审计</span></div>" +
            '<div class="fm-st-int-fields">' +
              '<label class="fm-st-int-field"><span>API Base URL</span><div class="fm-st-input-box fm-st-input-box--wide fm-st-input-box--mono"><input type="text" data-i="aiBaseUrl" placeholder="https://api.openai.com/v1 或中转/本地地址" value="' + escapeHtml(id.aiBaseUrl || "") + '" /></div></label>' +
              '<label class="fm-st-int-field"><span>Model ID</span><div class="fm-st-input-box fm-st-input-box--wide fm-st-input-box--mono"><input type="text" data-i="aiModel" placeholder="如 gemini-2.5-pro / gpt-4.1 / deepseek-chat" value="' + escapeHtml(id.aiModel || "") + '" /></div></label>' +
              '<label class="fm-st-int-field"><span>API Key</span>' +
                '<div class="fm-st-input-box fm-st-input-box--wide fm-st-input-box--mono">' +
                  '<input type="' + (showAiKey ? "text" : "password") + '" data-i="aiApiKey" placeholder="输入模型 API Key（本地模型可留空）" value="' + escapeHtml(id.aiApiKey || "") + '" autocomplete="off" />' +
                  '<button type="button" class="fm-st-affix-btn" data-role="toggle-ai-key">' + (showAiKey ? "隐藏" : "显示") + "</button>" +
                "</div>" +
              "</label>" +
              '<div class="fm-st-toggle-item">' +
                '<div class="fm-st-toggle-info"><strong>联网检索外部热点</strong><span>策略 B 选股与日复盘时核对外部主线</span></div>' +
                '<button type="button" class="fm-st-switch" data-itoggle="aiWebSearch" aria-pressed="' + Boolean(id.aiWebSearch) + '">' + (id.aiWebSearch ? "已开启" : "已关闭") + "</button>" +
              "</div>" +
            "</div>" +
            '<div class="fm-st-int-foot">' +
              aPingHtml +
              '<button type="button" class="fm-st-btn" data-role="ping-ai">测试 AI 连通</button>' +
            "</div>" +
          "</div>" +
        "</div>" +

        /* 底部极轻本地数据备份条 */
        '<div class="fm-st-backup-bar">' +
          '<div class="fm-st-backup-info">' +
            "<strong>本地数据备份</strong>" +
            "<span>一键导出策略参数、周期待办、规则版本日志与历史日复盘归档（JSON 快照，不含明文密钥）</span>" +
          "</div>" +
          '<div class="fm-st-row" style="gap:8px;flex-shrink:0;">' +
            '<input type="file" accept=".json,application/json" data-role="backup-file" style="display:none;" />' +
            '<button type="button" class="fm-st-btn" data-role="import-backup">导入恢复</button>' +
            '<button type="button" class="fm-st-btn fm-st-btn--primary" data-role="export-backup">导出备份 (JSON)</button>' +
          "</div>" +
        "</div>"
      );
    }

    /* ========== 5. 版本日志（独立不可变审计页签 · 领域轻筛 + 关键词搜索 + 定高内滚） ========== */
    function renderAuditSection(isAbs) {
      const revsAll = pStore ? pStore.getRuleRevisions() : [];
      const rq = revQuery.trim().toLowerCase();
      const revs = revsAll.filter((r) => {
        if (revDomainFilter !== "all") {
          const d = String(r.domain || "");
          if (revDomainFilter === "funding" && !d.includes("资金")) return false;
          if (revDomainFilter === "strategy" && !d.includes("策略")) return false;
          if (revDomainFilter === "routines" && !(d.includes("待办") || d.includes("定期") || d.includes("提醒"))) return false;
          if (revDomainFilter === "integrations" && !(d.includes("数据") || d.includes("AI"))) return false;
        }
        if (!rq) return true;
        const hay = [r.version, r.domain, r.summary, r.reason, (r.changes || []).join(" ")].join(" ").toLowerCase();
        return hay.includes(rq);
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
        : '<div class="fm-st-inline-note" style="padding:28px 0;text-align:center;">未找到匹配的规则变更记录。</div>';

      return (
        '<div class="fm-st-audit-card">' +
          '<div class="fm-st-pool-head">' +
            '<div class="fm-st-pool-left">' +
              '<h4 class="fm-st-card-title">规则变更记录（' + revs.length + " / " + revsAll.length + " 版）</h4>" +
              '<input type="search" class="fm-st-input" style="height:28px;width:186px;font-size:var(--fs-sm);" placeholder="搜版本号 / 关键词…" data-role="rev-search" value="' + escapeHtml(revQuery) + '" />' +
            "</div>" +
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
        if (strategyTab === "breakout") {
          return {
            diffs: brkSubView === "params" ? getBrkDiffs() : [],
            valid: true,
            invalidHint: "",
            reason: brkReason,
            requireReason: true,
            saveLabel: "保存参数并留痕"
          };
        }
        if (strategyTab === "dividend") {
          return {
            diffs: getDivDiffs(),
            valid: true,
            invalidHint: "",
            reason: divReason,
            requireReason: true,
            saveLabel: "保存参数并留痕"
          };
        }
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
          else if (section === "strategies" && strategyTab === "breakout") brkReason = reasonInp.value;
          else if (section === "strategies" && strategyTab === "dividend") divReason = reasonInp.value;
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
          else if (section === "strategies" && strategyTab === "breakout") { brkReason = ""; syncDraftsFromStores(true); }
          else if (section === "strategies" && strategyTab === "dividend") { divReason = ""; syncDraftsFromStores(true); }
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
          } else if (section === "strategies" && strategyTab === "breakout" && bStore && bStore.updateBreakoutParams) {
            const changes = getBrkDiffs();
            bStore.updateBreakoutParams(Object.assign({}, brkDraft));
            if (pStore && pStore.recordRuleRevision) {
              pStore.recordRuleRevision({
                domain: "策略 B · 策略参数",
                summary: "更新策略 B 参数（" + changes.slice(0, 2).join("；") + (changes.length > 2 ? " 等" : "") + "）",
                reason: brkReason,
                changes
              });
            }
            brkReason = "";
            syncDraftsFromStores(true);
            markBackContextDone("策略 B 参数已更新并同步至开仓审图与持仓管理");
            showToast("策略 B 参数已保存并记入版本日志");
            if (opts.onSaved) opts.onSaved({ section: "strategy", type: "breakout-params" });
          } else if (section === "strategies" && strategyTab === "dividend" && pStore && pStore.setDividendParams) {
            pStore.setDividendParams(Object.assign({}, divDraft), { reason: divReason });
            divReason = "";
            syncDraftsFromStores(true);
            markBackContextDone("策略 C 参数已更新并同步至永续红利页");
            showToast("策略 C 参数已保存并记入版本日志");
            if (opts.onSaved) opts.onSaved({ section: "strategy", type: "dividend-params" });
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
              preCloseRemindDays: alertDraft.preCloseRemindDays
            }, { domain: "周期待办", reason: routineReason || "更新周期待办与备资提前天数", recordRevision: false });
            if (pStore.setRoutineSchedules && routineDraft) {
              pStore.setRoutineSchedules(routineDraft, { domain: "周期待办", reason: routineReason || "更新工作台周期例行任务" });
            }
            routineReason = "";
            syncDraftsFromStores(true);
            markBackContextDone("周期待办已保存并同步工作台");
            showToast("周期待办已保存并同步工作台");
            if (opts.onSaved) opts.onSaved({ section: "routines" });
          } else if (section === "integrations" && pStore && pStore.setIntegrationPrefs) {
            if (alertDraft) {
              pStore.setSystemPrefs({ staleAlertHours: alertDraft.staleAlertHours }, { domain: "数据与 AI", reason: intReason || "更新行情过期告警阈值", recordRevision: false });
            }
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
      const divAdvSlot = container.querySelector('[data-role="div-adv-dirty-slot"]');
      if (divAdvSlot && section === "strategies" && strategyTab === "dividend") {
        const dDiffs = getDivAdvDiffs();
        divAdvSlot.innerHTML = dDiffs.length ? '<span class="fm-st-adv-dirty">已改 ' + dDiffs.length + " 项</span>" : "";
      }
    }

    function render(preserveScroll) {
      const prevScroll = preserveScroll && container.querySelector(".fm-st-main") ? container.querySelector(".fm-st-main").scrollTop : 0;
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";

      const revs = pStore ? pStore.getRuleRevisions() : [];
      const curVer = revs[0] ? revs[0].version : "v4.0";

      const CB = window.PPBModules && window.PPBModules.contextBar;
      const contextBarHtml = backContext && CB
        ? CB.renderBarHtml(backContext, {
            isAbs,
            defaultLabelExample: "← 返回来源页",
            defaultLabelAbstract: "← 返回来源页",
            defaultHint: "修改并保存后自动同步回来源页面",
            defaultDoneHint: "配置已更新并生效，可返回查看",
            tagText: "规则唯一真源",
            doneTagText: "✓ 已生效 · 可返航"
          })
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
      const mainCls = "fm-st-main" +
        (section === "funding" && !isEmpty ? " fm-st-main--flow" : "") +
        (section === "audit" && !isEmpty ? " fm-st-main--audit" : "") +
        ((section === "funding" || section === "integrations") && !dirtyBarHtml && !pendingValveConfirm ? " fm-st-main--tight" : "");

      const headNoteHtml = !isEmpty
        ? (section === "funding"
            ? '<span class="fm-st-head-note">修改仅对后续注入与分流生效，绝不回溯历史流水</span>'
            : section === "strategies"
              ? '<span class="fm-st-head-note">' + (strategySubView === "pool" && strategyTab === "rotation" ? "固化每只标的单一统计口径，防止波段顶底漂移" : "所有策略参数与标的口径均在此唯一维护") + "</span>"
              : section === "routines"
                ? '<span class="fm-st-head-note">统一驱动工作台「定期待办」与「未来计划」</span>'
                : section === "integrations"
                  ? '<span class="fm-st-head-note">纯 API 协议接入，不绑定特定服务商，密钥脱敏留痕</span>'
                  : '<span class="fm-st-head-note">不可变规则演变留痕 · 每次保存递增版本，密钥自动脱敏</span>')
        : "";

      container.innerHTML =
        '<div class="fm-st' + (fixedHeight ? " fm-st--fixed" : "") + '" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="fm-st-card">' +
            contextBarHtml +
            '<header class="fm-st-head">' +
              '<div class="fm-st-tabs" role="tablist" aria-label="系统设置分区">' +
                '<button type="button" class="fm-st-tab" role="tab" data-sec="funding" aria-selected="' + (section === "funding") + '">资金规则</button>' +
                '<button type="button" class="fm-st-tab" role="tab" data-sec="strategies" aria-selected="' + (section === "strategies") + '">策略参数</button>' +
                '<button type="button" class="fm-st-tab" role="tab" data-sec="routines" aria-selected="' + (section === "routines") + '">周期待办</button>' +
                '<button type="button" class="fm-st-tab" role="tab" data-sec="integrations" aria-selected="' + (section === "integrations") + '">数据与 AI</button>' +
                '<button type="button" class="fm-st-tab" role="tab" data-sec="audit" aria-selected="' + (section === "audit") + '">版本日志</button>' +
              "</div>" +
              headNoteHtml +
            "</header>" +
            '<div class="fm-st-shell">' +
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
          activePopover = null;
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

      container.querySelectorAll("[data-bview]").forEach((btn) => {
        btn.addEventListener("click", () => {
          brkSubView = btn.getAttribute("data-bview") || "params";
          brkTagErr = "";
          render(true);
        });
      });

      container.querySelectorAll("[data-btagtab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          brkTagTab = btn.getAttribute("data-btagtab") || "open";
          brkNewTagAttr = "subjective";
          brkTagErr = "";
          render(true);
        });
      });

      container.querySelectorAll("[data-bmf]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const parts = String(btn.getAttribute("data-bmf") || "").split(":");
          const stId = parts[0];
          const subId = parts[1];
          if (!stId || !subId || !brkDraft) return;
          if (!brkDraft.macroFires) brkDraft.macroFires = {};
          const cur = (brkDraft.macroFires[stId] || []).slice();
          const idx = cur.indexOf(subId);
          if (idx === -1) cur.push(subId);
          else cur.splice(idx, 1);
          brkDraft.macroFires[stId] = cur;
          render(true);
        });
      });

      container.querySelectorAll("[data-b]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const k = inp.getAttribute("data-b");
          const v = Number(inp.value);
          if (k && brkDraft && Number.isFinite(v)) {
            brkDraft[k] = v;
            syncDirtyBarInPlace();
          }
        });
      });

      container.querySelectorAll("[data-btoggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const k = btn.getAttribute("data-btoggle");
          if (k && brkDraft) {
            brkDraft[k] = !brkDraft[k];
            render(true);
          }
        });
      });

      const brkNewLbl = container.querySelector('[data-role="brk-new-label"]');
      if (brkNewLbl) brkNewLbl.addEventListener("input", () => { brkNewTagLabel = brkNewLbl.value; });
      const brkNewAttr = container.querySelector('[data-role="brk-new-attr"]');
      if (brkNewAttr) brkNewAttr.addEventListener("change", () => { brkNewTagAttr = brkNewAttr.value; });
      const brkNewDesc = container.querySelector('[data-role="brk-new-desc"]');
      if (brkNewDesc) brkNewDesc.addEventListener("input", () => { brkNewTagDesc = brkNewDesc.value; });

      const brkAddTagBtn = container.querySelector('[data-role="brk-add-tag"]');
      if (brkAddTagBtn) {
        brkAddTagBtn.addEventListener("click", () => {
          if (!bStore) return;
          const lbl = String(brkNewTagLabel || "").trim();
          const desc = String(brkNewTagDesc || "").trim();
          if (!lbl) {
            brkTagErr = "请填写情形名称";
            render(true);
            return;
          }
          let res;
          let grpName = "开仓把关";
          if (brkTagTab === "open") {
            res = bStore.addCustomTag(lbl, brkNewTagAttr || "subjective", desc);
          } else if (brkTagTab === "trim") {
            grpName = "提前减仓";
            res = bStore.addTrimReason(lbl, desc);
          } else {
            grpName = "暂不加仓";
            res = bStore.addAddSkipReason(lbl, brkNewTagAttr === "objective" ? "objective" : "subjective", desc);
          }
          if (!res || !res.ok) {
            brkTagErr = (res && res.reason) || "新增失败";
            render(true);
            return;
          }
          if (pStore && pStore.recordRuleRevision) {
            pStore.recordRuleRevision({
              domain: "策略 B · 主观情形",
              summary: "新增策略 B " + grpName + "情形「" + lbl + "」",
              reason: "在系统设置维护主观判断情形清单",
              changes: [grpName + " +「" + lbl + "」"]
            });
          }
          brkNewTagLabel = "";
          brkNewTagDesc = "";
          brkTagErr = "";
          showToast("已新增「" + lbl + "」并同步至策略 B 作业台");
          if (opts.onSaved) opts.onSaved({ section: "strategy", type: "breakout-tags" });
          render(true);
        });
      }

      container.querySelectorAll("[data-brk-del-tag]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!bStore) return;
          const id = btn.getAttribute("data-brk-del-tag");
          let res;
          if (brkTagTab === "open") res = bStore.removeVisualTag(id);
          else if (brkTagTab === "trim") res = bStore.removeTrimReason(id);
          else res = bStore.removeAddSkipReason(id);
          if (res && res.ok) {
            showToast("已移除该主观情形并同步至策略 B 作业台");
            if (opts.onSaved) opts.onSaved({ section: "strategy", type: "breakout-tags" });
            render(true);
          }
        });
      });

      container.querySelectorAll("[data-cview]").forEach((btn) => {
        btn.addEventListener("click", () => {
          divSubView = btn.getAttribute("data-cview");
          render(true);
        });
      });

      const toggleDivAdv = container.querySelector('[data-role="toggle-div-adv"]');
      if (toggleDivAdv) {
        toggleDivAdv.addEventListener("click", () => {
          divAdvOpen = !divAdvOpen;
          render(true);
        });
      }

      container.querySelectorAll("[data-c]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const k = inp.getAttribute("data-c");
          const v = Number(inp.value);
          if (k && divDraft && Number.isFinite(v)) {
            divDraft[k] = v;
            syncDirtyBarInPlace();
          }
        });
      });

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
      if (openAddBtn) openAddBtn.addEventListener("click", () => { addEtfOpen = !addEtfOpen; trackMgrOpen = false; replaceEtfId = null; addEtfError = ""; render(true); });

      /* 2b. 赛道分组内联管理（新增 / 改名 / 删除空赛道，实时同步趋势划分） */
      const toggleTrackMgrBtn = container.querySelector('[data-role="toggle-track-mgr"]');
      if (toggleTrackMgrBtn) {
        toggleTrackMgrBtn.addEventListener("click", () => {
          trackMgrOpen = !trackMgrOpen;
          if (trackMgrOpen) { addEtfOpen = false; replaceEtfId = null; }
          editingTrackId = null;
          trackMgrError = "";
          render(true);
        });
      }

      const submitAddTrack = () => {
        if (!tStore || !tStore.addTrack) return;
        const inp = container.querySelector('[data-role="new-track-name"]');
        const res = tStore.addTrack(inp ? inp.value : "");
        if (!res.ok) { trackMgrError = res.error; render(true); return; }
        if (pStore) {
          pStore.recordRuleRevision({
            domain: "策略 A · 赛道分组",
            summary: "新增赛道「" + res.item.nameEx + "」",
            reason: "策略 A 赛道池维护",
            changes: ["新增赛道：" + res.item.nameEx]
          });
        }
        trackMgrError = "";
        markBackContextDone("已新增赛道并同步至趋势划分");
        showToast("已新增赛道「" + res.item.nameEx + "」并同步趋势划分");
        if (opts.onSaved) opts.onSaved({ section: "strategy", type: "track-add", item: res.item });
        render(true);
      };

      const addTrackBtn = container.querySelector('[data-role="submit-add-track"]');
      if (addTrackBtn) addTrackBtn.addEventListener("click", submitAddTrack);
      const newTrackInp = container.querySelector('[data-role="new-track-name"]');
      if (newTrackInp) {
        newTrackInp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") { e.preventDefault(); submitAddTrack(); }
        });
      }

      container.querySelectorAll("[data-edit-track]").forEach((btn) => {
        btn.addEventListener("click", () => {
          editingTrackId = btn.getAttribute("data-edit-track");
          trackMgrError = "";
          render(true);
          const ref = container.querySelector('[data-role="edit-track-inp"]');
          if (ref) { ref.focus(); ref.select(); }
        });
      });

      const cancelTrackBtn = container.querySelector("[data-cancel-track]");
      if (cancelTrackBtn) cancelTrackBtn.addEventListener("click", () => { editingTrackId = null; trackMgrError = ""; render(true); });

      const saveTrackRename = (id) => {
        if (!tStore || !tStore.renameTrack) return;
        const inp = container.querySelector('[data-role="edit-track-inp"]');
        const res = tStore.renameTrack(id, inp ? inp.value : "");
        if (!res.ok) { trackMgrError = res.error; render(true); return; }
        editingTrackId = null;
        trackMgrError = "";
        if (!res.unchanged) {
          if (pStore) {
            pStore.recordRuleRevision({
              domain: "策略 A · 赛道分组",
              summary: "赛道改名「" + res.oldName + "」→「" + res.item.nameEx + "」",
              reason: "策略 A 赛道名称维护",
              changes: [res.oldName + " → " + res.item.nameEx]
            });
          }
          markBackContextDone("赛道名称已更新并同步至趋势划分");
          showToast("已将「" + res.oldName + "」改名为「" + res.item.nameEx + "」");
          if (opts.onSaved) opts.onSaved({ section: "strategy", type: "track-rename", item: res.item });
        }
        render(true);
      };

      const saveTrackBtn = container.querySelector("[data-save-track]");
      if (saveTrackBtn) saveTrackBtn.addEventListener("click", () => saveTrackRename(saveTrackBtn.getAttribute("data-save-track")));
      const editTrackInp = container.querySelector('[data-role="edit-track-inp"]');
      if (editTrackInp) {
        editTrackInp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") { e.preventDefault(); saveTrackRename(editTrackInp.getAttribute("data-id")); }
          if (e.key === "Escape") { editingTrackId = null; trackMgrError = ""; render(true); }
        });
      }

      container.querySelectorAll("[data-del-track]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!tStore || !tStore.deleteTrack) return;
          const id = btn.getAttribute("data-del-track");
          const res = tStore.deleteTrack(id);
          if (!res.ok) { trackMgrError = res.error; render(true); return; }
          if (poolTrackFilter === id) poolTrackFilter = "all";
          if (pStore) {
            pStore.recordRuleRevision({
              domain: "策略 A · 赛道分组",
              summary: "删除空赛道「" + res.removed.nameEx + "」",
              reason: "清理空赛道分组",
              changes: ["删除空赛道：" + res.removed.nameEx]
            });
          }
          trackMgrError = "";
          showToast("已删除空赛道「" + res.removed.nameEx + "」");
          if (opts.onSaved) opts.onSaved({ section: "strategy", type: "track-delete", id });
          render(true);
        });
      });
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

      /* 3. 周期待办：自绘任务类型浮层 + 滴答清单式灵活重复选择器 */
      const newTitleInp = container.querySelector('[data-role="rt-new-title"]');
      if (newTitleInp) newTitleInp.addEventListener("input", () => { newRtTitle = newTitleInp.value; });
      const newTargetSel = container.querySelector('[data-role="rt-new-target"]');
      if (newTargetSel) newTargetSel.addEventListener("change", () => { newRtTarget = newTargetSel.value; });

      container.querySelectorAll("[data-open-type]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const raw = btn.getAttribute("data-open-type");
          const target = raw === "new" ? "new" : Number(raw);
          if (activePopover && activePopover.kind === "type" && activePopover.target === target) {
            activePopover = null;
          } else {
            const r = btn.getBoundingClientRect();
            activePopover = { kind: "type", target, rect: { left: r.left, top: r.top, bottom: r.bottom, width: r.width } };
          }
          render(true);
        });
      });

      container.querySelectorAll("[data-open-cad]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const raw = btn.getAttribute("data-open-cad");
          const target = raw === "new" ? "new" : Number(raw);
          if (activePopover && activePopover.kind === "cadence" && activePopover.target === target) {
            activePopover = null;
          } else {
            const r = btn.getBoundingClientRect();
            const srcRule = target === "new"
              ? parseCadenceRule({ rule: newRtRule })
              : parseCadenceRule(routineDraft && routineDraft[target]);
            activePopover = { kind: "cadence", target, rect: { left: r.left, top: r.top, bottom: r.bottom, width: r.width }, draftRule: srcRule };
          }
          render(true);
        });
      });

      const popEl = container.querySelector('[data-role="rt-popover"]');
      if (popEl) {
        popEl.addEventListener("click", (e) => e.stopPropagation());
        const closeBtn = popEl.querySelector("[data-pop-close]");
        if (closeBtn) closeBtn.addEventListener("click", () => { activePopover = null; render(true); });

        /* 任务类型选择与自定义 */
        const applyTypeVal = (val) => {
          const clean = String(val || "").trim();
          if (!clean || !activePopover) return;
          if (activePopover.target === "new") newRtType = clean;
          else if (routineDraft && routineDraft[activePopover.target]) routineDraft[activePopover.target].archetype = clean;
          activePopover = null;
          render(true);
        };
        popEl.querySelectorAll("[data-pop-pick-type]").forEach((chip) => {
          chip.addEventListener("click", () => applyTypeVal(chip.getAttribute("data-pop-pick-type")));
        });
        const customTypeInp = popEl.querySelector('[data-role="pop-custom-type"]');
        const applyTypeBtn = popEl.querySelector('[data-role="pop-apply-type"]');
        if (applyTypeBtn) applyTypeBtn.addEventListener("click", () => applyTypeVal(customTypeInp ? customTypeInp.value : ""));
        if (customTypeInp) {
          customTypeInp.addEventListener("keydown", (e) => {
            if (e.key === "Enter") { e.preventDefault(); applyTypeVal(customTypeInp.value); }
          });
        }

        /* 滴答式重复周期交互 */
        const syncCadPreview = () => {
          const pv = popEl.querySelector('[data-role="cad-preview"]');
          if (pv && activePopover && activePopover.draftRule) pv.textContent = formatCadenceRule(activePopover.draftRule);
        };
        popEl.querySelectorAll("[data-cad-unit]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (!activePopover || !activePopover.draftRule) return;
            activePopover.draftRule.unit = btn.getAttribute("data-cad-unit");
            render(true);
          });
        });
        const ivInp = popEl.querySelector("[data-cad-interval]");
        if (ivInp) {
          ivInp.addEventListener("input", () => {
            if (!activePopover || !activePopover.draftRule) return;
            activePopover.draftRule.interval = Math.max(1, Math.min(12, Math.round(Number(ivInp.value) || 1)));
            syncCadPreview();
          });
        }
        popEl.querySelectorAll("[data-cad-wk]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (!activePopover || !activePopover.draftRule) return;
            const d = Number(btn.getAttribute("data-cad-wk"));
            const arr = activePopover.draftRule.weekdays ? activePopover.draftRule.weekdays.slice() : [];
            const i = arr.indexOf(d);
            if (i >= 0) { if (arr.length > 1) arr.splice(i, 1); } else arr.push(d);
            activePopover.draftRule.weekdays = arr.sort((a, b) => a - b);
            render(true);
          });
        });
        popEl.querySelectorAll("[data-cad-wk-preset]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (!activePopover || !activePopover.draftRule) return;
            const p = btn.getAttribute("data-cad-wk-preset");
            activePopover.draftRule.weekdays = p === "workday" ? [1, 2, 3, 4, 5] : p === "mon" ? [1] : p === "sun" ? [7] : [5];
            render(true);
          });
        });
        popEl.querySelectorAll("[data-cad-mmode]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (!activePopover || !activePopover.draftRule) return;
            activePopover.draftRule.monthMode = btn.getAttribute("data-cad-mmode");
            render(true);
          });
        });
        const mdayInp = popEl.querySelector("[data-cad-mday]");
        if (mdayInp) {
          mdayInp.addEventListener("input", () => {
            if (!activePopover || !activePopover.draftRule) return;
            activePopover.draftRule.monthDay = Math.max(1, Math.min(31, Math.round(Number(mdayInp.value) || 1)));
            syncCadPreview();
          });
        }
        popEl.querySelectorAll("[data-cad-qmode]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (!activePopover || !activePopover.draftRule) return;
            activePopover.draftRule.quarterMode = btn.getAttribute("data-cad-qmode");
            render(true);
          });
        });
        popEl.querySelectorAll("[data-cad-ymode]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (!activePopover || !activePopover.draftRule) return;
            activePopover.draftRule.yearMode = btn.getAttribute("data-cad-ymode");
            render(true);
          });
        });
        const ymInp = popEl.querySelector("[data-cad-ymonth]");
        if (ymInp) {
          ymInp.addEventListener("input", () => {
            if (!activePopover || !activePopover.draftRule) return;
            activePopover.draftRule.yearMonth = Math.max(1, Math.min(12, Math.round(Number(ymInp.value) || 12)));
            syncCadPreview();
          });
        }
        const ydInp = popEl.querySelector("[data-cad-yday]");
        if (ydInp) {
          ydInp.addEventListener("input", () => {
            if (!activePopover || !activePopover.draftRule) return;
            activePopover.draftRule.yearDay = Math.max(1, Math.min(31, Math.round(Number(ydInp.value) || 25)));
            syncCadPreview();
          });
        }
        const applyCadBtn = popEl.querySelector('[data-role="pop-apply-cad"]');
        if (applyCadBtn) {
          applyCadBtn.addEventListener("click", () => {
            if (!activePopover || !activePopover.draftRule) return;
            const ruleCopy = parseCadenceRule({ rule: activePopover.draftRule });
            const lbl = formatCadenceRule(ruleCopy);
            if (activePopover.target === "new") {
              newRtRule = ruleCopy;
            } else if (routineDraft && routineDraft[activePopover.target]) {
              routineDraft[activePopover.target].rule = ruleCopy;
              routineDraft[activePopover.target].cadence = lbl;
              routineDraft[activePopover.target].freq = ruleCopy.unit;
            }
            activePopover = null;
            render(true);
          });
        }
      }

      container.querySelectorAll("[data-rt-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.getAttribute("data-rt-toggle"));
          if (routineDraft && routineDraft[idx]) {
            routineDraft[idx].enabled = !routineDraft[idx].enabled;
            activePopover = null;
            render(true);
          }
        });
      });
      container.querySelectorAll("[data-rt-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.getAttribute("data-rt-del"));
          if (routineDraft) {
            routineDraft.splice(idx, 1);
            activePopover = null;
            render(true);
          }
        });
      });

      const openAddRt = container.querySelector('[data-role="open-add-rt"]');
      if (openAddRt) openAddRt.addEventListener("click", () => { addRoutineOpen = !addRoutineOpen; activePopover = null; addRoutineError = ""; render(true); });
      const cancelAddRt = container.querySelector('[data-role="cancel-add-rt"]');
      if (cancelAddRt) cancelAddRt.addEventListener("click", () => { addRoutineOpen = false; activePopover = null; addRoutineError = ""; render(true); });
      const submitAddRt = container.querySelector('[data-role="submit-add-rt"]');
      if (submitAddRt) {
        submitAddRt.addEventListener("click", () => {
          const title = String(newRtTitle || "").trim();
          if (!title) { addRoutineError = "请输入待办名称"; render(true); return; }
          if (!routineDraft) routineDraft = [];
          const ruleCopy = parseCadenceRule({ rule: newRtRule });
          routineDraft.push({
            id: "custom-" + Date.now(),
            title,
            cadence: formatCadenceRule(ruleCopy),
            freq: ruleCopy.unit,
            rule: ruleCopy,
            archetype: String(newRtType || "趋势巡检").trim() || "趋势巡检",
            target: newRtTarget || "工作台",
            enabled: true
          });
          newRtTitle = "";
          newRtType = "趋势巡检";
          newRtRule = parseCadenceRule({ cadence: "每月第 1 交易日" });
          newRtTarget = "工作台";
          addRoutineOpen = false;
          activePopover = null;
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

      /* 4b. 本地数据备份（导出脱敏 JSON 快照 / 导入校验恢复） */
      const exportBtn = container.querySelector('[data-role="export-backup"]');
      if (exportBtn) {
        exportBtn.addEventListener("click", () => {
          let reviews = [];
          try { reviews = JSON.parse(window.localStorage.getItem("ppb_daily_reviews_v1") || "[]"); } catch (e) {}
          const payload = {
            exportedAt: new Date().toISOString(),
            fundingPolicy: pStore ? pStore.getFundingPolicy() : null,
            systemPrefs: pStore ? pStore.getSystemPrefs() : null,
            routineSchedules: pStore && pStore.getRoutineSchedules ? pStore.getRoutineSchedules() : [],
            ruleRevisions: pStore ? pStore.getRuleRevisions() : [],
            tracks: tStore && tStore.getTracks ? tStore.getTracks() : [],
            dailyReviews: reviews
          };
          const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "investment-system-backup-" + new Date().toISOString().slice(0, 10) + ".json";
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 500);
          showToast("已导出本地配置与复盘备份（JSON，已剔除明文密钥）");
          render(true);
        });
      }
      const importBtn = container.querySelector('[data-role="import-backup"]');
      const backupFile = container.querySelector('[data-role="backup-file"]');
      if (importBtn && backupFile) {
        importBtn.addEventListener("click", () => backupFile.click());
        backupFile.addEventListener("change", () => {
          const f = backupFile.files && backupFile.files[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            try {
              const obj = JSON.parse(String(reader.result || "{}"));
              if (!obj || typeof obj !== "object" || (!obj.fundingPolicy && !obj.systemPrefs && !obj.routineSchedules)) {
                showToast("备份文件格式无效，未执行导入");
              } else {
                if (obj.fundingPolicy && pStore) pStore.setFundingPolicy(obj.fundingPolicy, { reason: "从本地备份 JSON 导入恢复" });
                if (obj.systemPrefs && pStore) pStore.setSystemPrefs(obj.systemPrefs, { domain: "系统备份", reason: "从本地备份导入系统参数", recordRevision: false });
                if (Array.isArray(obj.routineSchedules) && pStore && pStore.setRoutineSchedules) {
                  pStore.setRoutineSchedules(obj.routineSchedules, { domain: "周期待办", reason: "从本地备份导入周期待办" });
                }
                syncDraftsFromStores(true);
                showToast("已从「" + f.name + "」恢复配置并同步全站");
                if (opts.onSaved) opts.onSaved({ section: "integrations", type: "import-backup" });
              }
            } catch (err) {
              showToast("JSON 解析失败，请确认备份文件完整");
            }
            render(true);
          };
          reader.readAsText(f, "utf-8");
        });
      }

      /* 5. 版本日志分类筛选与关键词搜索 */
      const revSearchInp = container.querySelector('[data-role="rev-search"]');
      if (revSearchInp) {
        revSearchInp.addEventListener("input", () => {
          revQuery = revSearchInp.value;
          const pos = revSearchInp.selectionStart;
          render(true);
          const ref = container.querySelector('[data-role="rev-search"]');
          if (ref) { ref.focus(); if (pos !== null) ref.setSelectionRange(pos, pos); }
        });
      }
      container.querySelectorAll("[data-rdom]").forEach((btn) => {
        btn.addEventListener("click", () => {
          revDomainFilter = btn.getAttribute("data-rdom") || "all";
          render(true);
        });
      });

      bindDirtyBarEvents();
    }

    function onDocClickClosePop() {
      if (activePopover) { activePopover = null; render(true); }
    }
    function onDocKeyClosePop(e) {
      if (e.key === "Escape" && activePopover) { activePopover = null; render(true); }
    }
    document.addEventListener("click", onDocClickClosePop);
    document.addEventListener("keydown", onDocKeyClosePop);

    render(false);

    return {
      setSection(nextSec) {
        section = normalizeSection(nextSec);
        if (nextSec === "strategy-a") { strategyTab = "rotation"; strategySubView = "params"; }
        pendingValveConfirm = null;
        activePopover = null;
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
        document.removeEventListener("click", onDocClickClosePop);
        document.removeEventListener("keydown", onDocKeyClosePop);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.settingsHub = { mount };
})();

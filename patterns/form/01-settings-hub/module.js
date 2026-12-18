/* 06 录入与配置（System Settings Hub）· 单一事实源组件
 * 暴露：window.PPBModules.settingsHub.mount(container, options)
 * 4 大配置分区：
 * - funding    : 三账本资金规则（60/25/15 切分、B 上限、高水位分流、双单向阀二次确认）
 * - strategy-a : 策略 A 标的池（固定口径/启停/新增/替换）+ 通用执行与演示参数 + 策略 B/C 占位
 * - opening    : 账本期初校准（冷启动现金 / HWM / 存量持仓批次导入）
 * - audit      : 提醒节奏偏好 + 不可变规则版本审计日志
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
    const TE = window.PPBModules.detailTrendEngine;
    const pStore = opts.portfolioStore || (PS ? PS.createStore() : null);
    const tStore = opts.trendStore || (TE ? TE.createStore() : null);

    function normalizeSection(s) {
      if (s === "strategy-a" || s === "strategy" || s === "strategies") return "strategies";
      if (["funding", "opening", "audit"].includes(s)) return s;
      return "funding";
    }
    let section = normalizeSection(opts.section);
    let strategyTab = "rotation"; // rotation | breakout | dividend
    let backContext = opts.backContext || null;
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal";
    let fixedHeight = Boolean(opts.fixedHeight);

    /* 各分区草稿态（脏状态追踪） */
    let fundingDraft = null;
    let fundingReason = "";
    let pendingValveConfirm = null; // "lockCNoOutflow" | "lockNoBailoutB" | null

    let stratDraft = null;
    let stratReason = "";
    let advOpen = false;
    let poolQuery = "";
    let poolTrackFilter = "all";
    let addEtfOpen = false;
    let addEtfError = "";
    let replaceEtfId = null;
    let replaceEtfError = "";

    let openingDraft = null;
    let stagedLots = [];
    let lotFormOpen = false;
    let csvBoxOpen = false;
    let openingError = "";
    let openingReason = "";

    let alertDraft = null;
    let alertReason = "";

    let toastText = "";
    let toastTimer = null;

    const fmtMoney = (v) => (PS ? PS.fmtMoney(v) : String(v));

    function showToast(msg) {
      toastText = msg;
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastText = "";
        render(true);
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
      if (pStore && (force || !openingDraft)) {
        const cal = pStore.getOpeningCalibration();
        openingDraft = {
          cashA: Math.round(cal.cashByStrategy.rotation || 0),
          cashB: Math.round(cal.cashByStrategy.breakout || 0),
          cashC: Math.round(cal.cashByStrategy.dividend || 0),
          hwmA: Math.round(cal.hwmByStrategy.rotation || 0),
          hwmB: Math.round(cal.hwmByStrategy.breakout || 0),
          hwmC: Math.round(cal.hwmByStrategy.dividend || 0)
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

    function getAlertDiffs() {
      if (!pStore || !alertDraft) return [];
      const sp = pStore.getSystemPrefs();
      const diffs = [];
      if (sp.preCloseRemindDays !== alertDraft.preCloseRemindDays) diffs.push("备资提前 " + alertDraft.preCloseRemindDays + " 个交易日");
      if (Boolean(sp.quarterWindowRemind) !== alertDraft.quarterWindowRemind) diffs.push("季末窗提醒 " + (alertDraft.quarterWindowRemind ? "开" : "关"));
      if (Boolean(sp.yearWindowRemind) !== alertDraft.yearWindowRemind) diffs.push("年末窗提醒 " + (alertDraft.yearWindowRemind ? "开" : "关"));
      if (sp.staleAlertHours !== alertDraft.staleAlertHours) diffs.push("过期告警 " + alertDraft.staleAlertHours + "h");
      return diffs;
    }

    function getOpeningDiffs() {
      if (!pStore || !openingDraft) return [];
      const cal = pStore.getOpeningCalibration();
      const diffs = [];
      if (Math.round(cal.cashByStrategy.rotation || 0) !== openingDraft.cashA) diffs.push("账本 A 活期校准");
      if (Math.round(cal.cashByStrategy.breakout || 0) !== openingDraft.cashB) diffs.push("账本 B 活期校准");
      if (Math.round(cal.cashByStrategy.dividend || 0) !== openingDraft.cashC) diffs.push("账本 C 活期校准");
      if (Math.round(cal.hwmByStrategy.rotation || 0) !== openingDraft.hwmA) diffs.push("账本 A 高水位校准");
      if (Math.round(cal.hwmByStrategy.breakout || 0) !== openingDraft.hwmB) diffs.push("账本 B 高水位校准");
      if (Math.round(cal.hwmByStrategy.dividend || 0) !== openingDraft.hwmC) diffs.push("账本 C 高水位校准");
      if (stagedLots.length > 0) diffs.push("导入期初批次 " + stagedLots.length + " 条");
      return diffs;
    }

    function markBackContextDone(msg) {
      if (backContext) {
        backContext = Object.assign({}, backContext, { done: true, doneText: msg || "配置已保存生效" });
      }
    }

    function renderFundingSection(isAbs) {
      const sumExt = (fundingDraft.extA || 0) + (fundingDraft.extB || 0) + (fundingDraft.extC || 0);
      const sumOk = sumExt === 100;
      const bKeep = Math.max(0, 100 - (fundingDraft.bQToC || 0) - (fundingDraft.bQToA || 0));
      const bQOver = (fundingDraft.bQToC || 0) + (fundingDraft.bQToA || 0) > 100;
      const aKeep = Math.max(0, 100 - (fundingDraft.aYToC || 0));

      const valveConfirmHtml = pendingValveConfirm
        ? '<div class="fm-st-valve-warn" role="alert">' +
            "<p>⚠ 高危操作确认：您正准备解除「" +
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
          "<div><h3>" + (isAbs ? "01 跨账本资金分配规则" : "资金规则") + "</h3></div>" +
        "</div>" +

        '<div class="fm-st-group">' +
          '<div class="fm-st-group-desc">' +
            "<h4>外部注入切分</h4>" +
            "<p>合计须为 100%</p>" +
          "</div>" +
          '<div class="fm-st-group-body">' +
            '<div class="fm-st-kv-grid">' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">账本 A · 周期轮动</span><div class="fm-st-input-box"><input type="number" min="0" max="100" step="1" data-f="extA" value="' + fundingDraft.extA + '" /><span class="fm-st-affix">%</span></div></label>' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">账本 B · 趋势突破</span><div class="fm-st-input-box"><input type="number" min="0" max="100" step="1" data-f="extB" value="' + fundingDraft.extB + '" /><span class="fm-st-affix">%</span></div></label>' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">账本 C · 稳健收息</span><div class="fm-st-input-box"><input type="number" min="0" max="100" step="1" data-f="extC" value="' + fundingDraft.extC + '" /><span class="fm-st-affix">%</span></div></label>' +
              '<div class="fm-st-kv-cell" style="background:var(--surface);">' +
                '<span class="fm-st-sum-pill ' + (sumOk ? "fm-st-sum-pill--ok" : "fm-st-sum-pill--err") + '">' + (sumOk ? "✓ 合计 100%" : ("⚠ 合计 " + sumExt + "%")) + "</span>" +
                '<span class="fm-st-inline-note">¥2万→A' + fmtMoney(20000 * fundingDraft.extA / 100) + "/B" + fmtMoney(20000 * fundingDraft.extB / 100) + "/C" + fmtMoney(20000 * fundingDraft.extC / 100) + "</span>" +
              "</div>" +
            "</div>" +
            '<div class="fm-st-split-bar" aria-hidden="true">' +
              '<div class="fm-st-split-seg--a" style="width:' + Math.max(0, fundingDraft.extA) + '%"></div>' +
              '<div class="fm-st-split-seg--b" style="width:' + Math.max(0, fundingDraft.extB) + '%"></div>' +
              '<div class="fm-st-split-seg--c" style="width:' + Math.max(0, fundingDraft.extC) + '%"></div>' +
            "</div>" +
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
            '<span class="fm-st-inline-note">' +
              (bQOver
                ? '<strong style="color:#b91c1c;">⚠ B 季末分流合计超过 100%</strong>'
                : ("留存：B 留 <strong>" + bKeep + "%</strong> · A 留 <strong>" + aKeep + "%</strong>")) +
            "</span>" +
          "</div>" +
        "</div>" +

        '<div class="fm-st-group">' +
          '<div class="fm-st-group-desc">' +
            "<h4>双单向阀铁律</h4>" +
            "<p>解除需二次确认</p>" +
          "</div>" +
          '<div class="fm-st-group-body">' +
            '<div class="fm-st-toggle-item' + (fundingDraft.lockCNoOutflow ? "" : " fm-st-toggle-item--unlocked") + '">' +
              '<div class="fm-st-toggle-info"><strong>单向阀一：账本 C 只进不出</strong><span>禁止从 C 转回 A / B</span></div>' +
              '<button type="button" class="fm-st-switch" data-valve="lockCNoOutflow" aria-pressed="' + fundingDraft.lockCNoOutflow + '">' + (fundingDraft.lockCNoOutflow ? "🔒 已锁定" : "⚠ 已解除") + "</button>" +
            "</div>" +
            '<div class="fm-st-toggle-item' + (fundingDraft.lockNoBailoutB ? "" : " fm-st-toggle-item--unlocked") + '">' +
              '<div class="fm-st-toggle-info"><strong>单向阀二：禁止向 B 补亏</strong><span>禁止从 A / C 划转至 B</span></div>' +
              '<button type="button" class="fm-st-switch" data-valve="lockNoBailoutB" aria-pressed="' + fundingDraft.lockNoBailoutB + '">' + (fundingDraft.lockNoBailoutB ? "🔒 已锁定" : "⚠ 已解除") + "</button>" +
            "</div>" +
            valveConfirmHtml +
          "</div>" +
        "</div>"
      );
    }

    function renderStrategyASection(isAbs) {
      const catalog = tStore ? tStore.getCatalog() : [];
      const tracks = tStore ? tStore.TRACKS : [];
      const q = poolQuery.trim().toLowerCase();
      const filtered = catalog.filter((e) => {
        if (poolTrackFilter !== "all" && e.trackId !== poolTrackFilter) return false;
        if (!q) return true;
        return (e.nameEx + " " + e.code + " " + e.indexName).toLowerCase().includes(q);
      });
      const activeCnt = catalog.filter((e) => e.enabled !== false).length;

      const trackOptions = tracks.map((t) => '<option value="' + t.id + '">' + escapeHtml(t.nameEx) + "</option>").join("");

      const addPanelHtml = addEtfOpen
        ? '<div class="fm-st-inline-panel" data-role="add-etf-panel">' +
            '<div class="fm-st-panel-head"><span class="fm-st-panel-badge">+ 新增标的至策略 A 标的池</span><span class="fm-st-inline-note">新增后将固化其单一基准口径并立即同步「04 趋势划分」</span></div>' +
            '<div class="fm-st-row">' +
              '<label class="fm-st-field"><span>ETF 代码</span><input type="text" class="fm-st-input" style="width:105px;" placeholder="如 512800.SH" data-role="add-code" /></label>' +
              '<label class="fm-st-field"><span>标的简称</span><input type="text" class="fm-st-input" style="width:105px;" placeholder="如 银行龙头" data-role="add-name" /></label>' +
              '<label class="fm-st-field"><span>所属赛道</span><select class="fm-st-select" data-role="add-track">' + trackOptions + "</select></label>" +
              '<label class="fm-st-field"><span>跟踪指数名</span><input type="text" class="fm-st-input" style="width:155px;" placeholder="如 中证银行指数" data-role="add-index" /></label>' +
              '<label class="fm-st-field"><span>固定口径</span><select class="fm-st-select" data-role="add-src"><option value="index">跟踪指数</option><option value="nav">ETF复权</option></select></label>' +
            "</div>" +
            '<div class="fm-st-row" style="justify-content:space-between;">' +
              '<span class="fm-st-error">' + escapeHtml(addEtfError) + "</span>" +
              '<div class="fm-st-row" style="gap:6px;">' +
                '<button type="button" class="fm-st-btn" data-role="cancel-add-etf">取消</button>' +
                '<button type="button" class="fm-st-btn fm-st-btn--primary" data-role="submit-add-etf">确认新增并记入版本</button>' +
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
              '<td colspan="6" style="padding:8px;background:#f8fafc;">' +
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
            '<td><strong>' + escapeHtml(e.nameEx) + '</strong> <span class="fm-st-mono">' + escapeHtml(e.code) + "</span></td>" +
            '<td style="color:var(--text-secondary);">' + escapeHtml(e.indexName) + "</td>" +
            "<td>" +
              '<div class="fm-st-seg" role="group" aria-label="固定口径">' +
                '<button type="button" class="fm-st-seg-btn" data-etf-src="' + escapeHtml(e.id) + '" data-val="index" aria-pressed="' + (e.source === "index") + '">跟踪指数</button>' +
                '<button type="button" class="fm-st-seg-btn" data-etf-src="' + escapeHtml(e.id) + '" data-val="nav" aria-pressed="' + (e.source === "nav") + '">ETF复权</button>' +
              "</div>" +
            "</td>" +
            "<td>" +
              '<button type="button" class="fm-st-btn" style="height:24px;padding:0 8px;font-size:12px;" data-etf-toggle="' + escapeHtml(e.id) + '">' + (isPaused ? "已停用" : "启用中") + "</button>" +
            "</td>" +
            "<td>" +
              '<button type="button" class="fm-st-btn fm-st-btn--ghost" style="height:24px;padding:0 7px;font-size:12px;" data-etf-replace="' + escapeHtml(e.id) + '">替换</button>' +
            "</td>" +
          "</tr>"
        );
      }).join("");

      const advDiffs = getAdvStratDiffs();
      const advCardHtml =
        '<div class="fm-st-adv-card">' +
          '<button type="button" class="fm-st-adv-head" data-role="toggle-adv" aria-expanded="' + advOpen + '">' +
            '<span class="fm-st-adv-title">' +
              "<span>" + (advOpen ? "▾" : "▸") + " 高级统计参数（7 项）</span>" +
              (advDiffs.length ? '<span class="fm-st-adv-dirty">已改 ' + advDiffs.length + " 项</span>" : "") +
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

      const subTabsHtml =
        '<div class="fm-st-subtabs" role="tablist">' +
          '<button type="button" class="fm-st-subtab" data-stab="rotation" aria-selected="' + (strategyTab === "rotation") + '">' + (isAbs ? "业务线 A" : "策略 A · 周期轮动") + "</button>" +
          '<button type="button" class="fm-st-subtab" data-stab="breakout" aria-selected="' + (strategyTab === "breakout") + '">' + (isAbs ? "业务线 B" : "策略 B · 趋势突破") + "</button>" +
          '<button type="button" class="fm-st-subtab" data-stab="dividend" aria-selected="' + (strategyTab === "dividend") + '">' + (isAbs ? "业务线 C" : "策略 C · 稳健收息") + "</button>" +
        "</div>";

      if (strategyTab !== "rotation") {
        const sTitle = strategyTab === "breakout" ? "策略 B · 趋势突破" : "策略 C · 稳健收息";
        return (
          '<div class="fm-st-sec-head">' +
            "<div><h3>" + (isAbs ? "02 业务线参数" : "策略参数") + "</h3></div>" +
          "</div>" +
          subTabsHtml +
          '<div class="fm-st-empty">' +
            "<strong>" + sTitle + " 参数待设计</strong>" +
            "<span>策略规则定稿后在此独立维护；资金池与分流比例已在「资金规则」就绪。</span>" +
          "</div>"
        );
      }

      return (
        '<div class="fm-st-sec-head">' +
          "<div><h3>" + (isAbs ? "02 业务线参数" : "策略参数") + "</h3></div>" +
        "</div>" +
        subTabsHtml +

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

        advCardHtml +

        '<div class="fm-st-group fm-st-group--full">' +
          '<div class="fm-st-pool-head">' +
            '<div class="fm-st-pool-left">' +
              '<h4 style="margin:0;font-size:13.5px;">标的池与固定口径（' + activeCnt + " / " + catalog.length + " 只）</h4>" +
              '<select class="fm-st-select" style="height:28px;font-size:12.5px;" data-role="pool-track">' +
                '<option value="all"' + (poolTrackFilter === "all" ? " selected" : "") + '>全部赛道</option>' +
                tracks.map((t) => '<option value="' + t.id + '"' + (poolTrackFilter === t.id ? " selected" : "") + ">" + escapeHtml(t.nameEx) + "</option>").join("") +
              "</select>" +
              '<input type="search" class="fm-st-input" style="height:28px;width:168px;font-size:12.5px;" placeholder="搜名称 / 代码…" data-role="pool-search" value="' + escapeHtml(poolQuery) + '" />' +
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

    function renderOpeningSection(isAbs) {
      const cal = pStore ? pStore.getOpeningCalibration() : { calibratedAt: "—", note: "", cashByStrategy: {}, hwmByStrategy: {}, lotCount: 0 };

      const lotFormHtml = lotFormOpen
        ? '<div class="fm-st-inline-panel" data-role="opening-lot-form">' +
            '<div class="fm-st-panel-head"><span class="fm-st-panel-badge">+ 添加期初存量持仓批次</span><span class="fm-st-inline-note">加入待导入清单，确认写入后同步当前持仓</span></div>' +
            '<div class="fm-st-row">' +
              '<label class="fm-st-field"><span>策略</span><select class="fm-st-select" data-role="ol-strat"><option value="rotation">策略 A</option><option value="breakout">策略 B</option><option value="dividend">策略 C</option></select></label>' +
              '<label class="fm-st-field"><span>代码</span><input type="text" class="fm-st-input" style="width:92px;" placeholder="516310.SH" data-role="ol-code" value="518850.SH" /></label>' +
              '<label class="fm-st-field"><span>简称</span><input type="text" class="fm-st-input" style="width:88px;" placeholder="黄金" data-role="ol-name" value="黄金" /></label>' +
              '<label class="fm-st-field"><span>买入日</span><input type="text" class="fm-st-input" style="width:92px;" data-role="ol-date" value="2026-08-15" /></label>' +
              '<label class="fm-st-field"><span>股数</span><input type="number" step="100" min="100" class="fm-st-input fm-st-input--num" data-role="ol-shares" value="2000" /></label>' +
              '<label class="fm-st-field"><span>成本价</span><input type="number" step="0.001" min="0.01" class="fm-st-input fm-st-input--num" data-role="ol-cost" value="5.420" /></label>' +
              '<label class="fm-st-field"><span>现价</span><input type="number" step="0.001" min="0.01" class="fm-st-input fm-st-input--num" data-role="ol-cur" value="5.680" /></label>' +
            "</div>" +
            '<div class="fm-st-row" style="justify-content:flex-end;gap:6px;">' +
              '<button type="button" class="fm-st-btn" data-role="cancel-ol-form">取消</button>' +
              '<button type="button" class="fm-st-btn fm-st-btn--primary" data-role="stage-ol-lot">加入待导入列表</button>' +
            "</div>" +
          "</div>"
        : "";

      const csvHtml = csvBoxOpen
        ? '<div class="fm-st-inline-panel" data-role="opening-csv-panel">' +
            '<div class="fm-st-panel-head"><span class="fm-st-panel-badge">从 Excel 粘贴 CSV 批量导入期初批次</span><span class="fm-st-inline-note">格式：代码,简称,买入日,股数,成本价,现价（每行一条）</span></div>' +
            '<textarea class="fm-st-textarea" data-role="ol-csv-text" placeholder="518850.SH,黄金,2026-08-15,2000,5.420,5.680&#10;513500.SH,标普500,2026-07-10,1500,1.620,1.745">518850.SH,黄金,2026-08-15,2000,5.420,5.680\n513500.SH,标普500,2026-07-10,1500,1.620,1.745</textarea>' +
            '<div class="fm-st-row" style="justify-content:flex-end;gap:6px;">' +
              '<button type="button" class="fm-st-btn" data-role="cancel-ol-csv">取消</button>' +
              '<button type="button" class="fm-st-btn fm-st-btn--primary" data-role="parse-ol-csv">解析并加入暂存</button>' +
            "</div>" +
          "</div>"
        : "";

      const stagedHtml = stagedLots.length
        ? '<div class="fm-st-table-wrap" style="max-height:140px;">' +
            '<table class="fm-st-table"><thead><tr><th>策略</th><th>标的</th><th>买入日</th><th>股数</th><th>成本价</th><th>现价</th><th></th></tr></thead><tbody>' +
              stagedLots.map((l, idx) =>
                "<tr><td>" + escapeHtml(l.strategyId === "rotation" ? "策略 A" : (l.strategyId === "breakout" ? "策略 B" : "策略 C")) + "</td>" +
                "<td><strong>" + escapeHtml(l.name) + '</strong> <span class="fm-st-mono">' + escapeHtml(l.code) + "</span></td>" +
                '<td class="fm-st-mono">' + escapeHtml(l.buyDate) + "</td>" +
                "<td>" + l.shares.toLocaleString("zh-CN") + "</td>" +
                "<td>" + Number(l.buyPrice).toFixed(3) + "</td>" +
                "<td>" + Number(l.curPrice).toFixed(3) + "</td>" +
                '<td><button type="button" class="fm-st-btn fm-st-btn--ghost" style="height:20px;padding:0 5px;" data-remove-staged="' + idx + '">移除</button></td></tr>'
              ).join("") +
            "</tbody></table>" +
          "</div>"
        : '<span class="fm-st-inline-note">当前无待导入期初批次；系统现有存量持仓 <strong>' + cal.lotCount + "</strong> 个批次。</span>";

      return (
        '<div class="fm-st-sec-head">' +
          "<div><h3>" + (isAbs ? "03 冷启动与期初基线校准" : "账本期初校准") + "</h3></div>" +
        "</div>" +

        '<div class="fm-st-cal-banner">' +
          "<span>最近开账基线：<strong>" + escapeHtml(cal.calibratedAt) + "</strong> · " + escapeHtml(cal.note) + "</span>" +
        "</div>" +

        '<div class="fm-st-group">' +
          '<div class="fm-st-group-desc">' +
            "<h4>初始活期与高水位</h4>" +
            "<p>冷启动开账基线</p>" +
          "</div>" +
          '<div class="fm-st-group-body">' +
            '<table class="fm-st-table" style="border:1px solid var(--border);border-radius:var(--radius-sm);">' +
              '<thead><tr><th>账本</th><th>当前活期</th><th>校准活期 (¥)</th><th>当前高水位 HWM</th><th>校准高水位 (¥)</th></tr></thead>' +
              "<tbody>" +
                "<tr><td><strong>账本 A · 周期轮动</strong></td><td>¥" + fmtMoney(cal.cashByStrategy.rotation) + '</td><td><input type="number" step="500" min="0" class="fm-st-input fm-st-input--money" data-o="cashA" value="' + openingDraft.cashA + '" /></td><td>¥' + fmtMoney(cal.hwmByStrategy.rotation) + '</td><td><input type="number" step="500" min="0" class="fm-st-input fm-st-input--money" data-o="hwmA" value="' + openingDraft.hwmA + '" /></td></tr>' +
                "<tr><td><strong>账本 B · 趋势突破</strong></td><td>¥" + fmtMoney(cal.cashByStrategy.breakout) + '</td><td><input type="number" step="500" min="0" class="fm-st-input fm-st-input--money" data-o="cashB" value="' + openingDraft.cashB + '" /></td><td>¥' + fmtMoney(cal.hwmByStrategy.breakout) + '</td><td><input type="number" step="500" min="0" class="fm-st-input fm-st-input--money" data-o="hwmB" value="' + openingDraft.hwmB + '" /></td></tr>' +
                "<tr><td><strong>账本 C · 稳健收息</strong></td><td>¥" + fmtMoney(cal.cashByStrategy.dividend) + '</td><td><input type="number" step="500" min="0" class="fm-st-input fm-st-input--money" data-o="cashC" value="' + openingDraft.cashC + '" /></td><td>¥' + fmtMoney(cal.hwmByStrategy.dividend) + '</td><td><input type="number" step="500" min="0" class="fm-st-input fm-st-input--money" data-o="hwmC" value="' + openingDraft.hwmC + '" /></td></tr>' +
              "</tbody>" +
            "</table>" +
          "</div>" +
        "</div>" +

        '<div class="fm-st-group">' +
          '<div class="fm-st-group-desc">' +
            "<h4>存量持仓导入</h4>" +
            "<p>支持手填或 CSV</p>" +
          "</div>" +
          '<div class="fm-st-group-body">' +
            '<div class="fm-st-row">' +
              '<button type="button" class="fm-st-btn" data-role="open-ol-form">+ 手工添加一条期初批次</button>' +
              '<button type="button" class="fm-st-btn" data-role="open-ol-csv">从 Excel 粘贴 CSV 批量导入</button>' +
              (openingError ? '<span class="fm-st-error">' + escapeHtml(openingError) + "</span>" : "") +
            "</div>" +
            lotFormHtml +
            csvHtml +
            stagedHtml +
          "</div>" +
        "</div>"
      );
    }

    function renderAuditSection(isAbs) {
      const revs = pStore ? pStore.getRuleRevisions() : [];
      const revHtml = revs.map((r) =>
        '<div class="fm-st-rev-item">' +
          '<div class="fm-st-rev-top">' +
            '<div class="fm-st-rev-left">' +
              '<span class="fm-st-rev-ver">' + escapeHtml(r.version) + "</span>" +
              '<span class="fm-st-rev-domain">' + escapeHtml(r.domain) + "</span>" +
              '<span style="font-size:11.5px;color:var(--text-secondary);">' + escapeHtml(r.summary) + "</span>" +
            "</div>" +
            '<span class="fm-st-rev-date">' + escapeHtml(r.date) + "</span>" +
          "</div>" +
          '<div class="fm-st-rev-reason">变更理由：' + escapeHtml(r.reason) + "</div>" +
          (r.changes && r.changes.length
            ? '<div class="fm-st-rev-diffs">' + r.changes.map((c) => '<span class="fm-st-rev-chip">' + escapeHtml(c) + "</span>").join("") + "</div>"
            : "") +
        "</div>"
      ).join("");

      return (
        '<div class="fm-st-sec-head">' +
          "<div><h3>" + (isAbs ? "04 提醒偏好与版本审计" : "提醒与版本日志") + "</h3></div>" +
        "</div>" +

        '<div class="fm-st-group">' +
          '<div class="fm-st-group-desc">' +
            "<h4>节点与过期提醒</h4>" +
            "<p>驱动工作台待办</p>" +
          "</div>" +
          '<div class="fm-st-group-body">' +
            '<div class="fm-st-kv-grid">' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">备资变现提醒（月底倒数）</span><div class="fm-st-input-box"><input type="number" min="1" max="5" step="1" data-a="preCloseRemindDays" value="' + alertDraft.preCloseRemindDays + '" /><span class="fm-st-affix">交易日</span></div></label>' +
              '<label class="fm-st-kv-cell"><span class="fm-st-kv-label">行情过期告警</span><div class="fm-st-input-box"><input type="number" min="1" max="168" step="1" data-a="staleAlertHours" value="' + alertDraft.staleAlertHours + '" /><span class="fm-st-affix">小时</span></div></label>' +
            "</div>" +
            '<div class="fm-st-row" style="gap:10px;">' +
              '<button type="button" class="fm-st-switch" data-atoggle="quarterWindowRemind" aria-pressed="' + alertDraft.quarterWindowRemind + '">季末结算窗提醒：' + (alertDraft.quarterWindowRemind ? "开" : "关") + "</button>" +
              '<button type="button" class="fm-st-switch" data-atoggle="yearWindowRemind" aria-pressed="' + alertDraft.yearWindowRemind + '">年末结算窗提醒：' + (alertDraft.yearWindowRemind ? "开" : "关") + "</button>" +
            "</div>" +
          "</div>" +
        "</div>" +

        '<div class="fm-st-group fm-st-group--full">' +
          '<div class="fm-st-pool-head">' +
            '<h4 style="margin:0;font-size:13.5px;">规则版本审计日志（' + revs.length + " 版）</h4>" +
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
      if (section === "opening") {
        return {
          diffs: getOpeningDiffs(),
          valid: true,
          invalidHint: "",
          reason: openingReason,
          requireReason: true,
          saveLabel: "确认写入期初基线"
        };
      }
      return {
        diffs: getAlertDiffs(),
        valid: true,
        invalidHint: "",
        reason: alertReason,
        requireReason: false,
        saveLabel: "保存提醒偏好"
      };
    }

    function render(preserveScroll) {
      const prevScroll = preserveScroll && container.querySelector(".fm-st-main") ? container.querySelector(".fm-st-main").scrollTop : 0;
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";

      const p = pStore ? pStore.getFundingPolicy() : { externalA: 0.6, externalB: 0.25, externalC: 0.15 };
      const splitBadge = Math.round(p.externalA * 100) + "/" + Math.round(p.externalB * 100) + "/" + Math.round(p.externalC * 100);
      const etfCnt = tStore ? tStore.getCatalog().filter((e) => e.enabled !== false).length : 25;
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
            "<strong>尚未初始化系统规则与期初账本</strong>" +
            "<span>建议先完成「三账本资金规则」与「账本期初校准」，再启用工作台与月度决策。</span>" +
          "</div>";
      } else if (section === "funding") {
        bodyHtml = renderFundingSection(isAbs);
      } else if (section === "strategies") {
        bodyHtml = renderStrategyASection(isAbs);
      } else if (section === "opening") {
        bodyHtml = renderOpeningSection(isAbs);
      } else {
        bodyHtml = renderAuditSection(isAbs);
      }

      const dirty = isEmpty ? { diffs: [] } : getActiveDirtyState();
      const canSave = dirty.diffs.length > 0 && dirty.valid && (!dirty.requireReason || String(dirty.reason || "").trim().length > 0);
      const dirtyBarHtml = dirty.diffs.length > 0
        ? '<div class="fm-st-dirty-bar" role="region" aria-label="未保存配置变更">' +
            '<div class="fm-st-dirty-info">' +
              '<span class="fm-st-dirty-dot"></span>' +
              "<span><strong>待保存 " + dirty.diffs.length + " 项：</strong>" + escapeHtml(dirty.diffs.slice(0, 2).join("；") + (dirty.diffs.length > 2 ? " 等" : "")) + "</span>" +
            "</div>" +
            '<div class="fm-st-dirty-actions">' +
              (dirty.invalidHint
                ? '<span style="color:#fca5a5;font-size:11px;font-weight:600;">⚠ ' + escapeHtml(dirty.invalidHint) + "</span>"
                : '<input type="text" class="fm-st-reason-input" data-role="dirty-reason" placeholder="' + (dirty.requireReason ? "必填：填写本次变更理由（写入版本日志）…" : "选填：变更备注…") + '" value="' + escapeHtml(dirty.reason) + '" />') +
              '<button type="button" class="fm-st-dirty-cancel" data-role="dirty-discard">放弃</button>' +
              '<button type="button" class="fm-st-dirty-save" data-role="dirty-save" ' + (canSave ? "" : "disabled") + ">" + escapeHtml(dirty.saveLabel) + "</button>" +
            "</div>" +
          "</div>"
        : "";

      const toastHtml = toastText && dirty.diffs.length === 0
        ? '<div class="fm-st-toast" role="status">✓ ' + escapeHtml(toastText) + "</div>"
        : "";

      container.innerHTML =
        '<div class="fm-st' + (fixedHeight ? " fm-st--fixed" : "") + '" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="fm-st-card">' +
            contextBarHtml +
            '<div class="fm-st-shell">' +
              '<nav class="fm-st-nav" aria-label="系统设置分区">' +
                '<div class="fm-st-nav-title"><span>系统设置</span><span class="fm-st-ver-pill">' + escapeHtml(curVer) + "</span></div>" +
                '<button type="button" class="fm-st-nav-btn" data-sec="funding" aria-current="' + (section === "funding" ? "page" : "false") + '"><span>资金规则</span></button>' +
                '<button type="button" class="fm-st-nav-btn" data-sec="strategies" aria-current="' + (section === "strategies" ? "page" : "false") + '"><span>策略参数</span></button>' +
                '<button type="button" class="fm-st-nav-btn" data-sec="opening" aria-current="' + (section === "opening" ? "page" : "false") + '"><span>期初校准</span></button>' +
                '<button type="button" class="fm-st-nav-btn" data-sec="audit" aria-current="' + (section === "audit" ? "page" : "false") + '"><span>提醒与日志</span></button>' +
              "</nav>" +
              '<div class="fm-st-main-wrap">' +
                '<div class="fm-st-main">' + bodyHtml + "</div>" +
                dirtyBarHtml +
                toastHtml +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>";

      // Clean minor accidental extra quote if any - wait, check above!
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

      /* 1. 资金规则输入联动 */
      container.querySelectorAll("[data-f]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const k = inp.getAttribute("data-f");
          fundingDraft[k] = Math.max(0, Math.min(100, Math.round(Number(inp.value) || 0)));
          render(true);
          const ref = container.querySelector('[data-f="' + k + '"]');
          if (ref) { ref.focus(); ref.setSelectionRange(ref.value.length, ref.value.length); }
        });
      });

      /* 双单向阀防手滑二次确认 */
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
          render(true);
          const ref = container.querySelector('[data-s="' + k + '"]');
          if (ref) { ref.focus(); if (ref.setSelectionRange && ref.type === "text") ref.setSelectionRange(ref.value.length, ref.value.length); }
        });
      });

      const poolTrack = container.querySelector('[data-role="pool-track"]');
      if (poolTrack) poolTrack.addEventListener("change", () => { poolTrackFilter = poolTrack.value; render(true); });

      const poolSearch = container.querySelector('[data-role="pool-search"]');
      if (poolSearch) {
        poolSearch.addEventListener("input", () => {
          poolQuery = poolSearch.value;
          render(true);
          const ref = container.querySelector('[data-role="pool-search"]');
          if (ref) { ref.focus(); ref.setSelectionRange(ref.value.length, ref.value.length); }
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

      /* 3. 期初校准输入与导入 */
      container.querySelectorAll("[data-o]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const k = inp.getAttribute("data-o");
          openingDraft[k] = Math.max(0, Math.round(Number(inp.value) || 0));
          render(true);
          const ref = container.querySelector('[data-o="' + k + '"]');
          if (ref) { ref.focus(); }
        });
      });

      const openOlForm = container.querySelector('[data-role="open-ol-form"]');
      if (openOlForm) openOlForm.addEventListener("click", () => { lotFormOpen = !lotFormOpen; csvBoxOpen = false; openingError = ""; render(true); });
      const cancelOlForm = container.querySelector('[data-role="cancel-ol-form"]');
      if (cancelOlForm) cancelOlForm.addEventListener("click", () => { lotFormOpen = false; render(true); });
      const stageOlLot = container.querySelector('[data-role="stage-ol-lot"]');
      if (stageOlLot) {
        stageOlLot.addEventListener("click", () => {
          const strategyId = (container.querySelector('[data-role="ol-strat"]') || {}).value || "rotation";
          const code = ((container.querySelector('[data-role="ol-code"]') || {}).value || "").trim().toUpperCase();
          const name = ((container.querySelector('[data-role="ol-name"]') || {}).value || "").trim();
          const buyDate = ((container.querySelector('[data-role="ol-date"]') || {}).value || "2026-12-01").trim();
          const shares = Math.round(Number((container.querySelector('[data-role="ol-shares"]') || {}).value) || 0);
          const buyPrice = Number((container.querySelector('[data-role="ol-cost"]') || {}).value) || 0;
          const curPrice = Number((container.querySelector('[data-role="ol-cur"]') || {}).value) || buyPrice;
          if (!code || !name || shares <= 0 || buyPrice <= 0) {
            openingError = "请填写完整的标的、股数与成本价";
            render(true);
            return;
          }
          stagedLots.push({ strategyId, code, name, buyDate, shares, buyPrice, curPrice });
          lotFormOpen = false;
          openingError = "";
          render(true);
        });
      }

      const openOlCsv = container.querySelector('[data-role="open-ol-csv"]');
      if (openOlCsv) openOlCsv.addEventListener("click", () => { csvBoxOpen = !csvBoxOpen; lotFormOpen = false; openingError = ""; render(true); });
      const cancelOlCsv = container.querySelector('[data-role="cancel-ol-csv"]');
      if (cancelOlCsv) cancelOlCsv.addEventListener("click", () => { csvBoxOpen = false; render(true); });
      const parseOlCsv = container.querySelector('[data-role="parse-ol-csv"]');
      if (parseOlCsv) {
        parseOlCsv.addEventListener("click", () => {
          const txt = ((container.querySelector('[data-role="ol-csv-text"]') || {}).value || "").trim();
          const lines = txt.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          let added = 0;
          lines.forEach((line) => {
            const cols = line.split(/[,，\t]+/).map((c) => c.trim());
            if (cols.length >= 5) {
              const shares = Math.round(Number(cols[3]) || 0);
              const buyPrice = Number(cols[4]) || 0;
              const curPrice = Number(cols[5]) || buyPrice;
              if (cols[0] && cols[1] && shares > 0 && buyPrice > 0) {
                stagedLots.push({
                  strategyId: "rotation",
                  code: cols[0].toUpperCase(),
                  name: cols[1],
                  buyDate: cols[2] || "2026-12-01",
                  shares,
                  buyPrice,
                  curPrice
                });
                added += 1;
              }
            }
          });
          if (!added) {
            openingError = "未解析到有效行，请检查 CSV 列格式";
          } else {
            openingError = "";
            csvBoxOpen = false;
          }
          render(true);
        });
      }

      container.querySelectorAll("[data-remove-staged]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.getAttribute("data-remove-staged"));
          stagedLots.splice(idx, 1);
          render(true);
        });
      });

      /* 4. 提醒偏好输入 */
      container.querySelectorAll("[data-a]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const k = inp.getAttribute("data-a");
          alertDraft[k] = Math.round(Number(inp.value) || 0);
          render(true);
          const ref = container.querySelector('[data-a="' + k + '"]');
          if (ref) ref.focus();
        });
      });
      container.querySelectorAll("[data-atoggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const k = btn.getAttribute("data-atoggle");
          alertDraft[k] = !alertDraft[k];
          render(true);
        });
      });

      /* 底部吸底脏状态保存条 */
      const reasonInp = container.querySelector('[data-role="dirty-reason"]');
      if (reasonInp) {
        reasonInp.addEventListener("input", () => {
          if (section === "funding") fundingReason = reasonInp.value;
          else if (section === "strategies") stratReason = reasonInp.value;
          else if (section === "opening") openingReason = reasonInp.value;
          else alertReason = reasonInp.value;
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
          else if (section === "opening") { openingReason = ""; stagedLots = []; syncDraftsFromStores(true); }
          else { alertReason = ""; syncDraftsFromStores(true); }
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
            showToast("策略 A 参数已保存并记入版本审计");
            if (opts.onSaved) opts.onSaved({ section: "strategy", type: "params" });
          } else if (section === "opening" && pStore) {
            const res = pStore.applyOpeningCalibration({
              cashByStrategy: { rotation: openingDraft.cashA, breakout: openingDraft.cashB, dividend: openingDraft.cashC },
              hwmByStrategy: { rotation: openingDraft.hwmA, breakout: openingDraft.hwmB, dividend: openingDraft.hwmC },
              openingLots: stagedLots,
              reason: openingReason
            });
            if (res.ok) {
              stagedLots = [];
              openingReason = "";
              syncDraftsFromStores(true);
              markBackContextDone("期初基线已写入并同步持仓与台账");
              showToast("期初校准完成（" + res.revision.version + "），已同步持仓与台账");
              if (opts.onSaved) opts.onSaved({ section: "opening", version: res.revision.version });
            }
          } else if (section === "audit" && pStore) {
            pStore.setSystemPrefs({
              preCloseRemindDays: alertDraft.preCloseRemindDays,
              quarterWindowRemind: alertDraft.quarterWindowRemind,
              yearWindowRemind: alertDraft.yearWindowRemind,
              staleAlertHours: alertDraft.staleAlertHours
            }, { domain: "提醒节奏偏好", reason: alertReason || "更新提醒节奏偏好", recordRevision: true });
            alertReason = "";
            syncDraftsFromStores(true);
            showToast("提醒偏好已保存并同步工作台");
            if (opts.onSaved) opts.onSaved({ section: "audit" });
          }
          render(true);
        });
      }
    }

    render(false);

    return {
      setSection(nextSec) {
        section = normalizeSection(nextSec);
        if (nextSec === "strategy-a") strategyTab = "rotation";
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

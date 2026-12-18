/* 05 对照比 · 机制控制变量镜（Control Compare）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.analyticsControlCompare.mount(container, options)
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const PAIRS = {
    "exec-mech": {
      tabEx: "纸面 vs 实盘",
      tabAbs: "机制 A（规则 vs 执行）",
      lockEntityEx: "策略 B 全部 18 笔触发信号",
      lockEntityAbs: "同一批样本集合 N = 18",
      lockTimeEx: "2026-01 ~ 2026-12",
      lockTimeAbs: "同一观测周期 T",
      varEx: "执行机制：Control 严格纸面规则 vs Treatment 实盘人工干预",
      varAbs: "唯一变动变量：Control 基准机制 vs Treatment 实验机制",
      ctrlLabelEx: "Control 纸面规则",
      ctrlLabelAbs: "Control 对照机制",
      treatLabelEx: "Treatment 实盘执行",
      treatLabelAbs: "Treatment 实验机制",
      metricsNormal: [
        { kEx: "区间收益", kAbs: "核心产出", ctrl: "+4.5%", treat: "+3.1%", delta: "Δ −1.4%", tone: "warn" },
        { kEx: "最大回撤", kAbs: "风险防线", ctrl: "−3.9%", treat: "−5.4%", delta: "Δ −1.5%", tone: "warn" },
        { kEx: "信号胜率", kAbs: "命中效率", ctrl: "61%", treat: "56%", delta: "Δ −5%", tone: "neutral" },
        { kEx: "平均盈亏比", kAbs: "单位效率", ctrl: "2.10", treat: "1.82", delta: "Δ −0.28", tone: "warn" }
      ],
      metricsWarn: [
        { kEx: "区间收益", kAbs: "核心产出", ctrl: "+2.5%", treat: "−1.6%", delta: "Δ −4.1%", tone: "warn" },
        { kEx: "最大回撤", kAbs: "风险防线", ctrl: "−4.1%", treat: "−7.4%", delta: "Δ −3.3%", tone: "warn" },
        { kEx: "信号胜率", kAbs: "命中效率", ctrl: "56%", treat: "44%", delta: "Δ −12%", tone: "warn" },
        { kEx: "平均盈亏比", kAbs: "单位效率", ctrl: "1.95", treat: "1.34", delta: "Δ −0.61", tone: "warn" }
      ],
      divs: [
        { id: "d1", date: "11-24", objEx: "周期样本 B", objAbs: "样本 #14", ctrlEx: "触 −5% 止损线立即减半仓", ctrlAbs: "Control：按阈触发止损", treatEx: "延迟 3 日观察后止损", treatAbs: "Treatment：人工延迟动作", delta: "−2.1%", tone: "warn" },
        { id: "d2", date: "11-12", objEx: "消费样本 C", objAbs: "样本 #11", ctrlEx: "未过核对单，保持观望", ctrlAbs: "Control：拦截未达标项", treatEx: "盘中主观提前补仓 8%", treatAbs: "Treatment：绕过规则放行", delta: "−1.4%", tone: "warn" },
        { id: "d3", date: "09-08", objEx: "周期样本 B", objAbs: "样本 #07", ctrlEx: "按目标位分批止盈 50%", ctrlAbs: "Control：标准分批兑现", treatEx: "提前清仓落袋", treatAbs: "Treatment：提前结束动作", delta: "−0.6%", tone: "warn" }
      ]
    },
    "strategy-mech": {
      tabEx: "指数 vs 策略",
      tabAbs: "机制 B（基线 vs 策略）",
      lockEntityEx: "总账户等额可投资金池",
      lockEntityAbs: "同一资源池投入规模",
      lockTimeEx: "2026-01 ~ 2026-12",
      lockTimeAbs: "同一观测周期 T",
      varEx: "运作机制：Control 被动持有沪深 300 vs Treatment 个人投资策略运作",
      varAbs: "唯一变动变量：Control 行业基线机制 vs Treatment 自研策略机制",
      ctrlLabelEx: "Control 沪深 300",
      ctrlLabelAbs: "Control 基线机制",
      treatLabelEx: "Treatment 策略组合",
      treatLabelAbs: "Treatment 策略机制",
      metricsNormal: [
        { kEx: "区间收益", kAbs: "核心产出", ctrl: "+9.2%", treat: "+16.8%", delta: "Δ +7.6%", tone: "pos" },
        { kEx: "最大回撤", kAbs: "风险防线", ctrl: "−11.8%", treat: "−6.2%", delta: "Δ +5.6%", tone: "pos" },
        { kEx: "年化波动率", kAbs: "过程波动", ctrl: "18.4%", treat: "11.2%", delta: "Δ −7.2%", tone: "pos" },
        { kEx: "收益回撤比", kAbs: "风险性价比", ctrl: "0.78", treat: "2.71", delta: "Δ +1.93", tone: "pos" }
      ],
      metricsWarn: [
        { kEx: "区间收益", kAbs: "核心产出", ctrl: "+8.4%", treat: "+12.1%", delta: "Δ +3.7%", tone: "pos" },
        { kEx: "最大回撤", kAbs: "风险防线", ctrl: "−11.8%", treat: "−7.4%", delta: "Δ +4.4%", tone: "pos" },
        { kEx: "年化波动率", kAbs: "过程波动", ctrl: "18.4%", treat: "13.6%", delta: "Δ −4.8%", tone: "pos" },
        { kEx: "收益回撤比", kAbs: "风险性价比", ctrl: "0.71", treat: "1.64", delta: "Δ +0.93", tone: "pos" }
      ],
      divs: [
        { id: "s1", date: "Q1–Q2", objEx: "策略 A 趋势仓位", objAbs: "动作簇 #01", ctrlEx: "满仓被动暴露指数", ctrlAbs: "Control：无择时暴露", treatEx: "按击球区规则分批建仓", treatAbs: "Treatment：规则筛选入场", delta: "+4.9%", tone: "pos" },
        { id: "s2", date: "08 月回调", objEx: "策略 C · 永续红利", objAbs: "动作簇 #02", ctrlEx: "随指数回撤 −5.1%", ctrlAbs: "Control：随环境同步下跌", treatEx: "红利低波对冲仅回撤 −1.8%", treatAbs: "Treatment：防线机制缓冲", delta: "+3.3%", tone: "pos" }
      ]
    },
    "rule-version": {
      tabEx: "止损 −8% vs −5%",
      tabAbs: "机制 C（旧版 vs 新版）",
      lockEntityEx: "近 2 年策略 A/B 历史 46 笔信号",
      lockEntityAbs: "同一历史回放样本 N = 46",
      lockTimeEx: "2025-01 ~ 2026-12",
      lockTimeAbs: "同一回放周期 T",
      varEx: "规则参数：Control 旧版单月止损 −8% vs Treatment 新版单月止损 −5%",
      varAbs: "唯一变动变量：Control 旧版规则 V1 vs Treatment 新版规则 V2",
      ctrlLabelEx: "Control 旧版 −8%",
      ctrlLabelAbs: "Control 旧规则 V1",
      treatLabelEx: "Treatment 新版 −5%",
      treatLabelAbs: "Treatment 新规则 V2",
      metricsNormal: [
        { kEx: "累计收益", kAbs: "核心产出", ctrl: "+29.4%", treat: "+28.8%", delta: "Δ −0.6%", tone: "neutral" },
        { kEx: "极端月回撤", kAbs: "尾部防线", ctrl: "−9.1%", treat: "−5.2%", delta: "Δ +3.9%", tone: "pos" },
        { kEx: "被洗出次数", kAbs: "误触代价", ctrl: "2 次", treat: "5 次", delta: "Δ +3 次", tone: "warn" },
        { kEx: "收益回撤比", kAbs: "综合效率", ctrl: "1.92", treat: "2.64", delta: "Δ +0.72", tone: "pos" }
      ],
      metricsWarn: [
        { kEx: "累计收益", kAbs: "核心产出", ctrl: "+24.0%", treat: "+26.8%", delta: "Δ +2.8%", tone: "pos" },
        { kEx: "极端月回撤", kAbs: "尾部防线", ctrl: "−9.8%", treat: "−5.3%", delta: "Δ +4.5%", tone: "pos" },
        { kEx: "被洗出次数", kAbs: "误触代价", ctrl: "2 次", treat: "5 次", delta: "Δ +3 次", tone: "warn" },
        { kEx: "收益回撤比", kAbs: "综合效率", ctrl: "1.65", treat: "2.51", delta: "Δ +0.86", tone: "pos" }
      ],
      divs: [
        { id: "r1", date: "2025-08", objEx: "周期样本 B", objAbs: "历史样本 #19", ctrlEx: "−8% 未触发，续跌至 −9.8%", ctrlAbs: "Control：宽松阈值承压", treatEx: "−5% 触发截断亏损", treatAbs: "Treatment：及时止血", delta: "+4.4%", tone: "pos" },
        { id: "r2", date: "2026-04", objEx: "科技样本 D", objAbs: "历史样本 #31", ctrlEx: "未止损，后反弹 +6.2%", ctrlAbs: "Control：扛过深震荡", treatEx: "−5.1% 触发止损错失反弹", treatAbs: "Treatment：窄阈值误触", delta: "−3.1%", tone: "warn" }
      ]
    }
  };

  function mount(container, options) {
    const opts = options || {};
    let currentPair = PAIRS[opts.pair] ? opts.pair : "exec-mech";
    let currentMode = opts.mode || "normal";
    let currentViewMode = opts.viewMode || "example";
    let divsExpanded = opts.expanded === true;

    function getSummary() {
      return { pair: currentPair, mode: currentMode };
    }

    function render() {
      const isAbs = currentViewMode === "abstract";
      const isWarn = currentMode === "warn";
      const isStale = currentMode === "stale";
      const isEmpty = currentMode === "empty";
      const p = PAIRS[currentPair];

      const segHtml = Object.keys(PAIRS)
        .map(
          (k) =>
            '<button type="button" class="an-cc-seg-btn" data-pair="' + k + '" aria-pressed="' + (k === currentPair ? "true" : "false") + '">' +
              (isAbs ? PAIRS[k].tabAbs : PAIRS[k].tabEx) +
            "</button>"
        )
        .join("");

      let bodyHtml = "";
      if (isEmpty) {
        bodyHtml =
          '<div class="an-cc-empty">' +
            (isAbs ? "无双机制对照样本 · 积累同类样本后可锁定对象与时空，计算 Control vs Treatment 净效应 Δ" : "尚无足够触发信号生成纸面规则与实盘对照 · 录入成交与规则记录后自动开启机制对照比") +
          "</div>";
      } else {
        const metrics = isWarn ? p.metricsWarn : p.metricsNormal;
        const lockHtml =
          '<div class="an-cc-lock">' +
            '<span class="an-cc-lock__item"><span class="an-cc-lock__k">对象</span><span class="an-cc-lock__v">' + (isAbs ? p.lockEntityAbs : p.lockEntityEx) + "</span></span>" +
            '<span class="an-cc-lock__item"><span class="an-cc-lock__k">时空</span><span class="an-cc-lock__v">' + (isAbs ? p.lockTimeAbs : p.lockTimeEx) + "</span></span>" +
            '<span class="an-cc-lock__item"><span class="an-cc-lock__k an-cc-lock__k--var">变动机制</span><span class="an-cc-lock__v">' + (isAbs ? p.varAbs : p.varEx) + "</span></span>" +
          "</div>";

        const matrixHtml =
          '<div class="an-cc-matrix">' +
            metrics
              .map((m) => {
                const dCls = m.tone === "pos" ? "an-cc-delta an-cc-delta--pos" : (m.tone === "warn" ? "an-cc-delta an-cc-delta--warn" : "an-cc-delta");
                return (
                  '<div class="an-cc-mcard" data-delta-tone="' + m.tone + '">' +
                    '<div class="an-cc-mcard__top">' +
                      "<span>" + (isAbs ? m.kAbs : m.kEx) + "</span>" +
                      '<span class="' + dCls + '">' + m.delta + "</span>" +
                    "</div>" +
                    '<div class="an-cc-pair">' +
                      '<div class="an-cc-side">' +
                        '<span class="an-cc-side__tag">' + (isAbs ? p.ctrlLabelAbs : p.ctrlLabelEx) + "</span>" +
                        '<span class="an-cc-side__val an-cc-side__val--ctrl">' + m.ctrl + "</span>" +
                      "</div>" +
                      '<div class="an-cc-side">' +
                        '<span class="an-cc-side__tag">' + (isAbs ? p.treatLabelAbs : p.treatLabelEx) + "</span>" +
                        '<span class="an-cc-side__val' + (m.tone === "warn" ? " an-cc-side__val--warn" : "") + '">' + m.treat + "</span>" +
                      "</div>" +
                    "</div>" +
                  "</div>"
                );
              })
              .join("") +
          "</div>";

        const rowsHtml = p.divs
          .map(
            (r) =>
              "<tr>" +
                "<td>" + r.date + "</td>" +
                "<td><strong>" + (isAbs ? r.objAbs : r.objEx) + "</strong></td>" +
                "<td>" + (isAbs ? r.ctrlAbs : r.ctrlEx) + "</td>" +
                "<td>" + (isAbs ? r.treatAbs : r.treatEx) + "</td>" +
                '<td class="' + (r.tone === "pos" ? "an-cc-num--pos" : "an-cc-num--warn") + '">' + r.delta + "</td>" +
                '<td><button type="button" class="an-cc-rec-btn" data-rec="' + r.id + '">复盘 ↗</button></td>' +
              "</tr>"
          )
          .join("");

        const topDiv = p.divs[0];
        const divTableHtml = divsExpanded
          ? '<table class="an-cc-table">' +
              "<thead><tr>" +
                "<th>时间</th><th>对象</th><th>对照动作 (Control)</th><th>实际/实验动作 (Treatment)</th><th>净效应 Δ</th><th>证据</th>" +
              "</tr></thead>" +
              "<tbody>" + rowsHtml + "</tbody>" +
            "</table>"
          : "";

        const divHtml =
          '<div class="an-cc-div">' +
            '<div class="an-cc-div__bar">' +
              '<div class="an-cc-div__summary">' +
                "<strong>分歧样本 · " + p.divs.length + " 条</strong>" +
                (topDiv ? "<span>· 首位：" + topDiv.date + " " + (isAbs ? topDiv.objAbs : topDiv.objEx) + " (" + topDiv.delta + ")</span>" : "") +
              "</div>" +
              '<button type="button" class="an-cc-div__toggle" data-role="toggle-divs" aria-expanded="' + (divsExpanded ? "true" : "false") + '">' +
                (divsExpanded ? "收起明细 ▴" : "展开明细 ▾") +
              "</button>" +
            "</div>" +
            divTableHtml +
          "</div>";

        bodyHtml = lockHtml + matrixHtml + divHtml;
      }

      container.innerHTML =
        '<section class="an-cc" data-stale="' + (isStale ? "true" : "false") + '" aria-label="05 对照比机制控制变量镜">' +
          '<div class="an-cc-head">' +
            '<div class="an-cc-head__left">' +
              '<h2 class="an-cc-title">' + (isAbs ? "对照比 · A/B 机制验证" : "机制对照") + "</h2>" +
              (isAbs ? '<span class="an-cc-chip">控制变量 · 仅换机制</span>' : "") +
            "</div>" +
            '<div class="an-cc-seg" role="group" aria-label="切换机制对照实验">' + segHtml + "</div>" +
          "</div>" +
          '<div class="an-cc-body" style="display:flex;flex-direction:column;gap:10px;">' + bodyHtml + "</div>" +
        "</section>";

      container.querySelectorAll("[data-pair]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = btn.getAttribute("data-pair");
          if (!next || next === currentPair) return;
          currentPair = next;
          render();
        });
      });

      const toggleDivs = container.querySelector('[data-role="toggle-divs"]');
      if (toggleDivs) {
        toggleDivs.addEventListener("click", () => {
          divsExpanded = !divsExpanded;
          render();
        });
      }

      container.querySelectorAll("[data-rec]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const rid = btn.getAttribute("data-rec");
          const rec = PAIRS[currentPair].divs.find((x) => x.id === rid);
          if (rec && typeof opts.onOpenRecord === "function") opts.onOpenRecord(rec);
        });
      });
    }

    render();

    return {
      setPair(k) {
        if (!PAIRS[k]) return;
        currentPair = k;
        render();
      },
      setMode(m) {
        currentMode = m;
        render();
      },
      setViewMode(m) {
        currentViewMode = m;
        render();
      },
      getSummary,
      destroy() {
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.analyticsControlCompare = { mount };
})();

/* 02 主逻辑骨架 × 三类标准（Logic Spine）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.analyticsLogicSpine.mount(container, options)
 * 严守确定性原则：只输出结构关系、数值、三类标准标尺状态与四类分析交棒入口，不硬编拟人化分析小作文。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const STANDARD_META = {
    subjective: { labelEx: "主观", labelAbs: "主观标准", short: "主观", tip: "与主观预设目标或风险红线对比" },
    historical: { labelEx: "历史", labelAbs: "历史标准", short: "历史", tip: "与自身历史同期或长期均值对比" },
    benchmark: { labelEx: "对标", labelAbs: "对标标准", short: "对标", tip: "与同行/市场指数或纸面基线对比" }
  };

  const ANALYSIS_METHODS = [
    { key: "down", labelEx: "向下拆", labelAbs: "向下拆（结构）" },
    { key: "slice", labelEx: "横向切", labelAbs: "横向切（对象）" },
    { key: "time", labelEx: "纵向拉", labelAbs: "纵向拉（时间）" },
    { key: "compare", labelEx: "对照比", labelAbs: "对照比（基准）" }
  ];

  const PRESETS = {
    "math-overview": {
      kind: "math",
      kindEx: "严格数学拆解 · 恒等式",
      kindAbs: "严格数学拆解（Y = A + B + C）",
      titleEx: "总账户年度收益构成",
      titleAbs: "主逻辑骨架（严格数学恒等型）",
      outcome: {
        id: "total-return",
        isOutcome: true,
        nameEx: "总账户年度收益",
        nameAbs: "最终结果 Y",
        tipEx: "年初至今资金加权综合收益，严格等于右侧三条业务线收益贡献之和（点击可选中并对总账户直接展开二级分析）。",
        tipAbs: "严格数学恒等式的总产出项，支持选中并对总指标展开二级分析。",
        valNormal: "+16.8%",
        valWarn: "+12.1%",
        recordsNormal: 47,
        recordsWarn: 51,
        recAnalysis: "time",
        canRecurse: true,
        recursePreset: "qual-strategy-a",
        standards: {
          subjective: {
            normal: { ref: "≥ +15.0%", diff: "+1.8%", status: "ok", tick: 62, pos: 74 },
            warn: { ref: "≥ +15.0%", diff: "−2.9%", status: "warn", tick: 62, pos: 46 }
          },
          historical: {
            normal: { ref: "近3年均 +11.4%", diff: "+5.4%", status: "ok", tick: 52, pos: 78 },
            warn: { ref: "近3年均 +11.4%", diff: "+0.7%", status: "neutral", tick: 52, pos: 56 }
          },
          benchmark: {
            normal: { ref: "沪深300 +9.2%", diff: "+7.6%", status: "ok", tick: 44, pos: 80 },
            warn: { ref: "沪深300 +8.4%", diff: "+3.7%", status: "ok", tick: 44, pos: 64 }
          }
        }
      },
      nodes: [
        {
          id: "strat-a",
          opNormal: "",
          opWarn: "",
          nameEx: "策略 A · 核心趋势",
          nameAbs: "数学分项 A",
          tipEx: "策略 A 对总账户年度收益率的绝对贡献百分点（严格可加总）。",
          tipAbs: "严格数学拆解的第一项构成，与其他分项可精确加总或相乘。",
          valNormal: "+9.4%",
          valWarn: "+9.4%",
          shareNormal: 56,
          shareWarn: 61,
          recordsNormal: 24,
          recordsWarn: 24,
          recAnalysis: "down",
          canRecurse: true,
          recursePreset: "qual-strategy-a",
          standards: {
            subjective: {
              normal: { ref: "目标 ≥ +7.5%", diff: "+1.9%", status: "ok", tick: 60, pos: 78 },
              warn: { ref: "目标 ≥ +7.5%", diff: "+1.9%", status: "ok", tick: 60, pos: 78 }
            },
            historical: {
              normal: { ref: "年均 +6.8%", diff: "+2.6%", status: "ok", tick: 54, pos: 76 },
              warn: { ref: "年均 +6.8%", diff: "+2.6%", status: "ok", tick: 54, pos: 76 }
            },
            benchmark: {
              normal: { ref: "偏股指 +5.6%", diff: "+3.8%", status: "ok", tick: 48, pos: 80 },
              warn: { ref: "偏股指 +5.6%", diff: "+3.8%", status: "ok", tick: 48, pos: 80 }
            }
          }
        },
        {
          id: "strat-b",
          opNormal: "+",
          opWarn: "−",
          nameEx: "策略 B · 波段轮动",
          nameAbs: "数学分项 B",
          tipEx: "策略 B 对总账户收益率的贡献百分点；预警态下因月回撤扩大转为负拖累。",
          tipAbs: "严格数学拆解的第二项构成，偏离标准时自动标亮等待下钻。",
          valNormal: "+3.1%",
          valWarn: "1.6%",
          valWarnDisplay: "−1.6%",
          shareNormal: 18,
          shareWarn: 11,
          recordsNormal: 14,
          recordsWarn: 18,
          recAnalysis: "compare",
          canRecurse: false,
          standards: {
            subjective: {
              normal: { ref: "目标 ≥ +4.0%", diff: "−0.9%", status: "warn", tick: 64, pos: 48 },
              warn: { ref: "红线 ≥ 0.0%", diff: "−1.6%", status: "warn", tick: 52, pos: 24 }
            },
            historical: {
              normal: { ref: "年均 +3.0%", diff: "+0.1%", status: "neutral", tick: 54, pos: 56 },
              warn: { ref: "年均 +3.0%", diff: "−4.6%", status: "warn", tick: 60, pos: 22 }
            },
            benchmark: {
              normal: { ref: "纸面规则 +4.5%", diff: "−1.4%", status: "warn", tick: 66, pos: 46 },
              warn: { ref: "纸面规则 +2.5%", diff: "−4.1%", status: "warn", tick: 64, pos: 20 }
            }
          }
        },
        {
          id: "strat-c",
          opNormal: "+",
          opWarn: "+",
          nameEx: "策略 C · 红利压舱",
          nameAbs: "数学分项 C",
          tipEx: "红利现金流与低波持仓对总账户收益率的稳健贡献。",
          tipAbs: "严格数学拆解的第三项构成，用于对比各分项稳定性。",
          valNormal: "+4.3%",
          valWarn: "+4.3%",
          shareNormal: 26,
          shareWarn: 28,
          recordsNormal: 9,
          recordsWarn: 9,
          recAnalysis: "slice",
          canRecurse: false,
          standards: {
            subjective: {
              normal: { ref: "目标 ≥ +3.5%", diff: "+0.8%", status: "ok", tick: 58, pos: 72 },
              warn: { ref: "目标 ≥ +3.5%", diff: "+0.8%", status: "ok", tick: 58, pos: 72 }
            },
            historical: {
              normal: { ref: "年均 +3.8%", diff: "+0.5%", status: "neutral", tick: 60, pos: 66 },
              warn: { ref: "年均 +3.8%", diff: "+0.5%", status: "neutral", tick: 60, pos: 66 }
            },
            benchmark: {
              normal: { ref: "中证红利 +3.9%", diff: "+0.4%", status: "ok", tick: 60, pos: 68 },
              warn: { ref: "中证红利 +3.9%", diff: "+0.4%", status: "ok", tick: 60, pos: 68 }
            }
          }
        }
      ]
    },

    "qual-strategy-a": {
      kind: "qualitative",
      kindEx: "定性 / 相关性拆解 · 驱动关联",
      kindAbs: "定性相关性拆解（Y ← 驱动组）",
      titleEx: "策略 A · 单笔期望收益驱动拆解",
      titleAbs: "主逻辑骨架（定性相关性型）",
      outcome: {
        id: "expected-return",
        isOutcome: true,
        nameEx: "单笔期望收益",
        nameAbs: "核心结果 Y",
        tipEx: "策略 A 单笔交易的平均期望回报；由右侧三个相关过程指标共同驱动（点击可选中并对该结果指标直接展开二级分析）。",
        tipAbs: "无法写成简单算术恒等的结果指标，支持选中并展开二级分析。",
        valNormal: "+4.6%",
        valWarn: "+3.1%",
        recordsNormal: 24,
        recordsWarn: 24,
        recAnalysis: "compare",
        canRecurse: true,
        recursePreset: "process-funnel",
        standards: {
          subjective: {
            normal: { ref: "目标 ≥ +4.5%", diff: "+0.1%", status: "ok", tick: 62, pos: 66 },
            warn: { ref: "目标 ≥ +4.5%", diff: "−1.4%", status: "warn", tick: 62, pos: 38 }
          },
          historical: {
            normal: { ref: "近2年均 +4.1%", diff: "+0.5%", status: "neutral", tick: 55, pos: 64 },
            warn: { ref: "近2年均 +4.1%", diff: "−1.0%", status: "warn", tick: 55, pos: 40 }
          },
          benchmark: {
            normal: { ref: "纸面回测 +5.2%", diff: "−0.6%", status: "warn", tick: 70, pos: 58 },
            warn: { ref: "纸面回测 +5.2%", diff: "−2.1%", status: "warn", tick: 70, pos: 34 }
          }
        }
      },
      nodes: [
        {
          id: "winrate",
          nameEx: "信号胜率",
          nameAbs: "相关过程指标 A",
          tipEx: "盈利笔数 ÷ 总闭环笔数；点击后可选择「向下拆」查看从观察入池到止盈的完整有序链路。",
          tipAbs: "定性相关驱动项之一，可继续向下拆解为有序链路或子公式。",
          valNormal: "58%",
          valWarn: "54%",
          recordsNormal: 24,
          recordsWarn: 24,
          recAnalysis: "down",
          canRecurse: true,
          recursePreset: "process-funnel",
          standards: {
            subjective: {
              normal: { ref: "目标 ≥ 55%", diff: "+3%", status: "ok", tick: 58, pos: 68 },
              warn: { ref: "目标 ≥ 55%", diff: "−1%", status: "warn", tick: 58, pos: 52 }
            },
            historical: {
              normal: { ref: "历史均 56%", diff: "+2%", status: "neutral", tick: 60, pos: 65 },
              warn: { ref: "历史均 56%", diff: "−2%", status: "neutral", tick: 60, pos: 54 }
            },
            benchmark: {
              normal: { ref: "纸面规则 60%", diff: "−2%", status: "neutral", tick: 66, pos: 60 },
              warn: { ref: "纸面规则 60%", diff: "−6%", status: "warn", tick: 66, pos: 44 }
            }
          }
        },
        {
          id: "payoff",
          nameEx: "平均盈亏比",
          nameAbs: "相关过程指标 B",
          tipEx: "盈利单平均涨幅 ÷ 亏损单平均跌幅，衡量持仓截断亏损、放飞利润的效率。",
          tipAbs: "定性相关驱动项之二，可结合「横向切」排查极端亏损个体。",
          valNormal: "2.15",
          valWarn: "1.78",
          recordsNormal: 24,
          recordsWarn: 24,
          recAnalysis: "slice",
          canRecurse: false,
          standards: {
            subjective: {
              normal: { ref: "目标 ≥ 2.00", diff: "+0.15", status: "ok", tick: 60, pos: 72 },
              warn: { ref: "目标 ≥ 2.00", diff: "−0.22", status: "warn", tick: 60, pos: 44 }
            },
            historical: {
              normal: { ref: "历史均 2.05", diff: "+0.10", status: "neutral", tick: 62, pos: 68 },
              warn: { ref: "历史均 2.05", diff: "−0.27", status: "warn", tick: 62, pos: 42 }
            },
            benchmark: {
              normal: { ref: "纸面规则 2.20", diff: "−0.05", status: "neutral", tick: 68, pos: 65 },
              warn: { ref: "纸面规则 2.20", diff: "−0.42", status: "warn", tick: 68, pos: 38 }
            }
          }
        },
        {
          id: "execution",
          nameEx: "规则执行度",
          nameAbs: "相关过程指标 C",
          tipEx: "完整走完买入核对单且严格按止损/止盈线执行的交易占比。",
          tipAbs: "定性相关驱动项之三，常配合「对照比」切清逻辑失效与执行偏离。",
          valNormal: "86%",
          valWarn: "71%",
          recordsNormal: 3,
          recordsWarn: 7,
          recAnalysis: "compare",
          canRecurse: false,
          standards: {
            subjective: {
              normal: { ref: "红线 ≥ 95%", diff: "−9%", status: "warn", tick: 76, pos: 54 },
              warn: { ref: "红线 ≥ 95%", diff: "−24%", status: "warn", tick: 76, pos: 32 }
            },
            historical: {
              normal: { ref: "近1年均 82%", diff: "+4%", status: "neutral", tick: 58, pos: 66 },
              warn: { ref: "近1年均 82%", diff: "−11%", status: "warn", tick: 58, pos: 38 }
            },
            benchmark: {
              normal: { ref: "纸面 100%", diff: "−14%", status: "warn", tick: 84, pos: 54 },
              warn: { ref: "纸面 100%", diff: "−29%", status: "warn", tick: 84, pos: 30 }
            }
          }
        }
      ]
    },

    "process-funnel": {
      kind: "process",
      kindEx: "有序链路拆解 · 阶段转化",
      kindAbs: "有序链路拆解（S₁ → S₂ → S₃ → S₄）",
      titleEx: "策略 A · 交易信号流转链路",
      titleAbs: "逻辑骨架（有序链路转化型）",
      nodes: [
        {
          id: "pool",
          nameEx: "观察池入池",
          nameAbs: "阶段 1 · 入口",
          tipEx: "本周期内符合基础筛选口径、进入观察池跟踪的标的数。",
          tipAbs: "链路起始阶段，提供后续转化基数。",
          valNormal: "32 笔",
          valWarn: "30 笔",
          recordsNormal: 32,
          recordsWarn: 30,
          recAnalysis: "slice",
          canRecurse: false,
          standards: {
            subjective: {
              normal: { ref: "舒适带 25–40", diff: "区间内", status: "neutral", tick: 55, pos: 60 },
              warn: { ref: "舒适带 25–40", diff: "区间内", status: "neutral", tick: 55, pos: 58 }
            },
            historical: {
              normal: { ref: "周期均 28 笔", diff: "+4 笔", status: "neutral", tick: 52, pos: 62 },
              warn: { ref: "周期均 28 笔", diff: "+2 笔", status: "neutral", tick: 52, pos: 56 }
            },
            benchmark: {
              normal: { ref: "全市场触发 36", diff: "覆盖 89%", status: "ok", tick: 65, pos: 72 },
              warn: { ref: "全市场触发 36", diff: "覆盖 83%", status: "neutral", tick: 65, pos: 62 }
            }
          }
        },
        {
          id: "hit",
          rateBeforeNormal: "28.1%",
          rateBeforeWarn: "26.7%",
          nameEx: "触达击球区",
          nameAbs: "阶段 2 · 筛选",
          tipEx: "价格与估值落入预设规则买点区间的信号数量。",
          tipAbs: "链路第二阶段，检验前置条件触发频率。",
          valNormal: "9 笔",
          valWarn: "8 笔",
          recordsNormal: 9,
          recordsWarn: 8,
          recAnalysis: "time",
          canRecurse: false,
          standards: {
            subjective: {
              normal: { ref: "转化 ≥ 25%", diff: "+3.1%", status: "ok", tick: 52, pos: 64 },
              warn: { ref: "转化 ≥ 25%", diff: "+1.7%", status: "neutral", tick: 52, pos: 58 }
            },
            historical: {
              normal: { ref: "历史均 30%", diff: "−1.9%", status: "neutral", tick: 58, pos: 54 },
              warn: { ref: "历史均 30%", diff: "−3.3%", status: "neutral", tick: 58, pos: 50 }
            },
            benchmark: {
              normal: { ref: "回测均 27%", diff: "+1.1%", status: "ok", tick: 54, pos: 60 },
              warn: { ref: "回测均 27%", diff: "−0.3%", status: "neutral", tick: 54, pos: 53 }
            }
          }
        },
        {
          id: "exec",
          rateBeforeNormal: "66.7%",
          rateBeforeWarn: "50.0%",
          nameEx: "核对单买入",
          nameAbs: "阶段 3 · 执行",
          tipEx: "触达击球区后通过买入核对单并实际执行建仓的笔数。",
          tipAbs: "链路第三阶段，转化偏低时自动标亮为链路瓶颈。",
          valNormal: "6 笔",
          valWarn: "4 笔",
          recordsNormal: 3,
          recordsWarn: 4,
          recAnalysis: "compare",
          canRecurse: false,
          standards: {
            subjective: {
              normal: { ref: "执行 ≥ 75%", diff: "−8.3%", status: "warn", tick: 70, pos: 52 },
              warn: { ref: "执行 ≥ 75%", diff: "−25.0%", status: "warn", tick: 70, pos: 30 }
            },
            historical: {
              normal: { ref: "历史均 64%", diff: "+2.7%", status: "neutral", tick: 56, pos: 62 },
              warn: { ref: "历史均 64%", diff: "−14.0%", status: "warn", tick: 56, pos: 34 }
            },
            benchmark: {
              normal: { ref: "纸面 100%", diff: "−33.3%", status: "warn", tick: 82, pos: 50 },
              warn: { ref: "纸面 100%", diff: "−50.0%", status: "warn", tick: 82, pos: 28 }
            }
          }
        },
        {
          id: "win",
          rateBeforeNormal: "66.7%",
          rateBeforeWarn: "50.0%",
          nameEx: "达标止盈",
          nameAbs: "阶段 4 · 产出",
          tipEx: "建仓后达到预设目标位或正收益闭环的交易笔数。",
          tipAbs: "链路最终产出阶段，对应整体闭环达成率。",
          valNormal: "4 笔",
          valWarn: "2 笔",
          recordsNormal: 6,
          recordsWarn: 4,
          recAnalysis: "slice",
          canRecurse: false,
          standards: {
            subjective: {
              normal: { ref: "胜率 ≥ 55%", diff: "+11.7%", status: "ok", tick: 55, pos: 74 },
              warn: { ref: "胜率 ≥ 55%", diff: "−5.0%", status: "warn", tick: 55, pos: 44 }
            },
            historical: {
              normal: { ref: "历史均 58%", diff: "+8.7%", status: "ok", tick: 58, pos: 72 },
              warn: { ref: "历史均 58%", diff: "−8.0%", status: "warn", tick: 58, pos: 42 }
            },
            benchmark: {
              normal: { ref: "回测均 60%", diff: "+6.7%", status: "ok", tick: 60, pos: 70 },
              warn: { ref: "回测均 60%", diff: "−10.0%", status: "warn", tick: 60, pos: 40 }
            }
          }
        }
      ]
    }
  };

  function statusLabel(status, isEmpty) {
    if (isEmpty) return "待量化";
    if (status === "warn") return "! 偏离标准";
    if (status === "ok") return "● 优于标准";
    return "● 标准内";
  }

  function mount(container, options) {
    const opts = options || {};
    let currentPresetKey = PRESETS[opts.preset] ? opts.preset : "math-overview";
    let currentStandard = STANDARD_META[opts.standard] ? opts.standard : "subjective";
    let currentMode = opts.mode || "normal"; // normal | warn | stale | empty
    let currentViewMode = opts.viewMode || "example"; // example | abstract
    const level = opts.level === 2 ? 2 : 1;
    const showHandoff = opts.showHandoff !== undefined ? Boolean(opts.showHandoff) : (level === 2);
    let selectedId = null;
    let activeAnalysisKey = opts.activeAnalysisKey || null;

    function getPreset() {
      return PRESETS[currentPresetKey] || PRESETS["math-overview"];
    }

    function getNodeStd(item) {
      const s = item.standards[currentStandard] || item.standards.subjective;
      return currentMode === "warn" ? s.warn : s.normal;
    }

    function getAllSelectable(preset) {
      return preset.outcome ? [preset.outcome].concat(preset.nodes) : preset.nodes.slice();
    }

    function findItem(preset, id) {
      return getAllSelectable(preset).find((x) => x.id === id) || null;
    }

    function ensureSelected(preset) {
      if (selectedId && findItem(preset, selectedId)) return selectedId;
      const warnNode = preset.nodes.find((n) => getNodeStd(n).status === "warn");
      selectedId = (warnNode || preset.outcome || preset.nodes[0]).id;
      return selectedId;
    }

    function getSummary() {
      const preset = getPreset();
      const selId = ensureSelected(preset);
      const selNode = findItem(preset, selId) || preset.nodes[0];
      const isWarn = currentMode === "warn";
      const warnCount = currentMode === "empty"
        ? 0
        : preset.nodes.filter((n) => getNodeStd(n).status === "warn").length;
      return {
        preset: currentPresetKey,
        kind: preset.kind,
        standard: currentStandard,
        mode: currentMode,
        selectedNodeId: selId,
        selectedNode: selNode ? {
          id: selNode.id,
          isOutcome: Boolean(selNode.isOutcome),
          nameEx: selNode.nameEx,
          nameAbs: selNode.nameAbs,
          recAnalysis: selNode.recAnalysis || "time",
          canRecurse: Boolean(selNode.canRecurse),
          recursePreset: selNode.recursePreset || null,
          recordsCount: isWarn ? selNode.recordsWarn : selNode.recordsNormal,
          valDisplay: isWarn ? (selNode.valWarnDisplay || selNode.valWarn) : selNode.valNormal,
          status: currentMode === "empty" ? "neutral" : getNodeStd(selNode).status
        } : null,
        warnCount: warnCount
      };
    }

    function renderGauge(std, isEmpty, stdShort) {
      const dotCls = std.status === "warn"
        ? "an-ls-gauge__dot an-ls-gauge__dot--warn"
        : std.status === "ok"
          ? "an-ls-gauge__dot an-ls-gauge__dot--ok"
          : "an-ls-gauge__dot";
      return (
        '<div class="an-ls-gauge">' +
          '<div class="an-ls-gauge__track" aria-hidden="true">' +
            '<span class="an-ls-gauge__tick" style="left:' + std.tick + '%;"></span>' +
            (isEmpty ? "" : '<span class="' + dotCls + '" style="left:' + std.pos + '%;"></span>') +
          "</div>" +
          '<div class="an-ls-gauge__meta">' +
            '<span><span class="an-ls-std-tag">' + stdShort + "</span>" + std.ref + "</span>" +
            '<span class="an-ls-diff' + (isEmpty ? "" : (std.status === "warn" ? " an-ls-diff--warn" : (std.status === "ok" ? " an-ls-diff--ok" : ""))) + '">' +
              (isEmpty ? "—" : std.diff) +
            "</span>" +
          "</div>" +
        "</div>"
      );
    }

    function render() {
      const preset = getPreset();
      const isAbs = currentViewMode === "abstract";
      const isWarn = currentMode === "warn";
      const isStale = currentMode === "stale";
      const isEmpty = currentMode === "empty";
      const stdMeta = STANDARD_META[currentStandard];
      const selId = ensureSelected(preset);
      const warnCount = isEmpty ? 0 : preset.nodes.filter((n) => getNodeStd(n).status === "warn").length;

      /* 1. 头部：客观信息 + 三类判断标准分段器 */
      const stdSegHtml = Object.keys(STANDARD_META)
        .map((k) => {
          const m = STANDARD_META[k];
          return (
            '<button type="button" class="an-ls-seg-btn" data-std="' + k + '" title="' + m.tip + '" aria-pressed="' + (k === currentStandard ? "true" : "false") + '">' +
              (isAbs ? m.labelAbs : m.labelEx) +
            "</button>"
          );
        })
        .join("");

      const countChip = isEmpty
        ? '<span class="an-ls-chip">待数据注入</span>'
        : warnCount > 0
          ? '<span class="an-ls-chip an-ls-chip--warn">' + warnCount + " 项偏离</span>"
          : "";

      /* 2. 中段骨架：结果节点（仅 math / qualitative，支持选中下钻）+ 过程节点 */
      let outcomeHtml = "";
      if (preset.outcome) {
        const oStd = getNodeStd(preset.outcome);
        const oVal = isEmpty ? "—" : (isWarn ? preset.outcome.valWarn : preset.outcome.valNormal);
        const oStatus = isEmpty ? "neutral" : oStd.status;
        const oSel = !isEmpty && preset.outcome.id === selId;
        const connHtml = preset.kind === "math"
          ? '<div class="an-ls-conn"><span class="an-ls-op an-ls-op--eq" aria-hidden="true">=</span></div>'
          : '<div class="an-ls-conn"><span class="an-ls-op an-ls-op--qual" title="定性相关驱动（非算术等式）" aria-hidden="true">←</span></div>';

        outcomeHtml =
          '<button type="button" class="an-ls-outcome" data-node="' + preset.outcome.id + '" ' +
            'data-status="' + oStatus + '" ' +
            'data-empty="' + (isEmpty ? "true" : "false") + '" ' +
            'aria-pressed="' + (oSel ? "true" : "false") + '">' +
            '<div class="an-ls-node__top">' +
              '<span class="an-ls-tip-anchor">' +
                '<span class="an-ls-name">' + (isAbs ? preset.outcome.nameAbs : preset.outcome.nameEx) + "</span>" +
                '<span class="an-ls-tip" role="tooltip">' + (isAbs ? preset.outcome.tipAbs : preset.outcome.tipEx) + "</span>" +
              "</span>" +
              '<span class="an-ls-status' + (oStatus === "warn" ? " an-ls-status--warn" : (oStatus === "ok" ? " an-ls-status--ok" : "")) + '">' +
                statusLabel(oStatus, isEmpty) +
              "</span>" +
            "</div>" +
            '<div class="an-ls-val-row">' +
              '<span class="an-ls-val an-ls-val--outcome' + (isEmpty ? " an-ls-val--empty" : (oStatus === "warn" ? " an-ls-val--warn" : "")) + '">' + oVal + "</span>" +
            "</div>" +
            renderGauge(oStd, isEmpty, stdMeta.short) +
          "</button>" +
          connHtml;
      }

      const nodesHtml = preset.nodes
        .map((n, idx) => {
          const nStd = getNodeStd(n);
          const nStatus = isEmpty ? "neutral" : nStd.status;
          const isSel = !isEmpty && n.id === selId;
          const nVal = isEmpty ? "—" : (isWarn ? n.valWarn : n.valNormal);

          let connHtml = "";
          if (idx > 0) {
            if (preset.kind === "math") {
              const op = isWarn ? n.opWarn : n.opNormal;
              connHtml =
                '<div class="an-ls-conn">' +
                  '<span class="an-ls-op' + (op === "−" ? " an-ls-op--minus" : "") + '" aria-hidden="true">' + op + "</span>" +
                "</div>";
            } else if (preset.kind === "qualitative") {
              connHtml =
                '<div class="an-ls-conn">' +
                  '<span class="an-ls-op an-ls-op--dot" aria-hidden="true">·</span>' +
                "</div>";
            } else if (preset.kind === "process") {
              const rate = isEmpty ? "—" : (isWarn ? n.rateBeforeWarn : n.rateBeforeNormal);
              connHtml =
                '<div class="an-ls-conn">' +
                  '<div class="an-ls-rate">' +
                    '<span class="an-ls-rate__pct' + (nStatus === "warn" ? " an-ls-rate__pct--warn" : "") + '">' + rate + "</span>" +
                    '<span class="an-ls-rate__arrow" aria-hidden="true">→</span>' +
                  "</div>" +
                "</div>";
            }
          }

          return (
            connHtml +
            '<button type="button" class="an-ls-node" data-node="' + n.id + '" ' +
              'data-status="' + nStatus + '" ' +
              'data-empty="' + (isEmpty ? "true" : "false") + '" ' +
              'aria-pressed="' + (isSel ? "true" : "false") + '">' +
              '<div class="an-ls-node__top">' +
                '<span class="an-ls-tip-anchor">' +
                  '<span class="an-ls-name">' + (isAbs ? n.nameAbs : n.nameEx) + "</span>" +
                  '<span class="an-ls-tip" role="tooltip">' + (isAbs ? n.tipAbs : n.tipEx) + "</span>" +
                "</span>" +
                '<span class="an-ls-status' + (nStatus === "warn" ? " an-ls-status--warn" : (nStatus === "ok" ? " an-ls-status--ok" : "")) + '">' +
                  statusLabel(nStatus, isEmpty) +
                "</span>" +
              "</div>" +
              '<div class="an-ls-val-row">' +
                '<span class="an-ls-val' + (isEmpty ? " an-ls-val--empty" : (nStatus === "warn" ? " an-ls-val--warn" : "")) + '">' + nVal + "</span>" +
              "</div>" +
              renderGauge(nStd, isEmpty, stdMeta.short) +
            "</button>"
          );
        })
        .join("");

      /* 3. 仅严格数学模式展示客观构成占比条（选中最左侧总结果项时全段高亮） */
      const isOutcomeSelected = Boolean(preset.outcome && selId === preset.outcome.id);
      let shareHtml = "";
      if (preset.kind === "math") {
        const segs = isEmpty
          ? '<div class="an-ls-share__seg an-ls-share__seg--dim" style="width:100%;"></div>'
          : preset.nodes
              .map((n) => {
                const st = getNodeStd(n).status;
                const w = isWarn ? n.shareWarn : n.shareNormal;
                const cls = st === "ok" ? "an-ls-share__seg an-ls-share__seg--ok" : (st === "warn" ? "an-ls-share__seg an-ls-share__seg--warn" : "an-ls-share__seg");
                return '<div class="' + cls + (isOutcomeSelected || n.id === selId ? "" : " an-ls-share__seg--dim") + '" style="width:' + w + '%;"></div>';
              })
              .join("");
        shareHtml =
          '<div class="an-ls-share">' +
            "<span>构成占比</span>" +
            '<div class="an-ls-share__track" aria-hidden="true">' + segs + "</div>" +
          "</div>";
      }

      /* 4. 底部交棒条：默认在一级总装态隐藏（避免与下方唯一分析工具栏重复）；仅在冷启动空态或显式开启（单组件演示/二级下拆）时展示，且绝不复述上方卡片数值 */
      const activeNode = findItem(preset, selId) || preset.nodes[0];
      const activeStd = getNodeStd(activeNode);
      const activeStatus = isEmpty ? "neutral" : activeStd.status;
      const activeRecCount = isWarn ? activeNode.recordsWarn : activeNode.recordsNormal;

      let handoffHtml = "";
      if (isEmpty) {
        handoffHtml =
          '<div class="an-ls-handoff" data-status="neutral">' +
            '<div class="an-ls-handoff__fact">' +
              "<strong>冷启动骨架就绪</strong>" +
              "<span>·</span>" +
              "<span>逻辑结构与三类判断标准已配置，录入首笔业务数据后自动定位偏离项</span>" +
            "</div>" +
            '<button type="button" class="an-ls-ev-btn" data-role="empty-act">' +
              (isAbs ? "去 06 录入首笔数据 ↗" : "去台账录入首笔记录 ↗") +
            "</button>" +
          "</div>";
      } else if (showHandoff) {
        const methodsHtml = ANALYSIS_METHODS.map((m) => {
          const isRec = m.key === activeNode.recAnalysis;
          const isAct = m.key === activeAnalysisKey;
          const disabledDown = m.key === "down" && !activeNode.canRecurse && level === 2;
          if (disabledDown) return "";
          return (
            '<button type="button" class="an-ls-act' +
              (isAct ? " an-ls-act--active" : (isRec ? " an-ls-act--rec" : "")) +
              '" data-analyze="' + m.key + '">' +
              "<span>" + (isAbs ? m.labelAbs : m.labelEx) + "</span>" +
              (isRec ? '<span class="an-ls-act__badge">优先</span>' : "") +
            "</button>"
          );
        }).join("");

        handoffHtml =
          '<div class="an-ls-handoff" data-status="' + activeStatus + '">' +
            '<div class="an-ls-handoff__fact">' +
              "<strong>" + (isAbs ? activeNode.nameAbs : activeNode.nameEx) + "</strong>" +
            "</div>" +
            '<div class="an-ls-handoff__actions">' +
              methodsHtml +
              '<button type="button" class="an-ls-ev-btn" data-role="evidence-btn">' +
                "原始记录 (" + activeRecCount + ") ↗" +
              "</button>" +
            "</div>" +
          "</div>";
      }

      container.innerHTML =
        '<section class="an-ls" data-level="' + level + '" data-stale="' + (isStale ? "true" : "false") + '" aria-label="02 主逻辑骨架与判断标准">' +
          '<div class="an-ls-head">' +
            '<div class="an-ls-head__left">' +
              (level === 2 ? '<span class="an-ls-chip an-ls-chip--level">二级下拆</span>' : "") +
              '<h2 class="an-ls-title">' + (isAbs ? preset.titleAbs : preset.titleEx) + "</h2>" +
              (isAbs ? '<span class="an-ls-chip">' + preset.kindAbs + "</span>" : "") +
              countChip +
              (isStale ? '<span class="an-ls-chip an-ls-chip--warn">截至 11-26 · 非最新</span>' : "") +
            "</div>" +
            '<div class="an-ls-std-wrap">' +
              '<span class="an-ls-std-label">标准</span>' +
              '<div class="an-ls-seg" role="group" aria-label="切换判断标准来源">' + stdSegHtml + "</div>" +
            "</div>" +
          "</div>" +
          '<div class="an-ls-stage">' +
            outcomeHtml +
            '<div class="an-ls-nodes">' + nodesHtml + "</div>" +
          "</div>" +
          shareHtml +
          handoffHtml +
        "</section>";

      /* 绑定事件 */
      container.querySelectorAll(".an-ls-seg-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const nextStd = btn.getAttribute("data-std");
          if (!nextStd || nextStd === currentStandard) return;
          currentStandard = nextStd;
          render();
          if (typeof opts.onStandardChange === "function") {
            opts.onStandardChange(currentStandard, getSummary());
          }
        });
      });

      container.querySelectorAll(".an-ls-node, .an-ls-outcome").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (isEmpty) return;
          const nid = btn.getAttribute("data-node");
          if (!nid || nid === selectedId) return;
          selectedId = nid;
          activeAnalysisKey = null;
          render();
          const nObj = findItem(getPreset(), selectedId);
          if (typeof opts.onNodeSelect === "function") {
            opts.onNodeSelect(nObj, getSummary());
          }
        });
      });

      container.querySelectorAll(".an-ls-act").forEach((btn) => {
        btn.addEventListener("click", () => {
          const mKey = btn.getAttribute("data-analyze");
          activeAnalysisKey = mKey;
          render();
          const nObj = findItem(getPreset(), selectedId);
          if (typeof opts.onAnalyze === "function") {
            opts.onAnalyze(mKey, nObj, getSummary());
          }
        });
      });

      const evBtn = container.querySelector('[data-role="evidence-btn"]');
      if (evBtn) {
        evBtn.addEventListener("click", () => {
          const nObj = findItem(getPreset(), selectedId);
          if (typeof opts.onOpenEvidence === "function") {
            opts.onOpenEvidence(nObj, getSummary());
          }
        });
      }

      const emptyBtn = container.querySelector('[data-role="empty-act"]');
      if (emptyBtn) {
        emptyBtn.addEventListener("click", () => {
          if (typeof opts.onEmptyAction === "function") opts.onEmptyAction(getSummary());
        });
      }
    }

    render();

    return {
      setPreset(presetKey) {
        if (!PRESETS[presetKey]) return;
        currentPresetKey = presetKey;
        selectedId = null;
        activeAnalysisKey = null;
        render();
      },
      setStandard(stdKey) {
        if (!STANDARD_META[stdKey]) return;
        currentStandard = stdKey;
        render();
      },
      setMode(mode) {
        currentMode = mode;
        selectedId = null;
        activeAnalysisKey = null;
        render();
      },
      setViewMode(mode) {
        currentViewMode = mode;
        render();
      },
      setActiveAnalysis(key) {
        activeAnalysisKey = key;
        render();
      },
      getSummary,
      destroy() {
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.analyticsLogicSpine = { mount };
})();

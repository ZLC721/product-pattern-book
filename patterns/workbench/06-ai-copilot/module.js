/* 06 随行日复盘 × AI 审稿导师（Obsidian Full-Width Review & AI Critique Dock）· 单一事实源
 * 暴露：window.PPBModules.aiCopilot.mount(container, options)
 * 向下兼容 app.html 既有接口：
 *   logEvent / setActivePage / setContextMode / setViewMode / notifySystemEvent / runAgent / openReview
 * 核心闭环：
 * 1. 常态与上方主窗口严格 100% 左右齐平，去掉无意义的底部极小流水条；
 * 2. 清晰 3 步改论文闭环：
 *    ① 左栏记录/直接编辑今日判断 → ② 右栏 AI 红笔批注（内部规则/数据依据 + 外部主线热点依据）并支持「采纳并修订原稿」
 *    → ③ 基于最新修订稿一键生成「内部复盘稿」与「公众号脱敏稿」（支持微调复制）→ 真实归档至「历史复盘库」（localStorage 持久化，随时按日期查阅）。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const ARCHIVE_KEY = "ppb_daily_reviews_v1";

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function nowHHMM() {
    const d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  const DEFAULT_ARCHIVES = [
    {
      id: "rev-2026-11-30",
      date: "2026-11-30",
      title: "11 月末结余切分落地 · 账本 C 永续红利稳步增厚",
      tags: ["资金台账", "策略 A", "按规执行"],
      internal: "【个人投资日复盘 · 2026-11-30（内部存档）】\n\n一、当日事实\n- 场外结余注入 ¥20,000，按 60/25/15 切分入账（A ¥12,000 / B ¥5,000 / C ¥3,000）。\n\n二、判断与总结\n- 账本 C 单向阀机制有效隔离了进攻波动，心态明显更稳；明日月初首个交易日按策略 A 趋势划分名单执行定投，不提前抢跑。",
      wechat: "【投资日记 · 11月30日】把进攻和防御的钱分袋装，心态稳了一半\n\n月底照例做完结余分配，把新增资金按既定比例拆进三个独立账本——进攻的归进攻，永续收息的只进不出。看似多了一道机械手续，实则彻底切断了「行情一热就把防御钱挪去追高」的冲动。\n\n（个人投资框架记录，不构成投资建议。）"
    },
    {
      id: "rev-2026-11-28",
      date: "2026-11-28",
      title: "银行 / 央企红利缩量整固 · 耐心等待月初定投窗口",
      tags: ["策略 A", "情绪克制"],
      internal: "【个人投资日复盘 · 2026-11-28（内部存档）】\n\n一、当日事实\n- 策略 A 在手 5 只 ETF 均在趋势上行区间内，未触发任何风控预警。\n\n二、判断与总结\n- 盘中一度想把留待 12 月初的现金提前买入银行 ETF，经 AI 纪律提醒后按住手，严格等到月初首个交易日统一执行。",
      wechat: "【投资日记 · 11月28日】交易里最难的动作，往往是“什么都不做”\n\n手里有闲钱、看好的方向刚好微调，最容易忍不住提前出手。今天对着自己的规则复核了一遍：既然定的是月初首个交易日统一调仓，那就把这几天的手绑住，少一次临场发挥，就少一次情绪噪音。\n\n（个人投资框架记录，不构成投资建议。）"
    },
    {
      id: "rev-2026-11-12",
      date: "2026-11-12",
      title: "日经 ETF 触发 −10% 移动风控 · 复盘延迟卖出教训",
      tags: ["策略 A", "风控复盘", "执行摩擦"],
      internal: "【个人投资日复盘 · 2026-11-12（内部存档）】\n\n一、当日事实\n- 日经 (513880) 跌破 −10% 移动风控线，因盘中忙碌延至次日早盘卖出，产生约 −0.4% 执行摩擦。\n\n二、改进措施\n- 已在系统设置新增盘中风控预警提醒，后续触发红线一律收盘前完成处理。",
      wechat: "【投资日记 · 11月12日】一次晚了半天的止损，值一堂纪律课\n\n回过头看，触发风控线果断离场帮组合挡住了后续更大的回调，唯一美中不足是盘中忙碌慢了半拍，多付了点滑点学费。好系统不怕犯错，怕的是不把教训写进下一次的提醒机制里。\n\n（个人投资框架记录，不构成投资建议。）"
    }
  ];

  function loadArchives() {
    try {
      const raw = window.localStorage.getItem(ARCHIVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch (_) {}
    return DEFAULT_ARCHIVES.slice();
  }

  function saveArchives(list) {
    try { window.localStorage.setItem(ARCHIVE_KEY, JSON.stringify(list)); } catch (_) {}
  }

  function mount(container, options) {
    const opts = options || {};
    let viewMode = opts.viewMode || "example";
    let activePage = opts.activePage || { key: "workbench", label: "工作台", route: "/workbench" };

    let stageMode = null;       /* null | "review" | "archive" */
    let rightTab = "critique";  /* "critique" | "internal" | "wechat" */
    let editingNoteId = null;
    let appliedIds = {};        /* 已采纳的批注 key */
    let customInternal = null;  /* 用户手动微调后的内部稿 */
    let customWechat = null;    /* 用户手动微调后的公众号稿 */
    let archives = loadArchives();
    let selectedArchId = archives[0] ? archives[0].id : null;
    let archTab = "internal";   /* 历史详情查看: "internal" | "wechat" */
    let flashTimer = null;
    let tipMsg = "";

    const facts = [
      { id: "f1", tag: "策略 A · 风控", text: "批次「2026-10-家电」现价 1.372 跌破 −10% 移动风控线（1.388，破线 −1.2%）。", checked: true },
      { id: "f2", tag: "策略 B · 多信号", text: "同日触发 2 只突破候选（光模块龙头甲 / 算力配套乙），待结合主线热度择优。", checked: true },
      { id: "f3", tag: "账户水位", text: "全盘当前仓位 68%，年度累计 +16.8%（超额 α +8.2%，最大回撤 −6.0%）。", checked: true }
    ];

    const notes = [
      {
        id: "n1", time: "15:08", page: "工作台", revised: false,
        text: "家电跌破 −10% 风控线了，但感觉今天跌得有点急，想多拿两天等反抽再走。"
      },
      {
        id: "n2", time: "15:14", page: "策略 B", revised: false,
        text: "策略 B 今天同时出两只突破票，拿不准买哪只，想看看谁更贴近当前市场主线热点。"
      }
    ];

    container.innerHTML =
      '<section data-role="dock" class="ai-dock" data-expanded="false" aria-label="随行日复盘与 AI 审稿导师">' +
        '<div class="ai-dock-shell">' +
          '<form data-role="form" class="ai-bar">' +
            '<button type="button" data-role="open-review" class="ai-review-pill" title="展开今日随行复盘与 AI 审稿台">' +
              '<span class="ai-review-dot" aria-hidden="true"></span>' +
              '<span data-role="review-pill-label">今日复盘 · 2 条笔记</span>' +
            "</button>" +
            '<button type="button" data-role="open-archive" class="ai-archive-pill" aria-pressed="false" title="查看已归档的历史日复盘与公众号成稿">' +
              '<span data-role="archive-pill-label">历史复盘 (3)</span>' +
            "</button>" +
            '<span class="ai-bar__sep" aria-hidden="true"></span>' +
            '<svg class="ai-spark" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8l1.4 3.8L13.2 7l-3.8 1.4L8 12.2 6.6 8.4 2.8 7l3.8-1.4L8 1.8z"/><path d="M12.8 11.2l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5.5-1.3z"/></svg>' +
            '<input data-role="input" class="ai-input" type="text" autocomplete="off" placeholder="边看主窗边记今日判断（如：家电破线想等反抽 / 策略 B 同日两只帮查外部主线热点）…" />' +
            '<span data-role="flash" class="ai-flash"></span>' +
            '<button type="button" data-role="add-note" class="ai-note-btn">+ 记草稿</button>' +
            '<button type="submit" class="ai-send">✦ AI 审稿</button>' +
          "</form>" +
          '<div data-role="stage" class="ai-stage" hidden></div>' +
        "</div>" +
      "</section>";

    const q = (r) => container.querySelector('[data-role="' + r + '"]');

    function flash(msg) {
      const el = q("flash");
      if (!el) return;
      el.textContent = msg;
      el.classList.add("is-show");
      if (flashTimer) window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => el.classList.remove("is-show"), 2600);
    }

    function invalidateDrafts() {
      customInternal = null;
      customWechat = null;
    }

    function updateHeaderPills() {
      q("dock").setAttribute("data-expanded", stageMode ? "true" : "false");
      q("review-pill-label").textContent = stageMode === "review"
        ? "收起审稿台 ▾"
        : "今日复盘 · " + notes.length + " 条笔记";
      q("archive-pill-label").textContent = "历史复盘 (" + archives.length + ")";
      q("open-archive").setAttribute("aria-pressed", stageMode === "archive" ? "true" : "false");
    }

    /* 动态生成 AI 导师红笔批注（每条可一键「采纳并修订左栏原稿」） */
    function buildCritiques() {
      const list = [];
      const n1 = notes.find((n) => n.id === "n1") || notes.find((n) => /家电|风控|反抽|止损|清仓/.test(n.text));
      const n2 = notes.find((n) => n.id === "n2") || notes.find((n) => /策略 B|突破|热点|主线|两只/.test(n.text));

      if (n1) {
        list.push({
          key: "c-risk",
          targetNoteId: n1.id,
          kind: "in",
          badge: "纪律质询 · 内部依据",
          quote: "针对笔记：「" + n1.text.slice(0, 22) + (n1.text.length > 22 ? "…" : "") + "」",
          body: "「多拿两天等反抽」与你顶部原则「规则之外不伸手」直接冲突，建议修订为严格按风控线执行清仓。",
          evidence: "<strong>内部依据：</strong>批次 2026-10-家电 现价 1.372 已破 −10% 移动风控线（1.388）。历史 5 次严格按规清仓平均规避后续 <strong>−7.4%</strong> 下跌。",
          revisedText: "家电（2026-10-家电）已跌破 −10% 移动风控线（1.372 < 1.388），放弃「等反抽」幻想，严格按规则执行清仓以守住组合回撤底线。"
        });
      }

      if (n2) {
        list.push({
          key: "c-hot",
          targetNoteId: n2.id,
          kind: "out",
          badge: "主线热点 · 外部依据",
          quote: "针对笔记：「" + n2.text.slice(0, 22) + (n2.text.length > 22 ? "…" : "") + "」",
          body: "结合外部板块成交热度与公告排雷，建议优先锁定 AI 算力主线辨识度更高的龙头甲，剔除下周临近解禁的候选乙。",
          evidence: "<strong>外部依据：</strong>① AI 算力光模块位居近 5 日两市成交热度与机构调研 Top 2；② 龙头甲近 3 日机构净流入居前，候选乙下周存在小额限售解禁干扰。",
          revisedText: "策略 B 同日两只突破信号，经对比外部主线热度与筹码排雷：优先选择 AI 算力光模块主线龙头甲（近 5 日热度 Top 2、机构净流入），放弃下周存在解禁窗口的候选乙。"
        });
      }

      notes.filter((n) => n.id !== (n1 && n1.id) && n.id !== (n2 && n2.id)).forEach((cn) => {
        list.push({
          key: "c-" + cn.id,
          targetNoteId: cn.id,
          kind: "edit",
          badge: "新增判断 · 逻辑补全",
          quote: "针对笔记：「" + cn.text.slice(0, 22) + (cn.text.length > 22 ? "…" : "") + "」",
          body: "已纳入今日复盘。建议补上一句明确的「证伪条件」，方便后续在策略评估中客观检验这次主观判断力。",
          evidence: "<strong>梳理提示：</strong>写清「若 ___ 则证明判断正确；若 ___ 则回到规则机械执行」。",
          revisedText: cn.text + "（验证/证伪线：若后续 5 个交易日走势背离预期，立刻无条件回归原定规则执行。）"
        });
      });

      return list;
    }

    function generateInternalDraft() {
      const checkedFacts = facts.filter((f) => f.checked);
      return [
        "【个人投资日复盘 · 2026-12-01（内部存档）】",
        "",
        "一、当日系统事实",
        ...checkedFacts.map((f, i) => (i + 1) + ". [" + f.tag + "] " + f.text),
        "",
        "二、经 AI 审稿修订后的当日判断与行动",
        ...notes.map((n, i) => (i + 1) + ". " + n.text + (n.revised ? " [已按审稿依据修订]" : "")),
        "",
        "三、明日纪律约束",
        "- 盘中严格按上述结论执行，不临时改动仓位与止损线；全盘维持 68% 稳健水位。"
      ].join("\n");
    }

    function generateWechatDraft() {
      const noteSummaries = notes.map((n, i) =>
        (i + 1) + "）" + n.text
          .replace(/（2026-\d+-[^）]+）/g, "")
          .replace(/2026-\d+-[^\s）)]+/g, "某跟踪批次")
          .replace(/（\d+\.\d+\s*<\s*\d+\.\d+）/g, "")
          .replace(/\b\d+\.\d{2,3}\b/g, "预设参考位")
      );
      return [
        "【投资日记 · 12月1日】慢即是快：用规则兜住下限，用客观依据做选择",
        "",
        "今天收盘把系统里的持仓与信号过了一遍，把零散想法和内外部依据对齐后，定下两点核心判断：",
        "",
        ...noteSummaries,
        "",
        "复盘最大的价值，不是事后给自己找理由，而是在真正扣动扳机前，先拿规则和客观数据照一遍镜子。保持中性偏稳仓位，按表执行，其余交给时间。",
        "",
        "（注：个人投资框架与日复盘笔记，已脱敏处理，不构成任何投资建议。）"
      ].join("\n");
    }

    function renderReviewStage(stage) {
      const critiques = buildCritiques();
      const appliedCount = Object.keys(appliedIds).filter((k) => appliedIds[k]).length;
      const inDraftPhase = rightTab === "internal" || rightTab === "wechat";

      let rightBody = "";
      if (rightTab === "critique") {
        rightBody =
          '<div class="ai-critique-list">' +
            critiques.map((c) => {
              const isApplied = !!appliedIds[c.key];
              return (
                '<article class="ai-critique ai-critique--' + c.kind + (isApplied ? " is-applied" : "") + '">' +
                  '<div class="ai-critique__top">' +
                    '<span class="ai-critique__badge ai-critique__badge--' + c.kind + '">' + escapeHtml(c.badge) + "</span>" +
                    '<span class="ai-critique__quote">' + escapeHtml(c.quote) + "</span>" +
                  "</div>" +
                  '<div class="ai-critique__body">' + escapeHtml(c.body) + "</div>" +
                  '<div class="ai-critique__evidence">' + c.evidence + "</div>" +
                  '<div class="ai-critique__foot">' +
                    '<span class="ai-critique__suggest">建议修订：' + escapeHtml(c.revisedText) + "</span>" +
                    '<button type="button" class="ai-btn ' + (isApplied ? "" : "ai-btn--gold") + '" data-apply-crit="' + c.key + '">' +
                      (isApplied ? "✓ 已修订左栏笔记" : "采纳并修订笔记") +
                    "</button>" +
                  "</div>" +
                "</article>"
              );
            }).join("") +
          "</div>" +
          '<div class="ai-next-bar">' +
            "<span>已采纳 <strong>" + appliedCount + " / " + critiques.length + "</strong> 条审稿意见（左栏笔记也可随时手动点「编辑」微调）</span>" +
            '<button type="button" class="ai-btn ai-btn--primary" data-go-draft="internal">基于最新笔记生成终稿 →</button>' +
          "</div>";
      } else {
        const isWechat = rightTab === "wechat";
        const draftVal = isWechat
          ? (customWechat !== null ? customWechat : generateWechatDraft())
          : (customInternal !== null ? customInternal : generateInternalDraft());
        rightBody =
          '<textarea class="ai-draft-textarea" data-draft-editor="' + rightTab + '">' + escapeHtml(draftVal) + "</textarea>" +
          '<div class="ai-draft-foot">' +
            "<span>" + (isWechat ? "已自动脱敏 · 可直接手动润色后复制发文" : "基于左栏最新修订笔记生成 · 归档后可在「历史复盘」随时翻阅") + "</span>" +
            '<div style="display:inline-flex;gap:8px;align-items:center;">' +
              (tipMsg ? '<span style="color:var(--success);font-weight:600;">' + escapeHtml(tipMsg) + "</span>" : "") +
              '<button type="button" class="ai-btn" data-regen-draft="1">按左栏重新生成</button>' +
              '<button type="button" class="ai-btn" data-copy-draft="1">' + (isWechat ? "复制公众号稿" : "复制 Markdown") + "</button>" +
              '<button type="button" class="ai-btn ai-btn--primary" data-save-archive="1">归档至历史复盘库</button>' +
            "</div>" +
          "</div>";
      }

      stage.innerHTML =
        '<div class="ai-stage__head">' +
          '<div class="ai-stage__left">' +
            '<div class="ai-flow">' +
              '<span class="ai-flow-step is-done" data-flow="note">① 记录/修改笔记</span>' +
              '<span class="ai-flow-arrow">→</span>' +
              '<span class="ai-flow-step ' + (!inDraftPhase ? "is-active" : "is-done") + '" data-flow="critique">② AI 红笔审稿与采纳</span>' +
              '<span class="ai-flow-arrow">→</span>' +
              '<span class="ai-flow-step ' + (inDraftPhase ? "is-active" : "") + '" data-flow="draft">③ 生成双版终稿并归档</span>' +
            "</div>" +
            '<span class="ai-source-pill ai-source-pill--in">✓ 内部：原则/持仓/风控</span>' +
            '<span class="ai-source-pill ai-source-pill--out">✓ 外部：主线热点/排雷</span>' +
          "</div>" +
          '<div class="ai-stage__ops">' +
            '<button type="button" class="ai-btn" data-switch-mode="archive">查看历史复盘 (' + archives.length + ")</button>" +
            '<button type="button" class="ai-btn" data-close-stage="1">收起 ✕</button>' +
          "</div>" +
        "</div>" +

        '<div class="ai-workbench">' +
          /* 左栏：今日原稿（永远可编辑） */
          '<div class="ai-col">' +
            '<div class="ai-col__head">' +
              '<span class="ai-col__title">① 你的今日原稿（支持直接修改）</span>' +
              '<span class="ai-col__sub">改完后右栏终稿实时同步</span>' +
            "</div>" +
            '<div class="ai-col__body">' +
              '<div class="ai-sec-label"><span>系统捕获今日事实（勾选纳入复盘）</span><span>' + facts.filter((f) => f.checked).length + " / " + facts.length + "</span></div>" +
              '<div class="ai-fact-list">' +
                facts.map((f) =>
                  '<label class="ai-fact-item">' +
                    '<input type="checkbox" data-fact-id="' + f.id + '"' + (f.checked ? " checked" : "") + " />" +
                    '<span><span class="ai-fact-tag">' + escapeHtml(f.tag) + "</span>" + escapeHtml(f.text) + "</span>" +
                  "</label>"
                ).join("") +
              "</div>" +
              '<div class="ai-sec-label" style="margin-top:4px;"><span>你的判断笔记（点「编辑」或采纳右栏批注即可修订）</span><span>' + notes.length + " 条</span></div>" +
              '<div class="ai-note-list">' +
                notes.map((n) => {
                  if (editingNoteId === n.id) {
                    return (
                      '<div class="ai-note-item">' +
                        '<textarea class="ai-note-editor" data-note-textarea="' + n.id + '">' + escapeHtml(n.text) + "</textarea>" +
                        '<div style="display:flex;justify-content:flex-end;gap:6px;">' +
                          '<button type="button" class="ai-btn" data-cancel-edit="1">取消</button>' +
                          '<button type="button" class="ai-btn ai-btn--primary" data-save-edit="' + n.id + '">保存修改</button>' +
                        "</div>" +
                      "</div>"
                    );
                  }
                  return (
                    '<div class="ai-note-item' + (n.revised ? " is-revised" : "") + '">' +
                      '<div class="ai-note-top">' +
                        "<span>" + escapeHtml(n.text) + "</span>" +
                        '<div class="ai-note-ops">' +
                          '<button type="button" class="ai-mini-btn" data-edit-note="' + n.id + '">编辑</button>' +
                          '<button type="button" class="ai-mini-btn ai-mini-btn--del" data-del-note="' + n.id + '" title="删除">✕</button>' +
                        "</div>" +
                      "</div>" +
                      '<div class="ai-note-meta">' +
                        "<span>" + n.time + " · 记于「" + escapeHtml(n.page) + "」</span>" +
                        (n.revised ? '<span class="ai-revised-tag">✓ 已修订</span>' : "") +
                      "</div>" +
                    "</div>"
                  );
                }).join("") +
              "</div>" +
            "</div>" +
          "</div>" +

          /* 右栏：② 红笔批注 → ③ 双版终稿 */
          '<div class="ai-col">' +
            '<div class="ai-col__head">' +
              '<span class="ai-col__title">' + (inDraftPhase ? "③ 终稿微调与归档" : "② AI 红笔批注（改论文模式）") + "</span>" +
              '<div class="ai-tabs" role="tablist">' +
                '<button type="button" class="ai-tab" role="tab" data-rtab="critique" aria-selected="' + (rightTab === "critique") + '">红笔批注 (' + critiques.length + ")</button>" +
                '<button type="button" class="ai-tab" role="tab" data-rtab="internal" aria-selected="' + (rightTab === "internal") + '">内部复盘稿</button>' +
                '<button type="button" class="ai-tab" role="tab" data-rtab="wechat" aria-selected="' + (rightTab === "wechat") + '">公众号脱敏稿</button>' +
              "</div>" +
            "</div>" +
            '<div class="ai-col__body">' + rightBody + "</div>" +
          "</div>" +
        "</div>";

      /* 事件绑定 */
      stage.querySelector("[data-close-stage]").addEventListener("click", () => { stageMode = null; renderStage(); });
      stage.querySelector("[data-switch-mode]").addEventListener("click", () => { stageMode = "archive"; renderStage(); });
      stage.querySelectorAll("[data-flow]").forEach((el) => {
        el.addEventListener("click", () => {
          if (el.dataset.flow === "critique") { rightTab = "critique"; renderStage(); }
          if (el.dataset.flow === "draft") { rightTab = "internal"; renderStage(); }
        });
      });
      stage.querySelectorAll("[data-rtab]").forEach((btn) => {
        btn.addEventListener("click", () => { rightTab = btn.dataset.rtab; tipMsg = ""; renderStage(); });
      });
      stage.querySelectorAll("[data-fact-id]").forEach((cb) => {
        cb.addEventListener("change", () => {
          const item = facts.find((f) => f.id === cb.dataset.factId);
          if (item) { item.checked = cb.checked; invalidateDrafts(); }
          renderStage();
        });
      });
      stage.querySelectorAll("[data-edit-note]").forEach((btn) => {
        btn.addEventListener("click", () => { editingNoteId = btn.dataset.editNote; renderStage(); });
      });
      stage.querySelectorAll("[data-cancel-edit]").forEach((btn) => {
        btn.addEventListener("click", () => { editingNoteId = null; renderStage(); });
      });
      stage.querySelectorAll("[data-save-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.saveEdit;
          const ta = stage.querySelector('[data-note-textarea="' + id + '"]');
          const item = notes.find((n) => n.id === id);
          if (item && ta && ta.value.trim()) {
            item.text = ta.value.trim();
            item.revised = true;
            invalidateDrafts();
            flash("已保存笔记修改");
          }
          editingNoteId = null;
          renderStage();
        });
      });
      stage.querySelectorAll("[data-del-note]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = notes.findIndex((n) => n.id === btn.dataset.delNote);
          if (idx >= 0) { notes.splice(idx, 1); invalidateDrafts(); }
          renderStage();
        });
      });
      stage.querySelectorAll("[data-apply-crit]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const crit = critiques.find((c) => c.key === btn.dataset.applyCrit);
          if (!crit) return;
          const target = notes.find((n) => n.id === crit.targetNoteId);
          if (target) {
            target.text = crit.revisedText;
            target.revised = true;
            appliedIds[crit.key] = true;
            invalidateDrafts();
            flash("已采纳批注并修订左栏笔记");
            renderStage();
          }
        });
      });
      const goDraft = stage.querySelector("[data-go-draft]");
      if (goDraft) {
        goDraft.addEventListener("click", () => {
          rightTab = goDraft.dataset.goDraft || "internal";
          tipMsg = "";
          renderStage();
        });
      }
      const draftEditor = stage.querySelector("[data-draft-editor]");
      if (draftEditor) {
        draftEditor.addEventListener("input", () => {
          if (draftEditor.dataset.draftEditor === "wechat") customWechat = draftEditor.value;
          else customInternal = draftEditor.value;
        });
      }
      const regenBtn = stage.querySelector("[data-regen-draft]");
      if (regenBtn) {
        regenBtn.addEventListener("click", () => {
          invalidateDrafts();
          tipMsg = "已按左栏最新笔记重新生成";
          renderStage();
        });
      }
      const copyBtn = stage.querySelector("[data-copy-draft]");
      if (copyBtn) {
        copyBtn.addEventListener("click", () => {
          const txt = rightTab === "wechat"
            ? (customWechat !== null ? customWechat : generateWechatDraft())
            : (customInternal !== null ? customInternal : generateInternalDraft());
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {});
          tipMsg = "已复制到剪贴板";
          renderStage();
        });
      }
      const saveArchBtn = stage.querySelector("[data-save-archive]");
      if (saveArchBtn) {
        saveArchBtn.addEventListener("click", () => {
          const intTxt = customInternal !== null ? customInternal : generateInternalDraft();
          const wxTxt = customWechat !== null ? customWechat : generateWechatDraft();
          const entry = {
            id: "rev-2026-12-01",
            date: "2026-12-01",
            title: "2026-12-01 日复盘 · 家电风控执行与策略 B 主线择优",
            tags: ["策略 A", "策略 B", "刚归档"],
            internal: intTxt,
            wechat: wxTxt
          };
          archives = [entry].concat(archives.filter((a) => a.id !== entry.id));
          saveArchives(archives);
          selectedArchId = entry.id;
          archTab = "internal";
          stageMode = "archive";
          flash("已归档至历史复盘库");
          renderStage();
          if (typeof opts.onExportToReview === "function") {
            opts.onExportToReview({ title: entry.title, text: intTxt });
          }
        });
      }
    }

    function renderArchiveStage(stage) {
      const active = archives.find((a) => a.id === selectedArchId) || archives[0];
      stage.innerHTML =
        '<div class="ai-stage__head">' +
          '<div class="ai-stage__left">' +
            '<strong style="font-size:14px;">历史复盘库（共 ' + archives.length + " 篇 · 浏览器本地持久化）</strong>" +
            '<span class="ai-source-pill ai-source-pill--in">每篇同步保存内部复盘稿与公众号脱敏稿</span>' +
          "</div>" +
          '<div class="ai-stage__ops">' +
            '<button type="button" class="ai-btn ai-btn--primary" data-back-today="1">← 返回今日审稿</button>' +
            '<button type="button" class="ai-btn" data-close-stage="1">收起 ✕</button>' +
          "</div>" +
        "</div>" +
        '<div class="ai-archive-grid">' +
          '<div class="ai-arch-list">' +
            archives.map((a) =>
              '<button type="button" class="ai-arch-item" data-arch-id="' + a.id + '" aria-selected="' + (active && active.id === a.id) + '">' +
                '<div class="ai-arch-item__top"><span>' + a.date + "</span><span>双版已存</span></div>" +
                '<div class="ai-arch-item__title">' + escapeHtml(a.title) + "</div>" +
                '<div class="ai-arch-item__tags">' + a.tags.map((t) => '<span class="ai-arch-tag">' + escapeHtml(t) + "</span>").join("") + "</div>" +
              "</button>"
            ).join("") +
          "</div>" +
          '<div class="ai-arch-detail">' +
            (active
              ? '<div class="ai-col__head">' +
                  '<span class="ai-col__title">' + escapeHtml(active.date + " · " + active.title) + "</span>" +
                  '<div style="display:inline-flex;align-items:center;gap:8px;">' +
                    '<div class="ai-tabs">' +
                      '<button type="button" class="ai-tab" data-atab="internal" aria-selected="' + (archTab === "internal") + '">内部复盘稿</button>' +
                      '<button type="button" class="ai-tab" data-atab="wechat" aria-selected="' + (archTab === "wechat") + '">公众号脱敏稿</button>' +
                    "</div>" +
                    '<button type="button" class="ai-btn" data-copy-arch="1">复制</button>' +
                  "</div>" +
                "</div>" +
                '<div class="ai-arch-body">' + escapeHtml(archTab === "wechat" ? active.wechat : active.internal) + "</div>"
              : '<div class="ai-arch-body">暂无已归档复盘。</div>') +
          "</div>" +
        "</div>";

      stage.querySelector("[data-close-stage]").addEventListener("click", () => { stageMode = null; renderStage(); });
      stage.querySelector("[data-back-today]").addEventListener("click", () => { stageMode = "review"; renderStage(); });
      stage.querySelectorAll("[data-arch-id]").forEach((btn) => {
        btn.addEventListener("click", () => { selectedArchId = btn.dataset.archId; renderStage(); });
      });
      stage.querySelectorAll("[data-atab]").forEach((btn) => {
        btn.addEventListener("click", () => { archTab = btn.dataset.atab; renderStage(); });
      });
      const copyArch = stage.querySelector("[data-copy-arch]");
      if (copyArch && active) {
        copyArch.addEventListener("click", () => {
          const txt = archTab === "wechat" ? active.wechat : active.internal;
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {});
          flash("已复制历史复盘内容");
        });
      }
    }

    function getScrollHost() {
      let el = container.parentElement;
      while (el && el !== document.body) {
        const oy = window.getComputedStyle(el).overflowY;
        if (oy === "auto" || oy === "scroll") return el;
        el = el.parentElement;
      }
      return null;
    }

    function renderStage() {
      const stage = q("stage");
      const scrollHost = getScrollHost();
      const prevHostTop = scrollHost ? scrollHost.scrollTop : null;
      const prevWinY = window.scrollY;

      updateHeaderPills();
      if (!stageMode) {
        stage.hidden = true;
        stage.innerHTML = "";
        if (scrollHost && prevHostTop !== null) scrollHost.scrollTop = prevHostTop;
        else window.scrollTo(window.scrollX, prevWinY);
        return;
      }
      stage.hidden = false;
      if (stageMode === "archive") renderArchiveStage(stage);
      else renderReviewStage(stage);

      /* 锁定滚轴基线，防止内部编辑/切签/采纳批注时引起上方工作台上下抖动 */
      if (scrollHost && prevHostTop !== null) scrollHost.scrollTop = prevHostTop;
      else window.scrollTo(window.scrollX, prevWinY);
    }

    function addNoteFromInput(openEditorAfter) {
      const input = q("input");
      const val = input.value.trim();
      if (val) {
        notes.push({
          id: "n-" + Date.now(),
          time: nowHHMM(),
          page: activePage.label,
          revised: false,
          text: val
        });
        input.value = "";
        invalidateDrafts();
        flash("已记入今日笔记 (" + notes.length + ")");
      }
      if (openEditorAfter) {
        stageMode = "review";
        rightTab = "critique";
        renderStage();
      } else {
        updateHeaderPills();
        if (stageMode === "review") renderStage();
      }
    }

    q("open-review").addEventListener("click", () => {
      stageMode = stageMode === "review" ? null : "review";
      renderStage();
    });

    q("open-archive").addEventListener("click", () => {
      stageMode = stageMode === "archive" ? null : "archive";
      renderStage();
    });

    q("add-note").addEventListener("click", () => addNoteFromInput(false));

    q("form").addEventListener("submit", (e) => {
      e.preventDefault();
      addNoteFromInput(true);
    });

    updateHeaderPills();

    return {
      logEvent(text) {
        /* 仅捕获实质交易/风控动作并静默吸收为今日复盘事实，去掉噪音流水条 */
        if (text && /确认卖出|记录债券|切分|建仓|核销|变更已保存/.test(text)) {
          const id = "f-auto-" + Date.now();
          facts.push({ id, tag: "今日实操", text, checked: true });
          invalidateDrafts();
          if (stageMode === "review") renderStage();
        }
      },
      setActivePage(page) {
        if (page) activePage = page;
      },
      setContextMode() {},
      setViewMode(nextView) {
        viewMode = nextView === "abstract" ? "abstract" : "example";
      },
      notifySystemEvent() {},
      runAgent(scenario, payload) {
        if (payload && payload.target) {
          const exists = notes.some((n) => n.text.indexOf(payload.target) >= 0);
          if (!exists) {
            notes.push({
              id: "n-" + Date.now(),
              time: nowHHMM(),
              page: activePage.label,
              revised: false,
              text: "重点评估「" + payload.target + "」：帮我核对内部规则依据与外部主线热点。"
            });
            invalidateDrafts();
          }
        }
        stageMode = "review";
        rightTab = "critique";
        renderStage();
      },
      openReview() {
        stageMode = "review";
        rightTab = "critique";
        renderStage();
      }
    };
  }

  window.PPBModules.aiCopilot = { mount };
})();

/* 05 快捷入口（Quick Access）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.quickAccess.mount(container, options)
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const MAX_VISIBLE = 4;

  const BASE_ITEMS = [
    {
      id: "strategy-a-decision",
      parentLabel: "策略 A",
      targetLabel: "月度决策",
      abstractParent: "决策工作页",
      abstractTarget: "批量配额执行单",
      group: "策略作业 · 高频执行",
      desc: "直达月度预算、配额买入回填与底部风控清仓坞",
      kind: "page",
      usage30d: 46,
      route: "/strategy-a/decision"
    },
    {
      id: "strategy-a-trend",
      parentLabel: "策略 A",
      targetLabel: "趋势划分",
      abstractParent: "对象详情页",
      abstractTarget: "波段顶底视图",
      group: "策略作业 · 高频执行",
      desc: "直达 25 只 ETF 波段顶底趋势图与逐日明细",
      kind: "page",
      usage30d: 41,
      route: "/strategy-a/trend"
    },
    {
      id: "ledger-inject",
      parentLabel: "资金台账",
      targetLabel: "外部注入切分",
      abstractParent: "资金总账页",
      abstractTarget: "三账本资金切分",
      group: "资金与持仓 · 全局资产",
      desc: "直达三账本调度台并展开外部结余 60/25/15 切分浮框",
      kind: "page",
      usage30d: 34,
      route: "/ledger?action=inject"
    },
    {
      id: "ledger-dividend",
      parentLabel: "资金台账",
      targetLabel: "录入股息分红",
      abstractParent: "资金总账页",
      abstractTarget: "统一分红入账",
      group: "资金与持仓 · 全局资产",
      desc: "直达全站统一股息分红录入浮框，按归属策略入账",
      kind: "page",
      usage30d: 28,
      route: "/ledger?action=dividend"
    },
    {
      id: "holdings-batches",
      parentLabel: "当前持仓",
      targetLabel: "独立批次明细",
      abstractParent: "集合列表页",
      abstractTarget: "派生持仓视图",
      group: "资金与持仓 · 全局资产",
      desc: "按策略独立批次查看持仓成本、盈亏与风控线",
      kind: "page",
      usage30d: 26,
      route: "/holdings?scope=all"
    },
    {
      id: "analytics-strategy-a",
      parentLabel: "策略评估",
      targetLabel: "策略 A 归因",
      abstractParent: "分析洞察页",
      abstractTarget: "单策略归因视角",
      group: "分析复盘 · 策略评估",
      desc: "跳过评估总览，直接落到策略 A 收益归因与偏离分析",
      kind: "page",
      usage30d: 22,
      route: "/analytics/strategy-a"
    },
    {
      id: "settings-strategy",
      parentLabel: "系统设置",
      targetLabel: "策略与标的池",
      abstractParent: "录入配置页",
      abstractTarget: "策略参数配置",
      group: "系统维护 · 参数配置",
      desc: "直达策略参数与 25 只 ETF 标的池固定口径维护",
      kind: "page",
      usage30d: 14,
      route: "/settings/strategy"
    },
    {
      id: "settings-funding",
      parentLabel: "系统设置",
      targetLabel: "三账本资金规则",
      abstractParent: "录入配置页",
      abstractTarget: "资金规则配置",
      group: "系统维护 · 参数配置",
      desc: "直达外部切分比例、高水位分流与防手滑开关",
      kind: "page",
      usage30d: 12,
      route: "/settings/funding"
    }
  ];

  const DEFAULT_LAST_VISITED = {
    id: "strategy-a-trend",
    parentLabel: "策略 A",
    targetLabel: "趋势划分",
    abstractParent: "对象详情页",
    abstractTarget: "上次离开的具体落点",
    relativeTime: "3 分钟前",
    route: "/strategy-a/trend"
  };

  const PIN_SVG =
    '<svg class="qa-pin-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M9.8 2.8l3.4 3.4-2.2 2.2-.3 2.5-5.6-5.6 2.5-.3 2.2-2.2z"/>' +
      '<path d="M6.4 9.6L3 13"/>' +
    "</svg>";

  function mount(container, options) {
    const opts = options || {};
    const state = {
      viewMode: opts.viewMode || "example",
      preset: opts.preset || "normal",
      lastVisited: Object.assign({}, DEFAULT_LAST_VISITED),
      pinnedIds: ["strategy-a-decision", "strategy-a-trend"]
    };

    container.innerHTML =
      '<nav class="qa-rail" aria-label="05 快捷入口穿层直达底栏">' +
        '<button type="button" data-role="resume-btn" class="qa-cell qa-cell--resume">' +
          '<div class="qa-cell__top">' +
            '<span class="qa-eyebrow"><span data-role="resume-eyebrow" class="qa-eyebrow__text">上次继续</span></span>' +
            '<span data-role="resume-time" class="qa-meta">3 分钟前</span>' +
          "</div>" +
          '<div class="qa-cell__bottom">' +
            '<span data-role="resume-title" class="qa-title">样本 A · 持仓笔记</span>' +
            '<span class="qa-sym" aria-hidden="true">↗</span>' +
          "</div>" +
        "</button>" +
        '<span data-role="sep-left" class="qa-sep qa-sep--left" aria-hidden="true"></span>' +
        '<div data-role="track" class="qa-track" role="list" aria-label="4 枚穿层直达入口"></div>' +
        '<div class="qa-end">' +
          '<span class="qa-sep qa-sep--right" aria-hidden="true"></span>' +
          '<button type="button" data-role="open-all" class="qa-cell qa-cell--all" aria-haspopup="dialog">' +
            '<span class="qa-all__main"><span>全部</span><span class="qa-sym" aria-hidden="true">▸</span></span>' +
            '<span data-role="all-sub" class="qa-all__sub">8 项</span>' +
          "</button>" +
        "</div>" +
      "</nav>";

    /* 「全部 ▸」地图弹窗 */
    const allMask = document.createElement("div");
    allMask.className = "qa-modal-backdrop";
    allMask.hidden = true;
    allMask.innerHTML =
      '<div class="qa-modal" role="dialog" aria-modal="true" aria-label="全部快捷入口">' +
        '<div class="qa-modal__head">' +
          "<div>" +
            "<h2>全部快捷入口</h2>" +
            '<p class="qa-modal__sub">最多置顶 4 项在底栏，剩余槽位按近 30 天使用频次自动补齐</p>' +
          "</div>" +
          '<button type="button" data-role="all-close" class="btn">关闭</button>' +
        "</div>" +
        '<div data-role="all-body" class="qa-modal__body"></div>' +
        '<div class="qa-modal__foot">' +
          '<span data-role="all-stat" class="qa-modal__foot-note num"></span>' +
          '<div style="display:flex;align-items:center;gap:6px;">' +
            '<button type="button" data-role="all-reset" class="btn">恢复默认</button>' +
            '<button type="button" data-role="all-done" class="btn btn--primary">完成</button>' +
          "</div>" +
        "</div>" +
      "</div>";
    const modalHost = opts.modalHost || document.body;
    if (modalHost !== document.body) allMask.setAttribute("data-scoped", "true");
    modalHost.appendChild(allMask);

    /* 可选混编轻动作弹窗 */
    const actionMask = document.createElement("div");
    actionMask.className = "qa-modal-backdrop";
    actionMask.hidden = true;
    actionMask.innerHTML =
      '<div class="qa-modal qa-modal--narrow" role="dialog" aria-modal="true" aria-label="+ 加观察">' +
        '<div class="qa-modal__head">' +
          "<div>" +
            "<h2>+ 加观察（可选原地轻动作示例）</h2>" +
            '<p class="qa-modal__sub">1～2 个字段、15 秒原地完成；保存后留在工作台不跳走</p>' +
          "</div>" +
          '<button type="button" data-role="action-close" class="btn">关闭</button>' +
        "</div>" +
        '<form data-role="action-form" style="display:flex;flex-direction:column;gap:12px;">' +
          '<div class="qa-field"><label>观察对象</label><input data-role="watch-name" type="text" placeholder="例如：样本 C / 某候选项目" required /></div>' +
          '<div class="qa-field"><label>一句关注理由</label><input data-role="watch-reason" type="text" placeholder="例如：等季度指标出炉后复核" /></div>' +
          '<div class="qa-modal__foot" style="padding-top:10px;">' +
            '<span class="qa-modal__foot-note">捕获密集型产品按需启用，非必填</span>' +
            '<button type="submit" class="btn btn--primary">原地存入观察池</button>' +
          "</div>" +
        "</form>" +
      "</div>";
    if (modalHost !== document.body) actionMask.setAttribute("data-scoped", "true");
    modalHost.appendChild(actionMask);

    const q = (r) => container.querySelector('[data-role="' + r + '"]');
    const amq = (r) => allMask.querySelector('[data-role="' + r + '"]');
    const actq = (r) => actionMask.querySelector('[data-role="' + r + '"]');

    function getVisibleItems() {
      const pinned = state.pinnedIds
        .map((id) => BASE_ITEMS.find((it) => it.id === id))
        .filter(Boolean)
        .slice(0, MAX_VISIBLE);
      const pinnedSet = new Set(pinned.map((it) => it.id));
      const remaining = MAX_VISIBLE - pinned.length;
      const auto = BASE_ITEMS
        .filter((it) => !pinnedSet.has(it.id) && it.kind === "page")
        .sort((a, b) => b.usage30d - a.usage30d)
        .slice(0, remaining);
      return { pinned, auto, all: pinned.concat(auto) };
    }

    function getSummary() {
      const vis = getVisibleItems();
      return { visibleCount: vis.all.length, maxVisible: MAX_VISIBLE, pinnedCount: vis.pinned.length, autoCount: vis.auto.length, pinnedIds: state.pinnedIds.slice() };
    }

    function notifyState(reason) {
      if (typeof opts.onStateChange === "function") opts.onStateChange(getSummary(), reason);
    }

    function navigateSubpage(item) {
      allMask.hidden = true;
      if (typeof opts.onNavigateSubpage === "function") opts.onNavigateSubpage(item);
    }

    function openActionModal() {
      actq("watch-name").value = "";
      actq("watch-reason").value = "";
      actionMask.hidden = false;
      window.setTimeout(() => actq("watch-name").focus(), 30);
    }

    function renderRail() {
      const isAbs = state.viewMode === "abstract";
      const resumeBtn = q("resume-btn");
      const sepLeft = q("sep-left");

      if (state.lastVisited) {
        resumeBtn.hidden = false;
        sepLeft.hidden = false;
        q("resume-eyebrow").textContent = isAbs ? "接续槽 · 上次离开" : "上次继续";
        q("resume-time").textContent = state.lastVisited.relativeTime || "刚刚";
        q("resume-title").textContent = isAbs ? state.lastVisited.abstractTarget : state.lastVisited.targetLabel;
      } else {
        resumeBtn.hidden = true;
        sepLeft.hidden = true;
      }

      const { pinned, all } = getVisibleItems();
      const pinnedSet = new Set(pinned.map((it) => it.id));

      const track = q("track");
      track.innerHTML = "";
      all.forEach((item) => {
        const isPinned = pinnedSet.has(item.id);
        const isAction = item.kind === "action";

        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("role", "listitem");
        btn.className = "qa-cell qa-cell--item" + (isPinned ? " qa-cell--pinned" : " qa-cell--auto") + (isAction ? " qa-cell--action" : "");

        const eyebrow = isAbs ? item.abstractParent : item.parentLabel;
        const title = (isAction ? "+ " : "") + (isAbs ? item.abstractTarget : item.targetLabel);
        const pinMark = isPinned ? PIN_SVG : "";
        const metaRight = isAbs ? '<span class="qa-meta">' + (isPinned ? "置顶" : "缓补") + "</span>" : "";

        btn.title = (isPinned ? "[手动置顶] " : "[30天频次 " + item.usage30d + " 次 · 缓补] ") +
          item.parentLabel + " → " + item.targetLabel + "（" + item.abstractParent + " → " + item.abstractTarget + "）";

        btn.innerHTML =
          '<div class="qa-cell__top">' +
            '<span class="qa-eyebrow">' + pinMark + '<span class="qa-eyebrow__text">' + eyebrow + "</span></span>" +
            metaRight +
          "</div>" +
          '<div class="qa-cell__bottom">' +
            '<span class="qa-title">' + title + "</span>" +
            '<span class="qa-sym" aria-hidden="true">' + (isAction ? "▸" : "↗") + "</span>" +
          "</div>";

        btn.addEventListener("click", () => {
          if (isAction) openActionModal();
          else navigateSubpage(item);
        });

        track.appendChild(btn);
      });

      q("all-sub").textContent = isAbs ? "全量地图" : BASE_ITEMS.length + " 项";
    }

    function renderAllModal() {
      const groups = [];
      const groupMap = new Map();
      BASE_ITEMS.forEach((item) => {
        if (!groupMap.has(item.group)) {
          groupMap.set(item.group, []);
          groups.push(item.group);
        }
        groupMap.get(item.group).push(item);
      });

      const body = amq("all-body");
      body.innerHTML = "";
      groups.forEach((groupName) => {
        const sec = document.createElement("div");
        sec.className = "qa-map-group";
        sec.innerHTML = '<div class="qa-map-group__title">' + groupName + "</div>";

        groupMap.get(groupName).forEach((item) => {
          const pinIdx = state.pinnedIds.indexOf(item.id);
          const isPinned = pinIdx !== -1;
          const isAction = item.kind === "action";

          const row = document.createElement("div");
          row.className = "qa-map-row";
          row.setAttribute("data-pinned", isPinned ? "true" : "false");

          const main = document.createElement("div");
          main.className = "qa-map-row__main";

          const link = document.createElement("button");
          link.type = "button";
          link.className = "qa-map-link";
          link.innerHTML = "<span>" + item.parentLabel + " / " + (isAction ? "+ " : "") + item.targetLabel + '</span><span class="qa-sym" aria-hidden="true">' + (isAction ? "▸" : "↗") + "</span>";
          link.addEventListener("click", () => {
            if (isAction) { allMask.hidden = true; openActionModal(); }
            else navigateSubpage(item);
          });

          const desc = document.createElement("span");
          desc.className = "qa-map-desc";
          desc.textContent = state.viewMode === "abstract"
            ? (item.abstractParent + " → " + item.abstractTarget)
            : item.desc;

          main.appendChild(link);
          main.appendChild(desc);

          const ops = document.createElement("div");
          ops.className = "qa-map-row__ops";
          const usage = document.createElement("span");
          usage.className = "qa-map-usage";
          usage.textContent = "30天 " + item.usage30d + " 次";
          ops.appendChild(usage);

          if (isPinned) {
            const upBtn = document.createElement("button");
            upBtn.type = "button";
            upBtn.className = "qa-mini-btn";
            upBtn.textContent = "↑";
            upBtn.title = "置顶顺序前移";
            upBtn.disabled = pinIdx === 0;
            upBtn.addEventListener("click", () => {
              const tmp = state.pinnedIds[pinIdx - 1];
              state.pinnedIds[pinIdx - 1] = state.pinnedIds[pinIdx];
              state.pinnedIds[pinIdx] = tmp;
              renderRail();
              renderAllModal();
              notifyState("reorder");
            });

            const downBtn = document.createElement("button");
            downBtn.type = "button";
            downBtn.className = "qa-mini-btn";
            downBtn.textContent = "↓";
            downBtn.title = "置顶顺序后移";
            downBtn.disabled = pinIdx === state.pinnedIds.length - 1;
            downBtn.addEventListener("click", () => {
              const tmp = state.pinnedIds[pinIdx + 1];
              state.pinnedIds[pinIdx + 1] = state.pinnedIds[pinIdx];
              state.pinnedIds[pinIdx] = tmp;
              renderRail();
              renderAllModal();
              notifyState("reorder");
            });

            ops.appendChild(upBtn);
            ops.appendChild(downBtn);
          }

          const pinBtn = document.createElement("button");
          pinBtn.type = "button";
          pinBtn.className = "qa-mini-btn";
          pinBtn.setAttribute("data-active", isPinned ? "true" : "false");
          pinBtn.textContent = isPinned ? "已置顶 #" + (pinIdx + 1) : "置顶";
          pinBtn.disabled = !isPinned && state.pinnedIds.length >= MAX_VISIBLE;
          pinBtn.addEventListener("click", () => {
            if (isPinned) state.pinnedIds = state.pinnedIds.filter((id) => id !== item.id);
            else if (state.pinnedIds.length < MAX_VISIBLE) state.pinnedIds = state.pinnedIds.concat(item.id);
            renderRail();
            renderAllModal();
            notifyState("pin");
          });

          ops.appendChild(pinBtn);
          row.appendChild(main);
          row.appendChild(ops);
          sec.appendChild(row);
        });

        body.appendChild(sec);
      });

      const remain = MAX_VISIBLE - state.pinnedIds.length;
      amq("all-stat").textContent = "已置顶 " + state.pinnedIds.length + " / " + MAX_VISIBLE + " · 剩余 " + remain + " 槽按频次补位";
    }

    function openAllModal() {
      renderAllModal();
      allMask.hidden = false;
    }

    q("resume-btn").addEventListener("click", () => {
      if (state.lastVisited) navigateSubpage(state.lastVisited);
    });
    q("open-all").addEventListener("click", openAllModal);
    amq("all-close").addEventListener("click", () => { allMask.hidden = true; });
    amq("all-done").addEventListener("click", () => { allMask.hidden = true; });
    allMask.addEventListener("click", (e) => { if (e.target === allMask) allMask.hidden = true; });
    amq("all-reset").addEventListener("click", () => {
      state.pinnedIds = ["strategy-a-decision", "strategy-a-trend"];
      renderRail();
      renderAllModal();
      notifyState("reset");
    });

    actq("action-close").addEventListener("click", () => { actionMask.hidden = true; });
    actionMask.addEventListener("click", (e) => { if (e.target === actionMask) actionMask.hidden = true; });
    actq("action-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = actq("watch-name").value.trim();
      if (!name) return;
      actionMask.hidden = true;
      if (typeof opts.onActionSaved === "function") opts.onActionSaved(name, actq("watch-reason").value.trim());
    });

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        if (!allMask.hidden) allMask.hidden = true;
        if (!actionMask.hidden) actionMask.hidden = true;
      }
    };
    document.addEventListener("keydown", onKeyDown);

    function setPreset(preset) {
      state.preset = preset;
      if (preset === "cold") {
        state.lastVisited = null;
        state.pinnedIds = [];
      } else if (preset === "withAction") {
        state.lastVisited = Object.assign({}, DEFAULT_LAST_VISITED);
        state.pinnedIds = ["strategy-a-decision", "strategy-a-trend", "ledger-inject"];
      } else {
        state.lastVisited = Object.assign({}, DEFAULT_LAST_VISITED);
        state.pinnedIds = ["strategy-a-decision", "strategy-a-trend"];
      }
      renderRail();
      notifyState("preset:" + preset);
    }

    setPreset(state.preset);

    return {
      setViewMode(mode) {
        state.viewMode = mode;
        renderRail();
        notifyState("view");
      },
      setPreset,
      recordLastVisited(item) {
        if (!item) return;
        state.lastVisited = {
          id: item.id,
          parentLabel: item.parentLabel || "专题页",
          targetLabel: item.targetLabel || item.title || "最近访问",
          abstractParent: item.abstractParent || "深层专题页",
          abstractTarget: item.abstractTarget || "上次离开的具体落点",
          relativeTime: "刚刚",
          route: item.route || "/"
        };
        renderRail();
        notifyState("return");
      },
      canPin(id) { return BASE_ITEMS.some((it) => it.id === id); },
      isPinned(id) { return state.pinnedIds.includes(id); },
      isPinFull() { return state.pinnedIds.length >= MAX_VISIBLE; },
      togglePin(id) {
        const idx = state.pinnedIds.indexOf(id);
        if (idx !== -1) state.pinnedIds = state.pinnedIds.filter((x) => x !== id);
        else if (state.pinnedIds.length < MAX_VISIBLE) state.pinnedIds = state.pinnedIds.concat(id);
        renderRail();
        notifyState("pin");
        return state.pinnedIds.includes(id);
      },
      openAllModal,
      getSummary,
      destroy() {
        document.removeEventListener("keydown", onKeyDown);
        allMask.remove();
        actionMask.remove();
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.quickAccess = { mount, BASE_ITEMS };
})();

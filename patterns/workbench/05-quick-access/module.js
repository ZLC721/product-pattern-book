/* 05 快捷入口（Quick Access）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.quickAccess.mount(container, options)
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const MAX_VISIBLE = 4;

  const BASE_ITEMS = [
    {
      id: "analytics-strategy-a",
      parentLabel: "分析洞察",
      targetLabel: "策略 A 归因",
      abstractParent: "一级模块页",
      abstractTarget: "二级指定页签",
      group: "一级模块 → 二级指定页签",
      desc: "跳过分析总览，直接落到「策略 A」收益归因页签",
      kind: "page",
      usage30d: 42,
      route: "/analytics/strategy-a"
    },
    {
      id: "watchlist-followup",
      parentLabel: "观察池",
      targetLabel: "待跟进视图",
      abstractParent: "集合列表页",
      abstractTarget: "预筛选视图",
      group: "集合列表 → 预筛选视图",
      desc: "预置 filter=待跟进 条件，直达高关注候选列表",
      kind: "page",
      usage30d: 36,
      route: "/lists/watchlist?filter=followup"
    },
    {
      id: "detail-sample-b",
      parentLabel: "对象详情",
      targetLabel: "样本 B 档案",
      abstractParent: "对象详情页",
      abstractTarget: "高频单个对象",
      group: "对象详情 → 重点单对象书签",
      desc: "当前阶段持续跟踪的单个核心对象全貌页",
      kind: "page",
      usage30d: 29,
      route: "/detail/sample-b"
    },
    {
      id: "form-log-trade",
      parentLabel: "录入配置",
      targetLabel: "录一笔成交",
      abstractParent: "录入配置页",
      abstractTarget: "深层高频表单",
      group: "录入配置 → 深层高频表单页",
      desc: "直达台账深处的新增记录表单，省去多级展开",
      kind: "page",
      usage30d: 24,
      route: "/forms/trade-log/new"
    },
    {
      id: "records-unmatched",
      parentLabel: "流水台账",
      targetLabel: "待核对记录",
      abstractParent: "集合列表页",
      abstractTarget: "异常筛选视图",
      group: "集合列表 → 预筛选视图",
      desc: "直接筛出未核对流水条目",
      kind: "page",
      usage30d: 18,
      route: "/lists/records?status=pending"
    },
    {
      id: "analytics-weekly-review",
      parentLabel: "分析洞察",
      targetLabel: "周度复盘视图",
      abstractParent: "一级模块页",
      abstractTarget: "周期汇总页签",
      group: "一级模块 → 二级指定页签",
      desc: "按周维度汇总偏离度与纪律完成率",
      kind: "page",
      usage30d: 15,
      route: "/analytics/weekly-review"
    },
    {
      id: "decision-checklist",
      parentLabel: "决策工作",
      targetLabel: "买入前核对单",
      abstractParent: "决策工作页",
      abstractTarget: "指定规则模板",
      group: "决策工作 → 常用裁决模板",
      desc: "打开预填好的核心决策规则清单",
      kind: "page",
      usage30d: 12,
      route: "/decision/buy-checklist"
    },
    {
      id: "quick-watch",
      parentLabel: "轻动作",
      targetLabel: "加观察",
      abstractParent: "原地轻弹窗",
      abstractTarget: "15 秒轻捕获",
      group: "可选混编轻动作（0～2 枚，按需置顶）",
      desc: "15 秒原地存入新观察对象，关闭留在工作台",
      kind: "action",
      usage30d: 14,
      route: "modal://add-watch"
    }
  ];

  const DEFAULT_LAST_VISITED = {
    id: "detail-sample-a",
    parentLabel: "对象详情",
    targetLabel: "样本 A · 持仓笔记",
    abstractParent: "对象详情页",
    abstractTarget: "上次离开的具体落点",
    relativeTime: "3 分钟前",
    route: "/detail/sample-a?tab=notes"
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
      pinnedIds: ["analytics-strategy-a", "watchlist-followup"]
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
      '<div class="qa-modal" role="dialog" aria-modal="true" aria-label="全部穿层直达与置顶管理">' +
        '<div class="qa-modal__head">' +
          "<div>" +
            "<h2>全部穿层直达与置顶管理</h2>" +
            '<p class="qa-modal__sub">点击名称直接前往或执行；手动置顶锁死在底栏前段，剩余槽位按 30 天频次自动补齐（封顶 4 项）</p>' +
          "</div>" +
          '<button type="button" data-role="all-close" class="btn">关闭</button>' +
        "</div>" +
        '<div data-role="all-body" class="qa-modal__body"></div>' +
        '<div class="qa-modal__foot">' +
          '<span data-role="all-stat" class="qa-modal__foot-note num"></span>' +
          '<div style="display:flex;align-items:center;gap:6px;">' +
            '<button type="button" data-role="all-reset" class="btn">恢复默认置顶</button>' +
            '<button type="button" data-role="all-done" class="btn btn--primary">完成</button>' +
          "</div>" +
        "</div>" +
      "</div>";
    document.body.appendChild(allMask);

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
    document.body.appendChild(actionMask);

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
          desc.textContent = item.desc + " · 抽象层级：" + item.abstractParent + " → " + item.abstractTarget;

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
      amq("all-stat").textContent = "已手动置顶 " + state.pinnedIds.length + " / " + MAX_VISIBLE + " · 剩余 " + remain + " 槽由慢频次自动补位";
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
      state.pinnedIds = ["analytics-strategy-a", "watchlist-followup"];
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
        state.pinnedIds = ["analytics-strategy-a", "watchlist-followup", "quick-watch"];
      } else {
        state.lastVisited = Object.assign({}, DEFAULT_LAST_VISITED);
        state.pinnedIds = ["analytics-strategy-a", "watchlist-followup"];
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

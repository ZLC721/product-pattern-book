/* 01 预置视图与轻筛选栏（View Bar）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.listViewBar.mount(container, options)
 * 能力：下划线预置页签 + 轻搜索 + 折叠筛选浮层 + 自定义列显隐（列 ▾）+ 4 同级视图滑块 + 按权限模式适配主动作
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const DEFAULT_PRESETS = [
    { id: "all", labelEx: "全部", labelAbs: "全部对象", warnDot: false },
    { id: "triggered", labelEx: "今日触发", labelAbs: "触发态", warnDot: true },
    { id: "near", labelEx: "近击球区", labelAbs: "临近阈", warnDot: false },
    { id: "tracking", labelEx: "深度跟踪", labelAbs: "跟踪中", warnDot: false },
    { id: "paused", labelEx: "暂缓观察", labelAbs: "已暂缓", warnDot: false }
  ];

  const VIEW_LABELS = {
    table: { ex: "表格", abs: "表格" },
    board: { ex: "看板", abs: "看板" },
    cards: { ex: "卡片", abs: "卡片" },
    timeline: { ex: "时间轴", abs: "时间轴" }
  };

  const DEFAULT_FILTER_OPTS = {
    strategy: [
      { id: "all", labelEx: "不限", labelAbs: "全部" },
      { id: "策略 A · 周期轮动", labelEx: "策略 A", labelAbs: "归属 A" },
      { id: "策略 B · 趋势突破", labelEx: "策略 B", labelAbs: "归属 B" },
      { id: "策略 C · 永续红利", labelEx: "策略 C", labelAbs: "归属 C" }
    ],
    sector: [
      { id: "all", labelEx: "不限", labelAbs: "全部" },
      { id: "消费蓝筹", labelEx: "消费蓝筹", labelAbs: "分类 I" },
      { id: "科技制造", labelEx: "科技制造", labelAbs: "分类 II" },
      { id: "能源公用", labelEx: "能源公用", labelAbs: "分类 III" },
      { id: "周期材料", labelEx: "周期材料", labelAbs: "分类 IV" }
    ],
    valCap: [
      { id: "all", labelEx: "不限", labelAbs: "全部" },
      { id: "30", labelEx: "估值 ≤ 30%", labelAbs: "指标 ≤ 30%" },
      { id: "50", labelEx: "估值 ≤ 50%", labelAbs: "指标 ≤ 50%" }
    ]
  };

  function mount(container, options) {
    const opts = options || {};
    let presets = Array.isArray(opts.presets) && opts.presets.length ? opts.presets : DEFAULT_PRESETS;
    let views = Array.isArray(opts.views) && opts.views.length ? opts.views : ["table", "board", "cards", "timeline"];
    let collectionMode = opts.collectionMode || "curated"; // curated | ledger
    let primaryLabelEx = opts.primaryLabelEx || "+ 加观察";
    let primaryLabelAbs = opts.primaryLabelAbs || "+ 入池";
    let readonlyHintEx = opts.readonlyHintEx || "派生流水 · 禁直增删";
    let readonlyHintAbs = opts.readonlyHintAbs || "只读派生 · 禁直增删";

    let columns = Array.isArray(opts.columns) ? opts.columns : [];
    let visibleColumns = Array.isArray(opts.visibleColumns)
      ? opts.visibleColumns.slice()
      : columns.filter((c) => c.defaultVisible !== false).map((c) => c.key);

    let currentPreset = opts.preset || presets[0].id;
    let currentView = views.includes(opts.view) ? opts.view : views[0];
    let currentSearch = opts.search || "";
    let currentFilters = Object.assign(
      { strategy: "all", sector: "all", valCap: "all" },
      opts.filters || {}
    );
    let counts = Object.assign(
      { all: 9, triggered: 2, near: 2, tracking: 3, paused: 2 },
      opts.counts || {}
    );
    let currentViewMode = opts.viewMode || "example";
    let popOpen = false;
    let colPopOpen = false;

    container.innerHTML =
      '<div class="ls-vb" role="region" aria-label="01 预置视图与轻筛选栏">' +
        '<div class="ls-vb-main">' +
          '<div class="ls-vb-tabs" role="tablist" aria-label="预置视图切换" data-role="tabs"></div>' +
          '<div class="ls-vb-tools">' +
            '<div class="ls-vb-search">' +
              '<span class="ls-vb-search__ic" aria-hidden="true">⌕</span>' +
              '<input type="text" class="ls-vb-search__input" data-role="search" placeholder="搜索名称 / 代码…" aria-label="搜索集合对象" />' +
              '<button type="button" class="ls-vb-search__clear" data-role="search-clear" aria-label="清空搜索" hidden>×</button>' +
            "</div>" +
            '<div class="ls-vb-filter-wrap">' +
              '<button type="button" class="ls-vb-filter-btn" data-role="filter-btn" data-active="false" aria-expanded="false">' +
                '<span data-role="filter-text">筛选</span>' +
                '<span class="ls-vb-filter-badge" data-role="filter-badge" hidden>0</span>' +
                '<span aria-hidden="true">▾</span>' +
              "</button>" +
              '<div class="ls-vb-popover" data-role="popover" hidden>' +
                '<div class="ls-vb-field">' +
                  '<span class="ls-vb-field__label" data-role="lbl-strategy">所属策略</span>' +
                  '<div class="ls-vb-field__chips" data-role="chips-strategy"></div>' +
                "</div>" +
                '<div class="ls-vb-field" data-role="field-sector">' +
                  '<span class="ls-vb-field__label" data-role="lbl-sector">行业分类</span>' +
                  '<div class="ls-vb-field__chips" data-role="chips-sector"></div>' +
                "</div>" +
                '<div class="ls-vb-field" data-role="field-valCap">' +
                  '<span class="ls-vb-field__label" data-role="lbl-valCap">估值分位上限</span>' +
                  '<div class="ls-vb-field__chips" data-role="chips-valCap"></div>' +
                "</div>" +
                '<div class="ls-vb-pop-foot">' +
                  '<button type="button" class="ls-vb-pop-reset" data-role="pop-reset">重置筛选</button>' +
                  '<button type="button" class="ls-vb-pop-done" data-role="pop-done">完成</button>' +
                "</div>" +
              "</div>" +
            "</div>" +
            '<div class="ls-vb-col-wrap" data-role="col-wrap" hidden>' +
              '<button type="button" class="ls-vb-filter-btn" data-role="col-btn" data-active="false" aria-expanded="false">' +
                '<span>列</span>' +
                '<span class="ls-vb-filter-badge" data-role="col-badge" hidden>0</span>' +
                '<span aria-hidden="true">▾</span>' +
              "</button>" +
              '<div class="ls-vb-popover ls-vb-popover--cols" data-role="col-popover" hidden>' +
                '<div class="ls-vb-col-head">' +
                  '<span data-role="col-title">自定义表格列</span>' +
                  '<span class="ls-vb-col-hint">首列冻结</span>' +
                "</div>" +
                '<div class="ls-vb-col-list" data-role="col-list"></div>' +
                '<div class="ls-vb-pop-foot">' +
                  '<div style="display:flex;gap:5px;">' +
                    '<button type="button" class="ls-vb-pop-quick" data-role="col-default">默认列</button>' +
                    '<button type="button" class="ls-vb-pop-quick" data-role="col-all">宽表全开</button>' +
                  "</div>" +
                  '<button type="button" class="ls-vb-pop-done" data-role="col-done">完成</button>' +
                "</div>" +
              "</div>" +
            "</div>" +
            '<div class="ls-vb-seg" role="group" aria-label="切换同级视图" data-role="views"></div>' +
            '<button type="button" class="ls-vb-primary" data-role="create-btn">+ 加观察</button>' +
            '<span class="ls-vb-readonly-badge" data-role="readonly-badge" hidden>派生流水 · 禁直增删</span>' +
          "</div>" +
        "</div>" +
        '<div class="ls-vb-active-bar" data-role="active-bar" hidden>' +
          '<div class="ls-vb-active-list" data-role="active-list"></div>' +
          '<button type="button" class="ls-vb-clear-all" data-role="clear-all">清空条件</button>' +
        "</div>" +
      "</div>";

    const q = (r) => container.querySelector('[data-role="' + r + '"]');
    const tabsEl = q("tabs");
    const searchInput = q("search");
    const searchClear = q("search-clear");
    const filterBtn = q("filter-btn");
    const filterBadge = q("filter-badge");
    const popover = q("popover");
    const colWrap = q("col-wrap");
    const colBtn = q("col-btn");
    const colBadge = q("col-badge");
    const colPopover = q("col-popover");
    const colList = q("col-list");
    const viewsEl = q("views");
    const createBtn = q("create-btn");
    const readonlyBadge = q("readonly-badge");
    const activeBar = q("active-bar");
    const activeList = q("active-list");
    const clearAllBtn = q("clear-all");

    function countActiveFilters() {
      let n = 0;
      if (currentFilters.strategy !== "all") n += 1;
      if (collectionMode === "curated" && currentFilters.sector !== "all") n += 1;
      if (collectionMode === "curated" && currentFilters.valCap !== "all") n += 1;
      return n;
    }

    function getState() {
      return {
        preset: currentPreset,
        view: currentView,
        search: currentSearch,
        filters: Object.assign({}, currentFilters),
        visibleColumns: visibleColumns.slice(),
        collectionMode: collectionMode,
        activeFilterCount: countActiveFilters()
      };
    }

    function emit(kind) {
      const st = getState();
      if (kind === "preset" && typeof opts.onPresetChange === "function") opts.onPresetChange(st.preset, st);
      if (kind === "search" && typeof opts.onSearchChange === "function") opts.onSearchChange(st.search, st);
      if (kind === "filters" && typeof opts.onFiltersChange === "function") opts.onFiltersChange(st.filters, st);
      if (kind === "view" && typeof opts.onViewChange === "function") opts.onViewChange(st.view, st);
      if (kind === "columns" && typeof opts.onColumnsChange === "function") opts.onColumnsChange(st.visibleColumns, st);
      if (typeof opts.onStateChange === "function") opts.onStateChange(st);
    }

    function renderFilterChips(fieldKey) {
      const isAbs = currentViewMode === "abstract";
      const wrap = q("chips-" + fieldKey);
      wrap.innerHTML = DEFAULT_FILTER_OPTS[fieldKey]
        .map((opt) => {
          const pressed = currentFilters[fieldKey] === opt.id;
          return (
            '<button type="button" class="ls-vb-chip-opt" data-fkey="' + fieldKey + '" data-fval="' + opt.id + '" aria-pressed="' + (pressed ? "true" : "false") + '">' +
              (isAbs ? opt.labelAbs : opt.labelEx) +
            "</button>"
          );
        })
        .join("");
    }

    function renderColumnsPopover() {
      const isAbs = currentViewMode === "abstract";
      colList.innerHTML = columns
        .map((c) => {
          const checked = c.locked || visibleColumns.includes(c.key);
          const label = isAbs ? (c.labelAbs || c.labelEx) : c.labelEx;
          return (
            '<div class="ls-vb-col-item' + (c.locked ? " ls-vb-col-item--locked" : "") + '">' +
              "<label>" +
                '<input type="checkbox" data-col-key="' + c.key + '"' + (checked ? " checked" : "") + (c.locked ? " disabled" : "") + " />" +
                "<span>" + label + "</span>" +
              "</label>" +
              (c.locked ? '<span class="ls-vb-col-lock">首列锁定</span>' : (c.wideOnly ? '<span class="ls-vb-col-lock">扩展</span>' : "")) +
            "</div>"
          );
        })
        .join("");
    }

    function render() {
      const isAbs = currentViewMode === "abstract";

      /* 1. 预置下划线页签（无绿点，仅触发态 > 0 时亮 5px 琥珀微点） */
      tabsEl.innerHTML = presets.map((p) => {
        const selected = p.id === currentPreset;
        const c = typeof counts[p.id] === "number" ? counts[p.id] : 0;
        const dot = p.warnDot && c > 0 ? '<span class="ls-vb-warn-dot" aria-label="待关注"></span>' : "";
        return (
          '<button type="button" class="ls-vb-tab" role="tab" data-preset="' + p.id + '" ' +
            'aria-selected="' + (selected ? "true" : "false") + '" ' +
            'tabindex="' + (selected ? "0" : "-1") + '">' +
            "<span>" + (isAbs ? p.labelAbs : p.labelEx) + "</span>" +
            '<span class="ls-vb-count">' + c + "</span>" +
            dot +
          "</button>"
        );
      }).join("");

      /* 2. 搜索框与权限主动作 */
      if (searchInput.value !== currentSearch) searchInput.value = currentSearch;
      searchInput.placeholder = isAbs ? "搜索名称 / 编号…" : (collectionMode === "ledger" ? "搜索流水 / 标的…" : "搜索名称 / 代码…");
      searchClear.hidden = !currentSearch;

      if (collectionMode === "ledger") {
        createBtn.hidden = true;
        readonlyBadge.hidden = false;
        readonlyBadge.textContent = isAbs ? readonlyHintAbs : readonlyHintEx;
      } else {
        createBtn.hidden = false;
        readonlyBadge.hidden = true;
        createBtn.textContent = isAbs ? primaryLabelAbs : primaryLabelEx;
      }

      /* 3. 折叠筛选按钮与浮层 */
      const fCount = countActiveFilters();
      filterBtn.setAttribute("data-active", fCount > 0 || popOpen ? "true" : "false");
      filterBtn.setAttribute("aria-expanded", popOpen ? "true" : "false");
      filterBadge.hidden = fCount === 0;
      filterBadge.textContent = String(fCount);
      popover.hidden = !popOpen;

      if (popOpen) {
        q("lbl-strategy").textContent = isAbs ? "属性维度 A" : "所属策略";
        q("lbl-sector").textContent = isAbs ? "属性维度 B" : "行业分类";
        q("lbl-valCap").textContent = isAbs ? "阈值条件 C" : "估值分位上限";
        q("field-sector").hidden = collectionMode === "ledger";
        q("field-valCap").hidden = collectionMode === "ledger";
        renderFilterChips("strategy");
        if (collectionMode !== "ledger") {
          renderFilterChips("sector");
          renderFilterChips("valCap");
        }
      }

      /* 4. 自定义列浮层（仅表格视图且有 columns 定义时显示） */
      const showColCtrl = currentView === "table" && columns.length > 0;
      colWrap.hidden = !showColCtrl;
      if (showColCtrl) {
        const defaultCount = columns.filter((c) => c.defaultVisible !== false).length;
        const curCount = columns.filter((c) => c.locked || visibleColumns.includes(c.key)).length;
        const isWide = curCount > defaultCount;
        colBtn.setAttribute("data-active", colPopOpen || isWide ? "true" : "false");
        colBtn.setAttribute("aria-expanded", colPopOpen ? "true" : "false");
        colBadge.hidden = !isWide;
        colBadge.textContent = String(curCount);
        colPopover.hidden = !colPopOpen;
        if (colPopOpen) renderColumnsPopover();
      } else {
        colPopOpen = false;
      }

      /* 5. 同级视图分段滑块 */
      viewsEl.innerHTML = views
        .map((vk) => {
          const meta = VIEW_LABELS[vk] || { ex: vk, abs: vk };
          return (
            '<button type="button" class="ls-vb-seg-btn" data-view-key="' + vk + '" aria-pressed="' + (vk === currentView ? "true" : "false") + '">' +
              (isAbs ? meta.abs : meta.ex) +
            "</button>"
          );
        })
        .join("");

      /* 6. 条件生效条（平时彻底隐藏） */
      const pills = [];
      if (currentSearch.trim()) {
        pills.push({ key: "search", text: "搜索：" + currentSearch.trim() });
      }
      if (currentFilters.strategy !== "all") {
        const found = DEFAULT_FILTER_OPTS.strategy.find((x) => x.id === currentFilters.strategy);
        pills.push({ key: "strategy", text: (isAbs ? "归属：" : "策略：") + (found ? (isAbs ? found.labelAbs : found.labelEx) : currentFilters.strategy) });
      }
      if (collectionMode === "curated" && currentFilters.sector !== "all") {
        const found = DEFAULT_FILTER_OPTS.sector.find((x) => x.id === currentFilters.sector);
        pills.push({ key: "sector", text: (isAbs ? "分类：" : "行业：") + (found ? (isAbs ? found.labelAbs : found.labelEx) : currentFilters.sector) });
      }
      if (collectionMode === "curated" && currentFilters.valCap !== "all") {
        pills.push({ key: "valCap", text: (isAbs ? "指标 ≤ " : "估值 ≤ ") + currentFilters.valCap + "%" });
      }

      activeBar.hidden = pills.length === 0;
      if (pills.length > 0) {
        activeList.innerHTML = pills
          .map(
            (p) =>
              '<span class="ls-vb-active-pill">' +
                "<span>" + p.text + "</span>" +
                '<button type="button" data-remove-pill="' + p.key + '" aria-label="移除该条件">×</button>' +
              "</span>"
          )
          .join("");
      }
    }

    /* 事件绑定 */
    tabsEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".ls-vb-tab");
      if (!btn) return;
      const next = btn.getAttribute("data-preset");
      if (!next || next === currentPreset) return;
      currentPreset = next;
      render();
      emit("preset");
    });

    tabsEl.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const idx = presets.findIndex((p) => p.id === currentPreset);
      if (idx < 0) return;
      e.preventDefault();
      const nextIdx = e.key === "ArrowRight" ? (idx + 1) % presets.length : (idx - 1 + presets.length) % presets.length;
      currentPreset = presets[nextIdx].id;
      render();
      const el = tabsEl.querySelector('[data-preset="' + currentPreset + '"]');
      if (el) el.focus();
      emit("preset");
    });

    searchInput.addEventListener("input", () => {
      currentSearch = searchInput.value;
      render();
      emit("search");
    });

    searchClear.addEventListener("click", () => {
      currentSearch = "";
      searchInput.focus();
      render();
      emit("search");
    });

    filterBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      colPopOpen = false;
      popOpen = !popOpen;
      render();
    });

    popover.addEventListener("click", (e) => {
      e.stopPropagation();
      const chip = e.target.closest("[data-fkey]");
      if (chip) {
        const fk = chip.getAttribute("data-fkey");
        const fv = chip.getAttribute("data-fval");
        if (fk && fv && currentFilters[fk] !== fv) {
          currentFilters[fk] = fv;
          render();
          emit("filters");
        }
        return;
      }
      if (e.target.closest('[data-role="pop-reset"]')) {
        currentFilters = { strategy: "all", sector: "all", valCap: "all" };
        render();
        emit("filters");
        return;
      }
      if (e.target.closest('[data-role="pop-done"]')) {
        popOpen = false;
        render();
      }
    });

    colBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      popOpen = false;
      colPopOpen = !colPopOpen;
      render();
    });

    colPopover.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.target.closest('[data-role="col-default"]')) {
        visibleColumns = columns.filter((c) => c.defaultVisible !== false).map((c) => c.key);
        render();
        emit("columns");
        return;
      }
      if (e.target.closest('[data-role="col-all"]')) {
        visibleColumns = columns.map((c) => c.key);
        render();
        emit("columns");
        return;
      }
      if (e.target.closest('[data-role="col-done"]')) {
        colPopOpen = false;
        render();
      }
    });

    colList.addEventListener("change", (e) => {
      const cb = e.target.closest("[data-col-key]");
      if (!cb) return;
      const key = cb.getAttribute("data-col-key");
      const set = new Set(visibleColumns);
      if (cb.checked) set.add(key);
      else set.delete(key);
      columns.filter((c) => c.locked).forEach((c) => set.add(c.key));
      visibleColumns = columns.filter((c) => set.has(c.key)).map((c) => c.key);
      render();
      emit("columns");
    });

    viewsEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-view-key]");
      if (!btn) return;
      const next = btn.getAttribute("data-view-key");
      if (!next || next === currentView) return;
      currentView = next;
      if (currentView !== "table") colPopOpen = false;
      render();
      emit("view");
    });

    createBtn.addEventListener("click", () => {
      if (typeof opts.onCreateClick === "function") opts.onCreateClick(getState());
    });

    activeList.addEventListener("click", (e) => {
      const rm = e.target.closest("[data-remove-pill]");
      if (!rm) return;
      const key = rm.getAttribute("data-remove-pill");
      if (key === "search") {
        currentSearch = "";
        render();
        emit("search");
      } else if (key && Object.prototype.hasOwnProperty.call(currentFilters, key)) {
        currentFilters[key] = "all";
        render();
        emit("filters");
      }
    });

    clearAllBtn.addEventListener("click", () => {
      currentSearch = "";
      currentFilters = { strategy: "all", sector: "all", valCap: "all" };
      popOpen = false;
      render();
      emit("filters");
    });

    function onDocClick(e) {
      if ((popOpen || colPopOpen) && !container.contains(e.target)) {
        popOpen = false;
        colPopOpen = false;
        render();
      }
    }
    document.addEventListener("click", onDocClick);

    render();

    return {
      setCounts(nextCounts) {
        counts = Object.assign({}, counts, nextCounts || {});
        render();
      },
      setPreset(p) {
        currentPreset = p;
        render();
      },
      setView(v) {
        if (views.includes(v)) {
          currentView = v;
          render();
        }
      },
      setColumns(nextColumns, nextVisible) {
        if (Array.isArray(nextColumns)) columns = nextColumns;
        if (Array.isArray(nextVisible)) visibleColumns = nextVisible.slice();
        render();
      },
      setCollectionConfig(cfg) {
        if (!cfg) return;
        if (cfg.collectionMode) collectionMode = cfg.collectionMode;
        if (Array.isArray(cfg.presets) && cfg.presets.length) {
          presets = cfg.presets;
          currentPreset = cfg.preset || presets[0].id;
        }
        if (Array.isArray(cfg.views) && cfg.views.length) {
          views = cfg.views;
          if (!views.includes(currentView)) currentView = views[0];
        }
        if (Array.isArray(cfg.columns)) {
          columns = cfg.columns;
          visibleColumns = Array.isArray(cfg.visibleColumns)
            ? cfg.visibleColumns.slice()
            : columns.filter((c) => c.defaultVisible !== false).map((c) => c.key);
        }
        if (cfg.resetFilters) {
          currentSearch = "";
          currentFilters = { strategy: "all", sector: "all", valCap: "all" };
        }
        popOpen = false;
        colPopOpen = false;
        render();
      },
      clearFilters() {
        currentSearch = "";
        currentFilters = { strategy: "all", sector: "all", valCap: "all" };
        popOpen = false;
        render();
        emit("filters");
      },
      setViewMode(m) {
        currentViewMode = m;
        render();
      },
      getState,
      destroy() {
        document.removeEventListener("click", onDocClick);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.listViewBar = { mount };
})();

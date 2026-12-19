/* 00 全局壳层与导航 · 三段式手风琴左侧主导航（Sidebar Nav）· 单一事实源组件
 * 暴露：window.PPBModules.shellNav.{ mount, createDefaultSchema }
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const ICONS = {
    workbench: '<svg class="sn-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="7" height="12" rx="1.4"/><rect x="11" y="2" width="3" height="6.5" rx="1"/><rect x="11" y="10.5" width="3" height="3.5" rx="1"/></svg>',
    rotation: '<svg class="sn-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 7a5 5 0 1 0-1.1 4.2"/><path d="M13 3.5V7H9.5"/></svg>',
    breakout: '<svg class="sn-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 11.5L6.5 7.5L9.2 9.5L13.5 4"/><path d="M10.5 4h3v3"/></svg>',
    dividend: '<svg class="sn-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M8 5.2v5.6M5.8 7.6h4.4"/></svg>',
    holdings: '<svg class="sn-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="3.2" cy="4.2" r="0.8" fill="currentColor"/><path d="M6 4.2h7.5"/><circle cx="3.2" cy="8" r="0.8" fill="currentColor"/><path d="M6 8h7.5"/><circle cx="3.2" cy="11.8" r="0.8" fill="currentColor"/><path d="M6 11.8h7.5"/></svg>',
    ledger: '<svg class="sn-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="2.2" width="10" height="11.6" rx="1.5"/><path d="M5.6 5.6h4.8M5.6 8.2h4.8M5.6 10.8h3"/></svg>',
    analytics: '<svg class="sn-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12.5h11"/><path d="M3.5 10l3-3.2 2.5 2L13 4.2"/><path d="M10.5 4.2H13v2.5"/></svg>',
    settings: '<svg class="sn-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5h11"/><circle cx="5.5" cy="4.5" r="1.4" fill="var(--surface)"/><path d="M2.5 8.5h11"/><circle cx="10.5" cy="8.5" r="1.4" fill="var(--surface)"/><path d="M2.5 12.5h11"/><circle cx="6.5" cy="12.5" r="1.4" fill="var(--surface)"/></svg>',
    collapse: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="1.8"/><path d="M6 2.5v11"/></svg>'
  };

  function createDefaultSchema() {
    return {
      brand: { mark: "P", example: "个人投资系统", abstract: "业务系统内核（L 型）" },
      hub: {
        key: "workbench",
        icon: "workbench",
        labelEx: "工作台",
        labelAbs: "01 行动枢纽",
        pattern: "01 工作台"
      },
      strategySecLabel: { example: "策略作业", abstract: "纵向专属业务域（单组展开）" },
      strategyGroups: [
        {
          id: "rotation",
          icon: "rotation",
          labelEx: "策略 A · 周期轮动",
          labelAbs: "业务线 A（主线）",
          defaultChild: "rot-trend",
          children: [
            { key: "rot-trend", labelEx: "趋势划分", labelAbs: "对象趋势详情（04）", tagEx: "", tagAbs: "04 详情", pattern: "04 对象详情" },
            { key: "rot-decision", labelEx: "月度决策", labelAbs: "周期决策单（05）", tagEx: "", tagAbs: "05 决策", pattern: "05 决策工作" }
          ]
        },
        {
          id: "breakout",
          icon: "breakout",
          labelEx: "策略 B · 趋势突破",
          labelAbs: "业务线 B（独立）",
          tagEx: "B",
          tagAbs: "B",
          defaultChild: "brk-scan",
          children: [
            { key: "brk-scan", labelEx: "突破扫描", labelAbs: "信号队列（03）", tagEx: "规划", tagAbs: "规划", pattern: "03 集合列表" },
            { key: "brk-check", labelEx: "开仓核对", labelAbs: "执行裁决（05）", tagEx: "规划", tagAbs: "规划", pattern: "05 决策工作" }
          ]
        },
        {
          id: "dividend",
          icon: "dividend",
          labelEx: "策略 C · 永续红利",
          labelAbs: "业务线 C（压舱）",
          tagEx: "C",
          tagAbs: "C",
          defaultChild: "div-funnel",
          children: [
            { key: "div-funnel", labelEx: "股息漏斗", labelAbs: "筛选池（03）", tagEx: "", tagAbs: "03 漏斗", pattern: "03 集合列表" }
          ]
        }
      ],
      globalSecLabel: { example: "全局资产", abstract: "横向跨业务共用（页内切标签）" },
      globalItems: [
        { key: "holdings", icon: "holdings", labelEx: "当前持仓", labelAbs: "派生持仓视图（03）", pattern: "03 集合列表" },
        { key: "ledger", icon: "ledger", labelEx: "资金台账", labelAbs: "资金总账与流水（03）", pattern: "03 集合列表" },
        { key: "analytics", icon: "analytics", labelEx: "策略评估", labelAbs: "跨线分析洞察（02）", pattern: "02 分析洞察" }
      ],
      footerItem: {
        key: "form",
        icon: "settings",
        labelEx: "系统设置",
        labelAbs: "系统配置与规则（06）",
        tagEx: "",
        tagAbs: "06 配置",
        pattern: "06 录入与配置"
      }
    };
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
    const schema = opts.schema || createDefaultSchema();
    let activeKey = opts.activeKey || schema.hub.key;
    const expandedGroups = new Set(
      opts.expandedGroup === null ? [] : [opts.expandedGroup !== undefined ? opts.expandedGroup : "rotation"]
    );
    let collapsed = Boolean(opts.collapsed);
    let viewMode = opts.viewMode || "example";
    let badges = Object.assign({}, opts.badges || {});
    let freshness = Object.assign(
      { textExample: "数据同步正常", textAbstract: "数据源新鲜度状态", stale: false },
      opts.freshness || {}
    );

    function findItemByKey(key) {
      if (schema.hub && schema.hub.key === key) return { item: schema.hub, group: null };
      if (schema.footerItem && schema.footerItem.key === key) return { item: schema.footerItem, group: null };
      for (const g of schema.strategyGroups || []) {
        for (const ch of g.children || []) {
          if (ch.key === key) return { item: ch, group: g };
        }
      }
      for (const it of schema.globalItems || []) {
        if (it.key === key) return { item: it, group: null };
      }
      return null;
    }

    function badgeHtml(key) {
      const b = badges[key];
      if (!b) return "";
      if (typeof b.count === "number" && b.count > 0) {
        return '<span class="sn-badge">' + b.count + "</span>";
      }
      if (b.dot) {
        return '<span class="sn-dot" aria-label="待处理"></span>';
      }
      return "";
    }

    function hasAlert(key) {
      const b = badges[key];
      return Boolean(b && ((typeof b.count === "number" && b.count > 0) || b.dot));
    }

    function groupHasAlert(group) {
      return (group.children || []).some((ch) => hasAlert(ch.key));
    }

    function render() {
      const isAbs = viewMode === "abstract";
      const brandText = isAbs ? schema.brand.abstract : schema.brand.example;

      const hub = schema.hub;
      const hubLabel = isAbs ? hub.labelAbs : hub.labelEx;
      const hubHtml =
        '<button type="button" class="sn-item" data-nav-key="' + hub.key + '" ' +
          'aria-current="' + (activeKey === hub.key ? "page" : "false") + '" ' +
          'data-has-alert="' + (hasAlert(hub.key) ? "true" : "false") + '" ' +
          'title="' + escapeHtml(hubLabel) + '">' +
          '<span class="sn-item__left">' + (ICONS[hub.icon] || "") + '<span class="sn-item__text">' + escapeHtml(hubLabel) + "</span></span>" +
          '<span class="sn-item__right">' + badgeHtml(hub.key) + "</span>" +
        "</button>";

      const groupsHtml = (schema.strategyGroups || [])
        .map((g) => {
          const kids = g.children || [];
          const gLabel = isAbs ? g.labelAbs : g.labelEx;
          /* 仅含 1 个页面的策略直接渲染为一级直达入口，避免无意义的“单子项下拉折叠” */
          if (kids.length === 1) {
            const only = kids[0];
            const bHtml = badgeHtml(only.key);
            const isAct = activeKey === only.key;
            return (
              '<button type="button" class="sn-item" data-nav-key="' + only.key + '" ' +
                'aria-current="' + (isAct ? "page" : "false") + '" ' +
                'data-has-alert="' + (hasAlert(only.key) ? "true" : "false") + '" ' +
                'title="' + escapeHtml(gLabel) + '">' +
                '<span class="sn-item__left">' + (ICONS[g.icon] || "") + '<span class="sn-item__text">' + escapeHtml(gLabel) + "</span></span>" +
                '<span class="sn-item__right">' + bHtml + "</span>" +
              "</button>"
            );
          }

          const isExp = expandedGroups.has(g.id);
          const isGroupActive = kids.some((c) => c.key === activeKey);
          const gAlert = groupHasAlert(g);
          const childrenHtml = kids
            .map((ch) => {
              const chLabel = isAbs ? ch.labelAbs : ch.labelEx;
              const tagTxt = isAbs ? ch.tagAbs : ch.tagEx;
              const bHtml = badgeHtml(ch.key);
              return (
                '<button type="button" class="sn-subitem" data-nav-key="' + ch.key + '" data-group-id="' + g.id + '" ' +
                  'aria-current="' + (activeKey === ch.key ? "page" : "false") + '" ' +
                  'title="' + escapeHtml(gLabel + " · " + chLabel) + '">' +
                  '<span class="sn-item__text">' + escapeHtml(chLabel) + "</span>" +
                  '<span class="sn-item__right">' + bHtml + (!bHtml && tagTxt ? '<span class="sn-tag">' + escapeHtml(tagTxt) + "</span>" : "") + "</span>" +
                "</button>"
              );
            })
            .join("");

          return (
            '<div class="sn-group" data-group="' + g.id + '" data-expanded="' + (isExp ? "true" : "false") + '" data-has-active="' + (isGroupActive ? "true" : "false") + '">' +
              '<button type="button" class="sn-group__head" data-toggle-group="' + g.id + '" aria-expanded="' + (isExp ? "true" : "false") + '" ' +
                'data-has-alert="' + (gAlert ? "true" : "false") + '" title="' + escapeHtml(gLabel) + '">' +
                '<span class="sn-item__left">' + (ICONS[g.icon] || "") + '<span class="sn-item__text">' + escapeHtml(gLabel) + "</span></span>" +
                '<span class="sn-item__right">' +
                  (!isExp && gAlert ? '<span class="sn-dot" aria-hidden="true"></span>' : "") +
                  '<span class="sn-group__chev" aria-hidden="true">▸</span>' +
                "</span>" +
              "</button>" +
              '<div class="sn-group__children">' + childrenHtml + "</div>" +
            "</div>"
          );
        })
        .join("");

      const globalsHtml = (schema.globalItems || [])
        .map((it) => {
          const lbl = isAbs ? it.labelAbs : it.labelEx;
          const tagTxt = isAbs ? it.tagAbs : it.tagEx;
          const bHtml = badgeHtml(it.key);
          return (
            '<button type="button" class="sn-item" data-nav-key="' + it.key + '" ' +
              'aria-current="' + (activeKey === it.key ? "page" : "false") + '" ' +
              'data-has-alert="' + (hasAlert(it.key) ? "true" : "false") + '" ' +
              'title="' + escapeHtml(lbl) + '">' +
              '<span class="sn-item__left">' + (ICONS[it.icon] || "") + '<span class="sn-item__text">' + escapeHtml(lbl) + "</span></span>" +
              '<span class="sn-item__right">' + bHtml + (!bHtml && tagTxt ? '<span class="sn-tag">' + escapeHtml(tagTxt) + "</span>" : "") + "</span>" +
            "</button>"
          );
        })
        .join("");

      const ft = schema.footerItem;
      const ftLabel = isAbs ? ft.labelAbs : ft.labelEx;
      const ftTag = isAbs ? ft.tagAbs : ft.tagEx;
      const ftHtml =
        '<button type="button" class="sn-item" data-nav-key="' + ft.key + '" ' +
          'aria-current="' + (activeKey === ft.key ? "page" : "false") + '" ' +
          'title="' + escapeHtml(ftLabel) + '">' +
          '<span class="sn-item__left">' + (ICONS[ft.icon] || "") + '<span class="sn-item__text">' + escapeHtml(ftLabel) + "</span></span>" +
          '<span class="sn-item__right">' + (ftTag ? '<span class="sn-tag">' + escapeHtml(ftTag) + "</span>" : "") + "</span>" +
        "</button>";

      const freshTxt = isAbs ? freshness.textAbstract : freshness.textExample;

      container.innerHTML =
        '<aside class="sn" data-collapsed="' + (collapsed ? "true" : "false") + '" aria-label="系统主导航">' +
          '<div class="sn-brand-row">' +
            '<div class="sn-brand" title="' + escapeHtml(brandText) + '">' +
              '<span class="sn-brand__dot">' + escapeHtml(schema.brand.mark) + "</span>" +
              '<span class="sn-brand__text">' + escapeHtml(brandText) + "</span>" +
            "</div>" +
            '<button type="button" class="sn-collapse-btn" data-role="toggle-collapse" ' +
              'aria-label="' + (collapsed ? "展开左侧导航" : "收起左侧导航以放大画布") + '" ' +
              'title="' + (collapsed ? "展开侧栏" : "收起侧栏（给趋势图/宽表让出空间）") + '">' +
              ICONS.collapse +
            "</button>" +
          "</div>" +

          '<nav class="sn-body">' +
            '<div class="sn-sec">' + hubHtml + "</div>" +

            '<div class="sn-sec sn-sec--sep">' +
              '<div class="sn-sec__label">' + escapeHtml(isAbs ? schema.strategySecLabel.abstract : schema.strategySecLabel.example) + "</div>" +
              groupsHtml +
            "</div>" +

            '<div class="sn-sec sn-sec--sep">' +
              '<div class="sn-sec__label">' + escapeHtml(isAbs ? schema.globalSecLabel.abstract : schema.globalSecLabel.example) + "</div>" +
              globalsHtml +
            "</div>" +
          "</nav>" +

          '<div class="sn-foot">' +
            ftHtml +
            '<button type="button" class="sn-status" data-role="open-sync" title="' + escapeHtml(freshTxt + " · 点击执行日终更新 / 查看同步详情") + '">' +
              '<span class="sn-status__left">' +
                '<span class="sn-status__dot" data-stale="' + (freshness.stale ? "true" : "false") + '"></span>' +
                '<span class="sn-status__text">' + escapeHtml(freshTxt) + "</span>" +
              "</span>" +
              '<span class="sn-status__act" aria-hidden="true">↻</span>' +
            "</button>" +
          "</div>" +
        "</aside>";

      /* 绑定事件 */
      const syncBtn = container.querySelector('[data-role="open-sync"]');
      if (syncBtn) {
        syncBtn.addEventListener("click", () => {
          if (typeof opts.onSyncClick === "function") opts.onSyncClick();
        });
      }

      const collapseBtn = container.querySelector('[data-role="toggle-collapse"]');
      if (collapseBtn) {
        collapseBtn.addEventListener("click", () => {
          collapsed = !collapsed;
          render();
          if (typeof opts.onCollapseChange === "function") opts.onCollapseChange(collapsed);
        });
      }

      container.querySelectorAll("[data-toggle-group]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const gid = btn.getAttribute("data-toggle-group");
          const group = (schema.strategyGroups || []).find((g) => g.id === gid);
          if (!group) return;

          if (collapsed) {
            /* 收起态点击策略图标：直接进入该策略默认子页并展开该组记录 */
            expandedGroups.add(gid);
            if (group.defaultChild) {
              activeKey = group.defaultChild;
              const found = findItemByKey(activeKey);
              render();
              if (found && typeof opts.onNavigate === "function") {
                opts.onNavigate(found.item, { group: found.group, source: "collapsed-group" });
              }
            }
            return;
          }

          /* 独立展开/收起：切换本组时不自动折叠其他已展开的二级菜单，保持侧栏位置稳定 */
          if (expandedGroups.has(gid)) {
            expandedGroups.delete(gid);
            render();
          } else {
            expandedGroups.add(gid);
            if (opts.autoNavigateOnGroupOpen !== false && group.defaultChild) {
              const alreadyInGroup = (group.children || []).some((c) => c.key === activeKey);
              if (!alreadyInGroup) {
                activeKey = group.defaultChild;
                const found = findItemByKey(activeKey);
                render();
                if (found && typeof opts.onNavigate === "function") {
                  opts.onNavigate(found.item, { group: found.group, source: "group-expand" });
                }
                return;
              }
            }
            render();
          }
        });
      });

      container.querySelectorAll("[data-nav-key]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const key = btn.getAttribute("data-nav-key");
          const found = findItemByKey(key);
          if (!found) return;
          activeKey = key;
          if (found.group && (found.group.children || []).length > 1) {
            expandedGroups.add(found.group.id);
          }
          render();
          if (typeof opts.onNavigate === "function") {
            opts.onNavigate(found.item, { group: found.group, source: "nav-click" });
          }
        });
      });
    }

    render();

    return {
      setActive(key) {
        const found = findItemByKey(key);
        activeKey = key;
        if (found && found.group && (found.group.children || []).length > 1) {
          expandedGroups.add(found.group.id);
        }
        render();
      },
      setBadges(next) {
        badges = Object.assign({}, next || {});
        render();
      },
      setCollapsed(flag) {
        collapsed = Boolean(flag);
        render();
      },
      setViewMode(m) {
        viewMode = m;
        render();
      },
      setFreshness(next) {
        freshness = Object.assign({}, freshness, next || {});
        render();
      },
      getState() {
        return { activeKey, expandedGroups: Array.from(expandedGroups), collapsed, viewMode };
      },
      destroy() {
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.shellNav = { mount, createDefaultSchema };
})();

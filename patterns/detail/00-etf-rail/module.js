/* 00 左侧分组对象池栏（ETF Track Rail）· 单一事实源组件
 * 暴露：window.PPBModules.detailEtfRail.mount(container, options)
 * 职责：在趋势划分页左侧固定宽度直接展示 10 分组 × 25 只 ETF，支持搜索、快筛（全部 / 上行）与一键切换。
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
    const ENG = window.PPBModules.detailTrendEngine;

    let summaries = opts.summaries || [];
    let activeId = opts.activeId || (summaries[0] ? summaries[0].id : "");
    let viewMode = opts.viewMode || "example";
    let filter = "all"; // all | up
    let query = "";

    function fmtPct(v, d) {
      return ENG ? ENG.fmtPct(v, d) : String(v);
    }

    function getOrderedVisibleIds() {
      const q = query.trim().toLowerCase();
      const filtered = summaries.filter((it) => {
        if (filter === "up" && !it.inUpSwing) return false;
        if (q) {
          const hay = (it.nameEx + " " + it.nameAbs + " " + it.code + " " + it.trackEx + " " + it.trackAbs).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });
      const tracks = (ENG && ENG.TRACKS) || [];
      const groups = {};
      filtered.forEach((it) => {
        if (!groups[it.trackId]) groups[it.trackId] = [];
        groups[it.trackId].push(it.id);
      });
      const ordered = [];
      tracks.forEach((tr) => {
        if (groups[tr.id]) ordered.push.apply(ordered, groups[tr.id]);
      });
      return ordered;
    }

    function stepVisible(delta) {
      const ids = getOrderedVisibleIds();
      if (!ids.length) {
        if (opts.onStep) opts.onStep(delta);
        return;
      }
      const curIdx = ids.indexOf(activeId);
      const nextIdx = curIdx === -1
        ? (delta > 0 ? 0 : ids.length - 1)
        : (curIdx + delta + ids.length) % ids.length;
      const nextId = ids[nextIdx];
      if (!nextId) return;
      activeId = nextId;
      renderList(true);
      if (opts.onSelectEtf) opts.onSelectEtf(nextId);
    }

    function onDocKeydown(e) {
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!container.offsetParent) return;
      const anyModalOpen = Array.from(document.querySelectorAll('[role="dialog"]'))
        .some((el) => el.parentElement && !el.parentElement.hidden);
      if (anyModalOpen) return;
      if (e.key === "[" || e.key === "ArrowUp") {
        e.preventDefault();
        stepVisible(-1);
      } else if (e.key === "]" || e.key === "ArrowDown") {
        e.preventDefault();
        stepVisible(1);
      }
    }

    document.addEventListener("keydown", onDocKeydown);

    function renderList(scrollActive) {
      const listEl = container.querySelector('[data-role="rail-list"]');
      if (!listEl) return;
      const isAbs = viewMode === "abstract";
      const q = query.trim().toLowerCase();

      const filtered = summaries.filter((it) => {
        if (filter === "up" && !it.inUpSwing) return false;
        if (q) {
          const hay = (it.nameEx + " " + it.nameAbs + " " + it.code + " " + it.trackEx + " " + it.trackAbs).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      if (!filtered.length) {
        listEl.innerHTML = '<div class="dt-rail-empty">无匹配标的</div>';
        return;
      }

      const tracks = (ENG && ENG.TRACKS) || [];
      const groups = {};
      filtered.forEach((it) => {
        if (!groups[it.trackId]) groups[it.trackId] = [];
        groups[it.trackId].push(it);
      });

      const html = tracks
        .filter((tr) => groups[tr.id] && groups[tr.id].length)
        .map((tr) => {
          const items = groups[tr.id];
          const itemsHtml = items
            .map((it) => {
              const isActive = it.id === activeId;
              const dotCls = it.inUpSwing ? "dt-rail-dot--buy" : "dt-rail-dot--bot";
              const name = isAbs ? it.nameAbs : it.nameEx;

              return (
                '<button type="button" class="dt-rail-item" data-etf-id="' + escapeHtml(it.id) + '" aria-selected="' + (isActive ? "true" : "false") + '" title="' + escapeHtml(name + " " + it.code + " · " + (it.inUpSwing ? "上行阶段" : "下行阶段")) + '">' +
                  '<span class="dt-rail-item-left">' +
                    '<span class="dt-rail-dot ' + dotCls + '"></span>' +
                    '<span class="dt-rail-name">' + escapeHtml(name) + "</span>" +
                  "</span>" +
                  '<span class="dt-rail-pct ' + (it.inUpSwing ? "dt-rail-pct--buy" : "") + '">' + fmtPct(it.pctFromLow, 0) + "</span>" +
                "</button>"
              );
            })
            .join("");

          return (
            '<div class="dt-rail-group">' +
              '<div class="dt-rail-group-title">' +
                "<span>" + escapeHtml(isAbs ? tr.nameAbs : tr.nameEx) + "</span>" +
                '<span class="dt-rail-group-cnt">' + items.length + "</span>" +
              "</div>" +
              itemsHtml +
            "</div>"
          );
        })
        .join("");

      listEl.innerHTML = html;
      listEl.querySelectorAll("[data-etf-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const nextId = btn.getAttribute("data-etf-id");
          if (!nextId) return;
          activeId = nextId;
          renderList(false);
          if (opts.onSelectEtf) opts.onSelectEtf(nextId);
        });
      });
      if (scrollActive) {
        const selBtn = listEl.querySelector('.dt-rail-item[aria-selected="true"]');
        if (selBtn && typeof selBtn.scrollIntoView === "function") {
          selBtn.scrollIntoView({ block: "nearest" });
        }
      }
    }

    function renderShell() {
      const total = summaries.length;
      const upCount = summaries.filter((s) => s.inUpSwing).length;
      const isAbs = viewMode === "abstract";

      container.innerHTML =
        '<aside class="dt-rail" aria-label="对象池列表">' +
          '<div class="dt-rail-head">' +
            '<div class="dt-rail-title-row">' +
              '<span class="dt-rail-title">' + (isAbs ? "同族对象池" : "赛道 ETF") + "</span>" +
              '<span class="dt-rail-meta">' + total + " 只 · 上行 " + upCount + "</span>" +
            "</div>" +
            '<input type="search" class="dt-rail-search" data-role="rail-search" placeholder="搜名称 / 代码 / 赛道…" value="' + escapeHtml(query) + '" />' +
            '<div class="dt-rail-filters" role="group" aria-label="对象快筛">' +
              '<button type="button" class="dt-rail-fbtn" data-filter="all" aria-pressed="' + (filter === "all") + '">全部 ' + total + "</button>" +
              '<button type="button" class="dt-rail-fbtn" data-filter="up" aria-pressed="' + (filter === "up") + '">上行 ' + upCount + "</button>" +
            "</div>" +
          "</div>" +
          '<div class="dt-rail-list" data-role="rail-list"></div>' +
        "</aside>";

      const inp = container.querySelector('[data-role="rail-search"]');
      if (inp) {
        inp.addEventListener("input", () => {
          query = inp.value;
          renderList();
        });
      }

      container.querySelectorAll("[data-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          filter = btn.getAttribute("data-filter");
          container.querySelectorAll("[data-filter]").forEach((b) => {
            b.setAttribute("aria-pressed", b === btn ? "true" : "false");
          });
          renderList();
        });
      });

      renderList();
    }

    renderShell();

    return {
      setData(nextActiveId, nextSummaries) {
        if (nextActiveId) activeId = nextActiveId;
        if (Array.isArray(nextSummaries)) {
          summaries = nextSummaries;
          renderShell();
        } else {
          renderList();
        }
      },
      setViewMode(m) {
        viewMode = m || "example";
        renderShell();
      },
      destroy() {
        document.removeEventListener("keydown", onDocKeydown);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.detailEtfRail = { mount };
})();

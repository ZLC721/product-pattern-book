/* 03 横向切 · 对象切片镜（Entity Slice）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.analyticsEntitySlice.mount(container, options)
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const ENTITIES_NORMAL = [
    { id: "e1", nameEx: "蓝筹样本 A", nameAbs: "对象 01", groupEx: "策略 A · 核心趋势", groupAbs: "分组 A", contrib: 5.4, dd: -3.8, weight: 22, quad: "engine" },
    { id: "e2", nameEx: "科技样本 D", nameAbs: "对象 02", groupEx: "策略 A · 核心趋势", groupAbs: "分组 A", contrib: 4.0, dd: -6.1, weight: 18, quad: "highvol" },
    { id: "e3", nameEx: "高息样本 E", nameAbs: "对象 03", groupEx: "策略 C · 红利压舱", groupAbs: "分组 C", contrib: 3.1, dd: -2.1, weight: 24, quad: "engine" },
    { id: "e4", nameEx: "公用样本 F", nameAbs: "对象 04", groupEx: "策略 C · 红利压舱", groupAbs: "分组 C", contrib: 1.2, dd: -1.9, weight: 12, quad: "idle" },
    { id: "e5", nameEx: "周期样本 B", nameAbs: "对象 05", groupEx: "策略 B · 波段轮动", groupAbs: "分组 B", contrib: -1.4, dd: -7.6, weight: 13, quad: "drag", alert: "warn" },
    { id: "e6", nameEx: "消费样本 C", nameAbs: "对象 06", groupEx: "策略 B · 波段轮动", groupAbs: "分组 B", contrib: -0.9, dd: -5.4, weight: 11, quad: "drag", alert: "warn" }
  ];

  const ENTITIES_WARN = [
    { id: "e1", nameEx: "蓝筹样本 A", nameAbs: "对象 01", groupEx: "策略 A · 核心趋势", groupAbs: "分组 A", contrib: 5.4, dd: -3.8, weight: 22, quad: "engine" },
    { id: "e2", nameEx: "科技样本 D", nameAbs: "对象 02", groupEx: "策略 A · 核心趋势", groupAbs: "分组 A", contrib: 4.0, dd: -6.1, weight: 18, quad: "highvol" },
    { id: "e3", nameEx: "高息样本 E", nameAbs: "对象 03", groupEx: "策略 C · 红利压舱", groupAbs: "分组 C", contrib: 3.1, dd: -2.1, weight: 24, quad: "engine" },
    { id: "e4", nameEx: "公用样本 F", nameAbs: "对象 04", groupEx: "策略 C · 红利压舱", groupAbs: "分组 C", contrib: 1.2, dd: -1.9, weight: 12, quad: "idle" },
    { id: "e5", nameEx: "周期样本 B", nameAbs: "对象 05", groupEx: "策略 B · 波段轮动", groupAbs: "分组 B", contrib: -3.6, dd: -9.8, weight: 14, quad: "drag", alert: "warn" },
    { id: "e6", nameEx: "消费样本 C", nameAbs: "对象 06", groupEx: "策略 B · 波段轮动", groupAbs: "分组 B", contrib: -2.1, dd: -7.2, weight: 10, quad: "drag", alert: "warn" }
  ];

  const VIEWS = [
    { key: "pareto", labelEx: "排行", labelAbs: "Top 排行" },
    { key: "group", labelEx: "分组", labelAbs: "分层切片" },
    { key: "quadrant", labelEx: "象限", labelAbs: "二维象限" }
  ];

  const QUAD_META = {
    engine: { labelEx: "核心引擎（高贡献 · 低回撤）", labelAbs: "象限 I · 优质引擎" },
    highvol: { labelEx: "高波博弈（高贡献 · 高回撤）", labelAbs: "象限 II · 高波区" },
    idle: { labelEx: "低效占仓（低贡献 · 低回撤）", labelAbs: "象限 III · 观察区" },
    drag: { labelEx: "拖累失血（负贡献 · 高回撤）", labelAbs: "象限 IV · 异常拖累", alert: "warn" }
  };

  function fmtPct(v) {
    return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%";
  }

  function mount(container, options) {
    const opts = options || {};
    let currentView = VIEWS.some((v) => v.key === opts.view) ? opts.view : "pareto";
    let currentMode = opts.mode || "normal";
    let currentViewMode = opts.viewMode || "example";
    let selectedId = "e5";

    function getList() {
      return currentMode === "warn" ? ENTITIES_WARN : ENTITIES_NORMAL;
    }

    function getSummary() {
      const list = getList();
      const sel = list.find((e) => e.id === selectedId) || list[0];
      return { view: currentView, mode: currentMode, selectedEntityId: sel.id };
    }

    function render() {
      const isAbs = currentViewMode === "abstract";
      const isStale = currentMode === "stale";
      const isEmpty = currentMode === "empty";
      const list = getList();
      const sel = list.find((e) => e.id === selectedId) || list[0];
      selectedId = sel.id;

      const negItems = list.filter((e) => e.contrib < 0).sort((a, b) => a.contrib - b.contrib);
      const negSum = negItems.reduce((s, e) => s + Math.abs(e.contrib), 0);
      const topNegShare = negSum > 0 && negItems[0] ? Math.round((Math.abs(negItems[0].contrib) / negSum) * 100) : 0;

      const segHtml = VIEWS.map(
        (v) =>
          '<button type="button" class="an-es-seg-btn" data-es-view="' + v.key + '" aria-pressed="' + (v.key === currentView ? "true" : "false") + '">' +
            (isAbs ? v.labelAbs : v.labelEx) +
          "</button>"
      ).join("");

      let bodyHtml = "";
      if (isEmpty) {
        bodyHtml =
          '<div class="an-es-empty">' +
            (isAbs ? "无对象样本数据 · 注入明细对象后自动按排行 / 分组 / 二维象限切片" : "当前视角尚无持仓或成交对象样本 · 录入首笔记录后自动生成对象切片") +
          "</div>";
      } else if (currentView === "pareto") {
        const sorted = list.slice().sort((a, b) => a.contrib - b.contrib);
        const maxAbs = Math.max.apply(null, sorted.map((x) => Math.abs(x.contrib)).concat([1]));
        bodyHtml =
          '<div class="an-es-pareto">' +
            sorted
              .map((e) => {
                const pctW = Math.max(8, Math.round((Math.abs(e.contrib) / maxAbs) * 100));
                const isPos = e.contrib >= 0;
                const isSel = e.id === selectedId;
                return (
                  '<button type="button" class="an-es-row" data-eid="' + e.id + '" data-alert="' + (e.alert || "none") + '" aria-pressed="' + (isSel ? "true" : "false") + '">' +
                    '<div class="an-es-entity">' +
                      '<span class="an-es-entity__name">' + (isAbs ? e.nameAbs : e.nameEx) + "</span>" +
                      '<span class="an-es-entity__meta">' + (isAbs ? e.groupAbs : e.groupEx) + "</span>" +
                    "</div>" +
                    '<span class="an-es-num ' + (isPos ? "an-es-num--pos" : "an-es-num--neg") + '">' + fmtPct(e.contrib) + "</span>" +
                    '<div class="an-es-bipolar" aria-hidden="true">' +
                      '<div class="an-es-bipolar__neg">' + (!isPos ? '<span class="an-es-bar an-es-bar--neg" style="width:' + pctW + '%;"></span>' : "") + "</div>" +
                      '<div class="an-es-bipolar__zero"></div>' +
                      '<div class="an-es-bipolar__pos">' + (isPos ? '<span class="an-es-bar an-es-bar--pos" style="width:' + pctW + '%;"></span>' : "") + "</div>" +
                    "</div>" +
                    '<span class="an-es-num an-es-num--muted an-es-col-hide">回撤 ' + fmtPct(e.dd) + "</span>" +
                    '<span class="an-es-num an-es-num--muted an-es-col-hide">权重 ' + e.weight + "%</span>" +
                  "</button>"
                );
              })
              .join("") +
          "</div>";
      } else if (currentView === "group") {
        const map = {};
        list.forEach((e) => {
          const gk = isAbs ? e.groupAbs : e.groupEx;
          if (!map[gk]) map[gk] = { name: gk, contrib: 0, count: 0, maxDd: 0, weight: 0, warn: false };
          map[gk].contrib += e.contrib;
          map[gk].count += 1;
          map[gk].weight += e.weight;
          if (e.dd < map[gk].maxDd) map[gk].maxDd = e.dd;
          if (e.alert === "warn") map[gk].warn = true;
        });
        bodyHtml =
          '<div class="an-es-groups">' +
            Object.values(map)
              .map((g) => {
                const pos = g.contrib >= 0;
                return (
                  '<div class="an-es-gcard" data-alert="' + (g.warn ? "warn" : "none") + '">' +
                    '<div class="an-es-gcard__top">' +
                      "<span>" + g.name + "</span>" +
                      '<span class="an-es-chip' + (g.warn ? " an-es-chip--warn" : "") + '">' + g.count + " 个对象</span>" +
                    "</div>" +
                    '<div class="an-es-gcard__val ' + (pos ? "an-es-num--pos" : "an-es-num--neg") + '">' + fmtPct(g.contrib) + "</div>" +
                    '<div class="an-es-gcard__kv">' +
                      "<span>最深单标的回撤 " + fmtPct(g.maxDd) + "</span>" +
                      "<span>合计权重 " + g.weight + "%</span>" +
                    "</div>" +
                  "</div>"
                );
              })
              .join("") +
          "</div>";
      } else {
        /* 二维张力象限（原生 SVG：X轴=回撤代价，Y轴=收益贡献） */
        const W = 520;
        const H = 224;
        const padL = 42;
        const padR = 20;
        const padT = 18;
        const padB = 28;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const mapX = (dd) => padL + (Math.min(11, Math.abs(dd)) / 11) * plotW;
        const mapY = (c) => padT + ((7 - c) / 12) * plotH;
        const midX = mapX(5.0);
        const midY = mapY(1.5);

        const dotsSvg = list
          .map((e) => {
            const cx = mapX(e.dd).toFixed(1);
            const cy = mapY(e.contrib).toFixed(1);
            const isSel = e.id === selectedId;
            const fill = e.alert === "warn" ? "#b45309" : e.quad === "engine" ? "#16a34a" : "#52525b";
            const r = isSel ? 7.5 : 5.5;
            return (
              '<g class="an-es-quad-point" data-eid="' + e.id + '">' +
                (isSel ? '<circle cx="' + cx + '" cy="' + cy + '" r="11.5" fill="none" stroke="' + fill + '" stroke-width="1.5" stroke-dasharray="2 2"/>' : "") +
                '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill + '" stroke="#ffffff" stroke-width="1.5"/>' +
                '<text x="' + (parseFloat(cx) + 9).toFixed(1) + '" y="' + (parseFloat(cy) + 4).toFixed(1) + '" font-size="10.5" font-weight="' + (isSel ? "600" : "500") + '" fill="#18181b">' +
                  (isAbs ? e.nameAbs : e.nameEx) +
                "</text>" +
              "</g>"
            );
          })
          .join("");

        const qSummary = Object.keys(QUAD_META)
          .map((qk) => {
            const qm = QUAD_META[qk];
            const items = list.filter((e) => e.quad === qk);
            return (
              '<div class="an-es-qsum" data-alert="' + (qm.alert || "none") + '">' +
                '<div class="an-es-qsum__head">' +
                  "<span>" + (isAbs ? qm.labelAbs : qm.labelEx) + "</span>" +
                  '<span class="an-es-chip' + (qm.alert ? " an-es-chip--warn" : "") + '">' + items.length + "</span>" +
                "</div>" +
                '<div class="an-es-qsum__items">' +
                  (items.length ? items.map((x) => (isAbs ? x.nameAbs : x.nameEx) + " (" + fmtPct(x.contrib) + ")").join(" · ") : "无对象") +
                "</div>" +
              "</div>"
            );
          })
          .join("");

        bodyHtml =
          '<div class="an-es-quad-wrap">' +
            '<div class="an-es-quad-box">' +
              '<svg class="an-es-quad-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="对象二维张力象限图">' +
                '<rect x="' + padL + '" y="' + padT + '" width="' + (midX - padL) + '" height="' + (midY - padT) + '" fill="#f0fdf4" opacity="0.6"/>' +
                '<rect x="' + midX + '" y="' + midY + '" width="' + (W - padR - midX) + '" height="' + (H - padB - midY) + '" fill="#fffbeb" opacity="0.8"/>' +
                '<line x1="' + padL + '" y1="' + (H - padB) + '" x2="' + (W - padR) + '" y2="' + (H - padB) + '" stroke="#d4d4d8" stroke-width="1"/>' +
                '<line x1="' + padL + '" y1="' + padT + '" x2="' + padL + '" y2="' + (H - padB) + '" stroke="#d4d4d8" stroke-width="1"/>' +
                '<line x1="' + midX + '" y1="' + padT + '" x2="' + midX + '" y2="' + (H - padB) + '" stroke="#a1a1aa" stroke-width="1" stroke-dasharray="4 3"/>' +
                '<line x1="' + padL + '" y1="' + midY + '" x2="' + (W - padR) + '" y2="' + midY + '" stroke="#a1a1aa" stroke-width="1" stroke-dasharray="4 3"/>' +
                '<text x="' + (padL + 6) + '" y="' + (padT + 12) + '" font-size="10" fill="#15803d">' + (isAbs ? "高产出 · 低代价" : "核心引擎") + "</text>" +
                '<text x="' + (W - padR - 6) + '" y="' + (H - padB - 6) + '" text-anchor="end" font-size="10" fill="#b45309">' + (isAbs ? "低产出 · 高代价" : "拖累失血") + "</text>" +
                '<text x="' + (W - padR) + '" y="' + (H - 6) + '" text-anchor="end" font-size="10" fill="#71717a">' + (isAbs ? "X 轴：风险/代价 →" : "X 轴：最大回撤代价（红线 5%）→") + "</text>" +
                '<text x="' + padL + '" y="' + (padT - 5) + '" font-size="10" fill="#71717a">' + (isAbs ? "↑ Y 轴：结果贡献" : "↑ Y 轴：收益贡献") + "</text>" +
                dotsSvg +
              "</svg>" +
            "</div>" +
            '<div class="an-es-quad-list">' + qSummary + "</div>" +
          "</div>";
      }

      const footHtml = isEmpty
        ? ""
        : '<div class="an-es-foot" data-alert="' + (sel.alert || "none") + '">' +
            '<div class="an-es-foot__fact">' +
              "<strong>" + (isAbs ? sel.nameAbs : sel.nameEx) + "</strong>" +
              "<span>" + (isAbs ? sel.groupAbs : sel.groupEx) + "</span>" +
              "<span>· 贡献 " + fmtPct(sel.contrib) + "</span>" +
              "<span>· 最大回撤 " + fmtPct(sel.dd) + "</span>" +
              "<span>· 权重 " + sel.weight + "%</span>" +
            "</div>" +
            '<button type="button" class="an-es-drill" data-role="drill-entity">' +
              (isAbs ? "下钻对象详情 ↗" : "打开「" + sel.nameEx + "」详情 ↗") +
            "</button>" +
          "</div>";

      container.innerHTML =
        '<section class="an-es" data-stale="' + (isStale ? "true" : "false") + '" aria-label="03 横向切对象切片镜">' +
          '<div class="an-es-head">' +
            '<div class="an-es-head__left">' +
              '<h2 class="an-es-title">' + (isAbs ? "横向切 · 对象切片" : "持仓对象分布") + "</h2>" +
              (isAbs ? '<span class="an-es-chip">不同对象间对比</span>' : "") +
              (!isEmpty && negItems.length > 0
                ? '<span class="an-es-chip an-es-chip--warn">首位拖累占 ' + topNegShare + "%</span>"
                : "") +
            "</div>" +
            '<div class="an-es-seg" role="group" aria-label="切换对象切片视图">' + segHtml + "</div>" +
          "</div>" +
          '<div class="an-es-body">' + bodyHtml + "</div>" +
          footHtml +
        "</section>";

      container.querySelectorAll("[data-es-view]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = btn.getAttribute("data-es-view");
          if (!next || next === currentView) return;
          currentView = next;
          render();
        });
      });

      container.querySelectorAll("[data-eid]").forEach((el) => {
        el.addEventListener("click", () => {
          const id = el.getAttribute("data-eid");
          if (!id || id === selectedId) return;
          selectedId = id;
          render();
          const obj = getList().find((x) => x.id === selectedId);
          if (typeof opts.onSelectEntity === "function") opts.onSelectEntity(obj);
        });
      });

      const drill = container.querySelector('[data-role="drill-entity"]');
      if (drill) {
        drill.addEventListener("click", () => {
          const obj = getList().find((x) => x.id === selectedId);
          if (typeof opts.onDrillEntity === "function") opts.onDrillEntity(obj);
        });
      }
    }

    render();

    return {
      setView(v) {
        if (!VIEWS.some((x) => x.key === v)) return;
        currentView = v;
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

  window.PPBModules.analyticsEntitySlice = { mount };
})();

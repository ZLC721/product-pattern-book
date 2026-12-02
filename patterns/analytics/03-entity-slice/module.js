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
    engine: { titleEx: "核心引擎", subEx: "高贡献 · 低回撤", titleAbs: "象限 I", subAbs: "高产出 · 低代价" },
    highvol: { titleEx: "高波博弈", subEx: "高贡献 · 高回撤", titleAbs: "象限 II", subAbs: "高产出 · 高代价" },
    idle: { titleEx: "低效占仓", subEx: "低贡献 · 低回撤", titleAbs: "象限 III", subAbs: "低产出 · 低代价" },
    drag: { titleEx: "拖累失血", subEx: "负贡献 · 高回撤", titleAbs: "象限 IV", subAbs: "低产出 · 高代价", alert: "warn" }
  };

  function fmtPct(v) {
    return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%";
  }

  function mount(container, options) {
    const opts = options || {};
    let currentView = VIEWS.some((v) => v.key === opts.view) ? opts.view : "pareto";
    let paretoLayout = "dual"; // dual（默认左右双列对阵：拖累 vs 引擎）| single（紧凑单列总榜）
    let currentMode = opts.mode || "normal";
    let currentViewMode = opts.viewMode || "example";
    let selectedId = "e5";
    let lastQuadW = 0;
    let resizeTimer = null;

    function getQuadWidth() {
      const box = container.querySelector(".an-es-quad-box");
      if (box && box.clientWidth > 260) return Math.round(box.clientWidth - 24);
      const cw = container.clientWidth || 0;
      if (cw > 520) return Math.round((cw - 48) * 0.61);
      return 520;
    }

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
        const posItems = list.filter((e) => e.contrib >= 0).sort((a, b) => b.contrib - a.contrib);
        const posSum = posItems.reduce((s, e) => s + e.contrib, 0);

        const barHtml =
          '<div class="an-es-pareto-bar">' +
            "<span>" + (paretoLayout === "dual" ? "按正负贡献左右对阵，一眼定位核心拖累与主力引擎" : "按统一零轴纵览全部对象贡献排序") + "</span>" +
            '<div class="an-es-subseg" role="group" aria-label="切换排行方式">' +
              '<button type="button" class="an-es-subseg-btn" data-pareto-layout="dual" aria-pressed="' + (paretoLayout === "dual" ? "true" : "false") + '">双列对阵</button>' +
              '<button type="button" class="an-es-subseg-btn" data-pareto-layout="single" aria-pressed="' + (paretoLayout === "single" ? "true" : "false") + '">单列总榜</button>' +
            "</div>" +
          "</div>";

        if (paretoLayout === "dual") {
          const renderColRows = (items, isPos) =>
            items.length
              ? items.map((e) => {
                  const pctW = Math.max(10, Math.round((Math.abs(e.contrib) / maxAbs) * 100));
                  const isSel = e.id === selectedId;
                  return (
                    '<button type="button" class="an-es-drow" data-eid="' + e.id + '" data-alert="' + (e.alert || "none") + '" aria-pressed="' + (isSel ? "true" : "false") + '">' +
                      '<div class="an-es-drow__top">' +
                        '<span><span class="an-es-drow__name">' + (isAbs ? e.nameAbs : e.nameEx) + '</span><span class="an-es-drow__grp">' + (isAbs ? e.groupAbs : e.groupEx) + "</span></span>" +
                        '<span class="an-es-num ' + (isPos ? "an-es-num--pos" : "an-es-num--neg") + '">' + fmtPct(e.contrib) + "</span>" +
                      "</div>" +
                      '<div class="an-es-drow__bot">' +
                        '<div class="an-es-dbar-track"><div class="an-es-dbar-fill ' + (isPos ? "an-es-bar--pos" : "an-es-bar--neg") + '" style="width:' + pctW + '%;"></div></div>' +
                        '<span class="an-es-drow__meta">回撤 ' + fmtPct(e.dd) + " · 权重 " + e.weight + "%</span>" +
                      "</div>" +
                    "</button>"
                  );
                }).join("")
              : '<div style="padding:14px 8px;text-align:center;font-size:11.5px;color:var(--text-muted);">当前区间无负贡献拖累项</div>';

          bodyHtml =
            '<div class="an-es-pareto">' +
              barHtml +
              '<div class="an-es-dual">' +
                '<div class="an-es-col an-es-col--warn">' +
                  '<div class="an-es-col__head">' +
                    "<span>" + (isAbs ? "负贡献 / 拖累列" : "拖累项（负贡献）") + " · " + negItems.length + " 项</span>" +
                    '<span class="an-es-col__sum an-es-num--neg">' + fmtPct(-negSum) + "</span>" +
                  "</div>" +
                  renderColRows(negItems, false) +
                "</div>" +
                '<div class="an-es-col">' +
                  '<div class="an-es-col__head">' +
                    "<span>" + (isAbs ? "正贡献 / 引擎列" : "贡献引擎（正贡献）") + " · " + posItems.length + " 项</span>" +
                    '<span class="an-es-col__sum an-es-num--pos">' + fmtPct(posSum) + "</span>" +
                  "</div>" +
                  renderColRows(posItems, true) +
                "</div>" +
              "</div>" +
            "</div>";
        } else {
          bodyHtml =
            '<div class="an-es-pareto">' +
              barHtml +
              '<div class="an-es-phead" aria-hidden="true">' +
                "<span>" + (isAbs ? "对象 / 分组" : "标的 / 所属策略") + "</span>" +
                "<span>" + (isAbs ? "产出贡献" : "收益贡献") + "</span>" +
                '<span class="an-es-col-hide">正负贡献分布</span>' +
                '<span class="an-es-col-hide">' + (isAbs ? "代价" : "最大回撤") + "</span>" +
                '<span class="an-es-col-hide">权重</span>' +
              "</div>" +
              sorted
                .map((e) => {
                  const pctW = Math.max(8, Math.round((Math.abs(e.contrib) / maxAbs) * 100));
                  const isPos = e.contrib >= 0;
                  const isSel = e.id === selectedId;
                  return (
                    '<button type="button" class="an-es-row" data-eid="' + e.id + '" data-alert="' + (e.alert || "none") + '" aria-pressed="' + (isSel ? "true" : "false") + '">' +
                      '<div class="an-es-entity">' +
                        '<span class="an-es-entity__name">' + (isAbs ? e.nameAbs : e.nameEx) + ' <span style="font-size:10.5px;font-weight:400;color:var(--text-muted);">' + (isAbs ? e.groupAbs : e.groupEx) + "</span></span>" +
                      "</div>" +
                      '<span class="an-es-num ' + (isPos ? "an-es-num--pos" : "an-es-num--neg") + '">' + fmtPct(e.contrib) + "</span>" +
                      '<div class="an-es-bipolar an-es-col-hide" aria-hidden="true">' +
                        '<div class="an-es-bipolar__neg">' + (!isPos ? '<span class="an-es-bar an-es-bar--neg" style="width:' + pctW + '%;"></span>' : "") + "</div>" +
                        '<div class="an-es-bipolar__zero"></div>' +
                        '<div class="an-es-bipolar__pos">' + (isPos ? '<span class="an-es-bar an-es-bar--pos" style="width:' + pctW + '%;"></span>' : "") + "</div>" +
                      "</div>" +
                      '<span class="an-es-num an-es-num--muted an-es-col-hide">' + fmtPct(e.dd) + "</span>" +
                      '<span class="an-es-num an-es-num--muted an-es-col-hide">' + e.weight + "%</span>" +
                    "</button>"
                  );
                })
                .join("") +
            "</div>";
        }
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
        /* 二维张力象限（全宽自适应原生 SVG：带网格刻度 + 四角象限区 + 智能防碰撞标签） */
        const W = Math.max(420, getQuadWidth());
        lastQuadW = W;
        const H = 264;
        const padL = 46;
        const padR = 22;
        const padT = 22;
        const padB = 34;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const xMax = 11.5;
        const yMin = -5.5;
        const yMax = 7.2;
        const mapX = (dd) => padL + (Math.min(xMax, Math.abs(dd)) / xMax) * plotW;
        const mapY = (c) => padT + ((yMax - c) / (yMax - yMin)) * plotH;
        const midX = mapX(5.0);
        const midY = mapY(1.5);

        /* 刻度与淡灰网格 */
        const yTicks = [6, 3, 0, -4];
        const xTicks = [0, 2.5, 5, 7.5, 10];
        const yGridSvg = yTicks.map((v) => {
          const y = mapY(v).toFixed(1);
          const lbl = (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + "%";
          return (
            '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="' + (v === 0 ? "#d4d4d8" : "#ececef") + '" stroke-width="1"/>' +
            '<text x="' + (padL - 7) + '" y="' + (parseFloat(y) + 3.5).toFixed(1) + '" text-anchor="end" font-size="10" fill="#71717a">' + lbl + "</text>"
          );
        }).join("");

        const xGridSvg = xTicks.map((v) => {
          const x = mapX(v).toFixed(1);
          const lbl = v === 0 ? "0%" : (v === 5 ? "−5% 红线" : "−" + v + "%");
          return (
            '<line x1="' + x + '" y1="' + padT + '" x2="' + x + '" y2="' + (H - padB) + '" stroke="' + (v === 5 ? "#a1a1aa" : "#ececef") + '" stroke-width="1"' + (v === 5 ? ' stroke-dasharray="4 3"' : "") + "/>" +
            '<text x="' + x + '" y="' + (H - padB + 15) + '" text-anchor="middle" font-size="10" fill="' + (v === 5 ? "#52525b" : "#71717a") + '" font-weight="' + (v === 5 ? "600" : "400") + '">' + lbl + "</text>"
          );
        }).join("");

        /* 散点（权重影响半径 + 防碰边/防叠字智能锚点） */
        const dotsSvg = list
          .map((e) => {
            const cxNum = mapX(e.dd);
            const cyNum = mapY(e.contrib);
            const cx = cxNum.toFixed(1);
            const cy = cyNum.toFixed(1);
            const isSel = e.id === selectedId;
            const fill = e.alert === "warn" ? "#b45309" : e.quad === "engine" ? "#16a34a" : "#52525b";
            const baseR = 4.8 + Math.min(3.2, e.weight / 9);
            const r = (isSel ? baseR + 1.4 : baseR).toFixed(1);
            const nearRight = cxNum > W - padR - 92;
            const nearBottom = cyNum > H - padB - 24;
            const tx = nearRight ? (cxNum - parseFloat(r) - 6).toFixed(1) : (cxNum + parseFloat(r) + 6).toFixed(1);
            const ty = nearBottom ? (cyNum - 2).toFixed(1) : (cyNum + 3.5).toFixed(1);
            const anchor = nearRight ? "end" : "start";
            return (
              '<g class="an-es-quad-point" data-eid="' + e.id + '">' +
                (isSel ? '<circle cx="' + cx + '" cy="' + cy + '" r="' + (parseFloat(r) + 4.5).toFixed(1) + '" fill="none" stroke="#18181b" stroke-width="1.5" stroke-dasharray="2.5 2"/>' : "") +
                '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill + '" fill-opacity="0.92" stroke="#ffffff" stroke-width="1.6"/>' +
                '<text x="' + tx + '" y="' + ty + '" text-anchor="' + anchor + '" font-size="10.5" font-weight="' + (isSel ? "600" : "500") + '" fill="#18181b">' +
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
                  "<span>" + (isAbs ? qm.titleAbs : qm.titleEx) + '<span class="an-es-qsum__sub">' + (isAbs ? qm.subAbs : qm.subEx) + "</span></span>" +
                  '<span class="an-es-chip' + (qm.alert ? " an-es-chip--warn" : "") + '">' + items.length + "</span>" +
                "</div>" +
                '<div class="an-es-qsum__items">' +
                  (items.length
                    ? items
                        .map((x) =>
                          '<button type="button" class="an-es-qpill" data-eid="' + x.id + '" aria-pressed="' + (x.id === selectedId ? "true" : "false") + '">' +
                            (isAbs ? x.nameAbs : x.nameEx) + " " + fmtPct(x.contrib) +
                          "</button>"
                        )
                        .join("")
                    : "<span>暂无对象</span>") +
                "</div>" +
              "</div>"
            );
          })
          .join("");

        bodyHtml =
          '<div class="an-es-quad-wrap">' +
            '<div class="an-es-quad-box">' +
              '<svg class="an-es-quad-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="对象二维张力象限图">' +
                /* 四象限温和分区底色 */
                '<rect x="' + padL + '" y="' + padT + '" width="' + (midX - padL) + '" height="' + (midY - padT) + '" fill="#f0fdf4" opacity="0.65"/>' +
                '<rect x="' + midX + '" y="' + padT + '" width="' + (W - padR - midX) + '" height="' + (midY - padT) + '" fill="#ffffff" opacity="0.55"/>' +
                '<rect x="' + padL + '" y="' + midY + '" width="' + (midX - padL) + '" height="' + (H - padB - midY) + '" fill="#ffffff" opacity="0.55"/>' +
                '<rect x="' + midX + '" y="' + midY + '" width="' + (W - padR - midX) + '" height="' + (H - padB - midY) + '" fill="#fffbeb" opacity="0.85"/>' +
                yGridSvg +
                xGridSvg +
                '<line x1="' + padL + '" y1="' + midY + '" x2="' + (W - padR) + '" y2="' + midY + '" stroke="#a1a1aa" stroke-width="1" stroke-dasharray="4 3"/>' +
                '<rect x="' + padL + '" y="' + padT + '" width="' + plotW + '" height="' + plotH + '" fill="none" stroke="#e4e4e7" stroke-width="1"/>' +
                /* 四角齐整象限微标签 */
                '<text x="' + (padL + 8) + '" y="' + (padT + 14) + '" font-size="10" font-weight="600" fill="#15803d" opacity="0.85">' + (isAbs ? "I · 高产出低代价" : "核心引擎") + "</text>" +
                '<text x="' + (W - padR - 8) + '" y="' + (padT + 14) + '" text-anchor="end" font-size="10" font-weight="500" fill="#71717a">' + (isAbs ? "II · 高产出高代价" : "高波博弈") + "</text>" +
                '<text x="' + (padL + 8) + '" y="' + (H - padB - 7) + '" font-size="10" font-weight="500" fill="#71717a">' + (isAbs ? "III · 低产出低代价" : "低效占仓") + "</text>" +
                '<text x="' + (W - padR - 8) + '" y="' + (H - padB - 7) + '" text-anchor="end" font-size="10" font-weight="600" fill="#b45309" opacity="0.85">' + (isAbs ? "IV · 低产出高代价" : "拖累失血") + "</text>" +
                /* 轴标题 */
                '<text x="' + padL + '" y="' + (padT - 7) + '" font-size="10" fill="#71717a">' + (isAbs ? "↑ 产出贡献" : "↑ 收益贡献") + "</text>" +
                '<text x="' + (W - padR) + '" y="' + (H - 4) + '" text-anchor="end" font-size="10" fill="#71717a">' + (isAbs ? "风险 / 代价 →" : "最大回撤代价 →") + "</text>" +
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

      container.querySelectorAll("[data-pareto-layout]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = btn.getAttribute("data-pareto-layout");
          if (!next || next === paretoLayout) return;
          paretoLayout = next;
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

    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        if (currentView !== "quadrant") return;
        const w = getQuadWidth();
        if (Math.abs(w - lastQuadW) >= 14) {
          window.clearTimeout(resizeTimer);
          resizeTimer = window.setTimeout(render, 60);
        }
      });
      ro.observe(container);
    }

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
        if (ro) ro.disconnect();
        window.clearTimeout(resizeTimer);
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.analyticsEntitySlice = { mount };
})();

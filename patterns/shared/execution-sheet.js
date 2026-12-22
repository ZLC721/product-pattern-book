/* 全站共享「今日挂单 · 券商抄单一页纸」纯只读浮窗原语
 * 暴露：window.PPBModules.executionSheet.mount(hostEl, options)
 * 设计原则：
 * - 单向只读投影：实时汇总 A / B / C 三个策略尚未回写的待挂单动作，绝不修改任何业务账本状态；
 * - 盘前 9:15 照单抄写打勾防漏、支持一键复制纯文本清单；盘后成交回写统一在工作台与对应策略页完成。
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  function esc(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function mount(hostEl, options) {
    const opts = options || {};
    let isOpen = false;
    let scope = "all"; // all | A | B | C
    let placedMap = {}; // 纯本地盘前防漏勾选状态（不回写任何业务引擎）
    let copyTip = "";

    const mask = document.createElement("div");
    mask.className = "es-mask";
    mask.setAttribute("data-role", "exec-sheet-modal");
    mask.hidden = true;
    hostEl.appendChild(mask);

    function collectPendingOrders() {
      const stops = [];
      const sells = [];
      const buys = [];

      /* 1. 策略 A（仅未确认的风控/主动卖出 + 未锁单的月度配额买入） */
      const dc = opts.dcStore ? opts.dcStore.compute() : null;
      if (dc) {
        (dc.riskAlerts || []).filter((al) => !al.confirmed).forEach((al) => {
          sells.push({
            key: "a:stop:" + al.lotId,
            strategy: "A",
            stratCls: "es-stag--a",
            name: al.name || al.lotId,
            code: al.etfId || al.lotId,
            desc: al.kind === "manual" ? "主动卖出" : "风控清仓",
            sharesText: Number(al.shares || 0).toLocaleString("zh-CN") + " 股",
            priceText: "¥" + Number(al.fillPrice || al.curNav || 0).toFixed(3),
            rawPrice: Number(al.fillPrice || al.curNav || 0).toFixed(3),
            shares: al.shares || 0
          });
        });

        if (!dc.committed) {
          (dc.rows || []).filter((r) => r.included && r.lotShares > 0).forEach((r) => {
            const px = Number(r.entryPrice || r.refPrice || 0);
            buys.push({
              key: "a:buy:" + r.id,
              strategy: "A",
              stratCls: "es-stag--a",
              name: r.name,
              code: r.id,
              desc: "月度配额买",
              sharesText: Number(r.lotShares).toLocaleString("zh-CN") + " 股",
              priceText: "¥" + px.toFixed(3),
              rawPrice: px.toFixed(3),
              shares: r.lotShares
            });
          });
        }
      }

      /* 2. 策略 B（待改条件单 + 待执行止损/减仓/加仓/首开） */
      const brk = opts.brkStore ? opts.brkStore.compute() : null;
      if (brk) {
        (brk.stopUpdateRows || []).filter((r) => !r.confirmed).forEach((r) => {
          stops.push({
            key: "b:upd:" + r.holdingId,
            strategy: "B",
            stratCls: "es-stag--b",
            name: r.name,
            code: r.code.replace(/\.(SH|SZ)$/i, ""),
            desc: "止损上移 +¥" + r.delta.toFixed(2),
            sharesText: "全仓",
            oldPrice: r.oldStop,
            newPrice: r.newStop,
            jumpTab: "holdings"
          });
        });

        (brk.tickets || []).filter((tk) => tk.status === "pending").forEach((tk) => {
          const px = Number(tk.refPrice || 0);
          const item = {
            key: "b:tk:" + tk.id,
            strategy: "B",
            stratCls: "es-stag--b",
            name: tk.name,
            code: tk.code.replace(/\.(SH|SZ)$/i, ""),
            desc: tk.kind === "stop_exit"
              ? "触条件单平仓"
              : tk.kind === "add_pos"
                ? "实盈加仓"
                : tk.kind === "manual_trim"
                  ? "主观提前减仓"
                  : "首次开仓限价买",
            sharesText: Number(tk.shares || 0).toLocaleString("zh-CN") + " 股",
            priceText: "¥" + px.toFixed(2),
            rawPrice: px.toFixed(2),
            shares: tk.shares || 0,
            jumpTab: "holdings"
          };
          if (tk.kind === "stop_exit" || tk.kind === "manual_trim") sells.push(item);
          else buys.push(item);
        });
      }

      /* 3. 策略 C（待清仓除名股 + 今日绿灯唯一买单） */
      const dv = opts.dvStore ? opts.dvStore.compute() : null;
      if (dv) {
        (dv.l4Lots || []).filter((l) => l.l4Status === "alert").forEach((l) => {
          const px = Number(l.curPrice || 0);
          sells.push({
            key: "c:delist:" + l.code,
            strategy: "C",
            stratCls: "es-stag--c",
            name: l.name,
            code: l.code.replace(/\.(SH|SZ)$/i, ""),
            desc: "年度除名清仓",
            sharesText: Number(l.shares || 0).toLocaleString("zh-CN") + " 股",
            priceText: "¥" + px.toFixed(2),
            rawPrice: px.toFixed(2),
            shares: l.shares || 0,
            jumpTab: "annual"
          });
        });

        if (!dv.todayDecision && dv.canBuyToday && dv.topOrder) {
          const px = Number(dv.topOrder.limitPrice || 0);
          const yPct = Number(dv.topOrder.yieldPct || 0);
          buys.push({
            key: "c:buy:" + dv.topOrder.code,
            strategy: "C",
            stratCls: "es-stag--c",
            name: dv.topOrder.name,
            code: dv.topOrder.code.replace(/\.(SH|SZ)$/i, ""),
            desc: dv.topOrder.needRedeemBond ? "需先变现停泊债" : ("股息 " + yPct.toFixed(2) + "% 限价买"),
            sharesText: Number(dv.topOrder.shares || 0).toLocaleString("zh-CN") + " 股",
            priceText: "¥" + px.toFixed(2),
            rawPrice: px.toFixed(2),
            shares: dv.topOrder.shares || 0,
            jumpTab: "l3"
          });
        }
      }

      return { stops, sells, buys };
    }

    function getPendingCount() {
      const { stops, sells, buys } = collectPendingOrders();
      return stops.length + sells.length + buys.length;
    }

    function buildCopyText(all) {
      const lines = ["【今日挂单清单】"];
      if (all.stops.length) {
        lines.push("① 条件单改价：");
        all.stops.forEach((x) => lines.push(`  [策略${x.strategy}] ${x.name}(${x.code}) 止损 ${x.oldPrice.toFixed(2)} -> ${x.newPrice.toFixed(2)} 全仓`));
      }
      if (all.sells.length) {
        lines.push("② 卖出 / 清仓：");
        all.sells.forEach((x) => lines.push(`  [策略${x.strategy}] ${x.name}(${x.code}) 卖 ${x.shares}股 @ ${x.rawPrice}（${x.desc}）`));
      }
      if (all.buys.length) {
        lines.push("③ 限价买入：");
        all.buys.forEach((x) => lines.push(`  [策略${x.strategy}] ${x.name}(${x.code}) 买 ${x.shares}股 @ ${x.rawPrice}（${x.desc}）`));
      }
      if (lines.length === 1) lines.push("今日暂无待挂单项目。");
      return lines.join("\n");
    }

    function render() {
      if (!isOpen) return;
      const prevBody = mask.querySelector(".es-body");
      const prevScrollTop = prevBody ? prevBody.scrollTop : 0;
      const all = collectPendingOrders();
      const matchScope = (x) => scope === "all" || x.strategy === scope;
      const stops = all.stops.filter(matchScope);
      const sells = all.sells.filter(matchScope);
      const buys = all.buys.filter(matchScope);

      const allItems = [...all.stops, ...all.sells, ...all.buys];
      const totalPending = allItems.length;
      const placedCount = allItems.filter((x) => placedMap[x.key]).length;

      function renderSection(roleName, dotCls, title, list, isStop) {
        if (!list.length) return "";
        return (
          '<div class="es-sec">' +
            '<div class="es-sec-head">' +
              '<span class="es-sec-title"><span class="es-dot ' + dotCls + '"></span>' + title + "</span>" +
              '<span class="es-sec-right">' + list.length + " 笔</span>" +
            "</div>" +
            '<table class="es-table" data-role="' + roleName + '">' +
              "<colgroup>" +
                '<col style="width:74px;"><col style="width:204px;"><col><col style="width:104px;"><col style="width:148px;"><col style="width:86px;">' +
              "</colgroup>" +
              "<thead><tr>" +
                "<th>策略</th><th>标的与代码</th><th>动作说明</th><th class=\"es-num\">" + (isStop ? "仓位" : "股数") + "</th><th class=\"es-num\">" + (isStop ? "原价 → 新价" : "建议挂单价") + "</th><th class=\"es-cen\">已挂</th>" +
              "</tr></thead>" +
              "<tbody>" +
                list.map((r) => {
                  const checked = Boolean(placedMap[r.key]);
                  const pxCell = isStop
                    ? ('<span class="es-muted">' + r.oldPrice.toFixed(2) + ' → </span><strong class="es-gold">' + r.newPrice.toFixed(2) + "</strong>")
                    : ("<strong>" + esc(r.priceText) + "</strong>");
                  return (
                    '<tr data-es-row="' + esc(r.key) + '" data-es-placed-row="' + checked + '">' +
                      '<td><span class="es-stag ' + r.stratCls + '">策略 ' + r.strategy + "</span></td>" +
                      '<td><button type="button" class="es-jump-link" data-es-jump="' + r.strategy + '" data-es-tab="' + esc(r.jumpTab || "") + '" title="前往策略 ' + r.strategy + ' 页面查看或回写">' + esc(r.name) + '</button><span class="es-code">' + esc(r.code) + "</span></td>" +
                      '<td class="es-muted">' + esc(r.desc) + "</td>" +
                      '<td class="es-num">' + esc(r.sharesText) + "</td>" +
                      '<td class="es-num">' + pxCell + "</td>" +
                      '<td class="es-cen"><label class="es-chk"><input type="checkbox" data-es-placed="' + esc(r.key) + '"' + (checked ? " checked" : "") + " />" + (checked ? "已挂" : "未挂") + "</label></td>" +
                    "</tr>"
                  );
                }).join("") +
              "</tbody>" +
            "</table>" +
          "</div>"
        );
      }

      const stopSecHtml = renderSection("es-stop-table", "es-dot--stop", "① 条件单改价", stops, true);
      const sellSecHtml = renderSection("es-sell-table", "es-dot--sell", "② 卖出 / 清仓", sells, false);
      const buySecHtml = renderSection("es-buy-table", "es-dot--buy", "③ 限价买入", buys, false);
      const emptyHtml = !stops.length && !sells.length && !buys.length
        ? '<div class="es-empty">当前无待挂单项目（所有决策已完成回写或暂无新信号）</div>'
        : "";

      mask.innerHTML =
        '<div class="es-card" role="dialog" aria-modal="true" aria-label="今日挂单">' +
          '<div class="es-head">' +
            '<div class="es-head-left">' +
              '<h2 class="es-title">今日挂单 · 券商抄单一页纸</h2>' +
              '<span class="es-sub" data-role="es-summary">待挂 <strong>' + totalPending + "</strong> 笔 · 已勾选 <strong>" + placedCount + "</strong> 笔</span>" +
              (copyTip ? '<span class="es-toast">' + esc(copyTip) + "</span>" : "") +
            "</div>" +
            '<div class="es-head-right">' +
              (placedCount > 0 ? '<button type="button" class="es-btn" data-role="es-clear-placed">清空勾选</button>' : "") +
              '<button type="button" class="es-btn" data-role="es-copy-btn">复制挂单清单</button>' +
              '<button type="button" class="es-btn" data-role="es-close-btn">× 关闭</button>' +
            "</div>" +
          "</div>" +
          '<div class="es-bar">' +
            '<div class="es-filters">' +
              [
                { id: "all", lbl: "全部" },
                { id: "A", lbl: "策略 A" },
                { id: "B", lbl: "策略 B" },
                { id: "C", lbl: "策略 C" }
              ].map((f) =>
                '<button type="button" class="es-pill" data-es-scope="' + f.id + '" aria-pressed="' + (scope === f.id) + '">' + f.lbl + "</button>"
              ).join("") +
            "</div>" +
            '<span class="es-hint">纯只读抄单防漏 · 盘后成交回写与入账统一在工作台及对应策略页完成</span>' +
          "</div>" +
          '<div class="es-body">' +
            stopSecHtml +
            sellSecHtml +
            buySecHtml +
            emptyHtml +
          "</div>" +
        "</div>";

      const nextBody = mask.querySelector(".es-body");
      if (nextBody && prevScrollTop > 0) {
        nextBody.scrollTop = prevScrollTop;
      }

      mask.querySelector('[data-role="es-close-btn"]').addEventListener("click", close);
      const clearBtn = mask.querySelector('[data-role="es-clear-placed"]');
      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          placedMap = {};
          render();
        });
      }
      mask.querySelector('[data-role="es-copy-btn"]').addEventListener("click", () => {
        const text = buildCopyText(all);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).catch(() => {});
        }
        copyTip = "✓ 已复制挂单文本";
        render();
        window.setTimeout(() => { copyTip = ""; if (isOpen) render(); }, 2200);
      });

      mask.querySelectorAll("[data-es-scope]").forEach((b) => {
        b.addEventListener("click", () => {
          scope = b.getAttribute("data-es-scope");
          const curBody = mask.querySelector(".es-body");
          if (curBody) curBody.scrollTop = 0;
          render();
        });
      });

      mask.querySelectorAll("[data-es-placed]").forEach((cb) => {
        cb.addEventListener("change", () => {
          placedMap[cb.getAttribute("data-es-placed")] = Boolean(cb.checked);
          render();
        });
      });

      mask.querySelectorAll("[data-es-jump]").forEach((b) => {
        b.addEventListener("click", () => {
          const strat = b.getAttribute("data-es-jump");
          const tab = b.getAttribute("data-es-tab");
          close();
          if (opts.onJumpStrategy) opts.onJumpStrategy(strat, tab);
        });
      });
    }

    mask.addEventListener("click", (ev) => {
      if (ev.target === mask) close();
    });

    const onKeyDown = (ev) => {
      if (ev.key === "Escape" && isOpen) {
        ev.stopPropagation();
        close();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);

    function open(initScope) {
      if (initScope) scope = initScope;
      isOpen = true;
      mask.hidden = false;
      render();
    }

    function close() {
      isOpen = false;
      mask.hidden = true;
    }

    return {
      open,
      close,
      refresh() { if (isOpen) render(); },
      getPendingCount,
      isOpen() { return isOpen; },
      destroy() {
        document.removeEventListener("keydown", onKeyDown, true);
        mask.remove();
      }
    };
  }

  window.PPBModules.executionSheet = { mount };
})();

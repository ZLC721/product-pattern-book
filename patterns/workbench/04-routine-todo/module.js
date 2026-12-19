/* 04 定期待办（Routine Todo）· 独立可复用模块（单一事实源）
 * 暴露：window.PPBModules.routineTodo.mount(container, options)
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  const BASE_CURRENT = [
    {
      id: "rt-weekly-review",
      archetype: "复盘保养",
      abstractArchetype: "原型 3 · 复盘保养型",
      cadence: "每周日",
      abstractCadence: "周周期窗口",
      title: "每周策略与交易复盘",
      abstractTitle: "周期复盘任务（需结合全局多维数据）",
      desc: "对照本周持仓、平仓记录与大盘基准，记录纪律偏离与反思",
      abstractDesc: "统一跳往独立复盘专题页，原生保存后自动联动勾选",
      actionLabel: "去复盘 ↗",
      abstractAction: "跳独立复盘页 ↗",
      spokeTitle: "第 48 周 · 策略与交易复盘页",
      spokeSub: "独立复盘专题页：同屏加载本周持仓、平仓与大盘基准数据，原生保存即联动打勾",
      spokeTag: "复盘保养 · 独立专题页",
      spokeContexts: [
        { k: "本周组合 vs 沪深300", v: "+1.4% / +0.6%" },
        { k: "本周成交 / 平仓笔数", v: "2 笔买入 · 1 笔止盈" },
        { k: "纪律偏离记录", v: "0 次情绪化追高" }
      ],
      spokePlaceholder: "对照上方本周持仓、平仓与大盘数据，记录本周做得好与待修正之处…"
    },
    {
      id: "rt-monthly-cashflow",
      archetype: "核对补录",
      abstractArchetype: "原型 1 · 核对补录型",
      cadence: "每月 1 日",
      abstractCadence: "月周期窗口",
      title: "月度股息与现金流补录",
      abstractTitle: "周期补录 / 账实核对任务",
      desc: "录入上月实际到账股息、分红与备用金变动（无变动可直接勾选）",
      abstractDesc: "跳对应录入页原生保存并联动打勾，无变动可原地轻勾",
      actionLabel: "去补录 ↗",
      abstractAction: "跳录入页补录 ↗",
      spokeTitle: "现金流与股息台账 · 11 月补录",
      spokeSub: "已自动定位至 11 月现金流录入区，保存后自动完成工作台本月例行任务",
      spokeTag: "核对补录 · 录入专题页",
      spokeContexts: [
        { k: "上月预计到账股息", v: "¥3,850（2 只标的）" },
        { k: "备用金账户余额", v: "¥42,600" },
        { k: "对账差异项", v: "待核对 1 笔分红" }
      ],
      spokePlaceholder: "核对实收金额与券商对账单，填写备注后点击原生保存…"
    },
    {
      id: "rt-ledger-check",
      archetype: "核对补录",
      abstractArchetype: "原型 1 · 核对补录型",
      cadence: "每周五",
      abstractCadence: "周周期窗口",
      title: "核对本周交易流水一致性",
      abstractTitle: "低摩擦周期核对任务（可原地勾选）",
      desc: "确认券商端成交均已同步入账，无漏记或重复记录",
      abstractDesc: "无复杂上下文时可直接原地打勾，或跳台账页核查",
      actionLabel: null,
      abstractAction: null
    },
    {
      id: "rt-watchlist-scan",
      archetype: "周期巡检",
      abstractArchetype: "原型 2 · 周期巡检型",
      cadence: "每周",
      abstractCadence: "周周期窗口",
      title: "固定观察单估值巡检",
      abstractTitle: "周期扫盘巡检任务（防盲区）",
      desc: "扫视备选标的估值分位与基本面动态，保持备选池鲜活",
      abstractDesc: "跳列表页扫一眼重点对象池，返回或原地勾选完成",
      actionLabel: "去巡检 ↗",
      abstractAction: "跳列表巡检 ↗",
      spokeTitle: "观察单列表 · 每周估值巡检视图",
      spokeSub: "展示 9 只重点关注标的的最新估值分位与周涨跌，确认巡检后联动完成待办",
      spokeTag: "周期巡检 · 集合列表页",
      spokeContexts: [
        { k: "当前观察池数量", v: "9 只（上限 10 只）" },
        { k: "近击球区标的", v: "2 只（距线 < 5%）" },
        { k: "本周新增财报/公告", v: "3 条已汇总" }
      ],
      spokePlaceholder: "可选记一句本周巡检发现（如某标的估值接近舒适区）…"
    }
  ];

  function createUpcomingColumns() {
    return [
      {
        key: "next-week",
        title: "下周 · 周度",
        abstractTitle: "近周期列 · 下个周窗口",
        eta: "7 天后",
        abstractEta: "T+7 天",
        items: [
          {
            id: "up-w-trend",
            archetype: "周期巡检",
            abstractArchetype: "原型 2 · 巡检",
            openDate: "12-08",
            title: "策略 A · 25 只 ETF 趋势巡检",
            abstractTitle: "周期扫盘巡检任务",
            desc: "扫视 10 大分组上行/下行切换与最新波段顶底位置",
            abstractDesc: "扫视对象池阶段变化",
            paused: false
          },
          {
            id: "up-w-ledger",
            archetype: "核对补录",
            abstractArchetype: "原型 1 · 核对",
            openDate: "12-13",
            title: "周度持仓与成交台账核对",
            abstractTitle: "周度账实核对任务",
            desc: "核对券商端成交记录与各批次持仓，确认账实一致",
            abstractDesc: "确认流水与持仓账实一致",
            paused: false
          }
        ]
      },
      {
        key: "later-month",
        title: "本月稍后 · 月度",
        abstractTitle: "中周期列 · 月度窗口",
        eta: "14 天后",
        abstractEta: "T+14 天",
        items: [
          {
            id: "up-m-t2",
            archetype: "备资核对",
            abstractArchetype: "原型 1 · 备资",
            openDate: "12-29",
            title: "月末 T-2 停泊债变现核对",
            abstractTitle: "月底备资窗口任务",
            desc: "核对下月月初预算与活期余额，提前 1 日变现所需停泊债",
            abstractDesc: "确认下期执行可用活期资金",
            paused: false
          },
          {
            id: "up-m-report",
            archetype: "复盘保养",
            abstractArchetype: "原型 3 · 复盘",
            openDate: "12-30",
            title: "12 月账户收益归因月报",
            abstractTitle: "月度汇总复盘任务",
            desc: "对比 A/B/C 三条策略线月度贡献与回撤控制表现",
            abstractDesc: "跨策略维度的月度复盘总结",
            paused: false
          }
        ]
      },
      {
        key: "quarter-year",
        title: "季末 / 年末 · 长周期",
        abstractTitle: "长周期列 · 季 / 年窗口",
        eta: "30 天后",
        abstractEta: "T+30 天",
        items: [
          {
            id: "up-q-hwm",
            archetype: "资金分流",
            abstractArchetype: "原型 1 · 分流",
            openDate: "12-31",
            title: "季末账本高水位分流复核",
            abstractTitle: "周期高水位分流核查",
            desc: "检查账本 A/B 是否创历史新高，满足条件时执行向账本 C 永续红利分流",
            abstractDesc: "核查周期净值高水位并执行分流",
            paused: false
          },
          {
            id: "up-y-goal",
            archetype: "复盘保养",
            abstractArchetype: "原型 3 · 校准",
            openDate: "12-31",
            title: "年度系统参数与长期目标复核",
            abstractTitle: "年度目标与边界校准",
            desc: "在系统设置复核三账本比例、策略参数与次年被动收入目标",
            abstractDesc: "校准次年长期目标与参数边界",
            paused: false
          }
        ]
      }
    ];
  }

  function mount(container, options) {
    const opts = options || {};
    let currentViewMode = opts.viewMode || "example";
    let isMain = opts.isMain !== undefined ? !!opts.isMain : true;
    let items = [];
    const upcomingColumns = createUpcomingColumns();

    container.innerHTML =
      '<div data-role="hero-view" class="rt-hero">' +
        '<div class="rt-head">' +
          '<div class="rt-head__left">' +
            '<h2 data-role="hero-title" class="rt-head__title">定期待办</h2>' +
            '<span data-role="prog-pill" class="rt-pill">本期 1 / 4</span>' +
          "</div>" +
          '<button type="button" data-role="open-plan" class="rt-plan-btn">未来计划 ▸</button>' +
        "</div>" +
        '<div class="rt-prog-track" aria-hidden="true"><div data-role="prog-fill" class="rt-prog-fill" style="transform:scaleX(0.25);"></div></div>' +
        '<div data-role="all-done-banner" class="rt-all-done-banner" hidden>' +
          '<strong data-role="done-msg">✓ 本期例行节拍已全部完成</strong>' +
          '<span data-role="next-hint">下次例行：下周一</span>' +
        "</div>" +
        '<div data-role="list" class="rt-list" role="list" aria-label="当前窗口定期待办列表"></div>' +
      "</div>" +
      '<div data-role="sub-view" class="rt-sub" hidden>' +
        '<div class="rt-head">' +
          '<div class="rt-head__left">' +
            '<h2 class="rt-head__title">定期待办</h2>' +
            '<span data-role="sub-pill" class="rt-pill">剩 3 项</span>' +
          "</div>" +
          '<button type="button" data-role="open-plan-sub" class="rt-plan-btn">未来计划 ▸</button>' +
        "</div>" +
        '<div data-role="sub-list" class="rt-sub-list"></div>' +
        '<div class="rt-sub-line" style="font-size:11px;color:var(--text-muted);">' +
          '<span data-role="sub-more">其余 1 项待做</span>' +
        "</div>" +
      "</div>";

    /* 未来计划居中虚化弹窗 */
    const planMask = document.createElement("div");
    planMask.className = "rt-modal-backdrop";
    planMask.hidden = true;
    planMask.innerHTML =
      '<div class="rt-modal" role="dialog" aria-modal="true" aria-label="未来周期计划">' +
        '<div class="rt-modal__head">' +
          "<div>" +
            '<h2 data-role="plan-title">未来周期计划</h2>' +
          "</div>" +
          '<button type="button" data-role="plan-close" class="btn">关闭</button>' +
        "</div>" +
        '<div data-role="plan-body" class="rt-modal__body"></div>' +
        '<div class="rt-modal__foot">' +
          '<span data-role="plan-stat" style="font-size:12px;color:var(--text-muted);"></span>' +
          '<button type="button" data-role="plan-rules" class="btn btn--primary">管理定期计划 ↗</button>' +
        "</div>" +
      "</div>";
    const modalHost = opts.modalHost || document.body;
    if (modalHost !== document.body) planMask.setAttribute("data-scoped", "true");
    modalHost.appendChild(planMask);

    const q = (r) => container.querySelector('[data-role="' + r + '"]');
    const mq = (r) => planMask.querySelector('[data-role="' + r + '"]');

    function getSummary() {
      const doneCount = items.filter((x) => x.status === "done").length;
      const pendingCount = items.filter((x) => x.status === "pending").length;
      return { total: items.length, doneCount, pendingCount };
    }

    function notifyState() {
      if (typeof opts.onStateChange === "function") opts.onStateChange(getSummary());
    }

    function render() {
      const isAbs = currentViewMode === "abstract";
      const total = items.length;
      const settledCount = items.filter((x) => x.status !== "pending").length;
      const pendingCount = total - settledCount;

      q("hero-view").hidden = !isMain;
      q("sub-view").hidden = isMain;

      q("hero-title").textContent = isAbs ? "定期待办（当前窗口检查单）" : "定期待办";
      q("prog-pill").textContent = "本期 " + settledCount + " / " + total;
      q("prog-pill").className = pendingCount === 0 ? "rt-pill rt-pill--ok" : "rt-pill";
      q("prog-fill").style.transform = "scaleX(" + (total ? (settledCount / total).toFixed(3) : 0) + ")";

      q("all-done-banner").hidden = pendingCount > 0;
      q("done-msg").textContent = isAbs
        ? "✓ 当前周期窗口已全部闭合"
        : "✓ 本期定期待办已全部完成";
      q("next-hint").textContent = isAbs ? "下期窗口按周期开启" : "下次例行：下周一";

      const ordered = items
        .filter((x) => x.status === "pending")
        .concat(items.filter((x) => x.status === "done"))
        .concat(items.filter((x) => x.status === "skipped"));

      const rtList = q("list");
      rtList.innerHTML = "";
      ordered.forEach((item) => {
        const isDone = item.status === "done";
        const isSkipped = item.status === "skipped";
        const row = document.createElement("div");
        row.setAttribute("role", "listitem");
        row.className = "rt-row" + (isDone ? " rt-row--done" : isSkipped ? " rt-row--skipped" : "");

        const left = document.createElement("div");
        left.className = "rt-row__left";

        const check = document.createElement("button");
        check.type = "button";
        check.className = "rt-check";
        check.setAttribute("data-checked", isDone ? "true" : "false");
        check.setAttribute("data-skipped", isSkipped ? "true" : "false");
        check.title = isDone || isSkipped ? "点击恢复至待办" : "点击打勾完成";
        check.textContent = isDone ? "✓" : isSkipped ? "−" : "";
        check.addEventListener("click", () => {
          item.status = item.status === "pending" ? "done" : "pending";
          render();
          notifyState();
        });

        const info = document.createElement("div");
        info.className = "rt-row__info";
        const sopLine = (!isAbs && item.sopSteps && !isDone && !isSkipped)
          ? '<span class="rt-row__sop">' + item.sopSteps + "</span>"
          : "";
        info.innerHTML =
          '<div class="rt-row__title-line">' +
            '<span class="rt-row__title">' + (isAbs ? item.abstractTitle : item.title) + "</span>" +
            '<span class="rt-tag">' + (isAbs ? item.abstractCadence : item.cadence) + "</span>" +
            '<span class="rt-tag">' + (isAbs ? item.abstractArchetype : item.archetype) + "</span>" +
          "</div>" +
          '<span class="rt-row__desc">' + (isAbs ? item.abstractDesc : item.desc) + "</span>" +
          sopLine;

        left.appendChild(check);
        left.appendChild(info);

        const ops = document.createElement("div");
        ops.className = "rt-row__ops";

        if (item.status === "pending") {
          const actText = isAbs ? item.abstractAction : item.actionLabel;
          if (actText) {
            const goBtn = document.createElement("button");
            goBtn.type = "button";
            goBtn.className = "rt-go-btn";
            goBtn.textContent = actText;
            goBtn.addEventListener("click", () => {
              if (typeof opts.onNavigateSpoke === "function") opts.onNavigateSpoke(item);
            });
            ops.appendChild(goBtn);
          }
          const skipBtn = document.createElement("button");
          skipBtn.type = "button";
          skipBtn.className = "rt-skip-btn";
          skipBtn.textContent = "跳过";
          skipBtn.addEventListener("click", () => {
            item.status = "skipped";
            render();
            notifyState();
          });
          ops.appendChild(skipBtn);
        } else {
          const tag = document.createElement("span");
          tag.className = "rt-done-label";
          tag.textContent = isDone ? "已完成" : "本期已跳过";
          const restoreBtn = document.createElement("button");
          restoreBtn.type = "button";
          restoreBtn.className = "rt-skip-btn";
          restoreBtn.textContent = "还原";
          restoreBtn.addEventListener("click", () => {
            item.status = "pending";
            render();
            notifyState();
          });
          ops.appendChild(tag);
          ops.appendChild(restoreBtn);
        }

        row.appendChild(left);
        row.appendChild(ops);
        rtList.appendChild(row);
      });

      /* 次席 S 只读预览（零勾选框，最多 2 条） */
      const pendingList = items.filter((x) => x.status === "pending");
      q("sub-pill").textContent = pendingList.length === 0 ? "本期已全清" : "剩 " + pendingList.length + " 项";
      q("sub-pill").className = pendingList.length === 0 ? "rt-pill rt-pill--ok" : "rt-pill";

      const subList = q("sub-list");
      subList.innerHTML = "";
      (pendingList.length > 0 ? pendingList : items).slice(0, 2).forEach((it) => {
        const line = document.createElement("div");
        line.className = "rt-sub-line";
        line.innerHTML = "<strong>" + (isAbs ? it.abstractTitle : it.title) + "</strong><span>" + (isAbs ? it.abstractCadence : it.cadence) + "</span>";
        subList.appendChild(line);
      });

      const restCount = Math.max(0, pendingList.length - 2);
      q("sub-more").textContent = pendingList.length === 0
        ? "本期例行已全部完成"
        : (restCount > 0 ? "其余 " + restCount + " 项待做" : "本期例行均在视野内");
    }

    function renderPlanModal() {
      const isAbs = currentViewMode === "abstract";
      mq("plan-title").textContent = isAbs ? "未来周期计划（按周期分栏看板）" : "未来周期计划";

      let totalFuture = 0;
      let pausedCount = 0;
      upcomingColumns.forEach((col) => {
        totalFuture += col.items.length;
        col.items.forEach((it) => { if (it.paused) pausedCount += 1; });
      });
      mq("plan-stat").textContent = "共 " + totalFuture + " 项待开启" + (pausedCount > 0 ? " · 已暂停 " + pausedCount + " 项" : "");

      const body = mq("plan-body");
      body.innerHTML = "";
      const board = document.createElement("div");
      board.className = "rt-future-board";

      upcomingColumns.forEach((col) => {
        const colEl = document.createElement("div");
        colEl.className = "rt-future-col";
        colEl.innerHTML =
          '<div class="rt-future-col__head">' +
            '<span class="rt-future-col__title">' + (isAbs ? col.abstractTitle : col.title) + "</span>" +
            '<span class="rt-future-col__eta">' + (isAbs ? col.abstractEta : col.eta) + "</span>" +
          "</div>";

        const cardsWrap = document.createElement("div");
        cardsWrap.className = "rt-future-col__cards";

        col.items.forEach((item) => {
          const card = document.createElement("article");
          card.className = "rt-future-card" + (item.paused ? " rt-future-card--paused" : "");
          card.innerHTML =
            '<div class="rt-future-card__top">' +
              '<span class="rt-tag">' + (isAbs ? item.abstractArchetype : item.archetype) + "</span>" +
              '<span class="rt-future-card__date">' + item.openDate + " 开启</span>" +
            "</div>" +
            '<div class="rt-future-card__title">' + (isAbs ? item.abstractTitle : item.title) + "</div>" +
            '<p class="rt-future-card__desc">' + (isAbs ? item.abstractDesc : item.desc) + "</p>" +
            '<div class="rt-future-card__foot">' +
              "<span>" + (item.paused ? "已暂停" : "") + "</span>" +
              '<button type="button" class="rt-future-card__toggle">' + (item.paused ? "恢复" : "暂停") + "</button>" +
            "</div>";
          card.querySelector("button").addEventListener("click", () => {
            item.paused = !item.paused;
            renderPlanModal();
          });
          cardsWrap.appendChild(card);
        });

        colEl.appendChild(cardsWrap);
        board.appendChild(colEl);
      });

      body.appendChild(board);
    }

    function openPlanModal() {
      renderPlanModal();
      planMask.hidden = false;
    }

    function closePlanModal() {
      planMask.hidden = true;
    }

    q("open-plan").addEventListener("click", openPlanModal);
    q("open-plan-sub").addEventListener("click", openPlanModal);
    mq("plan-close").addEventListener("click", closePlanModal);
    planMask.addEventListener("click", (e) => { if (e.target === planMask) closePlanModal(); });
    mq("plan-rules").addEventListener("click", () => {
      if (typeof opts.onJumpRules === "function") {
        closePlanModal();
        opts.onJumpRules();
      } else {
        const b = mq("plan-rules");
        b.textContent = "已模拟跳往「规则与提醒中心 ↗」";
        window.setTimeout(() => { b.textContent = "管理周期与提醒策略 ↗"; }, 2000);
      }
    });

    const onKeyDown = (e) => {
      if (e.key === "Escape" && !planMask.hidden) closePlanModal();
    };
    document.addEventListener("keydown", onKeyDown);

    function reset(allDone) {
      const pool = Array.isArray(opts.customItems) && opts.customItems.length ? opts.customItems : BASE_CURRENT;
      items = pool.map((x, idx) => Object.assign({}, x, {
        status: allDone ? "done" : (x.defaultDone ? "done" : (!opts.customItems && idx === 3 ? "done" : "pending"))
      }));
      render();
      notifyState();
    }

    reset(opts.preset === "done");

    function syncSchedules(schedules) {
      if (!Array.isArray(schedules)) return;
      const basePool = Array.isArray(opts.customItems) && opts.customItems.length ? opts.customItems : BASE_CURRENT;
      const statusMap = {};
      items.forEach((it) => { statusMap[it.id] = it.status; });

      /* 1. 同步当前窗口定期待办（周/月级启用项 + 自定义新增项，保留已完成状态） */
      const nextItems = [];
      schedules.forEach((s) => {
        if (!s || (s.freq !== "week" && s.freq !== "month")) return;
        if (!s.enabled) return;
        const base = basePool.find((b) => b.id === s.id);
        if (base) {
          nextItems.push(Object.assign({}, base, {
            title: s.title || base.title,
            cadence: s.cadence || base.cadence,
            archetype: s.archetype || base.archetype,
            status: statusMap[s.id] || (base.defaultDone ? "done" : "pending")
          }));
        } else {
          nextItems.push({
            id: s.id,
            archetype: s.archetype || "周期巡检",
            abstractArchetype: "自定义例行项",
            cadence: s.cadence || "每月 1 日",
            abstractCadence: s.freq === "week" ? "周周期窗口" : "月周期窗口",
            title: s.title,
            abstractTitle: s.title,
            desc: "来自「系统设置 → 定期与提醒」的自定义例行计划（完成后可直接勾选）",
            abstractDesc: "系统设置配置的自定义周期任务",
            actionLabel: null,
            abstractAction: null,
            status: statusMap[s.id] || "pending"
          });
        }
      });
      if (nextItems.length > 0 || schedules.some((s) => s.freq === "week" || s.freq === "month")) {
        items = nextItems;
      }

      /* 2. 同步「未来计划」暂停态 */
      const mapUp = { "rt-rot-trend": "up-w-trend", "rt-q-hwm": "up-q-hwm", "rt-y-goal": "up-y-goal" };
      upcomingColumns.forEach((col) => {
        col.items.forEach((up) => {
          const match = schedules.find((s) => mapUp[s.id] === up.id || s.id === up.id);
          if (match) up.paused = !match.enabled;
        });
      });

      render();
      if (!planMask.hidden) renderPlanModal();
      notifyState();
    }

    return {
      reset,
      syncSchedules,
      setIsMain(flag) {
        isMain = !!flag;
        render();
      },
      setViewMode(mode) {
        currentViewMode = mode;
        render();
      },
      markDone(itemId) {
        const t = items.find((x) => x.id === itemId);
        if (t) t.status = "done";
        render();
        notifyState();
        return getSummary().pendingCount;
      },
      getSummary,
      destroy() {
        document.removeEventListener("keydown", onKeyDown);
        planMask.remove();
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.routineTodo = { mount };
})();

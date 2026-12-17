/* 03 历史波段统计摘要条（Wave Summary Strip）· 单一事实源组件
 * 暴露：window.PPBModules.detailWaveSummary.mount(container, options)
 */
(function () {
  window.PPBModules = window.PPBModules || {};

  function mount(container, options) {
    const opts = options || {};
    const ENG = window.PPBModules.detailTrendEngine;

    let data = opts.data || null;
    let viewMode = opts.viewMode || "example";
    let mode = opts.mode || "normal";

    function fmtPct(v, d) {
      return ENG ? ENG.fmtPct(v, d) : String(v);
    }

    function render() {
      if (!data) {
        container.innerHTML = "";
        return;
      }
      const isAbs = viewMode === "abstract";
      const isEmpty = mode === "empty";
      const isStale = mode === "stale";
      const st = data.stats;
      const cur = data.current;

      const c1v = isEmpty ? "—" : ("共 " + st.confirmedCount + " 段");
      const c1s = isEmpty ? "待导入行情" : (st.upCount + (isAbs ? " 段 α / " : " 上升 / ") + st.downCount + (isAbs ? " 段 β" : " 下降"));

      const c2v = isEmpty || st.upMedianRet === null ? "—" : fmtPct(st.upMedianRet, 1);
      const c2s = isEmpty || st.upMedianDays === null ? "暂无完整上升段" : ("中位 " + Math.round(st.upMedianDays) + " 交易日");

      const c3v = isEmpty || st.downMedianRet === null ? "—" : fmtPct(st.downMedianRet, 1);
      const c3s = isEmpty || st.downMedianDays === null ? "暂无完整下降段" : ("中位 " + Math.round(st.downMedianDays) + " 交易日");

      const c4v = isEmpty || st.avgLagDays === null ? "—" : ("约 " + st.avgLagDays + " 交易日");
      const c4s = isAbs ? "极值至阈值确认均隔" : "极值日至拐点确认日均隔";

      const isUp = cur.inUpSwing;
      const c5v = isEmpty ? "—" : (cur.waveNo + " · " + fmtPct(st.ongoingRet, 1));
      const c5s = isEmpty
        ? "—"
        : ((isAbs ? (isUp ? "阶段 α" : "阶段 β") : (isUp ? "上行阶段" : "下行阶段")) + " · 已运行 " + st.ongoingDays + " 交易日");

      const shortHtml = !isEmpty && st.shortHistory
        ? '<div class="dt-ws-short">' +
            "<span>⚠ " +
              (isAbs
                ? ("当前对象所选「副口径 B」仅覆盖 " + st.confirmedCount + " 个完整历史阶段，样本偏短，建议切换主口径 A 获取长周期坐标。")
                : ("当前基金后复权净值自 " + (data.etf.navListDate || "近期") + " 起算，仅覆盖 " + st.confirmedCount + " 个完整波段，建议改用「跟踪指数」口径参考长周期规律。")) +
            "</span>" +
            '<button type="button" class="dt-ws-short-btn" data-role="to-index">' +
              (isAbs ? "切至主口径 A" : "一键改用「跟踪指数」") +
            "</button>" +
          "</div>"
        : "";

      container.innerHTML =
        '<div class="dt-ws" data-stale="' + (isStale ? "true" : "false") + '">' +
          '<div class="dt-ws-grid">' +
            '<div class="dt-ws-item">' +
              '<span class="dt-ws-k">' + (isAbs ? "已确认历史阶段" : "历史已确认波段") + "</span>" +
              '<div class="dt-ws-v-row"><span class="dt-ws-v">' + c1v + '</span><span class="dt-ws-sub">' + c1s + "</span></div>" +
            "</div>" +
            '<div class="dt-ws-item">' +
              '<span class="dt-ws-k">' + (isAbs ? "阶段 α 中位幅度" : "上升波段中位涨幅") + "</span>" +
              '<div class="dt-ws-v-row"><span class="dt-ws-v ' + (!isEmpty && st.upMedianRet !== null ? "dt-ws-v--up" : "") + '">' + c2v + '</span><span class="dt-ws-sub">' + c2s + "</span></div>" +
            "</div>" +
            '<div class="dt-ws-item">' +
              '<span class="dt-ws-k">' + (isAbs ? "阶段 β 中位幅度" : "下降波段中位跌幅") + "</span>" +
              '<div class="dt-ws-v-row"><span class="dt-ws-v">' + c3v + '</span><span class="dt-ws-sub">' + c3s + "</span></div>" +
            "</div>" +
            '<div class="dt-ws-item">' +
              '<span class="dt-ws-k">' + (isAbs ? "拐点确认平均间隔" : "拐点确认间隔均值") + "</span>" +
              '<div class="dt-ws-v-row"><span class="dt-ws-v">' + c4v + '</span><span class="dt-ws-sub">' + c4s + "</span></div>" +
            "</div>" +
            '<div class="dt-ws-item">' +
              '<span class="dt-ws-k">' + (isAbs ? "当前进行中阶段" : "当前波段运行进度") + "</span>" +
              '<div class="dt-ws-v-row"><span class="dt-ws-v">' + c5v + '</span><span class="dt-ws-sub">' + c5s + "</span></div>" +
            "</div>" +
          "</div>" +
          shortHtml +
        "</div>";

      const btn = container.querySelector('[data-role="to-index"]');
      if (btn) btn.addEventListener("click", () => { if (opts.onSwitchToIndex) opts.onSwitchToIndex(); });
    }

    render();

    return {
      setData(nextData) {
        data = nextData;
        render();
      },
      setViewMode(m) {
        viewMode = m || "example";
        render();
      },
      setMode(m) {
        mode = m || "normal";
        render();
      },
      destroy() {
        container.innerHTML = "";
      }
    };
  }

  window.PPBModules.detailWaveSummary = { mount };
})();

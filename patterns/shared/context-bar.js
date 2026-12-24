/* 全站统一跨页返航上下文条（Context Return Bar · 单一事实源组件）
 * 暴露：window.PPBModules.contextBar
 * 样式配套：tokens.css `.ppb-ctx-*`
 * 用途：所有业务页（资金台账 / 策略 C / 趋势划分 / 月度决策 / 系统设置）复用同一套返航按钮、微指引胶囊与核销态，杜绝各页手写样式漂移。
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

  function renderButtonHtml(backContext, opts) {
    if (!backContext) return "";
    const o = opts || {};
    const isAbs = Boolean(o.isAbs);
    const backDone = Boolean(backContext.done);
    const label = isAbs
      ? (backContext.labelAbstract || o.defaultLabelAbstract || "← 返回来源页")
      : (backContext.labelExample || o.defaultLabelExample || "← 返回工作台");
    return (
      '<button type="button" class="ppb-ctx-back' + (backDone ? " ppb-ctx-back--done" : "") + '" data-role="back-btn">' +
        escapeHtml(label) +
      "</button>"
    );
  }

  function renderGuideHtml(backContext, opts) {
    if (!backContext || !backContext.guideText) return "";
    const o = opts || {};
    const backDone = Boolean(backContext.done);
    const compactCls = o.compact ? " ppb-ctx-guide--compact" : "";
    if (backDone) {
      const doneText = backContext.doneText || o.defaultDoneText || "已完成并核销待办";
      return (
        '<span class="ppb-ctx-guide ppb-ctx-guide--done' + compactCls + '" title="' + escapeHtml(doneText) + '">' +
          "✓ " + escapeHtml(doneText) +
        "</span>"
      );
    }
    const text = escapeHtml(backContext.guideText);
    return (
      '<span class="ppb-ctx-guide' + compactCls + '" title="' + text + '（悬停可暂停滚动）">' +
        '<span class="ppb-ctx-guide__tag">指引</span>' +
        '<span class="ppb-ctx-guide__view"><span class="ppb-ctx-guide__rail"><span>' + text + '</span><span aria-hidden="true">' + text + "</span></span></span>" +
      "</span>"
    );
  }

  function renderBarHtml(backContext, opts) {
    if (!backContext) return "";
    const o = opts || {};
    const backDone = Boolean(backContext.done);
    const btnHtml = renderButtonHtml(backContext, o);
    let midHtml = "";
    if (backContext.guideText) {
      midHtml = renderGuideHtml(backContext, o);
    } else if (backContext.hint || o.defaultHint) {
      const hintText = backDone
        ? (backContext.doneText || o.defaultDoneHint || "已完成并生效，可返回查看")
        : (backContext.hint || o.defaultHint || "");
      if (hintText) midHtml = '<span class="ppb-ctx-hint">' + escapeHtml(hintText) + "</span>";
    }
    let tagHtml = "";
    if (o.showTag !== false) {
      const defaultTag = backContext.returnRoute === "holdings"
        ? "来自当前持仓"
        : backContext.returnRoute === "ledger"
          ? "来自资金台账"
          : "来自工作台待办";
      const tagText = backDone
        ? (backContext.doneTagText || o.doneTagText || "✓ 待办已核销 · 点击左侧返航")
        : (backContext.tagText || o.tagText || defaultTag);
      if (tagText) {
        tagHtml = '<span class="ppb-ctx-tag' + (backDone ? " ppb-ctx-tag--done" : "") + '">' + escapeHtml(tagText) + "</span>";
      }
    }
    return (
      '<div class="ppb-ctx-bar' + (o.compactBar ? " ppb-ctx-bar--compact" : "") + '" data-role="context-bar">' +
        '<div class="ppb-ctx-left">' + btnHtml + midHtml + "</div>" +
        tagHtml +
      "</div>"
    );
  }

  window.PPBModules.contextBar = {
    renderButtonHtml,
    renderGuideHtml,
    renderBarHtml
  };
})();

/**
 * 防线 3C · 策略 B（趋势突破）专属作业页自动化 E2E 回归脚本（零三方依赖 · Node 24 + 本地 Chrome/Edge CDP）
 * 覆盖：
 *  1. 侧边栏直达「策略 B · 趋势突破」（无多余折叠菜单、不折叠策略 A），校验 628px 空间稳态与宏观三子策略开火条
 *  2. 「开仓审图」切换不同子策略信号（平台/中继/反转）渲染 SVG K 线结构图、实时调配独立 1R 风险自动重算股数与资金
 *  3. 多只信号采纳/放弃与原位撤销 + 宏观阶段切换（通道/退潮静默）
 *  4. 切至「持仓管理」核对新采纳待开仓票、确认开仓/加仓/止损平仓/大 K 确认与原位撤销，校验双表列宽 0px 漂移与 0 控制台报错
 */
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium"
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("未找到本地 Chrome / Edge 可执行文件");
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let reqPath = decodeURIComponent((req.url || "/").split("?")[0]);
      if (reqPath === "/") reqPath = "/app.html";
      const filePath = path.join(rootDir, reqPath);
      fs.readFile(filePath, (err, data) => {
        if (err) { res.writeHead(404); res.end("Not Found"); return; }
        res.writeHead(200, { "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream" });
        res.end(data);
      });
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

class CDPClient {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) fn(msg.params);
      }
    });
  }
  on(m, fn) { if (!this.listeners.has(m)) this.listeners.set(m, []); this.listeners.get(m).push(fn); }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJs(expr) {
    const res = await this.send("Runtime.evaluate", {
      expression: `(async () => { ${expr} })()`,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error("页面脚本执行异常: " + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    return res.result?.value;
  }
  close() { try { this.ws.close(); } catch (_) {} }
}

async function launchChromeCDP(url) {
  const exe = findBrowserExecutable();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ppb-e2e-b-"));
  const debugPort = 20122 + Math.floor(Math.random() * 400);
  const proc = spawn(exe, [
    "--headless=new", "--disable-gpu", "--no-sandbox", "--window-size=1440,900",
    `--remote-debugging-port=${debugPort}`, `--user-data-dir=${userDataDir}`, url
  ], { stdio: "ignore" });

  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 150));
    try {
      const resp = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const list = await resp.json();
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch (_) {}
  }
  if (!wsUrl) { proc.kill(); throw new Error("无法连接 CDP 端口"); }

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  const cdp = new CDPClient(ws);
  const cleanup = () => {
    cdp.close();
    try { proc.kill(); } catch (_) {}
    setTimeout(() => { try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_) {} }, 300);
  };
  return { cdp, cleanup };
}

async function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function main() {
  const { server, port } = await startStaticServer();
  const url = `http://127.0.0.1:${port}/app.html`;
  const { cdp, cleanup } = await launchChromeCDP(url);

  const runtimeErrors = [];
  cdp.on("Runtime.exceptionThrown", (p) => {
    runtimeErrors.push("RuntimeException: " + (p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || "unknown"));
  });
  cdp.on("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error") runtimeErrors.push("ConsoleError: " + (p.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
  });

  let passed = 0;
  async function step(name, fn) {
    try { await fn(); passed += 1; console.log(`  ✓ [${passed}] ${name}`); }
    catch (err) { console.error(`  ✖ [FAIL] ${name}\n    ${err.message}`); throw err; }
  }

  try {
    await cdp.send("Runtime.enable");
    await cdp.send("Page.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    for (let i = 0; i < 40; i++) {
      const ready = await cdp.evalJs(`return Boolean(document.querySelector('[data-nav-key="brk-desk"]'));`);
      if (ready) break;
      await sleep(100);
    }
    await cdp.evalJs(`document.querySelector('button[data-shell="live"]').click();`);
    await sleep(120);

    await step("工作台策略 B 待办直达持仓管理 → 确认平仓核销角标(8→7) → ← 返回工作台 → 撤销还原(7→8)", async () => {
      await cdp.evalJs(`document.querySelector('#wb-node-trigger [data-role="open-allq"]').click();`);
      await sleep(80);
      const wb0 = await cdp.evalJs(`
        const badge = document.querySelector('[data-nav-key="workbench"] .sn-badge')?.textContent.trim();
        const modal = document.querySelector('#app-main-host .tt-modal-backdrop:not([hidden])');
        const hasBrkStop = Boolean(modal && modal.querySelector('button[data-pick-id="trig-brk-stop"]'));
        const hasBrkHold = Boolean(modal && modal.querySelector('button[data-pick-id="trig-brk-hold"]'));
        const hasBrkOpen = Boolean(modal && modal.querySelector('button[data-pick-id="trig-brk-open"]'));
        if (hasBrkStop) modal.querySelector('button[data-pick-id="trig-brk-stop"]').click();
        return { badge, hasBrkStop, hasBrkHold, hasBrkOpen };
      `);
      assert.equal(wb0.badge, "8");
      assert.equal(wb0.hasBrkStop && wb0.hasBrkHold && wb0.hasBrkOpen, true, "工作台全部队列应挂接策略 B 的平仓、持仓维护与开仓审图 3 条待办");
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#wb-node-trigger [data-role="btn-primary"]').click();`);
      await sleep(120);

      const jumped = await cdp.evalJs(`
        return {
          visible: !document.getElementById('page-brk-desk').hidden,
          holdTabSelected: document.querySelector('#brk-slot-desk [data-brk-tab="holdings"]')?.getAttribute('aria-selected'),
          hasBackBar: Boolean(document.querySelector('#brk-slot-desk [data-role="back-btn"]')),
          stopRowTxt: document.querySelector('#brk-slot-desk [data-hold-card="B-603205"]')?.textContent || ''
        };
      `);
      assert.equal(jumped.visible, true);
      assert.equal(jumped.holdTabSelected, "true");
      assert.equal(jumped.hasBackBar, true, "从工作台跳策略 B 必须展示共享返航上下文条");
      assert.match(jumped.stopRowTxt, /已触止损/, "已跌破条件单的电力电子 E 应标为已触止损而非高于浮盈的实盈数");

      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-exec="TK-101"]').click();`);
      await sleep(80);
      const badge7 = await cdp.evalJs(`return document.querySelector('[data-nav-key="workbench"] .sn-badge')?.textContent.trim();`);
      assert.equal(badge7, "7", "确认电力电子 E 平仓后工作台角标应实时核销 8 → 7");

      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="back-btn"]').click();`);
      await sleep(100);
      const backWb = await cdp.evalJs(`return { wbVisible: !document.getElementById('page-workbench').hidden, pill: document.querySelector('#wb-node-trigger [data-role="count-pill"]')?.textContent.trim() };`);
      assert.equal(backWb.wbVisible, true);
      assert.equal(backWb.pill, "待处理 7 条");

      // 返回策略 B 撤销平仓恢复 8 条初始态，继续下方回归
      await cdp.evalJs(`document.querySelector('[data-nav-key="brk-desk"]').click();`);
      await sleep(90);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-brk-tab="holdings"]').click();`);
      await sleep(70);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-undo="TK-101"]').click();`);
      await sleep(70);
      const badge8 = await cdp.evalJs(`return document.querySelector('[data-nav-key="workbench"] .sn-badge')?.textContent.trim();`);
      assert.equal(badge8, "8", "撤销平仓后工作台角标应实时还原 7 → 8");
      await cdp.evalJs(`document.querySelector('[data-nav-key="workbench"]').click();`);
      await sleep(80);
    });

    await step("侧边栏直达「策略 B · 趋势突破」（无多余下拉、628px 定高、三子策略宏观门控）", async () => {
      const hasDropdown = await cdp.evalJs(`return Boolean(document.querySelector('[data-toggle-group="breakout"]'));`);
      assert.equal(hasDropdown, false, "单入口策略 B 不应存在多余折叠下拉菜单");

      await cdp.evalJs(`document.querySelector('[data-nav-key="brk-desk"]').click();`);
      await sleep(140);
      const st = await cdp.evalJs(`
        const sec = document.getElementById('page-brk-desk');
        return {
          visible: !sec.hidden,
          h: Math.round(sec.getBoundingClientRect().height),
          rotExpanded: document.querySelector('[data-group="rotation"]')?.getAttribute('data-expanded'),
          sigs: sec.querySelectorAll('[data-sig-code]').length,
          hasSvg: Boolean(sec.querySelector('[data-role="brk-chart-svg"]')),
          stage: sec.querySelector('[data-role="macro-stage-label"]')?.textContent.trim()
        };
      `);
      assert.equal(st.visible, true);
      assert.ok(st.h <= 630, `策略 B 页面高度超限: ${st.h}px`);
      assert.equal(st.rotExpanded, "true", "点击策略 B 不应折叠策略 A 菜单");
      assert.equal(st.sigs, 3, "v1.0 默认通道阶段应有 3 只信号（2平台+1中继）");
      assert.equal(st.hasSvg, true);
      assert.equal(st.stage, "通道");
    });

    await step("「开仓审图」方案 A 评级定仓 + 弹窗滚轮缩放 + 3 只超现金等比降 R (≥0.5R) 并同步持仓票 + 宏观切换", async () => {
      const liveCalc = await cdp.evalJs(`
        const hasManualInp = Boolean(document.querySelector('#brk-slot-desk [data-role="risk-input"]'));
        const panelTxt = document.querySelector('#brk-slot-desk .brk-panel').textContent;
        const sh0 = document.querySelector('#brk-slot-desk [data-role="brk-shares"]').textContent.trim();
        document.querySelector('#brk-slot-desk [data-risk-grade="B"]').click();
        const shB = document.querySelector('#brk-slot-desk [data-role="brk-shares"]').textContent.trim();
        const capB = document.querySelector('#brk-slot-desk [data-role="brk-capital"]').textContent.trim();
        return { hasManualInp, panelTxt, sh0, shB, capB };
      `);
      assert.equal(liveCalc.hasManualInp, false, "方案 A 应移除手动单笔风险输入框，仅保留 A/B/C 评级按钮");
      assert.doesNotMatch(liveCalc.panelTxt, /止损空间−[\d.]+%\s*\(¥/, "止损空间仅显示百分比，不展示绝对值");
      assert.notEqual(liveCalc.shB, liveCalc.sh0, "切换 B 级 0.7R 应实时重算建议股数");
      assert.match(liveCalc.capB, /¥/);

      // 先测试 3 只 A 级全采纳触发资金缺口 → 一键等比降 R (≥0.5R) → 验证持仓管理股数同步更新 → 再还原并整理成 2 采纳 1 放弃
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-risk-grade="A"]').click();`);
      await sleep(40);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="adopt-sig"]').click();`);
      await sleep(50);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-sig-code="603612.SH"]').click();`);
      await sleep(50);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="adopt-sig"]').click();`);
      await sleep(50);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-sig-code="300902.SZ"]').click();`);
      await sleep(50);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="adopt-sig"]').click();`);
      await sleep(60);

      const shortfallState = await cdp.evalJs(`
        return {
          cashTxt: document.querySelector('#brk-slot-desk [data-role="cash-summary"]')?.textContent.trim(),
          hasScaleBtn: Boolean(document.querySelector('#brk-slot-desk [data-role="scale-cash-btn"]')),
          hasCustomTagInp: Boolean(document.querySelector('#brk-slot-desk [data-role="custom-tag-input"]'))
        };
      `);
      assert.match(shortfallState.cashTxt, /资金缺口/);
      assert.equal(shortfallState.hasScaleBtn, true, "资金不足时应在顶栏资金缺口旁出现等比降 R 按钮（不遮挡信号条）");
      assert.equal(shortfallState.hasCustomTagInp, false, "把关标签增删已移交系统设置维护，审图页不应保留手填输入框");

      // 回归测试：光学模组 B 悬停 K 线呈现 OHLC 时，不挤压标的名称且图表标题行高 0px 变化
      const ohlcCheck = await cdp.evalJs(`
        const head = document.querySelector('#brk-slot-desk .brk-chart-head');
        const title = document.querySelector('#brk-slot-desk .brk-chart-title');
        const svg = document.querySelector('#brk-slot-desk [data-role="brk-chart-svg"]');
        const h0 = Math.round(head.getBoundingClientRect().height);
        const w0 = Math.round(title.getBoundingClientRect().width);
        const r = svg.getBoundingClientRect();
        svg.dispatchEvent(new MouseEvent('mousemove', { clientX: r.left + r.width * 0.7, clientY: r.top + r.height * 0.5, bubbles: true }));
        const hudTxt = document.querySelector('#brk-slot-desk [data-role="chart-hud"]')?.textContent || '';
        const h1 = Math.round(head.getBoundingClientRect().height);
        const w1 = Math.round(title.getBoundingClientRect().width);
        svg.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
        return { h0, h1, w0, w1, hudTxt };
      `);
      assert.equal(ohlcCheck.h1, ohlcCheck.h0, `悬停 OHLC 不应引起图表标题行高变化: ${ohlcCheck.h0} -> ${ohlcCheck.h1}`);
      assert.equal(ohlcCheck.w1, ohlcCheck.w0, `悬停 OHLC 不应挤压标的名称宽度: ${ohlcCheck.w0} -> ${ohlcCheck.w1}`);
      assert.match(ohlcCheck.hudTxt, /开 .*高 .*低 .*收 .*MA20 .*MA60/, "光学模组悬停应在图内 HUD 展示完整 OHLC 与 MA20/MA60");

      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="scale-cash-btn"]').click();`);
      await sleep(60);
      const afterScale = await cdp.evalJs(`
        const cashTxt = document.querySelector('#brk-slot-desk [data-role="cash-summary"]')?.textContent.trim();
        const scaledShares = document.querySelector('#brk-slot-desk [data-role="brk-shares"]')?.textContent.trim();
        document.querySelector('#brk-slot-desk [data-brk-tab="holdings"]').click();
        return { cashTxt, scaledShares };
      `);
      await sleep(60);
      const tkSyncedShares = await cdp.evalJs(`
        const row = Array.from(document.querySelectorAll('#brk-slot-desk [data-tk-row]')).find(tr => tr.textContent.includes('光学模组 B'));
        const inp = row ? row.querySelector('[data-tk-shares]') : null;
        return inp ? inp.value : '';
      `);
      assert.match(afterScale.cashTxt, /剩余可用/, "等比降 R 后资金缺口应清零并显示剩余可用");
      assert.equal(afterScale.scaledShares.replace(/[,股\s]/g, ""), tkSyncedShares, "等比降 R 应实时同步持仓管理中待开仓票股数");

      // 切回开仓审图，还原原 R，验证「全部 ▾」多信号平铺浮层 + 悬停标签释义 + 对 300902.SZ 撤销并放弃进影子账本
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-brk-tab="open"]').click();`);
      await sleep(60);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="reset-scale-btn"]').click();`);
      await sleep(50);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="toggle-all-sigs"]').click();`);
      await sleep(50);
      const popCnt = await cdp.evalJs(`return document.querySelectorAll('#brk-slot-desk [data-pop-code]').length;`);
      assert.equal(popCnt, 3, "「全部 ▾」速选浮层应平铺展示今日全部 3 只突破信号");
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-pop-code="300902.SZ"]').click();`);
      await sleep(50);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="undo-sig"]').click();`);
      await sleep(50);
      const tagDescTxt = await cdp.evalJs(`
        const btn = document.querySelector('#brk-slot-desk [data-vtag="hard_mine"]');
        btn.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        const txt = document.querySelector('#brk-slot-desk [data-role="tag-desc-line"]')?.textContent || '';
        btn.click();
        return txt;
      `);
      assert.match(tagDescTxt, /硬雷否决：/, "悬停把关标签应展示来自系统设置的判断标准释义");
      await sleep(50);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="skip-sig"]').click();`);
      await sleep(60);

      const summary = await cdp.evalJs(`
        return {
          adopted: document.querySelector('#brk-slot-desk [data-role="adopted-summary"]')?.textContent.trim(),
          skipped: document.querySelector('#brk-slot-desk [data-role="skipped-count"]')?.textContent.trim(),
          zoom180Active: document.querySelector('#brk-slot-desk [data-chart-zoom="180"]')?.getAttribute('aria-pressed')
        };
      `);
      assert.match(summary.adopted, /拟开 2 只/);
      assert.equal(summary.skipped, "1 只");
      assert.equal(summary.zoom180Active, "true", "默认 K 线窗口应为 180 根");

      // 验证 K 线 90/180/250 缩放 + 弹窗放大看图 + 弹窗内鼠标滚轮缩放 (60-250根) 与双击复原
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-chart-zoom="250"]').click();`);
      await sleep(50);
      const z250 = await cdp.evalJs(`return document.querySelector('#brk-slot-desk [data-chart-zoom="250"]')?.getAttribute('aria-pressed');`);
      assert.equal(z250, "true");
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="open-chart-modal"]').click();`);
      await sleep(60);
      const modalState = await cdp.evalJs(`
        const body = document.querySelector('#brk-slot-desk [data-role="brk-modal-body"]');
        body.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true }));
        const curAfterWheel = document.querySelector('#brk-slot-desk [data-role="modal-bar-count"]')?.textContent.trim();
        document.querySelector('#brk-slot-desk [data-role="brk-modal-body"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        const backTo180 = document.querySelector('#brk-slot-desk [data-role="brk-chart-modal"] [data-chart-zoom="180"]')?.getAttribute('aria-pressed');
        return {
          open: Boolean(document.querySelector('#brk-slot-desk [data-role="brk-chart-modal"]')),
          hasModalSvg: Boolean(document.querySelector('#brk-slot-desk [data-role="brk-modal-svg"]')),
          curAfterWheel,
          backTo180,
          pageH: Math.round(document.getElementById('page-brk-desk').getBoundingClientRect().height)
        };
      `);
      assert.equal(modalState.open, true, "点击放大应打开画布内大图弹窗");
      assert.equal(modalState.hasModalSvg, true);
      assert.equal(modalState.curAfterWheel, "230根", "放大弹窗内向上滚轮应平滑缩放 K 线窗口");
      assert.equal(modalState.backTo180, "true", "双击放大图应复原至 180 根默认窗口");
      assert.ok(modalState.pageH <= 630, `打开放大图弹窗不应撑高外框: ${modalState.pageH}px`);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="close-chart-modal"]').click();`);
      await sleep(50);

      // 切宏观至「冰点」验证中继静默(4只=2平台+2反转)，切「退潮」渲染专属无信号日页并一键直达持仓管理，再切回「通道」
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-macro-stage="freezing"]').click();`);
      await sleep(60);
      const freezeCnt = await cdp.evalJs(`return document.querySelectorAll('#brk-slot-desk [data-sig-code]').length;`);
      assert.equal(freezeCnt, 4);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-macro-stage="ebbing"]').click();`);
      await sleep(60);
      const calmState = await cdp.evalJs(`
        const v = document.querySelector('#brk-slot-desk [data-role="brk-nosig-view"]');
        return { hasView: Boolean(v), txt: v ? v.textContent : '' };
      `);
      assert.equal(calmState.hasView, true, "退潮无信号日应渲染专属无信号日看板");
      assert.match(calmState.txt, /今日无开仓信号/);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="goto-holdings"]').click();`);
      await sleep(60);
      const jumpedHold = await cdp.evalJs(`return document.querySelector('#brk-slot-desk [data-brk-tab="holdings"]')?.getAttribute('aria-selected');`);
      assert.equal(jumpedHold, "true", "无信号日卡片应可一键直达持仓管理");
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-brk-tab="open"]').click();`);
      await sleep(50);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-macro-stage="channel"]').click();`);
      await sleep(60);
    });

    await step("切至「持仓管理」验证单表头父子行同轴对齐、60根暖金实盈带大浮窗与两步式提前减仓闭环，0px 列漂移", async () => {
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-brk-tab="holdings"]').click();`);
      await sleep(100);
      const before = await cdp.evalJs(`
        const host = document.getElementById('brk-slot-desk');
        const holdThs = Array.from(host.querySelectorAll('[data-role="brk-hold-table"] thead th')).map(el => Math.round(el.getBoundingClientRect().left));
        const openThs = Array.from(host.querySelectorAll('[data-role="open-buy-table"] thead th')).map(el => Math.round(el.getBoundingClientRect().left));
        return {
          hasSubTabs: Boolean(host.querySelector('[data-hold-view]')),
          cardCount: host.querySelectorAll('[data-hold-card]').length,
          holdLefts: holdThs,
          openBuyLefts: openThs,
          stopUpdCount: host.querySelectorAll('[data-stop-upd-row]').length,
          tkCount: host.querySelectorAll('[data-tk-row]').length,
          pageH: Math.round(document.getElementById('page-brk-desk').getBoundingClientRect().height)
        };
      `);
      assert.equal(before.hasSubTabs, false, "持仓管理应已合并为按股归集单屏，不再有二级页签");
      assert.equal(before.cardCount, 3, "默认应展示 3 只在途持仓父行");
      assert.equal(before.stopUpdCount, 2, "自动化装备 F 与海洋工程 G 下应有 2 条条件单改价子行");
      assert.equal(before.tkCount, 4, "原有 2 笔止损/加仓票 + 新采纳 2 笔开仓票 = 4 笔");
      assert.ok(Math.abs(before.holdLefts[4] - before.openBuyLefts[2]) <= 1, "上下两表股数列应同轴对齐");
      assert.ok(Math.abs(before.holdLefts[5] - before.openBuyLefts[3]) <= 1, "上下两表价格列应同轴对齐");
      assert.ok(Math.abs(before.holdLefts[6] - before.openBuyLefts[4]) <= 1, "上下两表操作列应同轴对齐");
      assert.ok(before.pageH <= 630, `持仓管理页面高度超限: ${before.pageH}px`);

      // 1) 在自动化装备 F 下核对改条件单并撤销，验证 0px 列宽漂移
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-stop-confirm="B-300811"]').click();`);
      await sleep(60);
      const stopUpdAfter = await cdp.evalJs(`
        const host = document.getElementById('brk-slot-desk');
        return {
          lefts: Array.from(host.querySelectorAll('[data-role="brk-hold-table"] thead th')).map(el => Math.round(el.getBoundingClientRect().left)),
          hasUndo: Boolean(host.querySelector('[data-stop-undo="B-300811"]'))
        };
      `);
      assert.equal(stopUpdAfter.hasUndo, true);
      stopUpdAfter.lefts.forEach((x, i) => {
        assert.ok(Math.abs(x - before.holdLefts[i]) <= 1, `持仓主表第 ${i + 1} 列发生位移`);
      });
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-stop-undo="B-300811"]').click();`);
      await sleep(50);

      // 2) 确认止损平仓 TK-101（父行留在原位标今日已清仓支持撤销）+ 确认新采纳开仓票（精密传动 A 进入上方持仓列表）
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-exec="TK-101"]').click();`);
      await sleep(70);
      const closedCardState = await cdp.evalJs(`
        const row = document.querySelector('#brk-slot-desk [data-hold-card="B-603205"]');
        return { exists: Boolean(row), txt: row ? row.textContent : '', hasUndo: Boolean(document.querySelector('#brk-slot-desk [data-tk-undo="TK-101"]')) };
      `);
      assert.equal(closedCardState.exists, true, "确认平仓后原持仓父行不应瞬间消失");
      assert.match(closedCardState.txt, /今日已清仓/);
      assert.equal(closedCardState.hasUndo, true);

      const openBtnId = await cdp.evalJs(`
        const row = Array.from(document.querySelectorAll('#brk-slot-desk [data-tk-row]')).find(tr => tr.textContent.includes('精密传动 A'));
        return row ? row.getAttribute('data-tk-row') : '';
      `);
      assert.ok(openBtnId);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-exec="' + ${JSON.stringify(openBtnId)} + '"]').click();`);
      await sleep(70);

      const afterOpen = await cdp.evalJs(`
        const host = document.getElementById('brk-slot-desk');
        return {
          cardCount: host.querySelectorAll('[data-hold-card]').length,
          boardTxt: host.querySelector('[data-role="brk-hold-board"]')?.textContent || '',
          openBuyLefts: Array.from(host.querySelectorAll('[data-role="open-buy-table"] thead th')).map(el => Math.round(el.getBoundingClientRect().left))
        };
      `);
      assert.equal(afterOpen.cardCount, 4, "确认开仓后精密传动 A 应立即出现在上方在途持仓列表中");
      assert.match(afterOpen.boardTxt, /精密传动 A/);
      afterOpen.openBuyLefts.forEach((x, i) => {
        assert.ok(Math.abs(x - before.openBuyLefts[i]) <= 1, `首次开仓回写表第 ${i + 1} 列发生位移`);
      });

      // 3) 撤销平仓还原电力电子 E；验证 TK-102 实盈加仓原地「暂不加 → 选放量巨阴洗盘 → 确认跳过（记入主观复盘）→ 撤销」0px 列漂移
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-undo="TK-101"]').click();`);
      await sleep(70);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-skip-ask="TK-102"]').click();`);
      await sleep(50);
      await cdp.evalJs(`
        const sel = document.querySelector('#brk-slot-desk [data-skip-reason="TK-102"]');
        if (sel) { sel.value = 'heavy_drop'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        document.querySelector('#brk-slot-desk [data-tk-skip-confirm="TK-102"]').click();
      `);
      await sleep(60);
      const skipAddCheck = await cdp.evalJs(`
        const host = document.getElementById('brk-slot-desk');
        const row = host.querySelector('[data-tk-row="TK-102"]');
        const ths = Array.from(host.querySelectorAll('[data-role="brk-hold-table"] thead th')).map(el => Math.round(el.getBoundingClientRect().left));
        return {
          status: row ? row.getAttribute('data-tk-status') : '',
          badge: row?.querySelector('[data-role="skip-reason-badge"]')?.textContent || '',
          ths
        };
      `);
      assert.equal(skipAddCheck.status, "skipped", "确认暂不加仓后加仓票应就地转为 skipped 态");
      assert.match(skipAddCheck.badge, /主观暂不加 · 放量巨阴洗盘/, "应展示主观暂不加仓原因徽章");
      skipAddCheck.ths.forEach((x, i) => {
        assert.ok(Math.abs(x - before.holdLefts[i]) <= 1, `暂不加仓后持仓表第 ${i + 1} 列发生位移`);
      });
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-undo="TK-102"]').click();`);
      await sleep(60);

      // 点击海洋工程 G 展开「持仓复盘大浮窗」验证默认 60 根、暖金保底实盈带与仓位阶梯
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-open-hold-modal="B-601822"]').click();`);
      await sleep(80);
      const modalCheck = await cdp.evalJs(`
        const host = document.getElementById('brk-slot-desk');
        const modal = host.querySelector('[data-role="brk-hold-modal"]');
        const svg = modal ? modal.querySelector('[data-role="brk-modal-svg"]') : null;
        return {
          open: Boolean(modal),
          zoom60Active: modal?.querySelector('[data-hold-zoom="60"]')?.getAttribute('aria-pressed'),
          svgTxt: svg ? svg.textContent : '',
          hasGoldRibbon: Boolean(svg && svg.querySelector('[data-role="locked-ribbon"]')),
          abnTxt: modal?.querySelector('[data-role="abn-alert"]')?.textContent || '',
          lockTxt: modal?.querySelector('[data-role="locked-profit-val"]')?.textContent || '',
          hasTrimPriceInp: Boolean(modal?.querySelector('[data-role="trim-price"]')),
          hasDupSelect: Boolean(modal?.querySelector('[data-role="trim-reason"]')),
          pageH: Math.round(document.getElementById('page-brk-desk').getBoundingClientRect().height)
        };
      `);
      assert.equal(modalCheck.open, true, "点击海洋工程 G 应直接在画布内弹出持仓复盘大浮窗");
      assert.equal(modalCheck.zoom60Active, "true", "持仓复盘图默认应聚焦 60 根 K 线");
      assert.equal(modalCheck.hasGoldRibbon, true, "持仓 K 线图内应绘制暖金色止损保底实盈带");
      assert.match(modalCheck.svgTxt, /仓位阶梯：/, "副图应展示持仓股数阶梯变化曲线");
      assert.match(modalCheck.svgTxt, /放量长上影/, "海洋工程 G 持仓图应标出 ⚡ 放量长上影");
      assert.match(modalCheck.abnTxt, /放量长上影/);
      assert.match(modalCheck.lockTxt, /\+¥/, "实盈锁利卡片应展示止损保底已锁定的真实盈利");
      assert.equal(modalCheck.hasTrimPriceInp, false, "浮窗仅发起提前减仓计划，不应存在假的卖出价输入框");
      assert.equal(modalCheck.hasDupSelect, false, "不应存在与异常 K 线重复的理由下拉框");
      assert.ok(modalCheck.pageH <= 630, `展开持仓复盘大浮窗不应撑高外框: ${modalCheck.pageH}px`);

      // 验证自动化装备 F 的单行实盈拆解（盈利批次 / 在险加仓）及电力电子 E 的已触止损态（不展示提前减仓按钮）
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="brk-hold-modal"] [data-open-hold-modal="B-300811"]').click();`);
      await sleep(60);
      const fBreakdown = await cdp.evalJs(`return document.querySelector('#brk-slot-desk [data-role="locked-breakdown"]')?.textContent || '';`);
      assert.match(fBreakdown, /盈利批次.*在险加仓/, "自动化装备 F 浮窗应展示单行盈利批次 / 在险加仓拆解");

      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="brk-hold-modal"] [data-open-hold-modal="B-603205"]').click();`);
      await sleep(60);
      const eStopState = await cdp.evalJs(`
        const m = document.querySelector('#brk-slot-desk [data-role="brk-hold-modal"]');
        return { hasStopNote: Boolean(m.querySelector('[data-role="stop-triggered-note"]')), hasPlanTrim: Boolean(m.querySelector('[data-role="plan-trim-btn"]')) };
      `);
      assert.equal(eStopState.hasStopNote, true, "已触止损的电力电子 E 浮窗应展示触发平仓提示");
      assert.equal(eStopState.hasPlanTrim, false, "已触止损标的不应再展示提前减仓计划按钮");

      // 切回海洋工程 G 继续测试两步式提前减仓闭环
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="brk-hold-modal"] [data-open-hold-modal="B-601822"]').click();`);
      await sleep(60);

      // 4) 浮窗点击「加入主屏提前减仓待办」-> 关闭浮窗 -> 主屏海洋工程 G 下填实价确认减仓 -> 撤销 -> 撤销计划
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="plan-trim-btn"]').click();`);
      await sleep(60);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="close-hold-modal"]').click();`);
      await sleep(60);
      const trimRowId = await cdp.evalJs(`
        const tr = document.querySelector('#brk-slot-desk [data-card-for="B-601822"][data-tk-kind="manual_trim"]');
        return tr ? tr.getAttribute('data-tk-row') : '';
      `);
      assert.ok(trimRowId, "加入减仓待办后，主屏海洋工程 G 卡片下应立即出现主观提前减仓待办行");
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-exec="' + ${JSON.stringify(trimRowId)} + '"]').click();`);
      await sleep(60);
      const trimExecTxt = await cdp.evalJs(`return document.querySelector('#brk-slot-desk [data-tk-row="' + ${JSON.stringify(trimRowId)} + '"]')?.textContent || '';`);
      assert.match(trimExecTxt, /已减仓/);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-undo="' + ${JSON.stringify(trimRowId)} + '"]').click();`);
      await sleep(60);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-cancel-trim="' + ${JSON.stringify(trimRowId)} + '"]').click();`);
      await sleep(60);

      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-brk-tab="open"]').click();`);
      await sleep(60);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-sig-code="603101.SH"]').click();`);
      await sleep(60);
      const syncedTxt = await cdp.evalJs(`return document.querySelector('#brk-slot-desk .brk-panel')?.textContent || '';`);
      assert.match(syncedTxt, /已入在途持仓/, "持仓管理确认开仓后，开仓审图应锁定撤销并提示已入在途持仓");
    });

    await step("顶栏「今日挂单」纯只读抄单一页纸聚合 A/B/C，支持本地防漏勾选与按策略筛选且不改账本", async () => {
      const pre = await cdp.evalJs(`
        return {
          execBadge: Number(document.getElementById('header-exec-badge')?.textContent.trim()),
          wbBadge: Number(document.querySelector('[data-nav-key="workbench"] .sn-badge')?.textContent.trim())
        };
      `);
      assert.ok(pre.execBadge >= 7, `顶栏今日挂单角标应实时汇总三策略待挂单项: ${pre.execBadge}`);
      await cdp.evalJs(`document.getElementById('header-exec-btn').click();`);
      await sleep(90);

      const sheetState = await cdp.evalJs(`
        const m = document.querySelector('[data-role="exec-sheet-modal"]');
        const txt = m ? m.textContent : '';
        const body0 = m ? m.querySelector('.es-body') : null;
        if (body0) body0.scrollTop = 140;
        const beforeTop = body0 ? body0.scrollTop : 0;
        const cbs = m ? Array.from(m.querySelectorAll('[data-es-placed]')) : [];
        const lastCb = cbs.length ? cbs[cbs.length - 1] : null;
        if (lastCb) lastCb.click();
        const body1 = m ? m.querySelector('.es-body') : null;
        const afterTop = body1 ? body1.scrollTop : 0;
        return {
          open: Boolean(m && !m.hidden),
          hasA: txt.includes('策略 A'),
          hasB: txt.includes('策略 B'),
          hasC: txt.includes('策略 C'),
          hasStops: Boolean(m && m.querySelector('[data-role="es-stop-table"]')),
          hasSells: Boolean(m && m.querySelector('[data-role="es-sell-table"]')),
          hasBuys: Boolean(m && m.querySelector('[data-role="es-buy-table"]')),
          hasPriceInp: Boolean(m && m.querySelector('input[type="number"]')),
          hasExecBtn: Boolean(m && m.querySelector('[data-es-exec]')),
          beforeTop,
          afterTop,
          placedSummary: m ? m.querySelector('[data-role="es-summary"]')?.textContent.trim() : '',
          wbBadgeAfterCheck: Number(document.querySelector('[data-nav-key="workbench"] .sn-badge')?.textContent.trim())
        };
      `);
      assert.equal(sheetState.open, true);
      assert.equal(sheetState.hasA && sheetState.hasB && sheetState.hasC, true, "今日挂单应同时汇总 A/B/C 三个策略");
      assert.equal(sheetState.hasStops && sheetState.hasSells && sheetState.hasBuys, true, "今日挂单应按改条件单 / 卖出 / 买入三组归集");
      assert.equal(sheetState.hasPriceInp, false, "今日挂单为纯只读抄单页，不应包含价格输入框");
      assert.equal(sheetState.hasExecBtn, false, "今日挂单不应包含回写/入账按钮");
      assert.ok(sheetState.beforeTop > 0 && Math.abs(sheetState.afterTop - sheetState.beforeTop) <= 1, `勾选下方挂单不应导致滚动条跳回顶部: ${sheetState.beforeTop} -> ${sheetState.afterTop}`);
      assert.match(sheetState.placedSummary, /已勾选 1 笔/);
      assert.equal(sheetState.wbBadgeAfterCheck, pre.wbBadge, "勾选本地已挂不应改动工作台待办角标");

      await cdp.evalJs(`document.querySelector('[data-role="exec-sheet-modal"] [data-role="es-clear-placed"]').click();`);
      await sleep(50);
      await cdp.evalJs(`document.querySelector('[data-role="exec-sheet-modal"] [data-role="es-close-btn"]').click();`);
      await sleep(60);
    });

    await step("当前持仓接入策略 B（全盘汇总 + 专属 R 口径无抽屉表 + 点击行直达持仓管理与 ← 返回当前持仓）", async () => {
      await cdp.evalJs(`document.querySelector('[data-nav-key="holdings"]').click();`);
      await sleep(90);

      const allInfo = await cdp.evalJs(`
        const root = document.getElementById('pf-slot-holdings');
        const txt = root ? root.textContent : '';
        return {
          hasBrkAsset: txt.includes('突破个股') && txt.includes('策略 B'),
          hasStopBadge: txt.includes('已触止损'),
          hasAddBadge: txt.includes('可加仓')
        };
      `);
      assert.equal(allInfo.hasBrkAsset, true, "全盘汇总应包含策略 B 的突破个股持仓");
      assert.equal(allInfo.hasStopBadge && allInfo.hasAddBadge, true, "全盘汇总应透出策略 B 的已触止损与可加仓状态");

      await cdp.evalJs(`document.querySelector('#pf-slot-holdings [data-scope="breakout"]').click();`);
      await sleep(90);

      const brkHd = await cdp.evalJs(`
        const root = document.getElementById('pf-slot-holdings');
        const txt = root ? root.textContent : '';
        const thW0 = Array.from(root.querySelectorAll('.pf-hd-table thead th')).map(th => Math.round(th.getBoundingClientRect().width));
        root.querySelector('[data-status="add_ready"]')?.click();
        const addRows = root.querySelectorAll('.pf-hd-table tbody tr').length;
        const thW1 = Array.from(root.querySelectorAll('.pf-hd-table thead th')).map(th => Math.round(th.getBoundingClientRect().width));
        root.querySelector('[data-status="all"]')?.click();
        const drift = thW0.length === thW1.length ? Math.max(...thW0.map((w, i) => Math.abs(w - thW1[i]))) : 99;
        return {
          hasLockedKpi: txt.includes('已锁实盈 / 在险'),
          hasCapCue: txt.includes('最多加 3 次'),
          hasProgress: txt.includes('2/3次') && txt.includes('3/3满'),
          hasDrawer: Boolean(root.querySelector('.pf-hd-drawer')),
          addRows,
          drift,
          pageH: Math.round(document.getElementById('page-holdings').getBoundingClientRect().height)
        };
      `);
      assert.equal(brkHd.hasLockedKpi && brkHd.hasCapCue && brkHd.hasProgress, true, "策略 B 持仓页应展示 R 口径 KPI 与 2/3次·3/3满 进度");
      assert.equal(brkHd.hasDrawer, false, "策略 B 持仓页不应渲染冗余右侧抽屉");
      assert.equal(brkHd.addRows, 1, "筛选可加仓应精准命中自动化装备 F 1 只");
      assert.ok(brkHd.drift <= 1, `策略 B 持仓表切筛选列宽漂移超限: ${brkHd.drift}px`);
      assert.ok(brkHd.pageH <= 630, `当前持仓页面高度超限: ${brkHd.pageH}px`);

      // 点击策略 B 行直达持仓管理（无抽屉），并验证「← 返回当前持仓」返航闭环
      await cdp.evalJs(`document.querySelector('#pf-slot-holdings tr[data-brk-jump]').click();`);
      await sleep(100);
      const jumped = await cdp.evalJs(`
        const ctxBar = document.querySelector('#brk-slot-desk [data-role="context-bar"]');
        const col2W = Math.round((document.querySelector('#brk-slot-desk [data-role="brk-hold-table"] thead th:nth-child(2)')?.getBoundingClientRect().width) || 0);
        return {
          deskVisible: !document.getElementById('page-brk-desk').hidden,
          holdTabActive: document.querySelector('#brk-slot-desk [data-brk-tab="holdings"]')?.getAttribute('aria-selected'),
          backTxt: document.querySelector('#brk-slot-desk .ppb-ctx-back')?.textContent.trim() || '',
          ctxFullTxt: ctxBar ? ctxBar.textContent : '',
          col2W
        };
      `);
      assert.equal(jumped.deskVisible, true, "点击策略 B 持仓行应直达策略 B 作业台");
      assert.equal(jumped.holdTabActive, "true", "应直接落在持仓管理页签");
      assert.match(jumped.backTxt, /返回当前持仓/);
      assert.match(jumped.ctxFullTxt, /来自当前持仓/, "从当前持仓跳策略 B 返航条右侧来源应显示「来自当前持仓」");
      assert.ok(jumped.col2W >= 120, `策略 B 持仓管理第 2 列（持仓/事项）宽度应足够避免截断: ${jumped.col2W}px`);

      await cdp.evalJs(`document.querySelector('#brk-slot-desk .ppb-ctx-back').click();`);
      await sleep(90);
      const returned = await cdp.evalJs(`
        return {
          hdVisible: !document.getElementById('page-holdings').hidden,
          brkSelected: document.querySelector('#pf-slot-holdings [data-scope="breakout"]')?.getAttribute('aria-selected')
        };
      `);
      assert.equal(returned.hdVisible && returned.brkSelected === "true", true, "点 ← 返回当前持仓 应精准回到策略 B 持仓页签");
    });

    await step("资金台账双向闭环（B 占进攻盘 <30% 正常 60/25/15 切分 + 策略 B 成交沉淀 2 位价与台账红冲反向还原持仓 + 股息税提示）", async () => {
      await cdp.evalJs(`document.querySelector('[data-nav-key="ledger"]').click();`);
      await sleep(90);

      const lg0 = await cdp.evalJs(`
        const root = document.getElementById('pf-slot-ledger');
        const txt = root ? root.textContent : '';
        const bCard = root ? root.querySelector('.pf-lg-book--b')?.textContent || '' : '';
        const prevTxt = root ? root.querySelector('[data-role="ext-preview"]')?.textContent || '' : '';
        return {
          bCard,
          prevTxt,
          hasRedirect: prevTxt.includes('自动改道'),
          hasB1R: bCard.includes('1R')
        };
      `);
      assert.equal(lg0.hasRedirect, false, `策略 B 接入后占进攻盘应低于 30%，不应默认触发改道: ${lg0.prevTxt}`);
      assert.equal(lg0.hasB1R, true, `账本 B 卡片眉线应透出 1R 占比提示: ${lg0.bCard}`);

      // 先读取当前策略 B 顶栏剩余可用资金，再在资金台账外部注入 ¥20,000（按 60/25/15 分给 B ¥5,000），验证精确 +¥5,000 后撤销还原
      await cdp.evalJs(`document.querySelector('[data-nav-key="brk-desk"]').click();`);
      await sleep(70);
      const beforeCash = await cdp.evalJs(`
        const txt = document.getElementById('brk-slot-desk')?.textContent || '';
        const m = txt.match(/(?:可用资金|剩余可用)\\s*¥([\\d,]+)/);
        return m ? Number(m[1].replace(/,/g, '')) : -1;
      `);
      assert.ok(beforeCash >= 0, "应读取到策略 B 当前可用资金数值");

      await cdp.evalJs(`document.querySelector('[data-nav-key="ledger"]').click();`);
      await sleep(70);
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-role="do-inject"]').click();`);
      await sleep(90);
      await cdp.evalJs(`document.querySelector('[data-nav-key="brk-desk"]').click();`);
      await sleep(80);
      const afterCash = await cdp.evalJs(`
        const txt = document.getElementById('brk-slot-desk')?.textContent || '';
        const m = txt.match(/(?:可用资金|剩余可用)\\s*¥([\\d,]+)/);
        return m ? Number(m[1].replace(/,/g, '')) : -1;
      `);
      assert.equal(afterCash, beforeCash + 5000, `资金台账外部切分入账本 B 的 ¥5,000 应实时同步至策略 B 可用现金池: ${beforeCash} -> ${afterCash}`);

      // 切回资金台账撤销本次注入
      await cdp.evalJs(`document.querySelector('[data-nav-key="ledger"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-role="undo-last"]')?.click();`);
      await sleep(80);

      // 切至策略 B 持仓管理改填交割单实收手续费 ¥6.66 并确认加仓 TK-102 → 到资金台账「成交台账」校验 2 位价与实填手续费沉淀 → 在台账点「冲正」验证策略 B 持仓同步还原
      await cdp.evalJs(`document.querySelector('[data-nav-key="brk-desk"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-brk-tab="holdings"]').click();`);
      await sleep(80);
      await cdp.evalJs(`
        const fEl = document.querySelector('#brk-slot-desk [data-tk-fee="TK-102"]');
        if (fEl) { fEl.value = '6.66'; fEl.dispatchEvent(new Event('input', { bubbles: true })); }
        document.querySelector('#brk-slot-desk [data-tk-exec="TK-102"]').click();
      `);
      await sleep(90);

      await cdp.evalJs(`document.querySelector('[data-nav-key="ledger"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-ltab="trades"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-scope="breakout"]').click();`);
      await sleep(80);
      const trInfo = await cdp.evalJs(`
        const firstRow = document.querySelector('#pf-slot-ledger .pf-lg-table tbody tr');
        const cells = firstRow ? Array.from(firstRow.querySelectorAll('td')).map(td => td.textContent.trim()) : [];
        return { text: firstRow ? firstRow.textContent : '', priceCell: cells[3] || '', feeCell: cells[6] || '' };
      `);
      assert.match(trInfo.text, /自动化装备 F.*实盈加仓 \(3\/3\)/, "策略 B 确认加仓应自动沉淀至成交台账并标明 3/3 进度");
      assert.match(trInfo.priceCell, /^\d+\.\d{2}$/, `策略 B 成交台账个股价应为 2 位小数: ${trInfo.priceCell}`);
      assert.equal(trInfo.feeCell, "6.66", `策略 B 实填手续费应 1:1 写入成交台账: ${trInfo.feeCell}`);

      // 在成交台账直接点「冲正」→「确认冲正」，验证策略 B 持仓管理中 TK-102 同步恢复待执行
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger .pf-lg-table tbody tr [data-ask-rev]').click();`);
      await sleep(60);
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger .pf-lg-table tbody tr [data-do-rev]').click();`);
      await sleep(90);

      await cdp.evalJs(`document.querySelector('[data-nav-key="brk-desk"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-brk-tab="holdings"]').click();`);
      await sleep(80);
      const tkRestored = await cdp.evalJs(`return Boolean(document.querySelector('#brk-slot-desk [data-tk-exec="TK-102"]'));`);
      assert.equal(tkRestored, true, "在资金台账红冲策略 B 成交后，策略 B 持仓管理对应执行票应同步还原为待执行");

      // 切至股息分红录一笔策略 B 分红，验证不再误标为 ETF 免红利税
      await cdp.evalJs(`document.querySelector('[data-nav-key="ledger"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-ltab="dividends"]').click();`);
      await sleep(60);
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-scope="breakout"]').click();`);
      await sleep(60);
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-role="open-entry"]').click();`);
      await sleep(70);
      const divHint = await cdp.evalJs(`return document.querySelector('#pf-slot-ledger .pf-lg-entry-hint')?.textContent || '';`);
      assert.match(divHint, /个股持股/, `策略 B 分红表单应提示个股差异化红利税而非 ETF 免税: ${divHint}`);
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-role="close-entry"]')?.click();`);
      await sleep(50);
    });

    await step("策略评估 → 策略 B：无规划徽章、无 SQN 5 项 R 指标、双轨 R 曲线 + 子策略切换 + 4 层归因诊断（628px 稳态）", async () => {
      await cdp.evalJs(`document.querySelector('[data-nav-key="analytics"]').click();`);
      await sleep(100);
      await cdp.evalJs(`document.querySelector('#an-slot-eval .ev-tab[data-scope="breakout"]').click();`);
      await sleep(100);

      const mainState = await cdp.evalJs(`
        const host = document.getElementById('an-slot-eval');
        const tab = host.querySelector('.ev-tab[data-scope="breakout"]');
        const bar = host.querySelector('.ev-verdict-bar');
        const verdictTxt = bar?.textContent || '';
        const verdictOverflow = bar ? (bar.scrollWidth - bar.clientWidth) : 99;
        const leftBox = bar?.querySelector('.ev-verdict-left')?.getBoundingClientRect();
        const rightBox = bar?.querySelector('.ev-verdict-right')?.getBoundingClientRect();
        const gapLR = (leftBox && rightBox) ? Math.round(rightBox.left - leftBox.right) : 0;
        const shell = host.querySelector('.ev-chart-shell[data-chart="brk-dual"]');
        const distCard = host.querySelector('[data-role="brk-dist-card"]');
        const pageH = Math.round(document.getElementById('page-analytics').getBoundingClientRect().height);
        return {
          hasPlannedTag: Boolean(tab && tab.querySelector('.ev-tab-tag')),
          verdictTxt,
          verdictOverflow,
          gapLR,
          hasShell: Boolean(shell),
          refMode: shell ? shell.getAttribute('data-brk-ref-mode') : '',
          distTxt: distCard ? distCard.textContent : '',
          allCount: Number(shell ? shell.getAttribute('data-brk-count') : 0),
          pageH
        };
      `);
      assert.equal(mainState.hasPlannedTag, false, "策略 B 评估页签应已移除「规划」标签");
      assert.equal(mainState.hasShell, true, "策略 B 评估主视图应渲染 brk-dual 阶梯双轨图");
      assert.equal(mainState.refMode, "addon", "默认对照基准应为纯底仓（展示实盈加仓增厚带）");
      assert.match(mainState.distTxt, /单笔 R 分布[\s\S]*0 笔 · 守住底线[\s\S]*v1\.1 实盈加仓增厚/);
      assert.ok(mainState.allCount >= 30, `三合一实盘笔数应充足: ${mainState.allCount}`);
      assert.match(mainState.verdictTxt, /累计净 R/);
      assert.match(mainState.verdictTxt, /单笔期望/);
      assert.match(mainState.verdictTxt, /ex3/);
      assert.match(mainState.verdictTxt, /胜率 \/ 盈亏比/);
      assert.match(mainState.verdictTxt, /最大回撤/);
      assert.match(mainState.verdictTxt, /盈亏因子 PF/);
      assert.doesNotMatch(mainState.verdictTxt, /SQN/, "策略 B 顶栏应按约定移除 SQN");
      assert.ok(mainState.verdictOverflow <= 2 && mainState.gapLR >= 0, `策略 B 评估顶栏 KPI 不得溢出或撞上右侧切签: overflow=${mainState.verdictOverflow}, gap=${mainState.gapLR}`);
      assert.ok(mainState.pageH <= 630, `策略 B 评估主图不应撑高 628px 基线: ${mainState.pageH}px`);

      // 切换对照线（纯底仓加仓带 <-> 机器影子基准）
      await cdp.evalJs(`document.querySelector('#an-slot-eval [data-brk-ref]').click();`);
      await sleep(50);
      const refSwitched = await cdp.evalJs(`return document.querySelector('#an-slot-eval .ev-chart-shell')?.getAttribute('data-brk-ref-mode');`);
      assert.equal(refSwitched, "shadow", "点击对照切换按钮应切至机器影子基准");
      await cdp.evalJs(`document.querySelector('#an-slot-eval [data-brk-ref]').click();`);
      await sleep(50);

      // 子策略切换（平台 / 中继 / 反转 / 三合一）+ 悬停 tooltip 验证
      const subCounts = {};
      for (const key of ["platform", "relay", "reversal", "all"]) {
        await cdp.evalJs(`document.querySelector('#an-slot-eval [data-brk-sub="${key}"]').click();`);
        await sleep(50);
        subCounts[key] = await cdp.evalJs(`return Number(document.querySelector('#an-slot-eval .ev-chart-shell')?.getAttribute('data-brk-count') || 0);`);
      }
      assert.ok(subCounts.platform > 0 && subCounts.platform < subCounts.all, `平台笔数异常: ${subCounts.platform}`);
      assert.ok(subCounts.relay > 0 && subCounts.relay < subCounts.all, `中继笔数异常: ${subCounts.relay}`);
      assert.ok(subCounts.reversal > 0 && subCounts.reversal < subCounts.all, `反转笔数异常: ${subCounts.reversal}`);
      assert.equal(subCounts.platform + subCounts.relay + subCounts.reversal, subCounts.all, "三子策略笔数之和应严格等于三合一");

      const hoverTxt = await cdp.evalJs(`
        const svg = document.querySelector('#an-slot-eval .ev-chart-shell .ev-svg');
        const hit = document.querySelector('#an-slot-eval [data-role="brk-hit"]');
        const r = svg.getBoundingClientRect();
        hit.dispatchEvent(new MouseEvent('mousemove', { clientX: r.left + r.width * 0.6, clientY: r.top + r.height * 0.4, bubbles: true }));
        const tip = document.querySelector('#an-slot-eval [data-role="brk-tip"]');
        const shown = tip.classList.contains('is-show');
        const txt = tip.textContent || '';
        hit.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
        return { shown, txt };
      `);
      assert.equal(hoverTxt.shown, true, "悬停策略 B 阶梯图应弹出浮层详情");
      assert.match(hoverTxt.txt, /实盘累计 R[\s\S]*当前水下回撤/);

      // 切换至「失效归因诊断」，逐一核验严格因果 4 层（① 市场环境 → ② 规则本身 → ③ 执行摩擦 → ④ 主观判断[开仓把关 + 持仓干预]）
      await cdp.evalJs(`document.querySelector('#an-slot-eval [data-view="diag"]').click();`);
      await sleep(70);

      const diagExpect = [
        { id: "env",   re: /平台突破[\s\S]*强势中继[\s\S]*底部反转[\s\S]*三合一合计/ },
        { id: "rule",  re: /MAX_ADD=3[\s\S]*底仓（首次开仓）[\s\S]*第 3 次加仓（封顶）/ },
        { id: "exec",  re: /\+2% 踏空[\s\S]*资金降 R/ },
        { id: "judge", re: /单调有效[\s\S]*硬雷否决[\s\S]*形态杂乱[\s\S]*拥挤择优/ }
      ];
      for (const item of diagExpect) {
        await cdp.evalJs(`document.querySelector('#an-slot-eval [data-brk-diag="${item.id}"]').click();`);
        await sleep(55);
        const st = await cdp.evalJs(`
          return {
            txt: document.querySelector('#an-slot-eval .ev-evidence')?.textContent || '',
            pageH: Math.round(document.getElementById('page-analytics').getBoundingClientRect().height)
          };
        `);
        assert.match(st.txt, item.re, `策略 B 归因层 ${item.id} 缺少关键内容`);
        assert.ok(st.pageH <= 630, `策略 B 归因层 ${item.id} 不应撑高 628px 基线: ${st.pageH}px`);
      }

      // ④ 主观判断切签至「持仓干预」：核验对照原策略持仓规则的「提前减仓」与「主观弃加仓」双维度审计
      await cdp.evalJs(`document.querySelector('#an-slot-eval [data-brk-judge-sub="hold"]').click();`);
      await sleep(55);
      const holdJudge = await cdp.evalJs(`
        return {
          txt: document.querySelector('#an-slot-eval .ev-evidence')?.textContent || '',
          pageH: Math.round(document.getElementById('page-analytics').getBoundingClientRect().height)
        };
      `);
      assert.match(holdJudge.txt, /异常 K 线提前减仓[\s\S]*大阳 \/ 大阴次日主观弃加仓[\s\S]*原策略规则[\s\S]*提前减仓[\s\S]*主观弃加仓/);
      assert.ok(holdJudge.pageH <= 630, `策略 B 持仓干预切签不应撑高 628px 基线: ${holdJudge.pageH}px`);
    });

    await step("系统设置 → 策略参数 → 策略 B（核心参数 + 异常提醒开关 + 3 类主观情形配置）实时同步前台与备注闭环", async () => {
      await cdp.evalJs(`document.querySelector('[data-nav-key="form"]').click();`);
      await sleep(90);
      await cdp.evalJs(`document.querySelector('#fm-slot-settings [data-sec="strategies"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#fm-slot-settings [data-stab="breakout"]').click();`);
      await sleep(80);

      const pState = await cdp.evalJs(`
        const host = document.getElementById('fm-slot-settings');
        return {
          hasGrid: Boolean(host.querySelector('[data-role="brk-params-grid"]')),
          txt: host.textContent || '',
          pageH: Math.round(document.getElementById('page-form').getBoundingClientRect().height)
        };
      `);
      assert.equal(pState.hasGrid, true, "策略 B 核心参数应渲染 3 阶段语义卡而非占位页");
      assert.match(pState.txt, /风险与定仓[\s\S]*挂单与宏观门控[\s\S]*看图哨兵提醒/);
      assert.ok(pState.pageH <= 630, `策略 B 参数设置页高度超限: ${pState.pageH}px`);

      // 修改基准 1R 为 1500 并开启「通道 × 反转」宏观放行，通过统一底部脏栏保存
      await cdp.evalJs(`
        const inp = document.querySelector('#fm-slot-settings [data-b="baseRisk1R"]');
        inp.value = '1500';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('#fm-slot-settings [data-bmf="channel:reversal"]').click();
      `);
      await sleep(50);
      await cdp.evalJs(`
        const r = document.querySelector('#fm-slot-settings [data-role="dirty-reason"]');
        r.value = 'E2E 校准策略 B 基准 1R 与通道放行';
        r.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('#fm-slot-settings [data-role="dirty-save"]').click();
      `);
      await sleep(80);

      // 切换至「主观情形与标签」验证开仓把关支持「主观放弃 / 客观限制 / 采纳加分」，再在「暂不加仓」新增「高位缩量背离」
      await cdp.evalJs(`document.querySelector('#fm-slot-settings [data-bview="tags"]').click();`);
      await sleep(70);
      const openTagsTxt = await cdp.evalJs(`return document.querySelector('#fm-slot-settings [data-role="brk-tags-panel"]')?.textContent || '';`);
      assert.match(openTagsTxt, /主观放弃[\s\S]*客观限制[\s\S]*采纳加分/);
      await cdp.evalJs(`document.querySelector('#fm-slot-settings [data-btagtab="skip_add"]').click();`);
      await sleep(60);
      await cdp.evalJs(`
        const l = document.querySelector('#fm-slot-settings [data-role="brk-new-label"]');
        const d = document.querySelector('#fm-slot-settings [data-role="brk-new-desc"]');
        l.value = '高位缩量背离';
        l.dispatchEvent(new Event('input', { bubbles: true }));
        d.value = '股价新高但量能萎缩一半，次日暂不加仓';
        d.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('#fm-slot-settings [data-role="brk-add-tag"]').click();
      `);
      await sleep(80);
      const tagAdded = await cdp.evalJs(`return document.querySelector('#fm-slot-settings [data-role="brk-tags-table"]')?.textContent || '';`);
      assert.match(tagAdded, /高位缩量背离/);

      // 回到「策略 B · 趋势突破」验证：① 开仓审图基准 1R 已同步为 ¥1,500 且主观备注输入框可用；② 持仓管理暂不加仓下拉出现「高位缩量背离」且支持填备注
      await cdp.evalJs(`document.querySelector('[data-nav-key="brk-desk"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-brk-tab="open"]').click();`);
      await sleep(70);
      const openSync = await cdp.evalJs(`
        const host = document.getElementById('brk-slot-desk');
        const noteEl = host.querySelector('[data-role="sig-note"]');
        if (noteEl) { noteEl.value = '突破放量饱满但板块分化'; noteEl.dispatchEvent(new Event('input', { bubbles: true })); }
        return {
          txt: host.textContent || '',
          sigCnt: host.querySelectorAll('[data-sig-code]').length,
          hasSigNote: Boolean(noteEl),
          sigNoteVal: noteEl ? noteEl.value : ''
        };
      `);
      assert.match(openSync.txt, /1,500/, "系统设置修改基准 1R 后应实时同步至策略 B 开仓审图");
      assert.equal(openSync.sigCnt, 5, "系统设置开启「通道 × 反转」后，通道阶段实时信号应从 3 只变为 5 只");
      assert.equal(openSync.hasSigNote, true, "开仓审图应提供选填主观备注输入框");
      assert.equal(openSync.sigNoteVal, "突破放量饱满但板块分化");

      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-brk-tab="holdings"]').click();`);
      await sleep(70);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-skip-ask="TK-102"]').click();`);
      await sleep(50);
      const skipSync = await cdp.evalJs(`
        const sel = document.querySelector('#brk-slot-desk [data-skip-reason="TK-102"]');
        const noteInp = document.querySelector('#brk-slot-desk [data-skip-note="TK-102"]');
        const opts = sel ? Array.from(sel.options).map(o => o.textContent) : [];
        const targetOpt = sel ? Array.from(sel.options).find(o => o.textContent.includes('高位缩量背离')) : null;
        if (targetOpt) { sel.value = targetOpt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        if (noteInp) { noteInp.value = '尾盘缩量观察一天'; noteInp.dispatchEvent(new Event('input', { bubbles: true })); }
        document.querySelector('#brk-slot-desk [data-tk-skip-confirm="TK-102"]').click();
        return { opts, hasNoteInp: Boolean(noteInp) };
      `);
      await sleep(60);
      assert.ok(skipSync.opts.some((t) => t.includes("高位缩量背离")), "系统设置新增的暂不加仓情形应实时同步到持仓管理下拉框");
      assert.equal(skipSync.hasNoteInp, true, "暂不加仓行内应提供选填备注输入框");
      const afterSkipRow = await cdp.evalJs(`return document.querySelector('#brk-slot-desk [data-tk-row="TK-102"]')?.textContent || '';`);
      assert.match(afterSkipRow, /高位缩量背离[\s\S]*尾盘缩量观察一天/);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-undo="TK-102"]').click();`);
      await sleep(50);
    });

    await step("全流程零运行时异常、零控制台报错", async () => {
      assert.deepEqual(runtimeErrors, []);
    });

    console.log(`\n✓ 策略 B E2E 回归全部通过（${passed} / ${passed} 项，0 报错）`);
  } finally {
    cleanup();
    server.close();
  }
}

main().catch((err) => {
  console.error("\n✖ 策略 B E2E 回归失败:", err);
  process.exit(1);
});

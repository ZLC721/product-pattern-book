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

    await step("切至「持仓管理」验证开仓/加仓/止损平仓回填与撤销，双表列宽 0px 漂移", async () => {
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-brk-tab="holdings"]').click();`);
      await sleep(100);
      const before = await cdp.evalJs(`
        const host = document.getElementById('brk-slot-desk');
        return {
          tkThLefts: Array.from(host.querySelectorAll('[data-role="tickets-table"] thead th')).map(el => Math.round(el.getBoundingClientRect().left)),
          hdThLefts: Array.from(host.querySelectorAll('[data-role="holdings-table"] thead th')).map(el => Math.round(el.getBoundingClientRect().left)),
          tkCount: host.querySelectorAll('[data-tk-row]').length,
          hdCount: host.querySelectorAll('[data-hold-id]').length
        };
      `);
      assert.equal(before.tkCount, 4, "原有 2 笔机械执行票 + 新采纳 2 笔待开仓票 = 4 笔");
      assert.equal(before.hdCount, 3);

      // 确认止损平仓 TK-101 + 确认新采纳开仓票 → 检查在途持仓变化与列宽 0px 漂移
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-exec="TK-101"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-exec="TK-101"]')?.click();`);
      const openBtnId = await cdp.evalJs(`
        const row = Array.from(document.querySelectorAll('#brk-slot-desk [data-tk-row]')).find(tr => tr.textContent.includes('精密传动 A'));
        return row ? row.getAttribute('data-tk-row') : '';
      `);
      assert.ok(openBtnId);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-exec="' + ${JSON.stringify(openBtnId)} + '"]').click();`);
      await sleep(80);

      const after = await cdp.evalJs(`
        const host = document.getElementById('brk-slot-desk');
        return {
          tkThLefts: Array.from(host.querySelectorAll('[data-role="tickets-table"] thead th')).map(el => Math.round(el.getBoundingClientRect().left)),
          hdThLefts: Array.from(host.querySelectorAll('[data-role="holdings-table"] thead th')).map(el => Math.round(el.getBoundingClientRect().left)),
          hdText: host.querySelector('[data-role="holdings-table"]').textContent
        };
      `);
      assert.match(after.hdText, /精密传动 A/, "确认开仓后应实时进入在途持仓表");
      assert.equal(after.hdText.includes("电力电子 E"), false, "确认止损平仓后应从在途持仓移除");
      after.tkThLefts.forEach((x, i) => {
        assert.ok(Math.abs(x - before.tkThLefts[i]) <= 1, `票据表第 ${i + 1} 列发生位移: ${before.tkThLefts[i]} -> ${x}`);
      });
      after.hdThLefts.forEach((x, i) => {
        assert.ok(Math.abs(x - before.hdThLefts[i]) <= 1, `持仓表第 ${i + 1} 列发生位移: ${before.hdThLefts[i]} -> ${x}`);
      });

      // 撤销平仓还原电力电子 E，并切回开仓审图验证「已开仓」实际成交价反向同步
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-undo="TK-101"]').click();`);
      await sleep(80);
      const restored = await cdp.evalJs(`return document.querySelector('#brk-slot-desk [data-role="holdings-table"]').textContent.includes('电力电子 E');`);
      assert.equal(restored, true);

      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-brk-tab="open"]').click();`);
      await sleep(60);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-sig-code="603101.SH"]').click();`);
      await sleep(60);
      const syncedTxt = await cdp.evalJs(`return document.querySelector('#brk-slot-desk .brk-panel')?.textContent || '';`);
      assert.match(syncedTxt, /已入在途持仓/, "持仓管理确认开仓后，开仓审图应锁定撤销并提示已入在途持仓");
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

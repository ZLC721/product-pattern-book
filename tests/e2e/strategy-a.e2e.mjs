/**
 * 防线 3 · 策略 A 核心跨页链路自动化 E2E 回归脚本（零三方依赖 · Node 24 + 本地 Chrome/Edge CDP）
 * 覆盖：
 *  1. 初始工作台待办条数 === 侧边栏角标计数（BUG-2 回归防线）
 *  2. 活期缺口 → 资金台账（停泊债调配）→ 返回工作台（backRoute 回归防线）
 *  3. 定期待办 → 去记分红 → 资金台账（股息分红）→ 返回工作台（分红返航防线）
 *  4. 定期待办 → 外部结余注入 → 60/25/15 切分入账 → 返回工作台
 *  5. 底部日终更新 → 推进收盘日 + 注入除息提醒（角标 3→4）+ 2026-10-家电反弹至 1.396 仍挂起锁定
 *  6. 工作台「去清仓并记录 ↗」→ 月度决策保留「已反弹 · 仍须平仓」与 1.396 → 确认卖出 → 角标 4→3 & 持仓移除
 *  7. 月度决策「补建仓」切换 2026-11 与恢复当期
 *  8. 月度决策偏离标签 + 两阶段流转（暂存待确认 → 覆盖重算 → 确认已成交并锁定）+ 提交后快照零漂移（BUG-1 防线）
 *  9. 月度决策「撤销并重开」→ 核对资金台账成交流水回滚
 * 10. 系统设置改参数同步趋势划分 + 策略评估 4 页签切换 + 628px 定高布局校验 + 全程 0 控制台/运行时报错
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
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg"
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
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser"
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("未找到本地 Chrome / Edge 可执行文件，可通过环境变量 CHROME_PATH 指定。");
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let reqPath = decodeURIComponent((req.url || "/").split("?")[0]);
      if (reqPath === "/") reqPath = "/app.html";
      const filePath = path.join(rootDir, reqPath);
      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end("Not Found");
          return;
        }
        res.writeHead(200, { "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream" });
        res.end(data);
      });
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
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

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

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

  close() {
    try { this.ws.close(); } catch (_) {}
  }
}

async function launchChromeCDP(url) {
  const exe = findBrowserExecutable();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ppb-e2e-"));
  const debugPort = 19222 + Math.floor(Math.random() * 500);
  const proc = spawn(exe, [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--window-size=1440,900",
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    url
  ], { stdio: "ignore" });

  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 150));
    try {
      const resp = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const list = await resp.json();
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch (_) {}
  }
  if (!wsUrl) {
    proc.kill();
    throw new Error("无法连接本地无头浏览器 CDP 端口 " + debugPort);
  }

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });

  const cdp = new CDPClient(ws);
  const cleanup = () => {
    cdp.close();
    try { proc.kill(); } catch (_) {}
    setTimeout(() => {
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_) {}
    }, 300);
  };
  return { cdp, cleanup };
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const { server, port } = await startStaticServer();
  const url = `http://127.0.0.1:${port}/app.html`;
  const { cdp, cleanup } = await launchChromeCDP(url);

  const runtimeErrors = [];
  cdp.on("Runtime.exceptionThrown", (p) => {
    runtimeErrors.push("RuntimeException: " + (p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || "unknown"));
  });
  cdp.on("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error") {
      runtimeErrors.push("ConsoleError: " + (p.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
    }
  });

  let passed = 0;
  async function step(name, fn) {
    try {
      await fn();
      passed += 1;
      console.log(`  ✓ [${passed}] ${name}`);
    } catch (err) {
      console.error(`  ✖ [FAIL] ${name}\n    ${err.message}`);
      throw err;
    }
  }

  try {
    await cdp.send("Runtime.enable");
    await cdp.send("Page.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    // 等待 app.html 装配完成并进入全屏态
    for (let i = 0; i < 40; i++) {
      const ready = await cdp.evalJs(`return Boolean(document.querySelector('[data-nav-key="workbench"]') && document.querySelector('#wb-node-trigger [data-role="count-pill"]'));`);
      if (ready) break;
      await sleep(100);
    }
    await cdp.evalJs(`document.querySelector('button[data-shell="live"]').click();`);
    await sleep(150);

    await step("初始工作台待办条数与侧边栏角标一致（策略 A+B+C 共 8 === 8）", async () => {
      const res = await cdp.evalJs(`
        const pill = document.querySelector('#wb-node-trigger [data-role="count-pill"]').textContent.trim();
        const badge = document.querySelector('[data-nav-key="workbench"] .sn-badge').textContent.trim();
        return { pill, badge };
      `);
      assert.equal(res.pill, "待处理 8 条");
      assert.equal(res.badge, "8");

      // 同步校验工作台北极星（成立以来资金年化 XIRR）与「三大策略」核心态势浮框口径
      const coCheck = await cdp.evalJs(`
        const ov = document.getElementById('wb-slot-overview');
        const txt = ov.textContent;
        ov.querySelector('[data-role="open-tracks"]').click();
        const modal = document.querySelector('#app-main-host .co-modal-backdrop:not([hidden]) .co-modal');
        const mTxt = modal ? modal.textContent : '';
        if (modal) modal.querySelector('[data-role="modal-close"]').click();
        return { txt, mTxt };
      `);
      assert.match(coCheck.txt, /总账户资金年化 \(XIRR\)/);
      assert.match(coCheck.txt, /今年\(TWR\)/);
      assert.match(coCheck.txt, /净值年化/);
      assert.match(coCheck.txt, /三大策略/);
      assert.match(coCheck.mTxt, /三大策略核心态势/);
      assert.match(coCheck.mTxt, /净值年化\(TWR\)/);
      assert.match(coCheck.mTxt, /累计净 R/);
      assert.match(coCheck.mTxt, /预期年息 \/ 净投入 YoC/);
    });

    await step("工作台弹窗（勋章荣誉墙 / 未来计划）居中于工作台画布而非整页视口", async () => {
      // 1. 打开个人荣誉墙（勋章墙）
      await cdp.evalJs(`document.querySelector('#wb-slot-ps [data-role="medal-link"]').click();`);
      await sleep(100);
      const wallBox = await cdp.evalJs(`
        const host = document.getElementById('app-main-host').getBoundingClientRect();
        const modal = document.querySelector('#app-main-host .ps-modal-backdrop:not([hidden]) .ps-modal').getBoundingClientRect();
        return {
          dx: Math.abs((modal.left + modal.width / 2) - (host.left + host.width / 2)),
          dy: Math.abs((modal.top + modal.height / 2) - (host.top + host.height / 2)),
          inside: modal.left >= host.left - 1 && modal.right <= host.right + 1 && modal.top >= host.top - 1 && modal.bottom <= host.bottom + 1
        };
      `);
      assert.ok(wallBox.dx <= 2 && wallBox.dy <= 2 && wallBox.inside, `勋章墙未居中于工作台: ${JSON.stringify(wallBox)}`);
      // [P1 回归防线] 全屏态弹窗打开时按 Esc 应优先关弹窗而不退全屏
      await cdp.evalJs(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));`);
      await sleep(90);
      const escCheck = await cdp.evalJs(`
        return {
          modalHidden: document.querySelector('#app-main-host .ps-modal-backdrop')?.hidden === true,
          shellLive: document.querySelector('button[data-shell="live"]')?.getAttribute('aria-pressed') === 'true'
        };
      `);
      assert.equal(escCheck.modalHidden, true, "按 Esc 应关闭顶层勋章墙弹窗");
      assert.equal(escCheck.shellLive, true, "全屏态有弹窗时按 Esc 严禁同时退出全屏");

      // 2. 打开未来计划弹窗
      await cdp.evalJs(`document.querySelector('#wb-node-routine [data-role="open-plan-sub"]').click();`);
      await sleep(100);
      const planBox = await cdp.evalJs(`
        const host = document.getElementById('app-main-host').getBoundingClientRect();
        const modal = document.querySelector('#app-main-host .rt-modal-backdrop:not([hidden]) .rt-modal').getBoundingClientRect();
        return {
          dx: Math.abs((modal.left + modal.width / 2) - (host.left + host.width / 2)),
          dy: Math.abs((modal.top + modal.height / 2) - (host.top + host.height / 2)),
          inside: modal.left >= host.left - 1 && modal.right <= host.right + 1 && modal.top >= host.top - 1 && modal.bottom <= host.bottom + 1
        };
      `);
      assert.ok(planBox.dx <= 2 && planBox.dy <= 2 && planBox.inside, `未来计划弹窗未居中于工作台: ${JSON.stringify(planBox)}`);
      await cdp.evalJs(`document.querySelector('#app-main-host .rt-modal-backdrop:not([hidden]) [data-role="plan-close"]').click();`);
      await sleep(80);
    });

    await step("活期缺口待办 → 资金台账（停泊债调配）→ ← 返回工作台（backRoute 回归防线）", async () => {
      await cdp.evalJs(`
        const items = Array.from(document.querySelectorAll('#wb-node-trigger .tt-qrow'));
        const gap = items.find((el) => el.textContent.includes('活期备资'));
        if (!gap) throw new Error('未找到活期备资队列项');
        gap.click();
      `);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#wb-node-trigger [data-role="btn-primary"]').click();`);
      await sleep(120);
      const onLedger = await cdp.evalJs(`
        return {
          ledgerVisible: !document.getElementById('page-ledger').hidden,
          hasBack: Boolean(document.querySelector('#pf-slot-ledger [data-role="back-btn"]'))
        };
      `);
      assert.equal(onLedger.ledgerVisible, true);
      assert.equal(onLedger.hasBack, true);

      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-role="back-btn"]').click();`);
      await sleep(120);
      const backOk = await cdp.evalJs(`return !document.getElementById('page-workbench').hidden;`);
      assert.equal(backOk, true);
    });

    await step("定期待办 → 去记分红 → 资金台账（股息分红）→ ← 返回工作台", async () => {
      await cdp.evalJs(`document.getElementById('wb-seam-swap').click();`);
      await sleep(120);
      await cdp.evalJs(`
        const jumpBtn = Array.from(document.querySelectorAll('#wb-node-routine .rt-go-btn')).find((b) => b.textContent.includes('去记分红'));
        if (!jumpBtn) throw new Error('未找到「去记分红」按钮');
        jumpBtn.click();
      `);
      await sleep(120);
      const onDiv = await cdp.evalJs(`
        return {
          ledgerVisible: !document.getElementById('page-ledger').hidden,
          divTabSelected: document.querySelector('#pf-slot-ledger [data-ltab="dividends"]')?.getAttribute('aria-selected') === 'true'
        };
      `);
      assert.equal(onDiv.ledgerVisible, true);
      assert.equal(onDiv.divTabSelected, true);

      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-role="back-btn"]').click();`);
      await sleep(120);
      const backOk = await cdp.evalJs(`return !document.getElementById('page-workbench').hidden;`);
      assert.equal(backOk, true);

      // 切回触发待办主位
      await cdp.evalJs(`document.getElementById('wb-seam-swap').click();`);
      await sleep(120);
    });

    await step("一键日终更新 → 推进至 12-02 + 注入除息待办（9 === 9）+ 2026-10-家电反弹仍锁定 + 联动策略 C", async () => {
      await cdp.evalJs(`document.querySelector('[data-role="open-sync"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.getElementById('sync-run-btn').click();`);
      await sleep(550);
      const modalState = await cdp.evalJs(`
        return {
          headerMeta: document.getElementById('header-page-meta').textContent.trim(),
          alertsText: document.getElementById('sync-alerts').textContent.trim()
        };
      `);
      assert.match(modalState.headerMeta, /2026-12-02/);
      assert.match(modalState.alertsText, /跨日挂起止损锁定/);
      assert.match(modalState.alertsText, /疑似除息待核对/);
      assert.match(modalState.alertsText, /策略 C · 永续红利已同步/);

      await cdp.evalJs(`document.getElementById('sync-close').click();`);
      await sleep(100);
      const wb = await cdp.evalJs(`
        return {
          pill: document.querySelector('#wb-node-trigger [data-role="count-pill"]').textContent.trim(),
          badge: document.querySelector('[data-nav-key="workbench"] .sn-badge').textContent.trim(),
          focusCur: document.querySelector('#wb-node-trigger [data-role="cur"]').textContent.trim()
        };
      `);
      assert.equal(wb.pill, "待处理 9 条");
      assert.equal(wb.badge, "9");
      assert.match(wb.focusCur, /1\.396.*已反弹/);
    });

    await step("工作台跳月度决策保留反弹挂起止损态 → 确认清仓 → 角标 9→8 & 持仓移除", async () => {
      await cdp.evalJs(`document.querySelector('#wb-node-trigger [data-role="btn-primary"]').click();`);
      await sleep(150);
      const stopStrip = await cdp.evalJs(`
        const row = document.querySelector('#dc-slot-stop [data-exit-row="2026-10-家电"]');
        return {
          text: row ? row.textContent.trim() : '',
          fillVal: row ? row.querySelector('[data-stop-lot="2026-10-家电"]').value : ''
        };
      `);
      assert.match(stopStrip.text, /次日平仓 · 信号 11-27 起/);
      assert.match(stopStrip.text, /已反弹 · 仍须平仓/);
      assert.equal(stopStrip.fillVal, "1.396");

      await cdp.evalJs(`document.querySelector('#dc-slot-stop [data-confirm-lot="2026-10-家电"]').click();`);
      await sleep(120);
      const badgeAfterSell = await cdp.evalJs(`return document.querySelector('[data-nav-key="workbench"] .sn-badge').textContent.trim();`);
      assert.equal(badgeAfterSell, "8");

      // 核对当前持仓已移除 2026-10-家电
      await cdp.evalJs(`document.querySelector('[data-nav-key="holdings"]').click();`);
      await sleep(120);
      await cdp.evalJs(`document.querySelector('#pf-slot-holdings [data-scope="rotation"]').click();`);
      await sleep(100);
      const stillHeld = await cdp.evalJs(`return document.querySelector('#pf-slot-holdings').textContent.includes('2026-10-家电');`);
      assert.equal(stillHeld, false);

      // 返回月度决策
      await cdp.evalJs(`document.querySelector('[data-nav-key="rot-decision"]').click();`);
      await sleep(120);
    });

    await step("月度决策「补建仓」切换 2026-11 与恢复当期 2026-12", async () => {
      await cdp.evalJs(`document.querySelector('#dc-slot-budget [data-role="open-backfill"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#dc-slot-budget [data-role="bf-apply"]').click();`);
      await sleep(100);
      const bf = await cdp.evalJs(`return document.getElementById('dc-slot-budget').textContent;`);
      assert.match(bf, /补建仓 · 2026-11/);
      assert.match(bf, /2026-11-02/);

      await cdp.evalJs(`document.querySelector('#dc-slot-budget [data-role="bf-reset-inline"]').click();`);
      await sleep(100);
      const rest = await cdp.evalJs(`return document.getElementById('dc-slot-budget').textContent;`);
      assert.match(rest, /2026-12-01/);
    });

    await step("月度决策偏离标签（列宽 0px 漂移、改价无百分比）+ 两阶段流转 + 提交锁单后预算/配额 100% 冻结（BUG-1 回归防线）", async () => {
      const thLeftsBefore = await cdp.evalJs(`
        return Array.from(document.querySelectorAll('#dc-slot-sheet .dc-as-table thead th')).map(el => Math.round(el.getBoundingClientRect().left));
      `);
      // 取消勾选央企红利 + 修改银行配置金额为 4000 + 修改银行入场价
      await cdp.evalJs(`
        const chk = document.querySelector('#dc-slot-sheet [data-chk-id="561580"]');
        chk.click();
      `);
      await sleep(80);
      await cdp.evalJs(`
        const inp = document.querySelector('#dc-slot-sheet [data-amt-id="516310"]');
        inp.value = '4000';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        const pInp = document.querySelector('#dc-slot-sheet [data-price-id="516310"]');
        pInp.value = '1.550';
        pInp.dispatchEvent(new Event('input', { bubbles: true }));
      `);
      await sleep(80);
      const devCheck = await cdp.evalJs(`
        return {
          skipTag: document.querySelector('#dc-slot-sheet [data-dev-id="561580"]')?.value,
          editTag: document.querySelector('#dc-slot-sheet [data-dev-id="516310"]')?.value,
          hasDiffPct: Boolean(document.querySelector('#dc-slot-sheet [data-cell="diff"]')),
          thLeftsAfter: Array.from(document.querySelectorAll('#dc-slot-sheet .dc-as-table thead th')).map(el => Math.round(el.getBoundingClientRect().left))
        };
      `);
      assert.equal(devCheck.skipTag, "cash_limit");
      assert.equal(devCheck.editTag, "subjective");
      assert.equal(devCheck.hasDiffPct, false, "修改入场价后不应显示百分比标签");
      devCheck.thLeftsAfter.forEach((x, idx) => {
        assert.ok(Math.abs(x - thLeftsBefore[idx]) <= 1, `修改金额触发偏离标签后第 ${idx + 1} 列发生位移: ${thLeftsBefore[idx]} -> ${x}`);
      });

      // 阶段 ① 暂存待确认
      await cdp.evalJs(`document.querySelector('#dc-slot-sheet [data-role="stage-plan"]').click();`);
      await sleep(100);
      const stagedText = await cdp.evalJs(`return document.getElementById('dc-slot-sheet').textContent;`);
      assert.match(stagedText, /待确认预填/);
      assert.match(stagedText, /覆盖重算/);

      // 采集提交前快照
      const beforeSnap = await cdp.evalJs(`
        const getVal = (k) => document.querySelector('#dc-slot-budget [data-val="' + k + '"]').textContent.trim();
        const rows = Array.from(document.querySelectorAll('#dc-slot-sheet tr[data-etf-row]')).map((tr) => ({
          id: tr.getAttribute('data-etf-row'),
          amt: tr.querySelector('[data-amt-id]').value,
          outlay: tr.querySelector('[data-cell="outlay"]').textContent.trim()
        }));
        return {
          budget: getVal('budget'),
          actual: getVal('actual'),
          totAlloc: document.querySelector('#dc-slot-sheet [data-tot="alloc"]').textContent.trim(),
          totOutlay: document.querySelector('#dc-slot-sheet [data-tot="outlay"]').textContent.trim(),
          rows
        };
      `);

      // 阶段 ② 确认已成交并锁定
      await cdp.evalJs(`document.querySelector('#dc-slot-sheet [data-role="commit"]').click();`);
      await sleep(150);

      const afterSnap = await cdp.evalJs(`
        const getVal = (k) => document.querySelector('#dc-slot-budget [data-val="' + k + '"]').textContent.trim();
        const rows = Array.from(document.querySelectorAll('#dc-slot-sheet tr[data-etf-row]')).map((tr) => ({
          id: tr.getAttribute('data-etf-row'),
          amt: tr.querySelector('[data-amt-id]').value,
          outlay: tr.querySelector('[data-cell="outlay"]').textContent.trim()
        }));
        return {
          budget: getVal('budget'),
          actual: getVal('actual'),
          totAlloc: document.querySelector('#dc-slot-sheet [data-tot="alloc"]').textContent.trim(),
          totOutlay: document.querySelector('#dc-slot-sheet [data-tot="outlay"]').textContent.trim(),
          rows,
          locked: document.getElementById('dc-slot-sheet').textContent.includes('本月已成交锁定')
        };
      `);

      assert.equal(afterSnap.locked, true);
      assert.equal(afterSnap.budget, beforeSnap.budget);
      assert.equal(afterSnap.actual, beforeSnap.actual);
      assert.equal(afterSnap.totAlloc, beforeSnap.totAlloc);
      assert.equal(afterSnap.totOutlay, beforeSnap.totOutlay);
      assert.deepEqual(afterSnap.rows, beforeSnap.rows);
    });

    await step("月度决策「撤销并重开」干净回滚台账买入流水", async () => {
      await cdp.evalJs(`document.querySelector('#dc-slot-sheet [data-role="uncommit"]').click();`);
      await sleep(120);
      const unlocked = await cdp.evalJs(`return document.getElementById('dc-slot-sheet').textContent.includes('待确认预填');`);
      assert.equal(unlocked, true);

      // 确认定高 628px 布局无越界
      const rect = await cdp.evalJs(`
        const r = document.getElementById('page-decision').getBoundingClientRect();
        return { h: Math.round(r.height), w: Math.round(r.width) };
      `);
      assert.ok(rect.h <= 630, `月度决策高度超限: ${rect.h}px`);

      await cdp.evalJs(`document.querySelector('[data-nav-key="ledger"]').click();`);
      await sleep(120);
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-ltab="trades"]').click();`);
      await sleep(100);
      const tradeTabText = await cdp.evalJs(`return document.querySelector('#pf-slot-ledger [data-ltab="trades"]').textContent.trim();`);
      assert.equal(tradeTabText, "成交台账 (9)");
    });

    await step("系统设置 / 趋势划分 / 策略评估四页签切换 + 策略 A 市场环境全池 12 标的与电风扇指标校验", async () => {
      await cdp.evalJs(`document.querySelector('[data-nav-key="form"]').click();`);
      await sleep(120);
      await cdp.evalJs(`document.querySelector('[data-nav-key="rot-trend"]').click();`);
      await sleep(120);
      await cdp.evalJs(`document.querySelector('[data-nav-key="analytics"]').click();`);
      await sleep(120);
      const tabs = await cdp.evalJs(`
        const btns = Array.from(document.querySelectorAll('#an-slot-eval .ev-tab[data-scope]'));
        btns.forEach((b) => b.click());
        return btns.length;
      `);
      assert.ok(tabs >= 2);

      // 验证「全盘总览」净值年化(TWR) 与 资金年化(XIRR) 双轨指标且结论条 0 溢出/0 换行
      await cdp.evalJs(`document.querySelector('#an-slot-eval .ev-tab[data-scope="all"]').click();`);
      await sleep(80);
      const ovBar = await cdp.evalJs(`
        const bar = document.querySelector('#an-slot-eval .ev-verdict-bar');
        return {
          txt: bar.textContent,
          h: Math.round(bar.getBoundingClientRect().height),
          overflow: bar.scrollWidth - bar.clientWidth
        };
      `);
      assert.match(ovBar.txt, /净值年化\(TWR\)/);
      assert.match(ovBar.txt, /资金年化\(XIRR\) [+\-−]\d+\.\d%/);
      assert.ok(ovBar.h <= 48 && ovBar.overflow <= 2, `全盘总览结论栏溢出或换行: ${JSON.stringify(ovBar)}`);

      // 切回策略 A：校验净值年化(TWR) + 卡玛 + 资金年化(XIRR) 并列零溢出，再切至「失效归因诊断 → ① 市场环境」
      await cdp.evalJs(`document.querySelector('#an-slot-eval .ev-tab[data-scope="rotation"]').click();`);
      await sleep(80);
      const rotBar = await cdp.evalJs(`
        const bar = document.querySelector('#an-slot-eval .ev-verdict-bar');
        return {
          txt: bar.textContent,
          h: Math.round(bar.getBoundingClientRect().height),
          overflow: bar.scrollWidth - bar.clientWidth
        };
      `);
      assert.match(rotBar.txt, /净值年化\(TWR\)/);
      assert.match(rotBar.txt, /资金年化\(XIRR\) [+\-−]\d+\.\d%/);
      assert.ok(rotBar.h <= 48 && rotBar.overflow <= 2, `策略 A 结论栏溢出或换行: ${JSON.stringify(rotBar)}`);

      await cdp.evalJs(`document.querySelector('#an-slot-eval [data-view="diag"]').click();`);
      await sleep(80);
      const reg0 = await cdp.evalJs(`
        const host = document.getElementById('an-slot-eval');
        return {
          txt: host.textContent,
          rows: host.querySelectorAll('.ev-table tbody tr').length,
          thLefts: Array.from(host.querySelectorAll('.ev-table thead th')).map(el => Math.round(el.getBoundingClientRect().left))
        };
      `);
      assert.match(reg0.txt, /趋势延续性（防电风扇）/);
      assert.match(reg0.txt, /最大涨幅/);
      assert.match(reg0.txt, /最大跌幅/);
      assert.equal(reg0.rows, 12, "市场环境表应列出全池 12 只核心赛道标的");

      await cdp.evalJs(`document.querySelector('#an-slot-eval [data-regime-filter="whipsaw"]').click();`);
      await sleep(60);
      const regW = await cdp.evalJs(`
        const host = document.getElementById('an-slot-eval');
        return {
          rows: host.querySelectorAll('.ev-table tbody tr').length,
          thLefts: Array.from(host.querySelectorAll('.ev-table thead th')).map(el => Math.round(el.getBoundingClientRect().left))
        };
      `);
      assert.ok(regW.rows >= 2 && regW.rows < 12);
      regW.thLefts.forEach((x, idx) => {
        assert.ok(Math.abs(x - reg0.thLefts[idx]) <= 1, `市场环境快筛后第 ${idx + 1} 列漂移: ${reg0.thLefts[idx]} -> ${x}`);
      });
    });

    await step("全流程零运行时异常、零控制台报错", async () => {
      assert.deepEqual(runtimeErrors, []);
    });

    console.log(`\n✓ E2E 回归全部通过（${passed} / ${passed} 项，0 报错）`);
  } finally {
    cleanup();
    server.close();
  }
}

main().catch((err) => {
  console.error("\n✖ E2E 回归失败:", err);
  process.exit(1);
});

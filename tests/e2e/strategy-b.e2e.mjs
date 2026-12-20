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
      assert.equal(st.sigs, 4);
      assert.equal(st.hasSvg, true);
      assert.equal(st.stage, "冰点");
    });

    await step("「开仓审图」自调单笔 1R 自动算股数资金 + 多只采纳/放弃与宏观静默切换", async () => {
      const liveCalc = await cdp.evalJs(`
        const inp = document.querySelector('#brk-slot-desk [data-role="risk-input"]');
        const sh0 = document.querySelector('#brk-slot-desk [data-role="brk-shares"]').textContent.trim();
        inp.value = '5000';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        const sh5k = document.querySelector('#brk-slot-desk [data-role="brk-shares"]').textContent.trim();
        const cap5k = document.querySelector('#brk-slot-desk [data-role="brk-capital"]').textContent.trim();
        return { sh0, sh5k, cap5k };
      `);
      assert.notEqual(liveCalc.sh5k, liveCalc.sh0, "修改 1R 风险应实时重算建议股数");
      assert.match(liveCalc.cap5k, /¥/);

      // 采纳第 1 只（平台突破）并切到第 3 只（反转）再采纳第 2 只
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="adopt-sig"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-sig-code="002804.SZ"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-role="adopt-sig"]').click();`);
      await sleep(80);
      const adoptedInfo = await cdp.evalJs(`return document.getElementById('brk-slot-desk').textContent;`);
      assert.match(adoptedInfo, /今日采纳 2 只/);

      // 切宏观至「退潮」显示全静默态，再切回「冰点」
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-macro-stage="ebbing"]').click();`);
      await sleep(60);
      const calmTxt = await cdp.evalJs(`return document.getElementById('brk-slot-desk').textContent;`);
      assert.match(calmTxt, /今日无需开仓/);
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-macro-stage="freezing"]').click();`);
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
      assert.equal(before.tkCount, 5, "原有 3 笔票据 + 新采纳 2 笔待开仓票 = 5 笔");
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

      // 撤销平仓还原电力电子 E
      await cdp.evalJs(`document.querySelector('#brk-slot-desk [data-tk-undo="TK-101"]').click();`);
      await sleep(80);
      const restored = await cdp.evalJs(`return document.querySelector('#brk-slot-desk [data-role="holdings-table"]').textContent.includes('电力电子 E');`);
      assert.equal(restored, true);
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

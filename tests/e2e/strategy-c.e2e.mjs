/**
 * 防线 3B · 策略 C（永续红利）跨页核心链路自动化 E2E 回归脚本（零三方依赖 · Node 24 + 本地 Chrome/Edge CDP）
 * 覆盖：
 *  1. 侧边栏直达「策略 C · 股息漏斗」，验证 628px 空间稳态与 L3 第 1 顺位聚焦买单渲染
 *  2. L3 执行「确认限价成交并入账」→ 待投池扣款、预期年分红抬升、月度节奏 0→1
 *  3. 切至「年度体检与除名（L1/L2/L4）」→ 勾选特许权人工复核 + 执行 L4 除名清仓 → 资金全额回流 C 待投池
 *  4. 切至「当前持仓 → 策略 C」验证收息列（常规 DPS / 预期年分红 / YoC / 满 1 年免税 / L4 状态）及持仓实时同步
 *  5. 切至「策略评估 → 策略 C」切换双子视图（年收息分布 / L3 买点与 L4 体检）
 *  6. 切至「系统设置 → 策略参数 → 策略 C」保存参数写版本日志 + 全程 0 运行时异常与 0 控制台报错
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
  ".png": "image/png"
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ppb-e2e-c-"));
  const debugPort = 19722 + Math.floor(Math.random() * 400);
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
      const ready = await cdp.evalJs(`return Boolean(document.querySelector('[data-nav-key="div-funnel"]'));`);
      if (ready) break;
      await sleep(100);
    }
    await cdp.evalJs(`document.querySelector('button[data-shell="live"]').click();`);
    await sleep(120);

    await step("工作台策略 C 除名待办直达年度目标池并支持「← 返回工作台」闭环", async () => {
      await cdp.evalJs(`
        const qrows = Array.from(document.querySelectorAll('#wb-node-trigger .tt-qrow'));
        const delistRow = qrows.find(el => el.textContent.includes('北方路桥'));
        if (!delistRow) throw new Error('工作台队列未发现策略 C 除名待办');
        delistRow.click();
      `);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#wb-node-trigger [data-role="btn-primary"]').click();`);
      await sleep(120);
      const arrived = await cdp.evalJs(`
        const sec = document.getElementById('page-div-funnel');
        const backBtn = sec.querySelector('[data-role="back-btn"]');
        const guideTag = sec.querySelector('.ppb-ctx-guide__tag');
        const ctxTag = sec.querySelector('.ppb-ctx-tag');
        const bg = backBtn ? getComputedStyle(backBtn).backgroundColor : '';
        return {
          visible: !sec.hidden,
          annualSelected: sec.querySelector('[data-dv-tab="annual"]')?.getAttribute('aria-selected') === 'true',
          hasBack: Boolean(backBtn && backBtn.classList.contains('ppb-ctx-back')),
          guideTagText: guideTag ? guideTag.textContent.trim() : '',
          ctxTagText: ctxTag ? ctxTag.textContent.trim() : '',
          backBg: bg
        };
      `);
      assert.equal(arrived.visible, true);
      assert.equal(arrived.annualSelected, true);
      assert.equal(arrived.hasBack, true, "策略 C 返航按钮必须复用全站统一的 .ppb-ctx-back 原语");
      assert.equal(arrived.guideTagText, "指引", "策略 C 返航条必须复用全站统一的微指引胶囊");
      assert.equal(arrived.ctxTagText, "来自工作台待办");
      assert.notEqual(arrived.backBg, "rgb(255, 255, 255)", "返航主按钮必须使用全局主聚焦色而非白色幽灵按钮");

      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-role="back-btn"]').click();`);
      await sleep(100);
      const backOk = await cdp.evalJs(`return !document.getElementById('page-workbench').hidden;`);
      assert.equal(backOk, true);
    });

    await step("侧边栏直达「策略 C · 永续红利」（不自动折叠策略 A 二级菜单），验证 628px 定高与切筛选列宽 0px 漂移", async () => {
      const hasOldDropdown = await cdp.evalJs(`return Boolean(document.querySelector('[data-toggle-group="dividend"]'));`);
      assert.equal(hasOldDropdown, false, "单页策略 C 不应存在多余折叠下拉菜单");

      await cdp.evalJs(`document.querySelector('[data-nav-key="div-funnel"]').click();`);
      await sleep(150);
      const st = await cdp.evalJs(`
        const sec = document.getElementById('page-div-funnel');
        const rect = sec.getBoundingClientRect();
        const ths = Array.from(sec.querySelectorAll('.dv-table thead th')).map(el => el.textContent.trim());
        const thLefts = Array.from(sec.querySelectorAll('.dv-table thead th')).map(el => Math.round(el.getBoundingClientRect().left));
        const rowsDefault = sec.querySelectorAll('.dv-table tbody tr').length;
        const annualTabTxt = sec.querySelector('[data-dv-tab="annual"]').textContent.trim();
        const rotExpanded = document.querySelector('[data-group="rotation"]')?.getAttribute('data-expanded');
        return {
          visible: !sec.hidden,
          h: Math.round(rect.height),
          rotExpanded,
          hasOrder: Boolean(sec.querySelector('[data-role="top-order-strip"]')),
          hasToast: Boolean(sec.querySelector('.dv-toast-bar')),
          hasRedundantJump: Boolean(sec.querySelector('[data-role="jump-holdings"], [data-role="jump-settings"]')),
          annualTabTxt,
          ths,
          thLefts,
          rowsDefault,
          txt: sec.textContent
        };
      `);
      assert.equal(st.visible, true);
      assert.ok(st.h <= 630, `策略 C 页面高度超限: ${st.h}px`);
      assert.equal(st.rotExpanded, "true", "点击策略 C 时不应自动收起已展开的策略 A 二级菜单");
      assert.equal(st.hasOrder, true);
      assert.equal(st.hasToast, false, "不应渲染多余的底部日志条");
      assert.equal(st.hasRedundantJump, false, "页面右上角不应存在与侧边栏重复的跳转按钮");
      assert.match(st.annualTabTxt, /待清 1/);
      assert.deepEqual(st.ths, ["状态", "标的", "赛道", "现价", "静态股息率", "超额利差", "5 年分位", "赛道占比", "在途持仓"]);

      // 切换至「全部目标池」：行数增多且 9 列水平坐标 0px 漂移
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-mfilter="all"]').click();`);
      await sleep(80);
      const afterAll = await cdp.evalJs(`
        const sec = document.getElementById('page-div-funnel');
        return {
          rowsAll: sec.querySelectorAll('.dv-table tbody tr').length,
          thLefts: Array.from(sec.querySelectorAll('.dv-table thead th')).map(el => Math.round(el.getBoundingClientRect().left))
        };
      `);
      assert.ok(afterAll.rowsAll > st.rowsDefault);
      afterAll.thLefts.forEach((x, idx) => {
        assert.ok(Math.abs(x - st.thLefts[idx]) <= 1, `切换全部池后第 ${idx + 1} 列发生位移: ${st.thLefts[idx]} -> ${x}`);
      });
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-mfilter="actionable"]').click();`);
      await sleep(60);

      // 验证改股数实时刷新「预计新增年分红」+ 超额买入展示可见内联报错不吞错
      const liveCheck = await cdp.evalJs(`
        const sInp = document.querySelector('#dv-slot-funnel [data-role="ord-shares"]');
        const origShares = sInp.value;
        const divBefore = document.querySelector('#dv-slot-funnel [data-role="ord-add-div"]').textContent.trim();
        sInp.value = '1000';
        sInp.dispatchEvent(new Event('input', { bubbles: true }));
        const div1000 = document.querySelector('#dv-slot-funnel [data-role="ord-add-div"]').textContent.trim();

        sInp.value = '99000';
        sInp.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('#dv-slot-funnel [data-role="exec-order"]').click();
        const errEl = document.querySelector('#dv-slot-funnel [data-role="order-error"]');
        const errVisible = Boolean(errEl && !errEl.hidden);
        const errText = errEl ? errEl.textContent.trim() : '';

        sInp.value = origShares;
        sInp.dispatchEvent(new Event('input', { bubbles: true }));
        return { divBefore, div1000, errVisible, errText };
      `);
      assert.notEqual(liveCheck.div1000, liveCheck.divBefore, "修改买入股数应实时刷新预计新增年分红");
      assert.equal(liveCheck.errVisible, true, "超额买入时必须在页面内展示明确报错");
      assert.match(liveCheck.errText, /不足/);
    });

    await step("在「今日监测」验证手动改选其他达买点标的 + 作废/买入原地撤销（0px 位移）", async () => {
      const base = await cdp.evalJs(`
        const sec = document.getElementById('page-div-funnel');
        return {
          pick: sec.querySelector('.dv-hero-name').textContent.trim(),
          subbarTop: Math.round(sec.querySelector('.dv-subbar').getBoundingClientRect().top)
        };
      `);

      // 0) 手动改选另一只达买点标的替换规则推荐，再恢复规则推荐
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-pick-code]').click();`);
      await sleep(80);
      const afterPick = await cdp.evalJs(`
        const sec = document.getElementById('page-div-funnel');
        return {
          pick: sec.querySelector('.dv-hero-name').textContent.trim(),
          hasReset: Boolean(sec.querySelector('[data-role="reset-pick"]')),
          txt: sec.querySelector('[data-role="top-order-strip"]').textContent
        };
      `);
      assert.notEqual(afterPick.pick, base.pick);
      assert.equal(afterPick.hasReset, true);
      assert.match(afterPick.txt, /主观改选/);
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-role="reset-pick"]').click();`);
      await sleep(80);
      const backPick = await cdp.evalJs(`return document.querySelector('#dv-slot-funnel .dv-hero-name').textContent.trim();`);
      assert.equal(backPick, base.pick);

      // 1) 未成交作废 → 原地变「已作废 + 撤销」，标的与下方模块位置 0px 变化
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-role="void-order"]').click();`);
      await sleep(80);
      const afterVoid = await cdp.evalJs(`
        const sec = document.getElementById('page-div-funnel');
        return {
          pick: sec.querySelector('.dv-hero-name').textContent.trim(),
          status: sec.querySelector('[data-role="order-status"]')?.textContent.trim(),
          hasUndo: Boolean(sec.querySelector('[data-role="undo-void"]')),
          hasToast: Boolean(sec.querySelector('.dv-toast-bar')),
          subbarTop: Math.round(sec.querySelector('.dv-subbar').getBoundingClientRect().top)
        };
      `);
      assert.equal(afterVoid.pick, base.pick);
      assert.equal(afterVoid.status, "已作废");
      assert.equal(afterVoid.hasUndo, true);
      assert.equal(afterVoid.hasToast, false);
      assert.ok(Math.abs(afterVoid.subbarTop - base.subbarTop) <= 1, `作废操作导致布局位移: ${base.subbarTop} -> ${afterVoid.subbarTop}`);

      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-role="undo-void"]').click();`);
      await sleep(80);

      // 2) 确认成交并入账 → 原地变「✓ 已成交 + 撤销」，0px 布局位移 → 点撤销还原 0/2 → 再确认成交
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-role="exec-order"]').click();`);
      await sleep(100);
      const afterBuy = await cdp.evalJs(`
        const sec = document.getElementById('page-div-funnel');
        return {
          pick: sec.querySelector('.dv-hero-name').textContent.trim(),
          status: sec.querySelector('[data-role="order-status"]')?.textContent.trim(),
          hasUndo: Boolean(sec.querySelector('[data-role="undo-buy"]')),
          hasToast: Boolean(sec.querySelector('.dv-toast-bar')),
          subbarTop: Math.round(sec.querySelector('.dv-subbar').getBoundingClientRect().top),
          txt: sec.textContent
        };
      `);
      assert.equal(afterBuy.pick, base.pick);
      assert.equal(afterBuy.status, "✓ 已成交");
      assert.equal(afterBuy.hasUndo, true);
      assert.equal(afterBuy.hasToast, false);
      assert.ok(Math.abs(afterBuy.subbarTop - base.subbarTop) <= 1, `买入操作导致布局位移: ${base.subbarTop} -> ${afterBuy.subbarTop}`);
      assert.match(afterBuy.txt, /1\/2 笔/);

      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-role="undo-buy"]').click();`);
      await sleep(80);
      const afterUndoBuy = await cdp.evalJs(`return document.getElementById('dv-slot-funnel').textContent;`);
      assert.match(afterUndoBuy, /0\/2 笔/);

      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-role="exec-order"]').click();`);
      await sleep(80);
    });

    await step("切至「年度目标池（5 月）」→ 验证清仓/撤销/标记除名全程行序固定且列宽 0px 漂移", async () => {
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-dv-tab="annual"]').click();`);
      await sleep(100);

      const annualBase = await cdp.evalJs(`
        const sec = document.getElementById('page-div-funnel');
        return {
          order: Array.from(sec.querySelectorAll('.dv-table tbody tr')).map(tr => tr.getAttribute('data-code')),
          thLefts: Array.from(sec.querySelectorAll('.dv-table thead th')).map(el => Math.round(el.getBoundingClientRect().left))
        };
      `);

      // 0) 系统默认除名股（600105.SH）与手动除名股（600301.SH）均带「撤销除名」且按钮右缘 0px 对齐
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-flag-delist="600301.SH"]').click();`);
      await sleep(80);
      const alignCheck = await cdp.evalJs(`
        const sec = document.getElementById('page-div-funnel');
        const bSys = sec.querySelector('[data-delist-code="600105.SH"]');
        const bMan = sec.querySelector('[data-delist-code="600301.SH"]');
        return {
          hasSysUndo: Boolean(sec.querySelector('[data-undo-flag-delist="600105.SH"]')),
          hasManUndo: Boolean(sec.querySelector('[data-undo-flag-delist="600301.SH"]')),
          sysRight: Math.round(bSys.getBoundingClientRect().right),
          manRight: Math.round(bMan.getBoundingClientRect().right)
        };
      `);
      assert.equal(alignCheck.hasSysUndo, true, "系统默认除名持仓也应提供撤销除名按钮");
      assert.equal(alignCheck.hasManUndo, true);
      assert.ok(Math.abs(alignCheck.sysRight - alignCheck.manRight) <= 1, `默认除名与手动除名确认清仓按钮未对齐: ${alignCheck.sysRight} vs ${alignCheck.manRight}`);
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-undo-flag-delist="600301.SH"]').click();`);
      await sleep(80);

      // 1) 原行内点击确认清仓 → 行序与列宽 0px 变化 → 撤销还原 → 再确认清仓
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-delist-code="600105.SH"]').click();`);
      await sleep(100);
      const afterDelist = await cdp.evalJs(`
        const sec = document.getElementById('page-div-funnel');
        const tr = sec.querySelector('.dv-table tbody tr[data-code="600105.SH"]');
        return {
          order: Array.from(sec.querySelectorAll('.dv-table tbody tr')).map(el => el.getAttribute('data-code')),
          thLefts: Array.from(sec.querySelectorAll('.dv-table thead th')).map(el => Math.round(el.getBoundingClientRect().left)),
          l4Attr: tr?.getAttribute('data-l4'),
          hasUndo: Boolean(tr?.querySelector('[data-undo-delist="600105.SH"]')),
          txt: tr?.textContent || ''
        };
      `);
      assert.deepEqual(afterDelist.order, annualBase.order, "确认清仓不应改变年度目标池行序");
      afterDelist.thLefts.forEach((x, idx) => {
        assert.ok(Math.abs(x - annualBase.thLefts[idx]) <= 1, `确认清仓后第 ${idx + 1} 列发生位移: ${annualBase.thLefts[idx]} -> ${x}`);
      });
      assert.equal(afterDelist.l4Attr, "done");
      assert.equal(afterDelist.hasUndo, true);
      assert.match(afterDelist.txt, /今日已清仓/);

      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-undo-delist="600105.SH"]').click();`);
      await sleep(80);
      const restoredPending = await cdp.evalJs(`return Boolean(document.querySelector('#dv-slot-funnel [data-delist-code="600105.SH"]'));`);
      assert.equal(restoredPending, true);

      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-delist-code="600105.SH"]').click();`);
      await sleep(80);

      // 2) 手动标记除名 → 行序不变、列宽不变 → 点撤销标记恢复
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-flag-delist="600301.SH"]').click();`);
      await sleep(80);
      const afterFlag = await cdp.evalJs(`
        const sec = document.getElementById('page-div-funnel');
        return {
          order: Array.from(sec.querySelectorAll('.dv-table tbody tr')).map(el => el.getAttribute('data-code')),
          thLefts: Array.from(sec.querySelectorAll('.dv-table thead th')).map(el => Math.round(el.getBoundingClientRect().left)),
          hasUndoFlag: Boolean(sec.querySelector('[data-undo-flag-delist="600301.SH"]'))
        };
      `);
      assert.equal(afterFlag.hasUndoFlag, true);
      assert.deepEqual(afterFlag.order, annualBase.order, "标记除名不应改变年度目标池行序");
      afterFlag.thLefts.forEach((x, idx) => {
        assert.ok(Math.abs(x - annualBase.thLefts[idx]) <= 1, `标记除名后第 ${idx + 1} 列发生位移`);
      });
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-undo-flag-delist="600301.SH"]').click();`);
      await sleep(80);

      // 3) 特许权年度核验切换
      await cdp.evalJs(`document.querySelector('#dv-slot-funnel [data-franchise-code="600301.SH"]').click();`);
      await sleep(80);
      const afterAnnual = await cdp.evalJs(`
        return {
          btn: document.querySelector('#dv-slot-funnel [data-franchise-code="600301.SH"]').textContent.trim(),
          txt: document.getElementById('dv-slot-funnel').textContent
        };
      `);
      assert.equal(afterAnnual.btn, "✓ 2026 已核验");
      assert.match(afterAnnual.txt, /在途持仓全部健康/);
    });

    await step("侧边栏进入「当前持仓」→ 验证全盘 2 位个股价/瘦身抽屉 + 策略 C KPI/快筛/排序/收息抽屉与年度体检列", async () => {
      await cdp.evalJs(`document.querySelector('[data-nav-key="holdings"]').click();`);
      await sleep(120);

      // 1) 全盘汇总：高息个股现价为 2 位小数（9.85 而非 9.850），点击东南高速弹出瘦身抽屉展示历史实收分红
      const allCheck = await cdp.evalJs(`
        const row = Array.from(document.querySelectorAll('#pf-slot-holdings tbody tr')).find(tr => tr.textContent.includes('东南高速'));
        const rowTxt = row ? row.textContent : '';
        if (row) row.click();
        return { rowTxt };
      `);
      assert.match(allCheck.rowTxt, /9\.85/);
      assert.equal(allCheck.rowTxt.includes("9.850"), false, "全盘汇总中个股价格应为 2 位小数");
      await sleep(80);
      const allDrawerTxt = await cdp.evalJs(`return document.querySelector('#pf-slot-holdings .pf-hd-drawer')?.textContent || '';`);
      assert.match(allDrawerTxt, /历史实收分红（1 笔）/);
      assert.match(allDrawerTxt, /看策略 C/);

      // 2) 切至策略 C 专属持仓页签：验证专属 KPI、快筛、年度体检列、排序与点击行弹出收息抽屉
      await cdp.evalJs(`document.querySelector('#pf-slot-holdings [data-scope="dividend"]').click();`);
      await sleep(100);
      const hd = await cdp.evalJs(`return document.getElementById('pf-slot-holdings').textContent;`);
      assert.match(hd, /待投池\(活\+债\)/);
      assert.match(hd, /预期年分红/);
      assert.match(hd, /累计实收分红/);
      assert.match(hd, /¥2,200/);
      assert.match(hd, /常规 DPS/);
      assert.match(hd, /成本股息率 YoC/);
      assert.match(hd, /满 1 年免税/);
      assert.match(hd, /年度体检/);
      assert.equal(hd.includes("L4 状态"), false, "表头应去后端术语，不再显示 L4 状态");
      assert.equal(hd.includes("北方路桥"), false);

      // 点击 YoC 表头排序 + 点击满1年免税快筛 + 点击东南高速弹出策略 C 收息抽屉
      await cdp.evalJs(`document.querySelector('#pf-slot-holdings [data-sort-key="yocPct"]').click();`);
      await sleep(60);
      await cdp.evalJs(`document.querySelector('#pf-slot-holdings [data-status="taxfree"]').click();`);
      await sleep(60);
      await cdp.evalJs(`document.querySelector('#pf-slot-holdings tbody tr[data-row-key="C-600101"]').click();`);
      await sleep(80);
      const cDrawer = await cdp.evalJs(`return document.querySelector('#pf-slot-holdings .pf-hd-drawer')?.textContent || '';`);
      assert.match(cDrawer, /年度体检与特许权备注/);
      assert.match(cDrawer, /历史实收分红（1 笔）/);
      assert.match(cDrawer, /\+¥1,120/);
    });

    await step("「资金台账」验证三表锁列 0px 漂移 + 停泊债切账本 C 联动 + 记分红按策略速选持仓与免税推算", async () => {
      await cdp.evalJs(`document.querySelector('[data-nav-key="ledger"]').click();`);
      await sleep(120);

      // 1) 点撤销展开「确认撤销 / 取消」，6 列水平坐标 0px 漂移、行高 0px 抖动、操作按钮 100% 在容器内可见
      const beforeRev = await cdp.evalJs(`
        const bodyRect = document.querySelector('#pf-slot-ledger .pf-lg-body').getBoundingClientRect();
        const tr = document.querySelector('#pf-slot-ledger .pf-lg-table tbody tr');
        const btn = tr.querySelector('[data-ask-rev]');
        const btnRect = btn.getBoundingClientRect();
        return {
          thLefts: Array.from(document.querySelectorAll('#pf-slot-ledger .pf-lg-table thead th')).map(el => Math.round(el.getBoundingClientRect().left)),
          rowH: Math.round(tr.getBoundingClientRect().height),
          btnVisible: btnRect.width > 18 && btnRect.right <= bodyRect.right + 1
        };
      `);
      assert.equal(beforeRev.btnVisible, true, "资金流水撤销按钮应完全可见不被裁切");
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-ask-rev]').click();`);
      await sleep(60);
      const afterRev = await cdp.evalJs(`
        const bodyRect = document.querySelector('#pf-slot-ledger .pf-lg-body').getBoundingClientRect();
        const tr = document.querySelector('#pf-slot-ledger .pf-lg-table tbody tr');
        const doBtn = tr.querySelector('[data-do-rev]');
        const cancelBtn = tr.querySelector('[data-cancel-rev]');
        return {
          thLefts: Array.from(document.querySelectorAll('#pf-slot-ledger .pf-lg-table thead th')).map(el => Math.round(el.getBoundingClientRect().left)),
          rowH: Math.round(tr.getBoundingClientRect().height),
          confirmVisible: doBtn.getBoundingClientRect().width > 30 && cancelBtn.getBoundingClientRect().right <= bodyRect.right + 1
        };
      `);
      assert.equal(afterRev.confirmVisible, true, "展开确认撤销与取消按钮后应完全可见不被裁切");
      assert.equal(afterRev.rowH, beforeRev.rowH, `点撤销后行高发生抖动: ${beforeRev.rowH}px -> ${afterRev.rowH}px`);
      afterRev.thLefts.forEach((x, idx) => {
        assert.ok(Math.abs(x - beforeRev.thLefts[idx]) <= 1, `资金台账点撤销后第 ${idx + 1} 列发生位移: ${beforeRev.thLefts[idx]} -> ${x}`);
      });
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-cancel-rev]').click();`);
      await sleep(60);

      // 1B) 切换「成交台账」验证冲正按钮同样完全可见不被裁切
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-ltab="trades"]').click();`);
      await sleep(80);
      const tradeBtnOk = await cdp.evalJs(`
        const bodyRect = document.querySelector('#pf-slot-ledger .pf-lg-body').getBoundingClientRect();
        const btn = document.querySelector('#pf-slot-ledger [data-ask-rev]');
        const r = btn ? btn.getBoundingClientRect() : { width: 0, right: 99999 };
        return r.width > 18 && r.right <= bodyRect.right + 1;
      `);
      assert.equal(tradeBtnOk, true, "成交台账冲正按钮应完全可见不被裁切");
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-ltab="transfers"]').click();`);
      await sleep(60);

      // 2) 停泊债调配切至账本 C：顶部提示联动刷新为账本 C 且因停泊债为 0 自动切「活期转入」
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-role="open-bond"]').click();`);
      await sleep(60);
      await cdp.evalJs(`
        const sel = document.querySelector('#pf-slot-ledger [data-f="bondStrategy"]');
        sel.value = 'dividend';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      `);
      await sleep(60);
      const bondCheck = await cdp.evalJs(`
        return {
          hint: document.querySelector('#pf-slot-ledger [data-role="bond-hint"]')?.textContent || '',
          dir: document.querySelector('#pf-slot-ledger [data-f="bondDir"]')?.value || ''
        };
      `);
      assert.match(bondCheck.hint, /账本 C · 永续红利/);
      assert.equal(bondCheck.dir, "park");

      // 3) 切至「股息分红」打开录入，选策略 C 自动拉出策略 C 持仓与税费/实到金额
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-ltab="dividends"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.querySelector('#pf-slot-ledger [data-role="open-entry"]').click();`);
      await sleep(60);
      await cdp.evalJs(`
        const sel = document.querySelector('#pf-slot-ledger [data-f="strategyId"]');
        sel.value = 'dividend';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      `);
      await sleep(60);
      const divForm = await cdp.evalJs(`
        return {
          presetCount: document.querySelectorAll('#pf-slot-ledger [data-f="divPreset"] option').length,
          netAmt: Number(document.querySelector('#pf-slot-ledger [data-f="netAmt"]')?.value || 0)
        };
      `);
      assert.ok(divForm.presetCount >= 4, "策略 C 分红录入应列出在途持仓速选项");
      assert.ok(divForm.netAmt > 0, "选中策略 C 持仓后应自动算出实到分红金额");
    });

    await step("「策略评估 → 策略 C」验证 60 个月收息引擎单图（4 核心金额 + 3 类因果事件 + 线上 YoC + 6px 滑轨）与 4 层归因", async () => {
      await cdp.evalJs(`document.querySelector('[data-nav-key="analytics"]').click();`);
      await sleep(100);
      await cdp.evalJs(`document.querySelector('#an-slot-eval .ev-tab[data-scope="dividend"]').click();`);
      await sleep(100);
      const t1 = await cdp.evalJs(`
        const host = document.getElementById('an-slot-eval');
        const shell = host.querySelector('.ev-chart-shell[data-chart="div-dual"]');
        return {
          txt: host.textContent,
          hasShell: Boolean(shell),
          hasFoot: Boolean(host.querySelector('.ev-div-foot')),
          months: Number(shell?.getAttribute('data-div-months') || 0),
          hasBrush: Boolean(host.querySelector('[data-div-brush]')),
          buyEvs: host.querySelectorAll('[data-div-ev="buy"]').length,
          raiseEvs: host.querySelectorAll('[data-div-ev="raise"]').length,
          delistEvs: host.querySelectorAll('[data-div-ev="delist"]').length
        };
      `);
      assert.equal(t1.hasShell, true);
      assert.equal(t1.hasFoot, false, "应移除底部重复指标与跳转条");
      assert.equal(t1.months, 60, "默认 5 年应呈现 60 个月高频时间序列");
      assert.equal(t1.hasBrush, true, "应包含底部 6px 时间轴滑轨");
      assert.ok(t1.buyEvs >= 5 && t1.raiseEvs >= 2 && t1.delistEvs >= 1, "曲线应标注击球买入、年报提息与除名清仓 3 类真实因果事件");
      assert.match(t1.txt, /投入本金/);
      assert.match(t1.txt, /预期年分红/);
      assert.match(t1.txt, /目标 ¥6\.00万/);
      assert.match(t1.txt, /月度实收 & 除名损益/);
      assert.equal(t1.txt.includes("L3 均买分位"), false, "顶栏应去后端术语");

      // 修改右上角起始日期为 2024-01-01，应动态裁切为 36 个月
      await cdp.evalJs(`
        const inp = document.querySelector('#an-slot-eval [data-eval-start]');
        inp.value = '2024-01-01';
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      `);
      await sleep(80);
      const sliced = await cdp.evalJs(`
        const host = document.getElementById('an-slot-eval');
        return {
          months: Number(host.querySelector('.ev-chart-shell[data-chart="div-dual"]')?.getAttribute('data-div-months') || 0),
          span: host.querySelector('.ev-div-span')?.textContent || ''
        };
      `);
      assert.equal(sliced.months, 36, "日期区间改为 2024–2026 后应动态显示 36 个月");
      assert.match(sliced.span, /36 个月/);
      await cdp.evalJs(`document.querySelector('#an-slot-eval [data-eval-reset]')?.click();`);
      await sleep(60);

      // 切换「失效归因诊断」验证 4 层对称归因 + 顶栏等高 0px 跳动
      await cdp.evalJs(`document.querySelector('#an-slot-eval [data-view="diag"]').click();`);
      await sleep(80);
      const dEnv = await cdp.evalJs(`
        const host = document.getElementById('an-slot-eval');
        return { txt: host.textContent, barH: Math.round(host.querySelector('.ev-evidence-bar').getBoundingClientRect().height) };
      `);
      assert.match(dEnv.txt, /利率与全池买点环境/);
      assert.match(dEnv.txt, /10 年利差分位/);

      await cdp.evalJs(`document.querySelector('#an-slot-eval [data-div-diag="buy"]').click();`);
      await sleep(60);
      const dBuy = await cdp.evalJs(`
        const host = document.getElementById('an-slot-eval');
        return { txt: host.textContent, barH: Math.round(host.querySelector('.ev-evidence-bar').getBoundingClientRect().height) };
      `);
      assert.match(dBuy.txt, /5 年分位 \+ 10 年超国债利差分位/);
      assert.match(dBuy.txt, /10年利差分位/);
      assert.ok(Math.abs(dBuy.barH - dEnv.barH) <= 1, `归因表标题栏高度跳动: ${dEnv.barH}px -> ${dBuy.barH}px`);
      await cdp.evalJs(`document.querySelector('#an-slot-eval [data-div-buy-sub="tracks"]').click();`);
      await sleep(60);
      const dTracks = await cdp.evalJs(`return document.getElementById('an-slot-eval').textContent;`);
      assert.match(dTracks, /¥4\.86万/);
      assert.match(dTracks, /100\.0%/);

      await cdp.evalJs(`document.querySelector('#an-slot-eval [data-div-diag="delist"]').click();`);
      await sleep(60);
      const t2 = await cdp.evalJs(`return document.getElementById('an-slot-eval').textContent;`);
      assert.match(t2, /除名清仓资本损益 vs 收息抵消核算/);
      assert.match(t2, /单笔总净益/);
    });

    await step("「系统设置 → 策略参数 → 策略 C」验证三阶段卡片零截断、统一底部脏栏保存与特许赛道口径页签", async () => {
      await cdp.evalJs(`document.querySelector('[data-nav-key="form"]').click();`);
      await sleep(100);
      await cdp.evalJs(`document.querySelector('#fm-slot-settings [data-sec="strategies"]').click();`);
      await sleep(100);
      await cdp.evalJs(`document.querySelector('#fm-slot-settings [data-stab="dividend"]').click();`);
      await sleep(100);

      // 校验所有参数标签零省略截断（scrollWidth <= clientWidth + 2）
      const labelAudit = await cdp.evalJs(`
        const labels = Array.from(document.querySelectorAll('#fm-slot-settings .fm-st-kv-label'));
        const clipped = labels.filter(el => el.scrollWidth > el.clientWidth + 2).map(el => el.textContent.trim());
        return { count: labels.length, clipped };
      `);
      assert.ok(labelAudit.count >= 20, "策略 C 参数页应完整展示全部 20 项参数");
      assert.deepEqual(labelAudit.clipped, [], `存在被截断的参数标签: ${labelAudit.clipped.join(', ')}`);

      // 修改冷却期 → 触发统一底部脏栏 → 填写变更理由 → 保存留痕
      await cdp.evalJs(`
        const inp = document.querySelector('#fm-slot-settings [data-c="l3CooldownDays"]');
        inp.value = '25';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      `);
      await sleep(80);
      await cdp.evalJs(`
        const r = document.querySelector('#fm-slot-settings [data-role="dirty-reason"]');
        r.value = 'E2E 回归验证策略 C 统一脏栏保存';
        r.dispatchEvent(new Event('input', { bubbles: true }));
      `);
      await sleep(60);
      await cdp.evalJs(`document.querySelector('#fm-slot-settings [data-role="dirty-save"]').click();`);
      await sleep(120);
      const saved = await cdp.evalJs(`return document.querySelector('#fm-slot-settings [data-c="l3CooldownDays"]').value;`);
      assert.equal(saved, "25");

      // 切换至「特许赛道口径 (4)」
      await cdp.evalJs(`document.querySelector('#fm-slot-settings [data-cview="tracks"]').click();`);
      await sleep(80);
      const tracksTxt = await cdp.evalJs(`return document.getElementById('fm-slot-settings').textContent;`);
      assert.match(tracksTxt, /四大特许经营赛道白名单口径/);
      assert.match(tracksTxt, /基建交运/);
    });

    await step("一键日终更新联动策略 C：推进至 12-02、清除昨日已清仓与已成交留痕并冷却 −1 日", async () => {
      await cdp.evalJs(`document.querySelector('[data-role="open-sync"]').click();`);
      await sleep(80);
      await cdp.evalJs(`document.getElementById('sync-run-btn').click();`);
      await sleep(550);
      const syncTxt = await cdp.evalJs(`return document.getElementById('sync-alerts').textContent;`);
      assert.match(syncTxt, /策略 C · 永续红利已同步/);
      await cdp.evalJs(`document.getElementById('sync-jump-c').click();`);
      await sleep(120);
      const afterSync = await cdp.evalJs(`
        const sec = document.getElementById('page-div-funnel');
        return {
          visible: !sec.hidden,
          hasOrderBought: Boolean(sec.querySelector('[data-role="order-status"]')),
          txt: sec.textContent
        };
      `);
      assert.equal(afterSync.visible, true);
      assert.equal(afterSync.hasOrderBought, false, "日终推进后昨日已成交留痕应自动清场");
      assert.match(afterSync.txt, /冷却 17d/);
    });

    await step("全流程零运行时异常、零控制台报错", async () => {
      assert.deepEqual(runtimeErrors, []);
    });

    console.log(`\n✓ 策略 C E2E 回归全部通过（${passed} / ${passed} 项，0 报错）`);
  } finally {
    cleanup();
    server.close();
  }
}

main().catch((err) => {
  console.error("\n✖ 策略 C E2E 回归失败:", err);
  process.exit(1);
});

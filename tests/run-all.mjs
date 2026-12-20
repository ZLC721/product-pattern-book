import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const eslintBin = path.join(rootDir, "node_modules", "eslint", "bin", "eslint.js");

const gates = [
  { name: "防线 1 · 静态未定义变量与语法检查 (ESLint)", cmd: process.execPath, args: [eslintBin, "patterns/**/*.js", "app.html", "index.html"] },
  { name: "防线 2 · 核心数据引擎不变量单测 (Node Test)", cmd: process.execPath, args: ["--test", "tests/unit/engines.test.mjs"] },
  { name: "防线 3A · 策略 A 核心跨页链路回归 (Headless Chrome E2E)", cmd: process.execPath, args: ["tests/e2e/strategy-a.e2e.mjs"] },
  { name: "防线 3B · 策略 B 趋势突破作业台回归 (Headless Chrome E2E)", cmd: process.execPath, args: ["tests/e2e/strategy-b.e2e.mjs"] },
  { name: "防线 3C · 策略 C 永续红利链路回归 (Headless Chrome E2E)", cmd: process.execPath, args: ["tests/e2e/strategy-c.e2e.mjs"] }
];

const t0 = Date.now();
for (const g of gates) {
  console.log("\n============================================================");
  console.log("▶ " + g.name);
  console.log("============================================================");
  const res = spawnSync(g.cmd, g.args, { cwd: rootDir, stdio: "inherit" });
  if (res.status !== 0) {
    console.error("\n✖ 失败：" + g.name + "（退出码 " + res.status + "）");
    process.exit(res.status || 1);
  }
}

console.log("\n============================================================");
console.log("✓ 全部三道防回归安全网通过（总耗时 " + ((Date.now() - t0) / 1000).toFixed(1) + "s）");
console.log("============================================================\n");

/**
 * 把還沒套用的 migration 套用到 Supabase；GitHub Actions 在合併到 main 後執行。
 * 會刪除資料的 migration 也會套用，只在執行紀錄標出警告。
 *   --check  不連線，只列出 repo 裡有風險的 migration
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { findRisks } from "./migration-risks.mjs";

const DIR = join(import.meta.dirname, "../supabase/migrations");

/** 標出會刪除資料的敘述 */
function warn(files) {
  for (const file of files) {
    for (const { reason, statement } of findRisks(readFileSync(join(DIR, file), "utf8"))) {
      console.log(`::warning::${file} ${reason}：${statement}`);
    }
  }
}

function fail(message) {
  console.log(`::error::${message}`);
  process.exit(1);
}

function push(target, ...flags) {
  const run = spawnSync("npx", ["--no-install", "supabase", "db", "push", `--remote=${target}`, "--skip-vault", "--output-format", "json", ...flags], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  if (run.status !== 0) fail(`supabase db push 失敗：${run.stdout || run.error?.message || ""}`);
  return JSON.parse(run.stdout.trim().split("\n").at(-1));
}

if (process.argv.includes("--check")) {
  warn(readdirSync(DIR).filter((f) => f.endsWith(".sql")));
  process.exit(0);
}

const target = process.env.SUPABASE_TARGET;
if (!target) fail("還沒設定 repo 變數 SUPABASE_PROJECT_REF");
if (!target.includes("://") && !process.env.SUPABASE_ACCESS_TOKEN) fail("還沒設定 repo secret SUPABASE_ACCESS_TOKEN");

// 以資料庫的紀錄為準，先前套用失敗的也會補上
const pending = push(target, "--dry-run").migrations;
if (!Array.isArray(pending)) fail("看不懂 supabase db push 的輸出，沒有套用任何 migration");
if (pending.length === 0) {
  console.log("資料庫已是最新，沒有要套用的 migration。");
  process.exit(0);
}

warn(pending);
const { migrations } = push(target, "--yes");
console.log(`已套用：${migrations.join("、")}`);

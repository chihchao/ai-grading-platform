<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## 資料庫 migration

合併到 `main` 後，GitHub Actions（`.github/workflows/database.yml`）會自動把還沒套用的 migration 套用到 Supabase；目標專案是 repo 變數 `SUPABASE_PROJECT_REF`。

- 資料庫結構一律用 `supabase/migrations/` 的新檔案修改（`npx supabase migration new <名稱>`），不要在 Supabase 後台手動改，也不要用 MCP 或 CLI 直接套用到線上專案，否則遷移紀錄會對不起來。
- 已合併的 migration 不能修改、改名或刪除，要改就再寫一個。
- **要相容於舊版程式**：Vercel 部署與 migration 同時進行，先後不一定。先加欄位或函式，等沒有程式在用之後，再另開 PR 刪除舊的。
- 會刪除資料的 migration（刪資料表或欄位、改欄位型別、清空或刪除資料列）**合併後也會直接套用，無法復原**，流程只標出警告。所以合併前就要把關：在 PR 說明列出會刪掉哪些資料，並提醒使用者先備份，得到使用者明確同意才合併。
- 提交前跑 `npm run test:db`；新的資料表與函式要在 `supabase/tests/local/rls.test.sql` 補權限測試。
- 合併含有 migration 的 PR 後，確認「資料庫」流程成功再回報完成。

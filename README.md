# AI Grading Platform

以 [ai-grading-rpg](https://github.com/chihchao/ai-grading-rpg) 為基礎的重寫版：Next.js + Vercel + Supabase（認證、資料庫、儲存）+ Gemini API 的 AI 評分平台，保留 RPG 遊戲化機制。

- 規格：[SPEC.md](SPEC.md)
- 3D 風格比較：[references/3d-styles.html](references/3d-styles.html)

## 目前進度

**第一階段（核心）**：
- Google 登入、教師名單、多門課程與課程代碼
- 上傳型任務、背景 AI 評分（排隊、退避重試、卡住偵測）
- RPG 計分（XP、等級、能力值、徽章、排行榜）、2D 介面、教師後台

第一階段已用真實的 Google 登入、Supabase 與 Gemini 實測。環境狀態與開放學生使用前的待辦事項見 [SPEC 第 7 節](SPEC.md)。

之後的階段依序是：3D 島嶼（圓潤的玩具風）、測驗型任務、史萊姆戰鬥。

## 技術

| 項目 | 採用 |
| :--- | :--- |
| 框架 | Next.js 16（App Router、Cache Components）、TypeScript、Tailwind CSS 4 |
| 認證 / 資料庫 / 儲存 | Supabase（Google OAuth、Postgres + RLS、Storage、Realtime） |
| AI 評分 | Gemini API（`@google/genai`，結構化 JSON 輸出） |
| 驗證 / 測試 | Zod、Vitest、本機 Postgres 跑 RLS 測試 |

## 本機開發

1. 安裝套件：`npm install`
2. 複製環境變數範本：`cp .env.example .env.local`，填入 Supabase、Gemini 與第一位教師的 email。
3. 建立資料表：在 Supabase 專案套用 `supabase/migrations/` 的 migration（`npx supabase link` 後 `npx supabase db push --remote`）。之後的 migration 會在合併到 `main` 時由 GitHub Actions 自動套用，需要在 GitHub 設定 secret `SUPABASE_ACCESS_TOKEN` 與變數 `SUPABASE_PROJECT_REF`。
4. 啟動：`npm run dev`，打開 http://localhost:3000

### Supabase 設定

- 區域選東京（ap-northeast-1）。
- **Authentication → Providers**：只開 Google，關閉 Email。Google 的 OAuth 用戶端在 Google Cloud Console 建立，授權的重新導向 URI 填 Supabase 顯示的 callback 網址。
- **Authentication → URL Configuration**：Site URL 填網站網址；Redirect URLs 加上 `http://localhost:3000/auth/callback` 與正式網址的 `/auth/callback`。
- Storage bucket `submissions`（私有）由 migration 建立。

### Vercel 設定

- 函式區域設為東京（`hnd1`）。
- 環境變數同 `.env.example`。`SUPABASE_SECRET_KEY` 與 `GEMINI_API_KEY` 只放伺服器端，不能加 `NEXT_PUBLIC_` 前綴。
- Gemini 金鑰必須是開啟帳單的付費層級（免費層級的資料會被用來改善 Google 產品，見 SPEC 第 1 節）。

## 測試

```bash
npm test          # RPG 計分、檔案白名單與內容檢查
npm run test:db   # 在暫時的本機 Postgres 套用 migration 並跑 RLS 權限測試（需要 brew install postgresql@17）
npm run typecheck
npm run lint
```

## 專案結構

```text
src/app/                    頁面與 Server Actions
  actions/                  建課、加入、任務、繳交、教師名單
  courses/[courseId]/       課程首頁、任務頁、教師後台（manage/）
  admin/                    平台管理員：教師名單、評分模型
src/lib/
  rpg.ts                    RPG 規則（純函式，移植自原專案 Rpg.gs）
  files.ts                  繳交檔案白名單與內容驗證（前後端共用）
  grading/                  Gemini 評分與評分佇列
  supabase/                 瀏覽器、伺服器、service role 三種連線
supabase/migrations/        資料表、權限函式、RLS、Storage 規則
supabase/tests/local/       本機 RLS 測試
```

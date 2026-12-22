import "server-only";

import { createClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";
import { supabaseUrl } from "./public-env";

/**
 * 伺服器專用、繞過 RLS 的連線。只用於：評分寫回結果、簽發上傳網址、
 * 排行榜彙整、寫入第一位教師、刪除封存課程的檔案。呼叫前一定要先檢查權限。
 */
export function createAdminClient() {
  return createClient(supabaseUrl, serverEnv.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

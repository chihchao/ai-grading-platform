import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env";

/** 後台指定的評分模型；沒有指定時用環境變數的預設值（SPEC 5.4） */
export async function getGradingModel(): Promise<string> {
  const { data, error } = await createAdminClient().from("platform_settings").select("grading_model").maybeSingle();
  if (error) throw new Error(`讀取平台設定失敗：${error.message}`);
  return data?.grading_model || serverEnv.geminiModel;
}

"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { listGradingModels, testCodeExecution, testGradingModel } from "@/lib/grading/gemini";
import { MODEL_ID_PATTERN } from "@/lib/grading/models";
import { fail, ok, type ActionResult } from "./result";

/**
 * 指定全平台的評分模型；null 代表改回環境變數的預設值。
 * 儲存前實際試跑一次，避免選到這把金鑰不能用的模型，讓全部繳交都評分失敗。
 */
export async function setGradingModel(model: string | null): Promise<ActionResult<{ codeExecution: boolean | null }>> {
  const user = await requireUser();
  if (!user.isAdmin) return fail("只有平台管理員可以更改評分模型");

  if (model !== null) {
    if (typeof model !== "string" || !MODEL_ID_PATTERN.test(model)) return fail("模型名稱不正確");
    let available: boolean;
    try {
      available = (await listGradingModels()).some((m) => m.id === model);
    } catch {
      return fail("目前無法向 Gemini 查詢模型清單，請稍後再試");
    }
    if (!available) return fail("這個模型不在可用清單上");
  }

  const target = model ?? serverEnv.geminiModel;
  // 不能執行程式的模型仍可選用，只影響開啟「執行程式輔助評分」的任務（SPEC 3.6）
  const [problem, codeExecution] = await Promise.all([testGradingModel(target), testCodeExecution(target)]);
  if (problem) return fail(`${problem}。設定沒有變更`);

  const { data, error } = await createAdminClient()
    .from("platform_settings")
    .update({ grading_model: model, updated_by: user.id, updated_at: new Date().toISOString() })
    .eq("id", true)
    .select("id");
  if (error || !data?.length) return fail("儲存失敗，請稍後再試");
  refresh();
  return ok({ codeExecution });
}

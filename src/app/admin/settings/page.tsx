import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { serverEnv } from "@/lib/env";
import { listGradingModels } from "@/lib/grading/gemini";
import type { ModelOption } from "@/lib/grading/models";
import { createClient } from "@/lib/supabase/server";
import { PageLoading } from "@/components/page-loading";
import { ModelForm } from "./model-form";

export const metadata: Metadata = { title: "評分模型" };

async function Settings() {
  const user = await requireUser();
  if (!user.isAdmin) notFound();
  const supabase = await createClient();
  const [{ data, error }, models] = await Promise.all([
    supabase.from("platform_settings").select("grading_model, updated_at").maybeSingle(),
    listGradingModels().catch((): ModelOption[] | null => null),
  ]);
  const saved: string | null = data?.grading_model ?? null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="heading text-3xl">評分模型</h1>
        <p className="mt-1 text-sm text-ink-soft">
          所有課程共用這個 Gemini 模型。更換後只影響之後的評分，已評分的成績不變；不同模型的給分鬆緊可能不同，學期中更換前請先試評。
        </p>
      </div>
      {error ? (
        <p role="alert" className="card p-4 text-sm text-bad">
          讀取設定失敗，請重新整理頁面。
        </p>
      ) : (
        <>
          <p className="card p-4 text-sm">
            目前使用：<span className="font-medium">{saved ?? serverEnv.geminiModel}</span>
            {saved ? (
              <span className="text-ink-soft">
                {" "}
                · {new Date(data!.updated_at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })} 更新
              </span>
            ) : (
              <span className="text-ink-soft"> · 系統預設</span>
            )}
          </p>
          {models ? (
            <ModelForm saved={saved} defaultModel={serverEnv.geminiModel} models={models} />
          ) : (
            <p role="alert" className="card p-4 text-sm text-bad">
              目前無法向 Gemini 查詢模型清單，請稍後重新整理。評分仍會使用上面的模型。
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Settings />
    </Suspense>
  );
}

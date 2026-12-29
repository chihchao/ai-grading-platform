"use client";

import { useState, useTransition } from "react";
import { setGradingModel } from "@/app/actions/platform-settings";
import type { ModelOption } from "@/lib/grading/models";

export function ModelForm({ saved, defaultModel, models }: { saved: string | null; defaultModel: string; models: ModelOption[] }) {
  const [value, setValue] = useState(saved ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const missing = saved && !models.some((m) => m.id === saved);

  return (
    <form
      className="card space-y-3 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        start(async () => {
          const r = await setGradingModel(value || null);
          if (!r.ok) return setMsg({ ok: false, text: r.error });
          const note = {
            true: "",
            false: "。這個模型不能執行程式，開啟「執行程式輔助評分」的任務會全部標記為未經執行驗證",
            null: "。目前無法確認這個模型能不能執行程式",
          }[String(r.data.codeExecution) as "true" | "false" | "null"];
          setMsg({ ok: true, text: `測試通過，已儲存。之後的評分都會用這個模型${note}` });
        });
      }}
    >
      <div>
        <label htmlFor="grading-model" className="label">
          選擇模型
        </label>
        <select
          id="grading-model"
          className="input"
          value={value}
          disabled={pending}
          onChange={(e) => {
            setValue(e.target.value);
            setMsg(null);
          }}
        >
          <option value="">系統預設（{defaultModel}）</option>
          {missing && <option value={saved}>{saved}（目前查不到）</option>}
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}（{m.id}）
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={pending || value === (saved ?? "")}>
          {pending ? "測試模型中…" : "測試並儲存"}
        </button>
        {msg && (
          <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-good" : "text-bad"}`}>
            {msg.text}
          </p>
        )}
      </div>
    </form>
  );
}

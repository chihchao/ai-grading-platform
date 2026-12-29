"use client";

import { useId } from "react";
import { MAX_CODE_TESTS, type CodeTestCase, type CodeTestMode } from "@/lib/grading/code-test";

export type CodeTestValue = { enabled: boolean; mode: CodeTestMode; weight: number | string; cases: CodeTestCase[] };

const HINTS: Record<CodeTestMode, { input: string; expected: string; inputExample: string; expectedExample: string; note: string }> = {
  function: {
    input: "呼叫式",
    expected: "預期回傳值",
    inputExample: "sum_to_n(5)",
    expectedExample: "15",
    note: "用 Python 的寫法填寫，文字要加引號，例如 'abc'、[1, 2]。案例依序在同一個程式裡執行。",
  },
  stdin: {
    input: "輸入內容",
    expected: "預期輸出",
    inputExample: "1 2 3",
    expectedExample: "Total: 6",
    note: "輸出要完全相同，只忽略結尾的換行；input() 裡的提示文字也算輸出。",
  },
};

/** 任務表單的「執行程式輔助評分」設定（SPEC 3.6） */
export function CodeTestFields({ value, onChange }: { value: CodeTestValue; onChange: (v: CodeTestValue) => void }) {
  const uid = useId();
  const hint = HINTS[value.mode];
  const setCase = (i: number, patch: Partial<CodeTestCase>) => onChange({ ...value, cases: value.cases.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const quality = 100 - (Number(value.weight) || 0);

  return (
    <div className="space-y-3">
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={(e) => onChange({ ...value, enabled: e.target.checked, cases: value.cases.length ? value.cases : [{ input: "", expected: "" }] })}
          className="mt-0.5 size-4 accent-[var(--accent)]"
        />
        <span>
          執行程式輔助評分（Python）
          <span className="block text-xs text-ink-soft">
            實際執行學生的 .py 檔，依測試案例計算正確性，AI 只評品質。適合有固定答案的練習題；報告、圖表或多檔案專題請不要勾選。
          </span>
        </span>
      </label>

      {value.enabled && (
        <fieldset className="space-y-4 rounded-xl bg-surface-2 p-4">
          <legend className="sr-only">執行程式輔助評分設定</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={`${uid}-mode`}>題型</label>
              <select id={`${uid}-mode`} className="input" value={value.mode} onChange={(e) => onChange({ ...value, mode: e.target.value as CodeTestMode })}>
                <option value="function">函式題：呼叫函式，比較回傳值</option>
                <option value="stdin">標準輸入題：給輸入，比較輸出</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor={`${uid}-weight`}>正確性比重（%）</label>
              <input id={`${uid}-weight`} type="number" min={0} max={100} className="input" value={value.weight} onChange={(e) => onChange({ ...value, weight: e.target.value })} required />
              <p className="mt-1 text-xs text-ink-soft">其餘 {quality}% 是 AI 依評分標準評的品質。</p>
            </div>
          </div>
          <p className="text-xs text-ink-soft">
            {hint.note} 請在任務說明寫清楚{value.mode === "function" ? "函式名稱與參數" : "輸入與輸出的格式"}，並請學生只繳交一份 .py 檔。學生看不到測試案例，只看得到通過幾個。
          </p>
          <ol className="space-y-3">
            {value.cases.map((c, i) => (
              <li key={i} className="grid items-start gap-2 sm:grid-cols-[1fr_1fr_auto]">
                {(["input", "expected"] as const).map((k) => (
                  <div key={k}>
                    <label className="label" htmlFor={`${uid}-${k}-${i}`}>
                      案例 {i + 1}：{hint[k]}
                    </label>
                    <textarea
                      id={`${uid}-${k}-${i}`}
                      className="input min-h-11 font-mono text-sm"
                      rows={value.mode === "stdin" ? 2 : 1}
                      spellCheck={false}
                      value={c[k]}
                      onChange={(e) => setCase(i, { [k]: e.target.value })}
                      placeholder={k === "input" ? hint.inputExample : hint.expectedExample}
                      required={value.mode === "function"}
                    />
                  </div>
                ))}
                <button
                  type="button"
                  className="btn-ghost px-3 py-1.5 text-sm sm:mt-7"
                  disabled={value.cases.length === 1}
                  onClick={() => onChange({ ...value, cases: value.cases.filter((_, j) => j !== i) })}
                  aria-label={`刪除案例 ${i + 1}`}
                >
                  刪除
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="btn-ghost px-3 py-1.5 text-sm"
            disabled={value.cases.length >= MAX_CODE_TESTS}
            onClick={() => onChange({ ...value, cases: [...value.cases, { input: "", expected: "" }] })}
          >
            ＋ 新增案例（{value.cases.length} / {MAX_CODE_TESTS}）
          </button>
        </fieldset>
      )}
    </div>
  );
}

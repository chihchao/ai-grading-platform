import type { SubmissionRow } from "@/lib/data";
import type { CodeTestResult } from "@/lib/grading/code-test";

const STATUS = { ok: "結果不符", error: "執行錯誤", timeout: "逾時" };

/** 程式測試的結果（SPEC 3.6）。逐案例內容只有教師頁會傳入 results。 */
export function CodeTestSummary({ submission: s, results }: { submission: SubmissionRow; results?: CodeTestResult[] }) {
  if (!s.code_test_status) return null;
  if (s.code_test_status === "unverified") {
    return (
      <div className="rounded-xl bg-surface-2 p-3 text-sm leading-relaxed">
        <p className="font-medium">⚠️ 未經執行驗證</p>
        <p className="text-ink-soft">{s.code_test_note}。這次由 AI 閱讀內容評分，不因此扣分。</p>
      </div>
    );
  }
  const weight = s.code_test_weight ?? 0;
  return (
    <div className="rounded-xl bg-surface-2 p-3 text-sm leading-relaxed">
      <p className="font-medium">
        🧪 程式測試：通過 {s.code_test_passed} / {s.code_test_total} 個案例
      </p>
      {s.quality_score !== null && (
        <p className="text-ink-soft">
          正確性占 {weight}%，依通過比例計算；品質占 {100 - weight}%，AI 評 {Number(s.quality_score)} / 100。
        </p>
      )}
      {results && (
        <details className="mt-2">
          <summary className="cursor-pointer">逐案例結果（只有教師看得到）</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-xs">
              <thead className="text-ink-soft">
                <tr>
                  {["案例", "輸入", "預期", "實際", "結果"].map((h) => (
                    <th key={h} className="py-1 pr-3 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line align-top">
                {results.map((r, i) => (
                  <tr key={i}>
                    <td className="py-1 pr-3 tabular-nums">{i + 1}</td>
                    {[r.input, r.expected, r.actual || "—"].map((text, j) => (
                      <td key={j} className="py-1 pr-3">
                        <pre className="max-w-60 font-mono break-words whitespace-pre-wrap">{text}</pre>
                      </td>
                    ))}
                    <td className={`py-1 whitespace-nowrap ${r.passed ? "text-good" : "text-bad"}`}>{r.passed ? "通過" : STATUS[r.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}

"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_CODE_TEST_WEIGHT } from "@/lib/grading/code-test";
import { MarkdownInput } from "@/components/markdown-input";
import { deleteAssignment, saveAssignment, type AssignmentInput } from "@/app/actions/assignments";
import { CodeTestFields, type CodeTestValue } from "./code-test-fields";

type Initial = Omit<AssignmentInput, "courseId"> & { id: string };

const toFields = (initial: Initial | null) => ({
  title: initial?.title ?? "",
  description: initial?.description ?? "",
  rubric: initial?.rubric ?? "",
  rubricVisible: initial?.rubricVisible ?? false,
  maxScore: String(initial?.maxScore ?? 100),
  competencies: initial?.competencies ?? "",
  xpReward: String(initial?.xpReward ?? 100),
  difficulty: String(initial?.difficulty ?? 1),
  questType: initial?.questType ?? "main",
  isActive: initial?.isActive ?? true,
  discussionEnabled: initial?.discussionEnabled ?? true,
  codeTest: (initial?.codeTest ?? { enabled: false, mode: "function", weight: DEFAULT_CODE_TEST_WEIGHT, cases: [] }) as CodeTestValue,
});

export function AssignmentForm({ courseId, initial }: { courseId: string; initial: Initial | null }) {
  const router = useRouter();
  // 離開的頁面會留在文件裡，欄位 id 要各自不同，標籤才不會對到別頁的欄位
  const uid = useId();
  const [v, setV] = useState(() => toFields(initial));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setV({ ...v, [k]: e.target.value });

  return (
    <form
      className="card space-y-4 p-6"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await saveAssignment({ ...v, id: initial?.id, courseId, questType: v.questType as "main" | "side" });
          if (!r.ok) return setError(r.error);
          if (!initial) setV(toFields(null)); // Next.js 會保留離開頁面的狀態，不清空的話下次新增會看到上一個任務
          router.push(`/courses/${courseId}/manage`);
        });
      }}
    >
      <div>
        <label className="label" htmlFor={`${uid}-title`}>任務標題</label>
        <input id={`${uid}-title`} className="input" value={v.title} onChange={set("title")} maxLength={200} required />
      </div>
      <MarkdownInput id={`${uid}-description`} label="任務說明（學生看得到）" className="min-h-28" value={v.description} onChange={(description) => setV({ ...v, description })} />
      <MarkdownInput id={`${uid}-rubric`} label="評分標準（AI 依此評分）" className="min-h-36" value={v.rubric} onChange={(rubric) => setV({ ...v, rubric })} required placeholder={"例如：\n1. 正確說明概念（40 分）\n2. 舉出生活中的例子（30 分）\n3. 文字清楚、有條理（30 分）"} />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={v.rubricVisible} onChange={(e) => setV({ ...v, rubricVisible: e.target.checked })} className="mt-0.5 size-4 accent-[var(--accent)]" />
        <span>
          讓學生看到評分標準
          <span className="block text-xs text-ink-soft">不勾選時，任務頁不會顯示評分標準；但 AI 的評分理由仍可能提到其中的內容。</span>
        </span>
      </label>
      <CodeTestFields value={v.codeTest} onChange={(codeTest) => setV({ ...v, codeTest })} />
      <div>
        <label className="label" htmlFor={`${uid}-competencies`}>培養的能力（每行一項「能力名稱: 權重」，權重 1–10，可省略）</label>
        <textarea id={`${uid}-competencies`} className="input min-h-24 font-mono text-sm" value={v.competencies} onChange={set("competencies")} placeholder={"邏輯思考: 3\n創意表達: 2\n溝通合作"} />
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <div>
          <label className="label" htmlFor={`${uid}-maxScore`}>滿分</label>
          <input id={`${uid}-maxScore`} type="number" min={1} max={1000} className="input" value={v.maxScore} onChange={set("maxScore")} required />
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-xpReward`}>滿分可得 XP</label>
          <input id={`${uid}-xpReward`} type="number" min={0} max={10000} className="input" value={v.xpReward} onChange={set("xpReward")} required />
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-difficulty`}>難度（1–5 星）</label>
          <select id={`${uid}-difficulty`} className="input" value={v.difficulty} onChange={set("difficulty")}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>{"★".repeat(n)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-questType`}>任務類型</label>
          <select id={`${uid}-questType`} className="input" value={v.questType} onChange={set("questType")}>
            <option value="main">主線任務</option>
            <option value="side">支線任務</option>
          </select>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} className="size-4 accent-[var(--accent)]" />
        開放繳交
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={v.discussionEnabled} onChange={(e) => setV({ ...v, discussionEnabled: e.target.checked })} className="mt-0.5 size-4 accent-[var(--accent)]" />
        <span>
          開放在公會討論
          <span className="block text-xs text-ink-soft">關閉後學生看不到這個任務的討論，適合考試用途。</span>
        </span>
      </label>

      {error && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{error}</p>}

      <div className="flex flex-wrap gap-3">
        <button className="btn-primary px-6" disabled={pending}>{pending ? "儲存中…" : "儲存任務"}</button>
        {initial && (
          <button
            type="button"
            className="btn-danger ml-auto"
            disabled={pending}
            onClick={() => {
              if (!window.confirm("確定刪除這個任務？")) return;
              start(async () => {
                const r = await deleteAssignment(courseId, initial.id);
                if (r.ok) router.push(`/courses/${courseId}/manage`);
                else setError(r.error);
              });
            }}
          >
            刪除任務
          </button>
        )}
      </div>
    </form>
  );
}

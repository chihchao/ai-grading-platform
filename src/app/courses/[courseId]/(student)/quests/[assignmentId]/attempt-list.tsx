import { toRpgAttempt, type SubmissionRow } from "@/lib/data";
import { countedAttempts } from "@/lib/rpg";
import { formatBytes } from "@/lib/files";
import { effectiveScore } from "@/lib/score";
import { StatusChip } from "@/components/status-chip";
import { CodeTestSummary } from "@/components/code-test-summary";
import type { CodeTestResult } from "@/lib/grading/code-test";
import { AnswerText } from "@/components/answer-text";
import { Markdown } from "@/components/markdown";
import { FileLink } from "@/components/file-link";

type FileRow = { submission_id: string; storage_path: string; original_name: string; size_bytes: number };

export function AttemptList({
  submissions,
  files,
  maxScore,
  isTeacher,
  title = "冒險紀錄",
  testResults,
}: {
  submissions: SubmissionRow[];
  files: FileRow[];
  maxScore: number;
  isTeacher: boolean;
  title?: string;
  /** 逐案例的測試結果，以繳交編號為鍵；只在教師頁提供 */
  testResults?: Record<string, CodeTestResult[]>;
}) {
  if (submissions.length === 0) return null;
  // 與 RPG 計分同一套規則：最高分，同分取較晚
  const best = countedAttempts(submissions.filter((s) => s.status === "GRADED").map(toRpgAttempt)).values().next().value;

  return (
    <section>
      <h2 className="heading mb-3 text-xl">{title}</h2>
      <ol className="space-y-4">
        {submissions.map((s) => {
          const myFiles = files.filter((f) => f.submission_id === s.id);
          return (
            <li key={s.id} className="card p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="heading text-lg">第 {s.attempt_number} 次</span>
                <StatusChip status={s.status} />
                {best?.id === s.id && <span className="chip bg-accent-soft text-gold">採計成績</span>}
                <span className="ml-auto text-xs text-ink-soft">{new Date(s.submitted_at).toLocaleString("zh-TW")}</span>
              </div>

              {s.status === "GRADED" && (
                <div className="mt-3 space-y-3">
                  <p className="heading text-3xl text-accent">
                    {effectiveScore(s)} <span className="text-base text-ink-soft">/ {maxScore} 分</span>
                    <span className="ml-3 text-base text-good">+{s.xp_earned ?? 0} XP</span>
                  </p>
                  {s.teacher_score !== null && (
                    <div className="rounded-xl bg-info-soft p-3 text-sm leading-relaxed">
                      <p className="font-medium">
                        ✏️ 教師改分{s.ai_score !== null && <span className="font-normal text-ink-soft">（AI 原評 {Number(s.ai_score)} 分）</span>}
                      </p>
                      {s.teacher_comment && <Markdown text={s.teacher_comment} className="mt-1" />}
                    </div>
                  )}
                  <CodeTestSummary submission={s} results={testResults?.[s.id]} />
                  {s.mentor_comment && (
                    <blockquote className="flex gap-2 rounded-xl bg-accent-soft/60 p-3 text-sm leading-relaxed">
                      <span aria-hidden>🧙</span>
                      <Markdown text={s.mentor_comment} className="min-w-0 flex-1" />
                    </blockquote>
                  )}
                  {s.ai_feedback && (
                    <div>
                      <h3 className="font-medium">回饋與建議</h3>
                      <Markdown text={s.ai_feedback} className="mt-1 text-sm leading-relaxed" />
                    </div>
                  )}
                  {s.ai_reasoning && (
                    <details className="rounded-xl bg-surface-2 p-3">
                      <summary className="cursor-pointer text-sm font-medium">評分理由</summary>
                      <Markdown text={s.ai_reasoning} className="mt-2 text-sm leading-relaxed" />
                    </details>
                  )}
                  {s.competency_results.length > 0 && (
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {s.competency_results.map((c) => (
                        <li key={c.name} className="rounded-xl border border-line p-3 text-sm">
                          <div className="flex justify-between">
                            <span className="font-medium">{c.name}</span>
                            <span className="tabular-nums text-info">{c.rating}</span>
                          </div>
                          {c.comment && <Markdown text={c.comment} className="mt-1 text-ink-soft" />}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {(s.status === "PENDING" || s.status === "GRADING") && (
                <p className="mt-3 text-sm text-ink-soft">AI 導師評分中，完成後會自動更新。</p>
              )}

              {s.status === "FAILED" && (
                <div className="mt-3 rounded-xl bg-bad-soft p-3 text-sm text-bad">
                  <p>{s.error_message || "評分失敗"}</p>
                  <p className="mt-1">{isTeacher ? "這次不計入成績。可以請學生重新繳交，或直接給分。" : "這次不計入成績，請重新繳交一次。"}</p>
                </div>
              )}

              {(s.text_content || myFiles.length > 0) && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm text-ink-soft">繳交的內容</summary>
                  {s.text_content && <AnswerText text={s.text_content} />}
                  {myFiles.length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm">
                      {myFiles.map((f) => (
                        <li key={f.storage_path}>
                          {s.files_deleted ? (
                            <span className="text-ink-soft line-through">{f.original_name}</span>
                          ) : (
                            <FileLink path={f.storage_path} name={f.original_name} />
                          )}{" "}
                          <span className="text-xs text-ink-soft">{formatBytes(f.size_bytes)}</span>
                        </li>
                      ))}
                      {s.files_deleted && <li className="text-xs text-ink-soft">原始檔案已刪除，只保留檔名。</li>}
                    </ul>
                  )}
                </details>
              )}
              {isTeacher && s.model_used && <p className="mt-2 text-xs text-ink-soft">模型：{s.model_used}</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

import Link from "next/link";
import type { AssignmentRow, SubmissionRow } from "@/lib/data";
import type { PlayerProfile } from "@/lib/rpg";

const stars = (n: number) => "★".repeat(n) + "☆".repeat(Math.max(0, 5 - n));

/** 任務清單：2D 課程頁與島嶼選單共用 */
export function QuestList({
  courseId,
  assignments,
  submissions,
  profile,
}: {
  courseId: string;
  assignments: AssignmentRow[];
  submissions: SubmissionRow[];
  profile: PlayerProfile;
}) {
  const grading = new Set(submissions.filter((s) => s.status === "PENDING" || s.status === "GRADING").map((s) => s.assignment_id));
  const failed = new Set(submissions.filter((s) => s.status === "FAILED").map((s) => s.assignment_id));
  const groups = [
    { key: "main", label: "⚔️ 主線任務", items: assignments.filter((a) => a.quest_type === "main") },
    { key: "side", label: "🍄 支線任務", items: assignments.filter((a) => a.quest_type === "side") },
  ];
  return (
    <section className="@container space-y-6">
      {groups.map((g) => (
        <div key={g.key}>
          <h2 className="heading mb-3 text-xl">{g.label}</h2>
          {g.items.length === 0 ? (
            <p className="card p-4 text-sm text-ink-soft">目前沒有任務。</p>
          ) : (
            <ul className="grid gap-3 @md:grid-cols-2">
              {g.items.map((a) => {
                const q = profile.quests[a.id];
                return (
                  <li key={a.id}>
                    <Link
                      href={`/courses/${courseId}/quests/${a.id}`}
                      scroll={false}
                      className={`card block h-full p-4 transition hover:-translate-y-0.5 hover:border-accent ${a.is_active ? "" : "opacity-60"}`}
                    >
                      <div className="flex items-start gap-2">
                        <p className="heading min-w-0 flex-1 text-lg leading-snug">{a.title}</p>
                        {q?.status === "perfect" ? (
                          <span className="chip bg-accent-soft text-gold">💎 滿分</span>
                        ) : q ? (
                          <span className="chip bg-good-soft text-good">✓ 完成</span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-sm text-gold" aria-label={`難度 ${a.difficulty}`}>
                        {stars(a.difficulty)}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2 text-xs text-ink-soft">
                        <span>獎勵 {a.xp_reward} XP</span>
                        {q && <span>最高 {q.score} / {Number(a.max_score)} 分</span>}
                        {!a.is_active && <span className="text-bad">已關閉繳交</span>}
                        {grading.has(a.id) && <span className="text-info">評分中…</span>}
                        {failed.has(a.id) && !grading.has(a.id) && <span className="text-bad">有評分失敗的繳交</span>}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ))}
    </section>
  );
}

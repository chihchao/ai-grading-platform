import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { getAssignments, getLeaderboard, getMyProfile, getMySubmissions } from "@/lib/data";
import { recoverAndKick } from "@/lib/grading/queue";
import { ProfileCard } from "@/components/profile-card";
import { Leaderboard } from "@/components/leaderboard";
import { PageLoading } from "@/components/page-loading";
import { NicknameEditor } from "./nickname-editor";

const stars = (n: number) => "★".repeat(n) + "☆".repeat(Math.max(0, 5 - n));

async function CourseHome({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx) notFound();
  await recoverAndKick();

  const [assignments, profile, mySubs, leaderboard] = await Promise.all([
    getAssignments(courseId),
    getMyProfile(courseId, ctx.user.id),
    getMySubmissions(courseId, ctx.user.id),
    ctx.course.leaderboard_enabled ? getLeaderboard(courseId, ctx.user.id) : Promise.resolve(null),
  ]);
  const grading = new Set(mySubs.filter((s) => s.status === "PENDING" || s.status === "GRADING").map((s) => s.assignment_id));
  const failed = new Set(mySubs.filter((s) => s.status === "FAILED").map((s) => s.assignment_id));
  const groups = [
    { key: "main", label: "⚔️ 主線任務", items: assignments.filter((a) => a.quest_type === "main") },
    { key: "side", label: "🍄 支線任務", items: assignments.filter((a) => a.quest_type === "side") },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-ink-soft">{ctx.course.term}</p>
          <h1 className="heading truncate text-3xl">{ctx.course.name}</h1>
        </div>
        {ctx.isTeacher && (
          <Link href={`/courses/${courseId}/manage`} className="btn-primary">
            教師後台
          </Link>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <section className="space-y-6">
          {groups.map((g) => (
            <div key={g.key}>
              <h2 className="heading mb-3 text-xl">{g.label}</h2>
              {g.items.length === 0 ? (
                <p className="card p-4 text-sm text-ink-soft">目前沒有任務。</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {g.items.map((a) => {
                    const q = profile.quests[a.id];
                    return (
                      <li key={a.id}>
                        <Link
                          href={`/courses/${courseId}/quests/${a.id}`}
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

        <aside className="space-y-6">
          <ProfileCard profile={profile} nickname={ctx.nickname} />
          <NicknameEditor courseId={courseId} nickname={ctx.nickname} />
          {leaderboard && <Leaderboard rows={leaderboard} />}
        </aside>
      </div>
    </div>
  );
}

export default function Page({ params }: PageProps<"/courses/[courseId]">) {
  return (
    <Suspense fallback={<PageLoading label="正在前往課程島嶼…" />}>
      <CourseHome params={params} />
    </Suspense>
  );
}

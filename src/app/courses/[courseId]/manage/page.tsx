import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { getAssignments } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { selectAll } from "@/lib/supabase/select-all";
import { PageLoading } from "@/components/page-loading";

async function AssignmentsAdmin({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx?.isTeacher) notFound();
  const assignments = await getAssignments(courseId);
  const supabase = await createClient();
  const subs = await selectAll<{ assignment_id: string; user_id: string; status: string }>((from, to) =>
    supabase
      .from("submissions")
      .select("assignment_id, user_id, status")
      .eq("course_id", courseId)
      .neq("status", "UPLOADING")
      .order("id")
      .range(from, to),
  );
  const stats = new Map<string, { students: Set<string>; failed: number; pending: number }>();
  for (const s of subs) {
    const st = stats.get(s.assignment_id) ?? { students: new Set(), failed: 0, pending: 0 };
    st.students.add(s.user_id);
    if (s.status === "FAILED") st.failed++;
    if (s.status === "PENDING" || s.status === "GRADING") st.pending++;
    stats.set(s.assignment_id, st);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center">
        <h2 className="heading text-xl">任務列表</h2>
        <Link href={`/courses/${courseId}/manage/assignments/new`} className="btn-primary ml-auto">
          ＋ 新增任務
        </Link>
      </div>
      {assignments.length === 0 ? (
        <p className="card p-8 text-center text-ink-soft">還沒有任務。新增第一個任務，學生就能在課程島嶼上接任務。</p>
      ) : (
        <ul className="card divide-y divide-line">
          {assignments.map((a) => {
            const st = stats.get(a.id);
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {a.quest_type === "main" ? "⚔️" : "🍄"} {a.title}
                  </p>
                  <p className="text-xs text-ink-soft">
                    滿分 {Number(a.max_score)} · {a.xp_reward} XP · 難度 {a.difficulty} · {st?.students.size ?? 0} 人繳交
                    {st?.pending ? ` · ${st.pending} 份評分中` : ""}
                    {st?.failed ? ` · ${st.failed} 份失敗` : ""}
                  </p>
                </div>
                {!a.is_active && <span className="chip bg-surface-2 text-ink-soft">已關閉繳交</span>}
                <Link href={`/courses/${courseId}/manage/submissions?assignment=${a.id}`} className="btn-ghost px-3 py-1.5">
                  看繳交
                </Link>
                <Link href={`/courses/${courseId}/manage/assignments/${a.id}`} className="btn-ghost px-3 py-1.5">
                  編輯
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function Page({ params }: PageProps<"/courses/[courseId]/manage">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <AssignmentsAdmin params={params} />
    </Suspense>
  );
}

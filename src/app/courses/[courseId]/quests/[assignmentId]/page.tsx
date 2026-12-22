import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { getAssignments, getMySubmissions } from "@/lib/data";
import { recoverAndKick } from "@/lib/grading/queue";
import { createClient } from "@/lib/supabase/server";
import { PageLoading } from "@/components/page-loading";
import { SubmitForm } from "./submit-form";
import { AttemptList } from "./attempt-list";

async function QuestPage({ params }: { params: Promise<{ courseId: string; assignmentId: string }> }) {
  const { courseId, assignmentId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx) notFound();
  const assignment = (await getAssignments(courseId)).find((a) => a.id === assignmentId);
  if (!assignment) notFound();
  await recoverAndKick();

  const subs = (await getMySubmissions(courseId, ctx.user.id)).filter((s) => s.assignment_id === assignmentId);
  const supabase = await createClient();
  const { data: files } = subs.length
    ? await supabase
        .from("submission_files")
        .select("submission_id, storage_path, original_name, size_bytes")
        .in("submission_id", subs.map((s) => s.id))
    : { data: [] };
  const canSubmit = (assignment.is_active || ctx.isTeacher) && !ctx.course.archived_at;
  const inFlight = subs.some((s) => s.status === "PENDING" || s.status === "GRADING");

  return (
    <div className="space-y-6">
      <Link href={`/courses/${courseId}`} className="text-sm text-ink-soft hover:text-accent">
        ← 回到 {ctx.course.name}
      </Link>

      <section className="card p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip bg-accent-soft text-accent">{assignment.quest_type === "main" ? "主線任務" : "支線任務"}</span>
          <span className="chip bg-surface-2 text-ink-soft">滿分 {Number(assignment.max_score)}</span>
          <span className="chip bg-surface-2 text-ink-soft">獎勵 {assignment.xp_reward} XP</span>
          {!assignment.is_active && <span className="chip bg-bad-soft text-bad">已關閉繳交</span>}
        </div>
        <h1 className="heading mt-3 text-3xl">{assignment.title}</h1>
        {assignment.description && (
          <div className="mt-4 whitespace-pre-wrap text-[15px] leading-relaxed">{assignment.description}</div>
        )}
        <details className="mt-4 rounded-xl bg-surface-2 p-4">
          <summary className="cursor-pointer font-medium">評分標準</summary>
          <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{assignment.rubric}</div>
        </details>
        {assignment.competencies.length > 0 && (
          <p className="mt-3 text-sm text-ink-soft">
            培養能力：{assignment.competencies.map((c) => `${c.name}（×${c.weight}）`).join("、")}
          </p>
        )}
      </section>

      {canSubmit ? (
        <SubmitForm courseId={courseId} assignmentId={assignmentId} attemptCount={subs.length} disabled={inFlight} />
      ) : (
        <p className="card p-4 text-sm text-ink-soft">這個任務目前沒有開放繳交。</p>
      )}

      <AttemptList submissions={subs} files={files ?? []} maxScore={Number(assignment.max_score)} isTeacher={ctx.isTeacher} />
    </div>
  );
}

export default function Page({ params }: PageProps<"/courses/[courseId]/quests/[assignmentId]">) {
  return (
    <Suspense fallback={<PageLoading label="正在打開任務卷軸…" />}>
      <QuestPage params={params} />
    </Suspense>
  );
}

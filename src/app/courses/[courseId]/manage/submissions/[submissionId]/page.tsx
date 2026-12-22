import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { getAssignments, SUBMISSION_COLUMNS, type SubmissionRow } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { PageLoading } from "@/components/page-loading";
import { RegradeButton } from "@/components/regrade-button";
import { AttemptList } from "@/app/courses/[courseId]/(student)/quests/[assignmentId]/attempt-list";

async function Detail({ params }: { params: Promise<{ courseId: string; submissionId: string }> }) {
  const { courseId, submissionId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx?.isTeacher) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("submissions").select(SUBMISSION_COLUMNS).eq("id", submissionId).eq("course_id", courseId).maybeSingle();
  const sub = data as SubmissionRow | null;
  if (!sub) notFound();
  const [assignments, { data: files }, { data: member }] = await Promise.all([
    getAssignments(courseId),
    supabase.from("submission_files").select("submission_id, storage_path, original_name, size_bytes").eq("submission_id", sub.id),
    supabase.from("course_members").select("nickname, profiles(email)").eq("course_id", courseId).eq("user_id", sub.user_id).maybeSingle(),
  ]);
  const assignment = assignments.find((a) => a.id === sub.assignment_id);
  const m = member as unknown as { nickname: string; profiles: { email: string } | null } | null;
  const canRegrade = (sub.status === "GRADED" || sub.status === "FAILED") && !(sub.files_deleted && (files?.length ?? 0) > 0);

  return (
    <div className="space-y-4">
      <Link href={`/courses/${courseId}/manage/submissions`} className="text-sm text-ink-soft hover:text-accent">
        ← 繳交列表
      </Link>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-ink-soft">{assignment?.title}</p>
          <h2 className="heading text-2xl">
            {m?.nickname} <span className="text-base text-ink-soft">{m?.profiles?.email}</span>
          </h2>
        </div>
        {canRegrade && (
          <RegradeButton submissionId={sub.id} confirm="重新評分會覆蓋目前的 AI 分數與回饋，確定嗎？" />
        )}
      </div>
      {sub.files_deleted && <p className="rounded-xl bg-surface-2 p-3 text-sm text-ink-soft">這門課的繳交檔案已在封存時刪除，無法重新評分。</p>}
      <AttemptList submissions={[sub]} files={files ?? []} maxScore={Number(assignment?.max_score ?? 100)} isTeacher title="繳交內容與評分" />
    </div>
  );
}

export default function Page({ params }: PageProps<"/courses/[courseId]/manage/submissions/[submissionId]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Detail params={params} />
    </Suspense>
  );
}

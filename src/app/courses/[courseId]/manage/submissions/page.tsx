import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { getAssignments, SUBMISSION_COLUMNS, type SubmissionRow } from "@/lib/data";
import { recoverAndKick } from "@/lib/grading/queue";
import { effectiveScore } from "@/lib/score";
import { createClient } from "@/lib/supabase/server";
import { StatusChip } from "@/components/status-chip";
import { PageLoading } from "@/components/page-loading";

type Filters = { assignment?: string; status?: string; tests?: string };

async function SubmissionsAdmin({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<Filters>;
}) {
  const { courseId } = await params;
  const { assignment: assignmentFilter, status: statusFilter, tests } = await searchParams;
  const ctx = await getCourseContext(courseId);
  if (!ctx?.isTeacher) notFound();
  await recoverAndKick();

  const supabase = await createClient();
  let q = supabase
    .from("submissions")
    .select(SUBMISSION_COLUMNS)
    .eq("course_id", courseId)
    .neq("status", "UPLOADING")
    .order("submitted_at", { ascending: false })
    .limit(500);
  if (assignmentFilter) q = q.eq("assignment_id", assignmentFilter);
  if (statusFilter) q = q.eq("status", statusFilter);
  const unverifiedOnly = tests === "unverified";
  if (unverifiedOnly) q = q.eq("code_test_status", "unverified");

  const [assignments, { data: subs }, { data: members }] = await Promise.all([
    getAssignments(courseId),
    q,
    supabase.from("course_members").select("user_id, nickname, role, profiles(email)").eq("course_id", courseId),
  ]);
  const rows = (subs ?? []) as SubmissionRow[];
  const asgTitle = new Map(assignments.map((a) => [a.id, a]));
  const who = new Map(
    ((members ?? []) as unknown as { user_id: string; nickname: string; profiles: { email: string } | null }[]).map((m) => [
      m.user_id,
      { nickname: m.nickname, email: m.profiles?.email ?? "" },
    ]),
  );
  const base = `/courses/${courseId}/manage/submissions`;
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { assignment: assignmentFilter, status: statusFilter, tests: unverifiedOnly ? "unverified" : undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Link href={qs({ assignment: undefined })} className={`chip py-1 ${!assignmentFilter ? "bg-accent text-accent-ink" : "bg-surface-2"}`}>
          全部任務
        </Link>
        {assignments.map((a) => (
          <Link key={a.id} href={qs({ assignment: a.id })} className={`chip py-1 ${assignmentFilter === a.id ? "bg-accent text-accent-ink" : "bg-surface-2"}`}>
            {a.title}
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        {[
          [undefined, "所有狀態"],
          ["FAILED", "評分失敗"],
          ["PENDING", "排隊中"],
          ["GRADING", "評分中"],
          ["GRADED", "已評分"],
        ].map(([v, label]) => (
          <Link key={label} href={qs({ status: v })} className={`chip py-1 ${statusFilter === v ? "bg-ink text-bg" : "bg-surface-2 text-ink-soft"}`}>
            {label}
          </Link>
        ))}
        {(unverifiedOnly || assignments.some((a) => a.code_test_enabled)) && (
          <Link
            href={qs({ tests: unverifiedOnly ? undefined : "unverified" })}
            aria-current={unverifiedOnly || undefined}
            className={`chip py-1 ${unverifiedOnly ? "bg-ink text-bg" : "bg-surface-2 text-ink-soft"}`}
          >
            ⚠️ 只看未經執行驗證
          </Link>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="card p-8 text-center text-ink-soft">沒有符合的繳交。</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="bg-surface-2 text-left text-ink-soft">
              <tr>
                <th className="px-4 py-2 font-medium">學生</th>
                <th className="px-4 py-2 font-medium">任務</th>
                <th className="px-4 py-2 font-medium">次數</th>
                <th className="px-4 py-2 font-medium">狀態</th>
                <th className="px-4 py-2 text-right font-medium">分數</th>
                <th className="px-4 py-2 font-medium">繳交時間</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((s) => {
                const w = who.get(s.user_id);
                const a = asgTitle.get(s.assignment_id);
                return (
                  <tr key={s.id} className="hover:bg-surface-2/60">
                    <td className="px-4 py-2">
                      <Link href={`${base}/${s.id}`} className="font-medium text-info hover:underline">
                        {w?.nickname ?? "（已離開）"}
                      </Link>
                      <div className="text-xs text-ink-soft">{w?.email}</div>
                    </td>
                    <td className="px-4 py-2">{a?.title}</td>
                    <td className="px-4 py-2 tabular-nums">{s.attempt_number}</td>
                    <td className="px-4 py-2">
                      <StatusChip status={s.status} />
                      {s.code_test_status === "unverified" && <div className="mt-1 text-xs text-ink-soft">⚠️ 未經執行驗證</div>}
                      {s.code_test_status === "verified" && (
                        <div className="mt-1 text-xs text-ink-soft">測試 {s.code_test_passed} / {s.code_test_total}</div>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {effectiveScore(s) === null ? "—" : `${effectiveScore(s)} / ${Number(a?.max_score ?? 0)}`}
                      {s.teacher_score !== null && <div className="text-xs text-ink-soft">教師改分</div>}
                    </td>
                    <td className="px-4 py-2 text-ink-soft">{new Date(s.submitted_at).toLocaleString("zh-TW")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function Page({ params, searchParams }: PageProps<"/courses/[courseId]/manage/submissions">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <SubmissionsAdmin params={params} searchParams={searchParams as Promise<Filters>} />
    </Suspense>
  );
}

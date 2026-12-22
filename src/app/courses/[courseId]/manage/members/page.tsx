import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { getAssignments, getCoursePlayers, toRpgAssignment } from "@/lib/data";
import { computePlayerProfile } from "@/lib/rpg";
import { createClient } from "@/lib/supabase/server";
import { PageLoading } from "@/components/page-loading";
import { AddCoTeacherForm, MemberActions } from "./member-actions";

type MemberRow = {
  user_id: string;
  role: "owner" | "teacher" | "student";
  nickname: string;
  joined_at: string;
  removed_at: string | null;
  profiles: { email: string } | null;
};

async function Members({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx?.isTeacher) notFound();
  const supabase = await createClient();
  const [{ data }, assignments, players] = await Promise.all([
    supabase
      .from("course_members")
      .select("user_id, role, nickname, joined_at, removed_at, profiles(email)")
      .eq("course_id", courseId)
      .order("joined_at"),
    getAssignments(courseId),
    getCoursePlayers(courseId),
  ]);
  const members = (data ?? []) as unknown as MemberRow[];
  const rpgAsg = assignments.map(toRpgAssignment);
  const profiles = new Map(players.map((p) => [p.userId, computePlayerProfile(rpgAsg, p.attempts)]));
  const teachers = members.filter((m) => m.role !== "student");
  const students = members.filter((m) => m.role === "student");
  const isOwner = ctx.role === "owner";

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="heading text-xl">教師</h2>
        <ul className="card divide-y divide-line">
          {teachers.map((m) => (
            <li key={m.user_id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{m.profiles?.email}</p>
                <p className="text-xs text-ink-soft">{m.role === "owner" ? "建課教師" : "協同教師"}</p>
              </div>
              {isOwner && m.role === "teacher" && <MemberActions courseId={courseId} userId={m.user_id} kind="co-teacher" />}
            </li>
          ))}
        </ul>
        {isOwner ? (
          <AddCoTeacherForm courseId={courseId} />
        ) : (
          <p className="text-sm text-ink-soft">只有建課教師可以加入或移除協同教師。</p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="heading text-xl">學生（{students.filter((s) => !s.removed_at).length} 人）</h2>
        {students.length === 0 ? (
          <p className="card p-6 text-center text-ink-soft">還沒有學生加入。到「課程設定」把課程代碼發給學生。</p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="bg-surface-2 text-left text-ink-soft">
                <tr>
                  <th className="px-4 py-2 font-medium">暱稱 / email</th>
                  <th className="px-4 py-2 font-medium">等級</th>
                  <th className="px-4 py-2 text-right font-medium">XP</th>
                  <th className="px-4 py-2 text-right font-medium">徽章</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {students.map((m) => {
                  const p = profiles.get(m.user_id);
                  return (
                    <tr key={m.user_id} className={m.removed_at ? "opacity-50" : ""}>
                      <td className="px-4 py-2">
                        <p className="font-medium">{m.nickname}</p>
                        <p className="text-xs text-ink-soft">{m.profiles?.email}</p>
                      </td>
                      <td className="px-4 py-2">
                        Lv.{p?.level ?? 1} {p?.title}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">{p?.totalXp ?? 0}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{p?.badges.length ?? 0}</td>
                      <td className="px-4 py-2 text-right">
                        <MemberActions courseId={courseId} userId={m.user_id} kind={m.removed_at ? "restore" : "remove"} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-ink-soft">移出的學生繳交紀錄會保留，但不列入排行榜；恢復後重新計入。學生不能自行退出課程。</p>
      </section>
    </div>
  );
}

export default function Page({ params }: PageProps<"/courses/[courseId]/manage/members">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Members params={params} />
    </Suspense>
  );
}

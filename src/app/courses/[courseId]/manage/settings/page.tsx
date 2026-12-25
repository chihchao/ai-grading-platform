import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { selectAll } from "@/lib/supabase/select-all";
import { formatBytes } from "@/lib/files";
import { PageLoading } from "@/components/page-loading";
import { ArchivePanel, JoinCodePanel, SettingsForm } from "./panels";

const FREE_STORAGE_BYTES = 1024 ** 3; // Supabase 免費版 1GB（SPEC 1）

async function sumBytes(courseId?: string) {
  const admin = createAdminClient();
  const rows = await selectAll<{ size_bytes: number }>((from, to) => {
    const q = admin.from("submission_files").select("size_bytes, submissions!inner(files_deleted)").eq("submissions.files_deleted", false).order("id").range(from, to);
    return courseId ? q.eq("course_id", courseId) : q;
  });
  return rows.reduce((total, r) => total + r.size_bytes, 0);
}

async function Settings({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx?.isTeacher) notFound();
  const [courseBytes, platformBytes] = await Promise.all([sumBytes(courseId), sumBytes()]);
  const c = ctx.course;
  const pct = Math.min(100, (platformBytes / FREE_STORAGE_BYTES) * 100);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <JoinCodePanel courseId={courseId} code={c.join_code} enabled={c.join_enabled} archived={Boolean(c.archived_at)} />
      <SettingsForm
        courseId={courseId}
        initial={{ name: c.name, term: c.term, mentorPersona: c.mentor_persona, leaderboardEnabled: c.leaderboard_enabled, guildTalkEnabled: c.guild_talk_enabled }}
      />
      <section className="card p-5">
        <h2 className="heading text-lg">💾 儲存空間</h2>
        <p className="mt-2 text-sm">
          這門課尚未刪除的繳交檔案：<b>{formatBytes(courseBytes)}</b>
        </p>
        <p className="mt-1 text-sm">
          全平台：<b>{formatBytes(platformBytes)}</b> / 1 GB（Supabase 免費版）
        </p>
        <div className="mt-2 h-2 rounded-full bg-surface-2">
          <div className={`h-full rounded-full ${pct > 80 ? "bg-bad" : "bg-info"}`} style={{ width: `${pct}%` }} />
        </div>
        {pct > 80 && <p className="mt-2 text-sm text-bad">空間快滿了：可以封存舊課程並刪除檔案，或升級 Supabase Pro。</p>}
      </section>
      <ArchivePanel courseId={courseId} archived={Boolean(c.archived_at)} filesDeleted={Boolean(c.files_deleted_at)} />
    </div>
  );
}

export default function Page({ params }: PageProps<"/courses/[courseId]/manage/settings">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Settings params={params} />
    </Suspense>
  );
}

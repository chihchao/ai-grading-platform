import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { getAssignments, getMySubmissions, getRubric, getTalkCount, gradingSubmissions } from "@/lib/data";
import { talkHref } from "@/lib/guild-talk";
import { recoverAndKick } from "@/lib/grading/queue";
import { createClient } from "@/lib/supabase/server";
import { TrackGrading } from "@/components/grading-provider";
import { Markdown } from "@/components/markdown";
import { PanelLink } from "../../panel-link";
import { SubmitForm } from "./submit-form";
import { AttemptList } from "./attempt-list";

/** 任務說明、繳交與冒險紀錄；完整頁面與側邊面板共用 */
export async function QuestDetail({ params }: { params: Promise<{ courseId: string; assignmentId: string }> }) {
  const { courseId, assignmentId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx) notFound();
  const assignment = (await getAssignments(courseId)).find((a) => a.id === assignmentId);
  if (!assignment) notFound();
  await recoverAndKick();
  const rubric = ctx.isTeacher || assignment.rubric_visible ? await getRubric(assignmentId) : null;

  const subs = (await getMySubmissions(courseId, ctx.user.id)).filter((s) => s.assignment_id === assignmentId);
  const supabase = await createClient();
  const { data: files } = subs.length
    ? await supabase
        .from("submission_files")
        .select("submission_id, storage_path, original_name, size_bytes")
        .in("submission_id", subs.map((s) => s.id))
    : { data: [] };
  const canSubmit = (assignment.is_active || ctx.isTeacher) && !ctx.course.archived_at;
  const canDiscuss = ctx.isTeacher || (ctx.course.guild_talk_enabled && assignment.discussion_enabled);
  const talkCount = canDiscuss ? await getTalkCount(courseId, assignmentId) : 0;
  const inFlight = gradingSubmissions(subs, [assignment]);

  return (
    <div className="space-y-6">
      <TrackGrading submissions={inFlight} />
      <section className="card p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip bg-accent-soft text-accent">{assignment.quest_type === "main" ? "主線任務" : "支線任務"}</span>
          <span className="chip bg-surface-2 text-ink-soft">滿分 {Number(assignment.max_score)}</span>
          <span className="chip bg-surface-2 text-ink-soft">獎勵 {assignment.xp_reward} XP</span>
          {!assignment.is_active && <span className="chip bg-bad-soft text-bad">已關閉繳交</span>}
        </div>
        <h1 className="heading mt-3 text-3xl">{assignment.title}</h1>
        {assignment.description && (
          <Markdown text={assignment.description} className="mt-4 text-[15px] leading-relaxed" />
        )}
        {rubric && (
          <details className="mt-4 rounded-xl bg-surface-2 p-4">
            <summary className="cursor-pointer font-medium">評分標準{!assignment.rubric_visible && "（只有教師看得到）"}</summary>
            <Markdown text={rubric} className="mt-2 text-sm leading-relaxed" />
          </details>
        )}
        {assignment.competencies.length > 0 && (
          <p className="mt-3 text-sm text-ink-soft">
            培養能力：{assignment.competencies.map((c) => `${c.name}（×${c.weight}）`).join("、")}
          </p>
        )}
        {assignment.code_test_enabled && (
          <p className="mt-4 rounded-xl bg-info-soft p-3 text-sm leading-relaxed">
            🧪 這個任務會實際執行你的程式：請繳交<b>一份 .py 檔</b>（寫在文字框的程式不會執行），
            {assignment.code_test_mode === "function" ? "函式名稱與參數" : "輸入與輸出的格式"}要和任務說明一致。只能使用 Python 內建與常見的資料分析套件。
          </p>
        )}
        {canDiscuss && (
          <PanelLink href={talkHref(courseId, { quest: assignmentId })} className="btn-ghost mt-4 px-3 py-1.5">
            💬 到公會討論這個任務{talkCount > 0 && `（${talkCount}）`}
          </PanelLink>
        )}
      </section>

      {canSubmit ? (
        <SubmitForm courseId={courseId} assignmentId={assignmentId} title={assignment.title} attemptCount={subs.length} disabled={inFlight.length > 0} />
      ) : (
        <p className="card p-4 text-sm text-ink-soft">這個任務目前沒有開放繳交。</p>
      )}

      <AttemptList submissions={subs} files={files ?? []} maxScore={Number(assignment.max_score)} isTeacher={ctx.isTeacher} />
    </div>
  );
}

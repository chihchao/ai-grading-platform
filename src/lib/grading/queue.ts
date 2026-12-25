import "server-only";

import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env";
import { classifyFileName } from "@/lib/files";
import { xpForScore, type Competency } from "@/lib/rpg";
import { getGradingModel } from "@/lib/platform-settings";
import { gradeWithGemini, TransientGradingError, type GradingFile } from "./gemini";

import { STORAGE_BUCKET_PUBLIC } from "@/lib/storage-bucket";

export const STORAGE_BUCKET = STORAGE_BUCKET_PUBLIC;

/** Vercel Hobby 函式上限 300 秒；留餘裕，超過就不再領新的繳交 */
const WORKER_BUDGET_MS = 230_000;
/** 遇到 429 / 暫時性錯誤時的等待時間（指數退避，SPEC 3.3） */
const BACKOFF_MS = [2_000, 5_000, 12_000, 25_000];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type SubmissionRow = {
  id: string;
  assignment_id: string;
  course_id: string;
  user_id: string;
  text_content: string;
  auto_retry_count: number;
  files_deleted: boolean;
};

async function gradeOne(sub: SubmissionRow) {
  const db = createAdminClient();
  const [{ data: assignment }, { data: course }, { data: files }] = await Promise.all([
    db
      .from("assignments")
      .select("title, description, rubric, max_score, competencies, xp_reward")
      .eq("id", sub.assignment_id)
      .single(),
    db.from("courses").select("mentor_persona").eq("id", sub.course_id).single(),
    db
      .from("submission_files")
      .select("storage_path, original_name, mime_type")
      .eq("submission_id", sub.id)
      .order("created_at"),
  ]);
  if (!assignment || !course) throw new Error("找不到任務或課程設定");
  if (sub.files_deleted && (files?.length ?? 0) > 0) throw new Error("繳交檔案已刪除，無法評分");

  const gradingFiles: GradingFile[] = [];
  for (const f of files ?? []) {
    const { data: blob, error } = await db.storage.from(STORAGE_BUCKET).download(f.storage_path);
    if (error || !blob) throw new TransientGradingError(`讀取檔案「${f.original_name}」失敗`);
    const check = classifyFileName(f.original_name);
    gradingFiles.push({
      name: f.original_name,
      kind: check.ok ? check.kind : "text",
      mimeType: f.mime_type,
      bytes: new Uint8Array(await blob.arrayBuffer()),
    });
  }

  const maxScore = Number(assignment.max_score);
  let model: string;
  try {
    model = await getGradingModel();
  } catch (err) {
    throw new TransientGradingError(err instanceof Error ? err.message : String(err));
  }
  const result = await gradeWithGemini({
    model,
    assignment: {
      title: assignment.title,
      description: assignment.description,
      rubric: assignment.rubric,
      maxScore,
      competencies: (assignment.competencies ?? []) as Competency[],
    },
    mentorPersona: course.mentor_persona,
    textContent: sub.text_content,
    files: gradingFiles,
  });

  const hasFiles = gradingFiles.length > 0;
  const { data: saved, error } = await db
    .from("submissions")
    .update({
      status: "GRADED",
      ai_score: result.score,
      ai_reasoning: result.reasoning,
      ai_feedback: result.feedback,
      mentor_comment: result.mentorComment,
      competency_results: result.competencies,
      xp_earned: xpForScore({ maxScore, xpReward: assignment.xp_reward }, result.score),
      model_used: result.modelUsed,
      error_message: null,
      graded_at: new Date().toISOString(),
      // 和分數一起寫入：畫面從這一刻起就不再提供下載，不會有人開到刪到一半的檔案
      ...(hasFiles && { files_deleted: true, files_purge_pending: true }),
    })
    .eq("id", sub.id)
    .eq("status", "GRADING")
    .select("id");
  if (error) throw new Error(`寫入評分結果失敗：${error.message}`);
  if (hasFiles && saved?.length) await purgeFiles([sub.id]);
}

/**
 * 處理評分佇列：一次領一份，評完再領下一份，直到佇列空了、併發已滿或時間用完。
 * 多個請求可能同時跑這個函式，同時評分的數量由資料庫的 claim_next_submission 控制。
 */
export async function processQueue(): Promise<void> {
  const db = createAdminClient();
  const started = Date.now();

  while (Date.now() - started < WORKER_BUDGET_MS) {
    const { data: claimed, error } = await db.rpc("claim_next_submission", {
      p_max_concurrency: serverEnv.gradingConcurrency,
    });
    if (error) {
      console.error("[grading] claim failed", error.message);
      return;
    }
    const sub = (claimed as SubmissionRow[] | null)?.[0];
    if (!sub) return;

    let attempt = 0;
    for (;;) {
      try {
        await gradeOne(sub);
        break;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (err instanceof TransientGradingError) {
          const wait = BACKOFF_MS[attempt++];
          if (wait !== undefined && Date.now() - started + wait < WORKER_BUDGET_MS) {
            await sleep(wait);
            continue;
          }
          // 退避用完：放回佇列，晚點有人載入頁面時再處理；這次先停手，避免持續撞上額度
          await db
            .from("submissions")
            .update({ status: "PENDING", queued_at: new Date().toISOString(), error_message: message })
            .eq("id", sub.id);
          console.warn("[grading] transient error, requeued", sub.id, message);
          return;
        }
        // 一般錯誤：自動重試一次，仍失敗就標為 FAILED 並刪檔，由學生重新繳交
        const retry = sub.auto_retry_count < 1;
        const { data: updated } = await db
          .from("submissions")
          .update(
            retry
              ? { status: "PENDING", auto_retry_count: sub.auto_retry_count + 1, queued_at: new Date().toISOString() }
              : { status: "FAILED", error_message: message.slice(0, 500), files_deleted: true, files_purge_pending: true },
          )
          .eq("id", sub.id)
          .eq("status", "GRADING")
          .select("id");
        if (!retry && updated?.length) await purgeFiles([sub.id]);
        console.error("[grading] failed", sub.id, message);
        break;
      }
    }
  }
}

/**
 * 刪除已標記 files_purge_pending 的繳交在 Storage 裡的檔案，檔名等紀錄保留。
 * 失敗只記錄不拋出（評分結果已經寫入，不能因此再評一次），標記會留著，由 sweepFiles 再試。
 */
export async function purgeFiles(submissionIds: string[]) {
  if (!submissionIds.length) return;
  const db = createAdminClient();
  try {
    const { data: files, error } = await db.from("submission_files").select("storage_path").in("submission_id", submissionIds);
    if (error) throw error;
    const paths = files.map((f) => f.storage_path);
    if (paths.length) {
      const { error: rmError } = await db.storage.from(STORAGE_BUCKET).remove(paths);
      if (rmError) throw rmError;
    }
    const { error: doneError } = await db.from("submissions").update({ files_purge_pending: false }).in("id", submissionIds);
    if (doneError) throw doneError;
  } catch (err) {
    console.error("[grading] purge files failed", submissionIds.length, err instanceof Error ? err.message : err);
  }
}

/** 補刪上次沒刪成的檔案，以及評分逾時而失敗的檔案 */
async function sweepFiles() {
  const db = createAdminClient();
  const { data: pending, error } = await db.from("submissions").select("id").eq("files_purge_pending", true).limit(100);
  if (error) return console.error("[grading] list pending purges failed", error.message);
  await purgeFiles((pending ?? []).map((s) => s.id));
}

/** 刪除上傳到一半就放棄的草稿。先刪 Storage 檔案再刪紀錄，避免留下找不到主人的檔案。 */
export async function discardDrafts(filter: { assignmentId: string; userId: string } | { olderThan: Date }) {
  const db = createAdminClient();
  let q = db.from("submissions").select("id, submission_files(storage_path)").eq("status", "UPLOADING").limit(100);
  q =
    "olderThan" in filter
      ? q.lt("submitted_at", filter.olderThan.toISOString())
      : q.eq("assignment_id", filter.assignmentId).eq("user_id", filter.userId);
  const { data, error } = await q;
  if (error) return console.error("[grading] list drafts failed", error.message);
  const drafts = (data ?? []) as { id: string; submission_files: { storage_path: string }[] }[];
  if (!drafts.length) return;
  const paths = drafts.flatMap((d) => d.submission_files.map((f) => f.storage_path));
  if (paths.length) {
    const { error: rmError } = await db.storage.from(STORAGE_BUCKET).remove(paths);
    if (rmError) return console.error("[grading] remove draft files failed", rmError.message);
  }
  await db.from("submissions").delete().in("id", drafts.map((d) => d.id)).eq("status", "UPLOADING");
}

/** 回應送出後在背景處理佇列（SPEC 3.3）。在 Server Action 或 Route Handler 內呼叫。 */
export function kickQueue() {
  after(async () => {
    try {
      await processQueue();
    } catch (err) {
      console.error("[grading] worker crashed", err);
    }
  });
}

/**
 * 卡住偵測（SPEC 3.3）：載入頁面時呼叫。GRADING 超過 5 分鐘先放回佇列一次，再逾時才改為 FAILED；
 * 仍有 PENDING 就在背景重新啟動佇列。Vercel Hobby 的排程一天只能跑一次，所以不靠排程。
 */
export async function recoverAndKick() {
  const db = createAdminClient();
  const { data: pending, error } = await db.rpc("recover_stale_submissions");
  if (error) {
    console.error("[grading] recover failed", error.message);
    return;
  }
  if ((pending as number) > 0) kickQueue();
  after(async () => {
    try {
      await sweepFiles();
    } catch (err) {
      console.error("[grading] sweep files failed", err);
    }
  });
  await discardDrafts({ olderThan: new Date(Date.now() - 24 * 60 * 60 * 1000) });
}

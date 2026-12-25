"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCourseContext, requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { discardDrafts, kickQueue, STORAGE_BUCKET } from "@/lib/grading/queue";
import {
  classifyFileName,
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_TEXT_CHARS,
  safeStorageName,
  verifyFileContent,
} from "@/lib/files";
import { crystalResult } from "@/lib/crystal";
import type { ResultDiff } from "@/lib/grading/tracker";
import { computePlayerProfile, diffProfiles, xpForScore } from "@/lib/rpg";
import { getAssignments, toRpgAssignment, toRpgAttempt, SUBMISSION_COLUMNS, type SubmissionRow } from "@/lib/data";
import { dbError, fail, ok, type ActionResult } from "./result";

const prepareSchema = z.object({
  courseId: z.uuid(),
  assignmentId: z.uuid(),
  text: z.string().max(MAX_TEXT_CHARS, `文字作答最多 ${MAX_TEXT_CHARS.toLocaleString()} 字`),
  files: z
    .array(z.object({ name: z.string().min(1).max(200), size: z.number().int().positive() }))
    .max(MAX_FILES, `每次最多上傳 ${MAX_FILES} 個檔案`),
});

export type PreparedUpload = { path: string; token: string; name: string };

/**
 * 繳交第一步：檢查任務與檔案，建立繳交紀錄（UPLOADING），並簽發每個檔案的上傳網址。
 * 瀏覽器直接把檔案上傳到 Storage，不經過 Vercel 函式（SPEC 3.3）。沒有檔案時直接送出評分。
 */
export async function prepareSubmission(
  input: z.input<typeof prepareSchema>,
): Promise<ActionResult<{ submissionId: string; uploads: PreparedUpload[] }>> {
  const parsed = prepareSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { courseId, assignmentId, text, files } = parsed.data;

  const ctx = await getCourseContext(courseId);
  if (!ctx) return fail("找不到這門課程");
  if (ctx.course.archived_at) return fail("課程已封存，不能再繳交");
  if (!text.trim() && files.length === 0) return fail("請填寫作答內容，或至少上傳一個檔案");

  const supabase = await createClient();
  const { data: assignment } = await supabase
    .from("assignments")
    .select("id, type, is_active")
    .eq("id", assignmentId)
    .eq("course_id", courseId)
    .maybeSingle();
  if (!assignment || assignment.type !== "upload") return fail("找不到這個任務");
  if (!assignment.is_active && !ctx.isTeacher) return fail("這個任務目前已關閉繳交");

  const checked = files.map((f) => ({ ...f, check: classifyFileName(f.name) }));
  for (const f of checked) {
    if (!f.check.ok) return fail(f.check.reason);
    if (f.size > MAX_FILE_BYTES) return fail(`「${f.name}」超過 10MB 上限`);
  }

  const admin = createAdminClient();
  const userId = ctx.user.id;
  // 清掉自己在這個任務上傳到一半就放棄的草稿
  await discardDrafts({ assignmentId, userId });

  // 介面會停用按鈕，但伺服器也要擋，避免同時送出多份消耗 AI 額度
  const { count: inFlight } = await admin
    .from("submissions")
    .select("id", { count: "exact", head: true })
    .eq("assignment_id", assignmentId)
    .eq("user_id", userId)
    .in("status", ["PENDING", "GRADING"]);
  if ((inFlight ?? 0) > 0) return fail("上一份繳交還在評分中，完成後才能再交");

  let submissionId: string | null = null;
  for (let tries = 0; tries < 3 && !submissionId; tries++) {
    const { data: last } = await admin
      .from("submissions")
      .select("attempt_number")
      .eq("assignment_id", assignmentId)
      .eq("user_id", userId)
      .order("attempt_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    const now = new Date().toISOString();
    const { data, error } = await admin
      .from("submissions")
      .insert({
        assignment_id: assignmentId,
        course_id: courseId,
        user_id: userId,
        attempt_number: (last?.attempt_number ?? 0) + 1,
        text_content: text,
        status: files.length ? "UPLOADING" : "PENDING",
        queued_at: files.length ? null : now,
      })
      .select("id")
      .single();
    if (data) submissionId = data.id;
    else if (error?.code !== "23505") return fail("建立繳交紀錄失敗，請稍後再試");
  }
  if (!submissionId) return fail("建立繳交紀錄失敗，請稍後再試");

  if (!files.length) {
    kickQueue();
    return ok({ submissionId, uploads: [] });
  }

  const uploads: PreparedUpload[] = [];
  const fileRows = [];
  for (const [i, f] of checked.entries()) {
    const path = `${courseId}/${userId}/${submissionId}/${safeStorageName(f.name, i)}`;
    const { data, error } = await admin.storage.from(STORAGE_BUCKET).createSignedUploadUrl(path);
    if (error || !data) {
      await admin.from("submissions").delete().eq("id", submissionId);
      return fail("無法建立上傳網址，請稍後再試");
    }
    uploads.push({ path, token: data.token, name: f.name });
    fileRows.push({
      submission_id: submissionId,
      course_id: courseId,
      user_id: userId,
      storage_path: path,
      original_name: f.name,
      mime_type: f.check.ok ? f.check.mimeType : "application/octet-stream",
      size_bytes: f.size,
    });
  }
  const { error: filesError } = await admin.from("submission_files").insert(fileRows);
  if (filesError) {
    await admin.from("submissions").delete().eq("id", submissionId);
    return fail("建立繳交紀錄失敗，請稍後再試");
  }
  return ok({ submissionId, uploads });
}

/**
 * 繳交第二步：檔案都上傳後，伺服器以實際內容再驗一次（不只看副檔名），通過才排入評分。
 */
export async function finalizeSubmission(submissionId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(submissionId).success) return fail("繳交紀錄不存在");
  const user = await requireUser();
  const admin = createAdminClient();
  const { data: sub } = await admin
    .from("submissions")
    .select("id, user_id, status")
    .eq("id", submissionId)
    .maybeSingle();
  if (!sub || sub.user_id !== user.id) return fail("繳交紀錄不存在");
  if (sub.status !== "UPLOADING") return ok();

  const { data: files, error: filesError } = await admin
    .from("submission_files")
    .select("id, storage_path, original_name")
    .eq("submission_id", submissionId);

  // 讀不到檔案清單時不能放行，否則會跳過內容檢查
  if (filesError || !files?.length) return fail("讀取檔案紀錄失敗，請重新繳交");

  const rejectAll = async (reason: string) => {
    const paths = files.map((f) => f.storage_path);
    if (paths.length) await admin.storage.from(STORAGE_BUCKET).remove(paths);
    await admin.from("submissions").delete().eq("id", submissionId);
    return fail(reason);
  };

  for (const f of files) {
    const { data: blob, error } = await admin.storage.from(STORAGE_BUCKET).download(f.storage_path);
    if (error || !blob) return rejectAll(`「${f.original_name}」沒有上傳成功，請重新繳交`);
    if (blob.size > MAX_FILE_BYTES) return rejectAll(`「${f.original_name}」超過 10MB 上限`);
    const byName = classifyFileName(f.original_name);
    if (!byName.ok) return rejectAll(byName.reason);
    const head = new Uint8Array(await blob.slice(0, 64 * 1024).arrayBuffer());
    const byContent = verifyFileContent(byName.kind, byName.mimeType, head);
    if (!byContent.ok) return rejectAll(`「${f.original_name}」${byContent.reason}`);
    await admin
      .from("submission_files")
      .update({ mime_type: byContent.mimeType, size_bytes: blob.size })
      .eq("id", f.id);
  }

  await admin
    .from("submissions")
    .update({ status: "PENDING", queued_at: new Date().toISOString() })
    .eq("id", submissionId)
    .eq("status", "UPLOADING");
  kickQueue();
  return ok();
}

/** 改分共用的檢查：只有該課程教師可以改，回傳繳交與任務的計分設定 */
async function loadForTeacher(submissionId: string) {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: sub } = await supabase
    .from("submissions")
    .select("id, course_id, status, ai_score, graded_at, assignments(max_score, xp_reward)")
    .eq("id", submissionId)
    .maybeSingle();
  if (!sub) return null;
  const ctx = await getCourseContext(sub.course_id);
  const assignment = sub.assignments as unknown as { max_score: number; xp_reward: number } | null;
  if (!ctx?.isTeacher || !assignment) return null;
  return {
    user,
    sub,
    scoring: { maxScore: Number(assignment.max_score), xpReward: assignment.xp_reward },
  };
}

const teacherScoreSchema = z.object({
  submissionId: z.uuid("繳交紀錄不存在"),
  score: z.number("請輸入分數").min(0, "分數不能小於 0"),
  comment: z.string().trim().max(2000, "說明最多 2,000 字"),
});

/** 教師手動改分（SPEC 3.5）：已評分或評分失敗的繳交都可以；AI 原分數保留 */
export async function setTeacherScore(input: z.input<typeof teacherScoreSchema>): Promise<ActionResult> {
  const parsed = teacherScoreSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { submissionId, comment } = parsed.data;
  const score = Math.round(parsed.data.score * 10) / 10;
  const loaded = await loadForTeacher(submissionId);
  if (!loaded) return fail("找不到繳交紀錄，或權限不足");
  const { user, sub, scoring } = loaded;
  if (score > scoring.maxScore) return fail(`分數不能超過滿分 ${scoring.maxScore} 分`);
  if (sub.status !== "GRADED" && sub.status !== "FAILED") return fail("這份繳交正在評分中，完成後才能改分");

  const now = new Date().toISOString();
  const { data: saved, error } = await createAdminClient()
    .from("submissions")
    .update({
      status: "GRADED",
      teacher_score: score,
      teacher_comment: comment,
      teacher_graded_by: user.id,
      teacher_graded_at: now,
      xp_earned: xpForScore(scoring, score),
      error_message: null,
      graded_at: sub.status === "GRADED" ? sub.graded_at : now,
    })
    .eq("id", submissionId)
    .eq("status", sub.status)
    .select("id");
  if (error) return fail(dbError(error));
  if (!saved.length) return fail("這份繳交的狀態剛剛變了，請重新整理後再試");
  refresh();
  return ok();
}

/** 還原成 AI 分數；AI 沒有評出分數的繳交不能還原 */
export async function clearTeacherScore(submissionId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(submissionId).success) return fail("繳交紀錄不存在");
  const loaded = await loadForTeacher(submissionId);
  if (!loaded) return fail("找不到繳交紀錄，或權限不足");
  const { sub, scoring } = loaded;
  if (sub.status !== "GRADED" || sub.ai_score === null) return fail("這份繳交沒有 AI 分數可以還原");
  const { error } = await createAdminClient()
    .from("submissions")
    .update({
      teacher_score: null,
      teacher_comment: "",
      teacher_graded_by: null,
      teacher_graded_at: null,
      xp_earned: xpForScore(scoring, Number(sub.ai_score)),
    })
    .eq("id", submissionId)
    .eq("status", "GRADED");
  if (error) return fail(dbError(error));
  refresh();
  return ok();
}

/** Realtime 連不上時的備援：查詢單筆繳交的最新狀態（受 RLS 限制） */
export async function getSubmission(submissionId: string): Promise<SubmissionRow | null> {
  if (!z.uuid().safeParse(submissionId).success) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("submissions").select(SUBMISSION_COLUMNS).eq("id", submissionId).maybeSingle();
  return (data as SubmissionRow | null) ?? null;
}

/** 結算畫面：這次評分前後的 XP、等級、能力值、新徽章與水晶晶面圖 */
export async function getResultDiff(submissionId: string): Promise<ActionResult<ResultDiff>> {
  const user = await requireUser();
  const sub = await getSubmission(submissionId);
  if (!sub || sub.user_id !== user.id || sub.status !== "GRADED") return fail("找不到評分結果");
  const supabase = await createClient();
  const [assignments, { data: graded }] = await Promise.all([
    getAssignments(sub.course_id),
    supabase
      .from("submissions")
      .select("id, assignment_id, attempt_number, ai_score, teacher_score, competency_results")
      .eq("course_id", sub.course_id)
      .eq("user_id", user.id)
      .eq("status", "GRADED"),
  ]);
  const rpgAssignments = assignments.map(toRpgAssignment);
  const all = (graded ?? []).map(toRpgAttempt);
  const before = computePlayerProfile(rpgAssignments, all.filter((a) => a.id !== submissionId));
  const after = computePlayerProfile(rpgAssignments, all);
  const assignment = assignments.find((a) => a.id === sub.assignment_id);
  const crystal = assignment ? crystalResult(toRpgAssignment(assignment), assignment.quest_type, all, submissionId) : null;
  return ok({ ...diffProfiles(before, after), crystal });
}

/** 下載自己或（教師）學生的繳交檔案：簽名網址 10 分鐘有效，受 Storage RLS 限制 */
export async function getFileUrl(path: string): Promise<ActionResult<{ url: string }>> {
  const supabase = await createClient();
  const { data: file } = await supabase.from("submission_files").select("storage_path").eq("storage_path", path).maybeSingle();
  if (!file) return fail("找不到檔案");
  const { data, error } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrl(path, 600);
  if (error || !data) return fail("檔案已刪除或無法讀取");
  return ok({ url: data.signedUrl });
}

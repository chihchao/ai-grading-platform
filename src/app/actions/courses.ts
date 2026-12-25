"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCourseContext, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { selectAll } from "@/lib/supabase/select-all";
import { STORAGE_BUCKET } from "@/lib/grading/queue";
import { dbError, fail, ok, type ActionResult } from "./result";

const uuid = z.uuid();

export async function createCourse(input: { name: string; term: string }): Promise<ActionResult<{ courseId: string }>> {
  const user = await requireUser();
  if (!user.isTeacher) return fail("只有教師名單上的人可以建立課程");
  const parsed = z
    .object({ name: z.string().trim().min(1, "請輸入課程名稱").max(100), term: z.string().trim().max(50) })
    .safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_course", { p_name: parsed.data.name, p_term: parsed.data.term });
  if (error) return fail(dbError(error));
  return ok({ courseId: data as string });
}

export async function joinCourse(code: string): Promise<ActionResult<{ courseId: string }>> {
  await requireUser();
  const cleaned = String(code ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{6,8}$/.test(cleaned)) return fail("課程代碼是 6 到 8 碼英數字");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_course", { p_code: cleaned });
  if (error) return fail(dbError(error, "加入課程失敗"));
  return ok({ courseId: data as string });
}

export async function setNickname(courseId: string, nickname: string): Promise<ActionResult> {
  if (!uuid.safeParse(courseId).success) return fail("課程不存在");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_nickname", { p_course_id: courseId, p_nickname: nickname });
  if (error) return fail(dbError(error));
  refresh();
  return ok();
}

async function requireCourseTeacher(courseId: string) {
  if (!uuid.safeParse(courseId).success) return null;
  const ctx = await getCourseContext(courseId);
  return ctx?.isTeacher ? ctx : null;
}

export async function updateCourseSettings(
  courseId: string,
  input: { name: string; term: string; mentorPersona: string; leaderboardEnabled: boolean; guildTalkEnabled: boolean },
): Promise<ActionResult> {
  if (!(await requireCourseTeacher(courseId))) return fail("權限不足");
  const parsed = z
    .object({
      name: z.string().trim().min(1, "請輸入課程名稱").max(100),
      term: z.string().trim().max(50),
      mentorPersona: z.string().trim().max(300, "導師人設最多 300 字"),
      leaderboardEnabled: z.boolean(),
      guildTalkEnabled: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase
    .from("courses")
    .update({
      name: parsed.data.name,
      term: parsed.data.term,
      mentor_persona: parsed.data.mentorPersona || "一位睿智、幽默又溫暖的老魔法師導師，稱呼學生為「年輕的冒險者」",
      leaderboard_enabled: parsed.data.leaderboardEnabled,
      guild_talk_enabled: parsed.data.guildTalkEnabled,
    })
    .eq("id", courseId);
  if (error) return fail(dbError(error));
  refresh();
  return ok();
}

export async function setJoinEnabled(courseId: string, enabled: boolean): Promise<ActionResult> {
  if (!(await requireCourseTeacher(courseId))) return fail("權限不足");
  const supabase = await createClient();
  const { error } = await supabase.from("courses").update({ join_enabled: enabled }).eq("id", courseId);
  if (error) return fail(dbError(error));
  refresh();
  return ok();
}

export async function regenerateJoinCode(courseId: string): Promise<ActionResult<{ code: string }>> {
  if (!(await requireCourseTeacher(courseId))) return fail("權限不足");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("regenerate_join_code", { p_course_id: courseId });
  if (error) return fail(dbError(error));
  refresh();
  return ok({ code: data as string });
}

export async function addCoTeacher(courseId: string, email: string): Promise<ActionResult> {
  if (!uuid.safeParse(courseId).success) return fail("課程不存在");
  const parsed = z.email("請輸入正確的 email").safeParse(String(email ?? "").trim());
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_co_teacher", { p_course_id: courseId, p_email: parsed.data });
  if (error) return fail(dbError(error));
  refresh();
  return ok();
}

export async function removeCoTeacher(courseId: string, userId: string): Promise<ActionResult> {
  if (!uuid.safeParse(courseId).success || !uuid.safeParse(userId).success) return fail("資料不正確");
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_co_teacher", { p_course_id: courseId, p_user_id: userId });
  if (error) return fail(dbError(error));
  refresh();
  return ok();
}

export async function setStudentRemoved(courseId: string, userId: string, removed: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(courseId).success || !uuid.safeParse(userId).success) return fail("資料不正確");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_student_removed", {
    p_course_id: courseId,
    p_user_id: userId,
    p_removed: removed,
  });
  if (error) return fail(dbError(error));
  refresh();
  return ok();
}

/** 封存 / 解除封存；封存時可選擇刪除所有繳交檔案（SPEC 3.3、5.1） */
export async function setArchived(courseId: string, archived: boolean, deleteFiles = false): Promise<ActionResult> {
  const ctx = await requireCourseTeacher(courseId);
  if (!ctx) return fail("權限不足");
  const supabase = await createClient();
  const { error } = await supabase
    .from("courses")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", courseId);
  if (error) return fail(dbError(error));

  if (archived && deleteFiles) {
    const result = await deleteCourseFiles(courseId);
    if (!result.ok) return result;
  }
  refresh();
  return ok();
}

async function deleteCourseFiles(courseId: string): Promise<ActionResult> {
  const admin = createAdminClient();
  let paths: string[];
  try {
    const files = await selectAll<{ storage_path: string }>((from, to) =>
      admin.from("submission_files").select("storage_path").eq("course_id", courseId).order("id").range(from, to),
    );
    paths = files.map((f) => f.storage_path);
  } catch {
    return fail("讀取檔案清單失敗");
  }
  for (let i = 0; i < paths.length; i += 500) {
    const { error: rmError } = await admin.storage.from(STORAGE_BUCKET).remove(paths.slice(i, i + 500));
    if (rmError) return fail("刪除部分檔案失敗，請再試一次");
  }
  await admin.from("submissions").update({ files_deleted: true, files_purge_pending: false }).eq("course_id", courseId);
  await admin.from("courses").update({ files_deleted_at: new Date().toISOString() }).eq("id", courseId);
  return ok();
}

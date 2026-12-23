"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCourseContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbError, fail, ok, type ActionResult } from "./result";

const schema = z.object({
  id: z.uuid().optional(),
  courseId: z.uuid(),
  title: z.string().trim().min(1, "請填寫公告標題").max(200),
  body: z.string().trim().max(20000, "公告內容最多 20,000 字"),
  pinned: z.boolean(),
  /** 空字串代表不連到任務 */
  assignmentId: z.union([z.uuid(), z.literal("")]),
});

export type AnnouncementInput = z.input<typeof schema>;

export async function saveAnnouncement(input: AnnouncementInput): Promise<ActionResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const v = parsed.data;
  const ctx = await getCourseContext(v.courseId);
  if (!ctx?.isTeacher) return fail("權限不足");

  const row = { title: v.title, body: v.body, pinned: v.pinned, assignment_id: v.assignmentId || null };
  const supabase = await createClient();
  if (v.id) {
    const { data, error } = await supabase
      .from("announcements")
      .update({ ...row, updated_at: new Date().toISOString() })
      .eq("id", v.id)
      .eq("course_id", v.courseId)
      .select("id");
    if (error) return fail(dbError(error));
    if (!data.length) return fail("這則公告已經被刪除");
  } else {
    const { error } = await supabase.from("announcements").insert({ ...row, course_id: v.courseId, created_by: ctx.user.id });
    if (error) return fail(dbError(error));
  }
  refresh();
  return ok();
}

export async function deleteAnnouncement(courseId: string, id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(courseId).success || !z.uuid().safeParse(id).success) return fail("資料不正確");
  const ctx = await getCourseContext(courseId);
  if (!ctx?.isTeacher) return fail("權限不足");
  const supabase = await createClient();
  const { error } = await supabase.from("announcements").delete().eq("id", id).eq("course_id", courseId);
  if (error) return fail(dbError(error));
  refresh();
  return ok();
}

/** until 是畫面上最新一則的發布時間；之後才發布的仍算未讀 */
export async function markAnnouncementsRead(courseId: string, until: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(courseId).success || !z.iso.datetime({ offset: true }).safeParse(until).success) return fail("資料不正確");
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_announcements_read", { p_course_id: courseId, p_until: until });
  if (error) return fail(dbError(error));
  refresh();
  return ok();
}

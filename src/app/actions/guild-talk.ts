"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbError, fail, ok, type ActionResult } from "./result";

// 權限全部由資料庫函式檢查（交流的資料表不開放直接讀寫），這裡只檢查格式。

const uuid = z.uuid();
const postSchema = z.object({
  title: z.string().trim().min(1, "請填寫標題").max(200, "標題最多 200 字"),
  body: z.string().trim().max(20000, "內容最多 20,000 字"),
  /** 空字串代表不連到任務 */
  assignmentId: z.union([uuid, z.literal("")]),
});
const replySchema = z.string().trim().min(1, "請填寫回覆內容").max(20000, "回覆最多 20,000 字");

export type TalkPostInput = z.input<typeof postSchema>;

async function call(fn: string, args: Record<string, unknown>, id: string): Promise<ActionResult<unknown>> {
  if (!uuid.safeParse(id).success) return fail("資料不正確");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(fn, args);
  return error ? fail(dbError(error)) : ok(data as unknown);
}

async function callAndRefresh(fn: string, args: Record<string, unknown>, id: string): Promise<ActionResult> {
  const r = await call(fn, args, id);
  if (!r.ok) return r;
  refresh();
  return ok();
}

export async function createTalkPost(courseId: string, input: TalkPostInput): Promise<ActionResult<{ id: string }>> {
  const v = postSchema.safeParse(input);
  if (!v.success) return fail(v.error.issues[0].message);
  const r = await call(
    "guild_create_post",
    { p_course_id: courseId, p_title: v.data.title, p_body: v.data.body, p_assignment_id: v.data.assignmentId || null },
    courseId,
  );
  return r.ok ? ok({ id: r.data as string }) : r;
}

export async function updateTalkPost(postId: string, input: TalkPostInput): Promise<ActionResult> {
  const v = postSchema.safeParse(input);
  if (!v.success) return fail(v.error.issues[0].message);
  return callAndRefresh(
    "guild_update_post",
    { p_post_id: postId, p_title: v.data.title, p_body: v.data.body, p_assignment_id: v.data.assignmentId || null },
    postId,
  );
}

/** 刪除後由畫面回到列表，所以不重新整理目前這一頁 */
export async function deleteTalkPost(postId: string): Promise<ActionResult> {
  const r = await call("guild_delete_post", { p_post_id: postId }, postId);
  return r.ok ? ok() : r;
}

export async function setTalkPostSolved(postId: string, solved: boolean): Promise<ActionResult> {
  return callAndRefresh("guild_set_solved", { p_post_id: postId, p_solved: solved === true }, postId);
}

const moderation = z.strictObject({ pinned: z.boolean(), locked: z.boolean(), hidden: z.boolean() }).partial();

export async function moderateTalkPost(postId: string, change: z.input<typeof moderation>): Promise<ActionResult> {
  const v = moderation.safeParse(change);
  if (!v.success) return fail("資料不正確");
  return callAndRefresh(
    "guild_moderate_post",
    { p_post_id: postId, p_pinned: v.data.pinned ?? null, p_locked: v.data.locked ?? null, p_hidden: v.data.hidden ?? null },
    postId,
  );
}

export async function createTalkReply(postId: string, body: string): Promise<ActionResult> {
  const v = replySchema.safeParse(body);
  if (!v.success) return fail(v.error.issues[0].message);
  return callAndRefresh("guild_create_reply", { p_post_id: postId, p_body: v.data }, postId);
}

export async function updateTalkReply(replyId: string, body: string): Promise<ActionResult> {
  const v = replySchema.safeParse(body);
  if (!v.success) return fail(v.error.issues[0].message);
  return callAndRefresh("guild_update_reply", { p_reply_id: replyId, p_body: v.data }, replyId);
}

export async function deleteTalkReply(replyId: string): Promise<ActionResult> {
  return callAndRefresh("guild_delete_reply", { p_reply_id: replyId }, replyId);
}

export async function hideTalkReply(replyId: string, hidden: boolean): Promise<ActionResult> {
  return callAndRefresh("guild_hide_reply", { p_reply_id: replyId, p_hidden: hidden === true }, replyId);
}

const time = z.iso.datetime({ offset: true });

export async function markTalkRead(courseId: string, until: string): Promise<ActionResult> {
  if (!time.safeParse(until).success) return fail("資料不正確");
  return callAndRefresh("guild_mark_talk_read", { p_course_id: courseId, p_until: until }, courseId);
}

export async function markTalkRepliesRead(postId: string, until: string): Promise<ActionResult> {
  if (!time.safeParse(until).success) return fail("資料不正確");
  return callAndRefresh("guild_mark_replies_read", { p_post_id: postId, p_until: until }, postId);
}

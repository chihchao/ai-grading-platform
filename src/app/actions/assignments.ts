"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCourseContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { codeTestSchema } from "@/lib/grading/code-test";
import { parseCompetencies } from "@/lib/rpg";
import { dbError, fail, ok, type ActionResult } from "./result";

const schema = z.object({
  id: z.uuid().optional(),
  courseId: z.uuid(),
  title: z.string().trim().min(1, "請填寫任務標題").max(200),
  description: z.string().trim().max(20000),
  rubric: z.string().trim().min(1, "請填寫評分標準").max(20000),
  rubricVisible: z.boolean(),
  maxScore: z.coerce.number().min(1).max(1000),
  competencies: z.string().max(5000),
  xpReward: z.coerce.number().int().min(0).max(10000),
  difficulty: z.coerce.number().int().min(1).max(5),
  questType: z.enum(["main", "side"]),
  isActive: z.boolean(),
  discussionEnabled: z.boolean(),
  codeTest: codeTestSchema,
});

export type AssignmentInput = z.input<typeof schema>;

/** 第一階段只開放上傳型任務；測驗型在第三階段加入 */
export async function saveAssignment(input: AssignmentInput): Promise<ActionResult<{ id: string }>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const v = parsed.data;
  const ctx = await getCourseContext(v.courseId);
  if (!ctx?.isTeacher) return fail("權限不足");

  const row = {
    course_id: v.courseId,
    type: "upload" as const,
    title: v.title,
    description: v.description,
    rubric: v.rubric,
    rubric_visible: v.rubricVisible,
    max_score: v.maxScore,
    competencies: parseCompetencies(v.competencies),
    xp_reward: v.xpReward,
    difficulty: v.difficulty,
    quest_type: v.questType,
    is_active: v.isActive,
    discussion_enabled: v.discussionEnabled,
    code_test_enabled: v.codeTest.enabled,
    code_test_mode: v.codeTest.mode,
    code_test_weight: v.codeTest.weight,
    code_tests: v.codeTest.cases,
    updated_at: new Date().toISOString(),
  };
  const supabase = await createClient();
  if (v.id) {
    const { error } = await supabase.from("assignments").update(row).eq("id", v.id).eq("course_id", v.courseId);
    if (error) return fail(dbError(error));
    refresh();
    return ok({ id: v.id });
  }
  const { data, error } = await supabase
    .from("assignments")
    .insert({ ...row, created_by: ctx.user.id })
    .select("id")
    .single();
  if (error || !data) return fail(dbError(error));
  refresh();
  return ok({ id: data.id });
}

export async function deleteAssignment(courseId: string, id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(courseId).success || !z.uuid().safeParse(id).success) return fail("資料不正確");
  const ctx = await getCourseContext(courseId);
  if (!ctx?.isTeacher) return fail("權限不足");
  const supabase = await createClient();
  const { count } = await supabase
    .from("submissions")
    .select("id", { count: "exact", head: true })
    .eq("assignment_id", id);
  if ((count ?? 0) > 0) return fail("這個任務已經有學生繳交，不能刪除；可以改成「關閉繳交」");
  const { error } = await supabase.from("assignments").delete().eq("id", id).eq("course_id", courseId);
  if (error) return fail(dbError(error));
  refresh();
  return ok();
}

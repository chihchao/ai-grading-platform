"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbError, fail, ok, type ActionResult } from "./result";

/** 只有第一位教師（平台管理員）能增減教師（SPEC 5.1）；RLS 也會再擋一次 */
export async function addTeacher(email: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!user.isAdmin) return fail("只有平台管理員可以增減教師");
  const parsed = z.email("請輸入正確的 email").safeParse(String(email ?? "").trim().toLowerCase());
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.from("teachers").insert({ email: parsed.data, added_by: user.id });
  if (error) return fail(error.code === "23505" ? "這位教師已經在名單上" : dbError(error));
  refresh();
  return ok();
}

export async function removeTeacher(email: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!user.isAdmin) return fail("只有平台管理員可以增減教師");
  if (email.toLowerCase() === user.email.toLowerCase()) return fail("不能移除自己");
  const supabase = await createClient();
  const { error } = await supabase.from("teachers").delete().eq("email", email);
  if (error) return fail(dbError(error));
  refresh();
  return ok();
}

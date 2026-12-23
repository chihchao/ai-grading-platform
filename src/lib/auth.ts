import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { serverEnv } from "@/lib/env";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  isTeacher: boolean;
  isAdmin: boolean;
};

/** 第一位教師來自環境變數：登入後寫入教師名單並標為平台管理員（SPEC 5.1） */
async function ensureFirstTeacher(email: string, userId: string) {
  const admin = createAdminClient();
  await admin.from("teachers").upsert({ email, is_admin: true, added_by: userId }, { onConflict: "email" });
}

/** 同一次請求內只查一次；未登入回傳 null */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub || typeof claims.email !== "string") return null;

  const email = claims.email.toLowerCase();
  const [{ data: profile }, { data: teacher }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", claims.sub).maybeSingle(),
    supabase.from("teachers").select("is_admin").eq("email", email).maybeSingle(),
  ]);

  // 只有第一位教師、且名單上還沒標成管理員時才寫入，避免每次請求都寫資料庫
  const isFirst = Boolean(serverEnv.firstTeacherEmail) && email === serverEnv.firstTeacherEmail;
  if (isFirst && !teacher?.is_admin) await ensureFirstTeacher(email, claims.sub);

  return {
    id: claims.sub,
    email,
    name: profile?.display_name || email.split("@")[0],
    isTeacher: isFirst || Boolean(teacher),
    isAdmin: isFirst || Boolean(teacher?.is_admin),
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  return user;
}

export type CourseRole = "owner" | "teacher" | "student";

export type CourseContext = {
  user: CurrentUser;
  course: {
    id: string;
    name: string;
    term: string;
    join_code: string;
    join_enabled: boolean;
    archived_at: string | null;
    files_deleted_at: string | null;
    mentor_persona: string;
    leaderboard_enabled: boolean;
    guild_talk_enabled: boolean;
  };
  role: CourseRole;
  nickname: string;
  isTeacher: boolean;
};

/** 讀取課程與目前使用者的角色；看不到課程（含學生看已封存課程）時回 404 */
export const getCourseContext = cache(async (courseId: string): Promise<CourseContext | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const [{ data: course }, { data: member }] = await Promise.all([
    supabase
      .from("courses")
      .select("id, name, term, join_code, join_enabled, archived_at, files_deleted_at, mentor_persona, leaderboard_enabled, guild_talk_enabled")
      .eq("id", courseId)
      .maybeSingle(),
    supabase
      .from("course_members")
      .select("role, nickname, removed_at")
      .eq("course_id", courseId)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);
  if (!course || !member || member.removed_at) return null;
  const role = member.role as CourseRole;
  return {
    user,
    course,
    role,
    nickname: member.nickname,
    isTeacher: role === "owner" || role === "teacher",
  };
});

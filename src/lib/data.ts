import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CodeTestCase, CodeTestMode } from "@/lib/grading/code-test";
import type { TrackedSubmission } from "@/lib/grading/tracker";
import { sortAnnouncements, unreadIds, type Announcement } from "@/lib/announcements";
import { TALK_PAGE_SIZE, type TalkPost, type TalkReply } from "@/lib/guild-talk";
import { effectiveScore } from "@/lib/score";
import { toIslandQuests } from "@/lib/island/quests";
import { selectAll } from "@/lib/supabase/select-all";
import {
  computeLeaderboard,
  computePlayerProfile,
  type Competency,
  type CompetencyResult,
  type RpgAssignment,
  type RpgAttempt,
} from "@/lib/rpg";

export type AssignmentRow = {
  id: string;
  course_id: string;
  type: "upload" | "quiz";
  title: string;
  description: string;
  /** 評分標準是否給學生看；內容要用 getRubric 讀 */
  rubric_visible: boolean;
  max_score: number;
  competencies: Competency[];
  xp_reward: number;
  difficulty: number;
  quest_type: "main" | "side";
  is_active: boolean;
  discussion_enabled: boolean;
  /** 執行程式輔助評分（SPEC 3.6）；測試案例要用 getCodeTests 讀 */
  code_test_enabled: boolean;
  code_test_mode: CodeTestMode;
  code_test_weight: number;
  created_at: string;
};

export type SubmissionRow = {
  id: string;
  assignment_id: string;
  course_id: string;
  user_id: string;
  attempt_number: number;
  text_content: string;
  status: "UPLOADING" | "PENDING" | "GRADING" | "GRADED" | "FAILED";
  ai_score: number | null;
  ai_reasoning: string | null;
  ai_feedback: string | null;
  competency_results: CompetencyResult[];
  mentor_comment: string | null;
  xp_earned: number | null;
  model_used: string | null;
  error_message: string | null;
  files_deleted: boolean;
  /** null：任務沒有開啟執行程式輔助評分 */
  code_test_status: "verified" | "unverified" | null;
  code_test_note: string | null;
  code_test_passed: number | null;
  code_test_total: number | null;
  code_test_weight: number | null;
  quality_score: number | null;
  teacher_score: number | null;
  teacher_comment: string;
  teacher_graded_at: string | null;
  submitted_at: string;
  graded_at: string | null;
};

export const SUBMISSION_COLUMNS =
  "id, assignment_id, course_id, user_id, attempt_number, text_content, status, ai_score, ai_reasoning, ai_feedback, competency_results, mentor_comment, xp_earned, model_used, error_message, files_deleted, code_test_status, code_test_note, code_test_passed, code_test_total, code_test_weight, quality_score, teacher_score, teacher_comment, teacher_graded_at, submitted_at, graded_at";

export function toRpgAssignment(a: Pick<AssignmentRow, "id" | "max_score" | "xp_reward" | "is_active" | "competencies">): RpgAssignment {
  return {
    id: a.id,
    maxScore: Number(a.max_score),
    xpReward: a.xp_reward,
    isActive: a.is_active,
    competencies: a.competencies ?? [],
  };
}

export function toRpgAttempt(s: Pick<SubmissionRow, "id" | "assignment_id" | "attempt_number" | "ai_score" | "teacher_score" | "competency_results">): RpgAttempt {
  return {
    id: s.id,
    assignmentId: s.assignment_id,
    attemptNumber: s.attempt_number,
    score: effectiveScore(s),
    competencyResults: s.competency_results ?? [],
  };
}

export type CourseListItem = {
  id: string;
  name: string;
  term: string;
  archived_at: string | null;
  role: "owner" | "teacher" | "student";
};

/** 我的課程：RLS 已讓學生看不到封存課程 */
export const listMyCourses = cache(async (userId: string): Promise<CourseListItem[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("course_members")
    .select("role, removed_at, courses(id, name, term, archived_at, created_at)")
    .eq("user_id", userId)
    .is("removed_at", null);
  const rows = (data ?? []) as unknown as {
    role: CourseListItem["role"];
    courses: { id: string; name: string; term: string; archived_at: string | null; created_at: string } | null;
  }[];
  return rows
    .filter((r) => r.courses)
    .sort((a, b) => (b.courses!.created_at > a.courses!.created_at ? 1 : -1))
    .map((r) => ({ ...r.courses!, role: r.role }));
});

export const getAssignments = cache(async (courseId: string): Promise<AssignmentRow[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("assignments")
    .select("id, course_id, type, title, description, rubric_visible, max_score, competencies, xp_reward, difficulty, quest_type, is_active, discussion_enabled, code_test_enabled, code_test_mode, code_test_weight, created_at")
    .eq("course_id", courseId)
    .order("quest_type")
    .order("created_at");
  return (data ?? []) as AssignmentRow[];
});

/** 任務的評分標準；沒有公開時，學生讀到的是 null（由資料庫函式判斷） */
export async function getRubric(assignmentId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("assignment_rubric", { p_assignment_id: assignmentId });
  if (error) throw new Error(`讀取評分標準失敗：${error.message}`);
  return data as string | null;
}

/** 任務的測試案例；只有課程教師讀得到，其他人讀到的是空的 */
export async function getCodeTests(assignmentId: string): Promise<CodeTestCase[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("assignment_code_tests", { p_assignment_id: assignmentId });
  if (error) throw new Error(`讀取測試案例失敗：${error.message}`);
  return (data ?? []) as CodeTestCase[];
}

/** 課程公告（置頂在前）與我還沒看過的公告編號 */
export const getAnnouncements = cache(async (courseId: string, userId: string): Promise<{ items: Announcement[]; unread: string[] }> => {
  const supabase = await createClient();
  const [{ data }, { data: member }] = await Promise.all([
    supabase
      .from("announcements")
      .select("id, title, body, pinned, assignment_id, created_by, created_at, updated_at")
      .eq("course_id", courseId)
      .order("created_at", { ascending: false }),
    supabase.from("course_members").select("announcements_read_at").eq("course_id", courseId).eq("user_id", userId).maybeSingle(),
  ]);
  const items = sortAnnouncements((data ?? []) as Announcement[]);
  return { items, unread: unreadIds(items, member?.announcements_read_at ?? null, userId) };
});

/** 交流分頁的提示（SPEC 5.6）：回覆我的未讀數量，以及有沒有其他新文章 */
export const getTalkSummary = cache(async (courseId: string): Promise<{ unreadReplies: number; hasNew: boolean }> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("guild_talk_summary", { p_course_id: courseId }).maybeSingle<{ unread_replies: number; has_new: boolean }>();
  return { unreadReplies: data?.unread_replies ?? 0, hasNew: data?.has_new ?? false };
});

/** 一頁文章；多讀一筆用來判斷有沒有下一頁 */
export async function getTalkPosts(courseId: string, assignmentId: string | null, page: number): Promise<{ posts: TalkPost[]; hasNext: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("guild_talk_posts", {
    p_course_id: courseId,
    p_assignment_id: assignmentId,
    p_limit: TALK_PAGE_SIZE + 1,
    p_offset: (page - 1) * TALK_PAGE_SIZE,
  });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as TalkPost[];
  return { posts: rows.slice(0, TALK_PAGE_SIZE), hasNext: rows.length > TALK_PAGE_SIZE };
}

/** 一篇文章與全部回覆；看不到或不存在時回傳 null */
export async function getTalkThread(courseId: string, postId: string): Promise<{ post: TalkPost; replies: TalkReply[] } | null> {
  const supabase = await createClient();
  const [{ data: post, error }, replies] = await Promise.all([
    supabase.rpc("guild_talk_posts", { p_course_id: courseId, p_post_id: postId }).maybeSingle<TalkPost>(),
    selectAll<TalkReply>((from, to) =>
      supabase.rpc("guild_talk_replies", { p_course_id: courseId, p_post_id: postId }).order("created_at").order("id").range(from, to),
    ),
  ]);
  if (error) throw new Error(error.message);
  return post && { post, replies };
}

/** 任務面板顯示的討論數 */
export async function getTalkCount(courseId: string, assignmentId: string): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("guild_talk_count", { p_course_id: courseId, p_assignment_id: assignmentId });
  return typeof data === "number" ? data : 0;
}

export const getMySubmissions = cache(async (courseId: string, userId: string): Promise<SubmissionRow[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("submissions")
    .select(SUBMISSION_COLUMNS)
    .eq("course_id", courseId)
    .eq("user_id", userId)
    .neq("status", "UPLOADING")
    .order("submitted_at", { ascending: false });
  return (data ?? []) as SubmissionRow[];
});

/** 還在評分的繳交，交給 TrackGrading 追蹤 */
export function gradingSubmissions(submissions: SubmissionRow[], assignments: AssignmentRow[]): TrackedSubmission[] {
  const titles = new Map(assignments.map((a) => [a.id, a.title]));
  return submissions
    .filter((s) => s.status === "PENDING" || s.status === "GRADING")
    .map((s) => ({ id: s.id, courseId: s.course_id, assignmentId: s.assignment_id, title: titles.get(s.assignment_id) ?? "任務" }));
}

/** 我在這門課的 RPG 檔案（只採計已評分的繳交） */
export async function getMyProfile(courseId: string, userId: string) {
  const [assignments, subs] = await Promise.all([getAssignments(courseId), getMySubmissions(courseId, userId)]);
  const graded = subs.filter((s) => s.status === "GRADED").map(toRpgAttempt);
  return computePlayerProfile(assignments.map(toRpgAssignment), graded);
}

/** 首頁：每門課的任務建築與我的 RPG 檔案，順序與 courseIds 相同 */
export async function getCourseOverviews(courseIds: string[], userId: string) {
  if (courseIds.length === 0) return [];
  const supabase = await createClient();
  type Assignment = Pick<AssignmentRow, "id" | "course_id" | "type" | "title" | "max_score" | "competencies" | "xp_reward" | "difficulty" | "quest_type" | "is_active" | "created_at">;
  type Submission = Pick<SubmissionRow, "id" | "assignment_id" | "course_id" | "attempt_number" | "status" | "ai_score" | "teacher_score" | "competency_results">;
  const [assignments, submissions] = await Promise.all([
    selectAll<Assignment>((from, to) =>
      supabase
        .from("assignments")
        .select("id, course_id, type, title, max_score, competencies, xp_reward, difficulty, quest_type, is_active, created_at")
        .in("course_id", courseIds)
        .order("id")
        .range(from, to),
    ),
    // 教師看得到全班的繳交，所以要限定自己的
    selectAll<Submission>((from, to) =>
      supabase
        .from("submissions")
        .select("id, assignment_id, course_id, attempt_number, status, ai_score, teacher_score, competency_results")
        .in("course_id", courseIds)
        .eq("user_id", userId)
        .neq("status", "UPLOADING")
        .order("id")
        .range(from, to),
    ),
  ]);
  return courseIds.map((id) => {
    const quests = assignments.filter((a) => a.course_id === id);
    const mine = submissions.filter((s) => s.course_id === id);
    const profile = computePlayerProfile(quests.map(toRpgAssignment), mine.filter((s) => s.status === "GRADED").map(toRpgAttempt));
    return { profile, quests: toIslandQuests(quests, profile.quests, mine) };
  });
}

type GradedRow = {
  user_id: string;
  nickname: string;
  role: string;
  removed: boolean;
  assignment_id: string | null;
  attempt_number: number | null;
  /** 實際採計的分數（教師改分優先），由 course_graded_submissions 算好 */
  ai_score: number | null;
  competency_results: CompetencyResult[] | null;
};

/**
 * 課程內每位學生的已評分紀錄。跨學生的資料只在伺服器端彙整（service role），
 * 呼叫前必須已確認目前使用者是課程成員（SPEC 5.3 排行榜不直接開放讀 submissions）。
 */
export const getCoursePlayers = cache(async (courseId: string) => {
  const admin = createAdminClient();
  const rows = await selectAll<GradedRow>((from, to) =>
    admin
      .rpc("course_graded_submissions", { p_course_id: courseId })
      .order("user_id")
      .order("assignment_id")
      .order("attempt_number")
      .range(from, to),
  );
  const players = new Map<string, { userId: string; nickname: string; role: string; removed: boolean; attempts: RpgAttempt[] }>();
  for (const r of rows) {
    const p = players.get(r.user_id) ?? { userId: r.user_id, nickname: r.nickname, role: r.role, removed: r.removed, attempts: [] };
    if (r.assignment_id && r.attempt_number !== null) {
      p.attempts.push({
        id: `${r.user_id}:${r.assignment_id}:${r.attempt_number}`,
        assignmentId: r.assignment_id,
        attemptNumber: r.attempt_number,
        score: r.ai_score === null ? null : Number(r.ai_score),
        competencyResults: r.competency_results ?? [],
      });
    }
    players.set(r.user_id, p);
  }
  return [...players.values()];
});

/** 排行榜只列同課程、未被移出的學生，教師不列入（SPEC 5.2） */
export async function getLeaderboard(courseId: string, myUserId: string) {
  const [assignments, players] = await Promise.all([getAssignments(courseId), getCoursePlayers(courseId)]);
  return computeLeaderboard(
    assignments.map(toRpgAssignment),
    players.filter((p) => p.role === "student" && !p.removed),
    myUserId,
  );
}

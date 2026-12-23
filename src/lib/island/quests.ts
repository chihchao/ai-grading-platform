import type { AssignmentRow, SubmissionRow } from "@/lib/data";
import type { QuestState } from "@/lib/rpg";
import type { IslandQuest, QuestStatus } from "./layout";

/** 已拿到的成績優先於「已關閉」，學期末任務都關閉後，學生的成果仍看得到 */
function questStatus(isActive: boolean, result: QuestState | undefined, grading: boolean): QuestStatus {
  if (grading) return "grading";
  if (result) return result.status;
  return isActive ? "todo" : "closed";
}

/** 任務轉成島上的建築；依建立時間排序，新增或修改任務時既有建築不會移動 */
export function toIslandQuests(
  assignments: Pick<AssignmentRow, "id" | "title" | "type" | "quest_type" | "difficulty" | "is_active" | "created_at" | "max_score">[],
  results: Record<string, QuestState>,
  submissions: Pick<SubmissionRow, "assignment_id" | "status">[],
): IslandQuest[] {
  const grading = new Set(submissions.filter((s) => s.status === "PENDING" || s.status === "GRADING").map((s) => s.assignment_id));
  const order = (a: { created_at: string; id: string }) => `${a.created_at} ${a.id}`;
  return [...assignments]
    .sort((a, b) => (order(a) < order(b) ? -1 : 1))
    .map((a) => ({
      id: a.id,
      title: a.title,
      kind: a.type,
      line: a.quest_type,
      difficulty: a.difficulty,
      status: questStatus(a.is_active, results[a.id], grading.has(a.id)),
      mastery: Math.max(0, Math.min(1, (results[a.id]?.score ?? 0) / (Number(a.max_score) || 100))),
    }));
}

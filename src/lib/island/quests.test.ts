import { describe, expect, it } from "vitest";
import type { QuestState } from "@/lib/rpg";
import { toIslandQuests } from "./quests";

const assignment = (id: string, day: number, over: object = {}) => ({
  id,
  title: id,
  type: "upload" as const,
  quest_type: "main" as const,
  difficulty: 1,
  is_active: true,
  max_score: 100,
  created_at: `2026-12-${String(day).padStart(2, "0")}T00:00:00+00:00`,
  ...over,
});
const result = (status: QuestState["status"]): QuestState => ({ status, score: 80, xp: 80, attempts: 1 });
const statusOf = (over: object, results = {}, subs: Parameters<typeof toIslandQuests>[2] = []) =>
  toIslandQuests([assignment("a", 1, over)], results, subs)[0].status;

describe("任務轉成島嶼建築", () => {
  it("依建立時間排序，改成支線或關閉都不影響順序", () => {
    const list = [assignment("c", 3), assignment("a", 1, { quest_type: "side" }), assignment("b", 2, { is_active: false })];
    expect(toIslandQuests(list, {}, []).map((q) => q.id)).toEqual(["a", "b", "c"]);
  });

  it("狀態：評分中 > 已有成績 > 已關閉 > 待挑戰", () => {
    expect(statusOf({})).toBe("todo");
    expect(statusOf({ is_active: false })).toBe("closed");
    expect(statusOf({}, { a: result("completed") })).toBe("completed");
    expect(statusOf({ is_active: false }, { a: result("perfect") })).toBe("perfect");
    expect(statusOf({}, { a: result("perfect") }, [{ assignment_id: "a", status: "PENDING" }])).toBe("grading");
  });

  it("亮度依最高分占滿分的比例；重交評分中仍保留先前的亮度", () => {
    const masteryOf = (over: object, results = {}, subs: Parameters<typeof toIslandQuests>[2] = []) =>
      toIslandQuests([assignment("a", 1, over)], results, subs)[0].mastery;
    expect(masteryOf({})).toBe(0);
    expect(masteryOf({}, { a: result("completed") })).toBe(0.8);
    expect(masteryOf({ max_score: 160 }, { a: result("completed") })).toBe(0.5);
    expect(masteryOf({ max_score: 50 }, { a: result("perfect") })).toBe(1);
    expect(masteryOf({}, { a: result("completed") }, [{ assignment_id: "a", status: "GRADING" }])).toBe(0.8);
  });

  it("評分失敗的繳交不算評分中", () => {
    expect(statusOf({}, {}, [{ assignment_id: "a", status: "FAILED" }])).toBe("todo");
  });
});

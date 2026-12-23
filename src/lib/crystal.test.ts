import { describe, expect, it } from "vitest";
import { crystalResult } from "./crystal";
import type { RpgAssignment, RpgAttempt } from "./rpg";

const task: RpgAssignment = {
  id: "A",
  maxScore: 50,
  xpReward: 100,
  isActive: true,
  competencies: [
    { name: "邏輯", weight: 1 },
    { name: "表達", weight: 1 },
  ],
};
const attempt = (n: number, score: number, ratings: Record<string, number> = {}): RpgAttempt => ({
  id: `s${n}`,
  assignmentId: "A",
  attemptNumber: n,
  score,
  competencyResults: Object.entries(ratings).map(([name, rating]) => ({ name, rating })),
});

describe("水晶晶面圖", () => {
  it("第一次繳交沒有比較，並標出最暗的晶面", () => {
    expect(crystalResult(task, "main", [attempt(1, 30, { 表達: 40, 邏輯: 80 })], "s1")).toEqual({
      line: "main",
      perfect: false,
      countedScore: null,
      facets: [
        { name: "邏輯", rating: 80, previous: null, weakest: false },
        { name: "表達", rating: 40, previous: null, weakest: true },
      ],
    });
  });

  it("重交時和前一次比，不是和最高分或之後的比", () => {
    const all = [attempt(4, 10, { 邏輯: 1 }), attempt(1, 45, { 邏輯: 90 }), attempt(3, 40, { 邏輯: 70 }), attempt(2, 20, { 邏輯: 30 })];
    const r = crystalResult(task, "main", all, "s3")!;
    expect(r.facets).toEqual([{ name: "邏輯", rating: 70, previous: 30, weakest: false }]);
    expect(r.countedScore).toBe(45);
  });

  it("沒有能力評價時，用一個晶面呈現總分比例", () => {
    const r = crystalResult({ ...task, competencies: [] }, "side", [attempt(1, 25), attempt(2, 50)], "s2")!;
    expect(r.facets).toEqual([{ name: "整體表現", rating: 100, previous: 50, weakest: false }]);
    expect(r).toMatchObject({ perfect: true, countedScore: null });
  });

  it("忽略任務已移除的能力；各項相同時不標最暗", () => {
    const r = crystalResult(task, "main", [attempt(1, 30, { 邏輯: 60, 表達: 60, 舊能力: 5 })], "s1")!;
    expect(r.facets.map((f) => [f.name, f.weakest])).toEqual([["邏輯", false], ["表達", false]]);
  });
});

import { describe, expect, it } from "vitest";
import { effectiveScore } from "./score";

describe("採計分數", () => {
  it("沒有改分時用 AI 分數", () => expect(effectiveScore({ ai_score: 80, teacher_score: null })).toBe(80));
  it("教師改分優先，改成 0 分或比較低也算數", () => {
    expect(effectiveScore({ ai_score: 80, teacher_score: 0 })).toBe(0);
    expect(effectiveScore({ ai_score: 80, teacher_score: 60 })).toBe(60);
  });
  it("AI 評分失敗時可以只有教師分數", () => expect(effectiveScore({ ai_score: null, teacher_score: 70 })).toBe(70));
  it("都沒有時為 null", () => expect(effectiveScore({ ai_score: null, teacher_score: null })).toBeNull());
});

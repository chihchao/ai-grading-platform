import { describe, expect, it } from "vitest";
import { itemsSchema, totalScore } from "./items";

const item = (score: number, maxScore: number, name = "項目") => ({ name, comment: "說明", maxScore, score });

describe("totalScore", () => {
  it("總分是各項分數的加總，理由列出同樣的分數", () => {
    const r = totalScore([item(25, 40, "正確性"), item(0, 30, "測試"), item(10, 30, "文件")], 100);
    expect(r.score).toBe(35);
    expect(r.reasoning).toBe("1. **正確性（25 / 40 分）**：說明\n2. **測試（0 / 30 分）**：說明\n3. **文件（10 / 30 分）**：說明");
  });
  it("每項夾在 0 到該項滿分", () => expect(totalScore([item(999, 40), item(-5, 60)], 100).score).toBe(40));
  it("小數加總沒有浮點誤差", () => expect(totalScore([item(0.1, 5), item(0.2, 5)], 10).score).toBe(0.3));
  it("各項滿分合計與任務滿分不同時依比例換算並註明", () => {
    const r = totalScore([item(30, 60), item(40, 40)], 50);
    expect(r.score).toBe(35);
    expect(r.reasoning).toContain("各項合計 70 / 100 分，換算成滿分 50 分為 35 分");
  });
  it("說明中的換行不會打斷條列", () => {
    expect(totalScore([{ ...item(1, 10), comment: "甲\n\n乙" }], 10).reasoning).toBe("1. **項目（1 / 10 分）**：甲 乙");
  });
});

describe("itemsSchema", () => {
  it.each([[[]], [[item(0, 0)]], [[{ name: "a", comment: "", maxScore: 10 }]], [undefined]])("不完整的各項分數不採用：%j", (v) => {
    expect(itemsSchema.safeParse(v).success).toBe(false);
  });
});

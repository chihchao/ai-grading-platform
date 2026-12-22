import { describe, expect, it } from "vitest";
import { selectAll } from "./select-all";

const source = (n: number) => {
  const all = Array.from({ length: n }, (_, i) => i);
  return async (from: number, to: number) => ({ data: all.slice(from, to + 1), error: null });
};

describe("selectAll", () => {
  it.each([0, 999, 1000, 1001, 2500])("讀完 %i 列，不漏列也不重複", async (n) => {
    const rows = await selectAll<number>(source(n));
    expect(rows).toHaveLength(n);
    expect(new Set(rows).size).toBe(n);
  });
  it("查詢失敗時丟出錯誤，不回傳不完整的資料", async () => {
    await expect(selectAll(async () => ({ data: null, error: { message: "x" } }))).rejects.toThrow("x");
  });
});

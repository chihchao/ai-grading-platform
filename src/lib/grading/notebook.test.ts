import { describe, expect, it } from "vitest";
import { NotebookReader, omittedNote } from "./notebook";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]).toString("base64");
const out = (data: Record<string, unknown>) => ({ output_type: "display_data", data });
const nb = (...cells: object[]) => JSON.stringify({ cells });

describe("筆記本圖表", () => {
  it("依序取出圖片並在原位置留下相同的標記", () => {
    const r = new NotebookReader().read(
      nb(
        { cell_type: "code", source: ["x = 1\n", "y = 2"], outputs: [out({ "image/png": PNG, "text/plain": "<Figure>" })] },
        { cell_type: "markdown", source: "說明", attachments: { "a.jpg": { "image/jpeg": [JPEG] } } },
      ),
    );
    expect(r.images.map((i) => [i.label, i.mimeType])).toEqual([
      ["[圖 1：第 1 格的輸出]", "image/png"],
      ["[圖 2：第 2 格的附件]", "image/jpeg"],
    ]);
    expect(Buffer.from(r.images[0].bytes).toString("base64")).toBe(PNG);
    const cells = JSON.parse(r.text).cells;
    expect(cells[0].source).toEqual(["x = 1\n", "y = 2"]);
    expect(cells[0].outputs[0].data).toEqual({ "image/png": "[圖 1：第 1 格的輸出]", "text/plain": "<Figure>" });
    expect(r.text).not.toContain(PNG.slice(0, 20));
  });

  it("取出 Markdown 與 HTML 輸出裡直接內嵌的圖片", () => {
    const r = new NotebookReader().read(
      nb(
        { cell_type: "markdown", source: [`前 ![圖](data:image/png;base64,${PNG}) 後`] },
        { cell_type: "code", source: "", outputs: [out({ "text/html": [`<img src="data:image/png;base64,${PNG}">`] })] },
      ),
    );
    expect(r.images).toHaveLength(2);
    expect(JSON.parse(r.text).cells[0].source).toBe("前 ![圖]([圖 1：第 1 格]) 後");
    expect(r.text).not.toContain("base64");
  });

  it("超過張數的不送出，多份筆記本合併計算", () => {
    const reader = new NotebookReader(3);
    const two = nb({ outputs: [out({ "image/png": PNG }), out({ "image/png": PNG })] });
    expect(reader.read(two).images).toHaveLength(2);
    const second = reader.read(two);
    expect(second.images.map((i) => i.label)).toEqual(["[圖 3：第 1 格的輸出]"]);
    expect(second.text).toContain("圖 4：第 1 格的輸出，未提供給 AI：超過 3 張上限");
    expect(reader.omitted).toBe(1);
  });

  it("不支援的格式與損壞的圖片略過，不影響其他內容", () => {
    const reader = new NotebookReader();
    const r = reader.read(
      nb({
        source: "x",
        outputs: [
          out({ "image/svg+xml": "<svg/>" }),
          out({ "image/png": "AAAA" }),
          out({ "image/png": "不是編碼" }),
          out({ "image/png": PNG.slice(0, 60) }),
          out({ "image/png": PNG, "image/svg+xml": "<svg/>" }),
        ],
      }),
    );
    expect(r.images).toHaveLength(1);
    expect(reader.omitted).toBe(4);
    expect(r.text).toContain("格式不支援");
    expect(r.text).toContain("圖片損壞");
    expect(r.text).toContain("同一張圖的其他格式");
  });

  it("壞掉的 JSON 與舊版格式也不留長串編碼", () => {
    const long = "QUJD".repeat(1000);
    expect(new NotebookReader().read(`{"cells": [ "${long}`).text).toBe('{"cells": [ "[已略過內嵌資料]');
    expect(new NotebookReader().read(JSON.stringify({ worksheets: [{ png: long.replace(/(.{76})/g, "$1\n") }] })).text).not.toContain("QUJDQUJD");
    expect(new NotebookReader().read("null").images).toEqual([]);
    expect(new NotebookReader().read(nb({ outputs: null }, { source: 3 })).images).toEqual([]);
  });

  it("沒有圖被略過時不加附註", () => {
    expect(omittedNote(0)).toBe("");
    expect(omittedNote(2)).toContain("2 張圖沒有納入評分");
  });
});

import { describe, expect, it } from "vitest";
import { classifyFileName, safeStorageName, sanitizeIpynb, verifyFileContent } from "./files";

const bytes = (...xs: number[]) => new Uint8Array(xs);
const text = (s: string) => new TextEncoder().encode(s);

describe("副檔名白名單", () => {
  it.each(["report.pdf", "photo.JPG", "a.png", "b.webp", "main.py", "nb.ipynb", "notes.md"])("%s 接受", (n) => {
    expect(classifyFileName(n).ok).toBe(true);
  });

  it("Office 檔拒收並提示另存 PDF", () => {
    const r = classifyFileName("期末報告.docx");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain("另存成 PDF");
  });

  it.each(["song.mp3", "clip.mp4", "slides.pptx", "x.exe", "noext"])("%s 拒收", (n) => {
    expect(classifyFileName(n).ok).toBe(false);
  });
});

describe("以實際內容驗證", () => {
  it("真的 PDF 通過、改副檔名的檔案被擋", () => {
    expect(verifyFileContent("pdf", "application/pdf", text("%PDF-1.7 ...")).ok).toBe(true);
    expect(verifyFileContent("pdf", "application/pdf", bytes(0x50, 0x4b, 0x03, 0x04)).ok).toBe(false);
  });

  it("圖片依檔頭判斷實際格式", () => {
    const png = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0);
    const r = verifyFileContent("image", "image/jpeg", png);
    expect(r).toEqual({ ok: true, kind: "image", mimeType: "image/png" });
    expect(verifyFileContent("image", "image/png", text("not an image")).ok).toBe(false);
  });

  it("把 docx（zip）改名成 .txt 會被擋", () => {
    const zip = bytes(0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00);
    expect(verifyFileContent("text", "text/plain", zip).ok).toBe(false);
  });

  it("UTF-8 中文文字通過，即使檔頭切在字元中間", () => {
    const t = text("print('你好')");
    expect(verifyFileContent("text", "text/plain", t.slice(0, t.length - 1)).ok).toBe(true);
  });

  it("Big5 等非 UTF-8 文字被擋", () => {
    expect(verifyFileContent("text", "text/plain", bytes(0xa7, 0x41, 0xa6, 0x6e, 0x41, 0x42, 0x43, 0x44)).ok).toBe(false);
  });
});

describe("ipynb 清理", () => {
  it("移除圖片輸出、保留程式碼", () => {
    const nb = JSON.stringify({
      cells: [{ source: ["x = 1"], outputs: [{ data: { "image/png": "AAAA", "text/plain": "ok" } }] }],
    });
    const out = JSON.parse(sanitizeIpynb(nb));
    expect(out.cells[0].outputs[0].data["image/png"]).toBe("[已略過內嵌圖片]");
    expect(out.cells[0].outputs[0].data["text/plain"]).toBe("ok");
    expect(out.cells[0].source).toEqual(["x = 1"]);
  });
});

describe("儲存檔名", () => {
  it("去掉路徑符號，只留 Storage 接受的英數字", () => {
    expect(safeStorageName("../../final report.pdf", 0)).toBe("1-final_report.pdf");
    expect(safeStorageName("期末 report 報告.pdf", 1)).toBe("2-report.pdf");
  });

  it("整個檔名都是中文時改用 file", () => {
    expect(safeStorageName("期末報告.pdf", 0)).toBe("1-file.pdf");
    expect(safeStorageName("說明", 2)).toBe("3-file");
  });
});

import { describe, expect, it } from "vitest";
import { toModelOptions } from "./models";

const model = (id: string, over = {}) => ({
  name: `models/${id}`,
  displayName: id.toUpperCase(),
  supportedActions: ["generateContent"],
  inputTokenLimit: 1_048_576,
  ...over,
});

describe("評分模型清單", () => {
  it("保留一般的 Gemini 模型，沒有顯示名稱時用代號", () => {
    expect(toModelOptions([model("gemini-3.8-flash"), model("gemini-4-neon", { displayName: undefined })])).toEqual([
      { id: "gemini-3.8-flash", label: "GEMINI-3.8-FLASH" },
      { id: "gemini-4-neon", label: "gemini-4-neon" },
    ]);
  });

  it.each(["gemini-3.8-flash-tts", "gemini-3-pro-image", "gemini-nano-banana-3", "gemini-transcribe-1", "gemma-4-31b-it", "lyria-4"])(
    "排除不適合評分的 %s",
    (id) => expect(toModelOptions([model(id)])).toEqual([]),
  );

  it("排除不能產生內容或輸入上限太小的模型", () => {
    expect(toModelOptions([model("gemini-a", { supportedActions: ["embedContent"] }), model("gemini-b", { inputTokenLimit: 8192 }), {}])).toEqual([]);
  });
});

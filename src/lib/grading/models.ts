/** 評分模型清單的篩選規則（純函式，方便測試） */

export type ModelOption = { id: string; label: string };

type RawModel = { name?: string; displayName?: string; supportedActions?: string[]; inputTokenLimit?: number };

/** 要能一次讀完多份 PDF，排除輸入上限太小的模型 */
const MIN_INPUT_TOKENS = 1_000_000;
/** 用途不是「讀作業、寫評語」的模型：語音、圖片生成、轉錄、操作電腦、機器人等 */
const SPECIAL_PURPOSE = /(tts|image|banana|transcribe|customtools|computer-use|robotics|omni|audio|live|embedding)/;

export const MODEL_ID_PATTERN = /^[a-z0-9][a-z0-9.-]{0,99}$/;

export function toModelOptions(models: RawModel[]): ModelOption[] {
  const out: ModelOption[] = [];
  for (const m of models) {
    const id = (m.name ?? "").replace(/^models\//, "");
    if (!id.startsWith("gemini-") || !MODEL_ID_PATTERN.test(id) || SPECIAL_PURPOSE.test(id)) continue;
    if (!m.supportedActions?.includes("generateContent")) continue;
    if ((m.inputTokenLimit ?? 0) < MIN_INPUT_TOKENS) continue;
    out.push({ id, label: m.displayName || id });
  }
  return out;
}

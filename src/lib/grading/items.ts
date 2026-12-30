/**
 * 各項分數（SPEC 3.3）：AI 只給各評分項目的分數，總分與評分理由由平台產生，兩者才不會對不起來。
 */
import { z } from "zod";

export const itemsSchema = z
  .array(z.object({ name: z.string(), comment: z.string().catch(""), maxScore: z.number().min(0), score: z.number() }))
  .refine((items) => items.some((i) => i.maxScore > 0));

export type ScoreItem = z.output<typeof itemsSchema>[number];

const round = (n: number) => Math.round(n * 10) / 10;
const sum = (ns: number[]) => round(ns.reduce((a, b) => a + b, 0));

/**
 * 加總各項分數，每項夾在 0 到該項滿分。各項滿分的合計與任務滿分不同時
 * （例如評分標準寫百分比，或 AI 配分有誤）依比例換算，並在理由中註明。
 */
export function totalScore(raw: ScoreItem[], maxScore: number): { score: number; reasoning: string } {
  const items = raw.map((i) => {
    const max = round(i.maxScore);
    return { ...i, maxScore: max, score: Math.max(0, Math.min(max, round(i.score))) };
  });
  const got = sum(items.map((i) => i.score));
  const outOf = sum(items.map((i) => i.maxScore));
  const score = outOf === maxScore ? got : round((got / outOf) * maxScore);
  const lines = items.map((i, n) => `${n + 1}. **${i.name.trim()}（${i.score} / ${i.maxScore} 分）**：${i.comment.replace(/\s*\n\s*/g, " ").trim()}`);
  const note = outOf === maxScore ? "" : `\n\n> 附註：各項合計 ${got} / ${outOf} 分，換算成滿分 ${maxScore} 分為 ${score} 分。`;
  return { score, reasoning: lines.join("\n") + note };
}

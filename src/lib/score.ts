/** 實際採計的分數：教師改過就用教師的，否則用 AI 的（SPEC 3.5） */
export function effectiveScore(s: { ai_score: number | null; teacher_score: number | null }): number | null {
  const score = s.teacher_score ?? s.ai_score;
  return score === null ? null : Number(score);
}

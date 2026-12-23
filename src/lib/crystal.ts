/** 水晶淬鍊的晶面圖資料（純函式，SPEC 3.4）：一個晶面代表一項能力，並和前一次完成評分的繳交比較 */
import { countedAttempts, type RpgAssignment, type RpgAttempt } from "@/lib/rpg";

export type CrystalFacet = {
  name: string;
  /** 0–100 */
  rating: number;
  /** 前一次的評價；第一次繳交，或前一次沒有評這項能力時為 null */
  previous: number | null;
  /** 最暗的晶面：下次改進的方向 */
  weakest: boolean;
};

export type CrystalResult = {
  line: "main" | "side";
  perfect: boolean;
  facets: CrystalFacet[];
  /** 這次低於最高分時，實際採計的分數 */
  countedScore: number | null;
};

const percent = (n: number) => Math.round(Math.max(0, Math.min(100, Number(n) || 0)));

/** 只取任務目前設定中的能力；沒有能力評價時，用一個晶面呈現總分比例 */
function ratings(assignment: RpgAssignment, attempt: RpgAttempt): { name: string; rating: number }[] {
  const results = new Map(attempt.competencyResults.map((c) => [c.name, c.rating]));
  return assignment.competencies.filter((c) => results.has(c.name)).map((c) => ({ name: c.name, rating: percent(results.get(c.name)!) }));
}
const overall = (assignment: RpgAssignment, attempt: RpgAttempt) => percent(((attempt.score ?? 0) / (assignment.maxScore || 100)) * 100);

export function crystalResult(
  assignment: RpgAssignment,
  line: CrystalResult["line"],
  attempts: RpgAttempt[],
  attemptId: string,
): CrystalResult | null {
  const mine = attempts.filter((a) => a.assignmentId === assignment.id);
  const current = mine.find((a) => a.id === attemptId);
  if (!current) return null;
  const previous = mine
    .filter((a) => a.attemptNumber < current.attemptNumber)
    .reduce<RpgAttempt | null>((last, a) => (last && last.attemptNumber > a.attemptNumber ? last : a), null);

  const now = ratings(assignment, current);
  const before = new Map(previous ? ratings(assignment, previous).map((r) => [r.name, r.rating]) : []);
  const lowest = Math.min(...now.map((r) => r.rating));
  const uneven = now.some((r) => r.rating > lowest);
  const facets: CrystalFacet[] = now.length
    ? now.map((r) => ({ ...r, previous: before.get(r.name) ?? null, weakest: uneven && r.rating === lowest }))
    : [{ name: "整體表現", rating: overall(assignment, current), previous: previous && overall(assignment, previous), weakest: false }];

  const best = countedAttempts(mine).get(assignment.id)?.score ?? null;
  return {
    line,
    perfect: current.score !== null && current.score >= assignment.maxScore,
    facets,
    countedScore: best !== null && best > (current.score ?? 0) ? best : null,
  };
}

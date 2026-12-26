/**
 * RPG 遊戲化規則（純函式，移植自原專案 Rpg.gs）
 *
 * 採計原則：每份任務只採計「分數最高的一次」，同分取較晚的一次。
 * XP、等級、能力值、徽章都從已評分的紀錄即時計算，不另存數值；範圍限定在單一課程。
 */

export const STAT_SCALE = 10; // 能力值 = 權重 × rating / 100 × STAT_SCALE

export const LEVEL_TITLES = [
  { minLevel: 1, title: "見習冒險者" },
  { minLevel: 3, title: "新手冒險者" },
  { minLevel: 5, title: "熟練冒險者" },
  { minLevel: 8, title: "菁英冒險者" },
  { minLevel: 12, title: "英雄" },
  { minLevel: 16, title: "傳說勇者" },
] as const;

export type Competency = { name: string; weight: number };
export type CompetencyResult = { name: string; rating: number; comment?: string };

export type RpgAssignment = {
  id: string;
  maxScore: number;
  xpReward: number;
  isActive: boolean;
  competencies: Competency[];
};

/** 只需要已評分（GRADED）的紀錄；評分中的繳交不計入（SPEC 3.3） */
export type RpgAttempt = {
  id: string;
  assignmentId: string;
  attemptNumber: number;
  score: number | null;
  competencyResults: CompetencyResult[];
};

type BadgeContext = {
  attemptCount: number;
  perfectCount: number;
  hasComeback: boolean;
  activeCount: number;
  activeCompleted: number;
  maxStat: number;
  level: number;
};

type BadgeRule = {
  id: string;
  icon: string;
  name: string;
  desc: string;
  check: (ctx: BadgeContext) => boolean;
};

const BADGE_RULES: BadgeRule[] = [
  { id: "first_quest", icon: "🗡️", name: "初次冒險", desc: "完成第一次任務繳交", check: (c) => c.attemptCount > 0 },
  { id: "perfect", icon: "💎", name: "完美通關", desc: "任一任務拿到滿分", check: (c) => c.perfectCount > 0 },
  { id: "comeback", icon: "🔥", name: "屢敗屢戰", desc: "重新挑戰後分數進步滿分的 10% 以上", check: (c) => c.hasComeback },
  {
    id: "all_clear",
    icon: "🏰",
    name: "全勤冒險者",
    desc: "完成所有開放中的任務",
    check: (c) => c.activeCount > 0 && c.activeCompleted === c.activeCount,
  },
  { id: "specialist", icon: "📜", name: "素養專精", desc: "任一能力值達到 50", check: (c) => c.maxStat >= 50 },
  { id: "level5", icon: "⭐", name: "嶄露頭角", desc: "等級達到 5", check: (c) => c.level >= 5 },
  { id: "level10", icon: "👑", name: "名震四方", desc: "等級達到 10", check: (c) => c.level >= 10 },
];

export type Badge = Omit<BadgeRule, "check">;

export const BADGE_CATALOG: Badge[] = BADGE_RULES.map(({ id, icon, name, desc }) => ({ id, icon, name, desc }));

/**
 * 解析教師輸入的能力清單：每行「能力名稱: 權重」，權重可省略（預設 1，上限 10）。
 * 支援半形 / 全形冒號；同名能力只取第一個；去掉行首清單符號。
 */
export function parseCompetencies(text: string): Competency[] {
  const seen = new Set<string>();
  const result: Competency[] = [];
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const m = trimmed.match(/^(.+?)\s*[:：]\s*([\d.]+)\s*$/);
    let name = m ? m[1].trim() : trimmed;
    let weight = m ? Number(m[2]) : 1;
    name = name.replace(/^[-*•\d.、\s]+/, "").trim();
    if (!name || seen.has(name)) continue;
    if (Number.isNaN(weight) || weight <= 0) weight = 1;
    weight = Math.min(weight, 10);
    seen.add(name);
    result.push({ name, weight });
  }
  return result;
}

export function formatCompetencies(list: Competency[]): string {
  return list.map((c) => `${c.name}: ${c.weight}`).join("\n");
}

/** 達到第 L 級所需的累積 XP：50 × L × (L − 1) */
export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export function levelInfo(totalXp: number) {
  const xp = Math.max(0, Number(totalXp) || 0);
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  let title: string = LEVEL_TITLES[0].title;
  for (const t of LEVEL_TITLES) if (level >= t.minLevel) title = t.title;
  return {
    level,
    title,
    totalXp: xp,
    levelFloorXp: floor,
    nextLevelXp: next,
    progress: next > floor ? (xp - floor) / (next - floor) : 0,
  };
}

export function xpForScore(assignment: Pick<RpgAssignment, "maxScore" | "xpReward">, score: number | null): number {
  if (score === null || score === undefined || Number.isNaN(score)) return 0;
  const ratio = Math.max(0, Math.min(1, Number(score) / (assignment.maxScore || 100)));
  return Math.round((assignment.xpReward || 0) * ratio);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function isBetter(a: RpgAttempt, b: RpgAttempt): boolean {
  const aHas = a.score !== null && !Number.isNaN(a.score);
  const bHas = b.score !== null && !Number.isNaN(b.score);
  if (aHas !== bHas) return aHas;
  if (aHas && a.score !== b.score) return (a.score as number) > (b.score as number);
  return a.attemptNumber >= b.attemptNumber;
}

/** 每份任務採計的那一次：最高分，同分取較晚 */
export function countedAttempts(attempts: RpgAttempt[]): Map<string, RpgAttempt> {
  const map = new Map<string, RpgAttempt>();
  for (const a of attempts) {
    const cur = map.get(a.assignmentId);
    if (!cur || isBetter(a, cur)) map.set(a.assignmentId, a);
  }
  return map;
}

export type QuestState = { status: "completed" | "perfect"; score: number | null; xp: number; attempts: number };

export type PlayerProfile = ReturnType<typeof levelInfo> & {
  stats: Record<string, number>;
  quests: Record<string, QuestState>;
  badges: string[];
};

export function computePlayerProfile(assignments: RpgAssignment[], attempts: RpgAttempt[]): PlayerProfile {
  const asgMap = new Map(assignments.map((a) => [a.id, a]));
  const relevant = attempts.filter((a) => asgMap.has(a.assignmentId));
  const counted = countedAttempts(relevant);

  const byAsg = new Map<string, RpgAttempt[]>();
  for (const a of relevant) {
    const list = byAsg.get(a.assignmentId) ?? [];
    list.push(a);
    byAsg.set(a.assignmentId, list);
  }

  let totalXp = 0;
  let perfectCount = 0;
  let hasComeback = false;
  const stats: Record<string, number> = {};
  const quests: Record<string, QuestState> = {};

  for (const [asgId, list] of byAsg) {
    const a = asgMap.get(asgId)!;
    list.sort((x, y) => x.attemptNumber - y.attemptNumber);
    const best = counted.get(asgId)!;
    const score = best.score;
    const xp = xpForScore(a, score);
    totalXp += xp;

    const isPerfect = score !== null && score >= a.maxScore;
    if (isPerfect) perfectCount++;

    // 屢敗屢戰：之後任一次比第一次進步 ≥ 滿分 10%
    const first = list[0].score;
    if (first !== null) {
      for (let i = 1; i < list.length; i++) {
        const s = list[i].score;
        if (s !== null && s - first >= a.maxScore * 0.1) {
          hasComeback = true;
          break;
        }
      }
    }

    // 能力值：只採計最高分那一次，且只算任務目前設定中存在的能力
    const weights = new Map(a.competencies.map((c) => [c.name, c.weight]));
    for (const cr of best.competencyResults ?? []) {
      const w = weights.get(cr.name);
      if (w === undefined) continue;
      const rating = Math.max(0, Math.min(100, Number(cr.rating) || 0));
      stats[cr.name] = (stats[cr.name] ?? 0) + (w * rating * STAT_SCALE) / 100;
    }

    quests[asgId] = { status: isPerfect ? "perfect" : "completed", score, xp, attempts: list.length };
  }

  for (const k of Object.keys(stats)) stats[k] = round1(stats[k]);

  const lv = levelInfo(totalXp);
  const active = assignments.filter((a) => a.isActive);
  const ctx: BadgeContext = {
    attemptCount: relevant.length,
    perfectCount,
    hasComeback,
    activeCount: active.length,
    activeCompleted: active.filter((a) => quests[a.id]).length,
    maxStat: Object.values(stats).reduce((m, v) => Math.max(m, v), 0),
    level: lv.level,
  };

  return { ...lv, stats, quests, badges: BADGE_RULES.filter((b) => b.check(ctx)).map((b) => b.id) };
}

export type PlayerOverview = {
  totalXp: number;
  /** 有成績的任務數 */
  completed: number;
  /** 各課程中最高的等級；等級按課程計算，不把 XP 加起來換算（SPEC 5.2） */
  level: number;
  title: string;
  /** 最高等級是第幾個 profile；沒有課程時為 -1 */
  topIndex: number;
  stats: Record<string, number>;
  /** 徽章 id → 在幾門課拿到 */
  badges: Record<string, number>;
};

/** 首頁的跨課程總覽：同名能力相加，徽章記下在幾門課拿到 */
export function combineProfiles(profiles: PlayerProfile[]): PlayerOverview {
  const stats: Record<string, number> = {};
  const badges: Record<string, number> = {};
  let topIndex = -1;
  profiles.forEach((p, i) => {
    for (const [name, value] of Object.entries(p.stats)) stats[name] = round1((stats[name] ?? 0) + value);
    for (const id of p.badges) badges[id] = (badges[id] ?? 0) + 1;
    if (topIndex < 0 || p.totalXp > profiles[topIndex].totalXp) topIndex = i;
  });
  const { level, title } = profiles[topIndex] ?? levelInfo(0);
  return {
    totalXp: profiles.reduce((sum, p) => sum + p.totalXp, 0),
    completed: profiles.reduce((sum, p) => sum + Object.keys(p.quests).length, 0),
    level,
    title,
    topIndex,
    stats,
    badges,
  };
}

export type ProfileDiff = {
  xpDelta: number;
  levelBefore: number;
  levelAfter: number;
  titleAfter: string;
  statDeltas: { name: string; delta: number; value: number }[];
  newBadges: Badge[];
};

/** 比較評分前後的檔案，產生結算畫面所需資料 */
export function diffProfiles(before: PlayerProfile, after: PlayerProfile): ProfileDiff {
  const statDeltas: ProfileDiff["statDeltas"] = [];
  for (const [k, v] of Object.entries(after.stats)) {
    const d = round1(v - (before.stats[k] ?? 0));
    if (d !== 0) statDeltas.push({ name: k, delta: d, value: v });
  }
  for (const [k, v] of Object.entries(before.stats)) {
    if (after.stats[k] === undefined) statDeltas.push({ name: k, delta: -v, value: 0 });
  }
  const newBadges = after.badges
    .filter((id) => !before.badges.includes(id))
    .map((id) => BADGE_CATALOG.find((b) => b.id === id)!)
    .filter(Boolean);
  return {
    xpDelta: after.totalXp - before.totalXp,
    levelBefore: before.level,
    levelAfter: after.level,
    titleAfter: after.title,
    statDeltas,
    newBadges,
  };
}

export type LeaderboardRow = {
  rank: number;
  nickname: string;
  level: number;
  title: string;
  totalXp: number;
  badgeCount: number;
  isMe: boolean;
};

/** 排行榜：依總 XP 排序（同 XP 比徽章數），同 XP 同名次；只輸出暱稱 */
export function computeLeaderboard(
  assignments: RpgAssignment[],
  players: { userId: string; nickname: string; attempts: RpgAttempt[] }[],
  myUserId: string,
): LeaderboardRow[] {
  const rows = players.map((p) => {
    const prof = computePlayerProfile(assignments, p.attempts);
    return {
      userId: p.userId,
      nickname: p.nickname,
      level: prof.level,
      title: prof.title,
      totalXp: prof.totalXp,
      badgeCount: prof.badges.length,
    };
  });
  rows.sort((a, b) => b.totalXp - a.totalXp || b.badgeCount - a.badgeCount);
  let rank = 0;
  let prevXp: number | null = null;
  return rows.map((r, i) => {
    if (r.totalXp !== prevXp) {
      rank = i + 1;
      prevXp = r.totalXp;
    }
    return {
      rank,
      nickname: r.nickname,
      level: r.level,
      title: r.title,
      totalXp: r.totalXp,
      badgeCount: r.badgeCount,
      isMe: r.userId === myUserId,
    };
  });
}

import { describe, expect, it } from "vitest";
import {
  combineProfiles,
  computeLeaderboard,
  computePlayerProfile,
  countedAttempts,
  diffProfiles,
  levelInfo,
  parseCompetencies,
  type RpgAssignment,
  type RpgAttempt,
} from "./rpg";

// 移植自原專案 Rpg.gs 的 testRpgRules()，再補上排行榜的情境

describe("等級", () => {
  it.each([
    [0, 1],
    [99, 1],
    [100, 2],
    [1000, 5],
    [4500, 10],
  ])("%i XP 為 Lv%i", (xp, level) => {
    expect(levelInfo(xp).level).toBe(level);
  });

  it("Lv5 稱號為熟練冒險者", () => {
    expect(levelInfo(1000).title).toBe("熟練冒險者");
  });
});

describe("能力清單解析", () => {
  const comps = parseCompetencies("邏輯思考: 3\n創意表達：2\n- 溝通合作\n邏輯思考: 5\n\n");
  it("同名只取第一個", () => expect(comps).toHaveLength(3));
  it("半形冒號", () => expect(comps[0]).toEqual({ name: "邏輯思考", weight: 3 }));
  it("全形冒號", () => expect(comps[1]).toEqual({ name: "創意表達", weight: 2 }));
  it("省略權重預設 1、去除清單符號", () => expect(comps[2]).toEqual({ name: "溝通合作", weight: 1 }));
  it("權重上限 10", () => expect(parseCompetencies("A: 99")[0].weight).toBe(10));
});

const asg: RpgAssignment[] = [
  {
    id: "A1",
    maxScore: 100,
    xpReward: 100,
    isActive: true,
    competencies: [
      { name: "邏輯思考", weight: 3 },
      { name: "創意表達", weight: 2 },
    ],
  },
];

function attempt(id: string, n: number, score: number | null, cr: RpgAttempt["competencyResults"] = []): RpgAttempt {
  return { id, assignmentId: "A1", attemptNumber: n, score, competencyResults: cr };
}

describe("玩家檔案", () => {
  const subs = [
    attempt("s1", 1, 60, [
      { name: "邏輯思考", rating: 50 },
      { name: "創意表達", rating: 50 },
    ]),
    attempt("s2", 2, 100, [
      { name: "邏輯思考", rating: 100 },
      { name: "不存在的能力", rating: 100 },
    ]),
  ];
  const p = computePlayerProfile(asg, subs);

  it("採計最高分 XP（100）", () => expect(p.totalXp).toBe(100));
  it("能力值只採計最高分那次（邏輯思考 = 30）", () => expect(p.stats["邏輯思考"]).toBe(30));
  it("忽略任務未設定的能力", () => expect(p.stats["不存在的能力"]).toBeUndefined());
  it("採計那次未評的能力不累積", () => expect(p.stats["創意表達"]).toBeUndefined());
  it("徽章", () => {
    expect(p.badges).toEqual(expect.arrayContaining(["first_quest", "perfect", "comeback", "all_clear"]));
    expect(p.badges).not.toContain("specialist");
  });

  it("之後分數較低或未評分，仍採計最高分那次", () => {
    const worse = [
      attempt("w1", 1, 90, [{ name: "邏輯思考", rating: 80 }]),
      attempt("w2", 2, 40, [{ name: "邏輯思考", rating: 20 }]),
      attempt("w3", 3, null),
    ];
    expect(countedAttempts(worse).get("A1")?.id).toBe("w1");
    expect(computePlayerProfile(asg, worse).stats["邏輯思考"]).toBe(24);
  });

  it("同分時採計較晚的一次", () => {
    const tie = [attempt("t1", 1, 70), attempt("t2", 2, 70)];
    expect(countedAttempts(tie).get("A1")?.id).toBe("t2");
  });

  it("結算：XP 增加 100、新徽章 4 枚", () => {
    const d = diffProfiles(computePlayerProfile(asg, []), p);
    expect(d.xpDelta).toBe(100);
    expect(d.newBadges).toHaveLength(4);
  });

  it("其他課程的任務不計入", () => {
    const other = { ...attempt("x", 1, 100), assignmentId: "OTHER_COURSE" };
    expect(computePlayerProfile(asg, [other]).totalXp).toBe(0);
  });
});

describe("排行榜", () => {
  it("依 XP 排序、同 XP 同名次、標記自己", () => {
    const rows = computeLeaderboard(
      asg,
      [
        { userId: "u1", nickname: "甲", attempts: [attempt("a", 1, 50)] },
        { userId: "u2", nickname: "乙", attempts: [attempt("b", 1, 80)] },
        { userId: "u3", nickname: "丙", attempts: [attempt("c", 1, 50)] },
      ],
      "u3",
    );
    expect(rows.map((r) => [r.nickname, r.rank])).toEqual([
      ["乙", 1],
      ["甲", 2],
      ["丙", 2],
    ]);
    expect(rows.find((r) => r.isMe)?.nickname).toBe("丙");
  });
});

describe("跨課程總覽", () => {
  const course = (id: string, xpReward: number, score: number) => {
    const assignment: RpgAssignment = { id, maxScore: 100, xpReward, isActive: true, competencies: [{ name: "邏輯思考", weight: 2 }, { name: `${id} 專長`, weight: 1 }] };
    const attempt: RpgAttempt = {
      id: `${id}-1`, assignmentId: id, attemptNumber: 1, score,
      competencyResults: [{ name: "邏輯思考", rating: 80 }, { name: `${id} 專長`, rating: 50 }],
    };
    return computePlayerProfile([assignment], [attempt]);
  };

  it("同名能力相加、徽章記課程數、等級取最高的那門課", () => {
    const all = combineProfiles([course("a", 100, 90), course("b", 1000, 100)]);
    expect(all.stats).toEqual({ 邏輯思考: 32, "a 專長": 5, "b 專長": 5 });
    expect(all.badges).toMatchObject({ first_quest: 2, perfect: 1, level5: 1 });
    expect(all).toMatchObject({ totalXp: 1090, completed: 2, level: 5, topIndex: 1 });
  });

  it("沒有課程時是一級、沒有能力與徽章", () => {
    expect(combineProfiles([])).toMatchObject({ level: 1, totalXp: 0, topIndex: -1, stats: {}, badges: {} });
  });
});

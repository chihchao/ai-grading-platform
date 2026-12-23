import { describe, expect, it, vi } from "vitest";
import { avatarLook } from "./avatar-look";
import { COURSE_ISLAND_R, archipelago, assignThemes } from "./course-island";
import {
  AVATAR_R,
  GUILD,
  START,
  decorations,
  islandRadius,
  questSpots,
  slotPosition,
  walkEdge,
  type IslandQuest,
} from "./layout";
import { findPath, resolveCollisions, type Terrain } from "./pathfinding";
import { angleOf, courseShape, shapeReach } from "./shape";
import { IslandWorld } from "./world";

const quests = (n: number): IslandQuest[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `q${i}`,
    title: `任務 ${i}`,
    kind: i % 2 ? "quiz" : "upload",
    line: i % 3 ? "main" : "side",
    difficulty: 5,
    status: "todo",
    mastery: 0,
  }));
const places = (n: number) => [GUILD, ...questSpots(quests(n))];
const COURSES = ["course-a", "course-b", "course-c", "course-d"];
const shape = (n: number, course = COURSES[0]) => courseShape(course, islandRadius(n));
const terrain = (n: number, course?: string): Terrain => ({
  edge: walkEdge(shape(n, course)),
  reach: shape(n, course).reach,
  obstacles: places(n).map((s) => ({ x: s.x, z: s.z, r: s.radius })),
});

describe("島嶼配置", () => {
  it("新增任務時，既有建築的位置不變", () => {
    const before = questSpots(quests(8));
    const after = questSpots(quests(30));
    expect(after.slice(0, 8)).toEqual(before);
  });

  it("15 個任務以內島嶼大小不變，超過後變大", () => {
    expect(islandRadius(1)).toBe(islandRadius(15));
    expect(islandRadius(16)).toBeGreaterThan(islandRadius(15));
  });

  it("建築之間留有空間，石板不會壓到別的建築", () => {
    // 四種造型的占地不同，每個位置都用占地最大的來檢查
    const spots = [GUILD, ...questSpots(quests(40).map((q) => ({ ...q, kind: "quiz" as const })))];
    for (const a of spots) {
      for (const b of spots) {
        if (a === b) continue;
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.radius + b.radius);
        expect(Math.hypot(a.pad.x - b.x, a.pad.z - b.z)).toBeGreaterThan(b.radius + AVATAR_R);
      }
    }
  });
});

describe("島的形狀", () => {
  it("同一門課形狀固定，大小不同時只是等比放大，不同課不一樣", () => {
    const small = courseShape("course-a", 3);
    const large = courseShape("course-a", 9);
    expect(courseShape("course-a", 3).samples).toEqual(small.samples);
    for (const a of [-3, 0, 1, 2.5]) expect(large.at(a)).toBeCloseTo(small.at(a) * 3, 4);
    expect(courseShape("course-b", 3).samples).not.toEqual(small.samples);
  });

  it("明顯不是圓形，但不會縮進放建築的範圍", () => {
    for (let i = 0; i < 40; i++) {
      const s = courseShape(`course-${i}`, 5);
      expect(Math.min(...s.samples)).toBeCloseTo(5, 4);
      expect(Math.max(...s.samples)).toBeCloseTo(s.reach, 4);
      expect(s.reach).toBeGreaterThan(5 * 1.2);
    }
  });

  it("可以指定最內縮的岸邊朝哪個方向", () => {
    for (const cove of [-2, 0, 1.2, 4]) expect(courseShape("course-c", 5, cove).at(cove)).toBeLessThan(5.02);
  });
});

describe("裝飾", () => {
  it.each([0, 15, 30])("%i 個任務時，花木都圍在島緣，中間留空", (n) => {
    const island = shape(n);
    const items = decorations(island);
    expect(items.filter((d) => d.type === "flower").length).toBeGreaterThan(8);
    for (const d of items) {
      expect(Math.hypot(d.x, d.z)).toBeGreaterThan(walkEdge(island)(angleOf(d)));
      expect(Math.hypot(d.x, d.z)).toBeLessThan(island.at(angleOf(d)));
    }
  });
});

describe("尋路", () => {
  it.each([5, 15, 40].flatMap((n) => COURSES.map((c) => [n, c] as const)))("%i 個任務（%s）時，從公會門前都走得到每個踏板且不穿過建築", (n, course) => {
    const t = terrain(n, course);
    for (const s of places(n)) {
      const path = findPath(t, START, s.pad);
      expect(path.at(-1)).toEqual(s.pad);
      let at = START;
      for (const p of path) {
        for (let k = 0; k <= 1; k += 0.05) {
          const q = { x: at.x + (p.x - at.x) * k, z: at.z + (p.z - at.z) * k };
          const fixed = resolveCollisions(t, q);
          expect(Math.hypot(fixed.x - q.x, fixed.z - q.z)).toBeLessThan(0.05);
        }
        at = p;
      }
    }
  });

  it("會把角色推出建築並留在島上", () => {
    const t = terrain(5);
    const { x, z } = slotPosition(0);
    const out = resolveCollisions(t, { x: x + 0.1, z });
    expect(Math.hypot(out.x - x, out.z - z)).toBeGreaterThanOrEqual(t.obstacles[1].r + AVATAR_R - 1e-6);
    expect(Math.hypot(...Object.values(resolveCollisions(t, { x: 99, z: 0 })))).toBeCloseTo(t.edge(0));
  });
});

describe("角色移動", () => {
  const setup = () => {
    const world = new IslandWorld();
    world.setIsland(places(15), shape(15));
    const onEnter = vi.fn();
    world.setHandlers(onEnter, () => {});
    const run = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) world.update(1 / 60);
    };
    return { world, run, onEnter };
  };

  it("點建築會走到石板並只觸發該任務", () => {
    const { world, run, onEnter } = setup();
    for (const id of ["q14", "q3", GUILD.id, "q9"]) {
      onEnter.mockClear();
      world.walkToPlace(id);
      run(10);
      expect(world.zone).toBe(id);
      expect(onEnter.mock.calls).toEqual([[id]]);
    }
  });

  it("進島時站在公會門前，不會直接觸發任何建築", () => {
    const { world, run, onEnter } = setup();
    run(1);
    expect(world.zone).toBeNull();
    expect(onEnter).not.toHaveBeenCalled();
  });

  it("從島的另一側走到公會，鏡頭會轉到正面", () => {
    const { world, run } = setup();
    world.orbit(300, 0);
    world.walkTo({ x: 0, z: -5 });
    run(6);
    world.walkToPlace(GUILD.id);
    run(8);
    expect(world.zone).toBe(GUILD.id);
    expect(Math.cos(world.camera.theta - GUILD.rotation)).toBeGreaterThan(0.99);
  });

  it("按住方向鍵會移動並取消自動行走，放開就停", () => {
    const { world, run } = setup();
    world.walkToPlace("q14");
    world.setKey("up", true);
    run(0.3);
    expect(world.target).toBeNull();
    expect(world.player.moving).toBe(true);
    world.setKey("up", false);
    run(0.1);
    expect(world.player.moving).toBe(false);
  });
});

describe("角色外觀", () => {
  it("同一個 email（不分大小寫）外觀相同，不同人會不同", () => {
    expect(avatarLook("A@x.tw ")).toEqual(avatarLook("a@x.tw"));
    const looks = Array.from({ length: 50 }, (_, i) => JSON.stringify(avatarLook(`student${i}@x.tw`)));
    expect(new Set(looks).size).toBeGreaterThan(45);
  });
});

describe("慶祝", () => {
  it("連跳並轉向鏡頭，時間到就停", () => {
    const world = new IslandWorld();
    world.player.facing = 2;
    world.cheer(1);
    let hops = 0;
    for (let i = 0; i < 120; i++) {
      const before = world.player.jump;
      world.update(1 / 60);
      if (world.player.jump > before) hops++;
    }
    expect(hops).toBeGreaterThanOrEqual(2);
    expect(world.player.cheer).toBe(0);
    expect(world.player.jump).toBe(0);
    expect(world.player.facing).toBeCloseTo(world.camera.theta, 1);
  });

  it("玩家開始移動就停止慶祝", () => {
    const world = new IslandWorld();
    world.cheer(3);
    world.setKey("up", true);
    world.update(1 / 60);
    expect(world.player.cheer).toBe(0);
  });
});

describe("注入作品", () => {
  it("舉起作品面向水晶、只有該任務的水晶變亮，結束後都恢復", () => {
    const world = new IslandWorld();
    const spots = questSpots(quests(4));
    world.setIsland(spots, shape(4));
    const run = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) world.update(1 / 60);
    };
    world.infuse("q2");
    world.absorb(1);
    run(1);
    const toCrystal = Math.atan2(spots[2].x - world.player.x, spots[2].z - world.player.z);
    expect(Math.cos(world.player.facing - toCrystal)).toBeGreaterThan(0.99);
    expect(world.player.lift).toBeGreaterThan(0.95);
    expect(world.chargeOf("q2")).toBe(1);
    expect(world.chargeOf("q0")).toBe(0);
    world.endInfusion();
    run(2);
    expect(world.player.lift).toBeLessThan(0.05);
    expect(world.chargeOf("q2")).toBe(0);
  });
});

describe("首頁群島", () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `course-${n - i}`); // 由新到舊

  it("六門課以內主題不重複，新增課程不改變既有的島", () => {
    expect(new Set(assignThemes(ids(6))).size).toBe(6);
    for (let n = 1; n < 15; n++) expect(assignThemes(ids(n + 1)).slice(1)).toEqual(assignThemes(ids(n)));
  });

  it.each([1, 2, 5, 6, 12, 24])("%i 座島不相撞，之間留有海面", (n) => {
    for (const portrait of [true, false]) {
      const places = archipelago(assignThemes(ids(n)), portrait);
      expect(places).toHaveLength(n);
      places.forEach((a, i) =>
        places.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(shapeReach(COURSE_ISLAND_R) * 2 + 0.5)),
      );
    }
  });

  it("沒有課程時不出錯", () => {
    expect(archipelago(assignThemes([]), false)).toEqual([]);
  });
});

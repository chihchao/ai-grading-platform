/** 首頁群島的模型：六種主題建築、島體、花木與橋。建築正面朝 +z，島面高度為 0 */
import * as THREE from "three";
import { COURSE_ISLAND_R as R, type Place, type Theme } from "@/lib/island/course-island";
import { seeded } from "@/lib/island/random";
import { DIAMOND, LONG_CRYSTAL } from "./geometry";
import { blob, flowers, islandBase, tree } from "./nature";
import { TOY } from "./palette";
import { ToyKit, type V3 } from "./toy-kit";

export type Mover = { kind: "sway" | "spin" | "float"; at: V3; geometry: THREE.BufferGeometry };
export type IslandModel = { body: THREE.BufferGeometry; movers: Mover[] };

const HALF = Math.PI / 2;

// ---------- 共用小物 ----------

function person(k: ToyKit, p: V3, turn: number, shirt: string, hat = false) {
  k.at(p, turn, () => {
    for (const x of [-0.07, 0.07]) k.cyl(0.055, 0.06, 0.2, TOY.navy, [x, 0, 0]);
    k.cyl(0.11, 0.16, 0.27, shirt, [0, 0.18, 0]);
    for (const x of [-1, 1]) k.cyl(0.04, 0.045, 0.22, shirt, [x * 0.16, 0.2, 0.05], { r: [-0.6, 0, x * 0.35] });
    k.ball(0.2, TOY.skin, [0, 0.61, 0]);
    k.ball(0.215, TOY.hair, [0, 0.655, -0.035]);
    for (const x of [-0.07, 0.07]) k.ball(0.022, TOY.hair, [x, 0.58, 0.19]);
    if (hat) {
      k.cyl(0.33, 0.34, 0.05, TOY.gold, [0, 0.72, 0]);
      k.ball(0.2, TOY.gold, [0, 0.76, 0], { s: [1, 0.8, 1] });
    }
  });
}

function door(k: ToyKit, p: V3) {
  k.box(0.46, 0.68, 0.08, TOY.darkWood, p);
  k.add(new THREE.CylinderGeometry(0.36, 0.36, 0.62, 16, 1, false, 0, Math.PI), TOY.orange, [p[0], p[1] + 0.72, p[2]], { r: [0, 0, HALF], s: [0.75, 1, 1] });
}

function bench(k: ToyKit, p: V3, turn: number) {
  k.at(p, turn, () => {
    for (const x of [-0.28, 0.28]) k.box(0.08, 0.2, 0.24, TOY.darkWood, [x, 0, 0]);
    k.box(0.8, 0.07, 0.3, TOY.wood, [0, 0.2, 0]);
    k.box(0.8, 0.2, 0.06, TOY.wood, [0, 0.34, -0.14]);
  });
}

function table(k: ToyKit, w: number, d: number, color: string, p: V3) {
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.07, 0.34, 0.07, TOY.wood, [p[0] + x * (w / 2 - 0.07), p[1], p[2] + z * (d / 2 - 0.07)]);
  k.box(w, 0.08, d, color, [p[0], p[1] + 0.33, p[2]]);
}

function easel(k: ToyKit, p: V3, turn: number, paint: (k: ToyKit) => void) {
  k.at(p, turn, () => {
    for (const x of [-0.3, 0.3]) k.cyl(0.03, 0.035, 1.15, TOY.wood, [x, 0, 0], { r: [-0.12, 0, -x * 0.35] });
    k.cyl(0.03, 0.035, 1.1, TOY.wood, [0, 0, -0.3], { r: [0.25, 0, 0] });
    k.box(0.72, 0.05, 0.14, TOY.wood, [0, 0.36, 0.04]);
    paint(k);
  });
}

const window_ = (k: ToyKit, p: V3, turn = 0) =>
  k.at(p, turn, () => {
    k.box(0.32, 0.42, 0.06, TOY.wood, [0, 0, 0]);
    k.box(0.22, 0.32, 0.08, TOY.glass, [0, 0.05, 0]);
  });

// ---------- 主題 ----------

type Movers = { kind: Mover["kind"]; at: V3; build: (k: ToyKit) => void }[];
type BuildTheme = (k: ToyKit, drop: number) => Movers;

/** 鐘樓：最高的地標 */
const clock: BuildTheme = (k) => {
  k.box(1.7, 0.14, 1.7, TOY.wall, [0, 0, -0.6]);
  k.box(1.36, 2.7, 1.36, TOY.cream, [0, 0.1, -0.6]);
  k.box(1.56, 0.13, 1.56, TOY.wall, [0, 1.55, -0.6]);
  k.box(1.56, 0.13, 1.56, TOY.wall, [0, 2.75, -0.6]);
  k.add(new THREE.ConeGeometry(1.32, 0.95, 4).toNonIndexed(), TOY.orange, [0, 3.34, -0.6], { r: [0, HALF / 2, 0], flat: true });
  k.disc(0.46, 0.1, TOY.wood, [0, 2.22, 0.1]);
  k.disc(0.38, 0.14, "#fffaf0", [0, 2.22, 0.1]);
  k.box(0.05, 0.25, 0.04, TOY.hair, [0, 2.22, 0.18]);
  k.box(0.05, 0.2, 0.04, TOY.hair, [0.08, 2.14, 0.18], { r: [0, 0, -HALF] });
  door(k, [0, 0.12, 0.1]);
  window_(k, [0.68, 2, -0.6], HALF);
  window_(k, [0.68, 0.7, -0.6], HALF);
  window_(k, [-0.68, 2, -0.6], HALF);
  k.cyl(0.035, 0.035, 1.2, TOY.gold, [0, 3.7, -0.6]);
  k.ball(0.11, TOY.gold, [0, 3.82, -0.6]);
  k.ball(0.07, TOY.gold, [0, 4.92, -0.6]);
  bench(k, [1.5, 0, 0.3], -0.35);
  person(k, [-0.95, 0, 0.9], 0.5, "#ffffff");
  return [
    {
      kind: "sway",
      at: [0, 4.35, -0.6],
      build: (f) => {
        const cloth = new THREE.BoxGeometry(0.95, 0.46, 0.03, 12, 1, 1).translate(0.5, 0.2, 0);
        const pos = cloth.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + Math.sin(pos.getX(i) * 6) * 0.07);
        cloth.computeVertexNormals();
        f.add(cloth, TOY.gold);
      },
    },
  ];
};

/** 書本屋頂的教室，旁邊有大鉛筆 */
const classroom: BuildTheme = (k) => {
  for (const x of [-1, 1]) for (const z of [-1.35, 0.1]) k.cyl(0.075, 0.075, 1.45, TOY.wood, [x * 1.1 - 0.25, 0, z]);
  k.box(2.2, 1.1, 0.14, TOY.wall, [-0.25, 0, -1.35]);
  k.box(1.3, 0.62, 0.06, TOY.green, [-0.25, 0.42, -1.27]);
  for (const side of [-1, 1]) {
    const tilt: V3 = [0.12, 0, side * 0.17];
    k.box(1.42, 0.09, 2.05, TOY.green, [side * 0.7 - 0.25, 1.5, -0.62], { r: tilt });
    k.box(1.34, 0.16, 1.92, TOY.cream, [side * 0.68 - 0.25, 1.59, -0.62], { r: tilt, shade: 0.06 });
    for (const z of [-0.45, 0, 0.45]) k.box(0.85, 0.02, 0.04, "#d8cba9", [side * 0.7 - 0.25, 1.76 - z * 0.12, z - 0.62], { r: tilt });
  }
  k.box(0.09, 0.08, 2.1, TOY.gold, [-0.25, 1.65, -0.62], { r: [0.12, 0, 0] });
  table(k, 1.1, 0.5, TOY.wood, [-0.2, 0, -0.45]);
  k.box(0.26, 0.05, 0.2, TOY.orange, [-0.4, 0.42, -0.45]);
  k.box(0.26, 0.05, 0.2, "#ffffff", [0, 0.42, -0.4], { r: [0, 0.4, 0] });
  k.at([1.6, 0, 0.05], 0, () => {
    k.box(0.72, 0.6, 0.55, TOY.cream, [0, 0, 0]);
    k.box(0.84, 0.12, 0.67, TOY.orange, [0, 0.58, 0]);
    ([["#f2bb3c", -0.17], [TOY.green, 0.17]] as const).forEach(([c, x]) => {
      k.cyl(0.13, 0.13, 0.72, c, [x, 0.68, 0], undefined, 8);
      k.cyl(0.035, 0.13, 0.22, "#f4d3a4", [x, 1.4, 0], undefined, 8);
      k.cyl(0.002, 0.036, 0.07, c, [x, 1.62, 0], undefined, 8);
    });
  });
  person(k, [-0.35, 0, 0.35], Math.PI, "#ffffff");
  return [];
};

/** 圓頂圖書亭 */
const library: BuildTheme = (k) => {
  const z0 = -0.5;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + HALF / 3 + 0.17;
    k.cyl(0.08, 0.08, 1.6, TOY.wood, [Math.cos(a) * 1.5, 0, z0 + Math.sin(a) * 1.5]);
  }
  k.cyl(1.8, 1.86, 0.2, TOY.green, [0, 1.58, z0], undefined, 40);
  k.cyl(1.68, 1.78, 0.1, TOY.lime, [0, 1.76, z0], { shade: 0.04 }, 40);
  k.cyl(0.78, 0.82, 0.05, TOY.green, [0, 1.85, z0], { shade: 0 }, 32);
  const books = ["#ea7a4c", "#f2bb3c", "#5b9bc4", "#fbf1dc", "#3f8f4a", "#e59aa0"];
  for (const [x, turn] of [[-0.72, 0.5], [0.72, -0.5]] as const) {
    k.at([x, 0, z0 - 0.95], turn, () => {
      k.box(1.25, 1.2, 0.1, TOY.darkWood, [0, 0, -0.14]);
      for (const y of [0, 0.38, 0.76, 1.14]) k.box(1.25, 0.06, 0.34, TOY.wood, [0, y, 0]);
      for (const y of [0.06, 0.44, 0.82])
        for (let i = 0; i < 9; i++) k.box(0.1, 0.2 + ((i * 7) % 4) * 0.025, 0.22, books[(i * 5 + Math.round(y * 10)) % 6], [-0.48 + i * 0.12, y, 0.02]);
    });
  }
  k.cyl(0.52, 0.52, 0.08, TOY.wood, [0.15, 0.28, -0.1], undefined, 28);
  k.cyl(0.12, 0.2, 0.28, TOY.darkWood, [0.15, 0, -0.1]);
  k.box(0.2, 0.05, 0.28, "#ffffff", [0.25, 0.36, -0.1], { r: [0, 0.4, 0] });
  k.cyl(0.18, 0.18, 0.16, TOY.orange, [0.75, 0, 0.6]);
  person(k, [-0.5, 0, 0.45], 2.3, "#ffffff");
  return [];
};

/** 手把屋頂的遊戲屋，後面有轉動的齒輪 */
const arcade: BuildTheme = (k) => {
  k.box(1.9, 1.15, 1.3, TOY.cream, [0, 0, -0.8]);
  k.box(0.1, 1.05, 1.2, TOY.gold, [0.93, 0.02, -0.8]);
  k.box(2.06, 0.18, 1.46, TOY.green, [0, 1.13, -0.8]);
  door(k, [-0.3, 0, -0.14]);
  window_(k, [0.5, 0.42, -0.14]);
  // 大手把，斜斜靠在屋頂上
  const tilt: V3 = [-0.45, 0, 0];
  k.add(new THREE.CapsuleGeometry(0.4, 1.05, 8, 20), "#fffaf0", [0, 1.72, -0.72], { r: [-0.45, 0, HALF], s: [1, 1, 0.62], shade: 0.08 });
  for (const x of [-0.72, 0.72]) k.ball(0.36, "#fffaf0", [x, 1.5, -0.6], { r: tilt, s: [0.95, 1.05, 0.68], shade: 0.08 });
  const face = (x: number, y: number, radius: number, color: string) =>
    k.add(new THREE.CylinderGeometry(radius, radius, 0.1, 18), color, [x, 1.76 + y, -0.5 - y * 0.48], { r: [HALF - 0.45, 0, 0], shade: 0 });
  face(-0.55, 0, 0.16, TOY.green);
  face(0.55, 0.14, 0.085, TOY.orange);
  face(0.55, -0.14, 0.085, TOY.gold);
  face(0.39, 0, 0.085, TOY.green);
  face(0.71, 0, 0.085, "#e46b6b");
  table(k, 0.95, 0.5, "#fffaf0", [1.15, 0, 0.75]);
  k.cyl(0.16, 0.18, 0.09, TOY.orange, [1.32, 0.41, 0.75]);
  k.cyl(0.1, 0.11, 0.07, TOY.green, [0.98, 0.41, 0.8]);
  person(k, [-0.75, 0, 0.8], 0.4, "#ffffff");
  return [
    {
      kind: "spin",
      at: [1.25, 1.75, -1.35],
      build: (g) => {
        g.add(new THREE.TorusGeometry(0.33, 0.13, 10, 28), TOY.gold);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          g.add(new THREE.BoxGeometry(0.17, 0.17, 0.2), TOY.gold, [Math.cos(a) * 0.51, Math.sin(a) * 0.51, 0], { r: [0, 0, a] });
        }
      },
    },
  ];
};

/** 布棚畫室 */
const studio: BuildTheme = (k) => {
  for (const x of [-1.2, 1.2]) {
    k.cyl(0.075, 0.075, 1.75, TOY.wood, [x, 0, -1.4]);
    k.cyl(0.075, 0.075, 1.4, TOY.wood, [x, 0, 0]);
  }
  // 微微下垂的帆布
  const cloth = new THREE.BoxGeometry(2.7, 0.07, 1.85, 24, 1, 8);
  const pos = cloth.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) - Math.cos(pos.getX(i) * 2.5) * 0.09 + 0.05);
  cloth.computeVertexNormals();
  k.add(cloth, TOY.cream, [0, 1.65, -0.7], { r: [0.24, 0, 0], shade: 0.05 });
  for (const x of [-1.24, 0, 1.24]) k.box(0.1, 0.1, 1.9, TOY.gold, [x, x ? 1.7 : 1.57, -0.7], { r: [0.24, 0, 0] });
  k.box(1.5, 0.75, 0.35, TOY.wood, [0.25, 0, -1.3]);
  ["#a99bd0", TOY.gold, TOY.orange, "#7cc0b4", "#fffaf0"].forEach((c, i) => k.cyl(0.09, 0.09, 0.26, c, [-0.25 + i * 0.25, 0.75, -1.3]));
  table(k, 0.95, 0.52, "#fffaf0", [0.75, 0, 0.05]);
  [TOY.orange, TOY.gold, TOY.green, "#5b9bc4"].forEach((c, i) => k.cyl(0.065, 0.065, 0.04, c, [0.45 + i * 0.2, 0.41, 0.05 + (i % 2) * 0.12]));
  easel(k, [-0.85, 0, 0.3], 0.35, (e) => {
    e.box(0.84, 0.68, 0.06, TOY.cream, [0, 0.41, 0.06], { shade: 0 });
    e.box(0.72, 0.56, 0.07, "#cfe9f2", [0, 0.47, 0.07], { shade: 0 });
    e.add(new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, HALF), TOY.pine, [-0.14, 0.52, 0.1], { s: [1, 1.1, 0.12] });
    e.add(new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, HALF), TOY.leaf, [0.15, 0.52, 0.11], { s: [1, 0.9, 0.12] });
    e.box(0.72, 0.1, 0.05, TOY.lime, [0, 0.45, 0.1]);
  });
  person(k, [-0.45, 0, 0.95], -2.6, TOY.gold);
  k.cyl(0.17, 0.17, 0.07, TOY.orange, [0.75, 0.24, 0.75]);
  k.cyl(0.06, 0.12, 0.25, TOY.wood, [0.75, 0, 0.75]);
  return [];
};

/** 碼頭小店：木棧道伸進海裡，停著小船 */
const harbor: BuildTheme = (k, drop) => {
  k.box(1.5, 1.1, 1.1, TOY.cream, [0.15, 0, -1]);
  k.box(1.7, 0.18, 1.3, TOY.green, [0.15, 1.08, -1]);
  k.box(1, 0.5, 0.08, TOY.glass, [0.05, 0.42, -0.44]);
  k.box(1.15, 0.08, 0.3, TOY.wood, [0.05, 0.36, -0.36]);
  for (let i = 0; i < 6; i++) k.box(0.22, 0.05, 0.6, i % 2 ? "#fffaf0" : TOY.gold, [-0.5 + i * 0.22, 0.98, -0.2], { r: [0.5, 0, 0] });
  k.box(0.42, 0.36, 0.42, TOY.wood, [1.2, 0, -0.35]);
  k.box(0.34, 0.3, 0.34, "#cf8a4c", [1.25, 0.36, -0.38], { r: [0, 0.3, 0] });
  k.box(0.38, 0.32, 0.38, "#cf8a4c", [1.45, 0, 0.1], { r: [0, 0.5, 0] });
  // 棧道
  for (let i = 0; i < 13; i++) k.box(1.2, 0.08, 0.21, i % 3 ? TOY.wood : TOY.plank, [-0.2, 0.02, 1.35 + i * 0.225]);
  for (const x of [-0.84, 0.44]) {
    for (const z of [2.5, 3.25, 4]) k.cyl(0.075, 0.075, drop + 0.95, TOY.darkWood, [x, -drop - 0.4, z]);
    k.add(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 6), "#d6a565", [x, 0.42, 3.25], { r: [HALF, 0, 0] });
  }
  person(k, [-0.25, 0.1, 2.2], 0.3, TOY.orange, true);
  return [
    {
      kind: "float",
      at: [1.35, -drop, 3.4],
      build: (b) => {
        const hull = new THREE.Shape();
        hull.moveTo(-0.42, -0.85);
        hull.lineTo(0.42, -0.85);
        hull.bezierCurveTo(0.52, 0, 0.4, 0.6, 0, 1.05);
        hull.bezierCurveTo(-0.4, 0.6, -0.52, 0, -0.42, -0.85);
        const slab = (h: number, color: string, y: number, s: number) =>
          b.add(new THREE.ExtrudeGeometry(hull, { depth: h, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 10 }), color, [0, y, 0], { r: [HALF, 0, 0], s: [s, s, 1] });
        slab(0.2, TOY.green, 0.12, 0.92);
        slab(0.16, "#fffaf0", 0.34, 1);
        slab(0.02, TOY.wood, 0.4, 0.84);
        b.box(0.62, 0.5, 0.7, "#fffaf0", [0, 0.4, -0.25]);
        b.box(0.66, 0.24, 0.5, TOY.glass, [0, 0.58, -0.25]);
        b.box(0.74, 0.1, 0.84, TOY.orange, [0, 0.9, -0.25]);
        b.cyl(0.025, 0.025, 0.8, TOY.wood, [0, 0.4, 0.4]);
        b.box(0.02, 0.18, 0.3, TOY.gold, [0, 1, 0.24]);
        b.add(new THREE.TorusGeometry(0.12, 0.045, 8, 18), TOY.orange, [0.5, 0.28, 0.1], { r: [0, HALF, 0] });
      },
    },
  ];
};

const BUILD: Record<Theme, BuildTheme> = { clock, classroom, library, arcade, studio, harbor };

// ---------- 島體 ----------

const angleGap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/**
 * 組出一座島。height 是島面離海面的高度，turn 是建築正面的方向，linkAngles 是橋的方向（花木會讓開）。
 */
export function buildIsland(theme: Theme, seed: number, phase: number, height: number, turn: number, linkAngles: number[]): IslandModel {
  const rnd = seeded(seed);
  const k = new ToyKit();
  islandBase(k, R, phase, height, rnd);
  k.add(blob(R, phase + 1.2, [{ offset: -0.98, y: 0.025 }, { offset: -0.93, y: 0 }], 60), TOY.path, undefined, { shade: 0 });
  for (const a of linkAngles) k.box(0.95, 0.03, 1.3, TOY.path, [Math.cos(a) * 2.45, -0.005, Math.sin(a) * 2.45], { r: [0, HALF - a, 0], shade: 0 });

  const front = HALF - turn;
  // 碼頭高度要對準海面，其他建築可以放大
  const scale = theme === "harbor" ? 1.08 : 1.25;
  let parts: Movers = [];
  k.at([0, 0, 0], turn, () => {
    parts = BUILD[theme](k, height / scale);
  }, scale);

  // 沿著島緣種花木：後方種樹，前方只放矮的才不會擋住建築
  let crystal = false;
  for (let i = 0; i < 17; i++) {
    const a = ((i + rnd() * 0.5) / 17) * Math.PI * 2;
    const tone = rnd();
    const size = 0.8 + rnd() * 0.35;
    if (linkAngles.some((l) => angleGap(a, l) < 0.42) || angleGap(a, front) < (theme === "harbor" ? 0.55 : 0.3)) continue;
    const r = R - 0.55 + rnd() * 0.12;
    const p: V3 = [Math.cos(a) * r, 0, Math.sin(a) * r];
    if (Math.sin(a) < 0.05) tree(k, p, size, tone);
    else if (!crystal && Math.sin(a) > 0.3) {
      // 任務水晶的小裝飾，兩種造型擇一
      crystal = true;
      k.cyl(0.26, 0.32, 0.12, TOY.stone, p, undefined, 9);
      const long = rnd() < 0.5;
      k.add((long ? LONG_CRYSTAL : DIAMOND).clone(), long ? "#5aa9e6" : "#ee8fc4", [p[0], 0.08, p[2]], { s: long ? [0.36, 0.36, 0.36] : [0.52, 0.52, 0.52], flat: true });
    } else if (tone < 0.6) flowers(k, p, tone);
    else {
      k.ball(0.27, TOY.leaf, [p[0], 0.18, p[2]]);
      k.ball(0.18, TOY.leafLight, [p[0] + 0.24, 0.12, p[2] + 0.05]);
    }
  }
  // 岸邊的石頭
  for (let i = 0; i < 2; i++) {
    const a = 0.5 + rnd() * 2.1;
    if (linkAngles.some((l) => angleGap(a, l) < 0.4) || angleGap(a, front) < 0.55) continue;
    k.ball(0.26 + rnd() * 0.12, TOY.stone, [Math.cos(a) * (R + 0.6), -height + 0.02, Math.sin(a) * (R + 0.6)], { s: [1.2, 0.65, 1] });
  }

  const movers = parts.map(({ kind, at, build }): Mover => {
    const m = new ToyKit();
    m.at([0, 0, 0], turn, () => build(m), scale);
    const p = new THREE.Vector3(...at).multiplyScalar(scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    return { kind, at: [p.x, p.y, p.z], geometry: m.build() };
  });
  return { body: k.build(), movers };
}

// ---------- 橋與石階 ----------

/** 高度相近用木橋，落差大用石階 */
export function buildLinks(links: { a: Place; b: Place }[]): THREE.BufferGeometry | null {
  if (links.length === 0) return null;
  const k = new ToyKit();
  for (const { a, b } of links) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const span = Math.hypot(dx, dz);
    const start = R - 0.4;
    const length = span - start * 2;
    const rise = b.y - a.y;
    const stairs = Math.abs(rise) > 0.75;
    const height = (t: number) => rise * t - (stairs ? 0 : Math.sin(t * Math.PI) * 0.14);
    k.at([a.x + (dx / span) * start, a.y, a.z + (dz / span) * start], Math.atan2(dx, dz), () => {
      const n = stairs ? Math.max(6, Math.round(Math.abs(rise) / 0.15)) : Math.round(length / 0.23);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        if (stairs) k.box(1, 0.4, length / n + 0.03, TOY.cream, [0, height(t) - 0.37, t * length], { shade: 0.25 });
        else k.box(1, 0.07, length / n - 0.02, i % 3 ? TOY.wood : TOY.plank, [0, height(t) - 0.02, t * length]);
      }
      for (const x of [-0.52, 0.52]) {
        const posts = [0, 1 / 3, 2 / 3, 1];
        for (const t of posts) {
          k.cyl(0.06, 0.06, 0.75, TOY.darkWood, [x, height(t) - 0.2, t * length], undefined, 10);
          k.ball(0.07, TOY.wood, [x, height(t) + 0.55, t * length]);
        }
        const rope = posts.slice(1).flatMap((t, i) => [
          new THREE.Vector3(x, height(posts[i]) + 0.42, posts[i] * length),
          new THREE.Vector3(x, height((t + posts[i]) / 2) + 0.3, ((t + posts[i]) / 2) * length),
        ]);
        rope.push(new THREE.Vector3(x, height(1) + 0.42, length));
        k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rope), 24, 0.022, 5), "#dcb070", undefined, { shade: 0 });
      }
    });
  }
  return k.build();
}

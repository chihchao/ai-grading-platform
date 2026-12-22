/** 島體與花木：首頁群島與課程島嶼共用 */
import * as THREE from "three";
import { COURSE_ISLAND_R, islandOutline } from "@/lib/island/course-island";
import { FLOWER_HEIGHT, FLOWER_STEM } from "./geometry";
import { TOY } from "./palette";
import type { ToyKit, V3 } from "./toy-kit";

type Ring = { offset: number; y: number };

/** 沿著島的輪廓一圈圈往下的曲面；第一圈會收到中心 */
export function blob(radius: number, phase: number, rings: Ring[], segments: number, jitter?: () => number): THREE.BufferGeometry {
  const wobble = Array.from({ length: segments }, () => jitter?.() ?? 0);
  const position = [0, rings[0].y, 0];
  const index: number[] = [];
  rings.forEach(({ offset, y }, i) => {
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const r = islandOutline(a, phase) + radius - COURSE_ISLAND_R + offset + wobble[s];
      position.push(Math.cos(a) * r, y, Math.sin(a) * r);
      const n = (s + 1) % segments;
      const [p, q] = [1 + i * segments + s, 1 + i * segments + n];
      if (i === 0) index.push(0, q, p);
      else index.push(p - segments, q - segments, q, p - segments, q, p);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function tree(k: ToyKit, p: V3, size: number, tone: number) {
  k.at(p, tone * 6, () => {
    const green = tone < 0.5 ? TOY.leaf : TOY.leafLight;
    if (tone > 0.7) {
      k.cyl(0.06 * size, 0.08 * size, 0.35 * size, TOY.darkWood, [0, 0, 0]);
      k.cyl(0.2 * size, 0.46 * size, 0.5 * size, TOY.pine, [0, 0.28 * size, 0]);
      k.cyl(0.02 * size, 0.33 * size, 0.62 * size, TOY.pine, [0, 0.7 * size, 0]);
      return;
    }
    k.cyl(0.075 * size, 0.1 * size, 0.7 * size, TOY.darkWood, [0, 0, 0]);
    k.ball(0.52 * size, green, [0, 1.05 * size, 0]);
    if (tone < 0.3) k.ball(0.36 * size, green, [0.4 * size, 0.85 * size, 0.1]);
  });
}

/** 一朵花：直莖、葉子與五片花瓣 */
function flower(k: ToyKit, x: number, z: number, turn: number, petal: string) {
  k.add(FLOWER_STEM.clone(), TOY.pine, [x, 0, z], { r: [0, turn, 0] });
  for (let n = 0; n < 5; n++) {
    const a = (n / 5) * Math.PI * 2;
    k.ball(0.045, petal, [x + Math.cos(a) * 0.055, FLOWER_HEIGHT + 0.02, z + Math.sin(a) * 0.055], { shade: 0.05 });
  }
  k.ball(0.04, TOY.gold, [x, FLOWER_HEIGHT + 0.05, z], { shade: 0 });
}

/** 小樹叢配三朵花 */
export function flowers(k: ToyKit, p: V3, tone: number, petal = "#ffffff", size = 1) {
  k.at(p, tone * 6, () => {
    k.ball(0.19, TOY.leaf, [-0.12, 0.1, -0.12]);
    ([[0.08, 0.05], [0.26, -0.08], [0.16, 0.24]] as const).forEach(([x, z], i) => flower(k, x, z, i * 2, petal));
  }, size);
}

/** 淺色岩壁與草地；島面高度為 0，岩壁往下伸進海裡 */
export function islandBase(k: ToyKit, radius: number, phase: number, height: number, rnd: () => number) {
  const detail = Math.sqrt(radius / COURSE_ISLAND_R);
  k.add(
    blob(radius, phase, [{ offset: -0.1, y: -0.2 }, { offset: 0, y: -0.24 }, { offset: 0.03, y: -height * 0.5 }, { offset: 0.1, y: -height - 0.4 }], Math.round(46 * detail), () => (rnd() - 0.5) * 0.09),
    TOY.cliff[Math.floor(rnd() * TOY.cliff.length)],
    undefined,
    { flat: true, shade: 0.16 },
  );
  k.add(
    blob(radius, phase, [{ offset: -0.5, y: 0 }, { offset: -0.12, y: 0 }, { offset: 0.03, y: -0.05 }, { offset: 0.08, y: -0.16 }, { offset: 0.02, y: -0.28 }], Math.round(72 * detail)),
    TOY.grass,
    undefined,
    { shade: 0.06 },
  );
}

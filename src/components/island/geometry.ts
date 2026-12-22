/** 自製的低多邊形幾何，建立一次後共用 */
import * as THREE from "three";
import { seeded } from "@/lib/island/random";
import { LAND } from "./palette";

const SEGMENTS = 30;

type Ring = { r: number; y: number; jitter: number; colors: readonly string[] };

/** 由一圈圈的點連成的稜角曲面；rings 由上往下、由內往外排 */
function ringSurface(rings: Ring[], outlineIndex: number, seed: number): THREE.BufferGeometry {
  const rnd = seeded(seed);
  const outlineRnd = seeded(7); // 島面與岩塊共用同一條輪廓，接縫才會吻合
  const points = rings.map((ring, i) =>
    Array.from({ length: SEGMENTS }, (_, s) => {
      const outline = i === outlineIndex;
      const random = outline ? outlineRnd : rnd;
      const a = ((s + (outline ? 0 : (random() - 0.5) * 0.5)) / SEGMENTS) * Math.PI * 2;
      const r = ring.r + (random() - 0.5) * ring.jitter;
      const y = outline ? ring.y : ring.y + (random() - 0.5) * ring.jitter * 0.8;
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    }),
  );
  const position: number[] = [];
  const color: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < rings.length - 1; i++) {
    for (let s = 0; s < SEGMENTS; s++) {
      const n = (s + 1) % SEGMENTS;
      const [a, b, d, e] = [points[i][s], points[i][n], points[i + 1][s], points[i + 1][n]];
      for (const tri of [[a, e, d], [a, b, e]]) {
        const { colors } = rings[i + 1];
        c.set(colors[Math.floor(rnd() * colors.length)]);
        c.offsetHSL(0, 0, (rnd() - 0.5) * 0.025);
        for (const p of tri) {
          position.push(p.x, p.y, p.z);
          color.push(c.r, c.g, c.b);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geo.computeVertexNormals();
  return geo;
}

/** 島面：可走的部分是平的，只有色塊深淺變化 */
export function islandTop(R: number): THREE.BufferGeometry {
  const inner = Math.max(4, Math.round(R / 1.4));
  const rings: Ring[] = [{ r: 0, y: 0, jitter: 0, colors: LAND.grass }];
  for (let i = 1; i <= inner; i++) rings.push({ r: ((R - 0.7) * i) / inner, y: 0, jitter: 0, colors: LAND.grass });
  rings.push({ r: R, y: -0.12, jitter: 0.5, colors: [LAND.shore] });
  return ringSurface(rings, rings.length - 1, 11);
}

/** 島底的岩塊 */
export function islandRock(R: number): THREE.BufferGeometry {
  const dirt = [LAND.dirt, "#94623f", "#7d5136"];
  const rock = [LAND.rock, "#7b7168", "#635b55"];
  return ringSurface(
    [
      { r: R, y: -0.12, jitter: 0.5, colors: dirt },
      { r: R * 0.95, y: -0.75, jitter: 0.35, colors: dirt },
      { r: R * 0.84, y: -1.6, jitter: 0.6, colors: dirt },
      { r: R * 0.62, y: -2.9, jitter: 0.9, colors: rock },
      { r: R * 0.36, y: -4.3, jitter: 0.9, colors: rock },
      { r: R * 0.12, y: -5.6, jitter: 0.6, colors: rock },
      { r: 0, y: -6.2, jitter: 0, colors: rock },
    ],
    0,
    23,
  );
}

/** 六角晶柱：底細、腰寬、尖頂 */
function crystalShape(radius: number, height: number): THREE.BufferGeometry {
  const profile = [
    [0, 0],
    [radius * 0.72, 0],
    [radius, height * 0.62],
    [0.001, height],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(profile, 6);
}

export const CRYSTAL = crystalShape(0.42, 2.3);
export const SHARD = crystalShape(0.24, 1);
export const PRISM_ROOF = new THREE.ConeGeometry(1.16, 0.95, 4);

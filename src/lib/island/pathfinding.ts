/** 島上的碰撞與尋路（格子 A*，移植自原專案 Scene3D.html） */
import { AVATAR_R, type Obstacle, type Point } from "./layout";

export type Terrain = {
  /** 各方向最遠能走到哪裡 */
  edge: (a: number) => number;
  /** 不小於 edge 的最大值 */
  reach: number;
  obstacles: Obstacle[];
};

const GRID = 0.25;

function blockedAt({ edge, obstacles }: Terrain, x: number, z: number, margin: number): boolean {
  if (Math.hypot(x, z) > edge(Math.atan2(z, x))) return true;
  return obstacles.some((o) => {
    const min = o.r + AVATAR_R + margin;
    return (x - o.x) ** 2 + (z - o.z) ** 2 < min * min;
  });
}

function lineFree(t: Terrain, a: Point, b: Point): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (blockedAt(t, a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, 0.03)) return false;
  }
  return true;
}

/** 把點推出障礙物並限制在島上 */
export function resolveCollisions(t: Terrain, p: Point): Point {
  let { x, z } = p;
  for (let iter = 0; iter < 2; iter++) {
    for (const o of t.obstacles) {
      const dx = x - o.x;
      const dz = z - o.z;
      const min = o.r + AVATAR_R;
      const d = Math.hypot(dx, dz) || 0.0001;
      if (d < min) {
        x = o.x + (dx / d) * min;
        z = o.z + (dz / d) * min;
      }
    }
  }
  const r = Math.hypot(x, z);
  const max = t.edge(Math.atan2(z, x));
  return r > max ? { x: (x * max) / r, z: (z * max) / r } : { x, z };
}

/** 回傳依序要走的路徑點；找不到路時回傳直線 */
export function findPath(t: Terrain, from: Point, to: Point): Point[] {
  if (lineFree(t, from, to)) return [to];
  const N = Math.ceil((t.reach * 2) / GRID);
  const toCell = (v: number) => Math.max(0, Math.min(N - 1, Math.floor((v + t.reach) / GRID)));
  const center = (c: number) => c * GRID - t.reach + GRID / 2;
  const cellPoint = (k: number): Point => ({ x: center(Math.floor(k / N)), z: center(k % N) });
  const blocked = Array.from({ length: N * N }, (_, k) => {
    const p = cellPoint(k);
    return blockedAt(t, p.x, p.z, 0.02);
  });

  const start = toCell(from.x) * N + toCell(from.z);
  const wanted = toCell(to.x) * N + toCell(to.z);
  let goal = wanted;
  blocked[start] = false;
  if (blocked[goal]) {
    // 目的地被擋住：改走到最近的空格
    let bestD = Infinity;
    blocked.forEach((b, k) => {
      if (b) return;
      const p = cellPoint(k);
      const d = Math.hypot(p.x - to.x, p.z - to.z);
      if (d < bestD) {
        bestD = d;
        goal = k;
      }
    });
  }

  const cost = new Float32Array(N * N).fill(Infinity);
  const prev = new Int32Array(N * N).fill(-1);
  const closed = new Uint8Array(N * N);
  const open = [start];
  cost[start] = 0;
  const gi = Math.floor(goal / N);
  const gj = goal % N;
  const guess = (k: number) => Math.hypot(Math.floor(k / N) - gi, (k % N) - gj);
  while (open.length) {
    let bi = 0;
    for (let k = 1; k < open.length; k++) {
      if (cost[open[k]] + guess(open[k]) < cost[open[bi]] + guess(open[bi])) bi = k;
    }
    const cur = open[bi];
    open[bi] = open[open.length - 1];
    open.pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const ci = Math.floor(cur / N);
    const cj = cur % N;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const ni = ci + di;
        const nj = cj + dj;
        if ((!di && !dj) || ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const next = ni * N + nj;
        if (blocked[next] || closed[next]) continue;
        if (di && dj && (blocked[ci * N + nj] || blocked[ni * N + cj])) continue; // 不切角
        const c = cost[cur] + (di && dj ? Math.SQRT2 : 1);
        if (c < cost[next]) {
          cost[next] = c;
          prev[next] = cur;
          open.push(next);
        }
      }
    }
  }
  if (goal !== start && prev[goal] === -1) return [to];

  const cells: Point[] = [];
  for (let k = goal; k !== -1 && k !== start; k = prev[k]) cells.push(cellPoint(k));
  cells.reverse();
  if (goal === wanted && cells.length) cells[cells.length - 1] = to;
  // 目的地的格子中心被擋住，但目的地本身站得下：走到旁邊後再補最後一步
  else if (cells.length && lineFree(t, cells[cells.length - 1], to)) cells.push(to);

  // 拉直：能直線到達的點就跳過中間點
  const out: Point[] = [];
  let at = from;
  for (let i = 0; i < cells.length; ) {
    let j = cells.length - 1;
    while (j > i && !lineFree(t, at, cells[j])) j--;
    at = cells[j];
    out.push(at);
    i = j + 1;
  }
  return out;
}

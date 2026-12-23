/** 島的輪廓：每門課一種不規則的形狀，模型、海面、走路範圍與花木都讀同一份資料 */
import type { Point } from "./layout";
import { hashString, seeded } from "./random";

/** 岬角最多比基本半徑凸出的比例 */
const BULGE = 0.42;
/** 一圈取樣的點數；海面著色器也用這個解析度 */
export const SHAPE_SAMPLES = 180;

export type IslandShape = {
  /** 基本半徑：輪廓不會比它更靠內，建築都放在這個範圍裡 */
  radius: number;
  /** 最遠的岬角離中央多遠 */
  reach: number;
  /** 角度 a 方向（atan2(z, x)）的岸邊離中央多遠 */
  at: (a: number) => number;
  samples: Float32Array;
};

export const shapeReach = (radius: number) => radius * (1 + BULGE);

export const angleOf = (p: Point) => Math.atan2(p.z, p.x);

/** 幾個波疊成的輪廓：以 2 到 4 個岬角為主，其他波讓它不對稱。cove 是最內縮處要朝向的角度 */
export function islandShape(seed: number, radius: number, cove?: number): IslandShape {
  const rnd = seeded(seed);
  rnd();
  const capes = 2 + Math.floor(rnd() * 3);
  const waves = [1, 2, 3, 4, 5].map((n) => ({ n, size: n === capes ? 1 : (0.1 + rnd() * 0.4) / Math.max(1, n - 2), phase: rnd() * Math.PI * 2 }));
  const raw = Array.from({ length: SHAPE_SAMPLES }, (_, i) => {
    const a = (i / SHAPE_SAMPLES) * Math.PI * 2;
    return waves.reduce((sum, w) => sum + w.size * Math.sin(w.n * a + w.phase), 0);
  });
  const low = Math.min(...raw);
  const high = Math.max(...raw);
  const turn = cove === undefined ? 0 : raw.indexOf(low) - Math.round((cove / (Math.PI * 2)) * SHAPE_SAMPLES);
  const wrap = (i: number) => ((i % SHAPE_SAMPLES) + SHAPE_SAMPLES) % SHAPE_SAMPLES;
  const samples = Float32Array.from(raw, (_, i) => radius * (1 + (BULGE * (raw[wrap(i + turn)] - low)) / (high - low)));
  const at = (a: number) => {
    const t = (a / (Math.PI * 2)) * SHAPE_SAMPLES;
    const i = Math.floor(t);
    const from = samples[wrap(i)];
    return from + (samples[wrap(i + 1)] - from) * (t - i);
  };
  return { radius, reach: shapeReach(radius), at, samples };
}

/** 同一門課在首頁與課程裡是同一種形狀 */
export const courseShape = (courseId: string, radius: number, cove?: number) => islandShape(hashString(courseId), radius, cove);

/** 首頁群島的配置（SPEC 5.5）：每門課一座島，決定主題、位置與島之間的橋 */
import type { Point } from "./layout";
import { hashString } from "./random";

export const COURSE_ISLAND_R = 3.2;

export const THEMES = ["clock", "classroom", "library", "arcade", "studio", "harbor"] as const;
export type Theme = (typeof THEMES)[number];

/** 島面的位置；y 是島面高度，海面為 0 */
export type Place = Point & { y: number };
export type IslandLink = { from: number; to: number };

/**
 * 由課程 id 決定主題；撞到已用過的就換下一種，六門課以內不重複。
 * ids 由新到舊排列，從最舊的開始分配，新增課程不會改變既有的島。
 */
export function assignThemes(ids: string[]): Theme[] {
  const used = new Map<Theme, number>();
  const out: Theme[] = [];
  for (let i = ids.length - 1; i >= 0; i--) {
    const least = Math.min(...THEMES.map((t) => used.get(t) ?? 0));
    let k = hashString(ids[i]) % THEMES.length;
    while ((used.get(THEMES[k]) ?? 0) > least) k = (k + 1) % THEMES.length;
    out[i] = THEMES[k];
    used.set(THEMES[k], least + 1);
  }
  return out;
}

const GAP_X = 8.8;
const GAP_Z = 9.6;

function groundPoints(count: number, portrait: boolean): (Point & { row: number; rows: number })[] {
  if (portrait && count <= 6) {
    // 手機：左右交錯排成一列，島才夠大
    return Array.from({ length: count }, (_, i) => ({
      x: count === 1 ? 0 : i % 2 ? 2.4 : -2.4,
      z: (i - (count - 1) / 2) * 7,
      row: i,
      rows: count,
    }));
  }
  const cols = portrait ? 2 : Math.min(4, Math.round(Math.sqrt(count * 1.5)));
  const rows = Math.ceil(count / cols);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? count - row * cols : cols;
    const stagger = rows > 1 && inRow === cols ? (row % 2 ? 1 : -1) * GAP_X * 0.12 : 0;
    return {
      x: ((i % cols) - (inRow - 1) / 2) * GAP_X + stagger,
      z: (row - (rows - 1) / 2) * GAP_Z + ((i % cols) % 2) * 1.4,
      row,
      rows,
    };
  });
}

/** 後排的島比較高，碼頭一定貼近海面 */
export function archipelago(themes: Theme[], portrait: boolean): Place[] {
  return groundPoints(themes.length, portrait).map(({ x, z, row, rows }, i) => {
    const y = 1.2 + Math.min(2.4, (rows - 1 - row) * 1.1) + (i % 2 ? 0 : 0.5);
    return { x, z, y: themes[i] === "harbor" ? 1 : y };
  });
}

/** 每座島接到前面最近的一座，全部連成一片 */
export function islandLinks(places: Place[]): IslandLink[] {
  return places.slice(1).map((p, k) => {
    const to = k + 1;
    let from = 0;
    for (let j = 1; j < to; j++) {
      if (Math.hypot(places[j].x - p.x, places[j].z - p.z) < Math.hypot(places[from].x - p.x, places[from].z - p.z)) from = j;
    }
    return { from, to };
  });
}

/** 建築正面的方向（0 朝向觀看者）：斜向左前或右前，選離其他島比較遠的一邊；碼頭前方太擠時改朝側面 */
export function facings(places: Place[], themes: Theme[]): number[] {
  return places.map((p, i) => {
    const reach = COURSE_ISLAND_R + 2;
    const room = (turn: number) =>
      Math.min(99, ...places.map((q, j) => (i === j ? 99 : Math.hypot(p.x + Math.sin(turn) * reach - q.x, p.z + Math.cos(turn) * reach - q.z))));
    const widest = (options: number[]) => options.map((k) => k * Math.PI).reduce((best, turn) => (room(turn) > room(best) + 0.5 ? turn : best));
    const turn = widest([-0.25, 0.25]);
    return themes[i] === "harbor" && room(turn) < 5 ? widest([-0.25, 0.25, -0.4, 0.4]) : turn;
  });
}

/** 島的輪廓：角度 a 方向的半徑；海面著色器用同一條公式畫浪線 */
export function islandOutline(a: number, phase: number): number {
  return COURSE_ISLAND_R + 0.16 * Math.sin(3 * a + phase) + 0.09 * Math.sin(5 * a + phase * 2);
}

export const islandPhase = (courseId: string) => ((hashString(courseId) % 1000) / 1000) * Math.PI * 2;

/** 首頁群島的配置（SPEC 5.5）：每門課一座島，決定位置 */
import type { Point } from "./layout";

export const COURSE_ISLAND_R = 3.2;

/** 島面的位置；y 是島面高度，海面為 0 */
export type Place = Point & { y: number };

const GAP_X = 10.2;
const GAP_Z = 10.4;

function groundPoints(count: number, portrait: boolean): (Point & { row: number; rows: number })[] {
  if (portrait && count <= 6) {
    // 手機：左右交錯排成一列，島才夠大
    return Array.from({ length: count }, (_, i) => ({
      x: count === 1 ? 0 : i % 2 ? 2.4 : -2.4,
      z: (i - (count - 1) / 2) * 8.5,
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

/** 後排的島比較高 */
export function archipelago(count: number, portrait: boolean): Place[] {
  return groundPoints(count, portrait).map(({ x, z, row, rows }, i) => ({
    x,
    z,
    y: 1.2 + Math.min(2.4, (rows - 1 - row) * 1.1) + (i % 2 ? 0 : 0.5),
  }));
}

/** 島嶼配置（SPEC 5.5）：建築位置固定，任務超過 15 個時島嶼變大。座標以島中央為原點。 */
import { seeded } from "./random";
import type { IslandShape } from "./shape";

export type QuestKind = "upload" | "quiz";
export type QuestLine = "main" | "side";
export type QuestStatus = "todo" | "grading" | "completed" | "perfect" | "closed";

export const STATUS_TEXT: Record<QuestStatus, string> = {
  todo: "待挑戰",
  grading: "評分中",
  completed: "已完成",
  perfect: "滿分通關",
  closed: "已關閉",
};

export type IslandQuest = {
  id: string;
  title: string;
  kind: QuestKind;
  line: QuestLine;
  difficulty: number;
  status: QuestStatus;
  /** 最高分占滿分的比例（0–1），還沒有成績時為 0；決定水晶的亮度 */
  mastery: number;
};

export type Point = { x: number; z: number };
export type Obstacle = Point & { r: number };
/** 走到踏板就會觸發的建築 */
export type Place = Point & {
  id: string;
  /** 正面的方向 */
  rotation: number;
  radius: number;
  pad: Point;
};
/** 任務建築，正面朝向中央廣場 */
export type QuestSpot = Place & { quest: IslandQuest; scale: number };

export const AVATAR_R = 0.4;
/** 這個數量以內島嶼大小不變 */
export const BASE_CAPACITY = 15;

/** 中央廣場的半徑，要容得下冒險者公會與四周的走道 */
export const PLAZA_R = 3.9;
const SLOT_AREA = 2.75;
const GOLDEN_ANGLE = 2.39996;
const EDGE = 1.7;
/** 角色走不到的島緣寬度，用來種樹 */
const SHORE = 0.95;

const slotRadius = (index: number) => Math.sqrt(PLAZA_R ** 2 + SLOT_AREA * (index + 0.5));

/** 第 index 個位置（向日葵排列）。只跟 index 有關，新增任務不會移動既有的建築。 */
export function slotPosition(index: number): Point {
  const r = slotRadius(index);
  const a = index * GOLDEN_ANGLE + 0.6;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r };
}

/** 島的基本半徑；實際的岸線由 shape.ts 決定，只會更往外 */
export function islandRadius(questCount: number): number {
  return slotRadius(Math.max(questCount, BASE_CAPACITY) - 1) + EDGE;
}

/** 岬角有這個比例留給樹林，角色走不進去 */
const GROVE = 0.45;
const groveDepth = (shape: IslandShape, a: number) => GROVE * (shape.at(a) - shape.radius);

/** 角色在各個方向最遠能走到哪裡 */
export const walkEdge = (shape: IslandShape) => (a: number) => shape.at(a) - SHORE - groveDepth(shape, a);

const FOOTPRINT: Record<QuestKind, Record<QuestLine, number>> = {
  upload: { main: 0.7, side: 0.6 },
  quiz: { main: 0.85, side: 0.85 },
};

/** quests 的順序就是位置順序，呼叫端要給固定的順序（例如建立時間） */
export function questSpots(quests: IslandQuest[]): QuestSpot[] {
  return quests.map((quest, i) => {
    const { x, z } = slotPosition(i);
    const scale = 0.88 + 0.05 * Math.min(5, Math.max(1, quest.difficulty));
    const radius = FOOTPRINT[quest.kind][quest.line] * scale;
    const len = Math.hypot(x, z);
    const k = (len - radius - AVATAR_R - 0.15) / len;
    return { id: quest.id, quest, x, z, rotation: Math.atan2(-x, -z), scale, radius, pad: { x: x * k, z: z * k } };
  });
}

const GUILD_R = 1.35;
/** 公會正面朝向鏡頭的初始方向，剛好在前幾個任務位置的空檔 */
const GUILD_TURN = 0.35;
const inFrontOfGuild = (distance: number): Point => ({ x: Math.sin(GUILD_TURN) * distance, z: Math.cos(GUILD_TURN) * distance });

/** 冒險者公會：全島一座，固定在廣場中央 */
export const GUILD: Place = { id: "guild", x: 0, z: 0, rotation: GUILD_TURN, radius: GUILD_R, pad: inFrontOfGuild(GUILD_R + AVATAR_R + 0.15) };
/** 角色進島時站的位置：公會門前，還沒踩到踏板 */
export const START = inFrontOfGuild(2.8);

export type Decoration = Point & { type: "tree" | "rock" | "flower"; size: number; turn: number; tone: number };

/** 裝飾：樹、石頭與花叢都圍在島緣，島中間留空 */
export function decorations(shape: IslandShape): Decoration[] {
  const rnd = seeded(20261222);
  const out: Decoration[] = [];
  const shoreCount = Math.round(((shape.radius + shape.reach) / 2) * 3.2);
  for (let i = 0; i < shoreCount; i++) {
    const a = ((i + rnd() * 0.7) / shoreCount) * Math.PI * 2;
    const r = shape.at(a) - 0.62 + rnd() * 0.24;
    const roll = rnd();
    out.push({
      type: roll < 0.68 ? "tree" : "rock",
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      size: 0.75 + rnd() * 0.5,
      turn: rnd() * Math.PI * 2,
      tone: rnd(),
    });
  }
  // 花叢種在相鄰兩棵樹（或石頭）的中間
  const shore = out.map((d) => Math.atan2(d.z, d.x));
  shore.forEach((a, i) => {
    const next = shore[(i + 1) % shore.length];
    const gap = (next - a + Math.PI * 2) % (Math.PI * 2);
    const mid = a + gap / 2;
    if (gap * shape.at(mid) < 1.1) return; // 太擠就不種
    const r = shape.at(mid) - 0.78 + rnd() * 0.16;
    out.push({ type: "flower", x: Math.cos(mid) * r, z: Math.sin(mid) * r, size: 0.95 + rnd() * 0.35, turn: rnd() * Math.PI * 2, tone: rnd() });
  });
  // 岬角比較深的地方再往內種成小樹林
  const edge = walkEdge(shape);
  const groveCount = Math.round(shape.reach * 4);
  for (let i = 0; i < groveCount; i++) {
    const a = ((i + rnd() * 0.6) / groveCount) * Math.PI * 2;
    const depth = groveDepth(shape, a);
    const [r, roll] = [edge(a) + 0.4 + rnd() * (depth - 0.8), rnd()];
    if (depth < 0.8) continue;
    out.push({ type: roll < 0.5 ? "tree" : roll < 0.85 ? "flower" : "rock", x: Math.cos(a) * r, z: Math.sin(a) * r, size: 0.8 + rnd() * 0.5, turn: rnd() * Math.PI * 2, tone: rnd() });
  }
  return out;
}

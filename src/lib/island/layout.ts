/** 島嶼配置（SPEC 5.5）：建築位置固定，任務超過 15 個時島嶼變大。座標以島中央為原點。 */
import { seeded } from "./random";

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
};

export type Point = { x: number; z: number };
export type Obstacle = Point & { r: number };
export type QuestSpot = {
  quest: IslandQuest;
  x: number;
  z: number;
  /** 面向中央廣場的角度 */
  rotation: number;
  scale: number;
  radius: number;
  pad: Point;
};

export const AVATAR_R = 0.4;
/** 這個數量以內島嶼大小不變 */
export const BASE_CAPACITY = 15;

const PLAZA_R = 2.7;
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

export function islandRadius(questCount: number): number {
  return slotRadius(Math.max(questCount, BASE_CAPACITY) - 1) + EDGE;
}

export const walkRadius = (islandR: number) => islandR - SHORE;

const FOOTPRINT: Record<QuestKind, Record<QuestLine, number>> = {
  upload: { main: 0.7, side: 0.6 },
  quiz: { main: 0.85, side: 0.68 },
};

/** quests 的順序就是位置順序，呼叫端要給固定的順序（例如建立時間） */
export function questSpots(quests: IslandQuest[]): QuestSpot[] {
  return quests.map((quest, i) => {
    const { x, z } = slotPosition(i);
    const scale = 0.88 + 0.05 * Math.min(5, Math.max(1, quest.difficulty));
    const radius = FOOTPRINT[quest.kind][quest.line] * scale;
    const len = Math.hypot(x, z);
    const k = (len - radius - AVATAR_R - 0.15) / len;
    return { quest, x, z, rotation: Math.atan2(-x, -z), scale, radius, pad: { x: x * k, z: z * k } };
  });
}

export type Decoration = Point & { type: "tree" | "rock" | "flower"; size: number; turn: number; tone: number };

/** 裝飾：樹與石頭種在島緣（角色走不到），花草散在島上但不擋路 */
export function decorations(questCount: number): Decoration[] {
  const R = islandRadius(questCount);
  const rnd = seeded(20261222);
  const out: Decoration[] = [];
  const shoreCount = Math.round(R * 3.2);
  for (let i = 0; i < shoreCount; i++) {
    const a = ((i + rnd() * 0.7) / shoreCount) * Math.PI * 2;
    const r = R - 0.62 + rnd() * 0.24;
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
  const slots = Array.from({ length: Math.max(questCount, BASE_CAPACITY) }, (_, i) => slotPosition(i));
  for (let i = 0; i < R * 9; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 2 + (R - 3.2) * Math.sqrt(rnd());
    const flower: Decoration = {
      type: "flower",
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      size: 0.7 + rnd() * 0.6,
      turn: rnd() * Math.PI * 2,
      tone: rnd(),
    };
    if (slots.every((s, j) => j >= questCount || Math.hypot(s.x - flower.x, s.z - flower.z) > 1.15)) out.push(flower);
  }
  return out;
}

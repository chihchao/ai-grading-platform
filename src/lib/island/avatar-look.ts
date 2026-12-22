/** 角色外觀：由 email 雜湊決定，同一個人在每門課都一樣（SPEC 5.2） */
import { hashString, seeded } from "./random";

const BODY = ["#ff9a3c", "#f2726f", "#4fa8e0", "#8f7be0", "#3fb98a", "#f2c53d", "#e98bb5", "#c9966b", "#35b5c1", "#9ac544"];
const ACCENT = ["#d2503c", "#2f6fae", "#f0b429", "#6b4fc0", "#2a8f6d", "#f4ead8"];

export type AvatarLook = {
  body: string;
  accent: string;
  ears: "none" | "cat" | "bear" | "bunny" | "antenna" | "horns" | "tuft";
  eyes: "dot" | "tall" | "happy";
  pattern: "none" | "belly" | "band";
  tail: "none" | "ball" | "spike";
  size: number;
};

export function avatarLook(email: string): AvatarLook {
  const rnd = seeded(hashString(email.trim().toLowerCase() || "guest"));
  rnd();
  rnd(); // 打散前幾個值
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)];
  return {
    body: pick(BODY),
    accent: pick(ACCENT),
    ears: pick(["none", "cat", "bear", "bunny", "antenna", "horns", "tuft"] as const),
    eyes: pick(["dot", "tall", "happy"] as const),
    pattern: pick(["none", "belly", "band"] as const),
    tail: pick(["none", "ball", "spike"] as const),
    size: 0.92 + rnd() * 0.14,
  };
}

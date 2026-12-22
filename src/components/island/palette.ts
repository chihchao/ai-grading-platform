/** 島嶼的光線與背景：白天 / 夜晚 */
export const SKY = {
  day: { sky: "#8ecae6", hemi: ["#eaf6ff", "#6f8f5a"], hemiPower: 1.9, sun: "#fff3da", sunPower: 2.3 },
  night: { sky: "#1b2447", hemi: ["#7f93d8", "#2a2f55"], hemiPower: 1.3, sun: "#b9c8ff", sunPower: 0.9 },
} as const;

export type TimeOfDay = keyof typeof SKY;

export const LAND = {
  grass: ["#5fbf50", "#58b84a", "#6ac45a", "#52ad46"],
  shore: "#4aa03f",
  dirt: "#8a5a3b",
  rock: "#6f665f",
  stone: "#9aa3ad",
  path: "#d9c9a3",
} as const;

export const GOLD = "#ffc933";
export const GREY = "#8d929b";

export const CONFETTI_COLORS = ["#ff7f9c", "#5cb8ff", "#ffc933", "#a98bff", "#4fd6a8", "#ff9a5c"] as const;

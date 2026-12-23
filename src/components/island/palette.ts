/** 圓潤玩具風的共用色盤：首頁群島與課程島嶼都用這一套 */
export const TOY = {
  cream: "#fbf1dc", wall: "#f5e6c8", path: "#f6ead0", orange: "#ea7a4c", green: "#3f8f4a", lime: "#b5d56a",
  gold: "#f2bb3c", wood: "#cb8c50", plank: "#d79a5e", darkWood: "#9a6438", grass: "#c3da82", leaf: "#7dbb4b", leafLight: "#8cc653",
  pine: "#3c9156", cliff: ["#dcc9a3", "#d6c29b", "#e1cfab"], stone: "#aeb0ab", hair: "#3b2a22", skin: "#f7c9a0", navy: "#2f4a5a", glass: "#54705f",
} as const;

/** 光線與背景：白天 / 夜晚 */
export const SKY = {
  day: { background: "#fdf8ec", hemi: ["#ffffff", "#ead9b8"], hemiPower: 2.1, sun: "#fff0d2", sunPower: 1.75 },
  night: { background: "#1a2140", hemi: ["#8f9fdc", "#3a3f66"], hemiPower: 1.5, sun: "#b9c8ff", sunPower: 0.9 },
} as const;

export type TimeOfDay = keyof typeof SKY;

export const GOLD = "#ffc933";
export const GREY = "#a3a5a6";

export const CONFETTI_COLORS = ["#ff7f9c", "#5cb8ff", "#ffc933", "#a98bff", "#4fd6a8", "#ff9a5c"] as const;

/** 任務水晶：主線藍、支線粉紅；結算的晶面圖也用同一組 */
export const CRYSTAL_COLOR = { main: "#4f9fe8", side: "#ee7fc0" } as const;

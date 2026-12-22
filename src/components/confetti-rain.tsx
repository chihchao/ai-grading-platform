import type { CSSProperties } from "react";
import { seeded } from "@/lib/island/random";
import { CONFETTI_COLORS } from "./island/palette";

const rnd = seeded(7);
const PIECES = Array.from({ length: 36 }, (_, i) => ({
  left: `${rnd() * 100}%`,
  background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  "--time": `${(1.6 + rnd() * 1.4).toFixed(2)}s`,
  "--wait": `${(rnd() * 0.7).toFixed(2)}s`,
  "--drift": `${Math.round((rnd() - 0.5) * 120)}px`,
}));

/** 結算視窗裡飄落的彩紙，2D 與 3D 都看得到 */
export function ConfettiRain() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {PIECES.map((style, i) => (
        <span key={i} className="confetti" style={style as CSSProperties} />
      ))}
    </div>
  );
}

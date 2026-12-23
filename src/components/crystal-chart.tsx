import type { CSSProperties } from "react";
import type { CrystalResult } from "@/lib/crystal";
import { CRYSTAL_COLOR, GOLD } from "./island/palette";

/** 水晶正面的輪廓：[半寬, 高度]，由上往下；shoulder 是最寬處，以上是冠部。造型仿島上的水晶，主線加寬讓晶面好分辨 */
const SHAPES = {
  main: { profile: [[0, 4], [48, 72], [46, 80], [27, 206]], shoulder: 1, height: 210, label: 104, className: "h-40 sm:h-52" },
  side: { profile: [[30, 6], [48, 32], [0, 108]], shoulder: 1, height: 112, label: 48, className: "h-20 sm:h-32" },
} as const;
const UNLIT = "#33415a";

type Profile = readonly (readonly [number, number])[];
/** 晶面是輪廓中左右位置介於 from、to（-1 到 1）的長條 */
const strip = (profile: Profile, from: number, to: number) =>
  [...profile.map(([w, y]) => `${50 + w * from},${y}`), ...[...profile].reverse().map(([w, y]) => `${50 + w * to},${y}`)].join(" ");

/** 晶面圖：一個晶面一項能力，由前一次的亮度變到這次的亮度。數值都寫在旁邊的清單，不必等動畫 */
export function CrystalChart({ crystal }: { crystal: CrystalResult }) {
  const { facets, line, perfect } = crystal;
  const shape = SHAPES[line];
  const color = perfect ? GOLD : CRYSTAL_COLOR[line];
  const n = facets.length;
  const edge = (i: number) => -1 + (2 * i) / n;
  const step = Math.min(0.2, 1.2 / n);

  return (
    <div className="flex items-center gap-4 rounded-2xl bg-surface-2 p-4 text-left">
      <svg viewBox={`0 0 100 ${shape.height}`} className={`${shape.className} w-auto shrink-0`} aria-hidden>
        <polygon points={strip(shape.profile, -1, 1)} fill={UNLIT} />
        {facets.map((f, i) => (
          <polygon
            key={f.name}
            points={strip(shape.profile, edge(i), edge(i + 1))}
            fill={color}
            className="crystal-facet"
            style={{ "--from": (f.previous ?? 0) / 100, "--to": f.rating / 100, "--wait": `${0.2 + i * step}s` } as CSSProperties}
          />
        ))}
        <polygon points={strip(shape.profile.slice(0, shape.shoulder + 1), -1, 1)} fill="#fff" opacity={0.2} />
        {facets.map((f, i) => (
          <polygon key={f.name} points={strip(shape.profile, edge(i), edge(i + 1))} fill="none" stroke="#fff" strokeOpacity={0.55} strokeLinejoin="round" />
        ))}
        {n > 1 &&
          facets.map((f, i) => (
            <text
              key={f.name}
              x={50 + (shape.profile[shape.shoulder][0] * (edge(i) + edge(i + 1))) / 2.3}
              y={shape.label}
              textAnchor="middle"
              fontSize={Math.min(13, 60 / n)}
              fontWeight={700}
              fill="#fff"
              stroke="#1d2738"
              strokeWidth={2.5}
              paintOrder="stroke"
            >
              {i + 1}
            </text>
          ))}
      </svg>
      <ol className="min-w-0 flex-1 space-y-2 text-sm">
        {facets.map((f, i) => {
          const change = f.previous === null ? 0 : f.rating - f.previous;
          return (
            <li key={f.name}>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="min-w-0 font-medium break-words">
                  {n > 1 && <span className="mr-1 text-ink-soft tabular-nums">{i + 1}.</span>}
                  {f.name}
                </span>
                <span className="ml-auto shrink-0 tabular-nums">
                  {f.previous !== null && <span className="text-ink-soft">{f.previous} → </span>}
                  <b>{f.rating}</b>
                  {change !== 0 && (
                    <span className={`ml-1 text-xs ${change > 0 ? "text-good" : "text-bad"}`}>
                      {change > 0 ? "▲" : "▼"}
                      {Math.abs(change)}
                    </span>
                  )}
                </span>
              </div>
              {f.weakest && <p className="text-xs text-accent">下次可以先加強這一面</p>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

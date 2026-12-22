"use client";

import { useEffect, useMemo } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import { decorations, type Point } from "@/lib/island/layout";
import { seeded } from "@/lib/island/random";
import { blob, flowers, islandBase, tree } from "./nature";
import { TOY, type TimeOfDay } from "./palette";
import { Sea } from "./sea";
import { ToyKit } from "./toy-kit";

/** 島面離海面的高度 */
const HEIGHT = 1.7;
const PHASE = 1;
const PETALS = ["#ffffff", "#ffffff", "#ffe08a", "#ffb7c5"];
const PLACES = [{ x: 0, y: HEIGHT, z: 0 }];
const PHASES = [PHASE];
const noRaycast = () => {};

/** 島體、廣場與所有花木合成一個幾何，一次畫完 */
function buildLand(radius: number, questCount: number) {
  const k = new ToyKit();
  const rnd = seeded(41);
  islandBase(k, radius, PHASE, HEIGHT, rnd);
  // 中央廣場
  k.add(blob(1.75, 2.4, [{ offset: -0.05, y: 0.03 }, { offset: 0, y: 0 }], 48), TOY.path, undefined, { shade: 0 });
  k.cyl(0.95, 1, 0.04, TOY.wall, [0, 0.01, 0], { shade: 0 }, 32);
  for (const d of decorations(questCount)) {
    if (d.type === "tree") tree(k, [d.x, 0, d.z], d.size * 1.15, d.tone);
    else if (d.type === "flower") flowers(k, [d.x, 0, d.z], d.turn, PETALS[Math.floor(d.tone * PETALS.length)], d.size * 1.25);
    else if (d.tone < 0.5) k.ball(0.3 * d.size, TOY.stone, [d.x, 0.1, d.z], { s: [1.25, 0.75, 1], r: [0, d.turn, 0] });
    else {
      k.ball(0.32 * d.size, TOY.leaf, [d.x, 0.2, d.z]);
      k.ball(0.22 * d.size, TOY.leafLight, [d.x + 0.25, 0.14, d.z + 0.1]);
    }
  }
  return k.build();
}

export function Land({
  radius,
  questCount,
  time,
  still,
  onGround,
}: {
  radius: number;
  questCount: number;
  time: TimeOfDay;
  still: boolean;
  onGround: (p: Point) => void;
}) {
  const geometry = useMemo(() => buildLand(radius, questCount), [radius, questCount]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return; // 拖曳視角，不是點擊
    e.stopPropagation();
    onGround({ x: e.point.x, z: e.point.z });
  };
  return (
    <group>
      <mesh geometry={geometry} castShadow receiveShadow raycast={noRaycast}>
        <meshLambertMaterial vertexColors />
      </mesh>
      {/* 點地面用簡單的圓面，不必逐一比對花木 */}
      <mesh rotation-x={-Math.PI / 2} onClick={click}>
        <circleGeometry args={[radius, 32]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <group position-y={-HEIGHT}>
        <Sea places={PLACES} phases={PHASES} extent={radius} radius={radius} time={time} still={still} />
      </group>
    </group>
  );
}

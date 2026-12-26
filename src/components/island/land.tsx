"use client";

import { useEffect, useMemo } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import { PLAZA_R, decorations, type Point } from "@/lib/island/layout";
import { seeded } from "@/lib/island/random";
import type { IslandShape } from "@/lib/island/shape";
import { blob, flowers, islandBase, tree } from "./nature";
import { TOY, type TimeOfDay } from "./palette";
import { Sea } from "./sea";
import { ToyKit } from "./toy-kit";

/** 島面離海面的高度 */
const HEIGHT = 1.7;
const PETALS = ["#ffffff", "#ffffff", "#ffe08a", "#ffb7c5"];
const PLACES = [{ x: 0, z: 0 }];
const noRaycast = () => {};

/** 島體、廣場與所有花木；height 是島面離海面的高度。首頁群島的縮小版也用這一份 */
export function layLand(k: ToyKit, shape: IslandShape, height: number) {
  const rnd = seeded(41);
  islandBase(k, shape, height, rnd);
  // 中央廣場
  k.add(blob((a) => PLAZA_R - 0.95 + 0.16 * Math.sin(3 * a + 2.4) + 0.09 * Math.sin(5 * a + 4.8), [{ offset: -0.05, y: 0.03 }, { offset: 0, y: 0 }], 48), TOY.path, undefined, { shade: 0 });
  for (const d of decorations(shape)) {
    if (d.type === "tree") tree(k, [d.x, 0, d.z], d.size * 1.15, d.tone);
    else if (d.type === "flower") flowers(k, [d.x, 0, d.z], d.turn, PETALS[Math.floor(d.tone * PETALS.length)], d.size * 1.25);
    else if (d.tone < 0.5) k.ball(0.3 * d.size, TOY.stone, [d.x, 0.1, d.z], { s: [1.25, 0.75, 1], r: [0, d.turn, 0] });
    else {
      k.ball(0.32 * d.size, TOY.leaf, [d.x, 0.2, d.z]);
      k.ball(0.22 * d.size, TOY.leafLight, [d.x + 0.25, 0.14, d.z + 0.1]);
    }
  }
}

/** 合成一個幾何，一次畫完 */
function buildLand(shape: IslandShape) {
  const k = new ToyKit();
  layLand(k, shape, HEIGHT);
  return k.build();
}

export function Land({
  shape,
  time,
  still,
  onGround,
}: {
  shape: IslandShape;
  time: TimeOfDay;
  still: boolean;
  onGround: (p: Point) => void;
}) {
  const geometry = useMemo(() => buildLand(shape), [shape]);
  const ground = useMemo(() => blob(shape.at, [{ offset: 0, y: 0 }], 90), [shape]);
  const shapes = useMemo(() => [shape], [shape]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => ground.dispose(), [ground]);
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
      {/* 點地面用簡單的平面，不必逐一比對花木 */}
      <mesh geometry={ground} onClick={click}>
        <meshBasicMaterial visible={false} />
      </mesh>
      <group position-y={-HEIGHT}>
        <Sea places={PLACES} shapes={shapes} extent={shape.reach} time={time} still={still} />
      </group>
    </group>
  );
}

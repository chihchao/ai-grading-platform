"use client";

import * as THREE from "three";
import { GUILD } from "@/lib/island/layout";
import type { IslandWorld } from "@/lib/island/world";
import { Block, Model, Site, model } from "./buildings";
import { TOY } from "./palette";
import type { ToyKit } from "./toy-kit";

const ROOF_TOP = 3.15;
export const GUILD_LABEL_HEIGHT = ROOF_TOP + 1;

export const GUILD_WINDOWS: [number, number, number][] = [[-0.68, 0.72, 0.83], [0.68, 0.72, 0.83], [-0.6, 1.62, 0.93], [0.6, 1.62, 0.93]];

/** 兩層木屋：石造底座、外挑的二樓、橘色大屋頂與盾牌招牌，門口有佈告欄 */
export function guildHall(k: ToyKit) {
  k.box(2.3, 0.14, 1.9, TOY.stone, [0, 0, 0]);
  k.box(2, 1.05, 1.6, TOY.cream, [0, 0.1, 0]);
  k.box(2.06, 0.3, 1.66, TOY.stone, [0, 0.1, 0]);
  // 二樓外挑
  k.box(2.24, 0.14, 1.84, TOY.darkWood, [0, 1.12, 0]);
  k.box(2.14, 0.8, 1.76, TOY.cream, [0, 1.22, 0]);
  k.box(2.24, 0.12, 1.84, TOY.darkWood, [0, 1.95, 0]);
  for (const x of [-1, 1]) {
    for (const z of [-0.8, 0.8]) k.box(0.15, 1.05, 0.15, TOY.wood, [x * 0.97, 0.12, z]);
    for (const z of [-0.87, 0.87]) k.box(0.15, 0.8, 0.12, TOY.wood, [x * 1.02, 1.22, z]);
    k.box(0.1, 0.8, 0.06, TOY.wood, [x * 0.27, 1.22, 0.88]);
  }
  // 山牆與屋頂
  const gable = new THREE.Shape([new THREE.Vector2(-1.05, 0), new THREE.Vector2(1.05, 0), new THREE.Vector2(0, 1)]);
  k.add(new THREE.ExtrudeGeometry(gable, { depth: 1.7, bevelEnabled: false }), TOY.cream, [0, 2, -0.85]);
  for (const s of [-1, 1]) {
    k.box(1.72, 0.15, 2.15, TOY.orange, [s * 0.62, 2.42, 0], { r: [0, 0, -s * 0.76] });
    k.box(1.74, 0.1, 0.12, TOY.darkWood, [s * 0.62, 2.41, 1.07], { r: [0, 0, -s * 0.76] });
  }
  k.box(0.2, 0.14, 2.24, TOY.wood, [0, 3.02, 0]);
  k.box(0.32, 0.9, 0.32, TOY.stone, [0.72, 2.3, -0.45]);
  k.box(0.4, 0.1, 0.4, TOY.darkWood, [0.72, 3.18, -0.45]);
  // 山牆上的盾牌與交叉雙劍
  k.disc(0.36, 0.1, TOY.gold, [0, 2.36, 0.92]);
  k.disc(0.3, 0.13, TOY.navy, [0, 2.36, 0.92]);
  for (const s of [-1, 1]) {
    k.add(new THREE.BoxGeometry(0.06, 0.46, 0.04), TOY.cream, [0, 2.38, 1], { r: [0, 0, s * 0.75], shade: 0 });
    k.add(new THREE.BoxGeometry(0.17, 0.045, 0.05), TOY.gold, [s * 0.1, 2.27, 1.01], { r: [0, 0, s * 0.75], shade: 0 });
  }
  // 雙開門與門簷
  k.box(0.78, 0.86, 0.08, TOY.darkWood, [0, 0.14, 0.81]);
  for (const s of [-1, 1]) {
    k.box(0.33, 0.76, 0.08, TOY.wood, [s * 0.175, 0.14, 0.84]);
    k.ball(0.035, TOY.gold, [s * 0.06, 0.52, 0.9]);
  }
  k.box(1, 0.1, 0.42, TOY.green, [0, 1.02, 0.98], { r: [0.28, 0, 0] });
  k.box(0.9, 0.08, 0.3, TOY.stone, [0, 0, 1.03]);
  // 窗框
  for (const [x, y, z] of GUILD_WINDOWS) {
    k.box(0.4, 0.44, 0.05, TOY.wood, [x, y - 0.22, z - 0.02]);
    k.box(0.44, 0.07, 0.12, TOY.darkWood, [x, y - 0.26, z + 0.02]);
  }
  // 門邊的佈告欄與木桶
  k.at([0.82, 0, 1.12], 0.15, () => {
    for (const x of [-0.27, 0.27]) k.cyl(0.035, 0.04, 0.74, TOY.darkWood, [x, 0, 0]);
    k.box(0.64, 0.42, 0.06, TOY.wood, [0, 0.28, 0]);
    k.box(0.74, 0.07, 0.18, TOY.orange, [0, 0.72, 0]);
    k.box(0.17, 0.2, 0.02, "#fffdf5", [-0.18, 0.42, 0.04]);
    k.box(0.17, 0.16, 0.02, "#ffe08a", [0.03, 0.34, 0.04]);
    k.box(0.14, 0.18, 0.02, "#ffb7c5", [0.21, 0.45, 0.04]);
  });
  k.cyl(0.16, 0.16, 0.36, TOY.wood, [-0.88, 0, 1.06]);
  for (const y of [0.06, 0.25]) k.cyl(0.17, 0.17, 0.04, TOY.darkWood, [-0.88, y, 1.06]);
}

/** 未讀公告的信封 */
function Envelope() {
  return (
    <group position={[0, 0.2, 0]}>
      <Block color="#fffdf5">
        <boxGeometry args={[0.6, 0.4, 0.08]} />
      </Block>
      {[-1, 1].map((s) => (
        <Block key={s} color={TOY.wood} position={[s * 0.14, 0.08, 0.045]} rotation-z={s * 0.62}>
          <boxGeometry args={[0.35, 0.035, 0.02]} />
        </Block>
      ))}
      <Block color="#e5484d" position={[0.3, 0.2, 0.04]}>
        <sphereGeometry args={[0.1, 16, 12]} />
      </Block>
    </group>
  );
}

/** 冒險者公會：公告與交流的入口（SPEC 5.6） */
export function Guild({ world, unread, still }: { world: IslandWorld; unread: number; still: boolean }) {
  return (
    <Site place={GUILD} world={world} still={still} padColor={TOY.gold} padGlow={0.15} markerTop={ROOF_TOP + 0.25} marker={unread > 0 && <Envelope />} markerFacesCamera>
      <Model geometry={model("guild", false, guildHall)} />
      {GUILD_WINDOWS.map(([x, y, z]) => (
        <mesh key={`${x},${y}`} position={[x, y, z + 0.01]}>
          <boxGeometry args={[0.28, 0.32, 0.05]} />
          <meshLambertMaterial color="#ffe9a3" emissive="#ffb84d" emissiveIntensity={0.35} />
        </mesh>
      ))}
    </Site>
  );
}

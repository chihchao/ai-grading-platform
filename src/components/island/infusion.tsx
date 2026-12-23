"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { QuestSpot } from "@/lib/island/layout";
import { seeded } from "@/lib/island/random";
import type { IslandWorld } from "@/lib/island/world";
import { markerHeight } from "./buildings";
import { CRYSTAL_COLOR, GOLD } from "./palette";

export type IslandInfusion = { id: string; assignmentId: string };

const MOTES = 44;
/** 作品舉起後開始化成光點的時間、每顆光點的飛行時間（秒） */
const RELEASE = 0.7;
const FLIGHT = 0.8;
const STAGGER = 0.65;

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** 繳交成功：角色舉起作品，作品化成光點飛進任務水晶（SPEC 3.4）。height 是作品懸浮的高度 */
export function Infusion({ infusion, world, spots, height }: { infusion: IslandInfusion; world: IslandWorld; spots: QuestSpot[]; height: number }) {
  const spot = spots.find((s) => s.quest.id === infusion.assignmentId);
  const paper = useRef<THREE.Group>(null);
  const motes = useRef<THREE.InstancedMesh>(null);
  const age = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const line = spot?.quest.line ?? "main";
  const pieces = useMemo(() => {
    const rnd = seeded(37);
    return Array.from({ length: MOTES }, (_, i) => ({
      wait: RELEASE + (i / MOTES) * STAGGER,
      from: [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.3],
      bend: [(rnd() - 0.5) * 1.8, 0.5 + rnd() * 1.1, (rnd() - 0.5) * 1.8],
      rise: rnd(),
      size: 0.05 + rnd() * 0.055,
    }));
  }, []);

  useEffect(() => {
    world.infuse(infusion.assignmentId);
    return () => world.endInfusion();
  }, [world, infusion]);

  useLayoutEffect(() => {
    const color = new THREE.Color();
    for (let i = 0; i < MOTES; i++) motes.current?.setColorAt(i, color.set(i % 3 ? CRYSTAL_COLOR[line] : GOLD));
  }, [line]);

  useFrame((_, dt) => {
    if (!spot || !paper.current || !motes.current) return;
    age.current += Math.min(dt, 0.25); // 畫面更新慢時也要跟上，視窗會準時打開
    const t = age.current;
    const { player } = world;

    const grow = clamp01(t / 0.35) * (1 - clamp01((t - RELEASE) / 0.5));
    paper.current.position.set(player.x, height - 0.5 * (1 - clamp01(t / 0.35)), player.z);
    paper.current.rotation.y = world.camera.theta + Math.sin(t * 5) * 0.25;
    paper.current.scale.setScalar(Math.max(0.001, grow));

    const top = markerHeight(spot) - 0.3;
    let arrived = 0;
    pieces.forEach((p, i) => {
      const raw = (t - p.wait) / FLIGHT;
      const k = clamp01(raw);
      if (raw >= 1) arrived++;
      const u = k * k * (3 - 2 * k);
      // 二次曲線：作品 → 半空 → 水晶
      const curve = (a: number, b: number, bend: number) => (1 - u) * (1 - u) * a + 2 * u * (1 - u) * ((a + b) / 2 + bend) + u * u * b;
      dummy.position.set(
        curve(player.x + p.from[0], spot.x, p.bend[0]),
        curve(height + p.from[1], top * (0.3 + p.rise * 0.45), p.bend[1]),
        curve(player.z + p.from[2], spot.z, p.bend[2]),
      );
      dummy.scale.setScalar(raw <= 0 || raw >= 1 ? 0 : p.size * Math.min(1, k * 6));
      dummy.updateMatrix();
      motes.current!.setMatrixAt(i, dummy.matrix);
    });
    motes.current.instanceMatrix.needsUpdate = true;
    world.absorb(arrived / MOTES);
  });

  if (!spot) return null;
  return (
    <>
      <group ref={paper} scale={0.001}>
        <mesh castShadow>
          <boxGeometry args={[0.5, 0.64, 0.05]} />
          <meshLambertMaterial color="#fffaf0" emissive="#fffaf0" emissiveIntensity={0.25} />
        </mesh>
        {[0.17, 0.05, -0.07, -0.19].map((y, i) => (
          <mesh key={y} position={[i === 3 ? -0.07 : 0, y, 0]}>
            <boxGeometry args={[i === 3 ? 0.2 : 0.34, 0.045, 0.07]} />
            <meshLambertMaterial color={i === 0 ? CRYSTAL_COLOR[line] : "#cdbfa6"} />
          </mesh>
        ))}
      </group>
      <instancedMesh ref={motes} args={[undefined, undefined, MOTES]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial />
      </instancedMesh>
    </>
  );
}

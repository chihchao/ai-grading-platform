"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { QuestSpot } from "@/lib/island/layout";
import { seeded } from "@/lib/island/random";
import type { IslandWorld } from "@/lib/island/world";
import { markerHeight } from "./buildings";
import { CONFETTI_COLORS, GOLD } from "./palette";

export type IslandCelebration = { id: string; assignmentId: string; levelUp: boolean };

const PER_BURST = 60;
const LIFE = 3;
const GRAVITY = 7;

/** 彩紙從一點噴出再落地。位置由經過時間直接算出，不逐格累加 */
function Burst({ x, y, z, seed }: { x: number; y: number; z: number; seed: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const age = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const pieces = useMemo(() => {
    const rnd = seeded(seed);
    return Array.from({ length: PER_BURST }, () => {
      const angle = rnd() * Math.PI * 2;
      const out = 0.6 + rnd() * 1.9;
      return { vx: Math.cos(angle) * out, vy: 4 + rnd() * 3, vz: Math.sin(angle) * out, spin: 3 + rnd() * 8, size: 0.7 + rnd() * 0.6 };
    });
  }, [seed]);

  useLayoutEffect(() => {
    const color = new THREE.Color();
    for (let i = 0; i < PER_BURST; i++) mesh.current?.setColorAt(i, color.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length]));
  }, []);

  useFrame((_, dt) => {
    if (!mesh.current) return;
    age.current += Math.min(dt, 0.05);
    const t = age.current;
    const fade = Math.min(1, Math.max(0, (LIFE - t) / 0.6));
    pieces.forEach((p, i) => {
      const height = y + p.vy * t - (GRAVITY * t * t) / 2;
      const landed = height < 0.06;
      // 落地後停在落地的位置
      const air = landed ? (p.vy + Math.sqrt(p.vy * p.vy + 2 * GRAVITY * (y - 0.06))) / GRAVITY : t;
      dummy.position.set(x + p.vx * air, Math.max(0.06, height), z + p.vz * air);
      dummy.rotation.set(landed ? -Math.PI / 2 : p.spin * t, p.spin, landed ? 0 : p.spin * t * 0.6);
      dummy.scale.setScalar(p.size * fade);
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, PER_BURST]} frustumCulled={false}>
      <planeGeometry args={[0.13, 0.2]} />
      <meshBasicMaterial side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

/** 升級：金色光柱與往上升的光環，跟著角色 */
function LevelUp({ world }: { world: IslandWorld }) {
  const group = useRef<THREE.Group>(null);
  const beam = useRef<THREE.MeshBasicMaterial>(null);
  const rings = useRef<THREE.Group>(null);
  const age = useRef(0);
  useFrame((_, dt) => {
    age.current += Math.min(dt, 0.05);
    const t = age.current;
    const fade = Math.min(1, t * 4) * Math.min(1, Math.max(0, (LIFE - t) / 0.8));
    group.current?.position.set(world.player.x, 0, world.player.z);
    if (beam.current) beam.current.opacity = 0.35 * fade;
    rings.current?.children.forEach((ring, i) => {
      const k = (t * 0.8 + i / 3) % 1;
      ring.position.y = 0.1 + k * 2.6;
      ((ring as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (1 - k) * fade;
    });
  });
  return (
    <group ref={group}>
      <mesh position={[0, 1.8, 0]}>
        <cylinderGeometry args={[0.75, 0.9, 3.6, 32, 1, true]} />
        <meshBasicMaterial ref={beam} color={GOLD} transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <group ref={rings}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.95, 0.05, 10, 40]} />
            <meshBasicMaterial color="#fff0b0" transparent opacity={0} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** 完成任務的慶祝：角色跳躍，角色與任務建築噴出彩紙；升級時再加上光柱 */
export function Celebration({ celebration, world, spots }: { celebration: IslandCelebration; world: IslandWorld; spots: QuestSpot[] }) {
  const spot = spots.find((s) => s.quest.id === celebration.assignmentId);
  const [x, z] = useMemo(() => [world.player.x, world.player.z], [world]);
  useEffect(() => world.cheer(celebration.levelUp ? 2.6 : 1.4), [world, celebration]);
  return (
    <>
      <Burst x={x} y={1} z={z} seed={11} />
      {spot && <Burst x={spot.x} y={markerHeight(spot)} z={spot.z} seed={23} />}
      {celebration.levelUp && <LevelUp world={world} />}
    </>
  );
}

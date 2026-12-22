"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { decorations, type Decoration, type Point } from "@/lib/island/layout";
import { islandRock, islandTop } from "./geometry";
import { LAND } from "./palette";

type Part = {
  geometry: THREE.BufferGeometry;
  /** 相對於裝飾底部的高度 */
  y: number;
  colors: readonly string[];
};

const TREE: Part[] = [
  { geometry: new THREE.CylinderGeometry(0.1, 0.15, 0.6, 5), y: 0.3, colors: ["#7a4a2a"] },
  { geometry: new THREE.ConeGeometry(0.62, 1.05, 6), y: 0.95, colors: ["#2e9a55", "#288a4c", "#3a9f4b"] },
  { geometry: new THREE.ConeGeometry(0.44, 0.85, 6), y: 1.5, colors: ["#3fb866", "#38ab5d", "#55bd5c"] },
];
const ROCK: Part[] = [{ geometry: new THREE.DodecahedronGeometry(0.34, 0), y: 0.12, colors: [LAND.stone, "#868f99", "#abb3bb"] }];
const FLOWER: Part[] = [
  { geometry: new THREE.ConeGeometry(0.09, 0.2, 4), y: 0.08, colors: ["#3f9c3a"] },
  { geometry: new THREE.OctahedronGeometry(0.085, 0), y: 0.22, colors: ["#ffffff", "#ffd23f", "#ff8fab", "#b9a2ff"] },
];
const PARTS: Record<Decoration["type"], Part[]> = { tree: TREE, rock: ROCK, flower: FLOWER };

/** 同一種零件用一次繪製畫完，減輕手機負擔 */
function Instances({ items, part }: { items: Decoration[]; part: Part }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    items.forEach((d, i) => {
      o.position.set(d.x, part.y * d.size, d.z);
      o.rotation.y = d.turn;
      o.scale.setScalar(d.size);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.set(part.colors[Math.floor(d.tone * part.colors.length)]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, part]);
  return (
    <instancedMesh key={items.length} ref={ref} args={[part.geometry, undefined, items.length]} castShadow receiveShadow>
      <meshLambertMaterial flatShading />
    </instancedMesh>
  );
}

function Decorations({ questCount }: { questCount: number }) {
  const groups = useMemo(() => {
    const all = decorations(questCount);
    return (Object.keys(PARTS) as Decoration["type"][]).map((type) => ({ type, items: all.filter((d) => d.type === type) }));
  }, [questCount]);
  return groups.flatMap(({ type, items }) =>
    PARTS[type].map((part, i) => <Instances key={`${type}${i}`} items={items} part={part} />),
  );
}

export function Land({ radius, questCount, onGround }: { radius: number; questCount: number; onGround: (p: Point) => void }) {
  const top = useMemo(() => islandTop(radius), [radius]);
  const rock = useMemo(() => islandRock(radius), [radius]);
  useEffect(
    () => () => {
      top.dispose();
      rock.dispose();
    },
    [top, rock],
  );
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return; // 拖曳視角，不是點擊
    e.stopPropagation();
    onGround({ x: e.point.x, z: e.point.z });
  };
  return (
    <group>
      <mesh geometry={top} receiveShadow onClick={click}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <mesh geometry={rock}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      {/* 中央廣場 */}
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <cylinderGeometry args={[1.5, 1.6, 0.06, 8]} />
        <meshLambertMaterial color={LAND.path} flatShading />
      </mesh>
      <mesh position={[0, 0.045, 0]} rotation-y={0.4} receiveShadow>
        <cylinderGeometry args={[0.95, 0.95, 0.06, 8]} />
        <meshLambertMaterial color="#e8dcbd" flatShading />
      </mesh>
      <Decorations questCount={questCount} />
    </group>
  );
}

const PUFFS = [
  [0, 0, 0, 1],
  [0.95, -0.12, 0.1, 0.7],
  [-0.9, -0.15, -0.1, 0.75],
] as const;

export function Clouds({ radius, color }: { radius: number; color: string }) {
  return [0.4, 2.3, 4.2].map((a, i) => (
    <group key={a} position={[Math.cos(a) * (radius + 6), 1.5 + i * 1.6, Math.sin(a) * (radius + 6)]} rotation-y={Math.PI / 2 - a}>
      {PUFFS.map(([x, y, z, s]) => (
        <mesh key={x} position={[x, y, z]} scale={[s, s * 0.6, s * 0.8]}>
          <icosahedronGeometry args={[1, 1]} />
          <meshLambertMaterial color={color} flatShading />
        </mesh>
      ))}
    </group>
  ));
}

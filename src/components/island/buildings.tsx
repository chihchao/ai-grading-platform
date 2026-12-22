"use client";

import { useRef, type ReactNode } from "react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import type * as THREE from "three";
import type { QuestLine, QuestSpot, QuestStatus } from "@/lib/island/layout";
import type { IslandWorld } from "@/lib/island/world";
import { CRYSTAL, PRISM_ROOF, SHARD } from "./geometry";
import { GOLD, GREY, LAND } from "./palette";

type Vec3 = [number, number, number];

/** 平塗色塊；closed 時一律變灰 */
function Block({ color, children, ...props }: { color: string; children?: ReactNode } & Omit<ThreeElements["mesh"], "children">) {
  return (
    <mesh castShadow receiveShadow {...props}>
      {children}
      <meshLambertMaterial color={color} flatShading />
    </mesh>
  );
}

// ---------- 上傳型：水晶 ----------

const CRYSTAL_COLOR: Record<QuestLine, string> = { main: "#3f8cff", side: "#e05cc0" };
const GLOW: Record<QuestStatus, number> = { todo: 0.12, grading: 0.4, completed: 0.55, perfect: 0.5, closed: 0 };

type Shard = { at: Vec3; tilt: Vec3; size: number };
const MAIN_SHARDS: Shard[] = [
  { at: [0.42, 0, 0.12], tilt: [0.1, 0, -0.42], size: 1.05 },
  { at: [-0.4, 0, 0.2], tilt: [0.2, 0.6, 0.45], size: 0.85 },
  { at: [-0.18, 0, -0.42], tilt: [-0.45, 0, 0.18], size: 1.1 },
  { at: [0.3, 0, -0.34], tilt: [-0.4, 0.4, -0.4], size: 0.7 },
  { at: [0.12, 0, 0.46], tilt: [0.5, 0.2, -0.1], size: 0.6 },
];
const SIDE_SHARDS: Shard[] = [
  { at: [0, 0, 0], tilt: [0, 0, 0.05], size: 1.15 },
  { at: [0.24, 0, 0.1], tilt: [0.2, 0, -0.6], size: 0.95 },
  { at: [-0.24, 0, 0.08], tilt: [0.15, 0.5, 0.65], size: 0.9 },
  { at: [0.05, 0, -0.26], tilt: [-0.65, 0, -0.1], size: 0.85 },
  { at: [0.04, 0, 0.3], tilt: [0.8, 0.3, 0], size: 0.65 },
];

function Crystal({ line, status, still }: { line: QuestLine; status: QuestStatus; still: boolean }) {
  const group = useRef<THREE.Group>(null);
  const color = status === "perfect" ? GOLD : status === "closed" ? GREY : CRYSTAL_COLOR[line];
  const shards = line === "main" ? MAIN_SHARDS : SIDE_SHARDS;
  useFrame(({ clock }) => {
    const pulse = status === "grading" && !still ? Math.sin(clock.elapsedTime * 4) * 0.3 : 0;
    group.current?.children.forEach((m) => {
      ((m as THREE.Mesh).material as THREE.MeshLambertMaterial).emissiveIntensity = GLOW[status] + pulse;
    });
  });
  const material = <meshLambertMaterial color={color} emissive={color} emissiveIntensity={GLOW[status]} flatShading />;
  return (
    <>
      <Block color={LAND.stone} position={[0, 0.06, 0]} rotation-y={0.3}>
        <cylinderGeometry args={line === "main" ? [0.62, 0.74, 0.2, 7] : [0.5, 0.6, 0.16, 7]} />
      </Block>
      <group ref={group} position={[0, 0.1, 0]}>
        {line === "main" && (
          <mesh geometry={CRYSTAL} castShadow>
            {material}
          </mesh>
        )}
        {shards.map((s, i) => (
          <mesh key={i} geometry={SHARD} position={s.at} rotation={s.tilt} scale={s.size} castShadow>
            {material}
          </mesh>
        ))}
      </group>
    </>
  );
}

// ---------- 測驗型：房子與風車 ----------

function House({ closed }: { closed: boolean }) {
  const c = (color: string) => (closed ? GREY : color);
  return (
    <>
      <Block color={c("#b9a483")} position={[0, 0.06, 0]}>
        <boxGeometry args={[1.5, 0.12, 1.35]} />
      </Block>
      <Block color={c("#f0cf96")} position={[0, 0.65, 0]}>
        <boxGeometry args={[1.3, 1.1, 1.15]} />
      </Block>
      <Block color={c("#d2503c")} position={[0, 1.65, 0]} rotation-y={Math.PI / 4} geometry={PRISM_ROOF} />
      <Block color={c("#9c5b45")} position={[0.4, 1.75, -0.2]}>
        <boxGeometry args={[0.2, 0.7, 0.2]} />
      </Block>
      <Block color={c("#6e4227")} position={[0, 0.45, 0.59]}>
        <boxGeometry args={[0.4, 0.7, 0.06]} />
      </Block>
      {[-0.44, 0.44].map((x) => (
        <mesh key={x} position={[x, 0.75, 0.585]}>
          <boxGeometry args={[0.24, 0.28, 0.04]} />
          <meshLambertMaterial color={c("#ffe9a3")} emissive="#ffb84d" emissiveIntensity={closed ? 0 : 0.45} flatShading />
        </mesh>
      ))}
    </>
  );
}

function Windmill({ closed, still }: { closed: boolean; still: boolean }) {
  const blades = useRef<THREE.Group>(null);
  const c = (color: string) => (closed ? GREY : color);
  useFrame((_, dt) => {
    if (blades.current && !still && !closed) blades.current.rotation.z -= Math.min(dt, 0.05) * 0.9;
  });
  return (
    <>
      <Block color={c("#b9a483")} position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.66, 0.72, 0.14, 8]} />
      </Block>
      <Block color={c("#f6ecd8")} position={[0, 0.95, 0]} rotation-y={Math.PI / 8}>
        <cylinderGeometry args={[0.38, 0.6, 1.7, 8]} />
      </Block>
      <Block color={c("#2f7f9e")} position={[0, 2.08, 0]} rotation-y={Math.PI / 8}>
        <coneGeometry args={[0.55, 0.6, 8]} />
      </Block>
      <Block color={c("#6e4227")} position={[0, 0.42, 0.53]} rotation-x={-0.12}>
        <boxGeometry args={[0.32, 0.58, 0.08]} />
      </Block>
      <group ref={blades} position={[0, 1.72, 0.62]} rotation-z={0.4}>
        <Block color={c("#6e4227")} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.1, 0.1, 0.34, 6]} />
        </Block>
        {[0, 1, 2, 3].map((i) => (
          <group key={i} rotation-z={(i * Math.PI) / 2}>
            <Block color={c("#8a5a3b")} position={[0, 0.52, 0.06]}>
              <boxGeometry args={[0.06, 0.95, 0.05]} />
            </Block>
            <Block color={c("#f2b134")} position={[0.14, 0.62, 0.06]}>
              <boxGeometry args={[0.24, 0.7, 0.03]} />
            </Block>
          </group>
        ))}
      </group>
    </>
  );
}

// ---------- 狀態標記 ----------

function Marker({ status }: { status: QuestStatus }) {
  if (status === "todo") {
    return (
      <>
        <Block color="#ffd23f" position={[0, 0.3, 0]}>
          <cylinderGeometry args={[0.13, 0.07, 0.4, 5]} />
        </Block>
        <Block color="#ffd23f">
          <octahedronGeometry args={[0.1, 0]} />
        </Block>
      </>
    );
  }
  if (status === "grading") {
    return [0.36, 0.1].map((y, i) => (
      <Block key={y} color="#5cc8f2" position={[0, y, 0]} rotation-x={i ? 0 : Math.PI}>
        <coneGeometry args={[0.17, 0.26, 5]} />
      </Block>
    ));
  }
  if (status === "completed") {
    return (
      <>
        <Block color="#39c46b" position={[-0.11, 0.14, 0]} rotation-z={0.75}>
          <boxGeometry args={[0.1, 0.26, 0.1]} />
        </Block>
        <Block color="#39c46b" position={[0.09, 0.22, 0]} rotation-z={-0.65}>
          <boxGeometry args={[0.1, 0.46, 0.1]} />
        </Block>
      </>
    );
  }
  if (status === "perfect") {
    return (
      <Block color={GOLD} position={[0, 0.24, 0]} scale={[1, 1.25, 1]}>
        <octahedronGeometry args={[0.24, 0]} />
      </Block>
    );
  }
  return (
    <>
      <Block color="#6d727b" position={[0, 0.1, 0]}>
        <boxGeometry args={[0.32, 0.26, 0.14]} />
      </Block>
      <Block color="#6d727b" position={[0, 0.23, 0]}>
        <torusGeometry args={[0.1, 0.03, 4, 6, Math.PI]} />
      </Block>
    </>
  );
}

// ---------- 建築＋石板 ----------

const HEIGHT = { upload: { main: 2.4, side: 1.25 }, quiz: { main: 2.15, side: 2.75 } } as const;
const PAD_COLOR = { upload: CRYSTAL_COLOR, quiz: { main: "#e8744f", side: "#3c9cc0" } } as const;

export function markerHeight({ quest, scale }: QuestSpot): number {
  return HEIGHT[quest.kind][quest.line] * scale + 0.3;
}

export function Building({ spot, world, still }: { spot: QuestSpot; world: IslandWorld; still: boolean }) {
  const { quest } = spot;
  const body = useRef<THREE.Group>(null);
  const marker = useRef<THREE.Group>(null);
  const glow = useRef<THREE.MeshLambertMaterial>(null);
  const hovered = useRef(false);
  const closed = quest.status === "closed";
  const top = markerHeight(spot);
  const padGlow = closed ? 0 : quest.kind === "upload" ? 0.35 : 0.08;

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (body.current) {
      const target = spot.scale * (hovered.current ? 1.08 : 1);
      body.current.scale.setScalar(body.current.scale.x + (target - body.current.scale.x) * Math.min(1, dt * 10));
    }
    if (marker.current) {
      marker.current.position.y = top + (still ? 0 : Math.sin(t * 2.4 + spot.x) * 0.08);
      // 有正反面的標記（勾勾、鎖頭）一律面向鏡頭，其他的旋轉
      const flat = closed || quest.status === "completed" || still;
      marker.current.rotation.y = flat ? world.camera.theta : t * 1.3;
    }
    if (glow.current) {
      const on = world.zone === quest.id || world.targetQuest === quest.id;
      const target = on ? 0.9 : padGlow;
      glow.current.emissiveIntensity += (target - glow.current.emissiveIntensity) * Math.min(1, dt * 8);
    }
  });

  return (
    <group>
      <group
        position={[spot.x, 0, spot.z]}
        rotation-y={spot.rotation}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta <= 6) world.walkToQuest(quest.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          hovered.current = true;
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          hovered.current = false;
          document.body.style.cursor = "";
        }}
      >
        <group ref={body} scale={spot.scale}>
          {quest.kind === "upload" ? (
            <Crystal line={quest.line} status={quest.status} still={still} />
          ) : quest.line === "main" ? (
            <House closed={closed} />
          ) : (
            <Windmill closed={closed} still={still} />
          )}
        </group>
      </group>
      <group ref={marker} position={[spot.x, top, spot.z]} rotation-y={spot.rotation}>
        <Marker status={quest.status} />
      </group>
      <mesh position={[spot.pad.x, 0.04, spot.pad.z]} rotation-y={spot.rotation} receiveShadow>
        <cylinderGeometry args={[0.42, 0.48, 0.08, quest.kind === "upload" ? 6 : 8]} />
        <meshLambertMaterial
          ref={glow}
          color={closed ? GREY : PAD_COLOR[quest.kind][quest.line]}
          emissive={closed ? GREY : PAD_COLOR[quest.kind][quest.line]}
          emissiveIntensity={padGlow}
          flatShading
        />
      </mesh>
    </group>
  );
}

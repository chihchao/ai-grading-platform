"use client";

import { useRef, type ReactNode } from "react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import type { QuestKind, QuestLine, QuestSpot, QuestStatus } from "@/lib/island/layout";
import type { IslandWorld } from "@/lib/island/world";
import { DIAMOND, LONG_CRYSTAL } from "./geometry";
import { CRYSTAL_COLOR, GOLD, GREY, TOY } from "./palette";
import { ToyKit } from "./toy-kit";

type Vec3 = [number, number, number];

/** 單色的圓潤零件 */
function Block({ color, children, ...props }: { color: string; children?: ReactNode } & Omit<ThreeElements["mesh"], "children">) {
  return (
    <mesh castShadow receiveShadow {...props}>
      {children}
      <meshLambertMaterial color={color} />
    </mesh>
  );
}

const luminance = new THREE.Color();
const HSL = { h: 0, s: 0, l: 0 };
/** 任務關閉時整棟變灰，仍保留明暗 */
const grey = (color: string) => `#${luminance.set(color).getHSL(HSL) && luminance.setHSL(0.1, 0.03, 0.35 + HSL.l * 0.4).getHexString()}`;

const models = new Map<string, THREE.BufferGeometry>();
/** 同款建築共用一份幾何，第一次用到才建立 */
function model(name: string, closed: boolean, build: (k: ToyKit) => void): THREE.BufferGeometry {
  const key = `${name}-${closed}`;
  let geometry = models.get(key);
  if (!geometry) {
    const k = new ToyKit(closed ? grey : undefined);
    build(k);
    geometry = k.build();
    models.set(key, geometry);
  }
  return geometry;
}

function Model({ geometry }: { geometry: THREE.BufferGeometry }) {
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshLambertMaterial vertexColors />
    </mesh>
  );
}

// ---------- 上傳型：水晶 ----------

/** 還沒點亮的水晶顏色，仍看得出主線或支線 */
const DIM: Record<QuestLine, string> = { main: "#6a87b0", side: "#ad86a3" };

/** 水晶的顏色與發光：待挑戰最暗，有成績後依最高分比例變亮，滿分為金色 */
function crystalLight(line: QuestLine, status: QuestStatus, mastery: number): { color: string; glow: number } {
  if (status === "closed") return { color: GREY, glow: 0 };
  if (status === "perfect") return { color: GOLD, glow: 0.35 };
  // 有繳交就比待挑戰亮一截，低分也看得出成果
  const light = status === "todo" ? 0 : 0.15 + 0.85 * mastery;
  const color = `#${new THREE.Color(DIM[line]).lerp(new THREE.Color(CRYSTAL_COLOR[line]), light).getHexString()}`;
  return { color, glow: 0.08 + 0.37 * light };
}

type Gem = { at: Vec3; tilt: Vec3; size: number };
/** 主線：長錐形，細的一端插在石座裡，旁邊兩顆小的 */
const LONG_GEMS: Gem[] = [
  { at: [0, -0.12, 0], tilt: [0, 0, 0], size: 1.05 },
  { at: [0.36, -0.08, 0.2], tilt: [0.18, 0.3, -0.32], size: 0.44 },
  { at: [-0.34, -0.08, 0.16], tilt: [0.15, 0.6, 0.36], size: 0.36 },
];
/** 支線：一顆鑽石，尖底立在石座上 */
const DIAMOND_GEMS: Gem[] = [{ at: [0, 0.02, 0], tilt: [0.1, 0, 0.08], size: 1.05 }];

/** 圓潤的石座，旁邊散著小石頭與草叢 */
function crystalBase(k: ToyKit, line: QuestLine) {
  const r = line === "main" ? 0.66 : 0.54;
  k.cyl(r * 0.86, r, 0.18, TOY.stone, [0, 0, 0], undefined, 28);
  k.cyl(r * 0.74, r * 0.8, 0.05, "#c4c6c0", [0, 0.16, 0], undefined, 28);
  k.ball(0.17, TOY.stone, [r * 0.85, 0.07, r * 0.5], { s: [1.2, 0.8, 1] });
  k.ball(0.12, TOY.stone, [-r * 0.95, 0.05, r * 0.35], { s: [1.2, 0.8, 1] });
  k.ball(0.17, TOY.leaf, [-r * 0.75, 0.1, -r * 0.65]);
  k.ball(0.12, TOY.leafLight, [-r * 0.45, 0.08, -r * 0.95]);
}

type CrystalProps = {
  line: QuestLine;
  status: QuestStatus;
  mastery: number;
  still: boolean;
  /** 注入作品時額外的亮度（0–1），每格讀取 */
  charge: () => number;
};

function Crystal({ line, status, mastery, still, charge }: CrystalProps) {
  const group = useRef<THREE.Group>(null);
  const { color, glow } = crystalLight(line, status, mastery);
  const gems = line === "main" ? LONG_GEMS : DIAMOND_GEMS;
  useFrame(({ clock }) => {
    const pulse = status === "grading" && !still ? (Math.sin(clock.elapsedTime * 4) + 1) * 0.3 : 0;
    group.current?.children.forEach((m) => {
      ((m as THREE.Mesh).material as THREE.MeshLambertMaterial).emissiveIntensity = glow + pulse + charge() * 0.8;
    });
  });
  return (
    <>
      <Model geometry={model(`base-${line}`, status === "closed", (k) => crystalBase(k, line))} />
      <group ref={group} position={[0, 0.1, 0]}>
        {gems.map((g, i) => (
          <mesh key={i} geometry={line === "main" ? LONG_CRYSTAL : DIAMOND} position={g.at} rotation={g.tilt} scale={g.size} castShadow>
            <meshLambertMaterial color={color} emissive={color} emissiveIntensity={glow} flatShading />
          </mesh>
        ))}
      </group>
    </>
  );
}

// ---------- 測驗型：房子與風車 ----------

function house(k: ToyKit) {
  k.box(1.55, 0.12, 1.4, TOY.wall, [0, 0, 0]);
  k.box(1.3, 1.1, 1.15, TOY.cream, [0, 0.1, 0]);
  k.box(1.42, 0.1, 1.27, TOY.wall, [0, 1.14, 0]);
  k.add(new THREE.ConeGeometry(1.12, 0.85, 4).toNonIndexed(), TOY.orange, [0, 1.66, 0], { r: [0, Math.PI / 4, 0], s: [1.03, 1, 0.94], flat: true });
  k.box(0.22, 0.62, 0.22, TOY.cream, [0.4, 1.35, -0.2]);
  k.box(0.28, 0.08, 0.28, TOY.orange, [0.4, 1.95, -0.2]);
  k.box(0.4, 0.66, 0.08, TOY.darkWood, [0, 0.12, 0.57]);
  k.ball(0.035, TOY.gold, [0.12, 0.45, 0.63]);
  k.add(new THREE.CylinderGeometry(0.3, 0.3, 0.54, 20, 1, false, 0, Math.PI), TOY.green, [0, 0.8, 0.57], { r: [0, 0, Math.PI / 2], s: [0.7, 1, 1] });
  for (const x of [-0.44, 0.44]) {
    k.box(0.32, 0.38, 0.05, TOY.wood, [x, 0.53, 0.57]);
    k.box(0.34, 0.1, 0.14, TOY.wood, [x, 0.4, 0.63]);
    for (const dx of [-0.09, 0, 0.09]) k.ball(0.06, TOY.leaf, [x + dx, 0.52, 0.64]);
  }
}

function HouseModel({ closed }: { closed: boolean }) {
  return (
    <>
      <Model geometry={model("house", closed, house)} />
      {[-0.44, 0.44].map((x) => (
        <mesh key={x} position={[x, 0.74, 0.59]}>
          <boxGeometry args={[0.22, 0.26, 0.04]} />
          <meshLambertMaterial color={closed ? GREY : "#ffe9a3"} emissive="#ffb84d" emissiveIntensity={closed ? 0 : 0.35} />
        </mesh>
      ))}
    </>
  );
}

function mill(k: ToyKit) {
  k.cyl(0.68, 0.74, 0.14, TOY.wall, [0, 0, 0], undefined, 32);
  k.cyl(0.38, 0.58, 1.7, TOY.cream, [0, 0.1, 0], undefined, 32);
  k.cyl(0.47, 0.49, 0.1, TOY.wall, [0, 1.76, 0], undefined, 32);
  k.add(new THREE.SphereGeometry(0.46, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), TOY.green, [0, 1.84, 0], { s: [1, 1.15, 1] });
  k.ball(0.08, TOY.gold, [0, 2.4, 0]);
  k.box(0.34, 0.58, 0.1, TOY.darkWood, [0, 0.12, 0.53], { r: [-0.1, 0, 0] });
  k.add(new THREE.CylinderGeometry(0.25, 0.25, 0.44, 20, 1, false, 0, Math.PI), TOY.orange, [0, 0.72, 0.5], { r: [0, 0, Math.PI / 2], s: [0.7, 1, 1] });
  k.disc(0.13, 0.08, TOY.wood, [0, 1.18, 0.45]);
  k.disc(0.09, 0.11, TOY.glass, [0, 1.18, 0.45]);
}

function blades(k: ToyKit) {
  k.cyl(0.1, 0.1, 0.34, TOY.darkWood, [0, -0.17, 0], { r: [Math.PI / 2, 0, 0] });
  k.ball(0.12, TOY.gold, [0, 0, 0.17]);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const put = (x: number, y: number): Vec3 => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), 0.08];
    const bar = (w: number, h: number, d: number, color: string, x: number, y: number) =>
      k.add(new THREE.BoxGeometry(w, h, d), color, put(x, y), { r: [0, 0, a], shade: 0.05 });
    bar(0.07, 1, 0.06, TOY.wood, 0, 0.55);
    bar(0.27, 0.72, 0.035, "#fff8e6", 0.16, 0.66);
    for (const y of [0.32, 0.66, 1]) bar(0.3, 0.045, 0.055, TOY.wood, 0.15, y);
  }
}

function WindmillModel({ closed, still }: { closed: boolean; still: boolean }) {
  const spin = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (spin.current && !still && !closed) spin.current.rotation.z -= Math.min(dt, 0.05) * 0.9;
  });
  return (
    <>
      <Model geometry={model("mill", closed, mill)} />
      <group ref={spin} position={[0, 1.72, 0.58]} rotation-z={0.4}>
        <Model geometry={model("blades", closed, blades)} />
      </group>
    </>
  );
}

export function QuestModel({ kind, line, status, mastery, still, charge }: CrystalProps & { kind: QuestKind }) {
  const closed = status === "closed";
  if (kind === "upload") return <Crystal line={line} status={status} mastery={mastery} still={still} charge={charge} />;
  return line === "main" ? <HouseModel closed={closed} /> : <WindmillModel closed={closed} still={still} />;
}

// ---------- 狀態標記（圓潤的小圖示） ----------

function starShape() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.13 : 0.27;
    if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3 }).translate(0, 0, -0.04);
}
const STAR = starShape();

function Marker({ status }: { status: QuestStatus }) {
  if (status === "todo") {
    return (
      <>
        <Block color="#ffd23f" position={[0, 0.34, 0]}>
          <cylinderGeometry args={[0.12, 0.065, 0.32, 16]} />
        </Block>
        <Block color="#ffd23f" position={[0, 0.5, 0]}>
          <sphereGeometry args={[0.12, 16, 12]} />
        </Block>
        <Block color="#ffd23f">
          <sphereGeometry args={[0.09, 16, 12]} />
        </Block>
      </>
    );
  }
  if (status === "grading") {
    return (
      <>
        {[0.34, 0.12].map((y, i) => (
          <Block key={y} color="#7ccdf0" position={[0, y, 0]} rotation-x={i ? 0 : Math.PI}>
            <coneGeometry args={[0.15, 0.24, 20]} />
          </Block>
        ))}
        {[0.48, -0.02].map((y) => (
          <Block key={y} color={TOY.wood} position={[0, y, 0]}>
            <cylinderGeometry args={[0.18, 0.18, 0.05, 20]} />
          </Block>
        ))}
      </>
    );
  }
  if (status === "completed") {
    return (
      <>
        <Block color="#55b85f" position={[-0.11, 0.14, 0]} rotation-z={0.75}>
          <capsuleGeometry args={[0.06, 0.16, 6, 14]} />
        </Block>
        <Block color="#55b85f" position={[0.08, 0.22, 0]} rotation-z={-0.65}>
          <capsuleGeometry args={[0.06, 0.36, 6, 14]} />
        </Block>
      </>
    );
  }
  if (status === "perfect") return <Block color={GOLD} position={[0, 0.24, 0]} geometry={STAR} />;
  return (
    <>
      <Block color="#7d8186" position={[0, 0.1, 0]} rotation-x={Math.PI / 2}>
        <capsuleGeometry args={[0.15, 0.05, 6, 18]} />
      </Block>
      <Block color="#7d8186" position={[0, 0.22, 0]}>
        <torusGeometry args={[0.1, 0.03, 10, 18, Math.PI]} />
      </Block>
    </>
  );
}

// ---------- 建築＋石板 ----------

const HEIGHT = { upload: { main: 2.55, side: 1.25 }, quiz: { main: 2.15, side: 2.75 } } as const;
const PAD_COLOR = { upload: CRYSTAL_COLOR, quiz: { main: TOY.orange, side: TOY.green } } as const;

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
          <QuestModel kind={quest.kind} line={quest.line} status={quest.status} mastery={quest.mastery} still={still} charge={() => world.chargeOf(quest.id)} />
        </group>
      </group>
      <group ref={marker} position={[spot.x, top, spot.z]} rotation-y={spot.rotation}>
        <Marker status={quest.status} />
      </group>
      {/* 建築前的小徑與觸發用的踏板 */}
      <mesh position={[(spot.x + spot.pad.x) / 2, 0.012, (spot.z + spot.pad.z) / 2]} rotation={[-Math.PI / 2, 0, spot.rotation]} scale={[spot.radius + 0.3, spot.radius + 0.75, 1]} receiveShadow>
        <circleGeometry args={[1, 36]} />
        <meshLambertMaterial color={TOY.path} />
      </mesh>
      <mesh position={[spot.pad.x, 0.035, spot.pad.z]} receiveShadow>
        <cylinderGeometry args={[0.46, 0.5, 0.07, 32]} />
        <meshLambertMaterial color={TOY.wood} />
      </mesh>
      <mesh position={[spot.pad.x, 0.06, spot.pad.z]} receiveShadow>
        <cylinderGeometry args={[0.37, 0.39, 0.06, 32]} />
        <meshLambertMaterial
          ref={glow}
          color={closed ? GREY : PAD_COLOR[quest.kind][quest.line]}
          emissive={closed ? GREY : PAD_COLOR[quest.kind][quest.line]}
          emissiveIntensity={padGlow}
        />
      </mesh>
    </group>
  );
}

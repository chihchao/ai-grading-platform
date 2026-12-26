"use client";

import { useRef, type ReactNode } from "react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import type { IslandQuest, Place, QuestKind, QuestLine, QuestSpot, QuestStatus } from "@/lib/island/layout";
import type { IslandWorld } from "@/lib/island/world";
import { DIAMOND, LONG_CRYSTAL } from "./geometry";
import { CRYSTAL_COLOR, GOLD, GREY, TOY } from "./palette";
import { ToyKit } from "./toy-kit";

export type Vec3 = [number, number, number];

/** 單色的圓潤零件 */
export function Block({ color, children, ...props }: { color: string; children?: ReactNode } & Omit<ThreeElements["mesh"], "children">) {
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
export function model(name: string, closed: boolean, build: (k: ToyKit) => void): THREE.BufferGeometry {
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

export function Model({ geometry }: { geometry: THREE.BufferGeometry }) {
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

// ---------- 測驗型：地下城入口與圓形競技場 ----------

const STONE = { base: "#b9b3a6", light: "#cdc7b8", dark: "#9c968b" } as const;
const SAND = "#ecd6a0";
const SLIME = "#6fcf74";

/** 圓丘上的石拱門，階梯往內走下去 */
function dungeon(k: ToyKit) {
  k.ball(0.86, TOY.leaf, [0, 0.1, -0.16], { s: [1, 1.55, 0.86] });
  k.ball(0.42, TOY.leafLight, [-0.52, 0.12, 0.02], { s: [1, 1.2, 1] });
  k.ball(0.4, TOY.leafLight, [0.55, 0.1, -0.1], { s: [1, 1.1, 1] });
  // 門洞與往下的階梯
  k.box(0.72, 0.82, 0.1, "#3a2f33", [0, 0.02, 0.56], { shade: 0 });
  k.disc(0.36, 0.1, "#3a2f33", [0, 0.84, 0.56]);
  k.box(1.3, 0.14, 0.3, STONE.light, [0, 0, 0.78]);
  k.box(0.7, 0.09, 0.14, STONE.base, [0, 0, 0.68]);
  // 石柱與拱圈
  for (const x of [-0.47, 0.47]) {
    k.box(0.28, 0.44, 0.44, STONE.base, [x, 0, 0.52]);
    k.box(0.25, 0.4, 0.42, STONE.light, [x, 0.43, 0.52]);
  }
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 7) * Math.PI;
    k.add(new THREE.BoxGeometry(0.23, 0.2, i === 3 ? 0.5 : 0.42), i % 2 ? STONE.light : STONE.base, [Math.cos(a) * 0.47, 0.84 + Math.sin(a) * 0.47, 0.52], { r: [0, 0, a] });
  }
  // 拱頂的史萊姆徽記
  k.ball(0.13, SLIME, [0, 1.31, 0.79], { s: [1.15, 0.9, 0.5] });
  for (const x of [-0.05, 0.05]) k.ball(0.022, TOY.hair, [x, 1.32, 0.855]);
  // 火把座
  for (const x of [-0.47, 0.47]) {
    k.cyl(0.055, 0.03, 0.26, TOY.darkWood, [x, 0.52, 0.8]);
    k.cyl(0.075, 0.06, 0.05, STONE.dark, [x, 0.76, 0.8]);
  }
  // 散落的石塊
  k.ball(0.17, STONE.base, [-0.78, 0.07, 0.42], { s: [1.2, 0.8, 1] });
  k.ball(0.12, STONE.dark, [0.8, 0.05, 0.4], { s: [1.2, 0.8, 1] });
  k.ball(0.15, STONE.light, [0.3, 1.33, -0.05], { s: [1.2, 0.8, 1] });
}

/** 關閉時放下的鐵柵門 */
function portcullis(k: ToyKit) {
  for (const x of [-0.24, -0.08, 0.08, 0.24]) k.cyl(0.028, 0.028, 1.1, "#6f7478", [x, 0.06, 0.68]);
  for (const y of [0.3, 0.6, 0.9]) k.box(0.68, 0.05, 0.05, "#6f7478", [0, y, 0.68]);
}

/** 旗桿立在原點，旗面往 +x */
function flag(k: ToyKit, color: string, height: number) {
  k.cyl(0.025, 0.03, height, TOY.darkWood, [0, 0, 0]);
  k.ball(0.045, TOY.gold, [0, height + 0.02, 0]);
  k.box(0.34, 0.22, 0.03, color, [0.19, height - 0.25, 0]);
}

/** 隨風擺動的旗幟 */
function Flag({ at, color, height, still }: { at: Vec3; color: string; height: number; still: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current && !still) ref.current.rotation.y = Math.sin(clock.elapsedTime * 1.8 + at[0] * 5) * 0.35;
  });
  return (
    <group ref={ref} position={at}>
      <Model geometry={model(`flag-${color}-${height}`, false, (k) => flag(k, color, height))} />
    </group>
  );
}

function DungeonModel({ status, still }: { status: QuestStatus; still: boolean }) {
  const closed = status === "closed";
  const flames = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (still) return;
    flames.current?.children.forEach((f, i) => f.scale.set(1, 1 + Math.sin(clock.elapsedTime * 9 + i * 2) * 0.14, 1));
  });
  return (
    <>
      <Model geometry={model("dungeon", closed, dungeon)} />
      {closed ? (
        <Model geometry={model("portcullis", false, portcullis)} />
      ) : (
        <>
          {/* 門內透出的火光 */}
          <mesh position={[0, 0.46, 0.615]} scale={[0.27, 0.42, 1]}>
            <circleGeometry args={[1, 28]} />
            <meshLambertMaterial color="#e8894a" emissive="#ff9a3d" emissiveIntensity={0.45} />
          </mesh>
          <group ref={flames}>
            {[-0.47, 0.47].map((x) => (
              <mesh key={x} position={[x, 0.9, 0.8]}>
                <coneGeometry args={[0.075, 0.24, 14]} />
                <meshLambertMaterial color="#ffb53d" emissive="#ff8a1f" emissiveIntensity={0.75} />
              </mesh>
            ))}
          </group>
        </>
      )}
      {(status === "completed" || status === "perfect") && <Flag at={[-0.25, 1.35, -0.1]} color={status === "perfect" ? GOLD : TOY.orange} height={0.7} still={still} />}
    </>
  );
}

const WALL_BLOCKS = 16;
const WALL_R = 0.76;
const ARENA_FLAGS = [1.1, 2.55, -2.55, -1.1];
const SILVER = "#d3d9dd";

/** 圍成一圈的石牆，後高前低，正面是大門 */
function arena(k: ToyKit) {
  k.cyl(0.9, 0.95, 0.12, STONE.light, [0, 0, 0], undefined, 40);
  k.cyl(0.68, 0.68, 0.03, SAND, [0, 0.11, 0], { shade: 0 }, 36);
  for (let i = 1; i < WALL_BLOCKS; i++) {
    const a = (i / WALL_BLOCKS) * Math.PI * 2;
    const h = 0.4 + 0.34 * ((1 - Math.cos(a)) / 2);
    k.at([Math.sin(a) * WALL_R, 0.1, Math.cos(a) * WALL_R], a, () => {
      k.box(0.32, h, 0.22, "#ead9b6", [0, 0, 0]);
      k.box(0.34, 0.08, 0.26, STONE.light, [0, h - 0.02, 0]);
      if (i % 2) k.box(0.2, 0.12, 0.22, "#ead9b6", [0, h + 0.05, 0]);
      else k.box(0.2, 0.28, 0.03, TOY.green, [0, h - 0.32, 0.12]);
    });
  }
  // 大門
  for (const x of [-0.27, 0.27]) {
    k.cyl(0.09, 0.105, 0.8, "#ead9b6", [x, 0.1, WALL_R]);
    k.cyl(0.12, 0.12, 0.07, STONE.light, [x, 0.88, WALL_R]);
  }
  k.box(0.76, 0.17, 0.2, TOY.green, [0, 0.94, WALL_R]);
  // 門上的交叉雙劍盾牌
  k.disc(0.19, 0.06, TOY.gold, [0, 1.04, WALL_R + 0.12]);
  k.disc(0.15, 0.08, TOY.cream, [0, 1.04, WALL_R + 0.12]);
  for (const s of [-1, 1]) {
    k.add(new THREE.BoxGeometry(0.035, 0.25, 0.03), TOY.navy, [0, 1.04, WALL_R + 0.17], { r: [0, 0, s * 0.75], shade: 0 });
    k.add(new THREE.BoxGeometry(0.09, 0.025, 0.035), TOY.orange, [s * 0.05, 0.99, WALL_R + 0.17], { r: [0, 0, s * 0.75], shade: 0 });
  }
}

function slime(k: ToyKit) {
  k.ball(0.23, SLIME, [0, 0.16, 0], { s: [1.1, 0.85, 1.1] });
  k.ball(0.05, "#d9f7d6", [-0.09, 0.3, 0.09]);
  for (const x of [-0.075, 0.075]) k.ball(0.03, TOY.hair, [x, 0.19, 0.235]);
}

/** 打贏後放在場中央的獎盃 */
function trophy(k: ToyKit, color: string) {
  k.box(0.3, 0.14, 0.3, STONE.light, [0, 0, 0]);
  k.cyl(0.04, 0.09, 0.14, color, [0, 0.13, 0]);
  k.cyl(0.16, 0.07, 0.22, color, [0, 0.26, 0], undefined, 24);
  for (const x of [-0.17, 0.17]) k.add(new THREE.TorusGeometry(0.065, 0.02, 8, 16), color, [x, 0.38, 0]);
}

function ArenaModel({ status, still }: { status: QuestStatus; still: boolean }) {
  const closed = status === "closed";
  const hopper = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!hopper.current || still) return;
    const beat = Math.sin(clock.elapsedTime * 4);
    hopper.current.position.y = 0.14 + Math.max(0, beat) * 0.2;
    hopper.current.scale.set(1 - beat * 0.08, 1 + beat * 0.12, 1 - beat * 0.08);
  });
  const won = status === "completed" || status === "perfect";
  const cup = status === "perfect" ? GOLD : SILVER;
  return (
    <>
      <Model geometry={model("arena", closed, arena)} />
      {!closed && ARENA_FLAGS.map((a, i) => (
        <Flag key={a} at={[Math.sin(a) * WALL_R, 0.5, Math.cos(a) * WALL_R]} color={i % 2 ? TOY.orange : TOY.green} height={0.85} still={still} />
      ))}
      {won && (
        <group position={[0, 0.13, 0]}>
          <Model geometry={model(`trophy-${cup}`, false, (k) => trophy(k, cup))} />
        </group>
      )}
      {!closed && !won && (
        <group ref={hopper} position={[0, 0.14, 0]}>
          <Model geometry={model("slime", false, slime)} />
        </group>
      )}
    </>
  );
}

export function QuestModel({ kind, line, status, mastery, still, charge }: CrystalProps & { kind: QuestKind }) {
  if (kind === "upload") return <Crystal line={line} status={status} mastery={mastery} still={still} charge={charge} />;
  return line === "main" ? <DungeonModel status={status} still={still} /> : <ArenaModel status={status} still={still} />;
}

/** 靜止的任務建築，零件與島上相同；首頁群島的縮小版用這一份，整座島才能一次畫完 */
export function layQuest(k: ToyKit, { kind, line, status, mastery }: Pick<IslandQuest, "kind" | "line" | "status" | "mastery">) {
  const closed = status === "closed";
  const won = status === "completed" || status === "perfect";
  const flagAt = (at: Vec3, color: string, height: number) => k.at(at, 0.2, () => flag(k, color, height));
  const body = (build: (k: ToyKit) => void) => (closed ? k.tinted(grey, () => build(k)) : build(k));
  if (kind === "upload") {
    body((b) => crystalBase(b, line));
    const { color } = crystalLight(line, status, mastery);
    for (const { at, tilt, size } of line === "main" ? LONG_GEMS : DIAMOND_GEMS) {
      k.add(line === "main" ? LONG_CRYSTAL : DIAMOND, color, [at[0], at[1] + 0.1, at[2]], { r: tilt, s: [size, size, size], flat: true });
    }
  } else if (line === "main") {
    body(dungeon);
    if (closed) portcullis(k);
    else {
      k.add(new THREE.CircleGeometry(1, 28), "#f79a4a", [0, 0.46, 0.615], { s: [0.27, 0.42, 1], shade: 0 });
      for (const x of [-0.47, 0.47]) k.add(new THREE.ConeGeometry(0.075, 0.24, 14), "#ffb53d", [x, 0.9, 0.8], { shade: 0 });
    }
    if (won) flagAt([-0.25, 1.35, -0.1], status === "perfect" ? GOLD : TOY.orange, 0.7);
  } else {
    body(arena);
    if (!closed) ARENA_FLAGS.forEach((a, i) => flagAt([Math.sin(a) * WALL_R, 0.5, Math.cos(a) * WALL_R], i % 2 ? TOY.orange : TOY.green, 0.85));
    if (won) k.at([0, 0.13, 0], 0, () => trophy(k, status === "perfect" ? GOLD : SILVER));
    else if (!closed) k.at([0, 0.14, 0], 0, () => slime(k));
  }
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

const HEIGHT = { upload: { main: 2.55, side: 1.25 }, quiz: { main: 2.35, side: 1.6 } } as const;
export const PAD_COLOR = { upload: CRYSTAL_COLOR, quiz: { main: TOY.orange, side: TOY.green } } as const;

export function markerHeight({ quest, scale }: QuestSpot): number {
  return HEIGHT[quest.kind][quest.line] * scale + 0.3;
}

type SiteProps = {
  place: Place;
  world: IslandWorld;
  still: boolean;
  scale?: number;
  padColor: string;
  /** 平常的踏板亮度 */
  padGlow: number;
  markerTop: number;
  /** 建築上方的標記；沒有就不顯示 */
  marker: ReactNode;
  /** 標記有正反面：一律面向鏡頭，不旋轉 */
  markerFacesCamera: boolean;
  children: ReactNode;
};

/** 可以走過去觸發的建築：本體、上方標記、小徑與踏板 */
export function Site({ place, world, still, scale = 1, padColor, padGlow, markerTop, marker, markerFacesCamera, children }: SiteProps) {
  const body = useRef<THREE.Group>(null);
  const sign = useRef<THREE.Group>(null);
  const glow = useRef<THREE.MeshLambertMaterial>(null);
  const hovered = useRef(false);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (body.current) {
      const target = scale * (hovered.current ? 1.08 : 1);
      body.current.scale.setScalar(body.current.scale.x + (target - body.current.scale.x) * Math.min(1, dt * 10));
    }
    if (sign.current) {
      sign.current.position.y = markerTop + (still ? 0 : Math.sin(t * 2.4 + place.x) * 0.08);
      sign.current.rotation.y = markerFacesCamera || still ? world.camera.theta : t * 1.3;
    }
    if (glow.current) {
      const target = world.zone === place.id || world.target === place.id ? 0.9 : padGlow;
      glow.current.emissiveIntensity += (target - glow.current.emissiveIntensity) * Math.min(1, dt * 8);
    }
  });

  return (
    <group>
      <group
        position={[place.x, 0, place.z]}
        rotation-y={place.rotation}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta <= 6) world.walkToPlace(place.id);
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
        <group ref={body} scale={scale}>
          {children}
        </group>
      </group>
      <group ref={sign} position={[place.x, markerTop, place.z]} rotation-y={place.rotation}>
        {marker}
      </group>
      {/* 建築前的小徑與觸發用的踏板 */}
      <mesh position={[(place.x + place.pad.x) / 2, 0.012, (place.z + place.pad.z) / 2]} rotation={[-Math.PI / 2, 0, place.rotation]} scale={[place.radius + 0.3, place.radius + 0.75, 1]} receiveShadow>
        <circleGeometry args={[1, 36]} />
        <meshLambertMaterial color={TOY.path} />
      </mesh>
      <mesh position={[place.pad.x, 0.035, place.pad.z]} receiveShadow>
        <cylinderGeometry args={[0.46, 0.5, 0.07, 32]} />
        <meshLambertMaterial color={TOY.wood} />
      </mesh>
      <mesh position={[place.pad.x, 0.06, place.pad.z]} receiveShadow>
        <cylinderGeometry args={[0.37, 0.39, 0.06, 32]} />
        <meshLambertMaterial ref={glow} color={padColor} emissive={padColor} emissiveIntensity={padGlow} />
      </mesh>
    </group>
  );
}

export function Building({ spot, world, still }: { spot: QuestSpot; world: IslandWorld; still: boolean }) {
  const { quest } = spot;
  const closed = quest.status === "closed";
  return (
    <Site
      place={spot}
      world={world}
      still={still}
      scale={spot.scale}
      padColor={closed ? GREY : PAD_COLOR[quest.kind][quest.line]}
      padGlow={closed ? 0 : quest.kind === "upload" ? 0.35 : 0.08}
      markerTop={markerHeight(spot)}
      marker={<Marker status={quest.status} />}
      markerFacesCamera={closed || quest.status === "completed"}
    >
      <QuestModel kind={quest.kind} line={quest.line} status={quest.status} mastery={quest.mastery} still={still} charge={() => world.chargeOf(quest.id)} />
    </Site>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { STATUS_TEXT, islandRadius, questSpots, type IslandQuest, type QuestSpot } from "@/lib/island/layout";
import { IslandWorld, type Direction } from "@/lib/island/world";
import { Avatar } from "./avatar";
import { Building, markerHeight } from "./buildings";
import { Celebration, type IslandCelebration } from "./celebration";
import { Joystick } from "./joystick";
import { Clouds, Land } from "./land";
import { SKY, type TimeOfDay } from "./palette";

const FOV = 42;
/** 任務面板在寬螢幕上的寬度（quest-panel.tsx 的 30rem） */
const PANEL_WIDTH = 480;

const KEYS: Record<string, Direction> = {
  w: "up", arrowup: "up", s: "down", arrowdown: "down",
  a: "left", arrowleft: "left", d: "right", arrowright: "right",
};

type Labels = RefObject<Map<string, HTMLButtonElement>>;

function subscribeMotion(cb: () => void) {
  const q = matchMedia("(prefers-reduced-motion: reduce)");
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
}

/** 每格依序：移動角色 → 擺鏡頭 → 更新標籤位置。放在場景最前面，讓其他元件讀到這一格的數值。 */
function Director({ world, spots, radius, labels, panelOpen }: { world: IslandWorld; spots: QuestSpot[]; radius: number; labels: Labels; panelOpen: boolean }) {
  const size = useThree((s) => s.size);
  const ring = useRef<THREE.Mesh>(null);
  const v = useMemo(() => new THREE.Vector3(), []);
  const shift = useRef({ x: 0, y: 0 });

  useEffect(() => world.setViewport(size.width / size.height, FOV, radius), [world, size, radius]);

  useFrame(({ camera }, dt) => {
    world.update(Math.min(dt, 0.05));
    // 面板打開時把畫面中心移到沒被遮住的地方（寬螢幕往左、手機往上）
    const wide = size.width >= 640;
    const k = Math.min(1, dt * 6);
    shift.current.x += ((panelOpen && wide ? PANEL_WIDTH / 2 : 0) - shift.current.x) * k;
    shift.current.y += ((panelOpen && !wide ? size.height * 0.33 : 0) - shift.current.y) * k;
    (camera as THREE.PerspectiveCamera).setViewOffset(size.width, size.height, shift.current.x, shift.current.y, size.width, size.height);
    const c = world.camera;
    camera.position.set(
      c.x + Math.sin(c.theta) * Math.sin(c.phi) * c.radius,
      0.7 + Math.cos(c.phi) * c.radius,
      c.z + Math.cos(c.theta) * Math.sin(c.phi) * c.radius,
    );
    camera.lookAt(c.x, 0.7, c.z);
    camera.updateMatrixWorld();

    // 離角色近的標籤優先顯示，會重疊的先隱藏
    const distance = (s: QuestSpot) =>
      s.quest.id === world.targetQuest || s.quest.id === world.zone ? -1 : Math.hypot(s.x - world.player.x, s.z - world.player.z);
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    for (const spot of [...spots].sort((a, b) => distance(a) - distance(b))) {
      const el = labels.current.get(spot.quest.id);
      if (!el) continue;
      v.set(spot.x, markerHeight(spot) + 0.6, spot.z).project(camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      el.style.visibility = visible ? "visible" : "hidden";
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      const box = { x, y, w: el.offsetWidth, h: el.offsetHeight };
      const crowded = placed.some((p) => Math.abs(p.x - x) < (p.w + box.w) / 2 && p.y > y - box.h && y > p.y - p.h);
      if (visible && !crowded) placed.push(box);
      el.toggleAttribute("data-crowded", crowded);
    }

    if (ring.current) {
      const { marker } = world;
      ring.current.visible = marker.life > 0;
      ring.current.position.set(marker.x, 0.1, marker.z);
      ring.current.scale.setScalar(1.5 - marker.life * 0.5);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = marker.life;
    }
  });

  return (
    <mesh ref={ring} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[0.24, 0.32, 8]} />
      <meshBasicMaterial color="#ffffff" transparent />
    </mesh>
  );
}

/** 角色被建築擋住時，讓建築變半透明 */
function useOcclusionFade(world: IslandWorld, spots: QuestSpot[]) {
  const groups = useRef(new Map<string, THREE.Group>());
  useFrame((_, dt) => {
    const { player, camera } = world;
    const dx = Math.sin(camera.theta);
    const dz = Math.cos(camera.theta);
    for (const spot of spots) {
      const group = groups.current.get(spot.quest.id);
      if (!group) continue;
      const rx = spot.x - player.x;
      const rz = spot.z - player.z;
      const toward = rx * dx + rz * dz; // 朝鏡頭方向的距離
      const aside = Math.abs(rx * dz - rz * dx);
      const hidden = toward > 0.3 && toward < 0.8 + spot.radius * 2.4 && aside < spot.radius + 0.35;
      const target = hidden ? 0.35 : 1;
      const now = (group.userData.opacity as number | undefined) ?? 1;
      if (now === target) continue;
      const next = Math.abs(target - now) < 0.02 ? target : now + (target - now) * Math.min(1, dt * 8);
      group.userData.opacity = next;
      group.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (!mat) return;
        if (mat.transparent !== next < 1) {
          mat.transparent = next < 1;
          mat.needsUpdate = true;
        }
        mat.opacity = next;
      });
    }
  });
  return groups;
}

function Buildings({ world, spots, still }: { world: IslandWorld; spots: QuestSpot[]; still: boolean }) {
  const groups = useOcclusionFade(world, spots);
  return spots.map((spot) => (
    <group
      key={spot.quest.id}
      ref={(g) => {
        if (g) groups.current.set(spot.quest.id, g);
        else groups.current.delete(spot.quest.id);
      }}
    >
      <Building spot={spot} world={world} still={still} />
    </group>
  ));
}

export type IslandSceneProps = {
  /** 順序就是位置順序，要固定（例如依建立時間） */
  quests: IslandQuest[];
  email: string;
  level: number;
  time: TimeOfDay;
  /** 任務面板是否開著，會遮住部分畫面 */
  panelOpen?: boolean;
  /** 換成新的 id 時播放一次慶祝 */
  celebration?: IslandCelebration | null;
  onQuestEnter: (questId: string) => void;
  onQuestLeave: (questId: string) => void;
};

export default function IslandScene({ quests, email, level, time, panelOpen = false, celebration = null, onQuestEnter, onQuestLeave }: IslandSceneProps) {
  const [world] = useState(() => new IslandWorld());
  const spots = useMemo(() => questSpots(quests), [quests]);
  const radius = islandRadius(quests.length);
  const labels = useRef(new Map<string, HTMLButtonElement>());
  const stage = useRef<HTMLDivElement>(null);
  const still = useSyncExternalStore(subscribeMotion, () => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const sky = SKY[time];

  useEffect(() => world.setIsland(spots, radius), [world, spots, radius]);
  useEffect(() => world.setHandlers(onQuestEnter, onQuestLeave), [world, onQuestEnter, onQuestLeave]);

  // 鍵盤移動
  useEffect(() => {
    // 打字時不移動；在面板裡時方向鍵留給捲動，WASD 仍可移動
    const reserved = (e: KeyboardEvent) =>
      e.target instanceof HTMLElement &&
      e.target.closest(e.key.startsWith("Arrow") ? "input, textarea, select, dialog, [data-panel]" : "input, textarea, select, dialog");
    const down = (e: KeyboardEvent) => {
      const dir = KEYS[e.key.toLowerCase()];
      if (!dir || reserved(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      world.setKey(dir, true);
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      const dir = KEYS[e.key.toLowerCase()];
      if (dir) world.setKey(dir, false);
    };
    const release = () => world.releaseInput();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }, [world]);

  // 拖曳轉視角、雙指與滾輪縮放
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fingers = new Map<number, { x: number; y: number }>();
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const down = (e: PointerEvent) => fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const move = (e: PointerEvent) => {
      const last = fingers.get(e.pointerId);
      if (!last) return;
      const before = fingers.size === 2 ? spread() : 0;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 1) world.orbit(e.clientX - last.x, e.clientY - last.y);
      else if (fingers.size === 2) world.zoom((before - spread()) * 0.03);
    };
    const up = (e: PointerEvent) => fingers.delete(e.pointerId);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      world.zoom(e.deltaY * 0.01);
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }, [world]);

  return (
    <div className="absolute inset-0 overflow-hidden">
      <div ref={stage} className="absolute inset-0 touch-none">
        <Canvas flat shadows="percentage" dpr={[1, 2]} camera={{ fov: FOV, near: 0.1, far: 120 }}>
          <Director world={world} spots={spots} radius={radius} labels={labels} panelOpen={panelOpen} />
          <color attach="background" args={[sky.sky]} />
          <fog attach="fog" args={[sky.sky, 34, 75]} />
          <hemisphereLight args={[sky.hemi[0], sky.hemi[1], sky.hemiPower]} />
          <directionalLight
            key={radius}
            position={[9, 15, 7]}
            color={sky.sun}
            intensity={sky.sunPower}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-bias={-0.0008}
            shadow-normalBias={0.03}
            shadow-camera-left={-radius - 1}
            shadow-camera-right={radius + 1}
            shadow-camera-top={radius + 1}
            shadow-camera-bottom={-radius - 1}
          />
          <Land radius={radius} questCount={quests.length} onGround={(p) => world.walkTo(p)} />
          <Clouds radius={radius} color={time === "day" ? "#ffffff" : "#5a679c"} />
          <Buildings world={world} spots={spots} still={still} />
          <Avatar email={email} level={level} world={world} still={still} />
          {celebration && !still && <Celebration key={celebration.id} celebration={celebration} world={world} spots={spots} />}
        </Canvas>
      </div>

      <div className="pointer-events-none absolute inset-0 isolate overflow-hidden">
        {quests.map((q) => (
          <button
            key={q.id}
            type="button"
            ref={(el) => {
              if (el) labels.current.set(q.id, el);
              else labels.current.delete(q.id);
            }}
            onClick={() => world.walkToQuest(q.id)}
            className={`pointer-events-auto invisible absolute top-0 left-0 max-w-28 rounded-lg border border-line bg-surface/90 transition-opacity data-crowded:pointer-events-none data-crowded:opacity-0 focus-visible:z-10 focus-visible:opacity-100 px-2 py-0.5 text-center text-[11px] leading-snug text-ink shadow-card hover:border-accent focus-visible:outline-2 focus-visible:outline-accent sm:max-w-40 sm:text-xs ${q.status === "closed" ? "opacity-65" : ""}`}
          >
            <span className="block truncate font-medium">{q.title}</span>
            <span className="block text-[10px] text-ink-soft">
              {q.line === "main" ? "主線" : "支線"}・{STATUS_TEXT[q.status]}
            </span>
          </button>
        ))}
      </div>
      <Joystick world={world} />
    </div>
  );
}

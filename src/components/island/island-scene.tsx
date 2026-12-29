"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GUILD, STATUS_TEXT, islandRadius, questSpots, type IslandQuest, type Place, type QuestSpot } from "@/lib/island/layout";
import { panelWidth } from "@/lib/island/panel";
import { courseShape, type IslandShape } from "@/lib/island/shape";
import { IslandWorld, type Direction } from "@/lib/island/world";
import { Avatar, carryHeight } from "./avatar";
import { Building, markerHeight } from "./buildings";
import { GUILD_LABEL_HEIGHT, Guild } from "./guild";
import { Celebration, type IslandCelebration } from "./celebration";
import { Infusion, type IslandInfusion } from "./infusion";
import { Joystick } from "./joystick";
import { Land } from "./land";
import { useStill } from "./scene-host";
import { SKY, type TimeOfDay } from "./palette";

const FOV = 42;
/** 側邊面板與畫面右緣的距離 */
const PANEL_GAP = 12;

const KEYS: Record<string, Direction> = {
  w: "up", arrowup: "up", s: "down", arrowdown: "down",
  a: "left", arrowleft: "left", d: "right", arrowright: "right",
};

type LabelledPlace = Place & { labelHeight: number };
type Labels = RefObject<Map<string, HTMLButtonElement>>;

/** 每格依序：移動角色 → 擺鏡頭 → 更新標籤位置。放在場景最前面，讓其他元件讀到這一格的數值。 */
function Director({ world, places, shape, labels, panelOpen }: { world: IslandWorld; places: LabelledPlace[]; shape: IslandShape; labels: Labels; panelOpen: boolean }) {
  const size = useThree((s) => s.size);
  const ring = useRef<THREE.Mesh>(null);
  const v = useMemo(() => new THREE.Vector3(), []);
  const shift = useRef({ x: 0, y: 0 });

  useEffect(() => world.setViewport(size.width / size.height, FOV, shape), [world, size, shape]);

  useFrame(({ camera }, dt) => {
    world.update(Math.min(dt, 0.05));
    // 面板打開時把畫面中心移到沒被遮住的地方（寬螢幕往左、手機往上）
    const wide = size.width >= 640;
    const k = Math.min(1, dt * 6);
    shift.current.x += ((panelOpen && wide ? (panelWidth(size.width) + PANEL_GAP) / 2 : 0) - shift.current.x) * k;
    shift.current.y += ((panelOpen && !wide && !world.infusing ? size.height * 0.33 : 0) - shift.current.y) * k;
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
    const distance = (s: Place) =>
      s.id === world.target || s.id === world.zone ? -1 : Math.hypot(s.x - world.player.x, s.z - world.player.z);
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    for (const place of [...places].sort((a, b) => distance(a) - distance(b))) {
      const el = labels.current.get(place.id);
      if (!el) continue;
      v.set(place.x, place.labelHeight, place.z).project(camera);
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

/** 角色被建築擋住時，讓建築變半透明；注入作品時也不能擋住目標水晶 */
function useOcclusionFade(world: IslandWorld, places: Place[]) {
  const groups = useRef(new Map<string, THREE.Group>());
  useFrame((_, dt) => {
    const { player, camera, infusing } = world;
    const dx = Math.sin(camera.theta);
    const dz = Math.cos(camera.theta);
    for (const spot of places) {
      const group = groups.current.get(spot.id);
      if (!group) continue;
      const covers = (p: { x: number; z: number }, reach: number) => {
        const rx = spot.x - p.x;
        const rz = spot.z - p.z;
        const toward = rx * dx + rz * dz; // 朝鏡頭方向的距離
        return toward > 0.3 && toward < reach && Math.abs(rx * dz - rz * dx) < spot.radius + 0.35;
      };
      const isTarget = infusing?.id === spot.id;
      const hidden = !isTarget && (covers(player, 0.8 + spot.radius * 2.4) || (infusing !== null && covers(infusing, 5)));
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

function Buildings({ world, spots, places, guild, still }: { world: IslandWorld; spots: QuestSpot[]; places: Place[]; guild: GuildState | undefined; still: boolean }) {
  const groups = useOcclusionFade(world, places);
  const register = (id: string) => (g: THREE.Group | null) => {
    if (g) groups.current.set(id, g);
    else groups.current.delete(id);
  };
  return (
    <>
      {guild && (
        <group ref={register(GUILD.id)}>
          <Guild world={world} unread={guild.unread} still={still} />
        </group>
      )}
      {spots.map((spot) => (
        <group key={spot.id} ref={register(spot.id)}>
          <Building spot={spot} world={world} still={still} />
        </group>
      ))}
    </>
  );
}

/** 冒險者公會；unread 是未讀公告的數量 */
export type GuildState = { unread: number };

/** 建築上方的名稱，位置由 Director 每格更新 */
function Label({ id, labels, world, title, note, dim = false }: { id: string; labels: Labels; world: IslandWorld; title: string; note: string; dim?: boolean }) {
  return (
    <button
      type="button"
      ref={(el) => {
        if (el) labels.current.set(id, el);
        else labels.current.delete(id);
      }}
      onClick={() => world.walkToPlace(id)}
      className={`pointer-events-auto invisible absolute top-0 left-0 max-w-28 rounded-lg border border-line bg-surface/90 transition-opacity data-crowded:pointer-events-none data-crowded:opacity-0 focus-visible:z-10 focus-visible:opacity-100 px-2 py-0.5 text-center text-[11px] leading-snug text-ink shadow-card hover:border-accent focus-visible:outline-2 focus-visible:outline-accent sm:max-w-40 sm:text-xs ${dim ? "opacity-65" : ""}`}
    >
      <span className="block truncate font-medium">{title}</span>
      <span className="block text-[10px] text-ink-soft">{note}</span>
    </button>
  );
}

export type IslandSceneProps = {
  /** 決定島的形狀 */
  courseId: string;
  /** 順序就是位置順序，要固定（例如依建立時間） */
  quests: IslandQuest[];
  email: string;
  level: number;
  time: TimeOfDay;
  /** 任務面板是否開著，會遮住部分畫面 */
  panelOpen?: boolean;
  /** 換成新的 id 時播放一次慶祝 */
  celebration?: IslandCelebration | null;
  /** 剛繳交的任務：播放作品注入水晶的動畫 */
  infusion?: IslandInfusion | null;
  /** 場景可以播放注入動畫時呼叫；回傳取消登記 */
  onStage?: () => () => void;
  /** 有給才會出現公會；走到門口時 onQuestEnter 收到的是 GUILD.id */
  guild?: GuildState;
  onQuestEnter: (questId: string) => void;
  onQuestLeave: (questId: string) => void;
};

export default function IslandScene({ courseId, quests, email, level, time, panelOpen = false, celebration = null, infusion = null, onStage, guild, onQuestEnter, onQuestLeave }: IslandSceneProps) {
  const [world] = useState(() => new IslandWorld());
  const spots = useMemo(() => questSpots(quests), [quests]);
  const hasGuild = guild !== undefined;
  const places = useMemo<LabelledPlace[]>(
    () => [...(hasGuild ? [{ ...GUILD, labelHeight: GUILD_LABEL_HEIGHT }] : []), ...spots.map((s) => ({ ...s, labelHeight: markerHeight(s) + 0.6 }))],
    [spots, hasGuild],
  );
  const radius = islandRadius(quests.length);
  const shape = useMemo(() => courseShape(courseId, radius), [courseId, radius]);
  const labels = useRef(new Map<string, HTMLButtonElement>());
  const stage = useRef<HTMLDivElement>(null);
  const still = useStill();
  const sky = SKY[time];

  useEffect(() => world.setIsland(places, shape), [world, places, shape]);
  useEffect(() => world.setHandlers(onQuestEnter, onQuestLeave), [world, onQuestEnter, onQuestLeave]);

  useEffect(() => (still ? undefined : onStage?.()), [still, onStage]);

  // 鍵盤移動
  useEffect(() => {
    // 島嶼被放大的面板蓋住時不移動；打字時不移動；在面板裡時方向鍵留給捲動，WASD 仍可移動
    const reserved = (e: KeyboardEvent) =>
      e.target instanceof HTMLElement &&
      e.target.closest(e.key.startsWith("Arrow") ? "input, textarea, select, dialog, [data-panel]" : "input, textarea, select, dialog");
    const down = (e: KeyboardEvent) => {
      const dir = KEYS[e.key.toLowerCase()];
      if (!dir || stage.current?.closest("[inert]") || reserved(e) || e.metaKey || e.ctrlKey || e.altKey) return;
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
        <Canvas flat gl={{ stencil: true }} shadows="percentage" dpr={[1, 2]} camera={{ fov: FOV, near: 0.1, far: 120 }}>
          <Director world={world} places={places} shape={shape} labels={labels} panelOpen={panelOpen} />
          <color attach="background" args={[sky.background]} />
          <hemisphereLight args={[sky.hemi[0], sky.hemi[1], sky.hemiPower]} />
          <directionalLight
            key={radius}
            position={[-7, 16, 9]}
            color={sky.sun}
            intensity={sky.sunPower}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-bias={-0.0008}
            shadow-normalBias={0.04}
            shadow-radius={5}
            shadow-intensity={0.6}
            shadow-camera-left={-shape.reach - 1}
            shadow-camera-right={shape.reach + 1}
            shadow-camera-top={shape.reach + 1}
            shadow-camera-bottom={-shape.reach - 1}
          />
          <Land shape={shape} time={time} still={still} onGround={(p) => world.walkTo(p)} />
          <Buildings world={world} spots={spots} places={places} guild={guild} still={still} />
          <Avatar email={email} level={level} world={world} still={still} />
          {infusion && !still && <Infusion key={infusion.id} infusion={infusion} world={world} spots={spots} height={carryHeight(email, level)} />}
          {celebration && !still && <Celebration key={celebration.id} celebration={celebration} world={world} spots={spots} />}
        </Canvas>
      </div>

      <div className="pointer-events-none absolute inset-0 isolate overflow-hidden">
        {guild && <Label id={GUILD.id} labels={labels} world={world} title="冒險者公會" note={guild.unread ? `${guild.unread} 則新公告` : "公告"} />}
        {quests.map((q) => (
          <Label key={q.id} id={q.id} labels={labels} world={world} title={q.title} note={`${q.line === "main" ? "主線" : "支線"}・${STATUS_TEXT[q.status]}`} dim={q.status === "closed"} />
        ))}
      </div>
      <Joystick world={world} />
    </div>
  );
}

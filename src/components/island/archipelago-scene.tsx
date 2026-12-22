"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { COURSE_ISLAND_R, archipelago, assignThemes, facings, islandLinks, islandPhase, type Place, type Theme } from "@/lib/island/course-island";
import { hashString } from "@/lib/island/random";
import { buildIsland, buildLinks, type Mover } from "./course-themes";
import { SKY, type TimeOfDay } from "./palette";
import { Sea } from "./sea";

export type ArchipelagoCourse = { id: string; name: string; note: string };

type Labels = RefObject<Map<string, HTMLElement>>;

/** 視野窄、距離遠，看起來接近等角插圖 */
const FOV = 20;
/** 開場時鏡頭與垂直線的夾角；直式螢幕看得更俯視，前後的島才不會疊在一起 */
const TILT = { landscape: 0.95, portrait: 0.82 };
/** 開場能看到所有島；之後拖曳旋轉、滾輪或雙指縮放、右鍵或雙指平移 */
function CameraRig({ places, still }: { places: Place[]; still: boolean }) {
  const { camera, gl, size } = useThree();
  const controls = useRef<OrbitControls>(null);
  const halfW = Math.max(0, ...places.map((p) => Math.abs(p.x))) + COURSE_ISLAND_R + 0.6;
  const halfD = Math.max(0, ...places.map((p) => Math.abs(p.z)));

  useEffect(() => {
    const tilt = size.width < size.height ? TILT.portrait : TILT.landscape;
    const t = Math.tan((FOV * Math.PI) / 360);
    const wide = (halfW + 2) / (t * (size.width / size.height));
    const tall = ((halfD + COURSE_ISLAND_R) * Math.cos(tilt) + 4) / t;
    const distance = Math.max(wide, tall, 32) + (halfD + 1) * Math.sin(tilt);
    const c = new OrbitControls(camera, gl.domElement);
    c.target.set(0, 1.2, 0);
    camera.position.set(0, 1.2 + Math.cos(tilt) * distance, Math.sin(tilt) * distance);
    c.enableDamping = !still;
    c.screenSpacePanning = false;
    c.minDistance = 16;
    c.maxDistance = distance * 1.3;
    c.minPolarAngle = 0.4;
    c.maxPolarAngle = 1.4;
    c.update();
    controls.current = c;
    return () => c.dispose();
  }, [camera, gl, size.width, size.height, halfW, halfD, still]);

  useFrame(() => {
    const c = controls.current;
    if (!c) return;
    // 平移不離開群島範圍
    const x = THREE.MathUtils.clamp(c.target.x, -halfW, halfW);
    const z = THREE.MathUtils.clamp(c.target.z, -halfD, halfD);
    c.object.position.x += x - c.target.x;
    c.object.position.z += z - c.target.z;
    c.target.set(x, c.target.y, z);
    c.update();
  });
  return null;
}

/** 課名標籤掛在島朝向鏡頭的那一側，不擋住建築 */
function LabelTracker({ courses, places, labels }: { courses: ArchipelagoCourse[]; places: Place[]; labels: Labels }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    const near = Math.atan2(camera.position.x, camera.position.z);
    courses.forEach((c, i) => {
      const el = labels.current.get(c.id);
      if (!el) return;
      v.set(places[i].x + Math.sin(near) * COURSE_ISLAND_R, places[i].y - 0.3, places[i].z + Math.cos(near) * COURSE_ISLAND_R).project(camera);
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      el.style.zIndex = String(Math.round((1 - v.z) * 1e5)); // 近的在上
      el.style.visibility = v.z < 1 ? "visible" : "hidden";
      el.style.transform = `translate(-50%, 0) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    });
  });
  return null;
}

/** 會動的零件：旗子飄、齒輪轉、小船浮沉 */
function MovingPart({ mover, still }: { mover: Mover; still: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current || still) return;
    const t = clock.elapsedTime;
    if (mover.kind === "spin") ref.current.rotation.y = Math.sin(t * 0.6) * 0.5;
    else if (mover.kind === "sway") ref.current.rotation.y = Math.sin(t * 1.4) * 0.22;
    else {
      ref.current.position.y = mover.at[1] + Math.sin(t * 1.3) * 0.05;
      ref.current.rotation.z = Math.sin(t * 1.1) * 0.04;
    }
  });
  return (
    <mesh ref={ref} geometry={mover.geometry} position={mover.at} castShadow receiveShadow>
      <meshLambertMaterial vertexColors />
    </mesh>
  );
}

function CourseIsland({
  courseId,
  theme,
  place,
  turn,
  linkAngles,
  active,
  still,
  onActive,
  onSelect,
}: {
  courseId: string;
  theme: Theme;
  place: Place;
  turn: number;
  linkAngles: number[];
  active: boolean;
  still: boolean;
  onActive: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const model = useMemo(
    () => buildIsland(theme, hashString(courseId), islandPhase(courseId), place.y, turn, linkAngles),
    [courseId, theme, place.y, turn, linkAngles],
  );
  useEffect(
    () => () => {
      model.body.dispose();
      model.movers.forEach((m) => m.geometry.dispose());
    },
    [model],
  );
  const root = useRef<THREE.Group>(null);
  const lift = useRef(0);
  useFrame((_, dt) => {
    if (!root.current) return;
    lift.current += (Number(active) - lift.current) * (still ? 1 : Math.min(1, dt * 8));
    root.current.position.y = place.y + lift.current * 0.18;
    root.current.scale.setScalar(1 + lift.current * 0.03);
  });
  return (
    <group position={[place.x, 0, place.z]}>
      <group ref={root} position-y={place.y}>
        <mesh geometry={model.body} castShadow receiveShadow raycast={noRaycast}>
          <meshLambertMaterial vertexColors />
        </mesh>
        {model.movers.map((m, i) => (
          <MovingPart key={i} mover={m} still={still} />
        ))}
      </group>
      {/* 點擊範圍用簡單的圓柱，不必逐一比對細小零件 */}
      <mesh
        position-y={place.y / 2 + 0.6}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta <= 6) onSelect(courseId); // 拖曳視角時不進入
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          onActive(courseId);
        }}
        onPointerOut={() => onActive(null)}
      >
        <cylinderGeometry args={[COURSE_ISLAND_R * 0.8, COURSE_ISLAND_R, place.y + 1.2, 20]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
}

const noRaycast = () => {};

function Links({ geometry }: { geometry: THREE.BufferGeometry }) {
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow receiveShadow raycast={noRaycast}>
      <meshLambertMaterial vertexColors />
    </mesh>
  );
}

function World({
  courses,
  labels,
  time,
  still,
  active,
  onActive,
  onSelect,
}: {
  courses: ArchipelagoCourse[];
  labels: Labels;
  time: TimeOfDay;
  still: boolean;
  active: string | null;
  onActive: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const portrait = useThree((s) => s.size.width < s.size.height);
  const themes = useMemo(() => assignThemes(courses.map((c) => c.id)), [courses]);
  const phases = useMemo(() => courses.map((c) => islandPhase(c.id)), [courses]);
  const { places, bridges, angles, turns } = useMemo(() => {
    const places = archipelago(themes, portrait);
    const links = islandLinks(places);
    const angles: number[][] = places.map(() => []);
    for (const { from, to } of links) {
      const a = Math.atan2(places[to].z - places[from].z, places[to].x - places[from].x);
      angles[from].push(a);
      angles[to].push(a + Math.PI);
    }
    return { places, angles, turns: facings(places, themes), bridges: buildLinks(links.map(({ from, to }) => ({ a: places[from], b: places[to] }))) };
  }, [themes, portrait]);
  const extent = Math.max(0, ...places.map((p) => Math.hypot(p.x, p.z))) + COURSE_ISLAND_R + 2;
  const light = SKY[time];
  return (
    <>
      <color attach="background" args={[light.background]} />
      <hemisphereLight args={[light.hemi[0], light.hemi[1], light.hemiPower]} />
      <directionalLight
        key={extent}
        position={[-extent * 0.7, extent * 1.8, extent * 0.9]}
        color={light.sun}
        intensity={light.sunPower}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.04}
        shadow-radius={5}
        shadow-intensity={0.6}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-far={extent * 4}
      />
      <CameraRig places={places} still={still} />
      <LabelTracker courses={courses} places={places} labels={labels} />
      <Sea key={courses.length} places={places} phases={phases} extent={extent} time={time} still={still} />
      {bridges && <Links geometry={bridges} />}
      {courses.map((c, i) => (
        <CourseIsland
          key={c.id}
          courseId={c.id}
          theme={themes[i]}
          place={places[i]}
          turn={turns[i]}
          linkAngles={angles[i]}
          active={active === c.id}
          still={still}
          onActive={onActive}
          onSelect={onSelect}
        />
      ))}
    </>
  );
}

/** 首頁的 3D 群島：每門課一座島，點島或課名進入 */
export default function ArchipelagoScene({
  courses,
  time,
  still,
  onSelect,
}: {
  courses: ArchipelagoCourse[];
  time: TimeOfDay;
  still: boolean;
  onSelect: (id: string) => void;
}) {
  const labels = useRef(new Map<string, HTMLElement>());
  const canvas = useRef<HTMLCanvasElement>(null);
  const [active, setActive] = useState<string | null>(null);
  return (
    <div className="absolute inset-0 overflow-hidden">
      <Canvas
        ref={canvas}
        flat
        gl={{ stencil: true }}
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ fov: FOV, near: 0.5, far: 400 }}
        style={{ touchAction: "none", cursor: active ? "pointer" : "grab" }}
      >
        <World courses={courses} labels={labels} time={time} still={still} active={active} onActive={setActive} onSelect={onSelect} />
      </Canvas>
      <ul
        aria-label="我的課程"
        className="pointer-events-none absolute inset-0 isolate overflow-hidden"
        onWheel={(e) => canvas.current?.dispatchEvent(new WheelEvent("wheel", e.nativeEvent))} // 滑鼠停在課名上也能縮放
      >
        {courses.map((c) => (
          <li
            key={c.id}
            ref={(el) => {
              if (el) labels.current.set(c.id, el);
              else labels.current.delete(c.id);
            }}
            className="invisible absolute top-0 left-0"
          >
            <Link
              href={`/courses/${c.id}`}
              className={`pointer-events-auto block w-max max-w-36 rounded-xl border bg-surface/90 px-3 py-1 text-center shadow-card focus-visible:outline-2 focus-visible:outline-accent sm:max-w-56 ${active === c.id ? "border-accent" : "border-line"}`}
              onPointerEnter={() => setActive(c.id)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(c.id)}
              onBlur={() => setActive(null)}
            >
              <span className="heading block truncate text-sm text-ink sm:text-base">{c.name}</span>
              <span className="block truncate text-[11px] text-ink-soft sm:text-xs">{c.note}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

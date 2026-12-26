"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { avatarLook, type AvatarLook } from "@/lib/island/avatar-look";
import type { IslandWorld } from "@/lib/island/world";
import { GOLD } from "./palette";

const INK = "#23202b";
const SIDES = [-1, 1] as const;

function Mat({ color, glow = 0 }: { color: string; glow?: number }) {
  return <meshLambertMaterial color={color} emissive={color} emissiveIntensity={glow} />;
}

function Ears({ look }: { look: AvatarLook }) {
  if (look.ears === "none") return null;
  if (look.ears === "tuft") {
    return [-0.12, 0, 0.12].map((x) => (
      <mesh key={x} position={[x, 1.06, 0]} rotation-z={-x * 3} castShadow>
        <coneGeometry args={[0.07, 0.24, 14]} />
        <Mat color={look.accent} />
      </mesh>
    ));
  }
  return SIDES.map((s) => (
    <group key={s} position={[s * 0.27, 0.95, 0]} rotation-z={-s * 0.3}>
      {look.ears === "cat" && (
        <mesh castShadow>
          <coneGeometry args={[0.15, 0.3, 20]} />
          <Mat color={look.body} />
        </mesh>
      )}
      {look.ears === "bear" && (
        <mesh castShadow>
          <sphereGeometry args={[0.15, 20, 14]} />
          <Mat color={look.body} />
        </mesh>
      )}
      {look.ears === "bunny" && (
        <mesh position={[0, 0.2, 0]} castShadow>
          <capsuleGeometry args={[0.09, 0.38, 8, 16]} />
          <Mat color={look.body} />
        </mesh>
      )}
      {look.ears === "horns" && (
        <mesh castShadow>
          <coneGeometry args={[0.08, 0.3, 16]} />
          <Mat color="#f4ead8" />
        </mesh>
      )}
      {look.ears === "antenna" && (
        <>
          <mesh position={[0, 0.1, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 0.32, 8]} />
            <Mat color={INK} />
          </mesh>
          <mesh position={[0, 0.3, 0]}>
            <sphereGeometry args={[0.08, 16, 12]} />
            <Mat color={look.accent} glow={0.4} />
          </mesh>
        </>
      )}
    </group>
  ));
}

function Eye({ kind }: { kind: AvatarLook["eyes"] }) {
  if (kind === "happy") {
    return SIDES.map((s) => (
      <mesh key={s} position={[s * 0.035, 0, 0]} rotation-z={s * 0.7}>
        <capsuleGeometry args={[0.02, 0.09, 4, 8]} />
        <Mat color={INK} />
      </mesh>
    ));
  }
  return (
    <mesh scale={kind === "tall" ? [0.045, 0.09, 0.03] : [0.055, 0.055, 0.03]}>
      <sphereGeometry args={[1, 16, 12]} />
      <Mat color={INK} />
    </mesh>
  );
}

/** 等級配件（沿用原專案門檻）：3 小芽、5 魔法帽、8 圍巾、12 皇冠、16 光環 */
function Accessories({ level }: { level: number }) {
  return (
    <>
      {level >= 12 ? (
        <group position={[0, 1.12, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.27, 0.24, 0.14, 28]} />
            <Mat color={GOLD} glow={0.15} />
          </mesh>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <mesh key={i} position={[Math.sin((i * Math.PI) / 3) * 0.23, 0.14, Math.cos((i * Math.PI) / 3) * 0.23]} castShadow>
              <coneGeometry args={[0.07, 0.2, 14]} />
              <Mat color={GOLD} glow={0.15} />
            </mesh>
          ))}
        </group>
      ) : level >= 5 ? (
        <group position={[0, 1.02, 0]} rotation-z={-0.1}>
          <mesh castShadow>
            <cylinderGeometry args={[0.45, 0.47, 0.06, 32]} />
            <Mat color="#5a43b0" />
          </mesh>
          <mesh position={[0, 0.34, 0]} castShadow>
            <coneGeometry args={[0.28, 0.66, 28]} />
            <Mat color="#6b52c8" />
          </mesh>
          <mesh position={[0, 0.2, 0.25]}>
            <sphereGeometry args={[0.06, 16, 12]} />
            <Mat color={GOLD} glow={0.4} />
          </mesh>
        </group>
      ) : level >= 3 ? (
        <group position={[0, 1.08, 0]}>
          <mesh>
            <cylinderGeometry args={[0.02, 0.03, 0.2, 10]} />
            <Mat color="#2e9a55" />
          </mesh>
          {SIDES.map((s) => (
            <mesh key={s} position={[s * 0.1, 0.12, 0]} rotation-z={s * 0.4} scale={[1.5, 0.4, 0.8]}>
              <sphereGeometry args={[0.09, 16, 12]} />
              <Mat color="#58c86a" />
            </mesh>
          ))}
        </group>
      ) : null}
      {level >= 8 && (
        <>
          <mesh position={[0, 0.36, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.47, 0.07, 12, 36]} />
            <Mat color="#e0483e" />
          </mesh>
          <mesh position={[0.2, 0.2, 0.47]} rotation-z={0.15}>
            <capsuleGeometry args={[0.06, 0.2, 6, 12]} />
            <Mat color="#c93b32" />
          </mesh>
        </>
      )}
      {level >= 16 && (
        <mesh position={[0, 1.62, 0]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.32, 0.035, 10, 36]} />
          <Mat color={GOLD} glow={0.7} />
        </mesh>
      )}
    </>
  );
}

/** 舉起作品時，作品懸浮在頭頂（或帽子、光環）上方的高度 */
export function carryHeight(email: string, level: number): number {
  return (level >= 16 || (level >= 5 && level < 12) ? 2.2 : 1.75) * avatarLook(email).size;
}

export function Avatar({ email, level, world, still }: { email: string; level: number; world: Pick<IslandWorld, "player">; still: boolean }) {
  const look = useMemo(() => avatarLook(email), [email]);
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const feet = useRef<THREE.Group>(null);
  const hands = useRef<THREE.Group>(null);
  const eyes = useRef<THREE.Group>(null);
  const walk = useRef(0);

  useFrame(({ clock }, dt) => {
    const { player } = world;
    if (!root.current || !body.current || !feet.current || !hands.current || !eyes.current) return;
    const t = clock.elapsedTime;
    walk.current += (Number(player.moving) - walk.current) * Math.min(1, dt * 10);
    const w = walk.current;
    const step = Math.sin(player.walkPhase);
    root.current.position.set(player.x, 0, player.z);
    root.current.rotation.y = player.facing;
    const hop = Math.abs(Math.sin((player.jump / 0.4) * Math.PI)) * 0.45;
    body.current.position.y = 0.1 + hop + Math.abs(step) * 0.1 * w;
    body.current.rotation.set(0.1 * w, 0, step * 0.07 * w);
    const breathe = still ? 1 : 1 + Math.sin(t * 2.2) * 0.025 * (1 - w);
    body.current.scale.set(1, breathe, 1);
    feet.current.children.forEach((foot, i) => {
      const s = SIDES[i] * step * w;
      foot.position.z = 0.08 + s * 0.2;
      foot.position.y = 0.09 + hop + Math.max(0, s) * 0.12;
    });
    hands.current.children.forEach((hand, i) => {
      const up = player.lift; // 舉起作品
      hand.position.set(SIDES[i] * (0.54 - 0.06 * up), 0.42 + 0.56 * up, 0.1 - SIDES[i] * step * 0.18 * w * (1 - up));
    });
    eyes.current.scale.y = !still && t % 3.7 < 0.12 ? 0.1 : 1; // 眨眼
  });

  return (
    <group ref={root} scale={look.size}>
      <group ref={feet}>
        {SIDES.map((s) => (
          <mesh key={s} position={[s * 0.2, 0.09, 0.08]} scale={[0.85, 0.7, 1.15]} castShadow>
            <sphereGeometry args={[0.13, 18, 12]} />
            <Mat color={look.accent} />
          </mesh>
        ))}
      </group>
      <group ref={body}>
        <mesh position={[0, 0.52, 0]} castShadow>
          <sphereGeometry args={[0.52, 36, 24]} />
          <Mat color={look.body} />
        </mesh>
        {look.pattern === "belly" && (
          <mesh position={[0, 0.38, 0.2]} scale={[0.75, 0.8, 0.76]}>
            <sphereGeometry args={[0.45, 28, 20]} />
            <Mat color="#fff3dc" />
          </mesh>
        )}
        {look.pattern === "band" && (
          <mesh position={[0, 0.36, 0]}>
            <cylinderGeometry args={[0.515, 0.49, 0.12, 36]} />
            <Mat color={look.accent} />
          </mesh>
        )}
        {look.tail !== "none" && (
          <mesh position={[0, 0.32, -0.52]} rotation-x={-1.9} castShadow>
            {look.tail === "ball" ? <sphereGeometry args={[0.14, 18, 12]} /> : <coneGeometry args={[0.11, 0.4, 16]} />}
            <Mat color={look.accent} />
          </mesh>
        )}
        <group ref={eyes} position={[0, 0.64, 0]}>
          {SIDES.map((s) => (
            <group key={s} position={[s * 0.17, 0, 0.47]} rotation-y={s * 0.3}>
              <Eye kind={look.eyes} />
            </group>
          ))}
        </group>
        <mesh position={[0, 0.53, 0.515]} rotation-z={Math.PI}>
          <torusGeometry args={[0.05, 0.015, 8, 14, Math.PI]} />
          <Mat color={INK} />
        </mesh>
        <group ref={hands}>
          {SIDES.map((s) => (
            <mesh key={s} position={[s * 0.54, 0.42, 0.1]} castShadow>
              <sphereGeometry args={[0.12, 18, 12]} />
              <Mat color={look.body} />
            </mesh>
          ))}
        </group>
        {(level < 5 || look.ears === "bunny" || look.ears === "horns") && <Ears look={look} />}
        <Accessories level={level} />
      </group>
    </group>
  );
}

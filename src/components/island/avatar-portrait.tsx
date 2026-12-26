"use client";

import { useState } from "react";
import { Canvas } from "@react-three/fiber";
import { IslandWorld } from "@/lib/island/world";
import { Avatar } from "./avatar";
import { SKY } from "./palette";

/** 資訊卡上的角色像，與島上是同一隻；微微側身、面向觀看者 */
export default function AvatarPortrait({ email, level, still }: { email: string; level: number; still: boolean }) {
  const [world] = useState(() => {
    const w = new IslandWorld();
    Object.assign(w.player, { x: 0, z: 0, facing: 0.3 });
    return w;
  });
  const light = SKY.day;
  return (
    <Canvas flat dpr={[1, 2]} camera={{ fov: 22, position: [0, 1.6, 6.2] }} onCreated={({ camera }) => camera.lookAt(0, 0.95, 0)} style={{ pointerEvents: "none" }}>
      <hemisphereLight args={[light.hemi[0], light.hemi[1], light.hemiPower]} />
      <directionalLight position={[-3, 6, 5]} color={light.sun} intensity={light.sunPower} />
      <Avatar email={email} level={level} world={world} still={still} />
    </Canvas>
  );
}

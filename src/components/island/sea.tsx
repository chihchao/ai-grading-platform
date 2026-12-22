"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { COURSE_ISLAND_R, type Place } from "@/lib/island/course-island";
import type { TimeOfDay } from "./palette";

const WATER = {
  day: { shallow: "#b9ece3", deep: "#74d2c8", foam: "#ffffff" },
  night: { shallow: "#2f6f84", deep: "#1f4c68", foam: "#a9d5e2" },
} as const;

const vertex = `
varying vec2 vP;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** 海水只圍在群島周圍，邊緣是柔軟的曲線；輪廓公式與 islandOutline 相同 */
const fragment = `
uniform vec3 uIslands[COUNT];
uniform vec3 uShallow, uDeep, uFoam;
uniform float uTime, uRadius;
varying vec2 vP;
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
void main() {
  float shore = 1e3, sea = 1e3;
  for (int i = 0; i < COUNT; i++) {
    vec2 q = vP - uIslands[i].xy;
    float a = atan(q.y, q.x), ph = uIslands[i].z;
    float d = length(q) - (uRadius + 0.1 + 0.16 * sin(3.0 * a + ph) + 0.09 * sin(5.0 * a + ph * 2.0));
    shore = min(shore, d);
    sea = smin(sea, d, 5.0);
  }
  float edge = 2.6 + 0.35 * sin(vP.x * 0.75 + 1.0) + 0.35 * sin(vP.y * 0.85) - sea;
  float aa = fwidth(edge) + 0.01;
  float alpha = smoothstep(0.0, aa, edge);
  if (alpha < 0.01) discard;
  float wave = 0.05 * sin(uTime * 1.2 + vP.x * 1.3 + vP.y);
  vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 1.3, shore) * smoothstep(0.0, 0.9, edge));
  float f = fwidth(shore) + 0.01;
  col = mix(col, uFoam, 0.9 * (1.0 - smoothstep(0.1, 0.1 + f, shore - wave)));
  col = mix(col, uFoam, 0.45 * (1.0 - smoothstep(0.03, 0.03 + f, abs(shore - 0.42 - wave * 2.0))));
  float glint = sin(vP.x * 2.1 + sin(vP.y * 1.7) + uTime * 0.25) * sin(vP.y * 5.0 + sin(vP.x * 1.3) - uTime * 0.3);
  col = mix(col, uFoam, 0.5 * smoothstep(0.965, 0.985, glint) * smoothstep(0.7, 1.0, shore));
  col = mix(uFoam, col, smoothstep(0.04, 0.04 + aa, edge) * 0.5 + 0.5);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`;

export function Sea({ places, phases, extent, radius = COURSE_ISLAND_R, time, still }: { places: Place[]; phases: number[]; extent: number; /** 每座島的半徑 */ radius?: number; time: TimeOfDay; still: boolean }) {
  const material = useRef<THREE.ShaderMaterial>(null);
  const args = useMemo((): [THREE.ShaderMaterialParameters] => {
    const c = WATER[time];
    return [
      {
        defines: { COUNT: places.length },
        uniforms: {
          uIslands: { value: places.map((p, i) => new THREE.Vector3(p.x, p.z, phases[i])) },
          uShallow: { value: new THREE.Color(c.shallow) },
          uDeep: { value: new THREE.Color(c.deep) },
          uFoam: { value: new THREE.Color(c.foam) },
          uTime: { value: 0 },
          uRadius: { value: radius },
        },
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        // 標記有海水的地方，影子只落在這裡
        stencilWrite: true,
        stencilRef: 1,
        stencilZPass: THREE.ReplaceStencilOp,
      },
    ];
  }, [places, phases, radius, time]);
  useFrame(({ clock }) => {
    if (material.current && !still) material.current.uniforms.uTime.value = clock.elapsedTime;
  });
  if (places.length === 0) return null;
  const size = extent * 2 + 12;
  return (
    <group rotation-x={-Math.PI / 2}>
      <mesh renderOrder={-2}>
        <planeGeometry args={[size, size]} />
        <shaderMaterial ref={material} args={args} />
      </mesh>
      <mesh position-z={0.01} renderOrder={-1} receiveShadow>
        <planeGeometry args={[size, size]} />
        <shadowMaterial color="#1d5a5c" opacity={0.2} depthWrite={false} stencilWrite stencilRef={1} stencilFunc={THREE.EqualStencilFunc} />
      </mesh>
    </group>
  );
}

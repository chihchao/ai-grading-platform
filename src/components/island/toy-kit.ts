/**
 * 圓潤玩具風的模型組合工具：把許多零件合併成一個帶頂點顏色的幾何，
 * 一座島只要一次繪製，手機才跑得動。
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type V3 = [number, number, number];
type Options = { r?: V3; s?: V3; /** 保留稜角 */ flat?: boolean; /** 底部變暗的程度，模擬柔和陰影 */ shade?: number };

export class ToyKit {
  private parts: THREE.BufferGeometry[] = [];
  private stack = [new THREE.Matrix4()];

  /** tint 可統一改變所有零件的顏色，例如任務關閉時變灰；coarse 減少面數，給遠看的縮小版用 */
  constructor(
    private tint: (color: string) => string = (c) => c,
    private coarse = false,
  ) {}

  /** 在移動、旋轉、縮放過的座標裡繼續組裝 */
  at(p: V3, turn: number, build: () => void, scale = 1) {
    const m = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(scale, scale, scale)).setPosition(...p);
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    build();
    this.stack.pop();
  }

  /** build 裡的零件改用另一種顏色處理 */
  tinted(tint: (color: string) => string, build: () => void) {
    const before = this.tint;
    this.tint = tint;
    build();
    this.tint = before;
  }

  add(source: THREE.BufferGeometry, color: string, p: V3 = [0, 0, 0], { r = [0, 0, 0], s = [1, 1, 1], flat = false, shade = 0.14 }: Options = {}) {
    const g = source.index ? source.toNonIndexed() : source;
    for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
    if (flat) g.computeVertexNormals();
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    const position = g.attributes.position;
    const c = new THREE.Color(this.tint(color));
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const k = 1 - shade * (1 - (position.getY(i) - min.y) / Math.max(max.y - min.y, 0.001));
      colors.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.applyMatrix4(this.stack[this.stack.length - 1]);
    this.parts.push(g);
  }

  /** 圓角方塊；p 是底面中心 */
  box(w: number, h: number, d: number, color: string, p: V3, o?: Options) {
    const small = Math.min(w, h, d);
    const rounded = !this.coarse || small > 0.25;
    this.add(rounded ? new RoundedBoxGeometry(w, h, d, small > 0.25 && !this.coarse ? 2 : 1, Math.min(0.07, small * 0.3)) : new THREE.BoxGeometry(w, h, d), color, [p[0], p[1] + h / 2, p[2]], o);
  }

  /** 圓柱；p 是底面中心 */
  cyl(top: number, bottom: number, h: number, color: string, p: V3, o?: Options, sides = 16) {
    this.add(new THREE.CylinderGeometry(top, bottom, h, sides), color, [p[0], p[1] + h / 2, p[2]], o);
  }

  /** 球；p 是球心 */
  ball(radius: number, color: string, p: V3, o?: Options) {
    const detail = radius > 0.2 ? 4 : radius > 0.06 ? 2 : 1;
    this.add(new THREE.IcosahedronGeometry(radius, this.coarse ? detail >> 1 : detail), color, p, { shade: 0.22, ...o });
  }

  /** 正面朝 +z 的圓片；p 是中心 */
  disc(radius: number, thick: number, color: string, p: V3) {
    this.add(new THREE.CylinderGeometry(radius, radius, thick, 24), color, p, { r: [Math.PI / 2, 0, 0], shade: 0.05 });
  }

  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts);
    this.parts = [];
    return merged;
  }
}

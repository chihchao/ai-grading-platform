/** 自製的幾何，建立一次後共用 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** 由側面輪廓（[半徑, 高度]，由下往上）轉出的多面體 */
function facetedShape(profile: [number, number][], sides: number): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides);
}

/** 長錐形水晶：平底細身，往上漸寬到肩部，再收成尖頂 */
export const LONG_CRYSTAL = facetedShape([[0.001, 0], [0.17, 0], [0.34, 1.6], [0.32, 1.7], [0.001, 2.45]], 8);
/** 鑽石水晶：平頂、斜冠、尖底 */
export const DIAMOND = facetedShape([[0.001, 0], [0.62, 0.66], [0.38, 0.92], [0.001, 0.92]], 8);

export const FLOWER_HEIGHT = 0.34;

/** 花莖：直條加上兩片斜斜的葉子，底部在 y = 0 */
function flowerStem(): THREE.BufferGeometry {
  const stem = new THREE.CylinderGeometry(0.016, 0.016, FLOWER_HEIGHT, 5).toNonIndexed().translate(0, FLOWER_HEIGHT / 2, 0);
  const leaves = [
    { y: 0.1, turn: 0 },
    { y: 0.16, turn: Math.PI * 0.9 },
  ].map(({ y, turn }) =>
    new THREE.OctahedronGeometry(1, 0)
      .scale(0.085, 0.012, 0.036)
      .translate(0.085, 0, 0)
      .rotateZ(0.6)
      .rotateY(turn)
      .translate(0, y, 0),
  );
  return mergeGeometries([stem, ...leaves]);
}

export const FLOWER_STEM = flowerStem();

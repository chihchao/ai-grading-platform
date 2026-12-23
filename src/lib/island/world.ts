/**
 * 島上會逐格變動的狀態：角色移動、鏡頭、輸入。
 * 不放進 React 狀態；3D 元件在 useFrame 裡呼叫 update() 後讀取數值。
 */
import { GUILD, START, walkEdge, type Place, type Point } from "./layout";
import { findPath, resolveCollisions, type Terrain } from "./pathfinding";
import { angleOf, type IslandShape } from "./shape";

const WALK_SPEED = 3.4;
const PAD_TRIGGER = 0.6;
const MIN_ZOOM = 7;

export type Direction = "up" | "down" | "left" | "right";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const ease = (rate: number, dt: number) => Math.min(1, rate * dt);

export function lerpAngle(a: number, b: number, k: number): number {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
}

export class IslandWorld {
  readonly player = { ...START, facing: 0, moving: false, walkPhase: 0, jump: 0, cheer: 0, lift: 0 };
  readonly camera = { theta: 0.35, phi: 0.98, radius: 13, ...START };
  /** 點地面時顯示的目標圈；life 由 1 降到 0 */
  readonly marker = { x: 0, z: 0, life: 0 };
  zone: string | null = null;
  target: string | null = null;
  /** 正在注入作品的任務，與水晶吸收的程度（0–1）；結束後慢慢退去 */
  infusing: Place | null = null;
  private charge = 0;
  private charged: string | null = null;

  private onEnter: (questId: string) => void = () => {};
  private onLeave: (questId: string) => void = () => {};
  private goal = { theta: 0.35, phi: 0.98, radius: 13 };
  private maxZoom = 26;
  private baseZoom = 0;
  private keys = new Set<Direction>();
  private joystick = { x: 0, y: 0 };
  private path: Point[] = [];
  private stuck = 0;
  private idle = 0;
  private places: Place[] = [];
  private terrain: Terrain = { edge: () => 6, reach: 6, obstacles: [] };

  setHandlers(onEnter: (questId: string) => void, onLeave: (questId: string) => void) {
    this.onEnter = onEnter;
    this.onLeave = onLeave;
  }

  setIsland(places: Place[], shape: IslandShape) {
    this.places = places;
    this.terrain = { edge: walkEdge(shape), reach: shape.reach, obstacles: places.map((s) => ({ x: s.x, z: s.z, r: s.radius })) };
    Object.assign(this.player, resolveCollisions(this.terrain, this.player));
    if (this.target && !places.some((s) => s.id === this.target)) this.stop();
  }

  /** 依畫面比例決定鏡頭距離；直式螢幕拉遠一些，最遠可看見整座島 */
  setViewport(aspect: number, fovDeg: number, shape: IslandShape) {
    const halfWidth = Math.tan((fovDeg * Math.PI) / 360) * Math.min(1, aspect);
    const base = clamp(((shape.radius + 1) / halfWidth) * 0.6, 11, 19);
    this.goal.radius *= this.baseZoom ? base / this.baseZoom : base / this.goal.radius;
    if (!this.baseZoom) this.camera.radius = base;
    this.baseZoom = base;
    this.maxZoom = (shape.reach + 1) / halfWidth + 3;
  }

  setKey(dir: Direction, down: boolean) {
    if (!down) this.keys.delete(dir);
    else {
      this.keys.add(dir);
      this.stop();
    }
  }

  setJoystick(x: number, y: number) {
    const active = Math.hypot(x, y) >= 0.15; // 死區
    this.joystick = active ? { x, y } : { x: 0, y: 0 };
    if (active) this.stop();
  }

  releaseInput() {
    this.keys.clear();
    this.joystick = { x: 0, y: 0 };
  }

  orbit(dx: number, dy: number) {
    this.goal.theta -= dx * 0.008;
    this.goal.phi = clamp(this.goal.phi - dy * 0.005, 0.5, 1.25);
  }

  zoom(delta: number) {
    this.goal.radius = clamp(this.goal.radius + delta, MIN_ZOOM, this.maxZoom);
  }

  walkTo(p: Point) {
    const r = Math.hypot(p.x, p.z);
    const max = this.terrain.edge(angleOf(p)) - 0.02;
    const k = r > max ? max / r : 1;
    this.route({ x: p.x * k, z: p.z * k });
    this.target = null;
  }

  walkToPlace(id: string) {
    const spot = this.places.find((s) => s.id === id);
    if (!spot) return;
    if (this.zone === id) {
      this.onEnter(id); // 已經站在門口：直接再開一次
      return;
    }
    this.route(spot.pad);
    this.target = id;
    const dx = spot.pad.x - this.player.x;
    const dz = spot.pad.z - this.player.z;
    if (id === GUILD.id) this.goal.theta = lerpAngle(this.goal.theta, GUILD.rotation, 1); // 公會在島中央，從哪裡走來都轉到正面
    else if (Math.hypot(dx, dz) > 2) this.goal.theta = lerpAngle(this.goal.theta, Math.atan2(-dx, -dz), 0.5);
  }

  hop() {
    this.player.jump = Math.max(this.player.jump, 0.4);
  }

  /** 面向鏡頭連跳幾下；玩家一移動就停止 */
  cheer(seconds: number) {
    this.player.cheer = seconds;
  }

  /** 舉起作品注入任務水晶：角色面向水晶，鏡頭拉近並同時照到兩者，結束後回到原本的距離 */
  infuse(questId: string) {
    this.stop();
    this.infusing = this.places.find((s) => s.id === questId) ?? null;
    this.charged = questId;
    this.charge = 0;
  }

  /** 水晶已吸收的程度（0–1） */
  absorb(amount: number) {
    this.charge = amount;
  }

  endInfusion() {
    this.infusing = null;
  }

  /** 這顆水晶因注入而增加的亮度（0–1） */
  chargeOf(questId: string): number {
    return this.charged === questId ? this.charge : 0;
  }

  update(dt: number) {
    const { player, infusing } = this;
    player.lift += (Number(infusing !== null) - player.lift) * ease(10, dt);
    if (!infusing) this.charge = Math.max(0, this.charge - dt * 0.8);
    const dir = this.steer();
    const mag = Math.hypot(dir.x, dir.z);
    player.moving = mag > 0.01;
    if (player.moving) {
      player.cheer = 0;
      const step = WALK_SPEED * Math.min(1, mag) * dt;
      const before = { x: player.x, z: player.z };
      const next = { x: player.x + (dir.x / mag) * step, z: player.z + (dir.z / mag) * step };
      Object.assign(player, resolveCollisions(this.terrain, next));
      const moved = Math.hypot(player.x - before.x, player.z - before.z);
      player.walkPhase += moved * 4.2;
      player.facing = lerpAngle(player.facing, Math.atan2(dir.x, dir.z), ease(12, dt));
      this.idle = 0;
      if (this.path.length) {
        this.stuck = moved < step * 0.2 ? this.stuck + dt : 0;
        if (this.stuck > 0.8) this.stop(); // 卡住太久就放棄自動行走
      }
    } else {
      this.idle += dt;
      if (infusing) {
        this.idle = 0;
        player.facing = lerpAngle(player.facing, Math.atan2(infusing.x - player.x, infusing.z - player.z), ease(10, dt));
      }
      if (this.idle > 2.5) player.facing = lerpAngle(player.facing, this.camera.theta, ease(2, dt)); // 閒置時看鏡頭
    }
    player.jump = Math.max(0, player.jump - dt);
    if (player.cheer > 0) {
      player.cheer = Math.max(0, player.cheer - dt);
      player.facing = lerpAngle(player.facing, this.camera.theta, ease(8, dt));
      if (player.jump === 0) this.hop();
    }
    this.marker.life = this.path.length ? Math.max(0.35, this.marker.life - dt) : Math.max(0, this.marker.life - dt * 3);
    this.updateZone();
    this.updateCamera(dt);
  }

  private stop() {
    this.path = [];
    this.target = null;
  }

  private route(to: Point) {
    this.path = findPath(this.terrain, this.player, to);
    this.stuck = 0;
    Object.assign(this.marker, to, { life: 1 });
  }

  /** 移動方向；長度 1 為全速 */
  private steer(): Point {
    const side = Number(this.keys.has("right")) - Number(this.keys.has("left")) + this.joystick.x;
    const ahead = Number(this.keys.has("up")) - Number(this.keys.has("down")) + this.joystick.y;
    if (side || ahead) {
      // 以鏡頭方向為準：上 = 往畫面深處
      const s = Math.sin(this.camera.theta);
      const c = Math.cos(this.camera.theta);
      return { x: -s * ahead + c * side, z: -c * ahead - s * side };
    }
    while (this.path.length) {
      const dx = this.path[0].x - this.player.x;
      const dz = this.path[0].z - this.player.z;
      const d = Math.hypot(dx, dz);
      const last = this.path.length === 1;
      if (d < (last ? 0.08 : 0.2)) {
        this.path.shift();
        continue;
      }
      const k = last && d < 0.4 ? Math.max(0.25, d / 0.4) : 1; // 接近時放慢
      return { x: (dx / d) * k, z: (dz / d) * k };
    }
    return { x: 0, z: 0 };
  }

  private updateZone() {
    let zone: string | null = null;
    let best = PAD_TRIGGER;
    for (const s of this.places) {
      const d = Math.hypot(s.pad.x - this.player.x, s.pad.z - this.player.z);
      if (d < best) {
        best = d;
        zone = s.id;
      }
    }
    if (zone === this.zone) return;
    const prev = this.zone;
    this.zone = zone;
    if (prev) this.onLeave(prev);
    // 自動走向別處途中經過的門口不觸發
    if (zone && (!this.path.length || this.target === zone)) {
      this.stop();
      this.hop();
      this.onEnter(zone);
    }
  }

  private updateCamera(dt: number) {
    const { camera, goal, player, infusing } = this;
    const focus = infusing ? { x: (player.x + infusing.x) / 2, z: (player.z + infusing.z) / 2 } : player;
    const radius = infusing ? Math.hypot(player.x - infusing.x, player.z - infusing.z) * 1.6 + 5.5 : goal.radius;
    camera.theta += (goal.theta - camera.theta) * ease(6, dt);
    camera.phi += (goal.phi - camera.phi) * ease(6, dt);
    camera.radius += (radius - camera.radius) * ease(6, dt);
    camera.x += (focus.x - camera.x) * ease(5, dt);
    camera.z += (focus.z - camera.z) * ease(5, dt);
  }
}

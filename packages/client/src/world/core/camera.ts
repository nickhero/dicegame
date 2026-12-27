import * as THREE from 'three';

export interface Shot {
  x: number;
  z: number;
  y?: number;
  /** visible height in units */ height?: number;
  yaw?: number;
  pitch?: number;
}
/** Parts of the picture (0..1 from each edge) that the interface covers. */
export interface Inset {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const KEYS = ['x', 'y', 'z', 'height', 'yaw', 'pitch'] as const;
type Pose = Record<(typeof KEYS)[number], number>;

/**
 * An orthographic camera that glides. The stage snaps it to whole low-resolution pixels and moves the finished
 * picture by the rest, so the pixels of the world stay calm while the camera moves smoothly.
 * It hangs on critically damped springs: it starts softly, never swings past its goal and never jumps in speed.
 */
export class CameraRig {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 160);
  /** Where it is now, and where it wants to be. Angles in radians. */
  readonly now: Pose = { x: 0, y: 0, z: 0, height: 18, yaw: Math.PI / 4, pitch: 0.66 };
  readonly goal: Pose = { ...this.now };
  /** Higher = follows faster. */
  stiffness = 5;
  /** Free part of the picture (0..1 from each edge): the target is put in its middle. */
  readonly inset: Inset = { left: 0, top: 0, right: 0, bottom: 0 };
  private readonly speed: Pose = { x: 0, y: 0, z: 0, height: 0, yaw: 0, pitch: 0 };
  /** The middle of the free part as it is now; follows `inset` as softly as the rest. */
  private readonly offset = { x: 0, y: 0, vx: 0, vy: 0 };
  private cutting = true;
  private steered = false;
  private trauma = 0;
  private roll = 0;
  aspect = 16 / 9;

  to(shot: Shot, stiffness?: number): void {
    this.goal.x = shot.x;
    this.goal.z = shot.z;
    this.goal.y = shot.y ?? this.goal.y;
    if (shot.height) this.goal.height = shot.height;
    if (shot.yaw !== undefined) this.goal.yaw = shot.yaw;
    if (shot.pitch !== undefined) this.goal.pitch = shot.pitch;
    if (stiffness) this.stiffness = stiffness;
  }
  cut(shot: Shot): void {
    this.to(shot);
    Object.assign(this.now, this.goal);
    for (const k of KEYS) this.speed[k] = 0;
    this.cutting = true;
  }
  /** Puts it on a path, every frame. When the path ends early the springs take over at the speed it had. */
  steer(shot: Shot, dt: number): void {
    const { now, goal, speed } = this;
    this.to(shot);
    for (const k of KEYS) {
      speed[k] = dt > 0 ? (k === 'height' ? Math.log(goal[k] / now[k]) : goal[k] - now[k]) / dt : 0;
      now[k] = goal[k];
    }
    this.steered = true;
  }
  /** 0..1, adds up and dies away by itself. */
  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** One step of the springs. Height moves in factors, so zooming feels the same near and far. */
  private follow(dt: number): void {
    const { now, goal, speed, inset, offset: o } = this,
      w = this.stiffness * 1.6,
      fall = Math.exp(-w * dt);
    if (!this.steered)
      for (const k of KEYS) {
        const zoom = k === 'height',
          d = zoom ? Math.log(now[k] / goal[k]) : now[k] - goal[k],
          c = speed[k] + w * d,
          next = (d + c * dt) * fall;
        speed[k] = (speed[k] - c * w * dt) * fall;
        now[k] = zoom ? goal[k] * Math.exp(next) : goal[k] + next;
      }
    const gx = inset.right - inset.left,
      gy = inset.top - inset.bottom;
    if (this.cutting) {
      o.x = gx;
      o.y = gy;
      o.vx = o.vy = 0;
    }
    const dx = o.x - gx,
      cx = o.vx + w * dx,
      dy = o.y - gy,
      cy = o.vy + w * dy;
    o.x = gx + (dx + cx * dt) * fall;
    o.vx = (o.vx - cx * w * dt) * fall;
    o.y = gy + (dy + cy * dt) * fall;
    o.vy = (o.vy - cy * w * dt) * fall;
    this.steered = this.cutting = false;
  }

  update(dt: number, time: number, calm: boolean): void {
    this.follow(dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const s = calm ? 0 : this.trauma ** 2,
      n = this.now;
    const jig = (f: number, p: number) => Math.sin(time * f + p) * Math.sin(time * f * 0.63 + p * 2);
    const halfH = n.height / 2,
      halfW = halfH * this.aspect;
    this.roll = s * 0.012 * jig(39, 5);
    // put the target into the middle of what the interface leaves free
    const sx = this.offset.x * halfW + s * 0.55 * jig(43, 1),
      sy = this.offset.y * halfH + s * 0.45 * jig(47, 3);
    const dir = new THREE.Vector3(
      Math.sin(n.yaw) * Math.cos(n.pitch),
      Math.sin(n.pitch),
      Math.cos(n.yaw) * Math.cos(n.pitch),
    );
    const right = new THREE.Vector3(Math.cos(n.yaw), 0, -Math.sin(n.yaw)),
      up = new THREE.Vector3().crossVectors(dir, right);
    const c = this.camera;
    c.position.set(n.x, n.y, n.z).addScaledVector(dir, 70).addScaledVector(right, sx).addScaledVector(up, sy);
    c.up.copy(up).applyAxisAngle(dir, this.roll);
    c.lookAt(c.position.clone().sub(dir));
    c.left = -halfW;
    c.right = halfW;
    c.top = halfH;
    c.bottom = -halfH;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }
}

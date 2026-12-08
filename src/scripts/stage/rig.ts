// The master camera rig (ANATOMY-OF-A-FRAME.md §5): a list of keys, each a full camera pose at
// a point of the timeline. Position and aim follow centripetal Catmull–Rom splines (smooth, no
// overshoot at tight keys); time eases only around keys marked `stop`, where the camera comes to
// rest for a hold, and keeps its speed through the others. Orientation is the look-at
// quaternion turned about the view axis by `roll`.
import { CatmullRomCurve3, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

export interface Pose {
  position: Vector3;
  target: Vector3;
  /** Vertical field of view, degrees. */
  fov: number;
  /** Roll about the view axis, radians (positive = counter-clockwise on screen). */
  roll: number;
  /** Near clipping plane: drops inside the lens, where distances are millimetres. */
  near: number;
}
export interface Key extends Pose {
  t: number;
  /** The camera is at rest at this key (eases in and out of it). */
  stop?: boolean;
}

/**
 * Time warp for one segment. Both ends at rest: smoothstep. One end at rest: a cubic that
 * starts (or ends) at speed 0 and meets the linear neighbour at speed 1, so velocity is
 * continuous through keys that are not stops.
 */
export function warp(u: number, fromRest: boolean, toRest: boolean) {
  if (fromRest && toRest) return u * u * (3 - 2 * u);
  if (fromRest) return u * u * (2 - u);
  if (toRest) {
    const v = 1 - u;
    return 1 - v * v * (2 - v);
  }
  return u;
}

export function createPose(): Pose {
  return { position: new Vector3(), target: new Vector3(), fov: 30, roll: 0, near: 0.05 };
}

/** Builds the splines for a key list (rebuild when keys move; cheap for a handful of keys). */
export function createRig(keys: Key[]) {
  if (keys.length < 2) throw new Error('a rig needs at least two keys');
  for (let i = 1; i < keys.length; i++)
    if (!(keys[i]!.t > keys[i - 1]!.t)) throw new Error('rig keys must be in time order');
  const path = new CatmullRomCurve3(
    keys.map((k) => k.position),
    false,
    'centripetal',
  );
  const aim = new CatmullRomCurve3(
    keys.map((k) => k.target),
    false,
    'centripetal',
  );
  const last = keys.length - 1;

  /** The pose at time t (clamped to the first and last key). */
  function sample(t: number, out: Pose = createPose()) {
    let i = 0;
    if (t <= keys[0]!.t) i = 0;
    else if (t >= keys[last]!.t) i = last - 1;
    else while (i < last - 1 && t >= keys[i + 1]!.t) i++;
    const a = keys[i]!;
    const b = keys[i + 1]!;
    const u = MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1);
    const e = warp(u, !!a.stop, !!b.stop);
    const along = (i + e) / last;
    path.getPoint(along, out.position);
    aim.getPoint(along, out.target);
    out.fov = MathUtils.lerp(a.fov, b.fov, e);
    out.roll = MathUtils.lerp(a.roll, b.roll, e);
    // Near plane in log space: it spans 0.05 → 0.002 without a visible pop.
    out.near = Math.exp(MathUtils.lerp(Math.log(a.near), Math.log(b.near), e));
    return out;
  }
  return { sample, keys };
}

const look = new Matrix4();
const spin = new Quaternion();
const forward = new Vector3();
const up = new Vector3(0, 1, 0);
/** Camera orientation for a pose: look at the target, then roll about the view axis. */
export function orient(pose: Pose, out: Quaternion) {
  look.lookAt(pose.position, pose.target, up);
  out.setFromRotationMatrix(look);
  forward.subVectors(pose.target, pose.position).normalize();
  // Rolling about the view direction: rotate the frame's up vector, positive = CCW on screen.
  spin.setFromAxisAngle(forward, -pose.roll);
  return out.premultiply(spin);
}

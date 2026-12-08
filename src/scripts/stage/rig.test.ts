import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { createRig, orient, warp, type Key } from './rig';
import {
  GLASS,
  ROLL,
  SENSOR,
  cellAt,
  chapterProgress,
  lineState,
  phaseOf,
  rollAt,
  screenRegion,
  sensorAt,
} from './timeline';

const key = (t: number, z: number, extra: Partial<Key> = {}): Key => ({
  t,
  position: new Vector3(0, 0, z),
  target: new Vector3(0, 0, z - 1),
  fov: 30,
  roll: 0,
  near: 0.05,
  ...extra,
});

describe('rig time warp', () => {
  it('rests at stops and keeps speed through other keys', () => {
    const slope = (f: (u: number) => number, u: number) => (f(u + 1e-4) - f(u)) / 1e-4;
    expect(slope((u) => warp(u, true, true), 0)).toBeCloseTo(0, 2);
    expect(slope((u) => warp(u, true, false), 0)).toBeCloseTo(0, 2);
    expect(slope((u) => warp(u, true, false), 1 - 1e-4)).toBeCloseTo(1, 2);
    expect(slope((u) => warp(u, false, true), 0)).toBeCloseTo(1, 2);
    expect(slope((u) => warp(u, false, true), 1 - 1e-4)).toBeCloseTo(0, 2);
    for (const [a, b] of [
      [true, true],
      [true, false],
      [false, true],
      [false, false],
    ] as const) {
      expect(warp(0, a, b)).toBe(0);
      expect(warp(1, a, b)).toBeCloseTo(1);
    }
  });
});

describe('rig', () => {
  const rig = createRig([
    key(0, 3, { stop: true }),
    key(0.3, 1, { fov: 60, near: 0.002 }),
    key(0.6, 0.5, { stop: true, fov: 60, near: 0.002, roll: 0.1 }),
    key(1, 0, { stop: true, fov: 34, near: 0.002 }),
  ]);

  it('passes through every key exactly', () => {
    for (const k of rig.keys) {
      const p = rig.sample(k.t);
      expect(p.position.distanceTo(k.position)).toBeLessThan(1e-6);
      expect(p.fov).toBeCloseTo(k.fov);
      expect(p.near).toBeCloseTo(k.near);
    }
  });

  it('is continuous: no jumps between neighbouring scroll steps', () => {
    let previous = rig.sample(0).position.clone();
    for (let i = 1; i <= 1000; i++) {
      const p = rig.sample(i / 1000).position;
      expect(p.distanceTo(previous)).toBeLessThan(0.02);
      previous = p.clone();
    }
  });

  it('is the same scrolling forward and backward', () => {
    const forward = [0.1, 0.45, 0.8].map((t) => rig.sample(t).position.z);
    rig.sample(1);
    const backward = [0.8, 0.45, 0.1].map((t) => rig.sample(t).position.z).reverse();
    expect(backward).toEqual(forward);
  });

  it('comes to rest at stops', () => {
    const speed = (t: number) =>
      rig.sample(t + 1e-4).position.distanceTo(rig.sample(t).position) / 1e-4;
    expect(speed(0.6 - 1e-4)).toBeLessThan(0.01);
    expect(speed(0.6 + 1e-6)).toBeLessThan(0.01);
    expect(speed(0.3)).toBeGreaterThan(1);
  });

  it('clamps outside its keys', () => {
    expect(rig.sample(-1).position.z).toBeCloseTo(3);
    expect(rig.sample(2).position.z).toBeCloseTo(0);
  });

  it('rolls about the view axis without changing where it looks', () => {
    const pose = rig.sample(0);
    const flat = orient({ ...pose, roll: 0 }, new Quaternion());
    const rolled = orient({ ...pose, roll: 0.3 }, new Quaternion());
    const look = (q: Quaternion) => new Vector3(0, 0, -1).applyQuaternion(q);
    expect(look(rolled).distanceTo(look(flat))).toBeLessThan(1e-6);
    const upAngle = new Vector3(0, 1, 0)
      .applyQuaternion(rolled)
      .angleTo(new Vector3(0, 1, 0).applyQuaternion(flat));
    expect(upAngle).toBeCloseTo(0.3);
  });
});

describe('timeline', () => {
  it('measures a sticky chapter from pin to release', () => {
    expect(chapterProgress({ top: 100, height: 3000 }, 1000)).toBe(0);
    expect(chapterProgress({ top: -1000, height: 3000 }, 1000)).toBeCloseTo(0.5);
    expect(chapterProgress({ top: -5000, height: 3000 }, 1000)).toBe(1);
  });

  it('names the phases', () => {
    const phases = { arrive: 0.2, depart: 0.8 };
    expect(phaseOf(0, phases)).toBe('before');
    expect(phaseOf(0.1, phases)).toBe('arrival');
    expect(phaseOf(0.5, phases)).toBe('hold');
    expect(phaseOf(0.9, phases)).toBe('departure');
    expect(phaseOf(1, phases)).toBe('after');
  });

  it('keeps each glass line sharp for its whole hold and out of focus elsewhere', () => {
    for (const [i, hold] of GLASS.holds.entries()) {
      for (let s = hold[0]; s <= hold[1]; s += 0.01) expect(lineState(s, hold).focus).toBe(1);
      // While another line is held, this one is fully out.
      for (const [j, other] of GLASS.holds.entries())
        if (j !== i)
          for (let s = other[0]; s <= other[1]; s += 0.01)
            expect(lineState(s, hold).focus).toBeLessThan(0.05);
    }
  });

  it('brings a line toward the viewer and past them', () => {
    const hold = GLASS.holds[0];
    expect(lineState(0, hold).depth).toBeLessThan(1);
    expect(lineState(hold[0], hold).depth).toBeCloseTo(1);
    expect(lineState(1, hold).depth).toBeGreaterThan(1.2);
    expect(lineState(1, hold).passed).toBe(true);
  });

  it('resolves the sensor within its window and leaves the photo exact', () => {
    expect(sensorAt(0).resolve).toBe(0);
    expect(sensorAt(SENSOR.resolve[1]).resolve).toBe(1);
    expect(sensorAt(SENSOR.expand[0]).expand).toBe(0);
    expect(sensorAt(1).expand).toBe(1);
    // Monotonic: scrolling on never un-resolves the photo; the steps advance in order.
    let previous = sensorAt(0);
    for (let p = 0; p <= 1; p += 0.01) {
      const now = sensorAt(p);
      expect(now.resolve).toBeGreaterThanOrEqual(previous.resolve);
      expect(now.step).toBeGreaterThanOrEqual(previous.step);
      previous = now;
    }
    expect(cellAt(0, 2)).toBe(SENSOR.cell);
    expect(cellAt(1, 2)).toBe(0.5);
  });

  it('hands the roll to the rear screen only after its words are gone', () => {
    expect(rollAt(0).arrive).toBe(1);
    expect(rollAt(ROLL.hold[0]).arrive).toBe(0);
    expect(rollAt(ROLL.hold[1]).fade).toBe(0);
    const handoff = rollAt(ROLL.pull[0]);
    expect(handoff.handoff && handoff.fade === 1 && handoff.pull === 0 && handoff.capture).toBe(
      true,
    );
    expect(rollAt(ROLL.pull[0] - 0.01).handoff).toBe(false);
    expect(rollAt(1)).toMatchObject({ pull: 1, orbit: 1, settle: 1 });
  });

  it('frames the screen region to cover the view at the screen aspect', () => {
    for (const [w, h] of [
      [1440, 900],
      [412, 839],
    ] as const) {
      const r = screenRegion(w, h, 1.5);
      expect(r.width / r.height).toBeCloseTo(1.5);
      expect(r.width).toBeGreaterThanOrEqual(w);
      expect(r.height).toBeGreaterThanOrEqual(h);
      expect(r.x + r.width / 2).toBeCloseTo(w / 2);
      expect(r.y + r.height / 2).toBeCloseTo(h / 2);
    }
  });
});

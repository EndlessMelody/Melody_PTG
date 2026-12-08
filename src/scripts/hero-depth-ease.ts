/** Time constant (ms) of the hero's depth easing: slow enough to feel weighty, never laggy. */
export const DEPTH_TAU = 140;

/**
 * One easing step of `current` toward `target` over `dt` ms (frame-rate independent).
 * Returns whether it is still moving; when it is close enough it snaps to the target.
 */
export function depthStep(
  current: { x: number; y: number },
  target: { x: number; y: number },
  dt: number,
) {
  const k = 1 - Math.exp(-dt / DEPTH_TAU);
  current.x += (target.x - current.x) * k;
  current.y += (target.y - current.y) * k;
  const still = Math.abs(target.x - current.x) < 0.001 && Math.abs(target.y - current.y) < 0.001;
  if (still) {
    current.x = target.x;
    current.y = target.y;
  }
  return !still;
}

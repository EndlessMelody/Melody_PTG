// Procedural 9-blade iris (IMMERSIVE-DIRECTION.md §6, `iris` shader). One disc at the lens's
// `iris_anchor`; one uniform sets the f-stop. The opening is a rounded nonagon whose corners
// soften as the iris opens, like real rounded blades; seams between blades are drawn faintly.
import { CircleGeometry, Mesh, ShaderMaterial, DoubleSide } from 'three';

export const BLADES = 9;

/** Opening radius as a fraction of the iris radius for an f-stop, with the lens's widest stop. */
export const openingFor = (fStop: number, widest = 1.8) => Math.min(1, widest / fStop) * 0.96;

export function createIris(radius: number) {
  const geometry = new CircleGeometry(radius, 96);
  const material = new ShaderMaterial({
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uOpen: { value: openingFor(2.8) },
      uTurn: { value: 0 },
      uLight: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = position.xy / ${radius.toFixed(6)};
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpen;
      uniform float uTurn;
      uniform float uLight;
      varying vec2 vUv;
      const float N = ${BLADES.toFixed(1)};
      const float PI = 3.14159265;
      void main() {
        float r = length(vUv);
        float a = atan(vUv.y, vUv.x) + uTurn;
        // Distance to a regular N-gon's edge, normalised to its inscribed radius.
        float sector = 2.0 * PI / N;
        float local = mod(a, sector) - sector * 0.5;
        float polygon = r * cos(local) / cos(PI / N);
        // Wide open, rounded blades make the opening nearly circular.
        float roundness = smoothstep(0.35, 0.95, uOpen);
        float shape = mix(polygon, r, roundness);
        float edge = fwidth(shape) * 1.5;
        float blade = smoothstep(uOpen - edge, uOpen + edge, shape);
        if (blade < 0.002) discard;
        // Blades: near-black satin with a faint seam per blade and a soft sheen.
        float seam = smoothstep(0.012, 0.0, abs(mod(a + 0.35 * r, sector) - 0.002));
        float sheen = 0.035 + 0.04 * pow(1.0 - abs(local) / (sector * 0.5), 3.0);
        vec3 colour = vec3(0.018) + vec3(sheen) * uLight + vec3(0.03) * seam * uLight;
        gl_FragColor = linearToOutputTexel(vec4(colour, blade));
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'iris';
  return {
    mesh,
    /** Radius of the iris disc (local units of its parent). */
    radius,
    setStop(fStop: number) {
      material.uniforms.uOpen!.value = openingFor(fStop);
      // Blades rotate slightly as they close, as in a real lens.
      material.uniforms.uTurn!.value = (1 - openingFor(fStop)) * 0.6;
    },
    /** Opening (fraction of the radius), blade turn and roundness, for masks that match. */
    get shape() {
      const open = material.uniforms.uOpen!.value as number;
      const t = Math.min(1, Math.max(0, (open - 0.35) / 0.6));
      return {
        open,
        turn: material.uniforms.uTurn!.value as number,
        roundness: t * t * (3 - 2 * t),
      };
    },
    setLight(value: number) {
      material.uniforms.uLight!.value = value;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

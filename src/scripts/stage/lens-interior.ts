// Chapter 02, "Beyond the glass" (ANATOMY-OF-A-FRAME.md §4, §6): the inside of the lens. All
// procedural, hung off the model's own `front_element`, so it survives the GLB swap. Distances
// are in multiples of the front element's radius R: perspective is scale-free, so a corridor of
// glass a few R long reads as the inside of a lens once the near plane drops to millimetres.
//
// Nothing here touches a photograph's pixels: the featured photo appears only as a faint
// reflection on the rims of the glass.
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  Points,
  ShaderMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { createIris } from './iris';

/** Interior layout, in front-element radii behind the front element (along −Z). */
export const INTERIOR = {
  /** Lens elements: depth, radius, thickness (all × R). */
  elements: [
    { depth: 2.2, radius: 0.94, thickness: 0.16 },
    { depth: 4.4, radius: 0.86, thickness: 0.2 },
    { depth: 6.6, radius: 0.78, thickness: 0.14 },
  ],
  /** Where the camera holds for each line: this far in front of its element (× element radius). */
  holdGap: 1.8,
  iris: { depth: 27, radius: 0.6 },
  wall: 1.06,
  /**
   * Ch 03 optic groups (one per offer): stacked close behind the third element when assembled,
   * spread along the axis when exploded. Depths and radius × R.
   */
  groups: {
    assembled: (i: number) => 8.6 + i * 0.55,
    exploded: (i: number) => 10 + i * 4.5,
    radius: 0.9,
  },
};

const glassVertex = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vRadius;
  uniform float uRadius;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - world.xyz);
    vRadius = length(position.xy) / uRadius;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const glassFragment = /* glsl */ `
  uniform float uLight;
  uniform float uLit;
  uniform float uShift;
  uniform vec3 uKey;
  uniform vec3 uTint;
  uniform float uTintMix;
  uniform sampler2D uPhoto;
  uniform float uHasPhoto;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vRadius;
  void main() {
    vec3 n = normalize(vNormal);
    float facing = abs(dot(n, vView));
    // Fresnel with slightly different exponents per channel: a thin chromatic fringe at the
    // rim only, never across the middle of the frame.
    vec3 fres = pow(vec3(1.0 - facing), vec3(3.2, 3.0, 2.8));
    // Thin-film coating: hue shifts with the viewing angle, as on real multi-coated glass.
    vec3 film = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + (1.0 - facing) * 1.4 + uShift));
    vec3 rim = mix(vec3(0.52, 0.6, 1.0), vec3(0.74, 0.58, 1.0), smoothstep(0.4, 1.0, vRadius));
    // Ch 03: each optic group takes the colour of its offer's photograph.
    rim = mix(rim, uTint, uTintMix);
    // Polished bevel: a bright hairline at the element's edge.
    float bevel = smoothstep(0.9, 0.985, vRadius) * (1.0 - smoothstep(0.985, 1.0, vRadius));
    vec3 r = reflect(-vView, n);
    float spec = pow(max(dot(r, normalize(uKey)), 0.0), 60.0);
    vec3 colour = rim * fres * 0.9 + film * fres * 0.3 + vec3(spec) * 0.5 + rim * bevel * 0.35;
    if (uHasPhoto > 0.5) {
      // The featured photograph, faintly, as a reflection on the rim.
      vec3 photo = texture2D(uPhoto, r.xy * 0.45 + 0.5).rgb;
      colour += photo * fres.g * 0.12;
    }
    colour *= uLight * mix(0.55, 1.0, uLit);
    gl_FragColor = vec4(colour, 1.0);
  }`;

/** A lens element's half profile (biconvex, slightly unequal curves), for LatheGeometry. */
function elementProfile(radius: number, thickness: number, steps: number) {
  const points: Vector2[] = [];
  const front = thickness * 0.55;
  const back = thickness * 0.45;
  // Lathe sweeps around Y; we rotate the result so Y becomes the lens axis (Z).
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * radius;
    points.push(new Vector2(x, front * (1 - (x / radius) ** 2)));
  }
  for (let i = steps; i >= 0; i--) {
    const x = (i / steps) * radius;
    points.push(new Vector2(x, -back * (1 - (x / radius) ** 2)));
  }
  return points;
}

export function createLensInterior(options: {
  /** The model's front element: the interior starts at its plane, on its axis. */
  front: Object3D;
  quality: 'high' | 'low';
}) {
  const { front, quality } = options;
  const group = new Group();
  group.name = 'lens_interior';
  group.visible = false;
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  // Measure the front element in world space with the model at rest (lens along world +Z).
  front.updateWorldMatrix(true, true);
  const centre = front.getWorldPosition(new Vector3());
  const R = (() => {
    const g = (front as Mesh).geometry as BufferGeometry | undefined;
    if (!g) return 32 / 124;
    g.computeBoundingSphere();
    const scale = front.getWorldScale(new Vector3());
    return g.boundingSphere!.radius * Math.max(scale.x, scale.y);
  })();
  group.position.copy(centre);

  const radial = quality === 'high' ? 96 : 48;
  function glassMaterial(radius: number, shift: number) {
    const material = new ShaderMaterial({
      vertexShader: glassVertex,
      fragmentShader: glassFragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uRadius: { value: radius },
        uLight: { value: 1 },
        uLit: { value: 0 },
        uShift: { value: shift },
        uKey: { value: new Vector3(0.6, 0.7, 0.4) },
        uTint: { value: new Vector3(0.74, 0.58, 1) },
        uTintMix: { value: 0 },
        uPhoto: { value: null },
        uHasPhoto: { value: 0 },
      },
    });
    materials.push(material);
    return material;
  }
  const elements: { mesh: Mesh; material: ShaderMaterial; depth: number; radius: number }[] = [];
  for (const [i, spec] of INTERIOR.elements.entries()) {
    const radius = spec.radius * R;
    const geometry = new LatheGeometry(
      elementProfile(radius, spec.thickness * R, quality === 'high' ? 24 : 12),
      radial,
    );
    geometry.rotateX(Math.PI / 2); // lathe axis Y → lens axis Z
    geometries.push(geometry);
    const material = glassMaterial(radius, i * 0.21);
    const mesh = new Mesh(geometry, material);
    mesh.position.z = -spec.depth * R;
    mesh.renderOrder = 2;
    group.add(mesh);
    elements.push({ mesh, material, depth: spec.depth * R, radius });
  }

  // Barrel wall seen from inside: near-black, with machined baffle rings catching a little light.
  const length = (INTERIOR.iris.depth + 0.3) * R;
  const wallGeometry = new CylinderGeometry(
    INTERIOR.wall * R,
    INTERIOR.wall * R,
    length,
    radial,
    1,
    true,
  );
  wallGeometry.rotateX(Math.PI / 2);
  geometries.push(wallGeometry);
  const wallMaterial = new ShaderMaterial({
    side: BackSide,
    transparent: true,
    uniforms: {
      uLight: { value: 1 },
      uLength: { value: length },
      uR: { value: R },
      uOpacity: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying float vZ;
      varying float vAngle;
      void main() {
        vZ = position.z;
        vAngle = atan(position.y, position.x);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uLight;
      uniform float uR;
      uniform float uOpacity;
      varying float vZ;
      varying float vAngle;
      void main() {
        // Machined baffles every 1.2 R, catching a little of the beam from the top-left.
        float ring = smoothstep(0.985, 1.0, abs(sin(vZ / uR * 2.618)));
        float side = pow(0.5 + 0.5 * cos(vAngle - 2.2), 2.0);
        vec3 colour = vec3(0.014) + vec3(0.03, 0.031, 0.042) * ring * side * uLight;
        gl_FragColor = linearToOutputTexel(vec4(colour, uOpacity));
      }`,
  });
  materials.push(wallMaterial);
  const wall = new Mesh(wallGeometry, wallMaterial);
  wall.position.z = -length / 2;
  group.add(wall);
  // The corridor is opaque: a dark cap closes it behind the iris, so the additive light inside
  // never lands on an empty (transparent) part of the canvas.
  const capGeometry = new CircleGeometry(INTERIOR.wall * R, radial);
  geometries.push(capGeometry);
  const cap = new Mesh(capGeometry, wallMaterial);
  cap.position.z = -length;
  cap.rotation.y = Math.PI; // the wall material draws back faces: face away from the camera
  group.add(cap);

  // The light beam: enters at the top-left of the front element and converges on the iris.
  const irisDepth = INTERIOR.iris.depth * R;
  const beamStart = new Vector3(-0.55 * R, 0.6 * R, -0.1 * R);
  const beamEnd = new Vector3(0, 0, -irisDepth);
  const beamLength = beamStart.distanceTo(beamEnd);
  const beamGeometry = new ConeGeometry(0.34 * R, beamLength, 48, 1, true);
  beamGeometry.translate(0, -beamLength / 2, 0); // apex at the origin, base along −Y
  geometries.push(beamGeometry);
  const beamMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { uLight: { value: 1 }, uTime: { value: 0 }, uLength: { value: beamLength } },
    vertexShader: /* glsl */ `
      uniform float uLength;
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vAlong;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vView = normalize(cameraPosition - world.xyz);
        vAlong = -position.y / uLength; // 0 at the apex (iris), 1 where the light enters
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uLight;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vAlong;
      void main() {
        // Soft edges: bright where the cone faces the viewer, gone at its silhouette.
        float core = pow(abs(dot(normalize(vNormal), vView)), 2.0);
        float shimmer = 0.85 + 0.15 * sin(vAlong * 40.0 - uTime * 1.3);
        float a = core * smoothstep(0.0, 0.12, vAlong) * (1.0 - smoothstep(0.8, 1.0, vAlong))
          * shimmer * 0.16 * uLight;
        gl_FragColor = vec4(vec3(1.0, 0.94, 0.86) * a, 1.0);
      }`,
  });
  materials.push(beamMaterial);
  const beam = new Mesh(beamGeometry, beamMaterial);
  // Apex at the iris, base spreading back toward where the light enters.
  beam.position.copy(beamEnd);
  beam.quaternion.setFromUnitVectors(
    new Vector3(0, -1, 0),
    beamStart.clone().sub(beamEnd).normalize(),
  );
  beam.renderOrder = 1;
  group.add(beam);

  // Motes: dust in the light, a few drifting points.
  const count = quality === 'high' ? 140 : 48;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 0.9 * R;
    positions.set([Math.cos(a) * r, Math.sin(a) * r, -Math.random() * irisDepth], i * 3);
    seeds[i] = Math.random();
  }
  const moteGeometry = new BufferGeometry();
  moteGeometry.setAttribute('position', new BufferAttribute(positions, 3));
  moteGeometry.setAttribute('seed', new BufferAttribute(seeds, 1));
  geometries.push(moteGeometry);
  const moteMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uLight: { value: 1 },
      uSize: { value: 1 },
      uR: { value: R },
    },
    vertexShader: /* glsl */ `
      attribute float seed;
      uniform float uTime;
      uniform float uSize;
      uniform float uR;
      varying float vGlow;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.21 + seed * 40.0) * 0.06 * uR;
        p.y += cos(uTime * 0.17 + seed * 23.0) * 0.06 * uR;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        // Motes right in front of the lens would be blurry discs: fade them out.
        vGlow = (0.35 + 0.65 * fract(seed * 7.13)) * smoothstep(0.03, 0.12, -view.z);
        gl_PointSize = min(uSize * (0.0012 + 0.0012 * seed) / -view.z, 18.0);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uLight;
      varying float vGlow;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vGlow * 0.5 * uLight;
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.88) * a, 1.0);
      }`,
  });
  materials.push(moteMaterial);
  const motes = new Points(moteGeometry, moteMaterial);
  motes.renderOrder = 3;
  group.add(motes);

  // The aperture at the end of the corridor (Ch 04 opens it).
  // Ch 03: optic groups. Each is a cemented doublet (two elements) in a thin retaining ring.
  const groupRadius = INTERIOR.groups.radius * R;
  const groupProfile = new LatheGeometry(elementProfile(groupRadius, 0.22 * R, 18), radial);
  groupProfile.rotateX(Math.PI / 2);
  const groupBack = new LatheGeometry(elementProfile(groupRadius * 0.92, 0.12 * R, 14), radial);
  groupBack.rotateX(Math.PI / 2);
  groupBack.translate(0, 0, -0.2 * R);
  const ringGeometry = new TorusGeometry(groupRadius * 1.02, 0.025 * R, 8, radial);
  geometries.push(groupProfile, groupBack, ringGeometry);
  const groups: { object: Group; materials: ShaderMaterial[] }[] = [];
  const groupDepth = (i: number, explode: number) =>
    (INTERIOR.groups.assembled(i) +
      (INTERIOR.groups.exploded(i) - INTERIOR.groups.assembled(i)) * explode) *
    R;
  function setGroups(count: number) {
    for (const g of groups.splice(0)) {
      group.remove(g.object);
      for (const m of g.materials) {
        m.dispose();
        materials.splice(materials.indexOf(m), 1);
      }
    }
    for (let i = 0; i < count; i++) {
      const object = new Group();
      object.name = `optic_group_${i}`;
      const front = glassMaterial(groupRadius, 0.1 + i * 0.17);
      const back = glassMaterial(groupRadius * 0.92, 0.3 + i * 0.17);
      const ring = glassMaterial(groupRadius * 1.02, i * 0.17);
      object.add(
        new Mesh(groupProfile, front),
        new Mesh(groupBack, back),
        new Mesh(ringGeometry, ring),
      );
      for (const child of object.children) child.renderOrder = 2;
      object.position.z = -INTERIOR.groups.assembled(i) * R;
      group.add(object);
      groups.push({ object, materials: [front, back, ring] });
    }
  }

  const iris = createIris(INTERIOR.iris.radius * R);
  iris.mesh.position.z = -irisDepth;
  group.add(iris.mesh);

  // World positions along the axis (the group is never rotated: the model faces +Z by then).
  const worldZ = (depth: number) => centre.z - depth;

  return {
    group,
    iris,
    R,
    /** World point on the axis `depth` behind the front element. */
    axis: (depth: number, out = new Vector3()) => out.set(centre.x, centre.y, worldZ(depth)),
    /** Element i's depth (behind the front element) and radius, world units. */
    elements: elements.map(({ depth, radius }) => ({ depth, radius })),
    irisDepth,
    /** Ch 03: how many optic groups (one per offer); call once. */
    setGroups,
    /** Ch 03: group i's depth for an explode amount (0 assembled, 1 exploded), world units. */
    groupDepth,
    groupRadius,
    /**
     * Ch 03 per frame: explode amount, how lit each group is (0–1), each group's tint (linear
     * RGB), overall light. The wall fades while the groups are apart.
     */
    updateGroups(explode: number, lit: number[], tints: Vector3[], light: number) {
      for (const [i, g] of groups.entries()) {
        g.object.position.z = -groupDepth(i, explode);
        g.object.visible = true;
        for (const m of g.materials) {
          // Groups not in focus recede: the held one carries the light.
          m.uniforms.uLight!.value = light * (0.45 + 0.55 * (lit[i] ?? 0));
          m.uniforms.uLit!.value = lit[i] ?? 0;
          if (tints[i]) (m.uniforms.uTint!.value as Vector3).copy(tints[i]!);
          m.uniforms.uTintMix!.value = tints[i] ? 0.25 + 0.6 * (lit[i] ?? 0) : 0;
        }
      }
      wallMaterial.uniforms.uOpacity!.value = 1 - explode;
      wall.visible = cap.visible = explode < 0.999;
    },
    /** Per-frame state: overall light, which element is lit (index, or −1), time, pixel ratio. */
    update(light: number, lit: number, time: number, pixelRatio: number, height: number) {
      for (const [i, e] of elements.entries()) {
        e.material.uniforms.uLight!.value = light;
        e.material.uniforms.uLit!.value = Math.max(0, 1 - Math.abs(lit - i));
      }
      wallMaterial.uniforms.uLight!.value = light;
      beamMaterial.uniforms.uLight!.value = light;
      beamMaterial.uniforms.uTime!.value = time;
      moteMaterial.uniforms.uLight!.value = light;
      moteMaterial.uniforms.uTime!.value = time;
      // Point size in pixels for a mote 1 unit away: scale with the canvas height.
      moteMaterial.uniforms.uSize!.value = pixelRatio * height * 0.9;
    },
    /** The featured photo, faintly reflected on the glass rims (null removes it). */
    setPhoto(texture: Texture | null) {
      for (const e of elements) {
        e.material.uniforms.uPhoto!.value = texture;
        e.material.uniforms.uHasPhoto!.value = texture ? 1 : 0;
      }
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      iris.dispose();
    },
  };
}

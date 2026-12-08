// A grey stand-in for the commissioned Sony α7C II model (CAMERA-MODEL-BRIEF.md). It is built
// from primitives at the real proportions (124.0 × 71.1 × 63.4 mm) and uses the brief's node
// names, so the delivered GLB can replace it without touching choreography or lighting.
//
// Units: body width = 1 (124 mm). Origin at the lens mount centre; the lens points along +Z.
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RingGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { screenTransform, type CameraModel } from './camera-model';

const MM = 1 / 124;
export const LENS = {
  /** FE 85 mm F1.8-class barrel: 78 mm diameter, 82 mm long. */
  radius: 39 * MM,
  length: 82 * MM,
};

export interface CameraNodes {
  camera_root: Object3D;
  body: Object3D;
  mount: Object3D;
  lens_barrel: Object3D;
  focus_ring: Object3D;
  front_element: Mesh;
  iris_anchor: Object3D;
  screen_hinge: Object3D;
  /** Second pivot: turns the screen about its long (horizontal) axis once it is out. */
  screen_swivel: Object3D;
  rear_screen: Mesh;
  brand_marks: Object3D;
}

export function buildStandIn(quality: 'high' | 'low'): CameraModel {
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const keep = <T extends BufferGeometry>(g: T) => (geometries.push(g), g);
  const surface = (params: {
    color: number;
    roughness: number;
    metalness?: number;
    clearcoat?: number;
  }) => {
    const m =
      quality === 'high'
        ? new MeshPhysicalMaterial({
            clearcoatRoughness: 0.35,
            metalness: 0,
            ...params,
          })
        : new MeshStandardMaterial({
            color: params.color,
            roughness: params.roughness,
            metalness: params.metalness ?? 0,
          });
    materials.push(m);
    return m;
  };
  const segments = quality === 'high' ? 6 : 3;
  const radial = quality === 'high' ? 96 : 40;

  const paint = surface({ color: 0x1d1e20, roughness: 0.34, metalness: 0.2, clearcoat: 0.7 });
  const leather = surface({ color: 0x161617, roughness: 0.86 });
  const rubber = surface({ color: 0x101011, roughness: 0.7 });
  const metal = surface({ color: 0x9a9b9e, roughness: 0.28, metalness: 1 });
  const barrel = surface({ color: 0x1b1b1c, roughness: 0.38, metalness: 0.2, clearcoat: 0.6 });
  const glass = surface({ color: 0x0b0d14, roughness: 0.04, clearcoat: 1 });
  const inside = surface({ color: 0x050505, roughness: 0.95 });

  const root = new Group();
  root.name = 'camera_root';

  // ---- body: shell, grip, EVF corner, top controls --------------------------------------
  const body = new Group();
  body.name = 'body';
  root.add(body);
  const shellDepth = 44 * MM;
  const shell = new Mesh(
    keep(new RoundedBoxGeometry(1, 71.1 * MM, shellDepth, segments, 5 * MM)),
    paint,
  );
  // Mount sits right of centre from the front: the grip side carries more of the body.
  shell.position.set(-0.06, 2 * MM, -shellDepth / 2);
  body.add(shell);
  const grip = new Mesh(
    keep(new RoundedBoxGeometry(27 * MM, 66 * MM, 19.4 * MM + shellDepth, segments, 8 * MM)),
    leather,
  );
  grip.position.set(-0.06 - 0.5 + 15 * MM, 0, (19.4 * MM - shellDepth) / 2);
  body.add(grip);
  const evf = new Mesh(
    keep(new RoundedBoxGeometry(26 * MM, 18 * MM, 8 * MM, segments, 3 * MM)),
    rubber,
  );
  evf.position.set(-0.06 + 0.5 - 22 * MM, 22 * MM, -shellDepth - 3 * MM);
  body.add(evf);
  const dial = (radius: number, height: number, x: number, z: number) => {
    const mesh = new Mesh(keep(new CylinderGeometry(radius, radius, height, radial / 2)), metal);
    mesh.position.set(x, 2 * MM + (71.1 * MM) / 2 + height / 2, z);
    body.add(mesh);
    return mesh;
  };
  dial(5 * MM, 3 * MM, -0.5 + 6 * MM, 2 * MM); // shutter button on the grip
  // The mode dial turns in ch 04 ("Set the dials"): knurled rim and an index line on its top.
  const mode = dial(13 * MM, 6 * MM, 0.26, -shellDepth / 2);
  mode.name = 'mode_dial';
  const ridge = keep(new BoxGeometry(1.2 * MM, 5 * MM, 1.2 * MM));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = new Mesh(ridge, rubber);
    r.position.set(Math.cos(a) * 13 * MM, 0, Math.sin(a) * 13 * MM);
    mode.add(r);
  }
  const index = new Mesh(keep(new BoxGeometry(9 * MM, 0.6 * MM, 1.6 * MM)), rubber);
  index.position.set(4.5 * MM, 3 * MM, 0);
  mode.add(index);
  dial(11 * MM, 5 * MM, 0.42 - 0.06, -shellDepth / 2); // exposure compensation
  const shoe = new Mesh(keep(new RoundedBoxGeometry(20 * MM, 3 * MM, 19 * MM, 2, 1 * MM)), metal);
  shoe.position.set(0.04, 2 * MM + (71.1 * MM) / 2 + 1.5 * MM, -shellDepth / 2);
  body.add(shoe);

  // ---- mount ------------------------------------------------------------------------------
  const mount = new Mesh(keep(new TorusGeometry(29 * MM, 1.8 * MM, 16, radial)), metal);
  mount.name = 'mount';
  mount.position.z = 0.5 * MM;
  root.add(mount);

  // ---- lens: barrel, focus ring, inner tube, front element, iris anchor ---------------------
  const lens = new Group();
  lens.name = 'lens_barrel';
  root.add(lens);
  const tube = (
    r1: number,
    r2: number,
    length: number,
    z: number,
    material: Material,
    open = false,
  ) => {
    const g = keep(new CylinderGeometry(r2, r1, length, radial, 1, open));
    g.rotateX(Math.PI / 2); // cylinder axis → Z
    const mesh = new Mesh(g, material);
    mesh.position.z = z + length / 2;
    return mesh;
  };
  lens.add(tube(31 * MM, LENS.radius, 14 * MM, 0, barrel));
  // Open at the front: the glass and the iris behind it must be visible (Ch 02 enters here).
  lens.add(tube(LENS.radius, LENS.radius, LENS.length - 14 * MM, 14 * MM, barrel, true));
  const nameRing = new Mesh(keep(new RingGeometry(31 * MM, LENS.radius, radial)), barrel);
  nameRing.position.z = LENS.length;
  lens.add(nameRing);
  const ring = tube(LENS.radius + 1.2 * MM, LENS.radius + 1.2 * MM, 26 * MM, 38 * MM, rubber);
  ring.name = 'focus_ring';
  lens.add(ring);
  // Hollow, matte-black throat in front of the iris, as the brief asks.
  const throat = tube(27 * MM, 31 * MM, 30 * MM, LENS.length - 31 * MM, inside);
  (throat.material as Material).side = 2; // DoubleSide: seen from inside
  lens.add(throat);
  const front = new Mesh(keep(new CylinderGeometry(32 * MM, 32 * MM, 1 * MM, radial)), glass);
  front.geometry.rotateX(Math.PI / 2);
  front.name = 'front_element';
  front.position.z = LENS.length - 2 * MM;
  lens.add(front);
  const iris = new Object3D();
  iris.name = 'iris_anchor';
  iris.position.z = LENS.length - 26 * MM;
  lens.add(iris);

  // ---- rear screen on a side hinge -----------------------------------------------------------
  const screenWidth = 73 * MM;
  const screenHeight = 49 * MM;
  const hinge = new Object3D();
  hinge.name = 'screen_hinge';
  // Hinge on the screen's outer edge (left as seen from the back).
  hinge.position.set(-0.06 + 0.5 - 30 * MM, -4 * MM, -shellDepth - 0.6 * MM);
  body.add(hinge);
  // The swivel runs along the screen's long axis through its centre.
  const swivel = new Object3D();
  swivel.name = 'screen_swivel';
  swivel.position.set(-screenWidth / 2 - 2 * MM, 0, -2 * MM);
  hinge.add(swivel);
  const frame = new Mesh(
    keep(new RoundedBoxGeometry(screenWidth + 4 * MM, screenHeight + 4 * MM, 4 * MM, 2, 1.5 * MM)),
    rubber,
  );
  swivel.add(frame);
  const screenMaterial = surface({ color: 0x111111, roughness: 0.15 }) as MeshStandardMaterial;
  screenMaterial.name = 'screen_display';
  screenMaterial.emissive.setHex(0xffffff);
  screenMaterial.emissiveIntensity = 0;
  const screen = new Mesh(keep(new PlaneGeometry(screenWidth, screenHeight)), screenMaterial);
  screen.name = 'rear_screen';
  screen.rotation.y = Math.PI; // faces −Z (out of the back)
  screen.position.set(0, 0, -2.1 * MM);
  swivel.add(screen);

  const marks = new Object3D();
  marks.name = 'brand_marks'; // the stand-in carries no markings
  root.add(marks);

  const nodes: CameraNodes = {
    camera_root: root,
    body,
    mount,
    lens_barrel: lens,
    focus_ring: ring,
    front_element: front,
    iris_anchor: iris,
    screen_hinge: hinge,
    screen_swivel: swivel,
    rear_screen: screen,
    brand_marks: marks,
  };

  /**
   * Shows a photo on the rear screen, dimmed like a camera's review screen. When the screen is
   * swivelled upside down the camera turns the picture, so it stays upright.
   */
  let upsideDown = false;
  function setScreen(texture: Texture | null, brightness = 0.55) {
    if (texture) screenTransform(texture, screenWidth / screenHeight, upsideDown);
    screenMaterial.emissiveMap = texture;
    screenMaterial.emissiveIntensity = texture ? brightness : 0;
    screenMaterial.color.setHex(texture ? 0x000000 : 0x111111);
    screenMaterial.needsUpdate = true;
  }

  function setSwivel(angle: number) {
    swivel.rotation.x = angle;
    upsideDown = Math.abs(angle) > Math.PI / 2;
    const map = screenMaterial.emissiveMap;
    if (map) screenTransform(map, screenWidth / screenHeight, upsideDown);
  }

  return {
    nodes,
    source: 'standin',
    setScreen,
    setSwivel,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

// Loads the commissioned camera GLB (glTF 2.0, metres, origin at the lens mount, lens along +Z,
// node names from CAMERA-MODEL-BRIEF.md §4) and gives it the same interface as the stand-in,
// so hero.ts does not care which one it drives. The loaders are imported only when a GLB is
// actually requested, so the stand-in path stays as small as before.
import {
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Texture,
  type Material,
  type WebGLRenderer,
} from 'three';
import type { CameraNodes } from './camera-standin';

/** Nodes the stage drives; a model without all of them is rejected (the stand-in is used). */
export const REQUIRED_NODES = [
  'camera_root',
  'body',
  'mount',
  'lens_barrel',
  'focus_ring',
  'front_element',
  'iris_anchor',
  'screen_hinge',
  'screen_swivel',
  'rear_screen',
  'brand_marks',
] as const;

/** Real body width (mm): the stage works in units of body width, like the stand-in. */
const BODY_WIDTH_M = 0.124;

export interface CameraModel {
  nodes: CameraNodes;
  source: 'glb' | 'standin';
  setScreen(texture: Texture | null, brightness?: number): void;
  setSwivel(angle: number): void;
  dispose(): void;
}

/**
 * Crops a photo to the screen's aspect (cover, centred) and keeps it upright when the screen is
 * swivelled. `flipY` is for glTF UVs, whose V runs the other way from our ImageBitmap uploads.
 */
export function screenTransform(
  texture: Texture,
  screenAspect: number,
  upsideDown: boolean,
  flipY = false,
) {
  const image = texture.image as { width?: number; height?: number } | undefined;
  const aspect = image?.width && image.height ? image.width / image.height : screenAspect;
  texture.center.set(0.5, 0.5);
  const rx = aspect > screenAspect ? screenAspect / aspect : 1;
  const ry = aspect > screenAspect ? 1 : aspect / screenAspect;
  texture.repeat.set(rx, flipY ? -ry : ry);
  texture.rotation = upsideDown ? Math.PI : 0;
}

/** Wraps a loaded glTF scene; throws if a required node is missing. */
export function wrapModel(scene: Object3D): CameraModel {
  const found = new Map<string, Object3D>();
  scene.traverse((object) => {
    if (object.name && !found.has(object.name)) found.set(object.name, object);
  });
  const missing = REQUIRED_NODES.filter((name) => !found.has(name));
  if (missing.length) throw new Error(`camera model is missing nodes: ${missing.join(', ')}`);
  const node = (name: (typeof REQUIRED_NODES)[number]) => found.get(name)!;

  // Metres → body widths.
  const root = node('camera_root');
  root.scale.multiplyScalar(1 / BODY_WIDTH_M);

  // The photo goes on the `screen_display` material (or the screen's own mesh material).
  let display: Mesh | undefined;
  node('rear_screen').traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const name = (mesh.material as Material).name;
    if (!display || name === 'screen_display') display = mesh;
  });
  if (!display) throw new Error('camera model: rear_screen has no mesh');
  const screenMaterial = new MeshStandardMaterial({
    name: 'screen_display',
    color: 0x111111,
    roughness: 0.15,
    emissive: 0xffffff,
    emissiveIntensity: 0,
  });
  // (The replaced material may be shared, and was never rendered, so it is left alone.)
  display.material = screenMaterial;
  const screenAspect = 3 / 2;
  let upsideDown = false;

  const front = node('front_element');
  const nodes: CameraNodes = {
    camera_root: root,
    body: node('body'),
    mount: node('mount'),
    lens_barrel: node('lens_barrel'),
    focus_ring: node('focus_ring'),
    front_element: ((front as Mesh).isMesh
      ? front
      : front.getObjectByProperty('isMesh', true)) as Mesh,
    iris_anchor: node('iris_anchor'),
    screen_hinge: node('screen_hinge'),
    screen_swivel: node('screen_swivel'),
    rear_screen: display,
    brand_marks: node('brand_marks'),
  };

  return {
    nodes,
    source: 'glb',
    setScreen(texture, brightness = 0.55) {
      if (texture) screenTransform(texture, screenAspect, upsideDown, true);
      screenMaterial.emissiveMap = texture;
      screenMaterial.emissiveIntensity = texture ? brightness : 0;
      screenMaterial.color.setHex(texture ? 0x000000 : 0x111111);
      screenMaterial.needsUpdate = true;
    },
    setSwivel(angle) {
      nodes.screen_swivel.rotation.x = angle;
      upsideDown = Math.abs(angle) > Math.PI / 2;
      const map = screenMaterial.emissiveMap;
      if (map) screenTransform(map, screenAspect, upsideDown, true);
    },
    dispose() {
      const textures = new Set<Texture>();
      const materials = new Set<Material>();
      root.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        for (const m of [mesh.material].flat()) materials.add(m);
      });
      for (const material of materials) {
        for (const value of Object.values(material))
          if (value instanceof Texture && value !== screenMaterial.emissiveMap) textures.add(value);
        material.dispose();
      }
      for (const texture of textures) texture.dispose();
    },
  };
}

/** Fetches and decodes the GLB. Decoders are self-hosted under /stage/decoders/. */
export async function loadCameraModel(renderer: WebGLRenderer, url: string): Promise<CameraModel> {
  const [{ GLTFLoader }, { KTX2Loader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/loaders/KTX2Loader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const response = await fetch(url, { priority: 'low' } as RequestInit);
  if (!response.ok) throw new Error(`camera model: ${url} returned ${response.status}`);
  const bytes = await response.arrayBuffer();
  const ktx2 = new KTX2Loader().setTranscoderPath('/stage/decoders/basis/').detectSupport(renderer);
  try {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2);
    const gltf = await loader.parseAsync(bytes, new URL('./', new URL(url, location.href)).href);
    return wrapModel(gltf.scene);
  } finally {
    ktx2.dispose();
  }
}

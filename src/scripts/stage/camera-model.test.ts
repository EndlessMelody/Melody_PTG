import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Box3, Object3D, Texture, Vector3 } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { REQUIRED_NODES, screenTransform, wrapModel } from './camera-model';
import { buildStandIn } from './camera-standin';
import {
  checkModel,
  REQUIRED_NODES as SCRIPT_NODES,
} from '../../../scripts/check-camera-model.mjs';

// GLTFExporter reads Blobs with FileReader, which Node does not have.
class NodeFileReader {
  result: ArrayBuffer | string | null = null;
  onloadend: (() => void) | null = null;
  readAsArrayBuffer(blob: Blob) {
    void blob.arrayBuffer().then((buffer) => {
      this.result = buffer;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then((buffer) => {
      this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString('base64')}`;
      this.onloadend?.();
    });
  }
}
(globalThis as { FileReader?: unknown }).FileReader ??= NodeFileReader;

/** The stand-in as the artist would deliver it: metres, glTF binary, brief's node names. */
async function standInGlb() {
  const model = buildStandIn('low');
  const root = model.nodes.camera_root;
  root.scale.setScalar(0.124); // body widths → metres
  const glb = (await new GLTFExporter().parseAsync(root, { binary: true })) as ArrayBuffer;
  model.dispose();
  return glb;
}

describe('camera model', () => {
  it('ships the KTX2 transcoder that matches the installed three.js', () => {
    for (const file of ['basis_transcoder.js', 'basis_transcoder.wasm'])
      expect(
        readFileSync(`public/stage/decoders/basis/${file}`).equals(
          readFileSync(`node_modules/three/examples/jsm/libs/basis/${file}`),
        ),
        `${file}: copy it again from node_modules/three/examples/jsm/libs/basis/`,
      ).toBe(true);
  });

  it('wraps a delivered GLB: finds every node and scales metres to body widths', async () => {
    const gltf = await new GLTFLoader().parseAsync(await standInGlb(), '');
    const model = wrapModel(gltf.scene);
    expect(model.source).toBe('glb');
    for (const name of REQUIRED_NODES) expect(model.nodes[name], name).toBeInstanceOf(Object3D);
    expect(model.nodes.rear_screen.isMesh).toBe(true);
    model.nodes.camera_root.updateMatrixWorld(true);
    const size = new Box3().setFromObject(model.nodes.camera_root).getSize(new Vector3());
    // Body width is 1 unit (124 mm); the hinge, lens and dials stay within a few millimetres.
    expect(size.x).toBeGreaterThan(0.98);
    expect(size.x).toBeLessThan(1.1);
    model.setSwivel(Math.PI);
    model.dispose();
  });

  it('rejects a model without the nodes the stage drives', () => {
    const scene = new Object3D();
    const root = new Object3D();
    root.name = 'camera_root';
    scene.add(root);
    expect(() => wrapModel(scene)).toThrow(/missing nodes: body, mount/);
  });

  it('crops the photo to the 3:2 screen and keeps it upright', () => {
    const texture = new Texture({ width: 1600, height: 2000 } as never);
    screenTransform(texture, 3 / 2, false);
    expect(texture.repeat.x).toBe(1);
    expect(texture.repeat.y).toBeCloseTo(0.8 / 1.5);
    screenTransform(texture, 3 / 2, true, true);
    expect(texture.rotation).toBe(Math.PI);
    expect(texture.repeat.y).toBeCloseTo(-0.8 / 1.5);
    const wide = new Texture({ width: 3000, height: 1000 } as never);
    screenTransform(wide, 3 / 2, false);
    expect(wide.repeat.x).toBeCloseTo(0.5);
    expect(wide.repeat.y).toBe(1);
  });

  it('delivery check: same node list as the loader, and it reads a GLB', async () => {
    expect(SCRIPT_NODES).toEqual([...REQUIRED_NODES]);
    const { errors, stats } = checkModel(new Uint8Array(await standInGlb()), 'desktop');
    // The stand-in has every node and the screen material, but is not compressed.
    expect(errors.join('; ')).not.toMatch(/missing nodes|screen_display|iris_anchor|body W/);
    expect(errors.join('; ')).toMatch(/EXT_meshopt_compression, KHR_texture_basisu missing/);
    expect(stats.triangles).toBeGreaterThan(1000);
    expect(stats.bodyMm![0]).toBeGreaterThan(123.5);
    expect(stats.bodyMm![0]).toBeLessThan(126.5);
    expect(checkModel(new Uint8Array(8), 'mobile').errors).toEqual(['not a binary glTF (.glb)']);
  });
});

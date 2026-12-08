import { CAMERA_MODEL } from '../scripts/stage/model-manifest';

/**
 * Whether a page may run the stage's model decoders (src/scripts/stage/camera-model.ts): they
 * compile WebAssembly ('wasm-unsafe-eval') and run the KTX2 transcoder in a blob: worker. Only
 * on pages the stage can mount on, and in production only once a camera model is configured.
 * Used by both CSPs (middleware header and PageHead meta), which the browser enforces together.
 */
export function stageDecodersAllowed(path: string, dev = import.meta.env.DEV) {
  const stagePage =
    /^\/admin\/preview(\/|$)/.test(path) || !/^\/(admin|api|portal)(\/|$)/.test(path);
  return stagePage && (dev || CAMERA_MODEL !== null);
}

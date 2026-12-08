// The commissioned Sony α7C II model (CAMERA-MODEL-BRIEF.md). Until it is delivered this is
// null and the stage uses the procedural stand-in (camera-standin.ts); nothing requests a GLB.
//
// On delivery: put the files in public/stage/, run
//   node scripts/check-camera-model.mjs public/stage/camera-desktop.glb public/stage/camera-mobile.glb
// and, when it passes, set the paths here. Setting it also lets public pages run the decoders
// (WebAssembly and a blob: worker for KTX2) under the CSP in src/middleware.ts.
export const CAMERA_MODEL: { desktop: string; mobile: string } | null = null;

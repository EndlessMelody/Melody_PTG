// One renderer per document. Photo planes mirror `img[data-stage-photo]` from the DOM: layout
// stays in HTML, WebGL follows it. Colour rule (IMMERSIVE-DIRECTION.md §4): photos are unlit,
// sRGB in and out, no tone mapping, so a plane at rest matches its <img>.
import {
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  type MeshBasicMaterial,
  NoToneMapping,
  OrthographicCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  Texture,
  WebGLRenderer,
  Color,
  MathUtils,
} from 'three';
import type { StageTier } from './index';
import { createHero } from './hero';
import { photoMaterial } from './photo-material';
import { buildStandIn } from './camera-standin';
import { loadCameraModel, type CameraModel } from './camera-model';
import { CAMERA_MODEL } from './model-manifest';
import { keepPlace } from './anchor';
import { cellAt, chapterProgress, darkroomAt, rollAt, screenRegion, sensorAt } from './timeline';

/** GLB to load for this tier, if any. In dev, `?stageModel=/stage/x.glb` overrides (tests). */
function modelUrl(tier: 'high' | 'low') {
  const override = import.meta.env.DEV
    ? new URLSearchParams(location.search).get('stageModel')
    : null;
  if (override?.startsWith('/stage/')) return override;
  return CAMERA_MODEL ? CAMERA_MODEL[tier === 'high' ? 'desktop' : 'mobile'] : undefined;
}

interface Options {
  tier: Exclude<StageTier, 'off'>;
  /** Show the planes and hide the DOM photos (verification only). */
  debug: boolean;
  /** Shots 0–1: the camera in the hero (stand-in model until the commissioned GLB arrives). */
  camera: boolean;
  /** Called after the GPU context is lost and the stage has cleaned up. */
  onLost: () => void;
}
type PlaneKind = 'debug' | 'through' | 'roll' | 'optic' | 'sensor' | 'develop';
interface Plane {
  img: HTMLImageElement;
  kind: PlaneKind;
  mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  uniforms: ReturnType<typeof photoMaterial>['uniforms'];
  texture?: Texture;
  /** Focus rack: current mip bias (0 = sharp). */
  bias: number;
  /** Last rect, to keep rendering while the DOM moves (arc transitions). */
  rect?: string;
}
export interface StageDebug {
  tier: string;
  ready: boolean;
  planes: number;
  memory: () => { geometries: number; textures: number; programs: number };
  /** Renders and reads one canvas pixel (CSS px), for verification. */
  pixel?: (x: number, y: number) => number[];
  /** Renderer counts taken just before the renderer itself was released. */
  disposed?: { geometries: number; textures: number };
  /** Camera mode: scroll progress of the hero turn (0–1) and recent frame intervals (ms). */
  hero?: { progress: number; frames: number[]; source: CameraModel['source'] };
  /** Quality ladder: current step (0 = full), pixel ratio and the last probe's p90 (ms). */
  quality?: { level: number; ratio: number; p90: number };
  /** Frames rendered so far. */
  renders: number;
  /** Shots 2–4: chapter progress, whether the photo shows through the iris, roll focus. */
  through?: { q: number; masked: boolean; visible: boolean };
  /** Ch 02: glass chapter progress, camera inside the lens, line focus, camera fov/position. */
  glass?: ReturnType<typeof createHero>['glass'];
  /** Ch 04: the dial chapter (progress, mark, dial angle). */
  dials?: ReturnType<typeof createHero>['dials'];
  roll?: { planes: number; focused: string | null; biases: number[] };
  /** Ch 05: chapter progress, how far the photo has resolved, the step shown, the expansion. */
  sensor?: { p: number; resolve: number; step: number; expand: number; cell: number };
  /** Ch 07: darkroom progress, how far the print has developed, the safelight, the bath. */
  darkroom?: { p: number; develop: number; safelight: number; step: number };
  /** Ch 06 → 07: roll progress, the rear-screen pose and its picture on screen. */
  ending?: Omit<NonNullable<ReturnType<typeof createHero>['ending']>, 'target'> & {
    arrive: number;
  };
}
declare global {
  interface Window {
    __melodyStage?: StageDebug;
  }
}

const DEBUG_STYLE = '[data-stage-debug] img[data-stage-photo]{opacity:0!important}';
// The camera stands where the hero photo was; the photo moves to the camera's rear screen.
// Shots 2–4: a chapter photo hands its pixels to its plane once the plane has a texture.
const CAMERA_STYLE =
  '[data-stage-camera] [data-stage-hero] .ex-frame img{opacity:0}' +
  '[data-stage-camera] [data-stage-hero] .ex-frame{background:none;border-color:transparent;box-shadow:none}' +
  '[data-stage-camera] img[data-stage-plane]{opacity:0}';
/** Mip bias for frames out of focus in the roll (high tier has sharper mips to blur from). */
const ROLL_SOFT = { high: 2.6, low: 1.8 };

export function mountStage({ tier, debug, camera: cameraMode, onLost: notifyLost }: Options) {
  const root = document.documentElement;
  const canvas = document.createElement('canvas');
  canvas.className = 'stage-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    // Above page content (it never takes input) so a plane can stand in for its photo.
    zIndex: '30',
  });
  document.body.append(canvas);
  // Its size in CSS px, kept here so frames never read layout for it (see render()).
  const canvasSize = { width: canvas.clientWidth, height: canvas.clientHeight };
  const canvasObserver = new ResizeObserver(([entry]) => {
    if (!entry) return;
    canvasSize.width = entry.contentRect.width;
    canvasSize.height = entry.contentRect.height;
  });
  canvasObserver.observe(canvas);

  // The story interleaves flat sections (pricing, rules, process…) with the 3D chapters. The
  // canvas never draws over them: each frame it is clipped to the view minus the flat bands, so
  // a chapter's exit (the lens interior, the sensor photo covering the view) ends at its edge.
  const flats = [
    ...document.querySelectorAll<HTMLElement>('main > section:not([data-stage-scene])'),
  ];
  let clip = '';
  const clipFlats = (width: number, height: number) => {
    let bands = '';
    for (const el of flats) {
      const r = el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= height) continue;
      const top = Math.max(0, Math.floor(r.top));
      const bottom = Math.min(height, Math.ceil(r.bottom));
      bands += ` M0 ${top}H${width}V${bottom}H0Z`;
    }
    const next = bands ? `path(evenodd, 'M0 0H${width}V${height}H0Z${bands}')` : '';
    if (next !== clip) {
      clip = next;
      canvas.style.clipPath = next;
    }
  };

  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: tier === 'high',
    powerPreference: 'high-performance',
  });
  // Quality ladder (IMMERSIVE-DIRECTION.md §7): start at DPR ≤ 2 (≤ 1.5 low tier); after each
  // 60 frames of motion (or 3 frames all over 100 ms), step down if p90 frame time is over
  // 20 ms, two steps if over 28 ms.
  const baseRatio = Math.min(devicePixelRatio, tier === 'high' ? 2 : 1.5);
  const ladder = [baseRatio, Math.max(1, baseRatio * 0.75), Math.min(1, baseRatio)];
  const quality = { level: 0, ratio: baseRatio, p90: 0 };
  const probe: number[] = [];
  renderer.setPixelRatio(baseRatio);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.setClearColor(0x000000, 0);

  // Orthographic camera in CSS pixels: x right, y down (rendered as -y), origin top-left.
  const camera = new OrthographicCamera(0, 1, 0, -1, -1000, 1000);
  const scene = new Scene();
  const geometry = new PlaneGeometry(1, 1);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const planes: Plane[] = [];

  let style: HTMLStyleElement | undefined;
  if (debug || cameraMode) {
    style = document.createElement('style');
    style.textContent = (debug ? DEBUG_STYLE : '') + (cameraMode ? CAMERA_STYLE : '');
    document.head.append(style);
    if (debug) root.dataset.stageDebug = '';
  }

  const state: StageDebug = {
    tier,
    ready: false,
    planes: 0,
    renders: 0,
    quality,
    memory: () => {
      const { geometries, textures } = renderer.info.memory;
      return { geometries, textures, programs: renderer.info.programs?.length ?? 0 };
    },
  };
  window.__melodyStage = state;
  if (debug)
    state.pixel = (x, y) => {
      render();
      const gl = renderer.getContext();
      const out = new Uint8Array(4);
      const ratio = renderer.getPixelRatio();
      gl.readPixels(
        Math.round(x * ratio),
        Math.round(canvas.height - y * ratio),
        1,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        out,
      );
      return [...out];
    };

  /**
   * Decodes the exact file the <img> shows (from the HTTP cache) into an ImageBitmap. The
   * element itself cannot be uploaded: with srcset its natural size is in CSS pixels, not
   * file pixels, and three.js would allocate the wrong texture size.
   */
  async function photoTexture(img: HTMLImageElement) {
    const source = img.currentSrc || img.src;
    const blob = await (await fetch(source)).blob();
    const bitmap = await createImageBitmap(blob, {
      imageOrientation: 'flipY',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'default',
    });
    if (disposed) {
      bitmap.close();
      return undefined;
    }
    const texture = new Texture(bitmap);
    texture.flipY = false; // already flipped while decoding
    texture.colorSpace = SRGBColorSpace;
    texture.generateMipmaps = true;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
    return texture;
  }

  const idle: (run: () => void, options?: { timeout: number }) => void =
    window.requestIdleCallback?.bind(window) ?? ((run) => setTimeout(run, 200));
  async function upload(plane: Plane) {
    const texture = await photoTexture(plane.img);
    if (!texture) return;
    plane.texture?.dispose();
    (plane.texture?.image as ImageBitmap | undefined)?.close?.();
    plane.texture = texture;
    plane.mesh.material.map = texture;
    plane.mesh.material.needsUpdate = true;
    // Upload ahead of the chapter and compile the plane's shader in the background: otherwise
    // both happen in the chapter's first frame, measured at ~100 ms on a mid-range phone. In
    // idle time, so the upload never lands in a frame busy scrolling; if the chapter draws
    // first, three.js uploads it then and this is a no-op.
    idle(
      () => {
        if (disposed || plane.texture !== texture) return;
        renderer.initTexture(texture);
        void renderer.compileAsync(scene, camera).catch(() => {});
        if (plane.kind === 'roll') compileForRollTarget();
      },
      { timeout: 500 },
    );
  }

  /**
   * The roll's planes are also drawn into the rear screen's target, which three.js renders with
   * its own shader variant (linear output, no tone mapping): compile that one too, or it links
   * synchronously in the ending's first frame (~70 ms measured on desktop).
   */
  function compileForRollTarget() {
    const ending = hero?.ending;
    if (!ending) return;
    const shown = renderer.getRenderTarget();
    renderer.setRenderTarget(ending.target);
    void renderer.compileAsync(scene, rollCamera).catch(() => {});
    renderer.setRenderTarget(shown);
  }

  async function track(img: HTMLImageElement, kind: PlaneKind) {
    const { material, uniforms } = photoMaterial();
    const mesh = new Mesh(geometry, material);
    mesh.visible = false;
    scene.add(mesh);
    const plane: Plane = { img, kind, mesh, uniforms, bias: kind === 'roll' ? ROLL_SOFT[tier] : 0 };
    planes.push(plane);
    // decode() rejects when a lazy or responsive image changes source while decoding (layout
    // grows as the chapters mount); wait for its next load and try again.
    for (let attempt = 0; ; attempt++) {
      try {
        await img.decode();
        break;
      } catch {
        if (attempt >= 3 || disposed) return; // Broken or removed image: the plane stays hidden.
        await new Promise((done) => {
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        });
      }
    }
    if (disposed) return;
    try {
      await upload(plane);
    } catch {
      return;
    }
    // A responsive image may switch source on resize; follow it.
    img.addEventListener('load', () => void upload(plane).then(schedule, () => {}));
    state.planes = planes.filter((p) => p.texture).length;
    if (kind !== 'debug') img.dataset.stagePlane = '';
    schedule();
  }

  let frame = 0;
  let disposed = false;
  // A frame is "continuous" when it was asked for before the browser's next frame after the
  // previous one, or within 50 ms of it (animation, scrolling); only those intervals measure
  // frame time, however long frames take. A one-shot tick marks that next frame.
  let tickPending = false;
  let tickTime = 0;
  let continuous = false;
  const tick = () => {
    tickPending = false;
    tickTime = performance.now();
  };
  function schedule() {
    if (frame || disposed) return;
    continuous = tickPending || performance.now() - tickTime < 50;
    frame = requestAnimationFrame(render);
  }

  // ---- camera mode ------------------------------------------------------------------------
  let hero: ReturnType<typeof createHero> | undefined;
  const heroPhoto = cameraMode
    ? document.querySelector<HTMLImageElement>('[data-stage-hero] img[data-stage-photo]')
    : null;
  // Without a hero photo the camera still comes: it frames itself in the standby box and its
  // rear screen stays dark until the owner publishes one.
  const standby =
    cameraMode && !heroPhoto
      ? document.querySelector<HTMLElement>('[data-stage-hero] [data-stage-standby]')
      : null;
  if (heroPhoto || standby) {
    const host = heroPhoto ? (heroPhoto.closest<HTMLElement>('.ex-frame') ?? heroPhoto) : standby!;
    const section = host.closest<HTMLElement>('section') ?? document.body;
    const screen = heroPhoto
      ? heroPhoto.decode().then(
          () => photoTexture(heroPhoto),
          () => undefined,
        )
      : Promise.resolve(undefined);
    const url = modelUrl(tier);
    const model: Promise<CameraModel> = url
      ? loadCameraModel(renderer, url).catch((error: unknown) => {
          console.warn('[stage] camera model failed, using the stand-in:', error);
          return buildStandIn(tier);
        })
      : Promise.resolve(buildStandIn(tier));
    // The DOM photo stays until the model is ready, then the pre-roll starts from black.
    void model.then((ready) => {
      if (disposed) {
        ready.dispose();
        void screen.then((texture) => {
          texture?.dispose();
          (texture?.image as ImageBitmap | undefined)?.close?.();
        });
        return;
      }
      const through = document.querySelector<HTMLElement>('[data-stage-through]');
      const glass = document.querySelector<HTMLElement>('[data-stage-glass]');
      // The chapters grow to their stage length; a reader already deep in the page (the stage
      // mounts late on a slow network) stays in the same place.
      keepPlace(() => (root.dataset.stageCamera = ''));
      hero = createHero({
        renderer,
        model: ready,
        host,
        section,
        screen,
        through,
        glass,
        optics: document.querySelector<HTMLElement>('[data-stage-optics]'),
        roll: document.querySelector<HTMLElement>('[data-stage-roll]'),
        last: document.querySelector<HTMLElement>('[data-stage-last]'),
        dials: document.querySelector<HTMLElement>('[data-stage-dials]'),
        quality: tier,
      });
      // Shots 2–4: the chapter photos become planes (the DOM keeps the links and layout).
      for (const img of document.querySelectorAll<HTMLImageElement>(
        'img[data-stage-through-photo]',
      ))
        void track(img, 'through');
      for (const img of document.querySelectorAll<HTMLImageElement>('img[data-stage-roll-photo]'))
        void track(img, 'roll');
      for (const img of document.querySelectorAll<HTMLImageElement>('img[data-stage-optic-photo]'))
        void track(img, 'optic');
      for (const img of document.querySelectorAll<HTMLImageElement>('img[data-stage-sensor-photo]'))
        void track(img, 'sensor');
      for (const img of document.querySelectorAll<HTMLImageElement>(
        'img[data-stage-develop-photo]',
      ))
        void track(img, 'develop');
      // Warm every chapter's shaders once the page is idle (see hero.warm).
      idle(
        () => {
          sizeRollTarget(canvasSize.width, canvasSize.height);
          void hero?.warm().catch(() => {});
          compileForRollTarget();
        },
        { timeout: 1500 },
      );
      state.hero = { progress: 0, frames: [], source: ready.source };
      schedule();
    });
  }
  let lastFrame = 0;
  let lastRender = 0;
  const smoothstep = (a: number, b: number, v: number) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // Roll focus follows hover and keyboard focus; horizontal scrolling does not reach `window`.
  const onRoll = () => schedule();
  function adjustQuality() {
    const sorted = probe.splice(0).sort((a, b) => a - b);
    quality.p90 = sorted[Math.floor(sorted.length * 0.9)]!;
    const steps = quality.p90 > 28 ? 2 : quality.p90 > 20 ? 1 : 0;
    const level = Math.min(ladder.length - 1, quality.level + steps);
    if (level === quality.level) return;
    quality.level = level;
    quality.ratio = ladder[level]!;
    renderer.setPixelRatio(quality.ratio); // the size check in render() resizes the canvas
  }
  // ---- Ch 05: where light becomes memory --------------------------------------------------
  const sensorSection = cameraMode
    ? document.querySelector<HTMLElement>('[data-stage-sensor]')
    : null;
  const sensorStill = sensorSection?.querySelector<HTMLElement>('[data-sensor-still]');
  const sensorSteps = [
    ...(sensorSection?.querySelectorAll<HTMLElement>('[data-sensor-step]') ?? []),
  ];
  let sensorStep = -1;
  let sensorKey = '';
  /** Writes the chapter's DOM state before the planes read their rects (no frame of lag). */
  function updateSensor(width: number, height: number) {
    if (!sensorSection || !sensorStill || !hero) return undefined;
    const rect = sensorSection.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= height) return undefined;
    const p = chapterProgress(rect, height);
    const state = sensorAt(p);
    if (state.step !== sensorStep) {
      sensorStep = state.step;
      for (const [i, step] of sensorSteps.entries())
        step.toggleAttribute('data-active', i === sensorStep);
    }
    // Departure: the photograph grows past its frame until it covers the viewport. Layout
    // boxes (offset*) are untouched by the transform, so this never feeds back on itself.
    const img = sensorStill.querySelector('img');
    const frame = sensorStill.offsetParent as HTMLElement | null;
    let x = 0;
    let y = 0;
    let scale = 1;
    if (img && frame && state.expand > 0) {
      const box = frame.getBoundingClientRect();
      const cx = box.left + sensorStill.offsetLeft + sensorStill.offsetWidth / 2;
      const cy = box.top + sensorStill.offsetTop + sensorStill.offsetHeight / 2;
      const cover = Math.max(width / img.offsetWidth, height / img.offsetHeight) * 1.02;
      const e = state.expand * state.expand * (3 - 2 * state.expand);
      x = (width / 2 - cx) * e;
      y = (height / 2 - cy) * e;
      scale = 1 + (cover - 1) * e;
    }
    const key = `${x.toFixed(1)},${y.toFixed(1)},${scale.toFixed(4)},${state.expand.toFixed(3)}`;
    if (key !== sensorKey) {
      sensorKey = key;
      sensorStill.style.setProperty('--sensor-x', `${x.toFixed(1)}px`);
      sensorStill.style.setProperty('--sensor-y', `${y.toFixed(1)}px`);
      sensorStill.style.setProperty('--sensor-scale', scale.toFixed(4));
      sensorSection.style.setProperty('--expand', state.expand.toFixed(3));
    }
    // Focus confirmed: the photograph is whole and at rest in its frame.
    sensorStill.toggleAttribute('data-af', state.resolve >= 1 && state.expand === 0);
    return { p, ...state };
  }

  // ---- Ch 06: the roll arrives, holds, and is handed to the rear screen ---------------------
  const rollSection = cameraMode ? document.querySelector<HTMLElement>('[data-stage-roll]') : null;
  const rollStage = rollSection?.querySelector<HTMLElement>('[data-roll-stage]');
  const rollFirst = rollSection?.querySelector<HTMLImageElement>('[data-roll-item] img');
  const rollCanvas = rollSection
    ? new Color(
        getComputedStyle(rollSection).backgroundColor.replace(/^rgba?\(([^)]+)\).*$/, 'rgb($1)'),
      )
    : null;
  const rollCamera = new OrthographicCamera(0, 1, 0, -1, -1000, 1000);
  let rollApplied = { x: 0, y: 0, s: 1 };
  let rollKey = '';
  /** The roll's DOM state for this frame, written before the planes read their rects. */
  function updateRoll(height: number) {
    if (!rollSection || !rollStage || !hero) return undefined;
    const rect = rollSection.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= height) return undefined;
    const r = chapterProgress(rect, height);
    const state = rollAt(r);
    // The stage's own box (sticky: pinned at the top while the section passes).
    const stageHeight = rollStage.offsetHeight;
    const box = {
      left: rect.left,
      top: rect.top > 0 ? rect.top : Math.min(0, rect.bottom - stageHeight),
      width: rollStage.offsetWidth,
      height: stageHeight,
    };
    // Arrival: the first frame starts covering the stage (the photo the sensor chapter grew)
    // and the roll pulls back around it. Its layout box is recovered by undoing last frame's
    // transform, so this never feeds back on itself.
    let next = { x: 0, y: 0, s: 1 };
    if (state.arrive > 0 && rollFirst) {
      const shown = rollFirst.getBoundingClientRect();
      const lx = (shown.left - box.left - rollApplied.x) / rollApplied.s;
      const ly = (shown.top - box.top - rollApplied.y) / rollApplied.s;
      const lw = shown.width / rollApplied.s;
      const lh = shown.height / rollApplied.s;
      if (lw > 0 && lh > 0) {
        const cover = Math.max(box.width / lw, box.height / lh) * 1.01;
        const e = state.arrive;
        const s = 1 + (cover - 1) * e;
        const cx = lx + lw / 2;
        const cy = ly + lh / 2;
        next = {
          s,
          x: MathUtils.lerp(cx, box.width / 2, e) - s * cx,
          y: MathUtils.lerp(cy, box.height / 2, e) - s * cy,
        };
      }
    }
    rollApplied = next;
    const key = `${next.x.toFixed(1)},${next.y.toFixed(1)},${next.s.toFixed(4)},${state.arrive.toFixed(3)},${state.fade.toFixed(3)},${state.handoff}`;
    if (key !== rollKey) {
      rollKey = key;
      rollStage.style.setProperty('--roll-x', `${next.x.toFixed(1)}px`);
      rollStage.style.setProperty('--roll-y', `${next.y.toFixed(1)}px`);
      rollStage.style.setProperty('--roll-s', next.s.toFixed(4));
      rollSection.style.setProperty('--roll-arrive', state.arrive.toFixed(3));
      rollSection.style.setProperty('--roll-fade', state.fade.toFixed(3));
      rollSection.toggleAttribute('data-handoff', state.handoff);
    }
    return { r, ...state, box };
  }

  /**
   * Sizes the rear screen's target as sharp as the canvas at the handoff (where the screen covers
   * the view), within budget. Done at warm-up too, so the first capture doesn't reallocate it.
   */
  function sizeRollTarget(width: number, height: number) {
    const ending = hero?.ending;
    if (!ending) return;
    const region = screenRegion(width, height, ending.aspect);
    const want = Math.min(2048, Math.ceil(region.width * renderer.getPixelRatio()));
    if (Math.abs(ending.target.width - want) > 64)
      ending.target.setSize(want, Math.round(want / ending.aspect));
  }

  /**
   * Draws the roll's photo planes into the rear screen's texture: the region of the stage that
   * the screen covers at the handoff, wherever the stage is now (even scrolled away).
   */
  function captureRoll(
    roll: NonNullable<ReturnType<typeof updateRoll>>,
    width: number,
    height: number,
  ) {
    const ending = hero?.ending;
    if (!ending) return;
    // The same region the rear screen fills at the handoff: the viewport's (not the stage's:
    // on phones 100svh is shorter than the visible viewport), carried along with the stage.
    const region = screenRegion(width, height, ending.aspect);
    const left = roll.box.left + region.x;
    const top = roll.box.top + region.y;
    rollCamera.left = left;
    rollCamera.right = left + region.width;
    rollCamera.top = -top;
    rollCamera.bottom = -(top + region.height);
    rollCamera.updateProjectionMatrix();
    sizeRollTarget(width, height);
    for (const plane of planes) {
      plane.mesh.visible = plane.kind === 'roll' && !!plane.texture;
      if (plane.mesh.visible) fit(plane, plane.img.getBoundingClientRect());
    }
    renderer.setRenderTarget(ending.target);
    renderer.setClearColor(rollCanvas ?? 0x000000, 1);
    renderer.clear();
    renderer.render(scene, rollCamera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 0);
  }

  const onPointer = (event: PointerEvent) => {
    if (!hero || event.pointerType !== 'mouse') return;
    hero.pointer((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1);
    schedule();
  };

  function render(time = performance.now()) {
    frame = 0;
    state.renders++;
    if (document.hidden) return;
    // The canvas's size, kept by a ResizeObserver: reading it here would force a style
    // recalculation after the frame's earlier writes (see scroll-state.ts).
    const { width, height } = canvasSize;
    if (canvas.width !== Math.round(width * renderer.getPixelRatio()))
      renderer.setSize(width, height, false);
    clipFlats(width, height);
    renderer.autoClear = false;
    renderer.clear();
    let again = false;
    const dt = Math.min(0.05, lastRender ? (time - lastRender) / 1000 : 0.016);
    lastRender = time;
    if (hero) {
      again = hero.render({ width, height });
      state.hero!.progress = hero.progress;
      state.glass = hero.glass;
      state.dials = hero.dials;
      if (lastFrame && continuous) {
        const frames = state.hero!.frames;
        frames.push(time - lastFrame);
        if (frames.length > 600) frames.shift();
        probe.push(time - lastFrame);
        // 60 frames normally; on a device this slow, three frames are enough to know.
        if (probe.length >= 60 || (probe.length >= 3 && Math.min(...probe) > 100)) adjustQuality();
      }
      lastFrame = time;
    }
    camera.right = width;
    camera.bottom = -height;
    camera.updateProjectionMatrix();
    const through = hero?.through;
    const ratio = renderer.getPixelRatio();
    const sensor = updateSensor(width, height);
    const roll = updateRoll(height);
    if (roll?.capture) captureRoll(roll, width, height);
    const ending = hero?.ending;
    if (ending) {
      const { target: _target, ...rest } = ending;
      state.ending = { ...rest, arrive: Number((roll?.arrive ?? 0).toFixed(3)) };
    }
    let focused: HTMLElement | null = null;
    const biases: number[] = [];
    for (const plane of planes) {
      const rect = plane.img.getBoundingClientRect();
      const onScreen =
        rect.width > 0 &&
        rect.bottom > 0 &&
        rect.top < height &&
        rect.right > 0 &&
        rect.left < width;
      const { uniforms, mesh } = plane;
      uniforms.uView.value.set(ratio, canvas.height);
      // Debug shows every plane; in camera mode the chapter photos are drawn by their planes.
      mesh.visible = (debug || (!!hero && plane.kind !== 'debug')) && onScreen && !!plane.texture;
      // Once handed over, the roll is on the camera's screen (drawn from the texture above).
      if (plane.kind === 'roll' && roll?.handoff) mesh.visible = false;
      if (!mesh.visible) continue;
      fit(plane, rect);
      const key = `${rect.left.toFixed(1)},${rect.top.toFixed(1)},${rect.width.toFixed(1)}`;
      if (plane.rect !== key && plane.kind === 'roll') again = true;
      plane.rect = key;
      if (plane.kind === 'through') {
        // Seen through the aperture as it reopens; full and unmasked once the camera is through.
        const mask = through?.mask;
        const open = mask && mask.radius < Math.hypot(width, height) * 0.98;
        uniforms.uMask.value.set(mask?.x ?? 0, mask?.y ?? 0, mask?.radius ?? 0, open ? 1 : 0);
        uniforms.uIris.value.set(mask?.turn ?? 0, mask?.roundness ?? 1);
        mesh.material.opacity = smoothstep(0.42, 0.6, through?.q ?? 1);
        state.through = { q: through?.q ?? 0, masked: !!open, visible: mesh.material.opacity > 0 };
        // Focus confirmed once the photo is fully through the aperture.
        plane.img
          .closest('.ex-af')
          ?.toggleAttribute('data-af', (through?.q ?? 0) >= 0.85 && (through?.q ?? 0) < 1);
      } else if (plane.kind === 'optic') {
        // Ch 03: the offer's photo, at full fidelity, while its group holds it in focus.
        const offer = plane.img.closest<HTMLElement>('[data-optic]');
        const focus = Number.parseFloat(offer?.style.getPropertyValue('--focus') || '0') || 0;
        uniforms.uMask.value.set(0, 0, 0, 0);
        mesh.material.opacity = focus;
        mesh.visible = focus > 0.001;
      } else if (plane.kind === 'develop') {
        // Ch 07: the print develops in the tray under the safelight, then into daylight.
        uniforms.uMask.value.set(0, 0, 0, 0);
        const section = plane.img.closest<HTMLElement>('[data-stage-darkroom]');
        const p = section ? chapterProgress(section.getBoundingClientRect(), height) : 1;
        const bath = darkroomAt(p);
        const on = bath.develop < 1 || bath.safelight > 0;
        uniforms.uDevelop.value.set(bath.develop, bath.safelight, on ? 1 : 0, 0);
        if (section && section.dataset.bath !== String(bath.step)) {
          section.dataset.bath = String(bath.step);
          for (const [i, step] of section.querySelectorAll('[data-darkroom-step]').entries())
            step.toggleAttribute('data-active', i === bath.step);
        }
        state.darkroom = {
          p: Number(p.toFixed(3)),
          develop: Number(bath.develop.toFixed(3)),
          safelight: Number(bath.safelight.toFixed(3)),
          step: bath.step,
        };
      } else if (plane.kind === 'sensor') {
        // Ch 05: photons → Bayer mosaic → the photograph, exact once resolved. Expanded to cover
        // the view, it stays inside its own chapter: the darkroom follows it (STORY-PLAN.md).
        uniforms.uMask.value.set(0, 0, 0, 0);
        const own = plane.img.closest('[data-stage-sensor]')?.getBoundingClientRect();
        if (own) uniforms.uClip.value.set(own.top, own.bottom, 1, 0);
        const resolve = sensor?.resolve ?? 1;
        const cell = cellAt(resolve, ratio);
        const texture = plane.texture!;
        const image = texture.image as ImageBitmap;
        // Photosites per UV unit, square on screen; the mip level that averages one site.
        const cellsX = mesh.scale.x / texture.repeat.x / cell;
        const cellsY = mesh.scale.y / texture.repeat.y / cell;
        const texelsPerPx = (image.width * texture.repeat.x) / Math.max(1, mesh.scale.x);
        uniforms.uSensor.value.set(resolve, resolve < 1 ? 1 : 0, cellsX, cellsY);
        uniforms.uSite.value.set(
          Math.max(0, Math.log2(Math.max(1, cell * texelsPerPx))),
          smoothstep(2, 6, cell * ratio),
        );
        if (sensor)
          state.sensor = {
            p: Number(sensor.p.toFixed(3)),
            resolve: Number(resolve.toFixed(3)),
            step: sensor.step,
            expand: Number(sensor.expand.toFixed(3)),
            cell: Number(cell.toFixed(2)),
          };
      } else if (plane.kind === 'roll') {
        // Focus rack: the frame in focus is sharp (bias 0 = the photo as it is), the others
        // soft; 250 ms, critically damped toward the target.
        const item = plane.img.closest<HTMLElement>('[data-roll-item]');
        const sharp = !!item?.hasAttribute('data-roll-focus');
        if (sharp) focused = item;
        const target = sharp ? 0 : ROLL_SOFT[tier];
        plane.bias += (target - plane.bias) * (1 - Math.exp(-dt / 0.06));
        if (Math.abs(target - plane.bias) < 0.01) plane.bias = target;
        else again = true;
        uniforms.uBias.value = plane.bias;
        biases.push(Number(plane.bias.toFixed(2)));
      }
    }
    if (planes.some((p) => p.kind === 'roll'))
      state.roll = {
        planes: planes.filter((p) => p.kind === 'roll' && p.texture).length,
        focused: focused?.querySelector('.ex-roll__title')?.textContent ?? null,
        biases,
      };
    // The 3D scene's depth must not hide the photo planes drawn over it.
    renderer.clearDepth();
    renderer.render(scene, camera);
    state.ready = true;
    if (hero && !tickPending) {
      tickPending = true;
      requestAnimationFrame(tick);
    }
    if (again) schedule();
  }

  /**
   * Places the plane where the browser paints the photo inside its box, following
   * `object-fit` (cover crops via texture repeat/offset; contain/none shrink the plane) and
   * `object-position`, so plane and <img> cover the same pixels.
   */
  function fit(plane: Plane, rect: DOMRect) {
    const { img, mesh, texture } = plane;
    const css = getComputedStyle(img);
    const [px, py] = css.objectPosition
      .split(' ')
      .map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : 0.5));
    const imageRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = rect.width / rect.height;
    let { left, top, width, height } = rect;
    texture!.repeat.set(1, 1);
    texture!.offset.set(0, 0);
    if (css.objectFit === 'cover') {
      if (imageRatio > boxRatio) {
        texture!.repeat.x = boxRatio / imageRatio;
        texture!.offset.x = (1 - texture!.repeat.x) * (px ?? 0.5);
      } else {
        texture!.repeat.y = imageRatio / boxRatio;
        texture!.offset.y = (1 - texture!.repeat.y) * (1 - (py ?? 0.5));
      }
    } else if (css.objectFit === 'contain' || css.objectFit === 'scale-down') {
      if (imageRatio > boxRatio) height = width / imageRatio;
      else width = height * imageRatio;
      left += (rect.width - width) * (px ?? 0.5);
      top += (rect.height - height) * (py ?? 0.5);
    }
    mesh.position.set(left + width / 2, -(top + height / 2), 0);
    mesh.scale.set(width, height, 1);
  }

  const onLost = (event: Event) => {
    event.preventDefault();
    // Back to the one-frame chapters without losing the reader's place.
    keepPlace(dispose);
    root.dataset.stage = 'off';
    root.dataset.stageReason = 'context-lost';
    notifyLost();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  addEventListener('scroll', schedule, { passive: true });
  document.addEventListener('scroll', onRoll, { passive: true, capture: true });
  document.addEventListener('pointerover', onRoll, { passive: true });
  document.addEventListener('focusin', onRoll);
  addEventListener('resize', schedule);
  addEventListener('pointermove', onPointer, { passive: true });
  document.addEventListener('visibilitychange', schedule);

  // Planes only exist where something can show them (debug now; motion in later phases).
  if (debug)
    for (const img of document.querySelectorAll<HTMLImageElement>('img[data-stage-photo]'))
      void track(img, 'debug');
  schedule();

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    removeEventListener('scroll', schedule);
    document.removeEventListener('scroll', onRoll, { capture: true });
    document.removeEventListener('pointerover', onRoll);
    document.removeEventListener('focusin', onRoll);
    removeEventListener('resize', schedule);
    removeEventListener('pointermove', onPointer);
    document.removeEventListener('visibilitychange', schedule);
    const steps: string[] = [];
    const count = (label: string) => steps.push(`${label}: ${renderer.info.memory.textures}`);
    count('before');
    hero?.dispose(count);
    for (const name of ['--roll-x', '--roll-y', '--roll-s']) rollStage?.style.removeProperty(name);
    rollSection?.style.removeProperty('--roll-arrive');
    rollSection?.style.removeProperty('--roll-fade');
    rollSection?.removeAttribute('data-handoff');
    for (const step of sensorSteps) step.removeAttribute('data-active');
    sensorSection?.style.removeProperty('--expand');
    for (const figure of document.querySelectorAll('.ex-af[data-af]'))
      figure.removeAttribute('data-af');
    for (const name of ['--sensor-x', '--sensor-y', '--sensor-scale'])
      sensorStill?.style.removeProperty(name);
    canvas.removeEventListener('webglcontextlost', onLost);
    for (const plane of planes) {
      delete plane.img.dataset.stagePlane;
      plane.texture?.dispose();
      (plane.texture?.image as ImageBitmap | undefined)?.close?.();
      plane.mesh.material.dispose();
      scene.remove(plane.mesh);
    }
    geometry.dispose();
    const { geometries, textures } = renderer.info.memory;
    state.disposed = { geometries, textures };
    (state as StageDebug & { disposeSteps?: string[] }).disposeSteps = steps;
    renderer.dispose();
    renderer.forceContextLoss();
    canvasObserver.disconnect();
    canvas.remove();
    style?.remove();
    delete root.dataset.stageDebug;
    delete root.dataset.stageCamera;
  }
  return { dispose };
}

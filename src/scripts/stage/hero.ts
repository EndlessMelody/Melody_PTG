// Shots 0–1 of the home storyboard (IMMERSIVE-DIRECTION.md §5–6): the camera comes out of
// darkness (rim → key → fill), sits in a rear three-quarter view with its screen flipped out,
// and turns to face the visitor as the hero scrolls away. Lights stay fixed in the world, so the
// turn reads as a sitter turning toward the photographer.
import {
  AgXToneMapping,
  CustomBlending,
  MeshBasicMaterial,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PlaneGeometry,
  ZeroFactor,
  Box3,
  DirectionalLight,
  Group,
  MathUtils,
  PMREMGenerator,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene,
  Sphere,
  Vector3,
  Quaternion,
  Color,
  type Material,
  Mesh,
  type Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
  LinearFilter,
  LinearMipmapLinearFilter,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { screenTransform, type CameraModel } from './camera-model';
import { storyLightRgb } from '../story-light';
import { createIris } from './iris';
import { createLensInterior, INTERIOR } from './lens-interior';
import { createPose, createRig, orient, type Key } from './rig';
import {
  GLASS,
  OPTICS,
  chapterProgress,
  explodeAt,
  lineState,
  ROLL,
  rollAt,
  screenRegion,
} from './timeline';

const deg = MathUtils.degToRad;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Camera rail for shot 1 (body rotation turns the camera; the viewpoint only dollies in). */
/** Ch 04, "Set the dials": the camera seen from above and in front, its mode dial clicking. */
export const DIALS = {
  yaw: -0.6,
  elevation: 0.95,
  /** Detents per turn of the mode dial. */
  detents: 12,
  /** Each mark holds, then the dial clicks to the next over this last part of its stretch. */
  click: [0.78, 1] as const,
};

export const RAIL = {
  turnFrom: deg(150), // rear three-quarter, lens away
  turnTo: deg(0), // lens toward the visitor
  distanceFrom: 3.3,
  distanceTo: 2.4,
  // Rear screen out to the side and turned to face back (the α7C II's shooting position).
  hingeOpen: deg(-165),
  swivelOpen: deg(180),
  preroll: { rim: [0, 0.6], key: [0.4, 1.6], fill: [1.0, 1.6] } as const,
  /** How much of the host's shorter side the camera should fill. */
  fill: 0.86,
  /** Extra margin around the model's bounding sphere when framing it. */
  margin: 1.0,
  // Shots 2–3 (`q` = progress through the "beyond the viewfinder" chapter):
  /** The camera ends this far in front of the front element (body widths), then passes in. */
  /** Shot 2 ends with the lens front filling this much of the photo's box (short side). */
  lensFill: 0.82,
  lensDiameter: 78 / 124,
  throughDistance: -0.25, // past the iris plane (26 mm behind the front element)
  lensFov: deg(34),
  /** f-stops: hold, stop down to f/16 (q 0.2–0.45), open to f/1.4 (0.45–0.8). */
  stops: { from: 2.8, closed: 16, open: 1.4 },
};

/** f-stop at chapter progress q, interpolated in stops (log scale), like a real aperture ring. */
export function stopAt(q: number) {
  const { from, closed, open } = RAIL.stops;
  const log = (a: number, b: number, t: number) =>
    Math.exp(MathUtils.lerp(Math.log(a), Math.log(b), t));
  if (q < 0.45) return log(from, closed, smooth(0.2, 0.45, q));
  return log(closed, open, smooth(0.45, 0.8, q));
}

interface Options {
  renderer: WebGLRenderer;
  /** The commissioned GLB or the stand-in (camera-model.ts / camera-standin.ts). */
  model: CameraModel;
  /** The element the camera is framed inside (the hero's photo frame). */
  host: HTMLElement;
  /** The section whose scroll drives the turn. */
  section: HTMLElement;
  /** Photo for the rear screen, decoded by the runtime. */
  screen?: Promise<Texture | undefined>;
  /** Shots 2–3: the chapter whose scroll takes the camera into the lens (StageChapters.astro). */
  through?: HTMLElement | null;
  /** Ch 02 (ANATOMY-OF-A-FRAME.md): the chapter whose scroll carries the camera through the glass. */
  glass?: HTMLElement | null;
  /** Ch 03: the chapter whose scroll explodes the lens into one group per offer. */
  optics?: HTMLElement | null;
  /** Ch 06: the roll, handed to the rear screen at the end of its chapter. */
  roll?: HTMLElement | null;
  /** Ch 07: the closing chapter; the camera comes to rest in its `[data-last-host]` box. */
  last?: HTMLElement | null;
  /** Ch 04 (STORY-PLAN.md): the dials chapter; the camera from above in `[data-dials-host]`. */
  dials?: HTMLElement | null;
  quality?: 'high' | 'low';
}

/** Where the photo shows through the aperture this frame (CSS px), for the runtime's mask. */
export interface IrisMask {
  x: number;
  y: number;
  radius: number;
  turn: number;
  roundness: number;
  /** Chapter progress 0–1. */
  q: number;
}

export function createHero({
  renderer,
  model,
  host,
  section,
  screen,
  through,
  glass,
  optics,
  roll,
  last: closing,
  dials,
  quality = 'high',
}: Options) {
  const still = through?.querySelector<HTMLElement>('[data-stage-through-photo]');
  const lines = [...(glass?.querySelectorAll<HTMLElement>('[data-glass-line]') ?? [])];
  const offers = [...(optics?.querySelectorAll<HTMLElement>('[data-optic]') ?? [])].slice(
    0,
    OPTICS.holds.length,
  );
  const offerPhotos = offers.map((o) => o.querySelector<HTMLElement>('.ex-optics__photo > *') ?? o);
  // Ch 04: the aperture ring scale beside the iris (decoration; real settings are separate).
  const scaleTicks = [
    ...(through?.querySelectorAll<HTMLElement>('[data-stop-scale] [data-stop]') ?? []),
  ];
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 1;
  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose?.();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0;

  const camera = new PerspectiveCamera(26, 1, 0.05, 50);
  // Shot 3 hands the frame to the DOM: the 3D fades to transparent (the canvas sits above the
  // page). Premultiplied output, so scaling colour and alpha by (1 − fade) is a true fade.
  const fadeMaterial = new MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    blending: CustomBlending,
    blendSrc: ZeroFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
    depthTest: false,
    depthWrite: false,
  });
  const fadeQuad = new Mesh(new PlaneGeometry(2, 2), fadeMaterial);
  const fadeScene = new Scene();
  fadeScene.add(fadeQuad);
  const fadeCamera = new OrthographicCamera(-1, 1, 1, -1, -1, 1);
  const rim = new DirectionalLight(0xd6defc, 0);
  rim.position.set(-2.6, 1.8, -2.4);
  const key = new DirectionalLight(0xfff0de, 0);
  key.position.set(2.4, 2.2, 2.6);
  const fill = new DirectionalLight(0xffffff, 0);
  fill.position.set(-0.5, -1.2, 2.5);
  scene.add(rim, key, fill);
  // Light through the day (STORY-PLAN.md step 2): rim and key take on the chapter's light.
  const rimBase = rim.color.clone();
  const keyBase = key.color.clone();
  const story = new Color();
  const tintLights = () => {
    const [r, g, b] = storyLightRgb();
    story.setRGB(r, g, b, SRGBColorSpace);
    rim.color.copy(rimBase).lerp(story, 0.6);
    key.color.copy(keyBase).lerp(story, 0.25);
  };

  const turntable = new Group();
  turntable.add(model.nodes.camera_root);
  scene.add(turntable);
  const iris = createIris(31 / 124);
  iris.setStop(2.8);
  model.nodes.iris_anchor.add(iris.mesh);
  // Ch 02: the inside of the lens, measured on the model at rest (lens along +Z).
  const interior = glass ? createLensInterior({ front: model.nodes.front_element, quality }) : null;
  if (interior) scene.add(interior.group);
  interior?.setGroups(offers.length);
  // Each optic group takes its offer photo's dominant colour, lifted to a readable glow.
  const tints = offers.map((offer) => {
    const hex = offer.querySelector<HTMLElement>('[data-dominant]')?.dataset.dominant;
    if (!hex) return undefined;
    const colour = new Color(hex);
    const hsl = colour.getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);
    colour.setHSL(hsl.h, Math.min(0.7, hsl.s), 0.68, SRGBColorSpace);
    offer.style.setProperty(
      '--offer-accent',
      `hsl(${Math.round(hsl.h * 360)} ${Math.round(Math.min(0.7, hsl.s) * 100)}% 72%)`,
    );
    const rgb = colour.getRGB(new Color(), SRGBColorSpace);
    return new Vector3(rgb.r, rgb.g, rgb.b);
  });
  const offerFocus: number[] = offers.map(() => -1);
  // Inside the lens the canvas is opaque, in the page's own canvas colour: additive light must
  // never land on a transparent pixel (it would turn black), and the edges stay seamless.
  const backdrop = new Color(
    getComputedStyle(glass ?? document.body).backgroundColor.replace(
      /^rgba?\(([^)]+)\).*$/,
      'rgb($1)',
    ),
  );
  let opticsProgress = 0;
  let activeStop = -1;
  // The front element dissolves as the camera passes through it.
  const frontMaterials = ([] as Material[]).concat(
    (model.nodes.front_element as Mesh).material ?? [],
  );
  for (const m of frontMaterials) m.transparent = true;
  const animated = quality === 'high';

  let screenTexture: Texture | undefined;
  screen?.then((texture) => {
    if (!texture || disposed) return;
    texture.colorSpace = SRGBColorSpace;
    screenTexture = texture;
    model.setScreen(texture);
    interior?.setPhoto(texture);
  });

  // ---- Ch 06 → 07: the roll on the rear screen, and the pull-back out of it ----------------
  const lastHost = closing?.querySelector<HTMLElement>('[data-last-host]') ?? null;
  // Ch 09: the FAQ as the rear-screen menu, between the roll and the last frame (story mode).
  const menu = document.querySelector<HTMLElement>('[data-stage-menu]');
  const pullback = menu ? document.querySelector<HTMLElement>('[data-stage-pullback]') : null;
  // The mesh that shows the picture (the stand-in's screen, or the GLB's `screen_display`).
  let display: Mesh | undefined;
  model.nodes.rear_screen.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    if (!display || (mesh.material as Material).name === 'screen_display') display = mesh;
  });
  const displayMaterial = display?.material;
  display?.geometry.computeBoundingBox();
  const displaySize = display?.geometry.boundingBox?.getSize(new Vector3()) ?? new Vector3(3, 2, 0);
  const lcdAspect = displaySize.x / Math.max(1e-6, displaySize.y);
  // The runtime draws the roll's photo planes into this target; the screen shows it unlit and
  // un-tone-mapped (like every photo plane), so the handoff keeps the photos' exact colours.
  const rollTarget =
    roll && lastHost && display
      ? new WebGLRenderTarget(quality === 'high' ? 1536 : 960, 640, { samples: 0 })
      : null;
  if (rollTarget) {
    rollTarget.setSize(rollTarget.width, Math.round(rollTarget.width / lcdAspect));
    rollTarget.texture.colorSpace = SRGBColorSpace;
    rollTarget.texture.generateMipmaps = true;
    rollTarget.texture.minFilter = LinearMipmapLinearFilter;
    rollTarget.texture.magFilter = LinearFilter;
    screenTransform(rollTarget.texture, lcdAspect, false, model.source === 'glb');
  }
  const rollScreen = rollTarget
    ? new MeshBasicMaterial({ map: rollTarget.texture, toneMapped: false })
    : null;
  const lcdCentre = new Vector3();
  const lcdScale = new Vector3();
  const lcdCorner = new Vector3();
  let ending: {
    r: number;
    active: boolean;
    yaw: number;
    pull: number;
    /** The rear screen's picture on screen (CSS px), and the region it must match. */
    lcd: { left: number; top: number; right: number; bottom: number } | null;
    region: { x: number; y: number; width: number; height: number } | null;
  } = { r: 0, active: false, yaw: 0, pull: 0, lcd: null, region: null };

  // Pointer response: ±5° yaw, ±3° pitch, critically damped. Fine pointers only.
  const finePointer = matchMedia('(pointer: fine)').matches;
  const target = { yaw: 0, pitch: 0 };
  const current = { yaw: 0, pitch: 0, vyaw: 0, vpitch: 0 };
  function pointer(x: number, y: number) {
    if (!finePointer) return;
    target.yaw = deg(5) * x;
    target.pitch = deg(3) * y;
  }
  function spring(dt: number) {
    const k = 120;
    const d = 2 * Math.sqrt(k); // critical damping
    for (const axis of ['yaw', 'pitch'] as const) {
      const v = axis === 'yaw' ? 'vyaw' : 'vpitch';
      const a = k * (target[axis] - current[axis]) - d * current[v];
      current[v] += a * dt;
      current[axis] += current[v] * dt;
    }
    return (
      Math.abs(target.yaw - current.yaw) +
        Math.abs(target.pitch - current.pitch) +
        Math.abs(current.vyaw) +
        Math.abs(current.vpitch) >
      1e-4
    );
  }

  // Framing uses the model's bounding sphere measured without the turn (so its size does not
  // pulse as the AABB rotates), with the screen in its current position.
  const box = new Box3();
  const sphere = new Sphere();
  const aim = new Vector3();
  const lensPoint = new Vector3();
  const irisCentre = new Vector3();
  const irisEdge = new Vector3();
  const right = new Vector3();
  let mask: IrisMask | null = null;
  let chapter = 0;
  function measure() {
    const turn = turntable.rotation.clone();
    turntable.rotation.set(0, 0, 0);
    turntable.updateMatrixWorld(true);
    box.setFromObject(model.nodes.camera_root);
    box.getBoundingSphere(sphere);
    turntable.rotation.copy(turn);
    turntable.updateMatrixWorld(true);
    aim.copy(sphere.center).applyEuler(turn);
  }

  const start = performance.now();
  let last = start;
  let disposed = false;
  let progress = -1;

  // Ch 02 rig scratch objects (keys are rebuilt each frame: they depend on the viewport).
  const pose = createPose();
  const quaternion = new Quaternion();
  const frontCentre = new Vector3();
  let glassProgress = 0;
  let inside = false;
  const lineFocus: number[] = lines.map(() => -1);
  const deg34 = deg(34);
  const holdOffsets = [
    { x: 0, y: 0, roll: [0, deg(-1.5)], fov: 64 },
    { x: 0.08, y: -0.05, roll: [deg(-1.5), deg(1)], fov: 60 },
    { x: -0.06, y: 0.03, roll: [deg(1), 0], fov: 56 },
  ];

  /**
   * Ch 02 keys (ANATOMY-OF-A-FRAME.md §6): rest on the hero pose, come to rest with the front
   * element filling the frame, dolly zoom into it, then hold between each pair of elements, and
   * come to rest before the iris framed on the next chapter's photo box.
   */
  function glassKeys(
    start: Key,
    viewport: { width: number; height: number },
    stillSize: number,
    photoDiagonals: number[],
  ) {
    if (!interior) return null;
    const { R } = interior;
    const short = Math.min(viewport.width, viewport.height);
    const axis = (depth: number) => interior.axis(depth);
    // Front element fills 90 % of the short side at 34°. On tall, narrow screens that distance
    // is behind the hero pose; then the camera stops closer and frames it with a wider lens
    // (the camera only ever moves forward).
    const fillAt = (d: number) =>
      MathUtils.radToDeg(2 * Math.atan((R * viewport.height) / (0.45 * short * 2 * d)));
    const front = axis(0);
    const room = start.position.z - front.z - 0.1 * R;
    const approach = Math.min(
      (R * viewport.height) / (0.45 * short * 2 * Math.tan(deg34 / 2)),
      room,
    );
    const approachFov = Math.max(34, fillAt(approach));
    const zoomed = (approach * Math.tan(deg(approachFov) / 2)) / Math.tan(deg(64) / 2);
    const keys: Key[] = [
      start,
      {
        t: GLASS.approach,
        stop: true,
        position: axis(-approach),
        target: front,
        fov: approachFov,
        roll: 0,
        near: 0.02,
      },
      {
        t: GLASS.approach + 0.06,
        position: axis(-zoomed),
        target: axis(R),
        fov: 64,
        roll: 0,
        near: 0.005,
      },
      {
        t: GLASS.pass,
        position: axis(0.08 * R),
        target: axis(2 * R),
        fov: 64,
        roll: 0,
        near: 0.002,
      },
    ];
    let lastDepth = 0;
    for (const [i, [from, to]] of GLASS.holds.entries()) {
      const element = interior.elements[i]!;
      const at = element.depth - INTERIOR.holdGap * element.radius;
      const o = holdOffsets[i]!;
      const place = (depth: number) => axis(depth).add(new Vector3(o.x * R, o.y * R, 0));
      keys.push(
        {
          t: from,
          stop: true,
          position: place(at - 0.04 * R),
          target: axis(element.depth + 2 * R),
          fov: o.fov,
          roll: o.roll[0]!,
          near: 0.002,
        },
        {
          t: to,
          stop: true,
          position: place(at + 0.04 * R),
          target: axis(element.depth + 2 * R),
          fov: o.fov,
          roll: o.roll[1]!,
          near: 0.002,
        },
      );
      lastDepth = at + 0.04 * R;
    }
    let endAt: number = GLASS.end;
    if (photoDiagonals.length) {
      // Ch 02 ends at rest past the third line, looking down at the stacked groups.
      keys.push({
        t: GLASS.end,
        stop: true,
        position: axis(5.9 * R),
        target: axis(12 * R),
        fov: 52,
        roll: 0,
        near: 0.002,
      });
      // Ch 03 (t = 1 + o): through the third element as the groups spread, then a swing round
      // each group in turn, alternating sides, framed so its rim circles the offer's photo.
      const tanHalf = Math.tan(deg(20));
      const distances = photoDiagonals.map((diagonal) =>
        MathUtils.clamp(
          (interior.groupRadius * viewport.height) / (2 * 0.55 * Math.max(1, diagonal) * tanHalf),
          1.2 * R,
          4 * R,
        ),
      );
      // Never behind the first swing (tall phones frame from further back).
      const firstHold = interior.groupDepth(0, 1) - distances[0]! * Math.cos(deg(24));
      keys.push({
        t: 1 + OPTICS.explode[1],
        position: axis(Math.max(6 * R, Math.min(8.4 * R, firstHold - 0.3 * R))),
        target: axis(interior.groupDepth(0, 1)),
        fov: 44,
        roll: 0,
        near: 0.002,
      });
      for (const [i, distance] of distances.entries()) {
        const [from, to] = OPTICS.holds[i]!;
        const depth = interior.groupDepth(i, 1);
        const side = i % 2 ? -1 : 1;
        const view = (angle: number) => {
          const a = deg(angle) * side;
          return axis(depth).add(
            new Vector3(Math.sin(a) * distance, 0.08 * R, Math.cos(a) * distance),
          );
        };
        keys.push(
          {
            t: 1 + from,
            stop: true,
            position: view(24),
            target: axis(depth),
            fov: 40,
            roll: deg(0.6) * side,
            near: 0.002,
          },
          {
            t: 1 + to,
            stop: true,
            position: view(20),
            target: axis(depth),
            fov: 40,
            roll: deg(0.3) * side,
            near: 0.002,
          },
        );
        lastDepth = depth - distance * Math.cos(deg(20));
      }
      endAt = 2;
    }
    // Before the iris: framed so its opening fills RAIL.lensFill of the next photo's box, never
    // further back than the last hold (the camera only ever moves forward).
    const irisRadius = interior.iris.radius;
    const span = (d: number) =>
      (2 * irisRadius * viewport.height) / (RAIL.lensFill * stillSize * 2 * d);
    let distance = span(Math.tan(deg(20)));
    distance = Math.min(Math.max(distance, 0.5 * R), interior.irisDepth - lastDepth - 0.3 * R);
    const endFov = MathUtils.radToDeg(2 * Math.atan(span(distance)));
    keys.push({
      t: endAt,
      stop: true,
      position: axis(interior.irisDepth - distance),
      target: axis(interior.irisDepth),
      fov: endFov,
      roll: 0,
      near: 0.002,
    });
    return { keys, approach, approachFov };
  }

  /**
   * Ch 06 → 07 (ANATOMY-OF-A-FRAME.md §4): from the handoff, the camera starts square-on to its
   * own rear screen, which covers the view exactly where the roll was (the roll is now drawn on
   * it), pulls back so the body comes into view around the screen, and turns to the hero's
   * pose, mirrored, beside the closing words. Returns false when the ending is not on screen.
   */
  function renderEnding(
    viewport: { width: number; height: number },
    visible: (r?: DOMRect) => boolean,
  ) {
    const rollRect = roll!.getBoundingClientRect();
    const lastRect = closing!.getBoundingClientRect();
    let r = chapterProgress(rollRect, viewport.height);
    // Ch 09, the rear-screen menu: from the handoff the screen holds while the menu (FAQ) slides
    // over it; the pull-back runs in the clear band that comes up from under the menu, so the
    // camera is at rest before the closing words arrive.
    const menuRect = pullback ? menu?.getBoundingClientRect() : undefined;
    const bandRect = menuRect ? pullback!.getBoundingClientRect() : undefined;
    if (bandRect && r >= ROLL.pull[0])
      r = ROLL.pull[0] + (1 - ROLL.pull[0]) * clamp(1 - bandRect.top / viewport.height);
    const state = rollAt(r);
    ending.r = r;
    if (!state.handoff || (!visible(rollRect) && !visible(bandRect) && !visible(lastRect))) {
      ending.active = false;
      return false;
    }
    ending.active = true;
    // The menu covers the whole view: nothing of the stage shows (the canvas is clipped there).
    if (menuRect && menuRect.top <= 0 && menuRect.bottom >= viewport.height) return true;
    // Lights as in the hero at rest; the lens interior is gone, the body is whole again.
    rim.intensity = 4.5;
    key.intensity = 3.2;
    fill.intensity = 0.25;
    scene.environmentIntensity = 0.22;
    iris.setLight(1);
    iris.setStop(RAIL.stops.from);
    if (interior) interior.group.visible = false;
    model.nodes.camera_root.visible = true;
    for (const m of frontMaterials) m.opacity = 1;
    model.setSwivel(0);
    model.nodes.screen_hinge.rotation.y = 0;
    display!.material = rollScreen!;
    // Square-on to the screen (back to the viewer), then round to the mirror of the hero's turn.
    const yaw = MathUtils.lerp(Math.PI, 2 * Math.PI - RAIL.turnFrom, state.orbit);
    turntable.rotation.set(0, yaw, 0);
    measure();
    display!.getWorldPosition(lcdCentre);
    display!.getWorldScale(lcdScale);
    const lcdHeight = displaySize.y * Math.abs(lcdScale.y);
    // Where the camera rests: the closing chapter's empty half. Until that chapter reaches the
    // top of the view the camera waits for it there; then it scrolls away with it.
    const host = lastHost!.getBoundingClientRect();
    const shift = Math.max(0, lastRect.top);
    const rest = {
      x: host.left + host.width / 2,
      y: host.top - shift + host.height / 2,
      size: Math.max(1, Math.min(host.width, host.height)),
    };
    const restDistance = RAIL.distanceFrom;
    const fov =
      2 *
      Math.atan(
        (sphere.radius * RAIL.margin * viewport.height) / (RAIL.fill * rest.size * restDistance),
      );
    // At the handoff the screen fills the region the roll's texture was drawn from.
    const region = screenRegion(viewport.width, viewport.height, lcdAspect);
    const screenDistance = (lcdHeight * viewport.height) / (2 * region.height * Math.tan(fov / 2));
    // An even zoom out: distance grows geometrically; aim moves from the screen to the body.
    const k = ease(state.pull);
    const distance = screenDistance * (restDistance / screenDistance) ** k;
    const focus = lcdCentre.clone().lerp(aim, smooth(0, 0.7, state.pull));
    camera.aspect = viewport.width / viewport.height;
    camera.fov = MathUtils.radToDeg(fov);
    camera.near = Math.min(0.05, distance * 0.2);
    camera.position.set(focus.x, focus.y + 0.04 * k, focus.z + distance);
    camera.lookAt(focus);
    const cx = MathUtils.lerp(viewport.width / 2, rest.x, state.settle);
    const cy = MathUtils.lerp(viewport.height / 2, rest.y, state.settle);
    camera.setViewOffset(
      viewport.width,
      viewport.height,
      viewport.width / 2 - cx,
      viewport.height / 2 - cy,
      viewport.width,
      viewport.height,
    );
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    // Report the screen's picture on screen (verification of the handoff).
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      lcdCorner.set((sx * displaySize.x) / 2, (sy * displaySize.y) / 2, 0);
      display!.localToWorld(lcdCorner).project(camera);
      const x = ((lcdCorner.x + 1) / 2) * viewport.width;
      const y = ((1 - lcdCorner.y) / 2) * viewport.height;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    ending = {
      r,
      active: true,
      yaw: Number(MathUtils.radToDeg(yaw).toFixed(2)),
      pull: Number(state.pull.toFixed(3)),
      lcd: { left, top, right, bottom },
      region,
    };
    return true;
  }

  const dialMarks = [...(dials?.querySelectorAll<HTMLElement>('[data-dial-mark]') ?? [])];
  const dialsHost = dials?.querySelector<HTMLElement>('[data-dials-host]') ?? null;
  const modeDial = model.nodes.camera_root.getObjectByName('mode_dial') ?? null;
  let dialState: { p: number; step: number; angle: number } | null = null;
  let dialStep = -1;
  /**
   * Ch 04: the camera whole, from above, resting in the chapter's camera box; the mode dial
   * clicks once per mark and the mark it lands on comes forward. False when not on screen.
   */
  function renderDials(
    viewport: { width: number; height: number },
    visible: (r?: DOMRect) => boolean,
  ) {
    if (!dials || !dialsHost) return false;
    const rect = dials.getBoundingClientRect();
    if (!visible(rect)) {
      dialState = null;
      return false;
    }
    const p = chapterProgress(rect, viewport.height);
    const n = Math.max(1, dialMarks.length);
    const x = Math.min(n - 1e-6, p * n);
    const step = Math.floor(x);
    const turn = step + (step < n - 1 ? smooth(DIALS.click[0], DIALS.click[1], x - step) : 0);
    const angle = (-turn * Math.PI * 2) / DIALS.detents;
    if (modeDial) modeDial.rotation.y = angle;
    if (step !== dialStep) {
      dialStep = step;
      for (const [i, mark] of dialMarks.entries()) mark.toggleAttribute('data-active', i === step);
    }
    // Lit as at rest; the body whole, the screen folded in.
    tintLights();
    rim.intensity = 4.5;
    key.intensity = 3.2;
    fill.intensity = 0.25;
    scene.environmentIntensity = 0.22;
    iris.setLight(1);
    iris.setStop(RAIL.stops.from);
    if (interior) interior.group.visible = false;
    model.nodes.camera_root.visible = true;
    for (const m of frontMaterials) m.opacity = 1;
    model.setSwivel(0);
    model.nodes.screen_hinge.rotation.y = 0;
    turntable.rotation.set(0, DIALS.yaw + 0.05 * turn, 0);
    measure();
    const host = dialsHost.getBoundingClientRect();
    const size = Math.max(1, Math.min(host.width, host.height));
    const distance = RAIL.distanceFrom;
    const fov =
      2 *
      Math.atan((sphere.radius * RAIL.margin * viewport.height) / (RAIL.fill * size * distance));
    camera.aspect = viewport.width / viewport.height;
    camera.fov = MathUtils.radToDeg(fov);
    camera.near = 0.05;
    camera.position.set(
      aim.x,
      aim.y + distance * Math.sin(DIALS.elevation),
      aim.z + distance * Math.cos(DIALS.elevation),
    );
    camera.lookAt(aim);
    camera.setViewOffset(
      viewport.width,
      viewport.height,
      viewport.width / 2 - (host.left + host.width / 2),
      viewport.height / 2 - (host.top + host.height / 2),
      viewport.width,
      viewport.height,
    );
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    dialState = {
      p: Number(p.toFixed(3)),
      step,
      angle: Number(MathUtils.radToDeg(angle).toFixed(1)),
    };
    return true;
  }

  /** Renders one frame; returns whether another frame is needed (pre-roll or settling). */
  function render(viewport: { width: number; height: number }) {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const sectionRect = section.getBoundingClientRect();
    const hostRect = host.getBoundingClientRect();
    const throughRect = through?.getBoundingClientRect();
    const glassRect = glass?.getBoundingClientRect();
    const opticsRect = optics?.getBoundingClientRect();
    const stillRect = still?.getBoundingClientRect();
    const visible = (r?: DOMRect) => !!r && r.bottom > 0 && r.top < viewport.height;
    mask = null;
    if (rollTarget && renderEnding(viewport, visible)) return false;
    if (display && displayMaterial && display.material !== displayMaterial)
      display.material = displayMaterial;
    ending.active = false;
    if (renderDials(viewport, visible)) return false;
    if (
      !visible(sectionRect) &&
      !visible(glassRect) &&
      !visible(opticsRect) &&
      !visible(throughRect)
    )
      return false;
    // Chapter progress: 0 when its top reaches the viewport top, 1 when its sticky frame lets go.
    chapter = throughRect ? chapterProgress(throughRect, viewport.height) : 0;
    glassProgress = glassRect ? chapterProgress(glassRect, viewport.height) : 0;
    opticsProgress = opticsRect ? chapterProgress(opticsRect, viewport.height) : 0;
    const o = opticsProgress;
    const q = chapter;
    const s = glassProgress;
    // `lens` = how far the journey has turned from the body to the lens (pointer orbit fades).
    const lens = interior
      ? Math.max(smooth(0, GLASS.approach, s), q > 0 ? 1 : 0)
      : ease(smooth(0, 0.8, q));

    // Pre-roll: the rim finds the edges, then the key, then the fill and reflections.
    const t = (now - start) / 1000;
    const { preroll } = RAIL;
    // Low ambient, strong directional light: the body should come out of darkness.
    // Going into the lens the body falls into shadow; the lens front keeps a little of the key.
    const shade = interior
      ? 1 - 0.7 * smooth(0.08, GLASS.pass, s)
      : 1 - 0.75 * smooth(0.3, 0.85, q);
    tintLights();
    rim.intensity = 4.5 * smooth(preroll.rim[0], preroll.rim[1], t) * shade;
    key.intensity = 3.2 * smooth(preroll.key[0], preroll.key[1], t) * (0.4 + 0.6 * shade);
    const late = smooth(preroll.fill[0], preroll.fill[1], t);
    fill.intensity = 0.25 * late * shade;
    scene.environmentIntensity = 0.22 * late * shade;
    iris.setLight(0.3 + 0.7 * late);
    const prerolling = t < preroll.key[1];

    // Scroll: the hero leaving the viewport turns the camera toward the visitor.
    progress = clamp(-sectionRect.top / (sectionRect.height * 0.8));
    const p = ease(progress);
    const moving = spring(dt);
    // The pointer's small orbit fades out as the camera goes into the lens.
    turntable.rotation.y = MathUtils.lerp(RAIL.turnFrom, RAIL.turnTo, p) + current.yaw * (1 - lens);
    turntable.rotation.x = current.pitch * (1 - lens);
    // The screen turns back first, then folds against the body.
    model.setSwivel(MathUtils.lerp(RAIL.swivelOpen, 0, smooth(0, 0.25, progress)));
    model.nodes.screen_hinge.rotation.y = MathUtils.lerp(
      RAIL.hingeOpen,
      0,
      smooth(0.2, 0.5, progress),
    );
    const framedDistance = MathUtils.lerp(RAIL.distanceFrom, RAIL.distanceTo, p);
    measure();
    const stop = stopAt(q);
    iris.setStop(stop);
    interior?.iris.setStop(stop);

    // Frame the camera inside the host: aim the projection centre at the host's centre and
    // choose the field of view that makes the camera fill RAIL.fill of the host's short side.
    const size = Math.max(1, Math.min(hostRect.width, hostRect.height));
    const radius = sphere.radius * RAIL.margin;
    const framedFov =
      2 * Math.atan((radius * viewport.height) / (RAIL.fill * size * framedDistance));
    const stillSize = stillRect ? Math.max(1, Math.min(stillRect.width, stillRect.height)) : size;
    camera.aspect = viewport.width / viewport.height;
    inside = false;
    if (interior) {
      // Ch 01 → 02 → 04 on one rig: the hero pose is its first key.
      const start: Key = {
        t: 0,
        stop: true,
        position: new Vector3(aim.x, aim.y + 0.04, aim.z + framedDistance),
        target: aim.clone(),
        fov: MathUtils.radToDeg(framedFov),
        roll: 0,
        near: 0.05,
      };
      const diagonals = offerPhotos.map((el) => {
        const r = el.getBoundingClientRect();
        return Math.hypot(r.width, r.height);
      });
      const built = glassKeys(start, viewport, stillSize, diagonals)!;
      const rig = createRig(built.keys);
      // One clock: Ch 02 runs t 0–1, Ch 03 t 1–2 (the camera rests at 1 between them).
      rig.sample(offers.length && (o > 0 || s >= 1) ? 1 + o : s, pose);
      model.nodes.front_element.getWorldPosition(frontCentre);
      // Dolly zoom: between resting on the front element and reaching 64°, the field of view
      // follows the distance so the element keeps its size while the corridor behind stretches.
      if (s > GLASS.approach && s < GLASS.approach + 0.06) {
        const d = Math.max(1e-4, pose.position.z - frontCentre.z);
        const tan = Math.tan(deg(built.approachFov) / 2);
        pose.fov = MathUtils.radToDeg(2 * Math.atan((tan * built.approach) / d));
      }
      if (q > 0) {
        // Ch 04: at rest before the iris while it stops down and opens, then through it.
        const end = built.keys.at(-1)!;
        pose.position.copy(end.position);
        pose.target.copy(end.target);
        pose.fov = end.fov;
        pose.roll = 0;
        pose.near = 0.002;
        const past = interior.axis(interior.irisDepth + interior.R);
        pose.position.lerp(past, ease(smooth(0.8, 1, q)));
      }
      // Fine-pointer parallax inside the lens: the elements slide against each other.
      const within = smooth(GLASS.pass, GLASS.holds[0][0], s) * (q > 0 ? 0 : 1);
      pose.position.x += (current.yaw / deg(5)) * 0.05 * interior.R * within;
      pose.position.y -= (current.pitch / deg(3)) * 0.03 * interior.R * within;
      camera.position.copy(pose.position);
      orient(pose, quaternion);
      camera.quaternion.copy(quaternion);
      camera.fov = pose.fov;
      camera.near = pose.near;
      inside = s >= GLASS.pass || o > 0 || q > 0;
      // Exterior vs interior: the interior shows once the camera is close enough to see it
      // through the opening; the body is hidden once the camera is past the front glass.
      interior.group.visible = s > GLASS.approach * 0.5 || q > 0;
      model.nodes.camera_root.visible = !inside;
      const glassOpacity = 1 - smooth(GLASS.approach + 0.03, GLASS.pass, s);
      for (const m of frontMaterials) m.opacity = q > 0 ? 0 : glassOpacity;
      // Light inside the lens follows the aperture: f/16 is nearly dark, f/1.4 floods it.
      const open = interior.iris.shape.open / 0.96;
      const light = smooth(GLASS.approach * 0.5, GLASS.pass, s) * (q > 0 ? 0.25 + 0.75 * open : 1);
      const lit = clamp((s - 0.41) / 0.2, 0, 2);
      interior.update(light, lit, t, renderer.getPixelRatio(), viewport.height);
      // Ch 03: the groups spread and close; each offer is in focus for its hold.
      const focus = offers.map((_, i) => lineState(o, OPTICS.holds[i]!, OPTICS.ramp).focus);
      interior.updateGroups(q > 0 ? 0 : explodeAt(o), focus, tints as Vector3[], light);
      for (const [i, offer] of offers.entries()) {
        const f = Number(focus[i]!.toFixed(3));
        if (f === offerFocus[i]) continue;
        offerFocus[i] = f;
        offer.style.setProperty('--focus', String(f));
        offer.toggleAttribute('data-held', f > 0.99);
      }
      // The blades stay near-black behind the words, and catch the light as the camera arrives.
      interior.iris.setLight((0.15 + 0.85 * smooth(0.88, 1, s)) * (0.3 + 0.7 * late));
      // Spatial typography: each line comes into focus for its hold and passes the viewer.
      for (const [i, line] of lines.entries()) {
        const hold = GLASS.holds[i];
        if (!hold) continue;
        const state = lineState(s, hold);
        const focus = Number(state.focus.toFixed(3));
        if (focus === lineFocus[i]) continue;
        lineFocus[i] = focus;
        line.style.setProperty('--focus', String(focus));
        line.style.setProperty('--depth', state.depth.toFixed(3));
      }
    } else {
      // Shots 2–3 without Ch 02: aim moves from the body to the front element, the camera
      // dollies to it and then through.
      model.nodes.front_element.getWorldPosition(lensPoint);
      const target = aim.clone().lerp(lensPoint, ease(smooth(0, 0.6, q)));
      const lensDistance =
        (RAIL.lensDiameter * viewport.height) /
        (RAIL.lensFill * stillSize * 2 * Math.tan(RAIL.lensFov / 2));
      const distance =
        q <= 0.8
          ? MathUtils.lerp(framedDistance, lensDistance, lens)
          : MathUtils.lerp(lensDistance, RAIL.throughDistance, smooth(0.8, 1, q));
      camera.fov = MathUtils.radToDeg(MathUtils.lerp(framedFov, RAIL.lensFov, lens));
      camera.near = 0.05;
      camera.position.set(target.x, target.y + 0.04 * (1 - lens), target.z + distance);
      camera.lookAt(target);
    }
    // Frame centre: the hero photo's box, then the viewport's as the hero leaves, then the
    // chapter photo's box.
    const leave = smooth(0.55, 1, progress);
    let cx = MathUtils.lerp(hostRect.left + hostRect.width / 2, viewport.width / 2, leave);
    let cy = MathUtils.lerp(hostRect.top + hostRect.height / 2, viewport.height / 2, leave);
    // Ch 03: during each hold the frame centres on that offer's photo (its group circles it).
    for (const [i, f] of offerFocus.entries()) {
      if (f <= 0) continue;
      const r = offerPhotos[i]!.getBoundingClientRect();
      cx = MathUtils.lerp(cx, r.left + r.width / 2, f);
      cy = MathUtils.lerp(cy, r.top + r.height / 2, f);
    }
    // Ch 04: the aperture ring scale marks the nearest stop.
    if (scaleTicks.length) {
      let nearest = 0;
      for (const [i, tick] of scaleTicks.entries())
        if (
          Math.abs(Math.log2(Number(tick.dataset.stop) / stop)) <
          Math.abs(Math.log2(Number(scaleTicks[nearest]!.dataset.stop) / stop))
        )
          nearest = i;
      if (nearest !== activeStop) {
        scaleTicks[activeStop]?.removeAttribute('data-active');
        scaleTicks[nearest]!.setAttribute('data-active', '');
        activeStop = nearest;
      }
    }
    if (stillRect) {
      const arrive = smooth(0, 0.35, q);
      cx = MathUtils.lerp(cx, stillRect.left + stillRect.width / 2, arrive);
      cy = MathUtils.lerp(cy, stillRect.top + stillRect.height / 2, arrive);
    }
    camera.setViewOffset(
      viewport.width,
      viewport.height,
      viewport.width / 2 - cx,
      viewport.height / 2 - cy,
      viewport.width,
      viewport.height,
    );
    camera.updateProjectionMatrix();
    const fade = smooth(0.82, 1, q);
    camera.updateMatrixWorld();
    if (fade < 1) {
      if (inside && interior) {
        renderer.setClearColor(backdrop, 1 - fade);
        renderer.clear();
        renderer.setClearColor(0x000000, 0);
      }
      renderer.render(scene, camera);
      if (fade > 0) {
        fadeMaterial.opacity = fade;
        renderer.render(fadeScene, fadeCamera);
      }
    }

    // Where the aperture is on screen: the photo behind it is masked to this opening, and in
    // shot 3 the opening grows past the frame (the camera "passes through" the iris).
    if (q > 0) {
      const active = interior?.iris ?? iris;
      const shape = active.shape;
      active.mesh.updateWorldMatrix(true, false);
      active.mesh.getWorldPosition(irisCentre);
      const worldScale = active.mesh.getWorldScale(new Vector3()).x;
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      irisEdge.copy(irisCentre).addScaledVector(right, active.radius * shape.open * worldScale);
      const toPx = (v: Vector3) => {
        v.project(camera);
        return [((v.x + 1) / 2) * viewport.width, ((1 - v.y) / 2) * viewport.height] as const;
      };
      const [cx, cy] = toPx(irisCentre);
      const [ex, ey] = toPx(irisEdge);
      const diagonal = Math.hypot(viewport.width, viewport.height);
      const through = smooth(0.8, 1, q);
      mask = {
        x: cx,
        y: cy,
        radius: MathUtils.lerp(Math.hypot(ex - cx, ey - cy), diagonal, through * through),
        turn: shape.turn,
        roundness: shape.roundness,
        q,
      };
    }
    // Motes and the beam drift while the corridor is on screen (high tier only).
    const drifting =
      animated && !!interior?.group.visible && ((s > 0 && s < 1) || (o > 0 && o < 1)) && q === 0;
    return prerolling || moving || drifting;
  }

  /**
   * Compiles every material the chapters will use (hidden parts too: three.js compiles the whole
   * scene) and allocates the rear screen's target, without drawing, so that no chapter's first
   * frame stalls on a shader or an allocation. Shaders link in the background where the GPU
   * allows it (KHR_parallel_shader_compile).
   */
  function warm() {
    if (rollTarget) renderer.initRenderTarget(rollTarget);
    const ready = [
      renderer.compileAsync(scene, camera),
      renderer.compileAsync(fadeScene, fadeCamera),
    ];
    // The rear screen's roll material is only on the display at the ending; compile it too
    // (compileAsync gathers the materials synchronously, so the swap is never drawn).
    if (display && rollScreen) {
      const shown = display.material;
      display.material = rollScreen;
      ready.push(renderer.compileAsync(scene, camera));
      display.material = shown;
    }
    return Promise.all(ready);
  }

  return {
    render,
    pointer,
    warm,
    source: model.source,
    get progress() {
      return progress;
    },
    /** Shots 2–3: chapter progress and the aperture on screen (null outside the chapter). */
    get through() {
      return { q: chapter, mask };
    },
    /** Ch 02: chapter progress, whether the camera is inside the lens, each line's focus. */
    get glass() {
      return interior
        ? {
            s: glassProgress,
            o: opticsProgress,
            offers: [...offerFocus],
            inside,
            focus: [...lineFocus],
            fov: Number(camera.fov.toFixed(2)),
            camera: camera.position.toArray().map((v) => Number(v.toFixed(4))),
          }
        : null;
    },
    /** Ch 04: dial chapter progress, the mark the dial is on and its angle (degrees). */
    get dials() {
      return dialState;
    },
    /** Ch 06 → 07: the rear screen's render target (drawn by the runtime) and the pose. */
    get ending() {
      return rollTarget ? { ...ending, target: rollTarget, aspect: lcdAspect } : null;
    },
    /** `step` reports GPU counts after each part, for the verification script. */
    dispose(step: (label: string) => void = () => {}) {
      disposed = true;
      // three.js keeps one shared BRDF lookup table for physical materials and never frees it;
      // release it here (it is uploaded again if the stage comes back).
      let lut: Texture | undefined;
      scene.traverse((object) => {
        const material = (object as Mesh).material as Material | undefined;
        const uniforms =
          material &&
          (renderer.properties.get(material) as { uniforms?: Record<string, { value: unknown }> })
            .uniforms;
        lut ??= uniforms?.dfgLUT?.value as Texture | undefined;
      });
      if (display && displayMaterial) display.material = displayMaterial;
      rollScreen?.dispose();
      rollTarget?.dispose();
      model.setScreen(null);
      screenTexture?.dispose();
      (screenTexture?.image as ImageBitmap | undefined)?.close?.();
      step('screen');
      model.dispose();
      iris.dispose();
      interior?.dispose();
      for (const mark of dialMarks) mark.removeAttribute('data-active');
      for (const line of [...lines, ...offers]) {
        line.style.removeProperty('--focus');
        line.style.removeProperty('--depth');
        line.removeAttribute('data-held');
      }
      scaleTicks[activeStop]?.removeAttribute('data-active');
      step('model+iris');
      environment.dispose();
      pmrem.dispose();
      step('environment');
      lut?.dispose();
      step('brdf table');
      fadeQuad.geometry.dispose();
      fadeMaterial.dispose();
      scene.clear();
    },
  };
}

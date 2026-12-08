# Anatomy of a Frame: from light to memory

The home page as one scroll-driven journey through Melody's camera. This plan extends
[IMMERSIVE-DIRECTION.md](IMMERSIVE-DIRECTION.md) ("Beyond the Viewfinder"). It does not replace
it: everything said there about colour fidelity, accessibility, budgets and fallbacks (§4, §7)
still holds. Status at the end of each chapter heading.

---

## 1. Audit (5 Dec 2026)

**Stack.** Astro SSR on Vercel, no React on the public site (React only in the portal/Studio
islands). Vanilla three.js 0.181, no GSAP, no R3F, no post-processing library. One fixed,
transparent, pointer-less canvas (`src/scripts/stage/runtime.ts`, z-index 30) loaded on idle,
only with `?stage=camera` until launch. On-demand rendering (a frame only when scroll, pointer or
an animation asks for one), a DPR quality ladder, context-loss fallback, full disposal on
`pagehide` (verified 0 geometries / 0 textures).

**What already exists and is kept.**

| Piece                                                     | File                                         | Role in the new journey           |
| --------------------------------------------------------- | -------------------------------------------- | --------------------------------- |
| Capability probe, tiers, fallbacks                        | `stage/index.ts`                             | unchanged                         |
| Renderer, photo planes mirroring DOM `<img>` (ΔE00 < 0.5) | `stage/runtime.ts`                           | every photograph in every chapter |
| Stand-in α7C II (brief node names)                        | `stage/camera-standin.ts`, `camera-model.ts` | Ch 01, Ch 07                      |
| 9-blade SDF iris                                          | `stage/iris.ts`                              | Ch 04 portal                      |
| Photo material: mip-bias focus, screen-space iris mask    | `stage/photo-material.ts`                    | Ch 04–06                          |
| Hero turn, pre-roll, pointer spring                       | `stage/hero.ts`                              | Ch 01                             |
| `#beyond` (iris reveal), `#roll` (featured projects)      | `sections/StageChapters.astro`               | Ch 04, Ch 06                      |

**Model.** The commissioned GLB has not arrived; the stand-in has an exterior shell, mount,
barrel, focus ring, one flat front element, a matte throat, `iris_anchor`, hinged rear screen.
No internal optics, sensor, shutter, dials as separate nodes. **Decision: internals are
procedural and live inside the model's own lens space** (§4); the GLB never needs to model them.

**Limitations found.**

- Scroll drives everything through per-chapter `getBoundingClientRect()` progress, written ad hoc
  inside `hero.ts`. No shared timeline, no camera rig: the hero and shot 2 each compute their own
  camera, so adding chapters there would multiply special cases. → master timeline + rig (§5).
- The home page has eleven blocks; only hero, `#beyond` and `#roll` take part. Pricing, rules,
  FAQ and contact are reference content people come back to, often from a direct link.
- No photographic metadata on CMS project photos (only size and dominant colour in
  `content.photoMeta`). EXIF exists on portal uploads (`melody_photos`), not on promotion photos.
- Real services are three shoot modes (Fes, Studio, Outdoor) plus retouching, not six genres.

## 2. Research: what to take (and what not to)

- **Apple / Sony product pages** (AirPods Pro, iPhone camera, α-series microsites): long sticky
  "pinned" scenes where scroll scrubs a pre-rendered or real-time sequence, then _lets go_ for
  reading. Take: pin → hold → release; one idea per pin. Leave: image-sequence scrubbing (heavy).
- **Codrops** (GPU slideshows, "infinite tubes", ShaderMaterial transitions): take cheap,
  shader-only transitions; leave full-screen distortions on the photos themselves.
- **Lusion, Active Theory, Igloo Inc, Bruno Simon**: continuous camera through one world; matched
  compositions where a literal path is impossible. Take: match cuts (circle → circle,
  rectangle → rectangle). Leave: loading screens and mandatory intros.
- **Photography portfolios on Awwwards** (e.g. spatial walls, film-strip navigation): the best
  ones keep the photograph flat, sharp and unlit; motion lives around it. That is our §4 rule.

## 3. Ideas challenged

| Brief idea                                              | Verdict              | Why / instead                                                                                                                                                                                                        |
| ------------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R3F + Drei + postprocessing                             | **No**               | No React on the public site; vanilla three already works and is 140 KB gz. A React runtime adds ~45 KB for nothing.                                                                                                  |
| GSAP ScrollTrigger                                      | **No (for now)**     | Native scroll + `position: sticky` + one rAF already gives exact, reversible scrubbing. Our timeline is a pure function of scroll; GSAP would add a second source of truth. Revisit only for Ch 07's dial animation. |
| Bloom, constant motion blur, heavy chromatic aberration | **No**               | A post pass costs a full-screen render per frame and touches the photos. Glow lives in the glass shader; dispersion only on rims.                                                                                    |
| Real refraction (transmission pass)                     | **Not in the slice** | One extra scene render per frame; the philosophy text must stay crisp DOM. Fresnel + thin-film + reflected photo carry the "glass" read.                                                                             |
| Six photography categories                              | **Adapted**          | Four optical groups = the real offers: Fes, Studio, Outdoor, Retouch (Ch 03).                                                                                                                                        |
| Decorative EXIF everywhere                              | **Changed**          | Real values only, from the photo itself. Instrument scales (aperture ring f/1.4–16, focus scale) are drawn as _scales_, never as claims about a photo. Needs EXIF in `photoMeta` (Phase C).                          |
| Sound                                                   | **Dropped**          | Low value for a portfolio, extra UI, mobile autoplay rules. Can return as an opt-in later.                                                                                                                           |
| Whole page as one 3D journey                            | **Changed**          | Chapters 01–06 + the Ch 07 close are cinematic; Pricing, Rules, FAQ and full Contact follow as "the manual": plain, fast, deep-linkable, canvas asleep. The Ch 07 CTA links into them.                               |
| Depth-map "living photographs"                          | **Later, opt-in**    | Distorts the owner's work; needs depth maps and written approval (decision 5 in IMMERSIVE-DIRECTION.md).                                                                                                             |

## 4. The journey (storyboard mapped onto the real page)

Scroll percentages of the brief become chapters, each a DOM section with a sticky frame.
Each has **arrival → hold → departure**; the camera barely moves during a hold.

| #   | Chapter                    | DOM                                                | Transition in                                                                                                                                 | Hold (readable)                                                                                                    | Out                                                                         |
| --- | -------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| 01  | The first encounter        | `#top` (hero)                                      | pre-roll: rim → key → fill                                                                                                                    | headline, both CTAs, camera rear ¾ with screen out                                                                 | camera turns to face you; dolly in                                          |
| 02  | Beyond the glass           | `#glass` (new)                                     | **dolly zoom** into the front element: element keeps its size while FOV widens 34° → 64° and the barrel stretches away; front glass dissolves | three lines of Melody's approach, each between two lens elements, in focus while held                              | follow the light beam to the iris                                           |
| 03  | The optical universe       | `#optics` (new, from Pricing's shoot modes)        | lens groups slide apart along the axis (exploded view), slow 20° orbit                                                                        | one group per offer: Fes / Studio / Outdoor / Retouch, each lit by its own photo's colour, with its starting price | groups reassemble; aim at the iris                                          |
| 04  | The art of light           | `#beyond` (exists)                                 | iris stops down to f/16, world darkens to one beam                                                                                            | real EXIF of the featured photo beside the aperture                                                                | iris opens to f/1.4: the photo is revealed through it (**exposure reveal**) |
| 05  | Where light becomes memory | `#sensor` (new)                                    | **photon → pixel**: light points on a Bayer mosaic resolve to the featured photo                                                              | the photograph, full fidelity (ΔE < 1)                                                                             | camera enters the photo; it expands past its frame                          |
| 06  | A thousand worlds          | `#roll` (exists, grows)                            | pull back from that photo: it is one frame of the exhibition                                                                                  | featured projects; hover/focus = AF brackets + focus rack; each project tints the light                            | the roll recedes                                                            |
| 07  | The last frame             | `#last` (new) wrapping Contact's CTA               | **recursive zoom-out**: the roll is on the rear LCD; body, dials, EVF come into view; camera settles in the hero's pose, mirrored             | "Your story. My lens. Our next frame." (Vietnamese copy from the owner) + book / message CTAs                      | — (loop to hero composition)                                                |
| —   | The manual                 | Work, Pricing, Process, About, Rules, FAQ, Contact | canvas sleeps (`render` returns early off-chapter)                                                                                            | normal page                                                                                                        | —                                                                           |

**Spatial rule.** One direction of travel: always down the optical axis toward the sensor
(Ch 01–05), then backwards out of the rear screen (Ch 06–07). The ending is the opening shot seen
from the other side: a deliberate loop.

**Why the internals are cheap.** Perspective is scale-free: the 24 mm between the front element
and the iris read as a corridor when the camera's near plane drops to 2 mm. So the tunnel, the
exploded groups and the sensor live in the model's real lens space (literal continuity, no
render-target cut) and survive the GLB swap untouched, because they hang off `front_element`,
`iris_anchor` and `mount`.

## 5. Architecture

```
index.ts (probe) ──► runtime.ts (renderer, photo planes, quality ladder, disposal)
                        │
                        └─ hero.ts  = the journey scene (grows per chapter)
                              ├─ timeline.ts   chapter progress from DOM, arrival/hold/departure, line focus (pure)
                              ├─ rig.ts        camera keys → centripetal Catmull–Rom for position and aim,
                              │                per-key stops, FOV, roll, near plane (pure)
                              ├─ lens-interior.ts  elements, light beam, motes (Ch 02); later groups (Ch 03)
                              ├─ iris.ts       (Ch 04)
                              └─ sensor.ts     (Ch 05, Phase C)
```

- **Timeline.** Each chapter's progress is `−top / (height − viewport)` of its section: native
  scroll is the clock, so reverse scrolling, jumps (`#roll` links, Back), resize and rapid
  flicks cannot desync: every frame is a pure function of where the page is.
- **Rig.** Keys `{t, position, target, fov, roll, near, stop}`. Positions and aim points follow
  centripetal Catmull–Rom splines (no overshoot); time is eased only around keys marked `stop`
  (camera comes to rest for a hold), with matched velocity elsewhere, so motion never runs at
  constant speed and never stops between holds. Orientation = look-at quaternion × roll
  quaternion. Keys anchored to the model are recomputed each frame from node world positions.
- **Typography in depth.** Text stays DOM (selectable, translated, read by screen readers). The
  stage writes `--focus` (0–1) and `--depth` (scale) on each line; CSS turns them into blur,
  opacity and scale, so a line approaches with the element it sits behind, is sharp for the
  hold, and passes the viewer. Without the stage the same lines are a static, one-viewport frame.
- **Scene groups.** Hidden (not rendered) outside their chapters; created once; disposed on
  `pagehide`. Ch 03–05 groups load with the chapter before them (chapter-aware preloading).

## 6. Choreography: Ch 01 → Ch 02 → Ch 04 (the vertical slice)

Units: body widths (1 = 124 mm), lens axis = +Z, `s` = progress of `#glass`, `q` of `#beyond`.

| s / q         | Camera                                                                   | Aim           | FOV            | Light / scene                       | DOM                      |
| ------------- | ------------------------------------------------------------------------ | ------------- | -------------- | ----------------------------------- | ------------------------ |
| s 0           | hero end: 2.4 in front, framed by the hero's own fit                     | body centre   | fit (≈ 22–28°) | key + rim on body                   | glass lines out of focus |
| s 0.22        | stop: front element fills ~90 % of the short side                        | front element | 34°            | body falls into shade               | —                        |
| s 0.22 → 0.30 | dolly zoom: distance shrinks so the element's size holds while FOV → 64° | front element | 34° → 64°      | front glass dissolves; beam appears | —                        |
| s 0.36–0.46   | hold 1, drift 0.8 mm, roll 0 → −1.5°                                     | element 1     | 64°            | element 1 rim lit                   | line 1 sharp             |
| s 0.56–0.66   | hold 2, small lateral offset (parallax on elements)                      | element 2     | 60°            | element 2 rim lit                   | line 2 sharp             |
| s 0.76–0.86   | hold 3, roll back to 0                                                   | element 3     | 56°            | element 3 rim lit                   | line 3 sharp             |
| s 1           | stop before the iris, framed on the next chapter's photo box             | iris          | 34°            | iris f/2.8                          | —                        |
| q 0–0.2       | hold; frame centre moves to the photo box                                | iris          | 34°            | —                                   | `#beyond` title          |
| q 0.2–0.8     | hold                                                                     | iris          | 34°            | f/2.8 → f/16 (dark) → f/1.4         | photo through the iris   |
| q 0.8–1       | through the iris                                                         | iris          | 34°            | 3D fades                            | photo plane = DOM photo  |

**Shaders (Ch 02).** Glass: additive, fresnel rim (channel exponents 3.2 / 3.0 / 2.8 for a
thin chromatic fringe), thin-film iridescence on the rim, a soft specular from the key, the
featured photo faintly reflected (≤ 12 %, rim only). Beam: additive cone, soft edges, slow
shimmer. Motes: ≤ 140 points (48 on low tier), drifting only while the chapter is on screen.

**Interaction states.** Pointer: ±0.5 mm parallax inside the lens (fine pointers only). Touch:
scroll only. Reduced motion / no WebGL2 / Save-Data: static chapter (all three lines visible in
one viewport), no canvas.

## 7. Assets

| Asset                                       | Source                                                        | Budget                   |
| ------------------------------------------- | ------------------------------------------------------------- | ------------------------ |
| Camera body                                 | commissioned GLB (CAMERA-MODEL-BRIEF.md), stand-in until then | ≤ 1.2 MB / 450 KB        |
| Lens elements, barrel interior, beam, motes | procedural (Lathe + shaders)                                  | 0 KB download            |
| Iris                                        | procedural SDF                                                | 0 KB                     |
| Sensor, Bayer mosaic, cover glass           | procedural shader on one plane                                | 0 KB                     |
| Rear LCD content                            | live render target of the roll (Phase D)                      | 1 render target, ≤ 1024² |
| Photos                                      | existing `?w=` variants via the DOM `<img>`                   | as today                 |

## 8. Roadmap

| Phase                                                                             | Scope                                                                                      | Acceptance criteria                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Transition engine + Ch 02** (built 5 Dec 2026, uncommitted, `?stage=camera`) | `timeline.ts`, `rig.ts`, `lens-interior.ts`, `#glass` section, hero → glass → iris handoff | continuous camera (no jump > 2 % of the frame between adjacent scroll steps); each line sharp (`--focus` = 1) for its hold and ≤ 0.05 outside; reverse scroll returns identical states; p90 ≤ 20 ms through the chapter on desktop and emulated phone; fallback fits one viewport at 1440×900, 1366×768, Pixel 7; axe 0 serious; `pagehide` → 0/0 |
| **B. Ch 03 optics + Ch 04 light**                                                 | exploded groups = offers, orbit, colour from each offer's photo, real EXIF on Ch 04        | each offer readable in its hold with price and link to `#fees`; EXIF shown only when present; same frame-time and fit criteria                                                                                                                                                                                                                    |
| **C. Ch 05 sensor** (built 5 Dec 2026, uncommitted)                               | photon → pixel shader, EXIF + photo id in `photoMeta`                                      | final state ΔE00 < 1 against the `<img>`; transition ≤ 1 viewport of scroll                                                                                                                                                                                                                                                                       |
| **D. Ch 06 → 07** (built 6 Dec 2026, uncommitted)                                 | roll as exhibition, render target on the LCD, recursive pull-back, closing CTA             | CTA usable without WebGL; ending pose matches hero pose mirrored (within 2°)                                                                                                                                                                                                                                                                      |
| **E. HUD + focus-ring navigation** (built 6 Dec 2026, uncommitted)                | chapter index as an accessible `<nav>` styled as a focus ring; AF brackets                 | every chapter reachable by link and keyboard; no HUD element over a photo at rest                                                                                                                                                                                                                                                                 |
| **F. Hardening** (built 6 Dec 2026, uncommitted; stale site-wide suites open)     | real phones, slow 3G, context loss mid-journey, GLB swap                                   | all `verify-*` green; DESIGN-NOTES.md updated                                                                                                                                                                                                                                                                                                     |

**Phase A status (5 Dec 2026, uncommitted, behind `?stage=camera`).**

- **Built:** `stage/timeline.ts`, `stage/rig.ts` (11 unit tests: keys hit exactly, no jumps,
  forward = backward, rest at stops, roll keeps the aim), `stage/lens-interior.ts` (three
  elements, barrel wall with baffles, end cap, light beam, motes, its own iris), `#glass` in
  `StageChapters.astro`, hero → glass → iris on one rig in `hero.ts`. The stand-in's barrel is
  now open at the front (the old closed cap hid the glass and iris in shot 2).
- **Measured** (`pnpm test:chapters`, real GPU via ANGLE): dolly zoom 34° → 48° (desktop) /
  35° → 46° (Pixel 7); camera inside from s 0.30; each line `--focus` 1 in its own hold and
  < 0.05 in the others; the camera never moves backwards; scrolling back gives the identical
  camera and focus; 118 frames through the chapter at p90 16.7 ms on desktop and emulated phone;
  fallback fits 1440×900, 1366×768 and Pixel 7, axe 0 serious; `pagehide` → 0 / 0. Unchanged:
  `test:camera`, `test:stage`, 176 unit tests, `astro check`.
- **Found on the way:** additive light on an empty part of the canvas turns black (alpha is
  written as 1), so the corridor is opaque with a cap behind the iris; the words sit above the
  canvas (z-index 31), the lens behind them; on tall phones the "front element fills the frame"
  distance was behind the hero pose, so there the camera stops closer and widens the lens.
- **Not yet:** a real phone; reflections of the actual featured photo (the rim reflection uses
  the hero photo); the beam is static on the low tier by design.

**Phase B status (5 Dec 2026, uncommitted, behind `?stage=camera`).**

- **Built:** `#optics` (Ch 03) with one lens group per real offer from `lib/optics.ts` (Fes,
  Studio, Outdoor from the pricing, plus Retouch when a retouch package exists). Each group's photo
  is a Drive sample of that mode, else a project whose category or mood names it, else none (glass
  only). Groups explode, the camera orbits each in turn (alternate sides), then they close up and
  Ch 04 goes on through the iris. Tint comes from the photo's dominant colour. Price and
  "Xem bảng giá ↗" link to `#fees`; keyboard focus on an offer jumps to its hold. Ch 04 shows
  the featured photo's real settings (`lib/exposure.ts`) under a separate, `aria-hidden` stop
  scale, which is marked decorative. EXIF comes from the camera file at upload (read before
  re-encoding) or from Drive's `imageMediaMetadata`, stored as `photoExposure` and pruned on save.
  Nothing is typed by hand, and nothing is shown when no setting is known.
- **Measured** (`test:chapters`): four holds, each with only its own offer at `--focus` 1 and
  `data-held`; the camera never moves backwards; reverse scroll is identical; 118 frames at p90
  16.7 ms on desktop and emulated Pixel 7. Static fallback (grid on desktop, snap row on phone)
  fits the viewport. Axe reports 0 serious issues; photos stay inside their frames; EXIF reads
  "ƒ/1.8 1/250 s ISO 200 85 mm" for the seeded photo. Unchanged: `test:camera`, `test:stage`,
  `astro check`; unit tests pass (182).
- **Found on the way:** once the barrel wall fades, additive glass needs an opaque backdrop, so
  inside the lens the canvas clears to the page colour. A percentage `max-height` on the offer
  photos needs definite grid tracks. The phone entry key is clamped so the camera never backs up
  into the first hold. Smooth CSS scrolling defeated the keyboard jump, so it uses
  `behavior: 'instant'`.
- **Not yet:** Drive-sourced offer photos and Drive EXIF are untested locally (Drive is not
  configured in dev); a real phone.

**Phase C status (5 Dec 2026, uncommitted, behind `?stage=camera`).**

- **Built:** `#sensor` (Ch 05) between `#beyond` and `#roll`: the featured photo, the eyebrow
  "05 · Nơi ánh sáng thành ký ức" and three steps (light reaches the sensor, each photosite keeps
  one colour, pieced together into a photograph). No new 3D: the photo plane's shared material
  (`photo-material.ts`) gained a sensor mode. Photons land first where the scene is brightest. Each
  photosite keeps its RGGB channel under a microlens, the sites shrink from 18 CSS px to one
  device pixel, and the mosaic is demosaiced into the photo. Everything is a pure function of
  scroll (`sensorAt` and `cellAt` in `timeline.ts`), so reverse scrolling is exact. Once resolved
  the mode switches off and the plane is the plain photo material again. Departure: the photo
  grows past its frame to cover the viewport, and the words fade. Static fallback: photo and
  steps in one frame. The EXIF half of this phase's scope was delivered in Phase B as
  `content.photoExposure`; `photoMeta` is unchanged.
- **Measured** (`test:chapters`): photon → photograph over 864 px of scroll at 1440×900 and
  768 px on Pixel 7 (≤ 1 viewport). Steps advance 1 → 2 → 3. Resolved plane against its `<img>`:
  ΔE00 mean 0.17 / p95 0.68 on desktop and 0.45 / 1.15 on phone (target < 1). Mid-mosaic it
  differs by ΔE00 ≈ 33, so the effect is drawn. Reverse scrolling is identical; frame time p90
  16.7 ms on both. The fallback fits 1440×900, 1366×768 and Pixel 7; axe reports 0 serious
  issues. `test:camera`, `test:stage`, 183 unit tests and `astro check` are unchanged.
- **Found on the way:** `track()` gave up on a plane for good when the first `img.decode()`
  rejected. That happens when a lazy or responsive image switches source as the chapters
  lengthen the page, and it left most roll frames as DOM photos. It now waits for the next load
  and retries. The ΔE helpers moved to `scripts/delta-e.mjs`, shared by `test:stage` and
  `test:chapters`.
- **Not yet:** Ch 04 already ends on the full photo, so Ch 05 shows it again, this time built up
  from light. Phase D's pull-back into the roll should make that reading deliberate (or Ch 04
  could end on light rather than the photo). Also untested on a real phone.

**Phase D status (6 Dec 2026, uncommitted, behind `?stage=camera`).**

- **Built:**
  - **Ch 06:** `#roll` is now a pinned chapter (`ROLL` and `rollAt` in `timeline.ts`). It arrives
    by pulling back from the featured photo, which first covers the frame (the photo the sensor
    chapter grew), then holds for browsing with the focus rack and AF brackets. Then its words
    fade.
  - **The handoff:** the camera's rear screen shows a render target. The runtime draws the
    roll's photo planes into it, over exactly the region (`screenRegion`) the screen covers at
    that moment. The screen material is unlit and not tone-mapped, so the photos keep their
    colours. The DOM roll steps aside but stays focusable: a roll link reached by keyboard brings
    the chapter back to its hold.
  - **The pull-back:** from square-on to its own screen, the camera dollies out geometrically,
    with the body, dials and EVF coming into view around the screen. It then turns from 180° to
    210°, the mirror of the hero's 150°.
  - **Ch 07:** it comes to rest in the empty half of the new `#last` chapter: "07 · Khung hình
    tiếp theo", the closing line, and the same two ways to book as the hero (request → `#contact`,
    Facebook). Until `#last` reaches the top, the camera waits there; then it scrolls away with
    the chapter.
  - **Without the stage:** `#last` is words and links in one frame.
- **Measured** (`test:chapters`):
  - Roll arrives covered (arrive 1 → 0).
  - At the handoff the screen's picture matches the region within 3 px. The frame just before
    and just after differ by ΔE00 0.27 (desktop) and 0.11 (Pixel 7).
  - Final yaw is 210.0°, within 2° of the hero's 150° mirrored. Reverse scrolling is identical.
  - The CTA is clickable above the canvas; keyboard focus returns to the hold.
  - 118 frames at p90 16.7 ms on both.
  - The fallback fits all three sizes with the closing CTA landing on `#contact`; axe reports 0
    serious issues.
  - `test:camera`, `test:stage`, 185 unit tests and `astro check` are unchanged.
- **Found on the way:**
  - A scaled sticky child widens the page, so phones zoom out the layout viewport. The scaled
    chapters now use `overflow: clip`, which keeps sticky working.
  - On phones `100svh` is shorter than the visible viewport, so the capture uses the viewport's
    size, not the stage box's.
  - The render target follows the region × pixel ratio (≤ 2048 px).
- **Not yet:**
  - The hero's screen is flipped out while the ending's is folded: the mirror is of the
    viewpoint, not of the screen.
  - A commissioned GLB's screen UVs are untested.
  - Untested on a real phone.

**Phase E status (6 Dec 2026, uncommitted, behind `?stage=camera`).**

- **Built:**
  - **The focus ring:** `nav.ex-ring` ("Các chương") lists the seven chapters (`#top` → `#last`)
    as real links, numbered 01–07 like the distance scale on a focus ring. `journey-ring.ts`
    turns the scale with scroll (`ringPosition`, unit-tested) so the current chapter sits at a
    fixed index mark, and marks it `aria-current="location"`. Names appear only on hover or
    keyboard focus. Desktop: a slim vertical scale on the right edge. Phones: a short horizontal
    bar at the bottom, numbers only.
  - **Understated by rule:** the ring is `away` outside the journey and `blocked` (faded out)
    whenever its box would touch a photograph on screen. Keyboard focus or hover always brings
    it back.
  - **AF brackets:** `.ex-af` corner brackets on the Ch 04 and Ch 05 photographs, shown only
    once the photo is sharp and at rest (through q ≥ 0.85; sensor resolved, not yet expanding).
  - Works the same with and without the stage; the reduced-motion fallback has no transitions.
- **Measured** (`test:chapters`):
  - Fallback (1440×900, 1366×768, Pixel 7) and stage (desktop, Pixel 7): 7 links in order; Tab
    walks them; Enter lands each chapter at its top below the sticky header (76–88 px) with
    `aria-current` set, the ring shown while focused; `away` past the journey.
  - At nine holds (opening, two glass lines, two offers, Ch 04 at rest, sensor resolved, roll
    hold, closing) the ring, wherever visible, touches no `<img>`: 9/9 shown in the fallback, 8/9
    with the stage.
  - AF brackets off at sensor p 0.3 and through q 0.5, on at p 0.7 and q 0.9.
  - axe includes the ring: 0 serious. All other chapter checks, `test:camera`, `test:stage`, 188
    unit tests, `astro check` and the token budget (634/634) are unchanged.
- **Not yet:**
  - In the admin preview the dev-only draft notice covers the phone bar; public pages have no
    notice.
  - Untested with a screen reader beyond axe, and on a real phone.

**Phase F status (6 Dec 2026, uncommitted, behind `?stage=camera`).**

- **Built:**
  - **Keeping the reader's place** (`stage/anchor.ts`, unit-tested): when the stage mounts late
    (slow network) the chapters grow to their stage length without moving the reader. When it is
    torn down mid-journey (GPU context lost) the reader lands at the top of the same chapter,
    below the sticky header.
  - **2G:** the probe turns the stage off (`slow-network`), like Save-Data; three.js is never
    requested.
  - **Focus ring without layout reads:** cached section offsets plus an IntersectionObserver
    clipped to the ring's own box. The per-frame reads had pushed the Ch 06 → 07 frames to p90
    33 ms; the observer also respects clipping inside the roll.
  - **DESIGN-NOTES.md** has an "Anatomy of a Frame" section, with the owner's checklist.
  - `CHAPTERS_ONLY=fallback,stage:desktop,hardening` runs part of `test:chapters`.
- **Measured** (`test:chapters`, all green):
  - Context lost in `#sensor` (desktop), `#roll` at the pull-back (Pixel 7) and `#glass`
    (1366×768): stage off with nothing left behind, still in the chapter (top 84–88 px), every
    photo back, no overflow, no errors.
  - Runtime held until the reader reached `#optics`: the page was complete and usable before
    it, and `#optics` stayed at 88 → 88 px when the chapters grew.
  - 2G: no stage, no three.js request, no canvas.
  - **GLB journey:** the stand-in exported as a GLB with the brief's node names runs every
    chapter. The rear screen's picture matches the roll region within 3 px (the screen UVs),
    the yaw ends at 210°, and pagehide leaves 0 / 0.
  - `test:camera`, `test:stage`, 190 unit tests, `astro check` and the token budget pass.
- **Not met: "all `verify-*` green".** The other site-wide suites (portal, studio, promotion
  and so on) test pages that render none of the journey without `?stage=camera`. Run back to
  back:
  - **Pass:** experience, journey, client-upgrade, portal, workspace, operations, motion,
    gallery, photo-delivery.
  - **Stale after the earlier uncommitted redesigns:** visual, guide, upgrade and promotion.
  - **Blocked by local state:** studio and portal-ui (login rate limit), and public-refresh
    (a campaign published by `verify-operations`).
  - Nine untranslated hero and `/sample/` strings that public-refresh found are now in
    `english.json`.
  - Production and accessibility need a production preview; not run.
- **Frame time:** p90 sits at 16.7 ms against a 20 ms budget. Back-to-back full runs on a warm
  laptop GPU can miss; isolated reruns hold 16.7 ms.
- **Owner-only:** real phones (mid-range Android, iPhone), a screen-reader pass, the delivered
  GLB, decisions 1 and 3 below.

## 9. Owner decisions (new)

1. Copy for Ch 02: the slice uses Melody's existing words (the About headline, the introduction,
   the three approach steps). Keep them there, or write dedicated lines?
2. ~~Ch 07 closing line in Vietnamese~~ **Decided (6 Dec 2026):** keep "Câu chuyện của bạn.
   Ống kính của mình. Khung hình tiếp theo của chúng ta."
3. Moving Pricing / Rules / FAQ after the journey ("the manual"): agree?

# Beyond the Viewfinder: immersive direction for the Exhibition

Status: **proposal only, nothing implemented** (4 Dec 2026). **Owner chose concept A, the full camera body** (4 Dec 2026); sections 5–10 are written for A. It builds on `PHOTOGRAPHY-REDESIGN.md` (neutral canvas, Exhibition / Darkroom / Client Space, steps 1–6) and does not touch the client portal, Studio Desk, booking or the APIs.

---

## 1. Audit: where the public site stands today

### Architecture

| Layer          | Today                                                                                                                                                                                                       | Consequence for 3D                                                                                                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rendering      | Astro 7 SSR on Vercel, multi-page (no `ClientRouter`), React 19 only for islands                                                                                                                            | A canvas cannot persist across pages without adopting Astro's client router. Cross-document View Transitions can still make navigation look continuous.                              |
| Public scripts | 14 vanilla modules imported once in `BaseLayout.astro` (`motion.ts`, `gallery-lightbox.ts`, `header.ts`, …), written for full page loads                                                                    | Switching to a client router would mean re-initialising all 14 on every navigation; this is the main cost of a truly persistent scene.                                               |
| Home           | `index.astro`: Hero → Work → Retouch → Pricing → Process → About → Rules → FAQ → Contact, one long page                                                                                                     | The 3D sequence only needs the first two chapters; everything from Retouch down stays DOM.                                                                                           |
| Photos         | CMS projects (`PortfolioProject`: `cover`, `focal`, `photos[{url, alt}]`) and Drive files, served same-origin by `/api/public/media` and `/api/public/drive/media`. `src/assets/photos/*` is empty locally. | Same-origin means WebGL textures load without CORS work. But the endpoint does not resize, and CMS photos carry no width, height or dominant colour (portal photos do since step 1). |
| WebGL          | GhostFibers (OGL) was **removed** in step 2 because it tinted every photo above it; verify scripts now assert there is no `<canvas>`.                                                                       | Any new canvas must be justified against that decision and must never sit behind a photo as decoration.                                                                              |
| Motion         | `motion.ts`: scroll progress bar, chapter tracking, reveal animations; hero parallax already removed                                                                                                        | Chapter tracking (`melody:section-change`) is a ready hook for driving the scene.                                                                                                    |

### Visual identity after steps 1–6

The neutral grey canvas, serif editorial type and true-ratio photos already fixed the worst SaaS signals (tinted panels, glass, KPI tiles, cropped grids). What still reads as "a website":

1. **The home is a stack of sections, not a sequence.** Every chapter enters the same way (scroll in, reveal), so nothing feels authored. There is no beginning, middle and end.
2. **No signature moment.** Nothing on the page could only belong to a photographer. Remove the photos and the structure is any service business: hero, work, pricing, process, about, FAQ, contact.
3. **Navigation between photos is generic.** Filmstrip and archive rows are good, but moving from the home to a story is a plain page load: the photo you chose disappears and reappears.
4. **Light is absent.** The neutral canvas is correct for colour, but nothing on the site behaves like light, focus or exposure, the three things a photographer controls.

The fix is not more effects. It is **one authored opening sequence** that hands off to the photographs, plus **one transition grammar** (the iris) reused everywhere.

---

## 2. Research: references and what to take from them

| Reference                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Take                                                                                                      | Avoid                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Lusion, Active Theory (studio sites)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | One persistent scene; DOM content laid over it; scroll as a camera rail                                   | Long loaders, scenes that are the content                         |
| Igloo Inc (Awwwards SOTY 2024)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Continuous camera path through distinct "rooms"; sound-free cinematic pacing                              | Mandatory scroll length before reaching anything useful           |
| Codrops: [infinite auto-scrolling gallery](https://tympanus.net/codrops/2021/01/05/creating-an-infinite-auto-scrolling-gallery-using-webgl-with-ogl-and-glsl-shaders/), [circular gallery](https://tympanus.net/codrops/2021/02/23/creating-an-infinite-circular-gallery-using-webgl-with-ogl-and-glsl-shaders/), [rotating gallery](https://tympanus.net/codrops/2024/12/03/how-to-create-a-webgl-rotating-image-gallery-using-ogl-and-glsl-shaders/), [DOM → WebGL parallax gallery (2026)](https://tympanus.net/codrops/2026/02/19/creating-a-smooth-horizontal-parallax-gallery-from-dom-to-webgl/) | DOM-synced image planes: layout stays in HTML, WebGL mirrors it. This is how links, SEO and a11y survive. | Bending or warping photographs as a hover gimmick                 |
| Recent photographer honourable mentions on Awwwards (e.g. Félix Péault, Jan 2026; Tatiana Braoun, Mar 2026)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Restraint: the photograph is the hero, the interface steps back                                           | (tech stack not verified; used for tone only)                     |
| [three.js WebGPURenderer manual](https://threejs.org/manual/en/webgpurenderer.html)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | WebGPU renderer falls back to WebGL2, TSL compiles to both                                                | Relying on it yet: maturity is disputed; start on `WebGLRenderer` |

I did not open these sites live for this proposal; the takeaways are about structure, not copied visuals.

---

## 3. Three-plus concepts

### A. Beyond the Viewfinder (as briefed)

A photoreal mirrorless camera emerges from darkness, turns to the visitor, the aperture opens, the viewpoint travels through the lens into a spatial gallery.

### B. The Darkroom

The site is a darkroom under safelight. Prints develop in a tray (exposure reveal), hang on a line to dry, and the contact sheet is the navigation. Ties to the "Darkroom" name already used in Studio.

### C. The Exhibition Hall

A walkable white-cube gallery: photographs hung on walls, spotlights, the visitor glides between rooms (one room per project).

### D. The Iris (recommended): Beyond the Viewfinder, re-cut around the lens

Keep the brief's journey but make the **lens and its iris** the protagonist instead of a full camera body: an optical lens, built procedurally in code, that the visitor looks _into_ and then _through_. Inside it, the photographs exist in a shallow, composed depth field. The **iris** becomes the site's single transition grammar (home → story, story → story, open loupe), and B's **exposure reveal** is how every photograph arrives.

### Comparison

| Criterion                          | A. Camera body                                          | B. Darkroom                                                | C. Hall                                   | **D. Iris**                                                           |
| ---------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------- |
| Artistic value                     | High, but "product render" risk: reads as a camera shop | High, warm, analogue; red safelight fights colour accuracy | Low: virtual museum is a cliché           | **High**: optical, abstract, belongs to photography not to a brand    |
| Photographer identity              | Medium (any photographer, any gear brand)               | High                                                       | Low                                       | **High**, and the lens can carry Melody's real focal length from Gear |
| Technical complexity               | High: GLB modelling, PBR, trademark cleanup             | Medium: mostly 2D shaders on planes                        | High: environment, navigation, collisions | **Medium–high**: procedural geometry + 4 shaders                      |
| Asset risk                         | High (model cost, licence, branding)                    | Low                                                        | Medium                                    | **Low**: no model to buy; one CC0 HDRI                                |
| Payload                            | 1–4 MB model + textures                                 | < 300 KB                                                   | 2–6 MB                                    | **≈ 150–200 KB gz JS + 1 small HDRI**                                 |
| Mobile performance                 | Weak (transmission + PBR body)                          | Strong                                                     | Weak                                      | **Good**: lens degrades cleanly to an unlit version                   |
| Usability / time to content        | Poor if sequence is mandatory                           | Good                                                       | Poor (navigation burden)                  | **Good**: photos are one chapter away, links are real `<a>`           |
| Fits `AGENTS.md` one-viewport rule | Hard (long pinned scroll)                               | Yes                                                        | No                                        | **Yes**: each shot is one viewport, native scroll                     |

**Original recommendation: D**, because it drops the riskiest asset.

**Decision (4 Dec 2026): A, the full camera body.** The plan keeps D's strongest parts inside A, so it gets A's presence without D's limits:

- The camera is **Melody's own camera, a Sony α7C II** (owner's choice, 4 Dec 2026), with the lens Melody shoots portraits on, modelled faithfully and delivered as one optimised GLB. Sony markings sit on a separate `brand_marks` node so they can be shown or hidden at runtime without a new model (§10).
- The **iris inside the lens stays procedural** (instanced blades plus an SDF mask), because a modelled iris cannot open smoothly or be reused as the page transition.
- The **iris transition, the exposure reveal and the DOM-first gallery** from D carry over unchanged.
- A's risks get their own controls:
  - The model has a commissioning brief with hard budgets (§8).
  - Mobile gets a lighter level of detail and no glass refraction.
  - "Product render" look: lit like a portrait sitter, not a shop packshot (§5). The camera is only in shots 0–2 and never shares the frame with the photographs.

---

## 4. Non-negotiables (carried into every phase)

1. **Colour fidelity.** Photo planes are unlit, `colorSpace = SRGBColorSpace`, `toneMapped = false`, no post-processing over them. **At rest, a photo shown in WebGL must match the DOM `<img>`** (ΔE2000 < 1 on a screenshot diff). Simplest guarantee: at rest the DOM image is on top; WebGL only owns the frames _in motion_.
2. **Content first.** The hero's DOM headline, both booking actions and the LCP image render before any 3D code loads. 3D code is a dynamic import after `load` and only if the stage is on screen.
3. **No scroll-jacking.** Native scroll drives the timeline; every chapter is ≤ `100svh` (per `AGENTS.md`); header, "Gửi yêu cầu đặt chụp" and a "Bỏ qua đến bộ ảnh" link are always reachable.
4. **The DOM is the truth.** Every photograph in the 3D gallery is a real `<a>` with `alt` text positioned over its plane; WebGL mirrors DOM layout, never the reverse. No-JS and crawlers get the same links.
5. **One canvas.** A single renderer per document, mounted only on `/` and `/work/[slug]/`; it sleeps (no RAF) when off-screen or the tab is hidden and disposes everything on `pagehide`.

These replace the step 2 rule "no `<canvas>` anywhere" with "no canvas behind photographs as decoration"; the verify scripts change accordingly (Phase 1).

---

## 5. Storyboard (home)

Each shot is one viewport. Progress `p` is that chapter's scroll progress (0 = chapter top at viewport top, 1 = chapter bottom at viewport top), smoothed with a critically damped spring (no Lenis, no hijack).

| #   | Shot                                                  | What the visitor sees                                                                                                                                                                                                                                                                                                                                                                                  | DOM layer                                                                                            | Exit                                                                             |
| --- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 0   | **Pre-roll** (0–1.6 s, not blocking)                  | Black. A thin rim light traces the camera's top plate and lens barrel from behind, upper left; the key (large soft box, camera right) rises over 1.2 s, then a low fill. Materials appear in that order: anodised metal edges, textured grip leather, lens glass. Until WebGL is ready, a pre-rendered poster (AVIF, ≈ 50 KB) of the same frame is shown, so the frame is never empty.                 | Title, lead, both CTAs, starting prices: visible from first paint.                                   | Automatic.                                                                       |
| 1   | **The camera** (hero)                                 | The body in a three-quarter rear view, lens pointing away to frame right, as if Melody is about to shoot. Lit like a portrait sitter (soft key, deep shadow side), not a white-background packshot. Pointer: ±5° orbit, highlight follows. Touch: static. The α7C II's articulating screen is flipped out to the side and shows the current featured photo, dimmed; it folds shut as the camera turns. | Same as 0.                                                                                           | `p` 0 → 1: the camera turns ≈ 150° toward the visitor, ending lens-on; dolly in. |
| 2   | **Aperture**                                          | The lens fills a third of the frame, engraved with Melody's real focal length (from Gear). The iris stops down f/1.4 → f/16 (9 rounded blades), then opens; through the glass, the first featured photo appears, refracted, as if on the sensor. The body falls out of frame and into shadow.                                                                                                          | One line: "Phía sau ống kính" / "Beyond the viewfinder", plus the "Bỏ qua" link.                     | Iris fully open at `p` = 0.8.                                                    |
| 3   | **Through**                                           | The camera passes the iris plane; the open iris is the frame edge; the refraction relaxes to nothing, and the photo is now flat, unlit, sharp: the handoff.                                                                                                                                                                                                                                            | Nothing new.                                                                                         | At `p` = 1 the gallery is in place.                                              |
| 4   | **Exhibition roll**                                   | Featured projects as photographs at their own ratios on a shallow arc, 3 depth layers. The centred frame is in focus, others racked soft. Scroll moves the roll; hovering or Tab-focusing a frame draws AF brackets and pulls focus to it.                                                                                                                                                             | Real `<a>` per project (title, mood, photo count) aligned to each plane; "Xem toàn bộ ảnh mẫu" link. | Select → iris transition into `/work/[slug]/` (§6).                              |
| 5+  | Retouch, Pricing, Process, About, Rules, FAQ, Contact | The canvas fades to the canvas grey and stops rendering.                                                                                                                                                                                                                                                                                                                                               | Unchanged DOM chapters.                                                                              | —                                                                                |

**Story page (`/work/[slug]/`)**: the cover arrives through the iris (shared element), then each spread develops by exposure reveal as it enters (once per photo, 600 ms, skipped when reduced motion). The dominant colour of the cover tints only the page's accent and the stage's shadow fill, never the photo.

---

## 6. Choreography, shaders and states

### Camera rail (home, normalised units: camera body width = 1, origin at the lens mount)

| Key | Shot | Camera position    | Look-at        | FOV | Body rotation Y | Iris f-stop  | Notes                                                                           |
| --- | ---- | ------------------ | -------------- | --- | --------------- | ------------ | ------------------------------------------------------------------------------- |
| K0  | 1    | (−1.1, 0.35, −2.6) | body centre    | 26° | 0° (lens away)  | f/2.8        | Rear three-quarter; tele FOV, low distortion                                    |
| K0b | 1    | (0.6, 0.2, 2.8)    | body centre    | 28° | 150°            | f/2.8        | Mid-turn, `p` = 0.6; the key light stays fixed so the turn reveals new surfaces |
| K1  | 1→2  | (0.15, 0.05, 1.9)  | front element  | 30° | 180° (lens-on)  | f/2.8        | `easeInOutCubic`                                                                |
| K2  | 2    | (0, 0, 1.1)        | front element  | 34° | 0°              | f/16 → f/1.4 | stop-down at `p` 0.2–0.45, open 0.45–0.8                                        |
| K3  | 3    | (0, 0, −0.2)       | gallery centre | 40° | 0°              | f/1.4        | Near plane crosses iris plane                                                   |
| K4  | 4    | rail along arc     | active frame   | 35° | —               | —            | Arc radius 6, frame spacing by ratio                                            |

Rotating the model (not orbiting the camera) through K0 → K1 keeps the studio lights fixed, so the turn reads as a sitter turning to face the photographer. The path is a Catmull-Rom spline through K0–K3; per-key easing; total home scroll for shots 1–3 = 3 viewports. Reduced motion collapses shots 1–3 into one static frame (K1, iris open) with 150 ms cross-fades.

### Shaders (four, each with a written "at rest = identity" rule)

| Shader       | Purpose                                                                                                                                             | At rest                     | Cost                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------ |
| `iris`       | SDF of N rotated, rounded blades from one `uStop` uniform; used as a WebGL mask and exported as an SVG path for CSS `clip-path` in View Transitions | Fully open = no mask        | 1 full-screen pass during transitions only |
| `exposure`   | Develop-in: `rgb * exp2(ev)` with `ev` −6 → 0, highlights lead via a luminance-weighted curve                                                       | `ev = 0` exactly → identity | Per-plane, trivial                         |
| `focus`      | Rack focus by sampling a pre-blurred mip (`textureLod` bias), not a post DoF pass; ≤ 1 px chromatic fringe only while moving                        | Bias 0, fringe 0            | Per-plane, trivial                         |
| `lens-glass` | Fake refraction: offset lookup of the photo render target by the element's normal + Fresnel rim; replaces `MeshPhysicalMaterial.transmission`       | n/a (lens only)             | One 512² render target                     |

No bloom, grain, vignette or halation over photographs. Optional grain only on the black stage in shots 0–2.

### Interaction states

| State            | Trigger                                                          | Behaviour                                                                                                                                                                                |
| ---------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Idle             | No input 4 s                                                     | Lens breathes ±0.5° on Y; gallery still. Nothing loops in the gallery.                                                                                                                   |
| Pointer          | Mouse move (fine pointer only)                                   | Orbit ±6°, highlight follows; damped (spring k=120, d=20).                                                                                                                               |
| Scrub            | Scroll                                                           | Timeline follows smoothed progress; reversible at any point.                                                                                                                             |
| Focus            | Hover / keyboard focus on a frame link                           | AF brackets (DOM, so they show at high zoom), focus pull 250 ms, title shown.                                                                                                            |
| Select           | Click / Enter                                                    | Shutter: iris closes to the frame (200 ms), navigate, iris opens on the cover (350 ms).                                                                                                  |
| Reduced motion   | `prefers-reduced-motion` or site toggle (`motion-preference.ts`) | Static K1 frame, no scrub, cross-fades ≤ 150 ms, no iris on navigation.                                                                                                                  |
| Low tier         | Frame-time probe, `saveData`, or coarse pointer + small screen   | Mobile LOD of the body (≤ 15k tris, 1k textures), DPR 1, no lens-glass, no focus blur, 1024 px photo textures. On `saveData` the model is not downloaded at all: poster + DOM filmstrip. |
| No WebGL / no JS | Context failure, old browser                                     | Poster image + the DOM filmstrip already built in step 6. Same links, same order.                                                                                                        |

---

## 7. Technical architecture

**Stack:** `three` (WebGLRenderer, tree-shaken imports), `gsap` + `ScrollTrigger` (timeline only), custom GLSL. **Not R3F**: the public site is vanilla Astro scripts; R3F would add a React reconciler to public pages for one scene and make the DOM-first link layer harder. WebGPU is a later swap if the renderer matures.

```
src/scripts/stage/
  index.ts          // capability probe, tier, lazy import of runtime
  runtime.ts        // single renderer, RAF owner, visibility/pagehide, dispose
  camera.ts         // GLTFLoader + meshopt + KTX2 (Basis) loaders; desktop/mobile LOD; material tweaks
  iris.ts           // procedural instanced 9-blade iris fitted inside the GLB's lens mount node
  lighting.ts       // HDRI (PMREM) + rim/key/fill rig fixed in world space
  gallery.ts        // planes mirrored from DOM rects ([data-stage-photo])
  rail.ts           // spline + key table above, ScrollTrigger binding
  shaders/{iris,exposure,focus,lensGlass}.glsl
  textures.ts       // ImageBitmap decode off main thread, LRU of GPU textures
src/components/stage/Stage.astro   // <canvas aria-hidden>, poster, DOM link layer
```

- **Model loading:** the GLB is fetched only after the runtime starts, with `fetchpriority="low"`, from `/stage/camera-desktop.glb` or `/stage/camera-mobile.glb` (immutable cache). The meshopt and Basis decoders are self-hosted under `public/stage/decoders/`, not loaded from a CDN. Shot 1 shows the poster until the model and its textures are decoded, then cross-fades (300 ms).
- **Mount:** `Stage.astro` in `HeroSection` and the story page only. `index.ts` runs after `load`, checks WebGL2, `prefers-reduced-motion`, `saveData`, and intersection, then `import('./runtime')`.
- **DOM sync:** gallery planes read `getBoundingClientRect()` of `[data-stage-photo]` links (batched per frame); resizing re-lays out from the DOM.
- **Navigation:** cross-document View Transitions (`@view-transition { navigation: auto; }`) with `view-transition-name` on the selected frame and the story cover, and the iris SVG path as `clip-path` keyframes. Browsers without it navigate instantly. Adopting `ClientRouter` for a truly persistent canvas is evaluated in Phase 5, because all 14 public scripts would need re-init hooks.
- **Images:** extend `src/lib/server/media.ts` with `?w=640|1280|2048` variants (sharp is already a dependency), AVIF/WebP, `Cache-Control: immutable`. Textures load the 1280 (desktop) / 640 (mobile) variant; story pages keep `<img srcset>`.
- **Memory:** textures in an LRU capped at 12 (desktop) / 6 (mobile); `dispose()` geometry, materials, textures and render targets on `pagehide`; check `renderer.info.memory` returns to zero in a verify script.
- **Quality ladder:** DPR `min(devicePixelRatio, 2)` desktop / `1.5` mobile; a 60-frame probe after mount steps down one tier if p90 frame time > 20 ms, and again if > 28 ms.

---

## 8. Assets

| Asset                          | Source                                                                                                                                               | Budget                            |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| **Camera body + lens (GLB)**   | See the commissioning brief below                                                                                                                    | Desktop ≤ 1.2 MB, mobile ≤ 450 KB |
| Iris                           | Procedural: 9 instanced blade meshes driven by one uniform, placed at the GLB's `iris_anchor` node; same SDF exported as an SVG path for CSS         | —                                 |
| Engraving                      | Canvas-generated texture: distance scale + focal length read from the owner's Gear entry (`GearItem`, category `lens`)                               | 512×64                            |
| Lighting                       | One CC0 studio HDRI (Poly Haven) at 1k, prefiltered to PMREM once                                                                                    | ≈ 250 KB                          |
| Poster frames                  | Rendered once from the scene (desktop + mobile) and committed                                                                                        | ≈ 40 KB each (AVIF)               |
| Depth maps (optional, Phase 5) | Generated in Studio per photo, **owner opt-in**, stored next to the photo; displacement capped at 1.5 %                                              | 1 grey PNG per opted-in photo     |
| Photographs (the owner's)      | The owner's real featured projects. **None exist locally** (`src/assets/photos/*` empty); never fabricate placeholders that look like portfolio work | —                                 |

### Camera model: acquisition options

| Route                                                     | Pros                                                     | Cons                                                                                                                                | Use when                                                       |
| --------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **1. Commission (chosen 4 Dec 2026)**                     | Exact silhouette, budgets and node names; full ownership | Cost and 2–4 weeks lead time                                                                                                        | Default                                                        |
| 2. Licensed stock model (CC0 / CC-BY / paid royalty-free) | Fast, cheap                                              | Stock α7C II models are often "editorial use only", which excludes a commercial site; often too heavy and without the nodes we need | Placeholder for Phases 1–2 while the commission is in progress |
| 3. Model in-house (Blender)                               | Free, full control                                       | Hard-surface modelling + PBR texturing is specialist work; quality risk on the hero piece                                           | Only if someone on the team is a hard-surface modeller         |

**Commissioning brief (route 1, chosen).** The artist-facing version, ready to send, is `CAMERA-MODEL-BRIEF.md`. In short:

- **Subject:** a faithful **Sony α7C II** (124.0 × 71.1 × 63.4 mm, rangefinder-style body with the EVF at the top-left corner and a fully articulating rear screen) with Melody's portrait lens (to confirm, §10). Showing the camera Melody really uses is the point: it is their tool, not a stock prop.
- **Brand marks** (Sony wordmark, α logo, model and lens markings) are **shown** on the site (owner, 4 Dec 2026). They still sit on a separate `brand_marks` node and texture, so they can be hidden later without a new model. Shot 1 carries a small caption in the technical register: "Máy của Melody · Sony α7C II · _[lens]_" ("Melody's camera"), so the branding reads as the photographer's own gear, not as an advertisement or sponsorship.
- **Extra nodes for A7C II:** `screen_hinge` (side hinge) and `screen_swivel` (long-axis swivel) so the rear screen can flip out in shot 1. Shot 1 opens with hinge −165° and swivel 180°, so the screen faces the visitor from the side of the body; during the turn the swivel closes first (scroll 0–25%), then the hinge (20–50%).
- **Budgets, nodes, formats, deliverables and licence** as in `CAMERA-MODEL-BRIEF.md` (≤ 40k / 15k tris, KTX2, meshopt, ≤ 1.2 MB / 450 KB).

**Acceptance check on delivery:** `node scripts/check-camera-model.mjs <desktop.glb> <mobile.glb>` passes (it checks what `gltf-transform inspect` would show, plus dimensions, axes and the screen material) and the budgets and node names match the budgets and node names; it renders in the stage with no missing textures; with `brand_marks` hidden, no Sony marking remains anywhere (including normal maps); dimensions within 1 % of 124.0 × 71.1 × 63.4 mm; Phase 2 frame-rate targets hold.

---

## 9. Roadmap with acceptance criteria

| Phase                                                                                    | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Acceptance criteria                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0. Photo delivery** (done 4 Dec 2026, uncommitted)                                     | `?w=640/1280/2048` (+ `fm=avif`) on `/api/public/media` and `/api/public/drive/media` (`src/lib/server/photo-variants.ts`); `content.photoMeta` (size + dominant colour per public photo URL) filled on `content_save`; hero, spotlight, project cards, portfolio and story pages use true sizes and `srcset` (`src/lib/photo-size.ts`); the lightbox still opens the full-size file.                                                                                                                                               | Met: variants verified (640×427, 1280×854, AVIF; immutable cache); `photoMeta` stored on save; every public photo rendered with stored size and srcset at 1440, 1366×768 and 390 (`pnpm test:photo-delivery`); unit tests and `astro check` pass. Not met: home CLS is 0.0044 / 0.0008 / 0.0238 on the production build, caused by the header, not photos. Photos already in the draft are measured on its next save.                                                                                                                                                                                            |
| **1. Stage runtime** (done 4 Dec 2026, uncommitted; dormant)                             | `src/scripts/stage/index.ts` (capability probe: reduced motion, Save-Data, WebGL2, tier) loaded on every public page; `runtime.ts` (three.js, one fixed canvas, on-demand rendering, photo planes mirrored from `img[data-stage-photo]` with object-fit/position, ImageBitmap upload, context-loss fallback, full disposal on `pagehide`) loaded only on request. Nothing requests it yet except `?stage=debug`; the hero, spotlight, story cover and spreads carry `data-stage-photo`. The existing "no canvas" checks stay valid. | Met (`pnpm test:stage`): plane vs `<img>` ΔE00 mean 0.26 / 0.33 / 0.45, p95 0.74 / 0.81 / 1.10 at 1440, 1366×768, 390 (max at hard edges from resampling); `pagehide` releases textures and geometry to 0 and removes the canvas; reduced motion and no-WebGL give no canvas with the photo shown; three.js never requested unless asked; runtime chunk 125 KB gz, page script without three. Fixed on the way: Phase 0 variants limited the longest edge, so `srcset` widths were wrong for portraits; they now limit width. Not yet measured: LCP against the current site (no change expected while dormant). |
| **1b. Model commission** (runs in parallel with 0–1)                                     | Brief out, turntable sign-off, delivery check; licensed stock model as a stand-in meanwhile                                                                                                                                                                                                                                                                                                                                                                                                                                         | Delivery passes the acceptance check in §8; colour sign-off by the owner on the turntable.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **2. Signature camera** (stand-in built 4 Dec 2026, uncommitted; behind `?stage=camera`) | GLB loading with LODs, lighting rig, procedural iris at `iris_anchor`, pointer response, shots 0–1 turn, rear-screen photo, posters                                                                                                                                                                                                                                                                                                                                                                                                 | 60 fps p90 at DPR 2 on an M1/M2 or mid RTX laptop; ≥ 45 fps on a mid Android (Pixel 6a class) with the mobile LOD; 3D JS ≤ 200 KB gz plus model within §8 budgets; model never requested on `saveData`; headline and both CTAs usable before anything 3D loads; passes at 1440, 1366×768 and 390 widths with no page-level overflow per chapter.                                                                                                                                                                                                                                                                 |
| **3. Through the lens** (built 4 Dec 2026, uncommitted; behind `?stage=camera`)          | Shots 2–4, rail, focus pull, AF brackets, DOM link layer                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Every project reachable by Tab in visual order with visible focus; screen reader announces each as a link with title; axe: 0 serious/critical; scrolling backwards reverses cleanly; "Bỏ qua" link jumps to shot 4.                                                                                                                                                                                                                                                                                                                                                                                              |
| **4. Iris transitions & story reveals**                                                  | View Transitions home → story, exposure reveal, accent from dominant colour                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Transition ≤ 700 ms and interruptible; Back restores scroll and state; instant navigation where unsupported; reduced motion has no iris; no photo is ever displayed with a tint or filter at rest.                                                                                                                                                                                                                                                                                                                                                                                                               |
| **5. Optional depth**                                                                    | Depth parallax (opt-in), film-roll archive mode, `ClientRouter` evaluation                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Each item ships only if it keeps Phase 2 budgets; written owner approval for depth effects on their photos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **6. Hardening**                                                                         | Device matrix, `scripts/verify-stage.mjs` (fps probe, memory, ΔE, a11y), docs                                                                                                                                                                                                                                                                                                                                                                                                                                                       | All existing `verify-*` suites green or with pre-existing failures documented; DESIGN-NOTES.md updated.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

**Phase 2 status (4 Dec 2026, uncommitted, behind `?stage=camera`).** Built without the commissioned model:

- **Scene:** `src/scripts/stage/hero.ts` covers the rail, the rim → key → fill pre-roll, AgX tone mapping, the pointer spring, the scroll turn, and framing on the model's measured bounds.
- **Stand-in:** `camera-standin.ts` is a procedural α7C II at real proportions, using the brief's node names plus `screen_swivel`.
- **Iris:** `iris.ts`, a 9-blade SDF iris.
- **Model loader:** `camera-model.ts` loads the delivered GLB with GLTFLoader, meshopt and KTX2. Decoders are self-hosted in `public/stage/decoders/basis/`, and a unit test keeps them in step with three.js. It checks the brief's node names, scales metres to body widths, crops the photo to the 3:2 screen, and falls back to the stand-in on any failure.
- **Turning it on:** `model-manifest.ts` says which GLB to use. It is null until delivery, so nothing requests a model file. Setting it also allows `'wasm-unsafe-eval'` and `blob:` workers in both CSPs (middleware header and `PageHead` meta, via `src/lib/stage-csp.ts`), on stage pages only.
- **Quality ladder:** steps the pixel ratio down after 60 frames of motion with p90 over 20 ms (two steps over 28 ms), or straight away when 3 frames each take over 100 ms.
- **Delivery check:** `scripts/check-camera-model.mjs` runs the automated half of the acceptance check: size, triangles, node names, extensions, body dimensions, `iris_anchor`, `screen_display` and KTX2 sizes. It lists the checks that need eyes.
- **Still to do:** posters (renders of the real model) and tuning on the real model.

`pnpm test:camera` (local dev, real GPU via ANGLE D3D11) measured:

- **Frame rate:** 60 fps p90 at 1440×900, 1366×768 and an emulated Pixel 7 (low tier), with the ladder at full quality. The phone figure comes from this machine's GPU, not real phone hardware.
- **Behaviour:** CTAs clickable throughout; no console errors.
- **Cleanup:** `pagehide` releases 28 geometries and 4 textures to 0 / 0, including three.js's shared BRDF lookup table, which it never frees itself.
- **Delivered-model path:** the stand-in exported as a GLB in metres loads through `?stageModel=` (dev only) and cleans up to 0 / 0.
- **Ladder:** on SwiftShader the first frame took about 4 s, and it stepped the pixel ratio from 2 to 1 (frames then took 83–100 ms).
- **Fallbacks:** reduced motion and Save-Data load no 3D code.
- **Bundle:** stand-in path 142 KB gz; the model loaders add 43 KB, loaded only with a GLB.

**Phase 3 status (4 Dec 2026, uncommitted, behind `?stage=camera`).** Shots 2–4 on the stand-in:

- **DOM first:** `src/components/sections/StageChapters.astro` adds `#beyond` (heading, the first featured photo behind a 9-blade CSS iris, a "Bỏ qua" link to `#roll`) and `#roll` (featured projects, or all projects, up to 8, as an ordered list of links with title, mood and photo count, then "Xem toàn bộ ảnh mẫu"). Without WebGL or with reduced motion this is the whole chapter: one static frame and a horizontally scrolling roll.
- **Shot 2:** the view dollies to the front element; the iris stops down from f/2.8 to f/16 and opens to f/1.4 (`stopAt`, log scale); the lights dim.
- **Shot 3:** the photo plane appears inside the projected iris (`photo-material.ts`, a screen-space 9-blade mask on the shared photo material), the opening grows to the whole viewport, and the 3D fades out. At rest the material is plain `MeshBasicMaterial` (ΔE unchanged).
- **Shot 4:** the roll sits on a shallow arc. The centred frame, or the hovered or focused one, is sharp; the others are softened with a mip bias. Brackets show the focus point on hover and keyboard focus, and keyboard focus centres the frame.
- **Not yet built:** lens engraving on the barrel (waits for decision 6), refraction in the lens glass, iris page transitions (Phase 4), and the real featured selection (decision 4; the roll uses whatever the draft lists).

`pnpm test:chapters` seeds five synthetic "TEST n" photos in different aspect ratios, then restores the draft. It measured:

- **Fallback:** fits at 1440×900, 1366×768 and Pixel 7 with no page overflow. Every frame is a named link, Tab follows visual order with visible focus, "Bỏ qua" lands on the roll, and axe reports 0 serious or critical issues.
- **Stage:** 88 frames through the chapter at p90 16.7 ms on desktop and on an emulated phone. Scrolling backwards retraces the same states, focus racks to the centred frame, and `pagehide` releases everything to 0 / 0 with the DOM photos shown again.
- **Earlier checks after the change:** `pnpm test:camera` still passes (60 fps p90 on all three viewports, 0 / 0 after `pagehide`, ladder, fallbacks); `pnpm test:stage` ΔE00 mean 0.26 / 0.34 / 0.45; unit tests (165) and `astro check` pass.

Relative size: Phase 0 S, 1 M, 1b external (2–4 weeks), 2 L, 3 L, 4 M, 5 L (optional), 6 S.

---

## 10. Decisions for the owner

1. ~~Lens-first (D) or full camera body (A)?~~ Decided 4 Dec 2026: **A, full camera body**, with D's procedural iris and transitions kept.
2. ~~Model route~~ Decided 4 Dec 2026: **commission** (brief in `CAMERA-MODEL-BRIEF.md`). Subject decided the same day: **the owner's Sony α7C II**. Sony markings: **shown** (decided 4 Dec 2026), with a plain caption naming it as Melody's own camera. Still open: the budget; which lens.
3. **Allow one canvas on `/` and `/work/*`**, replacing the step 2 rule "no canvas anywhere"? Required for any of these concepts.
4. **Which projects are featured** in the roll, and are real photos ready to upload? The sequence should not ship with placeholders.
5. **Depth effects on photographs**: allowed per photo, or never?
6. **Which lens** is on the α7C II in the model (the one Melody shoots most portraits with)? Its real focal length goes on the barrel.

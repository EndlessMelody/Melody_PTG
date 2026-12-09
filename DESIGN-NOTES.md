# Melody: a more professional booking guide

## Design system — Phase 0 (3 December 2026)

One token file, `src/styles/system/tokens.css`, now feeds every area. It is imported first by `BaseLayout`, `PortalLayout` and `/guide/`, and ships as a shared 6 KB chunk.

- **Primitives `--mel-*`:** the palette (graphite for promotion, navy for portal, slate for Studio, plus periwinkle, lavender, mint and rose accents) and shared scales: `--space-*`, `--radius-*`, `--duration-*`, `--ease-out`, `--z-*`, `--target-min`, `--font-body`.
- **Semantic `--color-*`:** `canvas`, `surface`, `surface-2`, `border`, `text`, `text-muted`, `accent`, `success`, `danger` and others. Each area gives them its own values: promotion on `:root` (`html[data-area="promotion"]`), client portal on any `[data-area="portal"]` element, Studio Desk on any `.studio-admin` element.
- **Translucency is derived** with `color-mix(in srgb, var(--color-accent) 8%, transparent)` instead of a new hex value.
- **Legacy names stay as aliases** (`--void`, `--white`, `--blue`, `--p-bg`, `--p-accent`, `--text-primary`, `--motion-*` …), so existing selectors keep working. The four duplicate `:root` colour blocks in `site.css` (only the last one took effect) and the `--p-*` definitions in `portal.css`/`admin.css` were removed in favour of them.
- **Cascade layers:** tokens live in `@layer tokens`, after Astryx's `@layer reset`. Any unlayered local declaration still overrides a token.

The migration replaced only hex values with an identical colour: 357 of 1,086 literals. Screenshots of 12 pages at 1440×900, 1366×768 and 390×844 match the previous build pixel for pixel on public pages. Portal and Studio views differ only by rounding (at most 3/255 per channel). Portal stylesheets (`portal*.css` except login) use primitives rather than semantic tokens, because they also render inside Studio Desk, whose semantic values differ.

The remaining ~680 literals are one-off tints and glows. Consolidating them changes colours, so it happens area by area with design review (Phase 1 promotion, Phase 2 portals). `pnpm tokens:check` (also run in `prebuild`) fails if the count rises; lower its `BUDGET` whenever the count drops.

### UI primitives

Shared components for the client portal and Studio Desk. Browse them at `/dev/ui/` while `pnpm dev` runs (production returns 404); each one is shown in both themes.

- **Styles:** `src/styles/system/components.css`, in `@layer components`: `ui-button` (`--quiet`, `--danger`, `--wide`, `--icon`), `ui-card`, `ui-badge` (`--success`, `--warning`, `--accent`, `--danger`), `ui-field`, `ui-notice`, `ui-empty`, `ui-tabs`, `ui-dialog` (`--sheet`), `ui-workspace` and `ui-eyebrow`.
- **React:** `src/components/system/ui.tsx` exports `Button` (renders a link when given `href`), `Card`, `Badge`, `Field`, `Notice`, `EmptyState`, `Tabs`, `Dialog`, `Workspace` and `Eyebrow`.
  - `Field` links the label, hint and error to its control by id.
  - `Tabs` follows the WAI-ARIA tabs pattern, with arrow, Home and End keys.
  - `Dialog` uses native `<dialog>` and returns focus to the opener.
  - `Workspace` keeps a screen within one viewport, with a scrolling body and sticky actions. Below 520 px of height it falls back to normal page scrolling (AGENTS.md).
- **Theming:** every property reads a component token with a semantic fallback, for example `var(--button-bg, var(--color-accent))`.
  - Areas set component tokens in `tokens.css`. `[data-area='portal']` reproduces the portal's `p-*` look; `.studio-admin` reproduces Studio Desk's.
  - A context changes a token, not a property. For example, `.studio-shell` sets `--card-bg` and `--card-backdrop`, and compact density sets `--card-padding`.
- **Cascade:** layer order is `reset, tokens, base, components`, and the statement is repeated at the top of every layered stylesheet, because production chunks may load in any order. `portal.css` element defaults (`a`, `button`, headings, inputs, tables) moved into `@layer base`, so primitives win over bare element rules. Unlayered screen styles still win over primitives.
- **Adoption so far:** the Studio Desk dashboard (`StudioDashboard.tsx`) uses `Card` and `Button`. Its Studio context rules target `:is(.p-card, .ui-card)` or set tokens.
  - Before/after screenshots of 20 pages (public, client portal tabs, admin dashboard, lists and booking tabs) at 1440×900, 1366×768 and 390×844 match within measured noise.
  - Danger buttons in Studio now keep a red hover; the old `p-button` hover turned them lavender.
- **Client portal overview** (`BookingWorkspace.tsx` overview tab, `SessionCompanion.tsx`, `MoodboardSummary.tsx`) uses `Card`, `Button` and `Badge`. The booking status badge takes its tone from `statusTone` (`src/components/portal/statusTone.ts`), which replaces the `p-status--*` classes.
  - Portal tokens added to match the old look: `--focus-width`/`--focus-offset` (3px/4px ring), `--badge-padding` and `--badge-font-size`, the warning, accent and danger badge tints, and `--button-height: 48px` on phones. Breakpoint card padding and radius are set as `--card-padding`/`--card-radius` next to the old `.p-card` rules in `portal.css`.
  - Context rules set tokens: `.p-session-companion` sets `--card-border`/`--card-bg`, `.p-client-shell .p-next` sets the button padding on short laptops, and `.p-actions` sets the button font size on phones.
  - The two cards in the shared overview grid also render in Studio's booking view; Studio's card tokens keep its look there.
  - Screenshots match within noise. Computed styles of the cards, badge, primary button and rule list match the old values at 1440, 1366, 1024 and 390 px wide. The session-day card and the client task list were not seen rendered, because the test booking is still in discussion.
- **Other client portal tabs** (prepare, photos, payments, delivery, messages, updates, the phone "Thêm" menu, the photo-back button and the account panel) use the `ui-card`, `ui-button` and `ui-badge` classes directly. The files are `BookingWorkspace.tsx`, `PhotoPicker.tsx`, `ProofReview.tsx`, `PreparationEditor.tsx`, `DeliveryExperience.tsx`, `Conversation.tsx`, `SampleReview.tsx`, `ChargeProposals.tsx`, `CompanionPanel.tsx` and `AccountPanel.tsx`.
  - Swapping class names keeps the markup and button behaviour unchanged. The classes look the same as the React wrappers.
  - The two Studio-only `details.p-card` panels in the booking toolbar stay on `p-card`.
  - Context selectors for photo captions, the selection dock, and the account and guest panels now use `:is(.p-…, .ui-…)`. `scripts/verify-portal-ui.mjs` does too.
  - Client screenshots match within 1/255. On every client tab, at 1440 and 390 px wide, the computed card, button and badge styles match the old portal values.
  - Studio keeps its old layout for two client rules that now outrank the primitives: `admin.css` sets `.studio-admin .p-dialog-close { display: inline-flex }` (close button on the left) and `.studio-admin .p-delivery-cover { padding: var(--card-padding) }` (cover keeps card padding). Checked with computed styles in Studio at 1440 and 390 px wide.

- **Portal helpers** in `src/components/portal/ui.tsx` render primitives, with the same props and behaviour. They are used about 470 times across the client portal and Studio Desk.
  - `Field` renders `ui-field`, with `__label` and `__hint`.
  - `Notice` renders `ui-notice`.
  - `Empty` renders `ui-empty`, with `__mark`, `__title` and `__body`.
  - `Tabs` renders `ui-tabs`, with `__tab` and `__count`. It keeps `<nav>` with `aria-current`.
  - The `Form` submit button and `ActionButton`/`CopyButton` render `ui-button`. The submit button now sets `aria-busy` while saving.
  - New tokens:
    - Primitives: `--field-margin`, `--notice-margin`, `--empty-gap`, `--empty-mark-margin`, `--empty-title-margin`, `--empty-title-fg`, `--empty-mark-fg` and `--empty-body-margin`.
    - Portal: success-notice colours (lavender frame, green text) and quiet-style `--button-danger-*` (a quiet button with red text).
    - Studio: success-notice colours.
  - Context rules that name `.p-field`, `.p-notice`, `.p-empty` or `.p-tabs` now use `:is(.p-…, .ui-…)`. This covers the login, inline form, photo caption, grid toolbar, preflight and work-preview rules. The base `p-*` rules stay for markup still written by hand: `StudioBookingHeader` and `AdminInbox` tabs, a few `p-field` labels, and the `ContentEditor` notices.
  - Screenshots of the client portal match within 1/255. Helper computed styles match the old portal values at 1440 and 390 px wide.
  - The Studio sidebar sign-out button (`.studio-logout`) keeps its quiet-button frame. Its rule now sets only the size; the transparent background and red hover it used to declare never took effect before, and were removed so the primitive would not start applying them.
- **Migrating a screen:**
  1. Swap `p-*` markup for the React primitives.
  2. Extend any context selector that names the old class, or better, make it set a token.
  3. Compare screenshots before and after.
  4. When no screen uses a `p-*` class any more, delete its rules from `portal.css`/`admin.css`.

  Keep `p-eyebrow`, `p-empty` and `p-filter` on the dashboard until the Studio rules that select them by name (for example `.studio-week p:not(.p-eyebrow)`) are rewritten.

## Promotion lobby — Phase 1 (3 December 2026)

Decisions: real photos come only from Studio uploads (layouts fall back gracefully when none are published, nothing is invented); the dark navy, lavender and Be Vietnam Pro identity stays; the on-site booking request and Facebook/Instagram messaging are equal calls to action.

- **1A, no visual change:**
  - Published content is memoised for 15 s (`content.ts`) and cleared by any `content_`/`campaign_` command. Public content pages send `Cache-Control: public, max-age=0, s-maxage=30, stale-while-revalidate=60`.
  - React (moodboard panel, comparisons) loads lazily from `public-experience.ts` without blocking the other page scripts.
  - The English dictionary moved to `src/lib/i18n-english.ts` and is embedded per page only on `/en/`, so `i18n.ts` stays small in the client bundle (public JS 310 → 47 KB).
  - CSS cleanup: about 1,800 lines of declarations that never won the cascade were removed from the nine promotion stylesheets (`site.css` ~120 → ~76 KB source). Each removal was checked by swapping the served stylesheet and comparing every element's computed style (with `::before`/`::after`) on public and draft pages, in open/scrolled/menu/drawer/brief/price states, at eight viewports: 0 differences.
  - `site.css` is now an ordered list of `@import`s of `src/styles/site/<section>.css` (base, header, hero, pricing, work, about, process, rules, faq, contact, booking, footer). **The import order is the cascade order**: about 100 rules sit in a later section file than their name suggests because they override a rule there. Before moving a rule to an earlier file, check that nothing in between sets the same property on the same element (logical properties such as `padding-block` count as their physical ones). Verified with the same computed-style comparison: 0 differences.
  - `scripts/check-tokens.mjs` also scans `src/styles/site/`; the budget is down to 636.
- **1B–1E** live in `src/styles/lobby.css`, loaded last (tokens only, no hex):
  - Hero: campaign pill (replaces the separate promotion banner), two equal buttons (booking request, message on Facebook) and a row of text links; the brand logo is no longer repeated in the hero. On desktop the hero, photo and starting prices fit one screen, including 1280×720 and 1024×768.
  - Portfolio: three-column photo grid with fixed row heights, the featured project spanning two columns, captions over the photo, and the projects/photos switch on the filter row.
  - Booking: Facebook/Instagram links in the drawer header; the drawer fits short laptop screens. The package chooser offers "Nhắn qua Facebook" next to its continue button.
  - Trust: `QuoteStrip.astro` shows up to two published client quotes beside the booking form (none when none are published). The scroll cue is hidden.
- **Next:** consolidate the remaining one-off hex colours into tokens (this changes pixels, so compare screenshots).

## Interactive promotion components

Owner-curated concept spotlight, editorial project covers with secondary images, full-screen filmstrip/swipe viewer, moodboard thumbnails/reordering/note tags, catalog-backed package chooser and a shared booking drawer extend the existing public journey. The drawer reuses the home form DOM; secondary pages render one form inside the drawer. Contact anchors remain normal links without JavaScript. Form values survive closing and reopening on the same document; the existing moodboard persists across public pages.

The home retouch story combines a real comparison with feedback from the same project. About adds owner-authored setup photographs with device hotspots and project links. New JSON fields have defaults for existing snapshots, and local CMS recovery normalizes old draft shapes before presenting them. Native cross-document view transitions connect project covers and preserve the island where supported, respecting system and site motion preferences.

## Promotion: Behind the lens & sample library

- `/about/` expands the photographer introduction with owner-managed portrait, story, approach, grouped equipment and behind-the-scenes photographs. Stable device IDs connect equipment and existing `/work/[slug]/` stories in both directions.
- `/sample/` shows the complete project collection and deduplicated individual photographs. Shoot type and mood filters work together; no matches expose a reset action. The home collection stays limited to six featured projects.
- Public navigation keeps six labels and routes Portfolio / Behind the lens to the new pages. A shared 64px island contains a 44px single-line inquiry button; compact navigation appears below 1440px. Photo pages reduce background intensity and use an editorial layout.
- The existing draft, autosave, publication and history flow includes both pages, with authenticated responsive previews. New fields have schema defaults for older snapshots. No additional database migration is required.
- Verification: `scripts/verify-promotion.mjs`, plus content compatibility / library tests in `src/lib/promotion.test.ts`. Synthetic media are isolated to local test data.

## Anatomy of a Frame: the camera journey (5–6 December 2026)

The home page as a seven-chapter scroll film through the camera: hero → 02 beyond the glass → 03 optical universe (the four offers) → 04 the art of light (real EXIF) → 05 sensor → 06 the roll → 07 the next frame. Plan, measurements and open decisions: `ANATOMY-OF-A-FRAME.md`; direction: `IMMERSIVE-DIRECTION.md`.

- **On by default since 8 December 2026** (still with the stand-in camera until the commissioned GLB arrives). `?stage=off` shows the home page without the chapters and without the loading screen.
- **One canvas, the DOM stays the page:** a single fixed WebGL canvas draws the camera and mirrors the chapter photos as planes. Every word, link, price and photo stays in the DOM, so links, keyboard order, translation and screen readers do not depend on WebGL. Native scroll is the clock (pure functions in `src/scripts/stage/timeline.ts`).
- **Fallback is a design, not an error:** reduced motion, Save-Data, 2G (`effectiveType`), no WebGL 2 or a weak GPU give one-frame chapters with the same content (the stage code is never downloaded).
- **Hardening (Phase F):**
  - Stage arriving late on a slow network: the page is complete and usable before it; when the chapters grow to their stage length the reader stays in place (`stage/anchor.ts`).
  - GPU context lost mid-journey: the stage cleans up (0 textures / 0 geometries), photos return to the DOM, and the reader lands at the top of the same chapter.
  - Commissioned model: `scripts/check-camera-model.mjs` checks the delivered GLB; the journey is verified end to end on a GLB export of the stand-in (`?stageModel=`, dev only), including the rear-screen UVs.
  - The chapter index (focus ring) reads no layout while scrolling (cached offsets + an IntersectionObserver clipped to its own box), so it costs nothing in the heaviest frames.
- **Navigation:** `nav.ex-ring` lists the chapters as real links (keyboard, `aria-current`); it steps aside over photographs and outside the journey. AF brackets confirm focus only when a photo is sharp and at rest.
- **Verification:** `pnpm test:chapters` (all chapters, fallback at 1440×900 / 1366×768 / Pixel 7, ring, AF, context loss, late mount, 2G, GLB journey), `pnpm test:camera`, `pnpm test:stage`. They need the local dev server and a GPU (ANGLE D3D11 on Windows); frame-time checks are p90 < 20 ms and can miss on a hot laptop after back-to-back runs.
- **Owner checks before switching it on publicly:** a real mid-range Android and an iPhone (scroll feel, heat, battery over the whole journey, the bottom chapter bar under the browser toolbar); a screen reader pass of the ring and chapters; the delivered GLB through `check-camera-model.mjs` and the journey; open decisions 1 and 3 in `ANATOMY-OF-A-FRAME.md` §9.

### Game-promo layer (8 December 2026)

Reference: layered key-art promotion sites (Silver Palace): a loading screen, one first screen, art in depth layers that answer the pointer.

- **Iris loading screen** (`src/components/IrisIntro.astro`, `src/scripts/iris-intro.ts`, geometry and timing as pure functions in `iris-intro-timeline.ts`): a nine-blade iris stopped down to a pinhole while a 36-exposure counter fills the ring from real progress (fonts + hero photos; never faster than 1.1 s, never waits past 2.6 s), then it opens and the view rushes through it (≈1.1 s). Any click, key, wheel or touch skips it.
- **When it plays:** decided before paint by the blocking `public/intro-gate.js` (CSP allows it: same origin). Once per tab session; never with reduced motion (system or the site toggle), a `#hash` deep link, `?stage=off`/`?intro=off`, the draft preview, or an automated browser (`navigator.webdriver`) unless the URL has `?intro=play`. Without JavaScript it never shows; if the module fails it fades out by itself after 6 s.
- **Iris page transitions** (`src/styles/transitions.css`, `public/iris-transition.js`): between public pages the new page opens out of a nine-sided aperture (≈680 ms, turning 40°) centred where the visitor clicked, while the old page stops down into the dark; the header stays still and shared project photos move on the same clock. Cross-document View Transitions, so browsers without them just navigate; off with reduced motion. The keyframes are generated (polygons interpolate point by point), so change them by regenerating, not by hand.
- **Hero depth** (`src/scripts/hero-depth.ts`, styles in `exhibition.css` "Hero depth"): a viewfinder layer (thirds, corner brackets, "Khung 01 / 36") far behind, the photograph in the middle (turns ≤2° toward the pointer), the words nearest and almost still. Only `--depth-x/y` are written; at rest every offset is 0. Fine pointers only; idle off screen; the photo layer stays put when the WebGL camera draws it. The brackets "lock focus" once the iris has opened.

### One story through the shoot day (9 December 2026)

The whole home page is one story in eleven chapters (00–10), told through one camera; plan and decisions in `STORY-PLAN.md`.

- **Light through the day:** each section names its light (`data-story-light`: night, dawn, tungsten, safelight, daylight); `story-light.ts` eases between them with scroll and writes the blend only to the sections on screen and the ring (never `<html>`: that cost phones their frame rate). Chrome and the camera's rim/key lights take the light; text keeps AA through `--story-ink`.
- **Chapters:** one number, name and approved narration line each (`src/content/story.ts`, `ChapterHead.astro`); flat sections sit between the 3D ones at the camera's cuts, and the canvas is clipped away from them.
- **New scenes:** 04 the mode dial clicks once per rule; 07 the print develops in a tray under the safelight (pure `darkroomAt`, runs backwards); 09 the FAQ is the camera's rear-screen menu, sliding over the screen at the roll's handoff, then the camera pulls back in a clear band so the closing words arrive beside it at rest.
- **Daylight ending:** from 08 the canvas is light (roll, band, last frame, contact); the menu and the booking card stay dark. On light, the story light is mixed toward the text, and the site's legacy colours follow the theme.
- **Soft snap:** invisible hold marks (`Holds.astro`) with `scroll-snap-type: y proximity`, only with the stage; off with reduced motion and while keyboard focus is inside the journey. The verify scripts turn it off except in their snap check, because it also settles programmatic scrolls.

### Smoothness pass (9 December 2026)

Measured with `scripts/perf-journey.mjs [origin] [phone|desktop] [cpu-slowdown]` (signs in, scrolls the whole journey, reports per-chapter frames, jank, script/style/layout per frame and long animation frames). Phone at 4× CPU: jank frames ~130 → 11–21, style per frame 7–11 ms → 2–5 ms; no script-attributed long frame left. Rules that came out of it:

- **Read layout outside frames.** `scrollY`, `innerHeight`, `scrollHeight` and element sizes are read in the scroll event or a ResizeObserver (`scroll-state.ts`, the stage's `canvasSize`, motion's cached section tops), never in a frame after other scripts wrote styles: that forces a style recalc per read.
- **Write only what changed, only where used.** Per-frame custom properties are registered with `@property … inherits: false` (exhibition.css top) and set on the one element that reads them; inherited ones restyle the whole subtree.
- **No rightmost `:is()` / `:where()` / `*` / bare `::view-transition-*`.** The browser tests those against every element on each recalc; expand them into class lists (and prefix view-transition rules with `html`). `:has(:focus-visible)` is replaced by focus events setting `html[data-snap-off]`.
- **Don't animate `filter`.** A blur transition re-rasters on the GPU each frame (200+ ms frames on desktop in 04); fade opacity and switch the blur at once.
- **Warm the GPU before the chapter.** `hero.warm()` compiles every material (`compileAsync`, hidden parts too, the rear screen's roll material, the fade scene) and sizes and allocates the roll target at idle; photo textures upload with `initTexture` at idle; the roll planes' render-target shader variant is compiled too (three.js builds a separate program for a render target).
- **Load:** the logo is 480 px (was 2172 px, 751 KB → 22 KB); the moodboard's React mounts at idle.

## UI/UX v2 — 28 November 2026

- Public discovery adds mood filters, owner-authored project stories with permanent URLs, hero focal controls, calmer background behind a photo hero, and a three-step inquiry wizard carrying the selected concept. Empty real-content collections stay empty.
- Client workspaces use a stage-aware next action, timeline, four mobile destinations, URL history, large photos, compact density, two-frame comparison, notes inside the viewer, a selection dock and review before locking.
- Selection and CMS autosaves serialize requests and use optimistic versions. Different server/local drafts require a deliberate choice; identical committed values can recover a lost acknowledgement. IndexedDB keeps only scoped notes/identifiers and bounded CMS text, with seven-day expiry and explicit logout/revocation cleanup.
- Immutable lightweight retouch proofs and normalized annotation coordinates complement the Drive handoff. Existing delivered bookings retain text-only revisions. No pre-delivery approval gate was added.
- Owner tools add prioritized daily work, accurate statistic filters, table/board views, a context-preserving detail dialog, mobile agenda, accent-insensitive global search, editable message templates and authenticated responsive draft previews.
- Migrations are additive. Local upgrades use a migration ledger; production applies 003/004 after the original migrations. Server-only SQL wrappers preserve the existing financial and scheduling rules.

## Promotion and portals — 28 November 2026

- `/` is the public promotion entry; portfolio now precedes pricing. The existing dark editorial identity, GhostFibers and accessible public guide remain.
- `/client/` opens a booking using the separately issued booking/access codes. Clients can track preparation, payments, select preview frames, exchange messages, request changes/revisions and receive a Drive handoff.
- `/admin/` provides the owner workspace: enquiries, bookings, month/week/list calendar, customer history, payments/refunds, content drafts/publication, reports and audit history.
- Astro now renders on the server through the Vercel adapter. Supabase holds private operational data and preview assets; initial public content remains the fallback until first publication. Booking quotes retain their own terms and allowances.
- React workspaces use external entry scripts and separate layouts, keeping public decorative/protection scripts out of forms and preserving the existing CSP approach.
- SQL migrations, local PostgreSQL development, environment configuration and operating instructions are in [PORTAL-SETUP.md](PORTAL-SETUP.md). Live Supabase/Vercel credentials are not included in the checkout.

The booking-guide details below describe the foundation retained by this upgrade.

The design direction is refined dark editorial: blue-violet GhostFibers, glass surfaces, optical details, and readable Vietnamese typography. The site should help someone understand the service and feel prepared to book.

## Implemented

- A clear introduction to the booking guide, with direct paths to prices, policies, and contact.
- Pricing → policies → process → portfolio → photographer → FAQ → contact. Practical information comes first.
- Flex sections use the available viewport as their minimum height. Expanded details grow naturally. Very short screens and zoom retain readable content with normal scrolling.
- Restored Dynamic Island navigation, including Behind the Lens, with an accessible mobile dialog.
- The official React Bits GhostFibers shader, with the reference blue-violet palette, horizontal flowing bands, lazy loading, a single canvas, frame/pixel budgets, visibility pause, reduced-motion support, and a static fallback.
- Aperture SVGs, framing marks, glass cards, gradient accents and clearer interactive states. Optical ornaments animate only in the active section.
- Pricing selection on mobile, FAQ topics, compact preparation summaries, and vertically centered sticky reading panels on desktop.
- Four linked policy highlights, descriptive accordion headings, accent-insensitive rule search, empty results guidance, and an open-all control.
- Direct links to individual policy topics, such as `#rule-delivery`.
- A booking brief that carries the selected shoot type into the contact section. Visitors can add their concept and date, copy the message, and send it through the existing Facebook or Instagram links.
- Local-only message drafting, a manual-copy fallback, and native policy accordions that remain usable without JavaScript.
- Mobile layouts, keyboard focus handling, and reduced-motion support.
- Owner, real tech stack and component attribution in the footer.
- Extracted section components, shared design tokens and a consolidated stylesheet.
- Confirmed TP. Hồ Chí Minh, package/person handoff, optional booking location and a comparison table.
- Interactive preparation checklist, copyable rule links and a standalone reading/print guide at `/guide/`.
- Persistent motion preference that honors OS reduced motion; current-section navigation based on viewport height.
- Optional real project stories/client quotes and ordered, credited image metadata. These remain hidden while empty.
- Favicon and conditional launch metadata: domain remains blank as requested.

Prices, deliverables, deposits, cancellation terms, revision limits, and delivery windows retain their existing values. Policy highlights summarize the detailed terms rather than introducing new conditions.

## Highest-value next upgrades

1. **Add real photography.** The photo folders currently contain no portfolio images. Curate 6–12 of Melody's strongest photographs, grouped by FES, Studio, and Outdoor. Include accurate descriptions, concept names, and credits agreed with the people pictured. The existing image pipeline and lightbox are ready for them.
2. **Show one complete client journey.** A real case study can explain the reference, shoot, and final retouch. This makes the process and scope easier for first-time clients to understand.
3. **Add authentic client feedback.** Use a few specific, permission-based quotes about posing support, communication, and the delivered photographs. Pair them with the relevant shoot when permission allows.
4. **Confirm travel and availability.** TP. Hồ Chí Minh is now public; optional travel coverage and availability remain owner-controlled empty fields.
5. **Date the next policy review.** A printable guide now exists. Fill the effective date after the photographer confirms it, and record substantive policy changes.
6. **Complete launch content.** Canonical/sitemap generation is configured; it activates when the owner supplies a domain. Add a real social preview photograph and perform device checks before launch.

## Working files

- `src/styles/site.css` (imports `site/<section>.css` in cascade order), `tokens.css`, `components.css`, `lobby.css`: layout and component styling.
- `src/pages/index.astro`: information order; `src/components/sections/`: each chapter.
- `src/content/rules.ts`: existing terms plus short topic summaries.
- `src/components/BookingBrief.astro` and `src/scripts/booking-brief.ts`: message preparation.
- `src/scripts/rules-guide.ts`: search and policy links.
- `src/scripts/background.ts`: GhostFibers appearance and adaptive performance settings.
- `src/scripts/chapter-controls.ts`: mobile pricing, FAQ topics and compact summaries.
- `scripts/verify-guide.mjs`: search, booking, copy fallback, keyboard, and no-JavaScript checks.
- `scripts/verify-upgrade.mjs`: package/person handoff, checklist, print content, motion setting and current-section regression checks.
- `src/pages/guide.astro`, `src/styles/guide.css`: reading and printable guide.
- `OWNER-GUIDE.md`: instructions for prices, policy summaries, images, profile and launch configuration.

# UI/UX v3 — promotion và hai portal

## Studio Desk — Admin v1

Workspace quản trị dùng nền `#10131B`, panel `#181E2A`, lavender `#C4B5FD` cho hành động,
mint cho hoàn tất, amber cho đang chờ và rose cho quá hạn. Sidebar có vùng cuộn riêng,
footer tài khoản luôn trong viewport; tablet chuyển thành icon rail, mobile dùng dialog drawer.
Chuyển động 120–240 ms, tắt khi giảm chuyển động. CSS được giới hạn bởi `.studio-admin`.

Dashboard lấy dữ liệu nghiệp vụ sẵn có, không tạo hệ thống task hoặc migration mới.
Hồ sơ booking thay modal bằng trang chính; giữ URL tab cũ, khôi phục danh sách và focus.
Điều hướng đợi autosave, chặn khi form đang lưu và hỏi bỏ thay đổi với form nhập tay.
Timeline không đổi trạng thái. Đối soát và các chuyển trạng thái tiếp tục dùng API đã kiểm tra quyền.

Hành trình mới nối ảnh công khai → bảng ý tưởng → yêu cầu → booking → chọn ảnh → hậu kỳ → bàn giao. Bảng ý tưởng tối đa 8 ảnh, bộ ảnh chủ lực tối đa 6; trải nghiệm demo có nhãn minh họa rõ ràng. Không thêm ảnh hoặc lời chứng thực giả vào nội dung thật.

Yêu thích là bước lọc ảnh tùy chọn, retouch là lựa chọn tính vào gói. Mỗi danh sách tự lưu độc lập và có giao diện đối chiếu/khôi phục. Bàn hậu kỳ tối ưu ba vùng: danh sách frame, ảnh lớn, ghi chú nội bộ; trên điện thoại chuyển giữa danh sách và frame. So sánh dùng slider khi hai ảnh cùng tỷ lệ và hai khung cạnh nhau khi khác tỷ lệ, giữ thao tác bàn phím.

Bàn giao ưu tiên ảnh, lời nhắn và nút Drive, tiếp đến góp ý riêng và quyền giới thiệu theo từng phiên bản. Không có ô đồng ý công khai được chọn sẵn. Hộp việc cần phản hồi dùng trạng thái nghiệp vụ, tách khỏi trạng thái đã đọc thông báo. CMS có lịch sử, đối chiếu nội dung và preview riêng tư cho trang chủ/project.

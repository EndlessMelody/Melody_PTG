# Photography-first redesign: Cinematic Editorial × Digital Darkroom

Status: proposal, 4 December 2026. Nothing in this document is implemented yet.
Scope: the promotion site (`/`), Studio Desk (`/admin/`) and the client portal (`/client/`).

---

## 1. What makes photography products recognisable

Sources: Pixieset help centre and blog, Pic-Time's 2.0 announcement, the Awwwards entry for
Per Appelgren's site, and working knowledge of Lightroom, Capture One, Apple Photos, Format and
PhotoShelter. I could not inspect Per Appelgren's site interactively, so the notes on it are about
its stated aim (presenting identity, not just images) rather than its specific interactions.

| Product                       | What makes it read as photography                                                                                                                                                | Principle for Melody                                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Pixieset                      | Gallery opens on a full-bleed **cover photo** with studio and gallery name over it; clients favourite into named lists with notes; downloads gated by a PIN set per collection.  | A client gallery is an _event_, opened by one photograph. Favourites need lists and notes, not just a heart. |
| Pic-Time                      | Gallery 2.0 is built around a **selection flow** and collections; the gallery is also the sales and marketing surface.                                                           | Selection is a guided flow with a clear count and end state, not a grid with checkboxes.                     |
| Format / editorial portfolios | Type is small and quiet; the photograph sets the page proportions; long sequences with a lot of space between images.                                                            | Layout follows the image ratio. Text never sits in a card beside a photo.                                    |
| Per Appelgren (Awwwards)      | Portfolio reframed as personality and identity, not a thumbnail index.                                                                                                           | The home page should feel authored: one voice, one sequence, chosen by the photographer.                     |
| PhotoShelter                  | Archive-grade search, metadata and permissions.                                                                                                                                  | Filenames, dates and technical data are first-class, shown in a quiet technical register.                    |
| Lightroom / Capture One       | **Neutral mid-grey** working surface; filmstrip; flags (pick/reject), 1–5 stars, colour labels; keyboard culling (P, X, 1–5, arrows); loupe vs. grid vs. compare (before/after). | The Darkroom should be keyboard-first, with a neutral grey surface and the same culling vocabulary.          |
| Apple Photos                  | Content-aware ratios in the grid, smooth zoom from grid to single photo, memories as stories.                                                                                    | Transitions should keep the photo in place (grid → loupe), so the user never loses it.                       |
| Photobooks and magazines      | Sequencing and pacing: spreads, full bleeds, white pages, captions set apart from the image.                                                                                     | Stories (`/work/[slug]/`) should be paced like a book: spreads, not a uniform grid.                          |

### Principles to apply

1. **The photograph decides the proportions.** Store width/height, lay out by real ratio, crop only with a focal point the photographer set.
2. **One surface colour, neutral.** Photographs are judged against neutral grey or paper, never against navy, lavender or animated backgrounds.
3. **Chrome shrinks when the image grows.** In the loupe and the story view, controls fade to the edges.
4. **Selection is a ritual with its own marks.** Favouriting, picking and rejecting each have a distinct, consistent mark.
5. **Three registers of text.** Editorial (stories), functional (UI), technical (filenames, EXIF, dates).
6. **Keyboard-first in the Darkroom, touch-first in the Client Space.**

---

## 2. Audit of the current application

### Why it reads as a generic app

| Finding                                                                                                                                      | Evidence                                                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hero leads with copy and buttons, not a photograph. The photo is in a framed box on the right with a decorative outline and parallax layers. | `src/components/sections/HeroSection.astro` (`hero-copy` first, `scene-outline`, `EditorialFrame`, `data-parallax-layer`)                                                                                             |
| Template chrome: section codes and English eyebrows above Vietnamese titles.                                                                 | `SectionHeader` called with `code="SEC_01"`…`"SEC_05"` and `eyebrow="The selected collection"` (`WorkSection.astro`); 81 `eyebrow` uses across components and pages; hero kicker `COSPLAY & PORTRAIT / BOOKING GUIDE` |
| Decorative glyphs on links and buttons.                                                                                                      | 65 × `↗`, 13 × `→`, 5 × `↓`, plus `✦` / `✧` sparkles in the hero                                                                                                                                                      |
| An animated WebGL background sits behind photographs.                                                                                        | `Atmosphere.astro` → `#ghost-background` mounted by `src/scripts/background.ts` (`GhostFibers`). This changes the perceived colour of every photo above it.                                                           |
| Studio Desk opens on KPI tiles with icons and "Xem chi tiết" links: the SaaS dashboard pattern.                                              | `StudioDashboard.tsx` lines ~126–138 (`studio-metrics`, `studio-metric-icon`)                                                                                                                                         |
| Tinted backgrounds. Promotion is graphite with blue borders; the portal is navy; Studio is slate. Three different "neutrals", none neutral.  | `src/styles/system/tokens.css`: `--mel-graphite-*`, `--mel-navy-*`, `--mel-slate-*`, `--color-border-soft: #a1b7d42b`                                                                                                 |
| Glass surfaces.                                                                                                                              | `--color-surface-glass: linear-gradient(135deg, …)`; `backdrop-filter` in 11 stylesheets                                                                                                                              |

### Where the UI competes with photographs

- **Fixed crops.** Public gallery uses fixed row height + `object-fit: cover` (`src/styles/site/work.css` lines 2–14), so every portrait is cropped by the grid, not by the photographer. 29 `object-fit: cover` rules overall.
- **Letterboxing in the client grid.** `.p-photo-open img { aspect-ratio: 4/5; object-fit: contain }` (`src/styles/portal.css` ~1130) puts landscape photos in grey bars inside a bordered 10px-radius card on `#131724` (navy).
- **Watermark text over every public thumbnail** (`.media-watermark`, "MELODY / PREVIEW" in `Gallery.astro`) plus an overlay with id, category and arrow. Protection is reasonable for full-size views; on thumbnails it is noise.
- **Staggered reveal on every card** (`data-reveal`, `data-reveal-delay` in `Gallery.astro`; 19 uses). Photos appear late and in motion.

### Inconsistency

- **Radius:** 25+ distinct values in use (8px ×34, 10px ×28, 12px ×18, 999px ×17, 4, 9, 6, 7, 5, 3, 14, 2, 20, 24, 18, 16, 11…), while tokens define only 4 (`--radius-control/card/panel/pill`), referenced in 5 places.
- **Type:** one family (Be Vietnam Pro) for display, body and "technical" copy; no serif, no monospace (one stray `font-family: monospace`). `technical-copy` is styled sans.
- **Spacing:** six tokens (4–48px) but most stylesheets use raw pixel values; `tokens:check` budget is still ~680 raw colour literals.
- **CSS weight:** ~31k lines across stylesheets; the public layout loads 12 stylesheets and 15 scripts (`src/layouts/BaseLayout.astro`).

### Missing photography-specific foundations (data, not just UI)

`melody_photos` (`supabase/migrations/202611280001_portal.sql`) has only `filename, path, kind, sort_order`.

- **No width/height** → no ratio-aware layout and no reserved space (layout shift).
- **No EXIF / capture time / camera / lens** → technical layer has nothing to show.
- **No focal point** per photo (the hero has `heroFocal`, portfolio photos have `objectPosition` only in static content).
- **No photographer-side culling** (pick / reject / stars / colour label). Client-side, `melody_favorites`, `melody_selections` (with note) and `melody_photo_progress` (`seen`, `uncertain`) exist.
- **No per-photo download permission.** Delivery is a Drive link (`DeliveryExperience.tsx`, `drive_url`).
- **No dominant colour / placeholder** for progressive loading or adaptive accent.

### Preserve, improve, replace, introduce

| Keep                                                                           | Improve                                                                    | Replace                                               | Introduce                                                                                |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Booking request + Facebook as equal CTAs                                       | Client selection (`PhotoPicker.tsx`): ratio-aware grid, loupe, keyboard    | KPI tiles on Studio home → "Today on the light table" | Photo metadata columns (width, height, taken_at, exif jsonb, focal_x/y, dominant colour) |
| Retouch proofs with versions (`melody_proofs`), sample rounds with annotations | Before/after (`ImageComparison.tsx`) as a loupe mode, not a section widget | GhostFibers background on public pages                | Darkroom culling: pick/reject/stars on `melody_photos`                                   |
| Companion voting, moodboards, preparation checklist                            | `/work/[slug]/` as a paced visual story                                    | `SEC_0x` codes, English eyebrows, arrows on links     | Per-photo client download rights                                                         |
| Drive storage pipeline (B1–B3)                                                 | Lightbox (`GalleryLightbox.astro`) with filmstrip and EXIF drawer          | Three tinted neutrals → one neutral scale             | Chinagraph selection marks (see §3)                                                      |
| VI/EN localisation, content protection on full-size views                      | Thumbnail watermarks → only on loupe/full-size                             | Per-card staggered reveals                            | Gallery cover screen for each client booking                                             |

### Performance and accessibility

- WebGL background on every public page costs GPU/battery and offers nothing to a screen reader (it is `aria-hidden`, good, but still runs).
- 12 stylesheets / 15 scripts on public pages; `/en/` HTML re-parsed per request; public pages SSR with no cache (already noted in the UI-system findings).
- Without stored dimensions, images cannot reserve space → CLS risk on gallery and client grids.
- Gallery region is a horizontally scrolling `tabindex="0"` region on small screens; keyboard users get no position feedback ("3 of 24").
- Mixed Vietnamese/English labels (`aria-label` VI, eyebrows EN) confuse screen-reader language switching; eyebrows lack `lang="en"`.

---

## 3. The identity: Cinematic Editorial × Digital Darkroom

### Design plan (first pass)

**Colour (neutral first; the photograph supplies colour).**

| Name         | Hex                   | Role                                                                                                         |
| ------------ | --------------------- | ------------------------------------------------------------------------------------------------------------ |
| Darkroom     | `#232323`             | Dark canvas. Neutral, L\*≈14, the grey editors use so the eye does not adapt to a tint.                      |
| Easel        | `#2E2E2E`             | Raised panel in dark theme (loupe drawer, sidebars).                                                         |
| Gallery wall | `#EBEBEA`             | Light canvas. Neutral, deliberately not cream.                                                               |
| Print        | `#FAFAFA`             | Light raised surface (paper around a print).                                                                 |
| Fixer        | `#9A9A9A` / `#5F5F5F` | Faint text (EXIF, captions): 5.6:1 on Darkroom, 5.4:1 on Gallery wall. Body text uses `#C9C9C9` / `#3A3A3A`. |
| Chinagraph   | `#D4283C`             | **Only** for selection marks (pick, favourite circle, reject strike). Never for buttons, links or brand.     |

**Adaptive accent.** Extract each photo's dominant colour at upload (in the browser, alongside the existing preview generation), clamp its chroma low (OKLCH C ≤ 0.06), and expose it as `--accent-photo` on the story or gallery that the photo covers. Fallback: Melody lavender `#C4B5FD` at reduced chroma for focus rings and the logo only.

**Type (three registers, all with full Vietnamese support).**

- Editorial: **Newsreader** (optical sizes 6–72; Vietnamese subset). Story titles, collection names, the photographer's statement. Set large and light (300–400), tight leading (1.05), negative tracking only at ≥48px.
- Functional: **Be Vietnam Pro** (kept; it is designed for Vietnamese diacritics). All controls, forms, navigation.
- Technical: **JetBrains Mono** (Vietnamese subset). Only real technical data: filenames, EXIF, booking codes, timestamps, version numbers. Not for decorative labels.

Scale (1.25, 16px base): 12.8 · 16 · 20 · 25 · 31 · 39 · 49 · 61 · 76. Serif body in stories at 19px / 1.6, max 68ch.

**Shape.** Radius drops to two values: `0` for photographs (prints have square corners) and `6px` for controls. Panels are separated by tone, not borders.

**Layout.**

Exhibition home: one photograph first, at its own ratio.

```
┌──────────────────────────────────────────────────────────────┐
│ Melody                                   Stories  Book  Login │
│                                                              │
│        ┌──────────────────────────────┐                      │
│        │                              │   Newsreader 61      │
│        │   featured photo, true ratio │   "Tên câu chuyện"   │
│        │   (portrait = tall column)   │                      │
│        │                              │   12 ảnh · Studio    │
│        └──────────────────────────────┘                      │
│  ▢ ▢ ▣ ▢ ▢ ▢ ▢   filmstrip of other stories    Gửi yêu cầu  │
└──────────────────────────────────────────────────────────────┘
```

Story (`/work/[slug]/`): book pacing, asymmetric spreads, captions in the margin.

```
│ full bleed ───────────────────────────────────────────────── │
│                                                              │
│   ┌────────┐                ┌──────────────────────┐         │
│   │ verso  │   caption 16   │       recto, larger  │         │
│   └────────┘                └──────────────────────┘         │
│                                                              │
│                 single image, centred, lots of air           │
```

Darkroom culling: grid / loupe / compare, keyboard-first.

```
┌─ library ─┬──────────────────────────────────────┬─ info ───┐
│ Bookings  │                                      │ IMG_0412 │
│  · Hoa    │          loupe (fit)                 │ 85mm f/2 │
│  · Minh   │                                      │ 1/200 100│
│ Stories   │                                      │ ★★★★☆    │
│ Moodboards│                                      │ Pick  ⓟ  │
├───────────┴──────────────────────────────────────┴──────────┤
│ ▢ ▢ ◯▢ ▢ ✕▢ ▢ ▢ ▢ ▢   filmstrip, chinagraph marks           │
└─────────────────────────────────────────────────────────────┘
```

Client Space: a cover screen per booking, then the selection flow.

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│                 cover photo, full bleed                      │
│                                                              │
│      Hoa · Studio · 14.11.2026          Xem ảnh của bạn      │
└──────────────────────────────────────────────────────────────┘
   then:  grid at true ratios · loupe · "Đã chọn 18 / 25" bar
```

Alignment: left-aligned everywhere except single-image moments in stories, which centre the image (never the text).

### Review against the brief (second pass)

- _Neutral dark + single bright red accent_ is a known generated-design default. Kept here, but narrowed: the red is not an accent. It exists because grease-pencil marks on contact sheets are how photographers have always selected frames, and it only appears as a mark the user made. The UI accent comes from the photograph.
- _Monospace for small labels_ is another default. The brief asks for a technical layer, so mono stays, but only for data that is actually technical (EXIF, filenames, codes). The current English eyebrows are removed, not converted to mono.
- First draft used a warm off-white light theme; changed to neutral `#EBEBEA` because a warm wall shifts how skin tones read in portraits, which matters for a cosplay/portrait photographer.
- First draft kept the existing hero split (copy left, photo right). Changed to photo-first with the title beside it at the photo's own height, because the split is the SaaS landing layout the brief rejects.

### The one memorable thing: chinagraph marks

Boldness goes into a single interaction. When a client favourites a photo, or the photographer picks one, a hand-drawn grease-pencil loop draws itself around the frame (SVG stroke, ~280ms, `prefers-reduced-motion` → appears instantly). Reject is a single diagonal strike; "uncertain" (existing `melody_photo_progress.uncertain`) is a question mark in the margin. The same marks appear on the filmstrip, in Studio, and in the client's summary, so both sides speak one visual language. Everything else stays quiet: no glass, no glow, no animated background, no staggered card reveals.

### Semantic tokens (replacing the three area palettes)

```css
@layer tokens {
  :root,
  [data-theme='dark'] {
    --surface-canvas: #232323; /* Darkroom */
    --surface-raised: #2e2e2e; /* Easel */
    --surface-photo: #1a1a1a; /* matte behind a photo while it loads */
    --text-primary: #ededed;
    --text-secondary: #c9c9c9;
    --text-tertiary: #8a8a8a;
    --rule: color-mix(in oklch, var(--text-primary) 12%, transparent);
    --mark: #d4283c; /* Chinagraph: selection marks only */
    --accent: var(--accent-photo, oklch(0.78 0.06 295)); /* adaptive, fallback muted lavender */
    --font-editorial: 'Newsreader', 'Iowan Old Style', serif;
    --font-ui: 'Be Vietnam Pro', system-ui, sans-serif;
    --font-technical: 'JetBrains Mono', ui-monospace, monospace;
    --radius-photo: 0;
    --radius-control: 6px;
  }
  [data-theme='light'] {
    --surface-canvas: #ebebea; /* Gallery wall */
    --surface-raised: #fafafa; /* Print */
    --surface-photo: #dcdcdb;
    --text-primary: #1f1f1f;
    --text-secondary: #3a3a3a;
    --text-tertiary: #6b6b6b;
  }
}
```

Theme defaults per experience: Exhibition follows the system setting; Darkroom defaults dark; Client Space defaults light for the cover and selection (clients judge skin tones on a light wall), dark for the loupe.

### Reusable components

`Photo` (ratio-reserved, focal-point crop, placeholder from dominant colour) · `Loupe` (fit/100%, compare, EXIF drawer, keyboard) · `Filmstrip` · `ChinagraphMark` (favourite | pick | reject | uncertain) · `StorySpread` (verso/recto/full-bleed/single) · `GalleryCover` · `SelectionBar` (count vs. package allowance) · `TechLine` (mono data row). Existing `ui-*` buttons, fields and dialogs remain the functional layer.

---

## 4. Product architecture: three connected experiences

The three experiences already exist as routes; the change is naming, navigation and visual register, not a rewrite.

| Experience   | Current route                                                    | Current name  |
| ------------ | ---------------------------------------------------------------- | ------------- |
| Exhibition   | `/`, `/about/`, `/sample/`, `/work/[slug]/`, `/guide/`, `/demo/` | Promotion     |
| Darkroom     | `/admin/`                                                        | Studio Desk   |
| Client Space | `/client/`, `/client/companion`                                  | Client portal |

### Capability scope

Legend: **Exists** = in code and database today · **Extend** = exists, needs data or UI work · **New** = fits the current product, needs building · **Later** = plausible but not justified for a one-photographer studio now · **Out** = keep out of scope.

**Exhibition**

| Capability            | Status | Basis in code                                                                |
| --------------------- | ------ | ---------------------------------------------------------------------------- |
| Featured works        | Extend | `heroProjects()` in `src/lib/promotion.ts`, `ConceptSpotlight.astro`         |
| Portfolio             | Extend | `PublishedPortfolio.astro`, `Gallery.astro`; needs ratio data                |
| Collections           | Exists | `ProjectCollection.astro`, projects in CMS                                   |
| Visual stories        | Extend | `/work/[slug]/`, `ProjectStories.astro`; needs spread layouts                |
| Photographer profile  | Exists | `/about/`, `AboutEditor.tsx`                                                 |
| Services and booking  | Exists | `PricingSection`, `PackageChooser`, `BookingDrawer`, `/api/public/inquiries` |
| Public archive        | Extend | `/sample/` via Drive gallery (`/api/public/drive/gallery`)                   |
| Contact and inquiries | Exists | `ContactSection.astro`, `melody_requests`                                    |
| Print store           | Out    | No commerce in the product; would need payments and fulfilment               |

**Darkroom**

| Capability                         | Status                      | Basis in code                                                                                                                                            |
| ---------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Photography library                | Extend                      | `melody_photos` per booking, `/api/admin/library`; no cross-booking library yet                                                                          |
| Photoshoot management              | Exists                      | Bookings, `BookingBoard.tsx`, `BookingWorkspace.tsx`                                                                                                     |
| Moodboards and references          | Exists                      | `MoodboardPanel.tsx`, `moodboard.ts`, `MoodboardSummary.tsx`                                                                                             |
| Image selection and culling        | **New**                     | Client favourites exist; photographer pick/reject/stars do not                                                                                           |
| Retouching progress                | Exists                      | `melody_retouch_tasks`, `RetouchDesk.tsx`, proofs with versions                                                                                          |
| Client management                  | Exists                      | `melody_customers`, client accounts, conversation                                                                                                        |
| Schedule and deadlines             | Exists                      | `ScheduleAgenda.tsx`, `calendar.ts`, reminders                                                                                                           |
| Gear and lighting                  | Extend                      | Equipment setups exist as public content (`EquipmentSetups.astro`, `SetupEditor.tsx`, categories camera/lens/lighting/accessory); no per-shoot gear list |
| Project organisation               | Exists                      | Projects/stories in CMS, content history                                                                                                                 |
| Finance, campaigns, Facebook posts | Exists (keep, de-emphasise) | `FinanceDesk.tsx`, `PromotionDesk.tsx`; move behind a secondary "Business" area so the Darkroom opens on photographs                                     |

**Client Space**

| Capability                  | Status  | Basis in code                                                                                 |
| --------------------------- | ------- | --------------------------------------------------------------------------------------------- |
| Private galleries           | Extend  | Booking photos via booking-code login; add the cover screen                                   |
| Photo selection             | Exists  | `melody_selections` with notes, `PhotoPicker.tsx`                                             |
| Favourites                  | Exists  | `melody_favorites`                                                                            |
| Feedback and revisions      | Exists  | `melody_feedback`, `melody_revisions`, sample rounds with annotations, `ProofReview.tsx`      |
| Download permissions        | **New** | Today: one Drive link per booking; per-photo rights need a column and a signed download route |
| Photo delivery              | Extend  | `DeliveryExperience.tsx` (Drive link) → in-app delivery gallery                               |
| Booking and payment info    | Exists  | Charges, charge proposals, payment notices (bank transfer, recorded manually)                 |
| Online card payments        | Out     | Payments stay manual; card processing adds compliance work for little gain at this scale      |
| AI search, face recognition | Out     | Privacy cost for cosplay clients; not needed at this library size                             |

### Connections between the three

- A photo the photographer **picks** in the Darkroom can be **published** to a story in the Exhibition (with client consent, already modelled in `melody_consents`).
- A client's **favourite** shows as a chinagraph loop in the Darkroom filmstrip, so the photographer culls with the client's choices visible.
- The **gallery cover** a client sees is the photo the photographer starred highest for that booking.

---

## 5. Suggested build order

1. **Data foundation** (done 4 Dec 2026: migration `202612040011_photo_metadata.sql`, `src/lib/exif.ts`, `src/lib/server/photo-meta.ts`; new commands `photo_cull`, `photo_focal`; clients never receive `pick`, `rating`, `original_path`). Originally planned as: migration adding `width, height, taken_at, exif jsonb, focal_x, focal_y, dominant_color, pick, rating` to `melody_photos`; extract them in the browser during the existing upload path (`original-upload.ts`, preview generation).
2. **Tokens and type** (done 4 Dec 2026: `--photo-*`, `--font-editorial/ui/technical`, `--type-*`, `--radius-photo/ui` in `tokens.css`; fonts loaded in both layouts; specimen at `/dev/ui/`; GhostFibers and `ogl` removed). Originally planned as: new neutral tokens and three font registers alongside the current ones; remove GhostFibers from public pages.
3. **`Photo`, `Loupe`, `Filmstrip`, `ChinagraphMark`** (done 4 Dec 2026, plus `TechLine`, `ContactSheet` and `toggleMark`: `src/components/photo/`, styles in `src/styles/system/photo.css`, loaded by `PortalLayout`; demo at `/dev/ui/`) components with a page in `/dev/ui/`.
4. **Client Space** (done 4 Dec 2026: `GalleryCover` once per browser tab, then the ratio-aware contact sheet and the loupe in `PhotoPicker.tsx`, shared with Studio Desk; marks F favourite, P select, U not sure; frame notes, compare and the Drive original link sit in the loupe's side panel. The cover uses the first photo by `sort_order`, because clients never receive `rating`. On the tab its button points at, the client's next-step card is hidden so the gallery starts higher. The photo area stays on the dark neutral canvas inside the current navy portal shell until the shell itself is restyled). Originally planned as: cover screen + ratio-aware selection + loupe (highest value: it is what clients see after paying).
5. **Darkroom culling view** (done 4 Dec 2026: `DarkroomCull.tsx`, Studio sub-tab "Lọc ảnh" (`?tab=cull`) under Ảnh & hậu kỳ; filters all / unflagged / picked / rejected / client favourites; loupe keys P pick, X reject, 0–5 stars, with optional auto-advance; "Đặt điểm giữ khi cắt" sets the focal point by clicking the photo; rejected frames dim on the sheet; logic in `src/lib/portal/cull.ts`). Originally planned as: Darkroom culling view inside the booking workspace.
6. **Exhibition** (done 4 Dec 2026, first pass: `src/styles/exhibition.css`, loaded last by `BaseLayout`. Home hero (`HeroSection.astro`, `ConceptSpotlight.astro`) opens on one photograph at its own proportions with the title beside it, the other featured stories as a filmstrip, both booking actions and the starting prices; parallax, kicker, sparkles, crosses, watermark and arrow glyphs removed; with no photo, the three booking steps sit beside the title. Stories (`/work/[slug]/`) open on the cover at full height, then the text in a serif column and the photos paced as pair / single spreads (`src/lib/story.ts`). Archive (`/sample/`) shows photos in true-ratio rows: Drive files carry their size (`imageMediaMetadata`), other images are measured when they load. These three surfaces use the neutral `--photo-*` canvas. **Neutral dark everywhere** (decided 4 Dec 2026): the promotion tokens in `tokens.css` now resolve to the same untinted greys (canvas `--mel-gray-950`, rules mixed from the text grey, accent lavender), and every navy/periwinkle-tinted literal in the public stylesheets was converted to a luminance-matched grey; lavender, mint, rose and gold accents stay. The same day the owner extended it to the client portal and Studio Desk: the navy, slate, periwinkle and mist primitives are now neutral greys, and the tinted literals in the portal, Studio and shared stylesheets were converted the same way. Lavender stays as the accent everywhere (buttons, current item, focus); placeholder art in `/demo/` and real photos keep their colour. CMS photos still have no stored size, so story and hero images take their ratio from the file as it loads). Originally planned as: photo-first home, story spreads, archive.

Each step verified at 1440, 1366×768 and 390 per `AGENTS.md`, keeping every screen within one viewport with scrolling inside panels.

## Open decisions for the owner

- ~~Navy vs neutral~~ decided 4 Dec 2026: neutral grey across the public site, client portal and Studio; lavender stays as the accent.
- ~~Exhibition theme~~ decided 4 Dec 2026: neutral dark across the whole public site.
- Whether finance and Facebook campaign tools move to a secondary "Business" area of the Darkroom.

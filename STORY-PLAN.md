# The whole promotion page as one 3D story

Goal (owner, 8 Dec 2026): the entire home page is a 3D story, not a 3D intro followed by a
flat page. Planned in three steps, each decided before the next:

1. **The story and its sections** (this document, now)
2. **Colour palette**
3. **The flow** (how each chapter moves into the next, camera moves, timing, words)

Rules carried over: real content only (no invented photos, reviews or numbers); every chapter
holds on one screen (AGENTS.md); all words, prices and links stay real page text so the page
works without 3D, with reduced motion, for search engines and screen readers.

## Where we are

| Today | Sections |
| --- | --- |
| 3D story (7 chapters) | Hero → Beyond the glass → Optics (4 offers) → Art of light (EXIF) → Sensor → Roll (projects) → Last frame (CTA) |
| Flat page after it | Work, Retouch story, Pricing, Process, About, Rules, FAQ, Contact |

So pricing, rules, process, about and FAQ are never part of the story, and a few things appear
twice (the offers in Optics and again in Pricing; the CTA in Last frame and again in Contact).

## Step 1: pick the story spine

**A. The camera's anatomy** (extend what exists). Every section is a part of the camera or the
picture-making process: lens, light, sensor, darkroom, print, manual. Strong visual unity; the
buying questions (price, rules, how to book) arrive in "camera" order, not in the visitor's.

**B. Your shoot day** (the client's journey). The page follows the visitor from idea to
delivered photos: dream → choose → prepare → shoot → darkroom → delivery → book. Every section
answers the next question a client has, in the order they have it. The 3D is a narrator that
changes scene per chapter.

**C. Your shoot day, told through the camera (recommended).** B's order, A's world: one
continuous 3D camera carries the visitor through their own shoot. Keeps the existing journey
(lens, iris, sensor, roll, rear screen) and gives every real section a place in it.

### C, section by section

| # | Chapter (working title) | Visitor's question | Real content it carries | 3D scene |
| --- | --- | --- | --- | --- |
| 00 | Loading the film | — | — | iris + 36-frame counter (built) |
| 01 | The first encounter | Who is this? | Hero: headline, both CTAs, starting prices | camera wakes in the dark (built) |
| 02 | Behind the viewfinder | Who is Melody, how does she work? | **About** (moves up): introduction, approach, gear | into the eyepiece / lens corridor, her words between the glass (built as "Beyond the glass", gains About) |
| 03 | Choose your world | What can I book, for how much? | **Pricing**: Fes / Studio / Outdoor / Retouch, packages, prices | lens groups pull apart, one per offer (built as Optics, gains full package detail) |
| 04 | Set the dials | What must I do before the shoot? | **Rules**: deposit, schedule, what to bring | the top dials and settings: each rule is one click of a dial (new) |
| 05 | The moment | What happens on the day? | **Process**: the steps of a session | the shutter fires: iris stops down, real EXIF of a real photo (built as Art of light, gains the steps) |
| 06 | Where light becomes memory | — (the emotional beat) | the featured photograph | photon → pixel on the sensor (built) |
| 07 | The darkroom | What does retouching change? | **Retouch story**: before / after pairs | the photo develops in the tray, before slides into after (new) |
| 08 | A thousand worlds | Show me more | **Work**: projects and stories | the roll of frames, focus rack (built) |
| 09 | The fine print | Remaining doubts | **FAQ** | the camera's rear-screen menu: each question a menu row (new) |
| 10 | The next frame | How do I book? | **Contact** + booking form | out of the rear screen, camera at rest beside the CTA (built as Last frame, merges Contact) |

What this changes on the page:

- **Order** follows the visitor: About moves up, Rules before Process, FAQ near the end.
- **No duplicates**: Optics and Pricing become one chapter; Last frame and Contact become one.
- **New 3D scenes**: 3 (dials, darkroom, rear-screen menu); the other 8 extend what exists.
- **Length**: 11 screens of story (each a held frame) instead of 7 + a long flat page.

## Step 1 decided (8 Dec 2026)

1. Story spine: **C**, your shoot day told through one continuous 3D camera.
2. **All 11 chapters**, Rules ("Set the dials") and FAQ ("The fine print") kept separate.
3. Other pages (/sample/, /work/…, /about/) **stay as they are**, joined by the iris transitions.

## Step 2 decided (8 Dec 2026): light through the day

The base stays the approved neutral (greys, Newsreader + Be Vietnam Pro + JetBrains Mono). What
changes along the story is **the light**: one accent colour that moves with the shoot day, used
for UI chrome (rules, rings, focus, active states, the 3D key light), never laid over photos.

| Light | Accent | Chapters | Meaning |
| --- | --- | --- | --- |
| Night | lavender `#C4B5FD` (today's accent) | 00 Loading, 01 First encounter | before the day starts |
| Dawn | `#8FA9D8` | 02 Behind the viewfinder, 03 Choose your world, 04 Set the dials | planning |
| Tungsten | `#E3A857` | 05 The moment, 06 Where light becomes memory | the shoot |
| Safelight | `#C8463A` | 07 The darkroom | retouching |
| Daylight | `#F2EEE6` | 08 A thousand worlds, 09 The fine print, 10 The next frame | delivery, booking |

- The accent eases from one light to the next as the reader crosses a chapter boundary (no
  hard cuts), and the 3D key light takes the same colour.
- Text in an accent colour must pass WCAG AA on its canvas; where it cannot (daylight on a
  light canvas), the accent is used for lines and marks only.
- The colours become `--mel-*` primitives in tokens.css (the token budget is at 634/634, so
  the budget moves by exactly the new primitives).

## Step 3: the flow (proposal)

One direction of travel, as today: into the camera (01 → 06), out through the darkroom and the
roll (07 → 08), back out of the rear screen (09 → 10), ending in the hero's pose mirrored.
Each chapter is **arrival → hold → departure**; the camera barely moves during a hold, so the
words and prices are read standing still.

| From → to | What the visitor sees | Light | Status |
| --- | --- | --- | --- |
| 00 → 01 | the iris opens, the camera wakes: rim → key → fill | night | built |
| 01 → 02 | dolly zoom into the front element; Melody's introduction and approach sit between the glass elements | night → dawn | built, gains About |
| 02 → 03 | the corridor opens: lens groups pull apart, one per offer, each with its packages and prices | dawn | built, gains full Pricing |
| 03 → 04 | groups reassemble; the camera rises over the top plate: mode and shutter dials, each rule is one click of a dial | dawn | new |
| 04 → 05 | the shutter button goes down; back into the lens, the iris stops down; the shoot-day steps sit on the f-stop scale | dawn → tungsten | built, gains Process |
| 05 → 06 | the iris opens: photon → pixel on the sensor, the photograph resolves | tungsten | built |
| 06 → 07 | the photo slides into a developing tray under the safelight; before dissolves into after | tungsten → safelight | new |
| 07 → 08 | the print lifts out and hangs on a line that becomes the roll of projects | safelight → daylight | built (roll), new link |
| 08 → 09 | the roll recedes onto the rear screen, which becomes the camera menu: each FAQ is a menu row | daylight | new |
| 09 → 10 | pull back out of the rear screen; the camera rests beside the booking form | daylight | built, merges Contact |

### Step 3 decided (8 Dec 2026)

1. **Daylight ending**: from 08 on the canvas turns light (`data-photo-theme="light"`,
   eased across the 07 → 08 boundary), so the page goes from night to day.
2. **Soft snap**: native scroll that settles on each chapter's hold (`scroll-snap-type: y
   proximity` on the journey only; never `mandatory`, never wheel hijacking; off with reduced
   motion and while a keyboard user tabs inside a chapter).
3. **Narration**: Claude drafts one Vietnamese line per chapter; nothing ships until the owner
   approves or rewrites it.

### Narration drafts (awaiting owner approval)

| # | Chapter | Draft (VI) | Gloss |
| --- | --- | --- | --- |
| 00 | Loading the film | Ba mươi sáu khung hình. Khung đầu tiên là của bạn. | 36 frames. The first is yours. |
| 01 | The first encounter | Để mỗi khung hình kể nên câu chuyện của bạn. | current headline, unchanged |
| 02 | Behind the viewfinder | Trước khi bấm máy, mình nhìn qua kính ngắm cùng bạn. | Before the shutter, we look through the viewfinder together. |
| 03 | Choose your world | Mỗi thế giới một ống kính. Bạn muốn bước vào đâu? | Every world its own lens. Where do you want to step in? |
| 04 | Set the dials | Chỉnh sẵn mọi thứ, để ngày chụp chỉ còn lại niềm vui. | Set everything beforehand, so the day is only joy. |
| 05 | The moment | Rồi khoảnh khắc đến: ánh sáng, nhân vật, và bạn. | Then the moment: light, character, and you. |
| 06 | Where light becomes memory | Ánh sáng chạm vào cảm biến, và ở lại thành ký ức. | Light touches the sensor and stays as a memory. |
| 07 | The darkroom | Trong phòng tối, mình giữ lại đúng con người bạn. | In the darkroom, I keep you as you are. |
| 08 | A thousand worlds | Mỗi bộ ảnh là một thế giới mình từng cùng ai đó bước vào. | Each set is a world I stepped into with someone. |
| 09 | The fine print | Còn điều gì băn khoăn? Mình trả lời ở đây. | Still wondering? I answer here. |
| 10 | The next frame | Câu chuyện của bạn. Ống kính của mình. Khung hình tiếp theo của chúng ta. | approved 6 Dec |

## Build progress

| Phase | What | Status |
| --- | --- | --- |
| 1 | Light through the day: `--mel-light-*`, `data-story-light` per section, chrome and 3D rim/key take the light | done (9 Dec) |
| 2 | Story order: flat sections slotted between the 3D chapters at the camera's cuts; canvas clipped away from them | done (9 Dec) |
| 3 | Chapters share one number, name and narration (`src/content/story.ts`); About told by 02, Work by the roll; ring follows the story numbers | done (9 Dec) |
| 4 | New 3D scenes: dials (04: the mode dial clicks once per rule), darkroom tray (07: the print develops under the safelight), rear-screen menu (09: FAQ slides over the rear screen; the camera pulls back in a clear band before the last frame) | done (9 Dec) |
| 5 | Daylight ending from 08 (light canvas on roll, band, last frame, contact; the menu and booking card stay dark), soft snap on chapter holds (proximity; off with reduced motion and keyboard focus) | done (9 Dec) |

Order today: Hero (01) · Glass (02) · Optics + Pricing (03) · Dials + Rules (04) · The moment +
Process (05) · Sensor (06) · Darkroom + before/after (07) · Roll (08; the Work grid only when
there are no photos) · FAQ as the rear-screen menu (09) · pull-back band · Last frame + Contact
(10). The About portrait lives only on /about/ (the glass chapter links there); client words
moved into Contact.

Known limits: the commissioned GLB must name its mode dial `mode_dial` for the dial to turn (the
marks step either way); without roll photos the Work grid (08) keeps the dark canvas.

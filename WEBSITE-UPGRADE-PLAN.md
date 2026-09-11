**Melody — whole-website upgrade plan**

Prepared: 10 September 2026. Approved by Melody; implementation updated 11 September 2026. Direction: refined dark editorial, with photography, blue-violet light and a clear booking guide.

**Implementation status**

| Phase                  | Delivered                                                                                                                                                                                                   | Remaining                                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 1 — Foundation         | Eight section components, shared framing and design tokens; consolidated CSS with confirmed unused selectors removed; desktop/mobile baseline screenshots.                                                  | Baseline measurements were taken on the dev server, so they are not a production performance comparison.                          |
| 2 — Credibility        | Confirmed TP. Hồ Chí Minh; image ordering, credits, focal points, hero composition, profile, optional project stories and client quotes.                                                                    | Real hero, portrait and portfolio photographs; authentic project/quote content. Empty content is not fabricated or displayed.     |
| 3 — Booking journey    | Six package/person choices flow into the brief; optional location; comparison table; shareable rules; interactive checklist; client/photographer responsibilities; related FAQ terms; `/guide/` print page. | Content maintenance as prices and policies change.                                                                                |
| 4 — Responsive/detail  | Mobile header, current-section tracking, optical frames and registration marks, calmer typography, viewport layouts that expand for long content, persistent motion preference.                             | Review again with the final real photographs.                                                                                     |
| 5 — Verification       | Type checks, unit tests, visual/motion/gallery/booking regressions, production CSP/metadata checks, axe checks and PDF review.                                                                              | Physical iOS/Android testing and field performance after launch; lab checks do not replace these.                                 |
| 6 — Launch preparation | Favicon, shared page metadata, conditional canonical/sitemap/robots, visible owner microdata, owner editing guide.                                                                                          | Domain remains intentionally blank. Public cover image, effective date and any availability/travel statement await owner content. |

Implementation details and owner instructions: [README.md](README.md), [OWNER-GUIDE.md](OWNER-GUIDE.md). The approved scope below remains the reference; this status table records which parts are implemented and which depend on real public content.

The intended journey is: understand Melody's style, compare packages, understand the terms, prepare a useful booking enquiry. Success means visitors can complete these tasks comfortably on a phone or desktop.

**Current foundation**

GhostFibers, Dynamic Island navigation, mobile pricing selection, searchable rules, FAQ topics, a booking-message builder, gallery filtering/lightbox, and the owner/technology footer already exist. Upgrade these features through the phases below.

At approval, the gaps were empty photo folders, broad location text, missing real project stories and customer feedback, incomplete launch metadata, and overlapping CSS layers. Location, component structure and launch configuration have now been addressed. The booking flow prepares a message for Facebook/Instagram; it does not reserve a date.

**Design constraints**

- Keep the agreed dark editorial identity and the reference GhostFibers appearance.
- Use flex and a viewport-based minimum height for section composition. Collapsed sections should fit ordinary laptop and phone viewports; expanded content, larger text and very short screens must remain readable through natural scrolling.
- Keep all pricing and policy values tied to the existing content files. Editorial summaries must retain their meaning.
- Use photography, aperture details, frame borders, restrained glass and typographic hierarchy as a consistent visual vocabulary.
- Treat the animation setting as a visitor comfort preference. Keep useful content available while the decorative background loads or is unavailable.

**Section-by-section scope**

| Area                    | Upgrade                                                                                                                                                                                                                      | Intended result                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Header / Dynamic Island | Refine the compact state, current-section indicator, keyboard behavior and booking CTA. Include an accessible motion preference in the menu.                                                                                 | Visitors know their position and can reach any chapter or contact quickly. |
| Hero                    | Add one strong real photograph, a sharper service introduction, confirmed city/coverage and two clear actions: compare packages and see photographs. Adapt the existing guide card into a small editorial photo composition. | The first screen communicates both the service and its visual style.       |
| Pricing                 | Make duration, people, retouched images, included JPGs and excluded costs consistently comparable. Carry both package and solo/couple selection into the existing booking brief.                                             | Visitors can distinguish packages and understand the quoted scope.         |
| Rules                   | Add a compact topic index and copyable links to each rule group. Separate essential summaries from full terms. Add an owner-confirmed effective date and print styles. Preserve search and the centered reading panel.       | Clients can find, share and retain a specific answer.                      |
| Preparation / process   | Enhance the current five-step timeline with clear client/photographer responsibilities. Add a tickable preparation checklist and a useful print layout.                                                                      | Visitors know what to prepare and what happens next.                       |
| Portfolio               | Curate 6–12 real photographs with intentional ordering, useful captions, credits and focal points. Refine filters, lightbox controls and mobile browsing.                                                                    | The work provides credible evidence of quality.                            |
| Project story           | Add one optional real case study: reference or brief, approach, final photographs and what the client received. Use an expandable story or a dedicated project page.                                                         | Visitors understand how a concept becomes a finished shoot.                |
| Behind the Lens         | Add a real portrait, a short first-person introduction, confirmed base location and concrete working practices.                                                                                                              | The photographer feels approachable and identifiable.                      |
| FAQ / feedback          | Review the current questions for duplication with rules, link answers to relevant terms, and keep topic groups. Add 2–3 authentic attributed testimonials when available.                                                    | Common uncertainties are resolved with specific information.               |
| Booking / contact       | Improve the existing brief with clearer package selection, optional date/location/concept, validation and copy feedback. Explain the next step after sending an enquiry.                                                     | Melody receives a more complete message with less repeated clarification.  |
| Footer                  | Refine owner, social/contact links, credits, tech stack and copyright. Add links to the printable guide and any relevant public information pages.                                                                           | Visitors can verify ownership and find supporting information.             |

**Execution sequence**

1. **P0 — Establish the baseline and design system.** Capture the existing desktop/mobile states and record initial transfer sizes and performance. Define one set of color, typography, spacing, radius and motion tokens. Build shared section, card, button, field, accordion and image-frame styles. Consolidate the three CSS layers incrementally, using screenshots to catch regressions. Extract large page sections from `index.astro` into focused Astro components. Deliver a stable component foundation before adding more decoration.

2. **P0 — Add the content that establishes credibility.** Prepare the real hero image, photographer portrait and portfolio selection. Confirm captions, credits, base city, service coverage and the public photographer introduction. Improve the hero, portfolio and Behind the Lens together so they feel like one visual story. Reserve layout dimensions while image assets are prepared. Completion requires actual approved photographs in the final presentation.

3. **P1 — Improve the complete booking journey.** Refine pricing comparison and carry the selected package and number of people into contact. Improve rule navigation and introduce the printable guide/checklist. Refine the timeline and FAQ links. Test a first-time visitor journey from a hero CTA through a package, a policy question and a prepared enquiry. Keep the existing enquiry model as the default scope; a live calendar or direct submission would be a separate product increment with its own availability and backend requirements.

4. **P1 — Finish responsive behavior and visual detail.** Apply consistent photo frames, aperture ornaments, subtle separators and meaningful hover/focus states. Tune GhostFibers contrast across bright and dark animation frames. Review the Dynamic Island and every open/closed section at phone, tablet and desktop widths. Refine typography before reducing spacing to meet the viewport target. Add the motion preference and verify that user settings persist if persistence is implemented.

5. **P1 — Verify accessibility and performance.** Test keyboard navigation, dialog focus, visible focus indicators, form labels, readable contrast, text zoom, landscape layouts and reduced motion. Use 44px control height as a project touch-comfort target; also review target sizing and spacing against the applicable [WCAG 2.2 guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum). Check that heading/text protection does not interfere with normal navigation, sharing or copying booking information. Audit imported dependencies, remove confirmed unused assets/styles, retain static content rendering and defer decorative JavaScript. Resize/compress real photographs through the existing [Astro image pipeline](https://docs.astro.build/en/reference/modules/astro-assets/), with appropriate responsive sources and reserved dimensions. Profile the animated background on an actual phone as well as in automated tests.

6. **P2 — Prepare launch and ongoing maintenance.** Once the public domain is confirmed, configure the site URL, canonical links, social preview photograph, favicon, sitemap and robots sitemap reference. Review metadata and link previews for each public page. Add structured data only where it matches the confirmed visible business information and the relevant [Google requirements](https://developers.google.com/search/docs/appearance/structured-data/local-business). Document how the owner updates prices, terms, photographs and availability. If measurement is wanted, define package-selection, message-copy and contact-link events; record no message contents. Treat these as enquiry indicators, not confirmed bookings. A confirmed-booking metric needs a reliable source from the owner's actual booking process.

Phases 1 and 2 can progress alongside each other. Phases 3 and 4 build on the shared components. Accessibility and performance checks accompany every phase; phase 5 is the final comprehensive pass. Phase 6 depends on final domain and public business details.

**Components to introduce or refine**

| Component                             | Purpose                                                             | Main location                                                       |
| ------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `SectionShell` / `EditorialFrame`     | Shared viewport composition and photographic framing                | `src/components/`, `src/styles/`                                    |
| Existing `Header`                     | Dynamic Island, chapter state, booking access and motion preference | `src/components/Header.astro`, `src/scripts/header.ts`              |
| Existing `PricingOverview`            | Consistent comparison and package handoff                           | `src/components/PricingOverview.tsx`, `src/content/pricing.ts`      |
| `PolicyIndex` / print styles          | Shareable rule navigation and a readable printed guide              | `src/scripts/rules-guide.ts`, `src/styles/guide.css`                |
| `PreparationChecklist`                | Track preparation tasks without losing their explanatory text       | `src/components/`, `src/content/rules.ts`                           |
| Existing gallery / `ProjectStory`     | Real selected work and one detailed project                         | `src/components/Gallery.astro`, `src/content/photos.ts`             |
| `PhotographerProfile` / `ClientQuote` | Genuine personal context and customer evidence                      | `src/components/`, `src/content/`                                   |
| Existing `BookingBrief`               | Carry selections, prepare the message and explain the next step     | `src/components/BookingBrief.astro`, `src/scripts/booking-brief.ts` |
| Existing `GhostFibers`                | Preserve the visual identity with predictable runtime cost          | `src/components/backgrounds/`, `src/scripts/background.ts`          |

Implement primarily in Astro; use React where the interaction benefits from it. Reuse working components throughout the redesign.

**Acceptance criteria**

- All navigation targets, price choices, rule links, filters and contact actions work by pointer and keyboard.
- Common desktop/phone collapsed sections fit the available viewport. Long expanded terms and zoomed content remain fully accessible; there is no forced scroll snapping or nested reading scrollbar.
- Opening another rule keeps the selected heading visible. Sticky introductions stay within their own section and disable when the panel is too tall.
- Prices and deliverables match the source content; the booking message matches the chosen package and number of people.
- Real images have suitable alternative text, captions, responsive sizes and stable layout dimensions. The photographer confirms their intended use and public credits.
- GhostFibers uses one canvas, honors motion preferences, pauses when hidden, and falls back gracefully. Existing frame and pixel budgets remain regression checks.
- Target good Core Web Vitals at the 75th percentile separately for mobile and desktop: LCP at most 2.5 seconds, INP at most 200 milliseconds, CLS at most 0.1. These are future field-performance targets, not measured results for this site. Use lab measurements during implementation and field measurements once available. [Web Vitals guidance](https://web.dev/articles/vitals)
- `pnpm check`, `pnpm test`, `pnpm build` and the relevant visual, motion, guide, gallery and production checks pass. Run device/browser smoke checks including Safari/iOS, Android Chrome and desktop keyboard navigation.
- Owner editing instructions, final content and public metadata are ready before launch.

**Inputs needed from Melody**

Still needed: the preferred hero photograph, a real portrait, 6–12 selected photographs with captions/credits, any revised photographer introduction and travel coverage. City is confirmed as TP. Hồ Chí Minh; domain is intentionally blank. Testimonials and a case study can follow when authentic material is available. The photographer should confirm any effective date, availability statement or new factual service claim before publication.

The code implementation is ready for those content additions. A real photographic identity and final launch verification remain dependent on the assets, domain and device checks listed above.

# Melody: a more professional booking guide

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

- `src/styles/site.css`, `tokens.css`, `components.css`: consolidated layout and component styling.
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

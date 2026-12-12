# 追番管理器 · Design system

Date: 2026-12-12. Platform: responsive desktop-first web library.

## Direction

A quiet, cinematic personal library, not an analytics dashboard. Posters and titles lead. Deep midnight surfaces, cyan interaction accents, restrained violet and amber status cues. Existing seven DaisyUI themes remain first-class: all shared surfaces and foregrounds use semantic `--color-*` tokens.

## Information architecture

- Persistent 240 px sidebar, collapsible to 56 px. Library, animation categories, screen categories, collections, and utilities have distinct groups. On screens at or below 768 px it becomes a dismissible drawer.
- A compact top bar provides always-visible title search, keyboard shortcut, plot search, service status, account, theme, and settings.
- On small screens the original service-status and online/offline controls move into the navigation drawer. They remain fully usable and return to their desktop positions on resize; state is never duplicated.
- A contextual library heading contains the primary Add action, secondary batch Add, and a native popover for infrequent maintenance tools.
- Status filters double as counters, rather than duplicate dashboard tiles. A single toolbar contains the result count, sort, selection, and density controls.
- Poster cards expose a separate progress button to touch and keyboard users. Clicking the poster/title edits; right-click still opens episode details.
- Missing/loading/failed covers use six original night-scene placeholders in `public/cover-art.webp`, chosen by a stable ID hash. They are presentation-only, never saved as a work's cover. Real images render above them unchanged; no repeated branding on cards.
- First-use empty state uses an original night illustration and one primary Add action. Filtered-empty state offers a clear reset. No invented library data or fictitious activity.

## Tokens

- Typography: system UI / Inter / PingFang SC / Microsoft YaHei; 13 px utility, 14 px body, 15 px card titles, 28–32 px page heading. Numeric values use tabular figures.
- Spacing: 4, 8, 12, 16, 20, 24, 32, 40 px. Content padding 32 px desktop, 16 px mobile. Grid gaps 20 px desktop, 12 px mobile.
- Surfaces: base-100 canvas and sidebar, base-200 cards and controls, base-300 borders. Text uses base-content; muted foregrounds preserve readability. Default primary remains cyan, all alternate themes retain their own tokens.
- Radii: 8 px fields, 10–12 px cards, 14 px popovers, 18 px dialogs. Pill shapes limited to status/counters.
- Shadows: subtle static panel shadow, stronger elevated popup shadow. No luminous borders around every element, no background blur on scroll containers.
- Icons: existing outline SVG language, consistent 18–20 px strokes; no emoji as functional icons. Inline SVG symbols are decorative and `aria-hidden`.

## States and accessibility

- All controls have discernible names, visible keyboard focus, a minimum 36 px target on desktop and 40 px on touch layouts. Disabled controls remain legible and show no hover/press effects.
- Selected navigation and status filters use fill, foreground, and `aria-pressed`/`aria-current`, not color alone. Batch mode displays selection count and clear exit.
- Search remains usable during loading, blank searches show the full current context, Escape dismisses the topmost transient UI before lower layers. Ctrl/Command K focuses title search.
- Native auto popover handles tools light dismissal and focus navigation; custom theme/drawer layers close on Escape and restore invoking focus. Dialogs reuse the proven AnimeMotion lifecycle and opaque surfaces.
- Skeleton-free initialization: the library region declares loading and then exposes the actual empty/populated state. Backend failure has a textual retry control; AI loading/error/disabled states retain existing feedback.
- Test 1440/1280 desktop, tablet, and 390/360 px mobile; no horizontal document overflow, clipped actions, or overlapping dialog labels. All seven themes and reduced motion must remain usable.
- Keep batch Add reachable from 320 px upward. Small-screen dialogs opened from the drawer sit above it: Escape dismisses the dialog first and restores its drawer trigger; the next Escape closes the drawer. Tab and search shortcuts never move focus behind an active dialog.
- Secondary dialog labels and source/episode controls use semantic readable foregrounds rather than reduced ancestor opacity or accent-only text. Source import/export actions become a two-column group with a full-width selection control on narrow screens.

## Motion

The existing [MOTION.md](MOTION.md) remains authoritative. No decorative autoplay, new animation dependency, or scroll hijacking. Preserve keyed card DOM, capped viewport stagger, fine-pointer tilt, interruption-safe dialogs, and reduced-motion final states.

Dialog panels and their ancestors stay fully opaque throughout opening and closing; animate only the backdrop's background color and panel translation. Grid reconciliation compares original keyed templates before DOM parsing, reuses unchanged cards, and parses changed cards in one batch. A weak per-item markup cache is invalidated by visible data changes, not filtering or sort order. Selection and episode controls retain their in-place feedback.

## Reuse and references

Keep the existing MIT-licensed Tailwind CSS 4 and DaisyUI 5. Use native HTML popovers, CSS and the current motion/cover utilities. No framework migration or extra UI library is needed.

- [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill): hierarchy, touch targets, typography, contrast, and state coverage.
- [DaisyUI dropdown](https://daisyui.com/components/dropdown/) and [MDN popover](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/popover): native dismissal and keyboard behavior.
- [WHATWG #10442](https://github.com/whatwg/html/issues/10442), [Open UI #1147](https://github.com/openui/open-ui/issues/1147): explicit invoker relationships and Escape propagation.

No cloud, authentication, storage-key, import/export, or API protocol changes are part of the visual redesign.

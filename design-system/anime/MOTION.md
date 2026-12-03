# Anime interaction and motion system

Date: 2026-12-03. Scope: motion enhancement, not a visual redesign.

## Intent and existing system
Preserve the current HTML/vanilla JavaScript, Tailwind/DaisyUI themes, layout, typography, radii, spacing and semantic `--color-*` tokens. Existing theme references remain `DESIGN_*.md` and `src/input.css`. Add a consistent, polished interaction layer without changing tracking, authentication, cloud sync, AI, or backend behavior.

The user accepted direct implementation of staggered cards, subtle 3D hover and glow, smooth filtering/sorting, animated dialog opening/closing, press feedback, and reduced-motion support.

## Motion rules
- Micro feedback: 120–180 ms; hover: 220–280 ms; entrances/layout: 300–420 ms; exits: 160–200 ms. Decelerate on entry and accelerate on exit.
- Card entrances use a bounded stagger (maximum 180 ms), not an index-based delay that grows with library size. Animate only cards near the viewport.
- Sorting/filtering maintains spatial continuity for retained cards, and never makes already-visible cards flash or waits to apply data changes.
- Hover: gentle lift and at most 3 degrees of pointer tilt, theme-colored soft highlight, modest cover scale. Fine pointers only. No endless animation or scroll hijacking.
- Shared dialog presentation preserves existing synchronous state cleanup. Reopening during exit cancels stale hiding; closing finishes with no invisible click-blocking overlay. Preserve focus, visible keyboard focus, and keyboard dismissal.
- Respect `prefers-reduced-motion` initially and when it changes. Remove decorative spatial animations and render usable final states immediately; disabled controls never receive press/hover effects.
- Prefer compositor-friendly transform and opacity. No permanent `will-change` on all cards, global pointer loops, animated blur, or dependency migration.

## Approach and reuse
Use existing CSS and native Web Animations API. This project has no animation library; this scope does not justify adding one. Motion was evaluated as the preferred animation library but not installed; its performance guidance informs transform/opacity choices. CSS alone covers feedback but not interruptible keyed layout/dialog lifecycles.

Primary references consulted 2026-12-03:
- UI UX Pro Max: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/src/ui-ux-pro-max/templates/base/quick-reference.md
- Motion performance: https://motion.dev/docs/performance
- Native Web Animations API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API

## Acceptance
Existing tests pass. Browser checks cover populated and empty lists, search/filter/sort, compact mode, hover/press/focus, dialog open-close-reopen and Escape, all existing themes, desktop and current mobile breakpoint, and reduced motion. Measure a representative 120-card filter/sort workload against baseline; report observations rather than promise a frame rate. External AI/cloud/media services are outside motion acceptance; use isolated browser fixtures, never real user data.

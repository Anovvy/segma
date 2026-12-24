# ADR 0008 — Lemonade-Inspired Adaptive UI System, S-Parcel Logo & OSM iD Palette

## Status & Date
- **Status:** Accepted (Locked)
- **Date:** 2026-12-22
- **Related Docs:** [01-core-editor-and-debranding.md](../specs/01-core-editor-and-debranding.md), [02-magic-wand-and-openset.md](../specs/02-magic-wand-and-openset.md), [06-ui-design-system-and-branding.md](../specs/06-ui-design-system-and-branding.md)

## Context
Segma needs a crisp Light/Dark UI system for `#segma-container` and `UiSegmaToolbar.js` that differentiates Segma from Rapid, keeps aerial imagery unobstructed (`< 12%` toolbar height), matches OSM iD landuse colors, avoids dual-implementation overhead from experimental HTML attributes, and meets WCAG contrast and forced-colors standards.

## Decision
1. Build a zero-framework CSS custom-property design system in `frontend/src/segma/segma.css` using `color-scheme: light dark` (+ manual `[data-theme]` toggle), **self-hosted subsetted WOFF2** `Merriweather` (`400`) & `Lato` (`400`/`700`, `tabular-nums`) with system fallbacks.
2. Lock 4-color brand palette (`#03A791`, `#027A6A` via `color-mix(in oklab, #03A791 78%, #000000)`, `#81E7AF`, `#E9F5BE`, `#F1BA88`) and inline **Monoline "S-Parcel" SVG** logo; track **4 visual branding assets** in `docs/assets/branding/` via Git LFS (exclude raw palette swatch via `.gitignore`).
3. Align 6-class canvas fills to `openstreetmap/iD` (`25_areas.css`, `0.30` alpha, dashed stroke on `landuse=aquaculture` `#45C4B0`).
4. Ship **single standard accessibility paths**: `role="toolbar"` with JS **roving-`tabindex`**, `aria-pressed`, **`.segma-tooltip`** (`aria-describedby`), non-color 3-Zone cues, `prefers-reduced-motion`, and `forced-colors: active` borders.

## Rejected Alternatives
1. **Heavy third-party UI libraries (Tailwind/MUI/Chakra):** Rejected to keep `esbuild` bundles small and prevent style collisions.
2. **Dual experimental `focusgroup` / `popover="hint"` + JS fallbacks:** Rejected as redundant maintenance overhead.
3. **External Google Fonts CDN:** Rejected for offline resilience, CSP simplicity, and avoiding CLS.

## Consequences
- **Positive:** Distinctive Lemonade-inspired aesthetic, zero CSS runtime bloat, WCAG AA contrast, single reliable accessibility codepath.
- **Negative:** Requires bundling subsetted WOFF2 fonts and maintaining explicit CSS tokens.

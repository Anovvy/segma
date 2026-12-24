# Spec 06 — Adaptive Light/Dark UI Design System, Monoline S-Parcel Logo & OSM iD Palette

## 1. Scope

Covers `frontend/src/segma/segma.css`, `frontend/src/segma/UiSegmaToolbar.js`, and `#segma-container` visual design, typography, Light/Dark color tokens, fixed 4-color brand palette, OSM iD 6-class canvas palette, inline Monoline S-Parcel SVG logo, motion, and accessibility invariants.

## 2. Normative Contracts

### 2.1. Compliance & Viewport Budget
- All selectors, CSS custom properties, and containers **MUST** use `#segma-container`, `.segma-*`, and `--segma-*` with **0 emojis** and **0** brand-identifier hits.
- Floating toolbar (`UiSegmaToolbar.js`) **MUST** occupy **`< 12%` of the viewport height**.

### 2.2. Typography (Self-Hosted WOFF2) & Adaptive Light/Dark Tokens
`#segma-container` **MUST** declare `color-scheme: light dark;` supporting `@media (prefers-color-scheme: dark)` plus manual `[data-theme="light"|"dark"]`.
- **Headings & `"Segma"` Wordmark:** `Merriweather` `400` (`line-height: 1.3; text-wrap: balance;`, self-hosted WOFF2, fallback `Georgia, serif`).
- **Body, CTAs & Metrics:** `Lato` `400`/`700` (self-hosted WOFF2, fallback `system-ui, sans-serif`; bold uppercase CTAs; `font-variant-numeric: tabular-nums;` for area/node/confidence numbers).

| Token | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--segma-surface` | `#FFFFFF` | `#1E1E1E` | Primary floating cards, Review Card, toolbar |
| `--segma-subsurface` | `#F7F7F7` | `#262626` | Secondary inputs, slider track well, hover rows |
| `--segma-shell` | `#FFFFFF` | `#161616` | Outer shell / sidebar frame |
| `--segma-border` | `#ECECEC` | `#323232` | `1px` crisp structural borders |
| `--segma-text` | `#4A4A4A` | `#F3F4F6` | Primary readable text |
| `--segma-muted` | `#6B7280` | `#B7B7B7` | Captions, hints, Zone Red tooltip |
| `--segma-logo-stroke` | `#4A4A4A` | `#ECECEC` | Outer monoline stroke of S-Parcel SVG |

### 2.3. Fixed 4-Color Brand Palette & OSM iD 6-Class Canvas Palette
- **Brand Palette:** `--segma-brand-teal: #03A791` (active Wand `[M]`, primary `ADOPT [A]`/`Zoom Out & Scan` CTA, active card `1px` border, range accent, shadow `0 11px 17px -12px #03A791`); `--segma-brand-teal-ink: color-mix(in oklab, #03A791 78%, #000000)` (`#027A6A` Light / `#81E7AF` Dark); `--segma-brand-mint: #81E7AF` (inner S-Parcel facet, active SVG icons); `--segma-brand-lime: #E9F5BE` (`999px` pill bg for Trust & Sandbox badges); `--segma-brand-peach: #F1BA88` (bottom logo node, Zone Yellow `?`, `edge_touched` v2 highlight).
- **Canvas 6-Class Palette (`openstreetmap/iD` `25_areas.css`, `0.30` alpha):**
  - `landuse=residential`: `#C4BD19` / `rgba(196, 189, 25, 0.30)` (solid)
  - `landuse=farmland`: `#BFE83F` / `rgba(191, 232, 63, 0.30)` (solid)
  - `landuse=industrial`: `#E4A4F5` / `rgba(228, 164, 245, 0.30)` (solid)
  - `natural=wood`: `#8CD05F` / `rgba(140, 208, 95, 0.30)` (solid)
  - `natural=water`: `#77D3DE` / `rgba(119, 211, 222, 0.30)` (solid)
  - `landuse=aquaculture`: `#45C4B0` / `rgba(69, 196, 176, 0.30)` (**dashed `stroke-dasharray`**)

### 2.4. Logo, Components, Motion & Single Standard Accessibility
- Inline **Angular Triangulated Monoline "S-Parcel" SVG** (`var(--segma-logo-stroke)`, inner facet `#81E7AF`, top node `#03A791`, bottom node `#F1BA88`). `docs/assets/branding/` stores the **4 approved LFS visual assets** (light/dark icons & hero banners; raw palette swatch gitignored).
- Geometry & motion: `5px` CTA corners (hover lift `translateY(-2px)`), `8px` floating cards (active card `1px solid #03A791` + glow), `5px` checkboxes with `2px` white rounded SVG checkmark (`Q` Ortho, `Free SAM Override`), `999px` pills (`250ms ease` slide-up `translateY(10px) -> 0`), glowing monochrome icons on hover/active.
- Accessibility: `role="toolbar"` with standard JS **roving-`tabindex`**, `aria-pressed` on toggles, lightweight **`.segma-tooltip`** (`aria-describedby`), and explicit non-color 3-Zone cues (solid + pill for Green, dashed + `?` for Yellow, suppressed preview + text tooltip for Red).

## 3. Edge Cases & Error Handling

- **Reduced Motion (`@media (prefers-reduced-motion: reduce)`):** All transitions, slide-ups, hover lifts, and icon glows **MUST** disable gracefully.
- **High Contrast (`@media (forced-colors: active)`):** All `.segma-*` cards, pills, checkboxes, and buttons **MUST** render explicit `1px solid CanvasText` / `Highlight` borders so boundaries never vanish.
- **Small Viewports / Narrow Screens:** Toolbar controls wrap cleanly without exceeding `12%` viewport height on desktop breakpoints or obscuring `Scan [S]`.
- **Webfont Load Failure:** Clean fallback stacks (`Georgia, serif` and `system-ui, sans-serif`) prevent invisible text (FOIT) and minimize layout shift.

## 4. Acceptance Criteria

- [ ] Light and Dark token sets pass WCAG AA contrast for small text (`#027A6A` on `#FFFFFF`/`#E9F5BE`; `#81E7AF` on Dark surfaces).
- [ ] Toolbar height measures `< 12%` of desktop viewport height (`1280x720` / `1440x900`).
- [ ] All 6 canvas colors match `25_areas.css` at `0.30` alpha with dashed stroke on `landuse=aquaculture`.
- [ ] Keyboard arrow navigation works via roving-`tabindex`, toggles expose `aria-pressed`, and both `prefers-reduced-motion` and `forced-colors: active` rules pass automated checks.

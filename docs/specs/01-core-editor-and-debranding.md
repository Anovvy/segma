# Spec 01 — Core Editor Fork, De-Branding & OSM Sandbox Safety

## 1. Scope

Covers `frontend/src/index.html`, `frontend/src/auth.html`, `frontend/src/core/`, `frontend/scripts/build.mjs`, `THIRD_PARTY_LICENSES.md`, and CI Brand Hygiene enforcement.

## 2. Normative Contracts

### 2.1. Rapid ISC Fork & Stripped Modules
1. The core fork **MUST** retain only OSM editing primitives: `SegmaSystem` lifecycle, spatial `Graph` + `rbush` index, atomic `History` stack, OSM API v0.6 XML serializer/uploader, OAuth2 PKCE flow, tile layer & background offset manager, and `@openstreetmap/id-tagging-schema`.
2. **Owner PR-Size Exception:** `PR-1.3` and `PR-1.4` are explicitly authorized by the Project Owner to exceed `3,000` lines changed to keep forked OSM modules clean and intact.
3. The fork **MUST** strip `MapWithAI`, `EsriRapidService`, `Overture`, `MetaWayback`, Rapid splash screens, brand logos, promotional links, and external Meta telemetry endpoints.
4. `frontend/scripts/build.mjs` (`esbuild`) **MUST** output cleanly to gitignored `frontend/dist/segma.js` and `frontend/dist/segma.css`.

### 2.2. Mandatory De-Branding & Scoped CI Brand Hygiene Guard

| Legacy / Upstream Identifier | Required Segma Identifier | Scope |
| :--- | :--- | :--- |
| `RapidSystem` | `SegmaSystem` | Core editor bootstrap class |
| `rapid.js` / `rapid.css` | `segma.js` / `segma.css` | Built frontend bundles |
| `#id-container` / `.rapid-*` | `#segma-container` / `.segma-*` | `index.html`, CSS, UI selectors |
| `created_by=Rapid ...` | `created_by=Segma 1.0.0` | OSM Changeset metadata tag |
| Container / service names | `segma-db`, `segma-api`, `segma-web` | `docker-compose.yml` & runtime |

- Original Rapid/iD ISC attribution **MUST** reside quietly in root `THIRD_PARTY_LICENSES.md` and **MUST NOT** appear in UI splash screens or headers.
- CI **MUST** run a case-insensitive regex across `frontend/src/` and `backend/app/`:
  `(RapidSystem|rapid\.js|rapid\.css|\.rapid-|#rapid-|MapWithAI|EsriRapid|Overture|MetaWayback|LandAssist)`
  and fail on any match (`> 0` hits). Ordinary English words (e.g., `"rapidly"`) **MUST NOT** trigger false positives.

### 2.3. OAuth2 PKCE, Backend Session & OSM Sandbox Guard
1. `frontend/src/auth.html` **MUST** complete OAuth2 Authorization Code + PKCE callback and pass tokens via `window.opener` / same-origin storage. Secrets **MUST NOT** be hardcoded or logged.
2. After OSM login, the frontend **MUST** exchange the OSM access token once via `POST /v1/auth/session` for a short-lived Segma Session JWT (`user_hash`); raw OSM tokens **MUST NOT** accompany `/v1/feedback`.
3. During local dev and Canary, `OSM_API_BASE_URL` **MUST** point to `https://master.apis.dev.openstreetmap.org`. Writes to `https://api.openstreetmap.org` / `www.openstreetmap.org` **MUST** be blocked unless `SEGMA_ALLOW_LIVE_OSM=true`.
4. Every changeset **MUST** include `created_by=Segma 1.0.0` and capture returned `osm_changeset_id`.

### 2.4. Atomic `History`, Queued Feedback, Localization & Visual System
1. `Adopt [A]`, `actionReplaceGeometry`, `actionMergeAdjacent`, and Smart Donut commits **MUST** execute locally via `History` as one atomic transaction (never auto-upload on `Adopt [A]`).
2. `accepted`/`modified` feedback **MUST** flush to `POST /v1/feedback` only after OSM changeset upload returns `osm_changeset_id`; `rejected` events **MAY** post immediately.
3. Default UI strings **MUST** be English (optional `id` translations via OSM i18n). Styling and `< 12%` toolbar budget **MUST** conform to [06-ui-design-system-and-branding.md](06-ui-design-system-and-branding.md).

## 3. Edge Cases & Error Handling

- **Blank WebGL Frame Read:** Because Rapid uses PixiJS WebGL, raw `canvas.toBlob()` can return black frames. The renderer wrapper **MUST** expose synchronous `extractViewportFrame()` using PixiJS `renderer.extract` (without globally enabling `preserveDrawingBuffer: true`) and automatically fall back to Offscreen Raw Tile Stitcher (`/v1/tile-proxy`) on extraction failure or taint.
- **Undo Before Upload:** Pressing `Ctrl+Z` immediately after `Adopt [A]`, `Upgrade`, or `Merge` **MUST** revert all nodes/ways/cloned nodes/relations in one step AND drop the queued feedback entry before upload, returning to `HoverActive` with zero orphaned nodes.
- **Accidental Production OSM Target:** If `SEGMA_ALLOW_LIVE_OSM=false` and a write request targets `openstreetmap.org`, the OSM API client **MUST** throw an explicit client-side guard error before any HTTP call leaves the browser.

## 4. Acceptance Criteria

- [ ] `esbuild` outputs `dist/segma.js` & `dist/segma.css` with zero errors.
- [ ] Scoped Brand Hygiene Guard reports `0` hits across `frontend/src/` and `backend/app/` without false-positiving on `"rapidly"`.
- [ ] `extractViewportFrame()` returns non-black pixel data on PixiJS scenes or seamlessly triggers Offscreen fallback.
- [ ] `POST /v1/auth/session` mints Session JWT without sending raw OSM tokens on `/v1/feedback`.
- [ ] Runtime write-guard blocks changeset uploads to `openstreetmap.org` when `SEGMA_ALLOW_LIVE_OSM=false`.
- [ ] Single `Ctrl+Z` atomically reverts any Segma graph mutation and removes its queued feedback item.

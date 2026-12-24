# Spec 03 — 5-Stage Cartographic Generalization & Official OSM Topology Rules

## 1. Scope

Covers `frontend/src/segma/CartoGeneralizer.js`, `frontend/src/segma/actionReplaceGeometry.js`, `frontend/src/segma/actionMergeAdjacent.js`, declarative Smart Donut rules, and `edge_touched` v2 merge rules. *(Topological `Auto-Clip` corridor subtraction is deferred to `v1.1+`.)*

## 2. Normative Contracts

### 2.1. Streamlined 5-Stage `CartoGeneralizer.js` Pipeline
**MUST** execute **only** on `DraftLocked`, `Tab`, `Q`, or `Smoothness` slider changes—**NEVER** on `mousemove`.

| Stage | Control Tier | Normative Rules & Safety Clamps |
| :--- | :--- | :--- |
| **1. Multi-Scale Mask (`Tab`)** | User (`Tab`) + Bandit Default | Cycles `1` (Micro) -> `2` (Meso) -> `3` (Macro). Default `3` for `wood`, `farmland`, `residential`. |
| **2. Raster Mask Closing (`< 2 ms`)** | Bandit RL + Hard Clamp | 2D morphological dilation then erosion directly in **raster mask space** (`0–8 px` equivalent) before Marching Squares. |
| **3. Marching Squares** | Hardcoded Guardrail | Closed polygon contour (`>= 4` pts, first == last), RFC 7946 Right-Hand Rule (CCW outer, CW inner). |
| **4. Douglas-Peucker Simplification** | `Smoothness` Slider + Bandit Init | Clamped `0.5 m – 12.0 m`; hard cap `<= 300` outer vertices (`< 1,900` total nodes). |
| **5. Right-Angle Ortho (`Q`)** | Bandit Default + User Toggle | Snaps `80–100 deg` corners to `90 deg`. Default ON: `industrial`, `aquaculture`; default OFF: `residential`, `wood`, `water`, `farmland`. |

### 2.2. Declarative OSM Wiki Smart Donut Rules (`type=multipolygon`)
1. **No Node Duplication:** **MUST** create/update a `type=multipolygon` relation (`role=outer` for AI way) and register exact existing OSM `Way` IDs directly as `role=inner`, up to `MAX_AUTO_INNER = 8`.
2. **Minimum Area:** Enclosed eligible ways **MUST** be `>= 1,000 m^2`, **except** `place=island|islet` closed ways inside `natural=water` (always `role=inner`). Ignore node-only `place=island` points.
3. **6-Class Reference:**
   - `landuse=residential`: hollow other `landuse=*`, `natural=water|wood`, `amenity=school|university|hospital|grave_yard`, `leisure=park|stadium`; keep `building=*`, small `pitch`/`parking`, residential streets.
   - `landuse=farmland`: hollow `residential`, `industrial`, `natural=water|wood`; keep farm `building=*`, linear `waterway=*`.
   - `landuse=industrial`: hollow `natural=water|wood`, enclosed `residential`; keep `building=industrial`, truck `amenity=parking`.
   - `natural=wood`: hollow `farmland`/`residential`/`industrial`, `natural=water`, large `wetland`; keep trails, `waterway=stream`.
   - `natural=water`: hollow closed land islands (`place=island|islet`, `wood`, `residential`, `farmland`); keep `bridge=yes`, `man_made=pier`.
   - `landuse=aquaculture`: hollow `natural=wood`, `residential`, `natural=water`; keep pond huts (`building=*`), linear dikes.

### 2.3. `actionReplaceGeometry.js` (Triggered at `IoU > 0.40`)
1. **Safe Auto-Disconnect:** Clone independent landuse node at any coordinate shared with `highway=*`, `waterway=*`, or `building=*` without moving or altering the shared feature node.
2. **History & ID Preservation:** Preserve original `way.id`, `version`, and non-conflicting `tags`; match existing nodes within **`3.0 m`** tolerance; purge only unreferenced orphan nodes owned exclusively by the old way; commit inside a single atomic `Ctrl+Z` `History` transaction.
3. **Ghost Overlay & 3-Way Tag Conflict:** Render Side-by-Side Ghost Overlay. When `existing_osm_tag != ai_predicted_tag`, show exact 3 buttons: `Upgrade Geometry + Keep OSM Tag` | `Upgrade Geometry + Update Tag to AI` | `Cancel`.

### 2.4. `actionMergeAdjacent.js` & `edge_touched` v2
1. Clipped viewport edges **MUST** highlight with dashed **`--segma-brand-peach` (`#F1BA88`)** and prompt **`Zoom Out & Scan`**.
2. Track Segment 1 locally in `edgeTouchedWayIds` across `Pan/Zoom Out -> Scan (S) -> Adopt & Merge (A)` (`turf.union`).
3. Warning clears **ONLY** upon `Adopt & Merge (A)` OR panning all vertices strictly inside viewport + clicking explicit **`Finish Edit`** (i18n `id`: `Selesai Edit`).
4. Flag `edge_touched: true` in `POST /v1/feedback` so Bandit RL strictly excludes viewport-clipped samples.

## 3. Edge Cases & Error Handling

- **Smart Donut vs `ReplaceGeometry` Collision:** Triggering `ReplaceGeometry` strictly on **`IoU > 0.40`** ensures smaller fully-enclosed different-class ways (`existing_area < 0.40 * ai_area`) route cleanly to Smart Donut instead of replacing the wrong feature.
- **Protected & Partial Geometry Blocks:** `actionReplaceGeometry` **MUST** block `boundary=administrative`, existing multi-member `type=multipolygon` relations, any `Way` belonging to a parent relation (`multipolygon`, `site`, `route`), and **partially downloaded ways** (missing off-viewport nodes) with a clear non-destructive notice.
- **Enclosed Multipolygon Inner Feature:** Because OSM forbids relations as `role=inner`, reference eligible outer member `Way` IDs of an enclosed `type=multipolygon` relation (or skip safely with a non-blocking notice).
- **1-Vertex Drag on `edge_touched`:** Minor vertex drags **MUST NOT** clear the warning; uploading an unmerged `edge_touched` way triggers a non-blocking pre-save OSM Validator alert.

## 4. Acceptance Criteria

- [ ] Raster mask morphological closing completes in `< 2 ms` with zero JSTS topology exceptions.
- [ ] Smart Donut registers existing `Way` IDs directly as `role=inner` with `0` duplicated nodes and respects `MAX_AUTO_INNER = 8`.
- [ ] `actionReplaceGeometry` preserves `way.id`, clones shared road/waterway/building nodes safely, blocks partial ways/parent relations, and reverts cleanly in 1 `Ctrl+Z`.
- [ ] `edge_touched` v2 persists across 1-vertex drags, merges cleanly via `turf.union`, and flags `edge_touched: true` to exclude Bandit updates.

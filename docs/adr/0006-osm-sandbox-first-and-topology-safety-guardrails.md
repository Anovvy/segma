# ADR 0006 — OSM Sandbox-First Safety & Streamlined Topology Guardrails

## Status & Date
- **Status:** Accepted (Locked)
- **Date:** 2026-12-22
- **Related Docs:** [01-core-editor-and-debranding.md](../specs/01-core-editor-and-debranding.md), [02-magic-wand-and-openset.md](../specs/02-magic-wand-and-openset.md), [03-cartographic-and-osm-rules.md](../specs/03-cartographic-and-osm-rules.md)

## Context
AI-generated polygons can damage live OSM data if uploaded prematurely, if ways are deleted/recreated, if landuse stays glued to roads/buildings, or if slow JSTS `@turf/buffer` / `turf.difference` operations freeze the UI or produce slivers. An ambiguous `> 40%` overlap trigger also collides with Smart Donut on enclosed features.

## Decision
1. **OSM Sandbox First & Local `Adopt [A]`:** Target `https://master.apis.dev.openstreetmap.org` during dev/Canary (`SEGMA_ALLOW_LIVE_OSM=false`). Commit `Adopt [A]` locally to atomic `History` (`Ctrl+Z` reverts and drops queued feedback); flush `POST /v1/feedback` only after OSM changeset upload returns `osm_changeset_id`.
2. **5-Stage `CartoGeneralizer`:** Use `< 2 ms` **raster-mask morphological closing** prior to Marching Squares + Douglas-Peucker + `Q` ortho. Defer `Auto-Clip` (`turf.difference`) to `v1.1+`.
3. **IoU `> 0.40` `actionReplaceGeometry`:** Block `boundary=administrative`, parent-relation members, and **partially downloaded ways**; preserve `way.id`, `version`, and `tags`; match nodes within `3.0 m`; enforce **Safe Auto-Disconnect**; remove undefined Quality Guard badge.
4. **Declarative Smart Donut (`role=inner`, `MAX_AUTO_INNER = 8`):** Register exact existing OSM ways without node duplication; handle enclosed multipolygon relations safely; hollow `place=island|islet` closed ways inside `natural=water`.
5. **Node Caps, `edge_touched` v2 & Dual-Path Offset:** Warn `> 1,500`, cap `< 1,900`; `--segma-brand-peach` (`#F1BA88`) dashed highlight + `edgeTouchedWayIds` + `Finish Edit`; apply `imageryOffset(dx, dy)` once only on Offscreen fallback.

## Rejected Alternatives
1. **JSTS `@turf/buffer` closing on pixel staircases:** Rejected due to `0.5–3 s` UI freezes and topology exceptions.
2. **Shipping `Auto-Clip` `turf.difference` in `v1.0.0`:** Rejected due to MultiPolygon fragmentation risk.
3. **`% of existing` overlap trigger:** Rejected because it collides with Smart Donut on fully enclosed inner ways.

## Consequences
- **Positive:** Fast `< 2 ms` mask closing, zero Replace/Donut collision, protected partial ways/relations, reliable local Undo/Redo.
- **Negative:** Corridor auto-clipping waits for `v1.1+`.

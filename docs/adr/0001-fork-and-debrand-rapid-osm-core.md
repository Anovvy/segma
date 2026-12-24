# ADR 0001 — Fork and De-Brand Rapid ISC OSM Core

## Status & Date
- **Status:** Accepted (Locked)
- **Date:** 2026-12-22
- **Related Docs:** [01-core-editor-and-debranding.md](../specs/01-core-editor-and-debranding.md)

## Context
Segma needs a battle-tested OpenStreetMap web editor core (OAuth2 PKCE, OSM v0.6 XML serializer, `rbush`, Undo/Redo `History`, `@openstreetmap/id-tagging-schema`). Rapid's PixiJS WebGL renderer can return blank black frames on raw `canvas.toBlob()`, and the Owner authorized an exception above `3,000` LOC for the core fork import (`PR-1.3` / `PR-1.4`).

## Decision
1. Fork Rapid's ISC OSM core, strip Meta/Rapid modules (`MapWithAI`, `EsriRapidService`, `Overture`, `MetaWayback`), rebrand to `SegmaSystem` / `segma.js` / `#segma-container` / `.segma-*` / `created_by=Segma 1.0.0`, and keep quiet ISC attribution in `THIRD_PARTY_LICENSES.md`.
2. Expose synchronous `extractViewportFrame()` via PixiJS `renderer.extract` (with Offscreen `/v1/tile-proxy` fallback).
3. Enforce a scoped CI Brand Hygiene regex targeting brand identifiers so ordinary English words (`"rapidly"`) do not false-positive.
4. Record the explicit **Owner PR-Size Exception** allowing `PR-1.3` and `PR-1.4` to exceed `3,000` lines changed.

## Rejected Alternatives
1. **Build a custom OSM editor from scratch:** Rejected; Owner prefers Rapid's mature ISC OSM primitives.
2. **Globally enable `preserveDrawingBuffer: true`:** Rejected due to continuous GPU overhead vs on-demand `renderer.extract`.
3. **Unscoped bare-word `"rapid"` CI grep:** Rejected due to false positives on ordinary prose comments.

## Consequences
- **Positive:** Mature OSM editing primitives, reliable WebGL pixel extraction, zero Meta bloat, accurate CI hygiene checks.
- **Negative:** `PR-1.3` and `PR-1.4` require extra reviewer care due to authorized `> 3,000`-line size.

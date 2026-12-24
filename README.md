<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/branding/segma-banner-dark.jpg">
  <img alt="Segma — Cartographic AI Magic Wand for OpenStreetMap" src="docs/assets/branding/segma-banner-light.jpg" width="100%">
</picture>

# Segma (`v1.0.0`)

**Cartographic AI Magic Wand for OpenStreetMap** — zero-retraining interactive landuse and landcover digitization built on a de-branded ISC OpenStreetMap core, client-side WebGPU SAM, backend CPU ONNX CLIP, and `$0/mo` edge infrastructure.

> [!NOTE]
> **Current Status:** Specification-Driven Development (SDD) suite is **Accepted (Locked)** under CodeAnvil `v3.1.1`. Repository foundation bootstrap (`PR #1: chore/setup-foundation`) is in progress.

---

## Locked `v1.0.0` Scope

- **Single Workflow:** 2-button Interactive Magic Wand (`Segma Wand [M]` + `Scan [S]`) with strict ordered 3-Zone open-set hover previews (`Red -> Green -> Yellow`), 5-stage `CartoGeneralizer`, declarative Smart Donut (`role=inner`, `MAX_AUTO_INNER = 8`), non-destructive `ReplaceGeometry` (`IoU > 0.40`, Safe Auto-Disconnect, atomic `Ctrl+Z`), and `MergeAdjacent` (`edge_touched` v2).
- **6 Core OSM Classes:** `landuse=residential`, `landuse=farmland`, `landuse=industrial`, `natural=wood`, `natural=water`, `landuse=aquaculture`.
- **Zero-Retraining Hybrid Learning:** 6-class Global Incremental Decay Bandit + `pgvector` HNSW (`HALFVEC(512)`) RAG + 2-signal `SegmaTrustScore` protected by server-verified 5-layer Anti-Poisoning (Session JWT, verified unique OSM changesets, HMAC `classification_receipt`).
- **Safety & ToS Compliance:** OSM Dev Sandbox (`master.apis.dev.openstreetmap.org`) enforced during dev and Canary; RAM-only imagery processing (`io.BytesIO -> del img`).
- **`$0/mo` Stack:** Cloudflare Pages + R2 + Workers Free, Google Cloud Run Always Free (`2 GiB RAM`, `2 vCPU`, `0–2` instances, request-based billing), and Supabase Free (500 MB Lean Mode).

---

## SDD Documentation Index

- [Architecture & Progressive-Disclosure Index](docs/ARCHITECTURE.md)
- [Product Requirements (`PRD.md`)](docs/PRD.md)
- [Deployment & Operations Contract (`DEPLOYMENT.md`)](docs/DEPLOYMENT.md)
- [Living Execution Roadmap (`PLAN.md`)](docs/PLAN.md)
- [Milestone 0.5 Model Spike & Pre-Canary Test Plan](docs/testing/v1-first-local-test-plan.md)
- Domain Specs: [`docs/specs/01–06`](docs/specs/01-core-editor-and-debranding.md)
- Locked ADRs: [`docs/adr/0001–0008`](docs/adr/0001-fork-and-debrand-rapid-osm-core.md)

---

## License

Licensed under the [Apache License, Version 2.0](LICENSE). Upstream ISC notices and Apache-2.0 dependency compatibility policy (no `GPLv2-only` or non-commercial licenses) are documented in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

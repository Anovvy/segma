# Segma (`v1.0.0`) — Product Requirements Document (`PRD`)

> [!IMPORTANT]
> **Binding Status:** Captures the revised greenfield scope for **Segma (`v1.0.0`)**, incorporating `egm-*` audit fixes, Owner decisions, and CodeAnvil `v3.1.1` formatting. ADRs `0001`–`0008` are `Accepted (Locked)` following Owner approval.

## 1. Problem Statement

OpenStreetMap (OSM) lacks an interactive, AI-assisted regional landuse and landcover digitization workflow tailored for complex landscapes such as Indonesia and similar tropical/agricultural geographies. Existing AI mapping tools focus primarily on single-building footprints (`building=yes`) or force mappers into slow manual polygon tracing.

**Segma (`v1.0.0`)** closes this gap with a zero-retraining **Interactive Magic Wand** built atop a de-branded, ISC-licensed OSM editor core forked from Rapid—running at `$0/mo` across Canary and initial Production. A prior prototype (`LandAssist`) was intentionally retired and deleted on GitHub by the Project Owner so **Segma** starts clean from Commit #1 with zero legacy artifacts or architectural debt.

## 2. Target Users

1. **OSM Volunteer Mappers (Indonesia & Global):** Digitizing residential settlements, farmland, industrial estates, forests, inland water bodies, and coastal aquaculture (`tambak`) from high-resolution aerial imagery.
2. **OSM Community Validators & Power Mappers:** Upgrading coarse/outdated landuse polygons via non-destructive geometry replacement (`ReplaceGeometry`), merging clipped viewport continuations (`MergeAdjacent`), and enforcing OSM multipolygon (`role=inner`) topology.
3. **Project Owner / Maintainer:** Locks 1 SAM + 1 CLIP winner upfront in Milestone 0.5, monitors hybrid learning and storage health, and approves `full-progressive` promotions (`Local -> Canary -> Production`).

## 3. Core Requirements

### 3.1. Interactive Magic Wand Workflow
- **2-Button Activation Flow:** `Segma Wand (M)` toggles UI only (`0%` GPU); single `Scan (S)` button runs parallel Web Worker SAM encoding (`SamWebGpuEngine`) and backend open-set dense semantic grid generation.
- **Strict Ordered 3-Zone Hover Preview (`Red -> Green -> Yellow`):**
  - **Zone Red:** `top1_target < 0.22 OR neg_score >= 0.65` -> NO Shadow Preview, muted tooltip `"Outside 6 landuse classes"` (optional `id` i18n `"Di luar 6 kelas landuse"`). Optional `"Free SAM Override"` toggle.
  - **Zone Green:** `else if top1_target >= 0.55 AND top1_target > neg_score` -> colored Shadow Preview (`< 15 ms`) + floating tag pill.
  - **Zone Yellow:** `else` -> neutral dashed Shadow Preview + `?` badge for manual tag selection (feeds `K >= 3` `pgvector` RAG consensus).
- **Cartographic & OSM Topology Engine:** 5-stage `CartoGeneralizer` (`Tab` scale, `< 2 ms` raster mask closing, Marching Squares, Douglas-Peucker `Smoothness` slider, `Q` ortho), declarative Smart Donut (`type=multipolygon`, `role=inner`, `MAX_AUTO_INNER = 8`), non-destructive `actionReplaceGeometry` (`IoU > 0.40`, `way.id` retention, Safe Auto-Disconnect, Ghost Overlay, 3-way Tag Conflict, atomic `Ctrl+Z`, partial-way/relation guards), and `actionMergeAdjacent` (`edge_touched` v2 `--segma-brand-peach`, `turf.union`, `Finish Edit`, Bandit exclusion).
- **Local Commit & Adaptive UI:** Rapid-style `Adopt / Upgrade / Reject` card (`Adopt [A]` commits locally to undoable `History`; queues `POST /v1/feedback` until OSM changeset upload); Lemonade-inspired Light/Dark UI (`Merriweather`/`Lato` WOFF2, inline Monoline S-Parcel SVG logo, OSM iD `25_areas.css` 6-class canvas palette, `< 12%` viewport toolbar height).

### 3.2. Locked `v1.0.0` Taxonomy (6 Core Classes)

| Class Key | Official OSM Tag | Default Scale (`Tab`) | Default Ortho (`Q`) | Primary Visual Coverage |
| :--- | :--- | :---: | :---: | :--- |
| `residential` | `landuse=residential` | `3` (Macro) | `false` | Urban/suburban housing blocks, village settlements |
| `farmland` | `landuse=farmland` | `3` (Macro) | `false` | Irrigated rice paddies, harvested dry cropland plots |
| `industrial` | `landuse=industrial` | `3` (Macro) | `true` | Factories, warehouses, logistics/container yards |
| `wood` | `natural=wood` | `3` (Macro) | `false` | Dense tropical forest canopies, contiguous tree cover |
| `water` | `natural=water` | `3` (Macro) | `false` | Lakes, reservoirs, wide rivers |
| `aquaculture` | `landuse=aquaculture` | `3` (Macro) | `true` | Coastal rectangular fish/shrimp ponds (`tambak`) |

### 3.3. Zero-Retraining Hybrid Learning, Trust & Safety
- **Loop 1 — 6-Class Global Incremental Decay Bandit:** Per-`osm_class` policies served once at startup inside `GET /v1/prompts`, Composite Reward ($R \in [-1, +1]$) + Counterfactual Credit Assignment, Cloudflare Workers 12–24h cron, pro-rated `0.98` weekly decay, bounded 14-snapshot rollback history.
- **Loop 2 — `pgvector` HNSW (`HALFVEC(512)`) RAG:** `0.60 * ZeroShotCLIP + 0.40 * RAG_kNN` (matched classes only), `embedding_model` tagging, separated `rag_prototype_candidates` staging vs `rag_tag_prototypes`.
- **2-Signal `SegmaTrustScore` & Verified 5-Layer Defense:** Deterministic ramp from `internal_clean_edits` + `is_vouched_validator` floor; verified via OSM Session JWT, server-checked unique `osm_changeset_id`, HMAC-signed `classification_receipt`, behavioral filters, semantic contradiction quarantine ($K \ge 3$ recovery), and `30/5` Bandit gate.
- **Security & ToS:** OSM Sandbox (`master.apis.dev.openstreetmap.org`) enforced during dev/Canary; RAM-only Bing/Esri processing (`io.BytesIO -> del img`); CC0/Sentinel-2/OpenAerialMap test fixtures only; zero emojis; zero secrets.

## 4. Non-Goals

See also `## Backlog / Deferred Scope` in [PLAN.md](PLAN.md). The following **MUST NOT** enter `Segma v1.0.0`:
- `building=yes` extraction mode, `Automatic Zone Mode` (`/v1/zone-detect`), PostGIS MVT Cache (`ai_viewport_polygons`), `h3` index, Topological `Auto-Clip` corridor subtraction, and OSM 0-revert / tag-history scraping (all deferred to `v1.1+`).
- Runtime `ENABLE_BENCHMARK_SWITCHER` dropdowns (replaced by upfront Milestone 0.5 Spike), `GSE 64D`, `H3` spatial RL, separate `Re-scan View` button, TerraLab Chatbot AI Agent, and full retraining/SFT/LoRA.
- Bing/Esri pixel persistence or weight training; Hugging Face Spaces Free (Static SDK only, no Docker SDK), GCP `e2-micro` (`1 GB RAM` / `0.25 vCPU` / `1 GB` egress), and Render Free (`512 MB`); disqualified models (`EdgeSAM`, `GeoRSCLIP`, `EdgeTAM`, `TinySAM`, `GeoSAM`/`RS-SAM`/`MeSAM`, `SAMRS`).

## 5. Success Criteria

`Milestone 0` -> `Milestone 0.5 (Model Spike & Lock)` -> `Milestones 1–4` -> `Milestone 5 (Pre-Canary Verification)` -> `Canary ($0/mo)` -> `Initial Production ($0/mo)`

| Metric / Gate | Target Requirement | Stage |
| :--- | :--- | :--- |
| **Steady-State `Scan (S)` Latency** | `< 1,500 ms` (target `900–1,200 ms`, excluding first-run `WarmingUp`), `2,000 ms` backend timeout fallback | Gate A + Gate B |
| **Hover Lookup / Shadow Preview** | `< 0.01 ms` / `< 15 ms` | `vitest` / benchmark |
| **Backend Peak Container RAM** | `< 1,500 MB` RSS (`VmHWM` / `docker stats`) | Gate B |
| **Client WebGPU VRAM Stability** | `0` leaked tensors over 20x consecutive `Scan (S)` runs; Web Worker `WASM SIMD` failover | Gate B Playwright |
| **Database Footprint (Supabase Free)** | `350 MB` alert, `450 MB` telemetry shedding, `HALFVEC(512)` zero PostGIS | `/health` + Gate B |
| **Scoped Brand Hygiene Guard** | `0` brand-identifier matches (`RapidSystem`, `rapid.js`, `.rapid-`, `MapWithAI`, `LandAssist`) | CI (`ci.yml`) |
| **OSM Safety & Topology** | `0` writes to `openstreetmap.org` during dev/Canary; `< 1,900` nodes; `MAX_AUTO_INNER = 8`; atomic `Ctrl+Z` | `vitest` + `pytest` + Manual |
| **Hosting Cost** | `$0/mo` across Cloudflare Pages/R2/Workers, Google Cloud Run Always Free (`2 GiB RAM`, `2 vCPU`, `0–2` instances, request-based billing), Supabase Free (500 MB Lean Mode) | Milestone 5 / Canary |

**Related Docs:** [ARCHITECTURE.md](ARCHITECTURE.md) · [DEPLOYMENT.md](DEPLOYMENT.md) · [PLAN.md](PLAN.md) · [v1-first-local-test-plan.md](testing/v1-first-local-test-plan.md)

# Segma `v1.0.0` — Living Execution Roadmap (`PLAN.md`)

> [!IMPORTANT]
> **PR Sizing & Governance:** Routine PR slices target **`400–800` lines changed** (soft target) and **`<= 3,000` lines changed** (hard cap, excluding lockfiles & generated/`dist/` files). **Explicit Owner Exception:** `PR-1.3` and `PR-1.4` (forking & de-branding the Rapid ISC OSM core) are authorized to exceed `3,000` lines to keep forked modules intact. **CD Topology:** `full-progressive` (`Local -> Canary -> Production`, see [DEPLOYMENT.md](DEPLOYMENT.md)).

---

## Milestone 0 (Reserved for `forge-repo`)

- [ ] **PR #1: `chore/setup-foundation`** (~400–650 lines)
  - Hand off after Owner ACC to lock `ADR-0001`–`0008`.
  - Sets up `AGENTS.md`, `.agents/agents/*`, `.github/workflows/` (CI with scoped Brand Hygiene Guard, `cd.yml` for `full-progressive`, `release-please`), `.gitattributes` (Git LFS for 4 images under `docs/assets/branding/`), `.gitignore` (`.env`, `docs/id/`, `segma_agent_memory_handoff.md`, `frontend/dist/`, `*.onnx`, raw palette swatch, caches), `.env.example`, `THIRD_PARTY_LICENSES.md`, `docker-compose.yml`, `workers/` (Cloudflare Workers Free `/v1/tile-proxy` + 12–24h cron), and populates the `OWNED BY forge-repo` section of [DEPLOYMENT.md](DEPLOYMENT.md).

## Milestone 0.5 — Upfront Model Benchmark Spike

- [ ] **PR-0.5: `chore/model-benchmark-spike`** (~350–550 lines)
  - **Files:** `backend/tests/benchmark_clip.py`, `docs/benchmarks/v1_local_benchmark_report.md` (pushed to GitHub).
  - **Gate:** Gate A in [v1-first-local-test-plan.md](testing/v1-first-local-test-plan.md). Benchmark 2 SAM (`SlimSAM-77`, `MobileSAM`) + 3 CLIP (`FarSLIP`, `SkyCLIP`, `RemoteCLIP`) using CC0/Sentinel-2/OpenAerialMap fixtures only; lock **1 SAM winner + 1 CLIP winner** permanently.

## Milestone 1 — Core OSM Editor Fork, De-Branding & Lean `pgvector` Schema

- [ ] **PR-1.1: `feat/db-schema-and-api-base`** (~450–700 lines)
  - **Files:** `sql/001_segma_schema.sql` (`pgvector HALFVEC(512)` ONLY, zero PostGIS, 8 tables, 6 class seeds + 24 arm seeds), `backend/Dockerfile` (locked CLIP winner), `backend/requirements.txt` (no `h3`), `backend/app/main.py` (`/health` + `db_size_mb` + empty `v1_ai` stub), `config.py`, `db.py` (Supavisor `statement_cache_size=0`), `backend/tests/test_health.py`.
- [ ] **PR-1.2: `feat/frontend-scaffold-and-ui-tokens`** (~550–800 lines)
  - **Files:** `frontend/package.json` (`rbush`, `vitest`), `Dockerfile`, `scripts/build.mjs`, `scripts/fetch-models.mjs` (versioned single SAM winner + SHA-256), `src/index.html` (`#segma-container`), `src/auth.html`, `src/segma/segma.css` (Light/Dark tokens, WOFF2 `Merriweather`/`Lato`, OSM iD 6-class fills, `prefers-reduced-motion`, `forced-colors`).
- [ ] **PR-1.3: `feat/core-osm-graph-history`** *(Owner Exception: `> 3,000` LOC allowed)*
  - **Files:** `frontend/src/core/osm/`, `core/graph/`, `core/history/` (atomic `History`, `rbush`, `created_by=Segma 1.0.0`, Sandbox write-guard, queued feedback flush).
- [ ] **PR-1.4: `feat/core-renderer-and-segma-system`** *(Owner Exception: `> 3,000` LOC allowed)*
  - **Files:** `frontend/src/core/renderer/`, `core/ui/`, `core/SegmaSystem.js`, `frontend/tests/core_debranding.test.js` (strip Meta/Rapid modules, add PixiJS `extractViewportFrame()`, pass scoped Brand Hygiene Guard).

## Milestone 2 — Client AI & 5-Stage Cartographic Engines

- [ ] **PR-2.1: `feat/sam-worker-and-toolbar`** (~650–800 lines)
  - **Files:** `frontend/src/segma/SamWebGpuEngine.js` (locked SAM in Web Worker, `COEP: credentialless` / single-thread WASM, `WarmingUp`, `tensor.dispose()`, `device.lost`, strict `Red -> Green -> Yellow`, Dual-Path Offset), `UiSegmaToolbar.js` (inline S-Parcel SVG, `< 12%` viewport, `role="toolbar"`, roving-`tabindex`, `aria-pressed`, `.segma-tooltip`, manual theme switch), `frontend/tests/sam_engine.test.js`.
- [ ] **PR-2.2: `feat/carto-generalizer-and-smart-donut`** (~500–750 lines)
  - **Files:** `frontend/src/segma/CartoGeneralizer.js` (5-stage pipeline, `< 2 ms` raster mask closing, declarative Smart Donut `MAX_AUTO_INNER = 8`, `< 1,900` nodes), `frontend/tests/carto_generalizer.test.js`.
- [ ] **PR-2.3: `feat/replace-geometry-and-merge-adjacent`** (~600–800 lines)
  - **Files:** `frontend/src/segma/actionReplaceGeometry.js` (`IoU > 0.40`, `3.0 m` match, Safe Auto-Disconnect, partial-way & relation guards, Ghost Overlay, 3-way conflict, `Ctrl+Z`), `actionMergeAdjacent.js` (`edge_touched` v2 `#F1BA88`, `edgeTouchedWayIds`, `Finish Edit`, `turf.union`), `frontend/tests/topology_actions.test.js`.

## Milestone 3 — Backend Auth, Locked CLIP, `HALFVEC` RAG & Local Tile Proxy

- [ ] **PR-3.1: `feat/auth-clip-and-compact-grid`** (~600–800 lines)
  - **Files:** `backend/app/services/clip_service.py`, `backend/app/routers/v1_ai.py` (`auth/session`, `prompts`, `scan-semantic-grid`), `backend/tests/test_clip_grid.py`.
- [ ] **PR-3.2: `feat/halfvec-rag-and-tile-proxy`** (~550–750 lines)
  - **Files:** `backend/app/services/rag_prototype_service.py`, `cors_tile_proxy.py`, `backend/app/routers/v1_ai.py` (`classify-polygon`, `tile-proxy`), `backend/tests/test_rag_and_proxy.py`.

## Milestone 4 — 2-Signal Trust, Verified 5-Layer Defense & 6-Class Bandit Cron

- [ ] **PR-4.1: `feat/trust-and-verified-feedback`** (~600–800 lines)
  - **Files:** `backend/app/services/trust_score_service.py`, `backend/app/routers/v1_ai.py` (`feedback`), `backend/tests/test_trust_and_feedback.py`.
- [ ] **PR-4.2: `feat/bandit-cron-and-compaction`** (~500–700 lines)
  - **Files:** `backend/app/services/bandit_rl_service.py`, `backend/app/routers/v1_ai.py` (`internal/bandit-run`), `backend/tests/test_bandit_rl.py`.

## Milestone 5 — Pre-Canary Verification & `full-progressive` Go-Live

- [ ] **PR-5.1: `test/pre-canary-verification-harness`** (~500–750 lines)
  - **Files:** `backend/tests/simulators/test_hybrid_learning_sim.py` (6-persona simulator), `frontend/tests/benchmark_vram.test.js`, `frontend/tests/ui_design_system.test.js`.
  - **Gate:** Gate B in [v1-first-local-test-plan.md](testing/v1-first-local-test-plan.md) green; Owner completes Stage 3 Sandbox field tests; deploy Canary -> initial Production per [DEPLOYMENT.md](DEPLOYMENT.md).

---

## Parallel `/swarm` Candidates

| Track Name | Owned Paths | Off-Limits Paths | PR Sequence | Sequential Dependencies |
| :--- | :--- | :--- | :--- | :--- |
| `track-db-backend-base` | `sql/`, `backend/Dockerfile`, `backend/requirements.txt`, `backend/app/main.py`, `config.py`, `db.py`, `backend/tests/test_health.py` | `frontend/`, `workers/`, `backend/app/services/`, `backend/app/routers/` | `PR-1.1` | `PR #1`, `PR-0.5` |
| `track-frontend-core` | `frontend/package.json`, `Dockerfile`, `scripts/`, `src/index.html`, `src/auth.html`, `src/core/`, `src/segma/segma.css`, `tests/core_debranding.test.js` | `backend/`, `sql/`, `workers/`, `frontend/src/segma/*.js` | `PR-1.2` -> `PR-1.3` -> `PR-1.4` | `PR #1`, `PR-0.5` |
| `track-frontend-segma` | `frontend/src/segma/*.js`, `frontend/tests/sam_engine.test.js`, `carto_generalizer.test.js`, `topology_actions.test.js` | `backend/`, `sql/`, `frontend/src/core/`, `frontend/src/segma/segma.css` | `PR-2.1` -> `PR-2.2` -> `PR-2.3` | `PR-1.4` merged |
| `track-backend-ai` | `backend/app/services/`, `backend/app/routers/v1_ai.py`, `backend/tests/test_*.py` | `frontend/`, `sql/`, `backend/app/main.py`, `backend/app/db.py` | `PR-3.1` -> `PR-3.2` -> `PR-4.1` -> `PR-4.2` | `PR-1.1` merged |
| `converge-verify` | `backend/tests/simulators/`, `frontend/tests/benchmark_vram.test.js`, `frontend/tests/ui_design_system.test.js`, `.env.example` | `frontend/src/`, `backend/app/`, `sql/` | `PR-5.1` | `PR-2.3` AND `PR-4.2` merged |

---

## Backlog / Deferred Scope

Items intentionally excluded from `v1.0.0` active PRs:
- `building=yes` single-building extraction mode (`v1.1+`).
- `Automatic Zone Mode` (`/v1/zone-detect`) batch scanning (`v1.1+`).
- PostGIS extension, `ai_viewport_polygons`, `GET /v1/cache/tiles/{z}/{x}/{y}.pbf` MVT cache, and `h3` spatial index (`v1.1+`, paired with Automatic Zone Mode).
- Topological `Auto-Clip` corridor subtraction (`turf.difference` against major roads/waterways, `v1.1+`).
- Automated OSM 0-revert checking and domain-specific tag-history scraping (`v1.1+`).
- Optional future manual infrastructure upgrade: **Supabase Pro (`$25/mo`)** at `~400 MB` sustained usage and Cloud Run `min-instances=1` (zero cold start) or higher `max-instances` cap if traffic exceeds Always Free quotas.
- Optional future `v2.0+` LoRA fine-tuning (strictly using `OpenAerialMap CC-BY 4.0` + `SAMRS` + ODbL only — never Bing/Esri imagery).

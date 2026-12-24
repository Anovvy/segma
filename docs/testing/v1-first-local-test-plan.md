# Segma `v1.0.0` — Milestone 0.5 Model Spike & Pre-Canary Test Plan

## 1. Scope & Risk Profile

This opt-in test plan governs **two verification gates** for Segma `v1.0.0` (complex multi-service AI build with client WebGPU SAM, backend CPU ONNX CLIP, `pgvector HALFVEC(512)` RAG/Bandit, and OSM Sandbox writes):

- **Gate A — Milestone 0.5 Upfront Model Benchmark Spike (`PR-0.5`, Before Milestones 1–4):** Empirically select **1 SAM winner** (`SlimSAM-77` vs `MobileSAM`, `Apache 2.0`, `~35–40 MB`) and **1 CLIP winner** (`FarSLIP` `MIT`, `SkyCLIP` `MIT` w/ MaskCLIP/ClearCLIP head, `RemoteCLIP` `Apache 2.0` w/ MaskCLIP/ClearCLIP head) across 6 Indonesian scenes using **public-domain / CC0 / Sentinel-2 / OpenAerialMap fixtures only** (NEVER commit Bing/Esri crops!). Record findings in `docs/benchmarks/v1_local_benchmark_report.md` (pushed to GitHub).
- **Gate B — Milestone 5 Pre-Canary Full-System Verification (`PR-5.1`):** Automated, synthetic 6-persona, and manual OSM Sandbox verification before `full-progressive` promotion (`Canary -> Initial Production`).

### Key Technical Risks Under Test
1. **CPU ONNX ViT-B Memory & Latency:** Must fit `< 1,500 MB` RSS and steady-state `Scan [S]` `< 1,500 ms` on 2 shared vCPU (`384–448px` WebP -> `12x12`–`16x16` native grid).
2. **Client WebGPU VRAM Leaks & Main-Thread Stalls:** Must dispose tensors cleanly and isolate WASM SIMD fallback inside a Web Worker.
3. **Hybrid Learning Poisoning / Forged Feedback:** Must cryptographically enforce Session JWT, verified unique `osm_changeset_id`, and HMAC `classification_receipt`.
4. **Supabase Free `500 MB` Ceiling:** Must connect via Supavisor port `6543` (`statement_cache_size=0`), stay well under `350 MB`, and shed telemetry cleanly at `450 MB`.
5. **OSM Data Integrity:** Zero writes to `openstreetmap.org` during dev/Canary; non-destructive `ReplaceGeometry` and `role=inner` Smart Donut.

### Gate A Weighted Decision Matrices (1–5 Scale)

$$\text{Score}_{\text{SAM}} = 0.40 \cdot Q_{\text{boundary}} + 0.25 \cdot L_{\text{WebGPU}} + 0.20 \cdot S_{\text{mem/WASM}} + 0.15 \cdot W_{\text{size}}$$

$$\text{Score}_{\text{CLIP}} = 0.40 \cdot A_{\text{6-class}} + 0.30 \cdot C_{\text{open-set}} + 0.20 \cdot P_{\text{RAM/lat}} + 0.10 \cdot R_{\text{512D RAG}}$$

## 2. Automated Pre-Canary Gates

Run against local `docker compose up --build` (`OSM_API_BASE_URL=https://master.apis.dev.openstreetmap.org`, `SEGMA_ALLOW_LIVE_OSM=false`, `ALLOW_TEST_USER_ID_HEADER=true` strictly for pytest):

| Gate | Command / Harness | Pass Threshold |
| :--- | :--- | :--- |
| **Frontend Unit & Topology** | `vitest run` | 100% pass (5-stage `CartoGeneralizer`, Smart Donut, `ReplaceGeometry` `IoU > 0.40`, `MergeAdjacent`, SAM Worker mocks) |
| **Backend API & ML** | `pytest` + `ruff check` | 100% pass (all 8 endpoints, HMAC receipt, anti-replay, Supavisor `statement_cache_size=0`) |
| **Production Build** | `node frontend/scripts/build.mjs` | Cleanly emits `dist/segma.js` & `dist/segma.css` |
| **20x WebGPU VRAM Stability** | Playwright / headless Chromium (20x `Scan [S]`) | `0` monotonic VRAM growth; steady-state `< 1,500 ms` (after `WarmingUp`); Web Worker responsive |
| **Backend Peak RAM** | `docker stats` / `VmHWM` under concurrent requests | Peak RSS `< 1,500 MB` |
| **Negative Sink Probes** | CC0 / Sentinel-2 / OpenAerialMap probe suite | All non-target probes gated to **Zone Red** (`top1 < 0.22` or `neg >= 0.65`) |
| **UI & Accessibility Audit** | `frontend/tests/ui_design_system.test.js` | Light/Dark tokens, `< 12%` toolbar height, roving-`tabindex`, `aria-pressed`, `.segma-tooltip`, `prefers-reduced-motion`, `forced-colors`, iD 6-class fills |
| **Scoped Brand Hygiene** | CI regex on `frontend/src/` & `backend/app/` | `0` brand-identifier hits; zero false positives on prose `"rapidly"` |
| **Multi-Persona Simulator** | `pytest backend/tests/simulators/test_hybrid_learning_sim.py` | Verifies all 6 synthetic personas locally (zero fake OSM accounts): (1) Vouched Validator (`>= 0.80`); (2) 5+ Clean Volunteers concentrated in 1 `osm_class` (`>= 30` edits -> `is_promoted=true`, `carto_arm_contributors >= 5`, Counterfactual Credit, `bandit_run_logs` snapshot, `0.98` decay, rollback, $K \ge 3$ RAG centroid); (3) Cold-Start ramp from `0.20`; (4) Speed-Bot (`too_fast`, `rapid_reject_spree`); (5) Vandal (blocked `401/403/409/422` on missing JWT, forged receipt, replay; quarantined `low_iou`/`semantic_contradiction`; $K \ge 3$ recovery); (6) `edge_touched` excluded from Bandit |

## 3. Manual Verification Sign-Off Checklist

### OSM Dev Sandbox Pre-Seed (`master.apis.dev.openstreetmap.org`)
- [ ] Pre-seed an enclosed `amenity=school` closed way (`>= 1,000 m^2`) inside a residential block.
- [ ] Pre-seed an enclosed `place=island` / `natural=wood` closed way inside a reservoir (`natural=water`).
- [ ] Pre-seed a `landuse=farmland` way sharing `>= 2` nodes with a `highway=secondary` way.

### 6 Indonesian Field Scenarios & Hardening Checks
- [ ] **Scenario 1 — Dense Urban (`residential`):** Smart Donut `role=inner` for school (`>= 1,000 m^2`, zero node duplication).
- [ ] **Scenario 2 — Irrigated & Harvested Dry Rice (`farmland` + Zone Yellow RAG):** Zone Green vs Zone Yellow (`?`); `K >= 3` confirmations teach `rag_tag_prototypes`.
- [ ] **Scenario 3 — Industrial (`industrial` + `Q` Ortho):** Default ON `90 deg` snap on warehouse/compound corners.
- [ ] **Scenario 4 — Forest & Reservoir Island (`wood` + `water`):** Island registered as `role=inner` so it is not submerged.
- [ ] **Scenario 5 — Coastal Tambak (`aquaculture` vs `farmland` vs `water`):** Dashed `#45C4B0` stroke distinction and default `Q` ortho ON.
- [ ] **Scenario 6 — Stress Tests:** Zone Red open-set rejection; `edge_touched` v2 (`#F1BA88`, `edgeTouchedWayIds`, `Adopt & Merge [A]`, `Finish Edit`); `ReplaceGeometry` (`IoU > 0.40`, Safe Auto-Disconnect, Ghost Overlay, 3-way Tag Conflict, atomic `Ctrl+Z`, partial-way block); Dual-Path Offset (non-black PixiJS extract, zero double offset).

### Canary & Initial Production Go-Live Checks
- [ ] `ALLOW_TEST_USER_ID_HEADER=false` and `SEGMA_ALLOW_LIVE_OSM=false` (Canary).
- [ ] Cloudflare Worker `/v1/tile-proxy` + 12–24h Cron Trigger active and firing.
- [ ] Supavisor Pooler port `6543` (`statement_cache_size=0`) verified live on Supabase Free Lean Mode (`db_size_mb < 100 MB`).
- [ ] Encrypted nightly `pg_dump` backup job configured and restore tested once.
- [ ] Explicit Project Owner sign-off recorded before public promotion.

## 4. Rollback Trigger Criteria

Immediately execute the corresponding rollback runbook in [../DEPLOYMENT.md](../DEPLOYMENT.md) if any of the following triggers occur in Canary or Production:
- **Backend Error Spike:** Sustained HTTP `5xx` rate `> 5%` over `5 minutes` on `/v1/scan-semantic-grid`, `/v1/classify-polygon`, or `/v1/feedback`.
- **Memory / OOM Instability:** Cloud Run container RSS hits `>= 1,500 MB` (`2 GiB` limit) or restarts twice within `15 minutes` -> shift traffic back to previous revision (`< 2 min` SLO).
- **Sustained Latency Breach:** p95 steady-state `Scan [S]` exceeds `2,500 ms` across `10 minutes` (forcing users permanently into Zone Yellow fallback).
- **Database Ceiling Breach:** `/health` reports `telemetry_shedding: true` (`db_size_mb >= 450 MB`) without resolving after manual compaction.
- **Bandit Policy Regression:** Sudden drop in `accepted` rate (`> 20%` drop over 24h) following a promoted arm change -> restore `arm_snapshot_before` from `bandit_run_logs` (`< 2 min` SLO).
- **Safety Violation (Immediate Halt):** Any write request observed targeting `openstreetmap.org` while `SEGMA_ALLOW_LIVE_OSM=false`, or any Bing/Esri imagery bytes detected on disk/DB/R2.

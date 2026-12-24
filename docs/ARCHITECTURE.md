# Segma (`v1.0.0`) — System Architecture

> [!NOTE]
> **Start Here:** Orient via this document first (`< 250` lines), then load **only** the `docs/specs/*.md`, `docs/adr/*.md`, or `docs/DEPLOYMENT.md` sections relevant to your active task.

## 1. System Overview & Diagram

```mermaid
flowchart TB
    subgraph Browser["Browser Client (Cloudflare Pages)"]
        Editor["SegmaSystem OSM Core (De-branded Rapid ISC Fork)"]
        Worker["Web Worker: SamWebGpuEngine (1 Locked SAM, WebGPU + WASM SIMD)"]
        Carto["5-Stage CartoGeneralizer + ReplaceGeometry + MergeAdjacent"]
        Toolbar["UiSegmaToolbar (Wand M, Scan S, Smoothness, Roving Tabindex)"]
        Editor <--> Toolbar
        Toolbar --> Worker
        Worker --> Carto
        Carto --> Editor
    end

    subgraph CF["Cloudflare Edge ($0/mo Free Tier)"]
        R2["Cloudflare R2 (Locked SAM ONNX ~35-40 MB, $0 Egress)"]
        WProxy["CF Worker: /v1/tile-proxy (Allowlisted RAM Stream)"]
        WCron["CF Workers Cron Trigger (12-24h)"]
    end

    subgraph Backend["FastAPI ONNX CPU (Cloud Run Always Free 2 GiB / 2 vCPU)"]
        API["v1_ai Router (Auth, Prompts, Grid, Classify, Feedback, Health, Cron)"]
        Svcs["clip_service + rag_prototype + trust_score + bandit_rl"]
        API --> Svcs
    end

    subgraph DB["Supabase Free 500 MB (PostgreSQL 16 + pgvector HALFVEC)"]
        Pooler["Supavisor Pooler (Port 6543, statement_cache_size=0)"]
        Store["8 Lean Tables (Zero PostGIS)"]
        Pooler --> Store
    end

    subgraph Ext["External Services"]
        OSM["OSM Sandbox (master.apis.dev.openstreetmap.org)"]
        Tiles["Bing t0-t7 / Esri Tile Hosts"]
    end

    R2 -->|"SHA-256 cached fetch"| Worker
    Editor -->|"OAuth2 PKCE + Changeset XML"| OSM
    Editor -->|"CORS fallback"| WProxy
    WProxy -->|"HTTPS RAM <= 2 MB"| Tiles
    Worker -->|"POST /v1/scan-semantic-grid"| API
    Carto -->|"POST /v1/classify-polygon"| API
    Editor -->|"POST /v1/auth/session + POST /v1/feedback"| API
    API -->|"Verify user & changeset"| OSM
    API --> Pooler
    WCron -->|"GET /health + POST /v1/internal/bandit-run"| API
```

## 2. Module Boundaries

```text
segma/
├── .gitattributes                       # Git LFS for docs/assets/branding/** (4 images)
├── .gitignore                           # .env, dist/, *.onnx, docs/id/, handoff md, swatch img
├── .env.example                         # Env contract (zero secrets)
├── THIRD_PARTY_LICENSES.md              # Quiet ISC attribution for Rapid OSM core
├── docker-compose.yml                   # Local dev: segma-db, segma-api, segma-web
├── workers/                             # Cloudflare Workers Free (tile-proxy + cron)
├── .github/workflows/                   # Managed by forge-repo (CI/CD)
├── docs/                                # English SDD (pushed to GitHub)
│   ├── PRD.md, ARCHITECTURE.md, DEPLOYMENT.md, PLAN.md
│   ├── specs/ (01-06) · adr/ (0001-0008) · testing/
│   ├── assets/branding/ (4 LFS images) · benchmarks/ (v1 report pushed)
│   └── id/ (local Bahasa Indonesia mirror, gitignored)
├── frontend/
│   ├── package.json, Dockerfile, scripts/ (build.mjs, fetch-models.mjs)
│   └── src/ (index.html, auth.html, core/, segma/)
├── backend/
│   ├── Dockerfile, requirements.txt
│   └── app/ (main.py, config.py, db.py, routers/v1_ai.py, services/*)
└── sql/001_segma_schema.sql             # PostgreSQL 16 + pgvector HALFVEC(512)
```

| Layer | Owns | Explicitly Does NOT Own |
| :--- | :--- | :--- |
| **Frontend Core (`frontend/src/core/`)** | OAuth2 PKCE, graph, `History` Undo/Redo, XML changeset, offset, `extractViewportFrame()` | AI inference, DB access |
| **Frontend Segma (`frontend/src/segma/`)** | Web Worker SAM, grid lookup, 5-stage `CartoGeneralizer`, Smart Donut, Replace/Merge, UI design tokens | Trust scoring, JWT minting, storage |
| **Cloudflare Edge (`workers/`, Pages, R2)** | Static app, versioned `.onnx` CDN (`$0`), `/v1/tile-proxy` (Canary/Prod), 12–24h Cron Trigger | ML inference, DB queries |
| **Backend (`backend/app/`)** | OSM Session JWT, 1 locked CPU CLIP, `HALFVEC(512)` RAG, HMAC receipt, 2-signal trust + 5-layer defense, 6-class Bandit, DB compaction | Pixel persistence, SAM, OSM uploads |
| **Database (`sql/001_segma_schema.sql`)** | 8 lean `pgvector` tables (prompts, trust, arms, contributors, candidates, prototypes, flywheel, logs) | PostGIS/MVT, `h3`, raw geometries, pixels, raw usernames |

### Repository Git Policy (Owner-Confirmed)
- **Push to GitHub:** `docs/` (English), `docs/assets/branding/` (4 visual images via Git LFS; excluding color palette swatch), `docs/benchmarks/v1_local_benchmark_report.md`, `frontend/src/`, `frontend/scripts/`, `backend/`, `sql/`, `workers/`, `.github/`, `.gitattributes`, `.gitignore`, `.env.example`, `docker-compose.yml`, `THIRD_PARTY_LICENSES.md`.
- **Keep Locally (`.gitignore`):** `.env`, `docs/id/`, `segma_agent_memory_handoff.md`, `frontend/dist/`, `*.onnx`, raw color palette swatch, `node_modules/`, `.venv/`, test caches.

## 3. Core Data Flows

1. **Startup & Parallel `Scan (S)`:** On load, frontend fetches `GET /v1/prompts` once (6 classes, 7 global Negative Sinks, 6 Bandit policies), doubling as an automatic warm-up ping for scale-to-zero Cloud Run (`min-instances=0`). `Wand [M]` opens UI (`0%` GPU). `Scan [S]` captures frame via `extractViewportFrame()` (or Offscreen `/v1/tile-proxy` fallback), encodes `384–448px` WebP, and executes `Promise.all` across Web Worker SAM (with first-run `WarmingUp` state) and `POST /v1/scan-semantic-grid` (compact flat typed array `~2–3 KB`, native `12x12`–`16x16`, `2 s` timeout -> Zone Yellow fallback). `mousemove` evaluates strict `Red -> Green -> Yellow` order (`< 0.01 ms`).
2. **Click Lock, Local Commit & Verified Feedback:** Clicking Zone Green/Yellow extracts contour via 5-stage `CartoGeneralizer`, computes `shape_features`, and calls `POST /v1/classify-polygon` (`224x224` WebP -> `0.60 CLIP + 0.40 RAG` + HMAC `classification_receipt`). `Adopt [A]` commits **locally** to atomic `History` (`Ctrl+Z` reverts and drops queued feedback). Saving/uploading the OSM changeset returns `osm_changeset_id`, triggering `POST /v1/feedback` with Session JWT + receipt + verified changeset (`rejected` posts immediately).
3. **Scheduled Bandit, Compaction & Keepalive:** **Cloudflare Workers Cron Trigger** (12–24h, avoiding GitHub Actions 60-day disablement) calls `GET /health` (readiness + `db_size_mb`) and `POST /v1/internal/bandit-run` (pro-rated `0.98` decay, exact `carto_arm_contributors`, skip empty snapshots, keep last 14 logs, null processed embeddings `> 30d`, wake Supabase Free).

## 4. SDD Progressive-Disclosure Index

| Domain | Normative Spec | Related ADRs (`Accepted (Locked)`) | Ops / Testing / Plan |
| :--- | :--- | :--- | :--- |
| **Core OSM Fork, De-Branding & Sandbox** | [01-core-editor-and-debranding.md](specs/01-core-editor-and-debranding.md) | [ADR-0001](adr/0001-fork-and-debrand-rapid-osm-core.md), [ADR-0006](adr/0006-osm-sandbox-first-and-topology-safety-guardrails.md) | [PLAN.md](PLAN.md) (M1) |
| **Magic Wand, Web Worker SAM & 3-Zone Hover** | [02-magic-wand-and-openset.md](specs/02-magic-wand-and-openset.md) | [ADR-0002](adr/0002-client-side-webgpu-sam-and-cpu-onnx-clip.md), [ADR-0003](adr/0003-six-class-landuse-scope-and-openset-negative-sink.md) | [PLAN.md](PLAN.md) (M0.5, M2) |
| **5-Stage CartoGeneralizer & OSM Topology** | [03-cartographic-and-osm-rules.md](specs/03-cartographic-and-osm-rules.md) | [ADR-0006](adr/0006-osm-sandbox-first-and-topology-safety-guardrails.md) | [PLAN.md](PLAN.md) (M2) |
| **6-Class Bandit, HALFVEC RAG & Anti-Poisoning** | [04-hybrid-learning-and-trust.md](specs/04-hybrid-learning-and-trust.md) | [ADR-0004](adr/0004-hybrid-global-bandit-and-pgvector-rag-without-retraining.md) | [PLAN.md](PLAN.md) (M3–M4) |
| **REST API, Lean SQL DDL & RAM Tile Proxy** | [05-api-database-and-hosting.md](specs/05-api-database-and-hosting.md) | [ADR-0005](adr/0005-ram-only-imagery-processing-and-tos-compliance.md), [ADR-0007](adr/0007-zero-dollar-canary-hosting-and-keepalive-cron.md) | [DEPLOYMENT.md](DEPLOYMENT.md) |
| **UI Design System, S-Parcel Logo & iD Palette** | [06-ui-design-system-and-branding.md](specs/06-ui-design-system-and-branding.md) | [ADR-0008](adr/0008-lemonade-ui-design-system-and-osm-id-palette.md) | [PLAN.md](PLAN.md) (M1–M2) |
| **Hosting, Cost Guardrails, Rollback & Secrets** | [DEPLOYMENT.md](DEPLOYMENT.md) | [ADR-0007](adr/0007-zero-dollar-canary-hosting-and-keepalive-cron.md) | CD: `full-progressive` |
| **M0.5 Model Spike & Pre-Canary Verification** | [v1-first-local-test-plan.md](testing/v1-first-local-test-plan.md) | [ADR-0002](adr/0002-client-side-webgpu-sam-and-cpu-onnx-clip.md) | [PLAN.md](PLAN.md) (M0.5, M5) |

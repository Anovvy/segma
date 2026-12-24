# Deployment & Operations Contract

<!-- OWNED BY forge-spec (Locked after Owner approval) -->
## Hosting & Runtime Topology

- **CD Topology Enum:** `full-progressive` (`Local -> Canary -> Production`)

| Component | Runtime Host | Operational Notes |
| :--- | :--- | :--- |
| **Static Frontend App** | **Cloudflare Pages** | Serves `dist/segma.js` & `dist/segma.css`, custom domain, WAF rate limiting on `/v1/*` |
| **Client SAM `.onnx` (~35–40 MB)** | **Cloudflare R2** (`$0` egress) | Single locked winner, versioned filename + SHA-256 integrity verification |
| **Edge Tile Proxy & Keepalive Cron** | **Cloudflare Workers Free** (100k req/day) | Serves HTTPS-only allowlisted `/v1/tile-proxy` (Jakarta/Singapore PoPs, protecting Cloud Run request/egress quotas) and triggers 12–24h `/health` + `/v1/internal/bandit-run` (keeps Supabase Free awake `< 7d`; immune to GitHub Actions 60-day schedule auto-disablement) |
| **Backend ONNX CPU API** | **Google Cloud Run Always Free (`2 GiB RAM`, `2 vCPU`, `min-instances=0`, `max-instances=2`, request-based billing)** | FastAPI + single locked ONNX CPU CLIP winner (`< 1,500 MB` RSS budget) deployed in a **Tier 1 Always Free region** (e.g., `us-central1`, `us-east1`, or `us-west1`); startup `GET /v1/prompts` warms up scale-to-zero containers when the editor opens |
| **Database (`pgvector` Only)** | **Supabase Free (500 MB Lean Mode)** | PostgreSQL 16 + `pgvector HALFVEC(512)` ONLY (zero PostGIS), connected via **Supavisor Transaction Pooler (port `6543`, `statement_cache_size=0`)** for IPv4 compatibility |

- **Explicitly Rejected Hosts:** **Hugging Face Spaces Free** (Static SDK only; Docker SDK is paid), **GCP Always Free `e2-micro`** (`1 GB RAM` causes guaranteed OOM, `0.25` shared vCPU causes `5–20+ s` timeouts breaking the `2,000 ms` budget, `1 GB/mo` outbound egress cap), and **Render Free (`512 MB`)**.

## Cost & Tier Guardrails

- **Hard Ceiling:** **`$0/mo`** target across both Canary and initial Production (with transparent micro-egress caveat below).
- **No Auto-Upgrade:** Supabase Free MUST stay configured with **no auto-upgrade** enabled.
- **Cloud Run Always Free Guardrails:** Deploy strictly in a **Tier 1 region** (`us-central1`, `us-east1`, or `us-west1`; enforced in `cd.yml`, because Tier 2 regions like `asia-southeast2` do NOT qualify for Cloud Run Always Free quota). Note two nuances:
  - **`max-instances=2` bounds concurrency, not monthly cumulative usage:** Cost containment relies on GCP Budget Alerts (`$1` / `$5` warning) plus manual pause/kill-switch so usage stays within monthly Always Free limits (`2M` requests, `360k GB-s`, `180k vCPU-s`).
  - **API Egress Outside North America:** Cloud Run's `1 GiB/mo` egress free tier covers North America; direct JSON/MVT responses to Indonesian/APAC users incur micro-billing (~`$0.12/GiB`), while heavy tiles and ONNX models stay off Cloud Run on Cloudflare Workers & `$0`-egress R2.
- **Storage & Abuse Protection:**
  - `/health` exposes `pg_database_size(current_database())` as `db_size_mb`.
  - Alert threshold: **`350 MB` (`70%`)**.
  - Automatic shedding threshold: **`450 MB` (`90%`)** -> `/health` reports `"telemetry_shedding": true` and `POST /v1/feedback` skips non-essential flywheel inserts so DB never enters read-only lockout.
  - Scheduled compaction nulls processed `ai_feedback_flywheel.embedding_512d` older than `30 days`; `bandit_run_logs` skips empty snapshots (`rows_processed == 0`) and retains only the last **`14` runs**.
  - Rate limiting enforced on `/v1/scan-semantic-grid`, `/v1/classify-polygon`, and `/v1/tile-proxy` at both Cloudflare WAF and FastAPI middleware.
- **Manual Future Scale-Up Options (Require Explicit Owner Budget ACC):** Supabase Pro (`$25/mo`) at `~400 MB` sustained usage; Cloud Run `min-instances=1` (eliminating scale-to-zero cold starts) or higher `max-instances` cap if traffic exceeds Always Free quotas.

## Environment Matrix (Local / Canary / Production)

| Variable | Local (`docker compose`) | Canary (`$0/mo`) | Production (Initial `$0/mo`) |
| :--- | :--- | :--- | :--- |
| `OSM_API_BASE_URL` | `https://master.apis.dev.openstreetmap.org` | `https://master.apis.dev.openstreetmap.org` | `https://api.openstreetmap.org` *(only after explicit cutover ACC)* |
| `SEGMA_ALLOW_LIVE_OSM` | `false` | `false` | `true` *(explicit cutover flag)* |
| `ALLOW_TEST_USER_ID_HEADER` | `true` *(pytest only)* | `false` | `false` |
| `DB_STATEMENT_CACHE_SIZE` | `100` | `0` *(required port `6543`)* | `0` *(required port `6543`)* |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | Cloudflare Pages preview/Canary HTTPS origin | Custom production HTTPS origin |
| `SEGMA_API_BASE_URL` | `http://localhost:8000` | Cloud Run Canary HTTPS URL | Cloud Run Production HTTPS URL |
| `GCP_REGION` | *(unused locally)* | `us-central1` *(Tier 1 Always Free)* | `us-central1` *(Tier 1 Always Free)* |
| `SAM_MODEL_CDN_URL` | `/models/` | Cloudflare R2 versioned URL | Cloudflare R2 versioned URL |
| `CLIP_MODEL_ADAPTER` | Locked M0.5 winner | Locked M0.5 winner | Locked M0.5 winner |
| `ALLOWED_TILE_HOSTS` | Full Bing/Esri shard list | Full Bing/Esri shard list | Full Bing/Esri shard list |
| `MIN_BANDIT_SAMPLES` | `30` | `30` | `30` |
| `MIN_UNIQUE_USERS` | `5` | `5` | `5` |
| `BANDIT_WEEKLY_DECAY` | `0.98` | `0.98` | `0.98` |
| `OSM_CLIENT_ID` | Sandbox PKCE public ID | Sandbox PKCE public ID | Production PKCE public ID |

## DB Migration & Backup Strategy (Expand-Contract)

- **Forward-Only Numbered Migrations:** Schema changes live in `sql/001_segma_schema.sql`, `sql/002_*.sql`, etc., applied strictly via **Expand-Contract**:
  1. **Expand:** Add new nullable columns, tables, or `HALFVEC` indexes without breaking the running API version.
  2. **Migrate / Backfill:** Dual-read or run idempotent backfill scripts during low traffic.
  3. **Contract:** Drop deprecated columns/tables only in a follow-up release after rollback window expires.
- **Automated Nightly Backup:** Because Supabase Free omits automated PITR/daily backups, schedule a nightly `pg_dump` export (encrypted, stored in private non-public backup storage) retaining at least `7` daily snapshots and periodically test restore locally.

## Rollback SLO

| Failure Surface | Rollback Mechanism | Target SLO |
| :--- | :--- | :---: |
| **Frontend / Edge Worker** | Re-activate previous immutable deployment in Cloudflare Pages / Workers | **`< 15 min`** |
| **Backend API Container** | `gcloud run services update-traffic --to-revisions=<previous>=100` (instant Cloud Run revision traffic shift) | **`< 2 min`** |
| **Bandit Policy Regression** | Restore `arm_snapshot_before` JSONB from `bandit_run_logs` (last 14 runs) | **`< 2 min`** |
| **Database Schema / Data Loss** | Restore latest encrypted nightly `pg_dump` snapshot into fresh instance | **`< 30 min`** |

## Secret-Name Catalog
<!-- Secret NAMES only — NEVER write secret values -->
- `DATABASE_URL`
- `HASH_SALT`
- `JWT_SECRET`
- `RECEIPT_HMAC_SECRET`
- `BANDIT_CRON_SECRET`
- `CF_API_TOKEN`
- `GCP_WIF_PROVIDER`
- `GCP_SERVICE_ACCOUNT`
- `GCP_PROJECT_ID`
- `BACKUP_ENCRYPTION_KEY`
<!-- END OWNED BY forge-spec -->

<!-- OWNED BY forge-repo (Populated during Phase 3 Bootstrap) -->
## CI/CD Workflow Mapping (`cd.yml` topology)

| Workflow File | Trigger | Role |
| :--- | :--- | :--- |
| `.github/workflows/ci.yml` | `pull_request` on `main` | Deterministic `quality-and-tests` (scoped Brand Hygiene Guard, Python `ruff`/`pytest`, Node `vitest`/`build`, `docker compose config`), `security-scans` (Gitleaks, Semgrep, Trivy FS), `container-checks` (Hadolint + Trivy image), and advisory `agy-senior-devops-review` |
| `.github/workflows/release-please.yml` | `push` on `main` | Manages SemVer tags & `CHANGELOG.md` (manifest starts at `0.0.0`); calls `.github/workflows/cd.yml` via `workflow_call` with `id-token: write` for GCP OIDC |
| `.github/workflows/cd.yml` | `workflow_call` / `workflow_dispatch` | **`full-progressive`** pipeline: `build-dist` (immutable frontend artifact) -> `deploy-canary` (`canary` env: Cloud Run Always Free `segma-api-canary` + Cloudflare Pages/Workers) -> `promote-production` (`production` env: Owner-gated promotion) |
| `workers/wrangler.toml` | Cloudflare Cron `0 */12 * * *` | Edge `/v1/tile-proxy` + 12-hour `GET /health` & `POST /v1/internal/bandit-run` trigger (immune to GitHub Actions 60-day schedule disablement) |

## GitHub Environments & Repository Variables

- **Environments:**
  - `canary` — automatic deploy on release tag when `ENABLE_CANARY_DEPLOY == 'true'`.
  - `production` — **Required reviewers** = Project Owner (`Anovvy`); deployment branch/tag rule **MUST allow `main`** (because `workflow_call` from `release-please.yml` runs with `github.ref = main`).
- **Repository Variables:**
  - `ENABLE_CANARY_DEPLOY` (`true` / `false` — enables `deploy-canary` job)
  - `ENABLE_PROD_DEPLOY` (`true` / `false` — enables `promote-production` job)
  - `GCP_REGION` (default `us-central1` — **Tier 1 Always Free region required**, validated in `cd.yml`)
  - `CANARY_URL` / `PROD_URL` (displayed in GitHub Environment links)
  - `CANARY_API_URL` / `PROD_API_URL` *(optional fallback)* — passed to Wrangler as `SEGMA_API_BASE_URL` when the Cloud Run deploy step is skipped (e.g., Worker-only deploys)
  - `AGY_FALLBACK_MODELS` *(optional)* — override model fallback chain for `agy_devops_reviewer.py`
  - `AGY_MODEL_TIMEOUT_SECONDS` *(optional)* — per-model timeout in seconds (defaults to `90.0` in Python)
  - *(Note: `GCP_PROJECT_ID` from the Secret-Name Catalog is used in manual `gcloud` runbooks; OIDC auth in `cd.yml` resolves the project from `GCP_SERVICE_ACCOUNT`.)*

## Secrets Mapping (GitHub Secrets / OIDC)

- **Repository / Environment Secrets (names only — never values):**
  - `GEMINI_API_KEY` — Advisory AGY SDK PR reviewer (`ci.yml`)
  - `RELEASE_PLEASE_TOKEN` *(optional)* — Fine-grained PAT so Release PRs created by `release-please.yml` trigger required `on: pull_request` CI checks (falls back to `GITHUB_TOKEN` when unset)
  - `CF_API_TOKEN` — Cloudflare Pages / Workers deployment (`cd.yml`)
  - `GCP_WIF_PROVIDER` — GCP Workload Identity Federation provider for OIDC auth (`cd.yml`)
  - `GCP_SERVICE_ACCOUNT` — GCP deployer service account email (`cd.yml`)
  - `DATABASE_URL`, `HASH_SALT`, `JWT_SECRET`, `RECEIPT_HMAC_SECRET`, `BANDIT_CRON_SECRET`, `BACKUP_ENCRYPTION_KEY` — scoped per runtime host (bound to Cloud Run during initial service setup via Secret Manager / `--set-secrets`, Cloudflare Worker secrets, and backup job)

## Tag Redeploy & Rollback Runbook (`workflow_dispatch`)

1. **Frontend / Edge Worker-Only Rollback (Isolated from Cloud Run):** Re-activate the previous immutable deployment directly in **Cloudflare Dashboard** (Pages / Workers instant rollback, `< 15 min` SLO). This does **not** touch the Cloud Run backend.
2. **Full-Stack Tag Redeploy:** Run **Actions -> `CD Pipeline` -> `Run workflow`** with a previous known-good SemVer `release_tag` (e.g., `v1.0.0`). Because `cd.yml` has no component selector, this redeploys **both** Cloud Run (when GCP secrets and `backend/Dockerfile` exist at that tag) and Cloudflare Pages/Workers.
3. **Instant Backend Rollback (Cloud Run):** Shift `100%` traffic back to the prior healthy revision via `gcloud run services update-traffic <service> --region=us-central1 --to-revisions=<previous-revision>=100` (`< 2 min` SLO).
4. **Bandit Policy Rollback:** Restore `arm_snapshot_before` JSONB from `bandit_run_logs` (last `14` runs retained, `< 2 min` SLO).
5. **Database Recovery:** Restore latest encrypted nightly `pg_dump` snapshot into a clean PostgreSQL 16 + `pgvector` instance (`< 30 min` SLO).
<!-- END OWNED BY forge-repo -->

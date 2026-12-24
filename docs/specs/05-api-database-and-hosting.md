# Spec 05 — Backend REST API, Lean `pgvector` Schema & RAM Tile Proxy

## 1. Scope

Covers `backend/app/`, `sql/001_segma_schema.sql`, and local-dev `cors_tile_proxy.py`. Hosting topology, cost guardrails, environment matrix, expand-contract backup strategy, rollback SLOs, and secret-name catalog are canonically owned in [../DEPLOYMENT.md](../DEPLOYMENT.md).

## 2. Normative Contracts

### 2.1. Backend Runtime & Single Locked CLIP Service (`clip_service.py`)
- FastAPI + Uvicorn + `asyncpg` (Supavisor Transaction Pooler `statement_cache_size=0`) + `pgvector` (`HALFVEC(512)`) + `onnxruntime` CPU (`INT8`/`FP16`) + `pyjwt`.
- **Single Locked Winner (`CLIP_MODEL_ADAPTER`):** Selected upfront in Milestone 0.5 (`farslip`, `skyclip`, or `remoteclip`). No runtime model switcher or per-request `model_adapter` override exists in `v1.0.0`.
- **Dense Grid Calibration:** `384–448px` WebP (`<= 256 KB`) -> native `12x12`–`16x16` patch grid (MaskCLIP/ClearCLIP head for `ViT-B/32`), calibrated via `softmax(logit_scale * cosine_sim)` over 6 classes + unified 7-prompt global Negative Sink bank.
- **RAM-Only Imagery:** All WebP bytes and local-dev proxied tiles **MUST** decode in `io.BytesIO` and be freed (`del img`) in `finally` blocks—zero disk, DB, or R2 writes.

### 2.2. REST Endpoint Catalog (`backend/app/routers/v1_ai.py`)

Standard error envelope for all `4xx`/`5xx`: `{"error": {"code": "STRING_CODE", "message": "...", "details": {}}}`.

| Method & Path | Purpose | Request Contract | Response Contract | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| **`POST /v1/auth/session`** | Verify OSM token once & mint Session JWT | JSON: `{"osm_access_token": "..."}` (test override only when `ALLOW_TEST_USER_ID_HEADER=true`) | `{"session_jwt", "user_hash", "expires_in_s": 3600}` | `200`, `401`, `422`, `502` |
| **`GET /v1/prompts`** | Startup fetch: 6 classes, 7 Negative Sinks & 6 Bandit policies | None | `{"version": "1.0.0", "embedding_model", "classes", "negative_sinks", "policies"}` | `200` |
| **`POST /v1/scan-semantic-grid`** | Calibrated dense open-set grid | `multipart/form-data`: `image` (`384–448px` WebP, max `256 KB`), `bbox` JSON `"[w,s,e,n]"` | Flat typed arrays (`~2–3 KB`, `(0,0)` top-left): `{"grid_w", "grid_h", "latency_ms", "class_idx", "top1_q8", "neg_q8"}` | `200`, `400`, `413`, `422`, `429` |
| **`POST /v1/classify-polygon`** | `0.60 CLIP + 0.40 RAG` + HMAC receipt | `multipart/form-data`: `image` (`224x224` WebP, max `256 KB`), `shape_features` JSON | `{"candidates", "embedding_512d_b64", "embedding_model", "classification_receipt", "is_out_of_scope", "top_negative_sink"}` | `200`, `400`, `413`, `422`, `429` |
| **`POST /v1/feedback`** | Changeset-verified feedback | `Authorization: Bearer <jwt>`; JSON: `classification_receipt`, `embedding_512d_b64`, `osm_changeset_id`, `feedback_fingerprint`, `arm_id`, `action_type`, `duration_ms`, `edge_touched`, `final_osm_tag`, `iou_after_edit`, `vertex_delta`, `final_slider_m`, `shape_features` | `{"feedback_id", "segma_trust_score", "is_clean_sample", "quarantine_reason", "composite_reward", "rag_promoted"}` | `200`, `400`, `401`, `403`, `409`, `422`, `429`, `503` |
| **`GET /v1/tile-proxy`** | Local dev RAM proxy *(CF Worker in Canary/Prod)* | Query: `url` (HTTPS-only, full Bing/Esri shard allowlist, no redirects, DNS rebinding `is_global` check) | Streamed `image/*` (`<= 2 MB`, `<= 5 s`, `Cache-Control: no-store`, strict `Origin` CORS) | `200`, `400`, `403`, `413`, `502`, `504` |
| **`GET /health`** | Liveness, DB size & HF anti-sleep probe | None | `{"status", "db_ok", "db_size_mb", "telemetry_shedding", "active_clip_adapter"}` | `200`, `503` |
| **`POST /v1/internal/bandit-run`** | Bandit + decay + log prune + 30d compaction | Header: `X-Segma-Cron-Secret` (constant-time compare) | `{"run_id", "rows_processed", "decay_applied", "compacted_rows", "duration_ms"}` | `200`, `401`, `403` |

### 2.3. Lean PostgreSQL 16 + `pgvector` Schema (`sql/001_segma_schema.sql`)

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS osm_class_prompts (
    class_key         TEXT PRIMARY KEY,
    osm_tags          JSONB NOT NULL,
    clip_prompts      TEXT[] NOT NULL,
    default_scale     INT NOT NULL DEFAULT 3 CHECK (default_scale IN (1, 2, 3)),
    default_ortho     BOOLEAN NOT NULL DEFAULT FALSE,
    is_active         BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS user_trust_profiles (
    user_hash              TEXT PRIMARY KEY,
    segma_trust_score      REAL NOT NULL DEFAULT 0.20,
    internal_clean_edits   INT NOT NULL DEFAULT 0,
    is_vouched_validator   BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS carto_policy_arms (
    arm_id              SERIAL PRIMARY KEY,
    osm_class           TEXT NOT NULL REFERENCES osm_class_prompts(class_key),
    closing_radius_px   INT NOT NULL CHECK (closing_radius_px BETWEEN 0 AND 8),
    simplify_eps_m      REAL NOT NULL CHECK (simplify_eps_m BETWEEN 0.5 AND 12.0),
    ortho_enabled       BOOLEAN NOT NULL,
    default_scale       INT NOT NULL CHECK (default_scale IN (1, 2, 3)),
    is_default          BOOLEAN NOT NULL DEFAULT FALSE,
    weighted_reward_sum DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    weighted_trial_sum  DOUBLE PRECISION NOT NULL DEFAULT 2.0,
    clean_samples       INT NOT NULL DEFAULT 0,
    unique_contributors INT NOT NULL DEFAULT 0,
    last_decay_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bandit_class ON carto_policy_arms (osm_class);

CREATE TABLE IF NOT EXISTS carto_arm_contributors (
    arm_id      INT NOT NULL REFERENCES carto_policy_arms(arm_id) ON DELETE CASCADE,
    user_hash   TEXT NOT NULL REFERENCES user_trust_profiles(user_hash),
    PRIMARY KEY (arm_id, user_hash)
);

CREATE TABLE IF NOT EXISTS rag_prototype_candidates (
    id                  BIGSERIAL PRIMARY KEY,
    user_hash           TEXT NOT NULL REFERENCES user_trust_profiles(user_hash),
    osm_class           TEXT NOT NULL REFERENCES osm_class_prompts(class_key),
    embedding_model     TEXT NOT NULL,
    embedding_512d      HALFVEC(512) NOT NULL,
    shape_features      JSONB NOT NULL,
    trust_weight        REAL NOT NULL,
    quarantine_reason   TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rag_cand_model_class ON rag_prototype_candidates (embedding_model, osm_class);

CREATE TABLE IF NOT EXISTS rag_tag_prototypes (
    id                  BIGSERIAL PRIMARY KEY,
    osm_class           TEXT NOT NULL REFERENCES osm_class_prompts(class_key),
    embedding_model     TEXT NOT NULL,
    embedding_512d      HALFVEC(512) NOT NULL,
    shape_features      JSONB NOT NULL,
    consensus_count     INT NOT NULL CHECK (consensus_count >= 2),
    trust_weight_sum    REAL NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rag_hnsw ON rag_tag_prototypes USING hnsw (embedding_512d halfvec_cosine_ops);

CREATE TABLE IF NOT EXISTS ai_feedback_flywheel (
    id                    BIGSERIAL PRIMARY KEY,
    user_hash             TEXT NOT NULL REFERENCES user_trust_profiles(user_hash),
    osm_changeset_id      BIGINT,
    feedback_fingerprint  TEXT NOT NULL,
    segma_trust_score     REAL NOT NULL,
    arm_id                INT REFERENCES carto_policy_arms(arm_id),
    action_type           TEXT NOT NULL CHECK (action_type IN ('accepted', 'modified', 'rejected')),
    is_clean_sample       BOOLEAN NOT NULL DEFAULT TRUE,
    processed_by_bandit   BOOLEAN NOT NULL DEFAULT FALSE,
    quarantine_reason     TEXT CHECK (quarantine_reason IN ('too_fast', 'low_iou', 'edge_touched', 'rapid_reject_spree', 'semantic_contradiction')),
    predicted_tag         JSONB NOT NULL,
    final_osm_tag         JSONB,
    iou_after_edit        REAL,
    vertex_delta          INT,
    final_slider_m        REAL,
    slider_delta_m        REAL,
    composite_reward      REAL,
    embedding_model       TEXT NOT NULL,
    embedding_512d        HALFVEC(512),
    shape_features        JSONB NOT NULL,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_feedback_incremental ON ai_feedback_flywheel (processed_by_bandit, is_clean_sample);
CREATE INDEX IF NOT EXISTS idx_feedback_user_time ON ai_feedback_flywheel (user_hash, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_feedback_replay_guard ON ai_feedback_flywheel (osm_changeset_id, feedback_fingerprint) WHERE osm_changeset_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS bandit_run_logs (
    run_id              SERIAL PRIMARY KEY,
    rows_processed      INT NOT NULL,
    decay_applied       BOOLEAN NOT NULL,
    arm_snapshot_before JSONB NOT NULL,
    executed_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO osm_class_prompts (class_key, osm_tags, clip_prompts, default_scale, default_ortho) VALUES
('residential', '{"landuse": "residential"}', ARRAY['aerial top-down view of dense urban residential neighborhood housing blocks with closely packed roofs and narrow streets', 'suburban village residential settlement houses surrounded by yards from above'], 3, FALSE),
('farmland', '{"landuse": "farmland"}', ARRAY['aerial nadir view of irrigated green rice paddy terraces and segmented agricultural farmland fields', 'harvested brown cropped farmland plots and rural agriculture fields from above'], 3, FALSE),
('industrial', '{"landuse": "industrial"}', ARRAY['aerial view of large industrial factory buildings rectangular metallic warehouse roofs and logistics container yard', 'industrial estate manufacturing plant compound from above'], 3, TRUE),
('wood', '{"natural": "wood"}', ARRAY['dense dark green forest canopy woodland trees from top-down satellite view', 'natural tropical woods and contiguous tree cover'], 3, FALSE),
('water', '{"natural": "water"}', ARRAY['open water body lake reservoir or wide river surface from satellite top-down view', 'calm reflective river channel and natural lake water'], 3, FALSE),
('aquaculture', '{"landuse": "aquaculture"}', ARRAY['coastal rectangular man-made fish and shrimp aquaculture ponds divided by narrow earthen dikes', 'grid of flooded tambak brackish water ponds near coast from above'], 3, TRUE)
ON CONFLICT (class_key) DO NOTHING;

INSERT INTO carto_policy_arms (osm_class, closing_radius_px, simplify_eps_m, ortho_enabled, default_scale, is_default)
SELECT c.class_key, a.closing_px, a.eps_m, c.default_ortho, c.default_scale, a.is_def
FROM osm_class_prompts c
CROSS JOIN (VALUES (2, 3.0, TRUE), (1, 1.5, FALSE), (3, 5.0, FALSE), (4, 8.0, FALSE)) AS a(closing_px, eps_m, is_def)
WHERE NOT EXISTS (SELECT 1 FROM carto_policy_arms LIMIT 1);
```

## 3. Edge Cases & Error Handling

- **Supabase Free `450 MB` Telemetry Shedding:** When `pg_database_size() >= 450 MB`, `/health` sets `"telemetry_shedding": true` and `POST /v1/feedback` skips non-essential flywheel inserts (returning `503` with retryable code) so the DB never hits read-only lockout.
- **Transaction Pooler Prepared Statements:** `asyncpg.create_pool()` **MUST** honor `DB_STATEMENT_CACHE_SIZE=0` on Supavisor port `6543` to prevent `DuplicatePreparedStatementError`.
- **SSRF / DNS Rebinding on `/v1/tile-proxy`:** Reject non-HTTPS schemes, redirects, private/loopback resolved IPs (`not ip.is_global`), non-image MIME types, and streams `> 2 MB`.
- **Rate Limits & Oversized Uploads:** Return `413` on payloads `> 256 KB` (WebP) and `429` when per-IP/session limits trigger.

## 4. Acceptance Criteria

- [ ] `sql/001_segma_schema.sql` initializes cleanly on PostgreSQL 16 + `pgvector` with zero PostGIS, 8 tables, 6 class seeds, and 24 arm seeds.
- [ ] `GET /v1/prompts` returns all 6 classes, 7 global Negative Sinks, and 6 Bandit policies in one startup call.
- [ ] `POST /v1/scan-semantic-grid` returns compact flat typed arrays (`~2–3 KB`) within `< 1,500 MB` container RSS.
- [ ] `GET /v1/tile-proxy` passes SSRF, non-HTTPS, DNS-rebinding, size-cap, and full Bing/Esri shard allowlist tests.
- [ ] `/health` accurately reports `db_size_mb` and flips `telemetry_shedding: true` at `>= 450 MB`.

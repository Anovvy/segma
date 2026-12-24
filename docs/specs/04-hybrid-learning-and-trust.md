# Spec 04 — Hybrid Learning (6-Class Bandit + `HALFVEC` RAG) & Verified Anti-Poisoning

## 1. Scope

Covers `backend/app/services/bandit_rl_service.py`, `backend/app/services/rag_prototype_service.py`, `backend/app/services/trust_score_service.py`, and the server-verified 5-Layer Anti-Poisoning defense. Zero retraining (`SFT`/`LoRA`), zero `GSE 64D`, zero `H3`, and zero PostGIS exist in `v1.0.0`.

## 2. Normative Contracts

### 2.1. Loop 1 — 6-Class Global Incremental Decay Bandit
- **Context Key:** Strictly **`osm_class`** (6 contexts; policies served once at startup inside `GET /v1/prompts`).
- **Arm Selection:** Serve the `is_default = TRUE` arm until a candidate arm meets **both** `clean_samples >= 30` (`MIN_BANDIT_SAMPLES`) AND `unique_contributors >= 5` (`MIN_UNIQUE_USERS`, counted via exact `carto_arm_contributors`), then serve the promoted arm with highest `weighted_reward_sum / weighted_trial_sum`.
- **Composite Reward ($R \in [-1, +1]$):**
  $$R = w_{\text{adopt}} - \lambda_1 \cdot \text{Clamp}(1 - \text{IoU}_{\text{edit}}, 0, 1) - \lambda_2 \cdot \frac{|\Delta \text{slider}|}{\Delta_{\max}} - \lambda_3 \cdot \frac{|\Delta \text{vertex}|}{\max(N, 10)}$$
  - $w_{\text{adopt}} \in \{+1.0\text{ accepted}, +0.7\text{ modified}, -0.5\text{ rejected}\}$; $\lambda_1=0.60, \lambda_2=0.20, \lambda_3=0.20, \Delta_{\max}=11.5\text{ m}$; $N =$ initial `shape_features.vertex_count`; signed `slider_delta_m = final_slider_m - arm.simplify_eps_m`.
  - **Counterfactual Credit Assignment:** On `accepted`/`modified`, additionally credit the candidate arm in the same `osm_class` whose `simplify_eps_m` is closest to `final_slider_m` (weighted by `segma_trust_score`).
- **Incremental Cron & Bounds:** Processes `processed_by_bandit = FALSE AND is_clean_sample = TRUE`; updates `carto_arm_contributors (arm_id, user_hash) ON CONFLICT DO NOTHING`; applies pro-rated decay `0.98 ** (elapsed_hours / 168.0)` when `elapsed_hours >= 1.0`; **skips** `bandit_run_logs` inserts when `rows_processed == 0`; retains last **`14` snapshots**; clamps `closing_radius_px` `[0, 8]`, `simplify_eps_m` `[0.5, 12.0]`, `default_scale` `{1, 2, 3}`.

### 2.2. Loop 2 — `pgvector` HNSW (`HALFVEC(512)`) RAG Memory
- Store only L2-normalized irreversible `HALFVEC(512)` vectors, `embedding_model TEXT NOT NULL`, `shape_features`, and `osm_class` (zero pixels).
- Separate staging **`rag_prototype_candidates`** from promoted **`rag_tag_prototypes`** (HNSW `halfvec_cosine_ops`).
- **Inference Blend (`POST /v1/classify-polygon`):** Query top-`5` promoted neighbors matching active `embedding_model` with cosine similarity $s_i \ge 0.72$. For classes with matches: `0.60 * ZeroShotCLIP(c) + 0.40 * RAG_kNN(c)` (trust-weighted mean similarity). Classes with zero matches keep `1.00 * ZeroShotCLIP(c)`.
- **Strict Distinct-User Promotion ($K \ge 3$):** Promote L2-normalized cluster centroid (matching `osm_class`, `embedding_model`, cosine `>= 0.88`) **only** when `DISTINCT user_hash >= 3` OR `trust_weight_sum >= 1.50` across `>= 2` distinct `user_hash`es. Eligible rows: `is_clean_sample = TRUE OR quarantine_reason = 'semantic_contradiction'`.

### 2.3. 2-Signal `SegmaTrustScore` ($\in [0.10, 1.00]$) & 5-Layer Defense
- `user_hash = SHA256(f"{HASH_SALT}:{osm_user_id}")`, auto-upserted at `0.20`.
- `base = min(0.85, 0.20 + 0.65 * (1 - exp(-internal_clean_edits / 25.0)))`; if `is_vouched_validator = TRUE`, score is `max(base, 0.80)` (capped at `1.00`).
- **Verified 5-Layer Anti-Poisoning:**
  1. **Session JWT, Verified OSM Changeset & Anti-Replay:** Validate JWT (`POST /v1/auth/session`); verify `osm_changeset_id` ownership, `created_by=Segma 1.0.0`, and recency against OSM API; enforce unique `(osm_changeset_id, feedback_fingerprint)`; verify **HMAC-signed `classification_receipt`** covering `(embedding_sha256, embedding_model, top1_class, clip_score, exp)`.
  2. **Behavioral Anomaly Filter:** Standard `quarantine_reason` enum: `too_fast` (`duration_ms < 800`), `low_iou` (`< 0.30`), `edge_touched`, `rapid_reject_spree` (`>= 10` rejects / `60 s` via `idx_feedback_user_time`).
  3. **`SegmaTrustScore` Weighting** across Bandit and RAG sums.
  4. **Semantic Contradiction Quarantine:** Low-trust (`< 0.50`) override of verified `clip_score > 0.85` sets `quarantine_reason = 'semantic_contradiction'`.
  5. **Bandit `30/5` Gate & Hard Clamps.**

## 3. Edge Cases & Error Handling

- **Cold-Start Empty RAG:** When `rag_tag_prototypes` has zero matches above `0.72` for the active `embedding_model`, gracefully return `1.00 * ZeroShotCLIP(c)` for all 6 classes.
- **Model Mismatch / Forged Receipt:** Reject feedback with mismatched `embedding_model`, expired/invalid HMAC signature, or altered embedding bytes (`401`/`403`).
- **Replayed Changeset:** Duplicate `(osm_changeset_id, feedback_fingerprint)` returns `409 Conflict` without incrementing `internal_clean_edits` or trust.
- **Layer 4 Legitimate Override:** If `>= 3` distinct users override a false-confident CLIP prediction (`semantic_contradiction`), the cluster promotes cleanly into `rag_tag_prototypes` without needing manual admin intervention.
- **OSM API Outage During Verification:** Return `502`/`503` transient error so client retains queued feedback for retry rather than accepting unverified changesets.

## 4. Acceptance Criteria

- [ ] `carto_arm_contributors` guarantees repeat edits from 1 user count as `1` unique contributor.
- [ ] `bandit_run_logs` inserts `0` rows when `rows_processed == 0` and prunes to `<= 14` rows.
- [ ] Forged receipts, missing JWTs, and replayed changesets fail with `401`/`403`/`409`/`422`.
- [ ] Multi-persona `pytest` simulator proves `30/5` Bandit promotion, Counterfactual Credit, `0.98` decay, rollback, and `K >= 3` RAG promotion (including `semantic_contradiction` recovery).

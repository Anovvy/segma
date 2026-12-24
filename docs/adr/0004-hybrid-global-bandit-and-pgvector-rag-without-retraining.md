# ADR 0004 — Lean Hybrid Learning (`6-Class Bandit` + `HALFVEC RAG`), 2-Signal Trust & Verified Defense

## Status & Date
- **Status:** Accepted (Locked)
- **Date:** 2026-12-22
- **Related Docs:** [04-hybrid-learning-and-trust.md](../specs/04-hybrid-learning-and-trust.md), [05-api-database-and-hosting.md](../specs/05-api-database-and-hosting.md)

## Context
The initial draft included unused PostGIS/`ai_viewport_polygons`/`h3` scaffolding, unseeded 54-context Bandit arms without unique-user tracking, unseparated `VECTOR(512)` RAG tables without `embedding_model`, undefined OSM revert/history scraping, and unverified client-supplied `/v1/feedback` fields that allowed trivial bypass of all 5 anti-poisoning layers.

## Decision
1. Drop PostGIS, `ai_viewport_polygons`, MVT `.pbf`, `h3`, and raw geometry columns from `v1.0.0`. Use **PostgreSQL 16 + `pgvector HALFVEC(512)` ONLY**.
2. Simplify Loop 1 Bandit to **6 global `osm_class` contexts** (24 seeded arms, exact `carto_arm_contributors`, served inside `GET /v1/prompts`, pro-rated `0.98` decay, skip 0-row snapshots, retain last 14).
3. Split `rag_prototype_candidates` (staging) from `rag_tag_prototypes` (promoted HNSW `halfvec_cosine_ops`), store `embedding_model`, require `DISTINCT user_hash` on `K >= 3` promotion (incl. Layer 4 `semantic_contradiction` recovery), and blend `0.60/0.40` only on matched classes.
4. Simplify trust to **2 deterministic signals** (`internal_clean_edits` + `is_vouched_validator=TRUE` floor).
5. Enforce cryptographic Layer 1 verification: **Session JWT** (`POST /v1/auth/session`), server-checked unique `osm_changeset_id`, and **HMAC-signed `classification_receipt`**.

## Rejected Alternatives
1. **Retaining PostGIS MVT & `h3` with zero writers in `v1.0.0`:** Rejected as dead schema consuming Supabase Free storage.
2. **Trusting client-supplied `user_id`, `changeset_id`, and embeddings on `/v1/feedback`:** Rejected because it completely bypasses anti-poisoning.

## Consequences
- **Positive:** Tamper-proof anti-poisoning, seeded cold-start SQL, `~50%` vector storage savings, simpler runtime.
- **Negative:** Requires managing `JWT_SECRET`/`RECEIPT_HMAC_SECRET` and one verification GET to OSM API on changeset feedback.

# ADR 0007 — `$0/mo` Canary & Initial Production Hosting Stack (Cloud Run Always Free + Supabase Free Lean Mode)

## Status & Date
- **Status:** Accepted (Locked)
- **Date:** 2026-12-22
- **Related Docs:** [05-api-database-and-hosting.md](../specs/05-api-database-and-hosting.md), [DEPLOYMENT.md](../DEPLOYMENT.md)

## Context
Owner requires `$0/mo` hosting for both Canary and initial Production (`CD Topology: full-progressive`), keeping Supabase Free (`500 MB`, no auto-upgrade). Because **Hugging Face Spaces Free** only supports the Static SDK (no Docker SDK), and **GCP `e2-micro`** (`1 GB RAM`, `0.25` shared vCPU, `1 GB/mo` egress) cannot run ONNX CPU ViT-B, the backend targets **Google Cloud Run Always Free** (`2 GiB RAM`, `2 vCPU`, `min-instances=0`, `max-instances=2`, request-based billing). GitHub Actions `on: schedule` also auto-disables after 60 days without commits, and Supabase direct connections are IPv6-only.

## Decision
1. **Frontend & Model CDN:** **Cloudflare Pages** (WAF rate limits) + **Cloudflare R2** (`$0` egress, versioned + SHA-256 `.onnx`).
2. **Backend (Canary & Initial Production):** **Google Cloud Run Always Free (`2 GiB RAM`, `2 vCPU`, `min-instances=0`, `max-instances=2`, request-based billing)** deployed strictly in a **Tier 1 Always Free region** (`us-central1`, `us-east1`, or `us-west1`) with **GCP Budget Alerts**. Startup `GET /v1/prompts` acts as an automatic warm-up ping when the editor opens to mitigate scale-to-zero cold starts (`~4–10 s`).
3. **Edge Tile Proxy & Keepalive Cron:** **Cloudflare Workers Free** (100k req/day, PoP Jakarta/Singapore, never auto-disables on Git inactivity; protects Cloud Run quotas and keeps Supabase Free awake `< 7d`).
4. **Database (Lean Mode, NO Auto-Upgrade):** **Supabase Free (500 MB)** (`PostgreSQL 16 + pgvector HALFVEC(512)` ONLY) via **Supavisor Transaction Pooler port `6543` (`statement_cache_size=0`)**, protected by `db_size_mb` in `/health`, `350 MB` alert, `450 MB` telemetry shedding, 30-day embedding compaction, last-14 snapshot cap, and encrypted nightly `pg_dump`.
5. **Reject:** **Hugging Face Spaces Free** (Static SDK only, no Docker SDK), **GCP `e2-micro`**, and **Render Free (`512 MB`)**.
6. **Future Manual Scale-Up (Optional):** Supabase Pro (`$25/mo`) at `~400 MB`; Cloud Run `min-instances=1` (zero cold start) or higher `max-instances` cap if traffic exceeds Always Free quotas.

## Rejected Alternatives
1. **Hugging Face Spaces Free:** Rejected because Docker SDK requires a paid plan (Free tier supports Static SDK only).
2. **GCP Always Free `e2-micro`:** Rejected due to guaranteed OOM, severe CPU throttling (`5–20+ s`), and `1 GB/mo` egress cap.
3. **Render Free 512 MB:** Rejected due to guaranteed ONNX ViT OOM.
4. **GitHub Actions `on: schedule` as sole keepalive:** Rejected due to silent 60-day auto-disablement.

## Consequences
- **Positive:** True `$0/mo` stack within Always Free quotas, `2 GiB` / `2 vCPU` burst headroom, instant `< 2 min` Cloud Run revision traffic-shift rollback, IPv4-safe pooling, edge-fast proxy, ~50% smaller vectors, reliable cron.
- **Negative:** `min-instances=0` incurs `~4–10 s` cold start on first request (mitigated by startup `GET /v1/prompts` warm-up); requires Tier 1 US region selection and GCP Budget Alerts; Supabase Free needs ongoing `db_size_mb` monitoring.

# ADR 0007 — `$0/mo` Canary & Initial Production Hosting Stack (HF Spaces + Supabase Free Lean Mode)

## Status & Date
- **Status:** Accepted (Locked)
- **Date:** 2026-12-22
- **Related Docs:** [05-api-database-and-hosting.md](../specs/05-api-database-and-hosting.md), [DEPLOYMENT.md](../DEPLOYMENT.md)

## Context
Owner requires `$0/mo` hosting for both Canary and initial Production (`CD Topology: full-progressive`), keeping Supabase Free (`500 MB`, no auto-upgrade), and asked whether GCP `e2-micro` (`1 GB RAM`, `0.25` shared vCPU, `1 GB/mo` egress) suffices for ONNX CPU ViT-B. GitHub Actions `on: schedule` also auto-disables after 60 days without commits, and Supabase direct connections are IPv6-only.

## Decision
1. **Frontend & Model CDN:** **Cloudflare Pages** (WAF rate limits) + **Cloudflare R2** (`$0` egress, versioned + SHA-256 `.onnx`).
2. **Backend (Canary & Initial Production):** **Hugging Face Spaces Docker (16 GB RAM Free, no CC)**.
3. **Edge Tile Proxy & Keepalive Cron:** **Cloudflare Workers Free** (100k req/day, PoP Jakarta/Singapore, never auto-disables on Git inactivity).
4. **Database (Lean Mode, NO Auto-Upgrade):** **Supabase Free (500 MB)** (`PostgreSQL 16 + pgvector HALFVEC(512)` ONLY) via **Supavisor Transaction Pooler port `6543` (`statement_cache_size=0`)**, protected by `db_size_mb` in `/health`, `350 MB` alert, `450 MB` telemetry shedding, 30-day embedding compaction, last-14 snapshot cap, and encrypted nightly `pg_dump`.
5. **Reject:** **GCP `e2-micro`** and **Render Free (`512 MB`)**.
6. **Future Manual Scale-Up (Optional):** Supabase Pro (`$25/mo`) at `~400 MB`, Cloud Run Always Free / dedicated CPU (`max-instances` cap).

## Rejected Alternatives
1. **GCP Always Free `e2-micro`:** Rejected due to guaranteed OOM, severe CPU throttling (`5–20+ s`), and `1 GB/mo` egress cap.
2. **Render Free 512 MB:** Rejected due to guaranteed ONNX ViT OOM.
3. **GitHub Actions `on: schedule` as sole keepalive:** Rejected due to silent 60-day auto-disablement.

## Consequences
- **Positive:** True `$0/mo` stack, 16 GB RAM headroom, IPv4-safe pooling, edge-fast proxy, ~50% smaller vectors, reliable cron.
- **Negative:** Single HF Spaces replica can experience shared-CPU contention under bursts; Supabase Free needs ongoing `db_size_mb` monitoring.

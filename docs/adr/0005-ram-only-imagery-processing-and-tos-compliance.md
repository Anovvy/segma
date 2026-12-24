# ADR 0005 — RAM-Only Imagery Processing, Hardened Tile Proxy & ToS Compliance

## Status & Date
- **Status:** Accepted (Locked)
- **Date:** 2026-12-22
- **Related Docs:** [02-magic-wand-and-openset.md](../specs/02-magic-wand-and-openset.md), [05-api-database-and-hosting.md](../specs/05-api-database-and-hosting.md), [DEPLOYMENT.md](../DEPLOYMENT.md)

## Context
Commercial basemaps (Bing Aerial, Esri World Imagery) forbid scraping, persistent server-side tile caching, and training weights on their imagery. A single-shard `ecn.t0` allowlist breaks 75% of Bing tiles, and proxying high-QPS tiles through **Cloud Run Always Free** burns free-tier request/egress quotas and adds cross-region latency.

## Decision
1. Process all imagery exclusively in volatile RAM (`io.BytesIO -> del img`). Never persist Bing/Esri tiles or crops to disk, DB, R2, or committed test fixtures (test probes MUST use public-domain / CC0 / Sentinel-2 / OpenAerialMap imagery).
2. Load tiles with `crossOrigin="anonymous"` first; on CORS/taint fallback, stream through **Cloudflare Workers Free** `/v1/tile-proxy` in Canary/Production (FastAPI locally).
3. Enforce HTTPS-only, full Bing/Esri shard allowlist (`ecn.t0-t7`, `t0-t3.ssl.ak.dynamic`, `server.arcgisonline.com`, `services.arcgisonline.com`), `<= 2 MB` cap, `Content-Type: image/*`, `<= 5 s` timeout, no redirects, DNS rebinding `is_global` check, strict `Origin` CORS, and `Cache-Control: no-store`.
4. Persist only irreversible `HALFVEC(512)` CLIP vectors and scalar `shape_features`.

## Rejected Alternatives
1. **Single-shard `ecn.t0` allowlist:** Rejected because it returns `403` on most Bing tile requests.
2. **Routing production tile-proxy traffic through Cloud Run:** Rejected because it burns Cloud Run Always Free request/egress quotas and adds cross-region latency vs Cloudflare Jakarta/Singapore edge PoPs.

## Consequences
- **Positive:** Strict ToS compliance, zero SSRF/DNS-rebinding exposure, reliable multi-shard coverage, edge-fast fallback at `$0/mo`.
- **Negative:** Requires deploying one small Cloudflare Worker alongside Cloudflare Pages.

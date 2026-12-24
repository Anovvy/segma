# ADR 0002 — Web Worker WebGPU SAM, Upfront Model Spike & CPU ONNX CLIP

## Status & Date
- **Status:** Accepted (Locked)
- **Date:** 2026-12-22
- **Related Docs:** [02-magic-wand-and-openset.md](../specs/02-magic-wand-and-openset.md), [05-api-database-and-hosting.md](../specs/05-api-database-and-hosting.md), [v1-first-local-test-plan.md](../testing/v1-first-local-test-plan.md)

## Context
Segma needs `< 15 ms` interactive hover mask decoding and calibrated open-set grids within `$0/mo` (zero server GPUs). Maintaining 5 runtime model adapters and a switcher UI across Milestones 1–4 wastes effort, and main-thread WASM fallback freezes the map UI.

## Decision
1. Run an upfront **Milestone 0.5 Model Benchmark Spike (`PR-0.5`)** on 6 Indonesian scenes (CC0 / Sentinel-2 / OpenAerialMap fixtures only) comparing 2 SAM (`SlimSAM-77`, `MobileSAM`) and 3 CLIP (`FarSLIP`, `SkyCLIP`, `RemoteCLIP`) candidates, locking **1 SAM + 1 CLIP winner** before Milestones 1–4 (eliminating runtime switcher churn).
2. Run `onnxruntime-web` inside a dedicated **Web Worker** (`WebGPU` primary with `WarmingUp` state; `WASM SIMD` fallback via `COEP: credentialless` or single-threaded mode).
3. Serve versioned `.onnx` weights on Cloudflare R2 (`$0` egress) with **SHA-256 verification**.
4. Extract realistic **native `12x12`–`16x16` dense grids** from `384–448px` WebP on CPU ONNX (`< 1,500 MB` RSS), calibrated via `softmax(logit_scale * cosine_sim)`, returned as compact flat typed arrays (`~2–3 KB`).
5. Forbid disqualified models (`EdgeSAM`, `GeoRSCLIP`, `EdgeTAM`, `TinySAM`, `GeoSAM`, `RS-SAM`, `MeSAM`, `SAMRS`).

## Rejected Alternatives
1. **Deferring model benchmarking to Milestone 5 with runtime switcher:** Rejected as unnecessary churn implementing and stripping unused adapters.
2. **Main-thread WASM encoding:** Rejected because 3–8 s CPU runs freeze pan/zoom.
3. **Native `32x32` grids from `ViT-B/32`:** Rejected because `1024x1024` input takes 5–15+ s on 2 shared vCPU.

## Consequences
- **Positive:** Simpler codebase, responsive UI during fallback, realistic CPU budgets, verified R2 weight caching.
- **Negative:** Changing winners after Milestone 0.5 requires updating `fetch-models.mjs`, R2 assets, and `embedding_model`.

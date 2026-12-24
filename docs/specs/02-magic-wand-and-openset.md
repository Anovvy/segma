# Spec 02 — Interactive Magic Wand, Web Worker SAM & 3-Zone Open-Set Gating

## 1. Scope

Covers `frontend/src/segma/SamWebGpuEngine.js`, `frontend/src/segma/UiSegmaToolbar.js`, the Magic Wand UX state machine, calibrated 3-Zone open-set hover gating, and the 5 mandatory frontend production safeguards.

## 2. Normative Contracts

### 2.1. UX State Machine (2-Button Flow)
Segma `v1.0.0` exposes `Segma Wand [M]` (UI only, `0%` GPU) and single button `Scan [S]`. A separate `Re-scan View` button **MUST NOT** exist.

```mermaid
stateDiagram-v2
    [*] --> ScreeningMode: "Startup Default (0% GPU)"
    ScreeningMode --> WandIdle: "Press Segma Wand [M] (UI Only, 0% GPU)"
    WandIdle --> ScreeningMode: "Press [M] again (tensor.dispose)"
    WandIdle --> WarmingUp: "First Scan [S] (WebGPU WGSL Compile)"
    WarmingUp --> Scanning: "Worker Ready"
    WandIdle --> Scanning: "Subsequent Scan [S]"
    Scanning --> HoverActive: "Promise.all: Web Worker SAM + Dense CLIP Grid Ready"
    HoverActive --> Scanning: "Pan/Zoom then press Scan [S] again"
    HoverActive --> DraftLocked: "Left-click Zone Green or Zone Yellow"
    DraftLocked --> HoverActive: "Press Reject [Esc]"
    DraftLocked --> AdoptedInGraph: "Press Adopt [A] (Local History + Queue Feedback)"
    AdoptedInGraph --> HoverActive: "Ctrl+Z (Atomic Single Undo + Drop Queued Feedback)"
```

### 2.2. Web Worker SAM Engine (`SamWebGpuEngine.js`)
1. `onnxruntime-web` **MUST** execute inside a dedicated **Web Worker** using `COEP: credentialless` (or single-threaded WASM SIMD when `!crossOriginIsolated`) so Bing/Esri tiles keep loading and pan/zoom never freezes.
2. Primary provider: `webgpu`; automatic failover: `wasm` (`WASM SIMD`).
3. Exactly **1 locked SAM winner** (`SlimSAM-77` or `MobileSAM`, `Apache 2.0`, `~35–40 MB`) is selected in Milestone 0.5 ([v1-first-local-test-plan.md](../testing/v1-first-local-test-plan.md)). No runtime model switcher exists in `v1.0.0`. Disqualified models (`EdgeSAM`, `EdgeTAM`, `TinySAM`, `GeoSAM`, `RS-SAM`, `MeSAM`) **MUST NOT** be integrated.
4. Weights on Cloudflare R2 (`SAM_MODEL_CDN_URL`) **MUST** use versioned filenames and verify a pinned **SHA-256 checksum** before caching in Cache API.

### 2.3. Parallel `Scan (S)` & Strict Ordered 3-Zone Hover Gating
1. Capture `384x384`–`448x448` WebP (`~40–100 KB`) in RAM and run `Promise.all` across Web Worker SAM encoder (`~0.6–1.0 s` steady-state) and `POST /v1/scan-semantic-grid` (compact flat typed arrays `~2–3 KB`, native `12x12`–`16x16` grid, `(gx=0, gy=0)` top-left origin, upsampled client-side).
2. **Single Global 7-Prompt Negative Sink Bank (`Class 0`):** `"asphalt road or highway"`, `"airport runway or concrete parking lot"`, `"bare soil construction dirt or quarry"`, `"sports pitch or stadium"`, `"individual single house roof"`, `"white cloud or dark cloud shadow"`, `"sand beach or bare rock"`. Scores calibrated via `softmax(logit_scale * cosine_sim)`, `neg_score = sum(neg_probs)`.
3. **Strict Ordered `mousemove` Lookup (`< 0.01 ms`):**
   ```text
   1. IF      top1_target < 0.22 OR neg_score >= 0.65         -> Zone Red
   2. ELSE IF top1_target >= 0.55 AND top1_target > neg_score -> Zone Green
   3. ELSE                                                    -> Zone Yellow
   ```
   - **Zone Red:** **MUST NOT** render Shadow Preview; muted tooltip `"Outside 6 landuse classes"` (optional `id`: `"Di luar 6 kelas landuse"`). Non-clickable unless `"Free SAM Override"` is enabled.
   - **Zone Green:** Colored live Shadow Preview (`< 15 ms`), solid outline, floating class tag pill; left-click -> `DraftLocked`.
   - **Zone Yellow:** Neutral dashed Shadow Preview + explicit `?` badge (`--segma-brand-peach`); left-click -> `DraftLocked` with manual 6-class selector.

### 2.4. Five Mandatory Frontend Safeguards & Toolbar Contract
1. **Dual-Path Imagery Offset:** Path A (`extractViewportFrame()`) **MUST NOT** re-apply `imageryOffset(dx, dy)`; Path B (Offscreen `/v1/tile-proxy` fallback) **MUST** apply `imageryOffset(dx, dy)` exactly once.
2. **CORS / Tainted Canvas Blocker:** Request tiles with `crossOrigin="anonymous"`; fall back to allowlisted RAM-only `/v1/tile-proxy` (Cloudflare Workers Free in Canary/Prod, FastAPI locally).
3. **VRAM Leak Prevention:** Call `tensor.dispose()` before every new `Scan (S)`, on Wand off (`M`), and on Worker teardown.
4. **OSM Node & Relation Caps:** `MAX_AUTO_INNER = 8`; warn above `1,500` nodes; hard cap `< 1,900` nodes.
5. **In-Memory Duplicate Check:** Live `rbush` overlap check prior to `Adopt [A]` routing `IoU > 0.40` to `actionReplaceGeometry`.
- **`UiSegmaToolbar.js`:** Inline S-Parcel SVG logo, `Wand [M]`, `Scan [S]`, `Smoothness` slider (`0.5–12.0 m`), `[ 90 deg ]` (`Q`), `"Free SAM Override"`, manual theme toggle. **MUST NOT** include `Re-scan View`, runtime model switchers, or `Auto-Clip` toggle. Styled per [06-ui-design-system-and-branding.md](06-ui-design-system-and-branding.md).

## 3. Edge Cases & Error Handling

- **First-Run Shader Compilation (`WarmingUp`):** First `Scan (S)` compiles WebGPU WGSL shaders (`~2–5 s`); steady-state `< 1,500 ms` SLA applies after `WarmingUp` finishes.
- **Backend Grid Timeout (`2,000 ms`):** On `AbortController` timeout or HTTP error, keep the SAM embedding active and degrade cells to **Zone Yellow** (manual tag selection enabled) rather than blocking `Scan (S)`.
- **WebGPU `device.lost`:** Catch event, dispose broken buffers, transparently fail over to `WASM SIMD` in the Web Worker, and notify the mapper without losing graph edits.
- **Checksum Mismatch on `.onnx` Fetch:** Reject corrupted cached weights, purge Cache API entry, and surface a clear retryable load error.

## 4. Acceptance Criteria

- [ ] `ScreeningMode` and `WandIdle` consume `0%` GPU; exiting via `M` triggers `tensor.dispose()`.
- [ ] Web Worker keeps map pan/zoom responsive during WASM fallback encoding.
- [ ] `Red -> Green -> Yellow` gating has zero boolean gaps or overlaps across unit tests.
- [ ] `2,000 ms` backend timeout degrades cleanly to Zone Yellow without crashing.
- [ ] 20x consecutive `Scan (S)` runs show zero monotonic VRAM growth in Chromium.
- [ ] Hard cap blocks graph commits `>= 1,900` nodes and caps Smart Donut inner ways at `8`.

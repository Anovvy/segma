# Third-Party Licenses & Apache-2.0 Compatibility Policy

Segma is distributed under the **Apache License, Version 2.0** (see [LICENSE](LICENSE)).

---

## 1. License Hygiene & Compatibility Policy

To preserve legal compatibility with **Apache-2.0** distribution and keep Segma eligible for both open-source and commercial mapping workflows:

- **Allowed Licenses (Dependencies, Bundled Code, & Model Weights):**
  - `Apache-2.0`
  - `MIT`
  - `ISC`
  - `BSD-2-Clause` / `BSD-3-Clause`
  - `PostgreSQL License`
  - `CC0-1.0`
- **Strictly Forbidden (`MUST NOT` Enter This Repository or Distribution):**
  - **`GPLv2-only`** (legally incompatible with `Apache-2.0` per FSF license guidance)
  - `GPL-3.0` / `AGPL-3.0` / `SSPL`
  - `CC-BY-NC*` / `CC-BY-NC-SA` (e.g., `GeoRSCLIP`)
  - Non-commercial research licenses (e.g., `EdgeSAM` NTU S-Lab License 1.0)
- **Automated Verification:** Once `frontend/package.json` and `backend/requirements.txt` land in Milestone 1, CI (`ci.yml`) will enforce automated dependency & license hygiene checks alongside `Trivy`.

---

## 2. Upstream Core Attribution (Planned Milestone 1 Fork)

Segma forks core OpenStreetMap editing primitives from **Rapid** (derived from **OpenStreetMap iD**), distributed under the permissive **ISC License** (fully compatible with `Apache-2.0` when the copyright and permission notice below is retained).

```text
ISC License

Copyright (c) 2017-present, OpenStreetMap iD / Meta Rapid Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

---

## 3. Planned Runtime Dependencies & Model Candidates (All Permissive)

| Component | License | Compatibility with Apache-2.0 |
| :--- | :--- | :--- |
| `@openstreetmap/id-tagging-schema` | `ISC` | Compatible |
| `onnxruntime-web` / `onnxruntime` | `MIT` | Compatible |
| `@turf/*`, `rbush`, `esbuild`, `vitest` | `MIT` / `ISC` | Compatible |
| `fastapi`, `uvicorn`, `httpx`, `pyjwt` | `MIT` / `BSD-3-Clause` | Compatible |
| `asyncpg`, `numpy` | `Apache-2.0` / `BSD-3-Clause` | Compatible |
| `pgvector` (PostgreSQL extension & client) | `PostgreSQL License` | Compatible |
| `pillow` | `MIT-CMU` (HPND) | Compatible |
| `SlimSAM-77`, `MobileSAM`, `RemoteCLIP` | `Apache-2.0` | Compatible |
| `FarSLIP`, `SkyCLIP` | `MIT` | Compatible |

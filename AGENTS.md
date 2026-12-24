<!-- harness-template-version: 3.1.1 -->
# Segma — Project Engineering Card

## Project Context
- **Tech Stack:** JavaScript (ESBuild, onnxruntime-web, @turf/*, rbush, Vitest) + Python 3.12 (FastAPI, asyncpg, pgvector, onnxruntime CPU, Pytest, Ruff) + PostgreSQL 16 (pgvector HALFVEC) + Cloudflare Pages/R2/Workers + Google Cloud Run Always Free (2 GiB / 2 vCPU)
- **Default Protected Branch:** `main`
- **Deployment Topology:** `full-progressive` (`full-progressive` | `direct-prod` | `package-release` | `ci-only`)
- **Local Verification Commands:** *(backend/frontend checks apply once their Milestone 1 scaffolds exist)*
  - Edge Worker: `node --check workers/src/index.js`
  - Lint: `ruff check backend/app backend/tests` *(when `backend/app` exists)*
  - Test: `pytest backend/tests && npm --prefix frontend test` *(when manifests exist)*
  - Build: `node frontend/scripts/build.mjs` *(when `frontend/scripts/build.mjs` exists)*

## SDD Documents & Source of Truth
- Orientation entrypoint: `docs/ARCHITECTURE.md`
- Product scope & KPIs: `docs/PRD.md`
- Deployment & operations contract: `docs/DEPLOYMENT.md` (`full-progressive`)
- Living roadmap & Backlog: `docs/PLAN.md`
- Domain contracts: `docs/specs/01-core-editor-and-debranding.md` through `docs/specs/06-ui-design-system-and-branding.md`
- Locked ADRs: `docs/adr/0001-*.md` through `docs/adr/0008-*.md` (all `Accepted (Locked)`)
- Verification plan: `docs/testing/v1-first-local-test-plan.md`
- *(Global language, security, SDD hierarchy, Spec-Sync, tiered PR sizing `400–800` soft / `<= 3,000` hard, and Plugin ACC rules are enforced via CodeAnvil `rules/AGENTS.md`.)*

## Execution & Workflow
- **Daily Default:** Lead Agent handles 1–2 file edits directly; delegate scoped features to `.agents/agents/*.md` sub-agents (reuse existing roles first).
- **Escalation (Owner-invoked):** Suggest `/boost` (deep bugs/algorithms/core refactors), `/swarm` (2–3+ disjoint parallel tracks with 6 guardrails & explicit `@verifier`), or `/teamwork` (multi-milestone migrations/rewrites) when warranted.
- **Pre-PR Gate:** Run CodeAnvil **`verify-pr`** (local lint/test/build + `verify_pr_local.py` diff-size, hygiene, and spec/deployment drift check) before opening or updating any PR.

## Git & Release Conventions
- **Branches:** `feat/*`, `fix/*`, `chore/*`, `refactor/*`, `docs/*` — never push directly to `main` or merge PRs (Owner-only).
- **Atomic Conventional Commits:** `<type>(<scope>): <summary>` + at least one `- ` bullet point in the body.
  - Allowed types (matching `guard_git.py`): `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `ci`, `perf`, `build`, `style`, `revert`.
- **Versioning & Notes:** SemVer (`vMAJOR.MINOR.PATCH`) via `release-please` (`CHANGELOG.md` + GitHub Releases).

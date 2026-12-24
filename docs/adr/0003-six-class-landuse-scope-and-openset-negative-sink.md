# ADR 0003 — Six-Class Scope, Unified Negative Sink & Strict 3-Zone Precedence

## Status & Date
- **Status:** Accepted (Locked)
- **Date:** 2026-12-22
- **Related Docs:** [PRD.md](../PRD.md), [02-magic-wand-and-openset.md](../specs/02-magic-wand-and-openset.md)

## Context
Earlier drafts mixed a global 7-prompt Negative Sink bank with conflicting per-class SQL strings and used unordered boolean thresholds for Zone Red / Green / Yellow that left both a dead gap (`top1=0.60, neg=0.62`) and an overlap (`top1=0.70, neg=0.66`).

## Decision
1. Lock `v1.0.0` strictly to **6 core classes**: `landuse=residential`, `landuse=farmland`, `landuse=industrial`, `natural=wood`, `natural=water`, `landuse=aquaculture`.
2. Unify on **one global 7-prompt Negative Sink Bank (`Class 0`)**; drop per-class `negative_sinks` from `osm_class_prompts`.
3. Enforce **strict ordered `if / else if / else` precedence**: `Red` (`top1 < 0.22 OR neg >= 0.65`) -> `Green` (`top1 >= 0.55 AND top1 > neg`) -> `Yellow` (`else`).
4. Defer `building=yes`, `Automatic Zone Mode`, and Topological `Auto-Clip` to `v1.1+`; reject separate `Re-scan View` button and TerraLab Chatbot.

## Rejected Alternatives
1. **Per-class SQL `negative_sinks` arrays:** Rejected because mixing target classes into negative sinks distorts softmax calibration.
2. **Unordered boolean predicates per zone:** Rejected due to proven dead-zone and overlap bugs.

## Consequences
- **Positive:** Gap-free, overlap-free 3-Zone classification; single source of truth; crisp 2-button UX (`M` + `S`).
- **Negative:** Users needing `building=yes`, batch scanning, or corridor auto-clip wait for `v1.1+`.

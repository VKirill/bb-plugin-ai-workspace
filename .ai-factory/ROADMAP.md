---
title: AI Workspace for BB
owner: VKirill
status: done
---
# Project Roadmap

> Manage the unmodified AI Workspace engine and explicitly shared project knowledge from BB.

## Milestones

- [x] **Native BB foundation** — independent plugin, AI Factory configuration and structured modules.
- [x] **Engine management** — explicit machine selection, verified installation, updates and binary rollback.
- [x] **Workspace management** — approved snapshots, groups, notes, dependencies and service events.
- [x] **Chat access** — thread-scoped read-only tools and optional AI Factory documents.
- [x] **Release readiness** — verified `254b3a6` on three clean systems (18/18 steps each on Linux, macOS and Windows) and tested disconnect/reconnect in an isolated BB 0.52.0 before rollout.
- [x] **Cross-machine research (v0.2.0)** — federated `list`/`search`/`read` across all BB machines, digest-verified hub cache for offline hosts, `bb ai-workspace` CLI, default `all` chat scope, and folder search/deduplication.

## Completed

| Milestone | Date |
|---|---|
| Native BB foundation | 2026-12-12 |
| Engine management | 2026-12-12 |
| Workspace management | 2026-12-12 |
| Chat access | 2026-12-12 |
| Release readiness | 2026-12-13 |
| Cross-machine research (v0.2.0) | 2026-12-13 |

The [implementation plan](PLAN.md) records the baseline evidence. [Release checks](../docs/engine.md#verification-before-rollout) apply to the candidate, not an earlier revision.

---
id: aiw-architecture
type: architecture
owner: VKirill
title: Structured Modules — Technical Layers
status: in progress
---
# Architecture

Three independently built entry points. No business logic in entry files.

```text
app.tsx    → machines/ui + agent-context/ui → typed server contract
server.ts  → machines/handlers → BB host list + explicit host client
host.ts    → machines/handlers → services → repositories → models
```

| Boundary | Ownership |
|---|---|
| machines | Enrolled machines, availability and routing. No implicit default target. |
| engine | Release policy, platform selection, download, verification, isolated executable selection. |
| workspace | Project identity, document preview, approved snapshots and isolated CLI execution. |
| sharing | Membership, notes, publication changes, directional links and event impact. |
| agent-context | Thread grants, reference lookup and scoped read-only MCP calls. |
| models | Pure value checks and transitions. No I/O, React or BB runtime. |
| ui | Native BB navigation and controls. No host paths, download URLs or shell commands supplied by the browser. |

## Storage and failure boundaries

The BB daemon provides a persistent data directory per plugin and machine. Store each candidate separately. Verify bytes before extraction and run a version probe before switching the activation manifest atomically. Keep the prior selection for binary rollback, not database recovery. Never change PATH or overwrite a system installation.

## Workspace isolation

The server resolves opaque folder and environment IDs through BB. Each host keys an isolated mirror by project ID and canonical checkout path. The CLI runs only in the mirror with a plugin-owned database and explicit config. Registration alone publishes nothing. Preview lists upstream defaults, top-level Markdown in docs and optional AI Factory materials. Approved files are snapshots, never live links. Refreshing a snapshot requires a new approval.

Thread grants default to off and bind to the environment, project, path and host. A group read requires current shared membership. The host resolves references from publication metadata, not client paths. It uses the official current-project MCP bridge for each document and verifies its digest. Neither the plugin nor the agent writes to the engine database directly.

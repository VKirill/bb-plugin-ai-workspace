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
app.tsx    → engine/ui → typed server contract
server.ts  → machines/handlers → BB host list + explicit host client
host.ts    → engine/handlers → services → repositories → models
```

| Boundary | Ownership |
|---|---|
| machines | Enrolled machines, availability and routing. No implicit default target. |
| engine | Release policy, platform selection, download, verification, isolated executable selection. |
| models | Pure value checks and transitions. No I/O, React or BB runtime. |
| ui | Native BB navigation and controls. No host paths, download URLs or shell commands supplied by the browser. |

## Storage and failure boundaries

The BB daemon provides a persistent data directory per plugin and machine. Store each candidate separately. Verify bytes before extraction and run a version probe before switching the activation manifest atomically. Keep the prior selection for binary rollback, not database recovery. Never change PATH or overwrite a system installation.

## Next modules

Add workspace, sharing and agent-context modules only with their first working behavior. Resolve project and checkout identity per host. Use upstream commands and scoped MCP, not direct writes to the engine database. Do not mix registered project membership with access approval.

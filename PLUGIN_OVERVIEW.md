## What you get

AI Workspace gives BB a native control panel and cross-machine research layer over the unmodified [lee-to/ai-workspace](https://github.com/lee-to/ai-workspace) engine. Install, check, update, and roll back verified upstream binaries per machine without touching system PATH or global databases.

- **Cross-machine research (`bb ai-workspace`)**: run `status`, `list`, `search`, and `read` from any chat, provider, or terminal — or use the native agent tools `ai_workspace_list`, `ai_workspace_search`, and `ai_workspace_read`.
- **Hub cache for offline machines**: online machines are queried live, while approved snapshots and notes from offline laptops or desktops remain searchable from a SHA-256 verified BB server cache. Revoking access purges cached copies immediately.
- **Explicit document approval**: registration publishes nothing by default. Review every proposed file (including `README`, manifests, `docs/*.md`, and optional `.ai-factory/` Markdown) before approving a snapshot. Files matching secret or key patterns are rejected automatically.
- **Groups, notes, and dependency impact**: organize connected projects into cross-machine groups, store project notes outside Git, map directional dependencies, and check which dependent projects an announced change affects.
- **Per-chat access controls**: expand **Workspace** in any chat to switch between all approved projects across machines (default), shared groups across machines, current project only, or off.

## Requirements

- Persistent BB machines running macOS (Apple Silicon or Intel), GNU Linux (arm64 or x64), or Windows (x64).
- Outbound HTTPS access to GitHub on each target machine to download and verify official releases from [lee-to/ai-workspace](https://github.com/lee-to/ai-workspace), plus a system `tar` binary (bsdtar on Windows).
- No external account, API key, or paid service is required.

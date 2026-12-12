---
title: Engine lifecycle
status: in progress
tags: [host, releases]
---
# Machine-local engine lifecycle

```text
Select machine → Read active.json
Check          → GitHub latest stable release → Show available version
Install/update → Verify archive → Extract named file → Probe version → Switch selection
Rollback       → Probe previous binary → Switch selection
```

- The host fetches metadata from GitHub's latest release endpoint for `lee-to/ai-workspace`. No client-provided repositories, commands, URLs or custom tags.
- Archive checks compare SHA-256 with the release manifest and GitHub asset digest when available. They check integrity, not an independent publisher signature.
- Requires network access to GitHub and an available `tar` supporting the selected format (Windows: ZIP via bsdtar). Targets are Apple Silicon and Intel macOS, GNU Linux arm64 and x64, Windows x64.
- Activation stores version selections below BB's per-machine plugin data directory. It does not change shell profiles or initialize a project. The version probe uses an isolated database path.
- Explicit registration initializes a plugin-owned mirror, not the BB checkout. The engine uses a private database and configuration. Published files are snapshots; changing the original never updates a snapshot automatically.
- A failed download or probe leaves the active selection intact. Rollback switches the program, not database contents. Older staged binaries are retained on disk; cleanup is not automated in this milestone.

## Verification before rollout

- [x] Verify the install, upgrade, bad checksum and rollback sequence with official archives on Apple Silicon.
- [x] Baseline: `aadbb63` passed 18/18 bench steps on each of Linux, macOS and Windows. The standard bench does not run the optional network test.
- [x] Baseline: the isolated macOS BB panel at `6c40329` installed 1.7.0, registered a project, shared a plan, joined a group and revoked access.
- [ ] Repeat the clean benches on the release candidate. Check the actual BB panel after a disconnect: retry an unknown grant, explicitly disable it and repeat an impact lookup after reconnecting.

See [operator instructions](../README.md) and the [roadmap](../.ai-factory/ROADMAP.md).

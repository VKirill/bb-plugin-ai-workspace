---
title: AI Workspace for BB
status: in progress
tags: [bb-plugin, typescript]
---
# AI Workspace for BB

A standalone control panel for the original [lee-to/ai-workspace](https://github.com/lee-to/ai-workspace) program. The BB plugin and the upstream engine update independently. This repository does not contain a fork or a copy of the upstream program.

> [!IMPORTANT]
> Development build. The current panel manages engine versions. It does not register projects, publish files or add agent tools yet.

## Operator workflow

1. Open **AI Workspace** and select a connected persistent BB machine.
2. Check for updates or select Install. The chosen machine downloads the latest stable build from GitHub.
3. After an update, use the previous version button to switch binaries back if needed.

See [engine behavior and limits](docs/engine.md), [architecture](.ai-factory/ARCHITECTURE.md) and [implementation plan](.ai-factory/PLAN.md).

## Development

Use Node.js 24 and BB 0.52 with the matching plugin SDK. After cloning, install local AI Factory skills with `ai-factory init --agents universal --mcp "" --skills all` (do not reset the checked-in config).

```sh
npm ci
npm run typecheck
npm test
npm run build
```

The optional integration check `AIW_NETWORK_TEST=1 npm test` downloads, verifies and executes official GitHub builds in an isolated temporary directory. Standard tests do not need GitHub. See [the upstream MIT license](https://github.com/lee-to/ai-workspace/blob/main/LICENSE).

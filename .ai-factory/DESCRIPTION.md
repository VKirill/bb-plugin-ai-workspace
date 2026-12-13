---
id: aiw-description
type: description
owner: VKirill
title: AI Workspace for BB
status: in progress
tags: [bb-plugin, ai-workspace]
---
# Product

Build an independent BB control panel for [lee-to/ai-workspace](https://github.com/lee-to/ai-workspace).
An operator selects a machine, sees its active version, checks for stable releases and installs or updates on demand.
The plugin does not fork the upstream Rust code. Its releases and the engine's releases are independent.

## Scope

- First milestone: native BB panel, explicit machine selection, verified download, isolated activation, previous binary recovery.
- Project controls: register a BB folder or checkout on its machine. Review and approve individual document snapshots, manage groups, notes, dependencies and service events.
- Chat & cross-machine research: new chats default to cross-machine read-only research (`all`) over explicitly approved documents and notes across all BB machines (online live + verified BB server cache for offline machines). Per-chat controls can narrow to `groups`, `project`, or `off`. Available via `bb ai-workspace` CLI and native tools `ai_workspace_list`, `ai_workspace_search`, `ai_workspace_read`. Optional AI Factory discovery reads existing Markdown without creating preset files.
- AI Factory guides development here. Runtime integration with AIF Helper, Project Folders and Hindsight must remain optional.
- No implicit access to projects, credentials, personal chat history or the user's global AI Workspace database.

## Stack

TypeScript, BB plugin SDK, React, Zod, Node.js host workers. Target stable BB 0.52 and the matching SDK.

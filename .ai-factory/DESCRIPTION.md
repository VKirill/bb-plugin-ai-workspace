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
- Next: workspace registration, group membership, document previews and sharing, service graph, events and scoped agent reads.
- AI Factory guides development here. Runtime integration with AIF Helper, Project Folders and Hindsight must remain optional.
- No implicit access to projects, credentials, personal chat history or the user's global AI Workspace database.

## Stack

TypeScript, BB plugin SDK, React, Zod, Node.js host workers. Target stable BB 0.52 and the matching SDK.

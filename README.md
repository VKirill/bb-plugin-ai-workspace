---
title: AI Workspace for BB
status: active
tags: [bb-plugin, typescript]
---
# AI Workspace for BB

![AI Workspace — Cross-machine knowledge for BB](docs/preview.png)

A standalone control panel for the original [lee-to/ai-workspace](https://github.com/lee-to/ai-workspace) program. The BB plugin and the upstream engine update independently. This repository does not contain a fork or a copy of the upstream program.

> [!IMPORTANT]
> Installing the engine shares nothing. Registration and document approval are separate from granting read access to a chat.

## Operator workflow

1. Open **AI Workspace** and select a connected persistent BB machine.
2. Check for updates or select Install. The chosen machine downloads the latest stable build from GitHub.
3. After an update, use the previous version button to switch binaries back if needed.

## Connect a project

1. Choose **Показать папки BB**, filter by name or path in **Поиск папки или пути**, select a folder or checkout and click **Проверить папку**. Expand **Текст файла** to review each proposed file, including upstream defaults and optional AI Factory documents.
2. Select the files to publish or choose **Подключить без документов**. The plugin copies only approved versions. To publish an edit, preview it again and select **Открыть эту версию**. Use **Закрыть доступ** to revoke a snapshot (this also removes it from the BB server offline cache immediately).
3. In **Группы**, joining a group makes published snapshots and notes available to group members across BB machines. **Карта зависимостей** is separate: linking projects does not grant document access.
4. Use **События** to announce a change and **Кого затронуло** to check its impact. An error is not an empty result. Retry the check after reconnecting.

## Cross-machine research & chat access

Expand **Workspace** in any chat. The default is **Все одобренные проекты (все машины)** — read-only research across explicitly approved documents and notes on all BB machines. Unapproved files always stay closed. Online machines are queried live; offline machines serve their approved documents and notes from the verified BB server cache.

You can narrow or disable any chat at any time: **Проект и группы (все машины)**, **Только этот проект**, or **Выключено**.

Agents and operators can use the read-only BB CLI command or native tools:

- `bb ai-workspace status` — show current chat access mode and online/cached machines
- `bb ai-workspace list [--machine <name>] [--project <name>] [--group <name>]` (tool: `ai_workspace_list`)
- `bb ai-workspace search <query> [--machine <name>] [--project <name>] [--group <name>] [--limit <n>]` (tool: `ai_workspace_search`)
- `bb ai-workspace read <ref>` (tool: `ai_workspace_read`)

> [!WARNING]
> **Доступ неизвестен** means BB could not confirm the setting. The previous grant may still apply. Use **Повторить** to reload it or **Отключить доступ** to revoke it. Confirm the selector shows **Выключено**.

## Documentation

- [Engine behavior and limits](docs/engine.md)
- [Architecture](.ai-factory/ARCHITECTURE.md)
- [Roadmap](.ai-factory/ROADMAP.md) and [implementation plan](.ai-factory/PLAN.md)

## Development

Use Node.js 24 and BB 0.52 with the matching plugin SDK. After cloning, install local AI Factory skills with `ai-factory init --agents universal --mcp "" --skills all` (do not reset the checked-in config).

```sh
npm ci
npm run typecheck
npm test
npm run build
```

`npm test` runs `npm run lint` first. ESLint checks TypeScript style and keeps direct filesystem and process imports out of services and models. Checks do not rewrite files. Set `LOG_LEVEL=debug` for optional operation diagnostics; look for `[FIX:workspace]` in the BB server log.

The optional integration check `AIW_NETWORK_TEST=1 npm test` downloads, verifies and executes official GitHub builds in an isolated temporary directory. Standard tests do not need GitHub. See [the upstream MIT license](https://github.com/lee-to/ai-workspace/blob/main/LICENSE).

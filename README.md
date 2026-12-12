---
title: AI Workspace for BB
status: in progress
tags: [bb-plugin, typescript]
---
# AI Workspace for BB

A standalone control panel for the original [lee-to/ai-workspace](https://github.com/lee-to/ai-workspace) program. The BB plugin and the upstream engine update independently. This repository does not contain a fork or a copy of the upstream program.

> [!IMPORTANT]
> Development build. Installing the engine shares nothing. Registration and document approval are separate from granting read access to a chat.

## Operator workflow

1. Open **AI Workspace** and select a connected persistent BB machine.
2. Check for updates or select Install. The chosen machine downloads the latest stable build from GitHub.
3. After an update, use the previous version button to switch binaries back if needed.

## Connect a project

1. Choose **Показать папки BB**, select a folder or checkout and click **Проверить папку**. Expand **Текст файла** to review each proposed file, including upstream defaults and optional AI Factory documents.
2. Select the files to publish or choose **Подключить без документов**. The plugin copies only approved versions. To publish an edit, preview it again and select **Открыть эту версию**. Use **Закрыть доступ** to revoke a snapshot.
3. In **Группы**, joining a group makes published snapshots and notes available to its members on the same machine. **Карта зависимостей** is separate: linking projects does not grant document access.
4. Use **События** to announce a change and **Кого затронуло** to check its impact. An error is not an empty result. Retry the check after reconnecting.

## Control chat access

Expand **Workspace** in the chat. The default is **Выключено**. Choose **Только этот проект** or **Проект и его группы** for a registered checkout. The read-only tools `ai_workspace_list` and `ai_workspace_read` list approved references and read one at a time. Leaving the last shared group revokes access to that peer's references.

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

<!-- bb-project-folders:agents:start -->
# AI Workspace for BB

Follow the BB Service workspace standards. Keep system docs in English, operator messages in Russian. Before edits read .ai-factory/DESCRIPTION.md, .ai-factory/ARCHITECTURE.md and .ai-factory/rules/base.md. Follow the active AI Factory plan; use the local .agents/skills/aif-* workflows.

- app.tsx, server.ts and host.ts only wire BB to src/modules/. Keep the engine lifecycle separate from workspace data and agent context.
- Preserve the original lee-to/ai-workspace engine. Never patch, vendor or globally install it. Only explicit user actions may activate verified official stable releases.
- Run npm run typecheck, npm test and npm run build. Before a release run test-bench on Linux, macOS and Windows. Live installs are GitHub-only.
- BB owns .bb/chats; do not edit or commit chat history.
<!-- bb-project-folders:agents:end -->

---
id: aiw-rules
type: rules
owner: VKirill
status: active
---
# Implementation rules

- Follow Structured Modules (Technical Layers). Handlers validate input, services coordinate, repositories handle I/O, models express policy.
- Maintain one contract per boundary. Keep optional integrations out of the installation path.
- Use only fixed upstream release URLs and verified archives. Reject unrecognized versions, targets and digests. Never execute commands provided by clients.
- Keep host operations explicit, cancellable and scoped. No silent fallback to another machine. No global installation.
- Default to no sharing; show every proposed file before approval, including implicit upstream presets.
- Use isolated temporary data in tests. Run typecheck, tests and BB build before push. Never install a path on the live server.

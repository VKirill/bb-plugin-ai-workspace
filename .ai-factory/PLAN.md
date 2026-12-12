---
id: aiw-plan
type: plan
owner: VKirill
status: done
---
# AI Workspace implementation

## Foundation

- [x] Create the private repository and the BB section; link the working directory.
- [x] Configure AI Factory, English artifacts, Russian interactions and Structured Modules.
- [x] Build the machine selector and the independent release manager.
- [x] Check the actual upstream release in an isolated directory and test failed updates.

## Workspace management

- [x] Register selected BB folders and checkouts with a preview of implicit shares.
- [x] Manage groups, documents, notes and dependencies. Show affected services and events.
- [x] Add scoped read-only agent tools, per-chat controls and optional AIF integration.
- [x] Verify on the three clean OS benches and test the live UI before rollout.
  - `aadbb63`: Linux, macOS and Windows each passed 18/18 clean bench steps on BB 0.52.0 using a Git bundle of the pushed revision.
  - Browser on isolated macOS BB at `6c40329`: installed engine 1.7.0, shared only the AIF plan, joined a group and revoked access. The subsequent change only adjusted test dependencies. No production rollout.

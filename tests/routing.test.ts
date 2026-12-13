import { createHash } from "node:crypto";
import { expect, test, vi } from "vitest";
import { createFakePluginHost, makeHostResponse, makeThreadResponse } from "@get-bb/plugin-sdk/testing";
import plugin from "../server";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

test("never routes to a different machine or accepts a client URL", async () => {
  const call = vi.fn(async () => ({ current: null, previous: null, latest: null, system: "test" }));
  const { bb, harness } = createFakePluginHost({
    pluginId: "ai-workspace",
    sdk: { hosts: { list: async () => [
      makeHostResponse({ id: "mac", name: "Mac", status: "connected" }),
      makeHostResponse({ id: "pc", name: "PC", status: "disconnected" }),
    ] } },
    experimental_callHostRpc: call,
  });
  try {
    plugin(bb);
    expect(await harness.behavior.callRpc("machines", null)).toHaveLength(2);
    for (const params of [{ hostId: "pc" }, { hostId: "other" }, { hostId: "mac", url: "untrusted" }]) {
      await expect(harness.behavior.callRpc("engine", { ...params, action: "install" })).rejects.toThrow();
    }
    expect(call).not.toHaveBeenCalled();
    await harness.behavior.callRpc("engine", { hostId: "mac", action: "status" });
    expect(call).toHaveBeenCalledWith(expect.objectContaining({ hostId: "mac", input: { action: "status" } }));
  } finally {
    await harness.lifecycle.dispose();
  }
});

test("cross-machine research defaults to all, caches for offline hosts, and enforces explicit off", async () => {
  const threadId = "first";
  const projectId = "example";
  const macKey = "bb-" + "a".repeat(24);
  const ovhKey = "bb-" + "b".repeat(24);
  const macDocText = "# Mac API\nBilling webhook schema v2.";
  const ovhDocText = "# OVH Deploy\nAngie proxy routing rules.";
  const macDigest = sha(macDocText);
  const ovhDigest = sha(ovhDocText);
  const macRef = sha(JSON.stringify([macKey, "file", "docs/api.md", macDigest]));
  const ovhRef = sha(JSON.stringify([ovhKey, "file", "docs/deploy.md", ovhDigest]));
  const ovhNoteRef = sha(JSON.stringify([ovhKey, "note", "ops", "Restart angie cleanly"]));

  let ovhOnline = true;
  let threadUnavailable = false;
  let path = "/project";

  const macProjects = [{
    key: macKey, name: "billing-api", groups: ["core"],
    documents: [{ ref: macRef, path: "docs/api.md", digest: macDigest, text: macDocText }],
    notes: [],
  }];
  const ovhProjects = [{
    key: ovhKey, name: "edge-proxy", groups: ["infra"],
    documents: [{ ref: ovhRef, path: "docs/deploy.md", digest: ovhDigest, text: ovhDocText }],
    notes: [{ ref: ovhNoteRef, label: "ops", content: "Restart angie cleanly" }],
  }];

  const { bb, harness } = createFakePluginHost({
    pluginId: "ai-workspace",
    sdk: {
      hosts: { list: async () => [
        makeHostResponse({ id: "mac", name: "Mac mini", status: "connected" }),
        makeHostResponse({ id: "ovh", name: "OVH Server", status: ovhOnline ? "connected" : "disconnected" }),
      ] },
      threads: { get: async () => {
        if (threadUnavailable) throw new Error("offline");
        return makeThreadResponse({ id: threadId, projectId, environmentId: "env" });
      } },
      environments: { get: vi.fn(async () => ({
        id: "env", projectId, hostId: "mac", path, status: "ready",
        lifecycle: { phase: "active" }, hostLifecycle: "active",
      })) },
    },
    experimental_callHostRpc: async ({ hostId, method, input }) => {
      if (method === "context") return { key: macKey, result: JSON.stringify({ key: macKey, groups: ["core"] }) };
      if (method === "catalog") {
        const req = input as { ref?: string };
        const projects = hostId === "mac" ? macProjects : ovhProjects;
        if (req.ref) {
          if (hostId === "mac" && req.ref === macRef) return { result: macDocText };
          if (hostId === "ovh" && req.ref === ovhRef) return { result: ovhDocText };
          throw new Error("missing");
        }
        return { projects };
      }
      throw new Error("unexpected method " + method);
    },
  });

  const access = (mode?: string) => harness.behavior.callRpc("access", { threadId, mode });
  const list = (args: Record<string, unknown> = {}, id = threadId) =>
    harness.behavior.callAgentTool("ai_workspace_list", args, { threadId: id, projectId });
  const search = (args: Record<string, unknown>, id = threadId) =>
    harness.behavior.callAgentTool("ai_workspace_search", args, { threadId: id, projectId });
  const read = (ref: string, id = threadId) =>
    harness.behavior.callAgentTool("ai_workspace_read", { ref }, { threadId: id, projectId });

  try {
    plugin(bb);
    // Default mode is "all"
    expect(await access()).toBe("all");

    // Live cross-machine list sees both Mac mini and OVH Server
    const liveList = JSON.parse(String(await list()));
    expect(liveList.mode).toBe("all");
    expect(liveList.items).toHaveLength(2);
    expect(liveList.machines.every((m: { source: string }) => m.source === "live")).toBe(true);

    // Cross-machine search finds matches across both machines
    const searchRes = JSON.parse(String(await search({ query: "angie" })));
    expect(searchRes.total).toBe(2);
    expect(searchRes.hits[0].hostId).toBe("ovh");

    // Take OVH offline: cached approved docs and notes remain readable from hub cache!
    ovhOnline = false;
    const offlineList = JSON.parse(String(await list()));
    const ovhMachine = offlineList.machines.find((m: { id: string }) => m.id === "ovh");
    expect(ovhMachine.online).toBe(false);
    expect(ovhMachine.source).toBe("cache");
    expect(await read(`ovh:${ovhRef}`)).toBe(ovhDocText);
    expect(await read(`ovh:${ovhNoteRef}`)).toBe("Restart angie cleanly");

    // Narrow to "project": only current project on mac is allowed; ovh ref is refused
    expect(await access("project")).toBe("project");
    expect(await read(`mac:${macRef}`)).toBe(macDocText);
    expect(await read(`ovh:${ovhRef}`)).toContain("недоступно");

    // Failed settings lookup when narrowed throws; explicit off still works offline
    threadUnavailable = true;
    await expect(access()).rejects.toThrow("offline");
    expect(await access("off")).toBe("off");
    threadUnavailable = false;
    expect(await list()).toContain("недоступно");

    // Moving checkout path while narrowed to groups refuses reads
    expect(await access("groups")).toBe("groups");
    path = "/other";
    expect(await list()).toContain("недоступно");
    path = "/project";

    // Explicit "all" re-enables full cross-machine research
    expect(await access("all")).toBe("all");
    const cliStatus = await harness.behavior.runCli(["status"], { threadId, projectId });
    expect(cliStatus.exitCode).toBe(0);
    expect(JSON.parse(cliStatus.stdout).mode).toBe("all");

    const cliSearch = await harness.behavior.runCli(["search", "webhook", "--machine", "Mac"], { threadId, projectId });
    expect(cliSearch.exitCode).toBe(0);
    const parsedCliSearch = JSON.parse(cliSearch.stdout);
    expect(parsedCliSearch.total).toBe(1);
    expect(parsedCliSearch.hits[0].ref).toBe(`mac:${macRef}`);

    const cliRead = await harness.behavior.runCli(["read", `mac:${macRef}`], { threadId, projectId });
    expect(cliRead.exitCode).toBe(0);
    expect(cliRead.stdout.trim()).toBe(macDocText);
  } finally {
    await harness.lifecycle.dispose();
  }
});

test("deduplicates BB folders by canonical project path and prefers project root over checkout", async () => {
  const { bb, harness } = createFakePluginHost({
    pluginId: "ai-workspace",
    sdk: {
      hosts: { list: async () => [makeHostResponse({ id: "mac", name: "Mac", status: "connected" })] },
      projects: { list: async () => [{
        id: "proj_1", name: "Alpha", kind: "standard", gitRemoteUrl: null,
        sources: [{ id: "src_1", projectId: "proj_1", hostId: "mac", path: "/work/alpha/" }],
      }] },
      environments: { list: async () => [
        {
          id: "env_dup", projectId: "proj_1", hostId: "mac", path: "/work/alpha", name: "main",
          branchName: "main", status: "ready", lifecycle: { phase: "active" }, hostLifecycle: "active",
        },
        {
          id: "env_wt", projectId: "proj_1", hostId: "mac", path: "/work/alpha-wt", name: "feat",
          branchName: "feat", status: "ready", lifecycle: { phase: "active" }, hostLifecycle: "active",
        },
      ] },
    },
  });
  try {
    plugin(bb);
    const list = await harness.behavior.callRpc("folders", { hostId: "mac" }) as Array<{ id: string; name: string }>;
    expect(list.map(f => f.id)).toEqual(["folder:src_1", "checkout:env_wt"]);
  } finally {
    await harness.lifecycle.dispose();
  }
});

test("revoking a snapshot immediately removes it from hub cache even if host later goes offline", async () => {
  const key = "bb-" + "c".repeat(24);
  const secretDoc = "Temporary approved doc.";
  const digest = sha(secretDoc);
  const ref = sha(JSON.stringify([key, "file", "docs/temp.md", digest]));
  let online = true;
  let shared = [{ ref, path: "docs/temp.md", digest, text: secretDoc }];

  const { bb, harness } = createFakePluginHost({
    pluginId: "ai-workspace",
    sdk: {
      hosts: { list: async () => [makeHostResponse({ id: "mac", name: "Mac", status: online ? "connected" : "disconnected" })] },
      projects: { list: async () => [{
        id: "proj_1", name: "Alpha", kind: "standard", gitRemoteUrl: null,
        sources: [{ id: "src_1", projectId: "proj_1", hostId: "mac", path: "/work/alpha" }],
      }] },
      environments: { list: async () => [] },
    },
    experimental_callHostRpc: async ({ method }) => {
      if (method === "workspace") {
        shared = [];
        return {
          key, registered: true, revision: "r2", files: [], skipped: [],
          state: { name: "Alpha", shared: [], groups: [], notes: [] },
          network: { peers: [], links: [], events: [], affected: [] },
        };
      }
      if (method === "catalog") {
        return { projects: [{ key, name: "Alpha", groups: [], documents: shared, notes: [] }] };
      }
      throw new Error("unexpected " + method);
    },
  });

  try {
    plugin(bb);
    // Warm the cache while doc is approved
    const before = JSON.parse(String(await harness.behavior.callAgentTool("ai_workspace_search", { query: "Temporary" }, { threadId: "t1", projectId: "proj_1" })));
    expect(before.total).toBe(1);

    // Revoke via workspace RPC -> must immediately refresh hub cache
    await harness.behavior.callRpc("workspace", {
      hostId: "mac", folderId: "folder:src_1",
      action: { type: "manage", key, revision: "r1", change: { type: "revoke", path: "docs/temp.md" } },
    });

    // Take host offline -> revoked doc must NOT remain in hub cache!
    online = false;
    const after = JSON.parse(String(await harness.behavior.callAgentTool("ai_workspace_search", { query: "Temporary" }, { threadId: "t1", projectId: "proj_1" })));
    expect(after.total).toBe(0);
    expect(await harness.behavior.callAgentTool("ai_workspace_read", { ref: `mac:${ref}` }, { threadId: "t1", projectId: "proj_1" })).toContain("недоступно");
  } finally {
    await harness.lifecycle.dispose();
  }
});

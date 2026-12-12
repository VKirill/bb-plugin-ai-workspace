import { expect, test, vi } from "vitest";
import { createFakePluginHost, makeHostResponse, makeThreadResponse } from "@get-bb/plugin-sdk/testing";
import plugin from "../server";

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

test("failed settings read never changes the grant; explicit off revokes it without a host", async () => {
  const threadId = "first";
  const projectId = "example";
  const key = "bb-" + "a".repeat(24);
  let unavailable = false;
  let path = "/project";
  const { bb, harness } = createFakePluginHost({
    pluginId: "ai-workspace",
    sdk: {
      hosts: { list: async () => [makeHostResponse({ id: "mac", status: "connected" })] },
      threads: { get: async () => {
        if (unavailable) throw new Error("offline");
        return makeThreadResponse({ id: threadId, projectId, environmentId: "env" });
      } },
      environments: { get: vi.fn(async () => ({
        id: "env", projectId, hostId: "mac", path, status: "ready",
        lifecycle: { phase: "active" }, hostLifecycle: "active",
      })) },
    },
    experimental_callHostRpc: async () => ({ key, result: "approved" }),
  });
  const access = (mode?: string) => harness.behavior.callRpc("access", { threadId, mode });
  const list = (id = threadId) => harness.behavior.callAgentTool("ai_workspace_list", {}, { threadId: id, projectId });
  try {
    plugin(bb);
    expect(await access()).toBe("off");
    expect(await access("groups")).toBe("groups");
    unavailable = true;
    await expect(access()).rejects.toThrow("offline");
    unavailable = false;
    expect(await access()).toBe("groups");
    expect(await list()).toBe("approved");
    expect(await list("other")).not.toBe("approved");
    path = "/other";
    expect(await list()).not.toBe("approved");
    path = "/project";
    unavailable = true;
    expect(await access("off")).toBe("off");
    unavailable = false;
    expect(await list()).not.toBe("approved");
  } finally { await harness.lifecycle.dispose(); }
});

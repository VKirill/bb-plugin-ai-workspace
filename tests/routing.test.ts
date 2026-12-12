import { expect, test, vi } from "vitest";
import { createFakePluginHost, makeHostResponse } from "@get-bb/plugin-sdk/testing";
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

// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { fireEvent } from "@testing-library/react";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";

test("requires explicit selection and triggers installation from the panel", async () => {
  const app = await loadPluginApp(() => import("../app"));
  const engine = vi.fn((input: unknown) => ({
    current: (input as { action: string }).action === "install" ? "1.7.0" : null, latest: null, previous: null, system: "darwin / arm64",
  }));
  const view = renderSlot(app.navPanels[0]!, { subPath: "" }, {
    rpc: { machines: () => [{ id: "mac", name: "Mac mini", online: true }], engine },
  });
  try {
    const machine = await view.findByRole("button", { name: "Mac mini" });
    expect(engine).not.toHaveBeenCalled();
    fireEvent.click(machine);
    fireEvent.click(await view.findByRole("button", { name: "Установить" }));
    await view.findByRole("button", { name: "Обновить" });
    expect(engine.mock.calls.map(([input]) => input)).toEqual([
      { hostId: "mac", action: "status" }, { hostId: "mac", action: "install" },
    ]);
  } finally {
    view.unmount();
  }
});

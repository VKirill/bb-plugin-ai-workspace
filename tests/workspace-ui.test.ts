// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { fireEvent, waitFor } from "@testing-library/react";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";

test("previews implicit files but only submits the selected AIF revision", async () => {
  const app = await loadPluginApp(() => import("../app"));
  const file = { path: ".ai-factory/PLAN.md", digest: "a".repeat(64) };
  const key = "bb-" + "0".repeat(24);
  const workspace = vi.fn(() => ({
    registered: false, key, revision: "preview", skipped: [], state: null, network: null,
    files: [
      { path: "README.md", digest: "b".repeat(64), text: "Private", implicit: true },
      { ...file, text: "Plan", implicit: false },
    ],
  }));
  const ui = renderSlot(app.navPanels[0]!, { subPath: "" }, {
    rpc: {
      machines: () => [{ id: "mac", name: "Mac", online: true }],
      engine: () => ({ current: "1.7.0", latest: null, previous: null, system: "macOS" }),
      folders: () => [{ id: "checkout:one", name: "Project" }], workspace,
    },
  });
  try {
    fireEvent.click(await ui.findByRole("button", { name: "Mac" }));
    fireEvent.click(await ui.findByRole("button", { name: "Показать папки BB" }));
    fireEvent.change(await ui.findByRole("combobox"), { target: { value: "checkout:one" } });
    expect(workspace).not.toHaveBeenCalled();
    fireEvent.click(ui.getByRole("button", { name: "Проверить папку" }));
    await ui.findByRole("button", { name: "Подключить без документов" });
    fireEvent.click(ui.getByRole("checkbox", { name: /PLAN.md/ }));
    fireEvent.click(ui.getByRole("button", { name: "Подключить и открыть: 1" }));
    await waitFor(() => expect(workspace).toHaveBeenLastCalledWith({
      hostId: "mac", folderId: "checkout:one", action: { type: "register", key, files: [file] },
    }));
  } finally { ui.unmount(); }
});

test("chat control starts disabled and updates only the current thread", async () => {
  const app = await loadPluginApp(() => import("../app"));
  const segment = app.threadContextSegments.find(s => s.id === "workspace-access")!;
  const access = vi.fn((input: unknown) => (input as { mode?: string }).mode ?? "off");
  const ui = renderSlot({ component: segment.details! }, {
    threadId: "first", environment: { id: "env" }, projectId: "example",
    isExpanded: true, segments: [], onToggle: vi.fn(), toggleRef: vi.fn(), collapseRef: vi.fn(),
  }, { rpc: { access } });
  try {
    const control = await ui.findByRole("combobox") as HTMLSelectElement;
    await waitFor(() => expect(control.disabled).toBe(false));
    expect(control.value).toBe("off");
    fireEvent.change(control, { target: { value: "project" } });
    await waitFor(() => expect(control.value).toBe("project"));
    expect(access).toHaveBeenLastCalledWith({ threadId: "first", mode: "project" });
  } finally { ui.unmount(); }
});

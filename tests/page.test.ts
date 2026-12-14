// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { fireEvent } from "@testing-library/react";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";

test("requires explicit selection and triggers installation from the panel", async () => {
  const app = await loadPluginApp(() => import("../app"));
  const engine = vi.fn((input: unknown) => ({
    current: (input as { action: string }).action === "install" ? "1.7.0" : null,
    latest: null,
    previous: null,
    system: "darwin / arm64",
    systemInstall: null,
  }));
  const view = renderSlot(app.navPanels[0]!, { subPath: "" }, {
    rpc: { machines: () => [{ id: "mac", name: "Mac mini", online: true }], engine },
  });
  try {
    const machine = await view.findByRole("button", { name: "Mac mini" });
    expect(engine).not.toHaveBeenCalled();
    fireEvent.click(machine);
    expect(await view.findByText("Изолированная копия BB")).toBeTruthy();
    fireEvent.click(await view.findByRole("button", { name: "Установить в BB" }));
    await view.findByRole("button", { name: "Обновить" });
    expect(engine.mock.calls.map(([input]) => input)).toEqual([
      { hostId: "mac", action: "status" }, { hostId: "mac", action: "install" },
    ]);
  } finally {
    view.unmount();
  }
});

test("explains isolated BB runtime when an existing system ai-workspace installation is detected", async () => {
  const app = await loadPluginApp(() => import("../app"));
  const engine = vi.fn(() => ({
    current: null,
    latest: null,
    previous: null,
    system: "darwin / arm64",
    systemInstall: { version: "1.5.0", location: "~/.cargo/bin", compatible: false },
  }));
  const view = renderSlot(app.navPanels[0]!, { subPath: "" }, {
    rpc: { machines: () => [{ id: "mac", name: "macbook-cutcode", online: true }], engine },
  });
  try {
    fireEvent.click(await view.findByRole("button", { name: "macbook-cutcode" }));
    expect(await view.findByText("Изолированная копия BB")).toBeTruthy();
    const notice = await view.findByRole("note");
    expect(notice.textContent).toContain("1.5.0");
    expect(notice.textContent).toContain("~/.cargo/bin");
    expect(notice.textContent).toContain("1.7.0+");
  } finally {
    view.unmount();
  }
});

test("explains isolation without version warning when a compatible system ai-workspace is detected", async () => {
  const app = await loadPluginApp(() => import("../app"));
  const engine = vi.fn(() => ({
    current: null,
    latest: null,
    previous: null,
    system: "darwin / arm64",
    systemInstall: { version: "1.7.0", location: "~/.cargo/bin", compatible: true },
  }));
  const view = renderSlot(app.navPanels[0]!, { subPath: "" }, {
    rpc: { machines: () => [{ id: "mac", name: "macbook", online: true }], engine },
  });
  try {
    fireEvent.click(await view.findByRole("button", { name: "macbook" }));
    const notice = await view.findByRole("note");
    expect(notice.textContent).toContain("1.7.0");
    expect(notice.textContent).toContain("~/.cargo/bin");
    expect(notice.textContent).toContain("глобальную базу");
    expect(notice.textContent).not.toContain("1.7.0+");
  } finally {
    view.unmount();
  }
});

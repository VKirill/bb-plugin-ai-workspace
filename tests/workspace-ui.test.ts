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
      folders: () => [
        { id: "folder:other", name: "Other · /work/other" },
        { id: "checkout:one", name: "Project · /work/ai-workspace" },
      ],
      workspace,
    },
  });
  try {
    fireEvent.click(await ui.findByRole("button", { name: "Mac" }));
    fireEvent.click(await ui.findByRole("button", { name: "Показать папки BB" }));
    fireEvent.change(await ui.findByRole("searchbox", { name: /Поиск папки/ }), { target: { value: "ai-workspace" } });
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

async function chatPanel(access: (input: unknown) => string | Promise<string>) {
  const app = await loadPluginApp(() => import("../app"));
  expect(app.threadContextSegments).toHaveLength(0);
  const item = app.threadContextItems.find(s => s.id === "workspace-access")!;
  expect(item.banner).toBeNull();
  expect(item.card?.kind).toBe("section");
  const Section = item.card!.component;
  return renderSlot({ component: Section }, {
    threadId: "first", environment: { id: "env" }, projectId: "example",
  }, { rpc: { access } });
}

test("chat control starts with cross-machine all mode and updates only the current thread", async () => {
  const access = vi.fn((input: unknown) => (input as { mode?: string }).mode ?? "all");
  const ui = await chatPanel(access);
  try {
    const allRadio = await ui.findByRole("radio", { name: "Все машины" });
    expect(allRadio.getAttribute("aria-checked")).toBe("true");
    const projectRadio = ui.getByRole("radio", { name: "Этот проект" });
    fireEvent.click(projectRadio);
    await waitFor(() => expect(ui.getByRole("radio", { name: "Этот проект" }).getAttribute("aria-checked")).toBe("true"));
    expect(access).toHaveBeenLastCalledWith({ threadId: "first", mode: "project" });
  } finally { ui.unmount(); }
});

test("failed access lookup stays unknown until a retry confirms the saved grant", async () => {
  const access = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("groups");
  const ui = await chatPanel(access);
  try {
    await ui.findByRole("alert");
    expect(ui.queryByRole("radiogroup")).toBeNull();
    fireEvent.click(ui.getByRole("button", { name: "Повторить" }));
    const groupsRadio = await ui.findByRole("radio", { name: "Группы" });
    expect(groupsRadio.getAttribute("aria-checked")).toBe("true");
    expect(ui.queryByRole("alert")).toBeNull();
    expect(access.mock.calls).toEqual([[{ threadId: "first" }], [{ threadId: "first" }]]);
  } finally { ui.unmount(); }
});

test("a failed change does not claim that access is off; revocation can be retried", async () => {
  const access = vi.fn().mockResolvedValueOnce("groups")
    .mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce("off");
  const ui = await chatPanel(access);
  try {
    const groupsRadio = await ui.findByRole("radio", { name: "Группы" });
    expect(groupsRadio.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(ui.getByRole("radio", { name: "Выключено" }));
    await ui.findByRole("alert");
    expect(ui.queryByRole("radiogroup")).toBeNull();
    fireEvent.click(ui.getByRole("button", { name: "Отключить доступ" }));
    const offRadio = await ui.findByRole("radio", { name: "Выключено" });
    expect(offRadio.getAttribute("aria-checked")).toBe("true");
    expect(access).toHaveBeenLastCalledWith({ threadId: "first", mode: "off" });
  } finally { ui.unmount(); }
});

test("only a successful impact query shows affected projects, until the next preview", async () => {
  const app = await loadPluginApp(() => import("../app"));
  const key = "bb-" + "a".repeat(24);
  const peer = "bb-" + "b".repeat(24);
  const network = {
    peers: [{ key: peer, name: "Consumer" }], links: [], affected: [],
    events: [{ id: 1, source: key, open: true, title: "Update" }],
  };
  const view = {
    key, revision: "same", registered: true, files: [], skipped: [], network,
    state: { name: "Source", shared: [], groups: [], notes: [] },
  };
  const workspace = vi.fn().mockResolvedValueOnce(view)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ...view, network: { ...network, affected: [peer] } })
    .mockRejectedValueOnce(new Error("timeout"))
    .mockResolvedValue(view);
  const ui = renderSlot(app.navPanels[0]!, { subPath: "" }, { rpc: {
    machines: () => [{ id: "mac", name: "Mac", online: true }],
    engine: () => ({ current: "1.7.0", latest: null, previous: null, system: "macOS" }),
    folders: () => [{ id: "checkout:one", name: "Project" }], workspace,
  } });
  try {
    fireEvent.click(await ui.findByRole("button", { name: "Mac" }));
    fireEvent.click(await ui.findByRole("button", { name: "Показать папки BB" }));
    fireEvent.change(await ui.findByRole("combobox"), { target: { value: "checkout:one" } });
    const preview = ui.getByRole("button", { name: "Проверить папку" });
    fireEvent.click(preview);
    fireEvent.click(await ui.findByText(/События ·/));
    const impact = await ui.findByRole("button", { name: "Кого затронуло" });
    const empty = "Другие проекты не затронуты.";
    fireEvent.click(impact);
    await ui.findByText(/offline/);
    expect(ui.queryByText(empty)).toBeNull();
    fireEvent.click(impact);
    await ui.findByText("Consumer · bbbbbb", { selector: "p" });
    fireEvent.click(impact);
    await ui.findByText(/timeout/);
    expect(ui.queryByText("Consumer · bbbbbb", { selector: "p" })).toBeNull();
    expect(ui.queryByText(empty)).toBeNull();
    fireEvent.click(impact);
    await ui.findByText(empty);
    fireEvent.click(preview);
    await waitFor(() => expect(ui.queryByText(/Запрашиваю/)).toBeNull());
    expect(ui.queryByText(empty)).toBeNull();
  } finally { ui.unmount(); }
});

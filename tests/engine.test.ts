import { chmod, copyFile, mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { experimental_createHostEntryHarness } from "@get-bb/plugin-sdk/testing/host";
import { archiveName, compatibleVersion, newer, checksum, parseEngineVersion, versionPattern } from "../src/modules/engine/models/release";
import { verify } from "../src/modules/engine/repositories/github";
import { engine as runEngine } from "../src/modules/workspace/repositories/engine";
import type { Action } from "../src/modules/workspace/contract";
import type { Change } from "../src/modules/sharing/models/state";
import entry from "../host";

test("maps all five targets and refuses an unavailable CPU", () => {
  for (const os of ["darwin", "linux"]) for (const cpu of ["arm64", "x64"]) {
    expect(archiveName(os, cpu)).toMatch(/\.tar\.gz$/);
  }
  expect(archiveName("win32", "x64")).toBe("ai-workspace-x86_64-pc-windows-msvc.zip");
  expect(() => archiveName("win32", "arm64")).toThrow();
});

test("uses numeric stable releases without automatic downgrades", () => {
  expect(newer("1.10.0", "1.9.9")).toBe(true);
  expect(newer("1.9.9", "1.10.0")).toBe(false);
  expect(newer("1.9.9", "1.9.9")).toBe(false);
  for (const tag of ["1.0.0-rc", "1.1", "../x", "01.2.3"]) expect(versionPattern.test(tag)).toBe(false);
  expect(parseEngineVersion("ai-workspace 1.5.0\n")).toBe("1.5.0");
  expect(parseEngineVersion("ai-workspace 1.7.0")).toBe("1.7.0");
  expect(parseEngineVersion("other 1.7.0")).toBeNull();
  expect(compatibleVersion("1.5.0")).toBe(false);
  expect(compatibleVersion("1.6.9")).toBe(false);
  expect(compatibleVersion("1.7.0")).toBe(true);
  expect(compatibleVersion("2.0.0")).toBe(true);
});

test("requires an exact, unique checksum and matching bytes", () => {
  const bytes = Buffer.from("verified");
  const sum = createHash("sha256").update(bytes).digest("hex");
  const line = sum + "  engine.zip";
  expect(checksum(line + "\r\n", "engine.zip")).toBe(sum);
  expect(() => checksum(line, "other.zip")).toThrow();
  expect(() => checksum(line + "\n" + line, "engine.zip")).toThrow();
  expect(() => verify(bytes, sum, "sha256:" + sum)).not.toThrow();
  expect(() => verify(bytes, sum, "sha256:bad")).toThrow();
  expect(() => verify(Buffer.from("bad"), sum)).toThrow();
});

async function sandbox() {
  const dataDir = await mkdtemp(join(tmpdir(), "aiw-test-"));
  const worker = experimental_createHostEntryHarness(entry, {
    experimental_paths: { dataDir, tempDir: dataDir },
  });
  return { dataDir, worker };
}

test("fresh machine needs no network and has no rollback", async () => {
  const { worker } = await sandbox();
  const network = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
  try {
    expect(await worker.experimental_call("engine", { action: "status" })).toMatchObject({ current: null });
    await expect(worker.experimental_call("engine", { action: "rollback" })).rejects.toThrow();
    expect(network).not.toHaveBeenCalled();
  } finally {
    network.mockRestore();
    await worker.experimental_dispose();
  }
});

test.skipIf(process.platform === "win32")("detects an existing system ai-workspace binary without activating it", async () => {
  const { worker } = await sandbox();
  const fakeBin = await mkdtemp(join(tmpdir(), "aiw-sysbin-"));
  const binary = join(fakeBin, "ai-workspace");
  const prevPath = process.env.PATH ?? "";
  await writeFile(binary, "#!/bin/sh\necho 'ai-workspace 1.5.0'\n", { mode: 0o755 });
  await chmod(binary, 0o755);
  process.env.PATH = fakeBin + delimiter + prevPath;
  const network = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
  try {
    const status = await worker.experimental_call("engine", { action: "status" });
    expect(status).toMatchObject({
      current: null,
      systemInstall: { version: "1.5.0", location: "PATH", compatible: false },
    });
    expect(network).not.toHaveBeenCalled();

    await writeFile(binary, "#!/bin/sh\necho 'ai-workspace 1.7.0'\n", { mode: 0o755 });
    const updated = await worker.experimental_call("engine", { action: "status" });
    expect(updated).toMatchObject({
      current: null,
      systemInstall: { version: "1.7.0", location: "PATH", compatible: true },
    });
  } finally {
    process.env.PATH = prevPath;
    network.mockRestore();
    await worker.experimental_dispose();
  }
});

test("surfaces sanitized stderr details when the engine command fails", async () => {
  const root = await mkdtemp(join(tmpdir(), "aiw-stderr-"));
  const id = randomUUID();
  const dir = join(root, "engines", id);
  const exe = process.platform === "win32" ? "ai-workspace.exe" : "ai-workspace";
  await mkdir(dir, { recursive: true });
  await writeFile(join(root, "active.json"), JSON.stringify({ current: { id, version: "1.7.0" }, previous: null }));
  const binPath = join(dir, exe);
  if (process.platform === "win32") {
    await copyFile(process.execPath, binPath);
    const ac = new AbortController();
    await expect(runEngine(root, root, ac.signal, ["--unknown-flag-aiw-test"])).rejects.toThrow(/bad option|unknown/i);
  } else {
    await writeFile(binPath, `#!/bin/sh\nprintf '\\033[31mError: failed at %s/workspace.db\\033[0m\\n' "${root}" >&2\nexit 1\n`, { mode: 0o755 });
    await chmod(binPath, 0o755);
    const ac = new AbortController();
    let caught = "";
    try {
      await runEngine(root, root, ac.signal, ["init"]);
    } catch (error) {
      caught = error instanceof Error ? error.message : String(error);
    }
    expect(caught).toContain("Error: failed at <bb-data>/workspace.db");
    expect(caught).not.toContain(root);
    expect(caught).not.toContain("\u001b[");
  }
});

test("ignores unrecognized system binary output and truncates oversized stderr", async () => {
  const { worker } = await sandbox();
  const fakeBin = await mkdtemp(join(tmpdir(), "aiw-otherbin-"));
  const exe = process.platform === "win32" ? "ai-workspace.exe" : "ai-workspace";
  const binary = join(fakeBin, exe);
  const prevPath = process.env.PATH ?? "";
  if (process.platform === "win32") {
    await copyFile(process.execPath, binary);
  } else {
    await writeFile(binary, "#!/bin/sh\necho 'unrelated-cli 9.9.9'\n", { mode: 0o755 });
    await chmod(binary, 0o755);
  }
  process.env.PATH = fakeBin + delimiter + prevPath;
  try {
    const status = await worker.experimental_call("engine", { action: "status" });
    expect(status.current).toBeNull();
    expect(status.systemInstall?.version).not.toBe("9.9.9");
    if (status.systemInstall) expect(status.systemInstall.location).not.toBe("PATH");
  } finally {
    process.env.PATH = prevPath;
    await worker.experimental_dispose();
  }

  const root = await mkdtemp(join(tmpdir(), "aiw-longerr-"));
  const id = randomUUID();
  const dir = join(root, "engines", id);
  await mkdir(dir, { recursive: true });
  await writeFile(join(root, "active.json"), JSON.stringify({ current: { id, version: "1.7.0" }, previous: null }));
  const ac = new AbortController();
  if (process.platform === "win32") {
    // Missing binary falls back to sanitized error code rather than swallowing cause.
    await expect(runEngine(root, root, ac.signal, ["init"])).rejects.toThrow(/code ENOENT/);
  } else {
    const longMsg = "X".repeat(320);
    const binPath = join(dir, exe);
    await writeFile(binPath, `#!/bin/sh\necho "${longMsg}" >&2\nexit 1\n`, { mode: 0o755 });
    await chmod(binPath, 0o755);
    let caught = "";
    try {
      await runEngine(root, root, ac.signal, ["init"]);
    } catch (error) {
      caught = error instanceof Error ? error.message : String(error);
    }
    const detail = /\(([^)]+)\)/.exec(caught)?.[1] ?? "";
    expect(detail.length).toBe(238);
    expect(detail.endsWith("…")).toBe(true);
  }
});

// Opt-in only: exercise two genuine, checksum-verified releases in a disposable host directory.
test.runIf(process.env.AIW_NETWORK_TEST === "1")("installs, upgrades, rejects a bad update and rolls back", async () => {
  const { dataDir, worker } = await sandbox();
  const original = globalThis.fetch;
  let tag = "v1.6.0";
  const network = vi.spyOn(globalThis, "fetch").mockImplementation((url, options) => {
    const target = String(url).replace("/releases/latest", "/releases/tags/" + tag);
    if (tag === "v1.7.0" && target.endsWith("SHA256SUMS.txt") && rejectUpdate) {
      return Promise.resolve(new Response("invalid"));
    }
    return original(target, options);
  });
  let rejectUpdate = false;
  const install = () => worker.experimental_call("engine", { action: "install" });
  const pointer = () => readFile(join(dataDir, "active.json"), "utf8");
  try {
    expect(await install()).toMatchObject({ current: "1.6.0" });
    const first = await pointer();
    tag = "v1.7.0";
    rejectUpdate = true;
    await expect(install()).rejects.toThrow();
    expect(await pointer()).toBe(first);
    rejectUpdate = false;
    expect(await install()).toMatchObject({ current: "1.7.0", previous: "1.6.0" });
    const source = { projectId: "demo", path: await mkdtemp(join(tmpdir(), "aiw-project-")) };
    await mkdir(join(source.path, ".ai-factory"));
    const plan = ".ai-factory/PLAN.md";
    await writeFile(join(source.path, plan), "Published plan");
    await writeFile(join(source.path, "README.md"), "Not shared");
    const preview = await worker.experimental_call("workspace", { source, action: { type: "preview" } });
    const { key } = preview;
    expect(preview.files.find(f => f.path === "README.md")?.implicit).toBe(true);
    const files = preview.files.filter(f => f.path === plan).map(({ path, digest }) => ({ path, digest }));
    const register = () => worker.experimental_call("workspace", { source, action: { type: "register", key, files } });
    await writeFile(join(source.path, plan), "Changed after preview");
    await expect(register()).rejects.toThrow();
    await writeFile(join(source.path, plan), "Published plan");
    const view = await register();
    expect((await readdir(source.path)).sort()).toEqual([".ai-factory", "README.md"]);
    const query = { source, key, mode: "project" as const };
    const index = await worker.experimental_call("context", query);
    const [{ entries }] = JSON.parse(index.result);
    expect(entries.map((e: { document: string }) => e.document)).toEqual([plan]);
    const read = () => worker.experimental_call("context", { ...query, ref: entries[0].ref });
    expect((await read()).result).toBe("Published plan");

    // Verify v0.2.0 host catalog listing + live MCP bridge read on the real 1.7.0 binary.
    const catalog = await worker.experimental_call("catalog", { includeText: true });
    expect(catalog.projects).toHaveLength(1);
    expect(catalog.projects![0]!.documents).toHaveLength(1);
    expect(catalog.projects![0]!.documents[0]!.text).toBe("Published plan");
    const liveCatalogRead = await worker.experimental_call("catalog", { ref: catalog.projects![0]!.documents[0]!.ref });
    expect(liveCatalogRead.result).toBe("Published plan");

    await worker.experimental_call("workspace", { source, action: {
      type: "manage", key, revision: view.revision, change: { type: "revoke", path: plan },
    } });
    await expect(read()).rejects.toThrow();
    await expect(worker.experimental_call("catalog", { ref: catalog.projects![0]!.documents[0]!.ref })).rejects.toThrow();

    // The dependency picker lists all projects, but group access only includes current peers.
    const addProject = async (projectId: string, group: string) => {
      const other = { projectId, path: await mkdtemp(join(tmpdir(), "aiw-project-")) };
      const call = (action: Action) =>
        worker.experimental_call("workspace", { source: other, action });
      const { key } = await call({ type: "preview" });
      let state = await call({ type: "register", key, files: [] });
      const manage = async (change: Change) => {
        state = await call({ type: "manage", key, revision: state.revision, change });
        return state;
      };
      await manage({ type: "join", group });
      await manage({ type: "note", note: { label: projectId, content: "Group note" } });
      return manage;
    };
    const peer = await addProject("peer", "Team");
    await addProject("unrelated", "Other");
    const fresh = await worker.experimental_call("workspace", { source, action: { type: "preview" } });
    const joined = await worker.experimental_call("workspace", { source, action: {
      type: "manage", key, revision: fresh.revision, change: { type: "join", group: "Team" },
    } });
    expect(joined.network?.peers).toHaveLength(3);
    const groups = { ...query, mode: "groups" as const };
    const visible = JSON.parse((await worker.experimental_call("context", groups)).result);
    expect(visible).toHaveLength(1);
    expect(visible[0].entries).toEqual([{ note: "peer", ref: expect.any(String) }]);
    const ref = visible[0].entries[0].ref;
    await expect(worker.experimental_call("context", { ...query, ref })).rejects.toThrow();
    const readNote = () => worker.experimental_call("context", { ...groups, ref });
    expect((await readNote()).result).toBe("Group note");
    await peer({ type: "leave", group: "Team" });
    await expect(readNote()).rejects.toThrow();

    const second = await pointer();
    await install();
    expect(await pointer()).toBe(second);
    expect(await worker.experimental_call("engine", { action: "rollback" })).toMatchObject({ current: "1.6.0" });
  } finally {
    network.mockRestore();
    await worker.experimental_dispose();
  }
}, 120000);

import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { expect, test, vi } from "vitest";
import { experimental_createHostEntryHarness } from "@get-bb/plugin-sdk/testing/host";
import { archiveName, newer, checksum, versionPattern } from "../src/modules/engine/models/release";
import { verify } from "../src/modules/engine/repositories/github";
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
    await worker.experimental_call("workspace", { source, action: {
      type: "manage", key, revision: view.revision, change: { type: "revoke", path: plan },
    } });
    await expect(read()).rejects.toThrow();

    const second = await pointer();
    await install();
    expect(await pointer()).toBe(second);
    expect(await worker.experimental_call("engine", { action: "rollback" })).toMatchObject({ current: "1.6.0" });
  } finally {
    network.mockRestore();
    await worker.experimental_dispose();
  }
}, 120000);

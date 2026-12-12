import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { versionPattern } from "../models/release";

const run = promisify(execFile);
const record = z.object({ version: z.string().regex(versionPattern), id: z.uuid() });
const manifest = z.object({ current: record, previous: record.nullable() });
export type Selection = z.infer<typeof manifest>;
const executable = process.platform === "win32" ? "ai-workspace.exe" : "ai-workspace";

export async function selection(root: string) {
  let text: string;
  try {
    text = await readFile(join(root, "active.json"), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  return manifest.parse(JSON.parse(text));
}

export function binaryPath(root: string, item: Selection["current"]) {
  return join(root, "engines", item.id, executable);
}

export async function stage(root: string, temp: string, version: string, bytes: Buffer, signal: AbortSignal) {
  const item = { id: randomUUID(), version };
  const path = binaryPath(root, item);
  const scratch = await mkdtemp(join(temp, "aiw-"));
  const file = join(scratch, process.platform === "win32" ? "engine.zip" : "engine.tar.gz");
  await writeFile(file, bytes, { flag: "wx", signal });
  // Read only the named member on stdout. Never let an archive choose a destination.
  const { stdout } = await run("tar", ["-xOf", file, executable], {
    signal, encoding: "buffer", timeout: 20000, maxBuffer: 128 * 1024 ** 2, windowsHide: true,
  });
  await mkdir(join(root, "engines", item.id), { recursive: true, mode: 0o700 });
  await writeFile(path, stdout, { flag: "wx", mode: 0o700, signal });
  return item;
}

export async function activate(root: string, next: Selection, signal: AbortSignal) {
  const { stdout } = await run(binaryPath(root, next.current), ["--version"], {
    cwd: root, signal, timeout: 8000, maxBuffer: 4096, windowsHide: true,
    env: { ...process.env, AI_WORKSPACE_DB: join(root, "workspace.db") },
  });
  if (stdout.trim() !== "ai-workspace " + next.current.version) {
    throw new Error("Версия программы не совпала с выпуском. Переключение отменено.");
  }
  const pending = join(root, "active-" + randomUUID() + ".json");
  await writeFile(pending, JSON.stringify(next), { flag: "wx", mode: 0o600, signal });
  signal.throwIfAborted();
  await rename(pending, join(root, "active.json"));
}

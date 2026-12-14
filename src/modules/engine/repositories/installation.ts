import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { access, mkdir, mkdtemp, readFile, rename, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import type { SystemInstall, SystemInstallLocation } from "../contract";
import { compatibleVersion, parseEngineVersion, versionPattern } from "../models/release";

const run = promisify(execFile);
const record = z.object({ version: z.string().regex(versionPattern), id: z.uuid() });
const manifest = z.object({ current: record, previous: record.nullable() });
export type Selection = z.infer<typeof manifest>;
const executable = process.platform === "win32" ? "ai-workspace.exe" : "ai-workspace";

function logFix(message: string, details?: Record<string, unknown>) {
  if (process.env.LOG_LEVEL === "debug" || process.env.DEBUG_FIX) {
    console.debug("[FIX:engine] " + message, details ?? {});
  }
}

function insideRoot(root: string, candidate: string) {
  const rel = relative(resolve(root), resolve(candidate));
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

function symbolicLocation(dir: string, home: string): SystemInstallLocation {
  const normalized = resolve(dir);
  if (home) {
    if (normalized === resolve(home, ".cargo", "bin")) return "~/.cargo/bin";
    if (normalized === resolve(home, ".local", "bin")) return "~/.local/bin";
  }
  if (process.platform !== "win32") {
    if (normalized === "/opt/homebrew/bin") return "/opt/homebrew/bin";
    if (normalized === "/usr/local/bin") return "/usr/local/bin";
  }
  return "PATH";
}

async function isRunnableFile(path: string) {
  try {
    const info = await stat(path);
    if (!info.isFile()) return false;
    if (process.platform !== "win32") await access(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

// Read-only probe of standard user/system install locations. Never activates a system binary
// or reads the user's global AI Workspace database.
export async function detectSystemInstall(root: string, signal: AbortSignal): Promise<SystemInstall | null> {
  const home = homedir();
  const dirs: string[] = [];
  for (const entry of (process.env.PATH ?? "").split(delimiter)) {
    const trimmed = entry.trim();
    if (trimmed) dirs.push(trimmed);
  }
  if (home) {
    dirs.push(join(home, ".cargo", "bin"), join(home, ".local", "bin"));
  }
  if (process.platform !== "win32") {
    dirs.push("/opt/homebrew/bin", "/usr/local/bin");
  }
  const seen = new Set<string>();
  logFix("detect-system-install start", { candidates: dirs.length });
  for (const dir of dirs) {
    signal.throwIfAborted();
    const candidate = resolve(dir, executable);
    if (seen.has(candidate) || insideRoot(root, candidate)) continue;
    seen.add(candidate);
    if (!(await isRunnableFile(candidate))) continue;
    const location = symbolicLocation(dir, home);
    try {
      const { stdout } = await run(candidate, ["--version"], {
        cwd: root, signal, timeout: 4000, maxBuffer: 4096, windowsHide: true,
        env: { ...process.env, AI_WORKSPACE_DB: join(root, "workspace.db"), NO_COLOR: "1" },
      });
      const version = parseEngineVersion(stdout);
      if (version) {
        const found: SystemInstall = { version, location, compatible: compatibleVersion(version) };
        logFix("detect-system-install found", found);
        return found;
      }
      logFix("detect-system-install unrecognized-output", { location });
    } catch (error) {
      signal.throwIfAborted();
      const code = (error as NodeJS.ErrnoException)?.code ?? "unknown";
      logFix("detect-system-install probe-failed", { location, code });
    }
  }
  logFix("detect-system-install none");
  return null;
}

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

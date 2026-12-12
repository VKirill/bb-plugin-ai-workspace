import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, realpath, rename, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join } from "node:path";
import { projectKey, snapshot, type Snapshot } from "../../sharing/models/state";
import type { Document, Source } from "../contract";
import { digest } from "./documents";
import { engine } from "./engine";

export async function project(root: string, source: Source) {
  if (!isAbsolute(source.path)) throw new Error("В BB нет полного пути к папке.");
  const path = await realpath(source.path);
  const key = "bb-" + digest(JSON.stringify([source.projectId, path])).slice(0, 24);
  const cwd = join(root, "projects", key);
  return { root, path, key, cwd };
}
export type Project = Awaited<ReturnType<typeof project>>;

export type Mirror = Pick<Project, "root" | "key" | "cwd">;

export async function published(item: Mirror) {
  try {
    return snapshot.parse(JSON.parse(await readFile(join(item.cwd, "published.json"), "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

// Enumerate only plugin-owned mirrors. Callers decide which publications are visible.
export async function* publications(home: Project, signal: AbortSignal) {
  const parent = dirname(home.cwd);
  for (const key of await readdir(parent)) {
    signal.throwIfAborted();
    if (!projectKey.safeParse(key).success) continue;
    const target = { root: home.root, key, cwd: join(parent, key) };
    const state = await published(target);
    if (state) yield { target, state };
  }
}

async function replace(path: string, text: string, signal: AbortSignal) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temp = path + "." + randomUUID();
  await writeFile(temp, text, { flag: "wx", mode: 0o600, signal });
  signal.throwIfAborted();
  await rename(temp, path);
}

// The upstream identity file, config and index belong only to this plugin.
// Copy the exact reviewed bytes, never a link or a reference to a working tree.
export async function publish(item: Project, files: Document[], signal: AbortSignal, next?: Snapshot) {
  const { root, cwd, key } = item;
  const state = snapshot.parse(next ?? {
    name: basename(item.path), shared: files.map(({ path, digest }) => ({ path, digest })),
  });
  const config = {
    ai_workspace_config_version: 1, name: key, slug: key, groups: state.groups, notes: state.notes,
    share: state.shared.map(({ path }) => ({ kind: "file", path })),
  };
  for (const file of files) await replace(join(cwd, file.path), file.text, signal);
  await replace(join(cwd, ".ai-workspace.json"), JSON.stringify(config), signal);
  await engine(root, cwd, signal, ["init"]);
  await replace(join(cwd, "published.json"), JSON.stringify(state), signal);
  return state;
}

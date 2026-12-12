import { readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { projectKey } from "../../sharing/models/state";
import { digest } from "../../workspace/repositories/documents";
import { project, published } from "../../workspace/repositories/projects";
import type { Query } from "../contract";
import { readShared } from "../repositories/read";

export async function agentContext(root: string, query: Query, signal: AbortSignal) {
  const home = await project(root, query.source);
  const own = await published(home);
  if (!own || query.mode === "off" || (query.key && query.key !== home.key))
    throw new Error("Подключите эту папку в AI Workspace и разрешите чтение в чате.");
  if (!query.key) return { key: home.key, result: "" };

  const parent = dirname(home.cwd);
  const keys = query.mode === "groups" && own.groups.length ? await readdir(parent) : [home.key];
  const index = [];
  for (const key of keys) {
    signal.throwIfAborted();
    if (!projectKey.safeParse(key).success) continue;
    const target = { ...home, key, cwd: join(parent, key) };
    const state = key === home.key ? own : await published(target);
    if (!state || (key !== home.key && !state.groups.some(g => own.groups.includes(g)))) continue;
    const entries = [];
    for (const file of state.shared) {
      const ref = digest(JSON.stringify([key, "file", file.path, file.digest]));
      if (ref === query.ref) return { key: home.key, result: await readShared(target, file, signal) };
      entries.push({ ref, document: file.path });
    }
    for (const note of state.notes) {
      const ref = digest(JSON.stringify([key, "note", note.label, note.content]));
      if (ref === query.ref) return { key: home.key, result: note.content };
      entries.push({ ref, note: note.label });
    }
    if (entries.length) index.push({ project: state.name || key, current: key === home.key, entries });
  }
  if (query.ref) throw new Error("Материал недоступен.");
  return { key: home.key, result: JSON.stringify(index) };
}

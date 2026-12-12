import { digest } from "../../workspace/repositories/documents";
import { project, publications, published } from "../../workspace/repositories/projects";
import type { Query } from "../contract";
import { readShared } from "../repositories/read";

export async function agentContext(root: string, query: Query, signal: AbortSignal) {
  const home = await project(root, query.source);
  const own = await published(home);
  if (!own || query.mode === "off" || (query.key && query.key !== home.key))
    throw new Error("Подключите эту папку в AI Workspace и разрешите чтение в чате.");
  if (!query.key) return { key: home.key, result: "" };

  const candidates = query.mode === "groups" && own.groups.length
    ? publications(home, signal) : [{ target: home, state: own }];
  const index = [];
  for await (const { target, state } of candidates) {
    signal.throwIfAborted();
    const { key } = target;
    if (key !== home.key && !state.groups.some(g => own.groups.includes(g))) continue;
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

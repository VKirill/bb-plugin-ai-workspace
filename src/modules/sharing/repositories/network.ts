import { readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { engine } from "../../workspace/repositories/engine";
import { published, type Project } from "../../workspace/repositories/projects";
import { projectKey, type Change, type Network } from "../models/state";

// These CLI views are tables in 1.7. Restrict parsing to the identifiers and
// single-line titles created by this plugin. Never execute text from a cell.
function rows(output: string) {
  return output.split(/\r?\n/).filter(line => /^\|\s*\d+\s*\|/.test(line))
    .map(line => line.split("|").slice(1, -1).map(s => s.trim()));
}

async function peers(item: Project) {
  const parent = dirname(item.cwd);
  const items: Network["peers"] = [];
  for (const key of await readdir(parent)) {
    if (!projectKey.safeParse(key).success) continue;
    const state = await published({ ...item, key, cwd: join(parent, key) });
    if (state) items.push({ key, name: state.name || key });
  }
  return items;
}

export async function graph(item: Project, signal: AbortSignal, change?: Change): Promise<Network> {
  const run = (...args: string[]) => engine(item.root, item.cwd, signal, args);
  const { key } = item;
  const projects = await peers(item);
  const links = rows(await run("link", "list", "--project", key))
    .filter(([, from, to, kind]) => kind === "depends_on" && (from === key || to === key))
    .map(([id, from, to]) => ({ id: Number(id), from, to }));
  const events = new Map<number, Network["events"][number]>();
  for (const table of [await run("event", "list", "--source", key), await run("event", "inbox")]) {
    for (const [id, source, , , status, title] of rows(table))
      events.set(Number(id), { id: Number(id), source, title, open: status === "open" });
  }
  const affected: string[] = [];
  const invalid = () => new Error("Связь или событие недоступны. Обновите проект.");
  switch (change?.type) {
    case "link":
      if (change.target === key || !projects.some(p => p.key === change.target)) throw invalid();
      await run("link", "add", "--kind", "depends_on", key, change.target);
      return graph(item, signal);
    case "unlink":
      if (!links.some(l => l.from === key && l.id === change.id)) throw invalid();
      await run("link", "rm", String(change.id));
      return graph(item, signal);
    case "announce":
      await run("event", "create", "--kind", "service_changed", "--source", key, "--title=" + change.title);
      return graph(item, signal);
    case "close":
      if (events.get(change.id)?.source !== key || !events.get(change.id)?.open) throw invalid();
      await run("event", "close", String(change.id));
      return graph(item, signal);
    case "impact":
      if (!events.has(change.id)) throw invalid();
      for (const [, target] of rows(await run("event", "show", String(change.id))))
        if (projects.some(p => p.key === target)) affected.push(target);
  }
  return { peers: projects, links, events: [...events.values()], affected };
}

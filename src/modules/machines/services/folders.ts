import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { Source } from "../../workspace/contract";

function normalizePath(value: string) {
  return value.replace(/[\\/]+$/, "") || value;
}

export async function folders(bb: BbPluginApi, hostId: string, signal: AbortSignal) {
  const projects = await bb.sdk.projects.list({ signal, includePersonal: true });
  const names = new Map(projects.map(p => [p.id, p.name]));
  const rootEntries: Array<[string, Source & { name: string }]> = [];
  const checkoutEntries: Array<[string, Source & { name: string }]> = [];
  const seen = new Set<string>();

  for (const project of projects) {
    for (const entry of project.sources) {
      if (entry.hostId !== hostId || !entry.path || entry.projectId !== project.id) continue;
      const key = JSON.stringify([entry.projectId, normalizePath(entry.path)]);
      if (seen.has(key)) continue;
      seen.add(key);
      rootEntries.push([
        "folder:" + entry.id,
        { name: project.name + " · " + entry.path, path: entry.path, projectId: project.id },
      ]);
    }
  }

  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const rows = await bb.sdk.environments.list({ hostId, status: "ready", limit, offset, signal });
    for (const row of rows) {
      if (row.hostId !== hostId || row.status !== "ready" || !row.path || !names.has(row.projectId)
        || row.lifecycle.phase !== "active" || row.hostLifecycle !== "active") continue;
      const key = JSON.stringify([row.projectId, normalizePath(row.path)]);
      if (seen.has(key)) continue;
      seen.add(key);
      checkoutEntries.push([
        "checkout:" + row.id,
        {
          name: [names.get(row.projectId), row.name || row.branchName || "Рабочая копия", row.path].join(" · "),
          path: row.path,
          projectId: row.projectId,
        },
      ]);
    }
    if (rows.length < limit) break;
  }

  rootEntries.sort((a, b) => a[1].name.localeCompare(b[1].name));
  checkoutEntries.sort((a, b) => a[1].name.localeCompare(b[1].name));
  return new Map([...rootEntries, ...checkoutEntries]);
}

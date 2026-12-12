import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { Source } from "../../workspace/contract";

export async function folders(bb: BbPluginApi, hostId: string, signal: AbortSignal) {
  const sources = new Map<string, Source & { name: string }>();
  const projects = await bb.sdk.projects.list({ signal, includePersonal: true });
  const names = new Map(projects.map(p => [p.id, p.name]));
  for (const project of projects) {
    for (const entry of project.sources) {
      if (entry.hostId !== hostId || !entry.path || entry.projectId !== project.id) continue;
      sources.set("folder:" + entry.id, {
        name: project.name + " · " + entry.path, path: entry.path, projectId: project.id,
      });
    }
  }
  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const rows = await bb.sdk.environments.list({ hostId, status: "ready", limit, offset, signal });
    for (const row of rows) {
      if (row.hostId !== hostId || row.status !== "ready" || !row.path || !names.has(row.projectId)
        || row.lifecycle.phase !== "active" || row.hostLifecycle !== "active") continue;
      sources.set("checkout:" + row.id, {
        name: [names.get(row.projectId), row.name || row.branchName || "Рабочая копия", row.path].join(" · "),
        path: row.path, projectId: row.projectId,
      });
    }
    if (rows.length < limit) break;
  }
  return sources;
}

import type { CatalogProject } from "../contract";

export interface MachineSnapshot {
  hostId: string;
  hostName: string;
  online: boolean;
  source: "live" | "cache" | "unavailable";
  cachedAt?: number;
  projects: CatalogProject[];
}

export interface SearchFilter {
  machine?: string;
  project?: string;
  group?: string;
}

export interface SearchHit {
  ref: string;
  machine: string;
  hostId: string;
  source: "live" | "cache";
  project: string;
  projectKey: string;
  kind: "document" | "note";
  name: string;
  snippet: string;
  score: number;
}

const SHA256_RE = /^[a-f0-9]{64}$/;
const FEDERATED_RE = /^([^:\s]+):([a-f0-9]{64})$/;

export function formatFederatedRef(hostId: string, ref: string) {
  return hostId + ":" + ref;
}

export function parseFederatedRef(raw: string): { hostId?: string; ref: string } | null {
  const trimmed = raw.trim();
  if (SHA256_RE.test(trimmed)) return { ref: trimmed };
  const match = FEDERATED_RE.exec(trimmed);
  if (!match) return null;
  return { hostId: match[1], ref: match[2]! };
}

function matchesSubstring(haystack: string, needle?: string) {
  if (!needle) return true;
  const q = needle.trim().toLowerCase();
  if (!q) return true;
  return haystack.toLowerCase().includes(q);
}

export function filterSnapshots(snapshots: MachineSnapshot[], filter: SearchFilter) {
  const result: Array<{ machine: MachineSnapshot; project: CatalogProject }> = [];
  for (const machine of snapshots) {
    if (filter.machine && !matchesSubstring(machine.hostName, filter.machine) && !matchesSubstring(machine.hostId, filter.machine)) {
      continue;
    }
    for (const project of machine.projects) {
      if (filter.project && !matchesSubstring(project.name, filter.project) && !matchesSubstring(project.key, filter.project)) {
        continue;
      }
      if (filter.group && !project.groups.some(g => g.toLowerCase() === filter.group!.trim().toLowerCase())) {
        continue;
      }
      result.push({ machine, project });
    }
  }
  return result;
}

function excerpt(text: string, terms: string[], maxChars = 240) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const lower = clean.toLowerCase();
  let best = -1;
  for (const term of terms) {
    const idx = lower.indexOf(term);
    if (idx >= 0 && (best < 0 || idx < best)) best = idx;
  }
  if (best < 0) return clean.slice(0, maxChars) + "…";
  const start = Math.max(0, best - Math.floor(maxChars / 3));
  const end = Math.min(clean.length, start + maxChars);
  return (start > 0 ? "…" : "") + clean.slice(start, end) + (end < clean.length ? "…" : "");
}

function scoreEntry(title: string, body: string, projectName: string, terms: string[]) {
  const titleLower = title.toLowerCase();
  const bodyLower = body.toLowerCase();
  const projLower = projectName.toLowerCase();
  let score = 0;
  for (const term of terms) {
    const inTitle = titleLower.includes(term);
    const inProj = projLower.includes(term);
    const inBody = bodyLower.includes(term);
    if (!inTitle && !inProj && !inBody) return 0;
    if (inTitle) score += 6;
    if (inProj) score += 3;
    if (inBody) score += 2;
  }
  return score;
}

export function searchSnapshots(
  snapshots: MachineSnapshot[],
  query: string,
  filter: SearchFilter = {},
  limit = 20,
): SearchHit[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  const cap = Math.max(1, Math.min(50, Math.floor(limit)));
  const hits: SearchHit[] = [];
  for (const { machine, project } of filterSnapshots(snapshots, filter)) {
    if (machine.source === "unavailable") continue;
    for (const doc of project.documents) {
      const body = doc.text ?? "";
      const score = scoreEntry(doc.path, body, project.name, terms);
      if (score <= 0) continue;
      hits.push({
        ref: formatFederatedRef(machine.hostId, doc.ref),
        machine: machine.hostName,
        hostId: machine.hostId,
        source: machine.source,
        project: project.name,
        projectKey: project.key,
        kind: "document",
        name: doc.path,
        snippet: body ? excerpt(body, terms) : doc.path,
        score,
      });
    }
    for (const note of project.notes) {
      const score = scoreEntry(note.label, note.content, project.name, terms);
      if (score <= 0) continue;
      hits.push({
        ref: formatFederatedRef(machine.hostId, note.ref),
        machine: machine.hostName,
        hostId: machine.hostId,
        source: machine.source,
        project: project.name,
        projectKey: project.key,
        kind: "note",
        name: note.label,
        snippet: excerpt(note.content, terms),
        score,
      });
    }
  }
  hits.sort((a, b) => b.score - a.score || a.project.localeCompare(b.project) || a.name.localeCompare(b.name));
  return hits.slice(0, cap);
}

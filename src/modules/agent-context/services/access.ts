import type { Machine } from "../../machines/contract";
import type { CatalogProject, CatalogQuery, CatalogResponse, Mode, Query } from "../contract";
import {
  filterSnapshots,
  formatFederatedRef,
  parseFederatedRef,
  searchSnapshots,
  type MachineSnapshot,
  type SearchFilter,
} from "../models/federation";
import type { cacheStore } from "../repositories/cache";
import type { threadStore } from "../repositories/threads";

export type ContextCall = (
  hostId: string,
  input: Query,
  signal: AbortSignal,
) => Promise<{ key: string; result: string }>;

export type CatalogCall = (
  hostId: string,
  input: CatalogQuery,
  signal: AbortSignal,
) => Promise<CatalogResponse>;

export type ListMachines = (signal: AbortSignal) => Promise<Machine[]>;

export interface CallerContext {
  threadId?: string | null;
  projectId?: string | null;
  signal: AbortSignal;
}

const disabled = "Чтение AI Workspace недоступно для этого чата.";

export function threadAccess(
  store: ReturnType<typeof threadStore>,
  cache: ReturnType<typeof cacheStore>,
  listMachines: ListMachines,
  callContext: ContextCall,
  callCatalog: CatalogCall,
) {
  async function resolve(threadId: string, signal: AbortSignal) {
    const thread = await store.thread(threadId, signal);
    if (thread.id !== threadId || thread.deletedAt || thread.archivedAt || !thread.environmentId) {
      throw new Error(disabled);
    }
    const env = await store.environment(thread.environmentId, signal);
    if (env.id !== thread.environmentId || env.projectId !== thread.projectId || !env.path ||
      env.lifecycle.phase !== "active" || env.status !== "ready" || env.hostLifecycle !== "active") {
      throw new Error(disabled);
    }
    const source = { projectId: env.projectId, path: env.path };
    return { source, hostId: env.hostId, binding: JSON.stringify([env.id, env.hostId, source]) };
  }

  async function access(threadId: string, signal: AbortSignal, next?: Mode): Promise<Mode> {
    if (next === "off" || next === "all") {
      await store.save(threadId, { mode: next });
      return next;
    }
    const saved = await store.get(threadId);
    if (!next) {
      if (!saved) return "all";
      if (saved.mode === "off" || saved.mode === "all") return saved.mode;
      const { binding } = await resolve(threadId, signal);
      return saved.binding === binding ? saved.mode : "off";
    }
    const { source, hostId, binding } = await resolve(threadId, signal);
    const { key } = await callContext(hostId, { source, mode: next }, signal);
    signal.throwIfAborted();
    await store.save(threadId, { key, binding, mode: next });
    return next;
  }

  async function syncHost(hostId: string, hostName: string, signal: AbortSignal, purgeOnFailure = false) {
    try {
      const response = await callCatalog(hostId, { includeText: true }, signal);
      const projects = response.projects ?? [];
      await cache.set(hostId, hostName, projects);
      return projects;
    } catch {
      if (purgeOnFailure) await cache.clear(hostId);
      return null;
    }
  }

  async function collectFleet(includeText: boolean, signal: AbortSignal): Promise<MachineSnapshot[]> {
    const machines = await listMachines(signal);
    const results = await Promise.all(machines.map(async (machine): Promise<MachineSnapshot> => {
      if (machine.online) {
        try {
          // Always request text on live refresh so the hub cache stays ready for offline fallback.
          const response = await callCatalog(machine.id, { includeText: true }, signal);
          const projects = response.projects ?? [];
          await cache.set(machine.id, machine.name, projects);
          return {
            hostId: machine.id,
            hostName: machine.name,
            online: true,
            source: "live",
            projects: includeText ? projects : stripText(projects),
          };
        } catch {
          const cached = await cache.get(machine.id);
          if (cached) {
            return {
              hostId: machine.id,
              hostName: machine.name,
              online: true,
              source: "cache",
              cachedAt: cached.updatedAt,
              projects: includeText ? cached.projects : stripText(cached.projects),
            };
          }
          return {
            hostId: machine.id,
            hostName: machine.name,
            online: true,
            source: "unavailable",
            projects: [],
          };
        }
      }
      const cached = await cache.get(machine.id);
      if (cached) {
        return {
          hostId: machine.id,
          hostName: machine.name,
          online: false,
          source: "cache",
          cachedAt: cached.updatedAt,
          projects: includeText ? cached.projects : stripText(cached.projects),
        };
      }
      return {
        hostId: machine.id,
        hostName: machine.name,
        online: false,
        source: "unavailable",
        projects: [],
      };
    }));
    return results;
  }

  async function resolveScope(ctx: CallerContext, includeText: boolean) {
    const { threadId, projectId, signal } = ctx;
    const saved = threadId ? await store.get(threadId) : undefined;
    const effectiveMode: Mode = saved ? saved.mode : "all";
    if (effectiveMode === "off") return null;

    if (effectiveMode === "all") {
      const fleet = await collectFleet(includeText, signal);
      return { mode: effectiveMode, home: null as { hostId: string; key: string } | null, fleet };
    }

    if (!threadId || !saved?.binding || !saved.key) return null;
    const resolved = await resolve(threadId, signal);
    if ((projectId && resolved.source.projectId !== projectId) || resolved.binding !== saved.binding) return null;

    const fleet = await collectFleet(includeText, signal);
    const homeHost = fleet.find(m => m.hostId === resolved.hostId);
    const homeProject = homeHost?.projects.find(p => p.key === saved.key);
    if (!homeHost || !homeProject) return null;

    if (effectiveMode === "project") {
      return {
        mode: effectiveMode,
        home: { hostId: resolved.hostId, key: saved.key },
        fleet: [{ ...homeHost, projects: [homeProject] }],
      };
    }

    // "groups" mode: current project + any project across ALL machines sharing at least one group.
    const allowedGroups = new Set(homeProject.groups);
    const scopedFleet = fleet.map(machine => ({
      ...machine,
      projects: machine.projects.filter(p =>
        (machine.hostId === resolved.hostId && p.key === saved.key)
        || p.groups.some(g => allowedGroups.has(g)),
      ),
    }));
    return {
      mode: effectiveMode,
      home: { hostId: resolved.hostId, key: saved.key },
      fleet: scopedFleet,
    };
  }

  async function list(ctx: CallerContext, filter: SearchFilter = {}) {
    try {
      const scope = await resolveScope(ctx, false);
      if (!scope) return disabled;
      const items = filterSnapshots(scope.fleet, filter).map(({ machine, project }) => ({
        machine: machine.hostName,
        hostId: machine.hostId,
        online: machine.online,
        source: machine.source,
        ...(machine.cachedAt ? { cachedAt: new Date(machine.cachedAt).toISOString() } : {}),
        project: project.name,
        projectKey: project.key,
        groups: project.groups,
        current: Boolean(scope.home && scope.home.hostId === machine.hostId && scope.home.key === project.key),
        entries: [
          ...project.documents.map(doc => ({
            ref: formatFederatedRef(machine.hostId, doc.ref),
            document: doc.path,
          })),
          ...project.notes.map(note => ({
            ref: formatFederatedRef(machine.hostId, note.ref),
            note: note.label,
          })),
        ],
      })).filter(entry => entry.entries.length > 0);

      const machines = scope.fleet.map(m => ({
        id: m.hostId,
        name: m.hostName,
        online: m.online,
        source: m.source,
        projects: m.projects.length,
        ...(m.cachedAt ? { cachedAt: new Date(m.cachedAt).toISOString() } : {}),
      }));
      return JSON.stringify({ mode: scope.mode, machines, items });
    } catch (error) {
      logRefused("list", error);
      return disabled;
    }
  }

  async function search(ctx: CallerContext, query: string, filter: SearchFilter = {}, limit = 20) {
    try {
      const scope = await resolveScope(ctx, true);
      if (!scope) return disabled;
      const hits = searchSnapshots(scope.fleet, query, filter, limit);
      const machines = scope.fleet.map(m => ({
        id: m.hostId,
        name: m.hostName,
        online: m.online,
        source: m.source,
        projects: m.projects.length,
      }));
      return JSON.stringify({ mode: scope.mode, query, total: hits.length, machines, hits });
    } catch (error) {
      logRefused("search", error);
      return disabled;
    }
  }

  async function read(ctx: CallerContext, rawRef: string) {
    try {
      const parsed = parseFederatedRef(rawRef);
      if (!parsed) return disabled;
      const scope = await resolveScope(ctx, true);
      if (!scope) return disabled;

      const targetHostId = parsed.hostId ?? scope.home?.hostId;
      if (!targetHostId) return disabled;
      const machine = scope.fleet.find(m => m.hostId === targetHostId);
      if (!machine) return disabled;

      let matchedDoc: { path: string; digest: string; text?: string } | null = null;
      let matchedNote: { label: string; content: string } | null = null;
      for (const project of machine.projects) {
        const doc = project.documents.find(d => d.ref === parsed.ref);
        if (doc) { matchedDoc = doc; break; }
        const note = project.notes.find(n => n.ref === parsed.ref);
        if (note) { matchedNote = note; break; }
      }
      if (!matchedDoc && !matchedNote) return disabled;

      // Re-verify thread mode did not get revoked while resolving.
      if (ctx.threadId) {
        const current = await store.get(ctx.threadId);
        const currentMode: Mode = current ? current.mode : "all";
        if (currentMode === "off" || currentMode !== scope.mode) return disabled;
      }

      if (matchedNote) return matchedNote.content;

      if (machine.online && machine.source === "live") {
        try {
          const live = await callCatalog(targetHostId, { ref: parsed.ref }, ctx.signal);
          if (typeof live.result === "string") {
            if (!cache.verifyDigest(live.result, matchedDoc!.digest)) return disabled;
            return live.result;
          }
        } catch {
          // Fall through to verified cache below if the machine disconnected mid-read.
        }
      }

      if (matchedDoc!.text !== undefined && cache.verifyDigest(matchedDoc!.text, matchedDoc!.digest)) {
        return matchedDoc!.text;
      }
      return disabled;
    } catch (error) {
      logRefused("read", error);
      return disabled;
    }
  }

  async function status(ctx: CallerContext) {
    const saved = ctx.threadId ? await store.get(ctx.threadId) : undefined;
    const effectiveMode: Mode = saved ? saved.mode : "all";
    const fleet = effectiveMode === "off" ? [] : await collectFleet(false, ctx.signal);
    return {
      mode: effectiveMode,
      machines: fleet.map(m => ({
        id: m.hostId,
        name: m.hostName,
        online: m.online,
        source: m.source,
        projects: m.projects.length,
        documents: m.projects.reduce((sum, p) => sum + p.documents.length, 0),
        notes: m.projects.reduce((sum, p) => sum + p.notes.length, 0),
        ...(m.cachedAt ? { cachedAt: new Date(m.cachedAt).toISOString() } : {}),
      })),
    };
  }

  return { access, list, search, read, status, syncHost };
}

function stripText(projects: CatalogProject[]): CatalogProject[] {
  return projects.map(p => ({
    ...p,
    documents: p.documents.map(({ text: _text, ...meta }) => meta),
  }));
}

function logRefused(action: string, error: unknown) {
  if (process.env.LOG_LEVEL === "debug") {
    console.debug("[FIX:workspace] " + action + " refused", error instanceof Error ? error.name : "unavailable");
  }
}

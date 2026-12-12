import type { Mode, Query } from "../contract";
import type { threadStore } from "../repositories/threads";

export type Call = (hostId: string, input: Query, signal: AbortSignal) => Promise<{ key: string; result: string }>;
const disabled = "Чтение AI Workspace недоступно для этого чата.";

export function threadAccess(store: ReturnType<typeof threadStore>, call: Call) {
  async function resolve(threadId: string, signal: AbortSignal) {
    const thread = await store.thread(threadId, signal);
    if (thread.id !== threadId || thread.deletedAt || thread.archivedAt || !thread.environmentId) throw new Error(disabled);
    const env = await store.environment(thread.environmentId, signal);
    if (env.id !== thread.environmentId || env.projectId !== thread.projectId || !env.path ||
        env.lifecycle.phase !== "active" || env.status !== "ready" || env.hostLifecycle !== "active") throw new Error(disabled);
    const source = { projectId: env.projectId, path: env.path };
    return { source, hostId: env.hostId, binding: JSON.stringify([env.id, env.hostId, source]) };
  }

  async function access(threadId: string, signal: AbortSignal, next?: Mode): Promise<Mode> {
    if (next === "off") {
      await store.remove(threadId);
      return "off";
    }
    const saved = await store.get(threadId);
    if (!next && !saved) return "off";
    const { source, hostId, binding } = await resolve(threadId, signal);
    if (!next) return saved?.binding === binding ? saved.mode : "off";
    const { key } = await call(hostId, { source, mode: next }, signal);
    signal.throwIfAborted();
    await store.save(threadId, { key, binding, mode: next });
    return next;
  }

  async function read(threadId: string, projectId: string, signal: AbortSignal, ref?: string) {
    try {
      const saved = await store.get(threadId);
      if (!saved || saved.mode === "off") return disabled;
      const { source, hostId, binding } = await resolve(threadId, signal);
      if (source.projectId !== projectId || binding !== saved.binding) return disabled;
      const response = await call(hostId, { source, mode: saved.mode, key: saved.key, ...(ref === undefined ? {} : { ref }) }, signal);
      const current = await store.get(threadId);
      if (!current || current.binding !== binding || current.key !== response.key || current.mode !== saved.mode ||
        (await resolve(threadId, signal)).binding !== binding) return disabled;
      return response.result;
    } catch (error) {
      if (process.env.LOG_LEVEL === "debug")
        console.debug("[FIX:workspace] read refused", error instanceof Error ? error.name : "unavailable");
      return disabled;
    }
  }
  return { access, read };
}

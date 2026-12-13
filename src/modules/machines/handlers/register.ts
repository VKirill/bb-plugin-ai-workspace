import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { hostContract } from "../host-contract";
import { registerAgent } from "../../agent-context/handlers/register";
import { folders } from "../services/folders";
import { contract } from "../contract";

export function register(bb: BbPluginApi) {
  const host = bb.hosts.experimental_client({ contract: hostContract });
  // Keep paths, thread identifiers and document contents out of diagnostics.
  async function trace<T>(action: string, run: () => Promise<T>): Promise<T> {
    if (process.env.LOG_LEVEL !== "debug") return run();
    const prefix = "[FIX:workspace] " + action;
    bb.log.debug(prefix + " started");
    try {
      const result = await run();
      bb.log.debug(prefix + " confirmed");
      return result;
    } catch (error) {
      bb.log.debug(prefix + " failed: " + (error instanceof Error ? error.name : "unknown"));
      throw error;
    }
  }
  async function machines(signal: AbortSignal) {
    const all = await bb.sdk.hosts.list({ type: "persistent", signal });
    return all.map(({ id, name, status }) => ({ id, name, online: status === "connected" }));
  }
  async function requireOnline(hostId: string, signal: AbortSignal) {
    const target = (await machines(signal)).find(item => item.id === hostId);
    if (!target?.online) throw new Error("Машина недоступна. Обновите список машин.");
    return target;
  }
  const { access, syncHost } = registerAgent(
    bb,
    machines,
    async (hostId, query, signal) => {
      await requireOnline(hostId, signal);
      return host.call("context", query, { hostId, signal, timeoutMs: 35000 });
    },
    async (hostId, query, signal) => {
      await requireOnline(hostId, signal);
      return host.call("catalog", query, { hostId, signal, timeoutMs: 25000 });
    },
  );
  bb.rpc.register(contract, {
    access: ({ threadId, mode }, ctx) =>
      trace("access:" + (mode ?? "lookup"), () => access(threadId, ctx.experimental_signal, mode)),
    machines: (_, context) => machines(context.experimental_signal),
    async folders({ hostId }, context) {
      const signal = context.experimental_signal;
      await requireOnline(hostId, signal);
      return Array.from(await folders(bb, hostId, signal), ([id, { name }]) => ({ id, name }));
    },
    async workspace({ hostId, folderId, action }, context) {
      const signal = context.experimental_signal;
      const target = await requireOnline(hostId, signal);
      const entry = (await folders(bb, hostId, signal)).get(folderId);
      if (!entry) throw new Error("Папка недоступна на выбранной машине.");
      const source = { projectId: entry.projectId, path: entry.path };
      const operation = action.type === "manage" ? action.change.type : action.type;
      const result = await trace(operation, () => host.call("workspace", { source, action }, { hostId, signal, timeoutMs: 30000 }));
      if (action.type === "register" || action.type === "manage") {
        const destructive = action.type === "manage"
          && (action.change.type === "revoke" || action.change.type === "forget" || action.change.type === "leave");
        await syncHost(hostId, target.name, signal, destructive);
      }
      return result;
    },
    async engine({ action, hostId }, context) {
      const signal = context.experimental_signal;
      await requireOnline(hostId, signal);
      return host.call("engine", { action }, { hostId, signal, timeoutMs: 120000 });
    },
  });
}

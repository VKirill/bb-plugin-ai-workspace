import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { hostContract } from "../../engine/contract";
import { contract } from "../contract";

export function register(bb: BbPluginApi) {
  const host = bb.hosts.experimental_client({ contract: hostContract });
  async function machines(signal: AbortSignal) {
    const all = await bb.sdk.hosts.list({ type: "persistent", signal });
    return all.map(({ id, name, status }) => ({ id, name, online: status === "connected" }));
  }
  bb.rpc.register(contract, {
    machines: (_, context) => machines(context.experimental_signal),
    async engine({ action, hostId }, context) {
      const signal = context.experimental_signal;
      const target = (await machines(signal)).find(item => item.id === hostId);
      if (!target?.online) throw new Error("Машина недоступна. Обновите список машин.");
      return host.call("engine", { action }, { hostId, signal, timeoutMs: 120000 });
    },
  });
}

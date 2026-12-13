import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { mode } from "../contract";

const grant = z.object({
  mode,
  binding: z.string().optional(),
  key: z.string().optional(),
});

export function threadStore(bb: BbPluginApi) {
  const kv = bb.storage.kv;
  const slot = (id: string) => "scope:" + id;
  return {
    async get(threadId: string) {
      return grant.safeParse(await kv.get(slot(threadId))).data;
    },
    save: (threadId: string, value: z.infer<typeof grant>) => kv.set(slot(threadId), value),
    remove: (threadId: string) => kv.delete(slot(threadId)),
    thread: (threadId: string, signal: AbortSignal) => bb.sdk.threads.get({ threadId, signal }),
    environment: (environmentId: string, signal: AbortSignal) => bb.sdk.environments.get({ environmentId, signal }),
  };
}

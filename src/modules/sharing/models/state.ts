import { z } from "zod";

export const projectKey = z.string().regex(/^bb-[a-f0-9]{24}$/);
const title = z.string().trim().min(1).max(80).regex(/^[^|\p{C}]+$/u);
const group = z.string().trim().min(1).max(48).regex(/^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u);
const note = z.strictObject({ label: title, content: z.string().trim().min(1).max(4000) });
export const approval = z.strictObject({ path: z.string().min(1).max(240), digest: z.string().regex(/^[a-f0-9]{64}$/) });
export const snapshot = z.strictObject({
  shared: z.array(approval).max(40), groups: z.array(group).max(32).default([]),
  notes: z.array(note).max(50).default([]), name: z.string().default(""),
});
export type Snapshot = z.output<typeof snapshot>;

const event = z.strictObject({ id: z.number(), source: projectKey, title: z.string(), open: z.boolean() });
const link = z.strictObject({ id: z.number(), from: projectKey, to: projectKey });
export const network = z.strictObject({
  peers: z.array(z.strictObject({ key: projectKey, name: z.string() })),
  links: z.array(link), events: z.array(event), affected: z.array(projectKey),
});
export type Network = z.infer<typeof network>;

const id = z.number().int().positive();
export const change = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("share"), file: approval }),
  z.strictObject({ type: z.literal("revoke"), path: approval.shape.path }),
  z.strictObject({ type: z.literal("join"), group }),
  z.strictObject({ type: z.literal("leave"), group }),
  z.strictObject({ type: z.literal("note"), note }),
  z.strictObject({ type: z.literal("forget"), label: title }),
  z.strictObject({ type: z.literal("link"), target: projectKey }),
  z.strictObject({ type: z.literal("unlink"), id }),
  z.strictObject({ type: z.literal("announce"), title }),
  z.strictObject({ type: z.literal("close"), id }),
  z.strictObject({ type: z.literal("impact"), id }),
]);
export type Change = z.infer<typeof change>;

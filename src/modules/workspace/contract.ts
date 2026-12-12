import { z } from "zod";
import { approval, change, network, projectKey, snapshot } from "../sharing/models/state";

export const folder = z.strictObject({ id: z.string().min(1), name: z.string() });
export type Folder = z.infer<typeof folder>;
// Only the server may supply a path; it resolves the opaque selection again on every call.
export const source = z.strictObject({ projectId: z.string().min(1), path: z.string().min(1) });
export type Source = z.infer<typeof source>;
export const document = approval.extend({ text: z.string(), implicit: z.boolean() });
export type Document = z.infer<typeof document>;
export const action = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("preview") }),
  z.strictObject({ type: z.literal("manage"), key: projectKey, revision: z.string(), change }),
  z.strictObject({ type: z.literal("register"), key: projectKey, files: z.array(approval).max(40) }),
]);
export type Action = z.infer<typeof action>;
export const view = z.strictObject({
  key: z.string(), registered: z.boolean(), files: z.array(document),
  state: snapshot.nullable(), network: network.nullable(), revision: z.string(), skipped: z.array(z.string()),
});
export type View = z.infer<typeof view>;
export const workspaceMethod = {
  input: z.strictObject({ source, action }), output: view,
};

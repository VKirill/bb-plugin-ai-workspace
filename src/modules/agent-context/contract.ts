import { z } from "zod";
import { projectKey } from "../sharing/models/state";
import { source } from "../workspace/contract";

export const mode = z.enum(["off", "project", "groups"]);
export type Mode = z.infer<typeof mode>;
export const access = {
  input: z.strictObject({ threadId: z.string().min(1), mode: mode.optional() }), output: mode,
};
export const context = {
  input: z.strictObject({
    source, mode, key: projectKey.optional(), ref: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  }),
  output: z.strictObject({ key: projectKey, result: z.string() }),
};
export type Query = z.infer<typeof context.input>;

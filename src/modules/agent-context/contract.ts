import { z } from "zod";
import { projectKey } from "../sharing/models/state";
import { source } from "../workspace/contract";

const sha256 = z.string().regex(/^[a-f0-9]{64}$/);

export const mode = z.enum(["off", "project", "groups", "all"]);
export type Mode = z.infer<typeof mode>;

export const access = {
  input: z.strictObject({ threadId: z.string().min(1), mode: mode.optional() }),
  output: mode,
};

export const context = {
  input: z.strictObject({
    source,
    mode,
    key: projectKey.optional(),
    ref: sha256.optional(),
  }),
  output: z.strictObject({ key: projectKey, result: z.string() }),
};
export type Query = z.infer<typeof context.input>;

export const catalogDocument = z.strictObject({
  ref: sha256,
  path: z.string().min(1).max(240),
  digest: sha256,
  text: z.string().optional(),
});
export type CatalogDocument = z.infer<typeof catalogDocument>;

export const catalogNote = z.strictObject({
  ref: sha256,
  label: z.string().min(1).max(80),
  content: z.string(),
});
export type CatalogNote = z.infer<typeof catalogNote>;

export const catalogProject = z.strictObject({
  key: projectKey,
  name: z.string(),
  groups: z.array(z.string()),
  documents: z.array(catalogDocument),
  notes: z.array(catalogNote),
});
export type CatalogProject = z.infer<typeof catalogProject>;

export const catalog = {
  input: z.strictObject({
    ref: sha256.optional(),
    includeText: z.boolean().optional(),
  }),
  output: z.strictObject({
    projects: z.array(catalogProject).optional(),
    result: z.string().optional(),
  }),
};
export type CatalogQuery = z.infer<typeof catalog.input>;
export type CatalogResponse = z.infer<typeof catalog.output>;

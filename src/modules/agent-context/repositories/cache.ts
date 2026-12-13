import { createHash } from "node:crypto";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { catalogProject, type CatalogProject } from "../contract";

const cachedHostSchema = z.strictObject({
  hostId: z.string().min(1),
  hostName: z.string().min(1),
  updatedAt: z.number().int().nonnegative(),
  projects: z.array(catalogProject),
});

export type CachedHost = z.infer<typeof cachedHostSchema>;

function sha256(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

function verifyProjects(projects: CatalogProject[]): CatalogProject[] {
  return projects.map(project => ({
    ...project,
    documents: project.documents.map(doc => {
      if (doc.text !== undefined && sha256(doc.text) !== doc.digest) {
        const { text: _dropped, ...meta } = doc;
        return meta;
      }
      return doc;
    }),
  }));
}

export function cacheStore(bb: BbPluginApi) {
  const kv = bb.storage.kv;
  const key = (hostId: string) => "cache:host:" + hostId;

  return {
    async get(hostId: string): Promise<CachedHost | null> {
      const parsed = cachedHostSchema.safeParse(await kv.get(key(hostId)));
      if (!parsed.success) return null;
      return { ...parsed.data, projects: verifyProjects(parsed.data.projects) };
    },
    async set(hostId: string, hostName: string, projects: CatalogProject[]) {
      const entry: CachedHost = {
        hostId,
        hostName,
        updatedAt: Date.now(),
        projects: verifyProjects(projects),
      };
      await kv.set(key(hostId), entry);
      return entry;
    },
    async clear(hostId: string) {
      await kv.delete(key(hostId));
    },
    verifyDigest(text: string, expected: string) {
      return sha256(text) === expected;
    },
  };
}

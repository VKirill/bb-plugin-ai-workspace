import { digest } from "../../workspace/repositories/documents";
import {
  allPublications,
  project,
  publications,
  published,
  readApprovedSnapshot,
} from "../../workspace/repositories/projects";
import type { CatalogProject, CatalogQuery, CatalogResponse, Query } from "../contract";
import { readShared } from "../repositories/read";

export function fileRef(key: string, file: { path: string; digest: string }) {
  return digest(JSON.stringify([key, "file", file.path, file.digest]));
}

export function noteRef(key: string, note: { label: string; content: string }) {
  return digest(JSON.stringify([key, "note", note.label, note.content]));
}

export async function agentContext(root: string, query: Query, signal: AbortSignal) {
  const home = await project(root, query.source);
  const own = await published(home);
  if (!own || query.mode === "off" || (query.key && query.key !== home.key))
    throw new Error("Подключите эту папку в AI Workspace и разрешите чтение в чате.");
  if (!query.key) return { key: home.key, result: JSON.stringify({ key: home.key, groups: own.groups }) };

  const candidates = query.mode === "groups" && own.groups.length
    ? publications(home, signal) : [{ target: home, state: own }];
  const index = [];
  for await (const { target, state } of candidates) {
    signal.throwIfAborted();
    const { key } = target;
    if (key !== home.key && !state.groups.some(g => own.groups.includes(g))) continue;
    const entries = [];
    for (const file of state.shared) {
      const ref = fileRef(key, file);
      if (ref === query.ref) return { key: home.key, result: await readShared(target, file, signal) };
      entries.push({ ref, document: file.path });
    }
    for (const note of state.notes) {
      const ref = noteRef(key, note);
      if (ref === query.ref) return { key: home.key, result: note.content };
      entries.push({ ref, note: note.label });
    }
    if (entries.length) index.push({ project: state.name || key, current: key === home.key, entries });
  }
  if (query.ref) throw new Error("Материал недоступен.");
  return { key: home.key, result: JSON.stringify(index) };
}

export async function hostCatalog(root: string, query: CatalogQuery, signal: AbortSignal): Promise<CatalogResponse> {
  if (query.ref) {
    for await (const { target, state } of allPublications(root, signal)) {
      signal.throwIfAborted();
      const { key } = target;
      for (const file of state.shared) {
        if (fileRef(key, file) === query.ref) {
          return { result: await readShared(target, file, signal) };
        }
      }
      for (const note of state.notes) {
        if (noteRef(key, note) === query.ref) {
          return { result: note.content };
        }
      }
    }
    throw new Error("Материал недоступен.");
  }

  const projects: CatalogProject[] = [];
  for await (const { target, state } of allPublications(root, signal)) {
    signal.throwIfAborted();
    const { key } = target;
    const documents = [];
    for (const file of state.shared) {
      const ref = fileRef(key, file);
      if (query.includeText) {
        const text = await readApprovedSnapshot(target, file, signal);
        if (text !== null) {
          documents.push({ ref, path: file.path, digest: file.digest, text });
        } else {
          documents.push({ ref, path: file.path, digest: file.digest });
        }
      } else {
        documents.push({ ref, path: file.path, digest: file.digest });
      }
    }
    const notes = state.notes.map(note => ({
      ref: noteRef(key, note),
      label: note.label,
      content: note.content,
    }));
    projects.push({
      key,
      name: state.name || key,
      groups: state.groups,
      documents,
      notes,
    });
  }
  return { projects };
}

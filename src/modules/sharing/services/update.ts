import type { Document } from "../../workspace/contract";
import { publish, type Project } from "../../workspace/repositories/projects";
import type { Change, Snapshot } from "../models/state";

export async function update(item: Project, current: Snapshot, change: Change, files: Document[], signal: AbortSignal) {
  const next = structuredClone(current);
  const copies: Document[] = [];
  switch (change.type) {
    case "join":
      if (!next.groups.includes(change.group)) next.groups.push(change.group);
      break;
    case "leave":
      next.groups = next.groups.filter(g => g !== change.group);
      break;
    case "note":
      next.notes = next.notes.filter(n => n.label !== change.note.label);
      next.notes.push(change.note);
      break;
    case "forget":
      next.notes = next.notes.filter(n => n.label !== change.label);
      break;
    case "share": {
      const match = files.find(f => f.path === change.file.path && f.digest === change.file.digest);
      if (!match) throw new Error("Содержимое изменилось. Откройте предпросмотр ещё раз.");
      copies.push(match);
      next.shared = next.shared.filter(f => f.path !== match.path);
      next.shared.push(change.file);
      break;
    }
    case "revoke":
      next.shared = next.shared.filter(f => f.path !== change.path);
      break;
    default: return current;
  }
  return publish(item, copies, signal, next);
}

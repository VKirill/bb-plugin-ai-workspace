import type { Action, Source, View } from "../contract";
import { graph } from "../../sharing/repositories/network";
import { update } from "../../sharing/services/update";
import { digest, preview } from "../repositories/documents";
import { project, publish, published } from "../repositories/projects";

export async function workspace(root: string, source: Source, action: Action, signal: AbortSignal): Promise<View> {
  const item = await project(root, source);
  let current = await published(item);
  const { files, skipped } = await preview(item.path, signal);
  if (action.type === "register") {
    if (current) throw new Error("Папка уже подключена. Обновите сведения.");
    const selected = files.filter(f => action.files.some(a => a.path === f.path && a.digest === f.digest));
    if (action.key !== item.key || selected.length !== action.files.length)
      throw new Error("Папка или документы изменились. Проверьте их ещё раз.");
    current = await publish(item, selected, signal);
  }
  if (action.type === "manage") {
    if (!current || action.key !== item.key || action.revision !== digest(JSON.stringify(current)))
      throw new Error("Проект изменился. Получите актуальные сведения.");
    current = await update(item, current, action.change, files, signal);
  }
  const network = current ? await graph(item, signal, action.type === "manage" ? action.change : undefined) : null;
  return { key: item.key, registered: !!current, files, skipped, state: current, network,
    revision: digest(JSON.stringify(current)) };
}

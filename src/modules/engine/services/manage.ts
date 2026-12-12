import type { Command, EngineStatus } from "../contract";
import { archiveName, newer } from "../models/release";
import { fetchArchive, latest } from "../repositories/github";
import { activate, selection, stage } from "../repositories/installation";

export async function manage(action: Command, root: string, temp: string, signal: AbortSignal): Promise<EngineStatus> {
  const archive = archiveName(process.platform, process.arch);
  let state = await selection(root);
  let available: string | null = null;
  if (action === "rollback") {
    if (!state?.previous) throw new Error("Нет предыдущей версии.");
    state = { current: state.previous, previous: state.current };
    await activate(root, state, signal);
  } else if (action !== "status") {
    const release = await latest(archive, signal);
    available = release.version;
    if (action === "install" && (!state || newer(available, state.current.version))) {
      const bytes = await fetchArchive(release, signal);
      const current = await stage(root, temp, available, bytes, signal);
      state = { current, previous: state?.current ?? null };
      await activate(root, state, signal);
    }
  }
  return {
    system: process.platform + " / " + process.arch,
    current: state?.current.version ?? null,
    previous: state?.previous?.version ?? null,
    latest: available,
  };
}

import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { binaryPath, selection } from "../../engine/repositories/installation";

const execute = promisify(execFile);

export async function engine(root: string, cwd: string, signal: AbortSignal, args: string[], input?: string) {
  const active = await selection(root);
  if (!active) throw new Error("Сначала установите AI Workspace на этой машине.");
  const log = (state: string) => {
    if (process.env.LOG_LEVEL === "debug") console.debug({ module: "workspace", action: args[0], state });
  };
  log("start");
  try {
    const running = execute(binaryPath(root, active.current), args, {
      cwd, timeout: 15000, windowsHide: true, maxBuffer: 1024 * 1024, signal,
      env: {
        SystemRoot: process.env.SystemRoot, PATH: process.env.PATH,
        HOME: root, USERPROFILE: root, APPDATA: root, LOCALAPPDATA: root,
        XDG_CONFIG_HOME: root, XDG_DATA_HOME: root, AI_WORKSPACE_DB: join(root, "workspace.db"),
        AI_WORKSPACE_CONFIG: ".ai-workspace.json", NO_COLOR: "1",
      },
    });
    // The scoped MCP bridge reads newline-delimited JSON until stdin closes.
    running.child.stdin?.on("error", () => log("stdin-closed")).end(input);
    const { stdout } = await running;
    log("complete");
    return stdout;
  } catch {
    log("failed");
    signal.throwIfAborted();
    throw new Error("AI Workspace не выполнил операцию. Проверьте версию и обновите сведения.");
  }
}

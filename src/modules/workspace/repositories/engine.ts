import { execFile } from "node:child_process";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { binaryPath, selection } from "../../engine/repositories/installation";

const execute = promisify(execFile);
const ansiPattern = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const controlPattern = /[\u0000-\u0008\u000b-\u001f\u007f]/g;

function sanitizeDetail(raw: string, redactPaths: string[]) {
  let clean = raw.replace(ansiPattern, "").replace(controlPattern, " ");
  for (const target of redactPaths) {
    if (!target) continue;
    clean = clean.split(target).join("<bb-data>");
    const resolved = resolve(target);
    if (resolved !== target) clean = clean.split(resolved).join("<bb-data>");
  }
  clean = clean.replace(/\s+/g, " ").trim();
  if (clean.length > 240) clean = clean.slice(0, 237) + "…";
  return clean;
}

function extractFailureDetail(error: unknown, redactPaths: string[]) {
  const err = error as NodeJS.ErrnoException & { stderr?: string | Buffer; killed?: boolean; signal?: string | null };
  const stderrRaw = typeof err?.stderr === "string"
    ? err.stderr
    : Buffer.isBuffer(err?.stderr) ? err.stderr.toString("utf8") : "";
  const fromStderr = sanitizeDetail(stderrRaw, redactPaths);
  if (fromStderr) return fromStderr;
  if (err?.killed || err?.signal === "SIGTERM") return "timeout";
  if (typeof err?.code === "string" || typeof err?.code === "number") return "code " + String(err.code);
  return "";
}

export async function engine(root: string, cwd: string, signal: AbortSignal, args: string[], input?: string) {
  const active = await selection(root);
  if (!active) throw new Error("Сначала установите AI Workspace на этой машине.");
  const debug = process.env.LOG_LEVEL === "debug" || Boolean(process.env.DEBUG_FIX);
  const log = (state: string, extra?: Record<string, unknown>) => {
    if (debug) console.debug("[FIX:workspace] engine", { action: args[0], state, ...(extra ?? {}) });
  };
  log("start", { argc: args.length, hasInput: input !== undefined });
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
    log("complete", { bytes: stdout.length });
    return stdout;
  } catch (error) {
    signal.throwIfAborted();
    const detail = extractFailureDetail(error, [cwd, root]);
    log("failed", { detail: detail || "unknown" });
    const suffix = detail ? " (" + detail + ")" : "";
    throw new Error("AI Workspace не выполнил операцию" + suffix + ". Проверьте версию и обновите сведения.");
  }
}

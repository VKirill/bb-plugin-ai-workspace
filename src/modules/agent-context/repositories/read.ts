import { z } from "zod";
import { engine } from "../../workspace/repositories/engine";
import { digest } from "../../workspace/repositories/documents";
import type { Project } from "../../workspace/repositories/projects";

const identity = z.object({ project_id: z.number().int().positive() });
const response = z.object({
  result: z.object({ isError: z.literal(false).optional(),
    content: z.tuple([z.object({ type: z.literal("text"), text: z.string() })]) }),
});

export async function readShared(item: Project, file: { path: string; digest: string }, signal: AbortSignal) {
  const run = (args: string[], input?: string) => engine(item.root, item.cwd, signal, args, input);
  const { project_id } = identity.parse(JSON.parse(await run(["context"])));
  const requests = [
    { id: 1, method: "initialize", params: {
      protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "bb", version: "1" },
    } },
    { method: "notifications/initialized" },
    { id: 2, method: "tools/call", params: { name: "workspace_read", arguments: {
      project_id, rel_path: file.path, expected_content_hash: file.digest,
    } } },
  ];
  const input = requests.map(request => JSON.stringify({ jsonrpc: "2.0", ...request })).join("\n") + "\n";
  const output = await run(["serve", "--scope", "current-project"], input);
  const reply = output.trim().split("\n").map(line => JSON.parse(line)).find(r => r.id === 2);
  const text = response.parse(reply).result.content[0].text;
  if (digest(text) !== file.digest) throw new Error("Содержимое документа изменилось.");
  return text;
}

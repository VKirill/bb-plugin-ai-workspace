import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { access } from "../agent-context/contract";
import { action, folder, view } from "../workspace/contract";
import { command, result } from "../engine/contract";

const machine = z.strictObject({ id: z.string(), name: z.string(), online: z.boolean() });
export type Machine = z.infer<typeof machine>;
export const contract = defineRpcContract({
  access,
  machines: { input: z.null(), output: z.array(machine) },
  folders: { input: z.strictObject({ hostId: z.string().min(1) }), output: z.array(folder) },
  workspace: {
    input: z.strictObject({ hostId: z.string().min(1), folderId: z.string().min(1), action }),
    output: view,
  },
  engine: {
    input: z.strictObject({ hostId: z.string().min(1), action: command }),
    output: result,
  },
});

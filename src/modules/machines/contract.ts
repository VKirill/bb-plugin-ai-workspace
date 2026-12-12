import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { command, result } from "../engine/contract";

const machine = z.strictObject({ id: z.string(), name: z.string(), online: z.boolean() });
export type Machine = z.infer<typeof machine>;
export const contract = defineRpcContract({
  machines: { input: z.null(), output: z.array(machine) },
  engine: {
    input: z.strictObject({ hostId: z.string().min(1), action: command }),
    output: result,
  },
});

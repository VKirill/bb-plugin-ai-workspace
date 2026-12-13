import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { catalog, context } from "../agent-context/contract";
import { command, result } from "../engine/contract";
import { workspaceMethod } from "../workspace/contract";

export const hostContract = defineRpcContract({
  context,
  catalog,
  workspace: workspaceMethod,
  engine: { input: z.strictObject({ action: command }), output: result },
});

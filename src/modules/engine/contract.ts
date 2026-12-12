import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { versionPattern } from "./models/release";

export const command = z.enum(["status", "check", "install", "rollback"]);
export type Command = z.infer<typeof command>;
const version = z.string().regex(versionPattern).nullable();
export const result = z.strictObject({
  current: version, previous: version, latest: version, system: z.string(),
});
export type EngineStatus = z.infer<typeof result>;
export const hostContract = defineRpcContract({
  engine: { input: z.strictObject({ action: command }), output: result },
});

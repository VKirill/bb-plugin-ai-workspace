import { z } from "zod";
import { versionPattern } from "./models/release";

export const command = z.enum(["status", "check", "install", "rollback"]);
export type Command = z.infer<typeof command>;
const version = z.string().regex(versionPattern).nullable();
export const systemInstallLocation = z.enum([
  "PATH",
  "~/.cargo/bin",
  "~/.local/bin",
  "/opt/homebrew/bin",
  "/usr/local/bin",
]);
export type SystemInstallLocation = z.infer<typeof systemInstallLocation>;
export const systemInstall = z.strictObject({
  version: z.string().regex(versionPattern),
  location: systemInstallLocation,
  compatible: z.boolean(),
});
export type SystemInstall = z.infer<typeof systemInstall>;
export const result = z.strictObject({
  current: version,
  previous: version,
  latest: version,
  system: z.string(),
  systemInstall: systemInstall.nullable().optional(),
});
export type EngineStatus = z.infer<typeof result>;

export const versionPattern = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
export const MIN_ENGINE_VERSION = "1.7.0";

const targets: Record<string, string> = {
  "darwin-arm64": "aarch64-apple-darwin.tar.gz",
  "darwin-x64": "x86_64-apple-darwin.tar.gz",
  "linux-arm64": "aarch64-unknown-linux-gnu.tar.gz",
  "linux-x64": "x86_64-unknown-linux-gnu.tar.gz",
  "win32-x64": "x86_64-pc-windows-msvc.zip",
};

export function archiveName(platform: string, arch: string) {
  const target = targets[platform + "-" + arch];
  if (!target) throw new Error("Для этой системы нет официальной сборки AI Workspace.");
  return "ai-workspace-" + target;
}

export function newer(candidate: string, current: string) {
  const next = candidate.split(".").map(Number);
  const old = current.split(".").map(Number);
  const first = next.findIndex((value, i) => value !== old[i]);
  return first >= 0 && next[first] > old[first];
}

export function compatibleVersion(candidate: string) {
  return versionPattern.test(candidate) && !newer(MIN_ENGINE_VERSION, candidate);
}

export function parseEngineVersion(stdout: string) {
  const match = /^ai-workspace\s+(\S+)$/.exec(stdout.trim());
  if (!match) return null;
  return versionPattern.test(match[1]) ? match[1] : null;
}

export function checksum(manifest: string, name: string) {
  const lines = manifest.split(/\r?\n/).map(line => line.trim().split(/\s+/))
    .filter(parts => parts.length === 2 && parts[1] === name);
  if (lines.length !== 1 || !/^[a-f0-9]{64}$/.test(lines[0][0])) {
    throw new Error("Не удалось определить контрольную сумму сборки.");
  }
  return lines[0][0];
}

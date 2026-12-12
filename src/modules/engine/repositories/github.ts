import { createHash } from "node:crypto";
import { z } from "zod";
import { checksum, versionPattern } from "../models/release";

const repo = "lee-to/ai-workspace";
const releaseSchema = z.object({
  tag_name: z.string().startsWith("v").transform(tag => tag.slice(1)).pipe(z.string().regex(versionPattern)),
  draft: z.literal(false),
  prerelease: z.literal(false),
  assets: z.array(z.object({ name: z.string(), digest: z.string().nullish() })),
});

async function download(url: string, limit: number, signal: AbortSignal) {
  const response = await fetch(url, { signal, headers: { "User-Agent": "bb-plugin-ai-workspace" } });
  if (!response.ok || !response.body) throw new Error("GitHub: HTTP " + response.status);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(chunks);
      size += value.byteLength;
      if (size > limit) throw new Error("Размер загрузки превышает допустимый предел.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function latest(archive: string, signal: AbortSignal) {
  const data = await download("https://api.github.com/repos/" + repo + "/releases/latest", 1024 ** 2, signal);
  const release = releaseSchema.parse(JSON.parse(data.toString()));
  const asset = release.assets.find(item => item.name === archive);
  if (!asset || !release.assets.some(item => item.name === "SHA256SUMS.txt")) {
    throw new Error("В выпуске нет сборки для этой машины или файла контрольных сумм.");
  }
  return { version: release.tag_name, archive, digest: asset.digest };
}

export function verify(bytes: Buffer, expected: string, digest?: string | null) {
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (hash !== expected || (digest && digest !== "sha256:" + hash)) {
    throw new Error("Контрольная сумма не совпала. Установка остановлена.");
  }
}

export async function fetchArchive(release: Awaited<ReturnType<typeof latest>>, signal: AbortSignal) {
  const base = "https://github.com/" + repo + "/releases/download/v" + release.version + "/";
  const manifest = await download(base + "SHA256SUMS.txt", 64 * 1024, signal);
  const expected = checksum(manifest.toString(), release.archive);
  const bytes = await download(base + release.archive, 64 * 1024 ** 2, signal);
  verify(bytes, expected, release.digest);
  return bytes;
}

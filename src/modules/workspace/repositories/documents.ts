import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, readdir, realpath } from "node:fs/promises";
import { join } from "node:path";
import type { Document } from "../contract";

export const digest = (text: string) => createHash("sha256").update(text).digest("hex");
// Upstream v1.7 init defaults. Never run init directly in a BB checkout.
const defaults = ["Cargo.toml", "package.json", "go.mod", "pyproject.toml", "composer.json",
  "Makefile", "Taskfile.yml", "Justfile"];
const maxSize = 64 * 1024;

export async function readDocument(root: string, path: string, signal: AbortSignal) {
  const absolute = join(root, path);
  const info = await lstat(absolute);
  if (!info.isFile() || info.nlink !== 1 || info.size > maxSize || await realpath(absolute) !== absolute)
    throw new Error("Недоступный документ.");
  const file = await open(absolute, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const current = await file.stat();
    if (info.ino !== current.ino || info.dev !== current.dev || !current.isFile()) throw new Error("Файл изменился.");
    signal.throwIfAborted();
    const buffer = Buffer.alloc(maxSize + 1);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    if (bytesRead !== current.size || bytesRead > maxSize) throw new Error("Проверьте размер документа.");
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(buffer.subarray(0, bytesRead));
    if (text.includes("\0")) throw new Error("Не текстовый документ.");
    return text;
  } finally { await file.close(); }
}

async function markdown(root: string, dir: string) {
  const path = join(root, dir);
  try {
    if (!(await lstat(path)).isDirectory() || await realpath(path) !== path) return [];
    return (await readdir(path)).filter(name => name.endsWith(".md")).sort().map(name => dir + "/" + name);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function preview(root: string, signal: AbortSignal) {
  const files: Document[] = [];
  const skipped: string[] = [];
  const entries = await readdir(root);
  const candidates = entries.filter(name => defaults.includes(name) || name.startsWith("README")).sort();
  const implicit = new Set(candidates);
  // Expand the optional AIF preset into individual existing documents.
  // Never run --preset: it would create files and publish directories.
  if (entries.includes(".ai-factory")) {
    const base = await markdown(root, ".ai-factory");
    candidates.push(...base.filter(path => /^\.ai-factory\/(DESCRIPTION|ARCHITECTURE|PLAN)\.md$/.test(path)));
    for (const dir of ["references", "patches", "specs"])
      candidates.push(...await markdown(root, ".ai-factory/" + dir));
  }
  candidates.push(...await markdown(root, "docs"));
  let remaining = 384 * 1024;
  for (const path of candidates) {
    signal.throwIfAborted();
    if (files.length >= 40 || !/^(?:docs\/|\.ai-factory\/(?:(?:references|patches|specs)\/)?)?[\p{L}\p{N}][\p{L}\p{N}_. -]{0,180}$/u.test(path)
      || /(?:^|[._ -])(?:env|secret|credentials?|private|key|pem)(?:[._ -]|$)/i.test(path)) {
      skipped.push(path);
      continue;
    }
    try {
      const text = await readDocument(root, path, signal);
      const size = Buffer.byteLength(text);
      if (size > remaining) skipped.push(path);
      else {
        remaining -= size;
        files.push({ path, text, digest: digest(text), implicit: implicit.has(path) });
      }
    } catch { skipped.push(path); }
  }
  signal.throwIfAborted();
  return { files, skipped };
}

import { randomUUID } from "node:crypto";
import { lstat, mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export function slugFor(name, fallback) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || fallback;
}

export async function writeInsideFolder(directory, fileName, content) {
  await mkdir(directory, { recursive: true });
  if (!(await lstat(directory)).isDirectory()) {
    return `${directory} is a symlink, and files are only written to a real folder.`;
  }
  const temporaryPath = join(directory, `.${fileName}.${randomUUID()}.tmp`);
  await writeFile(temporaryPath, content, { flag: "wx" });
  await rename(temporaryPath, join(directory, fileName));
  return null;
}

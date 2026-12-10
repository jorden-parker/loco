import { randomUUID } from "node:crypto";
import { lstat, mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export function slugFor(name, fallback) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || fallback;
}

export const projectFolderName = /^[a-z0-9-]+$/;

export async function writeInsideProject(root, project, fileName, content) {
  const directory = join(root, project);
  for (const folder of [root, directory]) {
    await mkdir(folder, { recursive: true });
    if (!(await lstat(folder)).isDirectory()) return `${folder} is a symlink, and files are only written to a real folder.`;
  }
  const temporaryPath = join(directory, `.${fileName}.${randomUUID()}.tmp`);
  await writeFile(temporaryPath, content, { flag: "wx" });
  await rename(temporaryPath, join(directory, fileName));
  return null;
}

import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const projectFolderName = /^[a-z0-9-]+$/;

export const isRealFolder = async (path) => (await lstat(path).catch(() => null))?.isDirectory() ?? false;

export async function readInsideProject(root, project, fileName) {
  if (!(await isRealFolder(root)) || !(await isRealFolder(join(root, project)))) return null;
  const path = join(root, project, fileName);
  return (await lstat(path).catch(() => null))?.isFile() ? readFile(path) : null;
}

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

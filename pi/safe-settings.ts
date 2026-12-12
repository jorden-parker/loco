import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { memoryDirectory, translatedPluginsFolder } from "./claude-code.ts";

const locoHome = process.env.LOCO_HOME ?? join(homedir(), ".loco");
const claudeHome = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude");
const mockupsFolder = join(locoHome, "mockups");
const skillsFolder = fileURLToPath(new URL("../claude-code/plugin/skills", import.meta.url));
const sharedClaudeCodeNames = ["plugins", "skills", "agents", "commands", "hooks", "rules", "CLAUDE.md"];
const claudeCodePathsPiMayUse = [
  ...[claudeHome, join(locoHome, "claude-code")].flatMap((home) => sharedClaudeCodeNames.map((name) => join(home, name))),
  translatedPluginsFolder,
];
const claudeCodeFoldersPiMayChange = [join(claudeHome, "handoffs"), ...(memoryDirectory ? [memoryDirectory] : [])];
const claudeCodeProjectsFolder = join(claudeHome, "projects");
const fileChangingTools = new Set(["write", "edit"]);
const harmlessDevices = new Set(["/dev/null", "/dev/stdin", "/dev/stdout", "/dev/stderr", "/dev/tty"]);
const dangerousCommands = [/\brm\s+-\w*[rf]/, /\bsudo\b/, /\bgit\s+push\b.*(--force|-f\b)/, /\bchmod\b.*777/];

function realPathOfNearestExisting(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    const parent = dirname(path);
    return parent === path ? path : resolve(realPathOfNearestExisting(parent), relative(parent, path));
  }
}

function resolveAgainst(path: string, cwd: string): string {
  const withoutAt = path.startsWith("@") ? path.slice(1) : path;
  const expanded = withoutAt === "~" || withoutAt.startsWith("~/") ? homedir() + withoutAt.slice(1) : withoutAt;
  return realPathOfNearestExisting(resolve(cwd, expanded));
}

function isOutside(path: string, projectDirectory: string): boolean {
  const pathFromProject = relative(projectDirectory, path);
  return pathFromProject === ".." || pathFromProject.startsWith("../") || isAbsolute(pathFromProject);
}

function isClaudeCodeMemory(path: string): boolean {
  const projectsFolder = realPathOfNearestExisting(claudeCodeProjectsFolder);
  return !isOutside(path, projectsFolder) && relative(projectsFolder, path).split(sep)[1] === "memory";
}

function isSharedWithClaudeCode(path: string, toolName: string): boolean {
  const isInside = (folder: string) => !isOutside(path, realPathOfNearestExisting(folder));
  if (claudeCodeFoldersPiMayChange.some(isInside) || isClaudeCodeMemory(path)) return true;
  return !fileChangingTools.has(toolName) && claudeCodePathsPiMayUse.some(isInside);
}

function pathsInCommand(command: string): string[] {
  return command
    .split(/[\s;|&<>()'"`=:]+/)
    .filter((word) => word.startsWith("/") || word.startsWith("~") || word.split("/").includes(".."))
    .filter((word) => !harmlessDevices.has(word));
}

export default function (pi: ExtensionAPI) {
  pi.on("tool_call", async (event, ctx) => {
    const projectDirectory = realPathOfNearestExisting(ctx.cwd);
    const input = event.input as { path?: unknown; command?: unknown };
    const requestedPaths = [
      ...(typeof input.path === "string" ? [input.path] : []),
      ...(event.toolName === "bash" && typeof input.command === "string" ? pathsInCommand(input.command) : []),
    ];
    const readableFolders = [mockupsFolder, skillsFolder].map(realPathOfNearestExisting);
    const isReadableByLoco = (path: string) => event.toolName === "read" && readableFolders.some((folder) => !isOutside(path, folder));
    const outsidePaths = requestedPaths.filter((path) => {
      const resolvedPath = resolveAgainst(path, ctx.cwd);
      return isOutside(resolvedPath, projectDirectory) && !isReadableByLoco(resolvedPath) && !isSharedWithClaudeCode(resolvedPath, event.toolName);
    });
    const isDangerous =
      event.toolName === "bash" && typeof input.command === "string" && dangerousCommands.some((pattern) => pattern.test(input.command as string));
    if (outsidePaths.length === 0 && !isDangerous) return undefined;

    const reason = outsidePaths.length > 0 ? `uses a path outside ${projectDirectory}: ${outsidePaths.join(", ")}` : "runs a dangerous command";
    if (!ctx.hasUI) return { block: true, reason: `Blocked: ${event.toolName} ${reason}, and there is no one to ask for permission` };
    const details = typeof input.command === "string" ? input.command : outsidePaths.join("\n");
    const allowed = await ctx.ui.confirm(`Allow ${event.toolName}? It ${reason}`, details);
    return allowed ? undefined : { block: true, reason: `The user did not allow ${event.toolName}: it ${reason}` };
  });
}

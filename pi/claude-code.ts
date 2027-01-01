import { execFile } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const locoHome = process.env.LOCO_HOME ?? join(homedir(), ".loco");
const claudeHome = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude");
const locoClaudeHome = join(locoHome, "claude-code");
export const translatedPluginsFolder = join(locoHome, "pi", "claude-code-plugins");
export const memoryDirectory = withHomeExpanded(process.env.LOCO_CLAUDE_MEMORY_DIRECTORY ?? "");
const memoryIndexLineLimit = 200;
const defaultHookTimeoutSeconds = 60;
const frontmatterPattern = /^---\r?\n([\s\S]*?)\r?\n---/;
const hookSourceBySessionStartReason = { startup: "startup", reload: "startup", new: "clear", resume: "resume", fork: "fork" };

type Plugin = { id: string; name: string; root: string; version: string };
type HookCommand = { type?: string; command?: string; timeout?: number };
type HookGroup = { matcher?: string; hooks?: HookCommand[] };

function withHomeExpanded(path: string): string {
  return path === "~" || path.startsWith("~/") ? homedir() + path.slice(1) : path;
}

function readJson(path: string): any {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return {};
  }
}

function readText(path: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
}

function entriesOf(folder: string): string[] {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
}

function pluginsOfLocoSessions(): Plugin[] {
  const keptSettingNames = readJson(join(locoHome, "kept-user-settings.json"));
  const keepsClaudeCodePlugins = Array.isArray(keptSettingNames) && keptSettingNames.includes("enabledPlugins");
  const syncedPlugins = readJson(join(locoClaudeHome, ".synced-claude-plugins.json")).enabledPlugins;
  const enabledById: Record<string, unknown> = {
    ...(keepsClaudeCodePlugins ? readJson(join(claudeHome, "settings.json")).enabledPlugins : {}),
    ...(syncedPlugins && typeof syncedPlugins === "object" ? syncedPlugins : {}),
    ...readJson(join(locoClaudeHome, "settings.json")).enabledPlugins,
    ...readJson(join(locoClaudeHome, ".claude", "settings.local.json")).enabledPlugins,
  };
  const installsById = [locoClaudeHome, claudeHome].map((home) => readJson(join(home, "plugins", "installed_plugins.json")).plugins ?? {});
  return Object.keys(enabledById)
    .filter((id) => enabledById[id] === true)
    .flatMap((id) => {
      const install = installsById.flatMap((installs) => installs[id] ?? []).find((candidate) => existsSync(candidate.installPath ?? ""));
      return install ? [{ id, name: id.split("@")[0], root: install.installPath, version: String(install.version ?? "unversioned") }] : [];
    });
}

function nameInPi(plugin: Plugin, name: string): string {
  return name === plugin.name || name.startsWith(`${plugin.name}-`) ? name : `${plugin.name}-${name}`;
}

function pluginDataFolder(plugin: Plugin): string {
  return join(locoClaudeHome, "plugins", "data", plugin.id.replace(/[^A-Za-z0-9_-]/g, "-"));
}

function withPluginPathsFilledIn(text: string, plugin: Plugin, skillFolder?: string): string {
  const pathByVariable: Record<string, string | undefined> = {
    CLAUDE_PLUGIN_ROOT: plugin.root,
    CLAUDE_PLUGIN_DATA: pluginDataFolder(plugin),
    CLAUDE_SKILL_DIR: skillFolder,
  };
  return text.replace(/\$\{(CLAUDE_[A-Z_]+)\}/g, (placeholder, variable) => pathByVariable[variable] ?? placeholder);
}

function withSkillName(skillText: string, name: string): string {
  const frontmatter = frontmatterPattern.exec(skillText)?.[1];
  if (frontmatter === undefined) return `---\nname: ${name}\n---\n${skillText}`;
  const renamed = /^name:.*$/m.test(frontmatter) ? frontmatter.replace(/^name:.*$/m, () => `name: ${name}`) : `name: ${name}\n${frontmatter}`;
  return skillText.replace(frontmatterPattern, () => `---\n${renamed}\n---`);
}

function translatedSkillFolder(plugin: Plugin, skillFolder: string): string[] {
  const skillText = readText(join(skillFolder, "SKILL.md"));
  if (!skillText) return [];
  const declaredName = /^name:\s*["']?([^\s"']+)["']?\s*$/m.exec(frontmatterPattern.exec(skillText)?.[1] ?? "")?.[1];
  const name = nameInPi(plugin, declaredName ?? basename(skillFolder));
  const translatedFolder = join(translatedPluginsFolder, plugin.id, plugin.version, "skills", name);
  mkdirSync(translatedFolder, { recursive: true });
  writeFileSync(join(translatedFolder, "SKILL.md"), withSkillName(withPluginPathsFilledIn(skillText, plugin, skillFolder), name));
  for (const entry of entriesOf(skillFolder)) {
    const link = join(translatedFolder, entry);
    if (entry !== "SKILL.md" && !lstatSync(link, { throwIfNoEntry: false })) symlinkSync(join(skillFolder, entry), link);
  }
  return [translatedFolder];
}

function translatedCommandFile(plugin: Plugin, commandFile: string): string {
  const translatedFolder = join(translatedPluginsFolder, plugin.id, plugin.version, "commands");
  const translatedFile = join(translatedFolder, `${nameInPi(plugin, basename(commandFile, ".md"))}.md`);
  mkdirSync(translatedFolder, { recursive: true });
  writeFileSync(translatedFile, withPluginPathsFilledIn(readText(commandFile), plugin));
  return translatedFile;
}

function claudeCodeResources(projectDirectory: string, isProjectTrusted: boolean): { skillPaths: string[]; promptPaths: string[] } {
  const plugins = pluginsOfLocoSessions();
  const sharedFolders = [locoClaudeHome, ...(isProjectTrusted ? [join(projectDirectory, ".claude")] : [])];
  const skillPaths = plugins.flatMap((plugin) =>
    entriesOf(join(plugin.root, "skills")).flatMap((entry) => translatedSkillFolder(plugin, join(plugin.root, "skills", entry))),
  );
  const promptPaths = plugins.flatMap((plugin) =>
    entriesOf(join(plugin.root, "commands"))
      .filter((entry) => entry.endsWith(".md"))
      .map((entry) => translatedCommandFile(plugin, join(plugin.root, "commands", entry))),
  );
  return {
    skillPaths: [...sharedFolders.map((folder) => join(folder, "skills")), ...skillPaths].filter(existsSync),
    promptPaths: [...sharedFolders.map((folder) => join(folder, "commands")), ...promptPaths].filter(existsSync),
  };
}

function sessionStartHookGroups(plugin: Plugin): HookGroup[] {
  const declaredHooks = readJson(join(plugin.root, ".claude-plugin", "plugin.json")).hooks;
  const declaredFiles = [declaredHooks].flat().filter((declared) => typeof declared === "string");
  const hookFiles = new Set([join(plugin.root, "hooks", "hooks.json"), ...declaredFiles.map((file) => resolve(plugin.root, file))]);
  const inlineHooks = declaredHooks && typeof declaredHooks === "object" && !Array.isArray(declaredHooks) ? [declaredHooks] : [];
  return [...[...hookFiles].map((file) => readJson(file).hooks), ...inlineHooks].flatMap((hooks) => hooks?.SessionStart ?? []);
}

function hookMatches(matcher: string | undefined, source: string): boolean {
  if (!matcher || matcher === "*") return true;
  try {
    return new RegExp(`^(?:${matcher})$`).test(source);
  } catch {
    return false;
  }
}

function contextFromHookOutput(output: string): string {
  try {
    const parsed = JSON.parse(output);
    if (parsed && typeof parsed === "object") return String(parsed.hookSpecificOutput?.additionalContext ?? "").trim();
  } catch {}
  return output.trim();
}

function contextFromHook(hook: HookCommand, plugin: Plugin, hookInput: object, projectDirectory: string): Promise<string> {
  return new Promise((resolveContext) => {
    const environment = {
      ...process.env,
      CLAUDE_PLUGIN_ROOT: plugin.root,
      CLAUDE_PLUGIN_DATA: pluginDataFolder(plugin),
      CLAUDE_PROJECT_DIR: projectDirectory,
    };
    const timeout = (hook.timeout ?? defaultHookTimeoutSeconds) * 1000;
    const child = execFile("sh", ["-c", hook.command ?? ""], { cwd: projectDirectory, env: environment, timeout }, (error, output) =>
      resolveContext(error ? "" : contextFromHookOutput(output)),
    );
    child.stdin?.on("error", () => {});
    child.stdin?.end(JSON.stringify(hookInput));
  });
}

async function sessionStartContext(source: string, projectDirectory: string, sessionFile: string | undefined): Promise<string> {
  const hookInput = { session_id: basename(sessionFile ?? "", ".jsonl"), transcript_path: sessionFile ?? "", cwd: projectDirectory, hook_event_name: "SessionStart", source };
  const contexts = await Promise.all(
    pluginsOfLocoSessions().flatMap((plugin) =>
      sessionStartHookGroups(plugin)
        .filter((group) => hookMatches(group.matcher, source))
        .flatMap((group) => group.hooks ?? [])
        .filter((hook) => hook.type === "command" && hook.command)
        .map((hook) => contextFromHook(hook, plugin, hookInput, projectDirectory)),
    ),
  );
  return contexts.filter(Boolean).join("\n\n");
}

function memoryInstructions(): string {
  if (!memoryDirectory) return "";
  const index = readText(join(memoryDirectory, "MEMORY.md")).split("\n").slice(0, memoryIndexLineLimit).join("\n").trim();
  return [
    `You have a memory that lasts between sessions: the folder ${memoryDirectory}. Claude Code sessions in this project read and write the same folder.`,
    "",
    "To recall: MEMORY.md in that folder is the index, one line per memory. Its lines are at the end of this section. Read a memory's file when its line fits the task.",
    "",
    "To save a memory, when the user asks you to remember something, corrects how you work, or tells you a fact about themselves or the project that later sessions need:",
    "1. Write one file per memory in that folder, named <short-kebab-case-slug>.md, with this content:",
    "---",
    "name: <short-kebab-case-slug>",
    "description: <one line that says what the memory is about>",
    "metadata:",
    "  type: user | feedback | project | reference",
    "---",
    "",
    "<the fact, and for feedback or project memories a Why line and a How to apply line>",
    "2. Add one line for it to MEMORY.md: - [Title](<short-kebab-case-slug>.md) — <a few words on what it holds>",
    "",
    "MEMORY.md:",
    index || "(no memories yet)",
  ].join("\n");
}

export default function (pi: ExtensionAPI) {
  let sessionContext: Promise<{ instructions: string; memory: string; fromHooks: string }> | undefined;

  pi.on("session_start", (event, ctx) => {
    const instructions = readText(join(locoClaudeHome, "CLAUDE.md")).trim();
    const memory = memoryInstructions();
    const source = hookSourceBySessionStartReason[event.reason] ?? "startup";
    sessionContext = sessionStartContext(source, ctx.cwd, ctx.sessionManager.getSessionFile()).then((fromHooks) => ({ instructions, memory, fromHooks }));
  });

  pi.on("resources_discover", (event, ctx) => claudeCodeResources(event.cwd, ctx.isProjectTrusted()));

  pi.on("before_agent_start", async (event) => {
    const context = await sessionContext;
    if (!context) return undefined;
    const instructionsPath = join(locoClaudeHome, "CLAUDE.md");
    const { contextFiles, sections } = event.systemPromptOptions;
    if (context.instructions && !contextFiles.some((file) => file.path === instructionsPath)) contextFiles.unshift({ path: instructionsPath, content: context.instructions });
    if (context.memory) sections.memory = context.memory;
    if (context.fromHooks) sections.session_start_context = context.fromHooks;
    return undefined;
  });
}

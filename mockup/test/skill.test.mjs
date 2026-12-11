import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { saveTheme } from "../dist/studio.mjs";

const plugin = fileURLToPath(new URL("../../claude-code/plugin/", import.meta.url));
const skill = join(plugin, "skills", "design");
const mostCharactersPerReference = 6000;
const jsonBlocks = /```json\n([\s\S]*?)```/g;

test("the design skill says what it is for and names every reference it comes with", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  assert.match(instructions, /^---\nname: design\ndescription: .{40,}\n---\n/);
  const references = await readdir(join(skill, "references"));
  assert.deepEqual(references.sort(), ["colour.md", "directions.md", "logos.md", "themes.md", "typography.md"]);
  for (const reference of references) assert.ok(instructions.includes(`references/${reference}`), `SKILL.md doesn't name references/${reference}`);
  assert.match(instructions, /save_theme/);
});

test("each reference is short enough for a small model to read whole", async () => {
  for (const reference of await readdir(join(skill, "references"))) {
    const { length } = await readFile(join(skill, "references", reference), "utf8");
    assert.ok(length < mostCharactersPerReference, `${reference} is ${length} characters`);
  }
});

test("every theme written out in the skill is one the tool saves whole", async () => {
  const directory = join(await mkdtemp(join(tmpdir(), "skill-themes-")), "mockups");
  let themes = 0;
  for (const file of ["SKILL.md", ...(await readdir(join(skill, "references"))).map((reference) => join("references", reference))]) {
    for (const [, block] of (await readFile(join(skill, file), "utf8")).matchAll(jsonBlocks)) {
      const result = await saveTheme({ directory, input: { project: `theme-${++themes}`, ...JSON.parse(block) } });
      assert.equal(result.isError, false, `${file}: ${result.text}`);
      assert.doesNotMatch(result.text, /Left out|contrast|logo shape/, `${file}: ${result.text}`);
    }
  }
  assert.ok(themes >= 4, `only ${themes} themes are written out`);
});

test("the sources of the skill's rules are listed with links", async () => {
  const sources = await readFile(join(skill, "SOURCES.md"), "utf8");
  assert.ok((sources.match(/https:\/\//g) ?? []).length >= 8);
});

test("the plugin has a command to create or change a theme", async () => {
  const command = await readFile(join(plugin, "commands", "theme.md"), "utf8");
  assert.match(command, /save_theme/);
  assert.match(command, /\$ARGUMENTS/);
});

test("front matter holds one colon and space per line, because Pi's YAML reader drops a file that has more", async () => {
  const commands = (await readdir(join(plugin, "commands"))).map((command) => join(plugin, "commands", command));
  for (const file of [...commands, join(skill, "SKILL.md")]) {
    const [, frontMatter] = /^---\n([\s\S]*?)\n---\n/.exec(await readFile(file, "utf8"));
    for (const line of frontMatter.split("\n")) assert.equal(line.split(": ").length, 2, `${file}: ${line}`);
  }
});

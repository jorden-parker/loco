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
  assert.deepEqual(references.sort(), ["brand.md", "colour.md", "directions.md", "logos.md", "marks.md", "themes.md", "typography.md"]);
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
      assert.doesNotMatch(result.text, /Left out|contrast|logo shape|every other app/, `${file}: ${result.text}`);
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

test("the mockup command has the model plan each page from the brand lines before the spec: who it is for, what goes first, and then", async () => {
  const command = await readFile(join(plugin, "commands", "mockup.md"), "utf8");
  const pageStep = command.slice(command.indexOf("\n4. "), command.indexOf("\n5. "));
  assert.match(pageStep, /Plan each page in three lines/);
  assert.match(pageStep, /\*\*For\*\*: [^\n]*People line[^\n]*`navigation`[^\n]*`sidebar`[^\n]*`top`[^\n]*`tabs`/);
  assert.match(pageStep, /\*\*First\*\*: [^\n]*Promise line/);
  assert.match(pageStep, /"navigation": "tabs"/);
  assert.match(pageStep, /\*\*Then\*\*: /);
  assert.match(pageStep, /general parts[^.]*never named after the product/);
  assert.match(pageStep, /tree shallow[^.]*never a Card inside a Card/);
  assert.ok(command.length < 5400, `mockup.md is ${command.length} characters`);
});

test("the brand has a World line of real things, and the typeface and colour are taken from it, so two products don't share them", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  const section = (number) => instructions.slice(instructions.indexOf(`## ${number}.`), instructions.indexOf(`## ${number + 1}.`));
  assert.match(section(1), /\*\*World\*\*: three real things/);
  assert.match(section(3), /World line/);
  assert.match(section(4), /World line/);
  const command = await readFile(join(plugin, "commands", "mockup.md"), "utf8");
  const brandStep = command.split("\n").find((line) => line.startsWith("3. "));
  assert.match(brandStep, /seven brand lines \(product, people, promise, personality, world, name, signature\)/);
  assert.match(brandStep, /write one line for each choice[^.]*the brand line it comes from/);
  assert.match(brandStep, /references\/marks\.md/);
  assert.match(await readFile(join(plugin, "commands", "theme.md"), "utf8"), /seven brand lines/);
  assert.match(await readFile(join(skill, "references", "brand.md"), "utf8"), /\| World \|/);
});

test("the design skill has the model read the drawn marks and say what its mark shows before drawing it", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  const logo = instructions.slice(instructions.indexOf("## 2."), instructions.indexOf("## 3."));
  assert.match(logo, /Read `references\/marks\.md`/);
  assert.match(logo, /Say in one line what the mark shows/);
});

test("front matter holds one colon and space per line, because Pi's YAML reader drops a file that has more", async () => {
  const commands = (await readdir(join(plugin, "commands"))).map((command) => join(plugin, "commands", command));
  for (const file of [...commands, join(skill, "SKILL.md")]) {
    const [, frontMatter] = /^---\n([\s\S]*?)\n---\n/.exec(await readFile(file, "utf8"));
    for (const line of frontMatter.split("\n")) assert.equal(line.split(": ").length, 2, `${file}: ${line}`);
  }
});

test("the mockup command is numbered steps that theme the project before showing it, and keeps the model off briefs and files", async () => {
  const command = await readFile(join(plugin, "commands", "mockup.md"), "utf8");
  const steps = command.split("\n").filter((line) => /^\d+\. /.test(line));
  assert.deepEqual(steps.map((step) => Number.parseInt(step, 10)), [1, 2, 3, 4, 5, 6]);
  assert.match(steps[1], /Skill tool with `loco:design`/);
  assert.match(steps[1], /SKILL\.md/);
  assert.match(steps[1], /once/);
  assert.match(steps[1], /does no work/);
  assert.match(steps[1], /don't load it again/);
  assert.doesNotMatch(command, /skill[^.]*builds/i);
  assert.match(steps[2], /save_theme/);
  assert.match(steps[2], /If I told you not to ask[^.]*decide every line yourself/);
  assert.match(command, /If I told you not to ask, ask nothing at any step/);
  assert.match(steps[3], /show_mockup/);
  assert.match(command, /don't call save_brief/);
  assert.match(command, /don't .*write files/);
  assert.match(command, /\$ARGUMENTS/);
});

test("the design skill is enough on its own: it holds a whole theme, and says save_theme is the only way to save one", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  assert.ok(instructions.length < 9800, `SKILL.md is ${instructions.length} characters`);
  assert.match(instructions, /don't write files/);
  assert.match(instructions, /don't load the skill again/);
  assert.match(instructions, /don't stop to ask/);
  const directory = join(await mkdtemp(join(tmpdir(), "skill-whole-")), "mockups");
  const results = await Promise.all([...instructions.matchAll(jsonBlocks)].map(([, block], index) => saveTheme({ directory, input: { project: `whole-${index}`, ...JSON.parse(block) } })));
  assert.ok(results.some((result) => !/Still missing/.test(result.text)), "no theme in SKILL.md sets colours, typefaces and a logo");
});

test("the design skill builds the brand from the product before any visual choice, and says the brand colour has to be readable", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  const sections = [...instructions.matchAll(/^## \d\. (.+)$/gm)].map(([, title]) => title);
  assert.match(sections[0], /^Brand/);
  const brand = instructions.slice(instructions.indexOf("## 1."), instructions.indexOf("## 2."));
  for (const line of ["Product", "People", "Promise", "Personality", "Name", "Signature"]) assert.match(brand, new RegExp(`\\*\\*${line}`), `the brand section has no ${line} line`);
  for (const choice of ["Logo", "Typefaces", "Colours"]) assert.ok(sections.slice(1).some((title) => title.startsWith(choice)), `no ${choice} section after the brand`);
  assert.match(instructions, /primary[^\n]*4\.5:1/);
});

test("the references cover building a brand, the kinds of logo, getting from the product's idea to a mark, and testing it", async () => {
  const brand = await readFile(join(skill, "references", "brand.md"), "utf8");
  for (const topic of [/promise/i, /personality/i, /name/i, /typeface/i, /colour/i, /logo/i]) assert.match(brand, topic);
  const logos = await readFile(join(skill, "references", "logos.md"), "utf8");
  for (const topic of [/wordmark/i, /monogram/i, /pictorial/i, /abstract/i, /16 pixels/, /one colour/, /clich/i]) assert.match(logos, topic);
  const marks = await readFile(join(skill, "references", "marks.md"), "utf8");
  assert.ok([...marks.matchAll(jsonBlocks)].length >= 10, "fewer than 10 marks are drawn out");
});

test("the sources list pages on brand and on logo design", async () => {
  const sources = await readFile(join(skill, "SOURCES.md"), "utf8");
  const linksUnder = (heading) => (sources.split(/^## /m).find((section) => section.startsWith(heading))?.match(/https:\/\//g) ?? []).length;
  assert.ok(linksUnder("Brand") >= 4, `${linksUnder("Brand")} brand sources`);
  assert.ok(linksUnder("Logos") >= 8, `${linksUnder("Logos")} logo sources`);
});

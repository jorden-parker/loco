import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { logoPartNames, saveTheme, themeInputSchema } from "../dist/studio.mjs";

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
  assert.match(pageStep, /Choose each section's component by what it holds and copy its form from that line of the description/);
  assert.match(pageStep, /there is no JobBoard, TaskList or WeekBar, so show stages as a Board, a list as a List and a week as a Calendar/);
  assert.doesNotMatch(pageStep, /page recipes/);
  assert.match(pageStep, /general parts[^.]*never named after the product/);
  assert.match(pageStep, /tree shallow[^.]*never a Card inside a Card/);
  assert.match(pageStep, /Nothing else comes after props, and a children list closes with `\]\}`/);
  const checkStep = command.slice(command.indexOf("\n5. "), command.indexOf("\n6. "));
  assert.match(checkStep, /everything else with change_mockup, which changes one element by its id/);
  assert.match(checkStep, /Send a whole spec again only if the mockup was not shown at all/);
  assert.doesNotMatch(command, /improved spec|whole updated spec/);
  assert.ok(command.length < 5800, `mockup.md is ${command.length} characters`);
});

test("the brand has a World line of real things, and the typeface and colour are taken from it, so two products don't share them", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  const section = (number) => instructions.slice(instructions.indexOf(`## ${number}.`), instructions.indexOf(`## ${number + 1}.`));
  assert.match(section(1), /\*\*World\*\*: three real things/);
  assert.match(section(3), /World line/);
  assert.match(section(4), /World line/);
  const command = await readFile(join(plugin, "commands", "mockup.md"), "utf8");
  const brandStep = command.slice(command.indexOf("\n3. "), command.indexOf("\n4. "));
  assert.match(brandStep, /seven brand lines \(product, people, promise, personality, world, name, signature\)/);
  assert.match(brandStep, /write the look in five lines, each ending with the brand line it comes from/);
  for (const line of ["Logo", "Heading", "Body", "Colour", "Shape"]) assert.match(brandStep, new RegExp(`- \\*\\*${line}\\*\\*: `), `the look has no ${line} line`);
  assert.match(brandStep, /\*\*Heading\*\*: [^\n]*World/);
  assert.match(brandStep, /\*\*Colour\*\*: [^\n]*World/);
  assert.match(brandStep, /\*\*Body\*\*: [^\n]*different row/);
  assert.match(await readFile(join(plugin, "commands", "theme.md"), "utf8"), /seven brand lines/);
  assert.match(await readFile(join(skill, "references", "brand.md"), "utf8"), /\| World \|/);
});

test("the design skill has the model say what its mark shows and build it from parts on the page, because it can't see what it draws", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  const logo = instructions.slice(instructions.indexOf("## 2."), instructions.indexOf("## 3."));
  assert.match(logo, /Say in one line what the mark shows, then build it from the parts below/);
  assert.match(logo, /name a part, and the tool draws it centred/);
  assert.match(logo, /One part is the mark, alone or on a disc or a tile\. Two parts would lie on top of each other/);
  assert.match(logo, /You can't see what you draw/);
  const named = [...logo.matchAll(/`([a-z]+)`/g)].map(([, name]) => name);
  for (const part of logoPartNames) assert.ok(named.includes(part), `the skill doesn't name the part ${part}`);
  assert.match(logo, /`size`[^\n]*8 to 28/);
  assert.match(logo, /"colour": "primary-foreground"/);
  assert.doesNotMatch(logo, /\[\{"shape"/);
});

test("the tool knows the skill's example theme, so a copy of it is reported, and the skill says so", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  const example = [...instructions.matchAll(jsonBlocks)].map(([, block]) => JSON.parse(block)).find((theme) => theme.fonts && theme.colours?.background);
  const directory = join(await mkdtemp(join(tmpdir(), "skill-copy-")), "mockups");
  const result = await saveTheme({ directory, input: { project: "copy", ...example } });
  assert.match(result.text, /Copied from the design skill's example[^\n]*\n- primary[^\n]*\n- the heading and body typefaces[^\n]*\n- the logo is Kiln's arch too; build the mark from this product's own three ideas/);
  assert.match(instructions, /The tool reports a copy of it/);
  const logo = instructions.slice(instructions.indexOf("## 2."), instructions.indexOf("## 3."));
  assert.match(logo, /`circle` \(cx, cy, r\) for a disc or ring, `rect` \(x, y, width, height, radius\) for a tile or bar/);
});

test("no mark the skill draws out, and no part of its logo kit, is reported as a logo to fix", async () => {
  const directory = join(await mkdtemp(join(tmpdir(), "skill-marks-")), "mockups");
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  const marks = await readFile(join(skill, "references", "marks.md"), "utf8");
  const drawn = [...marks.matchAll(jsonBlocks), ...instructions.matchAll(jsonBlocks)].map(([, block]) => JSON.parse(block).logo).filter(Array.isArray).map((shapes, index) => [`mark ${index + 1}`, shapes]);
  const parts = logoPartNames.map((name) => [name, [{ shape: name }]]);
  const partsOnADisc = logoPartNames.map((name) => [`${name} on a disc`, [{ shape: "circle", cx: 16, cy: 16, r: 15 }, { shape: name, size: 17, colour: "primary-foreground" }]]);
  assert.ok(drawn.length >= 14, `${drawn.length} marks drawn out`);
  assert.ok(parts.length >= 24, `${parts.length} logo parts`);
  for (const [name, shapes] of [...drawn, ...parts, ...partsOnADisc]) {
    const result = await saveTheme({ directory, input: { project: "marks", logo: shapes } });
    assert.doesNotMatch(result.text, /Logo to fix|Left out/, `${name}: ${result.text}`);
  }
});

test("the design skill is enough on its own: it holds a whole theme, and says save_theme is the only way to save one", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  assert.ok(instructions.length < 10900, `SKILL.md is ${instructions.length} characters`);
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

test("the skill's brand lines are the theme tool's, with the same examples, so the tool can report a copy of them", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  const brand = instructions.slice(instructions.indexOf("## 1."), instructions.indexOf("## 2."));
  assert.match(brand, /save_theme's `brand`/);
  for (const [line, { description }] of Object.entries(themeInputSchema.properties.brand.properties)) {
    const [, example] = /, such as "(.+)"$/.exec(description);
    assert.ok(brand.includes(example), `the skill's ${line} line doesn't have the tool's example: ${example}`);
  }
});

test("the skill's example theme starts with its brand, and saving it asks for no brand", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  const example = [...instructions.matchAll(jsonBlocks)].map(([, block]) => JSON.parse(block)).find((theme) => theme.fonts && theme.colours?.background);
  assert.equal(Object.keys(example)[0], "brand");
  assert.deepEqual(Object.keys(example.brand), Object.keys(themeInputSchema.properties.brand.properties));
  const directory = join(await mkdtemp(join(tmpdir(), "skill-brand-")), "mockups");
  const result = await saveTheme({ directory, input: { project: "example", ...example } });
  assert.doesNotMatch(result.text, /Brand first|Still missing/);
  assert.match(result.text, /Brand to fix[^\n]*\n- brand\.product, [^\n]* are the example's lines, about a pottery studio/);
  assert.match(instructions, /"Brand to fix"/);
});

test("the commands have the model send the brand lines to save_theme as its brand", async () => {
  const command = await readFile(join(plugin, "commands", "mockup.md"), "utf8");
  const brandStep = command.slice(command.indexOf("\n3. "), command.indexOf("\n4. "));
  assert.match(brandStep, /call save_theme with the seven lines as its `brand`/);
  assert.match(await readFile(join(plugin, "commands", "theme.md"), "utf8"), /seven lines as its `brand`/);
  assert.match(await readFile(join(skill, "references", "themes.md"), "utf8"), /\| `brand` \|/);
});

test("the tool knows which of the skill's typefaces are for headings only, so one set as the body is reported", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  const rows = [...instructions.matchAll(/^\| [^|]+ \| `([^`]+)` \| ([a-z, ]+) \|$/gm)].map(([, families, use]) => ({ families, use: use.trim() }));
  assert.ok(rows.length >= 14, `only ${rows.length} typeface rows`);
  const directory = join(await mkdtemp(join(tmpdir(), "skill-faces-")), "mockups");
  for (const [index, { families, use }] of rows.entries()) {
    const result = await saveTheme({ directory, input: { project: `face-${index}`, fonts: { heading: "Charter, serif", body: families } } });
    assert.equal(/Typefaces to fix/.test(result.text), use === "heading", `${families} (${use}): ${result.text}`);
  }
});

test("the look and corners come from the Personality line, and a field's usual hues only when no World thing has a colour", async () => {
  const instructions = await readFile(join(skill, "SKILL.md"), "utf8");
  const colours = instructions.slice(instructions.indexOf("## 4."), instructions.indexOf("## 5."));
  const cornersAndLook = instructions.slice(instructions.indexOf("## 5."), instructions.indexOf("## Save it"));
  assert.match(colours, /Only if no World thing has a colour/);
  assert.match(cornersAndLook, /`radius`[^\n]*Personality line/);
  assert.match(cornersAndLook, /`look`[^\n]*Personality line/);
  assert.match(await readFile(join(plugin, "commands", "mockup.md"), "utf8"), /\*\*Shape\*\*: [^\n]*Personality line/);
  assert.match(themeInputSchema.properties.look.description, /brand\.personality: classic \(careful, official\), friendly \(warm, personal\), technical \(exact, efficient\), editorial \(calm, thoughtful\), bold \(loud, young\)/);
  assert.match(themeInputSchema.properties.radius.description, /brand\.personality/);
});

test("the mockup command checks whether it was told not to ask before it says what to ask, so questions don't stop an unattended run", async () => {
  const command = await readFile(join(plugin, "commands", "mockup.md"), "utf8");
  const firstStep = command.slice(command.indexOf("\n1. "), command.indexOf("\n2. "));
  const toldNotToAsk = firstStep.indexOf("It does: ask nothing at any step");
  const whatToAsk = firstStep.indexOf("ask me in one short message");
  assert.ok(toldNotToAsk > 0 && whatToAsk > toldNotToAsk, firstStep);
  assert.doesNotMatch(firstStep, /haven't told you not to ask/);
  assert.ok(command.length < 5800, `mockup.md is ${command.length} characters`);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { browserPath, lookNames, saveTheme, startStudio } from "../dist/studio.mjs";
import { everyComponent } from "./every-component.mjs";

const skill = fileURLToPath(new URL("../../claude-code/plugin/skills/design/", import.meta.url));
const hasBrowser = browserPath() !== null;
const needsBrowser = { skip: !hasBrowser && "no Chrome-family browser installed" };
const homePage = { type: "AppShell", props: { appName: "Tally", nav: ["Home", "Habits"], active: "Home" }, children: [{ type: "PageHeader", props: { title: "Home", description: "Today" } }] };
const wholeThemes = /```json\n([\s\S]*?)```/g;

async function withStudio(run) {
  const directory = join(await mkdtemp(join(tmpdir(), "accessible-")), "mockups");
  const studio = await startStudio({ directory, defaultProject: "My App", port: 0 });
  try {
    await run(studio, directory);
  } finally {
    await studio.close();
  }
}

const accessibilityProblemsIn = (text) => text.split("\n").filter((line, index, lines) => line.startsWith("- ") && lines.slice(0, index).some((earlier) => earlier.startsWith("Accessibility problems")));

test("text that can't be read in a shown mockup is listed as an accessibility problem, with the colours and the contrast it needs", needsBrowser, () =>
  withStudio(async (studio, directory) => {
    await mkdir(join(directory, "faint"), { recursive: true });
    await writeFile(join(directory, "faint", "theme.json"), JSON.stringify({ colours: { foreground: "#c8c8c8", background: "#ffffff" } }));
    const result = await studio.show("home", homePage, "faint");
    assert.match(result.text, /Accessibility problems to fix/);
    assert.match(result.text, /- "Home"[^\n]* has a contrast of 1\.\d+:1 \(#c8c8c8 on #ffffff\) and needs 3:1/);
    assert.match(result.text, /needs 4\.5:1/);
    const fine = await studio.show("home", homePage, "plain");
    assert.match(fine.text, /Accessibility check: no problems/);
  }));

test("a tick box that the phone tab bar half covers in the check's short frame is not an accessibility problem, because the page scrolls", needsBrowser, () =>
  withStudio(async (studio, directory) => {
    const habit = (title, meta, detail) => ({ title, meta, ...(detail && { detail }), done: meta !== "2 days" && meta !== "8 days" });
    const today = {
      type: "AppShell",
      props: { appName: "Streak", nav: ["Today", "Habits", "Stats"], active: "Today", navigation: "tabs" },
      children: [
        { type: "PageHeader", props: { title: "Today", description: "Thursday 12 March" } },
        { type: "Card", props: { title: "Today's goal" }, children: [{ type: "Progress", props: { shape: "ring", value: 3, max: 5, label: "Habits done" } }] },
        { type: "Card", props: { title: "This week" }, children: [{ type: "Calendar", props: { days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => ({ label })) } }] },
        { type: "Card", props: { title: "Habits" }, children: [{ type: "List", props: { marker: "check", items: [habit("Morning stretch", "12 days", "10 minutes"), habit("Drink 2 litres of water", "5 days"), habit("Read 20 pages", "31 days", "The Overstory"), habit("Walk after lunch", "2 days"), habit("No phone after 10pm", "8 days")] } }] },
      ],
    };
    await saveTheme({ directory, input: { project: "streak", look: "editorial", mode: "dark" } });
    const result = await studio.show("today", today, "streak");
    assert.equal(result.isError, false, result.text);
    assert.deepEqual(accessibilityProblemsIn(result.text), []);
  }));

for (const look of lookNames) {
  for (const mode of ["light", "dark"]) {
    test(`every component passes the accessibility check in the ${look} look, ${mode} mode`, needsBrowser, () =>
      withStudio(async (studio, directory) => {
        await saveTheme({ directory, input: { project: "sink", look, mode } });
        const result = await studio.show("everything", everyComponent, "sink");
        assert.equal(result.isError, false, result.text);
        assert.deepEqual(accessibilityProblemsIn(result.text), []);
        assert.match(result.text, /Accessibility check: no problems/);
      }));
  }
}

test("every whole theme written out in the design skill passes the accessibility check in both modes", needsBrowser, () =>
  withStudio(async (studio, directory) => {
    const files = ["SKILL.md", ...(await readdir(join(skill, "references"))).map((reference) => join("references", reference))];
    const themes = (await Promise.all(files.map((file) => readFile(join(skill, file), "utf8")))).flatMap((text) => [...text.matchAll(wholeThemes)].map(([, block]) => JSON.parse(block))).filter((theme) => theme.fonts && theme.logo);
    assert.ok(themes.length >= 5, `only ${themes.length} whole themes`);
    for (const [index, theme] of themes.entries()) {
      for (const mode of ["light", "dark"]) {
        const project = `theme-${index}-${mode}`;
        await saveTheme({ directory, input: { project, ...theme, mode } });
        const result = await studio.show("everything", everyComponent, project);
        assert.deepEqual(accessibilityProblemsIn(result.text), [], `theme ${index} (${theme.fonts.heading}), ${mode} mode`);
      }
    }
  }));

test("a table too wide for a phone page can be scrolled with the keyboard, so it isn't an accessibility problem", needsBrowser, () =>
  withStudio(async (studio) => {
    const habits = {
      type: "Table",
      props: { columns: ["Habit", "Status", "Last done", "Streak", "Priority"], rows: ["Morning pages", "Gratitude", "Meditation", "No phone", "Evening walk"].map((habit) => [habit, "Active", "2 days ago", "3", "High"]) },
    };
    const phonePage = {
      type: "AppShell",
      props: { appName: "Rhythm", nav: ["Home", "Habits", "Stats"], active: "Home", navigation: "tabs" },
      children: [{ type: "PageHeader", props: { title: "My habits" } }, { type: "Card", props: { title: "Today" }, children: [habits] }],
    };
    const result = await studio.show("home", phonePage, "rhythm");
    assert.deepEqual(accessibilityProblemsIn(result.text), []);
  }));

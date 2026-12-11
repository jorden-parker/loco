import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { lstat, mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { browserPath, prepareSpec, saveTheme, startStudio, themeInputSchema, themeToolDescription } from "../dist/studio.mjs";

const homePage = { type: "AppShell", props: { appName: "Tally", nav: ["Home", "Habits"] }, children: [{ type: "PageHeader", props: { title: "Home" } }] };
const sunrise = {
  look: "friendly",
  colours: { primary: "#FF6B4A", background: "#FFF8F3", foreground: "#2B1D16" },
  fonts: { heading: "Avenir Next, Avenir, sans-serif", body: "Charter, Georgia, serif" },
  headingWeight: 700,
  radius: 18,
  logo: [
    { shape: "circle", cx: 16, cy: 16, r: 14 },
    { shape: "text", text: "T", fill: "primary-foreground" },
  ],
};

const newMockupsFolder = async () => join(await mkdtemp(join(tmpdir(), "themes-")), "mockups");
const savedTheme = async (directory, project) => JSON.parse(await readFile(join(directory, project, "theme.json"), "utf8"));

async function withStudio(run) {
  const directory = await newMockupsFolder();
  const studio = await startStudio({ directory, defaultProject: "My App", port: 0 });
  try {
    await run(studio, directory);
  } finally {
    await studio.close();
  }
}

test("a theme is saved in its project's folder, and a later call changes only what it sends", async () => {
  const directory = await newMockupsFolder();
  const created = await saveTheme({ directory, input: { project: "Habit Tracker", ...sunrise } });
  assert.equal(created.isError, false, created.text);
  assert.ok(created.text.includes(join(directory, "habit-tracker", "theme.json")), created.text);
  assert.deepEqual(await savedTheme(directory, "habit-tracker"), { ...sunrise, colours: { primary: "#ff6b4a", background: "#fff8f3", foreground: "#2b1d16" } });

  const updated = await saveTheme({ directory, input: { project: "habit-tracker", colours: { primary: "#0A7F5A", foreground: null }, dark: { background: "#14100e" }, radius: 4, logo: null } });
  assert.equal(updated.isError, false, updated.text);
  const { logo, ...keptWithoutLogo } = sunrise;
  assert.deepEqual(await savedTheme(directory, "habit-tracker"), { ...keptWithoutLogo, colours: { primary: "#0a7f5a", background: "#fff8f3" }, dark: { background: "#14100e" }, radius: 4 });
  assert.match(updated.text, /primary #0a7f5a/);

  await saveTheme({ directory, input: { mode: "dark" }, defaultProject: "My App" });
  assert.deepEqual(await savedTheme(directory, "my-app"), { mode: "dark" });
});

test("slips in a theme are repaired, what can't be used is left out with a note, and the rest is saved", async () => {
  const directory = await newMockupsFolder();
  const result = await saveTheme({
    directory,
    input: {
      project: "shop",
      colors: { primary: "1D4ED8", primaryForeground: "#FFF", accentColour: "#123456", border: "blue-ish" },
      fonts: { heading: "Didot; } body { display: none", body: "Georgia" },
      radius: "12px",
      look: "glassy",
      headingWeight: 9000,
      logo: { shapes: [{ type: "circle", cx: 16, cy: 16, r: 12 }, { shape: "path", d: "M4 28 L16 4 L28 28 Z", stroke: "foreground", strokeWidth: 2, fill: "none" }, { shape: "path", d: "M0 0 url(javascript:x)" }, { shape: "blob" }] },
    },
  });
  assert.equal(result.isError, false, result.text);
  assert.deepEqual(await savedTheme(directory, "shop"), {
    colours: { primary: "#1d4ed8", "primary-foreground": "#fff" },
    fonts: { body: "Georgia" },
    radius: 12,
    logo: [{ shape: "circle", cx: 16, cy: 16, r: 12 }, { shape: "path", d: "M4 28 L16 4 L28 28 Z", fill: "none", stroke: "foreground", strokeWidth: 2 }],
  });
  for (const leftOut of [/accentColour/, /blue-ish/, /fonts\.heading/, /glassy/, /headingWeight/, /logo shape 3/, /logo shape 4/]) assert.match(result.text, leftOut);
});

test("a theme with nothing usable is not saved, and the reply says what to send", async () => {
  const directory = await newMockupsFolder();
  const result = await saveTheme({ directory, input: { project: "shop", colours: { primary: "red-ish" } } });
  assert.equal(result.isError, true);
  assert.match(result.text, /red-ish/);
  await assert.rejects(lstat(join(directory, "shop", "theme.json")));
  assert.equal((await saveTheme({ directory, input: "blue" })).isError, true);
});

test("colours that are hard to read or to see are pointed out, and the theme is still saved", async () => {
  const directory = await newMockupsFolder();
  const result = await saveTheme({ directory, input: { project: "pale", colours: { primary: "#FFF3B0", background: "#FFFFFF", foreground: "#B8B8B8" }, dark: { background: "#101010", foreground: "#3a3a3a" } } });
  assert.equal(result.isError, false, result.text);
  assert.match(result.text, /foreground #b8b8b8 on background #ffffff has a contrast of 2\.0:1; text needs at least 4\.5:1/);
  assert.match(result.text, /primary #fff3b0 on background #ffffff has a contrast of 1\.1:1; primary is also the colour of links, which need at least 4\.5:1/);
  assert.match(result.text, /dark: foreground #3a3a3a on background #101010/);
  const fine = await saveTheme({ directory, input: { project: "fine", ...sunrise, colours: { ...sunrise.colours, primary: "#C43D22" } } });
  assert.doesNotMatch(fine.text, /contrast/);
});

test("a brand colour too light to read as a link is pointed out, with the reason", async () => {
  const directory = await newMockupsFolder();
  const bright = await saveTheme({ directory, input: { project: "bright", ...sunrise } });
  assert.equal(bright.isError, false, bright.text);
  assert.match(bright.text, /Colours to fix/);
  assert.match(bright.text, /primary #ff6b4a on background #fff8f3 has a contrast of 2\.7:1; primary is also the colour of links, which need at least 4\.5:1/);
});

test("a project's theme is served with each of its mockups as styles that work out the tokens it left out", () =>
  withStudio(async (studio, directory) => {
    await saveTheme({ directory, input: { project: "shop", ...sunrise, colours: { ...sunrise.colours, card: "#FFFFFF" }, dark: { background: "#14100E" } } });
    await studio.show("home", homePage, "shop");
    const { projectTheme } = await (await fetch(`${studio.url}/mockups/shop/home.json`)).json();
    assert.equal(projectTheme.look, "friendly");
    assert.deepEqual(projectTheme.logo, sunrise.logo);
    const [light, dark] = projectTheme.colourStyles.split("\n");
    assert.match(light, /^:root:root:root:not\(\.dark\)\{/);
    assert.match(light, /--primary:#ff6b4a;/);
    assert.match(light, /--primary-foreground:#0a0a0a;/);
    assert.match(light, /--card:#ffffff;/);
    assert.match(light, /--muted-foreground:color-mix\(in oklab,/);
    assert.match(light, /--border:color-mix\(in oklab,/);
    assert.match(dark, /^:root:root:root\.dark\{/);
    assert.match(dark, /--background:#14100e;/);
    assert.match(dark, /--primary:#ff6b4a;/);
    assert.match(dark, /--foreground:#fafafa;/);
    assert.doesNotMatch(dark, /--card:#ffffff/);
    assert.match(projectTheme.typeStyles, /--radius:18px/);
    assert.match(projectTheme.typeStyles, /--font-body:"Charter", "Georgia", serif/);
    assert.match(projectTheme.typeStyles, /--font-heading:"Avenir Next", "Avenir", sans-serif/);
    assert.match(projectTheme.typeStyles, /font-weight:700/);

    await saveTheme({ directory, input: { project: "plain", fonts: { body: "Gill Sans" }, colours: { primary: "#1D4ED8" } } });
    await studio.show("home", homePage, "plain");
    const plain = (await (await fetch(`${studio.url}/mockups/plain/home.json`)).json()).projectTheme;
    assert.match(plain.typeStyles, /--font-body:"Gill Sans", system-ui, sans-serif/);
    assert.match(plain.colourStyles, /--primary-foreground:#ffffff;/);
    assert.doesNotMatch(plain.colourStyles, /--background:/);

    await saveTheme({ directory, input: { project: "forest", colours: { primary: "#1F3A2E" } } });
    await studio.show("home", homePage, "forest");
    const [, forestInTheDark] = (await (await fetch(`${studio.url}/mockups/forest/home.json`)).json()).projectTheme.colourStyles.split("\n");
    assert.match(forestInTheDark, /--primary:#8f9d97;--primary-foreground:#0a0a0a;/);

    await studio.show("home", homePage, "unthemed");
    assert.equal((await (await fetch(`${studio.url}/mockups/unthemed/home.json`)).json()).projectTheme, undefined);
  }));

test("a theme is not listed or served as a mockup, a mockup can't take its name, and saving it marks the project's mockups as changed", () =>
  withStudio(async (studio, directory) => {
    await studio.show("home", homePage, "shop");
    const [before] = await (await fetch(`${studio.url}/mockups`)).json();
    await saveTheme({ directory, input: { project: "shop", ...sunrise } });
    const list = await (await fetch(`${studio.url}/mockups`)).json();
    assert.deepEqual(list.map(({ name }) => name), ["home"]);
    assert.equal(list[0].updated, before.updated);
    assert.notEqual(list[0].themed, before.themed);
    assert.equal((await fetch(`${studio.url}/mockups/shop/theme.json`)).status, 404);
    const shown = await studio.show("Theme", homePage, "shop");
    assert.match(shown.text, /#shop\/theme-page/);
    assert.equal((await savedTheme(directory, "shop")).look, "friendly");
  }));

test("showing a mockup in a project with no theme says how to give it one, and stops saying so once it has one", () =>
  withStudio(async (studio, directory) => {
    assert.match((await studio.show("home", homePage, "shop")).text, /no theme of its own.*save_theme/);
    await saveTheme({ directory, input: { project: "shop", ...sunrise } });
    assert.doesNotMatch((await studio.show("home", homePage, "shop")).text, /no theme of its own/);
  }));

test("the theme tool's description says where themes go and how to write colours, typefaces and a logo, and stays short", () => {
  const description = themeToolDescription("/home/me/.loco/mockups");
  for (const expected of ["/home/me/.loco/mockups/<project>/theme.json", "primary", "background", "foreground", "hex", "font-family", "32 by 32", "circle", "path", "design skill"]) {
    assert.ok(description.includes(expected), `missing ${expected}`);
  }
  assert.ok(description.length < 1900, `description is ${description.length} characters`);
  assert.deepEqual(Object.keys(themeInputSchema.properties), ["project", "brand", "look", "mode", "colours", "dark", "fonts", "headingWeight", "radius", "logo"]);
});

test("colours are mixed in oklab, where a near-grey keeps its hue", async () => {
  const stylesheet = await readFile(new URL("../viewer/style.css", import.meta.url), "utf8");
  assert.match(stylesheet, /color-mix\(in oklab/);
  assert.doesNotMatch(stylesheet, /color-mix\(in oklch/);
});

test("a Logo is a component, for pages without an app frame", () => {
  assert.deepEqual(prepareSpec({ type: "Card", props: { title: "Sign in" }, children: [{ type: "Logo", props: { name: "Tally" } }] }).problems, []);
});

const hasBrowser = browserPath() !== null;

async function renderedPage(url) {
  const profile = await mkdtemp(join(tmpdir(), "mockup-test-browser-"));
  const { stdout } = await promisify(execFile)(browserPath(), ["--headless=new", "--no-first-run", `--user-data-dir=${profile}`, "--virtual-time-budget=6000", "--dump-dom", url], { maxBuffer: 16 * 1024 * 1024 });
  return stdout;
}

test("a mockup is drawn in its project's theme and with its logo, and the viewer can still try a preset colour", { skip: !hasBrowser && "no Chrome-family browser installed" }, () =>
  withStudio(async (studio, directory) => {
    await saveTheme({ directory, input: { project: "shop", ...sunrise } });
    await studio.show("home", homePage, "shop", "blue", "classic");
    const asDesigned = await renderedPage(`${studio.url}/?frame=1#shop/home`);
    assert.match(asDesigned, /<html[^>]*data-look="friendly"/);
    assert.match(asDesigned, /--primary:#ff6b4a/);
    assert.match(asDesigned, /--radius:18px/);
    assert.match(asDesigned, /<svg[^>]*data-slot="logo-mark"[^>]*>\s*<circle/);
    assert.doesNotMatch(asDesigned, /<html[^>]*class="[^"]*dark/);
    const inGreen = await renderedPage(`${studio.url}/?frame=1&colour=green#shop/home`);
    assert.doesNotMatch(inGreen, /--primary:#ff6b4a/);
    assert.match(inGreen, /--radius:18px/);

    await saveTheme({ directory, input: { project: "shop", mode: "dark" } });
    const darkByDesign = await renderedPage(`${studio.url}/?frame=1#shop/home`);
    assert.match(darkByDesign, /<html[^>]*class="[^"]*dark/);
    assert.match(darkByDesign, /<h1[^>]*>Home<\/h1>/);
    assert.doesNotMatch(await renderedPage(`${studio.url}/?frame=1&theme=Light#shop/home`), /<html[^>]*class="[^"]*dark/);

    await studio.show("sign-in", { type: "Card", props: { title: "Sign in", maxWidth: "sm", centered: true }, children: [{ type: "Logo", props: { name: "Tally" } }] }, "unthemed");
    assert.match(await renderedPage(`${studio.url}/?frame=1#unthemed/sign-in`), /data-slot="logo-mark"[\s\S]*>T<\/text>[\s\S]*Tally/);
  }));

test("a typeface that isn't on this computer is pointed out when a mockup is shown", { skip: !hasBrowser && "no Chrome-family browser installed" }, () =>
  withStudio(async (studio, directory) => {
    await saveTheme({ directory, input: { project: "shop", fonts: { heading: "No Such Typeface 123, Georgia, serif", body: "serif" } } });
    const result = await studio.show("home", homePage, "shop");
    assert.match(result.text, /"No Such Typeface 123" isn't installed on this computer/);
    assert.doesNotMatch(result.text, /"serif" isn't installed/);
  }));

test("a surface colour that its text can't be read on is pointed out, with what the token is for", async () => {
  const directory = await newMockupsFolder();
  const result = await saveTheme({ directory, input: { project: "invoicing", colours: { primary: "#fb923c", background: "#fffbeb", foreground: "#431407", card: "#fef3c7", muted: "#78350f" } } });
  assert.equal(result.isError, false);
  assert.match(result.text, /foreground #431407 on muted #78350f has a contrast of 1\.\d:1; text needs at least 4\.5:1/);
  assert.match(result.text, /muted.* are surfaces that text sits on.*muted-foreground/);
  assert.doesNotMatch(result.text, /on card #fef3c7/);
  const ownText = await saveTheme({ directory, input: { project: "night", colours: { background: "#fffbeb", foreground: "#431407", sidebar: "#431407", "sidebar-foreground": "#fffbeb", "muted-foreground": "#e7d9b5" } } });
  assert.doesNotMatch(ownText.text, /on sidebar/);
  assert.match(ownText.text, /muted-foreground #e7d9b5 on background #fffbeb has a contrast of 1\.\d:1/);
});

test("a contrast just under what is needed isn't rounded up to look as if it passes", async () => {
  const directory = await newMockupsFolder();
  const nearly = await saveTheme({ directory, input: { ...sunrise, project: "nearly", colours: { primary: "#4a7c5c", background: "#f7f5f2", foreground: "#2f3036" } } });
  assert.match(nearly.text, /primary #4a7c5c on background #f7f5f2 has a contrast of 4\.45:1; primary is also the colour of links, which need at least 4\.5:1/);
  assert.doesNotMatch(nearly.text, /contrast of 4\.5:1/);
});

test("a logo detail in the page's own colour with nothing filled under it is pointed out, because it can't be seen", async () => {
  const directory = await newMockupsFolder();
  const outlineWithLostDots = [
    { shape: "path", d: "M8 5 L8 27", stroke: "primary", strokeWidth: 3, fill: "none" },
    { shape: "circle", cx: 8, cy: 9, r: 3.5, fill: "primary-foreground" },
    { shape: "circle", cx: 16, cy: 9, r: 3.5, fill: "background" },
  ];
  const lost = await saveTheme({ directory, input: { ...sunrise, project: "chain", logo: outlineWithLostDots } });
  assert.match(lost.text, /Logo to fix, by calling save_theme with a new logo:\n- shapes 2 and 3 are drawn in primary-foreground or background, which only show on top of a filled shape, but no shape before them is filled, so they can't be seen; fill them with primary, or draw a filled shape first/);
  const kiln = [{ shape: "path", d: "M5 29 L5 15 A11 11 0 0 1 27 15 L27 29 Z" }, { shape: "circle", cx: 16, cy: 19, r: 4.5, fill: "primary-foreground" }];
  assert.doesNotMatch((await saveTheme({ directory, input: { ...sunrise, project: "kiln", logo: kiln } })).text, /Logo to fix/);
  assert.doesNotMatch((await saveTheme({ directory, input: { ...sunrise, project: "tally" } })).text, /Logo to fix/);
});

test("a colour to fix comes with the direction to move it", async () => {
  const directory = await newMockupsFolder();
  const light = await saveTheme({ directory, input: { ...sunrise, project: "light", colours: { primary: "#4a7c5c", background: "#f7f5f2", foreground: "#8a8a8a" } } });
  assert.match(light.text, /primary #4a7c5c on background #f7f5f2 [^\n]*need at least 4\.5:1, so make primary darker/);
  assert.match(light.text, /foreground #8a8a8a on background #f7f5f2 [^\n]*needs at least 4\.5:1, so make foreground darker/);
  const dark = await saveTheme({ directory, input: { ...sunrise, project: "dark", mode: "dark", dark: { primary: "#1f5f3a", background: "#0b0f0c", foreground: "#d7e4da" } } });
  assert.match(dark.text, /dark: primary #1f5f3a on background #0b0f0c [^\n]*need at least 4\.5:1, so make primary lighter/);
});

test("a page laid out for a desk, in a product its brand says is used on a phone, is pointed out with the change to tabs", () =>
  withStudio(async (studio, directory) => {
    await saveTheme({ directory, input: { project: "streak", brand: { people: "Busy adults, on phones during breaks between tasks." }, ...sunrise } });
    const page = (navigation) => ({ type: "AppShell", props: { appName: "Streak", nav: ["Home", "Habits"], active: "Home", ...(navigation && { navigation }) }, children: [{ type: "PageHeader", props: { title: "Today" } }] });
    const onATopBar = await studio.show("home", page("top"), "streak");
    assert.ok(onATopBar.text.includes('\n- brand.people says "on phones", and the AppShell\'s navigation is top, which is laid out for a desk; a product used on a phone has its nav as tabs along the bottom: {"do": "set", "id": "appshell-1", "props": {"navigation": "tabs"}}\n'), onATopBar.text);
    assert.match((await studio.show("home", page(), "streak")).text, /the AppShell's navigation is sidebar, which is laid out for a desk/);
    assert.doesNotMatch((await studio.show("home", page("tabs"), "streak")).text, /brand\.people/);
    await saveTheme({ directory, input: { project: "racks", brand: { people: "Mechanics, on the workshop desktop." }, ...sunrise } });
    assert.doesNotMatch((await studio.show("home", page("top"), "racks")).text, /brand\.people/);
    assert.doesNotMatch((await studio.show("home", page("top"), "no-theme")).text, /brand\.people/);
  }));

test("a colour to fix comes with the nearest shade of it that passes, so one more save fixes it", async () => {
  const directory = await newMockupsFolder();
  const yellow = await saveTheme({ directory, input: { ...sunrise, project: "stripe", colours: { primary: "#f4b81b", background: "#f5f7f5", foreground: "#2d3733" } } });
  const [, darkerYellow] = /- primary #f4b81b on background #f5f7f5 has a contrast of 1\.7:1; primary is also the colour of links, which need at least 4\.5:1, so make primary darker: (#[0-9a-f]{6}) is the nearest shade of it that passes\n/.exec(yellow.text) ?? [];
  assert.ok(darkerYellow, yellow.text);
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(darkerYellow.slice(start, start + 2), 16));
  assert.ok(red > green && green > blue && red > 120, `${darkerYellow} is no longer a yellow`);
  const fixed = await saveTheme({ directory, input: { project: "stripe", colours: { primary: darkerYellow } } });
  assert.doesNotMatch(fixed.text, /has a contrast of/);
  const dark = await saveTheme({ directory, input: { ...sunrise, project: "night", mode: "dark", dark: { primary: "#1f5f3a", background: "#0b0f0c", foreground: "#d7e4da" } } });
  const [, lighterGreen] = /- dark: primary #1f5f3a on background #0b0f0c [^\n]*, so make primary lighter: (#[0-9a-f]{6}) is the nearest shade of it that passes\n/.exec(dark.text) ?? [];
  assert.ok(lighterGreen, dark.text);
  assert.doesNotMatch((await saveTheme({ directory, input: { project: "night", dark: { primary: lighterGreen } } })).text, /dark: primary [^\n]* has a contrast of/);
});

test("a logo that sits off-centre or small on its grid, or hides a shape under one of the same colour, is pointed out", async () => {
  const directory = await newMockupsFolder();
  const cornered = [
    { shape: "circle", cx: 12, cy: 12, r: 11 },
    { shape: "path", d: "M6 12 L18 12", stroke: "primary", strokeWidth: 3, fill: "none" },
  ];
  const offCentre = await saveTheme({ directory, input: { ...sunrise, project: "cornered", logo: cornered } });
  assert.match(offCentre.text, /Logo to fix, by calling save_theme with a new logo:/);
  assert.match(offCentre.text, /- the logo covers 1 to 23 across and 1 to 23 down on the 32 by 32 grid, so it sits up and to the left; move it to the middle: add 4 to every x and 4 to every y \(a circle's cx and cy, a rect's x and y, each point of a path\)/);
  assert.match(offCentre.text, /- shape 2 is drawn in primary on top of shape 1, which is primary too, so it can't be seen; draw it in primary-foreground/);
  const small = await saveTheme({ directory, input: { ...sunrise, project: "small", logo: [{ shape: "rect", x: 10, y: 11, width: 12, height: 10 }] } });
  assert.match(small.text, /- the logo covers only 12 by 10 of the 32 by 32 grid, so it looks small beside the name; let it reach from about 3 to 29/);
  const arched = await saveTheme({ directory, input: { ...sunrise, project: "arched", logo: [{ shape: "path", d: "M5 29 L5 15 A11 11 0 0 1 27 15 L27 29 Z" }] } });
  assert.doesNotMatch(arched.text, /Logo to fix/);
  const relative = await saveTheme({ directory, input: { ...sunrise, project: "relative", logo: [{ shape: "path", d: "M10 10 l4 4 l-4 4 z" }] } });
  assert.doesNotMatch(relative.text, /Logo to fix/);
});

test("a theme that copies the design skill's example is saved, and the reply says whose colours and typefaces they are", async () => {
  const directory = await newMockupsFolder();
  const kilnsTypefaces = { heading: "Rockwell, 'Rockwell Nova', 'Roboto Slab', serif", body: "Seravek, 'Gill Sans', Calibri, 'DejaVu Sans', sans-serif" };
  const copied = await saveTheme({ directory, input: { project: "invoice-flow", look: "classic", colours: { primary: "#A8481F", background: "#f6efe6", foreground: "#2a1f17" }, fonts: kilnsTypefaces } });
  assert.equal(copied.isError, false);
  assert.match(copied.text, /Copied from the design skill's example, so change it:\n- primary #a8481f and background #f6efe6 are the colours of Kiln, a pottery studio; take the primary hue from a thing on your own World line\n- the heading and body typefaces are Kiln's pair too; pick the heading from the row whose lettering is on your World line's things/);
  assert.doesNotMatch((await saveTheme({ directory, input: { ...sunrise, project: "own" } })).text, /Copied from/);
  assert.doesNotMatch((await saveTheme({ directory, input: { ...sunrise, project: "slab", fonts: { ...kilnsTypefaces, body: "Charter, Georgia, serif" } } })).text, /Copied from/);
});

test("a logo shape with a made-up name is answered with that name and the four real ones", async () => {
  const directory = await newMockupsFolder();
  const result = await saveTheme({ directory, input: { ...sunrise, project: "disc", logo: [{ shape: "disc", cx: 16, cy: 16, r: 14 }, { shape: "circle", cx: 16, cy: 16, r: 14 }] } });
  assert.match(result.text, /logo shape 1 is a "disc", which isn't a shape or a part: use circle \(cx, cy, r\), rect \(x, y, width, height\), path \(d, as SVG path commands\) or text \(text\), or name a part: check, /);
});

test("saving a theme says what it still lacks and which project to show mockups in", async () => {
  const directory = await newMockupsFolder();
  const { logo, ...withoutLogo } = sunrise;
  const first = await saveTheme({ directory, input: { project: "Habit Tracker", ...withoutLogo } });
  assert.match(first.text, /Still missing: a logo\. /);
  assert.match(first.text, /call show_mockup with project "habit-tracker"/);
  const second = await saveTheme({ directory, input: { project: "Habit Tracker", logo } });
  assert.doesNotMatch(second.text, /Still missing/);
  const bare = await saveTheme({ directory, input: { project: "bare", radius: 4 } });
  assert.match(bare.text, /Still missing: colours \(primary, background and foreground\), typefaces \(fonts\.heading and fonts\.body\), a logo\. /);
});

test("a theme of default choices is saved, and the reply asks for ones with character", async () => {
  const directory = await newMockupsFolder();
  const generic = await saveTheme({ directory, input: { project: "generic", colours: { primary: "#2563eb", background: "#f8fafc", foreground: "#0f172a" }, fonts: { heading: "Inter, system-ui, -apple-system, sans-serif", body: "Inter, system-ui, sans-serif" } } });
  assert.equal(generic.isError, false);
  assert.match(generic.text, /Looks like every other app/);
  assert.match(generic.text, /heading typeface Inter is the default sans of most apps/);
  assert.match(generic.text, /primary #2563eb is the default blue of most apps/);
  assert.match(generic.text, /the design skill's page \(load it once if you haven't\)/);
  const own = await saveTheme({ directory, input: { project: "own", ...sunrise } });
  assert.doesNotMatch(own.text, /every other app/);
  const navy = await saveTheme({ directory, input: { project: "navy", colours: { primary: "#1d3a8a", background: "#f6f8fc", foreground: "#0f172a" }, fonts: { heading: "Charter, serif", body: "'Helvetica Neue', Arial, sans-serif" } } });
  assert.doesNotMatch(navy.text, /every other app/);
});

const crumb = {
  product: "Takes tomorrow's orders for a village bakery.",
  people: "The baker, on a floury phone, at five in the morning.",
  promise: "Tomorrow's bake at a glance.",
  personality: "Early, warm, floury. Not corporate.",
  world: "A flour sack, a chalk price board, a brass scale.",
  name: "Crumb",
  signature: "Chalk lettering on a slate-dark page.",
};
const brandLineNames = ["product", "people", "promise", "personality", "world", "name", "signature"];

test("the brand is the first thing the theme tool asks for, with a line of guidance for each of its seven lines", () => {
  const { brand, fonts, colours } = themeInputSchema.properties;
  assert.deepEqual(Object.keys(brand.properties), brandLineNames);
  assert.match(brand.description, /^Write this first/);
  for (const line of brandLineNames) assert.match(brand.properties[line].description, /, such as "/, line);
  assert.match(fonts.description, /brand\.world/);
  assert.match(colours.description, /brand\.world/);
  assert.match(themeToolDescription("/home/me/.loco/mockups"), /brand is the product in seven lines[^.]*first call/);
});

test("a theme saved with no brand is told to write one, and to take the typeface and colour from its world line", async () => {
  const directory = await newMockupsFolder();
  const { text } = await saveTheme({ directory, input: { project: "bakery", ...sunrise } });
  assert.match(text, /Brand first: this theme has no brand lines, and its look is meant to come from them\. Call save_theme again with brand \(product, people, promise, personality, world, name and signature\), and with a heading typeface and a primary colour taken from the things on its world line\./);
  assert.doesNotMatch(text, /Still missing/);
});

test("the brand lines are saved with the theme, and a later call changes only the lines it sends", async () => {
  const directory = await newMockupsFolder();
  const { world, signature, ...firstLines } = crumb;
  const started = await saveTheme({ directory, input: { project: "bakery", brand: firstLines, ...sunrise } });
  assert.match(started.text, /Still missing: brand\.world, brand\.signature\. Send them in another save_theme call, and nothing else\./);
  assert.doesNotMatch(started.text, /Brand first/);
  const finished = await saveTheme({ directory, input: { project: "bakery", brand: { world, signature, promise: "  Tomorrow's bake, counted.  " } } });
  assert.doesNotMatch(finished.text, /Still missing|Brand first|Brand to fix|Left out/);
  assert.match(finished.text, /The theme now holds: the brand of Crumb in 7 lines\. look friendly/);
  const saved = await savedTheme(directory, "bakery");
  assert.deepEqual(saved.brand, { ...crumb, promise: "Tomorrow's bake, counted." });
  assert.equal(Object.keys(saved)[0], "brand");
  assert.deepEqual(saved.colours, { primary: "#ff6b4a", background: "#fff8f3", foreground: "#2b1d16" });
});

test("a brand line that isn't one, or isn't a sentence, is left out with a note", async () => {
  const directory = await newMockupsFolder();
  const { text } = await saveTheme({ directory, input: { project: "bakery", brand: { ...crumb, tagline: "Rise and shine", promise: 3 }, ...sunrise } });
  assert.match(text, /Left out[^\n]*\n(- [^\n]*\n)*- brand\.tagline isn't a brand line: they are product, people, promise, personality, world, name and signature/);
  assert.match(text, /- brand\.promise must be a sentence/);
  assert.match(text, /Still missing: brand\.promise\./);
  assert.match((await saveTheme({ directory, input: { project: "bakery", brand: "Crumb, a bakery" } })).text, /brand must hold its lines, such as \{"name": /);
});

test("a brand that any product could have is pointed out: adjectives everyone claims, a world of fewer than three things, a name that describes", async () => {
  const directory = await newMockupsFolder();
  const { text } = await saveTheme({
    directory,
    input: { project: "bakery", brand: { ...crumb, personality: "Simple, modern, professional. Not cluttered.", world: "Small bakeries", name: "BakeFlow" }, ...sunrise },
  });
  assert.match(text, /Brand to fix, by calling save_theme with only those lines of brand:\n/);
  assert.match(text, /- brand\.personality has "simple", "modern" and "professional", which every product claims; give three adjectives a competitor couldn't also claim/);
  assert.match(text, /- brand\.world names 1 thing; name three real things you could touch where the product is used, each with its colour or material/);
  assert.match(text, /- brand\.name "BakeFlow" is a description with Flow on the end, as most products of its kind have; give it one short word that hints at what it promises, and keep project "bakery"/);
  const plainSpoken = await saveTheme({ directory, input: { project: "stall", brand: { ...crumb, personality: "Brisk, warm, plain-spoken. Not simple-minded or modern." }, ...sunrise } });
  assert.doesNotMatch(plainSpoken.text, /Brand to fix/);
});

test("brand lines copied from the tool's own examples are pointed out, and so is an example's name", async () => {
  const directory = await newMockupsFolder();
  const exampleOf = (line) => /, such as "(.+)"$/.exec(themeInputSchema.properties.brand.properties[line].description)[1];
  const { text } = await saveTheme({ directory, input: { project: "bakery", brand: { ...crumb, people: exampleOf("people"), world: exampleOf("world").toUpperCase(), name: exampleOf("name") }, ...sunrise } });
  assert.match(text, /- brand\.people and brand\.world are the example's lines, about a pottery studio; write this product's own/);
  assert.match(text, new RegExp(`- brand\\.name "${exampleOf("name")}" is the name in an example of these instructions; unless the user chose it, give the product one short word of its own that hints at what it promises, and keep project "bakery"`));
});

test("a logo detail that reaches outside the filled shape under it is pointed out, because that part can't be seen", async () => {
  const directory = await newMockupsFolder();
  const tile = { shape: "rect", x: 8, y: 12, width: 16, height: 16, radius: 4 };
  const detail = (d) => ({ shape: "path", d, stroke: "primary-foreground", strokeWidth: 3, fill: "none" });
  const reachingOut = await saveTheme({ directory, input: { project: "invoices", ...sunrise, logo: [tile, detail("M14 13 L22 8 L22 22 Z")] } });
  assert.match(reachingOut.text, /Logo to fix[^\n]*\n(- [^\n]*\n)*- shape 2 is drawn in primary-foreground, which only shows on top of a filled shape, but it reaches outside shape 1 \(8 to 24 across, 12 to 28 down\), so part of it can't be seen; keep it inside shape 1/);
  const inside = await saveTheme({ directory, input: { project: "invoices", logo: [tile, detail("M12 20 L15 23 L20 16")] } });
  assert.doesNotMatch(inside.text, /reaches outside/);
});

test("a typeface made for headings is pointed out when it is set as the body", async () => {
  const directory = await newMockupsFolder();
  const typewritten = await saveTheme({ directory, input: { project: "invoices", ...sunrise, fonts: { heading: "Seravek, 'Gill Sans', sans-serif", body: "'American Typewriter', 'Courier New', monospace" } } });
  assert.match(typewritten.text, /Typefaces to fix, by calling save_theme with fonts:\n- fonts\.body American Typewriter is a typeface for headings, tiring to read in paragraphs and tables; give fonts\.body a list the design skill marks body, and use American Typewriter for fonts\.heading if it suits the brand/);
  const swapped = await saveTheme({ directory, input: { project: "invoices", fonts: { heading: "'American Typewriter', 'Courier New', monospace", body: "Seravek, 'Gill Sans', sans-serif" } } });
  assert.doesNotMatch(swapped.text, /Typefaces to fix/);
});

test("a brand name of more than one word is pointed out", async () => {
  const directory = await newMockupsFolder();
  for (const name of ["BakeBoard", "Bake Board", "bake-board"]) {
    const { text } = await saveTheme({ directory, input: { project: "bakery", brand: { ...crumb, name }, ...sunrise } });
    assert.ok(text.includes(`- brand.name "${name}" is more than one word; unless the user chose it, give the product one short word that hints at what it promises, and keep project "bakery"`), text);
  }
  assert.doesNotMatch((await saveTheme({ directory, input: { project: "bakery", brand: { name: "Crumb" } } })).text, /Brand to fix/);
});

test("a text colour too grey for the secondary text mixed from it is pointed out when the theme is saved, with the direction", async () => {
  const directory = await newMockupsFolder();
  const grey = await saveTheme({ directory, input: { project: "invoices", ...sunrise, colours: { primary: "#1e73be", background: "#fdfbf8", foreground: "#4a4a4a" } } });
  assert.match(grey.text, /Colours to fix[^\n]*\n(- [^\n]*\n)*- secondary text is mixed from foreground #4a4a4a and background #fdfbf8, and on a muted surface it has a contrast of 3\.[89]\d?:1; text needs at least 4\.5:1, so make foreground darker/);
  const nearBlack = await saveTheme({ directory, input: { project: "invoices", colours: { foreground: "#2b1d16" } } });
  assert.doesNotMatch(nearBlack.text, /secondary text/);
  const dim = await saveTheme({ directory, input: { project: "night", ...sunrise, mode: "dark", dark: { primary: "#4ade80", background: "#0b0f0c", foreground: "#8a8f8b" } } });
  assert.match(dim.text, /- dark: secondary text is mixed from foreground #8a8f8b and background #0b0f0c, and on a muted surface it has a contrast of [0-9.]+:1; text needs at least 4\.5:1, so make foreground lighter/);
});

test("a logo that is off-centre or off the grid is answered with the exact move, and with a way out", async () => {
  const directory = await newMockupsFolder();
  const peak = (d) => ({ shape: "path", d, stroke: "#4a633b", strokeWidth: 3.5, fill: "none" });
  const logoReportOf = async (logo) => (await saveTheme({ directory, input: { ...sunrise, project: "tally", logo } })).text;
  const sittingDown = await logoReportOf([peak("M6 25 L14 11 L24 25 Z"), { shape: "circle", cx: 25, cy: 25, r: 5 }]);
  assert.match(sittingDown, /- the logo covers 4\.3 to 30 across and 9\.3 to 30 down on the 32 by 32 grid, so it sits down; move it to the middle: subtract 1 from every x and 4 from every y \(a circle's cx and cy, a rect's x and y, each point of a path\)/);
  assert.match(sittingDown, /\nIf a shape is hard to place, name a part in its place, and the tool draws it centred: check, arrow, rise, [a-z, ]+, moon or chat\./);
  const offTheGrid = await logoReportOf([{ shape: "circle", cx: 24, cy: 24, r: 10 }]);
  assert.match(offTheGrid, /- the logo covers 14 to 34 across and 14 to 34 down on the 32 by 32 grid, so part of it is outside the grid and is cut off; move it inside: subtract 8 from every x and 8 from every y \(/);
  const tooBig = await logoReportOf([{ shape: "circle", cx: 9, cy: 16, r: 16 }]);
  assert.match(tooBig, /- the logo covers -7 to 25 across and 0 to 32 down on the 32 by 32 grid, so part of it is outside the grid and is cut off, and at 32 wide and 32 tall it can't fit; make it smaller: a circle that fills the grid has cx 16, cy 16 and r 14, and a path stays between 3 and 29/);
  const invisible = await logoReportOf([{ shape: "circle", cx: 16, cy: 16, r: 14 }, { shape: "circle", cx: 16, cy: 16, r: 5 }]);
  assert.doesNotMatch(invisible, /hard to place/);
});

test("a theme that shares its heading typeface, hue or shape with another product in the folder is told which, and whose", async () => {
  const directory = await newMockupsFolder();
  const tally = { brand: { ...crumb, name: "Tally" }, look: "friendly", colours: { primary: "#4a633b", background: "#faf6f3", foreground: "#342a25" }, fonts: { heading: "Charter, 'Bitstream Charter', serif", body: "Georgia, serif" }, radius: 20, logo: sunrise.logo };
  const first = await saveTheme({ directory, input: { project: "tally", ...tally } });
  assert.doesNotMatch(first.text, /Same as another product/);
  const rhythm = await saveTheme({
    directory,
    input: { project: "habit-tracker", ...tally, brand: { ...crumb, name: "Rhythm" }, colours: { primary: "#8a4f1d", background: "#fcf9f6", foreground: "#3d2e24" }, fonts: { heading: "Charter, Cambria, serif", body: "Gill Sans, sans-serif" } },
  });
  assert.match(rhythm.text, /Same as another product in the mockups folder, so change it unless the two are one brand:\n/);
  assert.match(rhythm.text, /- fonts\.heading Charter is the heading typeface of "tally" too; pick the row whose lettering is on a thing of this product's own World line/);
  assert.match(rhythm.text, /- look friendly with radius 20 is the shape of "tally" too; take the corners and the look from this product's own Personality line/);
  assert.doesNotMatch(rhythm.text, /is the hue of/);
  const moss = await saveTheme({
    directory,
    input: { project: "garden", ...sunrise, brand: { ...crumb, name: "Moss" }, colours: { primary: "#3f6b35", background: "#f6faf3", foreground: "#1d2a19" }, fonts: { heading: "Charter, serif", body: "Optima, sans-serif" } },
  });
  assert.match(moss.text, /- primary #3f6b35 is the hue of "tally" too \(#4a633b\); take the hue from a thing on this product's own World line/);
  assert.doesNotMatch(moss.text, /is the shape of/);
  const onlyTheHue = await saveTheme({ directory, input: { project: "pond", ...sunrise, look: "classic", radius: 6, brand: { ...crumb, name: "Pond" }, colours: { primary: "#3f6b35", background: "#f6faf3", foreground: "#1d2a19" } } });
  assert.doesNotMatch(onlyTheHue.text, /Same as another product/);
  const ofOneBrand = await newMockupsFolder();
  await saveTheme({ directory: ofOneBrand, input: { project: "tally", ...tally } });
  assert.doesNotMatch((await saveTheme({ directory: ofOneBrand, input: { project: "tally-pricing", ...tally } })).text, /Same as another product/);
});

test("a primary colour of a hue the World line doesn't name is pointed out, with both colours named", async () => {
  const directory = await newMockupsFolder();
  const workbench = { ...crumb, name: "Workbench", world: "Bike frames in primer blue, tool chest drawers, grease under fingernails." };
  const teal = await saveTheme({ directory, input: { project: "bike-shop", ...sunrise, brand: workbench, colours: { primary: "#256a57", background: "#f5f7f5", foreground: "#1d211e" } } });
  assert.match(
    teal.text,
    /Colours to fix[^\n]*\n(- [^\n]*\n)*- primary #256a57 is teal, but brand\.world names blue \("Bike frames in primer blue, tool chest drawers, grease under fingernails\."\); the hue is taken from a World thing, so make primary blue, or say on brand\.world which of its things is teal/,
  );
  assert.doesNotMatch((await saveTheme({ directory, input: { project: "bike-shop", colours: { primary: "#1f4f8f" } } })).text, /brand\.world names/);
  const twoNamed = await saveTheme({ directory, input: { project: "bike-shop", brand: { world: "A red tool chest, blue overalls, a steel vice." }, colours: { primary: "#256a57" } } });
  assert.match(twoNamed.text, /- primary #256a57 is teal, but brand\.world names red and blue \("[^"]*"\); the hue is taken from a World thing, so make primary red or blue, or say/);
  assert.doesNotMatch((await saveTheme({ directory, input: { project: "bike-shop", colours: { primary: "#7a3b1c" } } })).text, /brand\.world names/);
  assert.match((await saveTheme({ directory, input: { project: "bike-shop", brand: { world: "Blue overalls, a steel vice, an oily rag." }, colours: { primary: "#7a3b1c" } } })).text, /- primary #7a3b1c is brown, but brand\.world names blue/);
  const noColourNamed = await saveTheme({ directory, input: { project: "bakery", ...sunrise, brand: crumb } });
  assert.doesNotMatch(noColourNamed.text, /brand\.world names/);
  const grey = await saveTheme({ directory, input: { project: "bike-shop", colours: { primary: "#3a3a3a" } } });
  assert.doesNotMatch(grey.text, /brand\.world names/);
});

test("saving the values a theme already holds says that nothing changed, and still lists what is left to fix", async () => {
  const directory = await newMockupsFolder();
  const input = { project: "habits", brand: crumb, ...sunrise };
  const first = await saveTheme({ directory, input });
  assert.match(first.text, /^Saved the theme of "habits" to /);
  const again = await saveTheme({ directory, input });
  assert.match(again.text, /^Nothing changed: the theme of "habits" already held exactly these values, so what is listed below is the same as before\.\n/);
  assert.match(again.text, /- primary #FF6B4A on background #FFF8F3 has a contrast of [0-9.]+:1[^\n]*so make primary darker/i);
  const darker = await saveTheme({ directory, input: { project: "habits", colours: { primary: "#a8481f" } } });
  assert.match(darker.text, /^Saved the theme of "habits" to /);
});

test("a logo shape given another shape's numbers is answered with which numbers it lacks and which shape they make", async () => {
  const directory = await newMockupsFolder();
  const mixedUp = await saveTheme({ directory, input: { ...sunrise, project: "racks", logo: [{ shape: "rect", cx: 16, cy: 16, r: 14 }, { shape: "circle", cx: 16, cy: 16, r: 14 }] } });
  assert.ok(mixedUp.text.includes("- logo shape 1 is called rect but has no x, y, width or height; it has cx, cy and r, which make a circle, so call it circle"), mixedUp.text);
  const incomplete = await saveTheme({ directory, input: { ...sunrise, project: "racks", logo: [{ shape: "rect", x: 4, y: 4 }, { shape: "circle", cx: 16, cy: 16, r: 14 }] } });
  assert.ok(incomplete.text.includes("- logo shape 1 is called rect but has no width or height; a rect takes x, y, width and height, as numbers on the 32 by 32 grid"), incomplete.text);
  const offTheGrid = await saveTheme({ directory, input: { ...sunrise, project: "racks", logo: [{ shape: "circle", cx: 16, cy: 16, r: 900 }, { shape: "circle", cx: 16, cy: 16, r: 14 }] } });
  assert.match(offTheGrid.text, /logo shape 1 isn't a circle \(cx, cy, r\), rect/);
});

test("a dark page saved as the light palette is answered with the same colours as dark mode, because status colours are worked out for a light page", async () => {
  const directory = await newMockupsFolder();
  const charcoal = { primary: "#f0932b", background: "#2a2d32", foreground: "#d1d5db" };
  const asLight = await saveTheme({ directory, input: { ...sunrise, project: "racks", brand: crumb, colours: charcoal } });
  assert.ok(
    asLight.text.includes(
      '- colours.background #2a2d32 is a dark page, but colours is the palette of light mode, so badges and other status colours are worked out for a light page and can\'t be read on it; send "mode": "dark", "dark": {"primary":"#f0932b","background":"#2a2d32","foreground":"#d1d5db"} and "colours": null',
    ),
    asLight.text,
  );
  const asDark = await saveTheme({ directory, input: { project: "racks", mode: "dark", dark: charcoal, colours: null } });
  assert.doesNotMatch(asDark.text, /is a dark page|Still missing|Colours to fix/);
  const paper = await saveTheme({ directory, input: { ...sunrise, project: "bakery", brand: crumb } });
  assert.doesNotMatch(paper.text, /is a dark page/);
});

test("a People line that names both a phone and a desk is pointed out, because the page's navigation follows from where the product is used", async () => {
  const directory = await newMockupsFolder();
  const hedged = await saveTheme({ directory, input: { ...sunrise, project: "habits", brand: { ...crumb, people: "People wanting to improve themselves, on phone or desktop, wanting something encouraging without pressure." } } });
  assert.ok(hedged.text.includes(`- brand.people says "on phone or desktop", which is two places; say the one where the product is used most, because the page's navigation follows from it`), hedged.text);
  const turnedRound = await saveTheme({ directory, input: { project: "habits", brand: { people: "Shop owners at their laptop and their phone." } } });
  assert.match(turnedRound.text, /brand\.people says "at their laptop and their phone", which is two places/);
  const placed = await saveTheme({ directory, input: { project: "habits", brand: { people: "People building a habit, on their phone in a spare minute." } } });
  assert.doesNotMatch(placed.text, /two places/);
});

test("a World line that names no colour is pointed out, because primary is taken from one of its things", async () => {
  const directory = await newMockupsFolder();
  const plain = await saveTheme({ directory, input: { ...sunrise, project: "ready", brand: { ...crumb, world: "Bike frames, repair tools, customer delivery notes." } } });
  assert.ok(plain.text.includes(`- brand.world names no colour ("Bike frames, repair tools, customer delivery notes."); say the colour each thing has where the product is used, because primary is taken from one of them`), plain.text);
  for (const world of ["A grease rag in orange, steel racks, a chalk board by the door.", "A copper pipe, a rust-stained van floor, a paper job sheet.", "Wet clay, a brick kiln's arch, a maker's stamp.", "A flour sack, a chalk price board, a brass scale."]) {
    const coloured = await saveTheme({ directory, input: { project: "ready", brand: { world } } });
    assert.doesNotMatch(coloured.text, /names no colour/, world);
  }
  const ofTheApp = await saveTheme({ directory, input: { project: "ready", brand: { world: "Calendar days, streak counters, habit checkboxes." } } });
  assert.doesNotMatch(ofTheApp.text, /names no colour/);
});

test("a world made of parts of the app is pointed out, because the typeface and colour come from real things", async () => {
  const directory = await newMockupsFolder();
  const ofTheApp = await saveTheme({ directory, input: { ...sunrise, project: "habits", brand: { ...crumb, world: "Calendar days, streak counters, habit checkboxes." } } });
  assert.ok(
    ofTheApp.text.includes('- brand.world names parts of the app ("streak counters" and "habit checkboxes"); name three real things you could touch where the product is used, each with its colour or material'),
    ofTheApp.text,
  );
  const real = await saveTheme({ directory, input: { project: "habits", brand: { world: "A flour sack, a chalk price board, a brass scale." } } });
  assert.doesNotMatch(real.text, /parts of the app/);
});

const savedLogoOf = async (directory, project) => JSON.parse(await readFile(join(directory, project, "theme.json"), "utf8")).logo;

test("a logo part named as a shape is drawn as that part, centred, in its own paint", async () => {
  const directory = await newMockupsFolder();
  const line = await saveTheme({ directory, input: { ...sunrise, project: "racks", logo: [{ shape: "wheel" }] } });
  assert.doesNotMatch(line.text, /Left out|Logo to fix/);
  assert.deepEqual(await savedLogoOf(directory, "racks"), [
    { shape: "path", part: "wheel", d: "M5 16 A11 11 0 1 0 27 16 A11 11 0 1 0 5 16 Z M16 5 L16 27 M6.5 10.5 L25.5 21.5 M6.5 21.5 L25.5 10.5", fill: "none", stroke: "primary", strokeWidth: 3.5 },
  ]);
  const filled = await saveTheme({ directory, input: { project: "racks", logo: [{ shape: "leaf", fill: "primary", strokeWidth: 4, stroke: "none" }] } });
  assert.doesNotMatch(filled.text, /Left out|Logo to fix/);
  assert.deepEqual(await savedLogoOf(directory, "racks"), [{ shape: "path", part: "leaf", d: "M5 27 Q5 5 27 5 Q27 27 5 27 Z", fill: "primary" }]);
});

test("a logo part takes a size and a colour, so it can sit on a disc or a tile", async () => {
  const directory = await newMockupsFolder();
  const onATile = await saveTheme({ directory, input: { ...sunrise, project: "racks", logo: [{ shape: "rect", x: 2, y: 2, width: 28, height: 28, radius: 7 }, { shape: "wheel", size: 18, colour: "primary-foreground" }] } });
  assert.doesNotMatch(onATile.text, /Left out|Logo to fix/);
  const [, wheel] = await savedLogoOf(directory, "racks");
  assert.equal(wheel.shape, "path");
  assert.equal(wheel.fill, "none");
  assert.equal(wheel.stroke, "primary-foreground");
  assert.ok(wheel.strokeWidth >= 2 && wheel.strokeWidth < 3.5, `stroke ${wheel.strokeWidth}`);
  const small = await saveTheme({ directory, input: { project: "racks", logo: [{ shape: "star", size: 10 }] } });
  assert.match(small.text, /the logo covers only 10 by 9(\.\d)? of the 32 by 32 grid/);
  const onADisc = await saveTheme({ directory, input: { project: "racks", logo: [{ shape: "circle", cx: 16, cy: 16, r: 15 }, { shape: "heart", size: 16, colour: "primary-foreground" }] } });
  assert.doesNotMatch(onADisc.text, /Left out|Logo to fix/);
  assert.equal((await savedLogoOf(directory, "racks"))[1].fill, "primary-foreground");
  const tooBig = await saveTheme({ directory, input: { project: "racks", logo: [{ shape: "heart", size: 60 }] } });
  assert.ok(tooBig.text.includes("- logo shape 1: size 60 isn't a number from 8 to 28, so the heart is drawn at its full size"), tooBig.text);
});

test("two parts in one logo are reported, because every part is drawn centred and they land on top of each other", async () => {
  const directory = await newMockupsFolder();
  const tile = { shape: "rect", x: 2, y: 2, width: 28, height: 28, radius: 6 };
  const stacked = [tile, { shape: "wheel", cx: 16, cy: 16, r: 10, fill: "primary-foreground" }, { shape: "bolt", cx: 16, cy: 16, r: 7, fill: "primary-foreground" }, { shape: "check", cx: 16, cy: 16, r: 10, fill: "primary-foreground" }];
  const report = await saveTheme({ directory, input: { ...sunrise, project: "ready", logo: stacked } });
  assert.match(report.text, /Logo to fix[^\n]*\n(- [^\n]*\n)*- shapes 2, 3 and 4 are the parts wheel, bolt and check, and every part is drawn centred, so they lie on top of each other and none can be read; keep the one part that shows this product's idea/);
  assert.match(report.text, /Left out[^\n]*\n(- [^\n]*\n)*- logo shape 2: the wheel is a part, which takes size and colour only, so its cx, cy and r were left out and it is drawn centred; that needs no new save, and size changes its width/);
  assert.match(report.text, /- logo shape 3: the bolt is a part, which takes size and colour only, so its cx, cy and r were left out/);
  const later = await saveTheme({ directory, input: { project: "ready", radius: 4 } });
  assert.match(later.text, /- shapes 2, 3 and 4 are the parts wheel, bolt and check/);
  const one = await saveTheme({ directory, input: { project: "ready", logo: [tile, { shape: "wheel", size: 18, colour: "primary-foreground" }] } });
  assert.doesNotMatch(one.text, /Left out|Logo to fix/);
});

test("a tile or disc written after the part is reported, because it is drawn over the part and hides it", async () => {
  const directory = await newMockupsFolder();
  const tileLast = await saveTheme({ directory, input: { ...sunrise, project: "bench", logo: [{ shape: "spanner", size: 20, colour: "primary" }, { shape: "rect", x: 4, y: 4, width: 24, height: 16, radius: 8 }] } });
  assert.match(tileLast.text, /Logo to fix[^\n]*\n(- [^\n]*\n)*- shape 2, a rect, comes after the spanner and is drawn over it, so it hides the spanner; write the rect first, then the spanner in primary-foreground/);
  const discLast = await saveTheme({ directory, input: { project: "bench", logo: [{ shape: "leaf", size: 16 }, { shape: "circle", cx: 16, cy: 16, r: 15 }] } });
  assert.match(discLast.text, /- shape 2, a circle, comes after the leaf and is drawn over it, so it hides the leaf; write the circle first, then the leaf in primary-foreground/);
  const tileFirst = await saveTheme({ directory, input: { project: "bench", logo: [{ shape: "rect", x: 2, y: 2, width: 28, height: 28, radius: 7 }, { shape: "spanner", size: 18, colour: "primary-foreground" }] } });
  assert.doesNotMatch(tileFirst.text, /Logo to fix/);
  const ringLast = await saveTheme({ directory, input: { project: "bench", logo: [{ shape: "leaf", size: 16 }, { shape: "circle", cx: 16, cy: 16, r: 14, fill: "none", stroke: "primary", strokeWidth: 2 }] } });
  assert.doesNotMatch(ringLast.text, /is drawn over it/);
});

test("a made-up logo shape is answered with the shapes and with the parts by name", async () => {
  const directory = await newMockupsFolder();
  const result = await saveTheme({ directory, input: { ...sunrise, project: "racks", logo: [{ shape: "gear" }, { shape: "circle", cx: 16, cy: 16, r: 14 }] } });
  assert.match(result.text, /- logo shape 1 is a "gear", which isn't a shape or a part: use circle \(cx, cy, r\), rect \(x, y, width, height\), path \(d, as SVG path commands\) or text \(text\), or name a part: check, arrow, rise, [a-z, ]+, moon or chat/);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { browserPath, componentNames, prepareSpec, startStudio, themeNames, toolDescription } from "../dist/studio.mjs";

const settingsPage = {
  root: "page",
  elements: {
    page: { type: "Card", props: { title: "Settings" }, children: ["save"] },
    save: { type: "Button", props: { label: "Save" } },
  },
};

test("a spec may leave out optional props and empty children", () => {
  const { spec, problems } = prepareSpec(settingsPage);
  assert.deepEqual(problems, []);
  assert.equal(spec.elements.page.props.description, null);
  assert.deepEqual(spec.elements.save.children, []);
});

test("an unknown component is reported in plain words", () => {
  const { problems, notes } = prepareSpec({
    root: "page",
    elements: { page: { type: "Kard", props: {}, children: [] } },
  });
  assert.notDeepEqual(problems, []);
  assert.match(notes.join("\n"), /"Kard" isn't a component, so it was left out/);
});

test("a spec that is not an object is reported", () => {
  assert.match(prepareSpec(42).problems.join("\n"), /root/);
});

test("the tool description names every component and stays short", () => {
  const description = toolDescription();
  for (const name of componentNames) assert.match(description, new RegExp(`\\b${name}\\b`));
  assert.ok(description.length < 6800, `description is ${description.length} characters`);
});

test("the tool description leaves out what a static mockup can't use", () => {
  assert.doesNotMatch(toolDescription(), /\$bindState|validateOn|checks|on\.press|setState/);
});

test("the tool description asks for strict JSON and the returned link, and gives design rules and themes", () => {
  const description = toolDescription();
  assert.doesNotMatch(description, /update: true/);
  assert.match(description, /no trailing commas/);
  assert.match(description, /link exactly as returned/);
  assert.match(description, /Design rules/);
  for (const theme of themeNames) assert.match(description, new RegExp(`\\b${theme}\\b`));
});

const loginForm = { type: "Card", props: { title: "Sign in" }, children: [{ type: "Input", props: { label: "Email" } }, { type: "Button", props: { label: "Continue" } }] };

test("a spec sent as a string is read as JSON", () => {
  const { spec, problems } = prepareSpec(JSON.stringify(settingsPage));
  assert.deepEqual(problems, []);
  assert.equal(spec.elements.save.props.label, "Save");
});

test("a spec with a trailing comma, a missing bracket or an early closing brace is repaired", () => {
  const missingBracket = '{"root":"page","elements":{"page":{"type":"Card","props":{"title":"Settings"},"children":["save",},"save":{"type":"Button","props":{"label":"Save"}}}';
  const earlyClose = '{"root":"page","elements":{"page":{"type":"Card","props":{"title":"Settings"},"children":["save"]}}},"save":{"type":"Button","props":{"label":"Save"}}}';
  for (const text of [missingBracket, earlyClose]) {
    const { spec, problems } = prepareSpec(text);
    assert.deepEqual(problems, [], text);
    assert.deepEqual(spec.elements.page.children, ["save"]);
    assert.equal(spec.elements.save.props.label, "Save");
  }
  assert.match(prepareSpec("not json at all").problems.join("\n"), /JSON/);
});

test("a stray closing brace between children and an element closed before its children are repaired", () => {
  const strayBrace = '{"type":"Grid","props":{"columns":2},"children":[{"type":"Card","props":{"title":"Paid"},"children":[{"type":"Text","props":{"text":"24"}}]}},{"type":"Card","props":{"title":"Pending"}}]}';
  const closedEarly = '{"type":"Grid","props":{"columns":2},"children":[{"type":"Card","props":{"title":"Paid"}},"children":[{"type":"Text","props":{"text":"24"}}]},{"type":"Card","props":{"title":"Pending"}}]}';
  for (const text of [strayBrace, closedEarly]) {
    const { spec, problems } = prepareSpec(text);
    assert.deepEqual(problems, [], text);
    const cards = spec.elements[spec.root].children.map((key) => spec.elements[key]);
    assert.deepEqual(cards.map((card) => card.props.title), ["Paid", "Pending"]);
    assert.equal(spec.elements[cards[0].children[0]].props.text, "24");
  }
});

test("an element that lists its children in several children keys keeps all of them", () => {
  const { spec, problems } = prepareSpec('{"type":"Card","props":{"title":"Invoices"},"children":[{"type":"Heading","props":{"text":"Invoices"}}],"children":[{"type":"Button","props":{"label":"New invoice"}}]}');
  assert.deepEqual(problems, []);
  assert.deepEqual(spec.elements[spec.root].children.map((key) => spec.elements[key].type), ["Heading", "Button"]);
});

test("when the JSON breaks beyond repair, what came before the break is still shown", () => {
  const { spec, problems, notes } = prepareSpec('{"type":"Stack","props":{},"children":[{"type":"Heading","props":{"text":"Danger zone"}},{"type":"Card","props":{"title":"Delete"},":"maxWidth":"none"},{"type":"Text","props":{"text":"lost"}}]}');
  assert.deepEqual(problems, []);
  assert.deepEqual(spec.elements[spec.root].children.map((key) => spec.elements[key].type), ["Heading", "Card"]);
  assert.match(notes.join("\n"), /everything after that was left out/);
});

test("an unknown component with something to show becomes a plain column or text, and junk elements are dropped", () => {
  const { spec, problems, notes } = prepareSpec({
    root: "form",
    elements: { form: { type: "Form", props: {}, children: ["hint", "email"] }, hint: { type: "Label", props: { text: "Your name" } }, email: { type: "email", props: { label: "Email address" } }, update: true },
  });
  assert.deepEqual(problems, []);
  assert.equal(spec.elements.form.type, "Stack");
  assert.equal(spec.elements.email.type, "Input");
  assert.equal(spec.elements.email.props.type, "email");
  assert.equal(spec.elements.hint.type, "Text");
  assert.equal(spec.elements.hint.props.text, "Your name");
  assert.equal("update" in spec.elements, false);
  assert.match(notes.join("\n"), /"Form" isn't a component, so it is shown as a plain column; use/);
});

test("a spec written as a nested tree is accepted, and form fields get a name", () => {
  const { spec, problems } = prepareSpec(loginForm);
  assert.deepEqual(problems, []);
  const root = spec.elements[spec.root];
  assert.equal(root.type, "Card");
  assert.deepEqual(root.children.map((key) => spec.elements[key].type), ["Input", "Button"]);
  assert.equal(typeof spec.elements[root.children[0]].props.name, "string");
  const mixed = prepareSpec({ root: "page", elements: { page: { type: "Card", props: {}, children: [{ type: "Button", props: { label: "Go" } }] } } });
  assert.deepEqual(mixed.problems, []);
  assert.equal(mixed.spec.elements[mixed.spec.elements.page.children[0]].props.label, "Go");
});

test("slips that still leave something to show are repaired and noted, not rejected", () => {
  const { spec, problems, notes } = prepareSpec({
    root: "missing-root",
    elements: {
      header: { type: "heading", text: "Invoices", level: "h1" },
      list: { type: "Stack", props: { gap: "huge" }, children: ["row", "gone"] },
      row: { type: "Text", props: { text: "INV-1042" } },
    },
  });
  assert.deepEqual(problems, []);
  assert.equal(spec.elements.header.type, "Heading");
  assert.equal(spec.elements.header.props.text, "Invoices");
  assert.deepEqual(spec.elements.list.children, ["row"]);
  assert.equal(spec.elements.list.props.gap, null);
  assert.deepEqual(spec.elements[spec.root].children, ["header", "list"]);
  assert.match(notes.join("\n"), /"gone"/);
  assert.match(notes.join("\n"), /list\.gap/);
  assert.match(notes.join("\n"), /missing-root/);
});

test("elements that share a child or are never shown are pointed out", () => {
  const { problems, notes } = prepareSpec({
    root: "page",
    elements: {
      page: { type: "Grid", props: { columns: 2 }, children: ["first", "second"] },
      first: { type: "Card", props: { title: "Paid" }, children: ["value"] },
      second: { type: "Card", props: { title: "Overdue" }, children: ["value"] },
      value: { type: "Text", props: { text: "$1,200" } },
      lost: { type: "Text", props: { text: "$300" } },
    },
  });
  assert.deepEqual(problems, []);
  assert.match(notes.join("\n"), /"value" is inside 2 elements/);
  assert.match(notes.join("\n"), /lost/);
});

test("a missing required prop is still a problem, and a number where text belongs is not", () => {
  assert.match(prepareSpec({ type: "Heading", props: {} }).problems.join("\n"), /heading-1\.props\.text/);
  const { spec, problems } = prepareSpec({ type: "Table", props: { columns: ["Number", "Amount"], rows: [["INV-1042", 1200]] } });
  assert.deepEqual(problems, []);
  assert.deepEqual(spec.elements[spec.root].props.rows, [["INV-1042", "1200"]]);
});

async function withStudio(run) {
  const directory = await mkdtemp(join(tmpdir(), "mockups-"));
  const studio = await startStudio({ directory: join(directory, "mockups"), defaultProject: "My App", port: 0 });
  try {
    await run(studio, directory);
  } finally {
    await studio.close();
  }
}

test("showing a mockup saves it in its project's folder and serves it to the viewer", () =>
  withStudio(async (studio, directory) => {
    const result = await studio.show("Settings Page", settingsPage, "Invoicing App");
    assert.equal(result.isError, false);
    assert.match(result.text, new RegExp(`${studio.url}/#invoicing-app/settings-page`));
    const savedText = await readFile(join(directory, "mockups", "invoicing-app", "settings-page.json"), "utf8");
    assert.deepEqual(JSON.parse(savedText), { theme: "neutral", root: { type: "Card", props: { title: "Settings" }, children: [{ type: "Button", props: { label: "Save" } }] } });
    assert.ok(savedText.split("\n").includes(' {"type":"Button","props":{"label":"Save"}}'), savedText);
    const list = await (await fetch(`${studio.url}/mockups`)).json();
    assert.deepEqual(list.map(({ project, name }) => `${project}/${name}`), ["invoicing-app/settings-page"]);
    const served = await (await fetch(`${studio.url}/mockups/invoicing-app/settings-page.json`)).json();
    const servedPage = served.elements[served.root];
    assert.equal(servedPage.props.title, "Settings");
    assert.equal(servedPage.props.description, null);
    assert.deepEqual(served.elements[servedPage.children[0]].children, []);
  }));

const savedMockup = async (directory, project, name) => JSON.parse(await readFile(join(directory, "mockups", project, `${name}.json`), "utf8"));

test("a saved mockup leaves out empty props and empty children, so it is short to read back", () =>
  withStudio(async (studio, directory) => {
    await studio.show("padded", { root: "save", elements: { save: { type: "Button", props: { label: "Save", variant: null, disabled: null }, children: [] } } }, "shop");
    assert.deepEqual((await savedMockup(directory, "shop", "padded")).root, { type: "Button", props: { label: "Save" } });
  }));

test("repairs are reported with the link, so the model can tell the user", () =>
  withStudio(async (studio) => {
    const result = await studio.show("settings", { root: "page", elements: { page: { type: "Card", props: { title: "Settings" }, children: ["gone"] } } }, "shop");
    assert.equal(result.isError, false, result.text);
    assert.match(result.text, /Repaired/);
    assert.match(result.text, /"gone"/);
  }));

test("the viewer still shows a mockup saved by an older version, with every prop filled in", () =>
  withStudio(async (studio, directory) => {
    await mkdir(join(directory, "mockups", "shop"), { recursive: true });
    await writeFile(join(directory, "mockups", "shop", "old.json"), JSON.stringify(prepareSpec(settingsPage).spec, null, 2));
    const served = await (await fetch(`${studio.url}/mockups/shop/old.json`)).json();
    assert.deepEqual(served, { ...prepareSpec(settingsPage).spec, theme: "neutral" });
  }));

test("a mockup keeps its theme, and a mockup without one takes the project's", () =>
  withStudio(async (studio, directory) => {
    await studio.show("home", settingsPage, "shop", "blue");
    assert.equal((await savedMockup(directory, "shop", "home")).theme, "blue");
    await studio.show("about", settingsPage, "shop");
    assert.equal((await savedMockup(directory, "shop", "about")).theme, "blue");
    await studio.show("other", settingsPage, "blog", "no-such-theme");
    assert.equal((await savedMockup(directory, "blog", "other")).theme, "neutral");
    const served = await (await fetch(`${studio.url}/mockups/shop/home.json`)).json();
    assert.equal(served.theme, "blue");
  }));

const hasBrowser = browserPath() !== null;

test("showing a mockup saves a screenshot and reports layout problems in words", { skip: !hasBrowser && "no Chrome-family browser installed" }, () =>
  withStudio(async (studio, directory) => {
    const fine = await studio.show("fine", settingsPage, "shop");
    assert.match(fine.text, /Layout check: no problems/);
    const screenshotPath = join(directory, "mockups", "shop", "fine.png");
    assert.ok(fine.text.includes(screenshotPath), fine.text);
    assert.equal((await readFile(screenshotPath)).subarray(1, 4).toString(), "PNG");
    const list = await (await fetch(`${studio.url}/mockups`)).json();
    assert.deepEqual(list.map(({ name }) => name), ["fine"]);
    const tooWide = await studio.show("wide", { type: "Heading", props: { text: "Supercalifragilisticexpialidocious".repeat(3) } }, "shop");
    assert.equal(tooWide.isError, false);
    assert.match(tooWide.text, /phone width: the part showing "Supercali.*spills out/);
  }));

test("a column of sections fills the width instead of squashing its cards", { skip: !hasBrowser && "no Chrome-family browser installed" }, () =>
  withStudio(async (studio) => {
    const stats = ["Outstanding", "Overdue", "Paid this month", "Drafts"].map((title) => ({ type: "Card", props: { title, description: "$12,480" } }));
    const result = await studio.show("stats", { type: "Stack", props: {}, children: [{ type: "Grid", props: { columns: 4 }, children: stats }] }, "shop");
    assert.match(result.text, /Layout check: no problems/);
  }));

test("a mockup without a project goes in the session folder's project", () =>
  withStudio(async (studio, directory) => {
    await studio.show("home", settingsPage);
    await lstat(join(directory, "mockups", "my-app", "home.json"));
  }));

test("showing a mockup lists the other mockups in the same project, newest first", () =>
  withStudio(async (studio) => {
    await studio.show("first", settingsPage, "shop");
    await studio.show("elsewhere", settingsPage, "blog");
    await new Promise((resolve) => setTimeout(resolve, 20));
    const result = await studio.show("second", settingsPage, "shop");
    assert.match(result.text, /Mockups in project "shop": second, first$/);
  }));

test("the tool description says how to change a mockup from an earlier session", () => {
  const description = toolDescription("/home/me/.loco/mockups");
  assert.match(description, /read \/home\/me\/\.loco\/mockups\/<project>\/<name>\.json/);
  assert.match(description, /\/home\/me\/\.loco\/mockups\/<project>\/brief\.md/);
});

test("an invalid mockup is not saved and the problems go back to the model", () =>
  withStudio(async (studio) => {
    const result = await studio.show("broken", { root: "x", elements: { x: { type: "Nope", props: {} } } });
    assert.equal(result.isError, true);
    assert.match(result.text, /"Nope" isn't a component/);
    const list = await (await fetch(`${studio.url}/mockups`)).json();
    assert.deepEqual(list, []);
  }));

test("the viewer serves only mockup files", () =>
  withStudio(async (studio, directory) => {
    await writeFile(join(directory, "secret.json"), "{}");
    await studio.show("page", settingsPage, "shop");
    await writeFile(join(directory, "mockups", "shop", "brief.md"), "# brief");
    for (const path of ["/mockups/..%2Fsecret.json", "/mockups/../secret.json", "/../secret.json", "/mockups/shop/..%2F..%2Fsecret.json", "/mockups/shop/brief.md", "/mockups/shop/page.json/x"]) {
      const response = await fetch(`${studio.url}${path}`);
      assert.notEqual(response.status, 200, path);
    }
  }));

test("the viewer page blocks requests to other hosts", () =>
  withStudio(async (studio) => {
    const response = await fetch(studio.url);
    assert.equal(response.status, 200);
    const policy = response.headers.get("content-security-policy");
    assert.match(policy, /default-src 'self'/);
    assert.match(policy, /img-src 'self' data:/);
    assert.match(policy, /form-action 'none'/);
    assert.match(policy, /base-uri 'none'/);
    assert.match(policy, /frame-ancestors 'self'/);
  }));

function statusFor(url, host) {
  return new Promise((resolve, reject) => {
    request(url, { headers: { host } }, (response) => {
      response.resume();
      resolve(response.statusCode);
    }).on("error", reject).end();
  });
}

test("the viewer refuses requests addressed to another host name", () =>
  withStudio(async (studio) => {
    await studio.show("page", settingsPage);
    const port = new URL(studio.url).port;
    assert.equal(await statusFor(`${studio.url}/mockups`, `evil.example:${port}`), 403);
    assert.equal(await statusFor(`${studio.url}/mockups`, `localhost:${port}`), 200);
    assert.equal(await statusFor(`${studio.url}/mockups`, `127.0.0.1:${port}`), 200);
  }));

test("showing a mockup replaces a symlink instead of writing through it", () =>
  withStudio(async (studio, directory) => {
    await writeFile(join(directory, "outside.txt"), "keep me");
    await mkdir(join(directory, "mockups", "shop"), { recursive: true });
    await symlink(join(directory, "outside.txt"), join(directory, "mockups", "shop", "page.json"));
    const result = await studio.show("page", settingsPage, "shop");
    assert.equal(result.isError, false);
    assert.equal(await readFile(join(directory, "outside.txt"), "utf8"), "keep me");
    assert.ok((await lstat(join(directory, "mockups", "shop", "page.json"))).isFile());
  }));

test("a mockups folder or project folder that is a symlink is refused", async () => {
  const directory = await mkdtemp(join(tmpdir(), "mockups-"));
  await mkdir(join(directory, "elsewhere"));
  await symlink(join(directory, "elsewhere"), join(directory, "mockups"));
  const studio = await startStudio({ directory: join(directory, "mockups"), defaultProject: "x", port: 0 });
  try {
    const result = await studio.show("page", settingsPage);
    assert.equal(result.isError, true);
    assert.match(result.text, /symlink/);
  } finally {
    await studio.close();
  }
  await withStudio(async (studioWithLinkedProject, root) => {
    await mkdir(join(root, "mockups"));
    await mkdir(join(root, "other"));
    await symlink(join(root, "other"), join(root, "mockups", "shop"));
    const result = await studioWithLinkedProject.show("page", settingsPage, "shop");
    assert.equal(result.isError, true);
    assert.match(result.text, /symlink/);
  });
});

test("the viewer does not list or serve a mockup file or project folder that is a symlink", () =>
  withStudio(async (studio, directory) => {
    await writeFile(join(directory, "secret.json"), '{"secret": true}');
    await mkdir(join(directory, "mockups", "shop"), { recursive: true });
    await symlink(join(directory, "secret.json"), join(directory, "mockups", "shop", "leak.json"));
    await mkdir(join(directory, "private"));
    await writeFile(join(directory, "private", "data.json"), '{"secret": true}');
    await symlink(join(directory, "private"), join(directory, "mockups", "linked"));
    assert.equal((await fetch(`${studio.url}/mockups/shop/leak.json`)).status, 404);
    assert.equal((await fetch(`${studio.url}/mockups/linked/data.json`)).status, 404);
    const list = await (await fetch(`${studio.url}/mockups`)).json();
    assert.deepEqual(list, []);
  }));

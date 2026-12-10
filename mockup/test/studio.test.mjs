import { test } from "node:test";
import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { componentNames, prepareSpec, startStudio, toolDescription } from "../dist/studio.mjs";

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

test("an unknown component and a missing child are reported in plain words", () => {
  const { problems } = prepareSpec({
    root: "page",
    elements: { page: { type: "Kard", props: {}, children: ["gone"] } },
  });
  assert.match(problems.join("\n"), /elements\.page\.type: .*Card/);
  assert.match(problems.join("\n"), /"gone" which does not exist/);
});

test("a spec that is not an object is reported", () => {
  assert.match(prepareSpec("nope").problems.join("\n"), /root/);
});

test("the tool description names every component and stays short", () => {
  const description = toolDescription();
  for (const name of componentNames) assert.match(description, new RegExp(`\\b${name}\\b`));
  assert.ok(description.length < 6500, `description is ${description.length} characters`);
});

test("the tool description leaves out what a static mockup can't use", () => {
  assert.doesNotMatch(toolDescription(), /\$bindState|validateOn|checks|on\.press|setState/);
});

test("the tool description asks for small calls, strict JSON and the returned link", () => {
  const description = toolDescription();
  assert.match(description, /update: true/);
  assert.match(description, /about 20 elements/);
  assert.match(description, /no trailing commas/);
  assert.match(description, /link exactly as returned/);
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
    assert.deepEqual(JSON.parse(savedText), settingsPage);
    assert.ok(savedText.split("\n").includes('"save":{"type":"Button","props":{"label":"Save"}}'), savedText);
    const list = await (await fetch(`${studio.url}/mockups`)).json();
    assert.deepEqual(list.map(({ project, name }) => `${project}/${name}`), ["invoicing-app/settings-page"]);
    const served = await (await fetch(`${studio.url}/mockups/invoicing-app/settings-page.json`)).json();
    assert.equal(served.elements.page.props.title, "Settings");
    assert.equal(served.elements.page.props.description, null);
    assert.deepEqual(served.elements.save.children, []);
  }));

const savedMockup = async (directory, project, name) => JSON.parse(await readFile(join(directory, "mockups", project, `${name}.json`), "utf8"));

test("a saved mockup leaves out empty props and empty children, so it is short to read back", () =>
  withStudio(async (studio, directory) => {
    await studio.show("padded", { root: "save", elements: { save: { type: "Button", props: { label: "Save", variant: null, disabled: null }, children: [] } } }, "shop");
    assert.deepEqual(await savedMockup(directory, "shop", "padded"), { root: "save", elements: { save: { type: "Button", props: { label: "Save" } } } });
  }));

test("an update sends only the elements that change and keeps the rest", () =>
  withStudio(async (studio, directory) => {
    await studio.show("settings", settingsPage, "shop");
    const result = await studio.show(
      "settings",
      { elements: { page: { type: "Card", props: { title: "Settings" }, children: ["cancel"] }, cancel: { type: "Button", props: { label: "Cancel" } }, save: null } },
      "shop",
      true,
    );
    assert.equal(result.isError, false, result.text);
    assert.deepEqual(await savedMockup(directory, "shop", "settings"), {
      root: "page",
      elements: { page: { type: "Card", props: { title: "Settings" }, children: ["cancel"] }, cancel: { type: "Button", props: { label: "Cancel" } } },
    });
  }));

test("an update that breaks the mockup is not saved", () =>
  withStudio(async (studio, directory) => {
    await studio.show("settings", settingsPage, "shop");
    const result = await studio.show("settings", { elements: { save: null } }, "shop", true);
    assert.equal(result.isError, true);
    assert.match(result.text, /"save" which does not exist/);
    assert.deepEqual(await savedMockup(directory, "shop", "settings"), settingsPage);
  }));

test("an update of a mockup that doesn't exist asks for the whole spec", () =>
  withStudio(async (studio) => {
    const result = await studio.show("nowhere", { elements: { save: { type: "Button", props: { label: "Save" } } } }, "shop", true);
    assert.equal(result.isError, true);
    assert.match(result.text, /whole spec/);
    const withoutElements = await studio.show("nowhere", "nope", "shop", true);
    assert.equal(withoutElements.isError, true);
  }));

test("a rejected mockup is fixed by sending only the corrected elements", () =>
  withStudio(async (studio, directory) => {
    const rejected = await studio.show("settings", { ...settingsPage, elements: { ...settingsPage.elements, save: { type: "Buton", props: { label: "Save" } } } }, "shop");
    assert.equal(rejected.isError, true);
    assert.match(rejected.text, /update: true/);
    const fixed = await studio.show("settings", { elements: { save: settingsPage.elements.save } }, "shop", true);
    assert.equal(fixed.isError, false, fixed.text);
    assert.deepEqual(await savedMockup(directory, "shop", "settings"), settingsPage);
  }));

test("the viewer still shows a mockup saved by an older version, with every prop filled in", () =>
  withStudio(async (studio, directory) => {
    await mkdir(join(directory, "mockups", "shop"), { recursive: true });
    await writeFile(join(directory, "mockups", "shop", "old.json"), JSON.stringify(prepareSpec(settingsPage).spec, null, 2));
    const served = await (await fetch(`${studio.url}/mockups/shop/old.json`)).json();
    assert.deepEqual(served, prepareSpec(settingsPage).spec);
    const result = await studio.show("old", { elements: { save: { type: "Button", props: { label: "Apply" } } } }, "shop", true);
    assert.equal(result.isError, false, result.text);
    assert.deepEqual((await savedMockup(directory, "shop", "old")).elements.page, settingsPage.elements.page);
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
    assert.match(result.text, /elements\.x\.type/);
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

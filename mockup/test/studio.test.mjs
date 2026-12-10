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
  assert.ok(description.length < 9000, `description is ${description.length} characters`);
});

async function withStudio(run) {
  const directory = await mkdtemp(join(tmpdir(), "mockups-"));
  const studio = await startStudio({ directory: join(directory, "mockups"), port: 0 });
  try {
    await run(studio, directory);
  } finally {
    await studio.close();
  }
}

test("showing a mockup saves it and serves it to the viewer", () =>
  withStudio(async (studio, directory) => {
    const result = await studio.show("Settings Page", settingsPage);
    assert.equal(result.isError, false);
    assert.match(result.text, new RegExp(`${studio.url}/#settings-page`));
    const saved = JSON.parse(await readFile(join(directory, "mockups", "settings-page.json"), "utf8"));
    assert.equal(saved.elements.page.props.title, "Settings");
    const list = await (await fetch(`${studio.url}/mockups`)).json();
    assert.deepEqual(list.map((mockup) => mockup.name), ["settings-page"]);
    const served = await (await fetch(`${studio.url}/mockups/settings-page.json`)).json();
    assert.deepEqual(served, saved);
  }));

test("showing a mockup lists the other mockups in the project, newest first", () =>
  withStudio(async (studio) => {
    await studio.show("first", settingsPage);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const result = await studio.show("second", settingsPage);
    assert.match(result.text, /Mockups in this project: second, first/);
  }));

test("the tool description says how to change a mockup from an earlier session", () => {
  assert.match(toolDescription(), /read mockups\/<name>\.json/);
});

test("an invalid mockup is not saved and the problems go back to the model", () =>
  withStudio(async (studio, directory) => {
    const result = await studio.show("broken", { root: "x", elements: { x: { type: "Nope", props: {} } } });
    assert.equal(result.isError, true);
    assert.match(result.text, /elements\.x\.type/);
    const list = await (await fetch(`${studio.url}/mockups`)).json();
    assert.deepEqual(list, []);
  }));

test("the viewer serves only mockup files", () =>
  withStudio(async (studio, directory) => {
    await writeFile(join(directory, "secret.json"), "{}");
    for (const path of ["/mockups/..%2Fsecret.json", "/mockups/../secret.json", "/../secret.json"]) {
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
    await mkdir(join(directory, "mockups"));
    await symlink(join(directory, "outside.txt"), join(directory, "mockups", "page.json"));
    const result = await studio.show("page", settingsPage);
    assert.equal(result.isError, false);
    assert.equal(await readFile(join(directory, "outside.txt"), "utf8"), "keep me");
    assert.ok((await lstat(join(directory, "mockups", "page.json"))).isFile());
  }));

test("a mockups folder that is a symlink is refused", async () => {
  const directory = await mkdtemp(join(tmpdir(), "mockups-"));
  await mkdir(join(directory, "elsewhere"));
  await symlink(join(directory, "elsewhere"), join(directory, "mockups"));
  const studio = await startStudio({ directory: join(directory, "mockups"), port: 0 });
  try {
    const result = await studio.show("page", settingsPage);
    assert.equal(result.isError, true);
    assert.match(result.text, /symlink/);
  } finally {
    await studio.close();
  }
});

test("the viewer does not serve a mockup file that is a symlink", () =>
  withStudio(async (studio, directory) => {
    await writeFile(join(directory, "secret.json"), '{"secret": true}');
    await mkdir(join(directory, "mockups"));
    await symlink(join(directory, "secret.json"), join(directory, "mockups", "leak.json"));
    assert.equal((await fetch(`${studio.url}/mockups/leak.json`)).status, 404);
    const list = await (await fetch(`${studio.url}/mockups`)).json();
    assert.deepEqual(list, []);
  }));

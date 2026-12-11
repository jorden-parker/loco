import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { lstat, mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const serverPath = fileURLToPath(new URL("../dist/mcp.mjs", import.meta.url));

async function connect() {
  const project = await mkdtemp(join(tmpdir(), "mcp-project-"));
  const mockupsFolder = join(project, "loco-home", "mockups");
  const server = spawn(process.execPath, [serverPath, mockupsFolder], { cwd: project, stdio: ["pipe", "pipe", "inherit"] });
  const replies = new Map();
  createInterface({ input: server.stdout }).on("line", (line) => {
    const message = JSON.parse(line);
    replies.get(message.id)?.(message);
  });
  let nextId = 1;
  const writeLine = (line) => server.stdin.write(`${line}\n`);
  const send = (message) => writeLine(JSON.stringify({ jsonrpc: "2.0", ...message }));
  const replyTo = (id) => new Promise((resolve) => replies.set(id, resolve));
  const request = (method, params) => {
    const id = nextId++;
    const reply = replyTo(id);
    send({ id, method, params });
    return reply;
  };
  return { project, mockupsFolder, request, replyTo, writeLine, notify: (method) => send({ method }), close: () => server.kill() };
}

test("the mcp server speaks the protocol and offers show_mockup", async () => {
  const client = await connect();
  try {
    const initialized = await client.request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    assert.equal(initialized.result.protocolVersion, "2025-06-18");
    assert.deepEqual(initialized.result.capabilities, { tools: {} });
    assert.equal(initialized.result.serverInfo.name, "mockup");
    client.notify("notifications/initialized");

    const unknownVersion = await client.request("initialize", { protocolVersion: "1999-01-01", capabilities: {} });
    assert.equal(unknownVersion.result.protocolVersion, "2025-11-25");

    assert.deepEqual((await client.request("ping")).result, {});

    const { tools } = (await client.request("tools/list")).result;
    assert.deepEqual(tools[1].inputSchema.required, ["name", "purpose", "people", "jobs", "data"]);
    assert.match(tools[0].description, /Card/);
    assert.deepEqual(tools[0].inputSchema.required, ["name", "spec"]);
    assert.equal(tools[0].inputSchema.properties.project.type, "string");
    assert.equal(tools[0].inputSchema.properties.update, undefined);
    assert.ok(tools[0].inputSchema.properties.theme.enum.includes("blue"));
    assert.ok(tools[0].inputSchema.properties.look.enum.includes("friendly"));

    const shown = (await client.request("tools/call", {
      name: "show_mockup",
      arguments: { name: "login", spec: { root: "a", elements: { a: { type: "Button", props: { label: "Sign in" } } } } },
    })).result;
    assert.equal(shown.isError, false, shown.content[0].text);
    assert.match(shown.content[0].text, /http:\/\/127\.0\.0\.1:\d+\/#mcp-project-[a-z0-9]+\/login/);
    await lstat(join(client.mockupsFolder, basename(client.project).toLowerCase(), "login.json"));
    assert.ok(tools[0].description.includes(client.mockupsFolder));

    assert.equal(tools[3].name, "change_mockup");
    assert.deepEqual(tools[3].inputSchema.required, ["name", "changes"]);
    assert.deepEqual(tools[3].inputSchema.properties.changes.items.properties.do.enum, ["set", "remove", "unwrap", "replace", "add", "move"]);
    const changed = (await client.request("tools/call", {
      name: "change_mockup",
      arguments: { name: "login", changes: [{ do: "set", id: "button-1", props: { label: "Sign in now" } }] },
    })).result;
    assert.equal(changed.isError, false, changed.content[0].text);
    assert.match(changed.content[0].text, /^Changed "login": 1 change made\. Showing "login" at /);
    assert.equal(JSON.parse(await readFile(join(client.mockupsFolder, basename(client.project).toLowerCase(), "login.json"), "utf8")).root.props.label, "Sign in now");
    const changesAsText = (await client.request("tools/call", {
      name: "change_mockup",
      arguments: { name: "login", changes: '[{"do": "set", "id": "button-1", "props": {"label": "Sign in"}}]' },
    })).result;
    assert.equal(changesAsText.isError, false, changesAsText.content[0].text);
    assert.match(changesAsText.content[0].text, /^Changed "login": 1 change made\. /);
    const withoutChanges = (await client.request("tools/call", { name: "change_mockup", arguments: { name: "login" } })).result;
    assert.equal(withoutChanges.isError, true);

    const sentAsText = (await client.request("tools/call", {
      name: "show_mockup",
      arguments: { name: "login", theme: "green", look: "bold", spec: JSON.stringify({ type: "Button", props: { label: "Log in" } }) },
    })).result;
    assert.equal(sentAsText.isError, false, sentAsText.content[0].text);
    const savedLogin = JSON.parse(await readFile(join(client.mockupsFolder, basename(client.project).toLowerCase(), "login.json"), "utf8"));
    assert.equal(savedLogin.theme, "green");
    assert.equal(savedLogin.look, "bold");
    assert.equal(savedLogin.root.props.label, "Log in");

    const broken = (await client.request("tools/call", { name: "show_mockup", arguments: { name: "x", spec: { root: "a", elements: { a: { type: "Nope" } } } } })).result;
    assert.equal(broken.isError, true);

    const missingArguments = (await client.request("tools/call", { name: "show_mockup", arguments: {} })).result;
    assert.equal(missingArguments.isError, true);

    const brief = (await client.request("tools/call", {
      name: "save_brief",
      arguments: { name: "notes", purpose: "Keep notes", people: ["Students"], jobs: ["Find last week's notes"], data: ["Note: title, body, date"] },
    })).result;
    assert.equal(brief.isError, false, brief.content[0].text);
    await lstat(join(client.mockupsFolder, "notes", "brief.md"));

    assert.deepEqual(tools.map((tool) => tool.name), ["show_mockup", "save_brief", "save_theme", "change_mockup"]);
    const theme = (await client.request("tools/call", { name: "save_theme", arguments: { colours: { primary: "#1D4ED8" }, radius: 4 } })).result;
    assert.equal(theme.isError, false, theme.content[0].text);
    assert.deepEqual(JSON.parse(await readFile(join(client.mockupsFolder, basename(client.project).toLowerCase(), "theme.json"), "utf8")), { colours: { primary: "#1d4ed8" }, radius: 4 });
    assert.equal((await client.request("tools/call", { name: "save_theme", arguments: { colours: { primary: "nope" }, project: "empty" } })).result.isError, true);

    const unknownTool = await client.request("tools/call", { name: "nope", arguments: {} });
    assert.equal(unknownTool.error.code, -32602);

    const unknownMethod = await client.request("resources/list");
    assert.equal(unknownMethod.error.code, -32601);
  } finally {
    client.close();
  }
});

test("the mcp server answers malformed input with a parse error and keeps running", async () => {
  const client = await connect();
  try {
    const parseError = client.replyTo(null);
    client.writeLine("this is not json");
    assert.equal((await parseError).error.code, -32700);
    assert.deepEqual((await client.request("ping")).result, {});
  } finally {
    client.close();
  }
});

test("the mcp server exits when its client closes stdin, even after starting the viewer", async () => {
  const project = await mkdtemp(join(tmpdir(), "mcp-project-"));
  const server = spawn(process.execPath, [serverPath], { cwd: project, stdio: ["pipe", "pipe", "inherit"] });
  const exited = new Promise((resolve) => server.on("exit", resolve));
  const shown = new Promise((resolve) => createInterface({ input: server.stdout }).once("line", resolve));
  server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "show_mockup", arguments: { name: "a", spec: { root: "a", elements: { a: { type: "Button", props: { label: "A" } } } } } } })}\n`);
  await shown;
  server.stdin.end();
  const timeout = new Promise((resolve) => setTimeout(() => resolve("still running"), 3000).unref());
  const outcome = await Promise.race([exited, timeout]);
  server.kill();
  assert.notEqual(outcome, "still running");
});

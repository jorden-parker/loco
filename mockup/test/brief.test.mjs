import { test } from "node:test";
import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { briefToolDescription, saveBrief } from "../dist/brief.mjs";

const invoicingBrief = {
  name: "Invoicing App",
  purpose: "Help freelancers get paid on time without chasing clients by hand.",
  people: ["Freelancers who bill 5 to 20 clients a month and want to spend under an hour on it"],
  jobs: ["Know which invoices are overdue and by how much", "Send a polite reminder to a client who is late"],
  data: ["Invoice: number, client, amount, due date, status (e.g. INV-1042, Acme Ltd, $1,200, 12 Jan, overdue)", "Client: name, email, payment terms (e.g. Acme Ltd, ap@acme.com, 30 days)"],
  rules: ["An invoice can't be edited after it is paid", "Payment by credit card is recorded automatically"],
  states: ["A new user has no clients and no invoices", "A client can have 200 invoices"],
  constraints: ["Must keep the existing Stripe checkout page", "Works on a phone"],
  left_out: ["The current dashboard layout", "The current sidebar navigation"],
};

async function briefsFolder() {
  return join(await mkdtemp(join(tmpdir(), "briefs-")), "mockups");
}

test("a brief is saved as markdown with every section and the next step", async () => {
  const directory = await briefsFolder();
  const result = await saveBrief({ directory, input: invoicingBrief });
  assert.equal(result.isError, false, result.text);
  const markdown = await readFile(join(directory, "invoicing-app", "brief.md"), "utf8");
  assert.match(markdown, /^# Invoicing App brief\n/);
  for (const heading of ["Purpose", "People", "Jobs", "Data", "Rules", "States", "Constraints", "Left out on purpose"]) {
    assert.match(markdown, new RegExp(`\\n## ${heading}\\n`));
  }
  assert.match(markdown, /- Know which invoices are overdue and by how much\n/);
  assert.match(result.text, /mockups\/invoicing-app\/brief\.md/);
  assert.match(result.text, /new session/);
  assert.ok(result.text.includes(`/loco:mockup ${join(directory, "invoicing-app", "brief.md")}`), result.text);
  assert.match(result.text, /\/mockup/);
});

test("a brief can say how the product should feel, in any words", async () => {
  const directory = await briefsFolder();
  const result = await saveBrief({ directory, input: { ...invoicingBrief, feel: ["Calm, trustworthy and quick", "Like a good banking app, not like a spreadsheet dashboard"] } });
  assert.equal(result.isError, false, result.text);
  const markdown = await readFile(join(directory, "invoicing-app", "brief.md"), "utf8");
  assert.match(markdown, /\n## Feel\n\n- Calm, trustworthy and quick\n- Like a good banking app, not like a spreadsheet dashboard\n/);
  assert.match(briefToolDescription(directory), /feel/);
});

test("a brief for a new project may leave out the optional sections", async () => {
  const directory = await briefsFolder();
  const { name, purpose, people, jobs, data } = invoicingBrief;
  const result = await saveBrief({ directory, input: { name, purpose, people, jobs, data } });
  assert.equal(result.isError, false, result.text);
  const markdown = await readFile(join(directory, "invoicing-app", "brief.md"), "utf8");
  assert.doesNotMatch(markdown, /## Left out on purpose/);
});

test("missing or empty required sections are reported and nothing is saved", async () => {
  const directory = await briefsFolder();
  const result = await saveBrief({ directory, input: { name: "x", purpose: "", people: [], data: "not a list" } });
  assert.equal(result.isError, true);
  for (const field of ["purpose", "people", "jobs", "data"]) assert.match(result.text, new RegExp(`\\b${field}\\b`));
  await assert.rejects(lstat(join(directory, "x", "brief.md")));
});

test("interface words in what the app does are reported, with where they are", async () => {
  const directory = await briefsFolder();
  const result = await saveBrief({
    directory,
    input: { ...invoicingBrief, jobs: ["Open the dashboard and click the Export button", "See all screens of overdue invoices"] },
  });
  assert.equal(result.isError, true);
  assert.match(result.text, /jobs\[1\].*"dashboard"/);
  assert.match(result.text, /jobs\[1\].*"click"/);
  assert.match(result.text, /jobs\[1\].*"button"/);
  assert.match(result.text, /jobs\[2\].*"screens"/);
});

test("constraints and left-out notes may name interface parts, and credit card is not one", async () => {
  const directory = await briefsFolder();
  const result = await saveBrief({ directory, input: invoicingBrief });
  assert.equal(result.isError, false, result.text);
});

test("a project folder that is a symlink is refused, and a symlinked brief is replaced", async () => {
  const root = await mkdtemp(join(tmpdir(), "briefs-"));
  await mkdir(join(root, "mockups"));
  await mkdir(join(root, "elsewhere"));
  await symlink(join(root, "elsewhere"), join(root, "mockups", "invoicing-app"));
  const refused = await saveBrief({ directory: join(root, "mockups"), input: invoicingBrief });
  assert.equal(refused.isError, true);
  assert.match(refused.text, /symlink/);

  const directory = await briefsFolder();
  await mkdir(join(directory, "invoicing-app"), { recursive: true });
  await writeFile(join(directory, "..", "outside.txt"), "keep me");
  await symlink(join(directory, "..", "outside.txt"), join(directory, "invoicing-app", "brief.md"));
  const saved = await saveBrief({ directory, input: invoicingBrief });
  assert.equal(saved.isError, false, saved.text);
  assert.equal(await readFile(join(directory, "..", "outside.txt"), "utf8"), "keep me");
  assert.ok((await lstat(join(directory, "invoicing-app", "brief.md"))).isFile());
});

test("links are kept whole, even when their address contains an interface word", async () => {
  const directory = await briefsFolder();
  const spec = "https://notion.so/team/Billing-Page-4f2a";
  const designDoc = "[design doc](https://docs.google.com/document/d/1x/edit#heading=h.button)";
  const result = await saveBrief({
    directory,
    input: { ...invoicingBrief, jobs: [`Follow the billing rules in ${spec}`], references: [designDoc, "https://github.com/acme/app/tree/main/docs/tabs"] },
  });
  assert.equal(result.isError, false, result.text);
  const markdown = await readFile(join(directory, "invoicing-app", "brief.md"), "utf8");
  assert.ok(markdown.includes(`- Follow the billing rules in ${spec}\n`));
  assert.match(markdown, /\n## Links and references\n\n- \[design doc\]\(https:\/\/docs\.google\.com\/document\/d\/1x\/edit#heading=h\.button\)\n- https:\/\/github\.com\/acme\/app\/tree\/main\/docs\/tabs\n/);
});

test("an interface word next to a link is still reported", async () => {
  const directory = await briefsFolder();
  const result = await saveBrief({ directory, input: { ...invoicingBrief, jobs: ["Open the dashboard at https://example.com"] } });
  assert.equal(result.isError, true);
  assert.match(result.text, /"dashboard"/);
});

test("the brief tool description names the sections and the words to avoid", () => {
  const description = briefToolDescription("/home/me/.loco/mockups");
  assert.match(description, /\/home\/me\/\.loco\/mockups\/<name>\/brief\.md/);
  assert.match(description, /read \/home\/me\/\.loco\/mockups\/<name>\/brief\.md first/);
  for (const field of ["purpose", "people", "jobs", "data", "rules", "states", "constraints", "left_out"]) assert.match(description, new RegExp(field));
  assert.match(description, /dashboard/);
  assert.match(description, /Use it only when the user asks for a brief/);
  assert.match(description, /references/);
  assert.doesNotMatch(description, /one short paragraph/, "field guidance is in the input schema, not repeated here");
  assert.ok(description.length < 900, `description is ${description.length} characters`);
});

test("the brief tool description lists the briefs that already exist, so the model can match a loose name", async () => {
  const directory = await briefsFolder();
  assert.match(briefToolDescription(directory), /No briefs exist yet/);
  await saveBrief({ directory, input: invoicingBrief });
  await saveBrief({ directory, input: { ...invoicingBrief, name: "Recipe Box" } });
  await mkdir(join(directory, "mockups-only"));
  assert.match(briefToolDescription(directory), /Briefs that already exist: invoicing-app, recipe-box\./);
});

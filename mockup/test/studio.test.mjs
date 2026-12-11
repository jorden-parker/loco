import { test } from "node:test";
import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { execFile, spawn } from "node:child_process";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { browserPath, changeToolDescription, componentNames, lookNames, pageOpenedBy, prepareSpec, startStudio, themeNames, toolDescription } from "../dist/studio.mjs";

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
  assert.ok(description.length < 13200, `description is ${description.length} characters`);
});

test("the tool description leaves out what a static mockup can't use", () => {
  assert.doesNotMatch(toolDescription(), /\$bindState|validateOn|checks|on\.press|setState/);
});

test("the tool description asks for strict JSON and the returned link, and gives design rules and themes", () => {
  const description = toolDescription();
  assert.doesNotMatch(description, /update: true/);
  assert.match(description, /no trailing commas/);
  assert.match(description, /link exactly as returned/);
  assert.match(description, /prototype link.*page-<its label>/);
  assert.match(description, /Design rules/);
  for (const theme of themeNames) assert.match(description, new RegExp(`\\b${theme}\\b`));
  assert.deepEqual(lookNames, ["classic", "friendly", "technical", "editorial", "bold"]);
  for (const look of lookNames) assert.match(description, new RegExp(`\\b${look}\\b`));
  assert.match(description, /theme of its own with save_theme/);
});

test("the tool description teaches design fundamentals and which component each kind of section takes", () => {
  const description = toolDescription();
  for (const lesson of [/Hierarchy:/, /Even:/, /multiple of its columns/, /Width:/, /maxWidth sm/, /Emphasis:/, /variant secondary/, /Content:/, /Things to tick off/, /Fields to fill in/]) assert.match(description, lesson);
});

test("the tool description lets the model name an Avatar, and still hides the name of a form field", () => {
  const description = toolDescription();
  assert.match(description, /- Avatar\([^)]*name: string/);
  assert.doesNotMatch(description, /- Input\([^)]*name:/);
});

test("the examples in the tool description follow its own design rules", () => {
  const examples = toolDescription().split("\n").filter((line) => /example: \{/i.test(line)).map((line) => line.slice(line.indexOf("{")));
  assert.equal(examples.length, 1);
  for (const example of examples) {
    const { problems, notes, design } = prepareSpec(example);
    assert.deepEqual([...problems, ...notes, ...design].filter((report) => !/is the name in an example of these instructions/.test(report)), [], example);
  }
});

const card = (title, ...children) => ({ type: "Card", props: { title }, children });
const text = (words) => ({ type: "Text", props: { text: words } });
const button = (label, variant) => ({ type: "Button", props: variant ? { label, variant } : { label } });
const designProblemsOf = (root) => prepareSpec(root).design.join("\n");

test("a grid that leaves a gap in its last row is pointed out, with the column counts that fit", () => {
  const fourCards = ["Users", "Revenue", "Orders", "Refunds"].map((title) => card(title, text("12 this week")));
  assert.match(designProblemsOf({ type: "Grid", props: { columns: 3 }, children: fourCards }), /Grid starting with "Users" has 4 items in 3 columns.*set columns to 2 or 4/);
  assert.match(designProblemsOf({ type: "Grid", props: { columns: 4 }, children: fourCards.slice(0, 2) }), /2 items in 4 columns.*set columns to 2/);
  assert.match(designProblemsOf({ type: "Grid", props: { columns: 3 }, children: [...fourCards, card("Visits", text("12 this week"))] }), /5 items in 3 columns.*add or remove an item/);
  assert.equal(designProblemsOf({ type: "Grid", props: { columns: 2 }, children: fourCards }), "");
});

test("several primary buttons and buttons stacked in a column are pointed out", () => {
  const stacked = designProblemsOf(card("Profile", button("Save changes"), button("Cancel")));
  assert.match(stacked, /2 primary buttons \("Save changes", "Cancel"\).*variant secondary/);
  assert.match(stacked, /"Save changes" and "Cancel" are stacked.*horizontal Stack/);
  const withHeaderAction = designProblemsOf({ type: "Stack", props: {}, children: [{ type: "PageHeader", props: { title: "Invoices", action: "New invoice" } }, card("Filters", button("Apply"))] });
  assert.match(withHeaderAction, /2 primary buttons \("New invoice", "Apply"\)/);
  const sideBySide = card("Profile", { type: "Stack", props: { direction: "horizontal" }, children: [button("Cancel", "secondary"), button("Save changes")] });
  assert.equal(designProblemsOf(sideBySide), "");
});

test("a wide table squeezed into one column of a grid is pointed out, and a full-width or a narrow one is fine", () => {
  const table = (columns) => ({ type: "Table", props: { columns, rows: ["Acme Ltd", "Globex", "Northwind Traders", "Initech", "Umbrella Co"].map((client) => columns.map((column) => `${client} ${column.toLowerCase()}`)) } });
  const invoices = table(["Number", "Client", "Amount", "Due", "Status"]);
  const squeezed = designProblemsOf({ type: "Grid", props: { columns: 2 }, children: [card("Recent invoices", invoices), card("Top clients", table(["Client", "Billed"]))] });
  assert.match(squeezed, /the Table starting with "Number" has 5 columns in a Grid of 2 columns, which cuts its last columns off; give a Table of more than 3 columns the full width/);
  assert.doesNotMatch(squeezed, /starting with "Client"/);
  assert.equal(designProblemsOf(card("Recent invoices", invoices)), "");
});

test("Stat stacked in a column are pointed out, with the Grid to put them in", () => {
  const stat = (label, place) => ({ type: "Stat", props: { label, value: `$${place + 1},480` } });
  const page = (...children) => ({ type: "AppShell", props: { appName: "Due", nav: ["Home", "Invoices"] }, children: [{ type: "PageHeader", props: { title: "Home" } }, ...children] });
  const fourStats = ["Outstanding", "Overdue", "Pending", "Paid"].map(stat);
  assert.match(designProblemsOf(page(...fourStats)), /^4 Stat \("Outstanding", "Overdue", "Pending", "Paid"\) are stacked in a column, each as wide as the page; put them side by side in a Grid of 4 columns with \{"do": "replace", "id": "stat-1", "element": \{"type": "Grid", "props": \{"columns": 4\}, "children": \["stat-1", "stat-2", "stat-3", "stat-4"\]\}\}$/);
  assert.match(designProblemsOf(page({ type: "Stack", props: { direction: "vertical" }, children: fourStats.slice(0, 2) })), /^2 Stat \("Outstanding", "Overdue"\) are stacked in a column[^;]*; put them side by side in a Grid of 2 columns with \{[^\n]*\}$/);
  assert.equal(designProblemsOf(page({ type: "Grid", props: { columns: 4 }, children: fourStats })), "");
  assert.equal(designProblemsOf(page(fourStats[0], card("Recent invoices", text("None yet")))), "");
});

test("a page in an app frame with no PageHeader is pointed out, and a page with no frame isn't", () => {
  const withoutAHeader = { type: "AppShell", props: { appName: "Due", nav: ["Home", "Invoices"] }, children: [card("Recent invoices", text("None yet"))] };
  assert.equal(designProblemsOf(withoutAHeader), "the page has no PageHeader, so nothing says which page this is; make a PageHeader (title, description, action) the first child of the AppShell");
  assert.equal(designProblemsOf(card("Sign in", text("Welcome back"))), "");
});

test("an invented component that holds others is answered with Grid or Stack, not with a part that holds nothing", () => {
  const stat = (label) => ({ type: "Stat", props: { label, value: "4" } });
  const report = prepareSpec({ type: "Card", props: { title: "Today" }, children: [{ type: "StatGroup", props: { count: 2 }, children: [stat("Paid"), stat("Overdue")] }, { type: "Row", children: [stat("Sent"), stat("Draft")] }] }).notes.join("\n");
  assert.match(report, /"StatGroup" isn't a component, so it is shown as a plain column; use Grid to put what it holds side by side, or Stack for one under another$/m);
  assert.match(report, /"Row" isn't a component, so it is shown as a plain column; use Grid to put what it holds side by side, or Stack for one under another$/m);
});

test("an extra } after an element is ignored, and the answer says so and how a children list closes", () => {
  const spec =
    '{"type":"AppShell","props":{"appName":"Due","nav":["Home"]},"children":[{"type":"PageHeader","props":{"title":"Home"}},{"type":"Card","props":{"title":"Overdue"},"children":[{"type":"Text","props":{"text":"None"}}},{"type":"Card","props":{"title":"Paid"},"children":[{"type":"Text","props":{"text":"All"}}]}]}';
  const { notes, problems, design } = prepareSpec(spec);
  assert.deepEqual(problems, []);
  assert.ok(notes.includes("the spec's JSON had 1 extra } after an element, which was ignored, so the children list it was in stayed open and what follows is still inside it; a children list closes with ]}, and nothing comes after an element's props but children"), notes.join("\n"));
  assert.match(design.join("\n"), /the Card "Paid" \(card-2\) is inside the Card "Overdue" \(card-1\)/);
  const twice = spec.replace('"props":{"text":"All"}}]}', '"props":{"text":"All"}}},{"type":"Text","props":{"text":"More"}}]}');
  assert.match(prepareSpec(twice).notes.join("\n"), /had 2 extra } after elements, which were ignored, so the children lists they were in stayed open and what follows is still inside them; a children list closes with \]\}/);
});

test("three or more Tables with the same columns are pointed out, because the page says one thing several times", () => {
  const invoices = (title) => card(title, { type: "Table", props: { columns: ["Invoice", "Client", "Amount", "Status"], rows: ["Acme Ltd", "Globex", "Northwind Traders", "Initech", "Umbrella Co"].map((client, place) => [`INV-${1042 + place}`, client, `$${1200 + place * 150}`, place % 2 ? "Paid" : "Due"]) } });
  const page = (...children) => ({ type: "AppShell", props: { appName: "Due", nav: ["Home", "Invoices"] }, children: [{ type: "PageHeader", props: { title: "Home" } }, ...children] });
  assert.equal(
    designProblemsOf(page(invoices("Overdue"), invoices("Due this week"), invoices("Pending"))),
    '3 Tables ("Overdue", "Due this week", "Pending") have the same columns, so the page shows one kind of list three times; make them one Table with Tabs or a Status column to tell them apart, or keep only the one the page is for',
  );
  assert.equal(designProblemsOf(page(invoices("Overdue"), invoices("Recently paid"))), "");
});

test("a Table of more than 3 columns on a phone page is pointed out, because it scrolls sideways", () => {
  const habits = (...columns) => ({ type: "Table", props: { columns, rows: ["Morning pages", "Gratitude", "Meditation", "No phone", "Evening walk"].map((habit) => columns.map(() => habit)) } });
  const page = (navigation, table) => ({ type: "AppShell", props: { appName: "Rhythm", nav: ["Home", "Habits", "Stats"], navigation }, children: [{ type: "PageHeader", props: { title: "Home" } }, card("Today", table)] });
  assert.equal(
    designProblemsOf(page("tabs", habits("Habit", "Status", "Last done", "Streak", "Priority"))),
    'the Table starting with "Habit" has 5 columns on a phone page, so it scrolls sideways; keep its 3 most useful columns, or show its rows as a List',
  );
  assert.equal(designProblemsOf(page("sidebar", habits("Habit", "Status", "Last done", "Streak", "Priority"))), "");
  assert.equal(designProblemsOf(page("tabs", habits("Habit", "Status", "Streak"))), "");
});

test("two Stat that show the same value are pointed out, because the page says one thing twice", () => {
  const stat = (label, value) => ({ type: "Stat", props: { label, value } });
  const page = (...stats) => ({ type: "AppShell", props: { appName: "Rhythm", nav: ["Home", "Habits"] }, children: [{ type: "PageHeader", props: { title: "Home" } }, { type: "Grid", props: { columns: stats.length }, children: stats }] });
  assert.equal(
    designProblemsOf(page(stat("Weekly completion", "17 of 22"), stat("Current streak", "4 days"), stat("Completed this week", "17 of 22"))),
    'the Stat "Weekly completion" and the Stat "Completed this week" both show "17 of 22", so the page says one thing twice; keep "Weekly completion", and give "Completed this week" a number the page doesn\'t show yet',
  );
  assert.equal(designProblemsOf(page(stat("Open", "3"), stat("Due today", "3"))), "");
});

test("an app name that is a description with Flow, Hub, Pro, App or -ify on the end is pointed out", () => {
  const page = (appName) => ({ type: "AppShell", props: { appName, nav: ["Invoices", "Clients"] }, children: [{ type: "PageHeader", props: { title: "Invoices" } }] });
  for (const name of ["InvoiceFlow", "invoice-flow", "Invoice Hub", "PlumbPro", "Habitify"]) {
    assert.match(designProblemsOf(page(name)), new RegExp(`the name "${name}" is a description with [A-Za-z-]+ on the end, as most products of its kind have; give it one short word that hints at what it promises$`), name);
  }
  for (const name of ["Tally", "Due", "Streaklight", "Relay"]) assert.equal(designProblemsOf(page(name)), "", name);
});

test("an app name taken from an example in the instructions is pointed out, so a product doesn't end up with the example's name", () => {
  const page = (appName) => ({ type: "AppShell", props: { appName, nav: ["Invoices", "Clients"] }, children: [{ type: "PageHeader", props: { title: "Invoices" } }] });
  for (const name of ["Ledger", "ledger", "Kiln"]) {
    assert.match(designProblemsOf(page(name)), new RegExp(`the name "${name}" is the name in an example of these instructions; unless the user chose it, give the product one short word of its own that hints at what it promises$`), name);
  }
});

test("a prop used under its right name isn't also reported as ignored", () => {
  const { notes } = prepareSpec(card("Invoice", { type: "Badge", props: { label: "Paid", colour: "green" } }, { type: "Badge", props: { label: "Overdue" } }));
  assert.equal(notes.filter((note) => /Badge has no "label", so it was used as its "text"/.test(note)).length, 1, notes.join("\n"));
  assert.ok(notes.includes('Badge has no "colour", so it was ignored; it takes text and variant'), notes.join("\n"));
  assert.ok(!notes.some((note) => /"label"[^;]*ignored/.test(note)), notes.join("\n"));
});

test("props a component doesn't have are pointed out once per component, with the ones it takes", () => {
  const { notes } = prepareSpec({
    type: "Stack",
    props: {},
    children: [
      { type: "Alert", props: { title: "3 overdue invoices", description: "Total: $1,540", variant: "warning" } },
      { type: "Alert", props: { title: "Paid", description: "All settled" } },
      { type: "Button", props: { label: "Save changes" } },
    ],
  });
  const report = notes.join("\n");
  assert.match(report, /Alert has no "description" or "variant", so they were ignored; it takes title, message and type/);
  assert.equal(report.match(/Alert has no/g).length, 1);
  assert.doesNotMatch(report, /Button has no|Stack has no/);
});

test("a box in a box is pointed out: Stats in a Card, and a Card inside a Card", () => {
  const stat = (label) => ({ type: "Stat", props: { label, value: "4", change: "2 this week", trend: "flat" } });
  const threeStats = { type: "Grid", props: { columns: 3 }, children: ["Outstanding", "Overdue", "Due today"].map(stat) };
  const invoices = { type: "Table", props: { columns: ["Client", "Amount"], rows: ["Acme Ltd", "Globex", "Northwind Traders", "Initech", "Umbrella Co"].map((client, place) => [client, `$${1200 + place * 150}`]) } };
  assert.equal(designProblemsOf(card("Key numbers", threeStats)), 'the Card "Key numbers" (card-1) holds 3 Stat, and a Stat is a card already, which draws boxes inside a box; swap card-1 for a Stack with {"do": "replace", "id": "card-1", "element": {"type": "Stack"}}, which keeps what it holds');
  const framed = (...children) => ({ type: "AppShell", props: { appName: "Due", nav: ["Home", "Invoices"] }, children: [{ type: "PageHeader", props: { title: "Home" } }, ...children] });
  assert.equal(designProblemsOf(framed(card("Key numbers", threeStats))), 'the Card "Key numbers" (card-1) holds 3 Stat, and a Stat is a card already, which draws boxes inside a box; take card-1 away and keep what it holds with {"do": "unwrap", "id": "card-1"}');
  assert.equal(designProblemsOf(framed(card("Your progress", stat("Day streak"), stat("Longest streak"), stat("Completed")))), 'the Card "Your progress" (card-1) holds 3 Stat, and a Stat is a card already, which draws boxes inside a box; swap card-1 for a Grid with {"do": "replace", "id": "card-1", "element": {"type": "Grid", "props": {"columns": 3}}}, which keeps its Stat');
  assert.equal(designProblemsOf(framed(card("Key numbers", text("This week"), card("Due this week", invoices)))), 'the Card "Due this week" (card-2) is inside the Card "Key numbers" (card-1), which draws a box inside a box; move it out with {"do": "move", "id": "card-2", "after": "card-1"}');
  assert.equal(designProblemsOf(card("Key numbers", text("This week"), card("Due this week", invoices))), 'the Card "Key numbers" (card-1) is the whole page and holds the Card "Due this week", which draws a box inside a box; swap card-1 for a Stack with {"do": "replace", "id": "card-1", "element": {"type": "Stack"}}, which keeps what it holds');
  assert.equal(designProblemsOf({ type: "Stack", props: {}, children: [threeStats, card("Due this week", invoices)] }), "");
});

test("an invented component is answered with the nearest real one, and with the list of real ones once", () => {
  const { notes } = prepareSpec({ type: "StatsGrid", props: { columns: 3 }, children: [{ type: "ProgressBar", props: { label: "Weekly goal" } }, { type: "WeekBar", props: { label: "This week" } }, { type: "DateInput", props: { label: "Due" } }] });
  const report = notes.join("\n");
  assert.match(report, /"StatsGrid" isn't a component, so it is shown as a plain column; use Grid$/m);
  assert.match(report, /"ProgressBar" isn't a component, so it is shown as plain text; use Progress$/m);
  assert.match(report, /"DateInput" isn't a component, so it is shown as plain text; use Input$/m);
  assert.match(report, /"WeekBar" isn't a component, so it is shown as plain text; use Calendar$/m);
  const listOfComponents = notes.filter((note) => note.startsWith("these are the only components, general parts with none named after a product's own things: "));
  assert.equal(listOfComponents.length, 1);
  for (const name of componentNames) assert.ok(listOfComponents[0].includes(name), `the list leaves out ${name}`);
  assert.ok(notes.indexOf(listOfComponents[0]) < notes.findIndex((note) => note.includes("isn't a component")), "the list comes before the invented components");
});

test("the page example is only the frame, an AppShell and a PageHeader, so the model sees how an app frame is written and finds no sections to copy", () => {
  const description = toolDescription();
  const pageExamples = description.split("\n").filter((line) => line.includes("Page example: {"));
  assert.equal(pageExamples.length, 1);
  assert.match(pageExamples[0], /^Write every page of an app in this frame, with its sections after the PageHeader in the same children list\. Page example: \{/);
  assert.doesNotMatch(description, /Form example/);
  assert.match(description, /\n- Fields to fill in: [^\n]*\{"type":"Card"[^\n]*"type":"Input"[^\n]*"type":"Button"/);
  const page = JSON.parse(pageExamples[0].slice(pageExamples[0].indexOf("{")));
  assert.equal(page.type, "AppShell");
  assert.deepEqual(Object.keys(page.props).sort(), ["active", "appName", "nav", "navigation"]);
  assert.deepEqual(page.children.map((child) => child.type), ["PageHeader"]);
  assert.match(description, /\n- Structure: the root is an AppShell when the app has navigation, and its children are a PageHeader, then the sections/);
  assert.match(description, /\n- Navigation: choose the AppShell navigation from who uses the product/);
});

test("the tool description sends every change to change_mockup, so a page that was shown is not sent whole again", () => {
  const description = toolDescription();
  assert.doesNotMatch(description, /improved spec|whole updated spec/);
  assert.match(description, /or its screenshot looks wrong when you read it, fix them once with change_mockup\./);
  assert.match(description, /To change one, use change_mockup, which changes one element by its id and keeps the rest\./);
});

test("the tool says what a Stat's trend means, so good and bad news get the right colour", () => {
  assert.match(toolDescription(), /trend is the colour of change: up is good news \(green\), down is bad news \(red\), flat is neither/);
});

test("a Logo given no name is not named after its own id, and one inside an AppShell is reported as shown twice", () => {
  const signIn = prepareSpec({ type: "Card", props: { title: "Sign in", maxWidth: "sm", centered: true }, children: [{ type: "Logo", props: { size: "md" } }, { type: "Input", props: { label: "Email" } }] });
  const logo = Object.values(signIn.spec.elements).find((element) => element.type === "Logo");
  assert.equal(logo.props.name, null);
  assert.equal(Object.values(signIn.spec.elements).find((element) => element.type === "Input").props.name, "input-1");
  assert.doesNotMatch(signIn.design.join("\n"), /Logo/);
  const inAShell = prepareSpec({ type: "AppShell", props: { appName: "Ready", nav: ["Jobs", "Customers"], active: "Jobs" }, children: [{ type: "PageHeader", props: { title: "Jobs" } }, { type: "Logo", props: { size: "md" } }] });
  assert.ok(inAShell.design.includes("the Logo is inside an AppShell, which already shows the mark and the name beside its nav, so the page shows them twice; take the Logo out"), inAShell.design.join("\n"));
});

test("the tool's description has the model choose each section's component by what the section holds, so the product decides the page's structure and no whole page is there to copy", () => {
  const description = toolDescription();
  assert.match(description, /\nSections: put first what this product's people come to do, straight under the PageHeader\. Choose each section's component by what it holds/);
  assert.match(description, /\nSections: [^\n]*copy its form from the line, with this product's own content/);
  assert.match(description, /\n- Things to tick off \([^)]*\): \{"type":"List","props":\{"marker":"check"/);
  assert.match(description, /\n- Things that move through stages \([^)]*\): \{"type":"Board"[^\n]*one column per stage/);
  assert.match(description, /\n- What happens when \([^)]*\): \{"type":"Timeline"/);
  assert.match(description, /\n- Days \([^)]*\): \{"type":"Calendar"/);
  assert.match(description, /\n- People, messages or places to pick from: [^\n]*"marker":"avatar"/);
  assert.match(description, /\n- One number over time \([^)]*\): \{"type":"Chart"/);
  assert.match(description, /\n- Things with the same facts, to scan \([^)]*\): [^\n]*Table/);
  assert.match(description, /\n- Things chosen by looking \([^)]*\): [^\n]*Grid of 3 Cards/);
  assert.match(description, /\n- Numbers to watch \([^)]*\): [^\n]*Grid of 3 or 4 Stat/);
  assert.match(description, /\n- One goal with an end \([^)]*\): [^\n]*Progress[^\n]*max/);
  assert.match(description, /\n- Fields to fill in: /);
  assert.doesNotMatch(description, /Page recipes|\n- Dashboard: |\n- Doing \(/);
  assert.doesNotMatch(description, /show key numbers as Stat, 3 or 4 in a Grid/);
  assert.match(description, /A Table of more than 3 columns needs the full width/);
  assert.match(description, /\n- Progress\([^)]*\): Progress bar: value out of max, or out of 100 with no max/);
});

test("a field stretched across the page is pointed out, and a narrow card, a grid or a row is fine", () => {
  const field = (label) => ({ type: "Input", props: { label } });
  assert.match(designProblemsOf(card("Profile", field("Full name"), field("Email"))), /"Full name", "Email" stretch across the page.*Grid of 2 columns/);
  assert.equal(designProblemsOf({ type: "Card", props: { title: "Sign in", maxWidth: "sm" }, children: [field("Email")] }), "");
  assert.equal(designProblemsOf(card("Profile", { type: "Grid", props: { columns: 2 }, children: [field("Full name"), field("Email")] })), "");
  assert.equal(designProblemsOf({ type: "Stack", props: { direction: "horizontal" }, children: [field("Search"), field("Client")] }), "");
});

test("a number shown as plain text, a table with too few rows, a heading as page title and filler data are pointed out", () => {
  assert.match(designProblemsOf(card("Revenue", text("$5,000"), text("Up from last month"))), /the Card "Revenue" shows a number as plain text.*Stat/);
  const numberCards = designProblemsOf({ type: "Grid", props: { columns: 2 }, children: [card("Users", text("1,200")), card("Orders", text("300"))] });
  assert.equal(numberCards, 'the Cards "Users", "Orders" show a number as plain text; use a Stat (label, value, change, trend) in their place');
  assert.equal(designProblemsOf(card("Streak", text("3 of 5 days"))), "");
  assert.match(designProblemsOf({ type: "Table", props: { columns: ["Client", "Status"], rows: [["Acme Ltd", "Paid"], ["Globex", "Pending"]] } }), /Table has only 2 rows.*5 to 8/);
  assert.match(designProblemsOf({ type: "Stack", props: {}, children: [{ type: "Heading", props: { text: "Dashboard", level: "h1" } }] }), /"Dashboard" is a Heading.*PageHeader/);
  assert.match(designProblemsOf(card("Team", text("John Doe is the owner"))), /"John Doe".*realistic/);
});

test("a mockup that could not be shown gets no design advice", () => {
  assert.deepEqual(prepareSpec({ type: "Heading", props: {} }).design, []);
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

test("an element left open before the next one starts is answered with that slip and how an element ends", () => {
  const { notes } = prepareSpec('{"type":"Stack","props":{},"children":[{"type":"Select","props":{"label":"Status","options":["All","Open"]},{"type":"Input","props":{"label":"Client"}}]}');
  const report = notes.join("\n");
  assert.match(report, /broke after "[^\n]*Open\\"\]\}": the next element starts there, but the one before it was never closed\. An element with no children ends \}\}, and one with children ends \]\}, before the comma\./);
  assert.match(report, /everything after that was left out/);
  const otherBreak = prepareSpec('{"type":"Stack","props":{},"children":[{"type":"Heading","props":{"text":"Danger zone"}},{"type":"Card","props":{"title":"Delete"},":"maxWidth":"none"},{"type":"Text","props":{"text":"lost"}}]}');
  assert.doesNotMatch(otherBreak.notes.join("\n"), /never closed/);
});

test("quotes that start to carry extra backslashes are answered with that slip and how many there are", () => {
  const { notes } = prepareSpec(String.raw`{"type":"Stack","props":{},"children":[{"type":"Card","props":{"title":"Today's jobs"},\"children\":[{\"type\":\"Stat\",\"props\":{\"label\":\"Due today\",\"value\":\"5\"}}]}]}`);
  const report = notes.join("\n");
  assert.match(report, /broke after "[^\n]*jobs\\"\}": from there on, each quote has more backslashes in front of it than the quotes at the start of the spec \(16 quotes\)\. Write every quote of the spec exactly as its first ones are written\. So everything after that was left out$/m);
  assert.doesNotMatch(report, /send the whole spec again/);
  assert.doesNotMatch(report, /never closed/);
});

test("extra backslashes that start a little after the break are still named as the cause, not an element left open", () => {
  const { notes } = prepareSpec(
    String.raw`{"type": "AppShell", "props": {"appName": "Patch", "nav": ["Today", "Jobs"]}, "children": [{"type": "PageHeader", "props": {"title": "Today's Board"}}, {"type": "Card", "props": {"title": "Status Overview", "children": ["{\"type\": \"Stat\", \"props\": {\"label\": \"Today\", \"value\": \"4\"}}]}}, {"type": "Card", "props": {"title": "Today's Repairs\"}, \"children\": [{\"type\": \"Card\", \"props\": {"title": \"Repairs\"}, \"children\": [{\"type\": \"Timeline\", \"props\": {"items": [{\"time\": \"8:00\", \"title\": \"Front Brake Adjustment\"}]}}]}]}]}`,
  );
  const report = notes.join("\n");
  assert.match(report, /: from there on, each quote has more backslashes in front of it than the quotes at the start of the spec \(\d+ quotes\)\. Write every quote of the spec exactly as its first ones are written\. So everything after that was left out/);
  assert.doesNotMatch(report, /never closed/);
  const aQuotedWord = prepareSpec(String.raw`{"type":"Stack","props":{},"children":[{"type":"Card","props":{"title":"Status"}, {"type": "Text", "props": {"text": "Called \"urgent\" by the customer"}}]}`).notes.join("\n");
  assert.match(aQuotedWord, /never closed/);
  assert.doesNotMatch(aQuotedWord, /more backslashes/);
});

test("a spec that can't be read at all because its quotes carry extra backslashes is answered with that slip and where it starts", () => {
  const { problems } = prepareSpec(String.raw`{"type":"Stack","props":{},"children":[{"type":"Grid","props":{"columns":2},"children":[{"type":"Stat","props\":{\"label\":\"In progress\",\"value\":\"8\"}},{\"type\":\"Stat\",\"props\":{\"label\":\"Due today\",\"value\":\"5\"}}]},{"type":"Text","props":{"text":"Ready to collect"}}]}`);
  assert.deepEqual(problems, [
    String.raw`spec is not valid JSON: after "ns\":2},\"children\":[{\"type\":\"Stat\",\"props", each quote has more backslashes in front of it than the quotes at the start of the spec (23 quotes). Write every quote of the spec exactly as its first ones are written, and send the whole spec again`,
  ]);
  assert.deepEqual(prepareSpec('{"type" "Text","props":{"text":"She said \\"ready\\" twice"}}').problems, ["spec is not valid JSON, even after repairing brackets and trailing commas. Send it again as strict JSON"]);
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
  assert.deepEqual(prepareSpec({ type: "Heading", props: {} }).problems, ["the Heading has no text, so the page can't be shown; write it in its props: Heading(text: string; level?: h1|h2|h3|h4)"]);
  const { spec, problems } = prepareSpec({ type: "Table", props: { columns: ["Number", "Amount"], rows: [["INV-1042", 1200]] } });
  assert.deepEqual(problems, []);
  assert.deepEqual(spec.elements[spec.root].props.rows, [["INV-1042", "1200"]]);
});

test("a required text given under another name is used, with a note naming the right prop", () => {
  const { spec, problems, notes } = prepareSpec(
    card("Security", { type: "Badge", props: { label: "SSL encrypted", variant: "secondary" } }, { type: "Badge", props: { label: "Secure" } }, { type: "Heading", props: { title: "Sign in" } }, { type: "Button", props: { text: "Continue" } }),
  );
  assert.deepEqual(problems, []);
  const shown = Object.values(spec.elements);
  assert.deepEqual(shown.filter((element) => element.type === "Badge").map((element) => element.props.text), ["SSL encrypted", "Secure"]);
  assert.equal(shown.find((element) => element.type === "Heading").props.text, "Sign in");
  assert.equal(shown.find((element) => element.type === "Button").props.label, "Continue");
  assert.equal(notes.filter((note) => /Badge has no "label", so it was used as its "text"/.test(note)).length, 1, notes.join("\n"));
});

test("an element that still lacks a required prop is left out, and the rest of the page is shown", () => {
  const { spec, problems, notes } = prepareSpec(card("Profile", { type: "Heading", props: {} }, { type: "Input", props: { label: "Full name" } }));
  assert.deepEqual(problems, []);
  assert.deepEqual(Object.values(spec.elements).map((element) => element.type), ["Card", "Input"]);
  assert.equal(spec.elements[spec.root].children.length, 1);
  assert.match(notes.join("\n"), /Heading with no text was left out/);
});

test("an element with children that lacks a required prop is still a problem, said in words with how its props are written", () => {
  const { problems } = prepareSpec({ type: "AppShell", props: { appName: "Ledger" }, children: [{ type: "Heading", props: { text: "Invoices" } }] });
  assert.deepEqual(problems, ["the AppShell has no nav, so the page can't be shown; write it in its props: AppShell(appName: string; nav: string[]; active?: string; navigation?: sidebar|top|tabs). It draws the name and the nav itself, so no element is needed for them"]);
  const navFromElements = prepareSpec({ type: "AppShell", props: { navigation: "sidebar" }, children: [{ type: "Card", props: { title: "Shift" }, children: [{ type: "NavItem", props: { label: "Jobs" } }] }, { type: "PageHeader", props: { title: "Today's jobs" } }] });
  assert.deepEqual(navFromElements.problems, ["the AppShell has no appName and no nav, so the page can't be shown; write them in its props: AppShell(appName: string; nav: string[]; active?: string; navigation?: sidebar|top|tabs). It draws the name and the nav itself, so no element is needed for them"]);
  const wrongKind = prepareSpec({ type: "AppShell", props: { appName: "Shift", nav: "Jobs, Customers" }, children: [{ type: "PageHeader", props: { title: "Jobs" } }] });
  assert.match(wrongKind.problems.join("\n"), /appshell-1\.props\.nav/);
});

test("nav items written as objects are read by their label, and the answer says how nav is written", () => {
  const { spec, problems, notes } = prepareSpec({ type: "AppShell", props: { appName: "Shift", nav: [{ label: "Jobs", active: true }, { label: "Customers" }, { label: "Inventory" }] }, children: [{ type: "PageHeader", props: { title: "Jobs" } }] });
  assert.deepEqual(problems, []);
  assert.deepEqual(spec.elements[spec.root].props.nav, ["Jobs", "Customers", "Inventory"]);
  assert.equal(spec.elements[spec.root].props.active, "Jobs");
  assert.deepEqual(notes, ['AppShell nav items are words, so the label of each was used; write nav as ["Jobs","Customers","Inventory"] and the current page as "active": "Jobs"']);
});

test("a Card, a Stack or a Grid with nothing to show in it is pointed out by its id, because the page shows an empty box", () => {
  const page = (...children) => ({ type: "AppShell", props: { appName: "Racks", nav: ["Today", "Jobs"] }, children: [{ type: "PageHeader", props: { title: "Today" } }, ...children] });
  const emptyStack = { type: "Stack", props: {}, children: [] };
  const howToFill = (id) => `put what it holds into it, such as a List, a Board or a Table, with {"do": "add", "into": "${id}", "element": {…}}, or take it out`;
  assert.equal(designProblemsOf(page(card("Notes", text("Call Marcus")), card("Today's jobs", emptyStack))), `the Card "Today's jobs" (card-2) has nothing to show in it, so the page shows an empty box; ${howToFill("card-2")}`);
  assert.equal(designProblemsOf(page(card("Notes"))), `the Card "Notes" (card-1) has nothing to show in it, so the page shows an empty box; ${howToFill("card-1")}`);
  assert.equal(designProblemsOf(page(emptyStack, card("Notes", text("Call Marcus")))), `the Stack (stack-1) has nothing to show in it, so the page shows an empty box; ${howToFill("stack-1")}`);
  assert.equal(designProblemsOf(page(card("Notes", text("Call Marcus")))), "");
  assert.equal(designProblemsOf({ type: "Card", props: { title: "No jobs yet", description: "Jobs you add show up here.", maxWidth: "sm", centered: true } }), "");
});

const pageWithNoFrame = () => card("Today", { type: "PageHeader", props: { title: "Today", action: "Add job" } }, card("Today's jobs", text("3 repairs on the stand")));
const howToFrame = (id) => `the page has a PageHeader but no AppShell around it, so the app's name, logo and nav don't show; make an AppShell the root with {"do": "replace", "id": "${id}", "element": {"type": "AppShell", "props": {"appName": …, "nav": […], "active": …, "navigation": …}}}, which keeps what ${id} holds`;

test("a page with a PageHeader and no AppShell around it is pointed out with the change that frames it, because the brand doesn't show", () => {
  assert.ok(designProblemsOf(pageWithNoFrame()).split("\n").includes(howToFrame("card-1")), designProblemsOf(pageWithNoFrame()));
  const stackOfSections = { type: "Stack", props: {}, children: [{ type: "PageHeader", props: { title: "Today" } }, card("Today's jobs", text("3 repairs on the stand"))] };
  assert.equal(designProblemsOf(stackOfSections), howToFrame("stack-1"));
  assert.equal(designProblemsOf({ type: "AppShell", props: { appName: "Racks", nav: ["Today", "Jobs"] }, children: stackOfSections.children }), "");
  assert.equal(designProblemsOf(card("Sign in", text("Welcome back"))), "");
});

test("replace keeps what the element held when the new element gives no children, so one change puts a page in its frame", () =>
  withStudio(async (studio, directory) => {
    const shown = await studio.show("today", pageWithNoFrame(), "shop");
    assert.ok(shown.text.includes(`- ${howToFrame("card-1")}`), shown.text);
    const framed = await studio.change("today", [{ do: "replace", id: "card-1", element: { type: "AppShell", props: { appName: "Racks", nav: ["Today", "Jobs"], active: "Today" } } }], "shop");
    assert.equal(framed.isError, false, framed.text);
    assert.match(framed.text, /\nElements, by id: appshell-1 \[pageheader-1, card-1 "Today's jobs" \[text-1\]\]\n/);
    assert.doesNotMatch(framed.text, /no AppShell/);
    const withItsOwn = await studio.change("today", [{ do: "replace", id: "card-1", element: card("Ready to collect", text("2 bikes"), text("Call Emma Wilson")) }], "shop");
    assert.match(withItsOwn.text, /\nElements, by id: appshell-1 \[pageheader-1, card-1 "Ready to collect" \[text-1, text-2\]\]\n/);
    const holdsNothing = await studio.change("today", [{ do: "replace", id: "card-1", element: { type: "List", props: { items: [{ title: "Emma Wilson" }, { title: "Lisa Park" }] } } }], "shop");
    assert.match(holdsNothing.text, /\nElements, by id: appshell-1 \[pageheader-1, list-1\]\n/);
    assert.deepEqual((await savedRootOf(directory, "shop", "today")).children.map((child) => child.type), ["PageHeader", "List"]);
  }));

test("a new element takes in the elements its children name by id, which is how a small model puts a box around what is there", () =>
  withStudio(async (studio, directory) => {
    const stat = (label, value) => ({ type: "Stat", props: { label, value } });
    const page = () => ({ type: "AppShell", props: { appName: "Streak", nav: ["Home", "Habits"] }, children: [{ type: "PageHeader", props: { title: "Today" } }, card("Your progress", stat("Day streak", "12 days"), stat("Longest streak", "47 days"), stat("Done this week", "24 of 30")), card("This week", text("Meditation on 5 of 7 days"))] });
    const inAGrid = /\nElements, by id: appshell-1 \[pageheader-1, grid-1 \[stat-1, stat-2, stat-3\], card-1 "This week" \[text-1\]\]\n/;
    await studio.show("home", page(), "shop");
    const removedThenTakenIn = await studio.change("home", [{ do: "remove", id: "card-1" }, { do: "add", element: { type: "Grid", props: { columns: 3 }, children: ["stat-1", "stat-2", "stat-3"] }, after: "pageheader-1" }], "shop");
    assert.equal(removedThenTakenIn.isError, false, removedThenTakenIn.text);
    assert.match(removedThenTakenIn.text, inAGrid);
    assert.deepEqual((await savedRootOf(directory, "shop", "home")).children[1].children.map((child) => child.props.label), ["Day streak", "Longest streak", "Done this week"]);
    await studio.show("home", page(), "shop");
    const bareIdsInText = await studio.change("home", '[{"do": "replace", "id": "card-1", "element": {"type": "Grid", "props": {"columns": 3}, "children": [stat-1, stat-2, stat-3]}}]', "shop");
    assert.equal(bareIdsInText.isError, false, bareIdsInText.text);
    assert.match(bareIdsInText.text, inAGrid);
    await studio.show("home", page(), "shop");
    const takenInThenRemoved = await studio.change("home", [{ do: "add", element: { type: "Grid", props: { columns: 3 }, children: ["stat-1", "stat-2", "stat-3"] }, after: "pageheader-1" }, { do: "remove", id: "stat-1" }, { do: "remove", id: "stat-2" }, { do: "remove", id: "stat-3" }, { do: "remove", id: "card-1" }], "shop");
    assert.equal(takenInThenRemoved.isError, false, takenInThenRemoved.text);
    assert.match(takenInThenRemoved.text, inAGrid);
    await studio.show("home", page(), "shop");
    const before = await savedRootOf(directory, "shop", "home");
    const idsAsItems = await studio.change("home", '[{"do": "remove", "id": "card-1"}, {"do": "add", "element": {"type": "Grid", "props": {"columns": 3, "items": [stat-1, stat-2, stat-3]}}, "after": "pageheader-1"}]', "shop");
    assert.equal(idsAsItems.isError, true);
    assert.ok(idsAsItems.text.includes('\n- change 2: the Grid holds other elements in "children", not in "items"; write "children": ["stat-1","stat-2","stat-3"]\n'), idsAsItems.text);
    const unknownId = await studio.change("home", [{ do: "add", element: { type: "Grid", props: { columns: 2 }, children: ["stat-1", "stat-9"] }, after: "pageheader-1" }], "shop");
    assert.ok(unknownId.text.includes('\n- change 1: no element has the id "stat-9"\n'), unknownId.text);
    const aroundItsOwnPlace = await studio.change("home", [{ do: "add", element: { type: "Stack", props: {}, children: ["card-2"] }, after: "text-1" }], "shop");
    assert.ok(aroundItsOwnPlace.text.includes("\n- change 1: text-1 is inside card-2, which the new element takes in, so the new element can't go after it\n"), aroundItsOwnPlace.text);
    const outerAndInner = await studio.change("home", [{ do: "add", element: { type: "Stack", props: {}, children: ["card-1", "stat-1"] }, after: "pageheader-1" }], "shop");
    assert.ok(outerAndInner.text.includes("\n- change 1: stat-1 is inside card-1, and the new element names both; name only card-1\n"), outerAndInner.text);
    const theRoot = await studio.change("home", [{ do: "add", element: { type: "Stack", props: {}, children: ["appshell-1"] }, after: "pageheader-1" }], "shop");
    assert.ok(theRoot.text.includes("\n- change 1: appshell-1 is the root of the page, so it can't go into a new element\n"), theRoot.text);
    const intoWhatWasRemoved = await studio.change("home", [{ do: "remove", id: "card-2" }, { do: "add", element: text("Run on 3 of 7 days"), into: "card-2" }], "shop");
    assert.ok(intoWhatWasRemoved.text.includes("\n- change 2: card-2 was taken out by an earlier change\n"), intoWhatWasRemoved.text);
    assert.deepEqual(await savedRootOf(directory, "shop", "home"), before);
  }));

test("Stats stacked in a column come with the one change that puts them in a Grid where the first one is", () =>
  withStudio(async (studio) => {
    const stat = (label, value) => ({ type: "Stat", props: { label, value } });
    const shown = await studio.show("home", { type: "AppShell", props: { appName: "Streak", nav: ["Home", "Habits"] }, children: [{ type: "PageHeader", props: { title: "Today" } }, card("Today's habits", text("Morning pages")), stat("Day streak", "12 days"), stat("Longest streak", "47 days"), stat("Done this week", "24 of 30")] }, "shop");
    const [, change] = /\n- 3 Stat \("Day streak", "Longest streak", "Done this week"\) are stacked in a column, each as wide as the page; put them side by side in a Grid of 3 columns with (\{"do": "replace", "id": "stat-1", "element": \{"type": "Grid", "props": \{"columns": 3\}, "children": \["stat-1", "stat-2", "stat-3"\]\}\})\n/.exec(shown.text) ?? [];
    assert.ok(change, shown.text);
    const sideBySide = await studio.change("home", [JSON.parse(change)], "shop");
    assert.equal(sideBySide.isError, false, sideBySide.text);
    assert.match(sideBySide.text, /\nElements, by id: appshell-1 \[pageheader-1, card-1 "Today's habits" \[text-1\], grid-1 \[stat-1, stat-2, stat-3\]\]\n/);
    assert.doesNotMatch(sideBySide.text, /stacked in a column/);
  }));

test("unwrap takes a box away and leaves what it held in its place, which is the fix a box-in-a-box report gives", () =>
  withStudio(async (studio, directory) => {
    const board = { type: "Board", props: { columns: [{ title: "Waiting", items: [{ title: "Trek Domane" }] }, { title: "Ready", items: [{ title: "Specialized Roubaix" }] }] } };
    const page = { type: "AppShell", props: { appName: "Racks", nav: ["Today", "Jobs"] }, children: [{ type: "PageHeader", props: { title: "Today" } }, card("Jobs overview", board, card("Timeline", text("09:00 Brake pads changed")), card("Checklist", text("Call Emma Wilson")))] };
    const shown = await studio.show("today", page, "shop");
    assert.ok(shown.text.includes('take card-1 away and keep what it holds with {"do": "unwrap", "id": "card-1"}'), shown.text);
    const before = await savedRootOf(directory, "shop", "today");
    const refused = await studio.change("today", [{ do: "remove", id: "card-1" }, { do: "move", id: "card-2", after: "pageheader-1" }], "shop");
    assert.equal(refused.isError, true);
    assert.ok(refused.text.includes('\n- change 2: card-2 was taken out by change 1, which removed card-1 with what it holds; to take card-1 away and keep what it holds, use {"do": "unwrap", "id": "card-1"}\n'), refused.text);
    assert.deepEqual(await savedRootOf(directory, "shop", "today"), before);
    const unwrapped = await studio.change("today", [{ do: "unwrap", id: "card-1" }], "shop");
    assert.equal(unwrapped.isError, false, unwrapped.text);
    assert.match(unwrapped.text, /\nElements, by id: appshell-1 \[pageheader-1, board-1, card-1 "Timeline" \[text-1\], card-2 "Checklist" \[text-2\]\]\n/);
    assert.doesNotMatch(unwrapped.text, /inside a box/);
    const root = await studio.change("today", [{ do: "unwrap", id: "appshell-1" }], "shop");
    assert.ok(root.text.includes("- change 1: appshell-1 is the root of the page, so it can't be unwrapped; change its props with set, or swap it with replace, which keeps what it holds"), root.text);
  }));

test("the change tool says that a replacement keeps what the element held", () => {
  assert.match(changeToolDescription(), /, \{"do": "unwrap", "id": …\} takes an element away and leaves what it holds in its place, /);
  assert.match(changeToolDescription(), /\nA new element may name elements that are on the page as its children, by id, which moves them into it: \{"do": "add", "element": \{"type": "Grid", "props": \{"columns": 3\}, "children": \["stat-1", "stat-2", "stat-3"\]\}, "after": "pageheader-1"\}\.\n/);
  assert.match(changeToolDescription(), /\{"do": "replace", "id": …, "element": \{…\}\} swaps it for a new one, which keeps what the old one held when it has no children of its own, /);
});

test("an action written as a Button element is read as its label, and the answer says how it is written", () => {
  const { spec, problems, notes } = prepareSpec({ type: "AppShell", props: { appName: "Patch", nav: ["Today", "Jobs"] }, children: [{ type: "PageHeader", props: { title: "Today's board", action: { type: "Button", props: { variant: "primary", label: "New job" } } } }] });
  assert.deepEqual(problems, []);
  assert.deepEqual(notes, ['PageHeader "action" is words, not an element, so its label "New job" was used; write "action": "New job"']);
  assert.equal(Object.values(spec.elements).find((element) => element.type === "PageHeader").props.action, "New job");
});

test("children written inside props as quoted text are read as elements and moved out, and the answer says how to write them", () => {
  const quotedStats = '{"type": "Stat", "props": {"label": "Today", "value": "4 repairs"}}, {"type": "Stat", "props": {"label": "Ready", "value": "2 bikes"}}, {"type": "Stat", "props": {"label": "Backorder", "value": "1 job"}}]}}';
  const { spec, problems, notes } = prepareSpec({ type: "AppShell", props: { appName: "Patch", nav: ["Today", "Jobs"] }, children: [{ type: "PageHeader", props: { title: "Today's board" } }, { type: "Card", props: { title: "Status overview", children: [quotedStats] } }] });
  assert.deepEqual(problems, []);
  assert.deepEqual(notes, ['the Card "Status overview" had "children" inside its props as quoted text, so they were read as elements and moved out; write them after props with no quotes around them, as in {"type":…,"props":{…},"children":[{…},{…}]}']);
  const overview = Object.values(spec.elements).find((element) => element.type === "Card");
  assert.deepEqual(overview.children.map((child) => spec.elements[child].props.label), ["Today", "Ready", "Backorder"]);
  assert.equal("children" in overview.props, false);
});

test("a List or a Timeline of one or two rows is pointed out by its id, like a Table, because it reads as a stub", () => {
  const page = (...children) => ({ type: "AppShell", props: { appName: "Patch", nav: ["Today", "Jobs"] }, children: [{ type: "PageHeader", props: { title: "Today" } }, ...children] });
  const list = (...titles) => ({ type: "List", props: { items: titles.map((title) => ({ title })) } });
  const timeline = (...titles) => ({ type: "Timeline", props: { items: titles.map((title, place) => ({ time: `${8 + place}:00`, title })) } });
  assert.equal(designProblemsOf(page(card("Ready", list("Trek Domane")))), "the List (list-1) has only 1 row; show 5 to 8 realistic rows");
  assert.equal(designProblemsOf(page(card("Today", timeline("Front brake", "Chain")))), "the Timeline (timeline-1) has only 2 moments; show 4 or more");
  assert.equal(designProblemsOf(page(card("Ready", list("Trek Domane", "Brompton C Line", "Canyon Aeroad")), card("Today", timeline("Front brake", "Chain", "Wheel true")))), "");
});

test("a title written beside the props of a List, in a Card with no title, is pointed out with the change that gives the Card that title", () => {
  const habits = { type: "List", props: { marker: "check", items: ["Meditate", "Journal", "Read", "Stretch", "Walk"].map((title) => ({ title })) }, title: "Today's habits" };
  const page = (...children) => ({ type: "AppShell", props: { appName: "Streak", nav: ["Home", "Habits"] }, children: [{ type: "PageHeader", props: { title: "Today" } }, ...children] });
  assert.equal(designProblemsOf(page({ type: "Card", children: [habits] })), 'the List in the Card (card-1) has "title" beside its props, and a List takes no title, so the Card has none; give the Card that title with {"do": "set", "id": "card-1", "props": {"title": "Today\'s habits"}}');
  assert.equal(designProblemsOf(page(card("Today", habits))), "");
});

test("a change that leaves the page as it was says so, instead of saying that a change was made", () =>
  withStudio(async (studio) => {
    await studio.show("jobs", jobsPage(), "shop");
    const moved = await studio.change("jobs", [{ do: "move", id: "grid-1", after: "pageheader-1" }], "shop");
    assert.equal(moved.isError, false, moved.text);
    assert.match(moved.text, /^Nothing changed in "jobs": the page was already as this change says, so what is listed below is the same as before\.\nShowing "jobs" at /);
    assert.doesNotMatch(moved.text, /change made|already had/);
  }));

test("every snippet beside a kind of section is a spec the tool accepts as it is written, so what the model copies is right", () => {
  const snippets = toolDescription().split("\n").filter((line) => line.startsWith("- ") && line.includes('{"type":')).map((line) => line.slice(line.indexOf('{"type":'), line.lastIndexOf("}") + 1));
  assert.ok(snippets.length >= 8, `only ${snippets.length} snippets`);
  for (const snippet of snippets) {
    const { problems, notes, design } = prepareSpec(JSON.parse(snippet));
    assert.deepEqual([...problems, ...notes, ...design], [], snippet);
  }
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
    assert.deepEqual(JSON.parse(savedText), { theme: "neutral", look: "classic", root: { type: "Card", props: { title: "Settings" }, children: [{ type: "Button", props: { label: "Save" } }] } });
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

test("a mockup whose spec was cut short says so in its first line, and isn't called done", () =>
  withStudio(async (studio) => {
    const cut = await studio.show("board", String.raw`{"type":"Stack","props":{},"children":[{"type":"Card","props":{"title":"Today's jobs"},\"children\":[{\"type\":\"Stat\",\"props\":{\"label\":\"Due today\",\"value\":\"5\"}}]}]}`, "shop");
    assert.equal(cut.isError, false, cut.text);
    assert.match(cut.text, /^Showing only the first part of "board" at \S+\/#shop\/board: the rest of its spec could not be read and was left out, so this mockup is not done\. Next, call change_mockup to add the section that comes after card-1, then once more for each section after that: \{"name": "board", "changes": \[\{"do": "add", "after": "card-1", "element": \{…\}\}\]\}\n/);
    assert.doesNotMatch(cut.text.split("\n")[0], /saved|\.json/);
    const cutAtOnce = await studio.show("empty", String.raw`{"type":"AppShell","props":{"appName":"Racks","nav":["Today","Jobs"]},\"children\":[{\"type\":\"PageHeader\",\"props\":{\"title\":\"Today\"}}]}`, "shop");
    assert.match(cutAtOnce.text, /Next, call change_mockup to add its first section, then once more for each section after that: \{"name": "empty", "changes": \[\{"do": "add", "into": "appshell-1", "element": \{…\}\}\]\}\n/);
    assert.doesNotMatch(cut.text, /this mockup is done|Give the user this link exactly as written/);
    const whole = await studio.show("board", { type: "Stack", props: {}, children: [{ type: "Heading", props: { text: "Today" } }] }, "shop");
    assert.match(whole.text, /^Showing "board" at \S+ \(saved to [^)]+\)\. Give the user this link exactly as written\.\n/);
  }));

test("the viewer still shows a mockup saved by an older version, with every prop filled in", () =>
  withStudio(async (studio, directory) => {
    await mkdir(join(directory, "mockups", "shop"), { recursive: true });
    await writeFile(join(directory, "mockups", "shop", "old.json"), JSON.stringify(prepareSpec(settingsPage).spec, null, 2));
    const served = await (await fetch(`${studio.url}/mockups/shop/old.json`)).json();
    assert.deepEqual(served, { ...prepareSpec(settingsPage).spec, theme: "neutral", look: "classic" });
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

test("a mockup keeps its look, and a mockup without one takes the project's", () =>
  withStudio(async (studio, directory) => {
    await studio.show("home", settingsPage, "shop", "blue", "friendly");
    assert.equal((await savedMockup(directory, "shop", "home")).look, "friendly");
    await studio.show("about", settingsPage, "shop");
    const about = await savedMockup(directory, "shop", "about");
    assert.deepEqual([about.theme, about.look], ["blue", "friendly"]);
    await studio.show("other", settingsPage, "blog", undefined, "no-such-look");
    assert.equal((await savedMockup(directory, "blog", "other")).look, "classic");
    const served = await (await fetch(`${studio.url}/mockups/shop/home.json`)).json();
    assert.equal(served.look, "friendly");
  }));

const hasBrowser = browserPath() !== null;

test("showing a mockup saves a screenshot and reports layout problems in words", { skip: !hasBrowser && "no Chrome-family browser installed" }, () =>
  withStudio(async (studio, directory) => {
    const fine = await studio.show("fine", settingsPage, "shop");
    assert.match(fine.text, /Layout check: no problems/);
    const screenshotPath = join(directory, "mockups", "shop", "fine.png");
    assert.ok(fine.text.includes(screenshotPath), fine.text);
    assert.match(fine.text, /Screenshot: [^\n]*If it looks wrong, fix it once with change_mockup\. If it looks right, this mockup is done: give the user its links, and make no other page unless they asked for one\./);
    assert.equal((await readFile(screenshotPath)).subarray(1, 4).toString(), "PNG");
    const list = await (await fetch(`${studio.url}/mockups`)).json();
    assert.deepEqual(list.map(({ name }) => name), ["fine"]);
    const tooWide = await studio.show("wide", { type: "Heading", props: { text: "Supercalifragilisticexpialidocious".repeat(3) } }, "shop");
    assert.equal(tooWide.isError, false);
    assert.match(tooWide.text, /phone width: the part showing "Supercali.*spills out/);
  }));

const jobsPage = () => ({
  type: "AppShell",
  props: { appName: "Ready", nav: ["Jobs", "Customers"], active: "Jobs" },
  children: [
    { type: "PageHeader", props: { title: "Jobs" } },
    { type: "Grid", props: { columns: 3 }, children: [["Repairing", "4 bikes"], ["Ready", "2 bikes"], ["Overdue", "1 job"]].map(([label, value]) => ({ type: "Stat", props: { label, value } })) },
    card("In progress", { type: "Table", props: { columns: ["Customer", "Bike"], rows: [["Emma Wilson", "Canyon Aeroad"]] } }),
  ],
});
const savedRootOf = async (directory, project, name) => JSON.parse(await readFile(join(directory, "mockups", project, `${name}.json`), "utf8")).root;

test("show_mockup lists the page's elements by id, and change_mockup changes the ones named and leaves the rest as it was", () =>
  withStudio(async (studio, directory) => {
    const shown = await studio.show("jobs", jobsPage(), "shop");
    assert.match(shown.text, /\nElements, by id: appshell-1 \[pageheader-1, grid-1 \[stat-1, stat-2, stat-3\], card-1 "In progress" \[table-1\]\]\n/);
    assert.match(shown.text, /\nDesign problems to fix, once, with change_mockup:\n- the Table has only 1 row/);
    const fiveRows = [["Emma Wilson", "Canyon Aeroad"], ["Lisa Park", "Colnago C38"], ["Dave O'Brien", "Giant Advanced"], ["Thomas Chen", "Trek Domane"], ["Marcus Reid", "Specialized Roubaix"]];
    const changed = await studio.change("jobs", [
      { do: "set", id: "table-1", props: { rows: fiveRows, caption: null } },
      { do: "remove", id: "stat-3" },
      { do: "add", element: { type: "Stat", props: { label: "Waiting on parts", value: "3 bikes" } }, into: "grid-1" },
      { do: "add", element: card("Ready to collect", text("Two bikes are ready")), after: "card-1" },
      { do: "replace", id: "pageheader-1", element: { type: "PageHeader", props: { title: "Today's jobs", action: "New job" } } },
      { do: "move", id: "grid-1", after: "card-1" },
    ], "shop");
    assert.equal(changed.isError, false, changed.text);
    assert.match(changed.text, /^Changed "jobs": 6 changes made\. Showing "jobs" at /);
    assert.doesNotMatch(changed.text, /only 1 row/);
    assert.match(changed.text, /\nElements, by id: appshell-1 \[pageheader-1, card-1 "In progress" \[table-1\], grid-1 \[stat-1, stat-2, stat-3\], card-2 "Ready to collect" \[text-1\]\]\n/);
    const root = await savedRootOf(directory, "shop", "jobs");
    assert.deepEqual(root.props, { appName: "Ready", nav: ["Jobs", "Customers"], active: "Jobs" });
    assert.deepEqual(root.children.map((child) => child.props.title ?? child.type), ["Today's jobs", "In progress", "Grid", "Ready to collect"]);
    assert.deepEqual(root.children[1].children[0].props, { columns: ["Customer", "Bike"], rows: fiveRows });
    assert.deepEqual(root.children[2].children.map((stat) => stat.props.label), ["Repairing", "Ready", "Waiting on parts"]);
  }));

test("change_mockup takes an element as a JSON string too, and changes nothing when a change can't be made, saying why", () =>
  withStudio(async (studio, directory) => {
    await studio.show("jobs", jobsPage(), "shop");
    const before = await savedRootOf(directory, "shop", "jobs");
    const refused = await studio.change("jobs", [{ do: "remove", id: "stat-3" }, { do: "set", id: "card-9", props: { title: "Done" } }, { do: "add", element: card("Notes") }, { do: "paint", id: "card-1" }, { do: "remove", id: "appshell-1" }], "shop");
    assert.equal(refused.isError, true);
    assert.match(refused.text, /^Nothing was changed in "jobs"\. Fix these and call change_mockup again:\n/);
    assert.ok(refused.text.includes('- change 2: no element has the id "card-9"'), refused.text);
    assert.ok(refused.text.includes('- change 3: add needs "after" or "into", the id of the element it comes after or goes into'), refused.text);
    assert.ok(refused.text.includes('- change 4: "do" is "paint", which is not one of set, remove, unwrap, replace, add or move'), refused.text);
    assert.ok(refused.text.includes("- change 5: appshell-1 is the root of the page, so it can't be removed; change its props with set"), refused.text);
    assert.match(refused.text, /\nElements, by id: appshell-1 \[pageheader-1, grid-1 \[stat-1, stat-2, stat-3\], card-1 "In progress" \[table-1\]\]$/);
    assert.deepEqual(await savedRootOf(directory, "shop", "jobs"), before);
    const asText = await studio.change("jobs", [{ do: "add", element: '{"type":"Card","props":{"title":"Notes"},"children":[{"type":"Text","props":{"text":"Call Marcus"}}]}', after: "card-1" }], "shop");
    assert.equal(asText.isError, false, asText.text);
    assert.match(asText.text, /^Changed "jobs": 1 change made\. Showing "jobs" at /);
    assert.equal((await savedRootOf(directory, "shop", "jobs")).children[3].children[0].props.text, "Call Marcus");
    const missing = await studio.change("orders", [{ do: "remove", id: "card-1" }], "shop");
    assert.equal(missing.isError, true);
    assert.equal(missing.text, 'There is no mockup "orders" in project "shop" to change: show it first with show_mockup. Mockups in project "shop": jobs');
    const noChanges = await studio.change("jobs", [], "shop");
    assert.match(noChanges.text, /^Nothing was changed in "jobs"\. Fix these and call change_mockup again:\n- changes must be a list of at least one change, such as \{"do": "set", "id": "card-1", "props": \{"title": "Today"\}\}/);
  }));

test("changes sent as a JSON string, the way a spec is sent, are read as the list they hold", () =>
  withStudio(async (studio, directory) => {
    await studio.show("jobs", jobsPage(), "shop");
    const asText = await studio.change("jobs", '[{"do": "set", "id": "card-1", "props": {"title": "On the stand"}}, {"do": "remove", "id": "stat-3"}]', "shop");
    assert.equal(asText.isError, false, asText.text);
    assert.match(asText.text, /^Changed "jobs": 2 changes made\. Showing "jobs" at /);
    const saved = await savedRootOf(directory, "shop", "jobs");
    assert.equal(saved.children[2].props.title, "On the stand");
    assert.equal(saved.children[1].children.length, 2);
    const oneChange = await studio.change("jobs", '{"do": "set", "id": "card-1", "props": {"title": "In progress"}}', "shop");
    assert.match(oneChange.text, /^Changed "jobs": 1 change made\. /);
    const notJson = await studio.change("jobs", "make the title bigger", "shop");
    assert.equal(notJson.isError, true);
    assert.match(notJson.text, /^Nothing was changed in "jobs"\. Fix these and call change_mockup again:\n- changes must be a list of at least one change, such as \{"do": "set", "id": "card-1", "props": \{"title": "Today"\}\}/);
  }));

async function renderedPage(url) {
  const profile = await mkdtemp(join(tmpdir(), "mockup-test-browser-"));
  const { stdout } = await promisify(execFile)(browserPath(), ["--headless=new", "--no-first-run", `--user-data-dir=${profile}`, "--virtual-time-budget=6000", "--dump-dom", url], { maxBuffer: 16 * 1024 * 1024 });
  return stdout;
}

test("a thing on a Board shows its status as a badge", { skip: !hasBrowser && "no Chrome-family browser installed" }, () =>
  withStudio(async (studio) => {
    const board = { type: "Board", props: { columns: [{ title: "In shop", items: [{ title: "Brake adjustment", detail: "Sarah Jenkins", status: "in-progress" }] }, { title: "Ready", items: [{ title: "Pedal reinstall", status: "Completed" }] }] } };
    const shown = await studio.show("today", { type: "AppShell", props: { appName: "Racks", nav: ["Today", "Jobs"] }, children: [{ type: "PageHeader", props: { title: "Today" } }, board] }, "shop");
    assert.doesNotMatch(shown.text, /Repaired|problems to fix/);
    const page = await renderedPage(`${studio.url}/?frame=1#shop/today`);
    assert.match(page, /<span data-slot="badge" class="[^"]*text-warning[^"]*">in-progress<\/span>/);
    assert.match(page, /<span data-slot="badge" class="[^"]*text-success[^"]*">Completed<\/span>/);
  }));

test("a field shows the value it was given", { skip: !hasBrowser && "no Chrome-family browser installed" }, () =>
  withStudio(async (studio) => {
    const form = card("Profile", { type: "Input", props: { label: "Full name", value: "Maya Okafor" } }, { type: "Textarea", props: { label: "Invoice footer", value: "Thank you for your business" } });
    await studio.show("form", form, "shop");
    const page = await renderedPage(`${studio.url}/?frame=1#shop/form`);
    assert.match(page, /value="Maya Okafor"/);
    assert.match(page, />Thank you for your business<\/textarea>/);
  }));

test("a Progress given a max is drawn as its share of that max, not as a percentage", { skip: !hasBrowser && "no Chrome-family browser installed" }, () =>
  withStudio(async (studio) => {
    await studio.show("streak", card("Today", { type: "Progress", props: { label: "3 of 8 habits done", value: 3, max: 8 } }), "shop");
    assert.match(await renderedPage(`${studio.url}/?frame=1#shop/streak`), /translateX\(-62\.5%\)/);
    await studio.show("streak", card("Today", { type: "Progress", props: { label: "40% of the week", value: 40 } }), "shop");
    assert.match(await renderedPage(`${studio.url}/?frame=1#shop/streak`), /translateX\(-60%\)/);
  }));

test("a mockup is drawn in its look, and the viewer can try another", { skip: !hasBrowser && "no Chrome-family browser installed" }, () =>
  withStudio(async (studio) => {
    await studio.show("home", settingsPage, "shop", "blue", "friendly");
    assert.match(await renderedPage(`${studio.url}/?frame=1#shop/home`), /<html[^>]*data-look="friendly"/);
    assert.match(await renderedPage(`${studio.url}/?frame=1&look=bold#shop/home`), /<html[^>]*data-look="bold"/);
    assert.match(await renderedPage(`${studio.url}/#shop/home`), /aria-label="Look"/);
  }));

const habitsIn = (navigation) => ({
  type: "AppShell",
  props: { appName: "Tally", nav: ["Today", "Habits", "Progress", "Friends", "Settings"], active: "Habits", ...(navigation && { navigation }) },
  children: [{ type: "PageHeader", props: { title: "Habits", description: "5 habits, 3 done today" } }, card("Today", text("Drink water"))],
});

test("the app frame puts its navigation in a sidebar, a top bar or phone tabs, and each fits and passes the accessibility check", { skip: !hasBrowser && "no Chrome-family browser installed" }, () =>
  withStudio(async (studio) => {
    for (const navigation of ["sidebar", "top", "tabs"]) {
      const result = await studio.show(`habits-${navigation}`, habitsIn(navigation), "tally");
      assert.match(result.text, /Layout check: no problems/, navigation);
      assert.match(result.text, /Accessibility check: no problems/, navigation);
      assert.match(await renderedPage(`${studio.url}/?frame=1#tally/habits-${navigation}`), new RegExp(`data-navigation="${navigation}"`));
    }
    await studio.show("habits", habitsIn(), "tally");
    assert.match(await renderedPage(`${studio.url}/?frame=1#tally/habits`), /data-navigation="sidebar"/);
  }));

test("a navigation the app frame doesn't have is left out and reported", () => {
  const { notes } = prepareSpec(habitsIn("drawer"));
  assert.match(notes.join("\n"), /navigation: Invalid option: expected one of "sidebar"\|"top"\|"tabs", so it was left out/);
});

test("the tool description says which navigation suits which product", () => {
  const description = toolDescription();
  assert.match(description, /- AppShell\([^)]*navigation\?: sidebar\|top\|tabs/);
  assert.match(description, /\n- Navigation: [^\n]*sidebar[^\n]*top[^\n]*tabs/);
});

test("a column of sections fills the width instead of squashing its cards", { skip: !hasBrowser && "no Chrome-family browser installed" }, () =>
  withStudio(async (studio) => {
    const stats = ["Outstanding", "Overdue", "Paid this month", "Drafts"].map((title) => ({ type: "Card", props: { title, description: "$12,480" } }));
    const result = await studio.show("stats", { type: "Stack", props: {}, children: [{ type: "Grid", props: { columns: 4 }, children: stats }] }, "shop");
    assert.match(result.text, /Layout check: no problems/);
  }));

test("showing a mockup also gives a link to it as a full-window prototype", () =>
  withStudio(async (studio) => {
    const result = await studio.show("Settings Page", settingsPage, "Invoicing App");
    assert.ok(result.text.includes(`${studio.url}/?prototype=1#invoicing-app/settings-page`), result.text);
  }));

test("a nav item or button opens the mockup named after it in the same project", () => {
  const mockups = [{ project: "shop", name: "page-new-invoice" }, { project: "shop", name: "clients" }, { project: "blog", name: "page-posts" }];
  assert.equal(pageOpenedBy(" New invoice ", "shop", mockups)?.name, "page-new-invoice");
  assert.equal(pageOpenedBy("Clients", "shop", mockups)?.name, "clients");
  assert.equal(pageOpenedBy("Posts", "shop", mockups), undefined);
  assert.equal(pageOpenedBy("", "shop", mockups), undefined);
});

async function until(find) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const found = await find();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`never found: ${find}`);
}

async function clickThrough(steps) {
  const until = async (find) => {
    for (let attempt = 0; attempt < 200; attempt++) {
      const found = find();
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`never found: ${find}`);
  };
  const page = () => document.querySelector("iframe")?.contentDocument ?? document;
  const visited = [];
  for (const [label, wordsOnTheNextPage] of steps) {
    const control = await until(() => [...page().querySelectorAll("button, a")].find((candidate) => candidate.textContent.trim() === label));
    control.click();
    await until(() => page().body?.innerText.includes(wordsOnTheNextPage));
    visited.push(location.hash);
  }
  return { visited, isInsideTheViewer: document.querySelector("iframe") !== null, prototypeLink: document.querySelector('a[href*="prototype=1"]')?.getAttribute("href") ?? null };
}

async function clickedThrough(url, steps) {
  const profile = await mkdtemp(join(tmpdir(), "mockup-test-browser-"));
  const browser = spawn(browserPath(), ["--headless=new", "--no-first-run", `--user-data-dir=${profile}`, "--remote-debugging-port=0", url], { stdio: ["ignore", "ignore", "pipe"] });
  try {
    const debuggerAddress = await new Promise((resolve, reject) => {
      let log = "";
      browser.stderr.on("data", (chunk) => {
        log += chunk;
        const address = /DevTools listening on (ws:\S+)/.exec(log)?.[1];
        if (address) resolve(address);
      });
      browser.once("exit", () => reject(new Error(`the browser stopped: ${log}`)));
    });
    const socket = new WebSocket(debuggerAddress);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve);
      socket.addEventListener("error", reject);
    });
    let lastId = 0;
    const ask = (method, params, sessionId) =>
      new Promise((resolve, reject) => {
        const id = ++lastId;
        const onMessage = ({ data }) => {
          const message = JSON.parse(data);
          if (message.id !== id) return;
          socket.removeEventListener("message", onMessage);
          if (message.error) reject(new Error(message.error.message));
          else resolve(message.result);
        };
        socket.addEventListener("message", onMessage);
        socket.send(JSON.stringify({ id, method, params, sessionId }));
      });
    const tab = await until(async () => (await ask("Target.getTargets")).targetInfos.find(({ type }) => type === "page"));
    const { sessionId } = await ask("Target.attachToTarget", { targetId: tab.targetId, flatten: true });
    const evaluate = (expression) => ask("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    await until(async () => (await evaluate("document.readyState === 'complete' && location.href").catch(() => null))?.result.value === url);
    const { result, exceptionDetails } = await evaluate(`(${clickThrough})(${JSON.stringify(steps)})`);
    assert.equal(exceptionDetails, undefined, JSON.stringify(exceptionDetails));
    return result.value;
  } finally {
    browser.kill("SIGKILL");
  }
}

const appPage = (active, title, action) => ({ type: "AppShell", props: { appName: "Ledger", nav: ["Invoices", "Clients"], active }, children: [{ type: "PageHeader", props: { title, action } }] });
const canClick = hasBrowser && typeof WebSocket === "function";

test("in the prototype and in the viewer, clicking a nav item or button opens the page named after it", { skip: !canClick && "no Chrome-family browser installed, or Node.js older than 22" }, () =>
  withStudio(async (studio, directory) => {
    const pages = { "page-invoices": appPage("Invoices", "All invoices", "New invoice"), "page-clients": appPage("Clients", "All clients"), "page-new-invoice": card("Invoice details", button("Invoices")) };
    await mkdir(join(directory, "mockups", "shop"), { recursive: true });
    for (const [name, page] of Object.entries(pages)) await writeFile(join(directory, "mockups", "shop", `${name}.json`), JSON.stringify(page));
    const steps = [["Clients", "All clients"], ["Invoices", "All invoices"], ["New invoice", "Invoice details"], ["Invoices", "All invoices"]];
    const visited = ["#shop/page-clients", "#shop/page-invoices", "#shop/page-new-invoice", "#shop/page-invoices"];
    assert.deepEqual(await clickedThrough(`${studio.url}/?prototype=1#shop/page-invoices`, steps), { visited, isInsideTheViewer: false, prototypeLink: null });
    const viewer = await clickedThrough(`${studio.url}/#shop/page-invoices`, steps);
    assert.deepEqual(viewer.visited, visited);
    assert.equal(viewer.isInsideTheViewer, true);
    assert.match(viewer.prototypeLink, /^\/\?prototype=1.*#shop\/page-invoices$/);
  }));

test("showing a mockup reports its design problems with the link, and says nothing when there are none", () =>
  withStudio(async (studio) => {
    const uneven = await studio.show("uneven", { type: "Grid", props: { columns: 3 }, children: ["Users", "Revenue", "Orders", "Refunds"].map((title) => card(title, text("12 this week"))) }, "shop");
    assert.equal(uneven.isError, false, uneven.text);
    assert.match(uneven.text, /Design problems to fix, once, with change_mockup:\n- the Grid starting with "Users" has 4 items in 3 columns/);
    assert.doesNotMatch((await studio.show("tidy", settingsPage, "shop")).text, /Design problems/);
  }));

test("a mockup without a project goes in the session folder's project", () =>
  withStudio(async (studio, directory) => {
    await studio.show("home", settingsPage);
    await lstat(join(directory, "mockups", "my-app", "home.json"));
  }));

test("the result's prototype line doesn't invite pages the user never asked for", () =>
  withStudio(async (studio) => {
    const result = await studio.show("home", settingsPage, "shop");
    assert.match(result.text, /Prototype: [^\n]*page-<its label>[^\n]*Don't make those pages unless the user asked for them\./);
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

test("children given as one element in place of a list are shown, and the answer says how a list is written", () => {
  const { spec, notes, problems } = prepareSpec({ type: "Card", props: { title: "Today's jobs" }, children: { type: "Text", props: { text: "None yet" } } });
  assert.deepEqual(problems, []);
  assert.deepEqual(Object.values(spec.elements).map((element) => element.type), ["Card", "Text"]);
  assert.deepEqual(notes, ['the children of card-1 were one element, not a list, so it was put in a list; write "children":[{…}] with square brackets, even for one child']);
  const sentAsText = prepareSpec('{"type":"Card","props":{"title":"Today\'s jobs"},"children":{"type":"Text","props":{"text":"None yet"}}}');
  assert.deepEqual(Object.values(sentAsText.spec.elements).map((element) => element.type), ["Card", "Text"]);
  assert.deepEqual(sentAsText.notes, notes);
});

test("an active item that isn't one of the nav items is pointed out, because no item is then marked as the current page", () => {
  const page = (active) => ({ type: "AppShell", props: { appName: "Workbench", nav: ["Today's board", "Jobs", "Customers"], active }, children: [{ type: "PageHeader", props: { title: "Today's board" } }] });
  assert.equal(designProblemsOf(page("today-board")), 'active "today-board" is not one of the nav items ("Today\'s board", "Jobs", "Customers"), so none is marked as the current page; write active exactly as one of them is written');
  assert.equal(designProblemsOf(page("Jobs")), "");
  assert.equal(designProblemsOf(page(undefined)), "");
});

test("children written inside props are shown, and the answer says to close props first", () => {
  const habits = { type: "Card", props: { title: "Today's habits", children: [{ type: "Text", props: { text: "Morning pages" } }, { type: "Text", props: { text: "Read for 15 min" } }] } };
  const { spec, notes, problems } = prepareSpec({ type: "Stack", props: {}, children: [habits] });
  assert.deepEqual(problems, []);
  assert.deepEqual(Object.values(spec.elements).map((element) => element.type), ["Stack", "Card", "Text", "Text"]);
  assert.deepEqual(notes, ['the Card "Today\'s habits" had "children" inside its props, so they were moved out; close props with } before "children", as in {"type":…,"props":{…},"children":[…]}']);
  const sentAsText = prepareSpec(JSON.stringify({ type: "Stack", props: {}, children: [habits] }));
  assert.deepEqual(Object.values(sentAsText.spec.elements).map((element) => element.type), ["Stack", "Card", "Text", "Text"]);
  assert.deepEqual(sentAsText.notes, notes);
  const textAsChildren = prepareSpec({ type: "Badge", props: { children: "Keep going!" } });
  assert.match(textAsChildren.notes.join("\n"), /Badge has no "children", so it was ignored/);
});

test("a spec cut short after an extra } was ignored is told about both slips, in the order they come", () => {
  const { notes } = prepareSpec('{"type":"Stack","props":{},"children":[{"type":"Card","props":{"title":"Today"},"children":[{"type":"Text","props":{"text":"None yet"}}}]},{"type":"Select","props":{"label":"Status","options":["All","Open"]},{"type":"Input","props":{"label":"Client"}}]}');
  assert.match(notes[0], /^the spec's JSON had 1 extra } after an element, which was ignored[^\n]*nothing comes after an element's props but children\. It then broke after "[^\n]*Open\\"\]\}": the next element starts there, but the one before it was never closed\./);
});

test("showing the spec a mockup already has says that nothing changed", () =>
  withStudio(async (studio) => {
    const board = { type: "Stack", props: {}, children: [{ type: "Heading", props: { text: "Today" } }] };
    const first = await studio.show("board", board, "shop");
    assert.match(first.text, /^Showing "board" at /);
    const again = await studio.show("board", board, "shop");
    assert.match(again.text, /^Nothing changed: this is the spec "board" already had, so what is listed below is the same as before\.\nShowing "board" at /);
    const changed = await studio.show("board", { ...board, children: [{ type: "Heading", props: { text: "Tomorrow" } }] }, "shop");
    assert.match(changed.text, /^Showing "board" at /);
  }));

test("elements put inside a component that can't hold any are pointed out, because they are not shown", () => {
  const stats = { type: "Stack", props: { direction: "horizontal" }, children: [{ type: "Stat", props: { label: "In progress", value: "8 jobs" } }, { type: "Stat", props: { label: "Ready to collect", value: "3 bikes" } }] };
  const page = (...children) => ({ type: "AppShell", props: { appName: "Racks", nav: ["Dashboard", "Jobs"] }, children });
  assert.equal(
    designProblemsOf(page({ type: "PageHeader", props: { title: "Today's repair board" }, children: [stats] })),
    'the PageHeader "Today\'s repair board" can\'t hold other elements, so the Stack in it is not shown; move it out, to come right after the PageHeader in the same children list',
  );
  assert.equal(
    designProblemsOf(page({ type: "PageHeader", props: { title: "Today's repair board" } }, { type: "Button", props: { label: "Add new job", variant: "secondary" }, children: [{ type: "Badge", props: { text: "Quick add" } }, { type: "Badge", props: { text: "New" } }] })),
    'the Button "Add new job" can\'t hold other elements, so the Badge and Badge in it are not shown; move them out, to come right after the Button in the same children list',
  );
  assert.equal(designProblemsOf(page({ type: "PageHeader", props: { title: "Today's repair board" } }, stats)), "");
});

test("a Table column that says the same thing in every row is pointed out, because it tells no row from another", () => {
  const bikes = [["Cannondale Synapse", "Emma Chen"], ["Trek Domane", "Tom Bradley"], ["Specialized Roubaix", "Sarah Miller"], ["Road Master", "John Davis"], ["Colnago C60", "Marco Rossi"]];
  const page = (jobOf) => ({ type: "AppShell", props: { appName: "Racks", nav: ["Dashboard", "Jobs"] }, children: [{ type: "PageHeader", props: { title: "Today" } }, card("Today's jobs", { type: "Table", props: { columns: ["Job", "Bike", "Customer"], rows: bikes.map((bike, place) => [jobOf(place), ...bike]) } })] });
  assert.equal(designProblemsOf(page(() => "2026-01-15")), 'the Table column "Job" says "2026-01-15" in all 5 rows, so it tells no row from another; give each row its own value, or leave the column out');
  assert.equal(designProblemsOf(page((place) => `#${1040 + place}`)), "");
});

const everyNewPart = () => ({
  type: "AppShell",
  props: { appName: "Racks", nav: ["Today", "Jobs", "Customers"], navigation: "top" },
  children: [
    { type: "PageHeader", props: { title: "Today", action: "New job" } },
    {
      type: "Board",
      props: {
        columns: [
          { title: "Waiting", items: [{ title: "Trek Domane", detail: "Brake bleed", meta: "Tom Bradley" }, { title: "Brompton C Line", detail: "Hub service" }] },
          { title: "On the stand", items: [{ title: "Cannondale Synapse", detail: "New chain and cassette", meta: "Emma Chen", status: "In progress" }] },
          { title: "Ready to collect", items: [{ title: "Specialized Roubaix", meta: "Sarah Miller" }] },
        ],
      },
    },
    card("Parts to order", { type: "List", props: { marker: "check", items: [{ title: "Shimano 105 chain", detail: "For the Synapse", meta: "£32", done: true }, { title: "Brake pads", status: "Pending" }, { title: "Bar tape" }] } }),
    card("Collections", { type: "Timeline", props: { items: [{ time: "10:30", title: "Sarah Miller", detail: "Specialized Roubaix", status: "Paid" }, { time: "14:00", title: "Marco Rossi" }, { time: "16:30", title: "Emma Chen" }] } }),
    card("This week", { type: "Calendar", props: { days: [{ label: "Mon", note: "6 jobs", state: "done" }, { label: "Tue", state: "missed" }, { label: "Wed", note: "4 jobs", state: "today" }, { label: "Thu" }, { label: "Fri" }, { label: "Sat" }, { label: "Sun" }] } }),
    card("Takings", { type: "Chart", props: { label: "Takings in pounds", labels: ["Mon", "Tue", "Wed"], values: [420, 380, 510] } }),
    card("Trend", { type: "Chart", props: { type: "line", labels: ["Sep", "Oct", "Nov"], values: [61, 74, 88] } }),
    card("Today's goal", { type: "Progress", props: { shape: "ring", value: 3, max: 8, label: "Jobs finished" } }),
  ],
});

test("the tool description offers the parts a small model keeps asking for: a List, a Timeline, a Calendar, a Board, a Chart and a ring", () => {
  const description = toolDescription();
  assert.match(description, /\n- List\(items: \{title: string, detail\?: string, meta\?: string, status\?: string, done\?: boolean\}\[\]; marker\?: none\|check\|avatar\|number\): /);
  assert.match(description, /\n- Timeline\(items: \{time: string, title: string, detail\?: string, status\?: string\}\[\]\): /);
  assert.match(description, /\n- Calendar\(days: \{label: string, note\?: string, state\?: done\|missed\|today\}\[\]\): /);
  assert.match(description, /\n- Board\(columns: \{title: string, items: \{title: string, detail\?: string, meta\?: string, status\?: string\}\[\]\}\[\]\): /);
  assert.match(description, /\n- Chart\(labels: string\[\]; values: number\[\]; type\?: bar\|line; label\?: string\): /);
  assert.match(description, /\n- Progress\([^)]*shape\?: bar\|ring\): [^\n]*shape ring draws a ring with the number inside/);
  assert.match(description, /\n- Tabs\(tabs: \{label: string, value: string\}\[\]/);
});

test("a page built from the new parts is accepted as it is written", () => {
  const { problems, notes, design } = prepareSpec(everyNewPart());
  assert.deepEqual([...problems, ...notes, ...design], []);
});

test("a part with a slip inside one of its items says where the slip is, and only what can't be shown is left out", () => {
  const page = (part) => prepareSpec({ type: "AppShell", props: { appName: "Racks", nav: ["Today", "Jobs"] }, children: [{ type: "PageHeader", props: { title: "Today" } }, card("Section", part)] });
  const noTitle = page({ type: "List", props: { items: [{ title: "Chain" }, { title: "Brake pads" }, { detail: "For the Synapse" }] } });
  assert.deepEqual(noTitle.problems, []);
  assert.ok(noTitle.notes.includes("the List was left out, because items[2].title is missing; give it one"), noTitle.notes.join("\n"));
  const wordsForNumbers = page({ type: "Chart", props: { labels: ["Mon", "Tue"], values: ["420", "lots"] } });
  assert.ok(wordsForNumbers.notes.includes('the Chart was left out, because values[1] is "lots", which is not a number'), wordsForNumbers.notes.join("\n"));
  const numbersAsText = page({ type: "Chart", props: { labels: ["Mon", "Tue"], values: ["420", "380"] } });
  assert.deepEqual(numbersAsText.notes, []);
  assert.deepEqual(Object.values(numbersAsText.spec.elements).find((element) => element.type === "Chart").props.values, [420, 380]);
  const madeUpState = page({ type: "Calendar", props: { days: [{ label: "Mon", state: "done" }, { label: "Tue", state: "skipped" }] } });
  assert.deepEqual(madeUpState.problems, []);
  assert.equal(madeUpState.notes.length, 1, madeUpState.notes.join("\n"));
  assert.match(madeUpState.notes[0], /^calendar-1\.days\[1\]\.state: .*so it was left out$/);
  const calendar = Object.values(madeUpState.spec.elements).find((element) => element.type === "Calendar");
  assert.deepEqual(calendar.props.days.map((day) => day.label), ["Mon", "Tue"]);
  assert.equal(calendar.props.days[1].state, undefined);
});

test("a Board inside a Card and a Chart whose labels and values don't line up are pointed out", () => {
  const page = (...children) => ({ type: "AppShell", props: { appName: "Racks", nav: ["Today", "Jobs"] }, children: [{ type: "PageHeader", props: { title: "Today" } }, ...children] });
  const board = { type: "Board", props: { columns: [{ title: "Waiting", items: [{ title: "Trek Domane" }] }, { title: "Ready", items: [{ title: "Specialized Roubaix" }] }] } };
  const boardInACard = 'the Board is inside the Card "Jobs" (card-1), and its columns are boxes already, which draws boxes inside a box; take card-1 away and keep what it holds with {"do": "unwrap", "id": "card-1"}';
  assert.equal(designProblemsOf(page(card("Jobs", board))), boardInACard);
  assert.equal(designProblemsOf(page(card("Jobs", board, card("Timeline", text("09:00 Brake pads changed")), card("Checklist", text("Call Emma Wilson"))))), boardInACard);
  assert.equal(designProblemsOf(page(board)), "");
  const chart = (values) => card("Takings", { type: "Chart", props: { labels: ["Mon", "Tue", "Wed"], values } });
  assert.equal(designProblemsOf(page(chart([420, 380]))), "the Chart in \"Takings\" has 3 labels and 2 values, so they don't line up; give it one value for each label");
  assert.equal(designProblemsOf(page(chart([420, 380, 510]))), "");
});

test("an invented name for a part the tool now has is pointed to that part", () => {
  const { notes } = prepareSpec({ type: "Stack", props: {}, children: [{ type: "TaskList", props: { title: "Today" } }, { type: "ListItem", props: { title: "Chain" } }, { type: "DayBox", props: { label: "Mon" } }, { type: "Kanban", props: { title: "Jobs" } }, { type: "ProgressRing", props: { label: "Goal" } }, { type: "BarChart", props: { title: "Takings" } }] });
  const report = notes.join("\n");
  for (const [invented, part] of [["TaskList", "List"], ["ListItem", "List"], ["DayBox", "Calendar"], ["Kanban", "Board"], ["ProgressRing", "Progress"], ["BarChart", "Chart"]]) {
    assert.match(report, new RegExp(`"${invented}" isn't a component, so it is shown as plain text; use ${part}$`, "m"));
  }
});

test("the new parts are drawn, named for a screen reader, and pass the layout and accessibility checks", { skip: !hasBrowser && "no Chrome-family browser installed" }, () =>
  withStudio(async (studio) => {
    const shown = await studio.show("today", everyNewPart(), "shop");
    assert.equal(shown.isError, false, shown.text);
    assert.match(shown.text, /Layout check: no problems at desktop or phone width\./);
    assert.doesNotMatch(shown.text, /Accessibility problems|Design problems/);
    const page = await renderedPage(`${studio.url}/?frame=1#shop/today`);
    assert.equal(page.match(/<section aria-label="(Waiting|On the stand|Ready to collect)"/g)?.length, 3);
    assert.match(page, /<input(?=[^>]*type="checkbox")(?=[^>]*aria-label="Shimano 105 chain")[^>]*checked=""/);
    assert.match(page, /<input(?=[^>]*type="checkbox")(?=[^>]*aria-label="Brake pads")(?![^>]*checked)/);
    assert.match(page, /data-slot="timeline"/);
    assert.match(page, /<li aria-current="date"/);
    assert.match(page, /role="img" aria-label="Takings in pounds: Mon 420, Tue 380, Wed 510"/);
    assert.match(page, /<polyline /);
    assert.match(page, /role="progressbar"[^>]*aria-label="Jobs finished"[^>]*>/);
    assert.match(page, />3\/8</);
  }));


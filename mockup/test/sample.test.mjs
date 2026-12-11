import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { sheetFor, summaryOf } from "../sample.mjs";

const shown = (project, name, ...sections) => [`Showing "${name}" at http://127.0.0.1:4747/#${project}/${name} (saved to /mockups/${project}/${name}.json). Give the user this link exactly as written.`, ...sections, `Mockups in project "${project}": ${name}`].join("\n");
const toolCall = (id, name) => ({ type: "assistant", message: { content: [{ type: "text", text: "Here it is." }, { type: "tool_use", id, name, input: {} }] } });
const toolResult = (id, text, isError) => ({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, content: [{ type: "text", text }], is_error: isError }] } });
const transcriptOf = (events) => events.map((event) => JSON.stringify(event)).join("\n");

const designProblems = 'Design problems to fix, once, with change_mockup:\n- 2 primary buttons ("Buy", "Sell") compete for attention; keep the main one and give the rest variant secondary\n- the Table has only 2 rows; show 5 to 8 realistic rows';
const layoutProblems = 'Layout problems to fix, once, with change_mockup:\n- phone width: the part showing "Outstanding" runs 20px past the right edge of the screen';
const accessibilityProblems = 'Accessibility problems to fix (WCAG 2.2 AA). Fix colours with save_theme and everything else with change_mockup:\n- "Paid" has a contrast of 3.9:1 (#766d64 on #e8e1d8) and needs 4.5:1';
const repairs = 'Repaired while showing it:\n- "page" lists the child "gone", which isn\'t defined, so it was left out';

test("a transcript is summed up as calls, mockups not shown, repairs and the problems left in each mockup", () => {
  const summary = summaryOf(
    transcriptOf([
      { type: "system", subtype: "init", model: "qwen/qwen3.5-9b" },
      toolCall("first", "mcp__mockup__show_mockup"),
      toolResult("first", "The mockup was not shown. Fix these problems and call show_mockup again:\n- elements.heading-1.props.text: Invalid input", true),
      toolCall("second", "mcp__mockup__show_mockup"),
      toolResult("second", shown("shop", "plans", repairs, designProblems, layoutProblems)),
      toolCall("reading", "Read"),
      toolResult("reading", shown("shop", "not-a-mockup-call", designProblems)),
      toolCall("third", "mcp__mockup__show_mockup"),
      toolResult("third", shown("shop", "plans", "Layout check: no problems at desktop or phone width.")),
      toolCall("fourth", "mcp__mockup__show_mockup"),
      toolResult("fourth", shown("shop", "checkout", layoutProblems, accessibilityProblems)),
      { type: "result", subtype: "success", is_error: false, duration_ms: 61400 },
    ]),
  );
  assert.deepEqual(summary, {
    model: "qwen/qwen3.5-9b",
    finished: true,
    seconds: 61,
    calls: 4,
    notShown: 1,
    repaired: 1,
    mockups: [
      { project: "shop", name: "plans", design: [], layout: [], accessibility: [] },
      { project: "shop", name: "checkout", design: [], layout: ['phone width: the part showing "Outstanding" runs 20px past the right edge of the screen'], accessibility: ['"Paid" has a contrast of 3.9:1 (#766d64 on #e8e1d8) and needs 4.5:1'] },
    ],
  });
});

test("a run that stopped early is not finished, and lines that are not JSON are skipped", () => {
  const summary = summaryOf(`not json\n${transcriptOf([toolCall("only", "mcp__mockup__show_mockup"), toolResult("only", shown("shop", "plans", designProblems))])}\n`);
  assert.equal(summary.finished, false);
  assert.equal(summary.calls, 1);
  assert.equal(summary.mockups[0].design.length, 2);
});

test("the sheet shows each mockup's screenshot and problems, totals for the run, and no markup from the model", () => {
  const sheet = sheetFor({
    model: "qwen/qwen3.5-9b",
    started: "2026-12-10T22:00:00.000Z",
    samples: [
      { name: "pricing", prompt: "a pricing page with <b>three</b> plans", finished: true, seconds: 61, calls: 3, notShown: 1, repaired: 1, mockups: [{ project: "pricing", name: "plans", design: ['"<script>" is filler'], layout: [], accessibility: ['"Free" has a contrast of 2:1 (#bbbbbb on #ffffff) and needs 4.5:1'] }] },
      { name: "sign-in", prompt: "a sign-in page", finished: false, seconds: 30, calls: 1, notShown: 0, repaired: 0, mockups: [{ project: "sign-in", name: "sign-in", design: [], layout: ["phone width: too wide"], accessibility: [] }] },
    ],
  });
  assert.match(sheet, /<img src="home\/mockups\/pricing\/plans\.png"/);
  assert.match(sheet, /<a href="pricing\.jsonl"/);
  assert.match(sheet, /2 mockups, 4 calls, 1 not shown, 1 repaired, 3 problems left, 91 s/);
  assert.match(sheet, /<li>&#34;Free&#34; has a contrast of 2:1/);
  assert.match(sheet, /did not finish/);
  assert.doesNotMatch(sheet, /<b>|<script>/);
  assert.match(sheet, /&#60;b&#62;three/);
});

test("--help says how to run it and names the samples, without running any", async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(new URL("../sample.mjs", import.meta.url)), "--help"]);
  assert.match(stdout, /^usage: node mockup\/sample\.mjs/);
  assert.match(stdout, /dashboard, list, detail, settings, sign-in, phone-home, pricing, from-a-spec/);
});

test("a mockup shown only in part is still listed, and isn't counted as not shown", () => {
  const firstPartOnly = `Showing only the first part of "board" at http://127.0.0.1:4747/#shop/board (saved to /mockups/shop/board.json): the rest of its spec could not be read and was left out, so this mockup is not done. Its first part is saved, so add what is missing to it, one section a call, with change_mockup: {"name": "board", "changes": [{"do": "add", "after": "card-1", "element": {…}}]}\n${repairs}`;
  const summary = summaryOf(transcriptOf([toolCall("cut", "mcp__mockup__show_mockup"), toolResult("cut", firstPartOnly)]));
  assert.equal(summary.notShown, 0);
  assert.equal(summary.repaired, 1);
  assert.deepEqual(summary.mockups.map(({ project, name }) => `${project}/${name}`), ["shop/board"]);
});

test("a mockup changed with change_mockup is counted as a call, and the problems left are those of its last result", () => {
  const changed = `Changed "plans": 2 changes made. ${shown("shop", "plans", "Layout check: no problems at desktop or phone width.")}`;
  const refused = 'Nothing was changed in "plans". Fix these and call change_mockup again:\n- change 1: no element has the id "card-9"\nElements, by id: card-1';
  const summary = summaryOf(
    transcriptOf([toolCall("first", "mcp__mockup__show_mockup"), toolResult("first", shown("shop", "plans", designProblems)), toolCall("second", "mcp__mockup__change_mockup"), toolResult("second", refused, true), toolCall("third", "mcp__mockup__change_mockup"), toolResult("third", changed)]),
  );
  assert.equal(summary.calls, 3);
  assert.equal(summary.notShown, 1);
  assert.deepEqual(summary.mockups.map(({ project, name, design }) => `${project}/${name}: ${design.length}`), ["shop/plans: 0"]);
});

test("a mockup shown again with nothing changed is still listed, and isn't counted as not shown", () => {
  const sameAgain = `Nothing changed: this is the spec "plans" already had, so what is listed below is the same as before.\n${shown("shop", "plans", layoutProblems)}`;
  const summary = summaryOf(transcriptOf([toolCall("again", "mcp__mockup__show_mockup"), toolResult("again", sameAgain)]));
  assert.equal(summary.notShown, 0);
  assert.deepEqual(summary.mockups.map(({ project, name, layout }) => `${project}/${name}: ${layout.length}`), ["shop/plans: 1"]);
});

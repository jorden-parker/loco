#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const minutesAllowedPerSample = 30;
const unattended = "Don't ask me anything first; choose the look yourself.";
const ownSettingNames = ["only", "out", "samples"];
const sampleName = /^[a-z0-9-]+$/;
const showMockupTool = /(?:show|change)_mockup$/;
const shownMockup = /^(?:Changed "[^"]*": \d+ changes? made\. )?Showing (?:only the first part of )?"[^"]*" at \S+\/#([a-z0-9-]+)\/([a-z0-9-]+)/m;
const librarySpec = `# Bookshelf

A lending desk app for a small public library, used by two or three staff on a desktop computer.

Staff need to:
- find a member by name or card number, and see what they have on loan and what is overdue
- lend a book to a member, and take a book back
- see every overdue loan, oldest first, to chase them

A book has a title, an author, a shelf mark and a status: on shelf, on loan, overdue or lost.
A member has a name, a card number, an email and up to 6 loans.
A loan lasts 21 days. An overdue loan is fined 20p a day.
`;
const builtInSamples = [
  { name: "dashboard", prompt: "a dashboard for a small invoicing business" },
  { name: "list", prompt: "a list of customer orders, with search and a filter by status" },
  { name: "detail", prompt: "the page for one customer order: its items, the customer, and what has happened to it" },
  { name: "settings", prompt: "account settings for a team chat app: profile, notifications and deleting the account" },
  { name: "sign-in", prompt: "a sign-in page for a bank" },
  { name: "phone-home", prompt: "a habit tracker home screen" },
  { name: "pricing", prompt: "a pricing page with three plans" },
  { name: "from-a-spec", prompt: "spec.md", files: { "spec.md": librarySpec } },
];

function listedUnder(heading, text) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.startsWith(heading)) + 1;
  if (start === 0) return [];
  const length = lines.slice(start).findIndex((line) => !line.startsWith("- "));
  return lines.slice(start, length === -1 ? undefined : start + length).map((line) => line.slice(2));
}

export function summaryOf(transcript) {
  const events = transcript.split("\n").flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
  const blocks = events.flatMap((event) => (Array.isArray(event?.message?.content) ? event.message.content : []));
  const callIds = new Set(blocks.filter((block) => block.type === "tool_use" && showMockupTool.test(block.name)).map((block) => block.id));
  const results = blocks
    .filter((block) => block.type === "tool_result" && callIds.has(block.tool_use_id))
    .map((block) => [block.content].flat().map((part) => part?.text ?? String(part)).join("\n"));
  const mockups = new Map();
  for (const text of results) {
    const [, project, name] = shownMockup.exec(text) ?? [];
    if (!name) continue;
    mockups.set(`${project}/${name}`, { project, name, design: listedUnder("Design problems to fix", text), layout: listedUnder("Layout problems to fix", text), accessibility: listedUnder("Accessibility problems to fix", text) });
  }
  const end = events.find((event) => event?.type === "result");
  return {
    model: events.find((event) => event?.subtype === "init")?.model,
    finished: end?.subtype === "success" && end.is_error !== true,
    seconds: Math.round((end?.duration_ms ?? 0) / 1000),
    calls: callIds.size,
    notShown: results.filter((text) => !shownMockup.test(text)).length,
    repaired: results.filter((text) => text.includes("Repaired while showing it")).length,
    mockups: [...mockups.values()],
  };
}

const counted = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const escaped = (text) => String(text).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

function countsOf(samples) {
  const total = (count) => samples.reduce((sum, sample) => sum + count(sample), 0);
  const problemsLeft = total((sample) => sample.mockups.reduce((sum, mockup) => sum + mockup.design.length + mockup.layout.length + mockup.accessibility.length, 0));
  return [
    counted(total((sample) => sample.mockups.length), "mockup"),
    counted(total((sample) => sample.calls), "call"),
    `${total((sample) => sample.notShown)} not shown`,
    `${total((sample) => sample.repaired)} repaired`,
    `${counted(problemsLeft, "problem")} left`,
    `${total((sample) => sample.seconds)} s`,
  ].join(", ");
}

const sheetStyle = `
body { font: 14px/1.5 system-ui, sans-serif; margin: 2rem auto; max-width: 110rem; padding: 0 1.5rem; color: #18181b; background: #fafafa; }
h1 { font-size: 1.4rem; margin: 0; }
h2 { font-size: 1.1rem; margin: 2.5rem 0 0; }
p { margin: 0.25rem 0; }
.counts { color: #52525b; }
.mockups { display: grid; grid-template-columns: repeat(auto-fill, minmax(26rem, 1fr)); gap: 1rem; margin-top: 0.75rem; }
figure { margin: 0; }
img { width: 100%; border: 1px solid #d4d4d8; border-radius: 6px; background: #fff; }
ul { margin: 0.25rem 0 0; padding-left: 1.1rem; color: #b45309; }
`;

export function sheetFor({ model, started, samples }) {
  const figureFor = (mockup) => {
    const problems = [...mockup.design, ...mockup.layout, ...mockup.accessibility].map((problem) => `<li>${escaped(problem)}</li>`).join("");
    return `<figure><a href="home/mockups/${escaped(mockup.project)}/${escaped(mockup.name)}.png"><img src="home/mockups/${escaped(mockup.project)}/${escaped(mockup.name)}.png" alt="No screenshot of ${escaped(mockup.name)}" loading="lazy"></a><figcaption><strong>${escaped(mockup.name)}</strong>${problems && `<ul>${problems}</ul>`}</figcaption></figure>`;
  };
  const sectionFor = (sample) => `<section>
<h2>${escaped(sample.name)}</h2>
<p>${escaped(sample.prompt)}</p>
<p class="counts">${countsOf([sample])}${sample.finished ? "" : ", did not finish"} · <a href="${escaped(sample.name)}.jsonl">transcript</a></p>
<div class="mockups">${sample.mockups.map(figureFor).join("\n") || "<p>No mockup was shown.</p>"}</div>
</section>`;
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Mockup samples: ${escaped(model)}</title><style>${sheetStyle}</style></head>
<body>
<h1>Mockup samples</h1>
<p>${escaped(model)}, ${escaped(started)}</p>
<p class="counts">${countsOf(samples)}</p>
${samples.map(sectionFor).join("\n")}
</body>
</html>
`;
}

function fail(message) {
  console.error(`sample: ${message}`);
  process.exit(2);
}

function runSample(sample, locoArguments, runFolder) {
  return new Promise((done) => {
    const loco = spawn(
      join(repository, "bin", "loco"),
      [...locoArguments, "mockup=on", "--output-format", "stream-json", "--verbose", "--allowedTools", "mcp__mockup__show_mockup", "mcp__mockup__change_mockup", "mcp__mockup__save_theme", "Skill", "Read", "-p", `/loco:mockup ${sample.prompt}. ${unattended}`],
      {
        cwd: join(runFolder, "work", sample.name),
        env: { ...process.env, LOCO_HOME: join(runFolder, "home"), CLAUDE_CONFIG_DIR: join(runFolder, "claude-home") },
        stdio: ["ignore", "pipe", "inherit"],
        timeout: minutesAllowedPerSample * 60000,
      },
    );
    let transcript = "";
    loco.stdout.setEncoding("utf8").on("data", (chunk) => (transcript += chunk));
    loco.on("error", (error) => fail(`could not start loco: ${error.message}`)).on("close", () => done(transcript));
  });
}

async function main() {
  if (process.argv.slice(2).some((argument) => argument === "--help" || argument === "-h")) {
    console.log(
      [
        "usage: node mockup/sample.mjs [only=<name>,<name>] [out=<folder>] [samples=<file.json>] [loco arguments, such as model=<id>]",
        "Runs each sample prompt through /loco:mockup, one after another, and writes a sheet of the mockups with their problems and counts.",
        `Samples: ${builtInSamples.map((sample) => sample.name).join(", ")}`,
        "  only=     run only these samples",
        "  out=      the folder for this run; default ~/.loco/samples/<date and time>",
        '  samples=  your own prompts, as a JSON list of {"name": "...", "prompt": "..."}',
      ].join("\n"),
    );
    return;
  }
  const settings = {};
  const locoArguments = [];
  for (const argument of process.argv.slice(2)) {
    const [name, ...value] = argument.split("=");
    if (ownSettingNames.includes(name) && value.length > 0) settings[name] = value.join("=");
    else locoArguments.push(argument);
  }
  if (locoArguments.includes("harness=pi")) fail("it reads Claude Code's transcript, so harness=pi is not supported");
  const everySample = settings.samples ? JSON.parse(await readFile(settings.samples, "utf8")) : builtInSamples;
  if (!Array.isArray(everySample) || everySample.some((sample) => !sampleName.test(sample?.name) || typeof sample.prompt !== "string")) {
    fail(`${settings.samples} must hold a list of {name, prompt}, with names made of a-z, 0-9 and -`);
  }
  const wanted = settings.only?.split(",");
  const unknown = wanted?.filter((name) => !everySample.some((sample) => sample.name === name)) ?? [];
  if (unknown.length > 0) fail(`no sample named ${unknown.join(", ")}; the samples are ${everySample.map((sample) => sample.name).join(", ")}`);
  const samples = everySample.filter((sample) => !wanted || wanted.includes(sample.name));
  const started = new Date().toISOString();
  if (!settings.out) execFileSync(join(repository, "libexec", "move-loco-home"), { stdio: "inherit" });
  const runFolder = resolve(settings.out ?? join(process.env.LOCO_HOME ?? join(homedir(), ".loco"), "samples", started.slice(0, 16).replace(/[T:]/g, "-")));
  await mkdir(join(runFolder, "home"), { recursive: true });
  const summaries = [];
  for (const sample of samples) {
    await mkdir(join(runFolder, "work", sample.name), { recursive: true });
    for (const [fileName, content] of Object.entries(sample.files ?? {})) await writeFile(join(runFolder, "work", sample.name, fileName), content);
    const transcript = await runSample(sample, locoArguments, runFolder);
    await writeFile(join(runFolder, `${sample.name}.jsonl`), transcript);
    const summary = { name: sample.name, prompt: sample.prompt, ...summaryOf(transcript) };
    summaries.push(summary);
    console.log(`${sample.name}: ${countsOf([summary])}${summary.finished ? "" : ", did not finish"}`);
    const run = { model: summaries.find((earlier) => earlier.model)?.model ?? "unknown model", started, samples: summaries };
    await writeFile(join(runFolder, "summary.json"), `${JSON.stringify(run, null, 2)}\n`);
    await writeFile(join(runFolder, "index.html"), sheetFor(run));
  }
  console.log(`total: ${countsOf(summaries)}`);
  console.log(`sheet: ${join(runFolder, "index.html")}`);
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) await main();

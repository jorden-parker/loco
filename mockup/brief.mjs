import { lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { slugFor } from "./names.mjs";
import { projectFolderName, writeInsideProject } from "./safe-write.mjs";

const sections = [
  { field: "purpose", heading: "Purpose", required: true, isList: false, guidance: "the problem the product solves, in one short paragraph" },
  { field: "people", heading: "People", required: true, isList: true, guidance: "who uses it and what each of them is trying to get done" },
  { field: "jobs", heading: "Jobs", required: true, isList: true, guidance: "each task in the user's words, such as \"know which invoices are overdue\"" },
  { field: "data", heading: "Data", required: true, isList: true, guidance: "each kind of thing with its fields and real sample values, such as \"Invoice: number, client, amount, status (e.g. INV-1042, Acme Ltd, $1,200, overdue)\"" },
  { field: "rules", heading: "Rules", required: false, isList: true, guidance: "actions, permissions and limits" },
  { field: "states", heading: "States", required: false, isList: true, guidance: "what can be empty, slow, failing or very large" },
  { field: "constraints", heading: "Constraints", required: false, isList: true, guidance: "platform, scale, accessibility and integrations that must stay" },
  { field: "feel", heading: "Feel", required: false, isList: true, guidance: "how it should feel to the people who use it, in the user's own words: three adjectives, and a product it should or shouldn't feel like" },
  { field: "references", heading: "Links and references", required: false, isList: true, guidance: "every link to a spec, doc, ticket, design or data source the user gave or the app points to, copied exactly as written, with a few words on what it is" },
  { field: "left_out", heading: "Left out on purpose", required: false, isList: true, guidance: "for an existing app, the current screens, navigation and layout, named so the designer knows they exist but doesn't copy them" },
  { field: "open_questions", heading: "Open questions", required: false, isList: true, guidance: "anything still undecided" },
];
const checkedForInterfaceWords = new Set(["purpose", "people", "jobs", "data", "rules", "states"]);
const interfaceWords = ["page", "screen", "sidebar", "modal", "dialog", "popup", "tab", "button", "dropdown", "dashboard", "navbar", "toolbar", "layout", "widget", "wizard", "click"];
const linkPattern = /https?:\/\/[^\s)>\]]+/g;
const interfaceWordPattern = new RegExp(`\\b(${interfaceWords.join("|")})s?\\b`, "gi");

export const briefInputSchema = {
  type: "object",
  properties: {
    name: { type: "string", description: "The product's name, such as Invoicing App" },
    ...Object.fromEntries(
      sections.map(({ field, isList, guidance }) => [field, isList ? { type: "array", items: { type: "string" }, description: guidance } : { type: "string", description: guidance }]),
    ),
  },
  required: ["name", ...sections.filter(({ required }) => required).map(({ field }) => field)],
};

function existingBriefNames(directory) {
  const isRealFolder = (path) => lstatSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
  if (!isRealFolder(directory)) return [];
  return readdirSync(directory)
    .filter((project) => projectFolderName.test(project) && isRealFolder(join(directory, project)))
    .filter((project) => lstatSync(join(directory, project, "brief.md"), { throwIfNoEntry: false })?.isFile())
    .sort();
}

export function briefToolDescription(directory) {
  const briefNames = existingBriefNames(directory);
  return [
    `Save a clean-room design brief to ${directory}/<name>/brief.md, the folder its mockups go in: what a product is for, with nothing about how it looks, so a designer can design it from scratch. Use it only when the user asks for a brief.`,
    `In ${[...checkedForInterfaceWords].join(", ")}, describe tasks and data, never interface parts: words such as ${interfaceWords.join(", ")} are rejected. Words inside links don't count. The constraints, feel, references and left_out fields may name them.`,
    `Saving under the same name replaces that brief, so to change one, read ${directory}/<name>/brief.md first and send every section again with your changes, so nothing already in it is lost.`,
    briefNames.length > 0
      ? `Briefs that already exist: ${briefNames.join(", ")}. When the user refers to one loosely, such as by what the product does, use the closest match.`
      : "No briefs exist yet.",
    "If the tool reports problems, fix them and call it again.",
  ].join("\n");
}

function problemsIn(input) {
  const problems = [];
  if (typeof input?.name !== "string" || !input.name.trim()) problems.push("name: give the product a name");
  for (const { field, required, isList } of sections) {
    const value = input?.[field];
    if (value === undefined && !required) continue;
    if (isList) {
      if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) problems.push(`${field}: must be a list of strings`);
      else if (required && value.filter((item) => item.trim()).length === 0) problems.push(`${field}: must not be empty`);
    } else if (typeof value !== "string" || (required && !value.trim())) {
      problems.push(`${field}: must be a non-empty string`);
    }
  }
  for (const field of checkedForInterfaceWords) {
    const value = input?.[field];
    const lines = typeof value === "string" ? [value] : Array.isArray(value) ? value : [];
    lines.forEach((line, index) => {
      if (typeof line !== "string") return;
      for (const match of line.replace(linkPattern, " ").matchAll(interfaceWordPattern)) {
        const where = Array.isArray(value) ? `${field}[${index + 1}]` : field;
        problems.push(`${where}: "${match[0].toLowerCase()}" names an interface part; describe the task or data instead`);
      }
    });
  }
  return problems;
}

function toMarkdown(input) {
  const body = sections
    .filter(({ field, isList }) => (isList ? input[field]?.length > 0 : input[field]))
    .map(({ field, heading, isList }) => `## ${heading}\n\n${isList ? input[field].map((item) => `- ${item}`).join("\n") : input[field]}\n`);
  return `# ${input.name.trim()} brief\n\n${body.join("\n")}`;
}

export async function saveBrief({ directory, input }) {
  const problems = problemsIn(input);
  if (problems.length > 0) {
    return { isError: true, text: `The brief was not saved. Fix these problems and call save_brief again:\n${problems.map((problem) => `- ${problem}`).join("\n")}` };
  }
  const project = slugFor(input.name, "brief");
  const refusal = await writeInsideProject(directory, project, "brief.md", toMarkdown(input));
  if (refusal) return { isError: true, text: `The brief was not saved: ${refusal}` };
  const briefPath = join(directory, project, "brief.md");
  return {
    isError: false,
    text: `Saved the brief to ${briefPath}. Tell the user the next step: start a new session, so the design isn't influenced by anything seen here, and run /loco:mockup ${briefPath} in Claude Code or /mockup ${briefPath} in Pi.`,
  };
}

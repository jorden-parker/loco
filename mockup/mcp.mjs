import { basename, join } from "node:path";
import { createInterface } from "node:readline";
import { changeInputSchema, changeToolDescription, lookNames, saveTheme, startStudio, themeInputSchema, themeNames, themeToolDescription, toolDescription } from "./studio.mjs";
import { briefInputSchema, briefToolDescription, saveBrief } from "./brief.mjs";

const mockupsFolder = process.argv[2] ?? join(process.cwd(), "mockups");
const supportedProtocolVersions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const showMockupTool = {
  name: "show_mockup",
  description: toolDescription(mockupsFolder),
  inputSchema: {
    type: "object",
    properties: {
      name: { type: "string", description: "Short name for the screen, such as settings-page" },
      spec: { description: "The screen as a JSON string: the root element {type, props, children}" },
      theme: { type: "string", enum: themeNames, description: "Accent colour. Leave out to keep the project's" },
      look: { type: "string", enum: lookNames, description: "Style of the whole screen. Leave out to keep the project's" },
      project: { type: "string", description: `The project folder in ${mockupsFolder}, such as invoicing-app. Leave out to use the current folder's name` },
    },
    required: ["name", "spec"],
  },
};
const saveBriefTool = { name: "save_brief", description: briefToolDescription(mockupsFolder), inputSchema: briefInputSchema };
const saveThemeTool = { name: "save_theme", description: themeToolDescription(mockupsFolder), inputSchema: themeInputSchema };
const changeMockupTool = { name: "change_mockup", description: changeToolDescription(), inputSchema: changeInputSchema };
let studio;

class ProtocolError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function textResult(text, isError) {
  return { content: [{ type: "text", text }], isError };
}

async function callTool({ name, arguments: input } = {}) {
  if (name === saveBriefTool.name) {
    const result = await saveBrief({ directory: mockupsFolder, input });
    return textResult(result.text, result.isError);
  }
  if (name === saveThemeTool.name) {
    const result = await saveTheme({ directory: mockupsFolder, input, defaultProject: basename(process.cwd()) });
    return textResult(result.text, result.isError);
  }
  if (name === changeMockupTool.name) {
    if (typeof input?.name !== "string" || !(Array.isArray(input.changes) || typeof input.changes === "string") || !["string", "undefined"].includes(typeof input.project)) {
      return textResult("change_mockup needs a string name, a list of changes and, if given, a string project.", true);
    }
    studio ??= await startStudio({ directory: mockupsFolder, defaultProject: basename(process.cwd()) });
    const result = await studio.change(input.name, input.changes, input.project);
    return textResult(result.text, result.isError);
  }
  if (name !== showMockupTool.name) throw new ProtocolError(-32602, `Unknown tool: ${name}`);
  if (typeof input?.name !== "string" || input.spec === undefined || !["string", "undefined"].includes(typeof input.project)) {
    return textResult("show_mockup needs a string name, a spec and, if given, a string project.", true);
  }
  studio ??= await startStudio({ directory: mockupsFolder, defaultProject: basename(process.cwd()) });
  const result = await studio.show(input.name, input.spec, input.project, input.theme, input.look);
  return textResult(result.text, result.isError);
}

const handlers = {
  initialize: ({ protocolVersion } = {}) => ({
    protocolVersion: supportedProtocolVersions.includes(protocolVersion) ? protocolVersion : supportedProtocolVersions[0],
    capabilities: { tools: {} },
    serverInfo: { name: "mockup", version: "1.0.0" },
  }),
  ping: () => ({}),
  "tools/list": () => ({ tools: [showMockupTool, { ...saveBriefTool, description: briefToolDescription(mockupsFolder) }, saveThemeTool, changeMockupTool] }),
  "tools/call": callTool,
};

function send(message) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
}

async function handle(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return send({ id: null, error: { code: -32700, message: "Parse error" } });
  }
  const isRequest = message?.id !== undefined && message.id !== null;
  if (!isRequest) return;
  const handler = Object.hasOwn(handlers, message.method) ? handlers[message.method] : null;
  if (!handler) return send({ id: message.id, error: { code: -32601, message: `Method not found: ${message.method}` } });
  try {
    send({ id: message.id, result: await handler(message.params) });
  } catch (error) {
    send({ id: message.id, error: { code: error.code ?? -32603, message: error.message } });
  }
}

createInterface({ input: process.stdin })
  .on("line", (line) => {
    if (line.trim()) handle(line);
  })
  .on("close", () => process.exit(0));

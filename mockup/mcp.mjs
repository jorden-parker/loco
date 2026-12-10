import { basename, join } from "node:path";
import { createInterface } from "node:readline";
import { startStudio, toolDescription } from "./studio.mjs";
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
      spec: { type: "object", additionalProperties: true, description: "The json-render spec: {root, elements}" },
      project: { type: "string", description: `The project folder in ${mockupsFolder}, such as invoicing-app. Leave out to use the current folder's name` },
      update: { type: "boolean", description: "true to change a saved mockup: spec.elements then holds only the elements to add or replace" },
    },
    required: ["name", "spec"],
  },
};
const saveBriefTool = { name: "save_brief", description: briefToolDescription(mockupsFolder), inputSchema: briefInputSchema };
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
  if (name !== showMockupTool.name) throw new ProtocolError(-32602, `Unknown tool: ${name}`);
  if (typeof input?.name !== "string" || typeof input?.spec !== "object" || input.spec === null || Array.isArray(input.spec) || !["string", "undefined"].includes(typeof input.project)) {
    return textResult("show_mockup needs a string name, an object spec and, if given, a string project.", true);
  }
  studio ??= await startStudio({ directory: mockupsFolder, defaultProject: basename(process.cwd()) });
  const result = await studio.show(input.name, input.spec, input.project, input.update === true || input.update === "true");
  return textResult(result.text, result.isError);
}

const handlers = {
  initialize: ({ protocolVersion } = {}) => ({
    protocolVersion: supportedProtocolVersions.includes(protocolVersion) ? protocolVersion : supportedProtocolVersions[0],
    capabilities: { tools: {} },
    serverInfo: { name: "mockup", version: "1.0.0" },
  }),
  ping: () => ({}),
  "tools/list": () => ({ tools: [showMockupTool, { ...saveBriefTool, description: briefToolDescription(mockupsFolder) }] }),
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

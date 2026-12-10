import { homedir } from "node:os";
import { basename, join } from "node:path";
import { Type } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { startStudio, toolDescription } from "../mockup/dist/studio.mjs";
import { briefInputSchema, briefToolDescription, saveBrief } from "../mockup/dist/brief.mjs";

const mockupsFolder = join(process.env.LOCO_HOME ?? join(homedir(), ".loco"), "mockups");

export default function (pi: ExtensionAPI) {
  let studio: Awaited<ReturnType<typeof startStudio>> | undefined;

  pi.registerTool({
    name: "show_mockup",
    label: "Show mockup",
    description: toolDescription(mockupsFolder),
    parameters: Type.Object({
      name: Type.String({ description: "Short name for the screen, such as settings-page" }),
      spec: Type.Object({}, { additionalProperties: true, description: "The json-render spec: {root, elements}" }),
      project: Type.Optional(Type.String({ description: `The project folder in ${mockupsFolder}, such as invoicing-app. Leave out to use the current folder's name` })),
      update: Type.Optional(Type.Boolean({ description: "true to change a saved mockup: spec.elements then holds only the elements to add or replace" })),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      studio ??= await startStudio({ directory: mockupsFolder });
      const result = await studio.show(params.name, params.spec, params.project ?? basename(ctx.cwd), params.update);
      if (result.isError) throw new Error(result.text);
      return { content: [{ type: "text", text: result.text }], details: {} };
    },
  });

  pi.registerTool({
    name: "save_brief",
    label: "Save brief",
    description: briefToolDescription(mockupsFolder),
    parameters: Type.Unsafe<Record<string, unknown>>(briefInputSchema),
    async execute(_toolCallId, params) {
      const result = await saveBrief({ directory: mockupsFolder, input: params });
      if (result.isError) throw new Error(result.text);
      return { content: [{ type: "text", text: result.text }], details: {} };
    },
  });

  pi.on("session_shutdown", async () => {
    await studio?.close();
    studio = undefined;
  });
}

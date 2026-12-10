import { basename, join } from "node:path";
import { Type } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { startStudio, toolDescription } from "../mockup/dist/studio.mjs";
import { briefInputSchema, briefToolDescription, saveBrief } from "../mockup/dist/brief.mjs";

export default function (pi: ExtensionAPI) {
  const studios = new Map<string, Awaited<ReturnType<typeof startStudio>>>();

  pi.registerTool({
    name: "show_mockup",
    label: "Show mockup",
    description: toolDescription(),
    parameters: Type.Object({
      name: Type.String({ description: "Short name for the screen, such as settings-page" }),
      spec: Type.Object({}, { additionalProperties: true, description: "The json-render spec: {root, elements}" }),
      project: Type.Optional(Type.String({ description: "The project folder in mockups/, such as invoicing-app. Leave out to use the current folder's name" })),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const directory = join(ctx.cwd, "mockups");
      if (!studios.has(directory)) studios.set(directory, await startStudio({ directory, defaultProject: basename(ctx.cwd) }));
      const result = await studios.get(directory)!.show(params.name, params.spec, params.project);
      if (result.isError) throw new Error(result.text);
      return { content: [{ type: "text", text: result.text }], details: {} };
    },
  });

  pi.registerTool({
    name: "save_brief",
    label: "Save brief",
    description: briefToolDescription(),
    parameters: Type.Unsafe<Record<string, unknown>>(briefInputSchema),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const result = await saveBrief({ directory: join(ctx.cwd, "mockups"), input: params });
      if (result.isError) throw new Error(result.text);
      return { content: [{ type: "text", text: result.text }], details: {} };
    },
  });

  pi.on("session_shutdown", async () => {
    await Promise.all([...studios.values()].map((studio) => studio.close()));
    studios.clear();
  });
}

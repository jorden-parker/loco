import { homedir } from "node:os";
import { basename, join } from "node:path";
import { Type } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { changeInputSchema, changeToolDescription, lookNames, saveTheme, startStudio, themeInputSchema, themeNames, themeToolDescription, toolDescription } from "../mockup/dist/studio.mjs";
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
      spec: Type.Unsafe<unknown>({ description: "The screen as a JSON string: the root element {type, props, children}" }),
      theme: Type.Optional(Type.Unsafe<string>({ type: "string", enum: themeNames, description: "Accent colour. Leave out to keep the project's" })),
      look: Type.Optional(Type.Unsafe<string>({ type: "string", enum: lookNames, description: "Style of the whole screen. Leave out to keep the project's" })),
      project: Type.Optional(Type.String({ description: `The project folder in ${mockupsFolder}, such as invoicing-app. Leave out to use the current folder's name` })),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      studio ??= await startStudio({ directory: mockupsFolder });
      const result = await studio.show(params.name, params.spec, params.project ?? basename(ctx.cwd), params.theme, params.look);
      if (result.isError) throw new Error(result.text);
      return { content: [{ type: "text", text: result.text }], details: {} };
    },
  });

  pi.registerTool({
    name: "change_mockup",
    label: "Change mockup",
    description: changeToolDescription(),
    parameters: Type.Unsafe<{ name: string; changes: unknown[]; project?: string }>(changeInputSchema),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      studio ??= await startStudio({ directory: mockupsFolder });
      const result = await studio.change(params.name, params.changes, params.project ?? basename(ctx.cwd));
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

  pi.registerTool({
    name: "save_theme",
    label: "Save theme",
    description: themeToolDescription(mockupsFolder),
    parameters: Type.Unsafe<Record<string, unknown>>(themeInputSchema),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const result = await saveTheme({ directory: mockupsFolder, input: params, defaultProject: basename(ctx.cwd) });
      if (result.isError) throw new Error(result.text);
      return { content: [{ type: "text", text: result.text }], details: {} };
    },
  });

  pi.on("session_shutdown", async () => {
    await studio?.close();
    studio = undefined;
  });
}

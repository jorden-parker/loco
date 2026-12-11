import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { shadcnComponentDefinitions } from "@json-render/shadcn/catalog";
import { z } from "zod";

export const themeNames = ["neutral", "blue", "green", "orange", "rose", "violet"];
export const lookNames = ["classic", "friendly", "technical", "editorial", "bold"];

const pageComponentDefinitions = {
  AppShell: {
    props: z.object({ appName: z.string(), nav: z.array(z.string()), active: z.string().nullable() }),
    slots: ["default"],
    description: "App frame: a sidebar with the app name and nav links, and the page as its children. Make it the root when the app has navigation.",
  },
  PageHeader: {
    props: z.object({ title: z.string(), description: z.string().nullable(), action: z.string().nullable(), secondaryAction: z.string().nullable() }),
    description: "Page title with its action buttons on the right. Start every page with one.",
  },
  Logo: {
    props: z.object({ name: z.string().nullable(), size: z.enum(["sm", "md", "lg"]).nullable() }),
    description: "The product's logo mark and name, for the top of a sign-in or landing page. AppShell already shows the mark.",
  },
  Stat: {
    props: z.object({ label: z.string(), value: z.string(), change: z.string().nullable(), trend: z.enum(["up", "down", "flat"]).nullable() }),
    description: "A key number, such as revenue, with how it changed. Put 2 to 4 in a Grid.",
  },
};

export const componentDefinitions = { ...pageComponentDefinitions, ...shadcnComponentDefinitions };
export const catalog = defineCatalog(schema, { components: componentDefinitions, actions: {} });

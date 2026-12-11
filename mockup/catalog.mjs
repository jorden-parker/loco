import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { shadcnComponentDefinitions } from "@json-render/shadcn/catalog";
import { z } from "zod";

export const themeNames = ["neutral", "blue", "green", "orange", "rose", "violet"];
export const lookNames = ["classic", "friendly", "technical", "editorial", "bold"];

const pageComponentDefinitions = {
  AppShell: {
    props: z.object({ appName: z.string(), nav: z.array(z.string()), active: z.string().nullable(), navigation: z.enum(["sidebar", "top", "tabs"]).nullable() }),
    slots: ["default"],
    description: "App frame: the app name and nav links around the page, which is its children. The nav is a sidebar (the default), a top bar, or phone tabs along the bottom. Make it the root when the app has navigation.",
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
    description: "A key number and how it changed. trend is the colour of change: up is good news (green), down is bad news (red), flat is neither. Put 2 to 4 in a Grid, not in a Card.",
  },
};

export const componentDefinitions = {
  ...pageComponentDefinitions,
  ...shadcnComponentDefinitions,
  Progress: { ...shadcnComponentDefinitions.Progress, description: "Progress bar: value out of max, or out of 100 with no max" },
};
export const catalog = defineCatalog(schema, { components: componentDefinitions, actions: {} });

import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { shadcnComponentDefinitions } from "@json-render/shadcn/catalog";
import { z } from "zod";

export const themeNames = ["neutral", "blue", "green", "orange", "rose", "violet"];
export const lookNames = ["classic", "friendly", "technical", "editorial", "bold"];

const optionalText = z.string().nullish();
const rowOfAList = z.object({ title: z.string(), detail: optionalText, meta: optionalText, status: optionalText, done: z.boolean().nullish() });
const momentOnATimeline = z.object({ time: z.string(), title: z.string(), detail: optionalText, status: optionalText });
const dayOfACalendar = z.object({ label: z.string(), note: optionalText, state: z.enum(["done", "missed", "today"]).nullish() });
const cardOnABoard = z.object({ title: z.string(), detail: optionalText, meta: optionalText, status: optionalText });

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
  List: {
    props: z.object({ items: z.array(rowOfAList), marker: z.enum(["none", "check", "avatar", "number"]).nullable() }),
    description: "Rows to read down. meta sits at the right, such as a time or an amount, and status is a badge. marker check is a tick box that done ticks, avatar the title's initials, number the row's place.",
  },
  Timeline: {
    props: z.object({ items: z.array(momentOnATimeline) }),
    description: "What happens when, in order down a line: a day's bookings, a delivery's steps, a history.",
  },
  Calendar: {
    props: z.object({ days: z.array(dayOfACalendar) }),
    description: "Days in rows of 7: 7 are a week, 28 to 31 a month. label is the day (Mon or 14), note a few words under it. state fills a done day, fades a missed one and rings today.",
  },
  Board: {
    props: z.object({ columns: z.array(z.object({ title: z.string(), items: z.array(cardOnABoard) })) }),
    description: "Things that move through stages: a column per stage (2 to 4), its things as small cards. Put it straight on the page, not in a Card.",
  },
  Chart: {
    props: z.object({ labels: z.array(z.string()), values: z.array(z.number()), type: z.enum(["bar", "line"]).nullable(), label: z.string().nullable() }),
    description: "A number over time or across groups, one value per label: bar (the default) compares, line shows a trend. label says what is measured.",
  },
};

export const componentDefinitions = {
  ...pageComponentDefinitions,
  ...shadcnComponentDefinitions,
  Progress: {
    ...shadcnComponentDefinitions.Progress,
    props: shadcnComponentDefinitions.Progress.props.extend({ shape: z.enum(["bar", "ring"]).nullable() }),
    description: "Progress bar: value out of max, or out of 100 with no max. shape ring draws a ring with the number inside.",
  },
};
export const catalog = defineCatalog(schema, { components: componentDefinitions, actions: {} });

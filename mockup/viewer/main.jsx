import { createContext, StrictMode, useContext, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { defineRegistry, JSONUIProvider, Renderer } from "@json-render/react";
import { shadcnComponents } from "@json-render/shadcn";
import { catalog, lookNames, themeNames } from "../catalog.mjs";
import { pageOpenedBy } from "../names.mjs";
import "./style.css";

const responsiveColumns = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
  5: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-5",
  6: "grid-cols-1 sm:grid-cols-3 lg:grid-cols-6",
};
const gridGaps = { sm: "gap-2", md: "gap-3", lg: "gap-4", xl: "gap-6" };

function ResponsiveGrid({ props, children }) {
  const columns = Math.max(1, Math.min(6, props.columns ?? 1));
  return <div data-slot="grid" className={`grid w-full ${responsiveColumns[columns]} ${gridGaps[props.gap] ?? gridGaps.md}`}>{children}</div>;
}

const ShadcnStack = shadcnComponents.Stack;
const cardsAndFieldsShareARow = "[&>[data-slot=card]]:min-w-56 [&>[data-slot=card]]:flex-1 [&>.space-y-2]:min-w-48 [&>.space-y-2]:flex-1";
const buttonsKeepTheirWidth = "[&>button]:self-start";

function FullWidthStack({ props, ...rest }) {
  const isRow = props.direction === "horizontal";
  const align = isRow ? props.align : props.align === "start" ? "stretch" : (props.align ?? "stretch");
  return <ShadcnStack {...rest} props={{ ...props, align, className: isRow ? cardsAndFieldsShareARow : buttonsKeepTheirWidth }} />;
}

const ShadcnProgress = shadcnComponents.Progress;

const ringRadius = 42;
const ringLength = 2 * Math.PI * ringRadius;

function ProgressRing({ props }) {
  const hasMax = props.max > 0;
  const share = Math.max(0, Math.min(1, props.value / (hasMax ? props.max : 100)));
  return (
    <div data-slot="progress-ring" className="flex flex-col items-center gap-2">
      <div role="progressbar" aria-label={props.label ?? "Progress"} aria-valuemin={0} aria-valuemax={hasMax ? props.max : 100} aria-valuenow={props.value} className="relative size-28">
        <svg viewBox="0 0 100 100" aria-hidden="true" className="size-full -rotate-90">
          <circle cx="50" cy="50" r={ringRadius} fill="none" stroke="var(--muted)" strokeWidth="10" />
          <circle cx="50" cy="50" r={ringRadius} fill="none" stroke="var(--primary)" strokeWidth="10" strokeLinecap="round" strokeDasharray={ringLength} strokeDashoffset={ringLength * (1 - share)} />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-xl font-semibold tabular-nums">{hasMax ? `${props.value}/${props.max}` : `${Math.round(share * 100)}%`}</span>
      </div>
      {props.label && <p className="text-sm text-muted-foreground">{props.label}</p>}
    </div>
  );
}

function ProgressAsAShareOfItsMax({ props, ...rest }) {
  if (props.shape === "ring") return <ProgressRing props={props} />;
  return <ShadcnProgress {...rest} props={props.max > 0 ? { ...props, value: (props.value / props.max) * 100 } : props} />;
}

const ShadcnCard = shadcnComponents.Card;
const narrowCardWidths = ["sm", "md", "lg"];
const roomBetweenFields = "[&>[data-slot=card-content]]:gap-4";
const buttonsInAWideCardKeepTheirWidth = "[&>[data-slot=card-content]>button]:self-start";

function CardWithRoomyContent({ props, ...rest }) {
  const className = narrowCardWidths.includes(props.maxWidth) ? roomBetweenFields : `${roomBetweenFields} ${buttonsInAWideCardKeepTheirWidth}`;
  return <ShadcnCard {...rest} props={{ ...props, className }} />;
}

const ProjectTheme = createContext(null);
const colourOfLogoShape = (colour) => (colour === "none" || colour.startsWith("#") ? colour : `var(--logo-${colour}, var(--${colour}))`);

function LogoMark({ shapes, className }) {
  return (
    <svg data-slot="logo-mark" viewBox="0 0 32 32" aria-hidden="true" className={`shrink-0 ${className}`}>
      {shapes.map((shape, index) => {
        const sitsOnAnEarlierShape = shape.shape === "text" && index > 0;
        const paint = {
          fill: colourOfLogoShape(shape.fill ?? (shape.stroke ? "none" : sitsOnAnEarlierShape ? "primary-foreground" : "primary")),
          stroke: colourOfLogoShape(shape.stroke ?? "none"),
          strokeWidth: shape.strokeWidth,
          opacity: shape.opacity,
        };
        if (shape.shape === "circle") return <circle key={index} cx={shape.cx} cy={shape.cy} r={shape.r} {...paint} />;
        if (shape.shape === "rect") return <rect key={index} x={shape.x} y={shape.y} width={shape.width} height={shape.height} rx={shape.radius} {...paint} />;
        if (shape.shape === "path") return <path key={index} d={shape.d} strokeLinecap="round" strokeLinejoin="round" {...paint} />;
        return <text key={index} data-slot="logo-letter" x={shape.x ?? 16} y={shape.y ?? 16} fontSize={shape.size ?? 18} fontWeight={shape.weight ?? 700} textAnchor="middle" dominantBaseline="central" {...paint}>{shape.text}</text>;
      })}
    </svg>
  );
}

const logoSizes = { sm: ["size-6", "text-base"], md: ["size-9", "text-xl"], lg: ["size-14", "text-3xl"] };

function Logo({ props }) {
  const projectsLogo = useContext(ProjectTheme)?.logo;
  const name = props.name?.trim() ?? "";
  const lettermark = [{ shape: "rect", x: 0, y: 0, width: 32, height: 32, radius: 8 }, { shape: "text", text: name.slice(0, 1).toUpperCase() }];
  const [markSize, nameSize] = logoSizes[props.size] ?? logoSizes.md;
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark shapes={projectsLogo ?? lettermark} className={markSize} />
      {name && <span data-slot="logo-name" className={`font-semibold tracking-tight ${nameSize}`}>{name}</span>}
    </div>
  );
}

const shellLayouts = {
  sidebar: { frame: "flex-col md:flex-row", bar: "border-b p-3 md:w-56 md:border-r md:border-b-0", nav: "flex gap-1 overflow-x-auto md:flex-col", item: "text-left", page: "p-6" },
  top: { frame: "flex-col", bar: "flex flex-wrap items-center gap-x-6 gap-y-1 border-b px-6 py-2", nav: "flex gap-1 overflow-x-auto", item: "text-left", page: "mx-auto w-full max-w-5xl p-6" },
  tabs: { frame: "mx-auto w-full max-w-md flex-col border-x", bar: "border-b px-2 py-1", nav: "sticky bottom-0 flex gap-1 border-t bg-sidebar p-2", item: "min-w-0 flex-1 truncate text-center", page: "p-4" },
};

function AppShell({ props, children }) {
  const logo = useContext(ProjectTheme)?.logo;
  const active = props.active ?? props.nav[0];
  const navigation = props.navigation ?? "sidebar";
  const layout = shellLayouts[navigation];
  const hasTabs = navigation === "tabs";
  const Bar = navigation === "sidebar" ? "aside" : "header";
  const nav = (
    <nav aria-label="Main" data-slot={hasTabs ? "sidebar" : undefined} className={layout.nav}>
      {props.nav.map((item) => (
        <button
          key={item}
          type="button"
          data-slot="nav-item"
          data-active={item === active || undefined}
          aria-current={item === active ? "page" : undefined}
          className={`cursor-pointer rounded-md px-2 py-1.5 text-sm whitespace-nowrap ${layout.item} ${item === active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-muted-foreground"}`}
        >
          {item}
        </button>
      ))}
    </nav>
  );
  return (
    <div data-navigation={navigation} className={`flex min-h-screen ${layout.frame}`}>
      <Bar data-slot="sidebar" className={`shrink-0 bg-sidebar ${layout.bar}`}>
        <p data-slot="app-name" className="flex items-center gap-2 px-2 py-2 text-sm font-semibold tracking-tight">
          {logo && <LogoMark shapes={logo} className="size-5" />}
          {props.appName}
        </p>
        {!hasTabs && nav}
      </Bar>
      <div data-slot="page" className={`flex min-w-0 flex-1 flex-col gap-6 ${layout.page}`}>{children}</div>
      {hasTabs && nav}
    </div>
  );
}

const actionButton = "inline-flex h-9 items-center rounded-md px-4 text-sm font-medium whitespace-nowrap shadow-xs";

function PageHeader({ props }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{props.title}</h1>
        {props.description && <p className="mt-1 text-sm text-muted-foreground">{props.description}</p>}
      </div>
      <div className="flex gap-2">
        {props.secondaryAction && <button type="button" data-slot="button" className={`${actionButton} border bg-background`}>{props.secondaryAction}</button>}
        {props.action && <button type="button" data-slot="button" className={`${actionButton} bg-primary text-primary-foreground`}>{props.action}</button>}
      </div>
    </div>
  );
}

const trendColours = { up: "text-success", down: "text-destructive" };

function Stat({ props }) {
  return (
    <div data-slot="card" className="rounded-xl border bg-card p-5 shadow-sm">
      <p className="text-sm text-muted-foreground">{props.label}</p>
      <p data-slot="stat-value" className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{props.value}</p>
      {props.change && <p className={`mt-1 text-xs ${trendColours[props.trend] ?? "text-muted-foreground"}`}>{props.change}</p>}
    </div>
  );
}

const statusBadges = [
  [/^(paid|active|done|completed?|success|successful|approved|shipped|delivered|online|healthy|passed|published|resolved|won|confirmed|accepted|live)$/i, "border-success/30 bg-success/10 text-success"],
  [/^(overdue|failed|error|cancell?ed|rejected|blocked|offline|expired|lost|declined|critical|unpaid|late|suspended)$/i, "border-destructive/30 bg-destructive/10 text-destructive"],
  [/^(pending|in[ -]progress|processing|in[ -]review|review|scheduled|due soon|warning|trial|paused|on[ -]hold|waiting)$/i, "border-warning/30 bg-warning/10 text-warning"],
  [/^(draft|sent|open|new|inactive|archived|invited|closed|none)$/i, "border-border bg-muted text-muted-foreground"],
];

const badgeOfNoKnownStatus = "border-border bg-muted text-muted-foreground";
const badgeOfStatus = (text) => statusBadges.find(([words]) => words.test(text.trim()))?.[1];

function StatusBadge({ text, colours = badgeOfStatus(text) ?? badgeOfNoKnownStatus }) {
  return <span data-slot="badge" className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${colours}`}>{text}</span>;
}

function TableCell({ text }) {
  const colours = badgeOfStatus(text);
  return <td className="px-3 py-2.5 whitespace-nowrap">{colours ? <StatusBadge text={text} colours={colours} /> : text}</td>;
}

function TableWithStatusBadges({ props }) {
  return (
    <div data-slot="table-container" tabIndex={0} role="region" aria-label={props.caption ?? `Table of ${(props.columns ?? []).join(", ")}`} className="w-full overflow-x-auto rounded-md border focus-visible:outline-2 focus-visible:outline-ring">
      <table className="w-full text-left text-sm">
        {props.caption && <caption className="caption-bottom py-2 text-xs text-muted-foreground">{props.caption}</caption>}
        <thead>
          <tr className="border-b bg-muted/50">
            {(props.columns ?? []).map((column) => (
              <th key={column} className="h-10 px-3 font-medium whitespace-nowrap text-muted-foreground">{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(props.rows ?? []).map((row, rowIndex) => (
            <tr key={rowIndex} className="border-b last:border-0">
              {row.map((cell, cellIndex) => <TableCell key={cellIndex} text={String(cell)} />)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const initialsOf = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join("");

function MarkerOfARow({ marker, item, place }) {
  if (marker === "check") return <input type="checkbox" defaultChecked={Boolean(item.done)} aria-label={item.title} className="size-4 shrink-0 accent-primary" />;
  if (marker === "avatar") return <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">{initialsOf(item.title)}</span>;
  if (marker === "number") return <span className="w-5 shrink-0 text-sm text-muted-foreground tabular-nums">{place}</span>;
  return null;
}

function List({ props }) {
  return (
    <ul data-slot="list" className="w-full divide-y">
      {(props.items ?? []).map((item, index) => (
        <li key={index} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <MarkerOfARow marker={props.marker} item={item} place={index + 1} />
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-medium ${item.done ? "text-muted-foreground line-through" : ""}`}>{item.title}</p>
            {item.detail && <p className="text-sm text-muted-foreground">{item.detail}</p>}
          </div>
          {item.meta && <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{item.meta}</span>}
          {item.status && <StatusBadge text={item.status} />}
        </li>
      ))}
    </ul>
  );
}

function Timeline({ props }) {
  return (
    <ol data-slot="timeline" className="grid w-full grid-cols-[max-content_auto_1fr] gap-x-3">
      {(props.items ?? []).map((item, index, items) => (
        <li key={index} className="col-span-3 grid grid-cols-subgrid">
          <span className="text-right text-sm text-muted-foreground tabular-nums">{item.time}</span>
          <span aria-hidden="true" className="flex flex-col items-center">
            <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary" />
            {index < items.length - 1 && <span className="w-px flex-1 bg-border" />}
          </span>
          <div className={`min-w-0 ${index < items.length - 1 ? "pb-5" : ""}`}>
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
              {item.title}
              {item.status && <StatusBadge text={item.status} />}
            </p>
            {item.detail && <p className="text-sm text-muted-foreground">{item.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

const looksOfADay = { done: "border-primary bg-primary text-primary-foreground", missed: "border-dashed text-muted-foreground", today: "border-primary ring-2 ring-primary/40" };

function Calendar({ props }) {
  return (
    <ol data-slot="calendar" className="grid w-full grid-cols-7 gap-1.5">
      {(props.days ?? []).map((day, index) => (
        <li key={index} aria-current={day.state === "today" ? "date" : undefined} className={`flex min-h-14 min-w-0 flex-col items-center justify-center rounded-md border px-1 py-2 text-center ${looksOfADay[day.state] ?? "bg-card"}`}>
          <span className="text-sm font-medium">{day.label}</span>
          {day.note && <span className="w-full truncate text-xs">{day.note}</span>}
          {day.state && <span className="sr-only">, {day.state}</span>}
        </li>
      ))}
    </ol>
  );
}

function Board({ props }) {
  const columns = props.columns ?? [];
  return (
    <div data-slot="board" className={`grid w-full gap-4 ${responsiveColumns[Math.max(1, Math.min(6, columns.length))]}`}>
      {columns.map((column, index) => (
        <section key={index} aria-label={column.title} className="flex min-w-0 flex-col gap-2 rounded-lg bg-muted p-3">
          <p className="flex items-baseline justify-between gap-2 px-1 text-sm font-medium">
            {column.title}
            <span className="text-xs font-normal text-muted-foreground tabular-nums">{column.items.length}</span>
          </p>
          {column.items.map((item, place) => (
            <div key={place} data-slot="card" className="rounded-md border bg-card p-3 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 text-sm font-medium">{item.title}</p>
                {item.status && <StatusBadge text={item.status} />}
              </div>
              {item.detail && <p className="text-sm text-muted-foreground">{item.detail}</p>}
              {item.meta && <p className="mt-2 text-xs text-muted-foreground">{item.meta}</p>}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

function Chart({ props }) {
  const labels = props.labels ?? [];
  const values = labels.map((_, index) => Number(props.values?.[index]) || 0);
  const highest = Math.max(...values, 1);
  const inWords = `${props.label ? `${props.label}: ` : ""}${labels.map((label, index) => `${label} ${values[index]}`).join(", ")}`;
  const caption = props.label && <figcaption className="mt-2 text-xs text-muted-foreground">{props.label}</figcaption>;
  if (props.type === "line") {
    const shareAcross = (index) => (values.length > 1 ? index / (values.length - 1) : 0.5);
    const points = values.map((value, index) => `${shareAcross(index) * 100},${100 - (value / highest) * 92}`).join(" ");
    return (
      <figure data-slot="chart" className="w-full">
        <div role="img" aria-label={inWords} className="relative h-40 w-full">
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-x-1 inset-y-0 h-full w-[calc(100%-0.5rem)] overflow-visible">
            <polygon points={`0,100 ${points} 100,100`} fill="var(--primary)" opacity="0.1" />
            <polyline points={points} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {values.map((value, index) => (
            <span key={index} className="absolute size-2 translate-y-1/2 rounded-full bg-primary ring-2 ring-card" style={{ left: `calc((100% - 0.5rem) * ${shareAcross(index)})`, bottom: `${(value / highest) * 92}%` }} />
          ))}
        </div>
        <div aria-hidden="true" className="mt-2 flex justify-between text-xs text-muted-foreground">
          {labels.map((label, index) => <span key={index}>{label}</span>)}
        </div>
        {caption}
      </figure>
    );
  }
  return (
    <figure data-slot="chart" className="w-full">
      <div role="img" aria-label={inWords} className="flex h-44 gap-2">
        {values.map((value, index) => (
          <div key={index} className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex min-h-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-xs tabular-nums">{value.toLocaleString("en")}</span>
              <span className="w-full max-w-14 rounded-t-sm bg-primary" style={{ height: `${(value / highest) * 80}%` }} />
            </div>
            <span className="truncate text-center text-xs text-muted-foreground">{labels[index]}</span>
          </div>
        ))}
      </div>
      {caption}
    </figure>
  );
}

const { registry } = defineRegistry(catalog, {
  components: { ...shadcnComponents, Card: CardWithRoomyContent, Grid: ResponsiveGrid, Progress: ProgressAsAShareOfItsMax, Stack: FullWidthStack, Table: TableWithStatusBadges, AppShell, Logo, PageHeader, Stat, List, Timeline, Calendar, Board, Chart },
});
const componentsThatShowOnlyABoundValue = new Set(["Input", "Textarea", "Select", "Radio", "Slider", "ToggleGroup", "Tabs", "ButtonGroup"]);
const propsThatHoldAValue = ["value", "selected"];

function withGivenValuesShown(spec) {
  const state = { ...spec.state };
  const elements = Object.fromEntries(
    Object.entries(spec.elements ?? {}).map(([key, element]) => {
      const propName = propsThatHoldAValue.find((name) => element.props?.[name] != null);
      if (!propName || !componentsThatShowOnlyABoundValue.has(element.type)) return [key, element];
      state[key] = element.props[propName];
      return [key, { ...element, props: { ...element.props, [propName]: { $bindState: `/${key}` } } }];
    }),
  );
  return { ...spec, elements, state };
}

const controlsNamedByTheirLabel = '[role="slider"], [role="progressbar"], button[role="combobox"]';
const namesWithoutALabel = { slider: "Value", progressbar: "Progress", combobox: "Choose" };

function makeAccessible(page) {
  for (const control of page.querySelectorAll(controlsNamedByTheirLabel)) {
    if (control.hasAttribute("aria-label")) continue;
    const label = control.closest(".space-y-2")?.querySelector("label")?.textContent.trim();
    control.setAttribute("aria-label", label || namesWithoutALabel[control.getAttribute("role")]);
  }
  for (const tab of page.querySelectorAll('[role="tab"][aria-controls]')) {
    if (!document.getElementById(tab.getAttribute("aria-controls"))) tab.removeAttribute("aria-controls");
  }
  for (const title of page.querySelectorAll('[data-slot="card-title"]:not([role])')) {
    title.setAttribute("role", "heading");
    title.setAttribute("aria-level", "2");
  }
}

const asDesigned = "As designed";
const refreshMilliseconds = 1000;
const widths = { Desktop: "100%", Tablet: "768px", Mobile: "390px" };
const themes = [asDesigned, "Light", "Dark"];
const pathOf = (mockup) => `${mockup.project}/${mockup.name}`;
const controlsThatOpenPages = "a, button:not([role], [aria-expanded], [aria-pressed])";

function useMockupList() {
  const [mockups, setMockups] = useState([]);
  useEffect(() => {
    let isCurrent = true;
    async function refresh() {
      const response = await fetch("/mockups").catch(() => null);
      if (isCurrent && response?.ok) setMockups(await response.json());
    }
    refresh();
    const timer = setInterval(refresh, refreshMilliseconds);
    return () => {
      isCurrent = false;
      clearInterval(timer);
    };
  }, []);
  return mockups;
}

function useHashName() {
  const [hashName, setHashName] = useState(() => location.hash.slice(1));
  useEffect(() => {
    const followHash = () => setHashName(location.hash.slice(1));
    addEventListener("hashchange", followHash);
    return () => removeEventListener("hashchange", followHash);
  }, []);
  return hashName;
}

function useSpec(path, updated) {
  const [spec, setSpec] = useState(null);
  useEffect(() => {
    if (!path) return;
    fetch(`/mockups/${path}.json`)
      .then((response) => (response.ok ? response.json() : null))
      .then((served) => setSpec(served && withGivenValuesShown(served)), () => setSpec(null));
  }, [path, updated]);
  return spec;
}

function useStoredChoice(key, choices) {
  const [choice, setChoice] = useState(() => (choices.includes(localStorage.getItem(key)) ? localStorage.getItem(key) : choices[0]));
  useEffect(() => localStorage.setItem(key, choice), [key, choice]);
  return [choice, setChoice];
}

function useTheme(theme) {
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "Dark");
  }, [theme]);
}

function MockupFrame() {
  const mockups = useMockupList();
  const path = useHashName();
  const selected = mockups.find((mockup) => pathOf(mockup) === path);
  const spec = useSpec(path, `${selected?.updated}-${selected?.themed}`);
  const projectTheme = spec?.projectTheme ?? null;
  const choices = new URLSearchParams(location.search);
  const isDarkByDesign = projectTheme?.mode === "dark" && choices.get("theme") !== "Light";
  useTheme(isDarkByDesign ? "Dark" : choices.get("theme"));
  const chosenColourTheme = themeNames.includes(choices.get("colour")) ? choices.get("colour") : null;
  const colourTheme = chosenColourTheme ?? spec?.theme;
  const look = lookNames.includes(choices.get("look")) ? choices.get("look") : (projectTheme?.look ?? spec?.look);
  useEffect(() => {
    document.documentElement.dataset.theme = colourTheme ?? "neutral";
    document.documentElement.dataset.look = look ?? "classic";
  }, [colourTheme, look]);
  useEffect(() => {
    const page = document.querySelector("main");
    if (page) makeAccessible(page);
  });
  const fillsThePage = spec?.elements?.[spec.root]?.type === "AppShell";
  const openPageNamedAfterControl = (event) => {
    const control = event.target.closest(controlsThatOpenPages);
    const page = control && pageOpenedBy(control.textContent, selected?.project, mockups);
    if (!page) return;
    event.preventDefault();
    top.location.hash = pathOf(page);
  };
  return (
    <main onClick={openPageNamedAfterControl} className={fillsThePage ? "min-h-screen" : "min-h-screen p-6"}>
      {projectTheme && <style>{`${chosenColourTheme ? "" : projectTheme.colourStyles}\n${projectTheme.typeStyles}`}</style>}
      {spec && (
        <ProjectTheme value={projectTheme}>
          <JSONUIProvider key={`${path}-${selected?.updated}`} registry={registry} initialState={spec.state ?? {}}>
            <Renderer spec={spec} registry={registry} />
          </JSONUIProvider>
        </ProjectTheme>
      )}
    </main>
  );
}

function ChoiceGroup({ label, choices, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-md border p-0.5">
      {choices.map((choice) => (
        <button
          key={choice}
          type="button"
          aria-pressed={choice === value}
          onClick={() => onChange(choice)}
          className={`rounded px-2.5 py-1 text-xs ${choice === value ? "bg-accent font-medium" : "text-muted-foreground hover:text-foreground"}`}
        >
          {choice}
        </button>
      ))}
    </div>
  );
}

function StyleMenu({ label, choices, value, onChange }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
      {label}
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className="rounded-md border bg-background px-2 py-1.5 text-xs text-foreground capitalize">
        {choices.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
    </label>
  );
}

function Studio() {
  const mockups = useMockupList();
  const hashName = useHashName();
  const [width, setWidth] = useStoredChoice("mockup-width", Object.keys(widths));
  const [theme, setTheme] = useStoredChoice("mockup-mode", themes);
  const [colourTheme, setColourTheme] = useStoredChoice("mockup-colour-theme", [asDesigned, ...themeNames]);
  const [look, setLook] = useStoredChoice("mockup-look", [asDesigned, ...lookNames]);
  useTheme(theme);
  const newest = mockups[0];
  const newestPath = newest && pathOf(newest);
  useEffect(() => {
    if (newest && newest.updated > performance.timeOrigin) location.hash = newestPath;
  }, [newestPath, newest?.updated]);
  const selectedName = hashName || newestPath;
  const projects = [...new Set(mockups.map((mockup) => mockup.project))].sort();
  return (
    <div className="flex h-screen">
      <nav className="w-56 shrink-0 overflow-y-auto border-r bg-muted/40 p-3 text-sm">
        <p className="px-2 pb-2 font-medium text-muted-foreground">Mockups</p>
        {mockups.length === 0 && <p className="px-2 text-muted-foreground">None yet. Ask the model for one.</p>}
        {projects.map((project) => (
          <section key={project} className="pb-3">
            <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{project}</p>
            {mockups
              .filter((mockup) => mockup.project === project)
              .map((mockup) => (
                <a
                  key={mockup.name}
                  href={`#${pathOf(mockup)}`}
                  className={`block rounded-md px-2 py-1.5 ${pathOf(mockup) === selectedName ? "bg-accent font-medium" : "hover:bg-accent/60"}`}
                >
                  {mockup.name}
                </a>
              ))}
          </section>
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b px-4 py-2">
          <span className="mr-auto truncate text-sm font-medium">{selectedName}</span>
          {selectedName && (
            <a
              href={`/?prototype=1&theme=${theme}&colour=${colourTheme}&look=${look}#${selectedName}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-md border px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              Prototype
            </a>
          )}
          <ChoiceGroup label="Width" choices={Object.keys(widths)} value={width} onChange={setWidth} />
          <ChoiceGroup label="Mode" choices={themes} value={theme} onChange={setTheme} />
          <StyleMenu label="Colour" choices={[asDesigned, ...themeNames]} value={colourTheme} onChange={setColourTheme} />
          <StyleMenu label="Look" choices={[asDesigned, ...lookNames]} value={look} onChange={setLook} />
        </header>
        <div className="flex flex-1 justify-center overflow-auto bg-muted/30">
          {selectedName && (
            <iframe
              title={selectedName}
              src={`/?frame=1&theme=${theme}&colour=${colourTheme}&look=${look}#${selectedName}`}
              style={{ width: widths[width] }}
              className="h-full max-w-full border-x bg-background"
            />
          )}
        </div>
      </div>
    </div>
  );
}

addEventListener(
  "click",
  (event) => {
    const link = event.target.closest?.("a[href]");
    if (link && new URL(link.href, location.href).origin !== location.origin) event.preventDefault();
  },
  true,
);

const viewerChoices = new URLSearchParams(location.search);
const isFrame = viewerChoices.has("frame") || viewerChoices.has("prototype");
createRoot(document.getElementById("root")).render(<StrictMode>{isFrame ? <MockupFrame /> : <Studio />}</StrictMode>);

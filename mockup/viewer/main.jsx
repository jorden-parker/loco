import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { defineRegistry, JSONUIProvider, Renderer } from "@json-render/react";
import { shadcnComponents } from "@json-render/shadcn";
import { catalog } from "../catalog.mjs";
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
  return <div className={`grid ${responsiveColumns[columns]} ${gridGaps[props.gap] ?? gridGaps.md}`}>{children}</div>;
}

const { registry } = defineRegistry(catalog, { components: { ...shadcnComponents, Grid: ResponsiveGrid } });
const refreshMilliseconds = 1000;
const widths = { Desktop: "100%", Tablet: "768px", Mobile: "390px" };
const themes = ["Light", "Dark"];
const pathOf = (mockup) => `${mockup.project}/${mockup.name}`;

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
      .then(setSpec, () => setSpec(null));
  }, [path, updated]);
  return spec;
}

function useStoredChoice(key, choices) {
  const [choice, setChoice] = useState(() => (choices.includes(localStorage.getItem(key)) ? localStorage.getItem(key) : choices[0]));
  useEffect(() => localStorage.setItem(key, choice), [key, choice]);
  return [choice, setChoice];
}

function useTheme(theme) {
  useEffect(() => document.documentElement.classList.toggle("dark", theme === "Dark"), [theme]);
}

function MockupFrame() {
  const mockups = useMockupList();
  const path = useHashName();
  const selected = mockups.find((mockup) => pathOf(mockup) === path);
  const spec = useSpec(path, selected?.updated);
  useTheme(new URLSearchParams(location.search).get("theme"));
  return (
    <main className="min-h-screen p-6">
      {spec && (
        <JSONUIProvider key={`${path}-${selected?.updated}`} registry={registry} initialState={spec.state ?? {}}>
          <Renderer spec={spec} registry={registry} />
        </JSONUIProvider>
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

function Studio() {
  const mockups = useMockupList();
  const hashName = useHashName();
  const [width, setWidth] = useStoredChoice("mockup-width", Object.keys(widths));
  const [theme, setTheme] = useStoredChoice("mockup-theme", themes);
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
          <ChoiceGroup label="Width" choices={Object.keys(widths)} value={width} onChange={setWidth} />
          <ChoiceGroup label="Theme" choices={themes} value={theme} onChange={setTheme} />
        </header>
        <div className="flex flex-1 justify-center overflow-auto bg-muted/30">
          {selectedName && (
            <iframe
              title={selectedName}
              src={`/?frame=1&theme=${theme}#${selectedName}`}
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

const isFrame = new URLSearchParams(location.search).has("frame");
createRoot(document.getElementById("root")).render(<StrictMode>{isFrame ? <MockupFrame /> : <Studio />}</StrictMode>);

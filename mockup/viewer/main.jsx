import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { defineRegistry, JSONUIProvider, Renderer } from "@json-render/react";
import { shadcnComponents } from "@json-render/shadcn";
import { catalog } from "../catalog.mjs";
import "./style.css";

const { registry } = defineRegistry(catalog, { components: shadcnComponents });
const refreshMilliseconds = 1000;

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

function useSelectedName(mockups) {
  const [hashName, setHashName] = useState(() => location.hash.slice(1));
  const newest = mockups[0];
  useEffect(() => {
    const followHash = () => setHashName(location.hash.slice(1));
    addEventListener("hashchange", followHash);
    return () => removeEventListener("hashchange", followHash);
  }, []);
  useEffect(() => {
    if (newest && newest.updated > performance.timeOrigin) location.hash = newest.name;
  }, [newest?.name, newest?.updated]);
  return hashName || newest?.name;
}

function useSpec(name, updated) {
  const [spec, setSpec] = useState(null);
  useEffect(() => {
    if (!name) return;
    fetch(`/mockups/${name}.json`)
      .then((response) => (response.ok ? response.json() : null))
      .then(setSpec, () => setSpec(null));
  }, [name, updated]);
  return spec;
}

function App() {
  const mockups = useMockupList();
  const selectedName = useSelectedName(mockups);
  const selected = mockups.find((mockup) => mockup.name === selectedName);
  const spec = useSpec(selectedName, selected?.updated);
  return (
    <div className="flex min-h-screen">
      <nav className="w-56 shrink-0 border-r bg-muted/40 p-3 text-sm">
        <p className="px-2 pb-2 font-medium text-muted-foreground">Mockups</p>
        {mockups.length === 0 && <p className="px-2 text-muted-foreground">None yet. Ask the model for one.</p>}
        {mockups.map((mockup) => (
          <a
            key={mockup.name}
            href={`#${mockup.name}`}
            className={`block rounded-md px-2 py-1.5 ${mockup.name === selectedName ? "bg-accent font-medium" : "hover:bg-accent/60"}`}
          >
            {mockup.name}
          </a>
        ))}
      </nav>
      <main className="flex-1 p-8">
        {spec && (
          <JSONUIProvider key={`${selectedName}-${selected?.updated}`} registry={registry} initialState={spec.state ?? {}}>
            <Renderer spec={spec} registry={registry} />
          </JSONUIProvider>
        )}
      </main>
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

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

import { createServer } from "node:http";
import { lstat, readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lookNames, themeNames } from "./catalog.mjs";
import { browserPath, checkInBrowser } from "./browser.mjs";
import { pageOpenedBy, slugFor } from "./names.mjs";
import { projectFolderName, writeInsideProject } from "./safe-write.mjs";
import { componentNames, prepareSpec, savedFileFor, toolDescription } from "./spec.mjs";

export { browserPath, componentNames, lookNames, pageOpenedBy, prepareSpec, themeNames, toolDescription };

const viewerDirectory = fileURLToPath(new URL("./public/", import.meta.url));
const mockupFileName = /^[a-z0-9-]+\.json$/;
const mockupPath = /^\/mockups\/([a-z0-9-]+)\/([a-z0-9-]+\.json)$/;
const assetPath = /^\/assets\/[\w.-]+$/;
const contentTypes = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const contentSecurityPolicy = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
const localHostNames = new Set(["127.0.0.1", "localhost"]);

async function isRealFolder(path) {
  return (await lstat(path).catch(() => null))?.isDirectory() ?? false;
}

async function listProject(directory, project) {
  if (!(await isRealFolder(join(directory, project)))) return [];
  const fileNames = await readdir(join(directory, project)).catch(() => []);
  const mockups = await Promise.all(
    fileNames.filter((fileName) => mockupFileName.test(fileName)).map(async (fileName) => {
      const stats = await lstat(join(directory, project, fileName));
      return stats.isFile() ? { project, name: fileName.slice(0, -".json".length), updated: stats.mtimeMs } : null;
    }),
  );
  return mockups.filter(Boolean);
}

async function listMockups(directory) {
  if (!(await isRealFolder(directory))) return [];
  const projects = (await readdir(directory)).filter((project) => projectFolderName.test(project));
  const mockups = (await Promise.all(projects.map((project) => listProject(directory, project)))).flat();
  return mockups.sort((first, second) => second.updated - first.updated);
}

async function readMockup(directory, project, fileName) {
  if (!(await isRealFolder(directory)) || !(await isRealFolder(join(directory, project)))) return null;
  const path = join(directory, project, fileName);
  const stats = await lstat(path).catch(() => null);
  return stats?.isFile() ? readFile(path) : null;
}

async function respond(request, response, directory) {
  const send = (status, body, type = "text/plain") => {
    response.writeHead(status, { "content-type": type, "content-security-policy": contentSecurityPolicy, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    response.end(body);
  };
  const hostName = new URL(`http://${request.headers.host ?? ""}`).hostname;
  if (!localHostNames.has(hostName)) return send(403, "forbidden");
  const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  if (path === "/mockups") return send(200, JSON.stringify(await listMockups(directory)), "application/json");
  if (path.startsWith("/mockups/")) {
    const [, project, fileName] = path.match(mockupPath) ?? [];
    const saved = project && (await readMockup(directory, project, fileName));
    if (!saved) return send(404, "not found");
    const { spec, theme, look } = prepareSpec(JSON.parse(saved));
    return send(200, JSON.stringify({ ...spec, theme: theme ?? "neutral", look: look ?? "classic" }), "application/json");
  }
  const viewerFile = path === "/" ? "index.html" : assetPath.test(path) ? path.slice(1) : null;
  if (!viewerFile) return send(404, "not found");
  const body = await readFile(join(viewerDirectory, viewerFile)).catch(() => null);
  if (!body) return send(503, "The mockup viewer is not built. Run: loco install");
  send(200, body, contentTypes[extname(viewerFile)] ?? "application/octet-stream");
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
}

export async function startStudio({ directory, defaultProject, port = 4747 }) {
  const server = createServer((request, response) => {
    respond(request, response, directory).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  await listen(server, port).catch((error) => {
    if (error.code !== "EADDRINUSE") throw error;
    return listen(server, 0);
  });
  const url = `http://127.0.0.1:${server.address().port}`;

  async function projectStyle(project) {
    const [newest] = (await listProject(directory, project)).sort((first, second) => second.updated - first.updated);
    const saved = newest && (await readMockup(directory, project, `${newest.name}.json`));
    try {
      return prepareSpec(JSON.parse(saved));
    } catch {
      return {};
    }
  }

  async function checked(project, slug) {
    const check = await checkInBrowser(url, `${project}/${slug}`);
    if (!check) return [];
    const lines = [];
    const problems = Object.entries(check.problems).flatMap(([width, found]) => found.map((problem) => `- ${width} width: ${problem}`));
    lines.push(problems.length > 0 ? `Layout problems to fix, by showing an improved spec once:\n${problems.join("\n")}` : "Layout check: no problems at desktop or phone width.");
    if (check.screenshot && !(await writeInsideProject(directory, project, `${slug}.png`, check.screenshot))) {
      lines.push(`Screenshot: ${join(directory, project, `${slug}.png`)}. Read it to check the design, and show an improved spec once if it looks wrong.`);
    }
    return lines;
  }

  async function show(name, input, project = defaultProject, theme, look) {
    const prepared = prepareSpec(input);
    if (prepared.problems.length > 0) {
      return { isError: true, text: `The mockup was not shown. Fix these problems and call show_mockup again:\n${[...prepared.problems, ...prepared.notes].map((problem) => `- ${problem}`).join("\n")}` };
    }
    const slug = slugFor(name, "mockup");
    const projectSlug = slugFor(project ?? "", "mockups");
    const projectsOwn = await projectStyle(projectSlug);
    const chosenTheme = [theme, prepared.theme, projectsOwn.theme].find((candidate) => themeNames.includes(candidate)) ?? "neutral";
    const chosenLook = [look, prepared.look, projectsOwn.look].find((candidate) => lookNames.includes(candidate)) ?? "classic";
    const refusal = await writeInsideProject(directory, projectSlug, `${slug}.json`, savedFileFor(prepared.spec, chosenTheme, chosenLook));
    if (refusal) return { isError: true, text: `The mockup was not saved: ${refusal}` };
    const names = (await listProject(directory, projectSlug)).sort((first, second) => second.updated - first.updated).map((mockup) => mockup.name);
    const repairs = prepared.notes.length > 0 ? [`Repaired while showing it:\n${prepared.notes.slice(0, 8).map((note) => `- ${note}`).join("\n")}`] : [];
    const design = prepared.design.length > 0 ? [`Design problems to fix, by showing an improved spec once:\n${prepared.design.map((problem) => `- ${problem}`).join("\n")}`] : [];
    return {
      isError: false,
      text: [
        `Showing "${slug}" at ${url}/#${projectSlug}/${slug} (saved to ${join(directory, projectSlug, `${slug}.json`)}). Give the user this link exactly as written.`,
        `Prototype: ${url}/?prototype=1#${projectSlug}/${slug} shows it full-window, where clicking a nav item or button opens the project's mockup named page-<its label>. Give the user this link too, exactly as written.`,
        ...repairs,
        ...design,
        ...(await checked(projectSlug, slug)),
        `Mockups in project "${projectSlug}": ${names.join(", ")}`,
      ].join("\n"),
    };
  }

  return { url, show, close: () => new Promise((resolve) => server.close(resolve)) };
}

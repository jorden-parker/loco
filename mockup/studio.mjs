import { createServer } from "node:http";
import { lstat, readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lookNames, themeNames } from "./catalog.mjs";
import { browserPath, checkInBrowser } from "./browser.mjs";
import { pageOpenedBy, slugFor } from "./names.mjs";
import { isRealFolder, projectFolderName, readInsideProject, writeInsideProject } from "./safe-write.mjs";
import { changedTree, changeInputSchema, changeToolDescription, componentNames, outlineOf, outlineOfSpec, prepareSpec, savedFileFor, toolDescription, whereTheNextSectionGoes } from "./spec.mjs";
import { logoPartNames, readTheme, saveTheme, stylesOf, themeFileName, themeInputSchema, themeToolDescription, wordsForAPhoneIn } from "./theme.mjs";

export { browserPath, changeInputSchema, changeToolDescription, componentNames, logoPartNames, lookNames, pageOpenedBy, prepareSpec, saveTheme, themeInputSchema, themeNames, themeToolDescription, toolDescription };

const viewerDirectory = fileURLToPath(new URL("./public/", import.meta.url));
const mockupFileName = /^[a-z0-9-]+\.json$/;
const mockupPath = /^\/mockups\/([a-z0-9-]+)\/([a-z0-9-]+\.json)$/;
const assetPath = /^\/assets\/[\w.-]+$/;
const contentTypes = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const contentSecurityPolicy = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
const localHostNames = new Set(["127.0.0.1", "localhost"]);

async function listProject(directory, project) {
  if (!(await isRealFolder(join(directory, project)))) return [];
  const fileNames = await readdir(join(directory, project)).catch(() => []);
  const themed = (await lstat(join(directory, project, themeFileName)).catch(() => null))?.mtimeMs ?? 0;
  const mockups = await Promise.all(
    fileNames.filter((fileName) => mockupFileName.test(fileName) && fileName !== themeFileName).map(async (fileName) => {
      const stats = await lstat(join(directory, project, fileName));
      return stats.isFile() ? { project, name: fileName.slice(0, -".json".length), updated: stats.mtimeMs, themed } : null;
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
    const saved = project && fileName !== themeFileName && (await readInsideProject(directory, project, fileName));
    if (!saved) return send(404, "not found");
    const { spec, theme, look } = prepareSpec(JSON.parse(saved));
    const projectsOwn = await readTheme(directory, project);
    const projectTheme = projectsOwn ? { look: projectsOwn.look, mode: projectsOwn.mode, logo: projectsOwn.logo, ...stylesOf(projectsOwn) } : undefined;
    return send(200, JSON.stringify({ ...spec, theme: theme ?? "neutral", look: look ?? "classic", projectTheme }), "application/json");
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

const sameSpecAsBefore = (slug) => `Nothing changed: this is the spec "${slug}" already had, so what is listed below is the same as before.`;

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
    const saved = newest && (await readInsideProject(directory, project, `${newest.name}.json`));
    try {
      return prepareSpec(JSON.parse(saved));
    } catch {
      return {};
    }
  }

  async function checked(project, slug, isWhole) {
    const check = await checkInBrowser(url, `${project}/${slug}`);
    if (!check) return [];
    const lines = [];
    const problems = Object.entries(check.problems).flatMap(([width, found]) => found.map((problem) => `- ${width} width: ${problem}`));
    lines.push(problems.length > 0 ? `Layout problems to fix, once, with change_mockup:\n${problems.join("\n")}` : "Layout check: no problems at desktop or phone width.");
    if (check.accessibility) {
      lines.push(
        check.accessibility.length > 0
          ? `Accessibility problems to fix (WCAG 2.2 AA). Fix colours with save_theme and everything else with change_mockup:\n${check.accessibility.map((problem) => `- ${problem}`).join("\n")}`
          : "Accessibility check: no problems found against WCAG 2.2 AA.",
      );
    }
    if (check.missingTypefaces.length > 0) {
      lines.push(`Typefaces to change with save_theme: ${check.missingTypefaces.map((typeface) => `"${typeface}"`).join(", ")} isn't installed on this computer, so the next one in its list is shown. Put an installed one first.`);
    }
    if (check.screenshot && !(await writeInsideProject(directory, project, `${slug}.png`, check.screenshot))) {
      const screenshot = join(directory, project, `${slug}.png`);
      lines.push(
        isWhole
          ? `Screenshot: ${screenshot}. Read it to check the design. If it looks wrong, fix it once with change_mockup. If it looks right, this mockup is done: give the user its links, and make no other page unless they asked for one.`
          : `Screenshot of the first part: ${screenshot}.`,
      );
    }
    return lines;
  }

  async function show(name, input, project = defaultProject, theme, look) {
    const prepared = prepareSpec(input);
    if (prepared.problems.length > 0) {
      return { isError: true, text: `The mockup was not shown. Fix these problems and call show_mockup again:\n${[...prepared.problems, ...prepared.notes].map((problem) => `- ${problem}`).join("\n")}` };
    }
    const givenSlug = slugFor(name, "mockup");
    const slug = `${givenSlug}.json` === themeFileName ? `${givenSlug}-page` : givenSlug;
    const projectSlug = slugFor(project ?? "", "mockups");
    const ownTheme = await readTheme(directory, projectSlug);
    const hasOwnTheme = ownTheme !== null;
    const frame = prepared.spec.elements[prepared.spec.root];
    const wordsForAPhone = frame.type === "AppShell" && frame.props.navigation !== "tabs" && wordsForAPhoneIn(ownTheme?.brand);
    const designProblems = [
      ...(wordsForAPhone
        ? [`brand.people says "${wordsForAPhone}", and the AppShell's navigation is ${frame.props.navigation ?? "sidebar"}, which is laid out for a desk; a product used on a phone has its nav as tabs along the bottom: {"do": "set", "id": "appshell-1", "props": {"navigation": "tabs"}}`]
        : []),
      ...prepared.design,
    ];
    const projectsOwn = await projectStyle(projectSlug);
    const chosenTheme = [theme, prepared.theme, projectsOwn.theme].find((candidate) => themeNames.includes(candidate)) ?? "neutral";
    const chosenLook = [look, prepared.look, projectsOwn.look].find((candidate) => lookNames.includes(candidate)) ?? "classic";
    const file = savedFileFor(prepared.spec, chosenTheme, chosenLook);
    const changedNothing = String(await readInsideProject(directory, projectSlug, `${slug}.json`)) === file;
    const refusal = await writeInsideProject(directory, projectSlug, `${slug}.json`, file);
    if (refusal) return { isError: true, text: `The mockup was not saved: ${refusal}` };
    const names = (await listProject(directory, projectSlug)).sort((first, second) => second.updated - first.updated).map((mockup) => mockup.name);
    const repairs = prepared.notes.length > 0 ? [`Repaired while showing it:\n${prepared.notes.slice(0, 8).map((note) => `- ${note}`).join("\n")}`] : [];
    const design = designProblems.length > 0 ? [`Design problems to fix, once, with change_mockup:\n${designProblems.map((problem) => `- ${problem}`).join("\n")}`] : [];
    return {
      isError: false,
      text: [
        ...(changedNothing ? [sameSpecAsBefore(slug)] : []),
        ...(prepared.isCutShort
          ? [`Showing only the first part of "${slug}" at ${url}/#${projectSlug}/${slug} (saved to ${join(directory, projectSlug, `${slug}.json`)}): the rest of its spec could not be read and was left out, so this mockup is not done. Its first part is saved, so add what is missing to it, one section a call, with change_mockup: {"name": "${slug}", "changes": [{"do": "add", ${whereTheNextSectionGoes(prepared.spec)}, "element": {…}}]}`]
          : [
              `Showing "${slug}" at ${url}/#${projectSlug}/${slug} (saved to ${join(directory, projectSlug, `${slug}.json`)}). Give the user this link exactly as written.`,
              `Prototype: ${url}/?prototype=1#${projectSlug}/${slug} shows it full-window, where clicking a nav item or button opens the project's mockup named page-<its label>, if it has one. Don't make those pages unless the user asked for them. Give the user this link too, exactly as written.`,
            ]),
        ...repairs,
        ...design,
        ...(await checked(projectSlug, slug, !prepared.isCutShort)),
        ...(hasOwnTheme ? [] : [`Project "${projectSlug}" has no theme of its own, so it is shown in the ${chosenLook} look. To give it its own typefaces, colours, corners and logo, call save_theme, as the design skill describes.`]),
        `Elements, by id: ${outlineOfSpec(prepared.spec)}`,
        `Mockups in project "${projectSlug}": ${names.join(", ")}`,
      ].join("\n"),
    };
  }

  async function change(name, changes, project = defaultProject) {
    const givenSlug = slugFor(name, "mockup");
    const slug = `${givenSlug}.json` === themeFileName ? `${givenSlug}-page` : givenSlug;
    const projectSlug = slugFor(project ?? "", "mockups");
    const saved = await readInsideProject(directory, projectSlug, `${slug}.json`);
    const savedSpec = saved && JSON.parse(saved);
    if (!savedSpec?.root) {
      const names = (await listProject(directory, projectSlug)).map((mockup) => mockup.name);
      return { isError: true, text: `There is no mockup "${slug}" in project "${projectSlug}" to change: show it first with show_mockup. Mockups in project "${projectSlug}": ${names.join(", ") || "none"}` };
    }
    const nothingChanged = `Nothing was changed in "${slug}". Fix these and call change_mockup again:\n`;
    const { root, problems, made } = changedTree(savedSpec.root, changes);
    if (problems.length > 0) return { isError: true, text: `${nothingChanged}${problems.map((problem) => `- ${problem}`).join("\n")}\nElements, by id: ${outlineOf(savedSpec.root)}` };
    const shown = await show(name, { ...savedSpec, root }, project);
    const unchanged = `${sameSpecAsBefore(slug)}\n`;
    if (shown.text.startsWith(unchanged)) {
      return { isError: false, text: `Nothing changed in "${slug}": the page was already as ${made === 1 ? "this change says" : "these changes say"}, so what is listed below is the same as before.\n${shown.text.slice(unchanged.length)}` };
    }
    if (shown.isError) return { isError: true, text: `${nothingChanged}${shown.text.split("\n").slice(1).join("\n")}\nElements, by id: ${outlineOf(savedSpec.root)}` };
    return { isError: false, text: `Changed "${slug}": ${made} ${made === 1 ? "change" : "changes"} made. ${shown.text}` };
  }

  return { url, show, change, close: () => new Promise((resolve) => server.close(resolve)) };
}

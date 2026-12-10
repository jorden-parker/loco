import { createServer } from "node:http";
import { lstat, readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { validateSpec } from "@json-render/core";
import { shadcnComponentDefinitions } from "@json-render/shadcn/catalog";
import { catalog } from "./catalog.mjs";
import { projectFolderName, slugFor, writeInsideProject } from "./safe-write.mjs";

export const componentNames = Object.keys(shadcnComponentDefinitions);

const viewerDirectory = fileURLToPath(new URL("./public/", import.meta.url));
const mockupFileName = /^[a-z0-9-]+\.json$/;
const mockupPath = /^\/mockups\/([a-z0-9-]+)\/([a-z0-9-]+\.json)$/;
const assetPath = /^\/assets\/[\w.-]+$/;
const contentTypes = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const contentSecurityPolicy = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
const localHostNames = new Set(["127.0.0.1", "localhost"]);
const propsUnusedInStaticMockups = new Set(["className", "checks", "validateOn"]);
const adviceUnusedInStaticMockups = /\s*(Use \{ \$bindState|Bind on\.press|Use setState|Use checks|validateOn).*$/;

function describeType(jsonSchema) {
  const variants = jsonSchema.anyOf?.filter((variant) => variant.type !== "null");
  if (variants?.length === 1) return describeType(variants[0]);
  if (variants) return variants.map(describeType).join(" or ");
  if (jsonSchema.enum) return jsonSchema.enum.filter((value) => value !== null).join("|");
  if (jsonSchema.type === "array") return `${describeType(jsonSchema.items ?? {})}[]`;
  if (jsonSchema.type === "object" && jsonSchema.properties) {
    return `{${Object.entries(jsonSchema.properties).map(([name, property]) => `${name}: ${describeType(property)}`).join(", ")}}`;
  }
  return Array.isArray(jsonSchema.type) ? jsonSchema.type.filter((type) => type !== "null").join("|") : (jsonSchema.type ?? "any");
}

function isNullable(jsonSchema) {
  return jsonSchema.anyOf?.some((variant) => variant.type === "null") || jsonSchema.type?.includes?.("null");
}

export function toolDescription(directory) {
  const components = Object.entries(shadcnComponentDefinitions).map(([name, definition]) => {
    const properties = z.toJSONSchema(definition.props, { io: "input", unrepresentable: "any" }).properties ?? {};
    const props = Object.entries(properties)
      .filter(([propName]) => !propsUnusedInStaticMockups.has(propName))
      .map(([propName, property]) => `${propName}${isNullable(property) ? "?" : ""}: ${describeType(property)}`);
    return `- ${name}(${props.join("; ")}): ${definition.description.replace(adviceUnusedInStaticMockups, "")}`;
  });
  return [
    `Show a UI mockup to the user in their browser, built from shadcn/ui components. You write no code and start no server: describe the screen as a JSON spec and this tool renders it, saves it to ${directory}/<project>/<name>.json and serves it in its own viewer. Give the user the link exactly as returned, and never make one up.`,
    "Spec format: {root: <key>, elements: {<key>: {type, props, children: [<keys>]}}}. Every element is listed flat in elements; children lists the keys of the elements inside it, in order. Leave out children when empty and any prop marked ?. Write strict JSON: double-quoted keys, no trailing commas, no comments.",
    'Example: {"root":"page","elements":{"page":{"type":"Card","props":{"title":"Sign in"},"children":["email","go"]},"email":{"type":"Input","props":{"label":"Email","name":"email","type":"email"}},"go":{"type":"Button","props":{"label":"Continue"}}}}',
    "Keep each call small, about 20 elements at most. Build a bigger screen in steps: show its outline first, then add each section with update: true.",
    `With update: true, spec.elements holds only the elements to add or replace, and null for each one to remove; the rest of the saved mockup is kept, and root may be left out. To add an element, also resend its parent with the new children list. Use it to change a mockup: if you didn't create it in this conversation, read ${directory}/<project>/<name>.json first for its keys. Without update, the same name replaces the whole mockup.`,
    "The viewer shows each mockup at desktop, tablet and phone widths, and in light and dark mode. Grid columns collapse to one at phone width, so one spec works at every width. Use realistic sample data. To show sample text in an empty field, use placeholder, not value. If the tool reports problems, fix them as it says. The result lists the mockups already in the project.",
    `Each project has its own folder. Leave project out to use the one named after the current folder. When designing from a brief at ${directory}/<project>/brief.md, pass that <project>.`,
    "Components:",
    ...components,
  ].join("\n");
}

function withMissingPropsAsNull(spec) {
  const elements = Object.fromEntries(
    Object.entries(spec.elements ?? {}).map(([key, element]) => {
      const definition = shadcnComponentDefinitions[element?.type];
      if (!definition || typeof element !== "object") return [key, element];
      const missingProps = Object.fromEntries(Object.keys(definition.props.shape).map((name) => [name, null]));
      return [key, { ...element, props: { ...missingProps, ...element.props }, children: element.children ?? [] }];
    }),
  );
  return { ...spec, elements };
}

function withoutEmptyProps(spec) {
  const elements = Object.fromEntries(
    Object.entries(spec.elements).map(([key, { props, children, ...element }]) => [
      key,
      { ...element, props: Object.fromEntries(Object.entries(props ?? {}).filter(([, value]) => value !== null)), ...(children?.length > 0 && { children }) },
    ]),
  );
  return { ...spec, elements };
}

function withOneElementPerLine(spec) {
  const { elements, ...rest } = spec;
  const lines = Object.entries(elements).map(([key, element]) => `${JSON.stringify(key)}:${JSON.stringify(element)}`);
  return `${JSON.stringify(rest).slice(0, -1)},"elements":{\n${lines.join(",\n")}\n}}\n`;
}

function withChanges(saved, changes) {
  const elements = { ...saved.elements, ...changes.elements };
  for (const key of Object.keys(elements)) if (elements[key] === null) delete elements[key];
  return { ...saved, ...changes, elements };
}

function hasElements(spec) {
  return typeof spec?.elements === "object" && spec.elements !== null && !Array.isArray(spec.elements);
}

export function prepareSpec(input) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { spec: input, problems: ["spec must be an object with root and elements"] };
  }
  const spec = withMissingPropsAsNull(input);
  const result = catalog.validate(spec);
  const problems = result.success ? [] : result.error.issues.map((issue) => `${issue.path.join(".") || "spec"}: ${issue.message}`);
  if (typeof spec.root === "string" && spec.elements && typeof spec.elements === "object") {
    if (!(spec.root in spec.elements)) problems.push(`root: "${spec.root}" is not a key of elements`);
    problems.push(...validateSpec(spec).issues.filter((issue) => issue.severity === "error").map((issue) => issue.message));
  }
  return { spec, problems };
}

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
    return saved ? send(200, JSON.stringify(withMissingPropsAsNull(JSON.parse(saved))), "application/json") : send(404, "not found");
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
  const rejectedSpecs = new Map();

  async function savedSpec(project, slug) {
    const saved = await readMockup(directory, project, `${slug}.json`);
    try {
      const spec = saved && JSON.parse(saved);
      return hasElements(spec) ? spec : null;
    } catch {
      return null;
    }
  }

  async function show(name, input, project = defaultProject, isUpdate = false) {
    const slug = slugFor(name, "mockup");
    const projectSlug = slugFor(project ?? "", "mockups");
    const path = `${projectSlug}/${slug}`;
    let sent = input;
    if (isUpdate) {
      const base = rejectedSpecs.get(path) ?? (await savedSpec(projectSlug, slug));
      if (!base || !hasElements(input)) {
        return { isError: true, text: `There is no mockup "${slug}" in project "${projectSlug}" to update, or spec.elements is missing. Call show_mockup without update and send the whole spec: {root, elements}.` };
      }
      sent = withChanges(base, input);
    }
    const { problems } = prepareSpec(sent);
    if (problems.length > 0) {
      const canBeFixedInPlace = hasElements(sent);
      if (canBeFixedInPlace) rejectedSpecs.set(path, sent);
      const howToFix = canBeFixedInPlace ? "call show_mockup again with the same name, update: true and only the corrected elements" : "call show_mockup again with the whole spec";
      return { isError: true, text: `The mockup was not shown. Fix these problems, then ${howToFix}:\n${problems.map((problem) => `- ${problem}`).join("\n")}` };
    }
    rejectedSpecs.delete(path);
    const refusal = await writeInsideProject(directory, projectSlug, `${slug}.json`, withOneElementPerLine(withoutEmptyProps(sent)));
    if (refusal) return { isError: true, text: `The mockup was not saved: ${refusal}` };
    const names = (await listProject(directory, projectSlug)).sort((first, second) => second.updated - first.updated).map((mockup) => mockup.name);
    return {
      isError: false,
      text: `Showing "${slug}" at ${url}/#${projectSlug}/${slug} (saved to ${join(directory, projectSlug, `${slug}.json`)}). Give the user this link exactly as written.\nMockups in project "${projectSlug}": ${names.join(", ")}`,
    };
  }

  return { url, show, close: () => new Promise((resolve) => server.close(resolve)) };
}

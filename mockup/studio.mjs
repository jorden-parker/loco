import { createServer } from "node:http";
import { lstat, readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { validateSpec } from "@json-render/core";
import { shadcnComponentDefinitions } from "@json-render/shadcn/catalog";
import { catalog } from "./catalog.mjs";
import { slugFor, writeInsideFolder } from "./safe-write.mjs";

export const componentNames = Object.keys(shadcnComponentDefinitions);

const viewerDirectory = fileURLToPath(new URL("./public/", import.meta.url));
const mockupFileName = /^[a-z0-9-]+\.json$/;
const assetPath = /^\/assets\/[\w.-]+$/;
const contentTypes = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const contentSecurityPolicy = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
const localHostNames = new Set(["127.0.0.1", "localhost"]);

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

export function toolDescription() {
  const components = Object.entries(shadcnComponentDefinitions).map(([name, definition]) => {
    const properties = z.toJSONSchema(definition.props, { io: "input", unrepresentable: "any" }).properties ?? {};
    const props = Object.entries(properties)
      .filter(([propName]) => propName !== "className")
      .map(([propName, property]) => `${propName}${isNullable(property) ? "?" : ""}: ${describeType(property)}`);
    return `- ${name}(${props.join("; ")}): ${definition.description}`;
  });
  return [
    "Show a UI mockup to the user in their browser, built from shadcn/ui components. You write no code: describe the screen as a JSON spec and this tool renders it, saves it to mockups/<name>.json and returns the link to give the user.",
    "Spec format: {root: <key>, elements: {<key>: {type, props, children: [<keys>]}}}. Every element is listed flat in elements; children lists the keys of the elements inside it, in order. Props marked ? may be left out.",
    'Example: {"root":"page","elements":{"page":{"type":"Card","props":{"title":"Sign in"},"children":["email","go"]},"email":{"type":"Input","props":{"label":"Email","name":"email","type":"email"}},"go":{"type":"Button","props":{"label":"Continue"}}}}',
    "The viewer shows each mockup at desktop, tablet and phone widths, and in light and dark mode. Grid columns collapse to one at phone width, so one spec works at every width. Use realistic sample data. To show sample text in an empty field, use placeholder: value is ignored unless bound to state. If the tool reports problems, fix them and call it again.",
    "Showing the same name again replaces that mockup, so to change one, send its whole updated spec under the same name. If you didn't create it in this conversation, read mockups/<name>.json first and change that, so nothing the user already has is lost. The result lists the mockups that already exist.",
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

async function listMockups(directory) {
  const fileNames = await readdir(directory).catch(() => []);
  const mockups = await Promise.all(
    fileNames.filter((fileName) => mockupFileName.test(fileName)).map(async (fileName) => {
      const stats = await lstat(join(directory, fileName));
      return stats.isFile() ? { name: fileName.slice(0, -".json".length), updated: stats.mtimeMs } : null;
    }),
  );
  return mockups.filter(Boolean).sort((first, second) => second.updated - first.updated);
}

async function readRegularFile(path) {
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
    const fileName = path.slice("/mockups/".length);
    if (!mockupFileName.test(fileName)) return send(404, "not found");
    const body = await readRegularFile(join(directory, fileName));
    return body ? send(200, body, "application/json") : send(404, "not found");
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

export async function startStudio({ directory, port = 4747 }) {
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

  async function show(name, input) {
    const { spec, problems } = prepareSpec(input);
    if (problems.length > 0) {
      return { isError: true, text: `The mockup was not shown. Fix these problems and call show_mockup again:\n${problems.map((problem) => `- ${problem}`).join("\n")}` };
    }
    const slug = slugFor(name, "mockup");
    const refusal = await writeInsideFolder(directory, `${slug}.json`, `${JSON.stringify(spec, null, 2)}\n`);
    if (refusal) return { isError: true, text: `The mockup was not saved: ${refusal}` };
    const names = (await listMockups(directory)).map((mockup) => mockup.name);
    return {
      isError: false,
      text: `Showing "${slug}" at ${url}/#${slug} (saved to ${join(directory, `${slug}.json`)}). Give the user this link.\nMockups in this project: ${names.join(", ")}`,
    };
  }

  return { url, show, close: () => new Promise((resolve) => server.close(resolve)) };
}

import { z } from "zod";
import { validateSpec } from "@json-render/core";
import { catalog, componentDefinitions, themeNames } from "./catalog.mjs";

const invisibleInStaticMockups = new Set(["Dialog", "Drawer", "Popover", "Tooltip"]);
const everyComponentName = Object.keys(componentDefinitions);
export const componentNames = everyComponentName.filter((name) => !invisibleInStaticMockups.has(name));

const propsHiddenFromTheModel = new Set(["className", "checks", "validateOn", "name"]);
const adviceUnusedInStaticMockups = /\s*(Use \{ \$bindState|Bind on\.press|Use setState|Use checks|validateOn).*$/;
const closingBracketFor = { "{": "}", "[": "]" };
const numberedChildrenKey = "children#";
const inputTypes = ["text", "email", "password", "number"];
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isTheme = (value) => themeNames.includes(value);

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
  const components = componentNames.map((name) => {
    const definition = componentDefinitions[name];
    const properties = z.toJSONSchema(definition.props, { io: "input", unrepresentable: "any" }).properties ?? {};
    const props = Object.entries(properties)
      .filter(([propName]) => !propsHiddenFromTheModel.has(propName))
      .map(([propName, property]) => `${propName}${isNullable(property) ? "?" : ""}: ${describeType(property)}`);
    return `- ${name}(${props.join("; ")}): ${definition.description.replace(adviceUnusedInStaticMockups, "")}`;
  });
  return [
    `Show a UI mockup to the user in their browser, built from shadcn/ui components. You write no code and start no server: describe the screen as a JSON spec and this tool renders it, saves it to ${directory}/<project>/<name>.json and serves it in its own viewer. Give the user the link exactly as returned, and never make one up.`,
    "Spec format: a tree of elements, each {type, props, children: [<elements>]}, sent as a JSON string. An element has one children list holding everything inside it. Leave out children when empty and any prop marked ?. Write strict JSON: double-quoted keys, no trailing commas, no comments.",
    'Example: {"type":"AppShell","props":{"appName":"Ledger","nav":["Dashboard","Invoices","Clients"],"active":"Invoices"},"children":[{"type":"PageHeader","props":{"title":"Invoices","description":"12 open, 3 overdue","action":"New invoice"}},{"type":"Grid","props":{"columns":2},"children":[{"type":"Stat","props":{"label":"Outstanding","value":"$12,480","change":"+8% this month","trend":"up"}},{"type":"Stat","props":{"label":"Overdue","value":"$3,200","change":"3 invoices","trend":"down"}}]},{"type":"Card","props":{"title":"Recent invoices"},"children":[{"type":"Table","props":{"columns":["Number","Client","Amount","Status"],"rows":[["INV-1042","Acme Ltd","$1,200","Overdue"],["INV-1043","Globex","$860","Paid"]]}}]}]}',
    "Design rules: start a page with a PageHeader, inside an AppShell when the app has navigation. Show key numbers as Stat in a Grid. Put each section (a table, a form, a list) in its own Card with a title. Lay out side-by-side items with a Grid, not a horizontal Stack. Give a screen one primary Button and make the others secondary. Use realistic sample data: real-looking names, amounts and dates, and 5 to 8 table rows. A status word in a Table cell, such as Paid, Pending or Overdue, is shown as a coloured badge.",
    `theme sets the accent colour: ${themeNames.join(", ")}. Pick the one that suits the product and use it for every mockup in a project.`,
    "The viewer shows each mockup at desktop, tablet and phone widths, and in light and dark mode. Grid columns collapse to one at phone width, so one spec works at every width. To show sample text in an empty field, use placeholder, not value. If the result gives a screenshot path, read it to check your work, and show an improved spec once if it looks wrong. If the tool reports problems, fix them and call it again.",
    `Each project has its own folder. Leave project out to use the one named after the current folder. When designing from a brief at ${directory}/<project>/brief.md, pass that <project>.`,
    `Showing the same name in the same project replaces that mockup, so to change one, send its whole updated spec under the same name. If you didn't create it in this conversation, read ${directory}/<project>/<name>.json first and change that, so nothing the user already has is lost. The result lists the mockups already in the project.`,
    "Components:",
    ...components,
  ].join("\n");
}

function withBalancedBrackets(text) {
  const expectedClosers = [];
  let balanced = "";
  let isInString = false;
  const dropTrailingComma = () => {
    balanced = balanced.replace(/,\s*$/, "");
  };
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (isInString) {
      balanced += character;
      if (character === "\\") balanced += text[++index] ?? "";
      else if (character === '"') isInString = false;
    } else if (character === '"') {
      isInString = true;
      balanced += character;
    } else if (closingBracketFor[character]) {
      expectedClosers.push(closingBracketFor[character]);
      balanced += character;
    } else if (character === "}" || character === "]") {
      const rest = text.slice(index + 1);
      const [enclosing, expected] = expectedClosers.slice(-2).length === 2 ? expectedClosers.slice(-2) : [undefined, expectedClosers.at(-1)];
      const aKeyFollows = /^\s*,\s*"[^"\\]*"\s*:/.test(rest);
      const closesAnElementEarly = character === "}" && expected === "}" && enclosing !== "}" && aKeyFollows;
      const isStrayBetweenItems = character === "}" && expected === "]" && /^\s*(,\s*\{|\])/.test(rest);
      const isStrayBetweenMembers = character === "]" && expected === "}" && aKeyFollows;
      if (!expectedClosers.includes(character) || closesAnElementEarly || isStrayBetweenItems || isStrayBetweenMembers) continue;
      dropTrailingComma();
      while (expectedClosers.at(-1) !== character) balanced += expectedClosers.pop();
      balanced += expectedClosers.pop();
    } else {
      balanced += character;
    }
  }
  if (isInString) balanced += '"';
  dropTrailingComma();
  return balanced + expectedClosers.reverse().join("");
}

function withRepeatedChildrenMerged(value) {
  if (Array.isArray(value)) return value.map(withRepeatedChildrenMerged);
  if (!isRecord(value)) return value;
  const merged = {};
  for (const [key, held] of Object.entries(value)) {
    if (!key.startsWith(numberedChildrenKey)) merged[key] = withRepeatedChildrenMerged(held);
    else merged.children = [...(merged.children ?? []), ...(Array.isArray(held) ? held.map(withRepeatedChildrenMerged) : [])];
  }
  return merged;
}

function parsedKeepingRepeatedChildren(text) {
  let count = 0;
  return withRepeatedChildrenMerged(JSON.parse(text.replace(/"children"(?=\s*:)/g, () => `"${numberedChildrenKey}${count++}"`)));
}

function parseLeniently(text) {
  const balanced = withBalancedBrackets(text);
  for (const [candidate, repair] of [[text, null], [balanced, "had mismatched brackets or commas, which were repaired; check the nesting came out as you meant"]]) {
    try {
      return { value: parsedKeepingRepeatedChildren(candidate), repair };
    } catch {}
  }
  try {
    JSON.parse(balanced);
  } catch (error) {
    const breakAt = Number(/position (\d+)/.exec(error.message)?.[1]);
    const lastWholePart = Math.max(balanced.lastIndexOf("}", breakAt - 1), balanced.lastIndexOf("]", breakAt - 1));
    try {
      const value = parsedKeepingRepeatedChildren(withBalancedBrackets(balanced.slice(0, lastWholePart + 1)));
      return { value, repair: `broke after ${JSON.stringify(balanced.slice(Math.max(0, lastWholePart - 40), lastWholePart + 1))}, so everything after that was left out; send the whole spec again as strict JSON to show the rest` };
    } catch {}
  }
  return null;
}

function asFlatSpec(input) {
  const elements = {};
  const takenKeys = new Set(isRecord(input.elements) ? Object.keys(input.elements) : []);
  const newKey = (element) => {
    const base = typeof element.type === "string" ? element.type.toLowerCase() : "element";
    let number = 1;
    while (takenKeys.has(`${base}-${number}`)) number++;
    takenKeys.add(`${base}-${number}`);
    return `${base}-${number}`;
  };
  const add = (key, element) => {
    elements[key] = element;
    if (isRecord(element) && Array.isArray(element.children)) {
      elements[key] = { ...element, children: element.children.map((child) => (isRecord(child) ? add(newKey(child), child) : child)) };
    }
    return key;
  };
  if (isRecord(input.elements)) {
    const closedOutOfElementsEarly = Object.entries(input).filter(([key, value]) => key !== "elements" && isRecord(value) && typeof value.type === "string");
    for (const [key, element] of [...Object.entries(input.elements), ...closedOutOfElementsEarly]) add(key, element);
    return { ...Object.fromEntries(Object.entries(input).filter(([key]) => !(key in elements))), elements };
  }
  const tree = isRecord(input.root) ? input.root : input;
  if (typeof tree.type !== "string") return input;
  return { root: add(newKey(tree), tree), elements };
}

function asKnownComponent(element, unknownTypes) {
  const type = everyComponentName.find((name) => name.toLowerCase() === String(element.type).toLowerCase());
  if (type) return { ...element, type };
  const words = [element.props?.text, element.props?.label, element.props?.title, element.text, element.label, element.title].find((value) => typeof value === "string");
  const hasChildren = Array.isArray(element.children) && element.children.length > 0;
  const label = element.props?.label ?? element.label;
  const isAField = !hasChildren && typeof label === "string" && (inputTypes.includes(String(element.type).toLowerCase()) || "placeholder" in (element.props ?? element));
  const shownAs = hasChildren ? "is shown as a plain column" : isAField ? "is shown as an Input" : words ? "is shown as plain text" : "was left out";
  const whatHappened = `${JSON.stringify(element.type)} isn't a component, so it ${shownAs}`;
  unknownTypes.set(whatHappened, (unknownTypes.get(whatHappened) ?? 0) + 1);
  if (hasChildren) return { type: "Stack", props: {}, children: element.children };
  if (isAField) return { type: "Input", props: { label, placeholder: element.props?.placeholder ?? element.placeholder, type: inputTypes.find((type) => type === String(element.type).toLowerCase()) } };
  return words ? { type: "Text", props: { text: words } } : null;
}

function withTidyElements(flat, notes) {
  const unknownTypes = new Map();
  const components = Object.entries(flat.elements)
    .filter(([, element]) => isRecord(element))
    .map(([key, element]) => [key, asKnownComponent(element, unknownTypes)])
    .filter(([, element]) => element);
  for (const [what, count] of unknownTypes) notes.push(`${what}${count > 1 ? ` (${count} times)` : ""}; use a component from the list`);
  const kept = new Set(components.map(([key]) => key));
  const elements = Object.fromEntries(
    components.map(([key, element]) => {
      const { type } = element;
      const propNames = Object.keys(componentDefinitions[type]?.props.shape ?? {});
      const { props, children, ...others } = element;
      const tidy = { ...others, type, props: isRecord(props) ? { ...props } : {} };
      for (const name of propNames) {
        if (name === "type" || !(name in others) || name in tidy.props) continue;
        tidy.props[name] = others[name];
        delete tidy[name];
      }
      if (propNames.includes("name")) tidy.props.name ??= key;
      tidy.children = (Array.isArray(children) ? children : []).filter((child) => {
        if (kept.has(child)) return true;
        if (!(child in flat.elements)) notes.push(`"${key}" lists the child ${JSON.stringify(child)}, which isn't defined, so it was left out`);
        return false;
      });
      return [key, tidy];
    }),
  );
  return { ...flat, elements };
}

function withRoot(flat, notes) {
  const parentCounts = {};
  for (const element of Object.values(flat.elements)) {
    for (const child of element?.children ?? []) parentCounts[child] = (parentCounts[child] ?? 0) + 1;
  }
  for (const [key, count] of Object.entries(parentCounts)) {
    if (count > 1) notes.push(`"${key}" is inside ${count} elements, so each of them shows the same thing; give each its own element`);
  }
  if (typeof flat.root === "string" && flat.root in flat.elements) return flat;
  const topKeys = Object.keys(flat.elements).filter((key) => !parentCounts[key]);
  if (topKeys.length === 0) return flat;
  if (flat.root !== undefined || topKeys.length > 1) notes.push(`root ${JSON.stringify(flat.root)} isn't an element, so ${topKeys.join(", ")} ${topKeys.length === 1 ? "is" : "are stacked and"} shown as the page`);
  if (topKeys.length === 1) return { ...flat, root: topKeys[0] };
  const pageKey = ["page", "page-root", "page-root-1"].find((key) => !(key in flat.elements));
  return { ...flat, root: pageKey, elements: { [pageKey]: { type: "Stack", props: { gap: "lg" }, children: topKeys }, ...flat.elements } };
}

function notShown(flat) {
  const shown = new Set();
  const visit = (key) => {
    if (shown.has(key)) return;
    shown.add(key);
    for (const child of flat.elements[key]?.children ?? []) visit(child);
  };
  visit(flat.root);
  return Object.keys(flat.elements).filter((key) => !shown.has(key));
}

function withMissingPropsAsNull(spec) {
  const elements = Object.fromEntries(
    Object.entries(spec.elements ?? {}).map(([key, element]) => {
      const definition = componentDefinitions[element?.type];
      if (!definition || typeof element !== "object") return [key, element];
      const missingProps = Object.fromEntries(Object.keys(definition.props.shape).map((name) => [name, null]));
      return [key, { ...element, props: { ...missingProps, ...element.props }, children: element.children ?? [] }];
    }),
  );
  return { ...spec, elements };
}

function propProblems(spec, notes) {
  const problems = [];
  for (const [key, element] of Object.entries(spec.elements)) {
    const propsSchema = componentDefinitions[element?.type]?.props;
    if (!propsSchema) continue;
    for (const issue of propsSchema.safeParse(element.props).error?.issues ?? []) {
      const holder = issue.path.slice(0, -1).reduce((value, step) => value?.[step], element.props);
      const given = holder?.[issue.path.at(-1)];
      if (issue.code === "invalid_type" && issue.expected === "string" && ["number", "boolean"].includes(typeof given)) holder[issue.path.at(-1)] = String(given);
    }
    for (const issue of propsSchema.safeParse(element.props).error?.issues ?? []) {
      const [propName] = issue.path;
      const isOptional = propsSchema.shape[propName]?.safeParse(null).success;
      if (isOptional && element.props[propName] !== null) {
        notes.push(`${key}.${propName}: ${issue.message}, so it was left out`);
        element.props[propName] = null;
      } else if (!isOptional) {
        problems.push(`elements.${key}.props.${issue.path.join(".")}: ${issue.message}`);
      }
    }
  }
  return problems;
}

export function prepareSpec(input) {
  const notes = [];
  let sent = input;
  if (typeof input === "string") {
    const parsed = parseLeniently(input);
    if (!parsed) return { spec: input, problems: ["spec is not valid JSON, even after repairing brackets and trailing commas. Send it again as strict JSON"], notes };
    if (parsed.repair) notes.push(`the spec's JSON ${parsed.repair}`);
    sent = parsed.value;
  }
  const flat = isRecord(sent) ? asFlatSpec(sent) : sent;
  if (!isRecord(flat) || !isRecord(flat.elements)) return { spec: sent, problems: ["spec must be an element {type, props, children}, or {root, elements}"], notes };
  const { theme, ...withoutTheme } = withRoot(withTidyElements(flat, notes), notes);
  const spec = withMissingPropsAsNull(structuredClone(withoutTheme));
  const result = catalog.validate(spec);
  const problems = result.success ? [] : result.error.issues.map((issue) => `${issue.path.join(".") || "spec"}: ${issue.message}`);
  problems.push(...propProblems(spec, notes));
  if (typeof spec.root === "string" && spec.root in spec.elements) {
    problems.push(...validateSpec(spec).issues.filter((issue) => issue.severity === "error").map((issue) => issue.message));
    const unseen = notShown(spec);
    if (unseen.length > 0) notes.push(`not shown, because no element lists them as a child: ${unseen.join(", ")}`);
  } else {
    problems.push(`root: ${JSON.stringify(spec.root)} is not an element`);
  }
  return { spec, theme: isTheme(theme) ? theme : isTheme(sent.theme) ? sent.theme : undefined, problems, notes };
}

function asTree(spec) {
  const build = (key, path) => {
    const { children, props, ...element } = spec.elements[key];
    const givenProps = Object.fromEntries(Object.entries(props ?? {}).filter(([name, value]) => value !== null && !(name === "name" && value === key)));
    const nested = (children ?? []).filter((child) => !path.includes(child)).map((child) => build(child, [...path, child]));
    return { ...element, props: givenProps, ...(nested.length > 0 && { children: nested }) };
  };
  return build(spec.root, [spec.root]);
}

function withOneElementPerLine(element, indent = "") {
  const { children, ...own } = element;
  const ownJson = `${indent}${JSON.stringify(own)}`;
  if (!children) return ownJson;
  return `${ownJson.slice(0, -1)},"children":[\n${children.map((child) => withOneElementPerLine(child, `${indent} `)).join(",\n")}\n${indent}]}`;
}

export function savedFileFor(spec, theme) {
  return `{"theme":${JSON.stringify(theme)},"root":\n${withOneElementPerLine(asTree(spec))}\n}\n`;
}

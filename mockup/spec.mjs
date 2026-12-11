import { z } from "zod";
import { validateSpec } from "@json-render/core";
import { catalog, componentDefinitions, lookNames, themeNames } from "./catalog.mjs";
import { whatIsWrongWithTheName } from "./names.mjs";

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
const isLook = (value) => lookNames.includes(value);
const isHiddenFromTheModel = (componentName, propName) => propsHiddenFromTheModel.has(propName) && !(componentName === "Avatar" && propName === "name");
const pageExample =
  'Write every page of an app in this frame, with its sections after the PageHeader in the same children list. Page example: {"type":"AppShell","props":{"appName":"Kiln","nav":["Classes","Firings","Members"],"active":"Classes","navigation":"top"},"children":[{"type":"PageHeader","props":{"title":"Classes","description":"3 wheels free today","action":"Book a wheel"}}]}';
const designRules = [
  "Design rules. A good screen is ordered, even and specific:",
  "- Structure: the root is an AppShell when the app has navigation, and its children are a PageHeader, then the sections, with what matters most first. Put each section (a table, a form, a list) in its own Card with a title, and keep what belongs together in one Card.",
  "- Navigation: choose the AppShell navigation from who uses the product, and keep it on every page: sidebar for a desk tool with many sections, top for a product people browse (2 to 5 sections), tabs for a phone app (3 to 5 sections).",
  "- Hierarchy: three sizes of text only: the PageHeader title, Card titles and body. Never use a Heading where a PageHeader or a Card title fits. Give supporting detail Text variant muted, so the main content stands out.",
  "- Even: a Grid row must be full, so make the number of items a multiple of its columns: 3 or 6 items in 3 columns, never 4. Build the items of one Grid from the same components in the same order, so they match. Lay out side-by-side items with a Grid; a horizontal Stack is only for a row of buttons, badges or filters.",
  "- Width: a field stretched across the page looks broken. In a full-width Card, pair fields in a Grid of 2 columns. A short form, such as a sign-in, a confirmation or an empty state, is one Card with maxWidth sm and centered. A Table of more than 3 columns needs the full width, not a column of a Grid.",
  "- Emphasis: one primary Button per screen, counting the PageHeader action. Give every other Button variant secondary, and danger only for deleting. End a form with a horizontal Stack, justify end, holding Cancel (secondary) then the primary Button. Colour carries meaning: keep Badge and Alert for status.",
  "- Numbers: a key number is a Stat, never Text in a Card.",
  '- Content: specific, realistic sample data: full names, formatted amounts such as $12,480, dates, 5 to 8 rows in a Table or a List, a name on every Avatar. No lorem ipsum, "John Doe" or "Item 1". A Button label says what happens: "Save changes", "New invoice". A status word in a Table cell, such as Paid, Pending or Overdue, is shown as a coloured badge.',
  "Sections: put first what this product's people come to do, straight under the PageHeader. Choose each section's component by what it holds and copy its form from the line, with this product's own content. Name sections after the product's own things.",
  '- Things to tick off (habits, tasks, a packing list): {"type":"List","props":{"marker":"check","items":[{"title":"Wedge the clay","detail":"2 kg of stoneware","meta":"Today","done":true},{"title":"Trim Friday\'s bowls"},{"title":"Glaze 6 mugs"}]}}',
  '- Things that move through stages (repairs, orders, applicants): {"type":"Board","props":{"columns":[{"title":"Drying","items":[{"title":"6 mugs","detail":"Ana Reyes","meta":"Fires on Friday"}]},{"title":"Fired","items":[{"title":"Tall vase"}]}]}} with one column per stage, straight on the page.',
  '- What happens when (a day\'s bookings, a history): {"type":"Timeline","props":{"items":[{"time":"10:30","title":"Glazing class","detail":"Bench 2","status":"Booked"},{"time":"14:00","title":"Kiln opens"},{"time":"17:00","title":"Wheels cleaned"}]}}',
  '- Days (a streak, a rota, a month): {"type":"Calendar","props":{"days":[{"label":"Mon","note":"2 classes","state":"done"},{"label":"Tue","state":"today"},{"label":"Wed"}]}} with 7 days for a week.',
  '- People, messages or places to pick from: a List with "marker":"avatar".',
  '- Things with the same facts, to scan (invoices, stock, members): a Card with {"type":"Table","props":{"columns":["Member","Pass","Joined","Status"],"rows":[["Ana Reyes","Monthly","3 Mar","Active"],["Tom Bradley","Day pass","9 Mar","Expired"],["Priya Nair","Monthly","12 Mar","Trial"]]}}',
  "- Things chosen by looking (a shop, recipes, places): a Grid of 3 Cards, each an Image, a title and a line of Text.",
  '- Numbers to watch (takings, stock, visits): a Grid of 3 or 4 Stat, on a page whose job is watching them, each {"type":"Stat","props":{"label":"Wheels booked","value":"14 of 18","change":"+3 on last week","trend":"up"}}',
  '- One number over time (visits a day, sales a month): {"type":"Chart","props":{"type":"line","label":"Bookings a day","labels":["Mon","Tue","Wed"],"values":[12,18,15]}}',
  '- One goal with an end (a budget, a day\'s target): {"type":"Progress","props":{"shape":"ring","value":4,"max":6,"label":"Pieces glazed"}}',
  '- Fields to fill in: one Card per group, with a title and a description, its buttons last: {"type":"Card","props":{"title":"Profile","description":"Shown on your invoices"},"children":[{"type":"Grid","props":{"columns":2},"children":[{"type":"Input","props":{"label":"Full name","value":"Maya Okafor"}},{"type":"Input","props":{"label":"Email","type":"email","value":"maya@northwind.co"}}]},{"type":"Stack","props":{"direction":"horizontal","justify":"end"},"children":[{"type":"Button","props":{"label":"Cancel","variant":"secondary"}},{"type":"Button","props":{"label":"Save changes"}}]}]}',
  "- One thing in detail: a Grid of 2 Cards, its facts and its activity.",
];

function describeType(jsonSchema) {
  const variants = jsonSchema.anyOf?.filter((variant) => variant.type !== "null");
  if (variants?.length === 1) return describeType(variants[0]);
  if (variants) return variants.map(describeType).join(" or ");
  if (jsonSchema.enum) return jsonSchema.enum.filter((value) => value !== null).join("|");
  if (jsonSchema.type === "array") return `${describeType(jsonSchema.items ?? {})}[]`;
  if (jsonSchema.type === "object" && jsonSchema.properties) {
    const required = jsonSchema.required ?? [];
    return `{${Object.entries(jsonSchema.properties).map(([name, property]) => `${name}${required.includes(name) ? "" : "?"}: ${describeType(property)}`).join(", ")}}`;
  }
  return Array.isArray(jsonSchema.type) ? jsonSchema.type.filter((type) => type !== "null").join("|") : (jsonSchema.type ?? "any");
}

function isNullable(jsonSchema) {
  return jsonSchema.anyOf?.some((variant) => variant.type === "null") || jsonSchema.type?.includes?.("null");
}

function signatureOf(name) {
  const properties = z.toJSONSchema(componentDefinitions[name].props, { io: "input", unrepresentable: "any" }).properties ?? {};
  const props = Object.entries(properties)
    .filter(([propName]) => !isHiddenFromTheModel(name, propName))
    .map(([propName, property]) => `${propName}${isNullable(property) ? "?" : ""}: ${describeType(property)}`);
  return `${name}(${props.join("; ")})`;
}

export function toolDescription(directory) {
  const components = componentNames.map((name) => `- ${signatureOf(name)}: ${componentDefinitions[name].description.replace(adviceUnusedInStaticMockups, "")}`);
  return [
    `Show a UI mockup to the user in their browser, built from shadcn/ui components. You write no code and start no server: describe the screen as a JSON spec and this tool renders it, saves it to ${directory}/<project>/<name>.json and serves it in its own viewer. Give the user the link exactly as returned, and never make one up.`,
    "Spec format: a tree of elements, each {type, props, children: [<elements>]}, sent as a JSON string. An element has one children list holding everything inside it. Leave out children when empty and any prop marked ?. Write strict JSON: double-quoted keys, no trailing commas, no comments.",
    pageExample,
    ...designRules,
    `theme sets the accent colour: ${themeNames.join(", ")}. look sets the whole screen's style: classic (plain), friendly (round, soft, roomy), technical (square, dense, monospaced), editorial (serif headings, airy, flat), bold (heavy type, thick outlines). Keep both and the AppShell nav the same for every mockup in a project. Better, give the project a theme of its own with save_theme: its typefaces, colours, corners and logo replace these presets.`,
    "The viewer shows each mockup at desktop, tablet and phone widths, and in light and dark mode. Grid columns collapse to one at phone width, so one spec works at every width. To show sample text in an empty field, use placeholder, not value. If the result lists layout, design or accessibility problems, or its screenshot looks wrong when you read it, fix them once with change_mockup. If the mockup was not shown, fix the problems it reports and call this tool again.",
    "The result also gives a prototype link, where a nav item or button opens the mockup named page-<its label>. Name pages to match, such as page-invoices and page-new-invoice.",
    `Each project has its own folder. Leave project out to use the one named after the current folder. When designing from a brief at ${directory}/<project>/brief.md, pass that <project>.`,
    `Showing the same name in the same project replaces that mockup. To change one, use change_mockup, which changes one element by its id and keeps the rest. If you didn't create it in this conversation, read ${directory}/<project>/<name>.json first, so nothing the user already has is lost. The result lists the mockups already in the project.`,
    "Components:",
    ...components,
  ].join("\n");
}

function withBalancedBrackets(text) {
  const expectedClosers = [];
  let balanced = "";
  let extraClosersAfterElements = 0;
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
      if (isStrayBetweenItems) extraClosersAfterElements++;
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
  return { balanced: balanced + expectedClosers.reverse().join(""), extraClosersAfterElements };
}

function withRepeatedChildrenMerged(value) {
  if (Array.isArray(value)) return value.map(withRepeatedChildrenMerged);
  if (!isRecord(value)) return value;
  const merged = {};
  for (const [key, held] of Object.entries(value)) {
    if (!key.startsWith(numberedChildrenKey)) merged[key] = withRepeatedChildrenMerged(held);
    else if (isRecord(held) && merged.children === undefined) merged.children = withRepeatedChildrenMerged(held);
    else merged.children = [...[merged.children ?? []].flat(), ...(Array.isArray(held) ? held.map(withRepeatedChildrenMerged) : [])];
  }
  return merged;
}

function parsedKeepingRepeatedChildren(text) {
  let count = 0;
  return withRepeatedChildrenMerged(JSON.parse(text.replace(/"children"(?=\s*:)/g, () => `"${numberedChildrenKey}${count++}"`)));
}

const fewestBackslashedQuotesThatAreASlip = 4;

function whereQuotesCarryExtraBackslashes(text) {
  const backslashed = [...text.matchAll(/\\+"/g)];
  if (backslashed.length < fewestBackslashedQuotesThatAreASlip) return null;
  return { count: backslashed.length, before: text.slice(Math.max(0, backslashed[0].index - 40), backslashed[0].index) };
}

function parseLeniently(text) {
  const { balanced, extraClosersAfterElements } = withBalancedBrackets(text);
  const [elements, were, lists, them] = extraClosersAfterElements > 1 ? ["elements", "were", "lists they were", "them"] : ["an element", "was", "list it was", "it"];
  const whatWasRepaired =
    extraClosersAfterElements > 0
      ? `had ${extraClosersAfterElements} extra } after ${elements}, which ${were} ignored, so the children ${lists} in stayed open and what follows is still inside ${them}; a children list closes with ]}, and nothing comes after an element's props but children`
      : "had mismatched brackets or commas, which were repaired; check the nesting came out as you meant";
  for (const [candidate, repair] of [[text, null], [balanced, whatWasRepaired]]) {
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
      const value = parsedKeepingRepeatedChildren(withBalancedBrackets(balanced.slice(0, lastWholePart + 1)).balanced);
      const leftOut = balanced.slice(lastWholePart + 1);
      const leavesAnElementOpen = /^\s*,\s*\{/.test(leftOut);
      const backslashedQuotes = leftOut.match(/\\+"/g)?.length ?? 0;
      const plainQuotes = (leftOut.match(/"/g)?.length ?? 0) - backslashedQuotes;
      const quotesWithExtraBackslashes = /^[\s,{[]*\\+"/.test(leftOut) || backslashedQuotes > plainQuotes ? backslashedQuotes : 0;
      const cause =
        quotesWithExtraBackslashes > 0
          ? `: from there on, each quote has more backslashes in front of it than the quotes at the start of the spec (${quotesWithExtraBackslashes} quotes). Write every quote of the spec exactly as its first ones are written. So`
          : leavesAnElementOpen
            ? ": the next element starts there, but the one before it was never closed. An element with no children ends }}, and one with children ends ]}, before the comma. So"
            : ", so";
      return { value, isCutShort: true, repair: `${extraClosersAfterElements > 0 ? `${whatWasRepaired}. It then ` : ""}broke after ${JSON.stringify(balanced.slice(Math.max(0, lastWholePart - 40), lastWholePart + 1))}${cause} everything after that was left out` };
    } catch {}
  }
  return null;
}

function elementsWrittenAsText(children) {
  if (children.length === 0 || !children.every((child) => typeof child === "string" && child.includes('"type"'))) return null;
  const read = parseLeniently(`[${children.join(",")}]`)?.value;
  return Array.isArray(read) && read.length > 0 && read.every((one) => isRecord(one) && typeof one.type === "string") ? read : null;
}

function asFlatSpec(input, notes) {
  const elements = {};
  const takenKeys = new Set(isRecord(input.elements) ? Object.keys(input.elements) : []);
  const newKey = (element) => {
    const base = typeof element.type === "string" ? element.type.toLowerCase() : "element";
    let number = 1;
    while (takenKeys.has(`${base}-${number}`)) number++;
    takenKeys.add(`${base}-${number}`);
    return `${base}-${number}`;
  };
  const add = (key, given) => {
    const listInsideProps = isRecord(given) && isRecord(given.props) && Array.isArray(given.props.children) ? given.props.children : null;
    const elementsInsideProps = listInsideProps?.some((child) => isRecord(child) && typeof child.type === "string") ? listInsideProps : null;
    const quotedInsideProps = listInsideProps && !elementsInsideProps ? elementsWrittenAsText(listInsideProps) : null;
    const childrenInsideProps = elementsInsideProps ?? quotedInsideProps;
    const itsName = childrenInsideProps && `the ${given.type}${labelOf(given) === given.type ? "" : ` "${labelOf(given)}"`}`;
    if (quotedInsideProps) notes.push(`${itsName} had "children" inside its props as quoted text, so they were read as elements and moved out; write them after props with no quotes around them, as in {"type":…,"props":{…},"children":[{…},{…}]}`);
    if (elementsInsideProps) notes.push(`${itsName} had "children" inside its props, so they were moved out; close props with } before "children", as in {"type":…,"props":{…},"children":[…]}`);
    const { children: asWritten, ...propsAlone } = childrenInsideProps ? given.props : {};
    const element = childrenInsideProps ? { ...given, props: propsAlone, children: [...(Array.isArray(given.children) ? given.children : []), ...childrenInsideProps] } : given;
    elements[key] = element;
    const holdsOneElementNotAList = isRecord(element) && isRecord(element.children) && typeof element.children.type === "string";
    if (holdsOneElementNotAList) notes.push(`the children of ${key} were one element, not a list, so it was put in a list; write "children":[{…}] with square brackets, even for one child`);
    const children = holdsOneElementNotAList ? [element.children] : element?.children;
    if (isRecord(element) && Array.isArray(children)) {
      elements[key] = { ...element, children: children.map((child) => (isRecord(child) ? add(newKey(child), child) : child)) };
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

const partsUnderAnotherName = { weekbar: "Calendar", daybox: "Calendar", kanban: "Board" };

function nearestComponentTo(invented) {
  const name = String(invented).toLowerCase();
  return partsUnderAnotherName[name] ?? componentNames.find((component) => name.endsWith(component.toLowerCase())) ?? componentNames.find((component) => name.startsWith(component.toLowerCase()));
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
  const nearest = nearestComponentTo(element.type);
  const holdsOthers = (componentDefinitions[nearest]?.slots ?? []).length > 0;
  unknownTypes.set(whatHappened, { count: (unknownTypes.get(whatHappened)?.count ?? 0) + 1, nearest: hasChildren && !holdsOthers ? "Grid to put what it holds side by side, or Stack for one under another" : nearest });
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
  if (unknownTypes.size > 0) notes.push(`these are the only components, general parts with none named after a product's own things: ${componentNames.join(", ")}`);
  for (const [what, { count, nearest }] of unknownTypes) notes.push(`${what}${count > 1 ? ` (${count} times)` : ""}; use ${nearest ?? "one of those"}`);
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
      if (propNames.includes("name") && type !== "Logo") tidy.props.name ??= key;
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

const otherNamesForText = ["text", "label", "title", "name", "content", "value"];
const placeOf = (path) => path.reduce((place, step) => (typeof step === "number" ? `${place}[${step}]` : place ? `${place}.${step}` : step), "");
const valueAt = (props, path) => path.reduce((value, step) => value?.[step], props);
const isANumberAsText = (given) => typeof given === "string" && given.trim() !== "" && Number.isFinite(Number(given));

const labelOfANavItem = (item) => (isRecord(item) ? [item.label, item.title, item.name, item.text].find((value) => typeof value === "string") : item);

function withNavAsWords(props, noteOnce) {
  if (!Array.isArray(props.nav) || !props.nav.some(isRecord)) return;
  const current = props.nav.find((item) => isRecord(item) && item.active === true);
  props.nav = props.nav.map(labelOfANavItem).filter((label) => typeof label === "string");
  if (current && props.active == null) props.active = labelOfANavItem(current);
  const howActiveIsWritten = props.active ? ` and the current page as "active": ${JSON.stringify(props.active)}` : "";
  noteOnce(`AppShell nav items are words, so the label of each was used; write nav as ${JSON.stringify(props.nav)}${howActiveIsWritten}`);
}

function whatIsWrongInside(props, issue) {
  const given = valueAt(props, issue.path);
  if (given == null) return `${placeOf(issue.path)} is missing; give it one`;
  const whatItTakes = issue.expected ? `${/^[aeiou]/.test(issue.expected) ? "an" : "a"} ${issue.expected}` : "what it takes";
  return `${placeOf(issue.path)} is ${JSON.stringify(given)}, which is not ${whatItTakes}`;
}

function withoutOptionalValuesItCannotTake(key, element, propsSchema, notes) {
  for (const issue of propsSchema.safeParse(element.props).error?.issues ?? []) {
    const holder = valueAt(element.props, issue.path.slice(0, -1));
    const name = issue.path.at(-1);
    if (issue.path.length < 2 || !isRecord(holder) || holder[name] == null) continue;
    const given = holder[name];
    delete holder[name];
    const isStillWrong = (propsSchema.safeParse(element.props).error?.issues ?? []).some((other) => placeOf(other.path) === placeOf(issue.path));
    if (isStillWrong) holder[name] = given;
    else notes.push(`${key}.${placeOf(issue.path)}: ${issue.message}, so it was left out`);
  }
}

function propProblems(spec, notes) {
  const problems = [];
  const leftOut = new Map();
  const propsAHolderLacks = new Map();
  const propsItDoesNotHave = new Map();
  const noteOnce = (note) => {
    if (!notes.includes(note)) notes.push(note);
  };
  for (const [key, element] of Object.entries(spec.elements)) {
    const propsSchema = componentDefinitions[element?.type]?.props;
    if (!propsSchema) continue;
    if (element.type === "AppShell") withNavAsWords(element.props, noteOnce);
    const usedUnderAnotherName = new Set();
    for (const issue of propsSchema.safeParse(element.props).error?.issues ?? []) {
      const holder = issue.path.slice(0, -1).reduce((value, step) => value?.[step], element.props);
      const given = holder?.[issue.path.at(-1)];
      const wantsText = issue.code === "invalid_type" && issue.expected === "string";
      if (wantsText && ["number", "boolean"].includes(typeof given)) holder[issue.path.at(-1)] = String(given);
      const labelOfAnElement = wantsText && isRecord(given) && issue.path.length === 1 ? labelOfANavItem(isRecord(given.props) ? given.props : given) : null;
      if (typeof labelOfAnElement === "string") {
        holder[issue.path[0]] = labelOfAnElement;
        noteOnce(`${element.type} "${issue.path[0]}" is words, not an element, so its label ${JSON.stringify(labelOfAnElement)} was used; write "${issue.path[0]}": ${JSON.stringify(labelOfAnElement)}`);
      }
      if (issue.code === "invalid_type" && issue.expected === "number" && isANumberAsText(given)) holder[issue.path.at(-1)] = Number(given);
      const otherName = wantsText && issue.path.length === 1 && given == null && otherNamesForText.find((name) => !(name in propsSchema.shape) && typeof element.props[name] === "string");
      if (otherName) {
        element.props[issue.path[0]] = element.props[otherName];
        usedUnderAnotherName.add(otherName);
        noteOnce(`${element.type} has no "${otherName}", so it was used as its "${issue.path[0]}"`);
      }
    }
    withoutOptionalValuesItCannotTake(key, element, propsSchema, notes);
    const ignoredProps = Object.keys(propsSchema.shape).length > 0 ? Object.keys(element.props).filter((name) => !(name in propsSchema.shape) && !usedUnderAnotherName.has(name)) : [];
    if (ignoredProps.length > 0) propsItDoesNotHave.set(element.type, new Set([...(propsItDoesNotHave.get(element.type) ?? []), ...ignoredProps]));
    for (const issue of propsSchema.safeParse(element.props).error?.issues ?? []) {
      const [propName] = issue.path;
      const isOptional = propsSchema.shape[propName]?.safeParse(null).success;
      const isLeaf = element.children.length === 0 && key !== spec.root;
      if (isOptional && element.props[propName] !== null) {
        notes.push(`${key}.${propName}: ${issue.message}, so it was left out`);
        element.props[propName] = null;
      } else if (!isOptional && isLeaf && issue.path.length > 1) {
        if (!leftOut.has(key)) leftOut.set(key, `the ${element.type} was left out, because ${whatIsWrongInside(element.props, issue)}`);
      } else if (!isOptional && isLeaf) {
        leftOut.set(key, `the ${element.type} with no ${propName} was left out; give it ${propName}`);
      } else if (!isOptional && issue.path.length === 1 && element.props[propName] == null) {
        propsAHolderLacks.set(key, [...(propsAHolderLacks.get(key) ?? []), propName]);
      } else if (!isOptional) {
        problems.push(`elements.${key}.props.${issue.path.join(".")}: ${issue.message}`);
      }
    }
  }
  for (const [key, names] of propsAHolderLacks) {
    const { type } = spec.elements[key];
    const whatAnAppShellDraws = type === "AppShell" ? ". It draws the name and the nav itself, so no element is needed for them" : "";
    problems.push(`the ${type} has ${allOf.format(names.map((name) => `no ${name}`))}, so the page can't be shown; write ${names.length > 1 ? "them" : "it"} in its props: ${signatureOf(type)}${whatAnAppShellDraws}`);
  }
  for (const [type, names] of propsItDoesNotHave) {
    const propsItTakes = Object.keys(componentDefinitions[type].props.shape).filter((name) => !isHiddenFromTheModel(type, name));
    notes.push(`${type} has no ${eitherOf.format([...names].sort().map((name) => JSON.stringify(name)))}, so ${names.size > 1 ? "they were" : "it was"} ignored; it takes ${allOf.format(propsItTakes)}`);
  }
  for (const [key, note] of leftOut) {
    delete spec.elements[key];
    noteOnce(note);
  }
  for (const element of Object.values(spec.elements)) {
    if (Array.isArray(element?.children)) element.children = element.children.filter((child) => !leftOut.has(child));
  }
  return problems;
}

const fieldTypes = new Set(["Input", "Select"]);
const narrowCardWidths = new Set(["sm", "md", "lg"]);
const columnCountsWorthSuggesting = [2, 3, 4];
const numberAlone = /^\W*\d[\d.,]*\s*\S{0,3}$/;
const fillerData = /\b(lorem ipsum|john doe|jane doe|john smith|(item|user|option) [0-9])\b/i;
const mostDesignProblems = 6;
const mostColumnsOfANarrowTable = 3;
const mostStatsInARow = 4;
const fewestTablesThatRepeat = 3;
const fewestRowsThatShowAColumnRepeats = 3;
const shortestValueThatIsNoCoincidence = 4;
const timesInWords = ["three", "four", "five", "six"];
const eitherOf = new Intl.ListFormat("en-GB", { type: "disjunction" });
const allOf = new Intl.ListFormat("en-GB", { type: "conjunction" });
const quoted = (labels) => labels.map((label) => `"${label}"`).join(", ");
const labelOf = (element) => element.props.title ?? element.props.label ?? element.props.text ?? element.type;

const boxesThatShowOnlyWhatTheyHold = new Set(["Card", "Stack", "Grid"]);

function idsByKey(spec) {
  const numberOfEachType = new Map();
  const ids = new Map();
  const visit = (key, path) => {
    const element = spec.elements[key];
    const base = element.type.toLowerCase();
    numberOfEachType.set(base, (numberOfEachType.get(base) ?? 0) + 1);
    if (!ids.has(key)) ids.set(key, `${base}-${numberOfEachType.get(base)}`);
    for (const child of element.children.filter((child) => !path.includes(child))) visit(child, [...path, child]);
  };
  visit(spec.root, [spec.root]);
  return ids;
}

function showsNothing(spec, key, seen = new Set()) {
  const element = spec.elements[key];
  if (!element || seen.has(key)) return true;
  seen.add(key);
  return boxesThatShowOnlyWhatTheyHold.has(element.type) && element.children.every((child) => showsNothing(spec, child, seen));
}

function designProblems(spec) {
  const problems = [];
  const primaryButtons = [];
  const stretchedFields = [];
  const pageTitleHeadings = [];
  const numberCards = [];
  const tablesByTheirColumns = new Map();
  const statsInCards = new Map();
  const statLabelsByTheirValue = new Map();
  const visited = new Set();
  let hasPageHeader = false;
  const cardsInCards = [];
  const boardsInCards = [];
  const isInAnAppShell = spec.elements[spec.root].type === "AppShell";
  const isAPhonePage = isInAnAppShell && spec.elements[spec.root].props.navigation === "tabs";
  const idOf = idsByKey(spec);
  const visit = (key, isNarrow, columnsShared, cardAround, isInAnEmptyBox, keyOfCardAround) => {
    if (visited.has(key)) return;
    visited.add(key);
    const { type, props, children } = spec.elements[key];
    const inside = children.map((child) => spec.elements[child]);
    const isAnEmptyBox = boxesThatShowOnlyWhatTheyHold.has(type) && showsNothing(spec, key) && !(type === "Card" && narrowCardWidths.has(props.maxWidth));
    if (isAnEmptyBox && !isInAnEmptyBox) {
      const name = labelOf({ type, props }) === type ? type : `${type} "${labelOf({ type, props })}"`;
      problems.push(`the ${name} (${idOf.get(key)}) has nothing to show in it, so the page shows an empty box; put what it holds into it, such as a List, a Board or a Table, with {"do": "add", "into": "${idOf.get(key)}", "element": {…}}, or take it out`);
    }
    if (type === "Logo" && isInAnAppShell) problems.push("the Logo is inside an AppShell, which already shows the mark and the name beside its nav, so the page shows them twice; take the Logo out");
    const isRow = type === "Stack" && props.direction === "horizontal";
    const columns = type === "Grid" ? Math.max(1, Math.min(6, props.columns ?? 1)) : 1;
    if (inside.length > 1 && inside.length % columns !== 0) {
      const columnsThatFit = columnCountsWorthSuggesting.filter((count) => inside.length % count === 0);
      const fix = columnsThatFit.length > 0 ? `set columns to ${columnsThatFit.join(" or ")}` : "add or remove an item";
      problems.push(`the Grid starting with "${labelOf(inside[0])}" has ${inside.length} items in ${columns} columns, which leaves a gap in its last row; ${fix}`);
    }
    if (type === "Card" && props.title && inside.length > 0 && inside.every((element) => element.type === "Text") && numberAlone.test(inside[0].props.text)) numberCards.push(props.title);
    if (type === "List" && [1, 2].includes(props.items.length)) problems.push(`the List (${idOf.get(key)}) has only ${props.items.length} row${props.items.length > 1 ? "s" : ""}; show 5 to 8 realistic rows`);
    if (type === "Timeline" && [1, 2].includes(props.items.length)) problems.push(`the Timeline (${idOf.get(key)}) has only ${props.items.length} moment${props.items.length > 1 ? "s" : ""}; show 4 or more`);
    if (type === "Table" && [1, 2].includes(props.rows.length)) problems.push(`the Table has only ${props.rows.length} row${props.rows.length > 1 ? "s" : ""}; show 5 to 8 realistic rows`);
    if (type === "Table" && props.rows.length >= fewestRowsThatShowAColumnRepeats) {
      props.columns.forEach((column, place) => {
        const said = props.rows[0][place];
        const saysOneThing = ["string", "number"].includes(typeof said) && `${said}` !== "" && props.rows.every((row) => row[place] === said);
        if (saysOneThing) problems.push(`the Table column "${column}" says "${said}" in all ${props.rows.length} rows, so it tells no row from another; give each row its own value, or leave the column out`);
      });
    }
    if (type === "Table") tablesByTheirColumns.set(props.columns.join("|"), [...(tablesByTheirColumns.get(props.columns.join("|")) ?? []), cardAround ?? props.columns[0]]);
    if (type === "Table" && isAPhonePage && props.columns.length > mostColumnsOfANarrowTable) {
      problems.push(`the Table starting with "${props.columns[0]}" has ${props.columns.length} columns on a phone page, so it scrolls sideways; keep its ${mostColumnsOfANarrowTable} most useful columns, or show its rows as a List`);
    }
    if (type === "Table" && columnsShared > 1 && props.columns.length > mostColumnsOfANarrowTable) {
      problems.push(`the Table starting with "${props.columns[0]}" has ${props.columns.length} columns in a Grid of ${columnsShared} columns, which cuts its last columns off; give a Table of more than ${mostColumnsOfANarrowTable} columns the full width`);
    }
    const titleBesideItsProps = typeof spec.elements[key].title === "string" && !("title" in (componentDefinitions[type]?.props.shape ?? { title: true })) ? spec.elements[key].title : null;
    if (titleBesideItsProps && keyOfCardAround && !spec.elements[keyOfCardAround].props.title) {
      const cardId = idOf.get(keyOfCardAround);
      problems.push(`the ${type} in the Card (${cardId}) has "title" beside its props, and a ${type} takes no title, so the Card has none; give the Card that title with {"do": "set", "id": "${cardId}", "props": {"title": ${JSON.stringify(titleBesideItsProps)}}}`);
    }
    if (type === "Card" && keyOfCardAround) cardsInCards.push([key, keyOfCardAround]);
    if (type === "Board" && keyOfCardAround) boardsInCards.push(keyOfCardAround);
    if (type === "Chart" && props.labels.length !== props.values.length) {
      problems.push(`the Chart${cardAround ? ` in "${cardAround}"` : ""} has ${props.labels.length} labels and ${props.values.length} values, so they don't line up; give it one value for each label`);
    }
    if (type === "Stat" && keyOfCardAround) statsInCards.set(keyOfCardAround, (statsInCards.get(keyOfCardAround) ?? 0) + 1);
    if (type === "Stat" && `${props.value}`.length >= shortestValueThatIsNoCoincidence) statLabelsByTheirValue.set(`${props.value}`, [...(statLabelsByTheirValue.get(`${props.value}`) ?? []), props.label]);
    const wrongWithItsName = type === "AppShell" && typeof props.appName === "string" && whatIsWrongWithTheName(props.appName);
    if (wrongWithItsName) problems.push(`the name "${props.appName}" ${wrongWithItsName}`);
    if (type === "AppShell" && typeof props.active === "string" && Array.isArray(props.nav) && !props.nav.includes(props.active)) {
      problems.push(`active "${props.active}" is not one of the nav items (${quoted(props.nav)}), so none is marked as the current page; write active exactly as one of them is written`);
    }
    if (type === "PageHeader") hasPageHeader = true;
    if (type === "PageHeader" && props.action) primaryButtons.push(props.action);
    if (type === "Button" && !props.disabled && (props.variant ?? "primary") === "primary") primaryButtons.push(props.label);
    if (type === "Heading" && props.level === "h1") pageTitleHeadings.push(props.text);
    if (fieldTypes.has(type) && !isNarrow) stretchedFields.push(props.label);
    const stackedStats = type === "AppShell" || (type === "Stack" && !isRow) ? children.filter((child) => spec.elements[child].type === "Stat") : [];
    if (stackedStats.length > 1) {
      const columnsForThem = stackedStats.length <= mostStatsInARow ? stackedStats.length : `${mostStatsInARow - 1} or ${mostStatsInARow}`;
      const ids = stackedStats.map((stat) => idOf.get(stat));
      const asAGrid = `{"do": "replace", "id": "${ids[0]}", "element": {"type": "Grid", "props": {"columns": ${Math.min(ids.length, mostStatsInARow)}}, "children": [${quoted(ids)}]}}`;
      problems.push(`${stackedStats.length} Stat (${quoted(stackedStats.map((stat) => labelOf(spec.elements[stat])))}) are stacked in a column, each as wide as the page; put them side by side in a Grid of ${columnsForThem} columns with ${asAGrid}`);
    }
    if (type === "Card" || type === "AppShell" || (type === "Stack" && !isRow)) {
      inside.forEach((element, index) => {
        const next = inside[index + 1];
        if (element.type === "Button" && next?.type === "Button" && inside[index - 1]?.type !== "Button") {
          problems.push(`"${element.props.label}" and "${next.props.label}" are stacked in a column; put them side by side in a horizontal Stack`);
        }
      });
    }
    if (inside.length > 0 && type in componentDefinitions && (componentDefinitions[type].slots ?? []).length === 0) {
      const [are, them] = inside.length > 1 ? ["are", "them"] : ["is", "it"];
      const name = labelOf({ type, props }) === type ? type : `${type} "${labelOf({ type, props })}"`;
      problems.push(`the ${name} can't hold other elements, so the ${allOf.format(inside.map((element) => element.type))} in it ${are} not shown; move ${them} out, to come right after the ${type} in the same children list`);
      return;
    }
    const narrowsWhatItHolds = isRow || columns > 1 || (type === "Card" && narrowCardWidths.has(props.maxWidth));
    for (const child of children) visit(child, isNarrow || narrowsWhatItHolds, columns > 1 ? columns : columnsShared, type === "Card" ? labelOf({ type, props }) : cardAround, isInAnEmptyBox || isAnEmptyBox, type === "Card" ? key : keyOfCardAround);
  };
  visit(spec.root, false, 1);
  const rootId = idOf.get(spec.root);
  const frameReplacesTheRoot = hasPageHeader && !isInAnAppShell;
  if (frameReplacesTheRoot) {
    problems.unshift(`the page has a PageHeader but no AppShell around it, so the app's name, logo and nav don't show; make an AppShell the root with {"do": "replace", "id": "${rootId}", "element": {"type": "AppShell", "props": {"appName": …, "nav": […], "active": …, "navigation": …}}}, which keeps what ${rootId} holds`);
  }
  const nameOf = (cardKey) => `the Card "${labelOf(spec.elements[cardKey])}" (${idOf.get(cardKey)})`;
  const howToTakeAway = (cardKey) =>
    cardKey === spec.root
      ? `swap ${rootId} for a Stack with {"do": "replace", "id": "${rootId}", "element": {"type": "Stack"}}, which keeps what it holds`
      : `take ${idOf.get(cardKey)} away and keep what it holds with {"do": "unwrap", "id": "${idOf.get(cardKey)}"}`;
  const isLeftToTheFrame = (cardKey) => frameReplacesTheRoot && cardKey === spec.root;
  const cardsToTakeAway = new Set([...boardsInCards, ...statsInCards.keys()]);
  for (const cardKey of new Set(boardsInCards)) {
    if (!isLeftToTheFrame(cardKey)) problems.push(`the Board is inside ${nameOf(cardKey)}, and its columns are boxes already, which draws boxes inside a box; ${howToTakeAway(cardKey)}`);
  }
  for (const [cardKey, count] of statsInCards) {
    if (isLeftToTheFrame(cardKey)) continue;
    const holdsOnlyStats = spec.elements[cardKey].children.every((child) => spec.elements[child].type === "Stat");
    const asAGrid = `swap ${idOf.get(cardKey)} for a Grid with {"do": "replace", "id": "${idOf.get(cardKey)}", "element": {"type": "Grid", "props": {"columns": ${Math.min(count, mostStatsInARow)}}}}, which keeps its Stat`;
    problems.push(`${nameOf(cardKey)} holds ${count} Stat, and a Stat is a card already, which draws boxes inside a box; ${holdsOnlyStats ? asAGrid : howToTakeAway(cardKey)}`);
  }
  for (const [key, cardKey] of cardsInCards) {
    if (cardKey === spec.root || cardsToTakeAway.has(cardKey)) continue;
    problems.push(`${nameOf(key)} is inside ${nameOf(cardKey)}, which draws a box inside a box; move it out with {"do": "move", "id": "${idOf.get(key)}", "after": "${idOf.get(cardKey)}"}`);
  }
  const cardsInTheRootCard = cardsInCards.filter(([, cardKey]) => cardKey === spec.root).map(([key]) => labelOf(spec.elements[key]));
  if (!frameReplacesTheRoot && !cardsToTakeAway.has(spec.root) && cardsInTheRootCard.length > 0) {
    const cards = cardsInTheRootCard.length > 1 ? "Cards" : "Card";
    problems.push(`${nameOf(spec.root)} is the whole page and holds the ${cards} ${quoted(cardsInTheRootCard)}, which draws a box inside a box; ${howToTakeAway(spec.root)}`);
  }
  for (const [value, [kept, repeated]] of statLabelsByTheirValue) {
    if (repeated) problems.push(`the Stat "${kept}" and the Stat "${repeated}" both show "${value}", so the page says one thing twice; keep "${kept}", and give "${repeated}" a number the page doesn't show yet`);
  }
  for (const titles of tablesByTheirColumns.values()) {
    if (titles.length < fewestTablesThatRepeat) continue;
    const times = timesInWords[titles.length - fewestTablesThatRepeat] ?? `${titles.length}`;
    problems.push(`${titles.length} Tables (${quoted(titles)}) have the same columns, so the page shows one kind of list ${times} times; make them one Table with Tabs or a Status column to tell them apart, or keep only the one the page is for`);
  }
  if (numberCards.length === 1) problems.push(`the Card ${quoted(numberCards)} shows a number as plain text; use a Stat (label, value, change, trend) in its place`);
  if (numberCards.length > 1) problems.push(`the Cards ${quoted(numberCards)} show a number as plain text; use a Stat (label, value, change, trend) in their place`);
  if (primaryButtons.length > 1) problems.push(`${primaryButtons.length} primary buttons (${quoted(primaryButtons)}) compete for attention; keep the main one and give the rest variant secondary`);
  if (stretchedFields.length > 0) problems.push(`${quoted(stretchedFields)} stretch across the page; pair fields in a Grid of 2 columns, or set maxWidth on their Card`);
  if (!hasPageHeader) problems.push(...pageTitleHeadings.map((title) => `"${title}" is a Heading; make the page title a PageHeader (title, description, action)`));
  if (!hasPageHeader && pageTitleHeadings.length === 0 && spec.elements[spec.root].type === "AppShell") {
    problems.push("the page has no PageHeader, so nothing says which page this is; make a PageHeader (title, description, action) the first child of the AppShell");
  }
  const filler = fillerData.exec(JSON.stringify(Object.values(spec.elements).map((element) => element.props)))?.[0];
  if (filler) problems.push(`"${filler}" is filler; use specific, realistic names, amounts and dates`);
  return problems.slice(0, mostDesignProblems);
}

export function prepareSpec(input) {
  const notes = [];
  let sent = input;
  let isCutShort = false;
  if (typeof input === "string") {
    const parsed = parseLeniently(input);
    const backslashed = !parsed && whereQuotesCarryExtraBackslashes(input);
    if (backslashed) {
      return { spec: input, problems: [`spec is not valid JSON: after ${JSON.stringify(backslashed.before)}, each quote has more backslashes in front of it than the quotes at the start of the spec (${backslashed.count} quotes). Write every quote of the spec exactly as its first ones are written, and send the whole spec again`], notes };
    }
    if (!parsed) return { spec: input, problems: ["spec is not valid JSON, even after repairing brackets and trailing commas. Send it again as strict JSON"], notes };
    if (parsed.repair) notes.push(`the spec's JSON ${parsed.repair}`);
    sent = parsed.value;
    isCutShort = Boolean(parsed.isCutShort);
  }
  const flat = isRecord(sent) ? asFlatSpec(sent, notes) : sent;
  if (!isRecord(flat) || !isRecord(flat.elements)) return { spec: sent, problems: ["spec must be an element {type, props, children}, or {root, elements}"], notes };
  const { theme, look, ...withoutStyle } = withRoot(withTidyElements(flat, notes), notes);
  const spec = withMissingPropsAsNull(structuredClone(withoutStyle));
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
  const style = { theme: [theme, sent.theme].find(isTheme), look: [look, sent.look].find(isLook) };
  return { spec, ...style, problems, notes, isCutShort, design: problems.length === 0 ? designProblems(spec) : [] };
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

export function savedFileFor(spec, theme, look) {
  return `{"theme":${JSON.stringify(theme)},"look":${JSON.stringify(look)},"root":\n${withOneElementPerLine(asTree(spec))}\n}\n`;
}

const kindsOfChange = ["set", "remove", "unwrap", "replace", "add", "move"];

export const changeInputSchema = {
  type: "object",
  properties: {
    name: { type: "string", description: "The mockup's name, as given to show_mockup" },
    changes: {
      type: "array",
      description: "The changes, made in order",
      items: {
        type: "object",
        properties: {
          do: {
            type: "string",
            enum: kindsOfChange,
            description: "set: change props of the element id. remove: take the element id out, with what it holds. unwrap: take the element id away and leave what it holds in its place. replace: put element where id is; an element with no children of its own keeps what id held. add: put element on the page, after one element or into one. move: move the element id, after one element or into one",
          },
          id: { type: "string", description: 'The element to change, by its id under "Elements, by id", such as card-1' },
          props: { type: "object", description: "For set: only the props that change. null takes a prop away" },
          element: { description: "For replace and add: the new element {type, props, children}. A child may be the id of an element on the page, which moves it in" },
          after: { type: "string", description: "For add and move: the id of the element it comes right after" },
          into: { type: "string", description: "For add and move: the id of the element that holds it, as its last child. Give after or into" },
        },
        required: ["do"],
      },
    },
    project: { type: "string", description: "The project, as given to show_mockup. Leave out to use the current folder's name" },
  },
  required: ["name", "changes"],
};

export function changeToolDescription() {
  return [
    "Change a mockup that show_mockup has shown, without sending its spec again. Use it for every fix: it changes only the elements you name, so the rest of the page stays as it is and can't break.",
    'Each element has an id, such as card-1 or table-1. show_mockup and change_mockup list them under "Elements, by id", where an element is followed by the ones it holds, in square brackets.',
    'One call makes one or more changes: {"do": "set", "id": …, "props": {…}} changes props, {"do": "remove", "id": …} takes an element out with what it holds, {"do": "unwrap", "id": …} takes an element away and leaves what it holds in its place, {"do": "replace", "id": …, "element": {…}} swaps it for a new one, which keeps what the old one held when it has no children of its own, {"do": "add", "element": {…}, "after": …} adds one after another ("into" adds it as the last child), and {"do": "move", "id": …, "after": …} moves one.',
    'A new element may name elements that are on the page as its children, by id, which moves them into it: {"do": "add", "element": {"type": "Grid", "props": {"columns": 3}, "children": ["stat-1", "stat-2", "stat-3"]}, "after": "pageheader-1"}.',
    "The answer shows the page again with its checks, and lists the ids as they are now.",
  ].join("\n");
}

function elementsById(root) {
  const numberOfEachType = new Map();
  const found = new Map();
  const visit = (element) => {
    const base = typeof element.type === "string" ? element.type.toLowerCase() : "element";
    numberOfEachType.set(base, (numberOfEachType.get(base) ?? 0) + 1);
    found.set(`${base}-${numberOfEachType.get(base)}`, element);
    for (const child of element.children ?? []) visit(child);
  };
  visit(root);
  return found;
}

export function outlineOf(root) {
  const idOf = new Map([...elementsById(root)].map(([id, element]) => [element, id]));
  const written = (element) => {
    const title = element.type === "Card" && element.props?.title ? ` ${JSON.stringify(element.props.title)}` : "";
    return `${idOf.get(element)}${title}${element.children?.length ? ` [${element.children.map(written).join(", ")}]` : ""}`;
  };
  return written(root);
}

export const outlineOfSpec = (spec) => outlineOf(asTree(spec));

export function whereTheNextSectionGoes(spec) {
  const root = asTree(spec);
  const idOf = new Map([...elementsById(root)].map(([id, element]) => [element, id]));
  const lastSection = root.children?.at(-1);
  return lastSection
    ? { what: `the section that comes after ${idOf.get(lastSection)}`, where: `"after": "${idOf.get(lastSection)}"` }
    : { what: "its first section", where: `"into": "${idOf.get(root)}"` };
}

const bareIdsInAList = /(?<=[[,]\s*)[a-z]+-\d+(?=\s*[,\]])/g;

function isJson(text) {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function asListOfChanges(given) {
  const changes = typeof given === "string" ? parseLeniently(isJson(given) ? given : given.replace(bareIdsInAList, '"$&"'))?.value : given;
  return isRecord(changes) ? [changes] : changes;
}

export function changedTree(savedRoot, given) {
  const changes = asListOfChanges(given);
  if (!Array.isArray(changes) || changes.length === 0) return { problems: ['changes must be a list of at least one change, such as {"do": "set", "id": "card-1", "props": {"title": "Today"}}'] };
  const page = { children: [structuredClone(savedRoot)] };
  const byId = elementsById(page.children[0]);
  const idOf = new Map([...byId].map(([id, element]) => [element, id]));
  const holderOf = (wanted, within = page) => ((within.children ?? []).includes(wanted) ? within : ((within.children ?? []).map((child) => holderOf(wanted, child)).find(Boolean) ?? null));
  const holds = (element, wanted) => element === wanted || (element.children ?? []).some((child) => holds(child, wanted));
  const takeOutOfTheirPlaces = (unwanted, exceptIn, within = page) => {
    if (!within.children) return;
    within.children = within.children.filter((child) => !unwanted.includes(child));
    for (const child of within.children) if (child !== exceptIn) takeOutOfTheirPlaces(unwanted, exceptIn, child);
  };
  const problems = [];
  const removals = [];
  const movedIntoANewElement = new Set();
  const whyItIsGone = (id, element) => {
    const removal = removals.find((made) => made.element !== element && holds(made.element, element));
    return removal
      ? `${id} was taken out by change ${removal.change}, which removed ${removal.id} with what it holds; to take ${removal.id} away and keep what it holds, use {"do": "unwrap", "id": "${removal.id}"}`
      : `${id} was taken out by an earlier change`;
  };
  changes.forEach((change, index) => {
    const say = (problem) => problems.push(`change ${index + 1}: ${problem}`);
    if (!isRecord(change) || !kindsOfChange.includes(change.do)) return say(`"do" is ${JSON.stringify(change?.do)}, which is not one of ${eitherOf.format(kindsOfChange)}`);
    const found = (id) => byId.get(id) ?? (say(`no element has the id ${JSON.stringify(id)}`), null);
    const target = change.do === "add" ? null : found(change.id);
    if (change.do !== "add" && !target) return;
    const holder = target && holderOf(target);
    if (change.do === "remove" && movedIntoANewElement.has(target)) return;
    if (change.do === "set") {
      if (!isRecord(change.props)) return say('set needs "props", the props to change');
      target.props = Object.fromEntries(Object.entries({ ...target.props, ...change.props }).filter(([, value]) => value !== null));
      return;
    }
    const whatTheRootCantBe = { remove: "removed", move: "moved", unwrap: "unwrapped" }[change.do];
    if (whatTheRootCantBe) {
      if (!holder) return say(whyItIsGone(change.id, target));
      if (holder === page) return say(`${change.id} is the root of the page, so it can't be ${whatTheRootCantBe}; change its props with set, or swap it with replace, which keeps what it holds`);
    }
    if (change.do === "remove") {
      holder.children = holder.children.filter((child) => child !== target);
      removals.push({ id: change.id, element: target, change: index + 1 });
      return;
    }
    if (change.do === "unwrap") {
      holder.children = holder.children.flatMap((child) => (child === target ? (target.children ?? []) : [child]));
      return;
    }
    const given = typeof change.element === "string" ? parseLeniently(change.element)?.value : change.element;
    const element = change.do === "move" ? target : given;
    if (!isRecord(element) || typeof element.type !== "string") return say(`${change.do} needs "element", the new element {type, props, children}`);
    const [idsUnderAnotherName] = change.do === "move" ? [] : Object.entries(element.props ?? {}).filter(([, value]) => Array.isArray(value) && value.length > 0 && value.every((one) => byId.has(one)));
    if (idsUnderAnotherName) return say(`the ${element.type} holds other elements in "children", not in "${idsUnderAnotherName[0]}"; write "children": ${JSON.stringify(idsUnderAnotherName[1])}`);
    const takenIn = [];
    const problemsSoFar = problems.length;
    const theElementNamed = (id) => {
      const named = found(id);
      if (named) takenIn.push(named);
      return named;
    };
    const withTheElementsItNames = (one) =>
      Array.isArray(one.children) ? { ...one, children: one.children.map((child) => (typeof child === "string" ? theElementNamed(child) : isRecord(child) ? withTheElementsItNames(child) : child)) } : one;
    const placed = change.do === "move" ? element : withTheElementsItNames(element);
    if (problems.length > problemsSoFar) return;
    for (const one of takenIn) movedIntoANewElement.add(one);
    const theRoot = takenIn.find((one) => holderOf(one) === page);
    if (theRoot) return say(`${idOf.get(theRoot)} is the root of the page, so it can't go into a new element`);
    const [inner, outer] = takenIn.flatMap((one) => takenIn.filter((other) => other !== one && holds(other, one)).map((other) => [one, other]))[0] ?? [];
    if (inner) return say(`${idOf.get(inner)} is inside ${idOf.get(outer)}, and the new element names both; name only ${idOf.get(outer)}`);
    if (change.do === "replace") {
      if (!holder) return say(whyItIsGone(change.id, target));
      const takenInAroundIt = takenIn.find((one) => one !== target && holds(one, target));
      if (takenInAroundIt) return say(`${change.id} is inside ${idOf.get(takenInAroundIt)}, which the new element takes in, so the new element can't go where ${change.id} is`);
      const keepsWhatWasHeld = placed.children === undefined && (componentDefinitions[placed.type]?.slots ?? []).length > 0;
      const replacement = keepsWhatWasHeld ? { ...placed, children: target.children } : placed;
      holder.children = holder.children.map((child) => (child === target ? replacement : child));
      takeOutOfTheirPlaces(takenIn, replacement);
      return;
    }
    if (change.after === undefined && change.into === undefined) return say(`${change.do} needs "after" or "into", the id of the element it comes after or goes into`);
    const anchorId = change.after ?? change.into;
    const anchor = found(anchorId);
    if (!anchor) return;
    if (change.do === "move" && holds(target, anchor)) return say(`${change.id} can't be moved after or into itself or an element it holds`);
    const afterOrInto = change.after === undefined ? "into" : "after";
    const takenInAroundIt = takenIn.find((one) => holds(one, anchor) && (one !== anchor || afterOrInto === "into"));
    if (takenInAroundIt === anchor) return say(`the new element takes in ${anchorId}, so it can't go into it`);
    if (takenInAroundIt) return say(`${anchorId} is inside ${idOf.get(takenInAroundIt)}, which the new element takes in, so the new element can't go ${afterOrInto} it`);
    if (!holds(page, anchor)) return say(whyItIsGone(anchorId, anchor));
    const newHolder = afterOrInto === "into" ? anchor : holderOf(anchor);
    if (newHolder === page) return say(`${change.after} is the root of the page, so nothing comes after it; use "into": ${JSON.stringify(change.after)}`);
    if (change.do === "move") holder.children = holder.children.filter((child) => child !== target);
    const siblings = newHolder.children ?? [];
    const place = afterOrInto === "into" ? siblings.length : siblings.indexOf(anchor) + 1;
    newHolder.children = [...siblings.slice(0, place), placed, ...siblings.slice(place)];
    takeOutOfTheirPlaces(takenIn, placed);
  });
  return { root: page.children[0], problems, made: changes.length };
}

import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { lookNames } from "./catalog.mjs";
import { logoParts } from "./logo-parts.mjs";
import { slugFor, whatIsWrongWithTheName } from "./names.mjs";
import { isRealFolder, projectFolderName, readInsideProject, writeInsideProject } from "./safe-write.mjs";

export const themeFileName = "theme.json";
const colourTokens = [
  "background", "foreground", "card", "card-foreground", "popover", "popover-foreground", "primary", "primary-foreground",
  "secondary", "secondary-foreground", "muted", "muted-foreground", "accent", "accent-foreground", "destructive", "border", "input", "ring",
  "sidebar", "sidebar-foreground", "sidebar-primary", "sidebar-primary-foreground", "sidebar-accent", "sidebar-accent-foreground", "sidebar-border", "sidebar-ring",
];
const palettes = { colours: "light mode", dark: "dark mode" };
const fontRoles = ["heading", "body"];
const modes = ["light", "dark"];
const logoColours = ["primary", "primary-foreground", "foreground", "background", "none"];
const mostLogoShapes = 12;
const logoShapeNames = ["circle", "rect", "path", "text"];
export const logoPartNames = Object.keys(logoParts);
const strokeOfALinePart = 3.5;
const thinnestLineOfAPart = 2;
const [smallestPart, largestPart] = [8, 28];
const whatEachLogoShapeTakes = { circle: ["cx", "cy", "r"], rect: ["x", "y", "width", "height"], path: ["d"], text: ["text"] };
const hexColour = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
const fontFamilyList = /^[\w ,'"-]{1,200}$/;
const genericFamily = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+)$/i;
const placesOfLogoText = { x: [-64, 96], y: [-64, 96], size: [2, 40], weight: [100, 900] };
const pathData = /^[MmLlHhVvCcSsQqTtAaZz\d\s,.eE+-]{1,600}$/;
const lengthWithUnit = /^(\d+(?:\.\d+)?)(px|rem)?$/;
const nearBlack = "#0a0a0a";
const nearWhite = "#fafafa";
const lightestDarkSurface = "#2c2c30";
const darkestLightSurface = 0.4;
const leastContrast = { text: 4.5 };
const percentOfTextInSecondaryText = 72;
const percentOfTextInAMutedSurface = 6;
const surfacesWithText = ["card", "popover", "muted", "secondary", "accent", "sidebar"];
const seedColours = ["primary", "background", "foreground"];
const defaultSansFamilies = ["inter", "system-ui", "-apple-system", "blinkmacsystemfont", "segoe ui", "roboto", "arial", "helvetica", "helvetica neue", "open sans", "sf pro", "sf pro text", "sf pro display", "ui-sans-serif", "sans-serif"];
const defaultBlue = { hue: [250, 285], lightness: [0.42, 0.72], leastChroma: 0.18 };
const strongest = ":root:root:root";
const headingParts = 'h1,h2,h3,[data-slot="card-title"],[data-slot="app-name"],[data-slot="stat-value"],[data-slot="logo-name"],[data-slot="logo-letter"]';

const brandLines = [
  { line: "product", guidance: "What it does, in one plain sentence", example: "Books a wheel at a pottery studio." },
  { line: "people", guidance: "Who uses it, on what device, in what state of mind", example: "A hobby potter, on a phone, with clay on their hands." },
  { line: "promise", guidance: "The one thing it gives them that the alternatives don't", example: "A free wheel in two taps." },
  { line: "personality", guidance: "Three adjectives a competitor couldn't also claim, and one it is not", example: "Earthy, unhurried, hand-made. Not corporate." },
  { line: "world", guidance: "Three real things found where it is used, with their colour or material", example: "Red-brown wet clay, a brick kiln's arch, a maker's brass stamp." },
  { line: "name", guidance: "The user's name for it. If it has none, one short word that hints at the promise", example: "Kiln" },
  { line: "signature", guidance: "The one thing people will remember seeing, which follows from the lines before it", example: "A slab heading on clay-coloured paper." },
];
const brandLineNames = brandLines.map(({ line }) => line);
const adjectivesEveryProductClaims = ["simple", "modern", "professional", "clean", "sleek", "intuitive", "user-friendly"];
const fewestThingsInAWorld = 3;
const fewestSharedChoicesThatLookTheSame = 2;
const leastChromaOfAHue = 0.03;
const widestSameHue = 20;
const allOf = new Intl.ListFormat("en-GB", { type: "conjunction" });
const eitherOf = new Intl.ListFormat("en-GB", { type: "disjunction" });
const hueOfEachColourWord = { red: 29, orange: 55, brown: 60, yellow: 100, gold: 88, green: 142, teal: 190, turquoise: 190, blue: 250, navy: 264, purple: 315, violet: 300, pink: 0 };
const coloursAHueIsCalled = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"];
const thingsNamedForTheirColour = [
  "black", "white", "grey", "gray", "silver", "charcoal", "cream", "ivory", "beige", "tan", "khaki", "golden", "crimson", "scarlet", "maroon", "burgundy", "coral", "tomato", "rust", "terracotta",
  "clay", "copper", "bronze", "brass", "amber", "mustard", "ochre", "sand", "olive", "lime", "moss", "forest", "mint", "sage", "emerald", "jade", "cyan", "aqua", "sky", "indigo", "lavender", "lilac",
  "plum", "magenta", "rose", "peach", "salmon",
];
const anyColour = new RegExp(`\\b(${[...Object.keys(hueOfEachColourWord), ...thingsNamedForTheirColour].join("|")})\\b`, "i");
const colourWords = new RegExp(`\\b(${Object.keys(hueOfEachColourWord).join("|")})\\b`, "g");
const widestHueOfAColourWord = 35;
const lightestDarkPage = 0.18;
const lightestBrown = 0.6;
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isNumberBetween = (value, least, most) => typeof value === "number" && value >= least && value <= most;
const asKebabCase = (name) => name.replace(/^--/, "").replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

export const themeInputSchema = {
  type: "object",
  properties: {
    project: { type: "string", description: "The project folder, such as habit-tracker. Leave out to use the current folder's name" },
    brand: {
      type: "object",
      properties: Object.fromEntries(brandLines.map(({ line, guidance, example }) => [line, { type: ["string", "null"], description: `${guidance}, such as ${JSON.stringify(example)}` }])),
      description: "Write this first, before any look: the product in seven lines of its own. The typefaces, colours and logo below come from these lines",
    },
    look: { type: "string", enum: lookNames, description: "The preset look to start from, which sets spacing, borders and shadows. Pick it by brand.personality: classic (careful, official), friendly (warm, personal), technical (exact, efficient), editorial (calm, thoughtful), bold (loud, young)" },
    mode: { type: "string", enum: modes, description: "dark if the product is dark by default" },
    colours: { type: "object", additionalProperties: { type: ["string", "null"] }, description: 'Light mode colour tokens as hex, such as {"primary": "#c43d22", "background": "#fff8f3", "foreground": "#2b1d16"}. primary is the hue of a thing on brand.world' },
    dark: { type: "object", additionalProperties: { type: ["string", "null"] }, description: "Dark mode colour tokens as hex. Leave out to have them worked out from primary" },
    fonts: {
      type: "object",
      properties: Object.fromEntries(fontRoles.map((role) => [role, { type: ["string", "null"] }])),
      description: 'Typefaces as CSS font-family lists, such as {"heading": "Didot, \'Bodoni MT\', serif", "body": "Avenir Next, Avenir, sans-serif"}. heading is the lettering on a thing on brand.world, copied from the design skill\'s table',
    },
    headingWeight: { type: ["number", "null"], description: "Weight of headings, 100 to 900" },
    radius: { type: ["number", "null"], description: "Corner radius in pixels, 0 (square) to 32 (very round), by brand.personality: 0 strict, 4 precise, 10 neutral, 20 soft" },
    logo: { type: ["array", "null"], items: { type: "object" }, description: `Shapes drawn in order on a 32 by 32 grid. Name one part and the tool draws it centred: ${logoPartNames.join(", ")}. A part takes size (its width, ${smallestPart} to ${largestPart}) and colour. For a disc or a tile under it: {"shape": "circle", "cx": 16, "cy": 16, "r": 15} or {"shape": "rect", "x": 2, "y": 2, "width": 28, "height": 28, "radius": 7}` },
  },
};

export function themeToolDescription(directory) {
  return [
    `Create or update a project's own theme: the typefaces, colours, corners and logo that every mockup in the project is shown in, instead of a preset theme. It is saved to ${directory}/<project>/theme.json. Send only what you want to set or change: everything else keeps its saved value, and null removes a value. To change a theme you didn't create in this conversation, read that file first.`,
    "brand is the product in seven lines (" + allOf.format(brandLineNames) + "), and the look comes from it: send it in the first call, before the look.",
    "colours (light mode) and dark (dark mode) hold shadcn/ui colour tokens as hex. Set primary (the brand colour), background (the page) and foreground (the text): every other token is worked out from those three. primary is also the colour of links, so it needs a contrast of 4.5:1 with background. Set another only on purpose: card, muted, secondary, accent and sidebar are surfaces that text sits on, and muted-foreground is the colour of secondary text.",
    "fonts.heading and fonts.body are CSS font-family lists of typefaces installed on the user's computer, most wanted first, ending in serif, sans-serif or monospace.",
    `logo is up to ${mostLogoShapes} shapes drawn in order on a 32 by 32 grid: a part named in the logo field, which the tool draws centred and which takes size and colour, or {shape: "circle", cx, cy, r}, {shape: "rect", x, y, width, height, radius?}, {shape: "path", d} or {shape: "text", text} for one to three letters, each with fill, stroke and strokeWidth. A colour is ${logoColours.join(", ")} or hex. AppShell and the Logo component show it.`,
    "Read the design skill once before the first call: it is a page of instructions for writing the product's brand, with the logo marks, typefaces and hues to choose from. Then show a mockup to see the theme, and call this tool again to adjust it.",
  ].join("\n");
}

function channelsOf(hex) {
  const digits = hex.length === 4 ? [...hex.slice(1)].map((digit) => digit + digit).join("") : hex.slice(1);
  return [0, 2, 4].map((start) => parseInt(digits.slice(start, start + 2), 16));
}

const linearChannelsOf = (hex) => channelsOf(hex).map((channel) => (channel / 255 <= 0.04045 ? channel / 255 / 12.92 : ((channel / 255 + 0.055) / 1.055) ** 2.4));

function luminanceOf(hex) {
  const [red, green, blue] = linearChannelsOf(hex);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function oklabOf(hex) {
  const [red, green, blue] = linearChannelsOf(hex);
  const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const medium = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [
    0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
    1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short,
    0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short,
  ];
}

function isDefaultBlue(hex) {
  const [lightness, greenToRed, blueToYellow] = oklabOf(hex);
  const hue = (Math.atan2(blueToYellow, greenToRed) * 180) / Math.PI + (blueToYellow < 0 ? 360 : 0);
  const isBetween = (value, [least, most]) => value >= least && value <= most;
  return isBetween(hue, defaultBlue.hue) && isBetween(lightness, defaultBlue.lightness) && Math.hypot(greenToRed, blueToYellow) >= defaultBlue.leastChroma;
}

const halfwayToWhite = (hex) => `#${channelsOf(hex).map((channel) => Math.round((channel + 255) / 2).toString(16).padStart(2, "0")).join("")}`;
const readableInTheDark = (hex) => (contrastBetween(hex, lightestDarkSurface) >= leastContrast.text ? hex : readableInTheDark(halfwayToWhite(hex)));

function contrastOfLuminances(first, second) {
  const [lighter, darker] = [first, second].sort((one, other) => other - one);
  return (lighter + 0.05) / (darker + 0.05);
}

const contrastBetween = (first, second) => contrastOfLuminances(luminanceOf(first), luminanceOf(second));

const mixedTowards = (hex, channelOfTheTarget, percent) => `#${channelsOf(hex).map((channel) => Math.round(channel + ((channelOfTheTarget - channel) * percent) / 100).toString(16).padStart(2, "0")).join("")}`;
const percentsOfTheWay = Array.from({ length: 100 }, (_, index) => index + 1);

function nearestShadeThatPasses(hex, against, least) {
  const channelOfTheTarget = luminanceOf(hex) < luminanceOf(against) ? 0 : 255;
  return percentsOfTheWay.map((percent) => mixedTowards(hex, channelOfTheTarget, percent)).find((shade) => contrastBetween(shade, against) >= least) ?? null;
}

function luminanceOfAMix(first, second, percentOfFirst) {
  const [one, other] = [oklabOf(first), oklabOf(second)];
  const [lightness, greenToRed, blueToYellow] = one.map((value, index) => (value * percentOfFirst + other[index] * (100 - percentOfFirst)) / 100);
  const [long, medium, short] = [
    lightness + 0.3963377774 * greenToRed + 0.2158037573 * blueToYellow,
    lightness - 0.1055613458 * greenToRed - 0.0638541728 * blueToYellow,
    lightness - 0.0894841775 * greenToRed - 1.291485548 * blueToYellow,
  ].map((cubeRoot) => cubeRoot ** 3);
  const [red, green, blue] = [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ].map((channel) => Math.min(1, Math.max(0, channel)));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

const readableOn = (colour) => (contrastBetween(colour, nearBlack) >= contrastBetween(colour, "#ffffff") ? nearBlack : "#ffffff");

function withPaletteChanges(saved, given, field, notes) {
  if (!isRecord(given)) {
    notes.push(`${field} must hold colour tokens, such as {"primary": "#1d4ed8"}`);
    return saved;
  }
  const palette = { ...saved };
  for (const [name, value] of Object.entries(given)) {
    const token = asKebabCase(name);
    if (!colourTokens.includes(token)) notes.push(`${field}.${name} isn't a colour token; the tokens are ${colourTokens.join(", ")}`);
    else if (value === null) delete palette[token];
    else if (typeof value !== "string" || !hexColour.test(value.trim())) notes.push(`${field}.${name}: ${JSON.stringify(value)} isn't a hex colour such as #1d4ed8`);
    else palette[token] = `#${value.trim().replace("#", "").toLowerCase()}`;
  }
  return palette;
}

function withBrandChanges(saved, given, notes) {
  if (!isRecord(given)) {
    notes.push('brand must hold its lines, such as {"name": "Kiln", "promise": "A free wheel in two taps."}');
    return saved;
  }
  const brand = { ...saved };
  for (const [line, sentence] of Object.entries(given)) {
    if (!brandLineNames.includes(line)) notes.push(`brand.${line} isn't a brand line: they are ${allOf.format(brandLineNames)}`);
    else if (sentence === null) delete brand[line];
    else if (typeof sentence !== "string" || sentence.trim() === "") notes.push(`brand.${line} must be a sentence`);
    else brand[line] = sentence.trim();
  }
  return Object.fromEntries(brandLineNames.filter((line) => line in brand).map((line) => [line, brand[line]]));
}

const partsOfAnApp = /\b(checkbox|streak|counter|dashboard|button|screen|notification|chart|icon|widget|toggle|progress bar|progress ring)(e?s)?\b/i;

const aHandheld = "(?:phone|mobile|tablet)s?";
const aDesk = "(?:desktop|desk|laptop|computer)s?";
const leadIn = "(?:(?:on|at|a|the|their) )*";
const useOnAPhone = new RegExp(`\\b${leadIn}(?:phone|mobile)s?\\b`, "i");
export const wordsForAPhoneIn = (brand) => (brand?.people ?? "").match(useOnAPhone)?.[0] ?? null;
const twoPlacesOfUse = new RegExp(`\\b${leadIn}(?:${aHandheld},? (?:or|and) ${leadIn}${aDesk}|${aDesk},? (?:or|and) ${leadIn}${aHandheld})\\b`, "i");

const wordsOf = (sentence) => sentence.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function brandProblemsIn(brand, project) {
  if (!brand) return [];
  const copiedLines = brandLines.filter(({ line, example }) => line !== "name" && brand[line] && wordsOf(brand[line]) === wordsOf(example)).map(({ line }) => `brand.${line}`);
  const whatItIs = (brand.personality ?? "").toLowerCase().split(/\bnot\b/)[0];
  const claimedByEveryone = adjectivesEveryProductClaims.filter((adjective) => new RegExp(`\\b${adjective}\\b`).test(whatItIs));
  const everyThingInItsWorld = (brand.world ?? "").split(/,|;|\band\b/).map((thing) => thing.trim().replace(/\.$/, "")).filter((thing) => thing !== "");
  const thingsInItsWorld = everyThingInItsWorld.length;
  const thingsOfTheApp = everyThingInItsWorld.filter((thing) => partsOfAnApp.test(thing));
  const bothPlaces = (brand.people ?? "").match(twoPlacesOfUse);
  const isMoreThanOneWord = /[a-z][A-Z]|\S[\s-]+\S/.test(brand.name ?? "");
  const wrongWithItsName = brand.name && (whatIsWrongWithTheName(brand.name) ?? (isMoreThanOneWord ? "is more than one word; unless the user chose it, give the product one short word that hints at what it promises" : null));
  return [
    copiedLines.length > 0 && `${allOf.format(copiedLines)} ${copiedLines.length > 1 ? "are the example's lines" : "is the example's line"}, about a pottery studio; write this product's own`,
    claimedByEveryone.length > 0 && `brand.personality has ${allOf.format(claimedByEveryone.map((adjective) => `"${adjective}"`))}, which every product claims; give three adjectives a competitor couldn't also claim`,
    brand.world && thingsInItsWorld < fewestThingsInAWorld && `brand.world names ${thingsInItsWorld} ${thingsInItsWorld === 1 ? "thing" : "things"}; name three real things you could touch where the product is used, each with its colour or material`,
    brand.world && thingsInItsWorld >= fewestThingsInAWorld && thingsOfTheApp.length === 0 && !anyColour.test(brand.world) && `brand.world names no colour ("${brand.world}"); say the colour each thing has where the product is used, because primary is taken from one of them`,
    thingsOfTheApp.length > 0 && `brand.world names parts of the app (${allOf.format(thingsOfTheApp.map((thing) => `"${thing}"`))}); name three real things you could touch where the product is used, each with its colour or material`,
    bothPlaces && `brand.people says "${bothPlaces[0]}", which is two places; say the one where the product is used most, because the page's navigation follows from it`,
    wrongWithItsName && `brand.name "${brand.name}" ${wrongWithItsName}, and keep project "${project}"`,
  ].filter(Boolean);
}

function withFontChanges(saved, given, notes) {
  if (!isRecord(given)) {
    notes.push('fonts must hold font-family lists, such as {"heading": "Didot, serif"}');
    return saved;
  }
  const fonts = { ...saved };
  for (const [role, value] of Object.entries(given)) {
    if (!fontRoles.includes(role)) notes.push(`fonts.${role} isn't used; set ${fontRoles.join(" and ")}`);
    else if (value === null) delete fonts[role];
    else if (typeof value !== "string" || !fontFamilyList.test(value.trim())) notes.push(`fonts.${role} must be a font-family list of plain typeface names, such as "Didot, 'Bodoni MT', serif"`);
    else fonts[role] = value.trim();
  }
  return fonts;
}

const isLogoColour = (value) => logoColours.includes(value) || (typeof value === "string" && hexColour.test(value));

function paintOf(shape) {
  return {
    ...(isLogoColour(shape.fill) && { fill: shape.fill }),
    ...(isLogoColour(shape.stroke) && { stroke: shape.stroke }),
    ...(isNumberBetween(shape.strokeWidth, 0, 8) && { strokeWidth: shape.strokeWidth }),
    ...(isNumberBetween(shape.opacity, 0, 1) && { opacity: shape.opacity }),
  };
}

function scaledAboutTheCentre(pathOfThePart, share) {
  const scaled = (number) => Number((middleOfTheGrid + (number - middleOfTheGrid) * share).toFixed(2));
  const shrunk = (number) => Number((number * share).toFixed(2));
  return pathOfThePart
    .match(/[A-Z][^A-Z]*/g)
    .map((written) => {
      const numbers = written.slice(1).trim().split(/\s+/).filter(Boolean).map(Number);
      const placed = written[0] === "A" ? [shrunk(numbers[0]), shrunk(numbers[1]), numbers[2], numbers[3], numbers[4], scaled(numbers[5]), scaled(numbers[6])] : numbers.map(scaled);
      return `${written[0]}${placed.join(" ")}`;
    })
    .join(" ");
}

const numbersAPartDoesNotTake = ["cx", "cy", "r", "x", "y", "width", "height", "radius", "d"];
const hasASizeOfAPart = (given) => isNumberBetween(given.size, smallestPart, largestPart);

function asLogoPart(given, name) {
  const part = logoParts[name];
  const isLine = part.paint === "line";
  const atFullSize = boundsOf({ shape: "path", d: part.d, ...(isLine && { stroke: "primary", strokeWidth: strokeOfALinePart }) });
  const share = hasASizeOfAPart(given) ? given.size / Math.max(atFullSize.right - atFullSize.left, atFullSize.bottom - atFullSize.top) : 1;
  const colour = [given.colour, given.color, ...(isLine ? [given.stroke, given.fill] : [given.fill])].find((value) => isLogoColour(value) && value !== "none");
  return {
    shape: "path",
    part: name,
    d: share === 1 ? part.d : scaledAboutTheCentre(part.d, share),
    ...(isLine ? { fill: "none", stroke: colour ?? "primary", strokeWidth: toOneDecimal(Math.max(thinnestLineOfAPart, strokeOfALinePart * share)) } : colour && { fill: colour }),
    ...(isNumberBetween(given.opacity, 0, 1) && { opacity: given.opacity }),
  };
}

function asLogoShape(given) {
  if (!isRecord(given)) return null;
  const kind = given.shape ?? given.type;
  if (Object.hasOwn(logoParts, kind)) return asLogoPart(given, kind);
  const isOnGrid = (...values) => values.every((value) => isNumberBetween(value, -64, 96));
  if (kind === "circle" && isOnGrid(given.cx, given.cy, given.r)) return { shape: kind, cx: given.cx, cy: given.cy, r: given.r, ...paintOf(given) };
  if (kind === "rect" && isOnGrid(given.x, given.y, given.width, given.height)) {
    const radius = given.radius ?? given.rx;
    return { shape: kind, x: given.x, y: given.y, width: given.width, height: given.height, ...(isNumberBetween(radius, 0, 32) && { radius }), ...paintOf(given) };
  }
  if (kind === "path" && typeof given.d === "string" && pathData.test(given.d)) return { shape: kind, ...(Object.hasOwn(logoParts, given.part) && { part: given.part }), d: given.d.trim(), ...paintOf(given) };
  if (kind === "text" && typeof given.text === "string" && given.text.trim()) {
    const placed = Object.fromEntries(Object.entries(placesOfLogoText).filter(([name, [least, most]]) => isNumberBetween(given[name], least, most)).map(([name]) => [name, given[name]]));
    return { shape: kind, text: [...given.text.trim()].slice(0, 3).join(""), ...placed, ...paintOf(given) };
  }
  return null;
}

function asLogo(given, notes) {
  const shapes = Array.isArray(given) ? given : given?.shapes;
  if (!Array.isArray(shapes)) {
    notes.push('logo must be a list of shapes, such as [{"shape": "circle", "cx": 16, "cy": 16, "r": 14}]');
    return [];
  }
  if (shapes.length > mostLogoShapes) notes.push(`the logo has ${shapes.length} shapes, so only the first ${mostLogoShapes} were kept; a mark should be simple`);
  return shapes.slice(0, mostLogoShapes).flatMap((shape, index) => {
    const logoShape = asLogoShape(shape);
    const kind = shape?.shape ?? shape?.type;
    const everyShape = "circle (cx, cy, r), rect (x, y, width, height), path (d, as SVG path commands) or text (text)";
    const isMadeUp = typeof kind === "string" && !logoShapeNames.includes(kind);
    const lacks = isRecord(shape) && logoShapeNames.includes(kind) ? whatEachLogoShapeTakes[kind].filter((name) => shape[name] === undefined) : [];
    const shapeItsNumbersMake = lacks.length > 0 && logoShapeNames.find((other) => whatEachLogoShapeTakes[other].every((name) => shape[name] !== undefined));
    const whatItLacks =
      lacks.length > 0 &&
      `logo shape ${index + 1} is called ${kind} but has no ${eitherOf.format(lacks)}; ${
        shapeItsNumbersMake
          ? `it has ${allOf.format(whatEachLogoShapeTakes[shapeItsNumbersMake])}, which make a ${shapeItsNumbersMake}, so call it ${shapeItsNumbersMake}`
          : `a ${kind} takes ${allOf.format(whatEachLogoShapeTakes[kind])}, as numbers on the 32 by 32 grid`
      }`;
    const numbersOfAnotherShape = Object.hasOwn(logoParts, kind) ? numbersAPartDoesNotTake.filter((name) => shape[name] !== undefined) : [];
    if (numbersOfAnotherShape.length > 0) notes.push(`logo shape ${index + 1}: the ${kind} is a part, which takes size and colour only, so its ${allOf.format(numbersOfAnotherShape)} were left out and it is drawn centred; that needs no new save, and size changes its width`);
    if (Object.hasOwn(logoParts, kind) && shape.size !== undefined && !hasASizeOfAPart(shape)) notes.push(`logo shape ${index + 1}: size ${JSON.stringify(shape.size)} isn't a number from ${smallestPart} to ${largestPart}, so the ${kind} is drawn at its full size`);
    if (!logoShape) notes.push(isMadeUp ? `logo shape ${index + 1} is a ${JSON.stringify(kind)}, which isn't a shape or a part: use ${everyShape}, or name a part: ${eitherOf.format(logoPartNames)}` : whatItLacks || `logo shape ${index + 1} isn't a ${everyShape} with numbers on the 32 by 32 grid`);
    return logoShape ? [logoShape] : [];
  });
}

function asPixels(value) {
  const [, amount, unit] = (typeof value === "string" ? value.trim().match(lengthWithUnit) : null) ?? [];
  const pixels = typeof value === "number" ? value : amount === undefined ? NaN : Number(amount) * (unit === "rem" ? 16 : 1);
  return isNumberBetween(pixels, 0, 32) ? pixels : null;
}

function withChanges(saved, input) {
  const notes = [];
  const theme = structuredClone(saved);
  const given = { ...input, colours: input.colours === undefined ? input.colors : input.colours };
  const set = (field, value) => {
    const isEmpty = value === null || value === undefined || (typeof value === "object" && Object.keys(value).length === 0);
    if (isEmpty) delete theme[field];
    else theme[field] = value;
  };
  const changing = (field) => {
    if (given[field] === null) delete theme[field];
    return given[field] !== undefined && given[field] !== null;
  };
  if (changing("brand")) set("brand", withBrandChanges(theme.brand, given.brand, notes));
  for (const field of Object.keys(palettes)) if (changing(field)) set(field, withPaletteChanges(theme[field], given[field], field, notes));
  if (changing("fonts")) set("fonts", withFontChanges(theme.fonts, given.fonts, notes));
  if (changing("logo")) set("logo", asLogo(given.logo, notes));
  if (changing("look")) lookNames.includes(given.look) ? set("look", given.look) : notes.push(`look ${JSON.stringify(given.look)} isn't one of ${lookNames.join(", ")}`);
  if (changing("mode")) modes.includes(given.mode) ? set("mode", given.mode) : notes.push(`mode ${JSON.stringify(given.mode)} isn't light or dark`);
  if (changing("headingWeight")) isNumberBetween(given.headingWeight, 100, 900) ? set("headingWeight", given.headingWeight) : notes.push("headingWeight must be a number from 100 to 900");
  if (changing("radius")) asPixels(given.radius) === null ? notes.push("radius must be a number of pixels from 0 to 32") : set("radius", asPixels(given.radius));
  return { theme, notes };
}

const contrastShortOf = (contrast, least) => (Number(contrast.toFixed(1)) >= least ? (Math.floor(contrast * 100) / 100).toFixed(2) : contrast.toFixed(1));

function contrastWarnings(theme) {
  const defaults = { colours: { background: "#ffffff", foreground: nearBlack }, dark: { background: nearBlack, foreground: nearWhite } };
  return Object.keys(palettes).flatMap((field) => {
    const given = theme[field] ?? {};
    const palette = { ...defaults[field], ...(field === "dark" && theme.colours?.primary && { primary: readableInTheDark(theme.colours.primary) }), ...given };
    const prefix = field === "dark" ? "dark: " : "";
    const checks = [
      ["foreground", "background", leastContrast.text, `text needs at least ${leastContrast.text}:1`, "foreground" in given || "background" in given],
      ["primary", "background", leastContrast.text, `primary is also the colour of links, which need at least ${leastContrast.text}:1`, palette.primary && ("primary" in given || "background" in given)],
      ["primary-foreground", "primary", leastContrast.text, `text needs at least ${leastContrast.text}:1`, "primary-foreground" in given && palette.primary],
      ["muted-foreground", "background", leastContrast.text, `text needs at least ${leastContrast.text}:1`, "muted-foreground" in given],
      ...surfacesWithText.map((surface) => [`${surface}-foreground` in given ? `${surface}-foreground` : "foreground", surface, leastContrast.text, `text needs at least ${leastContrast.text}:1`, surface in given]),
    ];
    const secondaryTextIsWorkedOut = !("muted-foreground" in given) && !("muted" in given) && ("foreground" in given || "background" in given);
    const onAMutedSurface = contrastOfLuminances(
      luminanceOfAMix(palette.foreground, palette.background, percentOfTextInSecondaryText),
      luminanceOfAMix(palette.foreground, palette.background, percentOfTextInAMutedSurface),
    );
    const secondaryTextIsFaint = secondaryTextIsWorkedOut && contrastBetween(palette.foreground, palette.background) >= leastContrast.text && onAMutedSurface < leastContrast.text;
    const tooFaint = secondaryTextIsFaint
      ? [
          `${prefix}secondary text is mixed from foreground ${palette.foreground} and background ${palette.background}, and on a muted surface it has a contrast of ${contrastShortOf(onAMutedSurface, leastContrast.text)}:1; text needs at least ${leastContrast.text}:1, so make foreground ${luminanceOf(palette.foreground) < luminanceOf(palette.background) ? "darker" : "lighter"}`,
        ]
      : [];
    const tooClose = checks
      .filter(([first, second, least, , applies]) => applies && contrastBetween(palette[first], palette[second]) < least)
      .map(([first, second, least, need]) => {
        const shade = second === "background" ? nearestShadeThatPasses(palette[first], palette[second], least) : null;
        const whichShade = shade ? `: ${shade} is the nearest shade of it that passes` : "";
        const direction = second === "background" ? `, so make ${first} ${luminanceOf(palette[first]) < luminanceOf(palette[second]) ? "darker" : "lighter"}${whichShade}` : "";
        return `${prefix}${first} ${palette[first]} on ${second} ${palette[second]} has a contrast of ${contrastShortOf(contrastBetween(palette[first], palette[second]), least)}:1; ${need}${direction}`;
      });
    return [...tooClose, ...tooFaint];
  });
}

const coloursOfThePage = ["primary-foreground", "background"];
const inWords = new Intl.ListFormat("en-GB", { type: "conjunction" });

const numbersPerPathCommand = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7 };
const numberInAPath = /-?(?:\d+\.?\d*|\.\d+)/g;
const sharesAlongACurve = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];
const middleOfTheGrid = 16;
const farthestOffCentre = 3;
const leastReachOfALogo = 20;
const edgeOfTheGrid = 32;
const widestALogoCanBe = 30;
const pairsOf = (numbers) => numbers.flatMap((number, index) => (index % 2 === 0 ? [[number, numbers[index + 1]]] : []));
const partWayBetween = (from, to, share) => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
const alongACurve = (controls, share) => (controls.length === 1 ? controls[0] : alongACurve(controls.slice(1).map((control, index) => partWayBetween(controls[index], control, share)), share));
const toOneDecimal = (number) => Number(number.toFixed(1));

function alongAnArc([fromX, fromY], [radiusX, radiusY, rotation, isLarge, isClockwise, toX, toY]) {
  if (radiusX === 0 || radiusY === 0 || (fromX === toX && fromY === toY)) return [];
  const turn = (rotation * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [halfX, halfY] = [(fromX - toX) / 2, (fromY - toY) / 2];
  const [turnedX, turnedY] = [cos * halfX + sin * halfY, -sin * halfX + cos * halfY];
  const stretch = Math.max(1, Math.sqrt(turnedX ** 2 / radiusX ** 2 + turnedY ** 2 / radiusY ** 2));
  const [rx, ry] = [Math.abs(radiusX) * stretch, Math.abs(radiusY) * stretch];
  const spare = Math.max(0, rx ** 2 * ry ** 2 - rx ** 2 * turnedY ** 2 - ry ** 2 * turnedX ** 2) / (rx ** 2 * turnedY ** 2 + ry ** 2 * turnedX ** 2);
  const side = (isLarge === isClockwise ? -1 : 1) * Math.sqrt(spare);
  const [turnedCentreX, turnedCentreY] = [(side * rx * turnedY) / ry, (-side * ry * turnedX) / rx];
  const [centreX, centreY] = [cos * turnedCentreX - sin * turnedCentreY + (fromX + toX) / 2, sin * turnedCentreX + cos * turnedCentreY + (fromY + toY) / 2];
  const startAngle = Math.atan2((turnedY - turnedCentreY) / ry, (turnedX - turnedCentreX) / rx);
  const endAngle = Math.atan2((-turnedY - turnedCentreY) / ry, (-turnedX - turnedCentreX) / rx);
  const fullTurn = 2 * Math.PI;
  const sweep = isClockwise ? (endAngle - startAngle + fullTurn) % fullTurn : -((startAngle - endAngle + fullTurn) % fullTurn);
  return sharesAlongACurve.map((share) => {
    const angle = startAngle + sweep * share;
    return [centreX + rx * Math.cos(angle) * cos - ry * Math.sin(angle) * sin, centreY + rx * Math.cos(angle) * sin + ry * Math.sin(angle) * cos];
  });
}

function pointsAlong(pathData) {
  const points = [];
  let at = [0, 0];
  for (const [, command, written] of pathData.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    if (command.toUpperCase() === "Z") continue;
    const size = numbersPerPathCommand[command];
    const numbers = (written.match(numberInAPath) ?? []).map(Number);
    if (!size || numbers.length === 0 || numbers.length % size !== 0) return null;
    for (let index = 0; index < numbers.length; index += size) {
      const given = numbers.slice(index, index + size);
      const end = command === "H" ? [given[0], at[1]] : command === "V" ? [at[0], given[0]] : given.slice(-2);
      if (command === "A") points.push(...alongAnArc(at, given));
      if (command === "Q" || command === "C") points.push(...sharesAlongACurve.map((share) => alongACurve([at, ...pairsOf(given)], share)));
      if (command === "S") points.push(given.slice(0, 2));
      points.push(end);
      at = end;
    }
  }
  return points.length > 0 ? points : null;
}

function boundsOf(shape) {
  const corners =
    shape.shape === "circle"
      ? [[shape.cx - shape.r, shape.cy - shape.r], [shape.cx + shape.r, shape.cy + shape.r]]
      : shape.shape === "rect"
        ? [[shape.x, shape.y], [shape.x + shape.width, shape.y + shape.height]]
        : shape.shape === "path"
          ? pointsAlong(shape.d)
          : null;
  if (!corners) return null;
  const reachOfStroke = shape.stroke && shape.stroke !== "none" ? (shape.strokeWidth ?? 1) / 2 : 0;
  const [across, down] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
  return { left: Math.min(...across) - reachOfStroke, right: Math.max(...across) + reachOfStroke, top: Math.min(...down) - reachOfStroke, bottom: Math.max(...down) + reachOfStroke };
}

const widestHalfStroke = 2;
const aLogoOutOfPlace = "the logo covers ";
const holds = (outer, inner) => outer.left <= inner.left && outer.top <= inner.top && outer.right >= inner.right && outer.bottom >= inner.bottom;

function moveInWords(across, down) {
  const steps = [[across, "x"], [down, "y"]].filter(([by]) => by !== 0);
  const inWordsOf = ([by, axis], withItsVerb) => `${withItsVerb ? (by > 0 ? "add " : "subtract ") : ""}${Math.abs(by)} ${by > 0 ? "to" : "from"} every ${axis}`;
  return steps.map((step, index) => inWordsOf(step, index === 0 || Math.sign(step[0]) !== Math.sign(steps[0][0]))).join(" and ");
}

function logoProblemsIn(logo = []) {
  const problems = [];
  const parts = logo.flatMap((shape, index) => (shape.part ? [{ number: String(index + 1), name: shape.part }] : []));
  if (parts.length > 1) {
    problems.push(
      `shapes ${inWords.format(parts.map(({ number }) => number))} are the parts ${inWords.format(parts.map(({ name }) => name))}, and every part is drawn centred, so they lie on top of each other and none can be read; keep the one part that shows this product's idea`,
    );
  }
  logo.forEach((shape, index) => {
    const partBefore = logo.slice(0, index).findLast((earlier) => earlier.part);
    const isFilledAndSolid = ["circle", "rect"].includes(shape.shape) && (shape.fill ?? (shape.stroke ? "none" : "primary")) !== "none" && (shape.opacity ?? 1) === 1;
    if (!partBefore || !isFilledAndSolid) return;
    const [over, under] = [boundsOf(shape), boundsOf(partBefore)];
    const isOverThePart = over.left < under.right && over.right > under.left && over.top < under.bottom && over.bottom > under.top;
    const paintOfThePart = partBefore.fill && partBefore.fill !== "none" ? partBefore.fill : (partBefore.stroke ?? "primary");
    const hidesThePart = (shape.fill ?? "primary") === paintOfThePart || holds(over, under);
    if (isOverThePart && hidesThePart) problems.push(`shape ${index + 1}, a ${shape.shape}, comes after the ${partBefore.part} and is drawn over it, so it hides the ${partBefore.part}; write the ${shape.shape} first, then the ${partBefore.part} in primary-foreground`);
  });
  const drawn = logo.map((shape, index) => {
    const fill = shape.fill ?? (shape.stroke ? "none" : shape.shape === "text" && index > 0 ? "primary-foreground" : "primary");
    return { number: index + 1, fill, paints: [fill, shape.stroke ?? "none"].filter((paint) => paint !== "none"), bounds: boundsOf(shape), isSolid: (shape.opacity ?? 1) === 1, isText: shape.shape === "text" };
  });
  const isFilledWithItsOwnColour = ({ fill }) => fill !== "none" && !coloursOfThePage.includes(fill);
  const unseen = drawn
    .filter((shape, index) => shape.paints.length > 0 && shape.paints.every((paint) => coloursOfThePage.includes(paint)) && !drawn.slice(0, index).some(isFilledWithItsOwnColour))
    .map(({ number }) => String(number));
  if (unseen.length > 0) {
    const [shapes, are, them, they] = unseen.length > 1 ? ["shapes", "are", "them", "they"] : ["shape", "is", "it", "it"];
    problems.push(`${shapes} ${inWords.format(unseen)} ${are} drawn in primary-foreground or background, which only show on top of a filled shape, but no shape before ${them} is filled, so ${they} can't be seen; fill ${them} with primary, or draw a filled shape first`);
  }
  drawn.forEach((shape, index) => {
    const under = shape.bounds && drawn.slice(0, index).findLast((earlier) => earlier.fill !== "none" && earlier.isSolid && earlier.bounds && holds(earlier.bounds, shape.bounds));
    if (!under || shape.paints.length === 0 || !shape.paints.every((paint) => paint === under.fill)) return;
    problems.push(`shape ${shape.number} is drawn in ${under.fill} on top of shape ${under.number}, which is ${under.fill} too, so it can't be seen; draw it in ${under.fill === "primary" ? "primary-foreground" : "another colour"}`);
  });
  drawn.forEach((shape, index) => {
    const filledBefore = drawn.slice(0, index).filter((earlier) => isFilledWithItsOwnColour(earlier) && earlier.bounds);
    const showsOnlyOnAFill = shape.paints.length > 0 && shape.paints.every((paint) => coloursOfThePage.includes(paint));
    const withRoomForAStroke = ({ left, top, right, bottom }) => ({ left: left - widestHalfStroke, top: top - widestHalfStroke, right: right + widestHalfStroke, bottom: bottom + widestHalfStroke });
    if (!showsOnlyOnAFill || !shape.bounds || filledBefore.length === 0 || filledBefore.some((earlier) => holds(withRoomForAStroke(earlier.bounds), shape.bounds))) return;
    const { number, bounds } = filledBefore.at(-1);
    problems.push(
      `shape ${shape.number} is drawn in ${shape.paints[0]}, which only shows on top of a filled shape, but it reaches outside shape ${number} (${toOneDecimal(bounds.left)} to ${toOneDecimal(bounds.right)} across, ${toOneDecimal(bounds.top)} to ${toOneDecimal(bounds.bottom)} down), so part of it can't be seen; keep it inside shape ${number}`,
    );
  });
  const measured = drawn.filter(({ isText }) => !isText);
  if (measured.length === 0 || measured.some(({ bounds }) => !bounds)) return problems;
  const [left, top] = [Math.min(...measured.map(({ bounds }) => bounds.left)), Math.min(...measured.map(({ bounds }) => bounds.top))];
  const [right, bottom] = [Math.max(...measured.map(({ bounds }) => bounds.right)), Math.max(...measured.map(({ bounds }) => bounds.bottom))];
  const covers = `${toOneDecimal(left)} to ${toOneDecimal(right)} across and ${toOneDecimal(top)} to ${toOneDecimal(bottom)} down on the ${edgeOfTheGrid} by ${edgeOfTheGrid} grid`;
  const offCentre = [
    (top + bottom) / 2 < middleOfTheGrid - farthestOffCentre ? "up" : (top + bottom) / 2 > middleOfTheGrid + farthestOffCentre ? "down" : null,
    (left + right) / 2 < middleOfTheGrid - farthestOffCentre ? "to the left" : (left + right) / 2 > middleOfTheGrid + farthestOffCentre ? "to the right" : null,
  ].filter(Boolean);
  const [width, height] = [right - left, bottom - top];
  const move = `${moveInWords(Math.round(middleOfTheGrid - (left + right) / 2), Math.round(middleOfTheGrid - (top + bottom) / 2))} (a circle's cx and cy, a rect's x and y, each point of a path)`;
  const isCutOff = left < 0 || top < 0 || right > edgeOfTheGrid || bottom > edgeOfTheGrid;
  if (isCutOff && (width > widestALogoCanBe || height > widestALogoCanBe)) {
    problems.push(`${aLogoOutOfPlace}${covers}, so part of it is outside the grid and is cut off, and at ${toOneDecimal(width)} wide and ${toOneDecimal(height)} tall it can't fit; make it smaller: a circle that fills the grid has cx 16, cy 16 and r 14, and a path stays between 3 and 29`);
  } else if (isCutOff) problems.push(`${aLogoOutOfPlace}${covers}, so part of it is outside the grid and is cut off; move it inside: ${move}`);
  else if (offCentre.length > 0) problems.push(`${aLogoOutOfPlace}${covers}, so it sits ${offCentre.join(" and ")}; move it to the middle: ${move}`);
  else if (right - left < leastReachOfALogo && bottom - top < leastReachOfALogo) {
    problems.push(`the logo covers only ${toOneDecimal(right - left)} by ${toOneDecimal(bottom - top)} of the ${edgeOfTheGrid} by ${edgeOfTheGrid} grid, so it looks small beside the name; let it reach from about 3 to 29`);
  }
  return problems;
}

function defaultChoicesIn(theme) {
  const firstHeadingFamily = theme.fonts?.heading?.split(",")[0].trim().replace(/^['"]|['"]$/g, "");
  return [
    firstHeadingFamily && defaultSansFamilies.includes(firstHeadingFamily.toLowerCase()) && `the heading typeface ${firstHeadingFamily} is the default sans of most apps`,
    ...Object.keys(palettes).map((field) => theme[field]?.primary && isDefaultBlue(theme[field].primary) && `primary ${theme[field].primary} is the default blue of most apps`),
  ].filter(Boolean);
}

const typefacesForHeadingsOnly = ["futura", "din alternate", "didot", "rockwell", "superclarendon", "american typewriter", "bradley hand"];

function typefaceProblemsIn(theme) {
  const [bodyFamily] = (theme.fonts?.body ?? "").split(",").map((family) => family.trim().replace(/^['"]|['"]$/g, ""));
  if (!typefacesForHeadingsOnly.includes(bodyFamily.toLowerCase())) return [];
  return [`fonts.body ${bodyFamily} is a typeface for headings, tiring to read in paragraphs and tables; give fonts.body a list the design skill marks body, and use ${bodyFamily} for fonts.heading if it suits the brand`];
}

const theSkillsExample = {
  primary: "#a8481f",
  background: "#f6efe6",
  heading: "rockwell",
  body: "seravek",
  logo: JSON.stringify(asLogo([{ shape: "arch" }, { shape: "circle", cx: 16, cy: 19, r: 4.5, fill: "primary-foreground" }], [])),
};
const firstFamilyOf = (families) => families?.split(",")[0].trim().replace(/^['"]|['"]$/g, "").toLowerCase();

function copiedFromTheSkillsExample(theme) {
  const hasItsColours = theme.colours?.primary?.toLowerCase() === theSkillsExample.primary && theme.colours?.background?.toLowerCase() === theSkillsExample.background;
  const hasItsTypefaces = firstFamilyOf(theme.fonts?.heading) === theSkillsExample.heading && firstFamilyOf(theme.fonts?.body) === theSkillsExample.body;
  return [
    hasItsColours && `primary ${theme.colours.primary} and background ${theme.colours.background} are the colours of Kiln, a pottery studio; take the primary hue from a thing on your own World line`,
    hasItsColours && hasItsTypefaces && "the heading and body typefaces are Kiln's pair too; pick the heading from the row whose lettering is on your World line's things",
    JSON.stringify(theme.logo) === theSkillsExample.logo && "the logo is Kiln's arch too; build the mark from this product's own three ideas",
  ].filter(Boolean);
}

function darkPageInTheLightPalette(theme) {
  const background = theme.colours?.background;
  if (!background || luminanceOf(background) >= lightestDarkPage) return [];
  return [
    `colours.background ${background} is a dark page, but colours is the palette of light mode, so badges and other status colours are worked out for a light page and can't be read on it; send "mode": "dark", "dark": ${JSON.stringify(theme.colours)} and "colours": null`,
  ];
}

const degreesApart = (hue, other) => Math.min(Math.abs(hue - other), 360 - Math.abs(hue - other));

function huesTheWorldLineDoesNotName(theme) {
  const named = [...new Set((theme.brand?.world ?? "").toLowerCase().match(colourWords) ?? [])];
  if (named.length === 0) return [];
  return Object.keys(palettes).flatMap((field) => {
    const primary = theme[field]?.primary;
    if (!primary) return [];
    const [lightness, greenToRed, blueToYellow] = oklabOf(primary);
    if (Math.hypot(greenToRed, blueToYellow) < leastChromaOfAHue) return [];
    const hue = ((Math.atan2(blueToYellow, greenToRed) * 180) / Math.PI + 360) % 360;
    if (named.some((word) => degreesApart(hue, hueOfEachColourWord[word]) <= widestHueOfAColourWord)) return [];
    const [nearest] = coloursAHueIsCalled.toSorted((one, other) => degreesApart(hue, hueOfEachColourWord[one]) - degreesApart(hue, hueOfEachColourWord[other]));
    const called = nearest === "orange" && lightness < lightestBrown ? "brown" : nearest;
    return [`${field === "dark" ? "dark: " : ""}primary ${primary} is ${called}, but brand.world names ${allOf.format(named)} ("${theme.brand.world}"); the hue is taken from a World thing, so make primary ${eitherOf.format(named)}, or say on brand.world which of its things is ${called}`];
  });
}

function haveTheSameHue(first, second) {
  const [one, other] = [first, second].map((hex) => oklabOf(hex).slice(1));
  if (Math.hypot(...one) < leastChromaOfAHue || Math.hypot(...other) < leastChromaOfAHue) return false;
  const apart = Math.abs(Math.atan2(one[1], one[0]) - Math.atan2(other[1], other[0])) * (180 / Math.PI);
  return Math.min(apart, 360 - apart) <= widestSameHue;
}

async function themesOfOtherProducts(directory, project, theme) {
  if (!(await isRealFolder(directory))) return [];
  const brandName = theme.brand?.name?.toLowerCase();
  const others = (await readdir(directory)).filter((other) => other !== project && projectFolderName.test(other)).sort();
  const themes = await Promise.all(others.map(async (other) => ({ project: other, theme: (await isRealFolder(join(directory, other))) ? await readTheme(directory, other) : null })));
  return themes.filter((other) => other.theme && !(brandName && other.theme.brand?.name?.toLowerCase() === brandName));
}

function sharedWithAnotherProduct(theme, others) {
  const [heading] = (theme.fonts?.heading ?? "").split(",").map((family) => family.trim().replace(/^['"]|['"]$/g, ""));
  for (const other of others) {
    const shared = [
      heading && firstFamilyOf(other.theme.fonts?.heading) === heading.toLowerCase() && `fonts.heading ${heading} is the heading typeface of "${other.project}" too; pick the row whose lettering is on a thing of this product's own World line`,
      theme.colours?.primary &&
        other.theme.colours?.primary &&
        haveTheSameHue(theme.colours.primary, other.theme.colours.primary) &&
        `primary ${theme.colours.primary} is the hue of "${other.project}" too (${other.theme.colours.primary}); take the hue from a thing on this product's own World line`,
      theme.look && theme.radius !== undefined && other.theme.look === theme.look && other.theme.radius === theme.radius && `look ${theme.look} with radius ${theme.radius} is the shape of "${other.project}" too; take the corners and the look from this product's own Personality line`,
    ].filter(Boolean);
    if (shared.length >= fewestSharedChoicesThatLookTheSame) return shared;
  }
  return [];
}

function missingFrom(theme) {
  const hasSeedColours = Object.keys(palettes).some((field) => seedColours.every((token) => theme[field]?.[token]));
  return [
    ...(theme.brand ? brandLineNames.filter((line) => !theme.brand[line]).map((line) => `brand.${line}`) : []),
    !hasSeedColours && "colours (primary, background and foreground)",
    !fontRoles.every((role) => theme.fonts?.[role]) && "typefaces (fonts.heading and fonts.body)",
    !theme.logo && "a logo",
  ].filter(Boolean);
}

function summaryOf(theme) {
  const tokens = (palette) => Object.entries(palette).map(([token, colour]) => `${token} ${colour}`).join(", ");
  return [
    theme.brand && `the brand of ${theme.brand.name ?? "the product"} in ${Object.keys(theme.brand).length} lines`,
    theme.look && `look ${theme.look}`,
    theme.mode && `${theme.mode} by default`,
    theme.colours && `colours: ${tokens(theme.colours)}`,
    theme.dark && `dark: ${tokens(theme.dark)}`,
    theme.fonts && `fonts: ${Object.entries(theme.fonts).map(([role, families]) => `${role} ${families}`).join("; ")}`,
    theme.headingWeight && `heading weight ${theme.headingWeight}`,
    theme.radius !== undefined && `radius ${theme.radius}px`,
    theme.logo && `a logo of ${theme.logo.length} ${theme.logo.length === 1 ? "shape" : "shapes"}`,
  ].filter(Boolean).join(". ");
}

function completePalette(seeds, isDarkMode) {
  const palette = { ...seeds };
  const workOut = (token, value) => {
    if (!(token in palette)) palette[token] = value;
  };
  if (palette.primary) {
    workOut("primary-foreground", readableOn(palette.primary));
    workOut("ring", "var(--primary)");
    workOut("sidebar-primary", "var(--primary)");
    workOut("sidebar-primary-foreground", "var(--primary-foreground)");
    workOut("sidebar-accent", "color-mix(in oklab,var(--primary) 12%,var(--background))");
    workOut("sidebar-accent-foreground", "color-mix(in oklab,var(--primary) 65%,var(--foreground))");
  }
  if (!("background" in palette) && !("foreground" in palette)) return palette;
  const isDarkSurface = palette.background?.startsWith("#") ? luminanceOf(palette.background) < darkestLightSurface : isDarkMode;
  const tintOfText = (percent) => `color-mix(in oklab,var(--foreground) ${percent}%,var(--background))`;
  workOut("foreground", isDarkSurface ? nearWhite : nearBlack);
  workOut("card", isDarkSurface ? tintOfText(6) : "color-mix(in oklab,white 70%,var(--background))");
  workOut("popover", "var(--card)");
  for (const token of ["card-foreground", "popover-foreground", "secondary-foreground", "accent-foreground", "sidebar-foreground"]) workOut(token, "var(--foreground)");
  workOut("muted", tintOfText(percentOfTextInAMutedSurface));
  workOut("secondary", tintOfText(percentOfTextInAMutedSurface));
  workOut("accent", tintOfText(9));
  workOut("muted-foreground", tintOfText(percentOfTextInSecondaryText));
  for (const token of ["border", "input", "sidebar-border"]) workOut(token, tintOfText(14));
  workOut("sidebar", "color-mix(in oklab,var(--primary) 4%,var(--background))");
  return palette;
}

const ruleFor = (selector, declarations) => `${selector}{${Object.entries(declarations).map(([property, value]) => `${property}:${value};`).join("")}}`;
const asCustomProperties = (palette) => Object.fromEntries(Object.entries(palette).map(([token, colour]) => [`--${token}`, colour]));

function asFontFamily(list) {
  const families = list.split(",").map((family) => family.trim().replace(/^['"]|['"]$/g, "")).filter(Boolean);
  const withFallback = genericFamily.test(families.at(-1)) ? families : [...families, "system-ui", "sans-serif"];
  return withFallback.map((family) => (genericFamily.test(family) ? family : `"${family}"`)).join(", ");
}

export function stylesOf(theme) {
  const light = theme.colours ?? {};
  const changesSurfaces = Object.keys(light).some((token) => token !== "primary" && token !== "primary-foreground");
  const primaryInTheDark = light.primary && readableInTheDark(light.primary);
  const dark = {
    ...(primaryInTheDark && { primary: primaryInTheDark }),
    ...(changesSurfaces && { background: "color-mix(in oklab,var(--primary) 8%,oklch(0.16 0 0))" }),
    ...theme.dark,
  };
  const colourRules = [
    [`${strongest}:not(.dark)`, asCustomProperties(completePalette(light, false))],
    [`${strongest}.dark`, asCustomProperties(completePalette(dark, true))],
  ];
  const heading = theme.fonts?.heading && asFontFamily(theme.fonts.heading);
  const body = theme.fonts?.body && asFontFamily(theme.fonts.body);
  const typeRules = [
    [strongest, { ...(theme.radius !== undefined && { "--radius": `${theme.radius}px` }), ...(body && { "--font-body": body, "font-family": "var(--font-body)" }), ...(heading && { "--font-heading": heading }) }],
    [`${strongest} :is(${headingParts})`, { ...(heading && { "font-family": "var(--font-heading)" }), ...(theme.headingWeight && { "font-weight": theme.headingWeight }) }],
  ];
  const written = (rules) => rules.filter(([, declarations]) => Object.keys(declarations).length > 0).map(([selector, declarations]) => ruleFor(selector, declarations));
  return { colourStyles: written(colourRules).join("\n"), typeStyles: written(typeRules).join("\n") };
}

export async function readTheme(directory, project) {
  try {
    const theme = JSON.parse(await readInsideProject(directory, project, themeFileName));
    return isRecord(theme) ? theme : null;
  } catch {
    return null;
  }
}

export async function saveTheme({ directory, input, defaultProject }) {
  const notSaved = (reasons) => ({ isError: true, text: `The theme was not saved. Fix this and call save_theme again:\n${reasons.map((reason) => `- ${reason}`).join("\n")}` });
  if (!isRecord(input)) return notSaved(['send the theme as an object, such as {"colours": {"primary": "#1d4ed8"}, "fonts": {"heading": "Didot, serif"}}']);
  const project = slugFor(typeof input.project === "string" ? input.project : (defaultProject ?? ""), "mockups");
  const saved = (await readTheme(directory, project)) ?? {};
  const { theme, notes } = withChanges(saved, input);
  const changedNothing = Object.keys(saved).length > 0 && notes.length === 0 && JSON.stringify(saved) === JSON.stringify(theme);
  if (Object.keys(theme).length === 0) return notSaved(notes.length > 0 ? notes : ["it sets nothing: send a brand, colours, fonts, radius, a logo, a look or a mode"]);
  const file = `{\n${Object.entries(theme).map(([field, value]) => ` ${JSON.stringify(field)}: ${JSON.stringify(value)}`).join(",\n")}\n}\n`;
  const refusal = await writeInsideProject(directory, project, themeFileName, file);
  if (refusal) return { isError: true, text: `The theme was not saved: ${refusal}` };
  const warnings = [...darkPageInTheLightPalette(theme), ...contrastWarnings(theme), ...huesTheWorldLineDoesNotName(theme)];
  const missing = missingFrom(theme);
  const defaultChoices = defaultChoicesIn(theme);
  const logoProblems = logoProblemsIn(theme.logo);
  const copied = copiedFromTheSkillsExample(theme);
  const brandProblems = brandProblemsIn(theme.brand, project);
  const typefaceProblems = typefaceProblemsIn(theme);
  const sharedChoices = sharedWithAnotherProduct(theme, await themesOfOtherProducts(directory, project, theme));
  const warnsOfASurface = warnings.some((warning) => surfacesWithText.some((surface) => warning.includes(` on ${surface} `)));
  return {
    isError: false,
    text: [
      changedNothing
        ? `Nothing changed: the theme of "${project}" already held exactly these values, so what is listed below is the same as before.`
        : `Saved the theme of "${project}" to ${join(directory, project, themeFileName)}. Every mockup in the project is now shown in it, and open viewers update by themselves.`,
      `The theme now holds: ${summaryOf(theme)}.`,
      ...(notes.length > 0 ? [`Left out, so send these again if you want them:\n${notes.map((note) => `- ${note}`).join("\n")}`] : []),
      ...(theme.brand ? [] : [`Brand first: this theme has no brand lines, and its look is meant to come from them. Call save_theme again with brand (${allOf.format(brandLineNames)}), and with a heading typeface and a primary colour taken from the things on its world line.`]),
      ...(brandProblems.length > 0 ? [`Brand to fix, by calling save_theme with only those lines of brand:\n${brandProblems.map((problem) => `- ${problem}`).join("\n")}`] : []),
      ...(warnings.length > 0 ? [`Colours to fix, by calling save_theme with better ones:\n${warnings.map((warning) => `- ${warning}`).join("\n")}`] : []),
      ...(warnsOfASurface ? [`${surfacesWithText.join(", ")} are surfaces that text sits on, so keep them close to background. The colour of secondary text is muted-foreground.`] : []),
      ...(defaultChoices.length > 0
        ? [`Looks like every other app, so change this unless the user asked for exactly it:\n${defaultChoices.map((choice) => `- ${choice}`).join("\n")}\nFollowing the design skill's page (load it once if you haven't), pick a heading typeface with character and a hue that comes from the product, and call save_theme again with only those.`]
        : []),
      ...(typefaceProblems.length > 0 ? [`Typefaces to fix, by calling save_theme with fonts:\n${typefaceProblems.map((problem) => `- ${problem}`).join("\n")}`] : []),
      ...(logoProblems.length > 0 ? [`Logo to fix, by calling save_theme with a new logo:\n${logoProblems.map((problem) => `- ${problem}`).join("\n")}`] : []),
      ...(logoProblems.some((problem) => problem.startsWith(aLogoOutOfPlace)) ? [`If a shape is hard to place, name a part in its place, and the tool draws it centred: ${eitherOf.format(logoPartNames)}.`] : []),
      ...(copied.length > 0 ? [`Copied from the design skill's example, so change it:\n${copied.map((choice) => `- ${choice}`).join("\n")}`] : []),
      ...(sharedChoices.length > 0 ? [`Same as another product in the mockups folder, so change it unless the two are one brand:\n${sharedChoices.map((choice) => `- ${choice}`).join("\n")}`] : []),
      ...(missing.length > 0 ? [`Still missing: ${missing.join(", ")}. Send ${missing.length > 1 ? "them" : "it"} in another save_theme call, and nothing else.`] : []),
      `To see the theme, call show_mockup with project "${project}".`,
    ].join("\n"),
  };
}

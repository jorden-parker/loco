import { join } from "node:path";
import { lookNames } from "./catalog.mjs";
import { slugFor } from "./names.mjs";
import { readInsideProject, writeInsideProject } from "./safe-write.mjs";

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
const surfacesWithText = ["card", "popover", "muted", "secondary", "accent", "sidebar"];
const seedColours = ["primary", "background", "foreground"];
const defaultSansFamilies = ["inter", "system-ui", "-apple-system", "blinkmacsystemfont", "segoe ui", "roboto", "arial", "helvetica", "helvetica neue", "open sans", "sf pro", "sf pro text", "sf pro display", "ui-sans-serif", "sans-serif"];
const defaultBlue = { hue: [250, 285], lightness: [0.42, 0.72], leastChroma: 0.18 };
const strongest = ":root:root:root";
const headingParts = 'h1,h2,h3,[data-slot="card-title"],[data-slot="app-name"],[data-slot="stat-value"],[data-slot="logo-name"],[data-slot="logo-letter"]';

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isNumberBetween = (value, least, most) => typeof value === "number" && value >= least && value <= most;
const asKebabCase = (name) => name.replace(/^--/, "").replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

export const themeInputSchema = {
  type: "object",
  properties: {
    project: { type: "string", description: "The project folder, such as habit-tracker. Leave out to use the current folder's name" },
    look: { type: "string", enum: lookNames, description: "The preset look to start from: it sets spacing, borders and shadows" },
    mode: { type: "string", enum: modes, description: "dark if the product is dark by default" },
    colours: { type: "object", additionalProperties: { type: ["string", "null"] }, description: 'Light mode colour tokens as hex, such as {"primary": "#c43d22", "background": "#fff8f3", "foreground": "#2b1d16"}' },
    dark: { type: "object", additionalProperties: { type: ["string", "null"] }, description: "Dark mode colour tokens as hex. Leave out to have them worked out from primary" },
    fonts: {
      type: "object",
      properties: Object.fromEntries(fontRoles.map((role) => [role, { type: ["string", "null"] }])),
      description: 'Typefaces as CSS font-family lists, such as {"heading": "Didot, \'Bodoni MT\', serif", "body": "Avenir Next, Avenir, sans-serif"}',
    },
    headingWeight: { type: ["number", "null"], description: "Weight of headings, 100 to 900" },
    radius: { type: ["number", "null"], description: "Corner radius in pixels, 0 (square) to 32 (very round)" },
    logo: { type: ["array", "null"], items: { type: "object" }, description: 'Shapes drawn in order on a 32 by 32 grid, such as [{"shape": "circle", "cx": 16, "cy": 16, "r": 14}, {"shape": "text", "text": "T"}]' },
  },
};

export function themeToolDescription(directory) {
  return [
    `Create or update a project's own theme: the typefaces, colours, corners and logo that every mockup in the project is shown in, instead of a preset theme. It is saved to ${directory}/<project>/theme.json. Send only what you want to set or change: everything else keeps its saved value, and null removes a value. To change a theme you didn't create in this conversation, read that file first.`,
    "colours (light mode) and dark (dark mode) hold shadcn/ui colour tokens as hex. Set primary (the brand colour), background (the page) and foreground (the text): every other token is worked out from those three. primary is also the colour of links, so it needs a contrast of 4.5:1 with background. Set another only on purpose: card, muted, secondary, accent and sidebar are surfaces that text sits on, and muted-foreground is the colour of secondary text.",
    "fonts.heading and fonts.body are CSS font-family lists of typefaces installed on the user's computer, most wanted first, ending in serif, sans-serif or monospace.",
    `logo is up to ${mostLogoShapes} shapes drawn in order on a 32 by 32 grid: {shape: "circle", cx, cy, r}, {shape: "rect", x, y, width, height, radius?}, {shape: "path", d} or {shape: "text", text} for one to three letters. Each takes fill, stroke and strokeWidth; a colour is ${logoColours.join(", ")} or hex. AppShell and the Logo component show it.`,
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

function contrastBetween(first, second) {
  const [lighter, darker] = [luminanceOf(first), luminanceOf(second)].sort((one, other) => other - one);
  return (lighter + 0.05) / (darker + 0.05);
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

function paintOf(shape) {
  const isLogoColour = (value) => logoColours.includes(value) || (typeof value === "string" && hexColour.test(value));
  return {
    ...(isLogoColour(shape.fill) && { fill: shape.fill }),
    ...(isLogoColour(shape.stroke) && { stroke: shape.stroke }),
    ...(isNumberBetween(shape.strokeWidth, 0, 8) && { strokeWidth: shape.strokeWidth }),
    ...(isNumberBetween(shape.opacity, 0, 1) && { opacity: shape.opacity }),
  };
}

function asLogoShape(given) {
  if (!isRecord(given)) return null;
  const kind = given.shape ?? given.type;
  const isOnGrid = (...values) => values.every((value) => isNumberBetween(value, -64, 96));
  if (kind === "circle" && isOnGrid(given.cx, given.cy, given.r)) return { shape: kind, cx: given.cx, cy: given.cy, r: given.r, ...paintOf(given) };
  if (kind === "rect" && isOnGrid(given.x, given.y, given.width, given.height)) {
    const radius = given.radius ?? given.rx;
    return { shape: kind, x: given.x, y: given.y, width: given.width, height: given.height, ...(isNumberBetween(radius, 0, 32) && { radius }), ...paintOf(given) };
  }
  if (kind === "path" && typeof given.d === "string" && pathData.test(given.d)) return { shape: kind, d: given.d.trim(), ...paintOf(given) };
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
    if (!logoShape) notes.push(`logo shape ${index + 1} isn't a circle (cx, cy, r), rect (x, y, width, height), path (d, as SVG path commands) or text (text) with numbers on the 32 by 32 grid`);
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
  const given = { ...input, colours: input.colours ?? input.colors };
  const set = (field, value) => {
    const isEmpty = value === null || value === undefined || (typeof value === "object" && Object.keys(value).length === 0);
    if (isEmpty) delete theme[field];
    else theme[field] = value;
  };
  const changing = (field) => {
    if (given[field] === null) delete theme[field];
    return given[field] !== undefined && given[field] !== null;
  };
  for (const field of Object.keys(palettes)) if (changing(field)) set(field, withPaletteChanges(theme[field], given[field], field, notes));
  if (changing("fonts")) set("fonts", withFontChanges(theme.fonts, given.fonts, notes));
  if (changing("logo")) set("logo", asLogo(given.logo, notes));
  if (changing("look")) lookNames.includes(given.look) ? set("look", given.look) : notes.push(`look ${JSON.stringify(given.look)} isn't one of ${lookNames.join(", ")}`);
  if (changing("mode")) modes.includes(given.mode) ? set("mode", given.mode) : notes.push(`mode ${JSON.stringify(given.mode)} isn't light or dark`);
  if (changing("headingWeight")) isNumberBetween(given.headingWeight, 100, 900) ? set("headingWeight", given.headingWeight) : notes.push("headingWeight must be a number from 100 to 900");
  if (changing("radius")) asPixels(given.radius) === null ? notes.push("radius must be a number of pixels from 0 to 32") : set("radius", asPixels(given.radius));
  return { theme, notes };
}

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
    return checks
      .filter(([first, second, least, , applies]) => applies && contrastBetween(palette[first], palette[second]) < least)
      .map(([first, second, , need]) => `${prefix}${first} ${palette[first]} on ${second} ${palette[second]} has a contrast of ${contrastBetween(palette[first], palette[second]).toFixed(1)}:1; ${need}`);
  });
}

const coloursOfThePage = ["primary-foreground", "background"];
const inWords = new Intl.ListFormat("en-GB", { type: "conjunction" });

function logoProblemsIn(logo = []) {
  let hasAFilledShape = false;
  const unseen = logo.flatMap((shape, index) => {
    const fill = shape.fill ?? (shape.stroke ? "none" : shape.shape === "text" && index > 0 ? "primary-foreground" : "primary");
    const paints = [fill, shape.stroke ?? "none"].filter((paint) => paint !== "none");
    const cannotBeSeen = !hasAFilledShape && paints.length > 0 && paints.every((paint) => coloursOfThePage.includes(paint));
    if (fill !== "none" && !coloursOfThePage.includes(fill)) hasAFilledShape = true;
    return cannotBeSeen ? [String(index + 1)] : [];
  });
  if (unseen.length === 0) return [];
  const [shapes, are, them, they] = unseen.length > 1 ? ["shapes", "are", "them", "they"] : ["shape", "is", "it", "it"];
  return [`${shapes} ${inWords.format(unseen)} ${are} drawn in primary-foreground or background, which only show on top of a filled shape, but no shape before ${them} is filled, so ${they} can't be seen; fill ${them} with primary, or draw a filled shape first`];
}

function defaultChoicesIn(theme) {
  const firstHeadingFamily = theme.fonts?.heading?.split(",")[0].trim().replace(/^['"]|['"]$/g, "");
  return [
    firstHeadingFamily && defaultSansFamilies.includes(firstHeadingFamily.toLowerCase()) && `the heading typeface ${firstHeadingFamily} is the default sans of most apps`,
    ...Object.keys(palettes).map((field) => theme[field]?.primary && isDefaultBlue(theme[field].primary) && `primary ${theme[field].primary} is the default blue of most apps`),
  ].filter(Boolean);
}

function missingFrom(theme) {
  const hasSeedColours = Object.keys(palettes).some((field) => seedColours.every((token) => theme[field]?.[token]));
  return [
    !hasSeedColours && "colours (primary, background and foreground)",
    !fontRoles.every((role) => theme.fonts?.[role]) && "typefaces (fonts.heading and fonts.body)",
    !theme.logo && "a logo",
  ].filter(Boolean);
}

function summaryOf(theme) {
  const tokens = (palette) => Object.entries(palette).map(([token, colour]) => `${token} ${colour}`).join(", ");
  return [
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
  workOut("muted", tintOfText(6));
  workOut("secondary", tintOfText(6));
  workOut("accent", tintOfText(9));
  workOut("muted-foreground", tintOfText(72));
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
  const { theme, notes } = withChanges((await readTheme(directory, project)) ?? {}, input);
  if (Object.keys(theme).length === 0) return notSaved(notes.length > 0 ? notes : ["it sets nothing: send colours, fonts, radius, a logo, a look or a mode"]);
  const file = `{\n${Object.entries(theme).map(([field, value]) => ` ${JSON.stringify(field)}: ${JSON.stringify(value)}`).join(",\n")}\n}\n`;
  const refusal = await writeInsideProject(directory, project, themeFileName, file);
  if (refusal) return { isError: true, text: `The theme was not saved: ${refusal}` };
  const warnings = contrastWarnings(theme);
  const missing = missingFrom(theme);
  const defaultChoices = defaultChoicesIn(theme);
  const logoProblems = logoProblemsIn(theme.logo);
  const warnsOfASurface = warnings.some((warning) => surfacesWithText.some((surface) => warning.includes(` on ${surface} `)));
  return {
    isError: false,
    text: [
      `Saved the theme of "${project}" to ${join(directory, project, themeFileName)}. Every mockup in the project is now shown in it, and open viewers update by themselves.`,
      `The theme now holds: ${summaryOf(theme)}.`,
      ...(notes.length > 0 ? [`Left out, so send these again if you want them:\n${notes.map((note) => `- ${note}`).join("\n")}`] : []),
      ...(warnings.length > 0 ? [`Colours to fix, by calling save_theme with better ones:\n${warnings.map((warning) => `- ${warning}`).join("\n")}`] : []),
      ...(warnsOfASurface ? [`${surfacesWithText.join(", ")} are surfaces that text sits on, so keep them close to background. The colour of secondary text is muted-foreground.`] : []),
      ...(defaultChoices.length > 0
        ? [`Looks like every other app, so change this unless the user asked for exactly it:\n${defaultChoices.map((choice) => `- ${choice}`).join("\n")}\nFollowing the design skill's page (load it once if you haven't), pick a heading typeface with character and a hue that comes from the product, and call save_theme again with only those.`]
        : []),
      ...(logoProblems.length > 0 ? [`Logo to fix, by calling save_theme with a new logo:\n${logoProblems.map((problem) => `- ${problem}`).join("\n")}`] : []),
      ...(missing.length > 0 ? [`Still missing: ${missing.join(", ")}. Send ${missing.length > 1 ? "them" : "it"} in another save_theme call, and nothing else.`] : []),
      `To see the theme, call show_mockup with project "${project}".`,
    ].join("\n"),
  };
}

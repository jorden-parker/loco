const widths = { desktop: 1280, phone: 390 };
const mockupPath = location.hash.slice(1);
const renderWaitMilliseconds = 100;
const renderAttempts = 40;
const mostProblemsPerWidth = 5;
const accessibilityStandards = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const mostAccessibilityProblems = 8;
const boxlessTags = new Set(["TABLE", "THEAD", "TBODY", "TR", "SVG", "PATH"]);

function described(element) {
  const text = element.textContent.trim().replace(/\s+/g, " ");
  return text ? `the part showing "${text.slice(0, 40)}"` : `an empty ${element.tagName.toLowerCase()}`;
}

function isInsideScrollingBox(element) {
  for (let parent = element.parentElement; parent && parent.tagName !== "MAIN"; parent = parent.parentElement) {
    if (getComputedStyle(parent).overflowX !== "visible") return true;
  }
  return false;
}

function problemsIn(page, width) {
  const elements = [...page.querySelectorAll("*")];
  if (page.innerText.trim() === "") return ["nothing is visible"];
  const reported = [];
  const problems = [];
  for (const element of elements) {
    if (reported.some((other) => other.contains(element)) || boxlessTags.has(element.tagName.toUpperCase())) continue;
    const box = element.getBoundingClientRect();
    if (box.width === 0 || box.height === 0 || isInsideScrollingBox(element)) continue;
    const pastTheEdge = Math.round(box.right - width);
    const tooWideForItsBox = getComputedStyle(element).overflowX === "visible" ? element.scrollWidth - element.clientWidth : 0;
    if (pastTheEdge > 1) problems.push(`${described(element)} runs ${pastTheEdge}px past the right edge of the screen`);
    else if (tooWideForItsBox > 1 && element.clientWidth > 0) problems.push(`${described(element)} is squeezed into ${element.clientWidth}px and its content spills out by ${tooWideForItsBox}px`);
    else continue;
    reported.push(element);
  }
  return problems.slice(0, mostProblemsPerWidth);
}

const genericFamily = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+)$/i;
const typefaceProbe = document.createElement("canvas").getContext("2d");

function widthIn(families) {
  typefaceProbe.font = `72px ${families}`;
  return typefaceProbe.measureText("mmmmmmmmmmlli10WQ@").width;
}

const isInstalled = (typeface) => ["monospace", "serif"].some((fallback) => widthIn(`"${typeface}", ${fallback}`) !== widthIn(fallback));

function missingTypefacesIn(page) {
  const styles = getComputedStyle(page.ownerDocument.documentElement);
  const firstChoices = ["--font-heading", "--font-body"].map((property) => styles.getPropertyValue(property).split(",")[0].trim().replace(/^"|"$/g, ""));
  return [...new Set(firstChoices)].filter((typeface) => typeface && !genericFamily.test(typeface) && !isInstalled(typeface));
}

function loadedInto(page, scriptPath) {
  return new Promise((resolve) => {
    const script = page.createElement("script");
    script.src = scriptPath;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    page.head.append(script);
  });
}

function contrastProblemsIn(nodes, page) {
  const byColours = new Map();
  for (const node of nodes) {
    const { fgColor, bgColor, contrastRatio, expectedContrastRatio } = [...node.any, ...node.all].find((check) => check.data?.contrastRatio)?.data ?? {};
    if (!contrastRatio) continue;
    const colours = `${fgColor} on ${bgColor}`;
    const found = byColours.get(colours) ?? { element: page.querySelector(node.target.at(-1)), contrastRatio, expectedContrastRatio, count: 0 };
    byColours.set(colours, { ...found, count: found.count + 1 });
  }
  return [...byColours].map(([colours, { element, contrastRatio, expectedContrastRatio, count }]) => {
    const others = count > 1 ? ` and ${count - 1} more like it` : "";
    return `"${element?.textContent.trim().replace(/\s+/g, " ").slice(0, 40) ?? ""}"${others} has a contrast of ${contrastRatio}:1 (${colours}) and needs ${expectedContrastRatio}`;
  });
}

function settled(page) {
  const still = page.createElement("style");
  still.textContent = "*,*::before,*::after{transition:none!important;animation:none!important}";
  page.head.append(still);
  void page.body.offsetHeight;
  return new Promise((resolve) => setTimeout(resolve, renderWaitMilliseconds));
}

async function accessibilityProblemsIn(frame) {
  const page = frame.contentDocument;
  if (!(await loadedInto(page, "/assets/axe.min.js"))) return null;
  frame.style.height = `${page.documentElement.scrollHeight}px`;
  await settled(page);
  const { violations } = await frame.contentWindow.axe.run(page, { runOnly: accessibilityStandards, resultTypes: ["violations"], preload: false });
  const problems = violations.flatMap(({ id, help, nodes }) =>
    id === "color-contrast" ? contrastProblemsIn(nodes, page) : [`${help}: ${described(page.querySelector(nodes[0].target.at(-1)) ?? page.body)}${nodes.length > 1 ? ` and ${nodes.length - 1} more` : ""}`],
  );
  return problems.slice(0, mostAccessibilityProblems);
}

function rendered(frame) {
  return new Promise((resolve) => {
    let attempts = 0;
    const look = () => {
      const page = frame.contentDocument?.querySelector("main");
      if (page?.firstElementChild || ++attempts >= renderAttempts) return setTimeout(() => resolve(page), renderWaitMilliseconds);
      setTimeout(look, renderWaitMilliseconds);
    };
    look();
  });
}

async function measured([name, width]) {
  const frame = document.createElement("iframe");
  frame.style.cssText = `width:${width}px;height:900px;border:0;display:block`;
  frame.src = `/?frame=1#${mockupPath}`;
  document.body.append(frame);
  const page = await rendered(frame);
  const isDesktop = width === widths.desktop;
  return [name, page ? problemsIn(page, width) : ["nothing is visible"], page?.scrollHeight ?? 0, page ? missingTypefacesIn(page) : [], page && isDesktop ? await accessibilityProblemsIn(frame) : null];
}

const results = await Promise.all(Object.entries(widths).map(measured));
const report = { ...Object.fromEntries(results.map(([name, problems]) => [name, problems])), height: results[0][2], missingTypefaces: results[0][3], accessibility: results[0][4] };
const output = document.createElement("pre");
output.id = "layout-report";
output.textContent = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(report))));
document.body.append(output);

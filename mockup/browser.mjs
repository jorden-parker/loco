import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const browserPaths = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/snap/bin/chromium",
  "/usr/bin/brave-browser",
  "/usr/bin/microsoft-edge",
];
const offlineHeadlessFlags = [
  "--headless=new",
  "--no-first-run",
  "--use-mock-keychain",
  "--password-store=basic",
  "--no-default-browser-check",
  "--disable-extensions",
  "--disable-background-networking",
  "--disable-component-update",
  "--disable-sync",
  "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
  "--virtual-time-budget=6000",
];
const browserTimeoutMilliseconds = 20000;
const screenshotWidth = 1280;
const screenshotHeights = { shortest: 600, tallest: 2400 };

export function browserPath() {
  return browserPaths.find((path) => existsSync(path)) ?? null;
}

function runBrowser(browser, flags) {
  return new Promise((resolve) => {
    const child = spawn(browser, [...offlineHeadlessFlags, ...flags], { stdio: ["ignore", "pipe", "ignore"] });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    const timer = setTimeout(() => child.kill("SIGKILL"), browserTimeoutMilliseconds);
    const finish = () => {
      clearTimeout(timer);
      resolve(output);
    };
    child.on("close", finish).on("error", finish);
  });
}

export async function checkInBrowser(viewerUrl, mockupPath) {
  const browser = browserPath();
  if (!browser) return null;
  const profile = await mkdtemp(join(tmpdir(), "loco-mockup-browser-"));
  try {
    const page = await runBrowser(browser, [`--user-data-dir=${profile}`, "--window-size=1400,1000", "--dump-dom", `${viewerUrl}/assets/check.html#${mockupPath}`]);
    const encodedReport = page.match(/<pre id="layout-report">([A-Za-z0-9+/=]+)<\/pre>/)?.[1];
    if (!encodedReport) return null;
    const { height, missingTypefaces = [], accessibility = null, ...problems } = JSON.parse(Buffer.from(encodedReport, "base64").toString("utf8"));
    const screenshotHeight = Math.min(Math.max(Math.ceil(height), screenshotHeights.shortest), screenshotHeights.tallest);
    const screenshotPath = join(profile, "screenshot.png");
    await runBrowser(browser, [`--user-data-dir=${profile}`, "--hide-scrollbars", `--window-size=${screenshotWidth},${screenshotHeight}`, `--screenshot=${screenshotPath}`, `${viewerUrl}/?frame=1#${mockupPath}`]);
    return { problems, missingTypefaces, accessibility, screenshot: await readFile(screenshotPath).catch(() => null) };
  } finally {
    await rm(profile, { recursive: true, force: true });
  }
}

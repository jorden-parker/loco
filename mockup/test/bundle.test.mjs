import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const distDirectory = fileURLToPath(new URL("../dist/", import.meta.url));
const inertUrls = [
  "http://127.0.0.1",
  "http://localhost",
  "http://json-schema.org/",
  "https://json-schema.org/",
  "http://www.w3.org/",
  "https://react.dev/errors/",
  "https://tailwindcss.com",
  "http://mozilla.org/MPL/2.0/",
  "https://github.com/zloirock/core-js",
  "https://dequeuniversity.com/rules/",
  "https://github.com/dequelabs/axe-core/blob/master/doc/",
];

test("the shipped code holds no URL it could call", async () => {
  const fileNames = await readdir(distDirectory, { recursive: true });
  const shippedCode = fileNames.filter((fileName) => /\.(m?js|css|html)$/.test(fileName));
  assert.ok(shippedCode.includes("mcp.mjs"), "dist/mcp.mjs is built");
  assert.ok(shippedCode.includes("studio.mjs"), "dist/studio.mjs is built");
  for (const fileName of shippedCode) {
    const code = await readFile(join(distDirectory, fileName), "utf8");
    const urls = code.match(/https?:\/\/[a-zA-Z0-9.-]+[^\s"'`)]*/g) ?? [];
    const unexpected = [...new Set(urls)].filter((url) => !inertUrls.some((inertUrl) => url.startsWith(inertUrl)));
    assert.deepEqual(unexpected, [], `${fileName} holds ${unexpected.join(", ")}: check that nothing fetches it, then add it to inertUrls`);
  }
});

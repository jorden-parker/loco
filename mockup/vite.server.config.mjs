import { defineConfig } from "vite";

export default defineConfig({
  ssr: { noExternal: true, target: "node" },
  build: {
    ssr: true,
    outDir: "dist",
    emptyOutDir: false,
    minify: true,
    rolldownOptions: {
      input: { mcp: "mcp.mjs", studio: "studio.mjs", brief: "brief.mjs" },
      output: { entryFileNames: "[name].mjs", chunkFileNames: "[name]-[hash].mjs" },
    },
  },
});

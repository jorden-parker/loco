import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  root: "viewer",
  plugins: [react(), tailwindcss()],
  build: { outDir: "../dist/public", emptyOutDir: true, chunkSizeWarningLimit: 2000 },
});

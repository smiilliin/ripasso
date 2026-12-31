import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { randomUUID } from "node:crypto";

const buildId = randomUUID();

export default defineConfig({
  plugins: [
    react(),
    {
      name: "ripasso-version",
      apply: "build",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "version.json",
          source: JSON.stringify({ version: buildId }),
        });
      },
    },
  ],
  define: { __RIPASSO_BUILD_ID__: JSON.stringify(buildId) },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});

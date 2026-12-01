import { defineConfig } from "vite";
// import { analyzer } from "vite-bundle-analyzer";
import bannerPlugin from "vite-plugin-banner";
import pkg from "./package.json" with { type: "json" };

const banner = `
// ==UserScript==
// @name         ADOS Helper
// @namespace    https://ados/
// @version      ${pkg.version}
// @description  Sprint Report Generator
// @author       archerax
// @match        https://dev.azure.com/*
// @icon         https://cdn.vsassets.io/content/icons/favicon.ico
// @downloadURL  https://github.com/agile-casino/ados-helper/releases/latest/download/sprint-report-generator.user.js
// @updateURL    https://github.com/agile-casino/ados-helper/releases/latest/download/sprint-report-generator.user.js
// @grant        none
// ==/UserScript==
`.trim();

export default defineConfig(({ mode, command }) => ({
  define: {
    __SANDBOX_PREVIEW__: "false",
    // Only the dev server serves index.html (the harness); `build` output is userscript-only.
    __DEV_HARNESS__: String(command === "serve")
  },
  plugins: [
    // analyzer({ analyzerMode: "static" }),
    bannerPlugin({ content: banner, verify: false })
  ],
  build: {
    manifest: true,
    target: "chrome118",
    chunkSizeWarningLimit: 1024,
    rolldownOptions: {
      input: "src/userscript/index.tsx",
      output: {
        entryFileNames: "sprint-report-generator.user.js",
        format: "iife",
        codeSplitting: false
      },
      onwarn(warning, warn) {
        if (warning.code === "MODULE_LEVEL_DIRECTIVE" && warning.message.includes("use client")) {
          return;
        }
        warn(warning);
      }
    },
    minify: mode === "production",
    sourcemap: mode === "production" ? true : "inline"
  },
  test: {
    setupFiles: "tests/setup.ts",
    pool: "threads",
    // CurrentTeamTab.spec renders Mantine Tabs (React 19 <Activity>) together
    // with the full tab DOM, which crashes vitest's threads pool natively.
    poolMatchGlobs: [["**/CurrentTeamTab.spec.tsx", "forks"]]
  }
}));

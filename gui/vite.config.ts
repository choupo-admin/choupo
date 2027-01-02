// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { componentRecordsPlugin } from "./scripts/componentRecordsPlugin.js";
import { localCataloguePlugin } from "./scripts/localCataloguePlugin.js";
import { thermomlIndexPlugin } from "./scripts/thermomlIndexPlugin.js";
import { layoutViewerPlugin } from "./scripts/layoutViewerPlugin.js";
import { eduToolLessonsPlugin } from "./scripts/eduToolLessonsPlugin.js";
import { anchorRowsPlugin } from "./scripts/anchorRowsPlugin.js";

export default defineConfig({
  plugins: [componentRecordsPlugin(), localCataloguePlugin(), thermomlIndexPlugin(), layoutViewerPlugin(), eduToolLessonsPlugin(), anchorRowsPlugin(), react()],
  server: {
    port: 5173,
    // strictPort: a stale vite left on 5173 used to make the new one drift to
    // 5174 silently -- the browser stayed on the OLD server (old JS, e.g. layout
    // auto-save missing).  Fail loudly instead so a restart always reclaims 5173.
    strictPort: true,
    host: "127.0.0.1",
    watch: {
      // The `.cho` layout marker is GUI view-state the app writes ITSELF
      // ("Save layout to case"; on every drag until 2026-10-10).  Vite must
      // NOT treat it as a source change, or HMR reloads the case under the
      // reader -- a loop.
      ignored: ["**/*.cho", "**/node_modules/**", "**/.git/**", "**/dist/**",
                "**/.claude/**", "**/build/**"],
      // bin/devGui runs chokidar in POLLING mode (CHOKIDAR_USEPOLLING=1) and
      // polling stat()s every watched file each `interval`.  The tutorial and
      // data/standards globs put thousands of files in the watch set; at the
      // 100 ms default that was ~70 % of a core, idle (measured 2026-11-28).
      // Ignored without effect under native inotify.
      interval: 1000,
      binaryInterval: 3000,
    },
    fs: {
      // The tutorial library lives one level up at Choupo/tutorials/;
      // bundling it via import.meta.glob requires Vite to be allowed to read
      // outside its project root.
      allow: [".."],
    },
  },
  build: {
    outDir: "dist",
    // Production embeds the complete offline tutorial corpus.  Emitting a
    // source map for that generated 35+ MB string table more than doubles the
    // artefact and drives Rollup beyond Node's 4 GB heap.  Vite development
    // retains normal source mapping; the static release does not ship it.
    sourcemap: false,
    target: "es2022",
  },
});

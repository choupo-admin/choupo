// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
import { defineConfig } from "vitest/config";
import { componentRecordsPlugin } from "./scripts/componentRecordsPlugin.js";
import { localCataloguePlugin } from "./scripts/localCataloguePlugin.js";
import { layoutViewerPlugin } from "./scripts/layoutViewerPlugin.js";
import { eduToolLessonsPlugin } from "./scripts/eduToolLessonsPlugin.js";
import { anchorRowsPlugin } from "./scripts/anchorRowsPlugin.js";
import { tutorialBundlePlugin } from "./scripts/tutorialBundlePlugin.js";

export default defineConfig({
  // C607 S11: tutorialBundlePlugin reads the eager tutorial glob ONCE per run,
  // not once per isolated test file.  Tests only; the build keeps Vite's glob.
  plugins: [componentRecordsPlugin(), localCataloguePlugin(), layoutViewerPlugin(), eduToolLessonsPlugin(), anchorRowsPlugin(),
    tutorialBundlePlugin()],
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // The compound catalogue eagerly parses hundreds of .dat files at module load;
    // tests that vi.resetModules() (session restore) re-parse it per test, which
    // under heavy parallel load can exceed the 5 s default.  Give honest headroom.
    testTimeout: 20000,
    // Four test files read run outputs the engine WRITES (txy.csv,
    // ternary.csv, trajectory.csv, a sweep CSV) -- gitignored, never
    // committed.  This setup GENERATES them from this tree's native build
    // before any test loads, or marks them REFUSED with the remedy.  The
    // contract and the list: tests/witnessOutputs.ts.
    globalSetup: ["tests/witnessSetup.ts"],
    // Globals the browser has and Node 18 lacks (`File`), installed only
    // when absent -- see tests/nodeGlobals.ts.
    setupFiles: ["tests/nodeGlobals.ts"],
  },
});

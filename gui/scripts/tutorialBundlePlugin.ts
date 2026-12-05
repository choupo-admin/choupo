// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*---------------------------------------------------------------------------*\
  tutorialBundlePlugin -- serve the eager tutorial glob to the TESTS as ONE
  pre-read module (DEV.md 4c C607, slice S11).

  `src/cases/tutorials.ts` carries an eager `import.meta.glob(..., { query:
  "?raw", eager: true })` over about 11.5k tracked case files.  Vite turns it
  into one `import` per file, and vitest, which isolates every test file,
  pays that expansion again in each one (about 23 s of collect apiece).  Here
  the SAME expansion is done ONCE per run, by Vite's OWN glob plugin (so the
  pattern array, the negatives, dotfiles and ordering are never a second copy
  made by hand; `import.meta.glob` takes literal patterns only, so the array
  stays where it is, in tutorials.ts), and the 11.5k per-file imports are
  replaced by one JSON file read with `JSON.parse`.

  Only vitest loads this plugin (gui/vitest.config.ts).  The production build
  and the dev server keep Vite's glob untouched.  Two escape hatches serve the
  equivalence test (tests/tutorialBundleEquivalence.test.ts):
      tutorials.ts?production     -- not intercepted: Vite's own glob;
      tutorials.ts?fresh-bundle   -- intercepted, but re-read from disk
                                     (the bare id is memoised for the run).
\*---------------------------------------------------------------------------*/

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import type { Plugin } from "vite";

const TARGET = "/src/cases/tutorials.ts";

// Vite writes every import and every object entry on ONE line each, joined by
// `;` and `,`:  import { default as __vite_glob_0_12 } from "../../x?raw";...
// and  Object.assign({"../../x": __vite_glob_0_12,...}).
const IMPORT_RE = /import \{ default as (__vite_glob_\d+_\d+) \} from ("(?:[^"\\]|\\.)*");?/g;
const ENTRY_RE = /("(?:[^"\\]|\\.)*"): (__vite_glob_\d+_\d+)/g;

interface Done { code: string }

export function tutorialBundlePlugin(): Plugin {
  let globPlugin: Plugin | undefined;
  const dir = mkdtempSync(join(tmpdir(), "choupo-tutorial-bundle-"));
  let counter = 0;
  let memo: Promise<Done | null> | undefined;
  process.on("exit", () => {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
  });

  async function build(ctx: unknown, code: string, id: string): Promise<Done | null> {
    const hook: any = (globPlugin as any)?.transform;
    const fn = typeof hook === "function" ? hook : hook?.handler;
    if (!fn) throw new Error("tutorialBundlePlugin: vite:import-glob not found");
    const res = await fn.call(ctx, code, id);
    if (!res || typeof res.code !== "string") return null;
    let out: string = res.code;
    const pathOf = new Map<string, string>();
    out = out.replace(IMPORT_RE, (_m, ident: string, lit: string) => {
      pathOf.set(ident, resolve(dirname(id.split("?")[0]), (JSON.parse(lit) as string).replace(/\?raw$/, "")));
      return "";
    });
    const bundle: Record<string, string> = {};
    out = out.replace(ENTRY_RE, (_m, keyLit: string, ident: string) => {
      const p = pathOf.get(ident);
      if (p === undefined) throw new Error(`tutorialBundlePlugin: no import for ${ident}`);
      // `?raw` is `fs.readFile(file, 'utf-8')` in Vite; the same read here.
      bundle[JSON.parse(keyLit) as string] = readFileSync(p, "utf-8");
      return `${keyLit}: __CHOUPO_TUTORIAL_BUNDLE[${keyLit}]`;
    });
    if (/__vite_glob_\d+_\d+/.test(out)) {
      throw new Error("tutorialBundlePlugin: glob output not fully rewritten");
    }
    const file = join(dir, `bundle-${counter++}.json`);
    writeFileSync(file, JSON.stringify(bundle));
    const head = `import { readFileSync as __chRead } from "node:fs";\n` +
      `const __CHOUPO_TUTORIAL_BUNDLE = JSON.parse(__chRead(${JSON.stringify(file)}, "utf-8"));\n`;
    return { code: head + out };
  }

  return {
    name: "choupo-tutorial-bundle",
    enforce: "pre",
    configResolved(config) {
      globPlugin = config.plugins.find((p) => p.name === "vite:import-glob");
    },
    async transform(code, id) {
      const q = id.indexOf("?");
      const base = q < 0 ? id : id.slice(0, q);
      const query = q < 0 ? "" : id.slice(q + 1);
      if (!base.endsWith(TARGET) || (query !== "" && query !== "fresh-bundle")) return null;
      if (!code.includes("import.meta.glob")) return null;
      let done: Done | null;
      if (query === "fresh-bundle") done = await build(this, code, id);
      else {
        memo ??= build(this, code, id);
        done = await memo;
      }
      return done ? { code: done.code, map: null } : null;
    },
  };
}

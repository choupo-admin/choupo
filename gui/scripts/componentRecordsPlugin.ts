// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { isPackaged, records } from "./componentPackages.mjs";

/** The component records that travel with the page, as raw text.  The others of
 *  the same folder are read one at a time (scripts/componentPackages.mjs). */
export const COMPONENT_RECORDS_ID = "virtual:component-records";

export function componentRecordsPlugin(): Plugin {
  const dir = fileURLToPath(new URL("../../data/standards/components", import.meta.url));
  let code: string | null = null;
  return {
    name: "choupo-component-records",
    configureServer(server) {
      server.watcher.on("change", (f) => { if (f.startsWith(dir)) code = null; });
    },
    resolveId: (id) => (id === COMPONENT_RECORDS_ID ? `\0${id}` : null),
    load(id) {
      if (id !== `\0${COMPONENT_RECORDS_ID}`) return null;
      code ??= `export default ${JSON.stringify([...records(dir)].filter(([, t]) => !isPackaged(t)).map(([, t]) => t))};`;
      return code;
    },
  };
}

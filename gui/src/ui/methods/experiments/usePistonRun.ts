/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  usePistonRun -- runs `pistonRun` (pistonModel.ts) in the browser: each batch
  of operations is one choupoProps run of the witness
  props/thermo/piston01_adiabatic_n2 with its operations list replaced, solved
  by the WASM binary.  The chain is sequential because each step's target
  enthalpy needs the engine's volume of the step before; a new spec aborts the
  chain.  `progress` counts the batches run so far.
\*---------------------------------------------------------------------------*/

import { useEffect, useRef, useState } from "react";

import { resolveAdapter } from "../../../adapters/index.js";
import type { RunResult } from "../../../adapters/SolverAdapter.js";
import type { CaseFiles } from "../../../case/types.js";
import { filesToCaseFiles, tutorialByName } from "../../../cases/tutorials.js";
import {
  PISTON_WITNESS, pistonOperationsText, pistonRun, stateOut,
  type PistonEngine, type PistonResult, type PistonSpec, type StateOut,
} from "./pistonModel.js";

/** The witness's own files with its operations list replaced by `ops`. */
export function pistonCase(ops: string): CaseFiles {
  const raw = tutorialByName(PISTON_WITNESS)?.files.rawFiles;
  if (!raw) throw new Error(`method witness '${PISTON_WITNESS}' is not in the bundled corpus`);
  const dict = raw["system/propsDict"];
  const at = dict === undefined ? -1 : dict.search(/^operations\s*$/m);
  if (dict === undefined || at < 0) throw new Error(`'${PISTON_WITNESS}': the operations list of system/propsDict was not found`);
  return filesToCaseFiles(PISTON_WITNESS, { ...raw, "system/propsDict": `${dict.slice(0, at)}operations\n(\n${ops}\n);\n` });
}

/** The engine function of the browser: one WASM run per batch. */
export function wasmPistonEngine(signal: AbortSignal, onBatch: (r: RunResult) => void): PistonEngine {
  return async (ops) => {
    const resolved = await resolveAdapter("wasm");
    if (resolved.kind === "unavailable")
      throw new Error(resolved.fallbackReason ?? "The real solver could not be loaded (build the WASM).");
    const r = await resolved.adapter.run(pistonCase(pistonOperationsText(ops)), () => {}, signal, "choupoProps");
    if (r.status !== "done") {
      const detail = r.log.split("\n").map((l) => l.trim()).reverse().find((l) => /(?:error|fatal|stopped|failed)/i.test(l));
      throw new Error(`choupoProps stopped before its answer${detail ? `: ${detail}` : "."}`);
    }
    onBatch(r);
    const out: Record<string, StateOut> = {};
    for (const o of ops) {
      const s = stateOut(r.operationResults?.find((x) => x.name === o.name)?.diagnostics as Record<string, number> | undefined);
      if (!s) throw new Error(`the engine returned no state for '${o.name}'`);
      out[o.name] = s;
    }
    return out;
  };
}

export interface PistonRunState { result: PistonResult | null; err: string | null; busy: boolean; batches: number; key: string }

/** `spec` null stops the chain.  `key` identifies the spec the state belongs to. */
export function usePistonRun(spec: PistonSpec | null): PistonRunState {
  const [state, setState] = useState<PistonRunState>({ result: null, err: null, busy: false, batches: 0, key: "" });
  const seq = useRef(0);
  const key = spec ? JSON.stringify(spec) : "";
  useEffect(() => {
    if (!spec) { setState({ result: null, err: null, busy: false, batches: 0, key: "" }); return; }
    const ctrl = new AbortController();
    const mine = ++seq.current;
    const t = setTimeout(() => {
      setState((s) => ({ ...s, busy: true, err: null, batches: 0, key }));
      let n = 0;
      pistonRun(wasmPistonEngine(ctrl.signal, () => { n += 1; if (mine === seq.current) setState((s) => ({ ...s, batches: n })); }), spec)
        .then((result) => { if (mine === seq.current) setState({ result, err: null, busy: false, batches: n, key }); })
        .catch((e: unknown) => {
          if (mine === seq.current && !ctrl.signal.aborted)
            setState({ result: null, err: e instanceof Error ? e.message : String(e), busy: false, batches: n, key });
        });
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
    // `key` is the change signal for `spec`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

/** A chain of engine batches that is not `pistonRun` (the cycle of a problem): `task` null stops it. */
export function usePistonTask<T>(
  key: string, task: ((engine: PistonEngine) => Promise<T>) | null,
): { result: T | null; err: string | null; busy: boolean } {
  const [state, setState] = useState<{ result: T | null; err: string | null; busy: boolean }>({ result: null, err: null, busy: false });
  const seq = useRef(0);
  useEffect(() => {
    if (!task) { setState({ result: null, err: null, busy: false }); return; }
    const ctrl = new AbortController();
    const mine = ++seq.current;
    const t = setTimeout(() => {
      setState((s) => ({ ...s, busy: true, err: null }));
      task(wasmPistonEngine(ctrl.signal, () => {}))
        .then((result) => { if (mine === seq.current) setState({ result, err: null, busy: false }); })
        .catch((e: unknown) => {
          if (mine === seq.current && !ctrl.signal.aborted)
            setState({ result: null, err: e instanceof Error ? e.message : String(e), busy: false });
        });
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
    // `key` is the change signal for `task`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

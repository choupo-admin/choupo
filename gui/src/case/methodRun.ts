/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
-------------------------------------------------------------------------------
  methodRun -- the STANDALONE feed of the Methods workspace: a method tool
  must never depend on the user having a flowsheet open (these are classroom
  constructions), so each tool runs the ENGINE itself, in the browser, on a
  PARAMETERIZED WITNESS -- the tool's own sealed tutorial case, cloned from
  the bundled corpus with the tool's knobs written into its dicts, then
  solved by the WASM binary.  Zero physics in TypeScript survives intact:
  the tool edits declared dict scalars and the engine computes everything.

  ONE home for the mechanics (arity): the witness lookup, the scalar
  override, and the run hook live HERE; each tool declares only its witness
  name and its knob->dict-path map.

  The override is textual and deliberately so: the witness dicts are part of
  the pedagogy (comments included), and a parse->serialize round trip would
  strip them.  `applyScalarOverrides` replaces the NUMBER of a declared
  `key value [unit];` scalar, keeping the unit word and the comment tail.
  It THROWS when a key is absent or matches more than once in the file --
  a silent no-op override would run the engine on the wrong question.

  THREE OVERRIDE KINDS, ONE RULE (the word and the rename arrived 2026-08-19
  with the Thiele pellet tool).  A knob that changes a pellet's SHAPE cannot be
  a number: the catalyst record declares `geometry sphere;`, and the engine
  REFUSES a record whose characteristic dimension is named by the wrong key --
  `radius` for a sphere or a cylinder, `halfThickness` for a slab, and
  declaring the other one refuses rather than being reinterpreted.  So the
  shape knob is a WORD override plus a KEY RENAME, and both obey the same rule
  the scalar always has: exactly one match, or throw.  Nothing here invents a
  value -- the rename carries the record's own authored number and its unit
  across, and the word is one of the three the engine accepts.

  What is deliberately NOT here: a way to add, delete or re-nest a dict block.
  A knob that needs one is a knob the witness case should declare, not one this
  module should synthesize -- dict-on-disk is the authoring channel (credo
  Q2), and a GUI that assembles blocks has become an editor.
\*---------------------------------------------------------------------------*/

import { useEffect, useRef, useState } from "react";

import { resolveAdapter } from "../adapters/index.js";
import type { RunResult } from "../adapters/SolverAdapter.js";
import type { CaseFiles } from "./types.js";
import { filesToCaseFiles, tutorialByName } from "../cases/tutorials.js";
import { usePublishCaveats } from "./engineCaveats.js";

/** One knob: replace the numeric value of `key ...;` in `file`.
 *  `key` is the dict key as written (e.g. "merkelNumber", "T", "water");
 *  `occurrence` (1-based) selects among several matches when the SAME key
 *  legitimately appears more than once in the file -- omitted means the key
 *  must be unique there. */
export interface ScalarOverride {
  file: string;
  key: string;
  value: number;
  occurrence?: number;
  /** The unit `value` is expressed in, as the dict spells it ("Pa", "K",
   *  "bar"), or "" for a bare SI number.  OPTIONAL, and when given it is
   *  CHECKED against the unit already in the slot.
   *
   *  It exists because the substitution keeps the declared unit and replaces
   *  only the number: writing an SI value into a slot that says `1 atm`
   *  produces `200000 atm`, which is 2e10 Pa, runs happily and is wrong by
   *  five orders of magnitude with no symptom on screen.  That is the same
   *  shape as the ThermoML `Pressure 101.3` read as pascals -- a plausible
   *  number, never an error.  Declaring the unit turns it into a refusal. */
  unit?: string;
}

/** One knob: replace the WORD of `key <word>;` in `file`.  Used where the
 *  quantity a knob turns is not a number at all -- a pellet's `geometry`, a
 *  model name.  Same uniqueness rule as the scalar. */
export interface WordOverride {
  file: string;
  key: string;
  word: string;
  occurrence?: number;
}

/** Rename a declared key IN PLACE, keeping its value, its unit and its comment
 *  tail untouched: `radius 1.5 mm;  // 3 mm pellet` -> `halfThickness 1.5 mm;
 *  // 3 mm pellet`.  It moves no number and invents none; it exists because
 *  some engine records name one quantity differently depending on a word
 *  declared beside it, and refuse the other spelling rather than reinterpret
 *  it. */
export interface KeyRename {
  file: string;
  from: string;
  to: string;
  occurrence?: number;
}

/** Append ONE declaration line to a dict, for a key the shipped case does not
 *  declare (C246: `recycleRelaxation w;` is a new key, and a scalar override
 *  can only replace a declared value).  It refuses if that key is ALREADY
 *  declared live in the file -- an append that duplicated a key would leave
 *  the engine to pick one, and the page would not know which. */
export interface AppendOverride {
  file: string;
  append: string;
}

export type DictOverride =
  ScalarOverride | WordOverride | KeyRename | AppendOverride;

const isScalar = (o: DictOverride): o is ScalarOverride => "value" in o;
const isWord = (o: DictOverride): o is WordOverride => "word" in o;
const isAppend = (o: DictOverride): o is AppendOverride => "append" in o;

/** ONE home for "find the declared occurrences of this pattern, or refuse".
 *  Every override kind goes through it, so they cannot disagree about what
 *  "the key is not there" or "the key is there twice" means. */
function locate(
  text: string, re: RegExp, what: string, file: string, occurrence?: number,
): RegExpMatchArray {
  const matches = [...text.matchAll(re)];
  if (matches.length === 0)
    throw new Error(`override: ${what} not found in ${file}`);
  if (matches.length > 1 && occurrence === undefined)
    throw new Error(`override: ${what} matches ${matches.length} times`
      + ` in ${file} -- pass 'occurrence' to pick one`);
  const m = matches[(occurrence ?? 1) - 1];
  if (!m || m.index === undefined)
    throw new Error(`override: occurrence ${occurrence} of ${what}`
      + ` not found in ${file} (${matches.length} present)`);
  return m;
}

const escapeKey = (k: string): string => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Replace the number of `key <number> [unit];` keeping unit + trailing
 *  comment.  Throws on zero matches, and on multiple matches unless
 *  `occurrence` picks one -- a knob that silently misses its dict runs the
 *  engine on the wrong question. */
export function applyScalarOverride(text: string, o: ScalarOverride): string {
  const re = new RegExp(
    "(^[ \\t]*" + escapeKey(o.key)
    + "[ \\t]+)([-+0-9.eE]+)([ \\t]*)([A-Za-z/%0-9.^-]*)([ \\t]*;)", "gm");
  const m = locate(text, re, `key '${o.key}'`, o.file, o.occurrence);
  const declared = m[4] ?? "";
  if (o.unit !== undefined && o.unit !== declared) {
    throw new Error(
      `override of '${o.key}' in ${o.file} writes a value in `
      + `'${o.unit || "(bare SI)"}' but the dict declares `
      + `'${declared || "(bare SI)"}'.  The substitution replaces the NUMBER `
      + `and keeps the unit, so this would write the value under the wrong `
      + `one -- a plausible number, never an error.  Declare the knob in the `
      + `dict's own unit, or change the dict.`);
  }
  return text.slice(0, m.index) + m[1] + String(o.value) + m[3] + declared
       + m[5] + text.slice(m.index! + m[0].length);
}

/** Replace the WORD of `key <word>;`, keeping the indentation and the comment
 *  tail.  Same refusals as the scalar. */
export function applyWordOverride(text: string, o: WordOverride): string {
  const re = new RegExp(
    "(^[ \\t]*" + escapeKey(o.key)
    + "[ \\t]+)([A-Za-z][A-Za-z0-9_.-]*)([ \\t]*;)", "gm");
  const m = locate(text, re, `word key '${o.key}'`, o.file, o.occurrence);
  return text.slice(0, m.index) + m[1] + o.word + m[3]
       + text.slice(m.index! + m[0].length);
}

/** Rename a declared key, leaving everything to the right of it alone. */
export function applyKeyRename(text: string, o: KeyRename): string {
  const re = new RegExp("(^[ \\t]*)" + escapeKey(o.from) + "(?=[ \\t])", "gm");
  const m = locate(text, re, `key '${o.from}' (to rename)`, o.file, o.occurrence);
  return text.slice(0, m.index) + m[1] + o.to
       + text.slice(m.index! + m[0].length);
}

/** Append a declaration line, refusing a key the file already declares live. */
export function applyAppend(text: string, o: AppendOverride): string {
  const key = o.append.trim().split(/\s+/)[0] ?? "";
  const re = new RegExp("^[ \\t]*" + escapeKey(key) + "[ \\t]", "m");
  if (re.test(text))
    throw new Error(`override: key '${key}' is already declared in ${o.file}`
      + " -- replace it with a scalar or word override instead");
  return text.replace(/\s*$/, "\n") + o.append.trim() + "\n";
}

/** The ONE entry every caller uses: dispatch on which kind of override this
 *  is.  A kind is identified by the field only it carries, so an object that
 *  is none of the three refuses rather than being silently treated as one. */
export function applyDictOverride(text: string, o: DictOverride): string {
  if (isScalar(o)) return applyScalarOverride(text, o);
  if (isWord(o)) return applyWordOverride(text, o);
  if (isAppend(o)) return applyAppend(text, o);
  return applyKeyRename(text, o);
}

/** Clone a bundled tutorial's raw files with overrides applied, and rebuild
 *  the parsed CaseFiles the adapter runs.  Throws if the witness is not in
 *  the bundled corpus (a build problem, not a user state). */
export function methodCase(
  witness: string, overrides: readonly DictOverride[],
): CaseFiles {
  const entry = tutorialByName(witness);
  if (!entry?.files.rawFiles)
    throw new Error(`method witness '${witness}' is not in the bundled corpus`);
  const raw: { [rel: string]: string } = { ...entry.files.rawFiles };
  // IN ORDER, deliberately: a rename and a scalar can address the same line
  // (the Thiele slab renames `radius` to `halfThickness` and then writes the
  // half-thickness), and the caller is the one that knows which comes first.
  for (const o of overrides) {
    const body = raw[o.file];
    if (body === undefined)
      throw new Error(`override: file '${o.file}' not in witness '${witness}'`);
    raw[o.file] = applyDictOverride(body, o);
  }
  return filesToCaseFiles(witness, raw);
}

/** The line of a failed run's log that says why: the engine's own ERROR line
 *  when there is one, else the last line that speaks of a failure (a report
 *  printed after a refusal also contains the word). */
export function failureLine(log: string): string | undefined {
  const lines = log.split("\n").map((l) => l.replace(/^\[stderr\]\s*/, "").trim());
  return lines.find((l) => /^(?:ERROR|FATAL)\b/.test(l))
    ?? lines.reverse().find((l) => /(?:error|fatal|refused|failed)/i.test(l));
}

/** Debounced in-browser engine run of a parameterized witness.  Mirrors the
 *  Explorer's useEngineCsv but returns the FULL RunResult (KPIs, profiles,
 *  csvFiles, trajectory) -- the method tools read those, not one CSV.
 *  `overridesKey` must change when the overrides change (JSON string of the
 *  knob values is fine); a newer spec aborts the in-flight run.
 *
 *  `log` IS A SEPARATE FIELD, AND ONLY BECAUSE OF THE FAILING RUN (2026-09-12).
 *  On a run that finishes, `result.log` already carries everything; on a run
 *  that does NOT, `result` is null by design (there is no answer to draw) and
 *  the log was dropped with it, leaving `err` -- ONE line, picked by a reverse
 *  search for the words error/fatal/refused/failed.  That is the right summary
 *  for a tool whose subject is the answer, and it is the wrong one for a tool
 *  whose subject is the REFUSAL: Choupo's sequential-plan refusal names the
 *  cycle it found, the declaration that would close it and a valid unit order
 *  to paste, and every one of those lines is below the line that matches.  A
 *  page that teaches what the engine refuses must be able to show what the
 *  engine SAID.  Carrying the log costs nothing and invents nothing -- it is
 *  the run's own output, kept instead of discarded. */
export function useMethodRun(
  witness: string | null,
  overrides: readonly DictOverride[],
  overridesKey: string,
  binary: MethodBinary,
  expect?: RunExpectation,
): MethodRunState {
  return useCaseFilesRun(
    witness ? () => methodCase(witness, overrides) : null,
    `${witness ?? ""}\u0000${overridesKey}`, binary, expect);
}

/** A run the page starts in order to SHOW a refusal or a failed run (a
 *  chapter's worked example).  `failure` says what the page shows; the run
 *  ledger then counts the failure as expected (runLedger.ts), and a run that
 *  finishes instead as a failure of the page's claim. */
export interface RunExpectation { failure: string }

export type MethodBinary =
  "choupoSolve" | "choupoBatch" | "choupoCtrl" | "choupoSemiContinuous" | "choupoProps";

export interface MethodRunState {
  result: RunResult | null; err: string | null; busy: boolean;
  log: string | null;
}

/** The run mechanics of `useMethodRun`, for a caller that builds its
 *  CaseFiles some other way than by overriding a witness's scalars.
 *
 *  ADDED 2026-10-09 (DEV.md 4c C53, "How dictionaries assemble a case"),
 *  whose breaks damage a COPY of a witness -- one deletes a 0/ file -- to
 *  show the engine's refusal.  The edit itself stays in that page's own
 *  module, and this module gains no way to add, delete or re-nest anything:
 *  what moved here is only the debounce, the abort and the log capture, so
 *  two pages do not each keep a copy of them.  `build` runs inside the
 *  debounced effect and is NOT a dependency (callers build it inline);
 *  `buildKey` must change whenever what `build` returns would.  A null
 *  `build` stops any run and clears the state. */
export function useCaseFilesRun(
  build: (() => CaseFiles) | null,
  buildKey: string,
  binary: MethodBinary,
  expect?: RunExpectation,
): MethodRunState {
  const expectFailure = expect?.failure;
  const [result, setResult] = useState<RunResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [log, setLog] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const runSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!build) {
      abortRef.current?.abort();
      setResult(null); setErr(null); setLog(null); setBusy(false);
      return;
    }
    const t = setTimeout(() => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const seq = ++runSeq.current;
      setBusy(true); setErr(null); setLog(null);
      void (async () => {
        try {
          const files = build();
          const resolved = await resolveAdapter("wasm");
          if (seq !== runSeq.current) return;
          if (resolved.kind === "unavailable") {
            setErr(resolved.fallbackReason
              ?? "The real solver could not be loaded (build the WASM).");
            setBusy(false);
            return;
          }
          const r = await resolved.adapter.run(files, () => {}, ctrl.signal, binary,
            expectFailure ? { expectFailure } : undefined);
          if (seq !== runSeq.current) return;
          setLog(r.log);
          if (r.status === "done") { setResult(r); setErr(null); }
          else {
            setResult(null);
            const detail = failureLine(r.log);
            setErr(`${binary} did not finish${detail ? `: ${detail}` : "."}`);
          }
        } catch (e) {
          if (seq === runSeq.current && !ctrl.signal.aborted)
            setErr(e instanceof Error ? e.message : String(e));
        } finally {
          if (seq === runSeq.current) setBusy(false);
        }
      })();
    }, 300);
    return () => clearTimeout(t);
    // buildKey is the change signal for what `build` returns (for
    // useMethodRun: the witness and the stable JSON of the knob values); the
    // closure itself is NOT a dependency, so callers may build it inline.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildKey, build === null, binary]);
  //  The engine's own caveats on this run reach the tool frame (DEV.md 4c
  //  C112, point 17): case/engineCaveats.ts.
  usePublishCaveats([result]);
  return { result, err, busy, log };
}

/** The state of a SWEEP: one witness run under several override sets, in
 *  order.  `results[i]` is the i-th set's run (null until it has finished,
 *  and null for a run that did not finish -- its message is `errs[i]`);
 *  `done` counts the runs that have returned either way. */
export interface MethodSweepState {
  results: (RunResult | null)[];
  errs: (string | null)[];
  done: number;
  busy: boolean;
}

/** A SWEEP of `useMethodRun`: the same witness, one run per override set,
 *  run ONE AFTER ANOTHER on the same adapter.
 *
 *  ADDED 2026-10-11 (DEV.md 4c C60, second review), for the process-safety
 *  page, whose maximum temperature after a cooling failure is a maximum over
 *  failure INSTANTS: one instant is one run, and the page must be able to
 *  say which instants the engine was asked about rather than imply it asked
 *  about all of them.  The mechanics are this module's (the one home for
 *  them); what the sweep does NOT do is decide anything -- a run that fails
 *  stays a failed entry with its message, never a number put in its place.
 *  `sweepKey` must change whenever the sets change; a newer key aborts the
 *  sweep in flight.  A null witness stops and clears it. */
export function useMethodRunSweep(
  witness: string | null,
  overrideSets: readonly (readonly DictOverride[])[],
  sweepKey: string,
  binary: MethodBinary,
): MethodSweepState {
  const [state, setState] = useState<MethodSweepState>(
    { results: [], errs: [], done: 0, busy: false });
  const runSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => {
    runSeq.current++;
    abortRef.current?.abort();
  }, []);
  useEffect(() => {
    abortRef.current?.abort();
    const seq = ++runSeq.current;
    if (!witness) {
      setState({ results: [], errs: [], done: 0, busy: false });
      return;
    }
    const sets = overrideSets.map((s) => [...s]);
    const n = sets.length;
    setState({ results: Array(n).fill(null), errs: Array(n).fill(null),
      done: 0, busy: n > 0 });
    if (n === 0) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const t = setTimeout(() => {
      void (async () => {
        const resolved = await resolveAdapter("wasm");
        if (seq !== runSeq.current) return;
        if (resolved.kind === "unavailable") {
          const why = resolved.fallbackReason
            ?? "The real solver could not be loaded (build the WASM).";
          setState({ results: Array(n).fill(null), errs: Array(n).fill(why),
            done: n, busy: false });
          return;
        }
        for (let i = 0; i < n; i++) {
          let res: RunResult | null = null;
          let err: string | null = null;
          try {
            const r = await resolved.adapter.run(
              methodCase(witness, sets[i]!), () => {}, ctrl.signal, binary);
            if (r.status === "done") res = r;
            else {
              const detail = failureLine(r.log);
              err = `${binary} did not finish${detail ? `: ${detail}` : "."}`;
            }
          } catch (e) {
            err = e instanceof Error ? e.message : String(e);
          }
          if (seq !== runSeq.current || ctrl.signal.aborted) return;
          setState((s) => {
            const results = [...s.results];
            const errs = [...s.errs];
            results[i] = res;
            errs[i] = err;
            return { results, errs, done: i + 1, busy: i + 1 < n };
          });
        }
      })();
    }, 300);
    return () => clearTimeout(t);
    // sweepKey is the change signal for the override sets (see useMethodRun).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [witness, sweepKey, binary]);
  usePublishCaveats(state.results);
  return state;
}

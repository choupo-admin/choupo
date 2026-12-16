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

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  Global UI store.  Holds the current case, the selected node id, the
  solver-output stream, and the most recent structured RunResult.
\*---------------------------------------------------------------------------*/

import { create } from "zustand";
import { resolveWorkspaceSearch } from "./workspaceUrl.js";

import { canonicalCaseName, resolveCaseName, tutorialByName } from "../cases/tutorials.js";
import { readCaseAt } from "../cases/workspace.js";
import type { CaseFiles } from "../case/types.js";
import type { ScratchEdit, ScratchEdits } from "../case/scratch.js";
import type { RunInputs } from "../case/staleness.js";
import type { JsonDict } from "../dict/json.js";
import type { RunResult } from "../adapters/SolverAdapter.js";
import { carryCaseWrites, caseWriteLogLines, declaredCaseWrites,
         type CaseWriteNote } from "../case/caseWrites.js";
import { applyDrillFeeds } from "../case/drillSeed.js";
import { IDLE_RUN_PROGRESS, progressOnChunk, replayDataOf, type RunProgress, type RunReplayData } from "../case/runProgress.js";
// RESULT_WORKSPACES: the ONE list of workspaces that draw a run (ui/workspaces.ts).
// That module imports from here TYPE-ONLY, so this is not a runtime cycle.
import { handleConceptPopstate } from "../ui/methods/registry.js";
import { RESULT_WORKSPACES } from "../ui/workspaces.js";
import {
  DEFAULT_PREFS,
  setDisplaySigFigs,
  type DisplayPrefs,
} from "./displayUnits.js";
import {
  PANELS,
  PREF_KEYS,
  clampSize,
  fitToViewport,
  hasFlag,
  loadPanelCollapsed,
  loadPanelSize,
  readFlag,
  savePanelCollapsed,
  savePanelSize,
  writeFlag,
} from "./prefs.js";

const PREFS_STORAGE_KEY = PREF_KEYS.display;

function loadStoredPrefs(): DisplayPrefs {
  try {
    const raw =
      typeof window !== "undefined"
        ? window.localStorage.getItem(PREFS_STORAGE_KEY)
      : null;
    const prefs = raw
      ? {...DEFAULT_PREFS,...(JSON.parse(raw) as Partial<DisplayPrefs>) }
      : DEFAULT_PREFS;
    // Keep the module-level formatter default in sync so every format call
    // site inherits the persisted significant-figure choice.
    setDisplaySigFigs(prefs.sigFigs);
    return prefs;
  } catch {
    setDisplaySigFigs(DEFAULT_PREFS.sigFigs);
    return DEFAULT_PREFS;
  }
}

function persistPrefs(p: DisplayPrefs): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(p));
    }
  } catch {
    // localStorage may throw in private mode --- silently ignore.
  }
}

// ---- Session restore: WHAT THIS TAB WAS DOING ------------------------------
//
// THE SESSION IS TAB STATE, NOT PREFERENCE (the line is drawn in state/prefs.ts
// and this is its other half).  What lives here is what identifies THIS tab and
// would be wrong to copy into another one: which case is open, which view is
// showing, whether this tab's assistant console is running.  It is UI state
// ONLY -- the case CONTENT is always re-read from its source of truth (the
// bundled glob for a tutorial; the bridge/disk for a workspace case), so
// restore never resurrects stale dicts.  A pop-out / deep-link tab (?case=,
// ?focus=, ?internals=) neither restores nor persists it: it shows its own
// target and must not clobber the hub's "what was I doing".
//
// WHAT LEFT THIS BLOB, and why it had to.  It used to also carry the
// selection-card fold (`panels.property`) and the console's fold / dock —
// LAYOUT PREFERENCES, which belong to the reader and not to a tab.  ONE TAB,
// ONE THING made every opened case a `?case=` tab, and the isolated-tab guard
// suppresses this whole blob, so those preferences were dead in every case tab
// (measured: a tucked card came back untucked on F5).  They are keys of their
// own now, read and written in every tab; see state/prefs.ts.
//
// `panels.output` left for a different reason: it named the bottom output panel
// deleted on 2026-06-11.  A persisted key for a panel that does not exist is a
// value no reader can ever act on.  A blob still carrying it loads fine — the
// reader below takes the fields it knows and ignores the rest.
const SESSION_KEY = "choupo.session.v1";

interface PersistedSession {
  // a tutorial is restored by id; a local case by its absolute directory.
  caseRef:
    | { kind: "tutorial"; name: string }
    | { kind: "local"; dir: string }
    | null;
  activeWorkspace: WorkspaceKey | null;
  /** Whether THIS tab had the assistant console open.  It stays tab state on
   *  purpose: opening the console starts a real `claude -c` session through the
   *  bridge, so "open" is something a tab DOES, not a shape the reader prefers.
   *  Its height, fold and dock are preferences and live in prefs.ts. */
  agentOpen: boolean;
}

/** The shape older builds wrote.  Read once, for migration only (below), and
 *  never written again — a value with two homes is read from whichever wrote
 *  last, which is the defect this split exists to end. */
interface LegacySessionPrefs {
  agentDocked?: boolean;
  agentCollapsed?: boolean;
  panels?: { property?: boolean; output?: boolean };
}

// A focus pop-out tab (?focus=<key>) shows a synthesised 1-unit mini-flowsheet;
// like a ?case= deep-link it is TRANSIENT -- it neither restores nor persists
// the main window's session.  The 3D layout tab (?layout=<key>, DEV.md 4c C78)
// is one too: it draws its own stash and must not clobber the hub's session.
function isolatedTab(): boolean {
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search);
  return q.has("case") || q.has("focus") || q.has("internals") || q.has("layout") || (q.has("step") && q.has("id")) || q.has("panel");
}

/** Public face of the isolated-tab test (gui-credo §4 "Tab citizenship"): a
 *  ?case= / ?focus= / ?internals= / ?layout= pop-out is a satellite of its
 *  parent case -- the tutorial gallery / Ctrl+O are gated away from it
 *  (opening another case there would hijack a tab whose URL claims to be
 *  something else). */
export function isIsolatedTab(): boolean {
  return isolatedTab();
}

function loadSession(): PersistedSession | null {
  if (typeof window === "undefined" || isolatedTab()) return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as PersistedSession) : null;
  } catch { return null; }
}

function saveSession(s: PersistedSession): void {
  try {
    if (typeof window !== "undefined")
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  } catch { /* private mode -- ignore */ }
}

// ---- ONE-SHOT migration of the preferences that used to ride the session ----
//
// A student's browser already holds a `choupo.session.v1` with a card fold and
// a console fold in it.  Splitting the homes must not reset what they set, so
// the legacy blob is read ONCE per key and only where the new key has no
// EXPLICIT answer yet ("1"/"0"); the moment the reader toggles anything, the
// new key is present and the legacy value can never speak again.  Idempotent by
// construction, and it runs in EVERY tab — including an isolated one, where the
// session reader is deliberately blind, so it reads storage directly rather
// than through loadSession().
function migrateLegacySessionPrefs(): void {
  if (typeof window === "undefined") return;
  let legacy: LegacySessionPrefs | null = null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    legacy = raw ? (JSON.parse(raw) as LegacySessionPrefs) : null;
  } catch { return; }              // no storage / corrupt blob -> defaults win
  if (!legacy || typeof legacy !== "object") return;

  // `panels.property` was OPEN; the panel registry stores COLLAPSED.
  const openCard = legacy.panels?.property;
  const cardKey = PANELS.selectionCard.collapsedKey;
  if (typeof openCard === "boolean" && cardKey && !hasFlag(cardKey))
    writeFlag(cardKey, !openCard);

  const dockKey = PANELS.bottomDock.collapsedKey;
  if (typeof legacy.agentCollapsed === "boolean" && dockKey && !hasFlag(dockKey))
    writeFlag(dockKey, legacy.agentCollapsed);

  if (typeof legacy.agentDocked === "boolean" && !hasFlag(PREF_KEYS.bottomDockDocked))
    writeFlag(PREF_KEYS.bottomDockDocked, legacy.agentDocked);
}

// Map the store's `tutorialName` tag to a persisted case reference.  A
// clipboard-uploaded "external:" case has no disk home -> not restorable.
function caseRefOf(tutorialName: string): PersistedSession["caseRef"] {
  if (tutorialName.startsWith("local:"))
    return { kind: "local", dir: tutorialName.slice("local:".length) };
  if (tutorialName.startsWith("external:")) return null;
  return { kind: "tutorial", name: tutorialName };
}

export type RunStatus = "idle" | "running" | "done" | "error";

/** Panel-visibility flags.  `property` drives the flowsheet's floating
 *  selection card: true = expanded beside its handle, false = slid away to the
 *  right edge (FlowCanvas.tsx + ui/panelFold.ts).  It is a READER PREFERENCE
 *  and persists under its own key in every tab (state/prefs.ts,
 *  `PANELS.selectionCard`), not in the session blob.
 *
 *  `output` is GONE (2026-08-18).  It named the bottom output panel deleted on
 *  2026-06-11: a persisted flag for a panel that does not exist is a value
 *  nobody can ever read back, and it survived three years of edits precisely
 *  because nothing consumed it.  An old stored blob carrying it still loads. */
export type PanelKey = "property";

/** Top-menu workspaces (Fase B of the layout redesign).  At most one
 *  is active at a time; null means the canvas is the only view.
 *  See docs/ai/gui-credo.md (forthcoming) for the contract. */
export type WorkspaceKey =
  | "streams"
  | "variables"
  | "plots"
  | "log"
  | "props"
  //  a properties case's STUDIES (DEV.md 4c C172 slice 3b): the overview of
  //  its studies, figures and tables, beside its Workflow home
  | "studies"
  //  Explore: ONE key for the catalogue and the property surfaces, two VIEWS
  //  of one tab (2026-10-21, DEV.md 4c C116).  The catalogue's own key
  //  `compounds` (2026-09-03) is retired; state/workspaceUrl.ts redirects it
  //  and a restored session carrying it is read as `explore` below.
  | "explore"
  | "methods"
  | "control"
  | "case"
  | "reports"
  | "pinch"
  //  the operator panel of a time-integrated case (DEV.md 4c C371 slice S2)
  | "panel"
  | "literature";

interface AppState {
  tutorialName: string;
  /** Non-null when this tab booted from an isolated-tab URL (?focus=) whose
   *  localStorage stash is gone: render the honest "expired" panel instead of
   *  silently degrading to the welcome screen. */
  bootExpired: "focus" | null;
  /** Non-null when `?case=<bare name>` matches SEVERAL bundled cases: the
   *  shell refuses by name and lists them (never guesses). */
  bootAmbiguous: { name: string; candidates: string[] } | null;
  caseFiles: CaseFiles;
  /** Snapshot of caseFiles AT LOAD TIME.  Compared against `caseFiles`
   *  to determine `hasEdits`; restored by `discardEdits`. */
  pristineCaseFiles: CaseFiles;
  selectedNodeId: string | null;
  runStatus: RunStatus;
  runLog: string;
  /** Which unit the LIVE log says is being solved (case/runProgress.ts) --
   *  fed by appendLog, cleared when the run starts, ends, fails or is reset.
   *  Drawn by the canvas as a pulse on a slow unit (DEV.md 4c C115). */
  runProgress: RunProgress;
  /** C568: the sequence the finished run printed, kept for the replay control;
   *  `replayCursor` is the event the control shows lit (null = no replay). */
  runReplay: RunReplayData | null;
  replayCursor: number | null;
  setReplayCursor: (i: number | null) => void;
  runResult: RunResult | null;
  /** What the drawn result was computed from -- see finishRun.  null = never
   *  stamped (a fresh tab, or a drilled-in tab that INHERITED its parent's
   *  result), and nothing is claimed about staleness.  Deliberately not
   *  cleared beside `runResult`: with no result there is nothing to call
   *  stale, so a leftover stamp cannot mislead, and one write site is one
   *  home. */
  runInputs: RunInputs | null;
  /** The last PROPERTIES & DATA run of a TWO-MODE case (DEV.md 4c C152,
   *  C157), kept beside `runResult` -- which stays the Process run's -- so
   *  switching modes shows each mode its own answer and a props run never
   *  replaces the flowsheet's streams.  Cleared with `runResult`. */
  propsRunResult: RunResult | null;
  /** What `propsRunResult` was computed from (case/staleness.ts) -- its own
   *  stamp, so the Properties & data screen says "stale" about ITS run and
   *  not about the Process run's. */
  propsRunInputs: RunInputs | null;
  // Iteration audit: monotonic stamps of the last props (choupoProps) run vs the
  // last flowsheet (choupoSolve) run.  flowsheetRunAt >= propsRunAt => the
  // simulation reflects the consolidated props; propsRunAt > flowsheetRunAt =>
  // the props were re-consolidated since the last simulation (re-simulate).
  propsRunAt: number;
  flowsheetRunAt: number;
  markPropsRun: () => void;
  markFlowsheetRun: () => void;
  panels: { [K in PanelKey]: boolean };
  activeWorkspace: WorkspaceKey | null;
  /** A request to show ONE block of a case file in the Case tab: the file,
   *  and the lines to scroll to and mark (the props review screen and its
   *  calculation map link every operation, view and dataset to the lines
   *  that declare it -- DEV.md 4c C151).  Read by CaseWorkspace; a new
   *  request replaces the old.  `seq` makes a repeated click a new request. */
  caseFocus: { path: string; line?: number; endLine?: number; seq: number } | null;
  /** Open the Case tab at that file and those lines. */
  openCaseAt: (path: string, line?: number, endLine?: number) => void;
  /** The mode a TWO-MODE case is shown in (case/caseModes.ts), per case
   *  name: absent = the case's default.  Keyed by case so moving between
   *  cases never carries one case's choice into another. */
  caseModeFor: { [caseName: string]: "process" | "props" };
  setCaseMode: (mode: "process" | "props") => void;
  /** A request to select one object of the props Results screen (a map
   *  member id, e.g. `op:<name>`), from outside it -- a flowsheet unit's link
   *  to the fit that wrote its membrane.  `seq` makes a repeat a new request. */
  propsFocus: { id: string; seq: number } | null;
  focusProps: (id: string) => void;
  /** What the props Results screen had selected and expanded, per case, so
   *  a reader who goes to the Case tab and comes back finds the screen as
   *  they left it (DEV.md 4c C154: the selection was component state and was
   *  lost on every tab switch).  This tab's business, never persisted. */
  propsViewFor: { [caseName: string]: { selected: string; expanded: string[] } };
  setPropsView: (caseName: string, v: { selected?: string; expanded?: string[] }) => void;

  // Assistant console (a real `claude -c` session via the local bridge) — the
  // BOTTOM DOCK of the shell.  Its SHAPE (dock / fold / height) is a reader
  // preference persisted per key in every tab (PANELS.bottomDock); whether it
  // is OPEN is this tab's business, because opening it starts a process.
  agentOpen: boolean;
  toggleAgent: () => void;
  /** Docked (pinned at the bottom, pushes content up so nothing hides behind
   *  it) vs floating (a movable overlay).  Default docked. */
  agentDocked: boolean;
  toggleAgentDock: () => void;
  /** Docked-mode fold: true = the console row is a slim header-only bar (the
   *  terminal + its `claude -c` session stay ALIVE, just clipped); false =
   *  the full agentHeight row.  One click on the bar restores it.  Ignored
   *  while floating (a floating window is moved or closed, not folded). */
  agentCollapsed: boolean;
  toggleAgentCollapsed: () => void;
  /** The dock's height in px, as the reader dragged it.  Persisted (it was
   *  not: before 2026-08-18 this was a plain 360 in memory, so every reload in
   *  every tab threw the drag away). */
  agentHeight: number;
  setAgentHeight: (px: number) => void;

  displayPrefs: DisplayPrefs;
  setDisplayPrefs: (patch: Partial<DisplayPrefs>) => void;

  loadTutorial: (name: string, opts?: { intro?: boolean }) => void;
  loadExternalCase: (displayName: string, files: CaseFiles) => void;

  // --- Navigation history (browser-style back / forward + home) ------------
  // A stack of opened-case snapshots; navPos is the cursor.  Opening a case
  // pushes (truncating any forward entries); back/forward move the cursor and
  // re-apply the snapshot WITHOUT a refetch.  Home goes to the blank welcome.
  navStack: { name: string; files: CaseFiles }[];
  navPos: number;
  goBack: () => void;
  goForward: () => void;
  goHome: () => void;

  // A freshly-opened TUTORIAL shows an intro screen first (what the case is +
  // Open/Run), so a student is not dropped into a bare flowsheet.  Set on
  // loadTutorial; cleared by dismissIntro (the Open button) and by every other
  // navigation (back/forward/home, opening a user case).
  showIntro: boolean;
  dismissIntro: () => void;
  /** A case on the user's disk (a folder at `dir`), created + read via the
   *  bridge.  tutorialName is `local:<absDir>` so the Assistant console points
   *  the agent at the folder (?dir=...) and "Reload" re-fetches it. */
  loadLocalCase: (dir: string, files: CaseFiles) => void;
  /** Live-reload: swap the dicts in place (canvas/streams/props redraw) WITHOUT
   *  changing which case is open or resetting selection -- used when the bridge
   *  reports the open local case's files changed on disk (the agent edited it). */
  refreshLocalCaseFiles: (files: CaseFiles) => void;
  /** Replace caseFiles in place (NOT pristine) -- used by the clipboard bridge
   *  to apply the agent's edits; leaves the case marked "edited" for download. */
  applyCaseFiles: (files: CaseFiles) => void;
  /** The 0/ files the engine's own -init0 wrote into the open case
   *  (case/completeZero.ts), path -> the body it wrote.  A file draws as
   *  GENERATED only while the case still holds exactly that body: opening
   *  another case or editing the file unmarks it with no reset to forget. */
  generated0: { [relPath: string]: string };
  markGenerated0: (files: { [relPath: string]: string }) => void;
  selectNode: (id: string | null) => void;
  /** TimeScrubber <-> FlowCanvas link: the instant index the scrubber sits on,
   *  so dragging the slider ANIMATES the dynamic flowsheet (live flux on the
   *  synthesised feed/product/jacket edges).  null = no scrub active (the
   *  flowsheet shows its steady/nominal face). */
  scrubIdx: number | null;
  setScrubIdx: (idx: number | null) => void;
  togglePanel: (key: PanelKey) => void;
  /** Toggle a workspace: if it is already active, close it; if a
   *  different one is active, switch to this one. */
  toggleWorkspace: (key: WorkspaceKey) => void;
  setActiveWorkspace: (key: WorkspaceKey | null) => void;
  startRun: () => void;
  appendLog: (chunk: string) => void;
  /** `inputs` is the FINGERPRINT OF WHAT WAS RUN (case/staleness.ts): the
   *  case the solver was actually handed, scratch overlay included.  It is
   *  what lets a later render tell "this result is the answer to what is on
   *  screen" from "this result answers a question that has since changed".
   *  Optional: a caller that does not stamp makes NO claim, and the result
   *  then never reads as stale -- absence must not manufacture a verdict. */
  finishRun: (result: RunResult, inputs?: RunInputs) => void;
  /** A two-mode case's Properties & data run landed: its result goes to
   *  `propsRunResult`, the run status ends, `runResult` is untouched. */
  finishPropsRun: (result: RunResult, inputs?: RunInputs) => void;
  /** Carry the files a run wrote INTO THE CASE (RunResult.caseWrites, read
   *  off the op schemas -- case/caseWrites.ts) into the open case, and say
   *  so in the Log.  Returns the notes it logged. */
  carryRunWrites: (result: RunResult) => CaseWriteNote[];
  failRun: () => void;
  resetRun: () => void;

  /** One-shot landing hint for the Plots workspace.  Set by the focus-tab
   *  playground after a sweep run so PlotsWorkspace opens on "Sweep / scan"
   *  instead of its usual profile/txy priority; consumed (cleared) by the
   *  workspace on first use.  Never set by parent-case surfaces. */
  plotsViewHint: "scanCsv" | null;
  /** Which solver adapter answered the last run ("wasm" / "mock" / ...):
   *  set by the TopBar's run orchestrator, drawn in Help > About Choupo
   *  (DEV.md 4c C172 item 5 -- implementation metadata out of the header).  null =
   *  no run in this tab yet. */
  adapterKind: string | null;
  setAdapterKind: (k: string | null) => void;
  setPlotsViewHint: (h: "scanCsv" | null) => void;

  // ----- Case editing ---------------------------------------
  /** Set a scalar (number or string) inside the named unit's `operation`
   *  block.  Mutates caseFiles.flowsheet in place (immutably, via a
   *  fresh clone of just the touched path). */
  setOperationScalar: (unitName: string,
    key: string,
    value: number | string,
  ) => void;
  /** True iff caseFiles differs from pristineCaseFiles. */
  hasEdits: () => boolean;
  /** Reset caseFiles back to pristineCaseFiles. */
  discardEdits: () => void;

  // ----- Transient tinkering (the scratch overlay) -----------
  /** In-memory edits of numeric scalars grabbed in the Properties box, keyed
   *  by dict path (e.g. "streams.feed.T").  TRANSIENT + LOUD: never written to
   *  disk; Run applies them; Reset clears them.  See case/scratch.ts. */
  scratchEdits: ScratchEdits;
  /** Set (or clear, if value===from) the tinkered value at `path`. */
  setScratch: (path: string, edit: ScratchEdit) => void;
  /** Drop one tinkered field (the per-field × reset). */
  clearScratch: (path: string) => void;
  /** Drop ALL tinkered fields (Reset all -> back to disk). */
  clearAllScratch: () => void;
}

// Boot case: a `?case=<name>` in the URL (set when a sector/unit is opened in
// a new window, sectored-layout step 4c) wins; otherwise the last session's case (a
// tutorial is restored here, synchronously; a workspace case is restored
// asynchronously via restoreWorkspaceSession after mount); otherwise the
// default tutorial.  `inherited` carries the parent run's result sliced to
// this sub-case's scope (drill-in inheritance) -- seeded as a finished run.
function bootCase(): {
  name: string; files: CaseFiles; inherited?: RunResult;
  /** Set when an isolated pop-out tab's stash is gone (cleared storage,
   *  another browser): the tab must refuse honestly instead of silently
   *  degrading to the welcome screen (gui-credo §4 "Tab citizenship"). */
  expired?: "focus";
  /** `?case=<bare name>` matching several cases (see resolveCaseName). */
  ambiguous?: { name: string; candidates: string[] };
} {
  if (typeof window !== "undefined") {
    const q = new URLSearchParams(window.location.search);
    // Focus pop-out: a self-contained 1-unit mini-flowsheet stashed in
    // localStorage by the parent tab (popOutUnitFocus) under the STABLE key
    // `choupo.focus.<unit>` (latest pop-out wins).  Deliberately NOT
    // consumed -- the tab is a real tab and must survive F5.
    //  A STEP TAB (?step=<key>&id=<step>, DEV.md 4c C172 slice 3b): the case
    //  and its properties run, stashed by the parent (ui/stepTab.ts), opened
    //  as a finished run so the step's page draws without a re-run.  Gone ->
    //  the tab's own refusal (ui/StepTab.tsx), never the welcome screen.
    // `&step=` alone is an EduTool chapter address (C113): a workflow step tab also carries `&id=`.
    const stepStashKey = q.has("id") ? q.get("step") : null;
    if (stepStashKey) {
      try {
        const raw = window.localStorage.getItem(stepStashKey);
        if (raw) {
          const st = JSON.parse(raw) as { caseName: string; files: CaseFiles; result: RunResult | null };
          return { name: st.caseName, files: st.files, ...(st.result ? { inherited: st.result } : {}) };
        }
      } catch { /* corrupt stash -> the tab refuses */ }
      return { ...BLANK_CASE };
    }
    const focusStashKey = q.get("focus");
    if (focusStashKey) {
      // GC the legacy one-shot keys (`choupo.focus.<unit>.<timestampMs>`)
      // older builds wrote-and-forgot.
      try {
        const ls = window.localStorage;
        if (typeof ls.length === "number" && typeof ls.key === "function") {
          for (let i = ls.length - 1; i >= 0; i--) {
            const k = ls.key(i);
            if (k && /^choupo\.focus\..+\.\d+$/.test(k)) ls.removeItem(k);
          }
        }
      } catch { /* storage blocked -- GC is best-effort */ }
      try {
        const raw = window.localStorage.getItem(focusStashKey);
        if (raw) {
          const { displayName, files } = JSON.parse(raw) as { displayName: string; files: CaseFiles };
          return { name: displayName, files };
        }
      } catch { /* corrupt stash -> expired below */ }
      return { ...BLANK_CASE, expired: "focus" };
    }
    const param = q.get("case");
    if (param) {
      const resolved = resolveCaseName(param);
      if (resolved.status === "ambiguous")
        return { ...BLANK_CASE, ambiguous: { name: param, candidates: resolved.candidates } };
      // A BARE name that resolves to one case opens it under its full name,
      // and the address bar is corrected so a copied link is the full one.
      const full = resolved.status === "found" ? resolved.name : param;
      if (full !== param && canonicalCaseName(param) === param) {
        try {
          q.set("case", full);
          history.replaceState(history.state, "", `${window.location.pathname}?${q.toString()}${window.location.hash}`);
        } catch { /* history blocked -- the case still opens */ }
      }
      let t = tutorialByName(full);
      // A FORMER name (tutorials/ALIASES, DEV.md 4c C68) resolves to the
      // renamed case; the address bar is corrected to the canonical name, so
      // a link copied from this tab is never the old one again.
      const canon = canonicalCaseName(param);
      if (t && canon !== param) {
        try {
          q.set("case", canon);
          history.replaceState(history.state, "", `${window.location.pathname}?${q.toString()}${window.location.hash}`);
        } catch { /* history blocked -- the case still opens under its canonical name */ }
      }
      if (t) {
        // Make the drilled sub-case RUNNABLE: freeze its boundary inlets as
        // per-stream 0/ state files (extraFiles) so Run re-solves with the
        // parent's inputs instead of hitting unfed boundary inlets and
        // producing nothing.  Stream state never enters the flowsheet dict
        // (the engine refuses a streams{} block); a 0/ state the sub-case
        // already carries for a name always wins.
        // A PROJECTED 0/ (the parent's seed, copied in by the registry) yields
        // to the drill's state; an AUTHORED one wins (drillSeed.applyDrillFeeds,
        // C50 -- the converter's feed went from 151 bar to the plant's 8 bar
        // recycle guess on Run).
        const projected = new Set(t.projectedZero ?? []);
        const withFeeds = (files: CaseFiles, defs: Record<string, unknown>): CaseFiles =>
          applyDrillFeeds(files, defs, projected);
        // (a) the explicit stash from the drill (STABLE key -> survives F5).
        const feedsKey = q.get("feeds");
        if (feedsKey) {
          try {
            const raw = window.localStorage.getItem(feedsKey);
            if (raw) t = { ...t, files: withFeeds(t.files, JSON.parse(raw) as Record<string, unknown>) };
          } catch { /* corrupt / blocked stash -- open unfed */ }
        }
        // Drill-in result inheritance: the parent tab sliced its finished
        // RunResult to this sub-case's scope and stashed it under the `inherit`
        // key (FlowCanvas.openInNewWindow).  Open WITH the parent's converged
        // numbers; and (b) DERIVE the frozen feeds from the inherited FEED
        // streams too, so a tab opened before the stash mechanism existed still
        // runs.  Consumed (one-shot) so a plain F5 re-derives from the stash.
        const inheritKey = q.get("inherit");
        if (inheritKey) {
          try {
            const raw = window.localStorage.getItem(inheritKey);
            if (raw) {
              window.localStorage.removeItem(inheritKey);
              const inherited = JSON.parse(raw) as RunResult;
              const defs: Record<string, unknown> = {};
              for (const s of inherited.streams)
                if (s.role === "feed")
                  defs[s.name] = { F: s.F, T: s.T, P: s.P, molarComposition: s.composition ?? {} };
              return { ...t, files: withFeeds(t.files, defs), inherited };
            }
          } catch { /* corrupt / blocked stash -- open unrun */ }
        }
        return t;
      }
    }
  }
  // No deep-link: start BLANK (decided 2026-06-03).  We deliberately do NOT
  // auto-reopen the last case -- that surprised the user (the GUI "jumped" into
  // a case on launch).  The last case is preserved in the session and offered
  // in File -> "Reopen last…" so reopening is a deliberate click.
  return BLANK_CASE;
}

// Boot the glass-box INTRO on-ramp: `?case=<id>&intro=1`.
//
// The intro is a NEWCOMER on-ramp, shown for the hub's "New here? Start with
// one of these" cards and for nothing else.  Those cards used to call
// `loadTutorial(id, { intro: true })` in the same tab; since 2026-08-17 they
// OPEN A TAB (docs/design/one-tab-one-thing.md), and a tab cannot be handed a
// call argument -- so the on-ramp travels in the address, which is where a
// tab's whole identity has to live.  Every other way of opening a case
// (Open Tutorial, Reopen, reload, drill-in) carries no `intro` and goes
// straight to the case, exactly as before.
function bootShowIntro(): boolean {
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search);
  return q.has("case") && q.get("intro") === "1";
}

// Boot workspace: the landing deep-links the Property Explorer via
// `?workspace=explore` (a frictionless "try it" CTA).  The explorer is
// standalone, so it opens with no case loaded.
//
// ONE SCREEN SINCE 2026-10-21 (DEV.md 4c C116).  The catalogue and the
// property surfaces are two VIEWS of the one Explore tab; the view is the
// screen's own reading of `view=` (explore/selectionLink.ts):
//
//     ?workspace=explore                       -> Explore, the catalogue view
//     ?workspace=explore&components=…          -> Explore, the surfaces view
//     ?workspace=explore&view=catalogue|surfaces -> the view named
//     ?workspace=properties | compounds        -> REDIRECTED to the above
//
// An address that NAMES COMPONENTS is asking to plot them, which is why the
// set alone selects the surfaces when no view is named.
function bootWorkspace(): WorkspaceKey | null {
  if (typeof window === "undefined") return null;
  //  ONE URL WORD PER SCREEN (2026-09-14).  The decision lives in
  //  state/workspaceUrl.ts, pure and tested; this only applies it.  A legacy
  //  spelling (`?workspace=explore&components=…`, the first build's address
  //  for the plots) is honoured AND the bar is rewritten to the canonical
  //  word, so the link a student copies out names the screen it shows.
  //  replaceState, never pushState: a translation is not a navigation.
  const { key, canonical } = resolveWorkspaceSearch(window.location.search);
  if (canonical && typeof window.history?.replaceState === "function") {
    try {
      const url = new URL(window.location.href);
      url.search = canonical;
      window.history.replaceState(window.history.state, "", url.toString());
    } catch { /* opaque URL / blocked history -- the screen is still right */ }
  }
  return key;
}

// The empty boot state: no case open.  `name === ""` is the blank sentinel the
// UI keys off (welcome canvas, disabled Run, "No case open" in the switcher).
// A minimal CaseFiles with no flowsheet/propsDict so every consumer that reads
// caseFiles.* stays undefined-safe.
export const BLANK_CASE: { name: string; files: CaseFiles } = {
  name: "",
  files: { controlDict: {}, thermoPackage: {}, rawFiles: {} },
};
export function hasCaseOpen(tutorialName: string): boolean {
  return tutorialName !== "";
}

const initial = bootCase();
// Preferences that used to ride the session blob are lifted to their own keys
// BEFORE the store reads any of them, so an existing browser boots with the
// folds its owner set rather than with the defaults.
migrateLegacySessionPrefs();
const bootSession = loadSession();

// Set while goBack/goForward re-apply a snapshot, so the nav-history subscriber
// below does NOT re-push (which would defeat back/forward).
let navigating = false;

export const useStore = create<AppState>((set, get) => ({
  tutorialName: initial.name,
  bootExpired: initial.expired ?? null,
  bootAmbiguous: initial.ambiguous ?? null,
  caseFiles: initial.files,
  pristineCaseFiles: initial.files,
  scratchEdits: {},
  navStack: [{ name: initial.name, files: initial.files }],
  navPos: 0,
  showIntro: bootShowIntro(),
  selectedNodeId: null,
  // A drilled-in tab may boot WITH the parent run's sliced result (see
  // bootCase): stored exactly as a finished run would be -- status "done",
  // the result, and its one-line "[inherit] ..." note as the log -- so the
  // canvas / streams / cards light up without a re-run.  Running the
  // sub-case overrides all of it via the normal startRun/finishRun path.
  runStatus: initial.inherited ? initial.inherited.status : "idle",
  runLog: initial.inherited?.log ?? "",
  runProgress: IDLE_RUN_PROGRESS,
  runReplay: null, replayCursor: null,
  setReplayCursor: (i) => set({ replayCursor: i }),
  runResult: initial.inherited ?? null,
  runInputs: null,
  propsRunResult: null,
  propsRunInputs: null,
  propsRunAt: 0,
  flowsheetRunAt: initial.inherited && initial.files.flowsheet ? 1 : 0,
  // The card's fold comes from the READER's key, not from the session — so a
  // `?case=` tab (every opened case, since ONE TAB ONE THING) gets it too.
  panels: { property: !loadPanelCollapsed(PANELS.selectionCard) },
  // Workspace restore: the deep-link (?workspace=explore, the landing CTA) wins.
  // Otherwise restore the session's workspace -- EXCEPT a stale `explore` (or
  // `methods` -- also standalone) on a BLANK boot, which would hijack the
  // WelcomeScreen via the standalone-workspace branch (a standalone workspace
  // must come from the deep-link or a click, not a restored session). Other
  // restored workspaces are harmless on no case (not rendered until a case
  // opens).
  activeWorkspace:
    bootWorkspace()
    ?? (initial.name === ""
        && (bootSession?.activeWorkspace === "explore"
            //  the retired catalogue key, as a session written before C116
            //  stored it
            || (bootSession?.activeWorkspace as string | undefined) === "compounds"
            || bootSession?.activeWorkspace === "methods")
          ? null
          // A result view (plots/reports/streams/variables/log/pinch) needs a
          // run -- opening a case must land on the FLOWSHEET, never a stale or
          // empty result view restored from the last session.  Only a run-free
          // workspace (props/explore/methods/case) is restored; otherwise
          // null = Flowsheet.
          : RESULT_WORKSPACES
              .includes(bootSession?.activeWorkspace as WorkspaceKey)
              ? null
              : (bootSession?.activeWorkspace as string | undefined) === "compounds"
                ? "explore"
                : bootSession?.activeWorkspace ?? null),
  displayPrefs: loadStoredPrefs(),

  setDisplayPrefs: (patch) =>
    set((s) => {
      const next = {...s.displayPrefs,...patch };
      persistPrefs(next);
      setDisplaySigFigs(next.sigFigs);
      return { displayPrefs: next };
    }),

  // --- Navigation (browser-style) ------------------------------------------
  goBack: () =>
    set((s) => {
      if (s.navPos <= 0) return {};
      const t = s.navStack[s.navPos - 1]!;
      navigating = true;
      return {
        navPos: s.navPos - 1,
        tutorialName: t.name, caseFiles: t.files, pristineCaseFiles: t.files,
        showIntro: false,
        selectedNodeId: null, runStatus: "idle", runLog: "", runResult: null, propsRunResult: null, propsRunInputs: null,
      scratchEdits: {},
      };
    }),
  goForward: () =>
    set((s) => {
      if (s.navPos >= s.navStack.length - 1) return {};
      const t = s.navStack[s.navPos + 1]!;
      navigating = true;
      return {
        navPos: s.navPos + 1,
        tutorialName: t.name, caseFiles: t.files, pristineCaseFiles: t.files,
        showIntro: false,
        selectedNodeId: null, runStatus: "idle", runLog: "", runResult: null, propsRunResult: null, propsRunInputs: null,
      scratchEdits: {},
      };
    }),
  goHome: () =>
    set(() => ({
      tutorialName: BLANK_CASE.name, caseFiles: BLANK_CASE.files,
      pristineCaseFiles: BLANK_CASE.files,
      showIntro: false,
      selectedNodeId: null, runStatus: "idle", runLog: "", runResult: null, propsRunResult: null, propsRunInputs: null,
      scratchEdits: {},
      activeWorkspace: null,
    })),
  dismissIntro: () => {
    set(() => ({ showIntro: false }));
    // Entering the flowsheet from the intro is its OWN browser-history step, so
    // the browser's Back returns to the intro (not all the way to the welcome).
    // Same navPos (same case) -- only the `intro` flag differs.
    if (typeof history !== "undefined" && !isolatedTab()) {
      try { history.pushState({ pos: get().navPos, intro: false }, ""); } catch { /* */ }
    }
  },

  loadTutorial: (name, opts) =>
    set(() => {
      const t = tutorialByName(name);
      if (!t) return {};
      return {
        tutorialName: t.name,
        caseFiles: t.files,
        pristineCaseFiles: t.files,
        // The glass-box intro is a NEWCOMER on-ramp only -- shown when a student
        // clicks a "New here? Start with one of these" card on the welcome
        // screen (opts.intro).  Opening a case any other way (Open Tutorial,
        // Reopen, reload, drill-in) goes straight to the case.
        showIntro: opts?.intro ?? false,
        selectedNodeId: null,
        runStatus: "idle",
        runLog: "",
        runResult: null, propsRunResult: null, propsRunInputs: null,
        propsRunAt: 0,
        flowsheetRunAt: 0,
      };
    }),

  // External case: anything loaded from the user's local filesystem
  // via "File / Open Case... / Browse local folder...".  Display name
  // is prefixed with "external:" so the TopBar and the rest of the UI
  // can distinguish it from bundled tutorials.
  loadExternalCase: (displayName, files) =>
    set(() => ({
      tutorialName: `external:${displayName}`,
      caseFiles: files,
      pristineCaseFiles: files,
      scratchEdits: {},
      showIntro: false, // a user's own case -> straight in, no intro
      selectedNodeId: null,
      runStatus: "idle",
      runLog: "",
      runResult: null, propsRunResult: null, propsRunInputs: null,
      propsRunAt: 0,
      flowsheetRunAt: 0,
    })),

  loadLocalCase: (dir, files) =>
    set(() => ({
      tutorialName: `local:${dir}`,
      caseFiles: files,
      pristineCaseFiles: files,
      scratchEdits: {},
      showIntro: false, // a user's own case -> straight in, no intro
      selectedNodeId: null,
      runStatus: "idle",
      runLog: "",
      runResult: null, propsRunResult: null, propsRunInputs: null,
      propsRunAt: 0,
      flowsheetRunAt: 0,
    })),

  // Live-reload: the file on disk changed (the agent edited it), so any tinkered
  // overlay is stale -- drop it so the box can't show edits over a file that
  // moved underneath them.
  refreshLocalCaseFiles: (files) =>
    set(() => ({ caseFiles: files, pristineCaseFiles: files, scratchEdits: {} })),

  applyCaseFiles: (files) => set(() => ({ caseFiles: files })),
  generated0: {},
  markGenerated0: (files) => set((s) => ({ generated0: { ...s.generated0, ...files } })),

  setOperationScalar: (unitName, key, value) =>
    set((s) => {
      const fs = s.caseFiles.flowsheet as { units?: unknown } | undefined;
      if (!fs || !Array.isArray(fs.units)) return {};
      // Immutable update: clone JUST the touched unit + its operation.
      // The flowsheet is loosely typed as JsonDict; we narrow to the
      // shape the unit-op factory speaks and cast back on the way out.
      const oldUnits = fs.units as Array<{ [k: string]: unknown }>;
      const idx = oldUnits.findIndex(
        (u) => u && (u as { name?: unknown }).name === unitName,
      );
      if (idx < 0) return {};
      const oldUnit = oldUnits[idx]!;
      const oldOperation =
        (oldUnit.operation as { [k: string]: unknown } | undefined) ?? {};
      const newOperation = {...oldOperation, [key]: value };
      const newUnit = {...oldUnit, operation: newOperation };
      const newUnits = [...oldUnits];
      newUnits[idx] = newUnit;
      // Cast back through JsonDict at the boundary --- the field is
      // recursive JsonValue inside CaseFiles.
      const newFlowsheet = {
...(fs as Record<string, unknown>),
        units: newUnits,
      } as JsonDict;
      return {
        caseFiles: {...s.caseFiles, flowsheet: newFlowsheet },
      };
    }),

  hasEdits: () => {
    const s = get();
    // Cheap structural comparison: a JSON-stringify diff is enough for the
    // current edit surface (numbers / strings inside operation blocks).
    // Heavy edits would deserve a deeper diff, but the typical pattern is
    // 1-3 changed scalars.
    return JSON.stringify(s.caseFiles) !== JSON.stringify(s.pristineCaseFiles);
  },

  discardEdits: () =>
    set((s) => ({
      caseFiles: s.pristineCaseFiles,
    })),

  setScratch: (path, edit) =>
    set((s) => {
      // A value tinkered back to its on-disk original is no edit at all --
      // drop it so the badge count + amber state stay honest.
      if (edit.value === edit.from) {
        if (!(path in s.scratchEdits)) return {};
        const next = { ...s.scratchEdits };
        delete next[path];
        return { scratchEdits: next };
      }
      return { scratchEdits: { ...s.scratchEdits, [path]: edit } };
    }),
  clearScratch: (path) =>
    set((s) => {
      if (!(path in s.scratchEdits)) return {};
      const next = { ...s.scratchEdits };
      delete next[path];
      return { scratchEdits: next };
    }),
  clearAllScratch: () => set({ scratchEdits: {} }),

  selectNode: (id) => set({ selectedNodeId: id }),

  scrubIdx: null,
  setScrubIdx: (idx) => set({ scrubIdx: idx }),

  // Every toggle below WRITES ITS PREFERENCE AT THE POINT OF THE TOGGLE, not
  // through a subscriber that mirrors the state afterwards.  The subscriber
  // pattern is right for the session (one blob, one snapshot of a tab); a
  // preference is one key with one writer, and routing it through a mirror
  // would put its value in two places again.
  togglePanel: (key) =>
    set((s) => {
      const next = !s.panels[key];
      if (key === "property") savePanelCollapsed(PANELS.selectionCard, !next);
      return { panels: {...s.panels, [key]: next } };
    }),

  toggleWorkspace: (key) =>
    set((s) => ({
      activeWorkspace: s.activeWorkspace === key ? null : key,
      // Clear selection when entering a new workspace so the right-side
      // detail panel isn't pre-filled with a stale node from the previous
      // view.  Reopening the same workspace keeps selection.
      selectedNodeId: s.activeWorkspace === key ? s.selectedNodeId : null,
    })),

  setActiveWorkspace: (key) => set({ activeWorkspace: key }),

  caseFocus: null,
  caseModeFor: {},
  propsFocus: null,
  propsViewFor: {},
  setPropsView: (caseName, v) =>
    set((s) => {
      const cur = s.propsViewFor[caseName] ?? { selected: "", expanded: [] };
      return { propsViewFor: { ...s.propsViewFor, [caseName]: { ...cur, ...v } } };
    }),
  focusProps: (id) =>
    set((s) => ({
      caseModeFor: { ...s.caseModeFor, [s.tutorialName]: "props" }, activeWorkspace: null,
      propsFocus: { id, seq: (s.propsFocus?.seq ?? 0) + 1 },
    })),
  setCaseMode: (mode) =>
    set((s) => ({ caseModeFor: { ...s.caseModeFor, [s.tutorialName]: mode }, activeWorkspace: null })),
  openCaseAt: (path, line, endLine) =>
    set((s) => ({
      activeWorkspace: "case",
      caseFocus: { path, line, endLine, seq: (s.caseFocus?.seq ?? 0) + 1 },
    })),

  agentOpen: bootSession?.agentOpen ?? false,
  toggleAgent: () => set((s) => ({ agentOpen: !s.agentOpen })),
  agentDocked: readFlag(PREF_KEYS.bottomDockDocked, true),
  toggleAgentDock: () =>
    set((s) => {
      const next = !s.agentDocked;
      writeFlag(PREF_KEYS.bottomDockDocked, next);
      return { agentDocked: next };
    }),
  agentCollapsed: loadPanelCollapsed(PANELS.bottomDock),
  toggleAgentCollapsed: () =>
    set((s) => {
      const next = !s.agentCollapsed;
      savePanelCollapsed(PANELS.bottomDock, next);
      return { agentCollapsed: next };
    }),
  agentHeight: loadPanelSize(PANELS.bottomDock),
  // The drag is bounded twice, and the two bounds are different questions: the
  // PREFERENCE's range (clampSize, from the panel's spec) is what gets stored,
  // while the window it is being dragged in is a fit, not a choice — so a
  // height set on a tall screen is not destroyed by one session on a short one.
  setAgentHeight: (px) => {
    const wanted = clampSize(px, PANELS.bottomDock.size);
    savePanelSize(PANELS.bottomDock, wanted);
    // 80 px is the room the header and a usable sliver of canvas need above the
    // dock; the FIT itself is the registry's one rule, not a second copy here.
    const room = typeof window !== "undefined" ? window.innerHeight - 80 : 0;
    set({ agentHeight: fitToViewport(wanted, room, PANELS.bottomDock.size) });
  },

  // KEEP the last converged results visible while a new run is in flight: the
  // "running" status is the in-progress signal, and finishRun REPLACES the
  // result when the solve lands.  Nulling it here flashed the flowsheet empty on
  // every Run and, if the solve then failed, discarded a good solution outright.
  // Reset (resetRun) is the explicit way to clear.
  startRun: () => set({ runStatus: "running", runLog: "", scrubIdx: null,
                         runProgress: IDLE_RUN_PROGRESS, runReplay: null, replayCursor: null }),
  appendLog: (chunk) => set((s) => ({ runLog: s.runLog + chunk,
                                      runProgress: progressOnChunk(s.runProgress, chunk, Date.now()) })),
  finishRun: (result, inputs) => set((s) => ({ runStatus: result.status, runResult: result,
                                      runInputs: inputs ?? null,
                                      runReplay: replayDataOf(s.runProgress), replayCursor: null,
                                      runProgress: IDLE_RUN_PROGRESS })),
  markPropsRun: () =>
    set((s) => ({ propsRunAt: Math.max(s.propsRunAt, s.flowsheetRunAt) + 1 })),
  markFlowsheetRun: () =>
    set((s) => ({ flowsheetRunAt: Math.max(s.propsRunAt, s.flowsheetRunAt) + 1 })),
  finishPropsRun: (result, inputs) => set({ runStatus: result.status, propsRunResult: result,
                                             propsRunInputs: inputs ?? null,
                                             runProgress: IDLE_RUN_PROGRESS }),
  carryRunWrites: (result) => {
    const s = get();
    const declared = declaredCaseWrites(s.caseFiles.propsDict);
    const { files, notes } = carryCaseWrites(s.caseFiles, declared, result.caseWrites);
    const lines = caseWriteLogLines(notes);
    //  A file the run wrote at a path no op declares is not carried, and is
    //  NAMED rather than dropped in silence.
    for (const p of Object.keys(result.caseWrites ?? {}))
      if (!declared.some((w) => w.path === p))
        lines.push(`[case] ${p}: written by the run at a path no operation declares -- NOT carried into the case`);
    if (files !== s.caseFiles || lines.length > 0)
      set((st) => ({ caseFiles: files,
                     runLog: lines.length ? st.runLog + "\n" + lines.join("\n") + "\n" : st.runLog }));
    return notes;
  },
  failRun: () => set({ runStatus: "error", runProgress: IDLE_RUN_PROGRESS }),
  resetRun: () => set({ runReplay: null, replayCursor: null, runStatus: "idle", runLog: "", runResult: null, propsRunResult: null, propsRunInputs: null,
                        runProgress: IDLE_RUN_PROGRESS }),

  plotsViewHint: null,
  adapterKind: null,
  setAdapterKind: (k) => set({ adapterKind: k }),
  setPlotsViewHint: (h) => set({ plotsViewHint: h }),
}));

// Persist THIS TAB'S SESSION (case + active workspace + whether the console is
// open) whenever it changes, so the next boot reopens what was open.  Skipped
// entirely in a pop-out / deep-link tab (?case= / ?focus= / ?internals=) so it
// never clobbers the hub's session.
//
// It no longer carries the folds: writing them here would give each of them a
// second home, and the isolated-tab guard above would then keep switching them
// off in exactly the tabs a student spends their day in.  They are written at
// their toggles, into their own keys, in every tab.
if (typeof window !== "undefined" && !isolatedTab()) {
  let prevKey = "";
  useStore.subscribe((s) => {
    const blob: PersistedSession = {
      // Blank (no case open) preserves the previously-saved ref so "Reopen
      // last…" still works -- only a real case updates it.
      caseRef: hasCaseOpen(s.tutorialName)
        ? caseRefOf(s.tutorialName)
        : (loadSession()?.caseRef ?? null),
      activeWorkspace: s.activeWorkspace,
      agentOpen: s.agentOpen,
    };
    const key = JSON.stringify(blob);
    if (key !== prevKey) { prevKey = key; saveSession(blob); }
  });
}

// Nav-history recorder: push a snapshot whenever the OPEN CASE changes (not on
// run-status / live-reload churn).  A back/forward re-apply sets `navigating` so
// it is not re-pushed.  The follow-up setState here only touches navStack/navPos
// (tutorialName unchanged), so the guard below prevents an infinite loop.
{
  let navPrevName = initial.name;
  useStore.subscribe((s) => {
    if (s.tutorialName === navPrevName) return; // not a case change
    navPrevName = s.tutorialName;
    if (navigating) { navigating = false; return; } // back/forward -> don't push
    const stack = s.navStack.slice(0, s.navPos + 1);
    stack.push({ name: s.tutorialName, files: s.caseFiles });
    useStore.setState({ navStack: stack, navPos: stack.length - 1 });
    // Mirror into the browser history so Firefox's OWN back/forward arrows
    // (the muscle-memory ones, top-left) navigate the app.
    if (typeof history !== "undefined" && !isolatedTab()) {
      try { history.pushState({ pos: stack.length - 1, intro: s.showIntro }, ""); } catch { /* */ }
    }
  });
  // Native back/forward -> apply the snapshot at the history entry's position.
  if (typeof window !== "undefined" && typeof window.addEventListener === "function" && !isolatedTab()) {
    window.addEventListener("popstate", (e) => {
      // A concept jump's entry (EduTools, C746) is not a case snapshot: the
      // registry consumes it and the case navigator's position stays as it was.
      if (handleConceptPopstate(e.state)) return;
      const pos = e.state && typeof (e.state as { pos?: unknown }).pos === "number"
        ? (e.state as { pos: number }).pos : 0;
      const s = useStore.getState();
      const t = s.navStack[pos];
      if (!t) return; // history points outside this session's stack (after reload)
      navigating = true;
      useStore.setState({
        navPos: pos,
        tutorialName: t.name, caseFiles: t.files, pristineCaseFiles: t.files,
        // Restore the intro/flowsheet step recorded in this history entry, so
        // Back from the flowsheet returns to the tutorial's intro page.
        showIntro: (e.state as { intro?: boolean } | null)?.intro === true,
        selectedNodeId: null, runStatus: "idle", runLog: "", runResult: null, propsRunResult: null, propsRunInputs: null,
      scratchEdits: {},
      });
    });
  }
}

// Async half of session restore: a local case must be re-fetched from the
// bridge by its absolute path (the build-time glob cannot see it).  Called once
// on app mount.  If the bridge is down or the case was deleted, we silently
// stay on the default -- restore is a convenience, never a hard failure.
// The display label of the last-opened case (for File -> "Reopen last…"), or
// null if there is none / it is not reopenable (an "external:" clipboard case
// has no disk home).  Just the leaf name -- short enough for a menu item.
export function lastCaseLabel(): string | null {
  const ref = loadSession()?.caseRef;
  if (!ref) return null;
  if (ref.kind === "tutorial") return ref.name.split("/").pop() || ref.name;
  return ref.dir.split("/").pop() || ref.dir;
}

/** The last case's TUTORIAL id, or null when there is none or it is a case on
 *  the student's own disk.
 *
 *  It exists for ONE TAB, ONE THING (docs/design/one-tab-one-thing.md): the
 *  hub opens the recent case in a NEW tab, and a tab needs an ADDRESS.  A
 *  tutorial has one (`?case=<id>`, read by bootCase above); a `local:<dir>`
 *  case has none, because there is no boot path that re-fetches a directory
 *  through the bridge.  So this answers the question the caller actually has
 *  — "can this be opened as a tab?" — instead of handing back a name the
 *  caller would have to guess the kind of.  Returning null is not a failure:
 *  it routes the caller to `reopenLastCase()`, which opens it here. */
export function lastCaseTutorialName(): string | null {
  const ref = loadSession()?.caseRef;
  return ref && ref.kind === "tutorial" ? ref.name : null;
}

// Reopen the last case saved in the session: a tutorial by id (synchronous), or
// a local case re-fetched from the bridge by its path (async).  No-op if there
// is none.  This is the DELIBERATE reopen behind the File menu, replacing the
// old auto-restore-on-boot (which surprised the user by jumping into a case).
export async function reopenLastCase(): Promise<void> {
  if (typeof window === "undefined" || isolatedTab()) return;
  const ref = loadSession()?.caseRef;
  if (!ref) return;
  if (ref.kind === "tutorial") {
    useStore.getState().loadTutorial(ref.name);
    return;
  }
  if (useStore.getState().tutorialName === `local:${ref.dir}`) return;
  try {
    const { caseFiles } = await readCaseAt(ref.dir);
    useStore.getState().loadLocalCase(ref.dir, caseFiles);
  } catch { /* bridge down / case gone -> stay blank, no nag */ }
}

// --- Hot reload: when any tutorial dict file under tutorials/ changes,
// Vite re-evaluates../cases/tutorials.js; this accept handler then
// re-loads whatever case is currently selected so the canvas, property
// panel, and operation schemas all reflect the new dict text.
if (import.meta.hot) {
  import.meta.hot.accept("../cases/tutorials.js", (next) => {
    if (!next) return;
    const cur = useStore.getState().tutorialName;
    const lookup = (next as unknown as {
      tutorialByName: typeof tutorialByName;
    }).tutorialByName;
    const fresh = lookup(cur);
    if (fresh) {
      useStore.setState({
        tutorialName: fresh.name,
        caseFiles: fresh.files,
        pristineCaseFiles: fresh.files,
        scratchEdits: {},
        selectedNodeId: null,
        runStatus: "idle",
        runLog: "",
        runResult: null, propsRunResult: null, propsRunInputs: null,
      });
    }
  });
}

# Agent instructions for Choupo

This file is the entry-point for LLM / AI assistants that land in this
repository.  There are TWO audiences, with different docs.

## Are you helping a USER author a Choupo case?

(A student, an engineer, anyone composing a `flowsheetDict` /
`propsDict` for this simulator.)

Two questions, one path each (the site serves the same two documents at
https://www.choupo.org/llms.txt):

* **"Does Choupo do X?"** (a unit, a calculation, a check) → read
  **[`docs/ai/capabilities.md`](docs/ai/capabilities.md)**, the capability
  index: per concept it says what Choupo computes, what it only balances,
  what it only checks and what is missing, with a witness case by its full
  path.  A unit NAMED like a machine in a tutorial is not a model of it; the
  index says which is which.
* **"Design a process / write a case"** → read
  **[`docs/ai/brief.md`](docs/ai/brief.md)** first and all of it; it is the
  contract for a case and ends with an index of the task packs
  (`docs/ai/packs/`).

The reference files below are for lookups the brief or a pack points to.
`docs/ai/` is a reference library; do not load the whole directory when one
or two focused files answer the question.

| File | Read when |
|---|---|
| `capabilities.md` | A capability question: does Choupo do X, and how far (computes / balances / checks / missing). |
| `brief.md`        | A design task: the contract for a case, then the task packs. |
| `start-here.md`   | The assistant's entry (tiers, stages, rules); `first-run.md` holds the first run of a checkout. |
| `overview.md`     | What Choupo is, the 5 binaries, and the governing contracts. |
| `dict-syntax.md`  | Before writing any dict.  Dict syntax, units, `$variables`. |
| `case-layout.md`  | When organising the directory tree (`system/`, `constant/`, `.cho`). |
| `thermo.md`       | When composing `constant/thermoPhysPropDict` (components + γ-φ models). |
| `unit-ops.md`     | The catalogue.  Per unit op: required + optional fields, an example. |
| `components.md`   | The shipped component / material / membrane / Henry inventory. |
| `curation-protocol.md` | When a compound LACKS data a model needs.  Build the case WITH the student: read the gap report, advise, offer bounded choices, invoke deterministic estimators, NEVER invent numbers. |
| `validating-against-data.md` | How to bring MEASURED data into a case (`bin/choupo-thermoml`, case-local records, what may be redistributed) and how to diagnose WHICH declaration a disagreement belongs to -- pure component, mixing rule, or the model itself.  Read before claiming a model is adequate. |
| `patterns.md`     | Recipes (recycle, sweep, DesignSpec, FitParameters, batch recipe,...). |
| `pitfalls.md`     | Common mistakes -- read before answering a question that smells like one. |
| `gui-credo.md`    | Before proposing any GUI change.  Single source of truth for Choupo GUI design: identity, founding principles, deliberate adaptations vs ParaView, consolidated patterns, anti-patterns, vocabulary, roadmap.  Replaces the older `gui-mental-model.md`. |

For one-shot bundling use `bin/llmctx`, but prefer selecting only the files
needed for the task:

```sh
bin/llmctx --core         # the case-AUTHORING subset, ~245 kB -- start here
bin/llmctx                # ALL docs/ai/*.md in reading order, ~495 kB
bin/llmctx > ctx.md       # save -> paste -> ask your question
```

**The whole kit does not fit a 128k-token context window** and fills much of
a 200k one, leaving the rest to hold the conversation, the case being written
and every iteration of it.  `--core` drops the two reference documents an
assistant looks things up in rather than reads (`schemas-reference`,
`components` -- 37 % of the kit between them) plus the curation, doctrine and
extension docs, and names in its own banner what it left out so the assistant
can ASK for a document instead of guessing its content.  Both sizes above are
printed, measured, whenever the script runs; neither is asserted anywhere.

## Are you editing the project's source code?

(Adding a unit op, refactoring, fixing a bug, writing a new tutorial,
working on the simulator itself.)

→ Read **`CLAUDE.md`** at the repo root.  That file documents the
architecture, conventions, version history (→), the
property axioms, the licensing position, the decisions already made
(do not relitigate), and the "things to never do".  Long but
authoritative.

`CLAUDE.md` is internal/developer-oriented; `docs/ai/` is
user-facing.  Don't confuse them.

## Quick orientation either way

- **Licence:** GPL-3.0-or-later.  Copyright and attribution are defined in
  `AUTHORS`, `NOTICE`, and the file headers.
- **Stack:** C++17 + GNU make for the engine; Vite + React + Mantine +
  Plotly + React Flow for the GUI; Emscripten for the WASM build.
  Zero external C++ deps (Newton / Gauss / RK4 / Nelder-Mead are
  hand-rolled).
- **5 binaries** (one per problem class):
  - `choupoSolve` -- steady-state simulation, `F(x) = 0`.
  - `choupoBatch` -- batch / time-dependent, recipe-driven.
  - `choupoSemiContinuous` -- transient flowsheet, NO control loop (start-up,
    disturbance, fed-batch, feed & bleed); `application choupoSemiContinuous;`.
  - `choupoCtrl`  -- dynamic continuous + control loops.
  - `choupoProps` -- property evaluations + LM regression.
- **Cases are plain-text dicts on disk**.  The GUI is a
  runner + visualiser, **not** a case editor (the LLM is the case
  authoring tool now -- this is the workflow Choupo is designed for).
- **Run a case from the CLI:**
  ```sh
./choupoSolve tutorials/steady/flash/flash01_benzene_toluene
  ```
- **Run a case in the GUI:** `cd gui && npm run dev`, open in browser,
  File → Open Tutorial.

When a user asks you to compose a case from scratch, read `docs/ai/brief.md` first and all of it, then
only the packs it names (`docs/ai/packs/`); the files in the table above are lookups.  Always cite the file you used.

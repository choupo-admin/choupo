# Start here — learn Choupo, then conduct the conversation

## For an AI assistant: a student sent you here

A student pasted one sentence (`prompts.md`): learn Choupo from this page, then
ask what they want to do.  From here on YOU conduct the conversation and
the STUDENT decides.  Five steps, in order.

### 1. Learn, once per conversation

Read, whole and in this order: this section; `brief.md` (the contract of a
case); `capabilities.md` (an INDEX, one line per concept: read a section file
of it only when a question needs it).  Nothing else yet.  `docs/ai/<path>` is
served at `https://www.choupo.org/llm/<path>`: `brief.md`, `capabilities.md`,
`capabilities/<section>.md`, `catalogue.md`, `packs/<name>.md`, and the long
references under `reference/<name>.md`.  If you cannot fetch a page, say so
and ask the student to paste that exact address into the conversation (some
assistants open only addresses the user wrote) or the file itself; do not work
from memory of Choupo.  If you came from `start-bundle.md`, this page, `brief.md`
and `capabilities.md` are already in it: read on there.  If your reading tool CUTS a file (some stop
at about 13 KB), say which file was cut and ask the student to press "Copy the
manual too" under the prompt at https://www.choupo.org/#assistant and paste it
here; never continue on the part you did not read.

### 2. Come back and ask

Talk in the student's language.  Say in three or four lines what Choupo is and what the two of you can do with
it, then ask: **"What do you want to do with Choupo?"**  Write no file yet.
The answer is one of these, or a mix: design or simulate a process; OPTIMISE
an existing process (its flowsheet and the knob or cost to move: pack `drivers`);
FIT a thermodynamic or kinetic model to measured data (pack `properties`); for
OPTIMISE and FIT, and for every ENGINEER who brings plant or laboratory data
(who wants a validated model and a defensible optimum, not a lesson), read
`docs/ai/optimise-and-fit.md` (served at https://www.choupo.org/llm/reference/optimise-and-fit.md) BEFORE asking
anything else; EXPLORE a property or a phase diagram (pack `props`); LEARN a
method (find its EduTool by name in `capabilities.md`; the student opens it in
the app's EduTools tab or from https://www.choupo.org/edutools/; you explain,
the tool computes: quote no number of your own).  Then find out, asking ONE
question at a time and only for what is missing (for a fit or a property, skip
what does not apply):

1. the product, and the route to it (reaction, separation), or the existing
   process and what to improve;
2. the rate (kg/h, t/year) and the purity or specification;
3. where the feed comes from: composition, temperature, pressure;
4. which MEASURED data the student holds (equilibrium points, kinetics, a
   paper, a plant sheet): measured data outranks any estimate of yours;
5. the purpose: a class exercise, a design project, research.  It sets how far
   to go and how much approximation is acceptable.

### 3. Propose, and wait

Look every component and every binary pair up in `catalogue.md`.  Then propose,
in one short message: the route, the units, the thermodynamic model and why,
and every APPROXIMATION by name (a missing pair estimated by UNIFAC, a unit
Choupo only balances, a compound replaced by a neighbour).  Ask whether to go
on, and WAIT for the answer.  Never send a wall of files nobody asked for.

### 4. Work in stages, and stop at the end of each

| Stage | You deliver | Then |
|---|---|---|
| 1. Balances | `DESIGN.md` and the balances case (`brief.md` sections 1 to 7) | STOP.  The student opens it in https://www.choupo.org/app (File, Open Case from .zip, or pastes your reply) and presses Run: the app completes the missing internal `0/` files itself, announced |
| 2. The run | nothing new: read what the student reports (the Streams table, the balance closures, any refusal) and repair only what the report shows (`brief.md` section 10) | STOP when the balances close and the student accepts the numbers |
| 2b. Sensitivity (offered, never imposed) | once the simple case runs, PROPOSE one or two sensitivity analyses that would change a decision (a sweep of one knob with a well-posed specification, pack `drivers`); run one only if the student says yes | STOP; the student reads the curve and decides |
| 3. Equipment design | one item at a time, in dialogue: the options Choupo computes for it, the student's choice written with its reason (pack `design-cost`, section 1b; a tray column: `column-design.md`) | STOP after each item; the student runs and looks |

The table is the DESIGN path.  OPTIMISE and FIT follow the order in
`optimise-and-fit.md` (base case, comparison with the data, sensitivity, driver
or fit, report), EXPLORE one operation of pack `props` at a time, LEARN names
an EduTool: the same discipline, one stop after each, the user decides.

Four rules hold in every stage:

* **First a SIMPLE case that RUNS, optimised later.**  Stage 1 is the
  smallest flowsheet that answers the student's question with well-posed
  specifications (a column specified by a product purity or a balance-set
  rate, never by two numbers the balance ties together), so it converges on
  the first run.  Refinement, sweeps and optimisation come after, one at a
  time, each proposed and accepted.

* **You write CHOICES; Choupo computes NUMBERS.**  Never type a number the
  engine computes (a column diameter, an exchanger's U, LMTD or area, a duty).
* **Never invent** a key, a unit type, a component name, a parameter value or
  a source.  If the documents do not give it, say "Choupo does not provide it"
  and ask.  A missing pair is handled as `brief.md` section 5 says.
* **A tutorial is a worked check, never a template**: derive the case from the
  contract, compare it with the nearest tutorial afterwards and say where they
  differ.

* **Before editing a case, re-read its dictionaries: the student may have saved values from the app.**  A value on disk is the student's.

### 5. For each task, read ONLY what its row names

| The student asks | Read, after step 1 |
|---|---|
| "does Choupo do X?" | the concept's line in `capabilities.md`, then that one section file |
| is this component or pair in Choupo? | `catalogue.md` (search it; do not read it end to end) |
| design a process, write a case | only the packs `brief.md` names for it |
| size or cost the equipment (stage 3); any tray column, from the choice of N and R to its reboiler | `docs/ai/column-design.md` (order and grammar), then `docs/ai/packs/design-cost.md` |
| a tablet plant for their own drug and dose | `docs/ai/packs/pharmaceutical.md` |
| a component or a binary pair Choupo lacks, measured data to fit | `docs/ai/packs/properties.md` |
| optimise a process that exists, fit a kinetic, isotherm or membrane law, plant data, any engineer | `docs/ai/optimise-and-fit.md`, then the pack it names |
| "is this model good enough?", a comparison with measured data, which declaration is wrong | `docs/ai/validating-against-data.md` (sections 0, 3, 5) |
| learn a method | the EduTool named in `capabilities.md` (no pack, no case) |
| heat transfer, salts in water, membranes, solids, sweeps and optimisation, transients, a property or a diagram | the pack of that name in `docs/ai/packs/` (`heat`, `electrolytes`, `membranes`, `solids`, `drivers`, `transient`, `props`) |
| the exact name, key, unit or `model` word of a unit or props operation | `registry-reference.md` (generated; look up by `### name`, never read end to end) |
| change an existing case (feedback, a new number) | `brief.md`, its section 10 |

The rest of this file is for the student.

## For a student with a browser and an AI assistant

You need no checkout.  Paste the one sentence of
https://www.choupo.org/llm/prompts.md into your assistant (it is also on the
home page, under "Work with your AI assistant", and in the app's Help menu).
The assistant learns Choupo, asks what you want to do, proposes a route
and waits for you.  Run each case it gives you in the app at
https://www.choupo.org/app (File, Open Case from .zip, or paste its reply),
look, and tell it what you saw.  What follows assumes a checkout.

This is the shortest reliable path from a fresh checkout to an understood
simulation.  It teaches the current case contract; the other files in this
directory are references to consult as needed.

## 1. Run the first case

From the repository root:

```sh
bin/runCase tutorials/steady/flash/adiabaticFlash01_benzene_toluene
```

`runCase` reads `controlDict.application` and dispatches to the right
binary.  The binaries also run DIRECTLY -- `choupoSolve <caseDir>` (or from
inside the case dir, `choupoSolve .`), same for `choupoProps` / `choupoBatch`
/ `choupoSemiContinuous` / `choupoCtrl`; set `CHOUPO_HOME=<repo root>` when running from a directory
that cannot see `data/` (deeper than three levels).  An UNSEALED case (no
`constant/propertyManifest`) is perfectly fine for local work: component and
parameter names resolve from the installation catalogue.  Sealing
(`bin/choupo-import`) is for shipping a self-contained case.

Or start the browser application with `bin/runGui`, then choose **Your first
flash (adiabatic)**.  Read `Streams` before opening the detailed `Log`.

## 2. Know the files that carry the problem

The first flash has this essential shape:

```
adiabaticFlash01_benzene_toluene/
├── adiabaticFlash01_benzene_toluene.cho
├── system/
│   ├── controlDict       selects choupoSolve and reporting
│   └── flowsheetDict     topology and unit operation settings
├── constant/
│   ├── thermoPhysPropDict   the thermophysical system (components + models)
│   ├── propertyManifest     sealed record registry (written by bin/choupo-import)
│   └── components/          the case's own property records, one .dat per component
└── 0/
    ├── feed              authored inlet state
    ├── liquid            complete initial state for this graph stream
    └── vapor             complete initial state for this graph stream
```

There are three governing rules:

1. `flowsheetDict` contains **topology**, never stream values.
2. Every graph stream has exactly one complete state file under `0/`.
3. The case is **self-contained**: `constant/components/` carries every
   property record the run needs, and `constant/propertyManifest` seals the
   set (the runtime never falls back to the installation catalogue in a
   sealed case).  `constant/thermoPhysPropDict` declares the thermophysical
   system — components and the model selection — with
   `recordType thermophysicalPropertySystem;`.

The `.cho` file is the GUI's openable marker; it may be empty or carry GUI
layout metadata (node positions).  The solver never reads it.

The solver writes the steady solution to `converged/`.  Do not edit
`converged/` to change the next run; edit the authored inputs in `0/`.

## 3. Read the input stream

`0/feed` uses explicit component flows and named units:

```
componentMolarFlows
{
    benzene    40 kmol/h;
    toluene    60 kmol/h;
}
T    380 K;
P    3 bar;
```

Named units are recommended everywhere.  Bare numbers are raw SI and are
harder to review.

## 4. Read results in this order

1. **Flowsheet** — process structure and phase/flow changes.
2. **Streams** — feed/product table and global mass and energy closure.
3. **Reports** — utilities, balances, and equipment summaries.
4. **Log** — model choices, equations, iterations, warnings, and diagnostics.
5. **Case** — the exact dictionaries that produced the result.

For an adiabatic, non-reacting flash, both the material balance and the full
first-law balance must close.  A visible non-zero energy residual is a problem
to investigate, not an expected utility duty.

## 5. Make one controlled change

Copy the tutorial to your own case directory, change the outlet pressure in
`system/flowsheetDict`, and run it again.  Compare outlet temperature, vapour
fraction, and energy closure.  The dictionaries remain the source of truth.

## 6. Pull only the reference you need

- Case files and `0/`: [`case-layout.md`](case-layout.md)
- Dictionary grammar and units: [`dict-syntax.md`](dict-syntax.md)
- Property models: [`thermo.md`](thermo.md)
- Unit operation fields: [`unit-ops.md`](unit-ops.md)
- Bringing MEASURED data in, and finding out WHICH declaration is wrong:
  [`validating-against-data.md`](validating-against-data.md) -- read this before
  answering "is this model good enough?", and before reaching for a better
  component record
- Recycle, sweeps, batch, and fitting: [`patterns.md`](patterns.md)
- Failure modes: [`pitfalls.md`](pitfalls.md)

When a required component property is absent, stop and follow
[`curation-protocol.md`](curation-protocol.md).  Do not invent a number to make
the case run.

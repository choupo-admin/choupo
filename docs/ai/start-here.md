# Start here — learn Choupo, then conduct the conversation

## For an AI assistant: a student sent you here

A student pasted one sentence (`prompts.md`): learn Choupo from this page, then
ask what they want to do.  From here on YOU conduct the conversation and
the STUDENT decides.  Five steps, in order.

### 1. Learn in tiers, once per conversation

THIS PAGE is enough to start: read it whole, then step 2 (say what Choupo is,
ask the student what they want).  Read the rest only when the moment comes:

| When | Read |
|---|---|
| before you WRITE THE FIRST FILE of a case | `brief.md`, whole (the contract of a case) |
| a "does Choupo do X?" question | `capabilities.md` (an INDEX, one line per concept), then ONE section file `capabilities/<section>.md` |
| a task needs more | only what its row in step 5 names |

`docs/ai/<path>` is served at `https://www.choupo.org/llm/<path>`: `brief.md`,
`capabilities.md`, `capabilities/<section>.md`, `catalogue.md` (an index of
`catalogue-<family>.md`), `edutools.md` (the EduTool catalogue: "I want to learn X"),
`packs/<name>.md`, and the long references under
`reference/<name>.md`.  Every file has a Copy button at
https://www.choupo.org/llm/ (its size beside it).  If you cannot fetch a page
(some assistants open only addresses the user wrote), ask ONCE for every
page the coming step needs, in this shape and nothing else: one sentence,
"Copy the block below and paste it back to me", then ONE code block holding
only the full GitHub addresses
(`https://github.com/choupo-admin/choupo/blob/main/docs/ai/<path>`: the one
form that opened in a test where the www.choupo.org and raw addresses did
not), one per line, no names, numbers or links around
them.  Students are confused by a list of files to find; one block to copy
back is one action.  A WITNESS case a row names (a path under `tutorials/`) is read at
`https://github.com/choupo-admin/choupo/blob/main/tutorials/<case>/system/<file>`
(`flowsheetDict`, `postDict`, `propsDict`, `outerDict`; also `constant/<file>`),
the same form; read its one dictionary to CHECK a block you wrote, never to copy
a case.  Do not work from memory of Choupo.  If your tool CUTS or refuses a file (some
stop at about 13 KB), say WHICH file and ask the student to press its Copy
button at https://www.choupo.org/llm/ and paste it here (a pasted message
holds about 30 KB; the Copy page keeps every file it lists under that, the long references excepted); never continue on the part
you did not read.  `start-bundle.md` holds this page, `brief.md` and
`capabilities.md` in one file (too large for some tools; prefer the tiers).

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
method (find its EduTool by name in `edutools.md`; the student opens it in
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

Look every component and every binary pair up in `catalogue.md` (an index of `catalogue-<family>.md`).  Then propose,
in one short message: the route, the units, the thermodynamic model and why,
and every APPROXIMATION by name (a missing pair estimated by UNIFAC, a unit
Choupo only balances, a compound replaced by a neighbour).  Ask whether to go
on, and WAIT for the answer.  Never send a wall of files nobody asked for.

### 4. Work in stages, and stop at the end of each

| Stage | You deliver | Then |
|---|---|---|
| 1. Balances | `DESIGN.md` and the balances case (`brief.md` sections 1 to 7) | STOP.  The student opens it in https://www.choupo.org/app (File, Open Case from AI answer… and pastes your reply, or File, Open Case from .zip…) and presses Run: the app completes the missing internal `0/` files itself, announced |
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
| "does Choupo do X?", or any "is there / draw / compute X" | the concept's line in `capabilities.md`, then that one section file |
| is this component or pair in Choupo? | `catalogue.md` (short index), then the `catalogue-<family>.md` it names (search it; do not read it end to end) |
| design a process, write a case | only the packs `brief.md` names for it |
| size or cost the equipment (stage 3); any tray column, from the choice of N and R to its reboiler | `docs/ai/column-design.md` (order and grammar), then `docs/ai/packs/design-cost.md` |
| a tablet plant for their own drug and dose | `docs/ai/packs/pharmaceutical.md` |
| a component or a binary pair Choupo lacks, measured data to fit | `docs/ai/packs/properties.md` |
| optimise a process that exists, fit a kinetic, isotherm or membrane law, plant data, any engineer | `docs/ai/optimise-and-fit.md`, then the pack it names |
| "is this model good enough?", a comparison with measured data, which declaration is wrong | `docs/ai/validating-against-data.md` (sections 0, 3, 5) |
| learn a method | search `edutools.md` for the method's name (do not read it end to end); the student opens that EduTool (no pack, no case).  `capabilities.md` stays for "can the engine compute X?" |
| heat transfer, salts in water, membranes, solids, sweeps and optimisation, transients, a property or a diagram (a residue-curve map is a `props` row too) | the pack of that name in `docs/ai/packs/` (`heat`, `electrolytes`, `membranes`, `solids`, `drivers`, `transient`, `props`; the others: `recycles`, `reactors`, `separations`, `pressure`, `layout`, `batch-plant`, `design-cost`, `properties`, `pharmaceutical`) |
| a pack gives no block for the unit or operation, or you are about to say "Choupo does not have it" or to write from memory | FIRST the concept's line in `capabilities.md` (its door covers every pack's gaps), then the exact keys in the part of `registry-reference.md` that holds the name |
| the exact name, key, unit or `model` word of a unit or props operation | `registry-reference.md` (generated INDEX; it names the part, `registry-reference-units-...md` or `registry-reference-props-...md`, that holds the `### name`: open that part only) |
| change an existing case (feedback, a new number) | `brief.md`, its section 10 |

The rest is for the student: the first run of a checkout is in
`first-run.md` (https://www.choupo.org/llm/reference/first-run.md); the one sentence a
student pastes is `prompts.md`.

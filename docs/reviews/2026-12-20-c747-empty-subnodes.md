# C747: the ten empty sub-nodes of the EduTools tree, measured (2026-12-20)

Item: BACKLOG C747, `docs/design/c747-entry-chapters.md` section 8 ("What
stays out").  Ten nodes of `gui/src/ui/methods/curriculumTree.ts` have empty
`children` and are therefore drawn nowhere.  This note lists, for each, the
live chapters whose subject it is, where they live, and what was decided.

## The constraint that decides most rows

A live tool is a chapter of exactly ONE node (`curriculumTree.ts` header;
`gui/tests/curriculumTree.test.ts`, "every live tool is a chapter of exactly
one node").  "Adding" an existing chapter under a second node is therefore not
available; the tree's own mechanism for a chapter whose home is elsewhere is
`seeAlso`, and a `seeAlso` is legal only on a PUBLISHED node (same test,
"every seeAlso names a live tool ... in a published node").  A MOVE takes the
chapter out of its present family.  Every candidate below was checked against
the pins that hold its present place:

* `tank-response` is the entry chapter of branch 7 (C747 P10 / C775);
* `flow-in-a-line`, `heat-between-two-streams` are the entries of the
  families `pressure-and-flow` and `heat`, two of the eleven pre-tree
  families `curriculumTree.test.ts` pins by id;
* `one-flux-many-units` is pinned immediately before `packing-correlations`
  in `absorption-extraction` (`gui/tests/packingCorrelations.test.ts:226-229`)
  and is the chapter "behind H_OG" of that sequence;
* `thiele` is pinned in the `reactors` sequence (`curriculumTree.test.ts`,
  "a sequence node reads its developments as one family").

No candidate is a chapter whose subject is the sub-node MORE than its present
family, so no chapter was moved.  PLACE below means: a `seeAlso` on the
nearest published node, and an `intro` on the sub-node that says what it
holds (kept in the file, drawn when its first chapter exists).

## The table

| sub-node | branch | live chapters whose subject it is (home node) | decision | done here |
|---|---|---|---|---|
| `balance-equations` | 1 Balances | `process-formulation` steps 3, 4 and 6: component, element and energy balance and their closure (branch entry, same branch); `thermodynamic-system` (`thermodynamics`); `reactor-balances` (`reactors` entry: in, out, generation and accumulation of a species); `logic-and-measurement` (`how-choupo-works`: what a closure proves) | PLACE | `seeAlso` on `balances`: `thermodynamic-system`, `reactor-balances` (the third was there); node intro written.  No chapter written: the balances of a non-reacting boundary are the branch entry itself, and the balance with reaction is the entry of branch 4 |
| `accumulation` | 1 Balances | `tank-response` (branch 7 entry; its Step 1 is "Accumulation: the outlet flow is imposed"); `rayleigh`, `batch-adsorption`, `batch-membrane` (their families) | PLACE | `seeAlso` on `balances`: `tank-response`; node intro written.  Not written: the chapter exists, as the entry of branch 7 |
| `recycle-purge-bypass` | 1 Balances | none on the two boundaries of a loop.  `limiting-reactant` (`ideal-reactors`) treats the fresh-feed ratio against the reactor-inlet ratio of a loop with a purge; `tear-streams`, `relaxation`, `wegstein` (`flowsheets`, branch 9) treat how the loop is SOLVED | WRITE | chapter `recycle-and-purge` written on the goldens of `process03_recycle` and `ammonia01_synthesis_loop`; `seeAlso` to `limiting-reactant`, `tear-streams` and `wegstein`; homes `recycle-ratio`, `single-pass-conversion`, `overall-conversion`, `purge-fraction` (the mentions in `reactor-balances`, `process-safety` and `route-screening` now link to them).  Bypass is stated on the page as the same splitter with its second outlet rejoined downstream; no shipped steady flowsheet carries one (`grep bypass tutorials/steady/*/*/system/flowsheetDict` answers four solids cases where the word is a classifier's short circuit), so it has no engine number |
| `momentum-transport` | 3 Transport | `flow-in-a-line`, `pump-system`, `gas-line`, `laval-nozzle` (`pressure-and-flow`); `fluidised-beds` (`fluid-particle`); `local-balance` step on Newton's law (branch entry) | PLACE | already a `seeAlso` of `modelling` (`flow-in-a-line`); node intro written.  Not written: the local view (shear stress and velocity profile in a tube, from the local balance to the friction factor) has no engine case: the pipe unit returns the friction factor of a line, and the one local profile the engine solves is the catalyst pellet |
| `heat-transfer` | 3 Transport | `heat-between-two-streams` (U from series resistances), `entu` (`heat`); `local-balance` step on Fourier's law | PLACE | already a `seeAlso` of `modelling`; node intro written.  Not written: conduction through a wall and the film coefficient are sections of `heat-between-two-streams`; radiation is read only by `pool-fire` |
| `mass-transfer` | 3 Transport | `one-flux-many-units` (film and overall coefficients, Henry's law, reaction in the film), `transfer-unit`, `packing-correlations` (`absorption-extraction`); `thiele` (`catalysis`) | PLACE | `one-flux-many-units` and `thiele` already `seeAlso` of `modelling`; node intro written.  Not moved (pin above).  Not written: the chapter exists |
| `simultaneous-transport` | 3 Transport | `psychro` (humid-gas properties and chart), `drying` (`drying`); `merkel` (cooling tower, `heat`) | PLACE | `seeAlso` on `modelling`: `psychro`, `merkel`; node intro written.  Not written here (two-chapter limit of the slice); it CAN be written: the Lewis relation and the wet-bulb on the psychrometry cases the engine runs |
| `identification` | 7 Control | none.  `tank-response` step 2 reads a time constant from a step; `how-do-we-know-k`, `least-squares` are regression of physical parameters, not of a process model | not written | node intro written.  It CAN be written next: `tutorials/ctrl/ctrl17_step_reaction_curve` and `ctrl08_prbs_ident` are shipped engine cases to stand on |
| `instrumentation` | 7 Control | `thermometer-trust` (`thermodynamics`); `control-valve` (`pressure-and-flow`, already `seeAlso` of `control-loops`); `operator-panels`, `data-reconciliation` (`alarms-diagnosis`, same branch) | PLACE | `seeAlso` on `control`: `thermometer-trust`; node intro written.  Not written: a sensor chapter (range, accuracy, lag, placement) needs the measurement block of `src/control/signal/` read first; no case isolates a sensor |
| `scenarios-layers` | 8 Safety | `overpressure` (relief scenarios), `bund` (four failure scenarios) are siblings in the same branch; `operator-panels` (alarm limits), `fault-diagnosis` (`alarms-diagnosis`) | PLACE | `seeAlso` on `safety`: `operator-panels`; node intro written.  Not written: scenario identification and layers of protection are bookkeeping of frequencies the engine does not compute; a chapter would be page arithmetic on cited frequencies, which is a design decision for the architect |

## What is left, in order of readiness

1. `identification` on `ctrl17_step_reaction_curve` / `ctrl08_prbs_ident`.
2. `simultaneous-transport` on the psychrometry cases.
3. `instrumentation`, after the signal block is read.
4. `momentum-transport` and `scenarios-layers` wait for a decision: both
   would be page arithmetic with no engine number.
`balance-equations`, `accumulation`, `heat-transfer` and `mass-transfer`
need no chapter of their own while their subject is an entry chapter or a
family elsewhere; whether those four nodes should then be REMOVED from the
tree is the architect's call.

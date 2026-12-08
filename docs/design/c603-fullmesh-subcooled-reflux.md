# C603 -- the Klemola column in fullMESH, with the subcooled reflux inside the equations

Design, no engine code.  Branch `c603-klemola` from `main` 599ca866bc (C566 column split
in place).  Every engine fact below was read in THIS tree on 2026-12-08 and carries its
`file:line`.  Paths are relative to `src/unitOperations/distillation/` unless written out.
No run was made for this design: a full sweep held the laptop.  Every number below is
either read from a file on disk (named) or derived by the arithmetic shown; the runs the
build slices must make are listed in section 9.

## 0. The answer first (bad news first)

1. **The fullMESH will almost certainly NOT close the boiler-duty gap.**  Prediction,
   written before any build: fullMESH Q_reboiler about 9.76 MW, the same as Wang-Henke's
   9.762 MW (`tutorials/.../column14_klemola_c4_splitter/expected:12`), -4.7 % against
   Table 2's 10.240 MW.  Reason (section 6.1): both paths fix the top vapour at
   V_1 = (R+1) D, so the condenser duty and the overall column balance, which together fix
   Q_reboiler, hardly depend on the stage model.  What the fullMESH removes is the
   BRACKET: today 9.76 (overall balance) against 10.45 (the reboiler's own envelope on
   CMO traffic, `expected:38`).  Under fullMESH the two are one number by solution, not
   by construction (`ColumnPublish.cpp:733` closure, `fullMesh=true`).
2. **The duty cannot discriminate the column model** at the level of that gap.  The paper
   prints no feed temperature.  The case's own two named feed assumptions (header A1)
   move Q_reboiler by about 243 kW (2.4 %), and a feed 13 K subcooled would close the
   whole 478 kW gap (section 7).  Success under rule 4g is defined in section 7 with that
   budget written down.
3. **The subcooled reflux is a small, local change** to ONE row of the full MESH (stage
   1's energy row) and one publication block.  The decanter path already prices a reflux
   at a declared temperature in that very row (`ColumnResidual.cpp:482-487`); C603
   reuses that pattern for the total condenser.
4. **Murphree efficiency is already in the fullMESH rows** (C538).  Two gaps: the E_MV > 1
   announcement lives only on Wang-Henke (`ColumnWangHenke.cpp:329-352`), and a Murphree
   column takes the DENSE finite-difference Jacobian (`DistillationColumn.cpp:3566`), so
   a 75-stage, 9-component column is 825 unknowns with a dense Jacobian.  Its cost is
   unmeasured.  It is the largest risk to this item.
5. **No Wang-Henke-to-fullMESH seed exists in code.**  The fullMESH starts from the CMO
   (`model simultaneous`) phase (`DistillationColumn.cpp:3459`, "seed from the CMO
   profile").  A DECLARED interior (`0/internalStates/<SECTOR>/<unit>`, block
   `stageProfile`, `DistillationColumn.cpp:277-450`) exists and is written by `converged/`
   in the same grammar (`src/io/InternalStateIO.cpp:164`).  A Wang-Henke run's
   `converged/` profile IS a Wang-Henke start for the fullMESH, with no new code.
   Section 5 decides the order: measure the default first, then the declared WH
   profile, and build an in-process rung only if both fail.

## 1. What exists today (read, with lines)

| fact | where |
|---|---|
| `refluxTemperature` is refused on the simultaneous / fullMESH paths, whatever the model word | `ColumnSpec.cpp:150-154` (`readColumnSpec`, called only from `solveSimultaneous`, `DistillationColumn.cpp:822`) |
| Wang-Henke reads it: `R_int = R (1 + phi)` | `ColumnWangHenke.cpp:167-193` |
| phi = [hL(x_D,T_bub) - hL(x_D,T_R)] / [hV(x_D,T_1) - hL(x_D,T_bub)], re-solve until phi settles (12 passes max) | `ColumnWangHenke.cpp:649-685` |
| refusal if T_R > T_bub; distillate published at T_R ("the same drum") | `ColumnWangHenke.cpp:658-663`, `:686-690` |
| WH condenser duty with Vtop = (R+1) D, Tcond = dStream.T (= T_R) | `ColumnWangHenke.cpp:755-797` |
| model dispatch: `simultaneous / MESH / NaphtaliSandholm / fullMESH` -> `solveSimultaneous` | `DistillationColumn.cpp:514-516` |
| fullMESH = the CMO phase as seed, then the full Newton | `DistillationColumn.cpp:1633` (the CMO line is suppressed under fullMESH), `:3459-3465` (w0 from the CMO x, T, V, L) |
| retry rung: thermodynamic profile with the CMO flows when the CMO-seeded run fails | `DistillationColumn.cpp:3669-3700` |
| full MESH residual | `ColumnResidual.cpp:318` `residualFullWith` |
| stage 1 total balance: V_1 = (R+1) D | `ColumnResidual.cpp:444-446` |
| stage 1 energy row, total condenser, no decanter: reflux priced at the INNER bubble point of y_1, `bubbleTWithItsVapour(..., 1e-12)` every residual | `ColumnResidual.cpp:494-514` |
| same row, decanter: reflux priced at the decanter's declared T via `refluxEnthalpy` | `ColumnResidual.cpp:475-487` |
| same row, reflux shares (C587): `hRShare` priced once per trial at the inner bubble point | `ColumnResidual.cpp:420-433`, `:488-493` |
| ONE home for a reflux enthalpy | `ColumnEnthalpy.cpp:188-205` `refluxEnthalpy` (its comment names the total-condenser exception at `:193-195`) |
| condenser duty, one home | `ColumnEnthalpy.cpp:207-226` `condenserDuty`; `CondenserTop` in `ColumnInternal.H:147-174` |
| fullMESH publication: distillate at its bubble point; `top.Vtop = V[0]` under fullMESH; Q_reb = dH - Q_c | `ColumnPublish.cpp:350`, `:546-560`, `:586`, `:644-645` |
| reboiler closure (plug vs own envelope) | `ColumnPublish.cpp:733-737` |
| residual context: `ColumnEval` (has `refluxShare`, `decSpec`, `murphreeMesh`), `FullEval` | `ColumnState.H:105-142`, `:154-169` |
| the spec struct | `ColumnSpec.H:87-118` |
| full MESH layout: stage block [x_0..x_{n-2}, T, V, L] | `ColumnLayout.H:92-97`, `DistillationColumn.cpp:1252` (`fullLay.blockSize = n + 2`) |
| fullMESH Jacobian: finite differences; block-tridiagonal by 3-colour FD only without reaction, Murphree or shares; closed form only for the ln Q term of reactive rows | `DistillationColumn.cpp:3555-3572`; `ColumnJacobian.H` description |
| base Newton: tol 1e-9, parallel finite differences | `ColumnLadder.H:66-68` |
| fullMESH box + Armijo | `DistillationColumn.cpp:3517-3551` |
| phase policy hand-off to fullMESH (two liquids) | `ColumnPhasePolicy.H:246-252` |
| freeze dumps (hex doubles per Newton iterate) | `ColumnWork.H:35-44`, `:159`; compare with `bin/curate/column_freeze_compare.py` |
| column invariants I1, I3 (D-I3 known open), I4, I5, I6 | `bin/curate/check_column_invariants.py:4-45` |

Murphree in the fullMESH (item 2 of the backlog row), as it is today:

* read once: `murphreeEfficiency`, refused only if <= 0 (`ColumnSpec.cpp:80-101`);
* the recursion `y_j = y_{j+1} + E (K_j x_j - y_{j+1})` from the reboiler up, on every
  TRAY; the reboiler and a partial condenser are equilibrium devices; under a TOTAL
  condenser stage 1 is the top tray and takes E (`DistillationColumn.cpp:867-875`,
  `jTop = 0` unless partial);
* applied in the full residual before every balance and energy row
  (`ColumnResidual.cpp:368`); the CMO residual does the same (`:266`);
* the vapour is priced at the stage temperature, `hV(y_j, T_j)` (`ColumnResidual.cpp:387-390`):
  the Murphree vapour is taken in THERMAL equilibrium with the tray's liquid;
* structure: Murphree makes the Jacobian dense (`DistillationColumn.cpp:3566`).
* Wang-Henke folds the same definition into an effective K with the vapour from below
  lagged one outer pass (case header section 10).  Same E_MV, same fixed point: the
  measured 1.191 means the same thing on both paths.  What is NOT on the MESH path: the
  "E_MV EXCEEDS 1" announcement (`ColumnWangHenke.cpp:345-352`).

## 2. The equations as they will be implemented

Notation: stage 1 = top tray (total condenser outside the stage list), R the EXTERNAL
reflux ratio (Table 2, flow meters), D the distillate, T_R = `refluxTemperature`,
y_1 the vapour leaving stage 1 (Murphree vapour where E != 1), y_D = y_1 / sum(y_1),
T_bub the bubble point of y_D at P (`bubbleTWithItsVapour`).  All enthalpies on the
column's one surface `hs` (`DistillationColumn.cpp:877-880`).

### 2.1 Stage 1 energy row (the only residual change)

Today (`ColumnResidual.cpp:510-512`):

    g_E1 = s_E [ R D hL(y_D, T_bub(y_D)) + V_2 hV(y_2,T_2) - L_1 hL(x_1,T_1) - V_1 hV(y_1,T_1) ]

With `refluxTemperature` declared:

    g_E1 = s_E [ R D h_R + V_2 hV(y_2,T_2) - L_1 hL(x_1,T_1) - V_1 hV(y_1,T_1) ],
    h_R  = refluxEnthalpy(hs, y_D, T_R)            (ColumnEnthalpy.cpp:202, = hs.hL(y_D, T_R))

Nothing else in the residual changes: V_1 = (R+1) D stays (`:444-446`), the component
rows already carry the reflux at composition y_1 (`componentBalance`, `:141-170`).  The
internal reflux L_1 is no longer an input or a phi loop: it is the unknown that stage 1's
energy row solves for.  Physically: the cold reflux condenses vapour on stage 1, so L_1 >
R D and V_2 = L_1 + D > V_1.  No phi, no outer pass.

The inner bubble point per residual disappears from this branch (T_R is a constant), so
the branch is cheaper than today's, and a trial on which the bubble point fails can no
longer be refused here (`:500-507` keeps its refusal on the branch without the key).

### 2.2 The Jacobian column of the reflux enthalpy

The full MESH has no analytic Jacobian for its energy rows: finite differences
(`DistillationColumn.cpp:3555-3572`; the only closed form is the ln Q term,
`ColumnJacobian.H`).  NO JACOBIAN CODE CHANGES.  For the record and for the reviewer,
the derivative the finite differences now take:

    d(R D h_R)/du = R D sum_i (dhL/dy_i)|_{T_R} dy_D,i/du
    dy_1,i/dx_1,k = K_i delta_ik + x_1,i dK_i/dx_1,k ,   dy_1,i/dT_1 = x_1,i dK_i/dT_1
    (E = 1; with Murphree, y_1 reads every stage below -> already dense)

There is no d/dT_R term (a constant) and no implicit dT_bub/dy_D term (today's branch
differentiates through an inner bubble solve at 1e-12).  Without Murphree the term reads
stage 1's unknowns only: the block-tridiagonal claim (`:3566`) still holds and is still
MEASURED on the first Newton (`:3555-3562`), so `fullBlockTri` keeps its condition.  With
reflux shares the term would read stage 1 from every receiving stage: refused for now (4.1).

### 2.3 The condenser duty, split (publication only)

    Q_c        = -V_1 [ hV(y_D, T_1) - hL(y_D, T_R) ]                    (V_1 = V[0])
    Q_c,cond   = -V_1 [ hV(y_D, T_1) - hL(y_D, T_bub) ]     condensing (incl. any Murphree non-saturation of y_1)
    Q_c,sub    = -V_1 [ hL(y_D, T_bub) - hL(y_D, T_R) ]     subcooling the whole condensate
    Q_c = Q_c,cond + Q_c,sub   (an identity, gated, section 8)

The existing `condenserDuty` (`ColumnEnthalpy.cpp:224-225`) already returns Q_c when
`top.Tcond = T_R` and the distillate is pinned: the distillate is published at T_R
(the WH precedent, `ColumnWangHenke.cpp:686-690`), so `dStream.T = T_R` and
`top.Tcond = dStream.T` (`ColumnPublish.cpp:559`).  T_bub is the bubble point
`makeDistillate` already solved (`ColumnPublish.cpp:350`): read it BEFORE `dStream.T` is
overwritten; no second bubble-point solve (one home).  Q_reboiler = dH - Q_c
(`ColumnPublish.cpp:645`) then carries the subcooling with no further change; the
reboiler closure (`:733`) checks it against the reboiler's own envelope on the solved
traffic.

New KPIs (names chosen to match WH where WH has one):
`refluxSubcooling_K` (= T_bub - T_R, as WH `ColumnWangHenke.cpp:716`),
`Q_condenserCondensing_kW`, `Q_condenserSubcooling_kW`,
`refluxInternalToExternal` (= L_1 / (R D); WH's 1 + phi for comparison; the case header
section 7 gives 1 + 0.219 on WH).

## 3. Where each change goes

| change | file:line today | slice |
|---|---|---|
| refusal narrowed: refuse unless `fullMeshWord`, total condenser, no decanter, no `refluxReturn`, `liquidPhases one`; `simultaneous` (CMO) keeps a refusal that names fullMESH | `ColumnSpec.cpp:150-154` | S1 |
| `bool hasRefluxT; scalar Treflux;` | `ColumnSpec.H:87-118` | S1 |
| `const scalar* refluxT = nullptr;` (nullptr = today, every site bit for bit) | `ColumnState.H:105-142` (beside `refluxShare`) | S1 |
| wire `ev.refluxT = spec.hasRefluxT ? &spec.Treflux : nullptr` -- FULL evaluator only; the CMO evaluator keeps nullptr | `DistillationColumn.cpp` where `ColumnEval`s are built (the general locates both; read, not assumed) | S1 |
| stage-1 energy row branch (2.1) | `ColumnResidual.cpp:494-514` (new `else if (ev.refluxT)` before the bubble-point branch) | S1 |
| T_R > T_bub refusal at publish; `dStream.T = T_R`; split KPIs; announce one line `[subcooled reflux] fullMESH: reflux <dT> K below its bubble point, inside stage 1's energy row (no phi loop); internal/external reflux <L1/RD>` | `ColumnPublish.cpp:350` (after `makeDistillate`), `:586`, `:644` | S2 |
| E_MV > 1 announcement: one helper both paths call, WH text byte-identical | `ColumnWangHenke.cpp:329-352` -> `ColumnCommon.cpp` + call in `solveSimultaneous` | S2 |
| the seed (section 5) | case files first; code only if measured necessary | S3 |
| column14 / column15 to `model fullMESH;` | `tutorials/steady/distillation/column14_klemola_c4_splitter/system/flowsheetDict` (unit block), `column15_klemola_ideal_trays` | S4 |

`ColumnLayout`, `ColumnJacobian`, `ColumnLadder`, `ColumnPhasePolicy`: NO change.  No
new unknown, no new row, no new rung (unless S3 proves one is needed), no phase policy
interaction (two liquids refused with the key).

### 3.1 Refusals kept or added (each by name)

* `refluxTemperature` with `model simultaneous;` (CMO has no stage energy row; the key
  would need WH's phi loop, which C603 removes): refused, the message names
  `model fullMESH;` and `model WangHenke;`.
* with a partial condenser (stage 1 IS the condenser; its liquid is at equilibrium),
  with a decanter (it has its own `T`), with `refluxReturn` shares, with
  `liquidPhases two;` (a single-liquid h_R at T_R could sit inside a liquid-liquid gap):
  refused until a case needs it.  `bottomsRate/boilupRatio` needs a partial condenser
  (`ColumnSpec.cpp:178-183`), so it is excluded by the same refusal.
* T_R > T_bub at the converged answer: refused as WH does (`ColumnWangHenke.cpp:658-663`).
  During the Newton a trial with T_R above that trial's bubble point is NOT refused: hL
  is then the liquid model a few kelvin past saturation, smooth, and only the converged
  state is judged.

## 4. Byte-identity and what the change can reach

### 4.1 What must stay byte-identical

Every case WITHOUT `refluxTemperature`.  The residual branch is behind `ev.refluxT !=
nullptr`; the publication behind `spec.hasRefluxT`; the E_MV > 1 helper prints the same
text on WH (column14, column15 only carry E > 1 -- grep `murphreeEfficiency 1\.[0-9]`
to confirm in S2).

### 4.2 How to prove it (rule 4e(5): read output a run already produces)

1. Old binary (main 599ca866bc build) and new binary, same machine:
   `CHOUPO_COLUMN_FREEZE=<dir> ./choupoSolve <case>` for every case that reaches the MESH
   residual, then `bin/curate/column_freeze_compare.py <old> <new>` -> `FROZEN`.
   The list is GENERATED, not copied:
   `grep -rlE "model +(simultaneous|fullMESH|MESH|NaphtaliSandholm) *;" tutorials --include=flowsheetDict`
   (38 files on 2026-12-08, 21 of them fullMESH; 6 outside `steady/distillation`:
   aceticAcid02_plant, acetonePlant, optim13/14/15, crystalliser09).  The slice also
   greps for `method` and for columns inside optimiser/sweep drivers before trusting it.
2. Wang-Henke cases: the residual is not on their path; the publication helper move is
   text-only.  Their goldens (`--scope` the distillation family) are the proof.
3. The invariants that reach: I1 (permutation on column02, column06, column26, column29b),
   I4 (Murphree E -> 1 on column27_murphree_fullMESH), I5, I6.  None should move; I3
   stays KNOWN-OPEN D-I3 exactly as today.

Reason a full sweep is NOT needed (rule 4): the only shared path is the MESH residual
and the MESH publication; the freeze dumps prove bit equality on every Newton iterate of
every case that enters them, which is stronger than a golden.  Text gates that read the
moved lines (lesson citations by file:line into `ColumnResidual.cpp`/`ColumnPublish.cpp`)
run because lines move: `--gui` and the repoint gate at integration.

### 4.3 What moves, on purpose

column14 and column15 (model word, goldens, header sections 7, 8, 10, 14, 15, postDict
note at `system/postDict:108`), `docs/ai/unit-ops.md:1510`, `docs/ai/dict-syntax.md:1297-1301`
if they name the model, `docs/tutorialsGuide-steady.tex:1683-1808`, the Theory Guide
`sec:subcooled-reflux` (`docs/theoryGuide.tex:28326-28349`, whose 9.77 MW sentence is
already stale against 9.762), BRAIN's Distillation row (architect, at integration).

## 5. The seed: "start the fullMESH from the Wang-Henke solution"

Today the fullMESH starts from the CMO phase (`DistillationColumn.cpp:3459`).  The case
header (section 10) records that `model simultaneous` did NOT converge this 75-stage
column from the default start (measured 2026-11-29, exit 2 even at E = 1) -- before C566,
C587 and C550 moved the column numerics, so it must be re-measured, not assumed.

Order, each step only if the previous fails (S3 measures; Opus):

1. **Default seed.**  CMO phase at the EXTERNAL R (saturated reflux: the CMO residual
   has no energy row and does not see T_R), then fullMESH with T_R.  The fullMESH must
   move L_1 about 22 % up through the rectifying section (WH: 1 + phi = 1.219).  The
   existing announced fallbacks apply (unconverged CMO seed announced,
   `DistillationColumn.cpp:3446-3457`; thermodynamic retry, `:3669`).
2. **The Wang-Henke solution as a declared interior** (no code).  Run column14 under
   `model WangHenke` (today's case), take its `converged/internalStates/<SECTOR>/splitter`
   `stageProfile` (T, x, y per stage: `ColumnWangHenke.cpp:581-600`, written by
   `InternalStateIO.cpp:164`) and ship it as `0/internalStates/<SECTOR>/splitter` of
   column14 (precedents: column16_declared_interior, column28_young_benzene_dehydration).
   The CMO phase starts from the WH temperatures and compositions; it is announced
   (`DistillationColumn.cpp:440`); the file is the case's, visible, self-contained.  This
   IS "start from the Wang-Henke solution" in the engine's existing, announced grammar.
   It carries T and x, not V and L: the flows still come from the CMO phase.
3. **An in-process rung** `seed wangHenke;` (only if 1 and 2 fail; its own short design):
   `solveWangHenke` publishes into the unit's members (`kpis_`, `profile_`,
   `closures_`, `produced_`), so a seed call needs WH's solve split from its publication,
   as C566 S16 did for the MESH (`ColumnPublish.cpp`).  That is a refactor of a 905-line
   file, NOT a C603 slice by default.

Optional aid, decided by S3's numbers only: start the CMO phase at R (1 + phi_0) with
phi_0 computed ONCE from the seed's top (no loop), announced.  Not built unless step 1
shows the 22 % travel is what stalls the Newton.

## 6. The expected answer

### 6.1 Pre-registered predictions (the build slices compare against these)

| quantity | Wang-Henke today (`expected`) | fullMESH predicted | why |
|---|---|---|---|
| Q_reboiler | 9762.1 kW (`:12`) | 9.76 MW within ~1 % | overall balance; V_1 = (R+1) D on both paths (`ColumnResidual.cpp:444-446`, `ColumnWangHenke.cpp:759`) |
| Q_reboiler_ownEnvelope | 10449.8 kW (`:38`) | = Q_reboiler (closure) | fullMESH traffic is solved, not CMO |
| Q_condenser | -10152.9 kW (`:11`) | within ~1 % | same V_1, near-identical top |
| L_1 / (R D) | 1.219 (header 7, phi 0.219) | ~1.22 | stage 1 energy row; differs from WH by the non-CMO latent heats |
| x_D(iC4), x_B(nC4) mole | 0.919174 / 0.979722 anchors at 1e-2 (`:57-58`); model +0.57 % / +0.28 % (BRAIN) | inside 1e-2 | traffic changes by a few % stage to stage |
| refluxSubcooling_K | 26.4023 (`:95`) | ~26.4 | bubble point of nearly the same top |

If Q_reboiler comes out far from 9.76 MW, that is a FINDING about one of the two paths
(the identity in 6.1 says they should agree), not a validation.

### 6.2 Klemola & Ilme 1996, Table 2 (p. 4580, read 2026-12-08 from
`~/Choupo-Literature/Articles/Distillation/klemola1996-butane-fractionator-distillation-efficiencies.pdf`)

"Performance Data (Product Flow Rates Adjusted)": feed tray 37; feed 26234 kg/h;
bottoms 18119; distillate 8115; reflux 92838 kg/h; reflux temperature 18.5 C; column top
pressure 658.6 kPa; feed pressure 892.67 kPa; boiler duty 10.240 MW.  Compositions (wt %,
feed / top / bottoms): i-butane 29.4 / 93.5 / 0.3; n-butane 67.7 / 0.2 / 98.1; the rest as
transcribed in `constant/reference/klemola1996_table2.csv`.  Same page: E_MV 119.1 %
(average, back-calculated with the paper's own rigorous simulation: 88 ideal trays, the
efficiencies "open to the same criticism as applies to the correlations").  The paper
prints NO uncertainty on any Table 2 entry, and NO feed temperature.

## 7. Success under the paper's own uncertainty (rule 4g)

**Purities.**  The two key anchors keep their 1e-2 relative band, set on the table's own
internal key-balance inconsistency (~0.9 %, `expected:47-56`).  Pass = both inside.  As
today, column15 (E = 1) passes them too: they certify the major split, not the efficiency.

**Duty.**  The budget, from what the tree holds:
* latent heat of the overhead, derived from the WH goldens: Q_c / V_1 = 10152.9 kW /
  0.490782 kmol/s = 20687 kJ/kmol = lambda (1 + phi), phi = 0.219 (header 7) ->
  lambda ~ 16970 kJ/kmol; sensible heat of the reflux 0.219 lambda = 3717 kJ/kmol over
  26.40 K -> c_p,L ~ 141 kJ/(kmol K).  (phi is printed to three figures: these carry
  ~0.5 %.)
* A1, the unpublished feed state: the case's flashed inlet (V/F 0.113955, header 3) against
  "saturated liquid at column P" (q = 1, header 3's measured alternative) moves the feed
  enthalpy by F Dq lambda = 0.125753 kmol/s x 0.113955 x 16970 = 243 kW = 2.4 % of
  10.240 MW (the overhead lambda stands in for the feed's).
* a feed subcooled below its bubble point: F c_p,L = 17.7 kW per K, unbounded by the paper.
  The whole gap, 10240 - 9762 = 478 kW (4.7 %), is 243 kW of A1 plus 13 K of feed
  subcooling.  Not a claim that the feed was at 310 K: a statement that the paper leaves
  the duty undetermined by more than the gap.
* heat losses from a 51.8 m column (Table 1) and the flow meters behind "adjusted" flow
  rates: unpublished, both act in the sense of the gap.

Decision: ONE duty row, `kpi splitter Q_reboiler_kW 10240 5e-2 anchor`, its comment
carrying this budget (identified 2.4 % plus unbounded feed subcooling and losses).  What
it catches: an energy defect of the size the CMO era had (8.09 MW, -21 %, header 8).
What it does NOT do, written in the row's comment and in the case header: discriminate
WH from fullMESH (WH's own envelope, +2.0 %, would pass it too) or validate the stage
energy balances.  The fullMESH's gain is one duty by solution in place of a bracket by
construction, and that is proved by the closure (section 8), not by the plant.

## 8. Gates (each names its defect; each reads output)

* existing `reboilerClosure` with `fullMesh=true` (`ColumnPublish.cpp:733`): plug ==
  own envelope.  DEFECT it catches here: the residual pricing the reflux at one state and
  the publication at another (a second home).  Already in every runTests mode (rule 4b).
* NEW I7 in `check_column_invariants.py` (nightly tier, S6): column27_murphree_fullMESH
  without the key, read its published distillate bubble point T_b; rerun with
  `refluxTemperature T_b K;` -> every KPI within 1e-7 relative, closures 1e-9.  DEFECT: a
  subcooled branch whose limit T_R -> T_bub does not reach the saturated branch (the
  analogue of I4 for E -> 1).
* NEW identity read from the column14 run's KPIs (in `expected`, not a new gate):
  Q_condenserCondensing + Q_condenserSubcooling == Q_condenser to 1e-9 relative.

## 9. Slices (each short; owned files; smallest evidence)

Every validation run below needs the coordinator's slot (no general runs check_* or
runTests; memory rule 05-12).  Check `SESSIONS.md` for C566/C587/C550 work on
`ColumnResidual.cpp` / `DistillationColumn.cpp` before each brief (collision risk R5).

| slice | model | owns | does | smallest evidence |
|---|---|---|---|---|
| S1 residual | Sonnet | `ColumnSpec.{H,cpp}`, `ColumnState.H`, `ColumnResidual.cpp`, `DistillationColumn.cpp` (the evaluator wiring lines only) | 3.1 refusals; spec fields; `ev.refluxT`; the 2.1 branch via `refluxEnthalpy` | build; FREEZE old/new on the generated list -> FROZEN; scratch column06_fullMESH with `refluxTemperature` = its own distillate T -> same KPIs within 1e-7 |
| S2 publication | Sonnet | `ColumnPublish.cpp`, `ColumnCommon.cpp`, `ColumnInternal.H`, `ColumnWangHenke.cpp` (announcement extraction only) | 2.3: T_bub read, refusal, dStream.T, split KPIs, announcement; E > 1 helper | scratch column14 under fullMESH (from S3's seed or a short case) prints the split, the identity holds, closure PASS; WH column14 text byte-identical |
| S3 convergence + seed | **Opus** | scratch copies of column14/15; `0/internalStates` file if step 2 | section 5 steps 1-2, measured: iterations, wall time, Jacobian evaluations (`ColumnWork.H` counters), E > 1 negative-y refusals | table: seed route, converged?, iterations, seconds, the 6.1 quantities against the predictions |
| S4 case | Sonnet | column14, column15 (flowsheetDict, expected, postDict note, 0/internalStates) | `model fullMESH;`; goldens re-recorded with `--record` (closures refuse above tolerance); header 7, 8, 10, 14, 15 rewritten from S3's numbers; duty row per section 7; `Q_reboiler_ownEnvelope` golden row dropped if equal to the plug | `--scope column14,column15` FAIL 0; balances held |
| S5 docs (rule 4d) | Sonnet | `docs/theoryGuide.tex` sec:subcooled-reflux (+ one sentence in sec:murphree-mesh on E > 1), `gui/src/case/modelDocs.ts` (new `distillationColumn.operation.refluxTemperature` -> `sec:subcooled-reflux`; none exists today, cf. `:499` for murphreeEfficiency), `docs/tutorialsGuide-steady.tex`, `docs/tutorials-catalogue.md` (column14 has no row today), `docs/ai/unit-ops.md`, capability index | equations of section 2 as implemented, validity (total condenser, fullMESH or WH), source | the doc gates at integration; PDFs at integration |
| S6 gate | Sonnet | `bin/curate/check_column_invariants.py` | I7 (section 8) | the gate run with the new binary PASS, and with S1's branch sabotaged (T_R ignored) FAIL |

Order: S1 -> S2 -> S3 -> S4; S5 and S6 in parallel with S3.  One integration, one
validation at the end: build, FREEZE list, `--scope` distillation family + column14/15,
`check_column_invariants`, `--gui` (modelDocs, postDict, moved cited lines), WASM rebuild.

## 10. Risks (named)

* **R1 convergence.**  75 stages, 9 components, E = 1.191, the CMO phase failed here on
  2026-11-29.  Mitigation: section 5 order.  If all three fail, the item stops at S3 with
  the measured table and the architect decides.
* **R2 cost.**  Murphree -> dense FD Jacobian: 75 x 11 = 825 unknowns, about 826
  residual evaluations per Jacobian, each pricing 75 stages of UNIFAC + SRK K-values.
  Wall time unmeasured; WH costs 13.6 s today (backlog row).  A Murphree-structured
  Jacobian (y_j as unknowns keeps block-tridiagonal) is its own item, not C603.
* **R3 E > 1 overshoot.**  y_j = y_{j+1} (1 - E) + E y*_j is negative when
  y*_j < 0.16 y_{j+1} (E = 1.191).  A trace (propane is light; the pentanes heavy) falling
  that fast between trays gives a negative vapour fraction -> refused trial or a wrong
  hV.  WH's effective-K form may hide it.  S3 counts refusals; a clamp would be a silent
  crutch and is not designed here.
* **R4 the duty anchor is confounded** (section 7).  Said in the row and the header.
* **R5 collisions** with C566 / C587 / C550 on the same two files.  Small diffs; check
  SESSIONS.md before each brief.
* **R6 CMO seed at the external R** while the answer needs ~22 % more internal liquid:
  Newton travel.  Measured in S3; phi_0 aid only if shown necessary.
* **R7 golden churn** limited to column14/15 by construction; anything else that moves
  is a defect of S1/S2, found by the FREEZE compare.
* **R8 the single column pressure (A2)** stays: the stripping section is modelled cold.
  Not in C603.
* **R9 Wang-Henke keeps its phi loop.**  C603 removes it from the rigorous path only;
  the Theory Guide must say both.
* **R10 the distillate at T_R.**  Table 2 does not say the distillate leaves at 18.5 C;
  the WH precedent assumes one drum.  Changes Q_c and Q_reb by D c_p dT = 0.0394 kmol/s x
  141 x 26.4 = 147 kW if wrong (D = 142.023556 kmol/h).  Declared in the header as an
  assumption.

## 11. Questions an independent reviewer must challenge

1. Is 6.1's identity right: with V_1 = (R+1) D on both paths, does Q_reboiler under
   fullMESH have to land within ~1 % of WH's 9.762 MW?  If so, does item (4) of C603
   ("validate ONE reboiler duty") test anything the closure does not?
2. Is the 5e-2 duty band honest (budget in section 7) or a band chosen after the
   prediction?  Should the duty be a comparison row with no `anchor` tag instead?
3. Does a declared `stageProfile` from a WH `converged/` satisfy "start the fullMESH from
   the Wang-Henke solution", given it carries T and x but not V and L?
4. Murphree vapour priced at the liquid temperature with E > 1 (`ColumnResidual.cpp:387-390`):
   consistent with the stage energy balance the plant obeys?  Does it bias the duty?
5. Should `model simultaneous` (CMO) refuse the key, or carry phi once from its seed?
6. The distillate published at T_R (R10): keep the one-drum assumption?
7. Is the FREEZE case list complete (columns built inside optimiser or sweep drivers,
   `method` instead of `model`, sub-flowsheets)?
8. Is refusing shares / decanter / two liquids / partial condenser with the key the right
   scope, or does one of them have a shipped case that needs it now?

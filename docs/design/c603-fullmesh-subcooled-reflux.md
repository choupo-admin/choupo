# C603 -- the Klemola column in fullMESH, with the subcooled reflux inside the equations

Design, no engine code.  Branch `c603-klemola` from `main` 599ca866bc (C566 column split
in place).  Every engine fact below was read in THIS tree on 2026-12-08 and carries its
`file:line`.  Paths are relative to `src/unitOperations/distillation/` unless written out.
No run was made for this design: a full sweep held the laptop.  Every number below is
either read from a file on disk (named) or derived by the arithmetic shown; the runs the
build slices must make are listed in section 9.

**Revised after review 02c8cde86e** (`docs/design/c603-review.md`; all ten "must change
before building" items taken; numbers in this revision are the review's, each re-checked
against the file it cites):

| # | item | now lives in |
|---|---|---|
| 1 | feed-state budget: liquid sensible heat ~340-360 kW (not 243), ~7 K (not 13), A2 ~55 kW, duty origin unknown, phi = 0.218546 from `expected:94` | section 7, section 0 item 2 |
| 2 | duty row is a comparison, not an `anchor`; the plant duty tests the overhead latent heat and the feed state, not the column | section 7, section 8, section 10 R4, section 0 item 1 |
| 3 | R10: Q_reb is independent of the distillate's T, only Q_c moves | section 10 R10 |
| 4 | seed: CMO pre-solve at R (1 + phi_0), announced; declared WH profile only a CMO aid; WH refactor rung dropped | section 5, section 0 item 5, section 3, section 10 R1/R6 |
| 5 | FREEZE list by a whole-tree grep for `model` AND `method` (benchmarks/ included); MESH gates RUN, not frozen | section 4.2 |
| 6 | S4 validation reach: `check_degenerate_limits`, `check_column_thermo_consistency`, `check_postprocessing`, header-numbers debt, `site_numbers`, GUI fixture/tests, site page; column15's WH-representative role | section 9 (S4), section 10 R12, section 4.3 |
| 7 | S3 measures single-thread wall time and Newton/Jacobian counts; S4 decides the case's model on it for the browser | section 9 (S3, S4), section 10 R2/R11 |
| 8 | prediction table: x_B(nC4) moves DOWN; `Q_reboiler_ownEnvelope` golden row dropped once equal to the plug | section 6.1, section 9 (S4) |
| 9 | I7 as a small shipped case the gate reads (rule 4e(5)); Q_c split identity from independent terms | section 8, section 9 (S6) |
| 10 | 119.1 % is a two-key (pseudo-binary) average of tray-wise apparent efficiencies; per-component use on traces is an extrapolation | section 6.2, section 9 (S5), section 10 R3 |

## 0. The answer first (bad news first)

1. **The fullMESH will almost certainly NOT close the boiler-duty gap.**  Prediction,
   written before any build: fullMESH Q_reboiler about 9.76 MW, the same as Wang-Henke's
   9.762 MW (`tutorials/.../column14_klemola_c4_splitter/expected:12`), -4.7 % against
   Table 2's 10.240 MW.  Reason (section 6.1): both paths fix the top vapour at
   V_1 = (R+1) D, so the condenser duty and the overall column balance, which together fix
   Q_reboiler, hardly depend on the stage model.  What the fullMESH removes is the
   BRACKET: today 9.76 (overall balance) against 10.45 (the reboiler's own envelope on
   CMO traffic, `expected:38`).  Under fullMESH the two are one number by solution, not
   by construction (`ColumnPublish.cpp:733` closure, `fullMesh=true`).  Stated plainly (review
   section 1): Q_reb = H_B - H_F + V_1 hV(y_1,T_1) - R D hL(y_D,T_R); V_1, R, D are
   specifications, so Q_reb ~ V_1 lambda_top (1 + phi) - 391 kW (`Q_boundary_kW`,
   `expected:35`).  The plant duty therefore tests the package's LATENT HEAT of the overhead
   and the FEED enthalpy, not the column model.  One collateral change: fullMESH removes the
   WH stripping traffic (V_strip 0.575 kmol/s, `expected:17`, priced at 10.45 MW); the solved
   V_N is about 0.575 x 9.76/10.45 ~ 0.54 kmol/s, L/V in the stripping section rises ~1 %
   and x_B(nC4) moves DOWN slightly (worse bottoms), inside the 1e-2 band.
2. **The duty cannot discriminate the column model** at the level of that gap.  The paper
   prints no feed temperature and does not say how the 10.240 MW was obtained.  The case's
   own feed assumption A1 (flashed inlet against saturated liquid at column P) moves
   Q_reboiler by about 340-360 kW (the liquid's sensible heat over 19.16 K, not just the
   flashed fraction's latent heat), the single column pressure A2 by about 55 kW, and the
   remaining ~124 kW of the 478 kW gap is about 7 K of feed subcooling (section 7).  Success under rule 4g is defined in section 7 with that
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
   in the same grammar (`src/io/InternalStateIO.cpp:164`).  REVISED (review section 5): a
   declared profile seeds the CMO Newton, not the fullMESH, and a CMO converged at the
   EXTERNAL R erases it, so it is NOT a Wang-Henke start for the fullMESH.  The seed route
   is a CMO pre-solve at R (1 + phi_0), announced (section 5); no Wang-Henke refactor.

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
| the seed (section 5): CMO phase at R (1 + phi_0) under `refluxTemperature`, phi_0 from the CMO top with one re-solve (or the WH formula once, `ColumnWangHenke.cpp:664-667`), announced | `DistillationColumn.cpp:3459` neighbourhood (the general reads the CMO phase's R); no WH refactor | S1/S3 |
| column14 to `model fullMESH;` (column15 stays Wang-Henke: section 9 S4) | `tutorials/steady/distillation/column14_klemola_c4_splitter/system/flowsheetDict` (unit block) | S4 |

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
   (38 files under `tutorials/` on 2026-12-08, 21 of them fullMESH).  REVISED (review
   section 7): the grep runs over the WHOLE tree minus `src/ docs/ build/`, for the word
   `model` AND for `method` (`fullMeshWord` reads `model`, else the operation's `method`,
   `ColumnSpec.cpp:76-79`), anchored `^\s*(model|method) +(simultaneous|fullMESH|MESH|NaphtaliSandholm) *;`
   so prose hits (the README files, `column03` header text) drop out.  Re-run in this
   worktree on 2026-12-08 it gives 39 case dictionaries: the 38 above plus
   the pressure-swing methanol/acetone column under `benchmarks/` (`distillation01_methanol_acetone_pressure_swing`) (the list's miss).
   Outside `steady/distillation`: that benchmark, aceticAcid02_plant, acetonePlant,
   optim13/14/15, crystalliser09.  No case uses `method fullMESH;` today (the grep for it
   is empty), but it stays in the pattern so the list stays generated.
   The gates that WRITE their own MESH cases are not frozen; they are RUN (list in 4.2a).
2. (4.2a) MESH gates run instead of frozen: `bin/curate/check_murphree_mesh.py`,
   `check_reactive_mesh.py`, `check_kinetic_mesh.py`, `check_column_two_liquid.py`,
   `check_column_analytic_jacobian.py`, `check_column_liquid_stability.py`,
   `check_column_diagnosis.py`, `check_column_thermo_consistency.py`, and
   `check_set_value.py` (writes `model simultaneous;` at `:46`; `check_energy_closure.py:515`
   also names a `model simultaneous;` column).  All need the coordinator's slot.
3. Wang-Henke cases: the residual is not on their path; the publication helper move is
   text-only.  Their goldens (`--scope` the distillation family) are the proof.
4. The invariants that reach: I1 (permutation on column02, column06, column26, column29b),
   I4 (Murphree E -> 1 on column27_murphree_fullMESH), I5, I6.  None should move; I3
   stays KNOWN-OPEN D-I3 exactly as today.

Reason a full sweep is NOT needed (rule 4): the only shared path is the MESH residual
and the MESH publication; the freeze dumps prove bit equality on every Newton iterate of
every case that enters them, which is stronger than a golden.  Text gates that read the
moved lines (lesson citations by file:line into `ColumnResidual.cpp`/`ColumnPublish.cpp`)
run because lines move: `--gui` and the repoint gate at integration.

### 4.3 What moves, on purpose

column14 (model word, goldens, header sections 7, 8, 10, 14, 15, postDict note at
`system/postDict:108`; column15 keeps `model WangHenke;`, see S4, and moves only its header
text if it cites column14's numbers), `docs/ai/unit-ops.md:1510`, `docs/ai/dict-syntax.md:1297-1301`
if they name the model, `docs/tutorialsGuide-steady.tex:1683-1808`, the Theory Guide
`sec:subcooled-reflux` (`docs/theoryGuide.tex:28326-28349`, whose 9.77 MW sentence is
already stale against 9.762), BRAIN's Distillation row (architect, at integration).

## 5. The seed: "start the fullMESH from the Wang-Henke solution"

Today the fullMESH starts from the CMO phase (`DistillationColumn.cpp:3459`).  The case
header (section 10) records that `model simultaneous` did NOT converge this 75-stage
column from the default start (measured 2026-11-29, exit 2 even at E = 1) -- before C566,
C587 and C550 moved the column numerics, so it must be re-measured, not assumed.

REVISED after review (section 5 of `c603-review.md`): `seedFromDeclaredInterior`
(`DistillationColumn.cpp:277-450`) fills `Tseed/xseed`, which become `u0` of the CMO
Newton (`:1705`, `packSeed`); the fullMESH then starts from the CMO phase's RESULT
(`:3459-3463`), not from the declared profile.  A CMO that converges does so at the
EXTERNAL R with saturated reflux (no energy row, never sees T_R: about 18 % less
rectifying traffic than WH's), so a declared WH profile is erased.  It survives only if the
CMO FAILS and its unconverged iterate is handed on (`:3446-3457`).  "Start the fullMESH
from the Wang-Henke solution" is therefore not what a declared profile does; it starts the
CMO from it.

Seed route (default, announced; S3 measures it):

1. **CMO pre-solve at R_int = R (1 + phi_0)** under `refluxTemperature`, then fullMESH
   with T_R.  CMO + Murphree at R_int IS Wang-Henke's converged system (same Murphree
   definition, same `cmoFeedQuality`, case header 10), so this is a WH start inside the
   existing ladder, with V and L, and no refactor of `ColumnWangHenke.cpp`.  phi_0 comes
   from the CMO's first top (T_1, y_1) with one re-solve (two CMO solves), or the WH `phi`
   formula once (`ColumnWangHenke.cpp:664-667`); the line is announced (the student sees R,
   phi_0, R_int).  The fullMESH row `V_1 = (R+1) D` pulls V_1 back by a linear row in one
   Newton step.  Existing announced fallbacks apply (unconverged CMO seed `:3446-3457`;
   thermodynamic retry `:3669`).
2. **A declared interior** (`0/internalStates/<SECTOR>/splitter`, precedents column16,
   column28) is kept only as a CMO convergence aid if step 1's CMO does not converge from
   its default start; it is not the WH start.
3. **DROPPED from C603:** splitting `solveWangHenke` from its publication (`seed wangHenke;`,
   a refactor of a 905-line file).  If steps 1-2 fail, the item stops at S3 with the
   measured table and the architect decides.

The case header (section 10) records that `model simultaneous` did NOT converge this
75-stage column from the default start (2026-11-29, exit 2 even at E = 1), before C566,
C587 and C550; S3 re-measures it.

## 6. The expected answer

### 6.1 Pre-registered predictions (the build slices compare against these)

| quantity | Wang-Henke today (`expected`) | fullMESH predicted | why |
|---|---|---|---|
| Q_reboiler | 9762.1 kW (`:12`) | 9.76 MW within ~1 % | overall balance; V_1 = (R+1) D on both paths (`ColumnResidual.cpp:444-446`, `ColumnWangHenke.cpp:759`) |
| Q_reboiler_ownEnvelope | 10449.8 kW (`:38`) | = Q_reboiler (closure) | fullMESH traffic is solved, not CMO; the golden row is dropped once it equals the plug |
| Q_condenser | -10152.9 kW (`:11`) | within ~1 % | same V_1, near-identical top |
| L_1 / (R D) | 1.219 (header 7, phi 0.219) | ~1.22 | stage 1 energy row; differs from WH by the non-CMO latent heats |
| x_D(iC4), x_B(nC4) mole | 0.919174 / 0.979722 anchors at 1e-2 (`:57-58`); model +0.57 % / +0.28 % (BRAIN) | inside 1e-2; x_B(nC4) moves DOWN (worse bottoms) | V_strip falls 0.575 -> ~0.54 kmol/s (`expected:17`), L/V stripping rises ~1 % |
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
(a TWO-KEY average: the mean of tray-wise apparent Murphree efficiencies defined on the
pseudo-binary key fraction Y_LK = y_LK/(y_LK + y_HK), p. 4580 eqs 1-3, not a component
efficiency for traces; the engine applies it to every component, an extrapolation the
Theory Guide and header 11 say; back-calculated with the paper's own rigorous simulation: 88 ideal trays, the
efficiencies "open to the same criticism as applies to the correlations").  The paper
prints NO uncertainty on any Table 2 entry, and NO feed temperature.

## 7. Success under the paper's own uncertainty (rule 4g)

**Purities.**  The two key anchors keep their 1e-2 relative band, set on the table's own
internal key-balance inconsistency (~0.9 %, `expected:47-56`).  Pass = both inside.  As
today, column15 (E = 1) passes them too: they certify the major split, not the efficiency.

**Duty.**  The budget, from what the tree holds and the review's arithmetic:
* phi from the goldens, not three figures from the header: `expected:94` gives
  R_internal = 13.9405247696, so phi = 0.218546; Q_c / V_1 = 10152.9 kW / 0.490782 kmol/s =
  20687 kJ/kmol = lambda (1 + phi) gives lambda_top = 16977 kJ/kmol and c_p,L = 140.5
  kJ/(kmol K) (sensible heat 26.40 K).
* A1, the unpublished feed state (REVISED; the earlier 243 kW was only the flashed
  fraction's latent heat): the case's inlet is a saturated liquid at 892.67 kPa, 342.4354 K
  let down adiabatically to 329.5214 K (V/F 0.113955); its enthalpy is hL(z, 342.44 K).
  "Saturated liquid at column P" is hL(z, 323.27 K).  The difference is the liquid's
  sensible heat over 19.16 K: F c_p,L dT = 0.125753 kmol/s x 141 x 19.16 = 340 kW, or 361
  kW at c_p,L ~ 150 (n-butane near 330 K): about 3.4 % of 10.240 MW.  S3 RUNS the q = 1
  alternative of header 3 and READS its Q_reboiler; that number replaces this estimate.
* A2, the single column pressure: 74 valve trays at ~0.7 kPa put the reboiler ~50 kPa above
  the top; d lnP/dT ~ 0.020 /K at 335 K gives T_B ~ +4 K, so H_B rises by B c_p,L dT =
  0.0863 x 150 x 4 ~ 50-60 kW (Q_c unchanged), in the gap's sense (C278's lever,
  `BACKLOG.tsv:272`).
* the remainder of the 478 kW gap (10240 - 9762) is ~124 kW before A2, i.e. ~7 K of feed
  subcooling below its column-pressure bubble point (F c_p,L = 17.7 kW per K), not 13 K.
  Not a claim that the feed was subcooled: the paper leaves the duty undetermined by more
  than the gap.
* the duty's own origin: Table 2 is "Performance Data (Product Flow Rates Adjusted)" and
  the text says only that operating data were gathered from the automation system (p.
  4579).  Whether 10.240 MW is a steam-meter reading or a reconciled/simulated number is
  NOT stated.
* lambda +-1 % is ~83-85 kW, reflux/steam meters +-1 % ~95 kW, heat losses from the 472 m2
  shell ~10-50 kW.  Identified model-side budget: ~4-6 % against a 4.7 % gap, the feed
  term unbounded.

Decision (REVISED): the duty is a COMPARISON, not an `anchor`.  The measured 10.240 MW
sits in the postDict table with the difference (already the case at `system/postDict:108`),
and `expected` carries a comment row (no `anchor` tag) with this budget.  Reasons: the paper
prints no uncertainty and no origin; the predicted -4.7 % would pass a 5e-2 band by 0.3
points, which reads as a band chosen after the prediction; the verdict is fixed by the
overall balance and lambda_top, so an `anchor` tag would count in BRAIN's "cases carrying
anchor rows" a quantity that does not test the column model; the defect it was meant to
catch (the CMO-era 8.09 MW) is caught by the 1e-4 golden on `Q_reboiler_kW` and by
`reboilerClosure`.  Case header 8 and the postDict note say that the plant duty tests the
overhead latent heat and the feed state, not the column.  The anchors stay the two key
purities.  The gain of fullMESH is one duty by solution in place of a bracket by
construction, proved by the closure (section 8), not by the plant.

**The page loses its bracket.**  Today the postDict note shows 9.76 and 10.46 bracketing
10.24; after C603 the home-page column shows one number, about -4.7 %.  The note carries
the budget above in one sentence (feed state ~350 kW, column pressure ~55 kW, unknown
origin of the duty) so a visitor does not read a bare miss (R13).

## 8. Gates (each names its defect; each reads output)

* existing `reboilerClosure` with `fullMesh=true` (`ColumnPublish.cpp:733`): plug ==
  own envelope.  DEFECT it catches here: the residual pricing the reflux at one state and
  the publication at another (a second home).  Already in every runTests mode (rule 4b).
* NEW I7 in `check_column_invariants.py` (nightly tier, S6), REVISED to rule 4e(5) (a gate
  reads, it does not solve): the gate does NOT solve twice.  S6 ships the smallest case that
  produces both outputs in one walk: `column27_murphree_fullMESH` with `refluxTemperature`
  at its own published bubble point T_b, written to full precision (a small shipped case
  beside column27, whose `expected` pins T_b); the walk produces its KPIs and column27's,
  and I7 READS the two published outputs: every KPI within 1e-7 relative, closures 1e-9.  DEFECT: a
  subcooled branch whose limit T_R -> T_bub does not reach the saturated branch (the
  analogue of I4 for E -> 1).
* the Q_c split identity, REVISED: Q_condenserCondensing + Q_condenserSubcooling ==
  Q_condenser is a tautology if the parts are summed to make the whole.  The three KPIs are
  each computed from independent terms (`condenserDuty` for Q_c; the two parts from
  hV(y_D,T_1), hL(y_D,T_bub), hL(y_D,T_R) separately) and the identity is read from the
  column14 run (in `expected`, 1e-9 relative); if S2 cannot compute them independently, the
  identity row is dropped.

## 9. Slices (each short; owned files; smallest evidence)

Every validation run below needs the coordinator's slot (no general runs check_* or
runTests; memory rule 05-12).  Check `SESSIONS.md` for C566/C587/C550 work on
`ColumnResidual.cpp` / `DistillationColumn.cpp` before each brief (collision risk R5).

| slice | model | owns | does | smallest evidence |
|---|---|---|---|---|
| S1 residual | Sonnet | `ColumnSpec.{H,cpp}`, `ColumnState.H`, `ColumnResidual.cpp`, `DistillationColumn.cpp` (the evaluator wiring lines only) | 3.1 refusals; spec fields; `ev.refluxT`; the 2.1 branch via `refluxEnthalpy` | build; FREEZE old/new on the generated list -> FROZEN; scratch column06_fullMESH with `refluxTemperature` = its own distillate T -> same KPIs within 1e-7 |
| S2 publication | Sonnet | `ColumnPublish.cpp`, `ColumnCommon.cpp`, `ColumnInternal.H`, `ColumnWangHenke.cpp` (announcement extraction only) | 2.3: T_bub read, refusal, dStream.T, split KPIs, announcement; E > 1 helper | scratch column14 under fullMESH (from S3's seed or a short case) prints the split, the identity holds, closure PASS; WH column14 text byte-identical |
| S3 convergence + seed | **Opus** | scratch copies of column14/15; `0/internalStates` file only as a CMO aid | section 5 steps 1-2, measured: Newton iterations, Jacobian evaluations (`ColumnWork.H` counters), SINGLE-THREAD wall time (WASM has no threads: no pthread flag in the Makefile; parallel FD at `ColumnLadder.H:66-67` is serial there; estimate ~825 evaluations per dense Jacobian ~7-8 s native, x 10-30 steps), refused trials and min y_j,i; the q = 1 run's Q_reboiler (section 7) | table: seed route, converged?, iterations, Jacobian count, single-thread seconds, the 6.1 quantities against the predictions, the q = 1 duty |
| S4 case | Sonnet | column14 (flowsheetDict, expected, postDict note, 0/internalStates if needed); column15 header text only | DECIDES from S3's single-thread number whether column14 ships on `model fullMESH;` for the browser (home-page column, C567); goldens re-recorded with `--record` (closures refuse above tolerance); header 7, 8, 10, 14, 15 rewritten from S3's numbers; duty a comparison row per section 7; `Q_reboiler_ownEnvelope` golden row dropped once equal to the plug; postDict note carries the budget; column15 STAYS `model WangHenke;` (see below) | `--scope column14,column15` FAIL 0; balances held; the list below |
| S5 docs (rule 4d) | Sonnet | `docs/theoryGuide.tex` sec:subcooled-reflux (+ one sentence in sec:murphree-mesh on E > 1, and one saying that the 119.1 % is a two-key pseudo-binary average and that per-component use on traces is the engine's extrapolation), `gui/src/case/modelDocs.ts` (new `distillationColumn.operation.refluxTemperature` -> `sec:subcooled-reflux`; none exists today, cf. `:499` for murphreeEfficiency), `docs/tutorialsGuide-steady.tex`, `docs/tutorials-catalogue.md` (column14 has no row today), `docs/ai/unit-ops.md`, capability index | equations of section 2 as implemented, validity (total condenser, fullMESH or WH), source | the doc gates at integration; PDFs at integration |
| S6 gate | Sonnet | `bin/curate/check_column_invariants.py`, the small I7 case beside column27 | I7 (section 8): the shipped case plus a gate that reads | the gate run with the new binary PASS, and with S1's branch sabotaged (T_R ignored) FAIL |

Order: S1 -> S2 -> S3 -> S4; S5 and S6 in parallel with S3.  One integration, one
validation at the end: build, FREEZE list (4.2), the MESH gates (4.2a), `--scope`
distillation family + column14/15, `check_column_invariants`, S4's list below, `--gui`
(modelDocs, postDict, moved cited lines), WASM rebuild.

**S4 validation list (REVISED; each read with `git grep` on 2026-12-08):**
* `bin/curate/check_degenerate_limits.py`: column15 is the Wang-Henke single-pass
  representative (`:89`, `:138`, `:191`, `:529`); the WH arm is `WH_MODELS = {"WangHenke"}`
  (`:524`), used at `:762`, `:765`, `:806`, `:820`.  Only column14 and column15 carry
  `model WangHenke;` in `tutorials/` by the anchored grep, so converting both would empty
  the arm.  DECISION: column15 STAYS Wang-Henke (it is also the E = 1 control of header 15)
  and is the representative; only column14 moves.  If S4 converts column15 anyway, it first
  names a replacement by grepping what `column_cases(...)` (`:762`) returns and runs the gate.
* `bin/curate/check_column_thermo_consistency.py:25,76` (column14/15 on SRK, run as probes).
* `bin/curate/check_postprocessing.py:83,856,918` (column14 run in a copy; reads
  `constant/reference/klemola1996_table2.csv`).
* `bin/curate/header_numbers_debt.tsv:117-118` (column14 113, column15 16: header numbers
  move with the rewrite).
* `bin/curate/site_numbers.py:36` (reads column14's `expected`; a kpi comparison row does
  not break it, review verified `:75`).
* `site/index.html:447,470,480` (home-page door to column14, its `expected` anchor rows,
  "A measured industrial column" card).
* `gui/tests/columnStageSheet.test.ts:35,69,79,164,270` and
  `gui/tests/fixtures/c337_column14_klemola_c4_splitter.json` (REAL engine output: the
  fixture is regenerated from the new run, then the test read), and
  `gui/tests/displayUnitsInPlots.test.ts:6` (column15 plots: unchanged if it stays WH).
* the MESH gates of 4.2a, `--gui`, and the home-page browser cost (R11).

## 10. Risks (named)

* **R1 convergence.**  75 stages, 9 components, E = 1.191, the CMO phase failed here on
  2026-11-29.  Mitigation: section 5 order.  If all three fail, the item stops at S3 with
  the measured table and the architect decides.
* **R2 cost** (see R11 for the browser).  Murphree -> dense FD Jacobian: 75 x 11 = 825 unknowns, about 826
  residual evaluations per Jacobian, each pricing 75 stages of UNIFAC + SRK K-values.
  Wall time unmeasured; WH costs 13.6 s today (backlog row).  A Murphree-structured
  Jacobian (y_j as unknowns keeps block-tridiagonal) is its own item, not C603.
* **R3 E > 1 overshoot.**  y_j = y_{j+1} (1 - E) + E y*_j is negative when
  y*_j < 0.16 y_{j+1} (E = 1.191).  A trace (propane is light; the pentanes heavy) falling
  that fast between trays gives a negative vapour fraction -> refused trial or a wrong
  hV.  WH's effective-K form may hide it.  Review: n-pentane can cross zero just above the
  feed (effective ratio ~0.15 against 0.16); 119.1 % is a pseudo-binary two-key average, so
  this is the engine's extrapolation.  S3 counts refused trials and prints min over j,i of
  y_j,i; a clamp would be a silent crutch and is not designed here.
* **R4 the duty is confounded** (section 7), so it is a comparison, not an anchor.  Said in
  the postDict note and the header.
* **R5 collisions** with C566 / C587 / C550 on the same two files.  Small diffs; check
  SESSIONS.md before each brief.
* **R6 CMO seed at the external R** while the answer needs ~22 % more internal liquid:
  Newton travel.  Answered by the section 5 route (CMO at R (1 + phi_0) is the default
  seed, announced); S3 measures it.
* **R7 golden churn** limited to column14/15 by construction; anything else that moves
  is a defect of S1/S2, found by the FREEZE compare.
* **R8 the single column pressure (A2)** stays: the stripping section is modelled cold.
  Not in C603.
* **R9 Wang-Henke keeps its phi loop.**  C603 removes it from the rigorous path only;
  the Theory Guide must say both.
* **R10 the distillate at T_R.**  Table 2 does not say the distillate leaves at 18.5 C;
  the WH precedent assumes one drum.  REVISED (review section 6): this changes Q_c ONLY, by
  D c_p dT = 0.0394 kmol/s x 141 x 26.4 = 147 kW (D = 142.023556 kmol/h) if wrong.  Q_reb =
  H_B - H_F + V_1 hV(y_1,T_1) - R D hL(y_D,T_R) does not contain the distillate's T (a
  warmer distillate lowers |Q_c| and raises H_D by the same amount), so the duty
  comparison is insensitive to R10; the condenser duty, not measured in Table 2, is not.
  Declared in the header as an assumption.
* **R11 the browser.**  column14 is the home-page column and opens in the app; the WASM
  build has no threads, so the dense Murphree FD Jacobian is serial there.  Estimate from
  WH's 13.6 s for ~1556 passes (~9 ms per 75-stage evaluation): one Jacobian ~825
  evaluations ~7-8 s native single thread, x 10-30 Newton steps ~ 1-4 minutes, slower in
  WASM.  S3 measures single-thread wall time; S4 decides the case's model on that number
  (and the suite slot: it may join the slowest jobs).  Later item, not C603: the Murphree
  dependence of y_j on stage k decays as 0.191^(k-j), so a banded FD Jacobian is a
  near-exact Newton.
* **R12 gates and surfaces that read column14/15 by name**: the S4 list in section 9.
* **R13 the page loses its bracket** (9.76 and 10.46 around 10.24 become one number): the
  postDict note carries the section 7 budget in one sentence.

## 11. Questions an independent reviewer must challenge
(Answered in `c603-review.md`; kept for the record; the ten resulting changes are listed
at the top.)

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

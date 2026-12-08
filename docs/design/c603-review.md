# C603 -- independent review of `c603-fullmesh-subcooled-reflux.md`

Reviewer, read-only, 2026-12-08, worktree `c603-klemola` at a930b9e84f.  No build, no
run (a full sweep held the laptop).  Every verdict below was derived from the code
(paths relative to `src/unitOperations/distillation/` unless written out), from
column14's files, and from Klemola & Ilme, IECR 35 (1996) 4579 (pdftotext of
`~/Choupo-Literature/Articles/Distillation/klemola1996-butane-fractionator-distillation-efficiencies.pdf`,
pp. 4579-4581).  The design's line citations were spot-checked and hold
(`ColumnResidual.cpp:446`, `:485`, `:511`; `DistillationColumn.cpp:3459`, `:3566`;
`ColumnSpec.cpp:150`; `ColumnPublish.cpp:733`).

## Verdicts in one line each

| # | point | verdict |
|---|---|---|
| 1 | fullMESH Q_reb lands near WH's 9.76 MW | AGREE, and stronger than the design says: Q_reb is fixed by the overall balance and the overhead's latent heat; no physical term is added by fullMESH |
| 2 | feed-state budget 243 kW, 13 K subcooling for the rest | DISAGREE on the number: A1 vs q = 1 is about 340-360 kW, not 243 (the sensible heat 323.3 -> 329.5 K was left out); the 13 K becomes about 7 K; the pressure drop (A2) adds about 57 kW in the gap's sense |
| 3 | reflux at T_R in stage 1's energy row; no phi loop; Jacobian | AGREE |
| 4 | Murphree E_MV = 1.191 in fullMESH | AGREE as implemented; UNSURE on traces (paper's E is pseudo-binary) -- measure, do not clamp |
| 5 | declared WH `stageProfile` = "start from Wang-Henke" | DISAGREE: it seeds the CMO Newton, not the fullMESH; a converged CMO at the EXTERNAL R erases it |
| 6 | distillate at T_R (one drum) | AGREE to keep it; DISAGREE with R10's arithmetic: Q_reb does not move with the distillate's T, only Q_c does |
| 7 | byte-identity case list and method | DISAGREE as complete: the grep misses `benchmarks/` and the gates that write their own MESH cases; method (FREEZE compare) is right |
| 8 | slice order and risks | AGREE on order; four risks missed (WASM single-thread cost on the home-page column, gates that read column14/15 by name, the bracket disappearing from the page, the seed rung) |
| 9 | duty as `anchor` at 5e-2 | DISAGREE: make it a comparison row, not an anchor |

## 1. Does fullMESH's Q_reb have to land near Wang-Henke's?  AGREE

Both paths publish `Q_reboiler = dH - Q_c` (WH `ColumnWangHenke.cpp:794-797`; MESH
`ColumnPublish.cpp:644-645`).  Every term is priced by the same functions on the same
surface: `columnEnthalpySurface` (WH `:130`, MESH `DistillationColumn.cpp:881`),
`feedEnthalpy` on the same resolved feed (WH `:795`, MESH `ColumnPublish.cpp:620`),
and `condenserDuty` with `Vtop = (R+1) D` (WH `:759`; MESH `top.Vtop = V[0]`,
`ColumnPublish.cpp:560`, and `V[0] = (R+1) D` is a residual row, `ColumnResidual.cpp:446`).
With the distillate pinned (no `distillateCarried`), `condenserDuty` is
`-Vtop [hV(y_D,T_1) - hL(y_D,T_cond)]` (`ColumnEnthalpy.cpp:225`).  Substituting:

    Q_reb = H_B - H_F + V_1 hV(y_1,T_1) - R D hL(y_D,T_R)

V_1, R, D are specifications; the only things the column model can move are y_1, T_1,
x_B, T_B -- the product states.  Neither path carries heat losses, a pressure profile,
or any term the other lacks.  The Murphree vapour priced at T_j (`ColumnResidual.cpp:387-390`)
enters this sum only at the top, through hV(y_1, T_1): with E = 1.191 the vapour is a few
thousandths richer than y*_1, its dew point is below T_1 by hundredths of a kelvin, worth
V_1 c_pV dT ~ 0.49 x 100 x 0.05 ~ 2 kW.  So the 9.76 MW prediction is right.

What follows, and the design should say it plainly: with V_1 fixed by two flow meters,
`Q_reb ~ V_1 lambda_top (1 + phi) - 391 kW` (the 391 kW is `Q_boundary_kW`,
`expected:35`).  The plant duty therefore tests the package's LATENT HEAT of the overhead
and the FEED enthalpy, not the column model.  A 1 % error in lambda_top is 83 kW; a 1 %
error in the reflux meter is ~95 kW.  Item (4) of C603 tests nothing the closure plus
the overall balance does not already fix.  One collateral change the design underplays:
fullMESH removes the WH stripping traffic (V_strip 0.575 kmol/s, `expected:16`, priced
at 10.45 MW); the solved V_N will be about 0.575 x 9.76/10.45 ~ 0.54 kmol/s, so
L/V in the stripping section rises ~1 % and x_B(nC4) drops slightly.  Inside the 1e-2
band, but the prediction row "x_B inside 1e-2" should name the direction (worse bottoms).

## 2. The feed-state budget.  DISAGREE on the number

The case's A1 feed is a saturated liquid at 892.67 kPa and 342.4354 K, let down
adiabatically (header section 3; `0/feed` T 329.5214 K, V/F 0.113955).  Its enthalpy
equals hL(z, 342.44 K).  The alternative "saturated liquid at column P" is hL(z, 323.27 K).
The difference is the LIQUID's sensible heat over 19.16 K, not V/F x lambda:

    F c_pL dT = 0.125753 kmol/s x 141 kJ/(kmol K) x 19.16 K = 340 kW   (c_pL from the goldens)
    with c_pL ~ 150 (n-butane liquid near 330 K)                     = 361 kW

The design's 243 kW is only the flashed fraction's latent heat; the sensible heating of
the whole feed from 323.27 to 329.52 K (F c_pL x 6.25 K = 111 kW) is missing.  So A1
alone is ~3.4 % of 10.24 MW, the remainder of the gap is ~124 kW, i.e. ~7 K of feed
subcooling below its column-pressure bubble point, not 13 K.  The design's conclusion
("the paper leaves the duty undetermined by more than the gap") is STRENGTHENED.

Two more items, both in the gap's sense, missing from section 7:
* A2, the single pressure.  74 valve trays at ~0.7 kPa per tray put the reboiler ~50 kPa
  above the top; d lnP/dT = lambda/(R T^2) ~ 0.020 /K at 335 K gives T_B ~ +4 K, so
  H_B rises by B c_pL dT = 0.0863 x 150 x 4 ~ 50-60 kW (Q_c unchanged).  This is C278's
  lever (`BACKLOG.tsv:272`).
* The duty's own origin: Table 2 is "Performance Data (Product Flow Rates Adjusted)"
  and the text says only "operating data were gathered from the automation system
  including flow rates and temperature and pressure data" (p. 4579).  Whether 10.240 MW
  is a steam-meter reading or the authors' reconciled/simulated number is NOT stated.

Small corrections: phi need not be taken to three figures from the header.
`expected:94` gives R_internal = 13.9405247696, so phi = 0.218546, lambda_top = 16977
kJ/kmol, c_pL = 140.5 kJ/(kmol K).  Heat losses from an insulated 472 m2 shell are of
order 10-50 kW, not a large item.

Decision for S3 (cheap, no estimate needed): run the q = 1 alternative already described
in header 3 and READ its Q_reboiler; put that number, not an estimate, in the budget.

## 3. Reflux at T_R in stage 1's energy row.  AGREE

* The branch is correct physics: R D h_R + V_2 hV_2 = L_1 hL_1 + V_1 hV_1 with L_1 an
  unknown (`ColumnResidual.cpp:509-512` today, same structure).  L_1 is solved by the row;
  its coefficient hL_1 is non-zero, so the row is well posed; no phi loop.  Same fixed point
  as WH's (1 + phi) with phi = sensible/latent (`ColumnWangHenke.cpp:665-667`), except
  WH's latent is hV(x_D,T_1) - hL(x_D,T_bub) on the CMO traffic and fullMESH's is the
  stage-1/stage-2 enthalpies: the ~1.22 prediction is right to within the non-CMO terms.
* The publication then closes with the residual: `condenserDuty` prices
  `hL(y_D, Tcond)` with `Tcond = dStream.T` (`ColumnPublish.cpp:559`) and `H_D` at the
  same T, so with `dStream.T = T_R` the stage-1 row, Q_c and H_D price the reflux and
  the distillate at the one state; `reboilerClosure(..., fullMesh)` (`:733`) will catch
  a second home.  `ColumnTopStates.Tcond` (`:651-652`) reads `dStream.T` too -- the
  sizer sees T_R, as it does today on WH (`ColumnWangHenke.cpp:832`).  Say it in S2.
* Jacobian: without Murphree the new row reads stage 1 (x, T, V, L via y_D, hV_1, hL_1)
  and stage 2 (V_2, x_2, T_2): block-tridiagonal holds, and it is cheaper than today's
  (no inner bubble point at 1e-12).  On column14 Murphree makes it dense anyway
  (`DistillationColumn.cpp:3566`), so the Jacobian question is cost, not completeness.
  FD needs no new code: AGREE.
* hL(y_D, T_R) below the bubble point of a mixture with 7 % propane (propane Psat at
  291.65 K ~ 7.9 bar > 6.586 bar): the liquid model is the same one WH already evaluates
  there (`ColumnWangHenke.cpp:664`); no new exposure.

## 4. Murphree 1.191 in fullMESH.  AGREE as implemented; UNSURE on traces

* Recursion `y_j = y_{j+1} + E (K_j x_j - y_{j+1})`, reboiler excluded, stage 1 included
  under a total condenser (`DistillationColumn.cpp:867-875`); summation rows force
  sum y*_j = 1, so every stage liquid is at its bubble point.  Correct.
* The vapour at T_j: with E > 1 it is lighter than y*_j, so it is slightly SUPERHEATED
  relative to its own dew point at T_j -- no subcooled vapour, no sign error.  Energy
  bias of the choice is internal (cancels between stages) except at the top (section 1,
  ~2 kW).  No duty bias worth naming.
* Negative traces: y_j,i < 0 iff y*_j,i < (1 - 1/E) y_{j+1},i = 0.160 y_{j+1},i
  (design's 0.16, confirmed).  For a heavy trace in the rectifying section the per-tray
  ratio y*_j/y_{j+1} ~ 1/A with A = L/(K V) ~ 0.93/K: i-pentane (K ~ 0.35) 0.38,
  n-pentane (K ~ 0.27) 0.29 -- above 0.16, but the effective ratio
  1 - E (1 - r*) is then ~0.17 and ~0.15: n-pentane can cross zero just above the feed.
  This is an EXTRAPOLATION of the paper's number: the 119.1 % is the AVERAGE of tray-wise
  apparent Murphree efficiencies defined on the PSEUDO-BINARY key fraction
  Y_LK = y_LK/(y_LK + y_HK) (p. 4580, eqs 1-3, steps 1-7), not a component efficiency for
  pentanes.  WH applies the same constant to every component, so this is not new to
  C603, but the Theory Guide and header 11 should say it.  S3 counts refused trials and
  prints min_j,i y_j,i; no clamp (agree with the design).

## 5. The seed.  DISAGREE

`seedFromDeclaredInterior` fills `Tseed/xseed` (`DistillationColumn.cpp:277-450`), which
become `u0` of the CMO Newton (`:1705`, `packSeed`).  The fullMESH then starts from the
CMO phase's RESULT (`:3459-3463`, w0 from the CMO x, T, V, L), not from the declared
profile.  If the CMO phase converges, it converges at the EXTERNAL R with saturated
reflux (the CMO residual has no energy row and never sees T_R) -- a column with ~18 %
less rectifying traffic than WH's -- and the WH profile is gone.  It survives only if the
CMO FAILS and its unconverged iterate is handed on (`:3446-3457`).  So step 2 is not
"start the fullMESH from the Wang-Henke solution"; it is "start the CMO from it".

The cheap in-process route the design lists as an optional aid is the right default:
the CMO phase at R_int = R (1 + phi_0).  CMO + Murphree at R_int IS Wang-Henke's
converged system (same Murphree definition, same `cmoFeedQuality`, case header 10), so a
CMO phase at R_int is a WH start inside the existing ladder, with V and L, and with no
refactor of `ColumnWangHenke.cpp`.  phi_0 from the CMO's first top (T_1, y_1) with one
re-solve (two CMO solves, or reuse the WH `phi` formula `ColumnWangHenke.cpp:664-667`
once, announced).  The fullMESH row `V_1 = (R+1) D` then pulls V_1 back by a linear row
in one Newton step.  Step 3 (splitting `solveWangHenke`) should be DROPPED from C603.

## 6. Distillate at T_R.  AGREE to keep; R10's arithmetic is wrong

One drum is the normal plant (subcooled condenser outlet, reflux and distillate pumped
from the same drum) and is WH's precedent (`ColumnWangHenke.cpp:686-690`).  But R10
says the assumption "changes Q_c and Q_reb by 147 kW".  It changes Q_c only: a warmer
distillate lowers |Q_c| by D (hL(T_bub) - hL(T_R)) and raises H_D by the same amount, so
`Q_reb = dH - Q_c` is unchanged (formula in section 1: the distillate's T does not
appear).  The duty comparison is insensitive to R10; the condenser duty (not measured in
Table 2) is not.

## 7. Byte-identity proof.  Method AGREE; list DISAGREE

FREEZE dumps compared old/new is stronger than goldens: agree.  The generated list
misses:
* the pressure-swing methanol/acetone column under `benchmarks/` (a fullMESH word
  outside `tutorials/`).  The grep must run over the whole tree minus `src/ docs/ build/`.
* the gates that write their own MESH cases (`bin/curate/check_murphree_mesh.py`,
  `check_reactive_mesh.py`, `check_kinetic_mesh.py`, `check_column_two_liquid.py`,
  `check_column_analytic_jacobian.py`, `check_column_liquid_stability.py`,
  `check_column_diagnosis.py`, `check_column_thermo_consistency.py`): run those gates,
  do not try to FREEZE them.
* `method` as the word: `fullMeshWord` reads `model`, else the operation's `method`
  (`ColumnSpec.cpp:76-79`).  No tutorial uses `method fullMESH;` today (grep empty), but
  the grep must include it so the list stays generated.
The README hits (column03, 26*, 29*, stripper01/02) are prose; their flowsheetDicts are
already on the list.

## 8. Slice order and risks missed

Order S1 -> S2 -> S3 -> S4, S5/S6 parallel: AGREE.  Missed:
* **R11 the browser.**  column14 "opens already in the app" and is the home-page column
  (C603 row, C567 in `BACKLOG.tsv`).  The WASM build has no threads (no pthread flag in
  the Makefile), so the parallel FD (`ColumnLadder.H:66-67`) is serial there.  Estimate
  from WH's cost (13.6 s for ~1556 passes, ~9 ms per 75-stage evaluation): one dense
  Jacobian ~825 evaluations ~ 7-8 s native single-thread, x 10-30 Newton steps ~ 1-4
  minutes, slower in WASM.  S3 must measure single-thread wall time; S4 decides on that
  number (and the suite slot: it may join the slowest jobs).  Note for a later item, not
  C603: the Murphree dependence of y_j on stage k decays as |1 - E|^(k-j) = 0.191^(k-j)
  (1e-7 by ten stages), so a banded FD Jacobian is a near-exact Newton.
* **R12 gates and surfaces that read column14/15 by name**: `check_degenerate_limits.py`
  (column15 as a WANG-HENKE representative, `:89`, `:138`, `WH_MODELS` `:524`),
  `check_column_thermo_consistency.py:25,76`, `check_postprocessing.py`,
  `bin/curate/header_numbers_debt.tsv`, `bin/curate/site_numbers.py` (reads the stream
  anchors; a kpi anchor does not break it, verified `:75`), `site/index.html`,
  `gui/tests/columnStageSheet.test.ts`, `gui/tests/displayUnitsInPlots.test.ts` and the
  fixture `gui/tests/fixtures/c337_column14_klemola_c4_splitter.json`.  S4's validation
  list must name them; the design's (build, FREEZE, `--scope`, invariants, `--gui`)
  misses the first four.
* **R13 the page loses its bracket.**  Today the postDict note (`system/postDict:108`)
  shows 9.76 and 10.46 bracketing 10.24.  After C603 the home-page column shows one
  number, -4.7 %.  The table note must carry the budget of section 2 above in one
  sentence, or the first thing a visitor reads is a miss.
* **I7 vs rule 4e(5).**  I7 solves twice inside a gate.  "A gate reads, it does not
  solve": ship the smallest case that produces it (column27 with `refluxTemperature` at
  its own published bubble point, full precision) so the walk produces both outputs and
  I7 reads them.  The Q_c split identity is a tautology if computed as a sum; compute
  Q_c with `condenserDuty` and the parts separately, or drop the identity row.

## 9. The duty row.  DISAGREE with `anchor` at 5e-2

* The paper prints no uncertainty and does not say how the duty was obtained (section 2).
* The identified model-side budget (feed state ~350 kW, A2 ~55 kW, lambda +-1 % ~85 kW,
  meters +-1 % ~95 kW, losses ~10-50 kW) is ~4-6 % against a 4.7 % gap, and the feed
  subcooling term is unbounded.
* The predicted -4.7 % passes a 5e-2 band by 0.3 points.  A band whose edge falls just
  beyond the pre-registered value reads as chosen after it, whatever the intent.
* The verdict is fixed by the overall balance and lambda_top (section 1), so an
  `anchor` tag would count in BRAIN's "cases carrying anchor rows" a quantity that does
  not test the column model.
* The defect it is said to catch (the CMO-era 8.09 MW) is caught already by the 1e-4
  golden on `Q_reboiler_kW` and by `reboilerClosure`.

Make it a comparison: the measured 10.240 MW in the postDict table with the difference,
and in `expected` a comment row (no `anchor`) carrying the budget.  The anchors stay the
two key purities.

## Must change before building

1. Section 7 budget: replace 243 kW by the liquid-sensible figure (~340-360 kW, or the
   number READ from the q = 1 run in S3); 13 K -> ~7 K; add A2 (~55 kW) and the unknown
   origin of the 10.240 MW.  Take phi = 0.218546 from `expected:94`.
2. Duty row: comparison, not `anchor` (point 9); say in header 8 and the postDict note
   that the plant duty tests the overhead latent heat and the feed state, not the column.
3. R10: Q_reb is invariant to the distillate's temperature; only Q_c moves.
4. Seed (section 5): step 2 does not start the fullMESH from WH.  Replace step 2 and 3 by
   "CMO phase at R (1 + phi_0), phi_0 from the CMO top, one re-solve, announced" as the
   seed route under `refluxTemperature`; keep the declared profile only as a CMO aid;
   drop the WH refactor from C603.
5. FREEZE list: grep the whole tree (`benchmarks/` included) for `model|method`; run the
   MESH gates listed in 7 instead of freezing them.
6. S4 validation reach: add `check_degenerate_limits`, `check_column_thermo_consistency`,
   `check_postprocessing`, `header_numbers_debt.tsv`, `site_numbers`, the GUI fixture
   and tests for column14; decide whether column15 leaves the WH representative role of
   `check_degenerate_limits` and name its replacement.
7. S3 measures single-thread wall time and Newton/Jacobian counts (R11); S4 decides the
   case's model on that number for the browser.
8. Prediction table: x_B(nC4) moves DOWN (less stripping vapour); Q_reboiler_ownEnvelope
   golden row dropped once equal to the plug.
9. I7 as a shipped small case read by the gate (rule 4e(5)); the Q_c split identity
   computed from independent terms or dropped.
10. Header 11 / Theory Guide: the 119.1 % is a pseudo-binary average of tray-wise apparent
   efficiencies; applying it per component to traces is the engine's extrapolation.

# C677 -- rate-based columns with feeds, products and chemical reaction

*Design record, 2026-12-26, written by a design general for the architect.  No file of the
repository was changed, nothing was compiled, nothing committed.  Engine facts carry the `file:line` they were read at
(tree at `19ea6a9746`).  Every run named here was made on a scratch copy with the shipped `choupoSolve`.  Every number
is either read at the place named or printed by one of five scratch scripts kept beside this file (`checks.py`,
`r9.py`, `r9b.py`, `s1_exact.py`, `b3_witness.py`; section 6.5).  `packed/` abbreviates
`src/unitOperations/separation/packed/`, `distillation/` abbreviates `src/unitOperations/distillation/`.*

*Not read for this record: any paper (the literature folder is not on this machine), DEV.md beyond the entry "C329,
WHO THE RATE-BASED COLUMN IS FOR", the C715 design (it lives in a private cache that is not here), and the C++ of
`PackedAbsorber.cpp` between lines 500 and 1150 (the bed loop).  The external technical note of 2026-12-12 was not
available; only its summary in the backlog row.*

---------------------------------------------------------------------------------------------

## 1. Bad news first

1. **The backlog row describes an engine that no longer exists.**  C677 says the only rate-based model is a packed bed
   at total reflux.  Since 2026-12-14 the engine also has `packedAbsorber` (C715): an OPEN counter-current packed
   section with two feeds and two products, several transferring solutes, an energy balance per phase, a reaction
   source in the bulk liquid or on a catalyst, and a numerically resolved electrolyte film with one kinetic step.
   Steps 0, 1, most of 4 and part of 5 of the sequence the row "adopted" are landed, in another unit than the row
   names.  Both analytic checks of the row are already gates.  Section 2.5 lists what is stale, line by line.
2. **What Vítor asked for is still not there for distillation.**  `model rateBased;` is binary, total reflux, no feed,
   no product, no reaction (`distillation/RateBasedSegment.cpp:122-155`). A reactive distillation column by rate
   cannot be run today.  It is three slices away (feeds and products; three or more components; the reaction source),
   and its measured anchor is blocked on packing data that is not in the tree (section 6.4).
3. **Two decisions on the record contradict each other and only the architect can settle them.**  C677 (12-12, OPEN,
   rank 31) adopts finite reflux, multicomponent and a numerical film.  C329 (decision of 12-14, two days later) says
   finite reflux, Maxwell-Stefan, the numerical multi-reaction film and the Jacobian condensation "FICAM tema de
   mestrado". C1065 (12-24) then says "a destilação rate-based completa fica no C677".  This design assumes C677
   holds; if C329's decision holds, slices D1-D3 below leave this item and the item ends at S3.
4. **A live defect:** a `feed` wired to a `rateBased` column is accepted at exit 0 and ignored
   (`RateBasedSegment.cpp:116-121`, note RB-10: the refusal at `:122` cannot fire for `feed` and `inputStreams`
   because the flowsheet strips them before the unit reads its dictionary).  A student who wires a feed gets a
   total-reflux answer with no warning. Slice D1 removes it by reading the feed; until then it stays.
5. **The reactive absorber over-predicts every measured run it can compute, and refuses four of the twelve.**  Model
   recovery is 3.7 to 14.2 points above the measured one in the six runs below 100 %
   (`packedAbsorber06_tontiwachwuthikul_T01/README.md:19-34`); T2, T3, T5 refuse in the slow regime and T6 stops its
   outer iteration.  These are comparison rows, not anchors, and they cannot honestly become anchors as they stand
   (section 6.4).
6. **The reactive film is isothermal.**  `interface speciatedBulk;` and `reactiveFilm` refuse `energy adiabatic;`
   (`packed/PackedAbsorber.cpp:327-331`).  The heat of reaction of CO2 in caustic is therefore not in any column
   today; only the molecular reaction source carries its heat (through the formation datum).
7. **The two packed kernels duplicate each other** (section 2.4): `packed::solveSection` and the `rateBased` segment
   are two box-scheme, block-tridiagonal, two-film plug-flow solvers with different unknowns.  This design does not
   merge them (a merge is a full sweep with no new capability) and says where each stops.
8. **Three things the reactive-absorption lesson names as weak need `src/thermo/` and are therefore blocked** under
   the integrating session's limit: density and viscosity of the caustic liquor (today water's at every strength), ion
   transport for an amine system, and a liquid-film thermodynamic factor.

---------------------------------------------------------------------------------------------

## 2. What exists today

### 2.1 The rate-based distillation segment (`model rateBased;`)

* Dispatch: `distillation/DistillationColumn.cpp:526` (`if (method == "rateBased") return
  solvePackedReadingRecord(..., true)`), before any column specification is parsed.  This matters for reach: a slice
  that stays inside `RateBasedSegment.cpp` does not touch the path every column goes through.
* Model (`distillation/RateBasedSegment.H:36-98`): binary packed bed at total reflux, M segments, 5n + 5 = 15 unknowns
  per segment (y, x, yI, xI, w, T_V, T_L, T_I, v, l), rows = bulk component balances, summations, interface
  equilibrium, two film rows on the light key, two bulk energy rows and the interface energy continuity (the
  bootstrap).  Reboiler = equilibrium stage with a DECLARED liquid composition; condenser total, L_0 = V_0.
  Block-tridiagonal Newton, audited against the dense Jacobian.  Residual: `RateBasedSegment.cpp:569-655`.
* Refusals by name (`RateBasedSegment.cpp:122-171`): `reaction`; `feeds`, `sideDraws`, `refluxRatio`,
  `distillateRate`, `distillateRecovery`, `bottomsRate`, `boilupRatio`, `feedStage`; tray keys; no `packing {}`; more
  than two components (`:148-150`); a reactive package (`:154`); a non-ideal vapour (`:157`); a mixed Henry group
  (`:171`).
* It already prints what C755's R9 asks, for itself: lambda per segment (`:440`), H_OG = H_G + lambda H_L (`:453`,
  `:489`), the liquid film's share (`:890-891`, printed `:984`) and the HETP (`:1065`, `:1087`).
* RUN (`ratebased05_billetSchultes_pall25_c6c7`, scratch copy, 6.4 s): exit 0; 100 segments, 1500 unknowns, off-band
  |J| 0; HETP 0.465829 m; liquid film's share min 0.182, mean 0.194, max 0.228; discretisation estimate 9.3e-5;
  reboiler duty VERIFIED by a second route.
* Cases: ratebased01-06 (the row says 01-05; 06 is the Onda variant) and two more directories that carry the word;
  gate `bin/curate/check_ratebased_segment.py` (limit, conservation, independence, refusals).
* Not built since the row was written: no general reflux, no feed, no ternary.  The ternary DESIGN exists
  (`docs/design/c329-ratebased-ternary.md`) and its property slice B2a is in the package (`rule VignesKooijmanTaylor;
  reduction Wilke;`, `src/thermo/ThermoPackage.H:1069`, `ThermoPackage.cpp:4976`), so the n-component segment no
  longer waits on `src/thermo/`.

### 2.2 The packed absorber (`type packedAbsorber;`), built under C715

* Unit: `packed/PackedAbsorber.{H,cpp}` (1692 lines); kernel `packed/PackedSection.{H,cpp}`. `inputs ( gasIn liquidIn
  ); outputs ( gasOut liquidOut );` gas in at the bottom, liquid in at the top, direction (absorbing or stripping) a
  RESULT per solute (`PackedAbsorber.H:32-38`).
* Kernel rows (`packed/PackedSection.H:39-49`), per cell and solute, box scheme: `G_k - G_{k+1} - W_k = 0`, `L_k -
  L_{k-1} + W_k = 0`, `W_k - A_k Ky (m xbar - ybar) = 0`, `1/Ky = 1/(ky drift) + m/kx`; the interface is eliminated in
  closed form.  The solvent and the carrier are confined in the isothermal kernel.
* Thermal block (`PackedSection.H:55-77`), `energy adiabatic;`: the solvent transfers, T_G, T_L, T_I per cell, block
  3(n_s + 1) + 3; the heat of absorption is W (Hbar^V - Hbar^L) and is never a source term.
* Reaction source (`PackedSection.H:79-88`, read at `PackedAbsorber.cpp:189-191`, rules `:348-361`): `reaction { locus
  bulk | catalyst; }` with a RATE law, adiabatic only; the liquid row becomes `L_k - L_{k-1} + W_k - S_k = 0`; no
  extent unknown and no heat-of-reaction term (the rows price on the formation datum).  `locus film;` is REFUSED for
  the molecular interface (`:357-361`).  One record, one locus (case 96); a rate or a K_a, never both (97).
* Interfaces (`packed/InterfaceModel.H`, `enum class InterfaceKind`): `molecularHenry` (default), `speciatedBulk`
  (bulk speciated on the package's network, physical film on the free species, E = 1), `reactiveFilm` (bulk at full
  equilibrium; the film solved by `solveElectrolyteFilm` with CO2aq + OH- -> HCO3- kinetic, Nernst-Planck with
  electroneutrality per node; `packed/ReactiveFilmInterface.H:31-67`, `packed/ElectrolyteFilm.H:31-90`).  Both phases
  take W = A_k J0 (apparent flows are reaction invariants).  The slow regime (Ha < 3 AND Da_b < 10 in any cell) is
  refused with both numbers.
* Gas film at a finite flux: `gasFilm highFlux;` (`PackedAbsorber.cpp:262-272`, `packed/HighFluxFilm.H`).
* The linear reactive film in closed form: `packed/LinearReactiveFilm.{H,cpp}` (a = Ha coth Ha, b = Ha / sinh Ha, J0,
  Jdelta, C_I with a gas film in series).  It is read by the props bench only
  (`tutorials/props/reactor/reactiveFilm01_testB`); the BED does not use it.
* Kinetics records: `data/standards/assets/PohoreckiMoniuk1988-CO2-OH.dat`, `Aboudheir2003-CO2-MEA.dat` (no bed case
  uses the second).

RUNS on scratch copies (one at a time):

| case | time | what it printed |
|---|---|---|
| `packedAbsorber01_CO2_N2_water_isothermal` | 0.7 s | recovery 94.3091 %, N_OG 8.485, H_OG 0.943 m, closure 0, 5 outer passes, discretisation 3.8e-6; mass, elements, energy HOLD |
| `packedAbsorber02_NH3_air_water_adiabatic` | not timed | recovery 99.9705 %, N_OG 10.640, H_OG 0.376 m |
| `packedAbsorber05_CO2_NaOH_reactive` | 9.7 s | ISOTHERMAL; recovery 44.8029 %, E 11.517 to 12.196, Ha 11.591 to 12.237, Da_b >= 1.187e4; element closure per cell 9e-15; the k_OH record prints AAD 15.3 % against its own Table 5 and "OUTSIDE" its band; 360 film solves |
| `packedAbsorber07_catalytic` | 10.9 s | ADIABATIC; extent -5.90665e-6 kmol/s; energy gap of the four end streams 9.5e-11 kW; element closure per cell 1.7e-15; film share at most 0.0456 |

### 2.3 Reusable pieces, and where each lives

| piece | home | read by |
|---|---|---|
| k_G, k_L, a_e, holdup, dP, flood (Billet-Schultes, RBF, Delft, Onda) | `distillation/Packing{BS,RBF,Delft,Onda}.{H,cpp}`, block reader `PackingRecord.cpp` | both units |
| film heat coefficients by the analogy | `packingRecord::filmHeatCoefficients` (`RateBasedSegment.cpp:511`) | both units |
| rate law of a reaction (built-in and case `expression`) | `columnReaction::rate` (`distillation/ColumnReactionRate.H:44`) | equilibrium column, packed absorber |
| reaction reader with `locus` | `columnInternal::readPackedReaction` (`distillation/ColumnSpec.cpp:929`) | packed absorber |
| closed-form linear film | `packed/LinearReactiveFilm.H` | props bench only |
| electrolyte film and its speciation | `packed/ElectrolyteFilm`, `packed/FilmSpeciation` | packed absorber |
| heat of the aqueous reactions in the liquid enthalpy | `src/thermo/AqueousCaloric.cpp:162` (C631), `ThermoPackage.H:782` | not yet by any packed unit |
| R9 formula (H_OG, HETP, liquid share at a lambda) | `src/propertyOps/PackingCorrelation.cpp:149-163` | props operation `packingCorrelation` |

### 2.4 Where they duplicate each other

* **Two section solvers.**  `packed::solveSection` (unknowns: component FLOWS G, L and the transfer W; interface
  eliminated; solvent and carrier special) and the `rateBased` segment (unknowns: mole fractions, total rates,
  interface state; every component transfers; the total flux from the interface energy balance).  Same scheme, same
  packing calls, same Richardson refusal (`rateBased::minSegments`, `maxDiscretisationError` are shared constants,
  `RateBasedSegment.H:134-135`, read at `PackedAbsorber.cpp:316`).  They are not the same model: the absorber's
  closed-form interface needs a linear equilibrium per solute and a confined solvent; the distillation segment needs
  K(T, x, y) at an interface that every component crosses.  KEPT SEPARATE here: the absorber is the unit for "a
  carrier, a solvent, dilute solutes"; the segment is the unit for "every component boils".
* **Three copies of the transfer-unit arithmetic** H_OG = H_G + lambda H_L and HETP = H_OG ln(lambda)/(lambda - 1):
  `PackingCorrelation.cpp:153-157`, `RateBasedSegment.cpp:440-489` and (after slice S0) the absorber.  S0 gives it one
  home.
* **`filmShare`** in the absorber already means the film's share of the liquid VOLUME (`PackedAbsorber.cpp:773`, KPI
  `filmShare_max`, `:1196`).  R9's "share of the liquid film" is a share of RESISTANCE.  The new key must not reuse
  the word (S0 names it `liquidResistanceShare`).

### 2.5 What of the backlog row is stale

| the row says | today |
|---|---|
| "o modelo rateBased ... é hoje só um leito a REFLUXO TOTAL" as the whole rate-based engine | true of `model rateBased;` only; `packedAbsorber` is an open rate-based section with feeds, products and reaction |
| refusal at `RateBasedSegment.cpp:118-126` | now `:122-127`; and for `feed` it cannot fire (RB-10, bad news 4) |
| "casos ratebased01-05" | 01-06 |
| "multicomponente se não estiver" | the segment is still binary (`:148`); the absorber carries several solutes; the multicomponent diffusivity rule is in the package |
| "reação no seio do líquido" owed | landed for the absorber: `locus bulk`, `locus catalyst` (C715 R1b), with its heat |
| "reação no filme (fator de aumento, ou o filme resolvido)" owed | landed for ONE electrolyte step, isothermal (`reactiveFilm`); the closed-form film is in the tree but not in a bed; a molecular film reaction is refused |
| "uma âncora medida (CO2 em amina ...)" | twelve measured CO2/NaOH runs are cases (comparison rows, 8 give a number); a CO2/MEA kinetics record exists, no MEA bed |
| step 0 "congelar ... um absorvedor e um stripper" | absorber goldens exist; no stripper case with a reboiler |
| step 1 "secção aberta ... ensaio A como aceitação" and "é também a fatia B3 do C329" | test A is a gate (`bin/curate/check_packed_section.py:331-352`); but it did NOT deliver B3: the open section was built as a new unit, the segment still has no feed |
| step 4 "ensaio B como aceitação" | test B is pinned on the props bench (`reactiveFilm01_testB/expected`), not on a bed |
| "CO2-MEA ... fica para o passo 6" | still true; needs `src/thermo/` |
| R9 "não está no motor" (C755) | half true: the formula is in a props operation and in the segment's printout; the absorber prints none of the three |

---------------------------------------------------------------------------------------------

## 3. The model

One picture for every slice.  A packed bed is cut into M cells; in each, a vapour (or gas) bulk and a liquid bulk are
separate control volumes in plug flow, meeting at an interface through two films.

**Balances first.**

* Mass, per component i and cell k (box scheme, second order): gas `G_k,i - G_k+1,i - W_k,i - F^V_k,i = 0`; liquid
  `L_k,i - L_k-1,i + W_k,i - F^L_k,i - S_k,i = 0`.  W is the interphase transfer (positive liquid to gas), F a feed
  entering the cell, S the moles produced by reaction in the cell's liquid.  A side product is a negative F with the
  cell's own composition.
* Elements: S = sum_r nu_r xi_r with every nu_r element-conserving (checked at read, `PackedAbsorber.cpp:374-381`);
  then the element closure of a cell follows from its mass rows and is PRINTED per cell and at the boundary.  With a
  speciated liquid the unknowns are apparent component flows, which are reaction invariants.
* Energy: gas `G_k h_V - G_k+1 h_V,k+1 - e_V - F^V h_F = 0`, liquid `L_k h_L - L_k-1 h_L,k-1 + e_L - F^L h_F = 0`,
  interface `e_V = e_L`, with `e_V = Gam_V (T_I - Tbar_G) + sum W_i Hbar_i^V`, `e_L = Gam_L (Tbar_L - T_I) + sum W_i
  Hbar_i^L`.  All enthalpies on the FORMATION datum, so the heat of reaction is in h_L and no `-dH_r xi` term exists
  anywhere.  Hbar^L is the derivative of the same h_L surface the bulk rows close on.
* Interface: equilibrium `yI_i = K_i xI_i` (the segment) or its closed-form elimination for a linear solute (the
  absorber); flux continuity across the two films.

**The three rules against double counting** (adopted in the backlog row; kept as written):

1. A film reaction enters by ONE path.  This design takes the two FACE fluxes: the gas row takes the flux at the
   interface (N0), the bulk liquid receives the flux at the film's inner face (Ndelta); the difference is what the
   film consumed and it is never also a source.
2. The heat of reaction emerges from the formation enthalpies; it is never also a term.
3. An enhancement factor multiplies the liquid MASS-transfer coefficient only; `Gam_L` (the liquid film's heat
   conductance) is not touched.

---------------------------------------------------------------------------------------------

## 4. The slices, in order

Each lands alone, each is useful alone.  S = absorber family, D = distillation segment.

| # | slice | new physics | unit |
|---|---|---|---|
| S0 | R9 printed: absorption factor, equivalent HETP, liquid film's share of the resistance | none | absorber |
| S0b | the film's concentration profile published (it is solved and thrown away) | none | absorber |
| S1 | a homogeneous liquid reaction in film AND bulk, closed-form film, with its heat | yes | absorber |
| S2 | the electrolyte film with a bulk that is not at equilibrium (the four refused measured runs) | yes | absorber |
| S3 | energy with the speciated bulk and the reactive film (heat of reaction of CO2 in caustic) | yes | absorber |
| D1 | feeds and products on the segments at a finite reflux, binary (C329 B3) | yes | segment |
| D2 | three or more components (C329 B2b, B2c: designed, not built) | yes | segment |
| D3 | reaction source on the segments (bulk, catalyst), with its heat | yes | segment |
| X | BLOCKED: liquor density and viscosity, amine (MEA) absorber and stripper, a non-ideal liquid film | needs `src/thermo/` or `data/standards/` | - |

The recommended FIRST slice is S0 (specified completely in 4.1).  The first slice with new physics is S1 (specified to
build in 4.3).

### 4.1 S0 -- the three R9 numbers on the packed absorber (complete)

**What.**  For each transferring solute s of a `packedAbsorber`, print and publish the absorption factor, the height
equivalent to a theoretical stage and the liquid film's share of the overall resistance.  No row of the solver
changes; nothing already published moves.

**Equations as implemented.**  From the converged bed, per cell k (the kernel's own box means and coefficients,
`bed.m`, `bed.yBar`, `bed.xBar`, the cell's ky, kx, drift and the box-mean total flows Gt_k, Lt_k):

    lambda_k   = m_k Gt_k / Lt_k                               (stripping factor of the cell)
    dN_k       = (y_k+1 - y_k) / (ybar_k - m_k xbar_k)         (the engine's own N_OG term, PackedAbsorber.cpp:1318-1334)
    share_k    = (m_k / kx_k) / ( 1/(ky_k drift_k) + m_k/kx_k )
    dNth_k     = dN_k (lambda_k - 1) / ln(lambda_k)            (dN_k when |lambda_k - 1| < 1e-9)

and for the bed

    N_OG       = sum dN_k                                      (already published; unchanged)
    lambda     = sum dN_k lambda_k / N_OG                      (N_OG-weighted mean)
    A          = 1 / lambda                                    (absorption factor, L/(m G))
    N_th       = sum dNth_k ,   HETP_equivalent = Z / N_th
    share      = sum dN_k share_k / N_OG

The stage count is accumulated cell by cell, so it is exact when lambda is constant (then HETP = H_OG
ln(lambda)/(lambda - 1), Kremser) and needs no "mean lambda" when it is not.

**Unknowns:** none.  **Method:** arithmetic after the solve.

**One home.**  A new pure-maths header `distillation/TransferUnits.H` holds `hetpOverHog(lambda)` = ln(lambda)/(lambda
- 1) with its limit, and `liquidShare(...)`. `PackingCorrelation.cpp:149-163` calls it (its output must stay
byte-identical); `PackedAbsorber.cpp` calls it.  `RateBasedSegment.cpp` is NOT moved in this slice (it would add six
cases to the reach for no visible change); a follow-up may, on byte identity.

**Dictionary.**  No new key.  Backward compatible by construction.

**Published (KPIs):** `absorptionFactor_<s>`, `HETP_equivalent_<s>_m`, `liquidResistanceShare_<s>`.  **Profile
columns:** `lambda_<s>`, `liquidResistanceShare_<s>`. The word `filmShare` is NOT used (it is the film's share of the
liquid volume, 2.4). **Printed** on the solute's line after H_OG: "absorption factor A = L/(m G) 1.164 (N_OG-
weighted; lambda 0.825 top to 0.907 bottom), HETP equivalent 1.016 m (7.873 theoretical stages), liquid film 88.4 % of
the resistance".

**Named refusals and silences.**
* `HETP_equivalent` is NOT published, and the line says why, when (a) the interface is `speciatedBulk` or
  `reactiveFilm` (m is then a secant of a reacting liquid; in packedAbsorber05 lambda is 1.2e-9 to 1.4e-9, so "one
  equilibrium stage" would absorb everything and the bed has a height of a transfer unit and no HETP), (b) a
  `reaction` source is present, (c) N_OG is not positive or the driving force changes sign along the bed (a pinch or a
  reversal: the engine already skips N_OG then, `:1334`).
* `absorptionFactor` is not published in case (a) (it would print 8e8).  The share IS published in every case: it is
  the quantity the reactive lesson needs most.
* A solute with no gas inlet flow gets the share only.

**Witness numbers (computed by `r9b.py` from the profile the shipped case writes today; the builder's numbers come
from the kernel's own state and must agree to the digits shown):**

| case | N_OG (engine) | lambda top / bottom | A | N_th | HETP_equivalent | liquid share |
|---|---|---|---|---|---|---|
| packedAbsorber01 (CO2, water, 30 bar) | 8.48454 | 0.82518 / 0.90692 | 1.1635 | 7.8728 | 1.0162 m | 0.8836 (0.8787 with drift 1) |
| packedAbsorber02 (NH3, water, adiabatic) | 10.640 | 0.24169 / 0.34292 | 3.76 | 5.87 | 0.68 m | 0.174 |
| packedAbsorber05 (CO2, NaOH, reactive film) | 0.58976 | 1.2e-9 / 1.4e-9 | not published | - | not published | 0.9525 |

Checks made here: (i) the profile reproduces the engine's N_OG of case 01 to six digits (8.484539 against
8.4845391898); (ii) with the profile's kx, ky, m and a drift recovered from yI, the row W = A Ky (m xbar - ybar)
reproduces the printed W to 2e-7 (case 01) and 7e-8 (case 05), so the profile's kx of the reactive case IS the
effective one the share must use.  Case 02's row is good to about 0.5 % only (this script took m from the profile and
a solute-free liquid inlet; the engine's N_OG is 10.640, the script's 10.598): its three digits are to be replaced by
the builder's.  Hand check on test A (constant lambda = 0.5): A = 2, H_OG 0.5 m, N_OG 2, N_th = 2 x 0.5/ln 2 =
1.442695, HETP 0.693147 m, share 0.5, and the Kremser recovery fraction with A and N_th, 0.774600326, equals the bed's
(y_Z - y_0)/(y_Z - m x_0) = 0.774600326 (`checks.py`).

**Gate** (an arm of `check_packed_section.py`, reading output a run already produced): the three KPIs recomputed from
the published `profile.csv` and stream table by the arithmetic above must equal the KPIs (1e-6), on cases 01 and 02;
`HETP_equivalent` must be ABSENT on case 05; the kernel harness on test A must print A 2, HETP 0.693147180560, share
0.5. DEFECT IT CATCHES: a share computed with the physical kx where the bed used the enhanced one (0.9525 would read
about 0.996), a lambda built with the inlet flows instead of the cell's, and the reuse of `filmShare` for a second
quantity.  Sabotage: swap kx for the physical k_L in the share; the arm must go red on case 05.

**Documentation owed (rule 3).**  Theory Guide: a paragraph in `sec:packedAbsorber` with a
`\label{sec:packedAbsorberStages}` (the three definitions, why the stage count is summed per cell, why a reacting
liquid has no HETP).  `gui/src/case/modelDocs.ts`: the absorber's Theory link already opens `sec:packedAbsorber`; add
the new label for the three keys. Tutorials Guide and `docs/tutorials-catalogue.md` rows of 01, 02, 05;
`docs/ai/unit-ops.md`; capability index; PDFs.  The lesson `stages-to-hardware` fills `R9_SLOTS`
(`gui/src/ui/methods/stagesToHardwareFacts.ts:221-225`) from the goldens: that is the EduTools lane's follow-up, not
this slice; the lesson `reactive-absorption` gains the 95 % number the same way.

**Reach.**  A feature: the 27 `packedAbsorber` case directories (15 give numbers, 4 measured runs stop, 8 are refusal
cases; their goldens gain rows, no existing row moves), the 15 `packingCorrelation` props cases (byte-identical),
`check_packed_section`, `check_one_number`, the lesson recorders' `--check` (`bin/curate/c755_stages_table.py`,
`c1065_reactive_rows.py`).  No full sweep. **Owned files:** `distillation/TransferUnits.H` (new),
`packed/PackedAbsorber.cpp`, `src/propertyOps/PackingCorrelation.cpp`, `bin/curate/check_packed_section.py`, the
`expected` of the absorber cases, the guides named.  **Closing evidence:** the table above reproduced by the engine;
the gate arm green and red under its sabotage; mass, element and energy closures of the 15 running cases as before.

### 4.2 S0b -- the film's profile published

The electrolyte film is solved on 40 graded cells per bed cell and only its two ends reach the output
(`ElectrolyteFilm.H:79-84` returns the profiles; the unit drops them).  The lesson `reactive-absorption` says so as a
weakness.  Publish, for three bed cells (top, middle, bottom; no key), a table `filmProfile.csv`: depth s/delta, c of
the gas solute, of OH-, of HCO3-, of CO3--, the local rate, the potential.  No physics, no golden row moves; one
golden row per case pins the integral of the rate against J0 - Jdelta (the film's own closure, already computed).
Gate: the table's trapezoid of the rate equals the published consumption to the film's tolerance (defect: a profile
printed from a different film solve than the one whose flux the bed used).  Reach: cases 05 and T01-T12.  Docs: one
paragraph and a figure in `sec:reactiveFilmColumn`.

### 4.3 S1 -- a homogeneous liquid reaction in film and bulk (first physics; to build)

**Why it is the smallest useful physics.**  Today a molecular liquid reaction acts in the bulk only, with the film's
volume subtracted and the film treated as inert (`sec:packedAbsorberReaction`).  That is right for Ha << 1 and wrong
above about 0.3; the unit says nothing about which case it is in.  The closed-form film is already in the tree.
Putting it in the bed gives students the whole regime map (slow, intermediate, fast) on one unit, with the bulk flux
that changes sign, and makes test B an identity of a COLUMN.

**Equations as implemented.**  One transferring solute A (gas side y, liquid side x) reacting in the liquid by a law
that is first order in A: r = k' c_A, k' = k'(T, the rest of the bulk).  Per cell, with kx, ky, m, drift as today and
delta = D_A/k_L:

    Ha = sqrt(k' D_A) / k_L ,  a = Ha coth Ha ,  b = Ha / sinh Ha     (packed::filmCoefficients, LinearReactiveFilm.H)
    1/Ky' = 1/(ky drift) + m/(a kx)
    N0     = Ky' ( ybar - (b/a) m xbar )                    flux into the film at the interface
    Ndelta = (b/a) N0 - kx (Ha^2 / a) xbar                  flux out of the film into the bulk
                                                            (uses a^2 - b^2 = Ha^2)
    gas row      G_k,A - G_k+1,A - W_k = 0 ,                W_k = -A_k N0
    liquid row   L_k,A - L_k-1,A + W_k + xi_film,k + xi_bulk,k = 0
        xi_film,k = A_k (N0 - Ndelta) = A_k [ (1 - b/a) N0 + kx (Ha^2/a) xbar ]   >= 0
        xi_bulk,k = k' c_A,bulk V_bulk,k                    (the existing `locus bulk` source)
    every other species j of the record:  its liquid row gets  -nu_j/|nu_A| (xi_film + xi_bulk)

So the kernel's transfer row keeps its form with two substitutions (kx -> a kx in the resistance, m -> (b/a) m in the
driving force), and the liquid row of A gains a sink that is LINEAR in the cell's own W and xbar.  Ha -> 0 gives a = b
= 1: the rows are today's, bit for bit.  The products of the film reaction are released into the bulk liquid
(announced: a product does not diffuse back to the gas through the film it was made in; it may then leave by its own
physical film from the bulk).

Energy: nothing is added (rule 2).  `Gam_L` is unchanged (rule 3).  The interface row uses Hbar_A^L at the interface
as today; the heat the film reaction releases enters the liquid bulk row through h_L of the products on the formation
datum.  Announced: the film's reaction heat is credited to the bulk liquid, not to the interface temperature.

**Unknowns and count.**  Unchanged: thermal block 3(n_s + 1) + 3 per cell.  No extent and no film unknown (the film is
eliminated in closed form, as the interface already is).

**Method and robustness.**  The kernel's Newton with its central-difference Jacobian (`PackedSection.H:71-73`) sees
the new terms without new derivative code.  a and b are frozen per outer pass with kx, ky, m (they depend on k' of the
cell's bulk and T), refreshed by the existing outer passes; the stable evaluation for small and large Ha is already in
`LinearReactiveFilm.H:53-57`.  Stiffness: at large Ha the bulk concentration falls to round-off within one cell; the
rows stay linear in it, so no log variable is needed; the box scheme then loses its second order in the top cells and
the Richardson refusal (1 % on the recovery) is what protects the answer.  Expect cases at Ha > 5 to need more cells;
the refusal names the count.

**Dictionary** (the packed reader's grammar, one new word):

    reaction
    {
        locus      liquid;      // the homogeneous liquid: the film in closed form AND the bulk, ONE law
        stoichiometry ( { component A; nu -1; } { component B; nu -1; } { component P; nu 1; } );
        kinetics
        {
            model   expression;
            basis   reactorVolume;      // per m3 of liquid, as `locus bulk` reads it today
            rateOf  extent;
            ...
            rate    "k2 * c[A] * c[B]";
        }
    }

`locus bulk;`, `locus catalyst;` and every shipped case are unchanged.  The amplifier test: the other values of
`locus` exist and mean something else.  No `filmSolute` key: it is the one transferring solute with a negative nu; two
candidates are refused.

**Is `liquid` a second locus in disguise?**  The Theory Guide says a record has one locus and "a reaction acting in
two places is two records ... never an excess-over-bulk form". `liquid` is one law in one phase, resolved in space by
two face fluxes; it is not an excess-over-bulk form and it prints the two consumptions separately.  The alternative
that keeps the rule's letter (two records, `locus film` and `locus bulk`, with the same law typed twice) gives one
quantity two homes.  This is the first thing a reviewer should attack (section 8).

**Named refusals.**
* The law is not first order in the solute: measured at read on each cell's bulk by r(2 c_A)/r(c_A) and r(0); refused
  with the measured order ("the closed-form film is exact for a rate first order in the transferring solute; this law
  has order 1.6; a film solved numerically is not in this slice").
* A reversible law (r(0) != 0), the same refusal with its number.
* The liquid co-reactant is not in excess across the film: per cell print E_inf = 1 + D_B c_B / (|nu_B| D_A c_A,I) and
  Ha / E_inf; refuse above a DECLARED bound (proposed 0.5, printed as a modelling bound with its reason, as Da_b's 10
  is).  The textbook criterion was not read for this record; the bound is this design's and must be called so.
* `locus liquid;` with `interface speciatedBulk | reactiveFilm` (the chemistry is the package's there), with `energy
  isothermal;` (as `locus bulk` today), with two transferring reactants, with a catalyst block.
* A cell whose film holds the whole liquid (already refused, `PackedAbsorber.cpp:779`).

**Printed.**  Per cell in the profile: Ha, a, b, N0, Ndelta (with its sign), xi_film, xi_bulk, E_inf, Ha/E_inf, the
film's volume share.  In the report: the two consumptions over the bed and their sum against (absorbed + liquid in -
liquid out) of A, the number of cells in which Ndelta < 0 ("the bulk feeds the film"), the regime by cell count (Ha <
0.3, 0.3 to 3, > 3).

**Witness 1: test B in one cell** (recomputed here, `checks.py`): D 2e-9 m2/s, k_L 2e-4, k_G 1e-2 m/s, k' 80 1/s, m_c
0.02, C_G 0.10, C_b 1.00: delta 1e-5 m, Ha 2, C_I 1.80556429165, J0 +6.38887141670e-4, Jdelta -2.15793405801e-4,
consumed 8.54680547471e-4; the gas-side flux k_G (C_G - m_c C_I) = 6.38887141670e-4 agrees with J0.  The same numbers
through this slice's algebra: b/a = 1/cosh 2 = 0.265802, a = 2.074629, Ndelta = (b/a) J0 - k_L (Ha^2/a) C_b =
1.69818e-4 - 3.85611e-4 = -2.15793e-4.  Both of the row's checks are confirmed to the last digit it prints (test A:
K_y 1, alpha 1, y_0 0.000908579118614, x_Z 0.000897140293795, flux 0.0418284176277 from both sides).

**Witness 2: the bed of test A with the film reaction, exact** (`s1_exact.py`: the dilute, constant-coefficient bed is
a linear two-point boundary problem with a closed solution by two exponentials).  Test A's data (Z 1 m, g 20, l 60
mol/(m2 s), ky 2, kx 3 mol/(m2 s), m 1.5, a_e 40 1/m, y_Z 0.003, x_0 0.0002); the film's volume share 0.05, so the
bulk sink per m3 of bed is kb x with kb = Ha^2 kx a_e (1/0.05 - 1).  Flows per m2 of column, mol/(m2 s):

| run | Ha | a | b | Ky' | kb | y_0 | x_Z | absorbed | consumed in film | consumed in bulk | recovery |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A (no reaction) | 0 | 1 | 1 | 1 | 0 | 9.085791186135e-4 | 8.971402937955e-4 | 4.182841762773e-2 | 0 | 0 | 0.69714029 |
| S1-a film + bulk | 0.3 | 1.0298215291 | 0.9851560190 | 1.0146917001 | 205.2 | 6.002516751797e-4 | 3.125760916117e-4 | 4.799496649641e-2 | 3.985638776541e-3 | 3.725476222316e-2 | 0.79991611 |
| S1-a0 bulk, film inert (today's `locus bulk`) | 0.3 | 1 | 1 | 1 | 205.2 | 6.316977625771e-4 | 3.305034050810e-4 | 4.736604474846e-2 | 0 | 3.953584044360e-2 | 0.78943408 |
| S1-b film + bulk | 2 | 2.0746294415 | 0.5514411295 | 1.3495151081 | 9120 | 2.034943034015e-4 | 4.521987956965e-6 | 5.593011393197e-2 | 4.172176529640e-2 | 2.593702935815e-2 | 0.93216857 |
| S1-b0 bulk, film inert | 2 | 1 | 1 | 1 | 9120 | 4.151160679219e-4 | 1.290430013524e-5 | 5.169767864156e-2 | 0 | 6.292342063345e-2 | 0.86162798 |
| S1-c film only | 2 | 2.0746294415 | 0.5514411295 | 1.3495151081 | 0 | 2.410957093335e-4 | 1.123317694871e-4 | 5.517808581333e-2 | 6.043817964411e-2 | 0 | 0.91963476 |
| S1-d film + bulk | 10 | 10.0000000412 | 0.0009079986 | 1.8181818189 | 228000 | 7.904396824256e-5 | 8.635347623e-11 | 5.841912063515e-2 | 5.847667115719e-2 | 1.194244434e-2 | 0.97365201 |

Every row closes: absorbed + l (x_0 - x_Z) = film + bulk, to 1e-15 (5e-11 at Ha 10).  What the table teaches: at Ha
0.3 the inert-film model is off by one point of recovery (78.9 against 80.0 %); at Ha 2 by seven (86.2 against 93.2
%); in S1-c and S1-d the film consumes MORE than the gas delivers, because the bulk feeds it from the liquid inlet
(test B's sign). The kernel must reach these with order 2 in the cell count.

**Witness case** (one, new): `packedAbsorber08_liquid_reaction` -- OPEN: the tree holds no cited kinetics of a fast
MOLECULAR gas-liquid reaction (the hydrolysis of case 07 is a catalyst law).  Two honest choices: (a) the case
declares its constants as ILLUSTRATIVE in its header, as case 07 does for its catalyst mass, and is a method witness,
not a validation; (b) the slice ships with the kernel witnesses only and the case waits for a read source.
Recommended (a), with the header saying so; never a number presented as measured.

**Measured anchor.**  None for this path, and none is claimed: the logic carries it (the limits Ha -> 0 = today's
`locus bulk`, bit for bit with the film volume restored; test B per cell; the exact bed above; element and energy
closures).  The family's measured data are the twelve caustic runs, which run on the electrolyte film (S2), for which
this slice is the verification limit when the ions are in large excess (the C715 row says so: "a função do filme
linear fica como limite de verificação de E1").

**Gate** (arm of `check_packed_section.py`): the kernel harness on the seven rows above at M = 20, 40, 80, 160 (order
2, extrapolated value against the exact one, 1e-9); Ha = 0 returns test A's table to 1e-15; the cell identity N0 -
Ndelta = k_L (a - b)(C_I + C_b) on test B.  DEFECT IT CATCHES: the double count the backlog row warns of (the film's
consumption added as a source while the bulk also receives Ndelta): the closure "absorbed + in - out = film + bulk"
fails by exactly the film term; and an enhancement factor applied to the driving force with C_b = 0 (the textbook E =
Ha/tanh Ha used where the bulk is not empty): row S1-a moves in the third digit.  Sabotages: both, each must go red.

**Documentation owed.**  Theory Guide `\label{sec:packedAbsorberLiquidReaction}`: the film equation and its solution,
the two face fluxes, the three rules, the identity a^2 - b^2 = Ha^2, the regime map, E_inf and the declared bound;
Theory link in `modelDocs.ts` for `locus liquid`; Tutorials Guide and catalogue row; `docs/ai/unit-ops.md`; capability
index; PDFs; `sec:packedAbsorberReaction`'s "one locus" paragraph amended in the same commit.

**Reach.**  A feature: the 27 absorber cases (the kernel's rows change only when the new arrays are present; an absent
array must be byte-identical, proved by the goldens), `check_packed_section`, the props bench case of test B.  No full
sweep. **Owned files:** `packed/PackedSection.{H,cpp}`, `packed/PackedAbsorber.cpp`, `distillation/ColumnSpec.{H,cpp}`
(`ReactionLocus::liquid` in the packed reader only; the equilibrium column's reader must not accept the word), the
gate, the new case, the guides. **Closing evidence:** the seven rows; byte identity of 01-07 and T-cases; the two
sabotages red; mass, element (per cell and boundary) and energy closures of the new case.

### 4.4 S2 -- the electrolyte film over a bulk that is not at equilibrium

**Why.**  Four of the twelve measured runs give no number: T2, T3, T5 refuse at the bottom cells with Ha 0.51 to 0.76
and Da_b 4.1 to 9.0, T6 stops on the same profile (README of T01).  There the hydroxide is nearly spent, the reaction
neither finishes in the film nor keeps the holdup at equilibrium, and unreacted CO2 would accumulate in the bulk.
This is "reaction in the bulk liquid and in the film" for the family that has measurements.

**Model.**  One more unknown per cell: u_k, the molality of UNREACTED gas solute in the bulk above its equilibrium
value (the bulk is speciated on the restricted network with the held species given, which `FilmSpeciation::solveNode`
already does for film nodes).  One more row per cell, the bulk balance of the held species:

    L_w,k u_k - L_w,k-1 u_k-1 - A_k Jdelta,held + r_bulk(u_k) V_bulk,k = 0

with Jdelta,held the film's flux of the HELD species at its inner face (the film already returns the face fluxes of
every species) and r_bulk the same kinetic step the film uses. The apparent rows are unchanged (W = A J0 in both
phases: apparent carbon is still a reaction invariant); u is a state of disequilibrium, not a new component.  The
film's bulk node becomes "restricted equilibrium at held = equilibrium + u_k".  The refusal on Ha < 3 AND Da_b < 10 is
lifted when the key below is present.

**Dictionary.**  `interface reactiveFilm;` gains `bulk kinetic;` (default `bulk equilibrium;`, today's unit byte for
byte).  Two values, both meaningful.

**Limits that hold it.**  u -> 0 as Da_b -> infinity (returns today's numbers on 05 and on the eight converging T runs
within the outer tolerance); with the ions in large excess and one kinetic step it must return S1's closed form per
cell (Ha, J0, Jdelta) to the film's discretisation.  Element closure per cell as today.

**Robustness (the risk of this slice).**  The outer iteration (W = A J0, secant per pass) is already at its 40-pass
cap on T7 and T8.  A second secant on u would not converge where the first barely does.  The design asks for the
film's sensitivities dJ0/d(bulk, gas) and dJdelta/d(bulk) from the film's factorised Jacobian (named as out of scope
in `ElectrolyteFilm.H:86-90`) so the cell rows are solved by Newton, not by passes.  That is the note's item (3),
"condensation of the local film into the axial block Newton".  Size: L; it should be cut in two (sensitivities first,
on the shipped cases with the pass count printed before and after; then `bulk kinetic`).

**Witness:** T2, T3, T5, T6 give a recovery, printed beside the measured 73.1, 62.2, 78.4, 86.8 %.  No number is
promised here.  **Gate:** the two limits above; the per-cell balance of the held species.  Defect: an unreacted solute
counted in the apparent flow AND in u. **Reach:** cases 05, T01-T12, 95 (its refusal stays for `bulk equilibrium`).
No sweep. **`src/thermo/`:** read-only use of the speciation solver; if the bulk node needs a solver entry that does
not exist, the slice is blocked and says so at its step 0.

### 4.5 S3 -- energy with the speciated bulk and the reactive film

Lift the refusal at `PackedAbsorber.cpp:327-331`.  The thermal block needs h_L(T, apparent x) and its composition
derivative on the REACTIVE surface; the package already prices the heat of the aqueous reactions in the liquid
enthalpy (C631: `AqueousCaloric.cpp:162`, `ThermoPackage.H:782`), so Hbar^L by differences of that surface gives the
heat of absorption WITH reaction and no term is added (rule 2).  Step 0 of the slice, before any code: on case 05's
liquid, difference the package's enthalpy for one mole of CO2 absorbed and compare with the sum of the Henry heat and
the heat of CO2aq + 2 OH- -> CO3-- + H2O from the same records; if the package's surface does not close on that, the
slice stops and is BLOCKED on `src/thermo/`.  Witness: case 05 adiabatic, with the temperature rise checked by hand
from the absorbed moles and that heat.  Measured: the paper of the twelve runs has liquid temperature profiles (the
cases use their mean, README line 5); the profiles are NOT in the tree and were not read here, so they are named as
the candidate and nothing more. Reach: 05, T-cases, 04.  Removes one of the candidates for the over-prediction
(section 6.4).

### 4.6 D1 -- feeds and products on the segments, binary (C329 slice B3)

**Model.**  The segment's 5n + 5 unknowns and rows as today, plus:
* a feed at a declared height enters the cell that contains it: its liquid part in the liquid bulk rows (component and
  energy), its vapour part in the vapour rows, split by the feed's own flash at the cell's pressure (`ColumnFeed.cpp`
  does this for the stage column);
* a REBOILER block of n + 3 unknowns (x_R, T_R, the boil-up v_R, the bottoms b): n component balances `l_M-1 x_M-1,i -
  v_R K_i x_R,i - b x_R,i = 0`, sum x_R = 1, the bubble row, one specification row (`boilupRatio`, `bottomsRate` or
  the reboiler duty);
* a CONDENSER block of 2 unknowns (the distillate d, the reflux l_0): `v_0 = l_0 + d` and one specification row
  (`refluxRatio`: l_0 = R d, or `distillateRate`); total condenser, reflux at its bubble point or at a declared
  `refluxTemperature`.

Count: M (5n + 5) + n + 5; binary, 100 segments: 1507.  Two specifications, one at each end, as on the stage column.
The Jacobian stays block-tridiagonal with two end blocks of a different size (the block solver must take a ragged
first and last block, or the ends are padded to 5n + 5 with identity rows; the second is the smaller change).

**Second configuration, same code:** `condenser none; reboiler none;` with a liquid feed at the top and a vapour feed
at the bottom = an open section (a stripper with live steam, an absorber whose solvent boils).  This is the
distillation-side twin of the absorber and the place the two kernels can be compared on one case.

**Dictionary.**  The stage column's own words, unchanged in meaning: `feeds ( { stream F1; height 3.52 m; } )` (height
from the top of the bed, instead of `stage`), `refluxRatio`, `distillateRate`, `bottomsRate`, `boilupRatio`,
`refluxTemperature`.  The `totalReflux {}` block keeps today's path byte for byte; a case with both is refused.

**Method and robustness.**  Seed: the transfer-unit march the segment already uses (`RateBasedSegment.cpp:683-700`),
run down each section from a McCabe-Thiele estimate of the ends at the declared reflux; then the damped block Newton
with the coefficients frozen per outer pass, as today.  Known danger: a declared `distillateRate` that the bed cannot
meet at the declared reflux has no pinch to stop on (it is a rating model, the purity is a result), so the
specification pair is always feasible; the danger is instead a dry section (l -> 0 below a cold feed); refuse l or v
below 1e-6 of the reference by name.

**Witness (hand numbers, `b3_witness.py`).**  In `limit transferUnits;` with constant relative volatility 2, constant
molar overflow, H_G 0.3 m, H_L 0.2 m, a saturated-liquid feed of 1 at z 0.5, reflux ratio 2.5 (the minimum is 1.7),
products x_D 0.95 and x_B 0.05: D = B = 0.5, L 1.25, V 1.75, L' 2.25; the reboiler's vapour is y*(0.05) = 0.09523810
and the liquid leaving the bed above it 0.08518519; the stripping section needs N_OG 7.23558013 and 3.52116163 m, the
rectifying section N_OG 7.46389337 and 3.64250889 m (bed 7.16367052 m, feed at 3.64250889 m from the top).  The kernel
in RATING mode on that bed and feed height must return x_D 0.95 and x_B 0.05 with order 2 in the segment count.  A
second identity: reflux ratio 1e6 on a shipped total-reflux case approaches its HETP (printed as a trend, not an
identity, since the reboiler's composition is then a result).

**Measured anchor.**  None in the tree for a binary at finite reflux
(`docs/design/c329-ratebased-at-general-reflux.md:724-728` says so).  The candidate named by the architect on 11-13 is
a ternary run (the same record, `:707-717`), which needs D2. **Gate:** `check_ratebased_segment.py` gains the witness,
the overall component and energy closures with feed and products (the reboiler duty by two routes), independence in M,
and the removal of bad news 4 (a wired feed changes the answer).  Defect: a feed's enthalpy entered at the cell's
temperature instead of its own (the energy closure then fails by F (h_F - h_cell)).  **Reach:** the 8 `rateBased` case
directories and the gate; the dispatch at `DistillationColumn.cpp:526` is not touched.  No sweep, IF `ColumnFeed.cpp`
is called and not edited.  **Docs:** `sec:rateBasedSegment` extended with a new label for the ends; the lessons
`equilibrium-or-rate-based` and `stages-to-hardware` (C755's request R2) can then compare like separations.

### 4.7 D2 -- three or more components

Designed in full in `docs/design/c329-ratebased-ternary.md` (slices B2b, B2c): effective- diffusivity films with a
declared remainder component, the Maxwell-Stefan vapour film beside it, the split-component limit test.  Its property
slice is landed.  Nothing is redesigned here.  ONE POINT to settle before a builder starts: decision 2 of
`c329-ratebased-at-general-reflux.md:807-811` says an effective-diffusivity shortcut "is NOT offered" for three
components; the later decisions of 11-14 (DEV.md 7682) and the ternary design offer it for the vapour beside
Maxwell-Stefan and keep it for the liquid.  The later one is assumed to stand.  D2 on top of D1 gives the ternary
column at a finite reflux.

### 4.8 D3 -- reaction on the segments

The liquid bulk row gains the source: `l x_i - l_in x_in,i + w_i - nu_i xi_k = 0`, xi_k = r(xbar, Tbar_L, gamma) m_cat
dz/Z (`locus catalyst`) or r V_bulk,k (`locus bulk`), through `columnReaction::rate` and the packed reader: one law
home, one grammar, shared with the absorber.  No extent unknown; l changes by (sum nu) xi through the summation row;
the energy rows are untouched (formation datum).  `locus liquid` (S1) is refused here until a case needs it.  Refusal
lifted at `RateBasedSegment.cpp:122`.  Limit: a large rate constant drives ln(Q/K_a) to zero on every reactive cell
(the equilibrium column's own check). Witness: the reactive column of `column05_reactive_methylacetate` or
`column20_mtbe_kinetic_mesh` re-run by rate (four components: needs D2).  Anchor: section 6.4.

### 4.9 X -- blocked, last

* Density, viscosity and surface tension of an electrolyte liquor through the one door (`src/thermo/`): today "the
  solvent's (dilute)" is printed in every absorber run.
* An amine absorber and stripper (C715 E4): ion transport data and the amine package (`src/thermo/`,
  `data/standards/`).
* A non-ideal liquid film (the thermodynamic factor; "take 1" is the standing decision).
* A packing record for the catalytic structured packing of the measured reactive column (`data/standards/assets/`, and
  the paper must be read).

---------------------------------------------------------------------------------------------

## 5. The R9 numbers for the lesson

Request R9 (`docs/design/c733-c755-column-design-chapters.md:391-394`): the absorber prints `lambda_<c>`,
`HETP_equivalent_<c>` and the liquid film's share beside `ae_`, `kx_`, `ky_`, `m_`.  All three can be printed TODAY
with no new physics: every factor is already in the profile the cases write (`m_`, `kx_`, `ky_`, `gasFlow_kmol_s`,
`liquidFlow_kmol_s`, `y_`, `x_`).  That is slice S0, the recommended first slice; its values for the two cases of the
lesson's steps 11 and 12 are in the table of 4.1 (CO2 in water: A 1.16, HETP 1.02 m, liquid film 88 %; ammonia in
water: A 3.76, HETP 0.68 m, liquid film 17 %), which is exactly the contrast step 12 was written to show.  Three notes
for the lesson's owner:

* The share is of RESISTANCE (`liquidResistanceShare_<s>`); the existing `filmShare` is a share of liquid VOLUME and
  must not be shown under the same label.
* For the reactive absorber the HETP is deliberately absent; the share is 95.3 % even with an enhancement of 12, a
  number the lesson `reactive-absorption` does not have today.
* The rate-based distillation cases already print their own lambda, HETP and share (2.1).

---------------------------------------------------------------------------------------------

## 6. Validation

### 6.1 Balances, in every slice

Mass per component, elements per cell and at the boundary, energy of the end streams on the formation datum: printed
and pinned as the absorber cases do today (case 07: 1.7e-15, 2.6e-16, 9.5e-11 kW).  A slice whose new case does not
publish the three is not done.  No assumption here creates or removes mass; S1's "products released in the bulk" moves
WHERE a product appears, not how much.

### 6.2 Identities and limits (the logic's share)

| slice | identity | exact to |
|---|---|---|
| S0 | test A: A 2, N_th 1.442695041, HETP 0.693147181 m, share 0.5; Kremser fraction 0.774600326 = the bed's | round-off |
| S1 | test B per cell; the seven exact beds; Ha = 0 = test A | 1e-9 after extrapolation; 1e-15 |
| S2 | u -> 0 returns today's bed; ions in excess return S1's cell | outer and film tolerances |
| S3 | the surface's own heat per mole absorbed against the records' sum (step 0) | the records' digits |
| D1 | the transfer-unit column of 4.6; closures with feed and products | order 2; 1e-9 |
| D2 | the split-component test (ternary design 3.4) | 1e-8 |
| D3 | ln(Q/K_a) -> 0 at a large rate constant | stated tolerance |

### 6.3 The two analytic checks of the backlog row

Recomputed in double precision (`checks.py`); both are correct to the last digit the row prints (numbers in 4.3,
witness 1, and 4.1).  Both are already pinned in the tree (2.5); S0 and S1 extend what is checked on them, they do not
re-pin them.

### 6.4 The measured anchor (MinMax: one per family, chosen for reach)

**Absorber family: the twelve runs of CO2 into NaOH on a 0.1 m column**
(`packedAbsorber06_tontiwachwuthikul_T01..T12`, Chem. Eng. Sci. 47 (1992) 381, as the cases cite it; not read here).
It is the right anchor for reach: one run exercises the packing correlation, both films, the speciation, the kinetic
step and the bed.  It is NOT an anchor today and this design does not propose to make it one by widening a band: the
model is 3.7 to 14.2 points high where the paper's own mass balance is within 0.4 to 5.7 %.  What the slices do for
it: S2 makes all twelve runs give a number; S3 removes "one temperature along the bed"; X removes "water's density and
viscosity".  Candidates for the gap that the cases themselves print: the packing is a case-local STAND-IN for three
hydraulic constants; the k_OH record is outside its own band against its own table (AAD 15.3 %, row 21 at +47.8 %); `b
{ HCO3 0.0; }` is a hypothesis of the case; the caustic strength is the one measured at the bottom, not the feed's.  A
`sensitivity` table of the recovery to each (a runner script, no engine change) should precede any claim.  It becomes
an anchor row when the causes are named and the residual is inside the measurement, not before.

**Distillation by rate, non-reactive:** the two total-reflux sets already anchor the correlations (in sample for the
packing constants); at a finite reflux nothing is in the tree; the architect's chosen run (2.1 of 4.6) is a ternary
and needs D2 and a digitised profile "with three readings".

**Reactive distillation by rate:** measured data ARE in the tree:
`tutorials/steady/distillation/column05_reactive_methylacetate/constant/experimental/methyl_acetate_RD_profile.csv`
(Ind. Eng. Chem. Res. 40 (2001) 1566-1574, a catalytic structured packing; the same group's rate law is the one case
07 carries).  What is missing: the packing's geometry and constants (no record in `data/standards/assets/`), which
this session can neither read nor invent.  D3 can be BUILT and held to its limits without it; it cannot be ANCHORED.

### 6.5 How the numbers here were obtained

Scripts in a scratch copy: `checks.py` (tests A, B, Kremser), `r9.py`, `r9b.py` (R9
from the profiles of the scratch runs of cases 01, 02, 05), `s1_exact.py` (two exponentials; an RK4 with shooting
agreed to 12 digits in y_0 and x_Z), `b3_witness.py` (Simpson, 200 000 panels).  Runs:
a scratch copy.

---------------------------------------------------------------------------------------------

## 7. Reach and risks

| slice | reach | full sweep? | size |
|---|---|---|---|
| S0 | 27 absorber case dirs (rows added), 15 `packingCorrelation` props cases (byte-identical), 1 gate, 2 lesson recorders `--check` | no | S |
| S0b | 05, T01-T12 (a new report file), 1 gate arm | no | S |
| S1 | 27 absorber case dirs (byte-identical), 1 new case, the gate, the props bench case | no | M |
| S2 | 05, 95, T01-T12 | no | L (cut in two) |
| S3 | 04, 05, T01-T12 | no; BLOCKED if step 0 fails | M |
| D1 | 8 `rateBased` case dirs, 1 gate | no, if `ColumnFeed.cpp` and `ColumnSpec.cpp` are read and not edited | L |
| D2 | as the ternary design states (the energy rows of ratebased01-04 move in late digits) | no | L |
| D3 | `rateBased` cases, 1 new case | no | M |

No slice touches `src/thermo/` or `data/standards/`; none touches the twelve cases whose manifest pins the whole
catalogue (the packed and rate-based cases were not checked one by one against that list of twelve: the integrating
session holds it; a builder greps the manifests of its reach at step 0 and stops if one is among them).  `make
wasm-gui` after each landing.

Risks.
1. **S1's new word reopens a written rule** ("one locus").  If the architect keeps the rule's letter, S1 needs a list
   of reaction records, which the packed reader does not have; that is a larger reader change with the law typed
   twice.
2. **S2 may not converge where the unit already struggles** (T7, T8 at the pass cap).  Its first half (film
   sensitivities) is the real work and has value alone: it should cut the 10 s of case 05 and remove the cap from T7
   and T8.
3. **D1's ragged end blocks** in a solver that audits a uniform block structure.
4. **Bookkeeping and time.**  The absorber goldens gain rows in S0 (a recorder asserting a KPI count would trip: not
   checked); the reactive cases cost about 10 s each and S2 multiplies film solves unless the sensitivities land
   first.
5. **The witness case of S1 has no cited kinetics** (4.3): the risk is a case that reads as a validation.  Its header
   must say what it is.
6. **Scope drift.**  The item as Vítor phrased it ("rigorosas, com rx química e tudo") has no natural end.  This
   design ends it at D3 with the blocked list named.

---------------------------------------------------------------------------------------------

## 8. Open questions, and what a reviewer should attack first

**Attack first.**

1. **`locus liquid;` against "one record, one locus".**  Is a film-plus-bulk resolution of ONE homogeneous law a
   second locus in disguise?  Check the algebra of 4.3 against the code of `packed/LinearReactiveFilm.cpp` (sign
   conventions of J0 and Jdelta, the gas film in series), the claim that the kernel's transfer row keeps its form with
   kx -> a kx and m -> (b/a) m, and the release of film products into the bulk (is mass of a VOLATILE product still
   right at the gas face?).
2. **S0's definition of the equivalent HETP for a bed whose lambda varies** (the per-cell sum), and whether the three
   keys should exist at all for an adiabatic bed where m moves with T_I (case 02: this record's own script and the
   engine differ by 0.4 % in N_OG, not explained).  Also whether `absorptionFactor` and the profile's `lambda` are one
   quantity under two names in the sense of rule 2's "one quantity, one value".
3. **The claim that the kernel's reaction rows need no new derivative code and no log variable at large Ha** (4.3),
   against `packed/PackedSection.cpp` (not read line by line for this record), and the claim in 2.1 that D1 can stay
   behind the dispatch at `DistillationColumn.cpp:526` without editing shared column files.

**Open, for the architect.**

* C677 against the C329 decision of 12-14 (bad news 3): do D1-D3 belong to this item?
* Order after S1: S2 (the measured family, hard) or D1 (what Vítor's sentence names, long)? Recommended: S0, S0b, S1,
  then D1 in parallel with the first half of S2.
* The declared bound on Ha/E_inf (0.5 proposed) and whether it refuses or announces.
* Whether S1's witness case with illustrative constants is acceptable (4.3), or the slice ships on kernel witnesses
  until a source is read.
* Whether the twelve caustic runs are ever to be anchor rows, and on which quantity (recovery, or the outlet mole
  fraction the paper tabulates).
* The row itself: BACKLOG C677 should be rewritten to say what is landed (2.5), and C755's "R9 não está no motor"
  should point at S0.

**Not verified in this record, said plainly.**  The bed loop of `PackedAbsorber.cpp` (500-1150) and
`PackedSection.cpp` were read by their headers and their printed output, not line by line.  Whether `ThermoPackage`
exposes, for a reactive package, the liquid enthalpy on the apparent composition in the form the thermal kernel calls
(S3) was not tested.  The effect of new KPI rows on `runTests --record` bookkeeping was not tested.  No paper was
read; every citation above is the repository's own.

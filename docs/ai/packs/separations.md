# Pack: separations (columns, absorbers, strippers, extraction, drums)

> A page that arrives cut short (about 13 KB) is available whole through the Copy button at https://www.choupo.org/llm/; the unread part is not inferred.

budget: 2990 words (~4784 tokens)
Companion to the brief (`docs/ai/brief.md`). Units here: `shortcutColumn` (FUG) · `distillationColumn` · `absorber` · `stripper` · `extractor` · `isothermalFlash` as drum or decanter.

## 1. Which unit

| Given | Unit or route |
|---|---|
| a VL split needing stages, ideal or mildly non-ideal | `shortcutColumn` first (N, R, feed stage), then `distillationColumn` |
| azeotrope, strongly non-ideal, side draws, several feeds | `distillationColumn` `model simultaneous;` (stable through an azeotrope); `fullMESH` to quote a duty (no FUG: §7b) |
| one equilibrium split, no stages | `isothermalFlash` (VL drum) |
| two liquids from one mixture, no stages | `isothermalFlash` `phaseSet LL;` (decanter) |
| gas washed by a liquid, solute obeys Henry | `absorber`; reverse: `stripper` (stages); a packed bed of given height and diameter solved in space: `packedAbsorber` |
| solute moved between two immiscible liquids | `extractor` (`gammaGamma` package) |

Absorber and stripper are Kremser/Henry units, NOT rigorous VL: strong liquid chemistry or a volatile solvent is wrong there: use `distillationColumn`.

## 2. shortcutColumn  (alias `FUG`)  — design, not rating

Ports: `in feed;` → `outputs ( distillate bottoms );`. Runs at the FEED stream's P (no `P` key). Feed has to be a liquid (or two-phase) with a bubble point at that P.

```
operation
{
    lightKey      benzene;     // component name
    heavyKey      toluene;
    recoveryLK    0.99;        // fraction of feed LK going to the distillate, in (0,1)
    recoveryHK    0.01;        // fraction of feed HK going to the distillate, in (0,1)
    refluxFactor  1.3;         // R/Rmin   -- XOR --   refluxRatio 2.0;   (L/D)
}
```
Reflux is REQUIRED (no default). Computed (KPIs): `N_min` (Fenske), `R_min` (Underwood), `R`, `N_theoretical` (Gilliland), `feed_stage` (Kirkbride, counted from the top, fractional), `alpha_LK_HK`, `theta`, `D`, `B`, `x_D_LK`, `x_B_HK`. Both products leave as saturated liquids, each at ITS OWN bubble point at P. It publishes `Q_condenser_kW` (negative, (R+1)·D·latent heat of the distillate) and `Q_reboiler_kW` (the remainder of the enthalpy balance); take the quoted duty from `fullMESH`.
Every alpha is taken at the feed bubble point (constant alpha). Recorded on each run as a declared approximation.

DOF: feed + P fixed; 2 recoveries + 1 reflux = fully specified.

Refusals the engine raises:
- `ShortcutColumn: no operating reflux declared` — give `refluxFactor` or `refluxRatio` (ShortcutColumn.cpp:291).
- `operating reflux R = … <= R_min` — raise it (:303).
- `Underwood's equation does not change sign …` — a non-key component has alpha between the keys; FUG cannot do it; go to `simultaneous` (:235).
- `the FEED BUBBLE POINT did not converge` — feed T is the initial guess; check phase/pressure (:118).

## 3. distillationColumn  (alias `column`)

Ports: `in feed;` → `outputs ( distillate bottoms );`. Several feeds: `inputs ( f1 f2 );` (needs `model simultaneous|fullMESH`). Each side draw adds one output after `bottoms`, in the order of `sideDraws`.

```
type  distillationColumn;
model simultaneous;            // optional; right after `type`. Words: WangHenke (default) | simultaneous | fullMESH
operation
{
    nStages         22;        // EQUILIBRIUM stages incl. the reboiler; a TOTAL condenser is NOT counted
    feedStage       11;        // 1 = top tray. WangHenke: 1..nStages-1; simultaneous/fullMESH/recovery: 2..nStages
    refluxRatio     1.7;       // L/D, required
    distillateRate  50 kmol/h; // XOR  distillateRecovery { component benzene; fraction 0.99; }
    P               1.01325 bar;   // optional single-feed (default = feed P); REQUIRED with several feeds
    condenser       { type total; }   // total (default) | partial (condenser IS stage 1, distillate leaves as vapour)
    // heteroazeotropic top (`gammaGamma` + two `liquidPhases`): condenser { type decanter; T 313.15 K; reflux organic|aqueous; }  (whole layer returns; distillateRate only, R is a result; simultaneous|fullMESH; column26_butanol_water_decanter); stage liquids that split: `liquidPhases two;` (simultaneous|fullMESH, partial condenser or decanter, also beside a decanter; column29b)
    murphreeEfficiency 0.7;    // any model; nStages counts REAL trays
}
compositionTol 1e-7;           // unit-level keys, OUTSIDE operation (WangHenke): default 1e-6
maxOuterIter   600;            //   default 200
```
Stage numbering: stage 1 = top tray, stage `nStages` = reboiler. A source that counts its total condenser as stage 1 means `nStages` one LESS here. With `partial`, stage 1 is the condenser (feedStage ≥ 2).

Multi-feed / side draws (simultaneous or fullMESH only):
```
inputs  ( feed feed2 );
outputs ( distillate bottoms cut );
operation { nStages 15; refluxRatio 3.0; distillateRate 42 kmol/h; P 1.01325 bar;
    feeds     ( { stream feed; stage 5; }  { stream feed2; stage 11; } );
    sideDraws ( { stage 8; phase liquid; rate 15 kmol/h; } );   // phase liquid|vapour, default liquid; stage 2..nStages
}
```

Reflux returned below stage 1, one feed over several stages (simultaneous, fullMESH; total condenser, `refluxRatio` + `distillateRate`; side draw, reaction, Murphree, decanter, two liquids, `hydraulics {}`: refused by name):
```
operation { nStages 15; refluxRatio 2.0; distillateRate 50 kmol/h; P 1.01325 bar;
    refluxReturn ( { stage 3; share 0.5; } { stage 4; share 0.5; } );   // absent = all on stage 1; shares sum to 1; never the reboiler
    feeds ( { stream feed; stages ( { stage 7; share 0.4; } { stage 9; share 0.6; } ); } );   // `stage 8;` stays the short form
}
```
Stages above the topmost share are DRY; a feed there is refused.  Witness column33_reflux_return_cmo; KPI `nStagesActive`; Theory Guide `sec:column-reflux-return`.

Heat on a stage (`model fullMESH;` only; stages 2 to nStages-1; + heats, - cools; several on one stage add up):
```
operation { nStages 15; feedStage 8; refluxRatio 2.0; distillateRate 50 kmol/h; P 1.01325 bar;
    stageHeat ( { name intercooler; stage 4; duty -150 kW; utility coolingWater; }  { name sideReboiler; stage 12; duty 300 kW; } );
}
```
Publishes `Q_<name>_kW`, `T_<name>`; the reboiler gives the rest. Not sized, not a heat port yet. Witness column45_side_reboiler_intercooler; Theory Guide `sec:column-stage-heat`.

Models: `WangHenke` = bubble-point sweep, cheap per pass, hundreds of passes, can fail near azeotropes; `simultaneous` = Newton on the whole column, ~6 iterations, stable through azeotropes; both assume constant molar overflow (CMO: no stage energy balance, so the reboiler duty is a remainder and does not close its own envelope). `fullMESH` carries the stage energy balances: it IS the rigorous MESH (reactive columns and `murphreeEfficiency` run on it). CMO suits similar molar latent heats; else `fullMESH` (column30). CMO to `fullMESH`: copy `converged/internalStates/<unit>` to `0/internalStates/<unit>`; see `azeotropic-column.md` §6 and `stream-state.md` §7. How-to: User Guide `sec:column-practice`.

DOF: feed, P, nStages, feedStage fixed; `refluxRatio` + (`distillateRate` or `distillateRecovery`) = exactly specified. Both → refused. `distillateRecovery` is the fraction of that component's feed flow reaching the distillate; the engine searches the rate (for recycles).

Published (KPIs, kW): `Q_condenser_kW` (negative), `Q_reboiler_kW`, `V_boilup_kmol_h`, `boilupRatio` (= V_boilup/B), `D`, `B`, `T_top`, `T_bottom`, `L_rect`, `V_rect`, `L_strip`, `V_strip`, `x_D_LK`, `x_B_HK` (the KEYS' purities: `lightKey`, `heavyKey` in `operation`; three or more components without them publish `x_D_<component>`, `x_B_<component>`), `iterations`, plus `profile` (T and x,y per stage).

Feed state: read from the stream (q>1 subcooled, q = 1−vf two-phase, q<0 vapour), announced; a disagreeing `feedQuality` is refused.

Refusals the engine raises:
- `feedStage (n) must lie in 1..N-1 (strictly above the bottom stage …)` (ColumnWangHenke.cpp:143); simultaneous: stage 1 refused by name.
- `multiple feeds (inputs/feeds), side draws, or reactive distillation require model simultaneous;` (ColumnWangHenke.cpp:85).
- `a reaction with Sum nu != 0 ... changes the internal molar flows, which model simultaneous; holds constant` -- declare `model fullMESH;`. Pair `bottomsRate` + `boilupRatio`, or `refluxRatio` + `distillateRate`. Witness `column19_mtbe_reactive_mesh`. A RATE-limited reaction is `kinetics { model expression; catalystMass <kg>; basis catalystMass; rateOf extent; parameters {..} rate "..."; }`: `column20_mtbe_kinetic_mesh`
- `distillateRate AND distillateRecovery are BOTH declared` (DistillationColumn.cpp:545).
- `the overhead condensate ... is unstable as ONE liquid`: a heteroazeotropic top on a total condenser: declare the decanter (needs `gammaGamma` + two `liquidPhases`), or for a recycle-only top a `partial` condenser (recycle as vapour).  `refluxRatio` beside a decanter is refused.  KPIs `decanterLLclosure`, `decanterSplit`.
- Entrainer column with a decanter: §7b.
- `stage N liquid ... is unstable as ONE liquid ... tm = ..`: a miscibility gap on a stage (tm < -1e-3); exit 1.   Witness `column29_refused_two_liquids`.  KPIs `tpdMin`, `stagesUnstable`, `tpdTested`.
- unknown `model` word → lists the accepted words; typos are refused, never defaulted.
- `Converged: NO` in the log at exit 2 (WangHenke hit `maxOuterIter`): raise `maxOuterIter`, or switch to `model simultaneous;`.

## 4a. packedAbsorber  (packed bed in space, isothermal or `energy adiabatic;`, dilute)
`{ name T1; type packedAbsorber; inputs (gasIn liquidIn); outputs (gasOut liquidOut); operation { packing { record PallRing-metal-50; model BilletSchultes; diameter 0.6 m; height 8 m; segments 40; } } }` -- two films, box scheme, `segments` even and >= 10 (a discretisation error above 1 % is refused naming the count needed); hardware from the packing record (Billet-Schultes or Onda), K from the Henry surface; the liquid's properties are the solvent's (liquid solute < 0.10 mole fraction, gas transferring fraction <= 0.5, ideal vapour, no reaction, flooded bed refused).  Results: recovery, `N_OG`, `H_OG`, pressure drop, flood fraction, heat removed to stay isothermal.  Case `packedAbsorber01_CO2_N2_water_isothermal`, refusals `packedAbsorber90`-`93`; Theory Guide `sec:packedAbsorber`.  Evidence: identities plus an in-sample correlation; no measured anchor yet.

## 4. absorber / stripper  (Kremser, Henry's law)

```
{ name A1; type absorber;
  inputs  ( gasFeed  solvent );        // GAS first, then the lean solvent
  outputs ( cleanGas richLiquid );     // gas out first
  operation { stages 6; } }

{ name S1; type stripper;
  inputs  ( liquidFeed strippingGas ); // LIQUID first, then the gas
  outputs ( strippedLiquid richGas );
  operation { stages 6; } }
```
Only key: `stages` (theoretical stages). Recovery of each solute is a RESULT (`recovery_<comp>`, `A_<comp>`, `K_<comp>`, `T_top`, `T_bottom`); "how many stages for 95 %?" is a design-spec sweep on `stages`, not a unit mode. Pressure and gas T come from the gas (absorber) or liquid (stripper) inlet. Mass balance exact; energy: heat of absorption heats the liquid when Cp data exist (non-isothermal; recoveries fall for exothermic solutes, see `nonIsothermal` KPI).
Thermo it needs: a Henry package with a named solvent, each transferring solute carrying `role solute;` in its component record AND a Henry pair `<solute>-<solvent>`:
```
components ( NH3 N2 water );
equilibrium { formulation diluteSolution;
  liquid { solvent { component water; standardState pureLiquid; }
           solutes { components ( NH3 ); standardState infiniteDilution; solutionModel henryDilute;
                     binaryParameters { NH3-water { } } } }
  vapour { fugacityModel idealGas; } }
```
Other gases (N2) are inert carriers; the solvent never evaporates. `role solute;` is NOT in the catalogue record of most solutes (acetone): supply it in the CASE, `constant/components/acetone.dat` = `recordType component; name acetone; overlayOf acetone; role solute; variationReason "<why>";` (the run prints the overlay). Refused: a solute with no Henry pair, a wrong-phase port, a non-solute in the liquid. Exactly two inputs.

Guidance: absorption factor `A = L/(K·V)`, want 1.2–2 for the key solute (K = H/P); lower T and higher P raise absorption.

### 4b. Permanent gas + condensable solute, then a column (acetone from air)
UNIFAC refuses N2/O2 (no groups). The absorber takes its own Henry variant (`thermo henryAbs;` on that unit, `variants { henryAbs { equilibrium { formulation diluteSolution; ... } } }`), the column stays on the global UNIFAC package, and N2/O2 are declared under `approximations { componentOutsideActivityModel { ... } }`. Two worlds make a model boundary: an energy residual (-62 kW, 0.29 % there) is ANNOUNCED; its size is stated in `DESIGN.md` §7 and not tuned away. Full route and the one-package case: `docs/ai/separations-detail.md` §9.

## 5. extractor  (liquid-liquid, counter-current)

```
{ name X1; type extractor;
  inputs  ( feed solvent );          // feed enters stage 1, solvent stage N
  outputs ( extract raffinate );     // extract leaves stage 1, raffinate stage N
  operation { stages 5; solvent benzene; temperature 298.15 K; } }   // solvent, temperature optional
```
`solvent` (default: the dominant component of the solvent stream) tells which species defines the extract phase. `temperature` defaults to the feed T; the unit is isothermal (no energy balance), P is the feed's. Each stage is one LL Gibbs-minimisation flash. Results: `soluteRecovery`, `soluteDistribution`, `recovery_<comp>`, `distribution_<comp>`, `F_extract`, `F_raffinate`, `massClosure`. A stage that cannot split, or a cascade that does not converge, REFUSES (exit ≠ 0).
Thermo: `formulation gammaGamma;` with TWO named `liquidPhases` on one activity model (`UNIFAC` needs no pairs):
```
components ( water ethanol benzene );
equilibrium { formulation gammaGamma;
  liquidPhases ( { name raffinate; activityModel { model UNIFAC; } }
                 { name extract;   activityModel { model UNIFAC; } } ); }
```
Fewer than 2 liquid phases → refused. The solvent/feed ratio is chosen so that the extraction factor `E = D·S/F` (D = distribution of the solute) is ≥ 1.5, and the solvent must be nearly immiscible with the carrier or the two phases merge on stages.

## 6. Drums: isothermalFlash as separator or decanter

VL drum: `{ name D1; type isothermalFlash; in feed; outputs ( liquid vapour ); operation { T 330 K; P 2 bar; } }` — T and P each default to the feed's; `Q` is a RESULT (heat to hold T). A heat duty is not also given: a `heater` goes before the drum.
Decanter (two liquids, no vapour): needs a `gammaGamma` package as in §5 (or a `liquid { activityModel … }` block plus two `liquidPhases`), then
```
{ name DEC; type isothermalFlash; in feed; outputs ( waterRich butanolRich );
  operation { T 320 K; P 1.013 bar; phaseSet LL; alphaRich water; betaRich nButanol; } }
```
`phaseSet`: `VL` (default) · `LL` · `VLLE` (ports vapour, liquidAlpha, liquidBeta) · `auto`; `alphaRich`/`betaRich` route the liquids. LL and VLLE default to `model tpdNewton;` (C550 S3c; Nelder-Mead Gibbs minimisation is the announced fall-back, or `model gibbsMinimisation;`); `rachfordRice` with LL is refused (K=1). No split: second port F = 0. One activity model for both liquids.
VL flash `model nonsmooth;` (opt-in, sec:flash-nonsmooth): one equation for every regime; same numbers.

## 7. Design guidance (do this by hand BEFORE writing the case)

1. P is set from the condenser: distillate bubble point at P ≥ ~320 K lets cooling water (30 → 40 °C) work; if not, raise P (cheaper than refrigeration) until the REBOILER T stays below heating-medium limits (LP steam ~ 400 K, MP ~ 450 K) and below decomposition. Vacuum only for heat-sensitive or high-boiling feeds.
2. Keys: LK and HK are the adjacent components whose split you are specified. Recoveries 0.99/0.01 are a normal start; purities are asked for only after the recovery is seen.
3. Fenske by hand: `N_min = ln[(xD,LK/xD,HK)(xB,HK/xB,LK)] / ln α`, α at the feed bubble point. Real N ≈ 2·N_min for R/R_min ≈ 1.3.
4. R/R_min 1.2–1.5 (economic optimum is flat); below 1.1 stages explode, above 2 energy is wasted. R below R_min is infeasible.
5. Feed stage ≈ Kirkbride's, rounded; an off-optimum feed stage costs purity, not feasibility.
5b. **Feed condition (q).** A cold liquid feed (q >> 1) makes the stripping vapour negative: preheat with a `phaseChanger { outletState saturatedLiquid; }` and read q.
5c. **Dilute feed, sharp spec** (order, wt % spec, full snippet: `docs/ai/column-design.md`). `minimumReflux` (props, `docs/ai/azeotropic-column.md` §3) on the feed and products BEFORE the column: `r_min`. Acetone/water (UNIFAC, estimate), 0.56 mol% feed: `r_min` 4.31 for 97 % distillate (equals the closed form); at 98-99.5 % "INFEASIBLE" is the MODEL's verdict (UNIFAC has an azeotrope near x 0.978; measured data show none): the verdict is stated as the model's and put to the student; it is not called impossible in reality (`tutorials/props/compare/minReflux04_acetone_water_unifac`). Then give the column `distillateRate` from the balance and R above `r_min`; `distillateRecovery` can fail on a dilute feed (R well above `r_min`). A recycle moves D.
6. FUG → rigorous: take `nStages = ceil(N_theoretical)`, `feedStage = round(feed_stage)`, `refluxRatio = R`, `distillateRate = recoveryLK·F·z_LK + recoveryHK·F·z_HK`. The rigorous purity differs slightly (FUG is approximate); iterate on `refluxRatio` or `nStages` until the specification is met.
7. Sanity: `Q_condenser ≈ (R+1)·D·λ`; distillate T ≈ pure-LK boiling point at P; bottoms T ≈ HK's. The `massBalance` closes (the energy plug in the reboiler is not a check).
8. Real trays: ideal stages / overall efficiency (50–80 %); or declare `murphreeEfficiency` (any model; reboiler and partial condenser stay equilibrium) and `nStages` counts real trays.
9. To predict efficiency, pressure drop and flooding from the internals of a test column (binary, total reflux): `model totalReflux;` with `efficiency { model AIChE|ChanFair|SyedaChuang; }` on trays or `packing { model RochaBravoFair|Delft; }` for a packed bed (a RANDOM packing: `model rateBased;` with `packing { record PallRing-metal-25; model BilletSchultes|Onda; }`; Onda gives its own wetted area and film coefficients, Billet-Schultes hydraulics) -- `docs/ai/unit-ops.md`, witnesses `trayEfficiency01_yanagi14`, `packing03_schulz_delft_0p10bar`, `ratebased05_billetSchultes_pall25_c6c7`, `ratebased06_onda_pall25_c6c7`.

## 7b. Designing an azeotropic column

FUG does not apply (an azeotrope is alpha = 1). Homogeneous binary or ternary: props op `minimumReflux` gives feasibility, `r_min`, stages and feed stage before any column runs; stages, reflux and draw are not invented (a decanter column: `docs/ai/azeotropic-column.md`, and `separations-detail.md` "FUG does not apply").

## 8. Example: benzene/toluene, shortcut then rigorous

Worked example (benzene/toluene, FUG shortcut `btA` then rigorous `btB`, with the `simultaneous` and `fullMESH` variants `btC`): full dictionaries and hand estimates in `docs/ai/separations-detail.md`.

<!-- RUN: in a scratch dir, CHOUPO_HOME=/home/vitor/Choupo; /home/vitor/Choupo/bin/choupo-init0 btA; /home/vitor/Choupo/choupoSolve btA (exit 0); same for btB (exit 0, "Converged: yes", massBalance closure 100.000 %); btC = btB + `model simultaneous;` and `model fullMESH;` (exit 0, 6 iterations each). Run 2026-11-01. -->

<!-- SOURCES (file:line; re-pointed 2026-12-07 after C566):
 shortcut keys lightKey/heavyKey/recoveryLK/HK: src/unitOperations/distillation/ShortcutColumn.cpp:97-99
 refluxRatio / refluxFactor XOR, no default: ShortcutColumn.cpp:287-302
 runs at feed P, ports distillate/bottoms: ShortcutColumn.cpp:73-76,336-343
 KPIs and duties: ShortcutColumn.cpp:401-416 (duties), 384-389 (KPIs)
 Underwood / bubble-point refusals: ShortcutColumn.cpp:118,199-221,235
 column model word + default WangHenke: DistillationColumn.cpp:462-463, ColumnSpec.cpp:64
 model refusal (accepted words): DistillationColumn.cpp:510-515
 multiple feeds / sideDraws need simultaneous: ColumnWangHenke.cpp:79-86
 nStages / feedStage / refluxRatio / distillateRate  ColumnSpec.cpp:112-120
 P default = feed P: ColumnWangHenke.cpp:94-95, ColumnSpec.cpp:99-100; per-feed P ColumnSpec.cpp:319
 feedStage range WH 1..N-1: ColumnWangHenke.cpp:136-145; sim 2..N ColumnSpec.cpp:334-337; recovery DistillationColumn.cpp:541-554
 maxOuterIter 200, compositionTol 1e-6 (unit level)  ColumnWangHenke.cpp:236-237
 murphreeEfficiency default 1, every model: ColumnWangHenke.cpp:322, ColumnSpec.cpp:86
 condenser { type total|partial }: ColumnCommon.cpp:81-110
 feeds {stream; stage; quality}, sideDraws {stage; rate; phase} ..  ColumnSpec.cpp:289-294,356-357,379-380
 distillateRecovery {component; fraction}, XOR rate  DistillationColumn.cpp:541-554, ColumnSpec.cpp:200
 KPIs Q_condenser_kW, Q_reboiler_kW, D, B, T_top: ColumnWangHenke.cpp:709-735, ColumnPublish.cpp:453-465,641
 fullMESH aliases MESH/NaphtaliSandholm: ColumnSpec.cpp:65, DistillationColumn.cpp:513-514
 absorber ports (gas, solvent)->(cleanGas, richLiquid), key stages: src/unitOperations/separation/Absorber.cpp:70-100,282-289
 absorber solute rule (role solute + Henry pair): Absorber.cpp:111-114
 stripper ports (liquid, gas)->(strippedLiquid, richGas): Stripper.cpp:70-100,271-276
 extractor inputs/outputs, stages, solvent, temperature: Extractor.cpp:466,525-549,726-731; header Extractor.H
 extractor needs >=2 liquid phases: Extractor.cpp:537-540
 flash phaseSet VL|LL|VLLE|auto, alphaRich/betaRich, model words: src/unitOperations/flash/IsothermalFlash.cpp:1959-1964,2043-2046,2141-2172
 decanter grammar example: tutorials/steady/flash/vlle01_waterButanol (read for grammar only)
-->

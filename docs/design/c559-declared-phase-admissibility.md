# C559 -- one admissibility rule for DECLARED phases (design note, 2026-11-30) -- probe data beside this file: probe2.tsv, probe3.tsv
## 0. What the defect is (reproduced)
perUnitThermo01 with a heater (Q 50 kW), `0/feed` pinned `phase gas;` at 380 K, 30 bar: exit 0, `feed`
published vf = 1 where the package says all liquid; the heater's OUTLET is resolved (493.06 K, vf 0.844).
The wrong state is the declared INLET label, honoured by R-E2 (docs/design/tp-stream-energy-coherence.md:
76-82, "metastable single phase"; IsothermalFlash.cpp:2859-2863, Heater.cpp:128-136). R-E2 has no bound;
C559 gives it one and does not repeal it.
## 1. Where the one rule lives
EXTEND `flashState::declaredPhaseBeyondBandRefusal` (src/unitOperations/flash/StreamEquilibrium.H:784-836),
already called ONCE per authored pinned inlet, in the global world and in each consuming unit's own world, by
the stamp walk in Flowsheet::solve (Flowsheet.cpp:3223-3296, call sites 3240 and 3280), beside its mirror
`undeterminedSaturationRefusal` (StreamEquilibrium.H:719). Today it returns nullopt unless the stream is PURE
and priced by a `pureFluids{}` formulation (lines 791-793: `soleComponent`, `thermo.pureFluidModel`). No new
mechanism: it gains two arms (pure on any package via `pureSaturationProximity`, :520; mixture via
`equilibriumAt` unpinned, :377). No unit calls anything: the walk covers every unit.
Outlets: a fourth arm in `outletInadmissible` (Flowsheet.cpp:1101-1132, called at 1397 in runUnit, C498)
calling the SAME function for an outlet the producer publishes with `phasePinned` (see 3b). Time-integrated
binaries: the same call where DynamicDriver stamps authored inlets (DynamicDriver.cpp:308).
## 2. The rule
Subject: `phasePinned` with vf <= 0 or >= 1, F > 0. A two-phase pure pin keeps `pinnedPureQuality`
(:651; the heater02 / pipe10 refusals), untouched.
Reference state E = `equilibriumAt(T, P, z, pinned=false)` in the world that consumes the stream.
- PURE, `pureFluids{}` route: unchanged (`farAcross`, band 1e-6 of p_sat, PureFluidModel.H:262-282).
- PURE, any other package: on the line (|ln K| <= saturationBand(), :518) the pin decides, as today.
  Beyond it, on the other side: REFUSED by name with T, P, the package's Tsat(P) and |T - Tsat|.
  No saturation line (above Tc, Henry solute, no vapour phase): not judged, as today.
- MIXTURE: E entirely the OPPOSITE single phase (declared gas, E all liquid; or the reverse): REFUSED by
  name (stream, file, T, P, E's phase, the two remedies: delete the pin, or move T/P). E two-phase: the
  declaration is a saturated/metastable reading R-E2 allows: ACCEPTED and ANNOUNCED once with E's vapour
  fraction (an advisory row; the energy price is already printed by the consumer). E same phase, E not
  converged, or a split discarded above every Tc (:328-366): accepted silently -- a matching declaration
  costs one flash at the stamp and changes no number.
- Tolerance: none new. "Opposite" is E's verdict (vf <= 1e-9 or >= 1 - 1e-9, as StreamEquilibrium.H:1341-1343).
- The stamp runs before the first unit; the outlet arm throws InfeasibleTrial when quiet (Flowsheet.cpp:1399).
## 3. Who bypasses it today
(a) Inlets: every unit, for every mixture and every pure stream not on `pureFluids{}`. Readers that honour
the pin unchecked: Heater.cpp:135; Valve.cpp:111; AdiabaticFlash.cpp:113; IsothermalFlash.cpp:2840;
Mixer.cpp:240; CSTR.cpp:617,842; PFR.cpp:232,569,626,1207; ConversionReactor.cpp:275,481;
GibbsReactor.cpp:1013; EquilibriumReactor.cpp:910; SprayDryer.cpp:969,972; SolidDryer.cpp:230,233;
Evaporator.cpp:178,554; HeatExchanger.cpp:1447; shared readers StreamEquilibrium.H:1155 (resolveStream-
ThermalState), 1215, 1319, 1338; the report BalanceMath.H:245; the ledger ModelBoundaryLedger.cpp:546.
Only the rotating machines check anything (IsentropicCore.cpp:130-154, 467-472: discharge only, C549).
(b) Outlets pinned by the producer: Evaporator.cpp:883,893,913; Heater.cpp:477; HeatExchanger.cpp:1082,1085;
PhaseChanger.cpp:824,1336,1843; Mixer.cpp:890; DistillationColumn.cpp:771,862,2268,6683,6691 (fenced: judged in runUnit).
## 4. Reach, measured (global world only; per-unit worlds not probed)
Method: each `0/` stream file carrying `phase gas|liquid;`, unpinned, flashed alone at its own (T, P, z) by a
one-unit isothermalFlash in a scratch copy of its case (`constant/` as shipped); vf = F_vapour / F.
- N = 92 cases declare a phase in `0/` (82 steady, 7 plant, 3 batch-plant); 203 stream files, of which 133
  are authored inlets and 70 are seeds of produced streams (the pin there is overwritten; not subjects).
- Of the 133: 111 match, 3 on a pure saturation line (pin decides), 1 not judged (pipe08, refused case),
  1 boundary label of a produced stream (esterification2sector SEPARATION/vapor, not a subject), 17 contradicted.
- M = 17 cases (one stream each):
  REFUSED under the rule, 13: pure steam declared gas but SUBCOOLED in the case's own package, consumer
  `evaporator` (chest), 12 cases: evaporator01/06/07/08/09 and thermoTest model1/model2 (401.63 K at 2.7 bar,
  1.56 K below the package's Tsat), evaporator02 and designSpec01 (1.28 K), evaporator11 (1.14 K),
  ChemicalPlantTutorial and sugarPlantEconomicsSweep (0.27 K); mixture, 1 case: acetone02 `Rin` (389 K,
  2.63 bar, all liquid, 5.08 K below its dew point; consumer conversionReactor; the pin is the remedy
  recorded in settled-contracts.md:739-744).
  ANNOUNCED, 4: stripper01/02 `feed` declared liquid, 1.7 % / 2.3 % vapour (distillationColumn); turbine06
  `feed` declared gas, 96.8 % vapour, 0.17 K below dew (turbine, own SRK world may differ); letdown01
  `Purge` declared gas, vf 0.999997 (valve).
- Gate consequence: check_model_boundary_ledger A4/A5 (bin/curate/check_model_boundary_ledger.py:41-70) use
  380 K / 30 bar, all liquid: REFUSED, so both arms lose their subject (its NOT-JUDGED fallback at :139-146
  keys on the turbine's sentence). They need a fixture in the ANNOUNCED tier (a two-phase state pinned gas).
- Not measured: outlet arm 3b (needs code); the consuming unit's own world; choupoBatch/Ctrl cases.
## 5. The fence
Buildable with no change under distillation/, NewtonND.*, StabilityTest.*, PseudoTransient.cpp. Files:
StreamEquilibrium.H, Flowsheet.cpp, DynamicDriver.cpp. `equilibriumAt` CALLS the flash, changes nothing in it.
## 6. Slices (the refusal reach, 13 cases + one gate, is not small: two slices, announce first)
S1 (engine, no golden number moves): the two arms in `declaredPhaseBeyondBandRefusal`, returning a verdict
{match, announced, opposite}; BOTH non-matching verdicts only ANNOUNCED (advisory row + log line). Evidence:
the 17 streams above named by the run, the other 111 silent; `--scope` on the 17 cases + `--fast`.
S2 (cases, then the refusal): 12 steam files moved to the package's own Tsat(P) (builder first measures
whether the evaporator reads the stream T: if any KPI moves, the list goes to the architect before a
re-record); acetone02 `Rin` decided by the architect (settled contract: raise T to the package dew point or
keep the pin under a declared reason); `opposite` flipped to REFUSED; a refusal witness case; A4/A5 given a
two-phase pinned fixture; the outlet arm 3b measured in announce mode before it refuses anything.
Rule 4d for both: Theory Guide section on stream declarations, modelDocs link, catalogue row, docs/ai/case-layout.md.

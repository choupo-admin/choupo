# Review A: EduTools on "How Choupo works", "Modelling & scale-up", "Thermodynamics"

Authority: origin/main as fetched 2026-12-01. Read-only. Every line number below is in origin/main.

## 1. Scope

The shelves were taken from `gui/src/ui/methods/registry.ts` (METHOD_DISCIPLINES, lines 125-199). These 16 tools sit on the three shelves:

| shelf | tool id | files read |
|---|---|---|
| How Choupo works | case-assembly | caseAssemblyLesson.ts (all of it); caseAssembly.ts and CaseAssemblyTool.tsx not read line by line |
| How Choupo works | run-log | runLogLesson.ts (all of it); runLog.ts and RunLogTool.tsx not read line by line |
| Modelling & scale-up | correlation-simplicity | correlationSimplicityLesson.ts (steps 1-15 and the sources); the Math and Tool files not read line by line |
| Modelling & scale-up | fast-and-slow | fastSlowLesson.ts (all of it); FastSlowTool.tsx not read |
| Thermodynamics | what-is-temperature | WhatIsTemperatureTool.tsx (all of it) |
| Thermodynamics | what-is-entropy | WhatIsEntropyTool.tsx (all of it) |
| Thermodynamics | what-is-exergy | WhatIsExergyTool.tsx (all of it) |
| Thermodynamics | thermometer-trust | ThermometerTrustTool.tsx (all of it) |
| Thermodynamics | four-ways-mixture | FourWaysMixtureTool.tsx and fourWaysMixtureLesson.ts (all of both) |
| Thermodynamics | cosmo-sac-theory | CosmoSacTheoryTool.tsx (all of it except the quiz) |
| Thermodynamics | local-composition | LocalCompositionTool.tsx (all of it) |
| Thermodynamics | unifac-theory | UnifacTheoryTool.tsx (all of it) |
| Thermodynamics | pcsaft-theory | PcSaftTheoryTool.tsx (all of it) |
| Thermodynamics | bjerrum | bjerrumLesson.ts (all of it); BjerrumTool.tsx not read |
| Thermodynamics | standard-state | standardStateLesson.ts (steps 1-10); StandardStateTool.tsx not read |
| Thermodynamics | solvent-mixture | solventMixtureLesson.ts (steps, limits, first quiz item); the Tool and Read files not read |

What I checked against the engine and the data:
- Goldens: compare_vle_etoh_water, fitNRTL02_thermoml_isobars, flash20_ethanol_water_pcsaft, compressor01_air, solvent01/02/03.
- Source: CosmoSac.cpp, Wilson.cpp, NRTL.cpp, UNIQUAC.cpp, UNIFAC.cpp, UNIFACDortmund.cpp, PCSAFT.cpp, CubicEoS.cpp, Constants.H, FrictionFactorCorrelation.cpp, HansenMixture.cpp, StabilityTest.cpp, Component.cpp, ThermoPackage.cpp, PropertyPoint.cpp, DynamicDriver.cpp.
- Data: water/ethanol/acetone .dat COSMO blocks, and the flash01 case files.
- Docs: the Theory Guide labels each tool links to.

Recomputed by hand (python3):
- the Pt100 inversion and the pyrometer band;
- the two-block entropy example, the reservoir exergy and R T0 ln 2;
- the Wilson neutral-pair worked example;
- the Bjerrum crossovers, the Davies gammas at 0.5 mol/kg, and the KNO3 shift;
- the Haken fixed point, its eigenvalues and the Bernoulli solution;
- the two-tank lag maximum, eps^(1/(1-eps));
- the Gnielinski against Dittus-Boelter spread at Pr 7 and 0.7, and the local exponent;
- the Rachford-Rice first step and the flash13 reduction quotient.

All of these hold, except where a finding below says otherwise.

Not reached:
- The quiz blocks of cosmo-sac-theory and local-composition after their first item, and the remaining quiz items of solvent-mixture.
- The TSX drawing code of the lessons that live in *Lesson.ts files.
- The LessonReferences lists.
- A live render. `https://www.choupo.org/app/?tool=four-ways-mixture` opened the landing page, not the tool, so no screen of these pages was seen.

## 2. Verdict

- The physics is sound. Every equation I checked against its source or a standard text is right: Wilson, NRTL, UNIQUAC, UNIFAC, COSMO-SAC 2002, PC-SAFT, Davies, Colebrook, Churchill, Gnielinski, the slaving algebra, and the entropy and exergy balances. The hand-checked numbers recompute.
- The defects are drift. Two quoted AADs on four-ways-mixture no longer match the engine's golden. The COSMO-SAC page denies a variant the engine now implements, and two pages call the shipped COSMO profiles "synthetic surrogates" when 352 real (MIT) profiles now ship. The theory pages cite file:line numbers that have slid.
- Four foundational pages send their Theory button to "Critical properties and corresponding states". The Theory Guide has no section on exergy, temperature or ITS-90 for them to open (rule 4d).

## 3. Findings (S1 first)

### S1-1: four-ways-mixture quotes an ideal-solution AAD that the engine no longer produces
- Where: `gui/src/ui/methods/FourWaysMixtureTool.tsx:96` ("misses the bubble curve by 5.35 K on average"); `gui/src/ui/methods/fourWaysMixtureLesson.ts:118` (quiz feedback, "by 5.35 ...").
- Evidence: `tutorials/props/compare/compare_vle_etoh_water/expected` pins `txy_ideal.T_bubble.aadAbs 5.495826575`. That is 5.50 K, and it is the number the live table on the same page prints.
- Correction: "by 5.50 K on average" in both places. Better still, read the value from the run so it cannot drift again.

### S1-2: four-ways-mixture quotes a UNIFAC AAD of 0.41 K; the engine gives 0.23 K, and on y UNIFAC beats both fitted models
- Where: `FourWaysMixtureTool.tsx:119` ("it lands 0.41 K — close behind the fitted models") and `:216` ("UNIFAC sits close behind the fitted pair models").
- Evidence: the same golden pins these values.

  | model | T_bubble AAD | y_ethanol AAD |
  |---|---|---|
  | UNIFAC | 0.2280 K | 0.00527 |
  | NRTL | 0.1066 K | 0.00752 |
  | Wilson | 0.1419 K | 0.00545 |

  0.41 K is the pre-change value that survives in a stale case comment (S2-6).
- Correction for line 119: "it lands 0.23 K on T_bubble, about twice the fitted NRTL's 0.11 K, and on the vapour composition it is as close as either fitted pair".
- Correction for line 216: "UNIFAC sits close to the fitted pair models (behind them on T_bubble, level with them on y_ethanol)".

### S1-3: the COSMO-SAC page says the engine implements only the 2002 variant; it implements two
- Where: `gui/src/ui/methods/CosmoSacTheoryTool.tsx:389-392`: "It covers the **2002** variant only — the one the engine implements — and a profile carrying another variant's label is refused". The constants table (`:77-96`, "The eight constants") is presented as the model's, with no variant named.
- Evidence:
  - `src/thermo/activityCoefficient/CosmoSac.cpp:6` reads "COSMO-SAC 2002 (Lin & Sandler, Bell 2020) + LVPP-HFTZVP-2018 (Ferrarini 2018)".
  - `:30-47` holds the LVPP-18 constants: r_eff 1.1565 Å, f_pol 0.8041, c_HB 58250.49, σ_HB 0.01008.
  - `:87-99` accepts variants "2002" and "LVPP-HFTZVP-2018".
  - `:140-145` swaps in a_eff = π·1.1565² ≈ 4.20 Å², α', c_HB and σ_HB for that variant.
  - 352 records under `data/standards/components/` carry an `LVPP-HFTZVP-2018` set with `licence MIT; installed true;` (for example acetone.dat:215-223).
  - The sister page `openMolecularToolsLesson.ts:217` already says "a second variant runs on the open LVPP profiles".
- Correction: "It covers the same equations under two fitted constant sets: the 2002 set (tabled above, used with VT-2005 profiles) and LVPP-HFTZVP-2018 (Ferrarini et al. 2018, used with the open LVPP profiles; a_eff = 4.20 Å², c_HB = 58250.49, σ_HB = 0.01008 e/Å², CosmoSac.cpp:37-40). A profile is never paired with the other variant's constants, and a mixture must use one variant throughout (CosmoSac.cpp:100-105)." Retitle the table "The 2002 constants".

### S1-4: the Theory button of four Thermodynamics pages opens "Critical properties and corresponding states"
- Where: `registry.ts:492` (what-is-temperature), `:515` (what-is-entropy), `:539` (what-is-exergy) and `:559` (thermometer-trust), each `theory: "ch:criticals"`. Four more neighbours (`:580, 607, 674, 697`, on the Property-data shelf) use the same placeholder.
- Evidence: `docs/theoryGuide.tex:1206` is `\section{Critical properties and corresponding states}\label{ch:criticals}`. The Theory Guide contains no occurrence of "exergy" and none of "ITS-90" (`git grep -c` returns 0). A student pressing Theory on "What is exergy?" therefore lands on corresponding states. The `exergy` operation is a shipped capability with no Theory Guide section, which breaks rule 4d (1)-(2).
- Correction:
  - what-is-entropy: point it at `sec:integral-entropy` (theoryGuide.tex:5677-5678, "Pure-component entropy and Gibbs energy").
  - what-is-exergy: write a short Theory Guide section, physical exergy b = (h − h0) − T0(s − s0) as `src/propertyOps/Exergy.cpp` implements it, with the deadState refusal and the chemical-exergy refusal, and link it.
  - what-is-temperature and thermometer-trust: the honest options are to omit `theory` (if the registry allows a "notes" page none) or to write a two-paragraph section on the temperature scale the engine assumes.

## S2

### S2-1: two pages say the public tree ships only "synthetic teaching surrogates" for COSMO-SAC
- Where:
  - `CosmoSacTheoryTool.tsx:52-56` (header) and `:281-288` (the alert the reader sees first);
  - `FourWaysMixtureTool.tsx:51` and `:134-141` (the COSMO-SAC card);
  - `fourWaysMixtureLesson.ts:62` (step 3, the reason the row is left out of the table).
- Evidence:
  - True for water and ethanol: water.dat:481-490 and ethanol.dat carry only a VT2005 reference set (`externalRestricted; installed false`), and the cosmoSAC01 witness uses case-local surrogates.
  - False for the catalogue as a whole: 352 standards records ship real LVPP-HFTZVP-2018 profiles under MIT (acetone, toluene, nHexane, methanol, among others).
- Correction:
  - In the alert: "The VT-2005 profiles that the 2002 constants were fitted with cannot be redistributed, and water and ethanol have no open profile in the catalogue, so this page's witness runs on synthetic teaching surrogates. For 352 other components the catalogue ships the open LVPP profiles (MIT), which run under the LVPP-HFTZVP-2018 constants."
  - In four-ways step 3: "...and neither water nor ethanol has a redistributable COSMO profile in the catalogue, so any AAD here would describe the surrogate".

### S2-2: the COSMO-SAC page sends the reader to a comparison that does not grade COSMO-SAC
- Where: `CosmoSacTheoryTool.tsx:393-395`: "for that, go to the comparison page, where four models are graded against the same measured dataset".
- Evidence: the comparison page grades ideal, Wilson, NRTL and UNIFAC (`FourWaysMixtureTool.tsx` AAD_MODELS), and says COSMO-SAC is "deliberately not" a row (`fourWaysMixtureLesson.ts:59-64`).
- Correction: "It makes no accuracy claim, and neither does the comparison page: there COSMO-SAC is deliberately left out of the graded table, because no redistributable profile exists for water or ethanol."

### S2-3: the entropy page claims the word "entropy" survives in exactly one code identifier
- Where: `WhatIsEntropyTool.tsx:846-849`: "the word itself survives as a code identifier in exactly one place (NASA7Cp::entropySeg_ ...)".
- Evidence: these identifiers also carry the word:
  - `ThermoPackage::liquidPressureEntropy` (ThermoPackage.H:475, used at ThermoPackage.cpp:2246, 2262);
  - `ThermoPackage::solventLiquidEntropyAboveWindow` (ThermoPackage.H:629);
  - `pureSaturationEntropyLegs` (src/unitOperations/flash/PureSaturationPlateau.H:161, used at SpecifiedFlash.cpp:500).
- Correction: drop the "exactly one place" clause, or say "the word appears in only a few helpers (NASA7Cp::entropySeg_, ThermoPackage::liquidPressureEntropy, pureSaturationEntropyLegs); the ledger's main path speaks the names above".
- To re-check on the same lines: `pureSaturationEntropyLegs` builds a pure fluid's two-phase entropy. The sentence at `:872`, which lists "wet-steam entropy" among what the engine does not carry, should be re-checked against it.

### S2-4: the theory pages cite file:line numbers that have slid, and nothing holds them
COSMO-SAC's citations still hold, and those of correlation-simplicity, solvent-mixture, standard-state and fast-and-slow are held by tests and do hold. These do not:

- local-composition (`LocalCompositionTool.tsx:104, 125, 148, 175-177, 246, 267-268`):

  | cited | what is at the cited line | where the claim actually is |
  |---|---|---|
  | `Wilson.cpp:270` ("Λ = 1, set directly") | `const scalar RT = ...` | line 279 |
  | `Wilson.cpp:271` (Λ) | a blank line | line 280 |
  | `NRTL.cpp:375-378` (τ, G) | the span guard | lines 385-388 |
  | `NRTL.cpp:386` (the exponential) | | line 388 |
  | `NRTL.cpp:194` | a blank line | |
  | `NRTL.cpp:320` | inside the file lookup | |
  | `UNIQUAC.cpp:257` (τ) | `spanGuard_.check` | line 264 |
  | `UNIQUAC.cpp:267` (θ) | a comment | line 274 |

- unifac-theory (`UnifacTheoryTool.tsx:71, 89, 106, 291-292`):

  | cited | what is at the cited line | where the claim actually is |
  |---|---|---|
  | `UNIFAC.cpp:153-154` (r_i, q_i) | the nu_ initialisation | lines 164-165 |
  | `UNIFAC.cpp:248-254` (Ψ) | | lines 258-266 |
  | `UNIFAC.cpp:288-292` (group census) | | line 310 |
  | `162-166` (gap listing) | | lines 171-235 |
  | `176-185` (gap listing) | | lines 171-235 |

- pcsaft-theory (`PcSaftTheoryTool.tsx:118, 143, 167-168, 194-195, 223-227, 260-262`): every citation is about 2 lines early.

  | cited | where the claim actually is |
  |---|---|
  | d at :133 | :135 |
  | the sum at :193 | :195 |
  | Δ at :244 | :246 |
  | ã_hc at 148-156 | 150-158 |
  | "380-437 ln φ" | 380 is the no-root `throw` |
  | "σ from Å to m" at :65 | 65 is the end of an error string |

- Correction: re-point them. Better, move these three pages to the `caseAssembly.at(...)` / file#function scheme that case-assembly and run-log already use, held by a test (both pages' limit "The page names the function, not a line number").

### S2-5: the UNIFAC page is silent on the engine's second UNIFAC, so its "one temperature dependence" claim is unscoped
- Where: `UnifacTheoryTool.tsx:101-105` ("Temperature enters this model in exactly one exponential ... temperature-independent") and the quiz at `:172-179` ("the interaction numbers themselves are fixed").
- Evidence: `src/thermo/activityCoefficient/UNIFACDortmund.cpp:225` computes `psi = exp(-(a + b T + c T²)/T)`, a temperature-dependent interaction, and `:208` cites a modified combinatorial.
- Correction: open step 3 with "In original UNIFAC (Hansen 1991, the table this page derives) ...". Add one line: "The engine also carries modified UNIFAC (Dortmund), where a_mn becomes a + bT + cT² and the combinatorial term is modified; that variant is not derived here."

### S2-6: the witness that four-ways-mixture runs documents numbers its own golden contradicts
- Where: `tutorials/props/compare/compare_vle_etoh_water/system/propsDict:66-77` reads "T_bubble AAD 0.407 K ... between ideal (5.354 K) and the FITTED NRTL (0.349 K) ... NRTL still wins on T_bubble, Wilson wins on both".
- Evidence: the case's `expected` gives:
  - UNIFAC 0.228 K;
  - ideal 5.496 K;
  - NRTL 0.107 K;
  - Wilson 0.142 K on T_bubble but 0.00545 on y, behind UNIFAC's 0.00527.

  So "Wilson wins on both" is false. The comment itself says these numbers were wrong once before and that this is why the AADs are now pinned. The pin moved; the prose did not.
- Correction: replace the numbers with the golden's, or remove them and point to `expected`.

## S3

### S3-1: the ITS-90 table prints zeros the scale does not state, on a page about what digits mean
- Where: `ThermometerTrustTool.tsx:601` (`f.T.toFixed(4)`).
- Evidence: the table renders tin as 505.0780, zinc as 692.6770, silver as 1234.9300 and copper as 1357.7700. ITS-90 states 505.078, 692.677, 1234.93 and 1357.77. The page's own lesson (WhatIsTemperatureTool.tsx section 3) is that written digits are not knowledge.
- Correction: print `String(f.T)`, the value as declared.

### S3-2: the Wedgwood sentence is unclear
- Where: `ThermometerTrustTool.tsx:179-180`: "clay contracts with heat, so the scale ran backwards".
- Evidence: Wedgwood's degrees increased with contraction, so nothing ran backwards. The circle Chang describes is that the clay scale had no overlap with the mercury scale, and its extrapolated conversion was wildly off.
- Correction: "measured his kilns by the shrinkage of clay pieces, a scale that met the mercury thermometer's nowhere, so its conversion to degrees could not be checked."

## 4. Patterns that repeat

- Numbers quoted in prose drifted from the golden that pins them, with the live number printed on the same page: 2 values on four-ways-mixture (3 sites), plus the witness's own comment (S1-1, S1-2, S2-6).
- An engine capability that landed after the page was written makes an absolute claim false: 3 (the COSMO-SAC LVPP variant, the LVPP profiles in the catalogue, "entropy" in one identifier) (S1-3, S2-1, S2-3).
- file:line citations not held by a test have slid: 3 pages, about 20 citations (local-composition, unifac-theory, pcsaft-theory). The pages whose citations are held (correlation-simplicity, solvent-mixture, standard-state, fast-and-slow, case-assembly, run-log) are all correct (S2-4).
- A Theory link uses a placeholder label rather than a section about the page: 4 on these shelves (`ch:criticals`), 4 more on the neighbouring shelf, and four-ways-mixture points at `ch:pcsaft` rather than `ch:activity` (theoryGuide.tex:6226) (S1-4).
- An absolute qualifier ("only", "exactly one", "nothing") written about the engine without a gate behind it: 4 (S1-3, S2-3, S2-5, and S2-2's "four models are graded").

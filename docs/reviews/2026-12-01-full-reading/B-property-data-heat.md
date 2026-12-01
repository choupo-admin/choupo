# Review B: EduTools on "Property data & parameters" and "Heat transfer & energy" (origin/main, 2026-12-01)

## 1. Scope

Shelf membership is from `gui/src/ui/methods/registry.ts` (origin/main). There are 16 live tools.

| id | shelf | files read | depth |
|---|---|---|---|
| property-trust | Property | PropertyTrustTool.tsx | full prose; numbers checked against the witness golden |
| property-origins | Property | PropertyOriginsTool.tsx | anatomy table, quiz and witness constants; citations checked |
| least-squares | Property | leastSquaresLesson.ts | formulas; the lambda rule checked against FitParameters.cpp |
| electrolyte-models | Property | electrolyteModelsLesson.ts steps 1-4, electrolyteModelsData.ts | equations checked against the standard forms |
| sle-pair | Property | SlePairTool.tsx, slePairMath.ts, slePairData.ts | ideal-solubility and dCp equations, fusion data, references |
| salt-mixing | Property | SaltMixingTool.tsx, saltMixingMath.ts (van't Hoff), saltMixingData.ts (theta, psi) | spot checks |
| database-to-parameters | Property | databaseToParametersLesson.ts | spot checks (alpha 0.446 against the record) |
| sentence-to-decision | Property | sentenceToDecisionLesson.ts | formulas only |
| property-data-sources, open-molecular-tools | Property | registry entries only | NOT read |
| psychro | Heat | psychroLesson.ts (all), PsychroTool.tsx lead | every number recomputed |
| entu | Heat | epsilonNtuLesson.ts (all) | every number recomputed; HeatExchanger.cpp cite checked |
| merkel | Heat | merkelLesson.ts (all) | every number checked against coolingTower01_merkel/expected |
| pinch-composite | Heat | pinchLesson.ts steps 1-5 and limits | worked example recomputed |
| drying | Heat | dryingLesson.ts steps 3-6 and quiz | quiz arithmetic and the 60 to 80 °C claim recomputed |
| rules-of-thumb | Heat | RulesOfThumbTool.tsx, rulesOfThumbQuiz.ts, generated/designGuideIndex.json | counts checked |

**Not reached:**
- The JSX bodies of PinchCompositeTool, EpsilonNtuTool, MerkelTool, DryingCurveTool, ElectrolyteModelsTool, SentenceToDecisionTool, DatabaseToParametersTool and SaltMixingTool. A grep found no hard-coded numeric claims in the first three.
- Electrolyte-models steps 5 onward.
- DataSourcesTool and OpenMolecularToolsTool.
- No page was rendered.

## 2. Verdict

- The Heat-shelf lessons (psychro, ε-NTU, Merkel, drying, pinch) are numerically sound. Every number I recomputed holds, and the Merkel figures match the golden exactly.
- One S1: the property-trust page still tells the story of the water Antoine record. That record was replaced by IAPWS Wagner on 2026-11-16, so the page's main claim, a quiz question and its alert title are now false against the engine the page runs.
- The rest is stale citations and counts, one misleading worked example (pinch), one understated magnitude (psychro), and shelf/Theory-link placements that do not match the content.

## 3. Findings

### S1

**S1-1. property-trust tells the story of a water record that no longer exists.**
- **Where:** `gui/src/ui/methods/PropertyTrustTool.tsx:310-331` (alert "And the worst rung is the one you trust most"), `:357`, the quiz at `:151-165`, and the header at `:37`.
- **What is wrong:** the page says water's rung "comes out at 1.026 atm". It also says the run raises an "Antoine evaluated at T = 373.15 K, OUTSIDE its declared Trange" notice, that "at 373.00 K ... already reads 1.020 atm", that the coefficients give 372.45 K, and that the record "disagrees with itself by 0.70 K". The quiz's correct answer ("the record does not close") rests on all of this.
- **Evidence:**
  - `tutorials/props/thermo/temperature02_engineers_ladder/expected` has `rung_water Psat_water 101417.993818`. That is 1.0009 atm (+0.09 %): the second-best rung, not the worst.
  - `data/standards/components/water.dat:96` is `model Wagner;`.
  - `water.dat:321` records the replacement: `replaces "Antoine (5.40221 1838.675 -31.737), Trange (273 373): +2.47 % at 373.15 K"`.
  - `docs/audits/2026-11-16-water-psat-moved-goldens.md:27` shows T_bubble moving from 372.4536 to 373.1243 K.
  - The engine-driven table therefore shows water at +0.09 % right beside prose that says +2.6 %.
  - The worst non-glycerol rung is now O2: 99937.28 Pa, -1.37 %.
- **Correction:**
  - Rewrite the alert as a "this record was fixed" story. It is still a good lesson: the check found the 0.70 K drift, the Antoine fit was replaced by IAPWS SR1-86 Eq. 1 (Wagner & Pruss 2002, Eq. 2.5) on 2026-11-16, and the rung now reads 1.0009 atm.
  - Retitle the alert, for example "The rung everyone trusts was wrong, and this check is what found it".
  - Replace the quiz "water" question. For example: "Water's rung reads 1.0009 atm today; before 2026-11-16 it read 1.026 atm. What changed?", with the correct answer "the record's vapour-pressure law was replaced so that its Tb and its correlation agree".
  - Update the header comment at :37.
  - Outside this territory, the same stale claim is in `docs/tutorialsGuide-props.tex:188, 476, 1532, 6685`.

### S2

**S2-1. The pinch worked example is misstated.**
- **Where:** `gui/src/ui/methods/pinchLesson.ts:256-258`, which reads "a hot stream 400 to 300 K against a cold stream 350 to 450 K, with equal CP, keeps both targets at CP × 50 K down to ΔT_min = 0 and stays pinched".
- **Recomputation:** the hot curve is T = 300 + H/CP and the cold curve is T = 350 + (H - H0)/CP. Keeping a gap of ΔT_min needs H0 = CP(50 + ΔT_min). So Q_H,min = Q_C,min = CP·(50 K + ΔT_min). The targets are not constant: they fall to CP × 50 K only at ΔT_min = 0.
- **Also:** the curves are parallel. In the problem table with h = ΔT_min/2, the cascade is zero at both T* = 400 - h and T* = 350 + h, so the engine's own rule ("several interior zeros are several pinches") would not report it as one pinch.
- **Correction:** "...with equal CP, has targets CP·(50 K + ΔT_min) that never reach zero, even at ΔT_min = 0: the curves are parallel, so the whole overlap is at the minimum approach and the problem never becomes a threshold problem."

**S2-2. The psychro page understates the wet-bulb gap and contradicts itself on straightness.**
- **Where:** `gui/src/ui/methods/psychroLesson.ts:388-389` says the gap between the families is "a few per cent of the slope".
- **Recomputation:** the same page gives Le = 0.85 to 0.9 for air-water (`:187`, `:224`). Then Le^(2/3) = 0.897 to 0.932, so the wet-bulb slope differs from the adiabatic slope by 7 to 10 %.
- **Correction:** "...so for air-water (Le 0.85 to 0.9) the wet-bulb slope is 7 to 10 % shallower than the adiabatic one; the temperatures still differ by under a kelvin near saturation."
- **Contradiction:** `:396` ("The enthalpy expression above explains why the adiabatic lines are straight") contradicts step 3 at `:165` ("neither family is exactly straight"). Replace with "...explains why the adiabatic lines are nearly straight".

**S2-3. A Theory link points at the wrong chapter.**
- **Where:** `gui/src/ui/methods/registry.ts:697`. The database-to-parameters tool (NRTL pairs fitted from ThermoML bubble points) has `theory: "ch:criticals"`, which is the Theory Guide's "Critical properties and corresponding states".
- **Why it matters:** the page's equations (τ = a + b/T, G = exp(-ατ), the χ² over U_k) are in the activity and fitting chapters. A student who presses Theory lands on Tc/Pc/ω.
- **Correction:** `theory: "ch:fittable"` (its sibling sentence-to-decision already uses it) or `"ch:activity"`.
- property-trust (`:674`) and property-data-sources (`:607`) also open `ch:criticals`. That is defensible for glycerol's Ambrose-Walton estimate but weak for a vapour-pressure self-check. See S3-4.

**S2-4. rules-of-thumb is on the wrong shelf and quotes a stale chapter count.**
- **Where:** `gui/src/ui/methods/registry.ts:948` files it on "Heat transfer & energy". Its own `teaches` (`:951-955`) covers "flowsheet structure and reactor type through separation trains, membranes, solids, exchangers and pinch to hydraulics, relief and cost".
- **Why it matters:** a student looking for reactor or separation heuristics will not look under heat transfer. The shelf rule in the registry's header comments is that a tenant must not bend the shelf's name.
- **Correction:** move it to the methodology/design shelf ("how a design is staged", the comment at `:163`) or the shelf about the tool itself.
- **Stale count:** `:952` says "twenty-six chapters". `generated/designGuideIndex.json` (origin/main) lists 30 sections, and `docs/designGuide.tex` has 30 `\section`. The comment at `:944` says "sixty titles", and `RulesOfThumbTool.tsx:34` says "twenty-six". The page itself derives `total` from the index, so only the static prose is wrong. Replace with "thirty", or better drop the count, since counts are generated and never copied (CLAUDE.md §5).

**S2-5. property-origins cites the wrong engine lines.**
- **Where:** `gui/src/ui/methods/PropertyOriginsTool.tsx:126` cites `CubicEoS.cpp:105 · a(T) = a_c·α(Tr; ω)` and `PR.cpp:73` for m(ω).
- **Evidence:**
  - CubicEoS.cpp:103-107 is the constructor signature.
  - The product a = a_c·α is at CubicEoS.cpp:201 (`a[i] = p.a_c * alpha;`), and a_c itself is at :85.
  - PR's m(ω) polynomial is at PR.cpp:76 (`return 0.37464 + 1.54226 * omega - ...`); line 73 is `scalar pr_kappa(scalar omega)`.
  - SRK.cpp:56 is correct.
- **Correction:** `CubicEoS.cpp:201` and `PR.cpp:76`. No gate holds this citation, unlike `EM_CITATIONS` in the electrolyte lesson.

### S3

**S3-1.** `psychroLesson.ts:165` reads "an adiabatic humidification reads as a nearly straight line at all". "at all" is a leftover. Replace with "...reads as a nearly straight line".

**S3-2.** `databaseToParametersLesson.ts:52` reads "The other one.  in this record a_ij, a_ji are 0 ...". Capitalize "In".

**S3-3.** `registry.ts:1148` (psychro blurb) reads "Locate humid-air states and drying paths". Two problems:
- The chart's default carrier is nitrogen (`psychroLesson.ts:410-420`).
- The lesson says the engine draws no process paths (`:401-407`).

Replacement: "Read moist-gas states on a psychrometric chart and draw heating, cooling, humidifying and mixing on it."

**S3-4.** Theory links that open a near-miss chapter:
- property-trust (`registry.ts:674`) and property-data-sources (`:607`) open `ch:criticals`.
- rules-of-thumb (`:950`ff) opens `ch:theory-map`, although its subject is the Design Guide, not the Theory Guide.

If no better label exists, say so in the entry rather than linking a near miss.

**S3-5.** Lewis-number wording differs between two pages:
- `merkelLesson.ts:280-281, 326` give the "Lewis factor" as 0.87-1.
- `psychroLesson.ts:187, 224` give the "Lewis number" as 0.85-0.9.

These are different quantities (Lewis factor ≈ Le^(2/3)), but neither page says so. Add one clause to Merkel: "the Lewis factor h/(k_Y c_s) ≈ Le^(2/3), not the Lewis number α/D of the psychrometric page".

### Checked and correct

Listed so the next reader does not redo these.
- **Psychro:** Y_sat(60 °C) is 0.1525 for air and 0.1576 for N2; the N2/air ratio is +3.4 %; the Le^(2/3) slope scaling is right.
- **ε-NTU:** ε(3, 0.5) = 0.874 and ε(6) - ε(3) = 0.100; the co-current ceilings 0.5 and 0.667 are right; HeatExchanger.cpp:1103-1132 and 1434-1437 hold what is cited; 2 bar water saturates at 393 K.
- **Merkel**, against `coolingTower01_merkel/expected`: T_wb = 293.02 K (19.9 °C), evaporation 2.40 %, Chebyshev deviation 4.3e-5, closure gap -E·cp·27.6 K = -1.39 kW = 3.8 % of 36.44 kW, and cp at 35 °C.
- **Drying:** t_c 1.03 ks and its three distractors; τ 0.59 ks; total 1.69 ks against a naive 1.43 ks; 60 to 80 °C at Y = 0.010 gives T_wb +4.2 K and driving force +50 %.
- **Electrolytes:** the DH limit with 3A_φ, the osmotic form, the Davies form, and the Pitzer γ± and B^γ forms.
- **LM:** the 0.7, 2.5 and 10 factors at FitParameters.cpp:1043, 1050 and 1020; diag(J'J) Marquardt scaling.
- **SLE:** the ideal-solubility and ΔCp-term signs; benzoic acid fusion data.
- **Salt-mixing:** Pitzer & Kim θ = -0.012, ψ = -0.0018.
- **Property-trust:** the glycerol factor of 19.1 (101325/5304); the boiling points of the twelve other rungs.

## 4. Patterns

- **A lesson's narrative is not re-read when the record or engine under it changes (1 confirmed).** The page shows the engine number in its table and contradicts it in its prose (S1-1). The same stale claim is in 4 places in tutorialsGuide-props.tex.
- **Hand-written counts drift from a generated source (3 places):** registry.ts:944 and :952, RulesOfThumbTool.tsx:34.
- **Engine citations outside a gate drift (2 citations, 1 page):** PropertyOriginsTool.tsx:126. Electrolyte-models holds its citations in a test (`EM_CITATIONS`); property-origins and the least-squares prose do not. The least-squares citations happen to still be correct.
- **Theory anchors chosen by shelf rather than by content (4 of 16 tools):** `ch:criticals` for database-to-parameters, property-trust and property-data-sources; `ch:theory-map` for rules-of-thumb.
- **Small internal contradictions between a step and its own limits section (1 page):** psychro straightness, S2-2.

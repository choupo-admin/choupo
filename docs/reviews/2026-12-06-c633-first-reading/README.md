# C633, first independent reading (2026-12-06)

An independent reviewer (not shown the architect's judgement) read three handbook chapters whole against the standard of
top-university course notes and the texts such courses use.  Read-only; about 32 tool calls.  This is the starting point of C633.
The three S1 defects were fixed in the commit that adds this file; the S2 and S3 items stay open under C633.

INDEPENDENT REVIEW: three handbook chapters (overpressure, cosmo-sac-theory, bund). I only read files. I ran no tests or gates. About 32 tool calls.

======================================================================
1. OVERPRESSURE (OverpressureTool.tsx, overpressureLesson.ts, overpressure.ts)
======================================================================
VERDICT: The arithmetic is correct and well checked. A top course would still not adopt it: it presents the standards' equations second-hand with repeated disclaimers, gives no two-phase method even though a textbook in its own reference list has one, and its "problems" are four multiple-choice questions.

Recomputed by hand (all agree with the page):
- Critical constant: 3.6/sqrt(1000·8.314462618) = 3.6/91.1837 = 0.039481. Subcritical: (1e6/3600)·sqrt(8.3145/2000) = 277.78·0.064477 = 17.910. Liquid: (1e6/60000)·sqrt(999.01/2000) = 16.667·0.70676 = 11.779. I also derived the critical unit chain independently (W/3600 = A·1e-6 · P·1e3 · sqrt(M·1e-3/(ZRT)) · f(k)) and got the same constant.
- Fire coefficient in SI: 10.7639^0.82 = exp(0.82·2.37620) = 7.0180. Then 21000·0.2930711·7.0180 = 43 192 W, and 34500·… = 70 959 W. These match "43.19 / 70.96 kW" at overpressureLesson.ts:245.
- API 520 Example 1: k = 1.11 gives C = 0.03948·sqrt(1.11·0.947867^19.1818) = 0.03948·0.63046 = 0.024891. A = 24270/(0.024891·0.975·670)·sqrt(348·0.90/51) = 1492.6·2.4782 = 3699 mm2. Matches.
- API 520 Example 5 (OverpressureTool.tsx:513): 11.78·6814/(0.65·0.97)·sqrt(0.9/1551.6) = 127 310·0.024084 = 3066 mm2. Matches.
- Mass ratio of Example 5 to Example 1: 6814·0.9·0.999·60 = 367 600 kg/h, against 24 270 kg/h, so 15.1. Matches "about fifteen times" at :170.
- Loop witness P1 at 150 bar: operating gauge 149.680 bar; design max(164.648, 151.38) = 164.648; 1.1× that = 181.113 barg, i.e. 182.126 bar abs. This equals the 18 212 635.58 Pa in relief01's propsDict.
- Engine claims I checked:
  - k = Cp_ig/(Cp_ig − R) is at PropertyPoint.cpp:89.
  - Largest-area governance `if (A > Agov)` is at ReliefValveSize.cpp:545.
  - Hvap through Watson is Component.cpp:1476.
  - H_liquid_formation subtracting Δhvap(T) is ThermoPackage.H:425.
  - All correct.

S1 (wrong)
- None found in the equations or the numbers.

S2 (a top course would not accept as is)
- overpressureLesson.ts:144, and throughout (:98, :111, :119, :125, :248, :372, :406, :806–808):
  - Text: "The standards themselves were not read." plus a "NOT READ" note at every equation.
  - Why it is a defect: the chapter's authority rests on a Python library and a web article (the "Tata Consulting Engineers" secondary summary). Crowl & Louvar and CCPS (2017) are in lessonReferences.json "overpressure", and both print the API 520/521 equations and the ASME accumulation rules.
  - Fix: cite those texts as the source of each equation (with chapter and equation number), and keep provenance notes to one footnote.
- overpressureLesson.ts:820–828 (step 13), and Limits "two-phase":
  - Text: "neither Leung's papers nor the standard's annex could be read for it ... Its equations are not in this chapter".
  - Why it is a defect: Crowl & Louvar, in this chapter's own reference list, gives Leung's simplified vent-sizing method for runaway reactions, and CCPS gives the omega method. Two-phase venting is the core of a runaway-relief lecture. Ending it at W = Q/(xλ) leaves the student with no area.
  - Fix: add Leung's omega method (choked mass flux as a function of ω and η), sourced from CCPS or Crowl & Louvar, plus one worked runaway example.
- overpressureLesson.ts:801–858 (OVERPRESSURE_QUIZ):
  - Text: four multiple-choice conceptual questions.
  - Why it is a defect: a top course sets numerical problems, for example: size a PSV for a stated cause; find the governing scenario among three; size a fire case on a horizontal drum with the 7.6 m height limit; size a thermal-expansion relief.
  - Fix: add 4–6 quantitative problems with answers.
- overpressureLesson.ts:249–251 (fire):
  - Text: "The standard counts only wetted surface within the height a pool fire reaches above grade and says how high that is".
  - Why it is a defect: the number (7.6 m / 25 ft) is the one a student needs. The chapter also omits the usual cautions on W = Q/λ: near the critical point λ → 0 (practice sets a floor on λ), and the vapour-displacement correction ρv/(ρl−ρv) is ignored.
  - Fix: state 7.6 m above grade, the near-critical limitation and the displacement term, each sourced.
- overpressureLesson.ts:497–506 (subcritical):
  - The critical equation is derived; F2 is given bare.
  - The chapter also omits that a balanced-bellows valve in subcritical flow is sized with the critical equation and Kb, not with F2.
  - Fix: add the two-line derivation G = F2·sqrt(2ρ1(P1−P2)) from the isentropic nozzle, and the balanced-bellows rule.
- overpressureLesson.ts:169–172:
  - Text: "API 520's own worked examples ... Example 5 ... In the acetone drum of Examples 3 and 4 ... Example 5 shows which one governs".
  - Why it is a defect: one sentence pair uses "Example 5" for two different things (API 520's and the chapter's own).
  - Fix: call the standard's examples "API 520 Example 1/5" everywhere, or number the chapter's examples 13.1, 13.2 and so on.
- Software internals in body text: :174 (ReliefValveSize.cpp:545), :270–273 (Component::Hvap_latent, ThermoPackage.H), :357, :444, :587–596.
  - Why it is a defect: file paths, function names and "the test recomputes it" are software documentation, not engineering exposition.
  - Fix: move every engine pointer into one boxed "In the engine" note per section.

S3 (polish)
- :166 and :834. Text: "a kilogram of liquid passes a square millimetre many times faster than a kilogram of vapour". It is imprecise. Say "the mass flux of a liquid at a given ΔP is many times that of a vapour".
- :402–403. Text: "built-up back pressure ... tolerates at 10 % of its set pressure". This holds for 10 % overpressure only; the limit equals the allowed overpressure (21 % in fire). Say so.
- :407–409. Text: "A pilot-operated valve ... opens fully at the set pressure". This is true of pop-action pilots only; modulating pilots open in proportion. Qualify it.
- Step 10 (:520–553) is one paragraph of about 400 words. Split it into the four regimes, with a short table.
- Display order: the blocks are 6, 7, 1, 2, … (OverpressureTool.tsx:708–728), while the step text says "the section on pressure levels" as though it came later. The logic holds, but the opening sentence of step 1 presumes no prior section. Re-read it in display order.

======================================================================
2. COSMO-SAC (CosmoSacTheoryTool.tsx, cosmoSacTheoryLesson.ts, cosmoSacHand.ts; engine CosmoSac.cpp)
======================================================================
VERDICT: The relations match the engine and Lin & Sandler line for line. Two statements are false (one reverses the acceptor/donor sign convention), the central segment equation has no derivation, and nothing is compared with measurement. As it stands it is an accurate code walkthrough, not course notes.

Recomputed by hand:
- 2002 constants, ΔW for (0.012, −0.012): misfit 0; HB = 85580·(0.012−0.0084)·(−0.012+0.0084) = 85580·(−1.296e-5) = −1.109 kcal/mol. ΔW/RT at 298.15 K (RT = 0.59242) = −1.872.
- (0.01, 0.01): misfit = 0.5·16466.72·0.02² = 3.293 kcal/mol; HB = 0 (σ_don + σ_HB > 0). ΔW/RT = 5.559.
- (0.02, −0.02): HB = 85580·0.0116·(−0.0116) = −11.52 kcal/mol, so ΔW/RT = −19.44.
- LVPP constants: a_eff = π·1.1565² = 4.202 Å². α' = 0.3·0.8041·4.202^1.5/2.395e-4 = 0.24123·8.613/2.395e-4 ≈ 8676 kcal Å⁴/(mol e²).
- The 2002 α' = 16466.72 equals 0.64·0.3·7.5^1.5/2.395e-4 = 16466. So the 2002 polarisation factor is 0.64. Step 8's formula with f_pol = 0.6917 would give 17 796.
- Combinatorial at x_i = 1: φ/x = θ/φ = 1 and l_i − Σx_j l_j = 0, so ln γᶜ = 0. Step 7 is correct.
- Engine/page agreement:
  - Constants: CosmoSac.cpp:16–41, matching cosmoSacHand.ts.
  - Damping ½ and tolerance 1e-8 on the undamped change, with the cap of 500 and no message at the cap: CosmoSac.cpp:182–200.
  - Mixture profile by area weighting: CosmoSac.cpp:210–216.
  - All agree with steps 2–6.

S1 (wrong)
- CosmoSacTheoryTool.tsx:257–259:
  - Text: "The area beyond it on the negative side is the acceptor surface and on the positive side the donor surface".
  - Why it is wrong: it is backwards. σ is the screening charge, opposite in sign to the molecule's surface charge. Lone-pair (acceptor) regions carry positive σ; acidic H (donor) regions carry negative σ. This is why step 3 and CosmoSac.cpp:162 set σ_acc = max(σ_m, σ_n).
  - Fix: "positive side: acceptor (lone pairs); negative side: donor (polar H)". Add one sentence on the sign convention to step 2.
- cosmoSacTheoryLesson.ts:55:
  - Text: "eight universal constants were fitted once to many systems".
  - Why it is wrong: it contradicts step 8 (:211–213), which says only a_eff and c_HB were regressed; σ_HB and α' come from COSMO-RS, and z, r0, q0 and R are conventions or physical constants.
  - Fix: "two universal constants (a_eff, c_HB) were regressed once on many systems; the others come from COSMO-RS or convention".

S2
- No derivation of the two central relations (steps 4 and 5).
  - The segment activity equation and ln γᴿ = n_i Σ p_i[ln Γ_S − ln Γ_i] are stated, never derived.
  - A top course derives them from the restoring free energy (ΔG*_{i/S} − ΔG*_{i/i})/RT and the pairwise, quasi-chemical segment ensemble. That is the content of Lin & Sandler and of Sandler's textbook chapter.
  - Fix: add a five- or six-line derivation (exchange probabilities, then the self-consistency condition, then a sum over segments).
- No measurement in any worked example (Examples 1–7).
  - The examples show γ by hand against γ by the engine, but never against data. For ethanol–water a course would put measured γ∞ (or the azeotrope) beside the prediction. The "accuracy" limit (:363–369) only points to another case.
  - Fix: add one row of measured γ∞, or the azeotrope T and x, with its source, to Example 6 or 7.
- cosmoSacTheoryLesson.ts:240, 253, 266, 279, 292, 304, 317: every quiz answer is option 0.
  - The quiz can be passed blind, and all seven questions are recall.
  - Fix: shuffle the options. Replace at least three questions with computations, e.g. ΔW of a given pair, n_i for a given A_i, or ln γᶜ at a given x.
- Step 8 (:214–220) presents α' = 0.3 f_pol a_eff^{3/2}/ε0 and a_eff = π r_eff² as "the set's", and does not reproduce the 2002 value.
  - The engine itself (CosmoSac.cpp:21–27, 132–140) says the paper leaves two choices open, and that this reading was chosen among four by fitting to Lin & Sandler Table 2.
  - Fix: say in step 8 that these two forms are the engine's reading. Show 16466.72 = 0.64·0.3·7.5^1.5/ε0, so the 2002 row is reproducible.
- Sources (lessonReferences.json "cosmo-sac-theory"):
  - Missing: Ferrarini et al., AIChE J. 64 (2018) 3443, which the default constant set uses (CosmoSacTheoryTool.tsx:131 defaults to "lvpp").
  - Missing: Bell et al., J. Chem. Theory Comput. 16 (2020) 2635 (doi 10.1021/acs.jctc.9b01016), the source of the engine's constants (CosmoSac.cpp header and :15).
  - Missing: Hsieh, Sandler & Lin, Fluid Phase Equilib. 297 (2010), the successor model, which a course would name.
  - Missing: Sandler, Chemical, Biochemical and Engineering Thermodynamics (5th ed.), the course text that treats COSMO-SAC.
  - Fix: add the four.

S3
- Step 4 (:91), "stops when no value moves by more than 10^-8": the engine tests the undamped change; the damped move is half of it. One clause fixes this.
- In 2002 mode, Examples 1–6 are headed "ethanol and water" while the profiles are synthetic Gaussians. The disclaimer appears only in Example 7 and Limits. Put "(synthetic surrogates)" in the example titles when that set is selected.
- Step 3 (:105–116) says what the HB term does but not why (donor–acceptor pairing). One physical sentence would help.

======================================================================
3. BUND (BundTool.tsx, bundLesson.ts, bund.ts; engine BundArithmetic.H)
======================================================================
VERDICT: The best of the three: clear geometry, a correct derivation, and careful sourcing. One unconditional claim is false for the chapter's own default figure, the leak is not modelled although the orifice equation is already in the chapter, and the US codes and the overtopping literature a top course would cite are absent.

Recomputed by hand (default figure: 11×5 m, wall 0.55 m, slope 0.01, freeboard 0.05 m, tanks 20/15/10 m³ with D 2.6/2.4/2.0 m, rule 110 %/25 %):
- V_geo = A(h_w − Δ/2) = 55·(0.55 − 0.055) = 27.225 m³.
- Engine net (flat floor): footprints 5.3093 + 4.5239 + 3.1416 = 12.9748 m². 55·0.55 − 12.9748·0.55 = 30.25 − 7.136 = 23.114 m³.
- V_req = max(1.1·20, 0.25·45) = max(22, 11.25) = 22 m³.
- V_use (T1 failing, usable level 0.50 m):
  - tank centres at x = 2.3, 5.8 and 9.0 m, so the floor is at 0.058 m under T2 and 0.090 m under T3;
  - floor volume = 55·(0.50 − 0.055) = 24.475 m³;
  - T2 displaces 4.5239·0.442 = 1.9996 m³ and T3 displaces 3.1416·0.410 = 1.2881 m³;
  - so V_use = 21.19 m³ < 22.
- Wall at which the engine check is just met (exercise, flat): 22/(55 − 12.9748) = 0.5235 m. With 50 mm of rain: (22 + 2.75)/42.025 = 0.5889 m.
- "25 % governs only above 4.4 × largest": 0.25·T > 1.1·V_max gives T > 4.4·V_max. Correct.
- Engine twin: BundArithmetic.H matches bund.ts function for function. PlantLayout.cpp:4565–4569 deducts every listed footprint, and :4679 and :4688 compute the terms and the required volume. All cited lines are correct; the bund.ts:445 drainFlow citation is exact.

S1
- bundLesson.ts:306–309, repeated in quiz feedback at :643:
  - Text: "The engine's net volume deducts the failing tank too: it is on the safe side by that tank's footprint times the wall height".
  - Why it is wrong: this holds only for a flat floor with no freeboard (bund.ts:37–41 says so; the step does not). On the chapter's own opening bund, the engine passes (23.11 ≥ 22) while the useful capacity fails (21.19 < 22). There the engine is on the unsafe side by about 1.9 m³.
  - Fix: state the condition ("on a flat floor with no freeboard"). Say plainly that a sloped floor and a freeboard can reverse it, as the opening figure shows.

S2
- bundLesson.ts:406–408 and Limits "flows" (:576):
  - Text: "The leak's flow is a declared input, not a model of the hole."
  - Why it is a defect: the chapter already uses the orifice law for the drain (step 10). The leak is the same law under the head (h_tank − h_bund), which falls as the tank drains and the bund fills. A top course would integrate that coupled pair; it is the instructive part of scenario B.
  - Fix: drive the leak with Q = C_d·a·sqrt(2g·(h_in − h_out)). Keep the declared flow as an option.
- The "wave" is named and not quantified (step 10, Limits "static").
  - The overtopping fraction of a catastrophic failure has a literature: Greenspan & Young (J. Fluid Mech. 1978), the HSE research reports on bund overtopping by Thyer and co-workers, and Atherton (2005).
  - Fix: cite it, and give the measured fraction ranges as a reason the 110 % rule does not cover catastrophic failure.
- Sources:
  - lessonReferences.json "bund" holds only Lees, while BUND_SOURCES cites UK and EU documents.
  - For a US course the governing texts are missing: NFPA 30 (diked areas), 40 CFR 112.7(c) and 112.8(c)(2) (SPCC: largest container plus freeboard for precipitation), and CCPS, Guidelines for Engineering Design for Process Safety.
  - Fix: add them as "legal requirement" or "guidance" entries with what each requires. Reconcile the JSON with BUND_SOURCES.
- BUND_QUIZ (:595–717) is conceptual multiple choice only. Its answers are varied, unlike COSMO's.
  - Fix: add numerical problems, e.g. the wall for a given floor, overtopping volume after rain, the drain-down time of an open drain, the time for scenario B to equalise.

S3
- bundLesson.ts:235 cites "HSG176 paragraphs 164-165" for the floor fall to a sump. The chapter's own source entry (:76–79) places floor slope and drainage at 165–167. Also note that HSG176 has the floor fall away from the tank, which is not quite "towards a sump at one end". Align the citation.
- Step 7 (:337–356) and V_rain = dA: rain on tank roofs does not reach the floor unless the roofs drain into the bund. The engine uses a "catch area" and the page uses the whole of A. Name the catch area.
- The opening paragraph (:113–124) is dense with five symbols. A one-line verbal summary before the symbols would read better.

======================================================================
WHAT SEPARATES THESE CHAPTERS FROM TOP-UNIVERSITY COURSE MATERIAL (in order of importance)
======================================================================
1. **No real problem sets.** All three end in multiple-choice recall, and in COSMO-SAC every answer is option 0. MIT, Princeton and Stanford notes, like Fogler, Seader & Henley and Crowl & Louvar, teach through graded quantitative problems with answers.
2. **The central relations are stated, not derived, or are left out.** COSMO-SAC lacks the segment equation and the residual term. Overpressure lacks F2 and gives no two-phase method, although a textbook in its own reference list has one. A course derives the relation it asks students to use, or cites the page where it is derived.
3. **Factual slips survive.** The acceptor/donor sign is reversed, "eight fitted constants" contradicts the chapter's own constant-set section, and the bund's "safe side" claim is false on the page's own default. Each is visible to an attentive student and costs the material its authority.
4. **Sourcing is defensive and incomplete.** Standards are "not read" and reached through a library and a web article. Key primary papers and course texts are missing: Ferrarini 2018, Bell 2020, Sandler's text, Leung via CCPS, NFPA 30 and 40 CFR 112, and the overtopping literature. Top material cites the authoritative text with its equation number.
5. **No contact with measurement in the worked examples.** The examples check the page against the engine, not the model against data. Only the overpressure chapter anchors to published worked examples.
6. **The register mixes software documentation with engineering exposition.** File paths, function names, test behaviour and "not read" notices sit in body paragraphs. They belong in one boxed "In the engine" note per section, leaving the main text as sober and compact as Perry's or Seader & Henley.

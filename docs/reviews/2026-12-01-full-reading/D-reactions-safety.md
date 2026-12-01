# Review D: "Reaction engineering" and "Process safety" EduTools (origin/main, 2026-12-01)

## 1. Scope

The shelves come from `gui/src/ui/methods/registry.ts` (`discipline: "Reaction engineering"` / `"Process safety"`): 18 tools.

| id | page files read (gui/src/ui/methods/ unless noted) | depth |
|---|---|---|
| claus-gibbs | ClausGibbsTool.tsx | equations, numbers, citations |
| how-do-we-know-k | KnowKTool.tsx, knowKLesson.ts | equations and derivations |
| methane-assembly | MethaneAssemblyTool.tsx, methaneAssemblyLesson.ts | steps, citations |
| levenspiel | LevenspielTool.tsx, levenspielLesson.ts | read in full (prose) |
| reactor-ladder | ReactorLadderTool.tsx, reactorLadderLesson.ts | numbers recomputed |
| approach-to-equilibrium | ApproachToEquilibriumTool.tsx, approachToEquilibriumLesson.ts | numbers, citations |
| reaction-enthalpy | ReactionEnthalpyTool.tsx, reactionEnthalpyLesson.ts | read in full, every number recomputed |
| limiting-reactant | LimitingReactantTool.tsx, limitingReactantLesson.ts | read in full, closed form recomputed |
| equilibrium-landscapes | EquilibriumLandscapesTool.tsx, equilibriumLandscapesLesson.ts | numbers, citations |
| declared-pathways | DeclaredPathwaysTool.tsx, declaredPathwaysLesson.ts | numbers, citations |
| syngas | SyngasTool.tsx, syngasLesson.ts (syngasExercise.ts only skimmed) | numbers |
| vanheerden | VanHeerdenTool.tsx, vanHeerdenLesson.ts | read in full; multiplicity bound recomputed numerically |
| thiele | ThielePelletTool.tsx, gui/src/case/thielePellet.ts, tutorials/props/reactor/thiele01_sphere_first_order | steps, quiz and limits read; checked against the witness golden |
| process-safety | ProcessSafetyTool.tsx, processSafetyLesson.ts | historical claims of steps 1-3 |
| overpressure | OverpressureTool.tsx, overpressureLesson.ts | read in full; every unit constant recomputed |
| pool-fire | PoolFireTool.tsx, poolFireLesson.ts, poolFire.ts (cited lines) | read in full; every number recomputed |
| stack-dispersion | StackDispersionTool.tsx, stackDispersionLesson.ts, stackDispersionMath.ts | read in full; derivations and Briggs coefficients checked |
| bund | BundTool.tsx, bundLesson.ts, bund.ts | sources and rules only |

I also resolved all 145 `file:line` citations in these files against origin/main (`cites_out.txt` in this folder) and checked that every `tutorials/...` path they name exists. All paths exist.

**Not reached:**
- The second half of processSafetyLesson.ts (the batch-plant and loop runs).
- Most of bundLesson.ts beyond its sources and rules.
- syngasExercise.ts in detail.
- The JSX bodies of the tool components outside their prose strings.
- No page was rendered, so nothing here is judged on a screen.

## 2. Verdict

The physics on these 18 pages holds up. Every number I recomputed matched: pool fire, overpressure constants, Kirchhoff, Van Heerden's B bound, the shift, the loop closed form and the plume derivation.
The defects are in what the pages point to. Five engine line citations on the reaction pages have drifted to unrelated code. The Thiele page states an effectiveness factor of 0.19 / "a factor of five" that its own default pellet does not give (0.666).
Sourcing is unusually honest throughout ("NOT READ", "read through"). No competitor names were found.

## 3. Findings

### S1

**S1-1. Thiele page: the "factor of five" and η = 0.19 do not describe "this page's pellet".**
- Where: gui/src/ui/methods/ThielePelletTool.tsx:122 (step 1: "at the conditions of this page's pellet, by about a factor of five"). The η = 0.19 example also appears at :165, in the quiz at :235, and in the limit at gui/src/case/thielePellet.ts:711 ("an eta of 0.19 means a bed sized on the intrinsic rate is undersized about fivefold").
- Evidence: the page's default is k = 40 1/s (thielePellet.ts:172-174, `def: 40`). The witness golden at that k gives `eta 6.65742e-01` and `phi_char 3.0483` (tutorials/props/reactor/thiele01_sphere_first_order/expected). By hand: η = 3/φ²(φ coth φ − 1) = 0.3229 × 2.064 = 0.666, so the undersizing is a factor of 1.50, not 5.
- What gives η ≈ 0.19: φ_R ≈ 15, which is k ≈ 40 × (15/3.05)² ≈ 950 1/s. That lies between the ladder rungs 400 (η = 0.279) and 1300 (η = 0.163).
- Correction: "...at this page's default pellet (k = 40 1/s) by a factor of 1.5, and at the ladder's k = 1300 1/s by about six". In the limit at thielePellet.ts:711, write "an eta of 0.19 (k near 1000 1/s on this pellet)", or tie it to the run's own published eta.

**S1-2. reaction-enthalpy: the PFR citation points at the analytic-conversion check, not at `reactionHeat`.**
- Where: gui/src/ui/methods/reactionEnthalpyLesson.ts:229-230, "called with the local temperature — for a plug flow reactor at PFR.cpp:502".
- Evidence: src/unitOperations/reactor/PFR.cpp:502 is "THE ANALYTIC CHECK. Liquid feed or no change in the number of moles: X = 1 - exp(-k tau)". The call is at PFR.cpp:606: `const scalar dHrxn = reactionHeat(thermo, rcomps, rnu, T, targetPhase, ...`.
- Correction: `PFR.cpp:606`.

**S1-3. reaction-enthalpy: `BatchReactor.cpp:1498` and `DynamicCSTR.cpp:841` do not show a frozen reaction enthalpy.**
- Where: gui/src/ui/methods/reactionEnthalpyLesson.ts:231-232, "`batchReactor` (BatchReactor.cpp:484, :1498) and `dynamicCSTR` off its canonical route (DynamicCSTR.cpp:319, :841) integrate a frozen reaction enthalpy".
- Evidence: BatchReactor.cpp:1494-1500 is the fall-off rate-constant evaluation (`kInf = ... modifiedArrheniusRate`). DynamicCSTR.cpp:838-843 is "Mass balance per component". The two first citations are correct: BatchReactor.cpp:484 and DynamicCSTR.cpp:319 (`r.dH = reactionHeat(...)`).
- Correction: re-point :1498 and :841 to the lines where the frozen `dH` is consumed in the energy balance, or drop the second citation of each.

**S1-4. vanheerden: "the root audit, CSTR.cpp:898" points at Gibbs-stoichiometry bookkeeping.**
- Where: gui/src/ui/methods/vanHeerdenLesson.ts:126.
- Evidence: CSTR.cpp:898 is `if (gWant.empty()) gWant.assign(n, 0);`. The audit is the lambda `auditExtentRoots` at CSTR.cpp:1045, called at :1155 and :1413. Its description is at :877-881.
- Correction: `CSTR.cpp:1045` (or `:877-881` for the prose).

**S1-5. vanheerden: "refuses a law that breaks it (CSTR.cpp:424–438)" points mostly at the reverse-rate lambda.**
- Where: gui/src/ui/methods/vanHeerdenLesson.ts:128.
- Evidence: CSTR.cpp:420-431 is `r_rev *= std::pow(Cj, nu[j])` and the end of the rate lambda. The monotone-claim comment starts at :433 and the refusal message is at :453 ("extent Newton relies on g(xi) being monotone").
- Correction: `CSTR.cpp:433-455`.

### S2

**S2-1. limiting-reactant: the case path is split across a line break and reads as a path that looks wrong.**
- Where: gui/src/ui/methods/limitingReactantLesson.ts:186-187: "(tutorials/plant/" + "ammoniaPEQ_baseCase)".
- Evidence: the path exists (`tutorials/plant/ammoniaPEQ_baseCase`), but BRAIN.md and the plant's own name say "greenAmmoniaPEQ_baseCase", and the sentence calls it "Choupo's green ammonia case". A student searching for "greenAmmonia" will not find this folder.
- Correction: "(tutorials/plant/ammoniaPEQ_baseCase, the green-ammonia reference plant)", kept on one line so a grep finds it.

**S2-2. thiele: the quiz and limit reuse η = 0.19 as if it were the page's state.**
- Where: ThielePelletTool.tsx:165 and :235.
- Evidence: the reader sees about 0.67 on the default view (S1-1). The step 3 text "η = 0.19 means..." is correct as an example but sits under a step 1 that says it is this pellet.
- Correction: write "for example, η = 0.19" in step 3, or quote the live eta.

**S2-3. reactor-ladder / approach pages: the equilibrium-reactor line ranges were checked only loosely.**
- Where: approachToEquilibriumLesson.ts:342 (`EquilibriumReactor.cpp:723–821`), declaredPathwaysLesson.ts:101 (`:547–591`) and :313 (`:599–721`, cited for "deposits graphite only if a_C > 1").
- Evidence:
  - 723-821 contains the approach sign (fromThermicity at :808). It holds.
  - 547-591 is mostly the line search and reaches the "extents recovered" block only at :585.
  - 599-721 starts in the Newton matrix (`D[a] = solidAt[a] ? 1.0/Fs ...`), and the a_C test was not found inside it by name.
- Correction: re-point to `:585-591` for the recovered extents, and to the line that compares a_C with 1.

### S3

**S3-1. reaction-enthalpy cites Wikipedia for the IUPAC quotation.**
- Where: reactionEnthalpyLesson.ts:57-61 ("(Wikipedia, "Standard state", citing Pure Appl. Chem. 54 (1982) 1239...").
- Correction: cite the IUPAC recommendation itself (or IUPAC Green Book 3rd ed., §2.11) as the source, with Wikipedia as at most the route.

**S3-2. thiele: the step 1 wording "undersized" versus η being "not a fixed multiplier" (step 3).**
- Where: ThielePelletTool.tsx:118-127 against :155-161, and thielePellet.ts:711-714.
- Evidence: step 3 itself says one pellet's η is "an estimate for the bed, not a fixed multiplier of its volume". The limit's "undersized about fivefold" reads as that multiplier.
- Correction: "undersized by roughly 1/η".

## 4. Patterns

- Engine `file:line` citations in prose that have drifted to unrelated code: 5 certain (S1-2 to S1-5, with S1-3 holding two), 2 to 3 loose (S2-3). All are on the Reaction-engineering shelf. Process-safety citations into its own `.ts` helpers (poolFire.ts, bund.ts) resolved correctly, 27 of 27.
- A lesson number tied to "this page's" state that the default state does not produce: 1 (thiele, repeated in 4 places).
- Recomputed numbers that held: 40+ (pool-fire 14, overpressure 6 constants, reaction-enthalpy 8, limiting-reactant 2, Van Heerden 3, shift 3, plume 3, Briggs coefficients 24, Thiele asymptotes 4). There were no arithmetic errors.
- "NOT READ / reached through" source labelling was applied consistently on the safety shelf (pool-fire 6, overpressure 5, stack 2). This is good practice; nothing to fix.

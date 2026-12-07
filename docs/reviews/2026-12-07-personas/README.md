# EduTools seen by five readers (role-play reviews, 2026-12-07)

Asked by Vitor after the handbook phase (C535) closed on the branch.  Five independent Opus readers, each in a role, read the source text of the chapters they chose (no browser, nothing changed).  Input for C633 and for the backlog.  These are role-plays: opinions to weigh, not measurements.

## What recurs

1. **Problems train no calculation.** Student and lecturer both: the end-of-chapter problems are multiple choice on concepts; they want numerical problems with worked answers, and the lecturer wants per-student numbers solved by the engine and a results sheet he can mark by script.
2. **The reader's own data.** Student (a constant alpha or an x-y table from the problem sheet), engineer (measured plant flows, temperatures and compositions, reconciled, then diagnosed), researcher (own rig data fitted with honest uncertainty): every role wants to put its numbers in, not only the case's.
3. **Missing subjects, by role.** Student: multi-effect evaporators, crystallisation, shell-and-tube design with the F correction, reactors with several or non-isothermal reactions.  Engineer: column rating and revamp (flooding, weeping, downcomer backup at fixed hardware), revamp costs, pharma solvent drying.  Researcher: steady NF/RO transport (SD, SDEM, DSPM-DE as the engine evaluates them), membrane parameter fitting (membrane24), electrodialysis, mass-transfer coefficient from measurements.  Professor: chemical and mixing exergy.
4. **Optimistic defaults.** Engineer: tray efficiency of one and adiabatic dryers make equipment come out undersized; the column-design optimum at 1.05 R_min is explained but unusable.
5. **What to cut.** Student, lecturer and engineer independently: the business pages (ip-strategy, patent-expiry, demand-forecast, tree-of-chemistry) and the tool-internals pages (case-assembly, run-log) are low priority for them; the student finds the source-file citations in the prose noise.  Researcher: the flux-concentration optimum of batch-membrane.
6. **What to keep.** The Limits sections (engineer: 'they told me exactly where to distrust each number'); the engine set beside the textbook (lecturer: Example 9 of McCabe, CMO beside full MESH).

## An MIT thermodynamics professor reads `what-is-exergy`

**Review of the "Exergy" EduTool (what-is-exergy)**

All of the page's prose is in `/home/user/choupo/gui/src/ui/methods/WhatIsExergyTool.tsx`; it has no separate lesson file. I also read the witness case `tutorials/props/molecular/exergy01_air_dead_state`, the `compressor01_air` expected file, `docs/theoryGuide.tex` §sec:exergy and the exergy paragraph of §6128, and the tool's entry in `lessonReferences.json`. Nothing was changed.

**1. Verdict.** I would assign it as supplementary reading in a junior-level undergraduate thermodynamics course, beside Moran or Tester and Modell. I would not assign it as the chapter itself, and not at graduate level. Everything it says about physical exergy is correct and stated with care. For chemical engineers it stops before the part that matters most: chemical and mixing exergy, and separation work.

**2. Physics and rigour.** I found no outright error. These are the imprecisions:
- **Compressor efficiency framing (the most substantive point).** Lines 1038–1041 and the quiz feedback at 579–582 say η_II charges the machine "only with what no later process can recover". The outlet gains 8.74 kW of exergy. With the case's pressure ratio of 8.90 (`compressor01_air/expected:19`), about 5.4 kW of that is mechanical (R T₀ ln 8.90; my ideal-gas estimate). The remaining 3.3 kW or so is thermal, and the usual aftercooler destroys it. On a product–fuel basis (product = pressure exergy) η_II is about 0.54, not 0.874. Lines 997–999 say the choice of what counts as supplied and recovered must be stated, but the example then takes the flattering choice without saying so.
- **Opening loses a qualifier.** Lines 634–635 give Q(1 − T₀/T) for heat "exchanged at temperature T". The body (887–888) correctly limits it to a constant-temperature reservoir; the opening should too.
- **Integral claim is too general.** Lines 891–892 say the stream relation is ∫(1 − T₀/T)δQ "with the pressure term". That holds for an ideal gas. For a real fluid, how the exergy splits into thermal and pressure parts depends on the path; Kotas's thermal/mechanical decomposition is the place to say this.
- **Undefined comparison.** Line 744 contrasts flow exergy with "the exergy of a closed system", but the chapter never defines closed-system exergy or its P₀(v − v₀) term. A student will trip here.
- **Notation drifts.** Line 939 writes undotted B_destroyed = T₀S_gen directly under a rate balance, while line 944 gives S_gen in W/K. The knob (457) uses a per-mole b_destroyed. Upper-case B and lower-case b mix throughout.
- **Lower-bound wording.** Lines 623–627 and 903–908 are correct but say only that the heat is taken at the temperature "that favours it". The point students need is that the reported value sits between the unit's internal generation and the total including the source. That is why "lower bound" and "negative means a violation" are both true; it should be said.
- **Single-phase limit is too narrow.** Lines 597–602 speak only of the controls. The dead state itself can be two-phase at (T₀, P₀), for example humid air or flue gas, and then a single-phase h₀, s₀ is wrong.
- **Wrong citation.** Line 252 cites `IsentropicCore.cpp` for the dS_gen KPI. It is set in `Compressor.cpp:175/240` and `Turbine.cpp:120/237`; the prose at line 954 has it right.
- **Theory Guide misattribution.** `theoryGuide.tex:5878–5880` attributes the maximum-work statement to Gouy–Stodola. Gouy–Stodola is the lost-work theorem, W_lost = T₀S_gen.

**3. Pedagogy.**
What works:
- The sign discussion (734–748), including the negative flow exergy below P₀ and the cold stream in Example 3. Many textbooks get this wrong.
- "Datum-independent, not model-independent" (855–865).
- Saying honestly that the zero at the dead state is an identity, not a validation (844–847).
- The ledger reproduced by hand. I checked it: 298.15 × 4.2262 = 1260 W against the engine's 1.260027 kW, and 10 − 1.26 = 8.74 kW = Ex_out − Ex_in.

Where students would trip, or what a top course would miss:
- The flow-exergy derivation (700–704) is given in words; it should be two lines of equations (w = Δh + q, q = T₀(s₀ − s)).
- Example 2 never makes the real-gas link b = R T₀ ln(f/f₀). That would explain its "SRK residual" in one line.
- There are no throttle-valve or heat-exchanger destruction examples (T₀QΔT/(T_hT_c)).
- No number is compared with a standard reference, such as steam-table exergy.
- The "problems" are five multiple-choice questions with no quantitative exercises.
- The two references are flagged "text not read" in `lessonReferences.json`.
- Chemical exergy is only described (1053–1072): no formula, no table values, no worked number.

**4. Changes, ranked.**
1. **Add ideal-mixture chemical and mixing exergy** against a declared environment composition, even as page arithmetic: Σxᵢb°ᵢ + R T₀ Σxᵢ ln xᵢ. Use it for the minimum work to separate the very air in the witness: R T₀ × 0.514 ≈ 1.27 kJ/mol (my arithmetic). Add one fuel example, exergy against LHV.
2. **Rework Example 6** into thermal and mechanical exergy, state the product–fuel definition, show what the aftercooler destroys, and correct the "no later process can recover" sentence.
3. **Write the derivations as equations and add quantitative problems with answers.** Cover a throttle, an exchanger with finite ΔT, a steam state checked against steam tables, and the fugacity form of isothermal exergy. Define closed-system exergy where line 744 invokes it.

## A third-year undergraduate

Persona: third-year ChemE undergraduate (unit operations and process design; project and exams coming). I read generated/methodTools.json, then McCabe-Thiele (mccabeLesson.ts, McCabeTool.tsx), Flash (flashOperatingLineLesson.ts) and Levenspiel (levenspielLesson.ts). I changed nothing.

**1. What I'd come for, and whether I get it**

I'd come for two things. One is to finally understand the constructions I have to draw by hand in the exam. The other is a defensible number for my design project.

- **Understanding: yes, mostly.** McCabe-Thiele is the clearest of the three.
  - The rectifying-line derivation goes step by step (mccabeLesson.ts:144-164), and so does the q-line (208-224).
  - The "why are the lines straight" point (CMO, 111-129) is exactly what my lecturer skips.
  - The staircase changing with q (McCabeTool.tsx:432-465) is worth more than a lecture slide.
- **Exam practice: no.** The "Problems" are five conceptual multiple-choice questions (mccabeLesson.ts:498-591). Flash has five (flashOperatingLineLesson.ts:262-314) and Levenspiel five (levenspielLesson.ts:266-318). None of them asks me to compute anything.
- **Exam data: not quite.** The curve always comes from the engine for a real pair. My exam gives a constant α or a table of x-y data, and I couldn't see a way to step off on those.
- **Project: partly.** Example 9 (engine CMO against fullMESH) is the kind of thing I'd quote in a report.
- **Style:** the prose is dense. Notes like "buildMccabe in gui/src/case/mccabeThiele.ts" in every section mean nothing to me under time pressure.

**2. Missing or weak, ranked**

1. **Numerical problems with worked solutions.** Each chapter should have 3-5 exam-style problems: given α, x_D, x_B and q, find R_min and N, with the full solution revealed step by step. That is what I'd use the week before the exam; multiple choice doesn't train the calculation.
2. **"Your own data" mode.** Let me type a constant α, or paste an x-y table from my problem sheet, and draw the staircase on it. Then I can check my hand answer against the page directly.
3. **Core unit-operations topics that are missing.** I found nothing on:
   - multi-effect evaporators
   - crystallisation
   - shell-and-tube exchanger design (LMTD with the F correction, Kern); only ε-NTU rating exists
   - sedimentation or agitation

   These are on my syllabus and the list jumps from heat-exchanger rating straight to pool fires and patents.
4. **Reactors beyond one isothermal reaction.** Levenspiel is limited to a single isothermal reaction (levenspielLesson.ts:208-217). I need selectivity for parallel and series reactions, and a non-isothermal or adiabatic PFR. Those carry most of the marks in reaction-engineering exams and most of the work in a design project.
5. **A short "exam summary" box at the top of each chapter:** the five formulas, their assumptions and typical traps, on one screen. The handbook prose is thorough, but I can't revise from 12 sections of it.

**3. What I'd not spend effort on**

I'd drop the "how Choupo works" code-location material for students, meaning the "Location of the construction in the code" limit (mccabeLesson.ts:430-438) and the repeated source-file citations in the text. A footnote or toggle would be enough. I'd also put the IP-strategy, patent-expiry and tree-of-chemistry pages below the missing unit operations: nice reading, but they won't help me pass or finish the design project.

## A university lecturer (separations and design, 120 students)

Lecturer persona (separation processes and process design, 120 students a year). I read generated/methodTools.json, McCabeTool.tsx with mccabeLesson.ts, columnDesignLesson.ts with ColumnDesignTool.tsx, and the problem lists of hunterNashLesson.ts, kremserLesson.ts and fugLesson.ts.

**1. What I would come for, and whether I get it**

I would come for three things: a construction my students can explore before the tutorial, a source of design-project specifications, and a way to check what they hand in.

- **Exploring before the tutorial: mostly yes.** McCabe–Thiele draws the equilibrium curve from the engine. Students can change the pair, the γ model, the vapour EoS and the pressure (McCabeTool.tsx:209-214, 324-342). Example 9 (McCabeTool.tsx:618) sets constant molar overflow beside a full MESH column. That is the comparison I make by hand on the board every year.
- **Varying the specification on the page: no.** The chapter's x_F, x_D, x_B and q are a fixed reference (`MCCABE_REFERENCE`, McCabeTool.tsx:81, 278-279), and R is fixed at 1.3 R_min (line 83). I can't give each student their own purity or feed condition in the chapter itself.
- **Design projects: partly.** Column Design gives me the R–N curve, diameter, installed cost and the optimum reflux. But it is a recorded run (columnDesignLesson.ts:552-556) of two fixed binaries. Its own Limits say the optimum lands at or below the textbook 1.05–1.5 R_min (lines 613-624), and I would have to explain that before I could set it as an exercise.
- **Problems I can set: no.** Every "Problems" block is four-option multiple choice about concepts (mccabeLesson.ts:498-590; Hunter-Nash 6, Kremser 4, FUG 5, Column Design 6). None asks for a number, and none comes with a worked answer I can mark against. They work as reading checks, not exercises.

**2. Five things missing or weak, ranked**

1. **Numerical problems with parameters I can vary, solved by the engine.** I need different numbers for each of 120 students, because shared numbers get copied.
2. **A results sheet a student submits and I can check.** That means the inputs plus the engine's answer with tolerances, so marking 120 submissions is a script and not a weekend.
3. **A specification panel on the McCabe and Column Design pages** (x_D, x_B, z_F, q, R/R_min, E_MV). Exam questions are built from specifications, not from a choice of mixture.
4. **A multicomponent column worked end to end** (shortcut, then rigorous, then sizing), with one ternary or quaternary example. Design projects are never binary, and Column Design is limited to two binaries (lines 560-566).
5. **Printable, exam-ready figures**: a blank equilibrium diagram, or a triangular diagram with tie lines for Hunter-Nash. I prepare these every year, and preparation time is what decides whether I adopt a tool.

**3. What I would not spend effort on**

The material about how the tool works (case-assembly, run-log) and the business chapters (ip-strategy, patent-expiry, tree-of-chemistry, demand-forecast). They don't help me assign, check or grade a separations or design course. That effort should go into item 1 instead.

## A plant process engineer (12 years, chemical and pharma)

Persona: process engineer, 12 years in chemical and pharma operations. I read generated/methodTools.json, the Dryer diagnosis chapter (gui/src/ui/methods/whyDidItNotDryLesson.ts plus WhyDidItNotDryTool.tsx), Column design (columnDesignLesson.ts plus ColumnDesignTool.tsx) and the outline of Capital cost of a plant (plantCostLesson.ts). I changed nothing.

**1. What I would come for, and whether I get it**

I would come for three things: finding out why a unit misses spec, checking whether existing hardware can take more throughput, and getting a cost number I can defend.

- **Dryer diagnosis.** The framing is right. The air, time and equilibrium limits are each tested from the run's own numbers, and the page warns that a remedy aimed at the wrong limit changes nothing (whyDidItNotDryLesson.ts:79-88). It prints the tolerances it classifies by and does not pretend the classification is physics (:344-351). But it diagnoses four of the engine's own dryers, not mine. The only control on the diagnosis is the air-flow slider (WhyDidItNotDryTool.tsx:235). I cannot enter my measured inlet and outlet temperatures, humidity or feed rate.
  - There are no wall heat losses: "neither unit includes" (:362-363).
  - The solid dryer reads the equilibrium moisture at the inlet gas's water activity (:385-386). That is optimistic for a co-current dryer, where the product leaves in the exhaust gas.
- **Column design.** This is a grass-roots design order, not a revamp. The page reads a table recorded once (:552-557), not a live run.
  - It assumes constant molar overflow and an ideal vapour (:568-574).
  - The trays are equilibrium stages (efficiency of one), so the tower comes out shorter and cheaper than a real one (:358-375).
  - The resulting optimum sits at or below 1.05 times minimum reflux, the bottom of the textbook range (:613-625). Nobody builds there. The page explains why it lands there, which I respect, but I cannot use the number.
  - The engine already computes tray pressure drop and downcomer backup (:353), but the chapter only uses hydraulics to size a new tower.
- **Capital cost.** Turton bare-module costing with an estimate class (plantCostLesson.ts:55-61) is fine for screening. Nothing covers brownfield work.

**2. Missing or weak, ranked**

1. **A "my plant" mode.** Let me type measured flows, temperatures and compositions, reconcile them, then run the diagnosis. Troubleshooting starts from the control-system trend, not a teaching case.
2. **A column rating and revamp chapter.** Fixed diameter and tray layout; raise the feed until a tray floods, weeps or backs up its downcomer, and name the limiting tray. Most column work I do is debottlenecking, not new design.
3. **Real efficiencies and losses as the default.** That means an overall tray efficiency (an O'Connell-type correlation) and dryer heat losses, stated with their sensitivity. Efficiency of one and an adiabatic dryer bias every answer the same way: too optimistic, and the equipment comes out undersized.
4. **Revamp cost estimating.** Tie-ins, demolition, shutdown days and lost production, with an accuracy band. Management approves a revamp on the shutdown and lost-production bill, which usually exceeds the equipment cost.
5. **Pharma drying.** Vacuum and agitated filter-dryers removing organic solvents, with residual-solvent limits and batch cycle time. The current chapters assume air and water, which is not how my pharma dryers work.

**3. What I would not spend effort on**

The Intellectual property as competitive strategy chapter (ip-strategy), and with it patent expiry and demand forecasting. That is business-school material that better sources already cover. A simulator earns my trust on physics and hardware, not on legal strategy.

One thing to keep: the Limits sections. They told me exactly where to distrust each number, which is what a black box never does.

## A membrane and electrochemistry researcher

I read the following (read-only, 9 tool calls, nothing written or run): generated/methodTools.json, batchMembraneLesson.ts, leastSquaresLesson.ts and electrolyteModelsLesson.ts, all in /home/user/choupo/gui/src/ui/methods/. Answer, in the persona's voice:

**1. What I came for, and whether I got it**

I came to see what the NF, RO and ED models really are and how to fit their parameters to my own rig data with honest uncertainty. Of 118 chapters, only one is about membranes: `batch-membrane`.

- **What it does well:** it is careful about assumptions. It sets the constant-rejection laws against the engine's own trajectory, `washoutActual` against `washoutIdeal` (batchMembraneLesson.ts:351-360). It names the Hermia laws it refuses (:396-409) and why `k_film` must be declared (:657-666).
- **What it admits:**
  - "neither case is validated against a measured diafiltration" (:627-628)
  - "the tree carries no measured fouling data" (:648)
- **`least-squares`** has the right toolkit: LM, covariance, and the identifiability rule (cond < 1e8, |rho| < 0.999) at leastSquaresLesson.ts:347-372. But its only worked case is NRTL bubble points. That is odd, because the engine already has `FitParametersMembrane.cpp` and a `membrane24_fit_then_simulate` tutorial.
- **`electrolyte-models`** step 6 gives osmotic pressure from the water activity (electrolyteModelsLesson.ts:273). That is useful, but it is one section.

So the transparency I want is there in style but mostly absent in my domain. There are 28 membrane tutorials and no chapter that explains their relation set.

**2. Missing or weak, ranked**

1. **Fitting membrane parameters.** A chapter that fits A_w and B_s, and the DSPM-DE r_p, X_d and dielectric term, to rejection-against-flux data, running membrane24 live, with the r_p–X_d correlation tested and ions held out. This is the Methods section of every paper I write, and a referee asks first whether the parameters are separately identifiable.
2. **Steady NF and RO transport.** Solution-diffusion against SDEM against DSPM-DE (Donnan, steric, Born), the finite-difference pore solve (membrane20), and the NanoFiltran anchors on the page. I must defend which exclusion mechanism carries my rejection, and a page should show the equations exactly as the engine evaluates them.
3. **Electrodialysis.** Limiting current density, current efficiency and the stack balance, anchored to Geraldes & Afonso ED Table 4. The engine has ED and batch ED, and there are zero pages on either.
4. **Estimating k from measurements.** Polarisation in a crossflow channel (Schock-Miquel, multi-ionic membrane14), and getting k from measured R_obs against J at several velocities. The batch page declares `k_film`, but on a real rig it is the least certain number and drives the wall concentration.
5. **Fitted sigma carried into a prediction, plus one measured rig.** Propagate the fitted sigma into module predictions (recovery, specific energy) as a band, and compare against at least one measured pilot. "Defend every number" means a band and an anchor, not a point.

**3. What I would not spend effort on**

The graphical flux-concentration optimum taken from the Millipore brief (steps 8-9). The page itself says the result covers one buffer only and "could move in either direction" (:631-643). Since the engine already integrates the trajectory, I would spend that effort on fitting and on ED instead.


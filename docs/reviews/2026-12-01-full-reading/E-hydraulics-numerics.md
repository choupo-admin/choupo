# Review E: EduTools on the "Hydraulics & control" and "Flowsheeting & numerics" shelves (origin/main, 2026-12-01)

## 1. Scope

Shelf membership is taken from `gui/src/ui/methods/registry.ts` (origin/main). There are 21 live tools:

- **Hydraulics & control (12):** pump-system, compression, fault-diagnosis, loop-placement, compressor-choice, control-valve, letdown, column-control, bode, operator-panels, data-reconciliation, gas-line.
- **Flowsheeting & numerics (9):** stiff-chemistry, tear-streams, linear-algebra-without-pain, relaxation, wegstein, active-set-qp, optimizers, interior-point, element-potential.

**Read in full, with numbers recomputed and engine citations checked:**

| lesson file | what was checked |
|---|---|
| `pumpSystemLesson.ts` | all prose |
| `compressionLesson.ts` | every number recomputed |
| `controlValveLesson.ts` | every derivation redone by hand |
| `letdownLesson.ts` steps 1-12 | choke, F_F and ΔP_max recomputed |
| `gasLineLesson.ts` | derivation redone; all Pipe.cpp cites checked |
| `compressorChoiceLesson.ts` steps 1-5 | derivations |
| `wegsteinLesson.ts` | all prose; Wegstein.cpp, Wegstein.H and Flowsheet.cpp cites checked |
| `relaxationLesson.ts` | steps 1-9 |
| `tearLesson.ts` | all prose |
| `bodeLesson.ts` | all prose and limits; engine claims checked by grep |

**Read for numbers, equations and citations only (grep pass, not every sentence):**

- `linearAlgebraLesson.ts` (LU.cpp and NewtonND.cpp cites)
- `activeSetQpLesson.ts`
- `interiorPointLesson.ts` (BarrierUpdate.cpp and IPParameters.H)
- `elementPotentialLesson.ts` (the shift and coking numbers recomputed)
- `stiffChemistryLesson.ts` (all tables and steps)
- `optimizersLesson.ts` (the shadow price recomputed from its own table)
- `dataReconciliationLesson.ts` (chi-square and Šidák critical values recomputed)
- `loopPlacementLesson.ts`
- `faultDiagnosisLesson.ts` (absolute humidity, sigma fractions and ARL recomputed)
- `operatorPanelsLesson.ts` (NUREG-0700 citations only)

**Not reached:**

- `columnControlLesson.ts` (tables only glanced at).
- The `.tsx` components and the `*Math.ts` files beyond `wegsteinMath` and `relaxationMath`. I did not check their arithmetic against the lessons; the lessons' own tests claim that check.
- Quiz items, except where they contradict a step.
- No page was rendered.

## 2. Verdict

The physics and mathematics on these 21 pages hold up well. Every derivation I redid closed, and every number I recomputed matched to its printed digits:

- compression: head, staging and isentropic-vs-polytropic efficiency
- letdown: choke ratio and ΔP_max
- data reconciliation: chi-square and Šidák critical values
- element potential: the shift equilibrium and the coking activity
- optimizers: the shadow price
- stiff chemistry: the RK4 limit 2.785 and the Hermite defect

The defects are of three kinds:

- **Engine claims that went stale.** Pump-system says "no NPSH anywhere in the engine", which is false since C441.
- **Engine file:line citations that drifted.** These are in the wegstein and tear-streams pages, which have no per-line test gate.
- **One inverted sentence on the control-valve page.** It says "authority near one" where it means the opposite.

## 3. Findings

### S1: wrong

**S1-1. pump-system says the engine computes no NPSH anywhere, which is false.**
- Where: `gui/src/ui/methods/pumpSystemLesson.ts:372`, limit title: "No NPSH, no cavitation check, anywhere in the engine."
- Same claim at `pumpSystemLesson.ts:302-303`, step 5 gloss of NPSH_a: "Not computed by this engine: no unit publishes an NPSH of either kind".
- Same claim in the header comment at `:38`: "a repository-wide search for NPSH or cavitation returns nothing at all".
- Evidence: `src/unitOperations/rotating/Pump.cpp:550-599` forms the NPSH available (`pumpSelection::npshAvailable`, :572) and the NPSH3 at BEP (`npsh3FromNss`, :583), and prints "NPSH3 (BEP)" (:599).
- The page contradicts itself: the step-5 note and the limit body (`:373-374`) both say "the pump unit's opt-in selection, C441, does".
- Correction for the title: "No NPSH on this diagram's pump (the typed-efficiency model)."
- Correction for the gloss: "Not computed by the typed-efficiency pump this diagram uses (the pump's opt-in `selection` or `curve` does compute it, C441)."
- Also fix the header comment.

**S1-2. control-valve inverts the meaning of authority in step 4.**
- Where: `gui/src/ui/methods/controlValveLesson.ts:213`, step 4: "In a line that holds most of the pressure (authority near one) the linear valve gives the flattest gain".
- Evidence: authority is the valve's share of the drop, a = ΔP_v,0/P_t (same file, step 1 formula). A line that holds most of the pressure therefore has an authority near ZERO.
- The page's own quiz (`:350` question, `:357` feedback) says it correctly: "when the valve holds nearly all the available pressure ... authority near one".
- Correction: "Where the valve holds most of the pressure (authority near one) the linear valve gives the flattest gain; equal percentage is the one that rescues a line which takes most of the drop."

### S2: misleading

**S2-1. control-valve split range: "the small one set to close first" reads backwards.**
- Where: `gui/src/ui/methods/controlValveLesson.ts:240`, step 5: "a running valve for the normal load and a smaller starting valve for the low flows, the small one set to close first."
- Evidence: in the arrangement the same sentence describes (the small valve carries the low flows), the small valve is the first to OPEN as demand rises and the LAST to close as it falls. Otherwise the low flows would have no valve.
- Correction: "... the small one opening first and closing last."

**S2-2. wegstein step 8 cites the wrong line for the stopping test.**
- Where: `gui/src/ui/methods/wegsteinLesson.ts:501`: "(src/unitOperations/flowsheet/Flowsheet.cpp:3639, ...".
- Evidence: Flowsheet.cpp:3639 (origin/main) is restart-record code ("`[restart] the record is not used`"). The unscaled test is `lastDelta = normL2(gx, x)` at :3783, and `if (lastDelta < tearTol && eConv)` at :3818.
- Correction: "Flowsheet.cpp:3783 and :3818".
- The norm itself is cited as ":2046-2055"; `normL2` spans :2047-2056.

**S2-3. tear-streams step 7 cites the wrong line for where 0/ is read.**
- Where: `gui/src/ui/methods/tearLesson.ts:244`: "Flowsheet.cpp:2392 reads 0/".
- Evidence: :2390-2394 is `packTears(...)`. 0/ is read by `StreamStateIO::readStateDir("0", thermo)` at :2777. `validateSequentialPlan` is called at :2781, not :2778.
- Correction: "Flowsheet.cpp:2777 reads 0/, Flowsheet.cpp:2781 validates the plan".

**S2-4. interior-point: "first by a fifth" should be "first to a fifth".**
- Where: `gui/src/ui/methods/interiorPointLesson.ts:168`: "the cushion is made smaller by the rule of BarrierUpdate.cpp:47 -- first by a fifth, then faster."
- Evidence: `BarrierUpdate.cpp:47` is μ ← max(floor, min(κ_μ μ, μ^θ_μ)), with κ_μ = 0.2 (`IPParameters.H:61`). Each update multiplies μ BY 0.2, which reduces it TO a fifth. "By a fifth" means a 20 % cut (×0.8).
- Correction: "first to a fifth of its value at each update, then faster (as μ^1.5)."

### S3: polish

**S3-1. compression: the two-section example quotes the wrong ratio.**
- Where: `gui/src/ui/methods/compressionLesson.ts:175`: "two sections of ratio 3.5 each still reach 480.8 K".
- Recomputed: 298.15 × 3.5^0.37851 = 479.0 K. The 480.8 K belongs to the engine's drop-inclusive two-section ratio: (480.8/298.15)^(1/0.37851) = 3.535.
- Correction: "two sections (ratio about 3.54 each with the cooler drop) still reach 480.8 K".

**S3-2. compression: c is mis-rounded.**
- Where: `compressionLesson.ts:273`: "c = 1114.8 kW".
- Recomputed: ṁ·R_s·T_1·1.01/(m·η_p) = 3.64569 × 288.25 × 298.15 × 1.01 / (0.378505 × 0.75) = 1114.72 kW.
- Correction: "1114.7 kW". The four W_N values printed beside it are right.

**S3-3. wegstein: duplicated cite.**
- Where: `gui/src/ui/methods/wegsteinLesson.ts:277`: "(src/solver/Wegstein.cpp:85, :85)".
- Correction: "(src/solver/Wegstein.cpp:85)".
- The other Wegstein.cpp cites (:66, :74-77, :79-80, :88-92) and `Wegstein.H:74-75` check out.

**S3-4. gas-line: wrong line for where the fittings are added.**
- Where: `gui/src/ui/methods/gasLineLesson.ts:212`: "The engine adds the loss coefficients of fittings to f L/D (Pipe.cpp:893-894)".
- Evidence: the sum is formed at Pipe.cpp:882 (`Kfric = f * L / D + sumK`); :893-897 is the choke refusal.
- Correction: "(Pipe.cpp:882)".
- Every other Pipe.cpp cite on the page checks out (857, 859, 884, 891-892, 904, 925, 928, 942).

**S3-5. fault-diagnosis: one absolute humidity mis-rounded.**
- Where: `gui/src/ui/methods/faultDiagnosisLesson.ts:144-145`: "The page gets 10.70 and 10.27 g/m3 ...; the story rounded them to about 10.7 and 10.2."
- Recomputed: 0.52 × p_sat(22.3 °C)/(R_v T) = 10.27 g/m³, which rounds to 10.3. The quiz feedback on the same page (`:397`) says 10.3.
- Correction: "10.7 and 10.3".

**S3-6. relaxation step 8: run-on sentence.**
- Where: `gui/src/ui/methods/relaxationLesson.ts:363-365`: "... with a 1e-8 change in the result, but the tears then converge to the coarse model's fixed point, it was tried on one plant whose beds sit near equilibrium; ..."
- Correction: "... with a 1e-8 change in the result. But the tears then converge to the coarse model's fixed point, and it was tried on only one plant, whose beds sit near equilibrium; ..."

**S3-7. stiff-chemistry: "7 % cheaper" overstates the saving.**
- Where: `gui/src/ui/methods/stiffChemistryLesson.ts:143`: "1.07 times (sparse 7 % cheaper)".
- Recomputed: if dense costs 1.07 times sparse, sparse is 1 − 1/1.07 = 6.5 % cheaper. It is dense that is 7 % dearer.
- Correction: "1.07 times (dense 7 % dearer)".

## 4. Patterns

- **Engine file:line citations drift on pages with no per-line test gate: 4 found.**
  - wegstein :501 (Flowsheet.cpp:3639)
  - tear-streams :244 (Flowsheet.cpp:2392)
  - gas-line :212 (Pipe.cpp:893-894)
  - wegstein :502 (off by one)

  The pages that keep a CITATIONS table with a `contains:` fragment had no drift: stiff-chemistry, interior-point and optimizers. Extend that table to the others.
- **A page states "the engine has no X" and the engine later gained X: 1 found** (pump-system NPSH, 3 places on one page). The same page, written later, carries both the old and the new sentence.
- **Prose contradicts the page's own quiz: 2 found.**
  - control-valve: step 4 vs quiz `:357`
  - fault-diagnosis: note `:145` vs quiz `:397`
- **Rounding or wording of a recomputed figure: 4 found.**
  - compression: 3.5 vs 3.535; 1114.8 vs 1114.7
  - interior-point: "by" vs "to"
  - stiff-chemistry: 7 % vs 6.5 %

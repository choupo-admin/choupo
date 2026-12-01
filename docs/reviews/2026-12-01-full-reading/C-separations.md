# Review C: EduTools shelf "Separations & phase equilibria" (origin/main a825d6d6df, 2026-11-30)

## 1. Scope

Shelf membership comes from `gui/src/ui/methods/registry.ts` (origin/main): 25 tools declare
`discipline: "Separations & phase equilibria"`. The three C535 families are at registry.ts:322-361:
Drying (psychro, drying, dryer-selection, why-did-it-not-dry), Adsorption (adsorption-isotherms,
batch-adsorption, breakthrough, lub-scaleup, chromatography, adsorbent-selection) and Distillation
(flash-operating-line, mccabe, ponchon-savarit, fug, column-design, equilibrium-or-rate-based).

**Read in full, with every worked number recomputed (python3) or traced to its witness/engine line:**
- Distillation family: `flashOperatingLineLesson.ts`, `mccabeLesson.ts`, `ponchonLesson.ts`, `FugShortcutTool.tsx` lead
  and `fugLesson.ts` equations, `columnDesignLesson.ts` and the `ColumnDesignTool.tsx` lead, `equilibriumOrRateBasedLesson.ts`.
- The ten-minute leads of all 16 family chapters (the leads in `*Tool.tsx` and `*Lesson.ts`).
- Drying family: `psychroLesson.ts` steps 1-3, and every numeric line of `dryingLesson.ts`, `whyDidItNotDryLesson.ts` and
  `dryerSelectionLesson.ts`.
- Adsorption family: the leads, plus the t_b/LUB numbers in `breakthroughLesson.ts` and `lubScaleupLesson.ts`. Chromatography
  was checked against `ChromatographyTool.tsx` BASE and the `chromatographyLesson.ts` equations.
- `rayleighLesson.ts` in full.

**Read only for equations and numeric claims** (formulas checked against standard texts, numbers spot-checked):
kremser, transfer-unit, one-flux-many-units, residue-curves (including the PUBLISHED_AZEOTROPES table), hunter-nash,
filter-press-cycle (including `filterCycle.ts`), how-many-phases, fluidised-beds (including the units in the code),
batch-membrane, sour-water.

**Engine and witness checks:**
- `tutorials/steady/flash/flash01_benzene_toluene/expected` (V/F 0.30398).
- `tutorials/steady/distillation/shortcut01_benzene_toluene/expected` (N_min 10.0678, N 21.588, R_min 1.2942, alpha 2.4914).
- The column-design citations DesignSpec.cpp:375, DistillationColumn.cpp:661-662 and :5148, ShortcutColumn.cpp:136 and :306:
  each points at what it claims.
- References for the rate-based page in `lessonReferences.json`: spot-checked.

**Rendered** (Playwright, 1366x768, live site): column-design, ponchon-savarit, chromatography, lub-scaleup. All four load
with 0 page errors.

Note for the coordinator: the brief's URL `https://www.choupo.org/app/?tool=<id>` lands on the app's home page. A tool opens
only with `?workspace=methods&tool=<id>`, which is the contract stated in registry.ts's header.

**Not reached:**
- The bodies of kremser, transfer-unit, one-flux-many-units, sour-water, hunter-nash, batch-membrane, how-many-phases and
  fluidised-beds, beyond their equations and numbers.
- The data tables `dryerTables.ts`, `adsorbentSelectionData.ts` and `adsorbentCatalogue.ts`, checked against their books.
- The four residue-curve azeotrope readings, checked against their articles.
- The interactive benches and quizzes of the non-family tools.
- Renders of the other 21 pages.

## 2. Verdict

The shelf is numerically sound: every worked number I recomputed (about 60 of them, from Fenske, Gilliland, Langmuir,
Freundlich doses, drying times, Mujumdar energy ranges and diafiltration losses to the filter-press optimum) is right. No
S1 was found. The defects are about presentation. One chromatography number is given on an unstated velocity basis. The
two adsorption chapters quote the same bed with two different breakthrough times. Several last-digit roundings do not
reproduce the arithmetic printed beside them.

## 3. Findings

### S1
None found.

### S2

**S2-1. Chromatography lead: "fluid at 0.05 m/s" is the superficial velocity, but the sentence makes it the solute's carrier
speed.** (`gui/src/ui/methods/ChromatographyTool.tsx:426`)
- The lead says "the page's default column (0.5 m long, fluid at 0.05 m/s) ... each solute travels at the fluid's speed times
  the fraction of its time spent there ... k' 12.4 and 18.6, so they leave at about 54.6 s and 79.4 s".
- A student who multiplies takes L/v = 0.5/0.05 = 10 s and gets 10 × 13.4 = 134 s, not 54.6 s.
- The page's own numbers use t0 = εL/u = 0.4 × 0.5/0.05 = 4.0 s. The interstitial speed is 0.125 m/s, and
  t_R = 4.0 × 13.39 + 1 = 54.6 s. Sources: `chromatographyLesson.ts:68`, `ChromatographyTool.tsx:65` (eps 0.4) and `:259`
  (u 0.05, labelled "superficial velocity u" at `:439`).
- Correction: "(0.5 m long, superficial velocity 0.05 m/s, so the fluid moves between the particles at u/ε = 0.125 m/s and
  crosses the column in t0 = 4.0 s)".

**S2-2. The Bed and Scale-up chapters quote two breakthrough times for the same bed, and the Scale-up page itself uses both.**
(`gui/src/ui/methods/lubScaleupLesson.ts:65-66` against `breakthroughLesson.ts:70-71` and `lubScaleupLesson.ts:533,541`)
- The Bed lead says: "classroom bed (0.5 m, u = 0.05 m/s ...) t_b = 2934 s ... unused length 1.75 cm, 3.5 %".
- The Scale-up lead, on the same bed, says "t_b = 2913 s of t_st = 3041 s, so LUB = 2.1 cm ... L_full = 1.665 m". Its own
  quiz then uses t_b = 2934 s, LUB 0.0175 m and 1.662 m.
- The reason (the page's linear interpolation of the sampled curve against the engine's fine-step KPI) is given only at
  `lubScaleupLesson.ts:285-289`, deep in the page.
- A student moving from Bed to Scale-up, or from the lead to the quiz, sees the "same" LUB change by 20 % (1.76 against
  2.1 cm) with no explanation.
- Correction: quote one value in both leads and the quiz, either the engine's 2934 s (LUB 1.76 cm, L_full 1.662 m) or 2913 s
  with the clause "(read off the page's sampled curve; the engine's own KPI is 2934 s, see step N)".

### S3

**S3-1. Ponchon-Savarit: "3 x 41.0 = 123.1" does not multiply.**
- Where: `gui/src/ui/methods/ponchonLesson.ts:323` (lead), `:280` and `:284` (quiz).
- 3 × 41.0 = 123.0. The engine's gap is evidently 41.03 kJ/mol.
- Correction: "41.03 kJ/mol ... 3 × 41.03 = 123.1 kJ", or round the duty to 123.0.

**S3-2. Ponchon-Savarit step 4: a duplicated clause.**
- Where: `ponchonLesson.ts:202-203`.
- The text reads "Ponchon-Savarit adds the energy balance, drawn: the energy balance is drawn, the flows L and V may change
  ...".
- Correction: "Ponchon-Savarit draws the energy balance: the flows L and V may change ...".

**S3-3. Scale-up quiz: rounding inconsistent with the lead.**
- Where: `lubScaleupLesson.ts:541`.
- The quiz gives "L_es = 0.5 × 10 000/3041 = 1.645 m". 5000/3041 = 1.6442, and the lead (`:67`) prints 1.644.
- Correction: "1.644 m".

**S3-4. Bed lead: truncated, not rounded.**
- Where: `breakthroughLesson.ts:71`.
- 0.5 × (1 − 2934/3041) = 0.01759 m, which rounds to 1.76 cm, not 1.75 cm.
- Correction: "1.76 cm".

**S3-5. Column design: missing space in the installed-cost line (seen on the render).**
- Where: `gui/src/ui/methods/ColumnDesignTool.tsx:401-402`.
- The page renders "reflux drum 21thousand EUR". JSX drops the line break after `{...}`.
- Correction: `{" "}thousand EUR` or `{" "}thousand EUR`.

**S3-6. Psychrometric chart step 3: garbled sentence.**
- Where: `gui/src/ui/methods/psychroLesson.ts:165`.
- The text reads "an adiabatic humidification reads as a nearly straight line at all (neither family is exactly straight
  ...)".
- Correction: "an adiabatic humidification reads as a nearly straight line (neither family is exactly straight ...)".

**S3-7. Flash quiz "two-curves": the question is tagged to the wrong step.**
- Where: `gui/src/ui/methods/flashOperatingLineLesson.ts:229-240`.
- The question asks for equilibrium AND the material balance, but it is tagged `steps: [2]` and its feedback cites "(step 2)".
  The balance is step 3 (`:96-127`).
- Correction: `steps: [2, 3]` and "(steps 2 and 3)".

**S3-8. Flash quiz "one-stage": the feedback does not say why the answer is right.**
- Where: `flashOperatingLineLesson.ts` (quiz `one-stage`).
- The feedback describes a flash ("one drum on a P&ID ...") but never says why the flash comes first.
- Correction: prepend "Because a column, an absorber and an extraction cascade are this same step repeated;".

### Verified and correct (no finding; listed so the next reader does not redo them)

**Distillation family**
- McCabe lead: y*(0.5) = 0.714, R_min = 1.10, N_min = ln 361/ln 2.5 = 6.43. The staircase recomputed with a constant
  relative volatility of 2.5 gives 11, 12 and 15 stages at R = 2, 1.65 and 1.3.
- McCabe: the q-line derivation and its slope readings.
- Flash lead: the balance closes, 0.696 × 0.334 + 0.304 × 0.551 = 0.400. The witness gives V/F 0.30398.
- FUG lead: 10.07 and 21.6 match shortcut01's golden. The Molokanov form recomputes N = 21.588. The Kirkbride exponent is
  0.206.
- Column design: D/F = 0.29/0.84 = 0.345 (render). The factor 2.12 = 1.964/0.93. The five engine citations hold.
- Rate-based page: the factors 9.9/8.2 = 1.20 and 687/163 = 4.21. HETP = H_OG ln λ/(λ−1) and H_OG = H_G + λH_L; the
  transfer-unit page derives the same relation correctly.
- Ponchon: the latent-heat deviations +2.1 % and +5.5 % against 40.66 and 38.56 kJ/mol.

**Drying family**
- Psychro: Y_sat at 60 °C = 0.622 × 19.95/81.38 = 0.1525. For nitrogen, ×18.015/28.013 gives 0.1576.
- Drying lead and quiz: 1.43 ks, 1.03 ks and 0.66 ks. The cross-over at X = 0.034; the tail to X = 0.03 is 1.19 ks.
- Why-did-it-not-dry: 88.9 % of the water removed.
- Dryer selection: 1450 kg/h of water gives 1812-4632 kW. Also checked: 1250-3194 kW per 1000 kg/h, the shares 0.35-0.71,
  9-90 kg/(h m²), 25-40 kg/(m² h), and sublimation against evaporation, 2834/2501 = 1.13.

**Adsorption family**
- Isotherms lead: q* = 1.663 mmol/g and M = 10.8 g.
- Batch lead: 92, 203 and 409 g.
- Bed lead: q* = 2.87 mol/kg and t_st = 3041 s.
- Chromatography: k' = 12.39 and 18.59 from H·RT·ρb/ε; R_s = 0.89; L = 1.41 m.
- Adsorbent selection: 25 K and 1.25 K.

**Other tools on the shelf**
- Batch membrane: 9.51 %, 7.04 %, 4.2613 DV, ×14.9 and 0.99 %.
- Filter press: the optimum a·V*² = t_d and R/R* = (2+β)x/(x²+1+βx), with its x ↔ 1/x symmetry.
- Fluidisation: Wen-Yu 33.7/0.0408 → ε 0.415. The Mori-Wen and Kunii-Levenspiel constants are used in the cgs units the code
  converts to.
- Residue curves: dx/dξ = x − y*.
- Hunter-Nash: Δ = F − E1 = R_N − S.
- Kremser recovery formula.
- How-many-phases: Michelsen's tm and its unnormalised form.

### Incidental (outside the territory, not verified on a page)
- The engine golden of `shortcut01_benzene_toluene/expected:17-18` prints the distillate AND the bottoms at 365.266 K, the
  feed's temperature. A 99 % benzene distillate at 1 atm boils near 354 K, and the boundary energy residual is −1.08 kW.
- If the FUG page shows product temperatures, they are not the products' bubble points. This is worth one look by the engine
  reviewer.
- The Ponchon page renders the banner "The engine flagged 5 caveats (4 about a model used outside its validity)". The lesson
  text never says which models those are; I did not open them.

## 4. Patterns that repeat

- A last digit that does not reproduce the arithmetic printed beside it: 3 instances (S3-1, S3-3, S3-4).
- The same witness quoted with two values on neighbouring chapters, with the reconciliation buried in a later step: 1
  instance (S2-2).
- A velocity used without naming its basis (superficial or interstitial) in a worked number: 1 instance (S2-1). The Bed lead
  avoids it by saying "the empty tube".
- Quiz items tagged to one step while testing two, or with feedback that restates the topic instead of the reason: 2
  instances (S3-7, S3-8).
- JSX text split across a line after an expression, which loses the space on the rendered page: 1 instance seen (S3-5). Worth
  a grep across the `*Tool.tsx` files.

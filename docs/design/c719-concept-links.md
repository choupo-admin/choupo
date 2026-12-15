# C719 -- concept links: one home per concept, a link at the first mention elsewhere

Design, 2026-12-15.  Request (Vítor, 2026-12-15, BACKLOG C719): "the
hyperlinks are badly explored ... on seeing the Hatta number I thought it
would be very interesting to have a hyperlink to a section explaining the 1D
model."  Today a chapter links to the Theory Guide (a PDF) and, in 35 lesson
modules, to ONE next step in another chapter (`leadsTo`); no chapter links a
term in its prose to the section that explains it.

Every count below was measured on 2026-12-15 on this tree (merge of
`claude/choupo-simulator-new-session-s494v2`, 139 live tools in
`generated/methodTools.json`, 137 `gui/src/ui/methods/*Lesson.ts` modules)
with the script of section 9.  Zero new physics: the design moves no number
and writes no equation.

## 1. What exists (read, with file:line)

| fact | where |
|---|---|
| every lesson step and limit has an address `?workspace=methods&tool=<id>&step=<key>` | `gui/src/ui/methods/eduToolsIndex.ts:252` (`eduHitHref`) |
| the key of a step is derived from its TITLE (`chapterSlug`: folded, number dropped, 80 characters) | `gui/src/ui/methods/chapters.ts:46` |
| a renamed title keeps its old key alive by a per-tool alias row | `chapters.ts:93` (`CHAPTER_ALIASES`), resolved at `chapters.ts:1829` |
| a step is `{ n, title, body, formula?, where?, derivation?, note?, leadsTo? }` | `gui/src/ui/methods/lessonStep.tsx:105` |
| step prose is drawn by ONE component, which already splits the string into text and `\( \)` math | `lessonStep.tsx:195` (`TexText`), `lessonTex.ts:156` (`splitInlineTex`) |
| a link to a step of another chapter already exists as a boxed "where does this lead?" pointer | `lessonStep.tsx:140` (`leadsTo`), drawn at `lessonStep.tsx:275` |
| the call that opens a tool at a chapter | `gui/src/ui/methods/registry.ts:2672` (`openMethodToolAt`) |
| that call REPLACES the history entry (no Back) | `registry.ts:2667`, `registry.ts:2714` (`history.replaceState`) |
| the only `popstate` listener in the GUI belongs to the case navigator and reads `e.state.pos`, defaulting to 0 | `gui/src/state/store.ts:1092` |
| which tool draws which lesson module is derived at build time; every one of the 137 modules is imported by exactly one tool file | `gui/scripts/eduToolLessonsPlugin.ts`; measured by grep of the imports |
| the search index classifies every lesson export by shape and already reads `where[].means` | `eduToolsIndex.ts:104` (`docsOfExport`), `eduToolsIndex.ts:91` (`glossaryOf`) |
| sixteen tools carry their chapters inline in TSX and have no lesson module | `eduToolLessonsPlugin.ts` (header) |
| a debt list that may only shrink is an existing test pattern | `gui/tests/chapterOrder.test.ts:111`, `gui/tests/chapterOrderDebt.tsv` |

## 2. Decisions

### D1. The home is declared ON the step that explains the concept

A lesson step gains one optional field:

```ts
/** Concepts whose explanation IS this step (C719).  One home per concept. */
defines?: readonly {
  id: string;                 // "hatta-number": kebab-case, unique in the tree
  name: string;               // "Hatta number": how the concept is named in a list
  terms: readonly string[];   // the words that mention it elsewhere: ["Hatta number", "Hatta"]
  not?: readonly string[];    // contexts that are another sense: ["McCabe-Thiele"]
}[];
```

The same field is accepted on a limit (`{ id, title, body }`).

Why on the step and not in a central table:

* The address of a section is derived from its title (`chapters.ts:46`).  A
  central table would hold `tool` + `step` strings that go stale the day a
  title is edited; a field on the step has no address to keep, the index
  derives it (`tool` from the build-time pairing, `key` from the title), and
  a rename cannot break it.
* The author who writes the explanation is the one who knows it is the
  explanation.  A separate file is a second home for that fact.
* The index is built exactly as the Find's is: `docsOfExport` already walks
  every export of every lesson module; it reads one more field.  No new
  discovery mechanism.

The index is `gui/src/ui/methods/conceptIndex.ts`, loaded lazily in the same
chunk as the Find index: `buildConceptIndex(): Map<id, { id, name, terms,
not, tool, toolLabel, key, title }>`.  It is GENERATED at load from the
lessons; nothing lists concepts by hand.

Rejected: (a) a central `concepts.ts` registry (stale addresses, second
home); (b) inferring homes from step titles (measured, section 6: 49 of the
79 recurring candidates are titled in two or more modules, 10 in none; the
title does not decide); (c) homes in the sixteen inline-TSX tools (no step
object to carry the field; such a tool can LINK from day one through
`<ConceptLink>` and gains a home when its chapter becomes a lesson module).

### D2. The link is an explicit mark in the prose; detection is used only by the check

A mention that links is written in the lesson string as

```
"... a function of the {@hatta-number|Hatta number}. The chapter gives ..."
```

`{@id|shown text}`; `{@id}` alone shows the concept's `name`.  The opening
`{@` occurs in no lesson source today (measured: zero hits in
`gui/src/ui/methods`; `[[` was rejected because five lesson modules use it
for matrices).  `splitInlineTex` gains a third piece kind (`concept`) beside
text and math, so every surface that draws prose through `TexText` (body,
note, derivation statements, glossary `means`, the handbook opening) accepts
the mark with no change of its own.  Inline TSX prose uses the component
`<ConceptLink id="hatta-number">Hatta number</ConceptLink>`.

Why not automatic detection from the home's `terms`, which would need no
edit of the prose at all.  The false positives were measured:

| pattern | modules matched | of which another sense | the other sense |
|---|---|---|---|
| `Thiele` | 10 | 9 | "McCabe-Thiele" (the diagram, and the file `mccabeThiele.ts` cited in prose), not the modulus; only the `thiele` chapter means the modulus |
| `pinch` | 11 | 6 at least | the composition pinch of a column or an extractor, not heat integration |
| `Henry` | 19 | 6 | the Henry constant of an adsorption isotherm, not gas solubility |
| `van 't Hoff` | 18 | 1 at least | the osmotic relation, not the temperature law of K |
| `degrees of freedom` | 14 | 4 | the statistical sense (least squares, reconciliation, forecast, fault diagnosis) |
| `transfer unit` / `NTU` | 7 | 2 | heat (effectiveness-NTU) against mass (height of a packed bed) |
| `Newton` | 34 | 3 at least | "Newtonian liquid" |

A link drawn by detection sends a reader of the McCabe-Thiele chapter to the
catalyst pellet.  A wrong link in front of a student costs more than a
missing one, and no word list repairs it without becoming a parser of
English.  So:

* what is DRAWN as a link is only what an author marked (zero false
  positives on screen);
* detection by `terms` runs in the CHECK (section 4, rule L4), where a false
  positive costs one row in an exception file with its reason ("another
  sense"), reviewed once.

The mark does not dirty the prose for the reader (it is drawn as the shown
text) and costs the author eight characters plus the id.  The Find's index
and every gate that reads lesson text strip it through ONE function,
`stripConceptMarks(text)`, exported from `lessonTex.ts`, so an excerpt never
shows a brace and `check_lesson_typed_numbers` / `check_lesson_prose_citations`
see the sentence the student sees (a Python twin of four lines lives in
`bin/curate/lesson_scan.py`, the one home of "read the lesson sources").

"First mention" is defined per CHAPTER (one tool), in step order: the first
step whose text matches a concept's `terms` carries the mark.  Later steps
MAY repeat it, at most once per step (a reader who arrives by a deep link at
step 20 has not read step 2).  Inside the home step a mark of its own
concept is refused.

### D3. What the link opens

1. **A card first, the jump second.**  A click or a tap on a concept link
   opens a small popover anchored to the word: the concept's `name`, the line
   "explained in `<chapter label>` > `<section title>`", and one action,
   "Open the section".  Nothing is navigated until that action.  Reason: on a
   phone a mistaken tap that replaces the page loses the reader's place; a
   card costs one more tap and shows where the link leads.  The card holds no
   definition text of its own (that would be a second home of the
   explanation; one quantity, one home).  With a keyboard the link is a
   button: Enter opens the card, Escape closes it.
2. **"Open the section"** calls `openMethodToolAt(tool, key)`
   (`registry.ts:2672`), the same call the Find and `leadsTo` use: the
   chapter opens scrolled to the section.
3. **Coming back.**  Before the jump the origin is pushed on a module-level
   return stack in `registry.ts` beside `chapterRequest`: `{ tool, key of the
   chapter in view, scrollTop }`.  While the stack is not empty the chapter
   page shows one line under its title bar: "<- Back to `<origin chapter>` >
   `<origin section>`".  It pops the stack, reopens the origin and restores
   the scroll offset.  The stack is capped at eight entries and cleared when
   the reader picks a tool from the menu, the home or the Find (a new
   reading, not a detour).
4. **The browser's Back button is NOT wired in the first slices.**
   `openMethodToolAt` replaces the history entry by design
   (`registry.ts:2667`), and the one `popstate` listener of the application
   (`store.ts:1092`) treats every entry as a case-navigator snapshot and
   falls back to position 0: a `pushState` from the EduTools would make Back
   reload the first case of the session.  Wiring Back safely needs that
   listener to recognise a tagged entry; it is slice S6, on its own, after
   the visible return line exists.
5. **A phone (390 px).**  The link is `display: inline-block` only when it
   is one or two words (the rule found by checkGui on 2026-12-05,
   `lessonDocument.tsx:176`: a link broken across two lines is tapped
   through at its centre); the card is at most 320 px wide and opens below
   the word; the return line wraps and stays one tap target of at least
   44 px.
6. **A pop-out tab or an embedded page** has no other chapter to open: the
   card's action is then a plain anchor to the full address (`eduHitHref`),
   opening in a new tab.
7. **Print and the static render** show the shown text only.

Style: the link is the body's ink with a dotted underline in the accent
colour, not the solid underline of an external link, so the reader learns
two kinds: dotted = "explained in another chapter", solid = "leaves the
application".

### D4. `leadsTo` stays

`leadsTo` (35 modules) says "this chain CONTINUES there" and carries a
paragraph and a chain equation; a concept link says "this WORD is explained
there".  They share `openMethodToolAt` and, from S2, the return stack.  The
check of section 4 also resolves every `leadsTo` target, which no test does
by name today (S1 confirms this before adding the rule).

## 3. The generated lists

* `conceptIndex.ts` at run time (D1).
* A page for the reader: the EduTools home gains a "Concepts" list (name,
  chapter > section), generated from the index, searchable by the existing
  Find (a concept's `name` and `terms` are added to its home step's glossary
  field, weight 12, `eduToolsIndex.ts:196`), so typing "Hatta" ranks the
  home section first.
* `docs/ai/edutools-concepts.md`, generated by
  `bin/curate/gen_ai_concepts.py` from `generated/conceptLinks.json`, which
  `bin/curate/concept_links.mjs` derives by transpiling and importing the
  lesson modules (the route `bin/curate/method_tools.mjs` already takes for
  the registry).  `--check` holds both fresh.  No count of concepts or links
  is typed anywhere: the guide and the AI page print the generated number.

## 4. The checks

One vitest file, `gui/tests/conceptLinks.test.ts`, on the built index and the
lesson sources (it needs the TypeScript modules, so it is a GUI test and runs
in `--gui`), plus one curation gate that READS the generated JSON.

| rule | statement | the defect it catches |
|---|---|---|
| L1 one home | a concept id is declared by exactly one step in the whole tree | two chapters each claiming to be THE explanation; the reader is sent to either |
| L2 the target exists | every `{@id}` and every `<ConceptLink id>` names a declared concept; its home's tool is live; its `key` is a key the chapter page really draws (rendered as `chapterOrder.test.ts:98` renders every live tool, then `resolveChapter`) | a link to a section that was renamed, folded or deleted |
| L3 well formed | ids are kebab-case; `terms` are not empty; a mark is closed; no mark inside `\( \)` or a `formula` | a brace shown to a student |
| L4 no home without its links | for every concept, every OTHER chapter whose lesson text matches one of its `terms` (folded, whole words, `not` contexts removed) carries a mark of it at or before the first matching step | the request itself: a concept explained once and reachable from nowhere |
| L5 no useless circle | no mark of a concept inside its own home step; no mark whose target is the step it stands in; at most one mark of a concept per step | a link that opens the paragraph being read |
| L6 the debt only shrinks | the rows of `gui/tests/conceptLinkDebt.tsv` are exactly the L4 failures of today | the list rotting into a waiver |
| L7 `leadsTo` resolves | every `leadsTo.tool` is live and `chapterSlug(stepTitle)` is drawn by it | a "continue to" that opens the top of the wrong page |

The exception file `gui/tests/conceptLinkDebt.tsv` has four columns: `tool`,
`concept`, `kind`, `reason`.  `kind` is `other-sense` (permanent: the word
means something else here; the reason says what) or `debt` (the mention
should link and does not yet; the row goes when it does).  L6 holds the file
equal to the failures in both directions, as `chapterOrder.test.ts:111`
does, so a fixed row must be deleted and a new miss cannot be added
silently.  A `not` context on the home (`not: ["McCabe-Thiele"]`) removes a
systematic other sense once, instead of one row per chapter.

Mutual links between two home steps (Thiele modulus <-> effectiveness
factor) are legitimate and are not refused; the generated JSON lists them so
a reviewer can read them.

The curation gate `bin/curate/check_concept_links.py` reads
`generated/conceptLinks.json` and fails when it is stale against the
sources' hash or when `docs/ai/edutools-concepts.md` differs from a fresh
render.  The defect it names: the published list of concepts describing a
tree that has moved.  Reach: text only (minutes, no build).

## 5. What a builder may and may not write

A slice that adds homes and marks edits lesson STRINGS only by inserting
`{@...}` around words already there and by adding `defines`.  It rewrites no
sentence, adds no explanation and no number.  A concept with no section that
explains it (section 6, "no titled section") gets NO home in these slices;
it is listed as a writing item for an author with the source in hand.

## 6. The first measured set

Method (section 9): 97 candidate patterns, chosen by reading the titles and
glossaries of the lessons, matched case-insensitively in the comment-stripped
text of each of the 137 lesson modules; "titled" = a `title:` string of the
module matches the pattern.  A module is one chapter (each is drawn by one
tool).  The sixteen inline-TSX chapters are NOT in this count, so every
number is a lower bound.

Result: **79 of the 97 patterns occur in three or more modules.**  Of these
79: 20 have a section titled after them in exactly one module (the home is
evident), 49 in two or more modules (the home must be chosen), 10 in none
(explained only in passing).  Summed over the 79, modules-minus-one is 705:
the upper bound of first-mention links before other senses are removed.  130
of the 137 modules mention at least one of them.

The table is the proposed FIRST set: 36 concepts, each in three or more
modules after the other senses are set aside (`heat-pinch` is kept at the
limit: it has three modules in the heat sense and is the clearest case of two
senses under one word).  "n" is the number of modules
matched by the raw pattern.  The home is `module > step title` as written in
the source today.

| concept id | n | proposed home | other modules that use it (most mentions first) | note |
|---|---|---|---|---|
| `newton-method` | 34 | relaxation > "Newton's method and the line search" | elementPotential, wegstein, tear, linearAlgebra, runLog, leastSquares, howManyPhases, quasiNewton, sourWater, interiorPoint, ... | titled in 6 modules; `not: ["Newtonian"]` |
| `vapour-pressure` | 33 | propertyOrigins > "Correlated values: vapour pressure and the acentric factor" | letdown, fourWaysMixture, propertyTrust, overpressure, databaseToParameters, fittedModelLimits, ... | a common word: link only where the correlation matters; the largest `debt` list of the set is expected here |
| `activity-coefficient` | 25 | mixtureEquilibrium > "The activity coefficient and the excess Gibbs energy" | fittedModelLimits, openMolecularTools, saltMixing, bjerrum, unifacTheory, cosmoSacTheory, electrolyteModels, slePair, fourWaysMixture, sourWater, ... | titled in 10 modules; the ionic (mean) coefficient is a second concept, home in electrolyteModels |
| `equation-of-state` | 25 | twoRoots > "Isotherm of a cubic equation of state" | standardState, mixtureEquilibrium, fourWaysMixture, letdown, approachToEquilibrium, openMolecularTools, ... | |
| `fugacity` | 22 | mixtureEquilibrium > "Two ways to write the fugacity of the liquid" | twoRoots, approachToEquilibrium, flashOperatingLine, pcSaftTheory, standardState, howManyPhases, slePair, ... | |
| `henry-law` | 19 | oneFluxManyUnits > "Henry's law constants" | kremser, dataSources, databaseToParameters, mixtureEquilibrium, phaseContact, letdown, syngas, transferUnit, ... | 6 adsorption modules use the isotherm's Henry constant: `other-sense` |
| `bubble-point` | 19 | flashOperatingLine > "Bubble point and dew point" | fittedModelLimits, fug, leastSquares, databaseToParameters, processSafety, mccabe, columnControl, ... | the same step is the home of `dew-point` (7 modules) |
| `operating-line` | 18 | columnSystem > "Balance on a section: the operating line" | mccabe, phaseContact, flashOperatingLine, transferUnit, batchAdsorption, hunterNash, kremser, merkel, ... | titled in 8 modules; the architect confirms the home (phaseContact is the general statement, columnSystem the derivation) |
| `vant-hoff-equation` | 18 | standardState > "Temperature dependence of the equilibrium constant" | saltMixing, approachToEquilibrium, syngas, adsorptionIsotherms, breakthrough, equilibriumLandscapes, routeScreening, sourWater, ... | the osmotic relation (membraneSeparation) is another sense |
| `azeotrope` | 17 | mixtureEquilibrium > "Deviations, azeotropes and two liquids" | columnNetwork, residueCurves, columnDesign, mccabe, fourWaysMixture, ponchon, columnSystem, ... | titled in 6 modules |
| `lagrange-multiplier` | 17 | optimizers > "Local meaning of a multiplier" | activeSetQp, linearAlgebra, interiorPoint, dataReconciliation, plantCost, elementPotential, clausGibbs, compression, ... | pattern also catches "multiplier" alone: reviewed by hand |
| `jacobian` | 16 | linearAlgebra > "Newton step and the Jacobian system" | stiffChemistry, tear, elementPotential, leastSquares, relaxation, wegstein, ... | |
| `nrtl` | 16 | localComposition > "NRTL equation" | databaseToParameters, slePair, fourWaysMixture, fittedModelLimits, sentenceToDecision, dataSources, residueCurves, ... | THREE modules have a step titled "NRTL equation" (finding F1) |
| `k-value` | 15 | flashOperatingLine > "K-values" | fourWaysMixture, equilibriumOrRateBased, oneFluxManyUnits, reactionEnthalpy, residueCurves, sourWater, ... | |
| `equilibrium-constant` | 15 | standardState > "Temperature dependence of the equilibrium constant" | reactorLadder, declaredPathways, syngas, routeScreening, equilibriumLandscapes, ... | shares its home step with `vant-hoff-equation` (allowed: one step, two concepts) |
| `degrees-of-freedom` | 14 | columnSystem > "Degrees of freedom and the specifications" | loopPlacement, sentenceToDecision, caseAssembly, columnNetwork, residueCurves, thermodynamicSystem, columnControl, ... | leastSquares, dataReconciliation, demandForecast, faultDiagnosis: statistical sense |
| `relative-volatility` | 13 | fug > "Relative volatility" | columnNetwork, flashOperatingLine, columnDesign, equilibriumOrRateBased, mccabe, rayleigh, ... | |
| `mass-transfer-coefficient` | 13 | oneFluxManyUnits > "Film coefficients and their driving forces" | membraneSeparation, equilibriumOrRateBased, merkel, ufBench, batchAdsorption, drying, whichTowel, ... | no section titled after it anywhere; the proposed step explains it |
| `overall-heat-transfer-coefficient` | 12 | heatBetweenTwoStreams > "Overall coefficient: resistances in series" | epsilonNtu, calculatedToBought, columnDesign, pinch, vanHeerden, utilitiesHeat, ... | the MASS overall coefficient is a second concept, home oneFluxManyUnits > "Overall coefficients" |
| `heat-pinch` | 11 | pinch > "The pinch" | utilitiesHeat, columnDesign (heat sense only) | 6 modules at least use the composition pinch: second concept `composition-pinch`, home mccabe > "Minimum reflux and the pinch" |
| `pitzer-equations` | 11 | electrolyteModels > "Pitzer equations" | electrolyteSideBySide, saltMixing, electrolyteTemperature, electrolyteParameterSets, electrolyteEngineering, ... | |
| `unifac` | 10 | unifacTheory > its first step | openMolecularTools, fourWaysMixture, hunterNash, mixtureEquilibrium, localComposition, solventMixture, ... | a whole chapter is the home: `defines` on its opening step |
| `raoult-law` | 9 | mixtureEquilibrium > "Low pressure: modified Raoult's law and Raoult's law" | fittedModelLimits, flashOperatingLine, propertyTrust, databaseToParameters, ... | |
| `log-mean-difference` | 9 | epsilonNtu > "Log-mean temperature difference" | heatBetweenTwoStreams, oneFluxManyUnits, calculatedToBought, transferUnit, columnDesign, dryerSelection, utilitiesHeat, ... | |
| `langmuir-isotherm` | 9 | adsorptionIsotherms > "Langmuir isotherm" | batchAdsorption, breakthrough, adsorptionOperation, chromatography, adsorbentSelection, ... | |
| `fenske-equation` | 9 | fug > "Minimum number of stages: the Fenske equation" | columnNetwork, equilibriumOrRateBased, columnDesign, mccabe, transferUnit, ... | |
| `reynolds-number` | 9 | flowInALine > "Reynolds numbers between 2300 and 4000" | correlationSimplicity, fluidisedBeds, pumpSystem, gasLine, chromatography, controlValve, drying, ... | no step DEFINES it; the proposed step is the nearest; a writing item if judged too thin |
| `speciation` | 9 | sourWater > "Speciation equations and electroneutrality" | bjerrum, electrolyteParameterSets, electrolyteSideBySide, electrolyteModels, electrolyteTemperature, ... | |
| `breakthrough-curve` | 8 | breakthrough > "Breakthrough curve" | lubScaleup, glassAdsorber, adsorptionOperation, adsorptionIsotherms, fluidisedBeds, batchAdsorption, ... | |
| `wet-bulb-temperature` | 8 | psychro > "Wet-bulb temperature" | merkel, whyDidItNotDry, drying, dryerSelection, whichTowel, dryingBalance, ... | titled in 3 modules |
| `flooding` | 8 | columnDesign > "Column diameter from flooding" | equilibriumOrRateBased, glassColumn, fug, operatorPanels, columnControl | bund and compressorChoice: checked for another sense |
| `two-film-model` | 7 | oneFluxManyUnits > "Two-film model of the interfacial flux" | batchAdsorption, equilibriumOrRateBased, transferUnit, membraneSeparation, ufBench, ... | |
| `lewis-factor` | 7 | merkel > "Lewis factor" | psychro, whichTowel, drying, oneFluxManyUnits, dryerSelection, whyDidItNotDry | |
| `tear-stream` | 7 | tear > "Tear stream and the fixed-point problem" | wegstein, relaxation, columnNetwork, runLog, caseAssembly, fastSlow | |
| `arrhenius-law` | 7 | knowK > "Temperature dependence: the modified Arrhenius law" | vanHeerden, thiele, levenspiel, methaneAssembly, reactorBalances, reactorLadder | |
| `tangent-plane-distance` | 7 | howManyPhases > "Tangent-plane distance" | solventMixture, linearAlgebra, mixtureEquilibrium, hunterNash, residueCurves, twoRoots | |

Also at three modules or more with an evident home, for the second pass:
`murphree-efficiency` (6, equilibriumOrRateBased), `hetp` (6, transferUnit),
`wegstein-method` (6, wegstein), `debye-huckel` (6, electrolyteModels),
`friction-factor` (6, flowInALine; titled in 3), `ionic-strength` (7),
`effectiveness-factor` (5, thiele), `osmotic-pressure` (5), `minimum-reflux`
(5), `kremser-equation` (5), `gilliland-correlation` (5),
`enhancement-factor` (4, oneFluxManyUnits > "Reaction in the liquid film").

Findings of the measurement that are not links:

* **F1 -- the same explanation written more than once.**  "NRTL equation" is
  a step title in three modules, "Friction factor" in three, the operating
  line in eight, the activity coefficient in ten.  The link mechanism makes
  this visible and gives the way out (one home, the others link), but
  folding duplicated steps is editorial work per chapter and is NOT part of
  C719; it is listed as a follow-up item.
* **F2 -- concepts used in three or more chapters and explained in none by
  title:** mass-transfer coefficient (13), Poynting factor (7), time
  constant (6), exergy (5), Antoine equation (4), KKT conditions (4), Ergun
  equation (4), enhancement factor (4), Nusselt number (3), phase rule (3).
  Each is either explained inside a step with another title (the first and
  the eighth, above) or is a writing item.
* **F3 -- dimensionless groups are thin.**  Hatta 1 module, Schmidt 1,
  Prandtl 1, Biot 1, Sherwood 2, Damköhler 2, Nusselt 3, Péclet 4.  They
  recur too little to be found by a three-module threshold, yet they are
  exactly what the request names.  They get homes where a step explains
  them and are otherwise a writing item ("the dimensionless groups of
  transport", one section, with sources).

## 7. The Hatta number and the 1D film model

The premise "the 1D film model has no section" was checked and is HALF
true.

* It HAS a home for what the page computes today:
  `gui/src/ui/methods/oneFluxManyUnitsLesson.ts:342`, step 7 "Reaction in
  the liquid film" of the tool `one-flux-many-units`.  Its derivation writes
  the film balance (`d2 lambda / dz2 = Ha^2 lambda`), the profile
  `sinh[Ha(1-z)]/sinh Ha`, `E = Ha/tanh Ha`, the instantaneous limit and the
  van Krevelen-Hoftijzer approximation, with the source's equation numbers;
  the glossary defines Ha, E, E_i and the film thickness; the limit at line
  643 ("Film model of a reacting liquid") states what is not computed.  The
  stagnant-film picture itself is step 1 of the same chapter (line 54,
  "Two-film model of the interfacial flux").
* The word "Hatta" occurs in ONE lesson module (that one, 8 times) and in
  one reference record.  So today there is nothing to link FROM; the link
  the request imagines is the one from the coming card of C714.
* What does NOT exist: the general solution of the film with a finite bulk
  concentration (the flux at the film's far side, which can change sign),
  and a drawn concentration profile.  That is C714's card, and it waits for
  the engine function of C715; no page computes it meanwhile.

Decision, as items:

1. `hatta-number` and `enhancement-factor` are declared by step 7 of
   `one-flux-many-units`; `two-film-model` by its step 1.  (Slice S3.)
2. C714's card is built INSIDE `one-flux-many-units`, as a section directly
   after step 7, not as a new chapter: the chapter is already the home of
   the film, sits in the tree under mass transfer and under absorption
   (`curriculumTree.ts:272`, `:419`, `:467`), and a second chapter would be
   a second home.  Absorption chapters (`transferUnit`, `kremser`,
   `equilibriumOrRateBased`, `phaseContact`) link to it; they do not repeat
   it.  This is a note added to C714, not new work in C719.
3. When C714 lands, its first mention of the Hatta number outside step 7,
   and any mention in a rate-based column chapter, carries
   `{@hatta-number}`; rule L4 then enforces it without anyone remembering.

## 8. Building slices

Each slice: one general (Sonnet), its own worktree, about 60 tool calls.
Validation by reach: `gui/` moves, so `--gui` plus the text gates; no engine
path is touched, no golden moves, no full sweep.

**S1 -- the index and the checks, with three concepts.**  Owns
`lessonStep.tsx` (the `defines` type only), `lessonTex.ts`
(`stripConceptMarks`, the `concept` piece of `splitInlineTex`, drawn as plain
text for now), new `conceptIndex.ts`, new `gui/tests/conceptLinks.test.ts`
(L1-L7), new `gui/tests/conceptLinkDebt.tsv`, `eduToolsIndex.ts` (strip the
mark; add name and terms to the home step's glossary),
`bin/curate/lesson_scan.py` (the strip twin).  Declares `two-film-model`,
`hatta-number`, `enhancement-factor` in `oneFluxManyUnitsLesson.ts` and marks
their first mention in the chapters L4 names.  Acceptance: L1-L7 green with
the debt file equal to the failures; the Find ranks the home step first for
"Hatta" (a test in `eduToolsFind.test.ts`); `lessonAnchors.test.ts` recorded
DOM unchanged for a chapter with no mark; the three `check_lesson_*` gates
that read prose pass on a marked sentence.

**S2 -- the link on screen.**  Owns new `ConceptLink.tsx` (the dotted link,
the card, the `<ConceptLink>` component for TSX prose), `lessonStep.tsx`
(`TexText` draws the piece), `registry.ts` (the return stack beside
`chapterRequest`), `MethodsWorkspace.tsx` (the return line).  Acceptance:
vitest of the card (opens on click and on Enter, closes on Escape, the
action calls `openMethodToolAt` with the index's tool and key); the return
line restores tool, section and scroll offset, and is cleared by a menu
choice; checkGui at 390 px taps the link, the action and the return line at
their centres; a pop-out tab draws a plain anchor; a screenshot of each state
is sent to Vítor with its state named (no screen is called seen otherwise).

**S3 -- the first set, thermodynamics and separations** (about 18 concepts
of the table: activity coefficient to relative volatility).  Owns the lesson
modules named in those rows and the debt file.  Edits are `defines` and
`{@...}` insertions only (section 5).  Acceptance: L4 debt rows of kind
`debt` for these concepts are zero; every `other-sense` row has its reason;
the architect has confirmed the homes marked "the architect confirms".

**S4 -- the first set, transport, reaction, numerics, electrolytes** (the
other 18).  Same ownership rule and acceptance.

**S5 -- the generated lists and the documentation.**  Owns
`bin/curate/concept_links.mjs`, `bin/curate/gen_ai_concepts.py`,
`bin/curate/check_concept_links.py`, `generated/conceptLinks.json`,
`docs/ai/edutools-concepts.md`, the "Concepts" list on the EduTools home,
`docs/eduToolsGuide.tex`.  Acceptance: the gate fails on a stale JSON and on
a stale page (shown by editing one `defines` and restoring it), and names
its defect; counts in the guide and the AI page are the generated ones.

**S6 -- the browser's Back button** (optional, after S2 is seen).  Owns
`store.ts` (the listener at line 1092 learns to ignore an entry tagged
`edu`), `registry.ts` (a tagged `pushState` on a concept jump and a
`popstate` handler that pops the return stack).  Acceptance: a test that a
concept jump followed by Back returns to the origin and leaves the case
navigator's position untouched; in an isolated tab nothing is pushed.

Documentation acceptance, carried by EVERY slice that changes what a reader
or an author can do (S2, S5; S1 for the authoring part), rule 3 of
`CLAUDE.md` adapted to a GUI mechanism with no model:

1. **Guide section with a label:** `docs/eduToolsGuide.tex` gains
   `\section{Links between chapters}\label{sec:edu-concept-links}` (how a
   reader uses a link and comes back; how an author declares a home and
   marks a mention; the seven rules and the exception file), and the
   maintainers' notes (`sec:edu-maintenance`) point to it.  The Theory Guide
   gains nothing: there is no equation.
2. **The link from the application opens it:** the card's footer and the
   "Concepts" list carry a "How these links work" link to that section of
   the EduTools Guide.
3. **Catalogue, AI file, capability index:** `docs/ai/edutools-concepts.md`
   (generated), a line in `docs/ai/edutools.md`'s header pointing to it, and
   the capability index row for the EduTools updated.  The Tutorials Guide
   and `docs/tutorials-catalogue.md` are untouched (no case is added); the
   slice says so in its report instead of leaving it unsaid.
4. **PDFs rebuilt:** the EduTools Guide.

BRAIN row "EduTools and GUI" changes with S2 (the first link on screen) and
with S4 (the generated count of concepts and links, dated).

Follow-up items this design creates (for `BACKLOG.tsv`, not built here):
fold the duplicated explanations of F1 chapter by chapter; write the section
on the dimensionless groups of transport (F3) and homes for the F2 concepts;
give the sixteen inline-TSX chapters lesson modules so they can hold homes;
note on C714 that its card lives in `one-flux-many-units` after step 7.

## 9. The measurement, reproducible

Python, standard library.  For each `(id, regex)`: in every
`gui/src/ui/methods/*Lesson.ts`, block and line comments are blanked, the
regex is counted case-insensitively in the whole text, and every
`title: "..."` string is tested against it.

```python
T = re.compile(r"""\btitle:\s*(["'`])((?:\\.|(?!\1).)*)\1""", re.S)
def strip(t):
    t = re.sub(r"/\*.*?\*/", lambda m: "\n" * m.group(0).count("\n"), t, flags=re.S)
    return re.sub(r"^\s*//.*$", "", t, flags=re.M)
for cid, rx in CANDIDATES:
    r = re.compile(rx, re.I); per = {}; homes = []
    for f in sorted(methods.glob("*Lesson.ts")):
        t = strip(f.read_text()); n = len(r.findall(t))
        if n: per[f.stem[:-6]] = n
        homes += [(f.stem[:-6], m.group(2)) for m in T.finditer(t) if r.search(m.group(2))]
```

The patterns of the table: `\bNewton\b`; `vapou?r pressure`; `activity
coefficient`; `equation of state`; `fugacit`; `\bHenry`; `bubble[- ]point`;
`operating line`; `van\s*['’]?t Hoff`; `azeotrop`; `Lagrange|multiplier`;
`Jacobian`; `\bNRTL\b`; `\bK[- ]values?\b`; `equilibrium constant`;
`degrees? of freedom`; `relative volatilit`; `mass[- ]transfer coefficient`;
`overall (heat[- ]transfer )?coefficient`; `\bpinch`; `\bPitzer\b`;
`\bUNIFAC\b`; `\bRaoult`; `log[- ]mean|LMTD|logarithmic mean`; `Langmuir`;
`Fenske`; `\bReynolds\b`; `speciat`; `breakthrough`; `wet[- ]bulb`;
`\bflood`; `two[- ]film|film (model|theory)`; `\bLewis
(number|factor|relation)`; `\btear\b`; `Arrhenius`; `tangent[- ]plane`;
`\bThiele\b`; `\bHatta\b`.

Limits of the measurement: a regex counts words, not senses (the other-sense
column of D2 was read by hand on the matched lines, and is "at least");
prose in TSX files and in the sixteen inline chapters is not read; the
candidate list was chosen by a reader, so a concept nobody thought of is not
in it.  S1's rule L4 replaces this script by the real count on declared
terms.

## 10. What this design does not do

No automatic linking; no glossary page with its own definitions (a second
home); no link from the Theory Guide PDF back into the application; no
rewriting of any explanation; no change to `leadsTo`, to the tree or to the
order of any chapter.

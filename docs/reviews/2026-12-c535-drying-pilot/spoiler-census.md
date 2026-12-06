# Spoiler census of EduTool openings (read-only audit, 2026-12-06)

> **STATUS (2026-12-06).**  A read-only census by a reader general, for the owner's decision after the Drying pilot
> (the external review's point 3: an opening orients and never gives the answer).  The architect VERIFIED the
> Drying rows by reading the cited lines and fixed them in the same commit as this file: the Curve and Diagnose
> leads, the Choose lead, and the Curve card's blurb.  The two `teaches` rows of Drying are not shown before the
> prediction in the app (MethodsWorkspace.tsx TeachesLine shows the family's line on pilot pages; the site's
> catalogue prints the blurb), so they stay.  Every other row is the reader's finding, NOT yet verified; about
> twenty registry entries after registry.ts:2515 were not read.  Nothing outside Drying is changed before the
> owner's verdict on the pilot.

Paths relative to gui/src/ui/methods/.

| tool id | where | offending text | question / prediction it answers | verdict | orienting replacement |
|---|---|---|---|---|---|
| why-did-it-not-dry | WhyDidItNotDryTool.tsx:540-541 (lead orient) | "Three limits can stop a dryer, and only one answers to time." | whyDidItNotDryDecision.ts:46: "Will giving it twice the time fix it?" (options :48-50) | GIVES THE ANSWER | "A dryer left its product wet. You predict whether more time would fix it, then read what stopped each of four dryers." |
| why-did-it-not-dry | registry.ts:1975-1983 (teaches, shown above page and in Find) | "verdict (air-limited, time-limited, isotherm-bound ...) ... a floor, the equilibrium moisture, no clock passes" | same prediction | GIVES THE ANSWER | "Why a dryer leaves its product wet: two moisture bases, then four engine runs side by side, read for what stopped each." |
| drying | DryingCurveTool.tsx:1301-1302 (lead orient) | "A wet tray does not dry at one pace." | dryingLesson.ts:656: "Does it lose water at one steady pace until it is dry?" (options :657-661) | GIVES THE ANSWER | "A wet tray stands in warm air. You predict how it loses water, then read the curve the engine integrates." |
| drying | registry.ts:1987 (blurb) and :1990 (teaches) | blurb "Read the constant- and falling-rate periods"; teaches "a flat rate starts to fall toward the isotherm's equilibrium" | same prediction | HINTS STRONGLY | "Read a drying curve: moisture against time, and rate against moisture." |
| equilibrium-or-rate-based | registry.ts:1241-1243 (teaches) | "the same 0.1 of efficiency moves the first by a fifth and the second fourfold" | EquilibriumOrRateBasedTool.tsx:109-111 and :114: "efficiency 0.7, real trays 0.6. How much more toluene leaves?" (options "about 20 % more / twice / four times") | GIVES THE ANSWER | "The engine runs one column at seven efficiencies on a per-cent and on a ppm specification, and counts the trays a target needs." |
| solvent-mixture | registry.ts:3123-3125 (teaches) | "on a synthetic pair whose minimum sits at 50:50 by construction ... hexane + acetone (better than either)" | SolventMixtureTool.tsx:373-376: "At which volume fraction of solventB do you expect the blend to come closest to the polymer?" | GIVES THE ANSWER | "The student predicts the best composition on a synthetic pair, then meets a real polymer with two solvent pairs." (the slider also starts at 0.5, SolventMixtureTool.tsx:556) |
| salt-mixing | saltMixingLesson.ts:85-88 (step 2 body) | "the sodium molality must fall: the common-ion effect, which lowers the NaCl solubility" | saltMixingLesson.ts:238-240: "does the NaCl solubility rise or fall?" (widget SaltMixingTool.tsx:311-313, rises/falls/stays). Whether step 2 renders before the card was not verified. | GIVES THE ANSWER | "Add KCl to a solution saturated with NaCl. Two effects act on the NaCl solubility: the chloride molality and the ionic strength." |
| dryer-selection | DryerSelectionTool.tsx:668 (lead orient) | "The form of the feed rules out most dryers before cost is discussed." | dryerSelectionPredict.ts: "A sugar solution must become a powder... Which type do the books point to first?" | HINTS STRONGLY | "Which dryer suits a product depends on what you must dry and how. You predict a type, then walk the books' tree." |
| fast-and-slow | registry.ts:1538-1541 (teaches) | "replaced by the relation that makes their own rate zero, with an error that falls with the ratio of the two time scales" | FastSlowTool.tsx:90-92 (and :96-98): "how far off will the composition be, at worst?" (guesses under 1 % / about 5 % / about 20 %) | HINTS STRONGLY (weak) | "Which variables of a stiff model can stop being integrated; three case studies, each a guess, then the engine runs both models." |

## Counts
- Tool entries in registry.ts: 120 `blurb:` lines (grep). I read the blurb and teaches of the roughly 100 entries before registry.ts:2515, plus solvent-mixture at :3113. About 20 entries after :2515 were not read (see below).
- Tools with a prediction gate (a guess or commit before the content or the engine result): 10. Five use the lessonDocument predict gate (dryer-selection, drying, psychro, which-towel-dries-first, why-did-it-not-dry; grep of `predictions:` / `kind: "predict"`). Five use their own panel or card (pinch-composite: pinchMoments.tsx:160-185; salt-mixing: SaltMixingTool.tsx:307-313 and two more; solvent-mixture: SolventMixtureTool.tsx:364; equilibrium-or-rate-based and fast-and-slow: "predict before you calculate" panels).
- Rows: 9 (7 tools). GIVES THE ANSWER: 6 rows (why-did-it-not-dry x2, drying, equilibrium-or-rate-based, solvent-mixture, salt-mixing). HINTS STRONGLY: 3 rows (drying blurb, dryer-selection, fast-and-slow).
- Gated and clean: which-towel-dries-first (the reference), psychro (lead WhichTowel-style, PsychroTool.tsx:385-387, question psychroLesson.ts:506), pinch-composite (PINCH_LEAD, PinchCompositeTool.tsx:1048-1056, and registry.ts:1332 name the subject only; the guess is rise/fall/stay on dTmin, pinchMoments.tsx:172-185).

## Not judged, and why
- Registry entries after registry.ts:2515 (my listing stopped there), except solvent-mixture. Any gated tool among them would be missed. I found gates only through grep of the Tool files, which does cover them, so the gated list above should be complete for the mechanisms I searched (`predictions:`, `kind: "predict"`, `setGuess`, "predict before you calculate"). A gate built another way would be missed.
- what-is-temperature: its blurb and teaches (registry.ts:558-562) state the answer ("the direction of heat"), but the matching question is a closing quiz (WhatIsTemperatureTool.tsx:303), not a pre-action prediction, so I did not score it.
- equilibrium-landscapes: teaches (registry.ts:1877-1880) states the two-sign rule. I found no user prediction gate on the page. EquilibriumLandscapesTool.tsx:476 shows "lesson predicts" as page text, not a student guess. Not scored.
- sour-water, bjerrum, thermometer-trust, van-heerden and similar tools with a "That ..." teaches line: no prediction found by grep, and I did not read their step 1 texts, so I did not score them.
- Step bodies on pages (below the lead) were read only for salt-mixing step 2, so spoilers inside step text are not censused elsewhere.

# C535 Drying pilot: an entry, five anchors, origin in plain words, a second try

> **STATUS: BUILT (2026-12-05) on the cloud branch, slices S1-S3 and S5-S8; the owner's browser review pending.**  Designed on branch `edu-drying-pilot-design`.
> Item C535 (BACKLOG.tsv:499).  Input: the external pedagogical review the
> architect accepted (six points).  Drying is the PILOT: nothing here reaches
> another family before the owner has judged Drying in the browser.  Every claim
> about the code carries the `file:line` it was read at (paths under `gui/src/ui/methods/`
> unless another root is given).

## 0. What the student does, in one sentence

A second- or third-year student who has never dried anything opens Drying,
predicts which of two wet towels dries first, watches the engine dry two trays,
and leaves knowing why the air's water content (the humidity ratio Y) is the
number worth a chart. Then the four chapters that exist today follow, each in
the same five-anchor rhythm.

**Measured reach of the shared components (grep, 2026-12-05).**  `<LessonDocument`
is used by 38 tool files, and `LessonLead` by one more (`PinchCompositeTool.tsx:1070`).
`<LessonQuiz` has 81 files.  `<OriginMark` has 114 files and 401 call sites.  Six
test files read `data-lesson-section` (columnDesign, equilibriumOrRateBased, feedStage,
lessonDocument, twoRoots, whyDidItNotDry), three assertions read `data-origin`
(`gui/tests/fittedModelLimits.test.ts:148-160`), and `gui/tests/standardState.test.ts:181`
pins the quiz's "No — …" text.  Every change below is OPT-IN, through an optional
field or a context whose default is today's output, so these 38 / 81 / 114 files
render byte-identically until a slice moves them on purpose.

## 1. Today's state (read, not supposed)

* **Skeleton.**  `LessonDoc` (`lessonDocument.tsx:44-55`) has `title`,
  `question`, an optional `lead: ReactNode` (`:47-48`), `steps`, `quiz`,
  `limits` and `sections: Record<SectionId, Piece[]>` with
  `SectionId = "question" | "try" | "see" | "why"` (`:37`).  The titles are fixed
  (`:58-63`), an empty section is dropped (`:100`), the quiz and "Limits and
  sources" are placed last by the renderer (`:108-118`).  `LessonLead`
  (`:76-84`) draws the "In ten minutes" box.
* **Quiz.**  `QuizQuestion` (`lessonQuiz.tsx:65-79`).  One click resolves
  the question: a wrong pick prints "No — <right option>." with the feedback at
  once (`:143-153`, the text at `:146`).  There is no hint and no second try.
* **Origin.**  There are four kinds, `engine | page | reference | assumption`
  (`originKinds.ts:63-65`), with meanings at `:69` and colours at `:85`.  `OriginMark` (`origin.tsx:79-104`)
  prints the word "origin" (`:89`) and then the KIND NAME itself as the badge
  text (`:70`).  `data-origin` holds the kinds (`:85`).  The frame draws
  `OriginLegend` (`origin.tsx:107`, mounted at `MethodsWorkspace.tsx:570`).
  The ruling: `docs/ai/gui-credo.md:1014-1037` (C112).  Live and recorded engine runs
  are one kind and differ only in a free-text note.  An example is Merkel's recorded
  "hot day" (`MerkelTool.tsx:99`, `:703-714`, JSON written by
  `bin/curate/c570_merkel_hotday_table.py`).
* **Family.**  `METHOD_FAMILIES[0]` is Drying (`registry.ts:326-335`): Chart
  (`psychro`), Curve (`drying`), Choose (`dryer-selection`), Diagnose
  (`why-did-it-not-dry`).  The bar is `PathBar.tsx:65-81` and the home card is
  `EduToolsHome.tsx:185-203`, which opens `steps[0]` (`:187`).  The home offers
  no guided sequence (`EduToolsHome.tsx:33-40`; credo `gui-credo.md:821-833`).
* **Prediction precedents, page-local.**  Pinch runs its first prediction only
  after a guess and a press (`PinchCompositeTool.tsx:801-812`, C305).  SaltMixing
  has a local `Guess` (`SaltMixingTool.tsx:142-158`).  The backlog has already
  decided "an optional `predict` field on the skeleton, proved on one chapter"
  (BACKLOG.tsv:499, (c)).
* **Spoiling leads, measured.**  `WhatIsExergyTool.tsx:478-487` prints 50 kJ
  against 14.3 kJ above its own "Before reading on: which heat…?" (`:510`).  In Drying:
  - The Curve lead prints the 1.43 ks against 1.69 ks answer (`DryingCurveTool.tsx:1220-1232`), and its question
  says "it does not" (`:1237`).  Both answer quiz `size-the-time` (`dryingLesson.ts:592-606`).
  - The Diagnose lead prints "88.9 percent … not 40" (`WhyDidItNotDryTool.tsx:456-463`), which is the answer to
  `which-percent` (`whyDidItNotDryLesson.ts:256-262`).
  - The Chart question says relative humidity "falls" on heating (`PsychroTool.tsx:270`), which is the answer to
  `heating-phi` (`psychroLesson.ts:443-457`).
  A precedent already exists: the pinch lead "orients and gives no number"
  (commit e06901f65c; `PinchCompositeTool.tsx:1048-1058`).

## 2. The entry chapter (review point 2)

### 2.1 The chapter

There is a new tool, `which-towel-dries-first`, with the label "Which towel dries first?", level
`intro`, discipline `Heat transfer & energy` (psychro's, `registry.ts:1244`, so
the family card stays on the shelf where it is: `collapseFamilies` keeps
`steps[0]`, `EduToolsHome.tsx:58-63`), origins `["engine", "page",
"assumption"]`, theory `sec:drying-two-rooms` (new).  It becomes
`METHOD_FAMILIES` Drying `steps[0]` with the label **Start**, so the family card and
the family URL open it, and the bar reads Start · Chart · Curve · Choose ·
Diagnose.

The sequence, in blocks under the five anchors of §3.  Each line says what the
student sees:

| # | anchor | block | the student sees |
|---|---|---|---|
| 1 | question | "Two towels" | Two equally wet towels hang at the same temperature with the same air moving past them, one in a dry room and one in a steamy bathroom. There is no definition and no number. |
| 2 | act | "Predict first" | Two choices that must be made before anything runs: which dries first (dry room / humid room / same time), and whether, given all day, the humid-room towel gets as dry as the other (yes / no). |
| 3 | act | "Dry them" | The engine dries two trays, one per room. A single plot of *water left on each tray, kg* against time appears only after the predictions are committed. Beside it, the student's prediction next to what the run shows. |
| 4 | explain | "What the air carried away" | A per-room table for the water that left the tray (kg) at the time the student picks on the plot, and the rate while the surface is wet. Then the question "how much more water could the air have taken?", answered with Y and Y at the wet surface: this is where the humidity ratio is first named, for a purpose. |
| 5 | check | "Check" | One question with a hint and a second try (§5). |
| 6 | act | "Make the room wetter" | One slider: the humid room's Y. Both curves re-run. The rate falls, and the end point (the floor) rises. |
| 7 | explain | "A floor that time cannot pass" | The humid tray stops at a moisture the air allows (X_eq). The words *water activity* and *floor* are taught here (today they are first taught in the LAST chapter, §6.2 rows 5 and 11). |
| 8 | check | "Decide" | Different rooms (one is drier, the other has a fan), a target and a deadline. The student picks a room and justifies it by naming the numbers that decided it (§5). |
| 9 | limits | "Limits and sources" | No towel is in the catalogue, so trays of wet sugar stand in for them. The air is a declared constant. Lewis = 1. The sugar isotherm is case data. Then the verified references. Closing pointer: "Where do Y and the most air can hold come from, for any air? Open Chart." |

The lead (§3.3, no number): "Two wet towels and one question about the
air.  You predict, the engine dries two trays, and you find out what the
air did with the water.  Short of time: the answer is under *What the air
carried away*."

Steps (LessonStep, glossed for `check_lesson_symbols`):
(1) the question;
(2) the air takes the water it has room for, `R_c = k_Y (Y_s − Y)`;
(3) the floor, X_eq at the air's water activity;
(4) what Chart adds.
A formula appears only after block 3 has been seen.

### 2.2 The witness: a REQUEST to the laptop, and what the page runs until it exists

The batch tray unit already runs several trays in one campaign: dryer02 has four
`batchDryer` units in one flowsheetDict
(`tutorials/batch/drying/dryer02_characteristic_curves/system/flowsheetDict:61-135`)
and four per-unit KPI blocks in its `expected`.  So the two rooms are one
case and one run.

**REQUEST: `tutorials/batch/drying/dryer04_two_rooms`** (choupoBatch).  It is a copy of
`dryer01_sucrose_tray` that differs only where stated:

```
system/controlDict   application choupoBatch;  startTime 0;  endTime 21600;  // s, 6 h
                     deltaT 5;  writeInterval 300;  verbosity 3;
                     description "Two equal trays of wet sugar in two rooms at 25 C, one dry and one humid: which dries first, and how dry each can get";
system/flowsheetDict units ( { name dryRoom;   type batchDryer; operation {
                                 area 0.5 m2;  k_Y [1 -2 -1 0 0] 0.05;  criticalMoisture 0.12;
                                 dryingCurve { shape power; exponent 1.0; source "<dryer01's sentence>"; }
                                 air { T 298.15 K;  Y 0.004;  carrier air; } } }
                             { name humidRoom; ...identical...  air { T 298.15 K;  Y 0.012;  carrier air; } } );
constant/            components water, sucrose (dryer01's record, its `sorption { Xm 0.045; C 6.0; K 0.96; }`
                     at sucrose.dat:78-83 unchanged), air (data/standards/components/air.dat, MW 28.96)
0/internalStates/    dryRoom, humidRoom: dryer01's holdup (2.0 kg dry sucrose at X_0 = 0.30,
                     totalMoles 0.039148458), each charged at ITS room's wet bulb (the case author
                     computes it, as dryer01's header does at flowsheetDict:20-45)
header               the hand estimate per room (a_w, X_eq, T_wb, Y_sat(T_wb) − Y, R_c, t_c, tau),
                     which the run must reproduce, in dryer01's form
```

Constraints the author must hold:

* `X_eq < X_c` in both rooms, or the unit refuses (`BatchDryer.cpp:259-267`).
  A rough hand check with the case's GAB on the air carrier gives a_w ≈ 0.20 and
  X_eq ≈ 0.033 at Y 0.004, and a_w ≈ 0.61 and X_eq ≈ 0.096 at Y 0.012.  The refusal is
  reached near Y ≈ 0.0135, so the page's slider stops at 0.013.  These are
  estimates for choosing values; the case's header and golden replace them.
* `carrier air` must be served by the unit (`BatchDryer.cpp:138-150` reads the
  carrier's molar mass and humid heat).  If `air.dat` lacks a property the unit
  reads, use N2 as dryer01 does and say so in the header.  The Chart chapter defaults to air
  (`PsychroTool.tsx:55-59`), and the family should not switch carrier between
  chapters.
* The sorption record carries no source line in dryer01 (`sucrose.dat:78-83`).
  The new header says it is dryer01's teaching isotherm, or names its source if
  one is found, and the page's Limits say which.

KPIs the page reads per unit (names read in `dryer01_sucrose_tray/expected`):
`R_constant`, `T_wb`, `X_equilibrium`, `X_critical`, `X_initial`, `X_final`,
`t_critical` (absent when the crossing was not observed: `BatchDryer.cpp:668`),
and the trajectory column `<unit>.X_kg_kg`.  From the campaign it reads
`mass_kg_external_out`.  Acceptance: `bin/runTests --scope dryer04_two_rooms`
PASS, with mass and element closure held (rule 4b).

**Until the case exists**, the page runs the witness that already runs in the
browser today: `batch/drying/dryer01_sucrose_tray` twice through
`useMethodRunSweep` (`../../case/methodRun.ts:369`), with
`{Y 0.006, endTime 6000}` and `{Y 0.018, endTime 6000}`.  These are two of the humid-day values
(`WhyDidItNotDryTool.tsx:342-344`, `:448-452`) at the authored 60 °C.  The
question block then says "two trays in two warm air streams", and the
origin mark names dryer01.  No towel text promises 25 °C until the case exists.

**The slider** writes the humid room's `Y` by `occurrence` (the second `Y` in
the flowsheetDict; `ScalarOverride.occurrence`, `../../case/methodRun.ts:70-74`).
A test resolves it against the bundled raw text, in the same way as the DRYING_KNOBS precedent
(`DryingCurveTool.tsx:441-448`).

**Water carried away.**  The table shows `m_s (X_0 − X(t))` as *see the arithmetic*,
with m_s the case's declared 2.0 kg, held to the campaign KPIs by test as
`TRAY_DRY_SOLID_KG` is (`DryingCurveTool.tsx:486-490`).  The room the air had at the
surface is `ΔY = R_constant / k_Y`, also *see the arithmetic*: a ratio of
an engine number and a declared one, written out.  No psychrometry is done in TypeScript.
(Optional engine request E2, not needed for the pilot: a `Y_surface` KPI on
`batchDryer` from the `dY` it already computes, `BatchDryer.cpp:290-298`.  It adds
rows to every batchDryer golden, so it goes in only if the owner wants the surface humidity
as an engine number.)

### 2.3 The recorded decision run

`bin/curate/c535_two_rooms_decision.py` follows the c570 pattern
(`bin/curate/c570_merkel_hotday_table.py:1-20`).  It copies dryer04, writes the
decision's declared rooms into it, runs choupoBatch, and writes
`gui/src/ui/methods/twoRoomsDecisionRecorded.json` with the engine commit.
Room A: Y 0.006, k_Y 0.05.  Room B: Y 0.009, k_Y 0.10, because the fan is
*assumed* to double k_Y.  Both are at 25 °C, with the target X ≤ 0.08.  The script
copies the per-unit KPIs and the X trajectories and computes nothing.  The page
orders the two times to target with the existing `timeToReach`
(`dryingBalance.ts`, used at `WhyDidItNotDryTool.tsx:367`).  It is recorded
rather than live because the answer key must not move with the slider above,
and that also shows the student a stored result next to a live one (§4).  If the
engine's order removes the trap (B not first), the script's author moves room B's
Y inside the slider range until it does: the rooms are the decision's declared
assumptions, and the answer is the engine's.

### 2.4 The family and the home

* `registry.ts:326-335`: the entry goes first, with label "Start".  The `intro` of the family is rewritten to
  start from the towels.
* The home card already opens `steps[0]` (`EduToolsHome.tsx:187`), so the card's
  title opens Start with no code change.
* **"Start from the beginning" on the home** is a single door, not a sequence.
  `HOME_START: MethodToolId | null` (registry) is drawn as one button under
  the home's sentence (`EduToolsHome.tsx:126-131`) when not null.  The pilot sets it to
  `which-towel-dries-first`.  This stays inside the owner's ruling, because the door opens
  one chapter and the family bar does the rest (credo `gui-credo.md:821-833` gets
  one line).  The owner judges the door in the browser (§6.1); null removes it.

### 2.5 Tests and risks

Tests:
* `gui/tests/whichTowel.test.ts`, new:
  - the predict gate draws no engine panel before commit;
  - the slider resolves once in the bundled raw text;
  - m_s equals the case's campaign KPI;
  - every option of the decision is built from the JSON (no typed literal), and its correct index equals the ordering of the JSON's times;
  - the lead holds no digit.
* `gui/tests/methodFamilies.test.ts`: Start is first and the family URL opens it.
* `gui/tests/eduToolsHome.test.ts`: the door is present and opens Start.

Risks:
* A first chapter costs a WASM batch run on arrival, but the run waits for the
  commit as pinch's does.
* The towel story could promise what the trays do not show. The Limits block
  says it in its first line, and the interim says "warm air streams".

## 3. Five anchors, a free sequence, a lead that orients (review point 3)

### 3.1 Data shape (lessonDocument.tsx)

```ts
export type AnchorId = "question" | "act" | "explain" | "check" | "limits";
export interface LessonBlock {
  id: string;                         // the lead's "short of time" link target
  anchor: AnchorId | "diagnose";      // "diagnose" = 'why it goes wrong', only where a failure is worth it
  title?: string;                     // the chapter's own words; the anchor tag is the recognisable part
  pieces: readonly Piece[];
}
export type Piece = /* today's three kinds, lessonDocument.tsx:39-42, plus */
  | { kind: "predict"; id: string; children: ReactNode }   // children drawn only after commit (§3.2)
  | { kind: "check"; ids: readonly string[] }              // these quiz items, here, not at the foot
  | { kind: "decision"; id: string };                      // the decision item (§5), here
export interface LeadSpec { orient: ReactNode; conclusionAt?: string /* LessonBlock.id */ }
export interface LessonDoc {
  /* unchanged fields … */
  lead?: ReactNode | LeadSpec;                              // ReactNode = today
  sections?: Readonly<Record<SectionId, readonly Piece[]>>; // today's path, unchanged
  blocks?: readonly LessonBlock[];                          // the new path; exactly one of the two
  predictions?: readonly Prediction[];
}
export interface Prediction {
  id: string; q: string; options: readonly string[];
  /** Filled by the chapter from the run: which option the engine's numbers support (an ORDERING
   *  of engine numbers, never physics), null while it runs. */
  observed?: number | null;
  why?: string;                                             // drawn beside "you said / the engine shows"
}
```

### 3.2 Rendering

* **`sections` present**: the code path at `lessonDocument.tsx:98-118` is unchanged, so
  the 38 pages produce the same DOM.
* **`blocks` present**: draw the blocks in the given order.  Each block heading gets a small
  uppercase ANCHOR TAG in the student's words (QUESTION · YOUR TURN · WHAT HAPPENED,
  AND WHY · CHECK · WHAT CAN GO WRONG · LIMITS AND SOURCES), with the block's own title
  next to it.  The rhythm is recognisable and the order is free: anchors repeat and
  interleave.
  - Each block emits `data-lesson-anchor="<anchor>"`.  It also emits `data-lesson-section`
    under today's id (act→try, explain→see, diagnose→why), so harness selectors keep working.
  - Quiz items that no `check` piece placed are drawn at the foot under "Check
    yourself", as today (`:108-113`), and "Limits and sources" stays last (`:114-118`).
* **`predict` piece**: a shared `LessonPredict` in the new file `lessonPredict.tsx`.  It
  generalises SaltMixing's `Guess` (`SaltMixingTool.tsx:142-158`): options, a
  Commit button, and its children mount only after commit.  The chapter passes `null`
  as the witness to `useMethodRun` until then, as pinch does (`PinchCompositeTool.tsx:801-812`).
  After the run it shows "You said … · The engine shows …".  The commit is held in
  component state, and in `localStorage` only as a convenience wrapped in try/catch.
* **Lead**: a `LeadSpec` draws `orient` in the same box (`LessonLead`, `:76-84`) and,
  when `conclusionAt` is set, the line "Short of time? The answer is under
  *<block title>* ↓", which scrolls to that block.  A ReactNode lead draws as today.

### 3.3 The four Drying pages mapped onto blocks

Each page keeps its steps, benches and quiz text.  Only the order and the anchors move.
Each gets one prediction, a lead with no number, and a question that does not answer its own quiz.

| page | prediction (before the run) | answered by | blocks (anchor: content) | `diagnose` kept for |
|---|---|---|---|---|
| Chart (`PsychroTool.tsx:238-318`) | "Air at 30 °C and 50 % RH, or misty air at 10 °C and 95 %: which carries more water per kg of dry air?" | two `state` points of the psychrometricChart op (`psychroSpec`, `PsychroTool.tsx:83-92`; diag `state_Y`), live choupoProps | question: step 1 · act: predict → chart bench · explain: steps 2, 3, Le card, 4 · check | step 5, the altitude trap (a real failure) |
| Curve (`DryingCurveTool.tsx:1218-1270`) | "Does the tray lose water at one steady pace until it is dry?" | the run's R(X) column (`<unit>.R_kg_m2_s`) and `R_constant`, the dryer01 witness live | question: step 1 · act: predict → readCurve, plots · explain: 2, 3, 4, hot product · act: loading collapse · explain: 6, 7, last %, tray day, 8, spray · check | step 5, sizing on R_c alone (the undersized dryer) |
| Choose (`DryerSelectionTool.tsx:617-670`) | "A sugar solution must become a powder: tray, rotary, spray or fluid bed?" | the tree's `recommend` (`dryerSelection.ts`), reference | question: first screen, 1, feed table, 2, 3 · act: tree · explain: 4…9 with arrangement runs · explain: 10…12 (today under "why", `:663-666`, but they are not failures) · check | none |
| Diagnose (`WhyDidItNotDryTool.tsx:454-487`) | "The product came out wet. Will doubling the drying time fix it?" | the four verdict chips over `VERDICT_CASES` runs (`dryingBalance.ts:55-67`), live | question: step 1 · act: predict → basis card · explain: 2, 3 · act: ceilings + slider · explain: 4 · act: humid day · check · decision | the whole page is a diagnosis; its "why" becomes act / explain |

New leads (no digits; each names where the conclusion is):

* **Chart**: "One picture holds how much water air carries and how warm it is.  You
  predict which of two airs carries more, then read both off the chart the
  engine draws."
* **Curve**: "A wet tray does not dry at one pace.  You predict, then read where
  the pace changes and what that costs a dryer's size."
* **Choose**: "The form of the feed rules out most dryers before cost is
  discussed.  You predict a type, then walk the books' tree."
* **Diagnose**: "Three limits can stop a dryer, and only one answers to time.  You
  predict, then read which limit stopped each of four dryers."

The question texts drop their own answers (`PsychroTool.tsx:270`,
`DryingCurveTool.tsx:1237`, the 88.9 % at `WhyDidItNotDryTool.tsx:461-463`).

### 3.4 Tests and risks

Tests:
* `gui/tests/lessonDocument.test.ts` keeps its sections tests and its lead tests
  (`:76-118`).
* New `gui/tests/lessonAnchors.test.ts`:
  - (a) a blocks-doc carries all five anchors, starts with `question` and ends with
    `limits`;
  - (b) a `predict` piece comes before the first block whose pieces hold an engine mark;
  - (c) a blocks-doc's lead text holds no digit and no option text of its own quiz's
    right answers;
  - (d) a sections-doc fixture renders the same static markup as the string recorded
    before the slice (byte equality, an identity);
  - (e) `data-lesson-section` is still emitted for act, explain and diagnose.
* `gui/tests/whyDidItNotDry.test.ts` (it reads `data-lesson-section`) is updated in
  the slice that moves Diagnose.

Risks:
* `sections` becomes optional, which a type checker sees in every page that reads
  `doc.sections`.  Only `lessonDocument.tsx` reads it (`:98-107`).  `npm run typecheck`
  is the proof.
* The lesson gates (`bin/curate/check_lesson_*`) scan lesson modules as text.  New
  fields (`predictions`, `hint`, `justify`) are prose and fall under the same scans as `feedback`.  Each
  slice runs every gate it touches, with its `--selftest`.

## 4. Origin beside the number, in the student's words (review point 4)

### 4.1 What of C112 stays, and what changes

**STAYS:**
* the closed list of four kinds (`originKinds.ts:63`);
* one shared mark and one legend (`origin.tsx:79`, `:107`);
* a mark per value or per panel, never a per-value provenance sheet;
* a word beside a colour, with the meaning in visible text and hover never load-bearing;
* the registry `origins` declaration held equal to the marks drawn, both ways (`gui/tests/methodOrigins.test.ts`, (a)-(g));
* `data-origin` holding the kinds for audits;
* the homepage's `methodTools.json` reading the same declaration.

**CHANGES (display only, on the pilot's pages):**
* the visible word is a phrase a student reads, not the internal kind name;
* `engine` gains a STRUCTURED qualifier, computed now or stored, with the case and, if stored,
  the engine commit.  This replaces the free note that carries that today.  It is not a fifth kind:
  both are the engine;
* `page` can open its arithmetic in place;
* `assumption` says what was assumed.

### 4.2 Data shape

```ts
// originKinds.ts (pure, the one home of the words)
export const ORIGIN_WORDS: Readonly<Record<OriginKind, string>> = {
  engine: "computed by Choupo", page: "see the arithmetic",
  reference: "reference value", assumption: "assumed",
};
export const STUDENT_WORDS_FAMILIES: readonly string[] = ["drying"];   // the pilot; grows by decision
export type EngineRun =
  | { mode: "live"; case: string; responds?: readonly string[]; busy?: boolean }
  | { mode: "recorded"; case: string; commit: string };
// origin.tsx: OriginMark gains optional props; `of` stays FIRST (see 4.5)
//   run?: EngineRun;  arithmetic?: ReactNode;  assumed?: ReactNode;  set?: readonly string[];
```

`MethodsWorkspace.tsx` wraps the active tool and the legend (`:570`) in
`<OriginWordsProvider value={STUDENT_WORDS_FAMILIES.includes(familyOf(tool)?.id) ? "words" : "kinds"}>`.
The default `"kinds"` is today's rendering.

### 4.3 What the student sees (words mode)

| kind and props | the mark reads |
|---|---|
| engine, `run.mode = "live"` | **computed now by Choupo** · case dryer04_two_rooms, in your browser · *changes when you move:* the humid room's humidity (it reads "updating…" while `busy`) |
| engine, `run.mode = "recorded"` | **stored result of case** dryer04_two_rooms (engine a1b2c3d) · *does not change with the controls on this page* |
| engine, no `run` (not allowed on pilot pages, §4.5) | **computed by Choupo** |
| page with `arithmetic` | **see the arithmetic ▸**, which unfolds, in place, e.g. "0.30 − 0.12 = 0.18 kg/kg; 2.0 kg × 0.18 = 0.36 kg" |
| reference | **reference value** · Mujumdar 2006, Table 1.4 |
| assumption with `assumed` | **assumed:** an efficiency of 75 % / a fan that doubles k_Y |
| assumption with `set` | **you set:** the humid room's humidity |
| engine + assumption | **computed now by Choupo, from what you set** (the humid room's humidity) · *and assumed:* k_Y 0.05 kg/(m² s) |

When a run key changes, a live mark's panel gets `data-origin-fresh` and a brief outline
(about 1.5 s).  A stored mark never does.  The text says the same thing, so the outline is
never the only cue.  The legend, in words mode, reads "On this page: computed by
Choupo · see the arithmetic · assumed", and "what these mean" unfolds `ORIGIN_MEANING`
(`originKinds.ts:69`), unchanged.

### 4.4 Engine runs on the pilot pages, as marked

| chapter | panel | case | binary | live / stored | knob → what updates |
|---|---|---|---|---|---|
| Start | two trays | `batch/drying/dryer04_two_rooms` (interim dryer01) | choupoBatch | live | humid room Y → both curves, R_constant, X_equilibrium |
| Start | decision | the same, rooms A/B | choupoBatch | stored (`twoRoomsDecisionRecorded.json`) | none |
| Chart | chart + state | the psychrometricChart op via `psychroSpec` | choupoProps | live | every knob of the rail (`PsychroTool.tsx:158-206`) |
| Curve | curves, KPIs | `batch/drying/dryer01_sucrose_tray` | choupoBatch | live | DRYING_KNOBS (`DryingCurveTool.tsx:492-551`) |
| Curve | tray day, hot product, spray | dryer01, HOT_WITNESS, sprayDryer01 (`DryingCards.tsx:312`, `:439`, `:523`) | Batch / Solve | live | the card's own sweep |
| Choose | arrangement runs | convDryer01/02/03 (`dryerArrangements.ts:56-68`) | choupoSolve | live | none (fixed) |
| Diagnose | ceilings, humid day | `VERDICT_CASES`, `W_SOLID_RICH`, `W_TRAY` (`WhyDidItNotDryTool.tsx:434-452`) | Solve / Batch | live | air flow; specification |
| Diagnose | decision | `steady/drying/convDryer01_sugar_curve` + options | choupoSolve | stored (§5.3) | none |

### 4.5 Tests and risks

Tests:
* `gui/tests/methodOrigins.test.ts` must pass unchanged.  Its parser reads
  `<OriginMark\s+of=` and `\borigin=` (`gui/tests/methodOrigins.test.ts`, the `lit`
  regex in `drawnKinds`).  So the rule is: `of` stays the FIRST prop, and no new prop
  is named `origin`.
* New `gui/tests/originWords.test.ts`:
  - kinds mode renders today's badges (a recorded fixture string);
  - words mode renders each phrase;
  - `data-origin` is identical in both modes;
  - every `<OriginMark` in the seven Drying files (the five chapters plus `DryingCards.tsx`, `DryerArrangements.tsx`, `DryerTestsCard.tsx`) whose `of` names `engine` carries `run=` (a source scan, like methodOrigins);
  - every `<OriginMark` in the repository starts with `of=`.
* `fittedModelLimits.test.ts:148-160` (reads `data-origin`) passes unchanged.

Risks:
* A word that is wrong for its number would be worse than the kind name.  This
  is why `engine` without `run` reads the neutral "computed by Choupo", and why the
  pilot test forces `run` on Drying.
* The credo paragraph (`gui-credo.md:1014-1037`) is updated in the same slice, so the ruling's
  text matches what is drawn.

## 5. Recovery on a wrong answer, and a decision to justify (review point 5)

### 5.1 Data shape (lessonQuiz.tsx)

```ts
export interface QuizQuestion {
  /* today's fields, lessonQuiz.tsx:65-79, unchanged */
  /** WHERE TO LOOK, not the answer.  Present => a wrong first pick shows this and allows a second. */
  hint?: string;
  /** The step the hint points at (its title is read from the lesson, as `titleOf` does, :101-105). */
  hintStep?: number;
  /** Present => a DECISION: after the choice resolves, the student picks why. */
  justify?: { q: string; options: readonly string[]; correct: number; feedback: string };
  /** The decision's own data, one origin per value (C112's "a mark per value"). */
  data?: readonly { label: string; value: string; origin: OriginKind; note?: string }[];
}
```

### 5.2 Behaviour

The state changes from `picked: {[id]: number}` (`:100`) to
`tries: {[id]: number[]}`.

* **No `hint`**: the first pick resolves as today (`:143-153`), so the 81 files are
  unchanged.  `standardState.test.ts:181` pins this.
* **With `hint`, first pick wrong**: "Not yet." with the hint and "Look at: <step title>".
  The wrong option is struck through and disabled.  Nothing reveals the right
  option.
* **Second pick**: it resolves as today, right or "No — …" with the feedback.
* **With `justify`**: once the choice has resolved, the justification options appear.
  Each is checked with the same one-hint rule, and the feedback names both answers.
  `data` is drawn as a small table, each row with its own origin mark.

### 5.3 What goes into the Drying pages

Hints (each says where to look; none gives the answer):

| page · quiz id (file:line) | hint |
|---|---|
| Start · `room-for-water` (new) | Compare the absolute humidity of the air arriving (each room's Y) with the air at the wet surface (Y_s, in *What the air carried away*). |
| Chart · `two-coordinates`, `heating-phi`, `wet-bulb`, `pressure-trap` (`psychroLesson.ts:428`, `:443`, `:460`, `:476`) | Read Y on the axis, not the RH curve, before and after the move (step 4) · the RH formula's denominator (step 2) · what balances at the wick (step 3) · where P sits in the formula for Y (step 5) |
| Curve · `two-periods` … `last-percent` (`dryingLesson.ts:536-631`) | e.g. `size-the-time`: compare the rate in the R(X) plot below X_c with R_c (step 5); `last-percent`: where the dotted floor sits relative to the specification (step 7) |
| Choose · `pick-arrangement` (`dryerSelectionLesson.ts:689`) | Compare the absolute humidity of the air in and out of each arrangement (Y_air_in, Y_air_out in the engine's table, step 7; KPIs read in `convDryer01_sugar_curve/expected`) |
| Diagnose · `starved-dryer`, `wet-bulb-floor`, `clock`, `humid-day` (`whyDidItNotDryLesson.ts:269-325`) | Compare the exhaust's water activity with 1, and T_out with T_wb, on the chip's own numbers (step 2) · … (step 3) · … (step 4) |

Every existing quiz question on the five pages gets a hint.  That is 4 + 7 + 7 + 5 on the
existing pages, plus the new ones.

Decisions (one per chapter, the chapter's last check; the numbers come from the JSON, never typed):

| chapter | situation | data and origin | answer from |
|---|---|---|---|
| Start | Rooms A (drier) and B (more humid, a fan): reach X ≤ 0.08 soonest | Y, k_Y (assumed for the fan), target (assumed) | stored dryer04 runs (§2.3) |
| Chart | A dryer can draw intake on a hot humid day or a cool dry day, heated to the same temperature: which air leaves more room for water? | two states (assumed) | a stored choupoProps run of `psychro02_air_water` states, script `c535_chart_decision.py` |
| Curve | Spec 0.05 in 30 min: halve the loading, or heat the air by 20 K? | knob values (assumed) | stored dryer01 runs with `area`, `T` overrides (keys from DRYING_KNOBS), script `c535_curve_decision.py` |
| Choose | A paste that cannot exceed 40 °C, at 200 kg/h: which type, and which two answers of the tree decided it? | the four inputs (assumed) | the tree (reference), no run |
| Diagnose | The co-current dryer leaves X 0.024 against a spec of 0.01: double the air, double the area, dry the intake, or go counter-current? Justify by two numbers. | `co.X_final`, `co.X_equilibrium_inlet_air`, `co.Y_air_in`, `co.Y_air_out`, `co.T_air_out` (KPIs read in `convDryer01_sugar_curve/expected`) | stored runs: the case as is (it holds `counter` too) plus `area` occurrence 1 ×2 (`flowsheetDict:78`) and the inlet air ×2 (`scaledFlowOverrides`, `dryingBalance.ts`), script `c535_diagnose_decision.py` |

### 5.4 Tests and risks

Tests:
* `gui/tests/lessonQuiz.test.ts`:
  - (a) no hint: today's single-click resolution, pinned;
  - (b) hint: the first wrong pick shows the hint and no right option, the second resolves;
  - (c) `justify` appears only after resolution;
  - (d) every Drying question has a hint, and its `hintStep` exists.
* Per decision: a test reads its JSON and holds the right option to the ordering the JSON
  gives.  A typed decision literal falls under `check_lesson_typed_numbers.py`.

Risk: a student who games the second try learns nothing.  The feedback is still
shown on a right answer (`lessonQuiz.tsx:143-148`), and the justification step
cannot be passed by elimination alone, because it has four options and is checked separately.

## 6. Validation (review point 6)

### 6.1 What the owner checks in the browser (the pilot is judged here first)

1. Home: the Drying card opens **Start**.  The "Start from the beginning" door is there
   and opens the same chapter.  Do you keep the door?
2. Start, at 1280 px and at 390 px: nothing from the engine shows before both
   predictions are committed, and the lead gives away nothing.
3. Start: the two curves arrive, and "You said / the engine shows" is right for both
   predictions.
4. Start: moving the slider re-runs both curves.  The live marks say
   "updating…" and then the new values.  The decision's stored table does not move and says why.
5. Start: Y is first named in *What the air carried away*, and the arithmetic
   unfolds and adds up by hand.
6. A deliberately wrong answer: a hint pointing at a place on the page, no
   answer shown, a second try.  The second wrong answer reveals as before.
7. The decision: the right room, then the justification.  Does it make you
   name the numbers?
8. Chart, Curve, Choose, Diagnose: each starts with a prediction, its lead gives no number, and
   the anchor tags read as one rhythm across the five.  `diagnose` is shown only on Chart
   (altitude), Curve (sizing on R_c) and Diagnose.
9. On any Drying page, open "what these mean": the four meanings are unchanged.
   Then open any non-Drying page: it is exactly as before (the kind words).
10. The old Drying at `/v2612/app/?workspace=methods&tool=psychro`: is it the
    page you remember (§6.3)?

### 6.2 Where do the four Drying pages ask for an idea not yet taught? (today)

| # | page | file:line | idea used | first taught | pilot's remedy |
|---|---|---|---|---|---|
| 1 | Chart | `PsychroTool.tsx:258-261` (lead) | the number Y = 0.1525 at 60 °C, and nitrogen being lighter | step 1, `psychroLesson.ts:51-72` | lead with no number (§3.3) |
| 2 | Chart | `PsychroTool.tsx:288-291` ("Now read one", act) | adiabatic-saturation and true wet-bulb lines | step 3, `psychroLesson.ts:146-171`, drawn AFTER the bench (`PsychroTool.tsx:313-314`) | one-line gloss on the card; step 3's definitions linked |
| 3 | Chart | `PsychroTool.tsx:116-137` (state readout, act) | dew point, wet bulb, adiabatic saturation, enthalpy on a 0 °C datum | steps 2-3; datum at `psychroLesson.ts:217` | the readout glosses each word in a line |
| 4 | Chart | `PsychroTool.tsx:227` (Le card) | "Chilton-Colburn" | nowhere | one-line gloss |
| 5 | Curve | `DryingCurveTool.tsx:508-511` (knob tooltip), `:1063-1070` (readout) | water activity, GAB isotherm | Diagnose step 2, `whyDidItNotDryLesson.ts:76-85` (the family's LAST chapter); Curve only in Limits `dryingLesson.ts:498-501` | taught in Start block 7; Curve links back |
| 6 | Curve | `DryingCurveTool.tsx:1027` | Lewis = 1 | Chart step 3, `psychroLesson.ts:157-158` | in order; add "(Chart, step 3)" |
| 7 | Curve | `DryingCurveTool.tsx:1220-1232`, `:1237` | the result, before it is seen | step 5, `dryingLesson.ts:265`; quiz `:592-606` | lead and question rewritten (§3.3) |
| 8 | Choose | `dryerSelectionLesson.ts:326-329` (step 9) | sorption isotherm | Diagnose step 2 | Start block 7 teaches it first |
| 9 | Choose | `dryerSelectionLesson.ts:199-265` (step 6) | driving force Y_sat(T_wb) − Y, Φ, X_c | Curve steps 2-4, `dryingLesson.ts:92-215` | in order; a back-link for a reader who opens Choose alone |
| 10 | Diagnose | `WhyDidItNotDryTool.tsx:456-463` (lead) | the 88.9 % answer | its own quiz `which-percent`, `whyDidItNotDryLesson.ts:256-262` | lead rewritten |
| 11 | Diagnose | `whyDidItNotDryLesson.ts:76-79` | water activity, defined HERE, three chapters after Curve used it | — | first definition moves to Start; this one becomes a reminder |

A factual defect found on the way: the Chart card says "The default pair,
nitrogen with water" (`PsychroTool.tsx:290`), but the default is air since
2026-12-01 (`PsychroTool.tsx:55-59`).  It is fixed in the Chart slice.

### 6.3 How the old Drying stays reachable

The old Drying needs no code.  The release Choupo-2612 (2026-12-02, BRAIN FACTS) is frozen
from its tag at `/v2612/app/` (`site/frozenApps.txt` lists `v2612`;
`.github/workflows/freeze-app.yml` builds it from the tag and refuses to overwrite).
The four Drying pages have no commit since then: `git log --since=2026-12-02` on their eight
files shows only the shared-skeleton commits 457805cd88 and e06901f65c, which moved the lead
box into `LessonLead` with the same markup (`lessonDocument.tsx:76-84`).  So
`https://www.choupo.org/v2612/app/?workspace=methods&tool=psychro` (and `tool=drying`,
`dryer-selection`, `why-did-it-not-dry`) IS the old Drying, immutable, for
the owner's comparison and for the students' old arm.  Check item 10 confirms
it on screen.  If the owner wants the comparison inside one build instead, that is
a separate slice: a `&edu=classic` flag that forces kinds mode and sections docs.
It is not planned, because it would be a second home for four pages.

### 6.4 Students (after the owner's yes)

The owner chooses 6-8 students, alone, each with one URL (new: `/app/?workspace=methods&tool=which-towel-dries-first`;
old arm: `/v2612/app/?workspace=methods&tool=psychro`).  There is no telemetry: the
page sends nothing.  A one-page sheet (S8) asks:
* their predictions, before and after;
* the minutes spent per chapter;
* where they stopped understanding;
* the two decisions with their justifications;
* "what does 'computed now by Choupo' mean next to a number?".

The owner reads the sheets.  Only then does a family other than Drying move.

## 7. Slice plan

Each slice is about 60 tool calls, in its own worktree, with files disjoint except where stated.
S1-S4 run in parallel.  S5 needs S1-S3.  S6 and S7 need S5's patterns and run in parallel.
S8 closes.  Rule 4d's four criteria apply where marked **4d**.

| slice | owns | acceptance evidence |
|---|---|---|
| **S1 Skeleton: anchors, blocks, predict, lead spec** | `lessonDocument.tsx`, new `lessonPredict.tsx`, `gui/tests/lessonDocument.test.ts`, new `gui/tests/lessonAnchors.test.ts` | §3.4 (a)-(e); the sections-doc markup byte-equal to the pre-slice string; `npm test` + `npm run typecheck` FAIL 0; `bin/runTests --gui`. **4d:** the EduTools Guide's skeleton paragraph (`docs/eduToolsGuide.tex`), PDF rebuilt |
| **S2 Quiz: hint, second try, decision** | `lessonQuiz.tsx`, `gui/tests/lessonQuiz.test.ts` | §5.4 (a)-(c); `standardState.test.ts` green unchanged; `npm test`, typecheck, `--gui` |
| **S3 Origin words** | `originKinds.ts`, `origin.tsx`, `MethodsWorkspace.tsx` (provider only, at `:570`), new `gui/tests/originWords.test.ts`, `docs/ai/gui-credo.md` C112 paragraph | `methodOrigins.test.ts` and `fittedModelLimits.test.ts` green unchanged; §4.5 tests; `--gui`; guide line + PDF |
| **S4 Witness case and stored runs (laptop)** | `tutorials/batch/drying/dryer04_two_rooms/**`, `bin/curate/c535_two_rooms_decision.py`, `gui/src/ui/methods/twoRoomsDecisionRecorded.json`, `docs/tutorialsGuide-batch.tex` entry, `docs/tutorials-catalogue.md` row | `bin/runTests --scope dryer04_two_rooms` PASS with mass and element closure held; header's hand estimate reproduced by the run; script reruns to the same JSON. **4d:** Tutorials Guide + catalogue + PDF |
| **S5 Start chapter, family and door** | new `WhichTowelTool.tsx`, new `whichTowelLesson.ts`, `registry.ts` (tool entry, family `steps[0]`, `HOME_START`), `EduToolsHome.tsx` (door), `MethodsWorkspace.tsx` (one dispatch arm; merges after S3), `lessonReferences.json`, new `gui/tests/whichTowel.test.ts`, `methodFamilies.test.ts`, `eduToolsHome.test.ts` | §2.5 tests; the lesson gates (`check_lesson_symbols`, `_references`, `_typed_numbers`, `_knob_domains`, `check_method_tools`, `check_scan_roots`) FAIL 0; `--gui`. **4d:** Theory Guide `\label{sec:drying-two-rooms}` under `ch:drying` (`docs/theoryGuide.tex:40368`): the constant rate `R_c = k_Y ΔY` (`BatchDryer.cpp:298`), the flux law (`:456-457`) and the floor at a_w (`:250-257`); the registry `theory` opens it; EduTools Guide subsection + catalogue/AI line (`docs/ai/unit-ops.md` batchDryer); PDFs rebuilt |
| **S6 Chart and Curve onto blocks** | `PsychroTool.tsx`, `psychroLesson.ts`, `DryingCurveTool.tsx`, `dryingLesson.ts`, `DryingCards.tsx` (marks only), `bin/curate/c535_chart_decision.py`, `c535_curve_decision.py` + JSONs, their tests | §3.3 rows; §6.2 rows 1-7 closed; the `:290` defect fixed; every engine mark carries `run`; hints and decisions; `psychroLesson`, `dryingLesson`, `dryingCurveTool` tests + lesson gates FAIL 0; `--gui`; guide lines + PDF |
| **S7 Choose and Diagnose onto blocks** | `DryerSelectionTool.tsx`, `dryerSelectionLesson.ts`, `DryerArrangements.tsx` and `DryerTestsCard.tsx` (marks only), `WhyDidItNotDryTool.tsx`, `whyDidItNotDryLesson.ts`, `bin/curate/c535_diagnose_decision.py` + JSON, `whyDidItNotDry.test.ts`, `dryerSelection.test.ts` | §3.3 rows; §6.2 rows 8-11 closed; decisions; tests + lesson gates FAIL 0; `--gui`; guide lines + PDF |
| **S8 The owner's pack** | `docs/eduToolsGuide.tex` (the Drying family as five chapters), `docs/reviews/2026-12-c535-drying-pilot/` (the checklist of §6.1 and the student sheet of §6.4) | `bin/checkGui` on the five pages at 390 px FAIL 0; the v2612 links opened and named; eduToolsGuide PDF rebuilt; BRAIN row and DEV.md 4c are the architect's |

## 8. Decisions taken here, and the three least sure

Taken here:
* The opt-in fields and the context are the migration.
* The old Drying is the frozen v2612 app.
* The stand-in for towels is sugar trays, said in the first Limits line.
* The water carried away and ΔY are page arithmetic, not new KPIs.

Least sure:
1. **A home door ("Start from the beginning") under the 2026-11-09 no-sequence ruling.**  It is
   designed as one door, not a sequence, but only the owner can say whether it
   reads as the thing he removed.
2. **Trays of wet sugar standing in for towels.**  The engine has no textile isotherm
   (no sorption record in `data/standards/components/`), and the dryer01
   isotherm has no stated source (`sucrose.dat:78-83`).  A student may find the
   switch from towel to tray jarring.  The alternative, a cited cotton isotherm, is
   a data task with a paper to read.
3. **Student words switched per family by a context.**  Drying would speak in phrases while
   the other 107 files that draw a mark speak in kind names until each family is moved.  The
   mixed display is the price of not replicating before the owner validates the pilot.

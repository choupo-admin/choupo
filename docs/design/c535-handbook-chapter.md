# C535: an EduTool is a handbook chapter with a live engine

> **STATUS: DECIDED 2026-12-06 by the owner and the architect; PILOT on one
> chapter (Psychrometrics, tool `psychro`), nothing else changed.**  The owner
> sees the pilot before any other page takes the form.  It supersedes, for the
> pilot chapter, the prediction-first entry of `c535-drying-pilot.md` (its
> sections 2, 3 and 5); the origin marks of its section 4 stay.

## 0. What the reader does, in one sentence

An engineering student opens Psychrometrics to learn it or to look one thing
up, finds the chart and its controls on the first screen, reads the section
whose title is the quantity wanted, and works as deep as they choose.

## 1. Why this was decided

Three external reviews in two days pointed three ways: enter with a prediction
(2026-12-05), open with the question and the chart beside it (2026-12-06), and
remove the questions and the predictions altogether (2026-12-06).  None
measured learning.  Six simulated students on the published site
(`docs/reviews/2026-12-c535-drying-pilot/student-simulation-2026-12-06.md`)
gave what evidence there is: a page that waits for a prediction opens almost
empty (the Curve chapter shows 8.6 of 37 thousand characters and no figure);
the figure is not on the first screen; every version opens on a wall of text.
The owner's ruling on tone: this is engineering, written for adults in the
manner of a handbook (Perry is the model), never as coaching.

A format that changes with each review is no format.  The principle below is
the one each later review is judged against.

## 2. The principle

1. **Nothing is locked.**  The reader decides what to study, in what order and
   how deep.  No step waits for an answer.
2. **The figure and its controls are on the first screen**, with the pressure,
   the axes and the units stated.
3. **A section is named by its quantity or method** (Humidity ratio, Dew point,
   Adiabatic saturation), so the chapter's index is its table of contents and
   the way back to a subject.
4. **Every number says where it comes from**: the engine's run, the page's
   arithmetic, a reference, or a value the reader set.  This is the glass box
   and it does not change.
5. **Worked examples stand in the text**, with the engine's numbers, where the
   quantity they use is defined.
6. **Problems are optional and come last.**
7. **The tone is a handbook's**: the definition, the relation with its units
   and its validity, the physics as each quantity appears.  No learning
   objectives, no "in ten minutes" box, no "by the end of this lesson", no
   opening question, no second-person coaching, no "misconception this
   breaks".  The chapter's first paragraph is its summary.

## 3. Rejected

* **Prediction before the engine shows anything** (the 2026-12-05 pilot).  It
  hid the page: three of the four simulated students who met it reported an
  empty page, and the owner found the pages lifeless.  The comparison it was
  built around survives as a worked example; its hint and second try survive
  on the optional problems.
* **A summary box above the text.**  The two students who compared versions
  named the box as a reason to prefer a page, so its job is kept: the first
  paragraph states the definition, the relation and one number.  The box and
  its promise of minutes do not fit the tone.
* **Converting every EduTool now.**  118 pages, of which 18 changed form in
  the last week.  One chapter is converted and shown; the form of the others
  is settled by the owner on that chapter, and by six to eight real students
  on the same unseen problem, old page against new (the first review's point 6,
  not yet done).

## 4. The pilot

`psychro` becomes the chapter **Psychrometrics**: the definition; the chart
with its pressure, axes and units, and the controls beside it, drawn by the
engine at once; then one section per quantity (humidity ratio, saturation and
relative humidity, dew point, adiabatic saturation, wet bulb, humid enthalpy),
the processes on the chart, the effect of total pressure, other gas-vapour
pairs; problems; limits and sources.  The relations are those the engine's
`psychrometricChart` operation implements (`src/propertyOps/PsychrometricChart.cpp`),
stated with their validity.  The skeleton (`lessonDocument.tsx`) gains an
opt-in handbook form, so no other page moves.

## 5. What the owner checks

The chapter in the browser, on a laptop and on a phone: the chart on the first
screen; the index reading as a table of contents; a section read on its own;
the tone.  Then: yes, no, or what to change, before any other page.

## 6. Rollout (the owner, 2026-12-06, after seeing the pilot: "refaz tudo como achares melhor")

The owner delegated the rollout to the architect.  The order is set by what a
student meets first and by which files are shared, so that parallel work never
edits the same file.

1. **The rest of Drying**, one builder per chapter, each owning only its own
   page files: the drying curve (`drying`), dryer selection
   (`dryer-selection`), the diagnosis of a dryer (`why-did-it-not-dry`), and
   the two-airs chapter (`which-towel-dries-first`), which becomes the chapter
   on equilibrium moisture content with the two trays as its worked example.
   Shared files (the registry, `chapters.ts`, the skeleton, `DryChart.tsx`,
   `dryingBalance.ts`, the guides, the generated files) are changed once, by
   the architect, at integration.
2. **The phone**: the fixed top of a page (family strip, caption, origins)
   gives the first screen to the content on a narrow viewport.
3. **The door**, designed before it is built (an architecture item: one home
   for the discipline colours, read by the app and by the site): every page its
   own card in its own section, the family named on the card, a colour per
   discipline on the site's catalogue as in the app, no empty cell, a figure of
   the lesson on each family's card where an engine run gives one honestly.
4. **The other families on the skeleton** (Heat, Pressure and flow, Absorption
   and extraction, Adsorption, Distillation, Mixtures, Phase equilibrium), a
   family per batch.
5. **The older pages**, by discipline, after the families.

Each step ends with the chapters seen running in a browser with the engine,
the checks their changes reach (the owner's delegation covers running them),
and one hand-over to the Gates session per batch.

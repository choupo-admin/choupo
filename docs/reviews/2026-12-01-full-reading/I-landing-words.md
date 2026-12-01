# Review of www.choupo.org home page: structure and words

Reviewed 2026-12-01. Authority: `origin/main:site/index.html` at a825d6d6df (line numbers below are that file's) and the live build at https://www.choupo.org/ (HTTP 200, 931 lines; the build injects the Learn cards, the AI prompt and every count). Rendered once at 1366x768. Visual formatting is out of scope.

Measured on the live page: 12 432 px tall (16 screens at 768), about 2 900 words, 12 sections, 34 `h3`.

## 1. The page's task

**As it should be:** in five seconds a student, a teacher or a researcher understands that Choupo is a process simulator that shows every step of its calculation, runs free in the browser, and sees the one door meant for them.

**Does the current page serve it?** Mostly for students and teachers: the four doors are above the fold, the links work, and the tone is honest to a degree that is rare. It does not serve the researcher (the word "research" appears twice in 2 900 words, electrodialysis and bioprocess never, the capabilities section is 8th of 12 and has no link). The hero spends its first lines on a generic category label instead of the differentiator, and the primary button says "dev".

## 2. Findings, in the order a first-time visitor meets them

### F1 (S1) The primary button says "Open Choupo-dev"
Where: nav, `index.html:397`.
Wrong: the most visible action on the page carries an internal branch name. To a newcomer "dev" reads as "unfinished, not for me"; the stable/development distinction belongs in the Run section, where it is already explained (`:700`).
Replace with:
```
Open the app
```
Keep "Run Choupo-dev — latest" / "Run Choupo-2608 — stable" at `:700` unchanged.

### F2 (S1) The hero says "open source" three times before it says what is different
Where: hero, `index.html:411-414`; also `<title>` `:7`.
Wrong: five stacked text layers before the doors (eyebrow, name, category, tagline, copy). "Open source" is in the eyebrow, in the H1 sub-line and in the title; the page uses it 8 times in all, "in your browser" 6, the no-install idea 8. The best line on the page, "The process simulator that shows its work.", is third in rank. The copy ends on "with or without AI", which in the first five seconds raises a question (is this an AI product?) instead of answering one.
Replace `:411-414` with:
```
eyebrow:  Free. Runs in your browser. No installation, no account.
h1:       CHOUPO  <sub>The process simulator that shows its work.</sub>
copy:     An open-source chemical process simulator for learning, teaching and
          research. Every equation, iteration and K-value is on screen, and every
          run reports whether its mass and energy balances closed.
```
Drop the separate `hero-tagline` paragraph (it becomes the H1 sub-line). "Open Source Chemical Process Simulator" stays in `<title>` and the meta description, where search needs it. AI is already a door; it does not need the hero sentence.

### F3 (S1) The researcher has no door, and the page never names the domains that are the differentiator
Where: door grid `index.html:415-420`; capabilities `:625-659`.
Wrong: four doors serve student (Learn), anyone (Simulate), AI user, lecturer. The third audience has none. "What the engine does" is the 8th section, 7 850 px down, and contains no link at all (0 `href` in the section). Electrodialysis is absent from the page although main ships at least 7 cases (`tutorials/steady/electrodialysis/ed01..ed04`, `tutorials/batch/electrodialysis/edbatch01..03`).
Replace:
- Order the doors by audience and add the missing one (five doors, or fold "Simulate" into "Research"):
```
Learn      Explore a method on a worked example. Nothing to set up.
Teach      A ready 15 to 30 minute activity for tomorrow's class.
Simulate   Open a complete plant from the literature and run it.
Research   Membranes, electrolytes, adsorption, solids: models you can read and change.   -> #capabilities
Work with AI   Your assistant prepares the case; Choupo computes it and shows every number.
```
- In capability 03 (`:646-650`) retitle to `Membranes, electrolytes, adsorption and solids`, add the bullet `Electrodialysis`, and give every capability card one link: `Open an example` to a named case, plus one section link `See every model, its status and source` to `/models/`.
- Delete the lede "These are implemented workflows with runnable cases, not a roadmap." (`:630`): it answers an accusation nobody made. Replace with `Each line below has runnable cases behind it.`

### F4 (S1) The first thing under the hero shows a 15 % miss before it says why
Where: `#plant`, `index.html:449-464`.
Wrong: the H2 "A published process, converged, its mass closed and its energy gap reported." is a status report, not a statement to a visitor. The reader then meets 27.41 against 32.25 and 0.504 against 0.650 with no explanation; the paragraph that turns the miss into the point ("the difference has an address") is three blocks lower (`:464`). Read in order, the page says "we do not match the paper" for a full screen.
Also `:462` contradicts itself: "No declared model step accounts for it: the run prints it, traces it to the absorber's simplified energy model".
Replace:
- H2 (`:449`): `A whole plant from the literature, solved in your browser, with every disagreement explained.`
- Move the first two sentences of `:464` up, directly under the lede and before the number tiles:
  `This plant does not reproduce the published stream table, and that is the point. It makes 85 % of the paper's acetone, and the difference has an address: the case's activity model predicts an azeotrope the paper's fitted model does not have.`
  The rest of `:464` stays where it is.
- `:462`: `11.2 kW remain open, 0.23 % of the energy the plant exchanges. The case declares no model step that would explain it. The run prints it and locates it in the absorber, whose energy model is simplified; the regression suite pins its size.`
- "that is the deliverable" -> "that is the point" (deliverable is project vocabulary).

### F5 (S1) The only numbers in the hero fall exactly below the fold, and use an undefined word
Where: `index.html:421` (rendered at y = 768 on a 768 px screen: invisible).
Wrong: "112 EduTools" is the first appearance of a coined term; the visitor cannot know it means interactive lessons. "counted on Choupo-dev when this page was built" is provenance for the maintainer, not for the reader.
Replace with (and make sure it is inside the first screen; the other reviewer owns how):
```
112 interactive lessons (EduTools) · 708 runnable cases · 61 unit operations
```
Keep the build-time provenance as a `title` attribute or in the Data note at `:597`, which already says it.

### F6 (S1) The navigation does not match the page
Where: `index.html:390-396`.
Wrong: nav order is Learn, A complete plant, Glass box, Data, Work with AI, Run it, Docs; page order is plant, learn, teach, glass box, data, AI, capabilities, cases, run, docs, about. "Teach", a hero door, has no nav entry; capabilities and cases have none either. "Run it" and the button beside it do the same thing.
Replace with (after F3, in page order):
```
Learn · Teach · Example plant · Glass box · What it does · Data · AI · Docs   [Open the app]
```
and order the sections to match: Learn, Teach, Example plant, Glass box (with the outside references, F8), What it does, Data, AI, Run, Docs, About. Learn before the plant because the first door is Learn and the largest audience is the student; the plant then arrives as the proof that the lessons sit on a real simulator. If the plant must stay first, keep the nav in that order instead; what cannot stay is two different orders.

### F7 (S2) Two release lines are mixed, so the page contradicts itself on its own counts
Where: hero `:421` (708 cases, development line) against glass box `:572` ("In the Choupo-2608 release, 383 of 393 tutorial cases"); nav says dev, footer `:852` says Choupo-2608.
Wrong: a careful reader, the one this page is written for, finds 708 and 393 for the same noun. Both are correct for their line (see section 3) but the page opens the development line everywhere else.
Replace `:572` first sentence with the development line's own figures, from the same build hooks as the hero (`generated/releaseInventory.json`: `tutorials.regressionChecks` 681, `tutorials.runnableCases` 708):
```
On the development line, 681 of 708 runnable cases ship an `expected` file of
reference results; the rest are sweeps, deliberate refusal cases and composite
sub-sectors, which are still run and still guarded against NaN and inf.
```
Also "golden-master file" and "Golden" (`:568`) are house jargon: say "reference results" on first use.

### F8 (S2) Verification is told three times, with three different lists of verdicts
Where: plant verdicts `:459-463` ("three verdicts": converged, material and elements, energy); outside references `:471-477` (inside the plant section, though only none of the three concerns the plant); glass-box scoreboard `:563-575` (aria-label "The four verdicts of a run": convergence, balances, golden, provenance, of which two are not verdicts of a run).
Replace: move the block `:471-477` ("Where it is held to an outside reference.") out of `#plant` and into `#glass-box`, directly after the scoreboard, so the section reads: what a run tells you, how the suite holds it, where it meets the outside world, the caution. Retitle the scoreboard label `Four different questions, four different answers` and the `h3` at `:563`, "Every credible claim needs a check beside it.", to `Converged, conserved, unchanged, validated: four different questions.`

### F9 (S2) "Cases" is a section of five cards that lead nowhere
Where: `#workflows`, `index.html:661-677`.
Wrong: five descriptions of cases, none linked; the only action is "Browse all tutorials in Choupo" to the bare app. The H2 "Learn with cases that expose the engineering decision." is the second H2 beginning with "Learn" and repeats the capabilities section above it in other words.
Replace: delete the section and give its five subjects to the capability cards as their `Open an example` links (F3). Candidates that exist on main (the choice is the owner's): `steady/crystallisation/crystalliser02_msmpr`, `batch/reactor/batch06_adaptive_runaway`, `batch/adsorber/batch13_breakthrough_co2`, `plant/swro01_campoDalias`, `steady/electrodialysis/ed01_nacl_desalination`. This removes about 965 px and one redundancy.

### F10 (S2) The Learn section opens with a pronoun and never defines EduTool
Where: `index.html:491-493`.
Wrong: eyebrow "EduTools", then the lede begins "None of them needs a case open first." The antecedent is a coined word in 12 px capitals. The lede's second sentence lists four kinds of provenance before the reader has seen one tool.
Replace `:493` with:
```
An EduTool is an interactive lesson on one method: you move the inputs and see
the method's answer beside the engine's. Nothing to set up. Most run Choupo's
engine in your browser; every result says where its number comes from.
```
Also: the three "Or start from a question" picks (`site/featuredTools.txt`: Claus allotropes, property-record consistency, control-valve authority) are all upper-year or specialist. Put one first-year question among them so a second-year student recognises something.

### F11 (S2) The Data headline promises trust and the lede withdraws it
Where: `#catalogue`, `index.html:587-588`.
Wrong: "Property data you can trace and trust." "Trust" is a claim the page cannot back and the rest of the site refuses to make. The lede then says "The catalogue is small on purpose: most pairs you need will be missing, and that is normal", directly above "2,590 mixture-parameter records". Small and 2,590 collide; "that is normal" sounds resigned.
Replace:
```
h2:   Property data that says where it came from.
lede: Every record is one of three things and says which: a measured value, a
      parameter regressed from measured data, or an estimate labelled as one.
      Each carries its source, and a run prints which record it used. The
      catalogue is curated, not exhaustive: when a pair is missing, Choupo says
      so and fits it from the data you bring.
```

### F12 (S3) Teach: strong content, one ambiguity
Where: door `:419`, section `:524-525`.
"one per course" in the door reads as "one activity for your whole course". Replace door text with `A ready 15 to 30 minute activity for tomorrow's class.` The five card titles are the best headlines on the page; keep them (section 4).

### F13 (S3) AI section: the instruction precedes its object
Where: injected from `docs/ai/prompts.md` (live lines 612-632).
"Paste this once, then write your task below it." comes before the reader has seen what "this" is, and the note under the button, "My task is written below, in plain words: the product, the route, the numbers I have.", switches to first person without saying it is a template line.
Replace lede: `Copy the prompt below into your own AI assistant, then write your task under it. The assistant reads Choupo's instructions and prepares the case as a .zip; you open it in the app (File, Open Case from .zip), run it, and go back with what you saw.`
Replace note: `Under it, write your task in plain words: the product, the route, the numbers you have.`

### F14 (S3) Docs and About headlines say nothing
Where: `:808` "From first case to property architecture."; `:838` "Independent and centrally maintained."
Replace: `Guides, model catalogue, releases and how to cite.` and `Who makes Choupo, and how to tell us it is wrong.`
Also `:812` says "Property Guide" and `:841` "Properties Guide": one name.

### F15 (S3) Small wording
- `:684` "works everywhere" -> "works in any current desktop or tablet browser" (the same section says phones are not recommended, `:792`).
- `:545` "A model is not merely a name in a dropdown" is the only sentence on the page that talks about other software; `The run tells you which correlation was selected, where its parameters came from and whether the numerical problem closed.` stands alone.
- `:7` title "Open Source", `:828` citation "Open-source", `:16` og:title: one spelling. `:17` og:description omits "in your browser", the fact most likely to earn a click from a shared link.
- `:416` "No case to open first." and `:493` "needs a case open first" assume the visitor knows what a case is. "Nothing to set up."
- Link behaviour differs by section: the hero, plant and data buttons reuse one tab (`target="choupo-app"`), the Learn and Teach links (build output) use `_blank`, so each lesson opens another copy of the app. Use `choupo-app` everywhere.

## 3. Claims and links: the evidence

### Checked and correct
| claim on the page | evidence |
|---|---|
| 112 EduTools | `generated/methodTools.json` on main: `liveTools` 112 |
| 708 runnable cases, 61 unit operations | `generated/releaseInventory.json` on main: `tutorials.runnableCases` 708, `engine.unitOperations` 61; BRAIN.md FACTS on main agrees (708) |
| 656 components, 250 aqueous species, 2,590 mixture-parameter records | same file: 656, 250, `totals.mixtureParameterRecords` 2590 |
| "383 of 393" in Choupo-2608, released 2026-09-02 | live `/releases/v2608.json`: `regressionChecks` 383, `runnableCases` 393 |
| acetone 27.41 vs 32.25 kmol/h, recycle 0.504 vs 0.650, reactor 57.84 vs 57.83 | `tutorials/plant/acetonePlant/README.md:23-28` (table) and `expected:9` (0.0076151 kmol/s x 3600 = 27.41) |
| 11.2 kW open, 0.23 % | `expected:176` residual 11.18 kW, `:200` denominator 4800.3 kW: 0.233 % |
| Klemola: both key purities within 1 % | `column14_klemola_c4_splitter/expected`: two `anchor` rows at 1e-2 |
| Hamer and Wu 0.11 to 0.65 %, LiCl 2.93 % not counted | `pitzer_gamma_hamer_wu/expected`: NaCl 0.1117, KCl 0.1340, KBr 0.2280, LiCl consistency row 2.929 (HCl, NaOH rows not read; upper bound taken from BRAIN.md) |
| NanoFiltran 35 of 35, bands 1e-6 to 5e-4 | `nanofiltran_geraldesAlves2008/expected`: 35 `anchor` rows before PART B |
| the flash trace is real | ran `flash01_benzene_toluene` in a scratch copy: iterations 0.50000000 / 0.30001863 / 0.30398070 / 0.30398357, residuals 3.76e-02 ... 2.95e-13, K 1.6514 / 0.6735: identical |
| "sets no cookies and runs no visitor analytics" | `site/analytics.conf` holds only comments; no counter script in the live HTML |
| authorship paragraph | matches `AUTHORS` |

### To correct or watch
1. **Local checkout's BRAIN.md says 735 runnable cases / 102 lesson files; main says 708 / 98.** The page agrees with main. Not a page defect, but the working tree at `/home/user/choupo` is not at main.
2. **The privacy sentence (`:855`) is typed, the analytics switch is a config file.** The day `site/analytics.conf` receives a code, the build injects a counter and the footer still says "runs no visitor analytics". The sentence should be written by the same build step.
3. **"35 of 35 ... a verification, not a measurement" under-reports the case.** The same `expected` file has 20 further `anchor` rows in PART B against Bowen and Mohammad's measured CA30 rejections (bands 0.02 to 0.25). Membranes are the stated differentiator; if those rows are judged fit to show, a measured membrane anchor is worth more on this page than a code-to-code one. Not verified beyond the row count.
4. **"offline-capable launcher" (`:800`)**: `site/sw.js` exists; offline use was not tested. Unverified.
5. **"File, Complete 0/" in the prompt**: `gui/src/ui/CompleteZeroDialog.tsx:29` says File menu; `gui/src/case/completeZero.ts:159` says "Case > Complete 0/". One of the two is stale; the page is right only if the first is.
6. **"Every record in the catalogue is one of three things and says which" (`:588`)**: not checked record by record; no gate was looked for. Unverified.
7. Teach card figures (5.35 K, 0.0706 K, 0.3895 K) found in `fourWaysMixtureLesson.ts:123`; the other four cards' figures were not re-read.

### Links
All 9 in-page anchors resolve. All 28 site-relative targets return 200 live (`/app/` and its query forms, `/v2608/app/`, `/edutools/`, `/models/`, `/releases/`, four PDFs, manifest, icon, the three `/llm/*.md` files the prompt cites). GitHub: repository, README (`## Web GUI` anchor exists), LICENSE, `line_count.py`, acetone README, `v2608` CITATION and docs, releases: all 200 (two answered 503 once, 200 on retry).

No broken link found. Three could not be confirmed from the sandbox:
- `https://github.com/choupo-admin/choupo/issues/new/choose` and `/discussions` return 403 without a login; the API reports issues and discussions enabled. Note that `.github/ISSUE_TEMPLATE/` holds a single template, `assistant-feedback.md`, so "Report a problem" lands on a chooser whose only entry is about assistant feedback.
- The LinkedIn link (`:841`) returns 999 (bot wall). Its URL carries a raw "í"; write it percent-encoded (`v%C3%ADtor-geraldes-4625b8a`).

## 4. What is good and must be kept

- **"The process simulator that shows its work."** The right slogan; promote it (F2), never replace it.
- **The honesty.** "A passing golden proves an answer has not moved, never that it is right." "most cases are compared with nothing outside Choupo." "Code against code ... a verification, not a measurement." The two minor keys that miss by 44 % and 54 %. No other simulator's page says such things, and they are the differentiator made visible. Reorder them (F4, F8); do not soften them.
- **The four doors above the fold**, each one verb and one sentence.
- **The Teach cards.** A question as title, "Students do (20 min)", "They should see" with the number. A lecturer can decide in thirty seconds. This is the best-written section.
- **The real solver trace** (`:548-561`): it is the glass box in fifteen lines, and it matches the engine digit for digit.
- **Numbers written by the build, not typed**, with a build that removes a figure it cannot count.
- **The three verdicts kept apart** (converged / material / energy) and the caution at `:574`.
- **The contribution policy and the footer**: plain about what is accepted, the trademark, the warranty and privacy.
- **The Run section's folded per-OS details**: complete, and out of the way.

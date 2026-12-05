# C535 Drying pilot: the owner's pack (slice S8)

Date: 2026-12-05.  Design: `docs/design/c535-drying-pilot.md` sections 6.1, 6.3, 6.4.
The pilot is the Drying family in the new format: five chapters, Start, Chart,
Curve, Choose, Diagnose.  The owner judges it in the browser first; students
come only after the owner's yes.  Portuguese copies for printing:
`checklist-pt.md` (owner) and `student-sheet-pt.md` (students).

The site publishes only what is integrated into `main`.  Until the branch
`claude/choupo-simulator-new-session-s494v2` is integrated, open the pilot on
the laptop with `bin/runGui` on that branch: the base URL is then
`http://127.0.0.1:5173/` and every path below is written after it (`/app/` on
the site becomes `/` locally).  Once integrated, the published site serves it
at `https://www.choupo.org/app/`.  Tick a box when the item holds; write a
line when it does not.

## The five chapters

| chapter | tool id | URL |
|---|---|---|
| Start | `which-towel-dries-first` | `/app/?workspace=methods&tool=which-towel-dries-first` |
| Chart | `psychro` | `/app/?workspace=methods&tool=psychro` |
| Curve | `drying` | `/app/?workspace=methods&tool=drying` |
| Choose | `dryer-selection` | `/app/?workspace=methods&tool=dryer-selection` |
| Diagnose | `why-did-it-not-dry` | `/app/?workspace=methods&tool=why-did-it-not-dry` |

The family opens at its first chapter with `/app/?workspace=methods&family=drying`.

## 1. Browser checklist (design 6.1)

- [ ] 1. Home `/app/?workspace=methods`: the Drying card opens Start; the "Start from the beginning" door is there and opens the same chapter.  Do you keep the door?
- [ ] 2. Start (`tool=which-towel-dries-first`), at 1280 px and at 390 px: nothing from the engine shows before both predictions are committed; the lead gives away nothing.
- [ ] 3. Start: the two curves arrive; "You said / the engine shows" is right for both predictions.
- [ ] 4. Start: moving the slider re-runs both curves; the live marks say "updating..." and then the new values; the decision's stored table does not move and says why.
- [ ] 5. Start: Y is first named in "What the air carried away"; the arithmetic unfolds and adds up by hand.
- [ ] 6. Start: a deliberately wrong answer gives a hint pointing at a place on the page, shows no answer, allows a second try; the second wrong answer reveals as before.
- [ ] 7. Start: the decision asks for the right room, then the justification.  Does it make you name the numbers?
- [ ] 8. Chart (`tool=psychro`), Curve (`tool=drying`), Choose (`tool=dryer-selection`), Diagnose (`tool=why-did-it-not-dry`): each starts with a prediction; its lead gives no number; the anchor tags read as one rhythm across the five; `diagnose` shows only on Chart (altitude), Curve (sizing on R_c) and Diagnose.
- [ ] 9. On any Drying page open "what the origins mean" (above the page): the four meanings are unchanged.  Then open any non-Drying page (for example `/app/?workspace=methods&tool=merkel`): it is exactly as before (the kind words).
- [ ] 10. The old Drying at `/v2612/app/?workspace=methods&tool=psychro` (section 2 below): is it the page you remember?

## 2. The old Drying, frozen (design 6.3)

The release Choupo-2612 is frozen from its tag at `/v2612/app/`.  Opened on
2026-12-05 with headless Chromium (virtual-time budget 20 s, DOM dumped) against
`https://www.choupo.org`; the HTTP status of each URL read by curl (follows redirects).

| old link | HTTP | `<title>` | what rendered (text read from the DOM) |
|---|---|---|---|
| `/v2612/app/?workspace=methods&tool=psychro` | 200 | `Choupo` | "Psychrometric chart" present, Drying chapter page |
| `/v2612/app/?workspace=methods&tool=drying` | 200 | `Choupo` | "Drying curve" present |
| `/v2612/app/?workspace=methods&tool=dryer-selection` | 200 | `Choupo` | header "Tool: Which dryer for which product", Drying chapter bar |
| `/v2612/app/?workspace=methods&tool=why-did-it-not-dry` | 200 | `Choupo` | "Why did it not dry" present |

The title is the same on all four (the app is one page; the tool shows in the
body, not the title).  "Rendered" here means the text above was found in the
DOM; no screenshot was looked at, so item 10 stays the owner's to judge.

## 3. Student protocol (design 6.4), after the owner's yes

* The owner chooses 6-8 students.  Each works ALONE, with one URL and the sheet
  `student-sheet-pt.md`.  New arm: `/app/?workspace=methods&tool=which-towel-dries-first`.
  Old arm: `/v2612/app/?workspace=methods&tool=psychro`.
* The old-versus-new comparison is the owner's choice: all new, or half and half
  (the same unseen problem for both).
* There is no telemetry: the page sends nothing.  What is recorded is only what
  the student writes on the sheet: the prediction before and what the engine
  showed, the minutes per chapter, where understanding stopped, the two decisions
  with their justification, and the answer to "what does 'computed now by Choupo'
  mean next to a number?".
* After the five chapters the student solves the unseen final problem (on the
  sheet) with no help, no page open.
* The measure: how many of the students solve it AND justify it unaided (the
  teacher's key is at the end of the sheet).  Secondary: the minutes per chapter
  and the places where understanding stopped.
* The owner reads the sheets.  Only then does another family move.

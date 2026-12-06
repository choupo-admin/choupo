# Six simulated students on the published EduTools (2026-12-06)

> **STATUS.**  Evidence for a decision, not a decision.  Asked by the owner on
> 2026-12-06 after he opened the published site: "the organisation became more
> confusing and the colours that gave the page life were lost".  The students
> are language-model agents playing a role, not students: what they report is
> an indication to be checked, and every row below says whether the architect
> checked it on a screenshot of his own.  Nothing in the site was changed by
> this note.

## Method

* Two versions of the same pages, both on the published site: **A** =
  `/v2612/app/` (the release frozen on 2026-12-02), **B** = `/app/` (main on
  2026-12-06, with the three new families and the Drying pilot of lote 3).
  The students were not told which is newer, nor what the owner had said.
* Each student drove a real browser (Chromium through a small step-by-step
  tool, desk 1366x800 or a phone), looked at its screenshots and read the
  pages; none saw the repository.  About 20 to 50 browser calls each.
* s1, s2: a second-year who never studied drying, on a phone, told to learn
  drying in the site's order and then solve the pack's unseen problem
  (`student-sheet-pt.md`); s1 on B, s2 on A.
* s3, s4: a third-year with five look-ups from the entry page (pinch, cooling
  tower, pump and line, absorber stages, drying curve), then using two of the
  pages; s3 on B, s4 on A.
* s5, s6: a student shown both versions and asked which she would rather
  study from and exactly what differs; s5 on a desk (A first), s6 on a phone
  (B first).
* The architect's own measurement: the 18 pages moved to the skeleton, walked
  screen by screen in A and in B (after answering B's predictions), and the
  share of clearly coloured pixels of the reading area counted per screen.

## What came back

| # | finding | who | checked by the architect |
|---|---|---|---|
| 1 | On B's entry page a family is ONE card, filed under the section of its first chapter, with its pages as one-word links.  Pinch and the cooling tower are the links "Pinch" and "Tower" of a card named "Heat" under Thermodynamics; "Heat transfer & energy" went from 5 cards to 2, "Hydraulics & control" from 12 to 8, "Separations" from 13 to 10. | s3, s5, s6 | yes: searching "pinch" in A shows the card "Pinch composite curves" under Heat transfer & energy; in B it shows "Heat" under Thermodynamics (`collapseFamilies`, EduToolsHome.tsx:59) |
| 2 | The five look-ups cost 13 browser calls in A (2, 3, 3, 2, 3) and 16 in B (3, 2, 3, 6, 2); the absorber went from 2 to 6. | s4, s3 | not re-run; one student each |
| 3 | The entry page's numbers do not agree: "118 tools" counts pages, the section tiles count cards (they add to 86); a search says "12 of 118 tools" and shows 5 cards.  A already had it (116 against 96). | s3, s4 | yes, both sums |
| 4 | Two kinds of card (a page, a family) with nothing saying which is which; a search puts family cards first and never the page asked for.  A already had it for its five families (Distillation first on almost every search). | s3, s4 | seen on the "pinch" search of both |
| 5 | "Start from the beginning" does not say what it starts. | s1, s5 | the link is there; its wording read |
| 6 | The two students who compared preferred B's PAGES (organisation 4 against 3, look 4 against 3, both students): the family's tab strip, the "In ten minutes" box, the labels QUESTION / YOUR TURN. | s5, s6 | not a fact to check; two opinions |
| 7 | On B a Drying page opens almost EMPTY: a question, a greyed "Commit my prediction", "This part draws once the prediction is committed", then Limits.  No plot, no coloured chip, "Chapters (4)" where A says 22. | s1, s3, s5 | yes: the Curve page before answering holds 8.6 thousand characters of text against A's 37 thousand, and no figure |
| 8 | On a phone B's fixed top (header, family tabs, caption, origins) takes about 35 % of the screen on the pages that gained a family strip, against about 22 % in A. | s6 | consistent with the architect's own phone screenshots of B; A's pump page not measured by him |
| 9 | Both versions: a wall of text before anything happens; the controls far above the plot they move; the psychrometric chart unreadable on a phone; the orange engine-caveats banner unexplained. | s1, s2, s3, s4 | the banner yes (18, 12, 38 caveats on Curve, Choose, Diagnose); the others not re-checked |
| 10 | Both novices solved the unseen problem, (a) 0.5 h, (b) no, the floor 0.08 is above 0.05, (c) change the air; both gave the site 3 of 5, as did both third-years. | s1 (B), s2 (A) | answers read; one student per version, so no difference can be claimed |

Not counted as site defects: a tooltip "stuck" on two screenshots and a link
that "opened the wrong page" twice are most likely the browser tool's own
(it leaves the mouse over the page and clicks the first text match).

## Colour, measured

Share of the reading area that is clearly coloured, mean over the page, A
against B (B after its predictions are answered): no page lost colour.  It
rose on compression (0.33 to 0.74 %), compressor-choice (0.28 to 0.66 %),
letdown (0.31 to 0.72 %) and merkel (0.10 to 0.48 %), and stayed within 0.1 on
the rest; the Curve page's six coloured KPI chips and its two-colour plot are
in both.  `utilities-heat-quality` has no page in A (the release predates it),
so it cannot be compared this way; its source shows no coloured element before
or after the 2026-12-05 change.

Where colour IS lost is finding 7: before the prediction is answered a Drying
page shows none of it, and finding 1: the entry page shows fewer coloured cards
because fourteen pages became links inside three family cards.

## What the evidence supports

1. The entry page should show each page under its own name in its own section
   again (a family can still tie them together), search should return the page
   asked for, and the counts should count one thing.
2. A page that waits for a prediction should not look empty: what is hidden is
   the answer, not the page.
3. The pages themselves (tabs, lead, labels) were preferred as they are now.

Raw material (screenshots, the six reports, the sweep) lived in the session's
scratch folder and is not kept in the repository.

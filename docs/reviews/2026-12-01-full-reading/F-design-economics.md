# Review F: "Process design & economics" shelf, unshelved tools, EduTools home

Reviewer F, 2026-12-01, origin/main.  Read-only.  Working files in this folder
(registry.ts, tools.json, src/, png/).

## 1. Scope

Read:
- `gui/src/ui/methods/registry.ts` (whole METHOD_DISCIPLINES, METHOD_PATHS,
  METHOD_FAMILIES, every METHOD_TOOLS entry parsed by script: 112 entries).
- EduTools home: `EduToolsHome.tsx`, `homeFilter.ts`; rendered live
  (`png/HOME.png`, `png/HOME.txt`).  `generated/methodTools.json` and
  `site/edutools.html` checked against the registry.
- The 16 tools on "Process design & economics": front-end-loading,
  plant-layout, gmp-layout, materials, route-screening, sines-pta, ip-strategy,
  tree-of-chemistry, patent-expiry, economics-errors, demand-forecast,
  plant-cost, plant-running-cost, site-process-price, campaign-plan,
  calculated-to-bought.  All 16 rendered live at 1366x768 (`png/<id>.png/.txt`):
  every one loads with no page error and no console error.
- Read closely, numbers recomputed: `plantCostMath.ts` (Lang factors, the
  factored estimate, the bare-module route, working capital, loan schedule,
  the Asgharian Table 3 example) and its 15 engine citations;
  `plantRunMath.ts` (itemised cost, crew, Turton COM_d) and its 15 engine
  citations; `RouteScreeningTool.tsx` and `routeScreeningLesson.ts`
  (margins, atom economy, the gibbsC outlet, the references);
  `calculatedToBoughtMath.ts` plus the rendered line table and quiz;
  `campaignPlanLesson.ts` (quizzes, postDict and BatchPlanPass.H citations);
  `patentExpiryMath.ts` (sources and curves); `demandForecastMath.ts`
  (regression, t-distribution); `frontEndLoading.ts` (AACE 18R-97 Table 1).

Not reached (read only by render text, no number checked): the long prose of
ip-strategy (1798-line lesson), materials (1010), sines-pta (894 + 689),
gmp-layout, plant-layout, tree-of-chemistry, economics-errors,
site-process-price.  The caveat lists behind the warning banners were not
opened.

Unshelved tools: NONE.  All 112 registry entries carry one of the eleven
disciplines; the ten shelves named in the brief plus "Process design &
economics" are exactly METHOD_DISCIPLINES (registry.ts:125-197).  The type
union MethodToolId (112 ids) and METHOD_TOOLS (112 entries) agree both ways;
methodTools.json lists the same 112 with the same disciplines.

## 2. Verdict

The economics shelf is numerically sound where checked: every engine
citation in plantCostMath and plantRunMath points at the line it claims, and
every number recomputed (Lang, Asgharian 4.17, the 6.26 M EUR / 18.4 % Turton
gap, atom economies, the gibbsC outlet, pipe bores, AACE bands) reproduces.
The defects are on the HOME page (counts that do not add up, a family that
moves two Separations tools onto Heat transfer) and in small text-vs-code
mismatches; no S1 found in what was read.

## 3. Findings

### S1
None found in the material read.

### S2

**F-1. Home: the count line says "112 tools" but the page shows 99 cards; the
tiles sum to 99.**
- Where: `gui/src/ui/methods/EduToolsHome.tsx:141-142` (count line uses
  `live.length`, every member of every family) against `:119`
  (`homeTiles(shelf, kept)`, families collapsed by `collapseFamilies`).
- Evidence: render `png/HOME.png`: "112 tools"; tiles 2+2+12+10+13+5+13+12+16+5+9
  = 99.  112 - (4-1) - (6-1) - (6-1) = 99 (the drying, adsorption and
  distillation families, registry.ts:324-362).
- Correction: count what is shown, or say both: e.g.
  `` `${shelf.length} entries (${live.length} tools; families of chapters count once)` ``,
  and under a query count kept entries the same way the tiles do (see F-3).

**F-2. Home: the Drying family is filed under "Heat transfer & energy", so two
tools registered on "Separations & phase equilibria" vanish from their shelf;
the Separations tile reads 13 for a shelf of 25 registered tools.**
- Where: `registry.ts:326` (family `drying`, first step `psychro`,
  discipline Heat transfer, registry.ts:1148) holds `dryer-selection`
  (registry.ts:1254, discipline Separations) and `why-did-it-not-dry`
  (registry.ts:1813, discipline Separations).  `EduToolsHome.tsx:57-62`
  keeps only the first step, so the family card lands on the first step's
  shelf.
- Evidence: `png/HOME.txt:323-341`: "Heat transfer & energy (5)" contains the
  Drying card with Choose and Diagnose; "Separations & phase equilibria (13)"
  has neither.  The site catalogue (`site/edutools.html`, fed by
  methodTools.json with per-tool discipline) files those two under
  Separations, so app and site disagree on where a dryer is chosen.
- Correction: give a family its own `discipline` field and hold every member
  to it (a check: all steps of a family share one discipline), or move
  dryer-selection and why-did-it-not-dry to "Heat transfer & energy" in the
  registry so the registry, the site and the home agree.

**F-3. calculated-to-bought: the text says the suction line is "not read
here", but the table shows it with the window arithmetic applied.**
- Where: `CalculatedToBoughtTool.tsx:334` and `calculatedToBoughtLesson.ts:132`
  ("The suction line is sized on a different rule than a window, and the page
  reads the window's lines only") against `calculatedToBoughtMath.ts:152`,
  which keeps every `sized` row, suction included.
- Evidence: render `png/calculated-to-bought.txt:815` and following: row
  "feed liquidSuction 5.00, 40  128.2  1.84  2.66  106.6  44.6 %": a
  "smallest bore the ceiling allows" and an "extra flow area" are printed for
  the line the text says follows another rule.
- Correction: in `readLines` add `if (service === "liquidSuction") continue;`
  (or print the row with "—" in the two page-arithmetic columns and a note
  "sized on NPSH, not a window"), so text and table agree.

### S3

**F-4. Home: under a query the count line and the tiles count different
things.**  `EduToolsHome.tsx:112` counts member tools (`keptTool`), the tiles
count collapsed family cards (`kept`, :106-110).  A query matching one
chapter of a family reports "1 of 112 tools" while the tile adds 1 card that
holds up to 6 tools.  Correction: count kept cards for both (or label the line
"chapters").

**F-5. campaign-plan, chapter 7: "donepezil02 in the engine half is 928.2 h
and 2127 h either way."**  `campaignPlanLesson.ts:195`.  Two numbers with no
name: a student cannot tell which is the cleaning total and which is the
year.  Correction: "in donepezil02 (the engine half) the cleans total 928.2 h
and the year 2127 h, in either order" (with the labels the engine prints;
verify which is which against the run).

**F-6. plant-running-cost: the `taxable` engine fact under-describes its own
cited line.**  `plantRunMath.ts:89` says "taxable income is revenue less cost
of manufacture less depreciation"; the cited line
`src/postProcessing/EconomicsPass.cpp:1958` is
`revenueAt(t) - comAt(t) - royaltyAt(t) - startupAt(t) - d_t`.  Correction:
"revenue less cost of manufacture, royalty, start-up cost and depreciation".

**F-7. Two teaching pages open on an unexplained warning banner.**  Render:
route-screening "The engine flagged 12 caveats (12 about a model used outside
its validity)"; calculated-to-bought "26 caveats (17 about a model used
outside its validity)" (`png/route-screening.txt:21`,
`png/calculated-to-bought.png`).  Neither lesson says which model or why it is
acceptable for the lesson.  The caveats themselves were not opened (not
judged).  Correction: one sentence in each lesson naming the caveat family
and why the result still stands, or fix the witness so the banner is quiet.

## 4. Patterns

- Family collapse vs per-tool discipline: one home count (112) and one
  shelf (Separations 25 -> 13) disagree with what is drawn (2 places on the
  home, plus site vs app).
- Text that describes what the page reads, and code that reads more (1:
  calculated-to-bought suction row).
- Engine-fact `says` strings that paraphrase the cited line narrower than it
  is (1 found of 30 checked; all 30 line numbers are correct).
- Caveat banners on lesson witnesses, unaddressed in the lesson (2 of 16
  pages).

Checked and correct (no finding): Lang 3.10/3.63/4.74 (Lang 1948);
Asgharian Table 3 sum 0.88687 -> 0.887, x 4.7 = 4.168 -> 4.17; Turton
COM_d gap 40.23 - 33.96 = 6.26 M EUR, 18.4 % (recomputed with plantStart);
1960 h = 49 x 40, 8760/1960 = 4.47; route A margin 0.40 - (28.010 x 0.15 +
4.032 x 2.00)/32.042 = 0.017; atom economy B 32.042/50.058 = 64 %; gibbsC
outlet 0.5/0.333/0.167 from 2 CH4 + O2 with a quarter burnt; NPS 3/4/5/20
sch 40 bores 77.9/102.3/128.2/477.8 mm; driver quiz 1.1 x 450 = 495 -> 500 kW;
campaign quiz 10 156/410.4 -> 25 lots, 3 900/3 840 = 101.6 %; AACE 18R-97
Table 1 classes 5-3; Trost 1991, Butters 2006, Douglas 1988 citations;
FDA 2019 generic-price figures; Tesoro Anacortes 2 April 2010, seven killed;
all 15 + 15 EconomicsPass/CostingModel/Turton line citations; the
apalutamide01 postDict:112/113/170/178 and BatchPlanPass.H citations.

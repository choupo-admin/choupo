Superseded in part on 2026-12-23 (C1047): the engineering-family chapter was withdrawn and model choice is by track; see BACKLOG C1047.

# C704 -- EduTools section "Electrolyte models: which model, where, and how wrong"

Design, 2026-12-14.  Request: Vítor, 2026-12-13, through the Main session
(SESSIONS.md, notes "Main -> EduTools" of 12-13, 12-14 16:35 and 18:48).
Built on `main` at lote 31 (7544926e90).  Every number below was measured
on 2026-12-14 with the primary binary `build/linux64Gcc/choupoProps`
(commit 09b85bd10b in the run's citation block) on scratch cases whose
dictionaries are given in section 9, or is a row of a shipped `expected`
file, named.  Nothing is taken from a paper that is not in the tree.

## 1. Decisions

D1. **A sub-node, not a longer page.**  A new node
`electrolyte-model-choice` ("Electrolyte activity models") inside
`electrolyte-solutions` in `gui/src/ui/methods/curriculumTree.ts`
(line 224), holding five chapters read as one sequence (the tree is
recursive; a node with two or more published chapters gets the chapter
bar).  `bjerrum`, `salt-mixing` and `sour-water` stay direct children of
`electrolyte-solutions`, in their present order around the new node.

D2. **The existing tool `electrolyte-models` is chapter 1 and is not
rewritten.**  It already holds the Debye-Hückel limit, Davies, Pitzer,
eNRTL, the 25 °C comparison against the measured tables, the osmotic
pressure, the selection by composition and the pair records.  It keeps its
id, URL and anchors (`chapters.ts:1675`).  Three edits only (slice S5):
its limit "Temperature" shrinks to two sentences and points to chapter 4
(the counts move there, with the counting test); its section "Selection by
the composition of the solution" gains one sentence pointing to chapter 5;
its tree label becomes "Equations and the 25 °C tables".  No Bromley or
Meissner curve is added to it: the engineering family has its own chapter.

D3. **Four new tools**, one per question, each a `LessonDocument` page on
the C535 skeleton with a ten-minute `lead`:

| # | tool id | tree label | the question |
|---|---|---|---|
| 1 | `electrolyte-models` (exists) | Equations and the 25 °C tables | what each model adds to the limiting law |
| 2 | `electrolyte-engineering` | Engineering family | one parameter per salt: how far does it go |
| 3 | `electrolyte-parameter-sets` | Parameter sets and solubility | why coefficients, ion pairs and K_sp are one set |
| 4 | `electrolyte-temperature` | Temperature | where a model's temperature dependence comes from |
| 5 | `electrolyte-side-by-side` | Two models side by side | how wrong: the disagreement as an error bar, and its limit |

D4. **Every curve is a live engine run** (`choupoProps` in the browser,
the path `ElectrolyteModelsTool.tsx` already uses), built by ONE shared
case-builder module.  The operations needed all exist and were run:
`ionActivity` with `model pitzerHMW | bromley | meissner` at any `temperature`
(`src/propertyOps/AqueousIonActivity.H:28-58`), `speciate` with
`equilibrate { minerals (...); }` and with `compareWith bromley;`
(`src/thermo/electrolyte/SideBySide.cpp`), and case-carried records with
`variationOf` for the "before" states of chapter 3.  The page does three
kinds of declared arithmetic, each marked "page": a solubility as
total minus precipitated amount, a per-cent difference between two engine
values, and a maximum over a grid.

D5. **The lesson is stated once, in chapter 4, and shown by measurement:**
the precise model is precise where its data are.  The run that carries it:
KCl against the measured activity coefficients of Snipes, Manly and Ensor
(1975, Table V; the datasets of `bromley_kcl_temperature_anchor`), all
three models on the same three molalities:

| T | Pitzer-HMW | Bromley | Meissner |  (gamma AAD, %, 3 points each)
|---|---|---|---|
| 40 °C | 0.63 | 1.96 | 1.05 |
| 60 °C | 2.67 | 2.96 | 2.69 |
| 80 °C | 5.65 | 2.87 | 1.90 |

At 25 °C Pitzer is the best of the three; at 80 °C it is the worst, because
the K-Cl record carries linear slopes taken at 25 °C
(`data/standards/parameters/Pitzer/pairs/K-Cl.dat`, `tCorrelationForm
linearSlopes`).  The name of the model predicted nothing; the temperature
reach of its data did.

D6. **Helgeson B-dot / HKF is named, not shown.**  The engine does not have
it: `grep -rni "b-dot\|bdot\|HKF\|Helgeson" src` returns nothing, and the
activity registry holds `davies`, `pitzerHMW`, `edwardsPitzer`, `bromley`,
`meissner` (`src/thermo/electrolyte/AqueousActivity.cpp:222-239`).  It gets
one limit paragraph in chapter 4 ("above 100-150 °C at moderate molality a
third family exists; not in the engine; backlog C698 S6") and no curve, no
equation, no number.

D7. **No number from a paper the cloud cannot read.**  The content plan's
Pabalan and Pitzer (1987), Hingerl (2014) and Thomsen 150 °C evidence is
NOT in the tree; the pages do not quote it.  The same point (no model
extrapolates in concentration; the solid's standard state carries the
temperature) is made with engine runs (chapters 4 and 5).  If Main lands
those sources as transcribed datasets, they become anchors later (R6).

D8. **Two findings in the engine block parts of two chapters** (section 7,
R1 and R2).  The slices are ordered so that nothing waits: the blocked
figure of each chapter is a named sub-step that is built only when Main
answers.

## 2. What the measurements say (the content, in numbers)

All at 1 atm.  "P" = `pitzerHMW`, "B" = `bromley`, "M" = `meissner`,
through `ionActivity`; difference = 100 (x/P - 1), page arithmetic.

### 2.1 gamma(+-): the three families on one grid

P value, then B and M against it, per cent:

| salt | T | 0.5 m | 1 m | 2 m | 3 m | 6 m |
|---|---|---|---|---|---|---|
| NaCl | 25 | 0.6812, -0.2, -1.2 | 0.6572, -0.2, -0.1 | 0.6686, +0.5, +1.8 | 0.7140, +0.9, +1.4 | 0.9908, -2.0, -7.1 |
| NaCl | 60 | 0.6722, -2.3, -1.8 | 0.6530, -3.7, -0.8 | 0.6728, -5.1, +1.4 | 0.7232, -5.8, +2.0 | 0.9775, -7.1, +1.4 |
| NaCl | 100 | 0.6446, -3.3, -2.4 | 0.6221, -5.0, -1.6 | 0.6352, -6.5, +0.6 | 0.6760, -6.7, +1.7 | 0.8664, -3.6, +5.8 |
| KCl | 25 | 0.6494, -0.0, -1.3 | 0.6043, -0.2, -0.7 | 0.5737, -0.2, +0.5 | 0.5698, -0.1, +0.6 | 0.6124, -0.3, -2.0 |
| KCl | 60 | 0.6460, -2.1, -1.3 | 0.6096, -3.7, -2.4 | 0.5938, -5.7, -4.4 | 0.6013, -6.7, -6.6 | 0.6540, -5.3, -11.5 |
| KCl | 100 | 0.6321, -4.1, +0.5 | 0.6037, -7.1, -2.2 | 0.6029, -10.8, -7.1 | 0.6223, -12.6, -11.5 | 0.6826, -8.5, -18.0 |
| CaCl2 | 25 | 0.4453, +2.0, +2.1 | 0.4985, +1.2, +11.4 | 0.8012, -3.2, +18.1 | 1.4771, -10.4, +17.2 | 12.416, -36.1, -33.6 |
| CaCl2 | 60 | 0.4080, +2.6, +9.2 | 0.4437, +4.0, +20.5 | 0.6840, +3.6, +28.5 | 1.2210, -0.4, +27.0 | 9.5055, -21.2, -28.9 |
| CaCl2 | 100 | 0.3531, +5.0, +23.2 | 0.3679, +10.3, +39.0 | 0.5352, +17.5, +51.0 | 0.9148, +20.2, +49.5 | 6.4499, +12.7, -16.5 |
| Na2SO4 | 25 | 0.2658, +3.3, -1.7 | 0.2013, +3.3, +3.1 | 0.1542, -3.9, +6.7 | 0.1383, -16.2, +3.2 | 0.1488, -56.2, -25.1 |
| Na2SO4 | 100 | 0.2722, -0.6, -3.5 | 0.2295, +1.6, -8.8 | 0.1938, +15.4, -13.9 | 0.1595, +50.5, -8.9 | 0.0404, +795, +184 |
| MgCl2 | 25 | 0.4756, +3.4, +4.1 | 0.5660, +2.5, +15.6 | 1.0544, -4.6, +23.9 | 2.3355, -16.9, +20.4 | 42.277, -60.1, -52.9 |
| MgCl2 | 100 | 0.3664, +6.3, +28.7 | 0.3938, +12.4, +51.0 | 0.5953, +24.3, +81.7 | 1.0222, +36.6, +107 | 5.9584, +95.5, +99.0 |

Cross-checks with shipped rows: CaCl2 1 m 25 °C +1.2 % =
`sbs_diffPct_Ca_Cl 1.21027` and 60 °C +4.0 % = `3.95930`, NaCl 1 m 60 °C
-3.7 % = `sbs_diffPct_Na_Cl -3.68627`
(`tutorials/props/electrolyte/pitzer_vs_bromley_side_by_side/expected`);
P at 1 m and 3 m, 25 °C, equals the single-salt Pitzer kernel's rows
(`pitzer01_nacl/expected` 0.6572, 0.7140; `pitzer02_cacl2/expected` 0.4985,
1.4771), so chapter 1 and chapters 2-5 show ONE value of the Pitzer
gamma (held by a test, section 6).

What the engine says about its own reach in these runs (read from the
result's structured notes, `category` validity / approximation):

* `[pair-span] Pitzer pair Ca-Cl: used at T = 333.15 K, ABOVE its declared
  validity span (278.15 318.15 K) by 15 K` -- same for Mg-Cl and Na-SO4;
  silent for Na-Cl and, see R2, for K-Cl.
* `[bromley] B(T) by Bromley's eq. (33) ... a correlation of ACTIVITY data,
  not calorimetry ... checked 0-100 C`.
* `[meissner] pair Na-Cl: I = 3.5 mol/kg is above this salt's maximum-I
  class a (3 mol/kg): an extrapolation`; classes b 4.5, c 9, d 15 mol/kg;
  `q(T) ... (stated 25-120 C)`; at 150 °C `T is OUTSIDE the stated 25-120 C`.

Reading for the page: (a) for the 1-1 chlorides to 100 °C the three agree
within about 7 % up to 3 m: the choice hardly matters; (b) for 2-1 salts
the families part at 2-3 m even at 25 °C and by tens of per cent at
100 °C, where Pitzer ITSELF is outside its span, so the disagreement is an
error bar on the answer, not the error of the engineering model; (c) at
6 m Na2SO4 (above its solubility at these temperatures) every model returns
a number and the three differ by factors: no model extrapolates in
concentration, and nothing in the number says so; only the engine's notes do.

### 2.2 Gypsum: one association, counted once (C697)

Solubility of gypsum at 25 °C, mol CaSO4 per kg water, `speciate` with
`equilibrate { minerals ( gypsum ); }` from totals Ca = SO4 = 0.2 mol/kg
(solubility = 0.2 - `n_gypsum`, page arithmetic):

| NaCl, mol/kg | 0 | 0.5 | 1 | 2 | 3 | 4 | 6 |
|---|---|---|---|---|---|---|---|
| A. pairs AND coefficients (records without `complexes`) | 0.02041 | 0.05198 | 0.07011 | 0.09212 | 0.10292 | 0.10739 | 0.10840 |
| B. coefficients alone, catalogue K (-4.55) | 0.01651 | 0.03806 | 0.04832 | 0.05849 | 0.06085 | 0.05886 | 0.04952 |
| C. the set as shipped: coefficients + their own K (-4.6006) | 0.01505 | 0.03549 | 0.04519 | 0.05484 | 0.05712 | 0.05530 | 0.04656 |
| Davies (catalogue K, all pairs) | 0.01527 | 0.03138 | 0.03248 | 0.02738 | 0.02077 | 0.01544 | 0.00973 |

A and B reproduce the table of Theory Guide `sec:pitzer-set-complexes`
(`docs/theoryGuide.tex:10758-10768`: 0.0204 ... 0.1084 and 0.0165 ...
0.0495); C is the 0.01505 of `docs/ai/capabilities/properties-models.md:24`.
The story has THREE states, not two: 0.0204 (double count) -> 0.0165
(counted once, constant from another set) -> 0.01505 (the constant fitted
with the coefficients).  Curve A never turns; B and C pass a maximum near
3 mol/kg NaCl; Davies agrees in pure water (0.01527) and is far off from
0.5 mol/kg on, where the engine prints `Davies activity at I = 0.58 mol/kg
-- beyond its ~0.5 mol/kg trust range`.

How A and B are run (verified, exit 0): the case carries
`constant/parameters/Pitzer/pairs/{Ca-SO4,Na-SO4,Ca-HSO4}.dat`, copies of
the catalogue records with `variationOf <name>; variationReason "...";` and
without the `complexes` line (A: the record is then "legacy" and its
complexes stay active, `SpeciationSolver.cpp:384`) or with `complexes ( );`
and without `solidPhases` (B).  State C is the catalogue untouched, where
the run prints `[chemistry] not activated, the association is in the
pitzerHMW pair coefficients ...: CaHSO4 (Ca-HSO4), CaSO4aq (Ca-SO4)` and
`SI_gypsum is on the constant fitted with the pitzerHMW Ca-SO4
coefficients: log K(25 C) -4.6006 (phase gypsumAppelo2015), not the
catalogue's -4.5500`.  The page shows those two lines as the engine's
own explanation.

The measured value ("about 0.015 mol/kg", and the measured curve in NaCl)
is NOT in the tree as data: the Theory Guide cites it in prose (Appelo 2015
Figs. A9, A10).  See R3.

### 2.3 Temperature from the solid's standard state

Gypsum and anhydrite allowed together, pure water, totals 0.05 mol/kg,
`pitzerHMW`:

| T, °C | 10 | 25 | 40 | 60 | 80 | 100 | 150 |
|---|---|---|---|---|---|---|---|
| stable solid | gypsum | gypsum | gypsum | anhydrite | anhydrite | anhydrite | anhydrite |
| solubility, mol/kg | 0.01444 | 0.01505 | 0.01490 | 0.01281 | 0.00774 | 0.00460 | 0.00127 |
| SI of the other solid | -0.543 | -0.349 | -0.174 | -0.039 | -0.232 | -0.413 | -0.833 |

In every one of these runs the engine prints `[pair-span] Pitzer pair
Ca-SO4: used at T = ..., its validity span (298.15 298.15 K) ... the record
carries no temperature dependence of its own, so beta0, beta1 and Cphi
stay at their 25 C values`.  The whole temperature behaviour of the table
(the flat maximum, the hydrate swap between 40 and 60 °C, the retrograde
branch) therefore comes from K(T) of the two solids (`analytic ( ... )` and
`dH` in `data/standards/components/gypsum.dat`, phases `gypsumAppelo2015`,
`anhydriteAppelo2015`), not from the activity model.  This is the page's
demonstration of "the extrapolation in T lives in the standard state".
The shipped case `tutorials/props/electrolyte/ksp_temperature` (SI of
calcite, gypsum, halite at 10-80 °C on a brackish water) is the tutorial
the chapter links to; Theory Guide `sec:ksp-two-layer`
(`docs/theoryGuide.tex:31789`) carries the Gibbs-Helmholtz argument and
the differential heat of solution.

### 2.4 What a model difference is worth in a unit

`tutorials/steady/membranes/membrane30_ro_ion_basis_{pitzer,bromley}`:
`kpi RO1 water_recovery` 0.447162967514 vs 0.446457798447 (44.716 vs
44.646 %); seven elements, the recovery difference (Bromley minus Pitzer,
points) is -0.055, -0.079, -0.084, -0.082, -0.077, -0.074, -0.071 along the
vessel, largest in magnitude at element 3 and then easing (`recovery_elem1..7`
rows of both `expected` files; element 5 is -0.0775, which rounds to -0.077;
corrected 2026-12-15, S5, the first draft said "grows from 0.05 to 0.07").  The
page reads the two `expected` files as raw text (as
`electrolyteModelsData.ts` reads records); it does not rerun the flowsheet.

## 3. Structure in the tree

```ts
{
  id: "electrolyte-solutions", title: "Electrolyte solutions", intro: "...",
  children: [
    { toWrite: "ionic-solutions", ... },
    { tool: "bjerrum", ... },
    {
      id: "electrolyte-model-choice", title: "Electrolyte activity models",
      intro: "Which model a solution needs, where each one holds, and how wrong it is outside: the equations, the engineering family, parameter sets, temperature, and two models side by side.",
      entry: "electrolyte-models",
      children: [
        { tool: "electrolyte-models",         label: "Equations and the 25 °C tables", why: "..." },
        { tool: "electrolyte-engineering",    label: "Engineering family",             why: "..." },
        { tool: "electrolyte-parameter-sets", label: "Parameter sets and solubility",  why: "..." },
        { tool: "electrolyte-temperature",    label: "Temperature",                    why: "..." },
        { tool: "electrolyte-side-by-side",   label: "Two models side by side",        why: "..." },
      ],
    },
    { tool: "salt-mixing", ... },
    { tool: "sour-water", ... },
  ],
}
```

`salt-mixing` stays outside the node (it is about fitting θ and ψ, a
different question) and is a `seeAlso` of chapter 3.  The builder checks
that a nested node inside a node that itself has chapters renders one
chapter bar (the inner one) for the five tools; if `familyOf` does not
support that, the finding goes to the coordinator before any page is
written (first acceptance item of S1).

## 4. Chapters

Common to chapters 2-5: impersonal text; sections named by the quantity;
each section ends with an "In the engine" note citing `file:line` held by
the citation test (the `EM_CITATIONS` mechanism); a Theory link per
section to the Theory Guide label named below; a Limits block; problems
with answers computed from the runs on screen.

### Chapter 2 -- `electrolyte-engineering`: Bromley and Meissner

Lead: a Pitzer record is four fitted numbers per pair and exists for the
pairs someone measured; Bromley has ONE (B), which can be built from two
ion contributions when no salt value exists; Meissner has one (q) and a
family of curves.  What that buys and what it costs.

Sections.
1. *One parameter per salt.*  Bromley's equation as implemented (Theory
   Guide `sec:bromley-engineering`); B from the pair record or from the ion
   values (eq. 14).  Figure: gamma(m) of the selected salt, Bromley beside
   Pitzer and the measured table, 0.1 m to the table's last row.  The run
   log line `[bromley] pair Ca-Cl: B = 0.0948 kg/mol, a FITTED salt value`
   (or the estimated mark) is shown under the figure.
2. *Meissner's reduced activity coefficient.*  Gamma = gamma^(1/z+z-), the
   q family (`sec:meissner-q`).  Figure: the same salt on the reduced
   scale, with the engine's q.
3. *Against the measured tables at 25 °C.*  Table: gamma AAD of each
   family per salt, each an engine diagnostic `gamma_AAD_pct` of an
   `ionActivity` run with a `validation { dataset ...; }` block on the
   tree's tables (`data/curation/electrolytes/<pair>/constant/experiments/`,
   already bundled by `electrolyteModelsData.ts`).  Expected from shipped
   rows: Meissner NaCl 2.098, CaCl2 9.156
   (`meissner_q_curves/expected`, `gamma_AAD_pct`); Bromley NaCl 0.566,
   KCl 0.110, CaCl2 1.536 (`bromley_gamma_hamer_wu/expected`).  The page prints what the
   run returns; the test compares the run with those rows.
4. *The band of the family.*  The 2-1 salts above 2 m (section 2.1: CaCl2
   3 m -10.4 % and +17.2 %, MgCl2 3 m -16.9 % and +20.4 %) and the maximum
   ionic strength class Meissner declares, shown as a shaded region read
   from the run's notes.
5. *Self-tests the engine runs.*  Gibbs-Duhem by finite difference, the
   identity rows (`dev_bromley_eq4`, `dev_bromley_eq5`,
   `dev_bromley_gibbsDuhem`, `dev_meissner_split`,
   `dev_meissner_gibbsDuhem`): what a logic check proves and what it does
   not (MinMax).

Interaction: salt (NaCl, KCl, CaCl2, Na2SO4, MgCl2; the five ran), family
(Bromley / Meissner / both), molality cursor.  T fixed at 25 °C here.

Limits: in-sample (Bromley's B values were fitted to 25 °C activity data
of the same salts); a pair without a record is ESTIMATED and the run says
so (`[meissner] pair Ca-SO4: ESTIMATED, q = 0`); single salt only.

### Chapter 3 -- `electrolyte-parameter-sets`: coefficients, ion pairs and K_sp

Lead: an attraction between Ca2+ and SO4 2- can be written as an ion pair
with a constant or as a virial coefficient; a parameter set chooses one,
and its solubility constants were fitted with that choice.  Mixing sets
counts the attraction twice.

Sections.
1. *Two ways to write one attraction.*  Ion pair + simple gamma, or full
   dissociation + beta2.  Theory link `sec:pitzer-set-complexes`.
2. *Gypsum in water, three states.*  The three runs A, B, C of section
   2.2 at NaCl = 0, as three bars with the engine's two `[chemistry]`
   sentences under bar C.  Figure 2: the three curves against NaCl
   0-6 mol/kg; A does not turn.  Davies as a fourth, dashed, with its
   trust-range sentence.
3. *What a record declares.*  The `complexes ( );` and
   `solidPhases ( gypsumAppelo2015 anhydriteAppelo2015 );` lines of
   `data/standards/parameters/Pitzer/pairs/Ca-SO4.dat`, read from the file
   (raw glob) and printed; H-SO4 names HSO4, Ba-SO4 names BaSO4aq.
4. *One solid, one saturation index.*  `sameSolidAs gypsum;` in
   `data/standards/components/gypsum.dat`; which constant a run is on.
5. *Measured solubility* -- blocked on R3 (no dataset in the tree).
   Built without it: the section states that the shape test (a maximum
   near 3 mol/kg) is what the three curves are judged on, and names
   Theory Guide `sec:pitzer-set-complexes` for the measured points.

Interaction: NaCl molality cursor; switches for state A / B / C / Davies.

Limits: 25 °C; the anhydrite and other sulfates still carry constants from
the ion-pairing set (stated in `properties-models.md:24`); a sealed case
keeps its old copies until re-imported; the engineering family on gypsum
is not shown (R1).

### Chapter 4 -- `electrolyte-temperature`: where the temperature dependence comes from

Lead: ln gamma at T is ln gamma at 25 °C plus an integral of the excess
enthalpy (Gibbs-Helmholtz); ln K_sp at T is ln K_sp at 25 °C plus an
integral of the heat of solution.  A model reaches a temperature only as
far as someone measured those heats, whatever its name.

Sections.
1. *Gibbs-Helmholtz for the activity coefficient.*  d ln gamma / dT from
   L_phi; the linear-slope form and the series form
   (`sec:pitzer-temperature-forms`, `docs/theoryGuide.tex:31955`).
2. *What the catalogue carries.*  Counts generated from the tree: Pitzer
   pair records, those with slopes, those with a series, those with a
   declared validity span, by reading every file under
   `data/standards/parameters/Pitzer/pairs/` (the counting test of
   `gui/tests/electrolyteModels.test.ts:348` moves here and is extended;
   no count is typed in the lesson file).
3. *KCl at 40, 60 and 80 °C against measurement.*  The table of D5, live:
   nine `ionActivity` runs with the Snipes datasets carried in the page's
   case (read raw from
   `tutorials/props/electrolyte/bromley_kcl_temperature_anchor/constant/experiments/`).
   Figure: AAD of each family against T.  This is the chapter's anchor
   (one measured anchor for the family of pages).
4. *A pair outside its window.*  CaCl2 at a temperature the student sets:
   the engine's `[pair-span]` sentence appears when T leaves 5-45 °C; the
   Pitzer-Bromley difference grows from +1.2 % (25 °C) to +4.0 % (60 °C)
   to +10.3 % (100 °C) at 1 m.  NaCl beside it: no sentence, -3.7 % at
   60 °C.
5. *The solid carries the rest.*  The gypsum-anhydrite table of section
   2.3, live: solubility against T with the stable solid marked, and the
   engine's sentence that the Ca-SO4 coefficients stayed at 25 °C.
   Theory link `sec:ksp-two-layer`; tutorial link `ksp_temperature`.

Interaction: T slider 10-100 °C (steps of 5 or 10; every grid point of
section 2 ran, and Bromley's rule is "checked 0-100 C"); salt for section
4 (CaCl2, MgCl2, NaCl, KCl); molality 0.5-3 m.

Limits: the KCl anchor is three molalities per temperature; no measured
activity coefficient of a 2-1 salt away from 25 °C is in the tree, so in
section 4 neither family is "right"; above 100 °C: Meissner states
25-120 °C, Bromley is checked to 100 °C, and a third family (Helgeson's
B-dot with the HKF standard state) is the usual choice at moderate
molality; it is not in the engine (D6).

### Chapter 5 -- `electrolyte-side-by-side`: the disagreement as an error bar

Lead: when no measurement exists at the state of interest, run two
families built from different data and read their difference; it is a
lower bound on the uncertainty, never an upper one.

Sections.
1. *The table the engine prints.*  `compareWith bromley;` on `speciate`
   (Theory link `sec:electrolyte-side-by-side`): per pair above 1 % of I,
   gamma of each family, the difference, a_w of each; the 25 % warning;
   the temperature sentence.  Live on the three states of the shipped case
   and on a state the student sets.
2. *A map of the disagreement.*  For the chosen salt, |B - P| and |M - P|
   on the grid molality x temperature (section 2.1), drawn as curves
   against m at three temperatures, with the regions each engine note
   declares shaded.
3. *What it is worth in a unit.*  The RO twins, 44.716 vs 44.646 % (section
   2.4): a 4 % difference in gamma of the dominant pair moves the recovery
   by 0.07 points, because the membrane sees a_w and both families fit the
   water activity of NaCl closely (a_w rows `aw` and `sbs_aw_bromley` of
   the side-by-side case: 0.966628 vs 0.967169 at 60 °C).
4. *Where two models agree and both are wrong.*  Na2SO4 at 6 m (section
   2.1) and the reminder from chapter 3: Davies and Pitzer agree on gypsum
   in pure water (0.01527, 0.01505) and differ by a factor of 2.7 at
   3 mol/kg NaCl.  Agreement inside the data says nothing outside it.
5. *Selection.*  A table generated from the runs of this section, not
   typed: for each salt and temperature band, the largest molality at
   which the three families stay within 5 % and within 25 %.

Interaction: salt, molality, T, which engineering family.

Limits: a difference between two models is not an error; both can share a
source (Bromley's B and the Pitzer 25 °C values were fitted to overlapping
activity tables); the comparison is printed only on `pitzerHMW` and only
when every major pair has a Bromley value.

## 5. Shared module and one-number rule

`gui/src/case/electrolyteSection.ts` (new; S1): salt definitions reused
from `electrolyteModels.ts` (`EM_SALTS`, one home), builders
`ionActivityCaseFiles(salt, model, T, ms, dataset?)`,
`gypsumCaseFiles(state, naclGrid, T)`, `sideBySideCaseFiles(...)`, readers
of the CSV (`m,gamma_pm,phi,a_w`), of the diagnostics and of the result's
notes (`category`, `severity`, `locus`, `message`).  No physics: no
activity formula, no constant other than what `electrolyteModels.ts`
already holds for chapter 1.

One quantity, one value, across the five chapters (S5 test
`electrolyteSectionOneNumber.test.ts`, native engine, no skip):

* Pitzer gamma of a salt at (m, 25 °C): chapter 1's package run
  (`activityModel Pitzer`) equals chapters 2, 4, 5's `ionActivity
  pitzerHMW` to 1e-4 relative (measured equal to four digits, section 2.1);
* CaCl2 1 m at 25 and 60 °C: chapter 4's and chapter 5's difference equals
  the `sbs_diffPct_Ca_Cl` rows of the shipped case;
* gypsum state C at NaCl 0: chapter 3 equals chapter 4 at 25 °C (0.01505)
  and chapter 5 section 4;
* the RO recoveries equal the `expected` rows they are read from.

## 6. Tests per page (the pattern of `electrolyteModelsRuns.test.ts`)

Every case the page starts on open is run through the native
`choupoProps` with the browser's exact file map and must exit 0; every
state a control can reach is run on the corners of its domain; every
sentence the page picks out of a log is matched by name; counts are
recomputed from the tree; citations `file:line` hold their fragment.

## 7. Requests to Main (each with its evidence)

R1 (defect, blocks the Bromley curve of chapter 3 and any "two families on
a solubility" figure).  **On `Bromley` the Ca-SO4 association is counted
twice**, the C697 defect on the engineering family.  The sulfate record
says the association is inside the fit (`[bromley] pair Ca-SO4: B = 0.4463
kg/mol, E = 0.01143, alpha = 70 -- a FITTED bivalent-sulfate value of
Bromley's eq. (34) (Table 4; ion association inside the fit)`), and the
same run activates `CaSO4aq: reachable from Ca + SO4; log K(T) = 2.14` and
`CaHSO4`; the "not activated" line lists only `HClaq, Na2SO4aq, NaSO4`.
`data/standards/parameters/Bromley/sulfates/Ca-SO4.dat` has no `complexes`
key.  Result: gypsum in pure water at 25 °C 0.02160 mol/kg on `Bromley`
(0.2 - 0.178404), against 0.01505 on `pitzerHMW`; in NaCl 0.5-6 mol/kg
0.0355, 0.0410, 0.0468, 0.0493, 0.0500, 0.0490.  On `Meissner` (Ca-SO4
ESTIMATED, q = 0) 0.01646.  Also: which gypsum constant belongs to a
Bromley run is not declared.  Asked: `complexes` on the nine
`Bromley/sulfates/*.dat` records (and Meissner's rule for a 2-2 pair), and
the run saying which K it is on.

R2 (announcement missing).  **`Pitzer/pairs/K-Cl.dat` carries linear
slopes and no validity span**, so at 80 °C nothing is announced (Ca-Cl,
Mg-Cl, Na-SO4 do announce), while against the tree's own Snipes rows the
gamma AAD is 5.65 % at 80 °C (0.63 % at 40 °C); Bromley 2.87 %, Meissner
1.90 % on the same rows.  Asked: a declared span on K-Cl (and a look at
every `linearSlopes` record without one); the page's count in chapter 4
section 2 would then be honest.  Chapter 4 is built either way; it shows
the silence if it is still there.

R3 (data).  **No measured gypsum solubility is in the tree** (grep for
gypsum under `data/curation` and every `constant/experiments`: none).
Asked: the 25 °C points in water and in NaCl that
`data/standards/components/gypsum.dat` names as the fit's sources
(Marshall and Slusher 1966; Block and Waters 1968), transcribed into a
case's `constant/experiments/` with a provenance block, and an `anchor`
row on state C.  Chapter 3 section 5 waits for it; "about 0.015" is not
typed in a page.

R4 (defect, small).  `ionActivity` with `model davies;` ends in `***
choupoProps fatal error: bad_function_call` (the header of
`AqueousIonActivity.H:35` lists `davies` as supported).  Not needed by the
section (chapter 1 runs Davies through its own route); reported because a
refusal must be by name.

R5 (convenience, not blocking).  The validity span of a Pitzer pair and
Meissner's maximum-I class as DIAGNOSTICS of `ionActivity` (for example
`span_Tmin_K`, `span_Tmax_K`, `meissner_Imax`), so the shaded regions are
read as numbers, not parsed from the note's sentence.  Until then the page
parses the structured note and a test pins the sentence's shape.

R6 (later).  If the Pabalan and Pitzer / Hingerl / Thomsen evidence of the
content plan is transcribed into the tree, chapter 5 section 4 takes it as
a second anchor.  A solubility-versus-T dataset for gypsum and anhydrite
would anchor chapter 4 section 5 (open point of C697: Appelo 0.669 vs HMW
0.78, Hardie 1967).

R7 (build).  `make wasm-gui` on lote 31 before the pages are published:
the browser needs `bromley`, `meissner`, `compareWith` and the Bromley and
Meissner record directories in the bundle.  S1 checks the bundle's commit.

Main writes: nothing new for C704 in the Theory or Tutorials Guide; the
labels the pages open already exist (`sec:bromley-engineering`,
`sec:bromley-temperature`, `sec:meissner-q`,
`sec:electrolyte-side-by-side`, `sec:pitzer-set-complexes`,
`sec:pitzer-temperature-forms`, `sec:ksp-two-layer`).

## 8. Building slices (Sonnet, about 60 tool calls each, one worktree each)

Each slice's acceptance includes the four documentation items of rule §3,
read for an EduTool as: (i) every section's Theory link opens an existing
Theory Guide label (listed per chapter above; test over `modelDocs`/the
lesson's links); (ii) an EduTools Guide section with
`\label{sec:edu-<tool>}` in `docs/eduToolsGuide.tex`; (iii) the tool in
`docs/ai/edutools.md` (its line and the node list at line 204) and in the
generated catalogue/capability index; (iv) `eduToolsGuide.pdf` rebuilt.
Plus: `lessonReferences.json` entries verified (only sources readable in
the tree or by DOI lookup), registry entry, `MethodsWorkspace.tsx` route,
quiz, the lesson gates, `bin/runTests --gui`.

**S1 -- node, shared module, chapter 2.**  Owns `curriculumTree.ts`
(node), `registry.ts`, `MethodsWorkspace.tsx`, new
`gui/src/case/electrolyteSection.ts`, new
`gui/src/ui/methods/electrolyteEngineering{Lesson.ts,Tool.tsx}`, tests
`gui/tests/electrolyteEngineering*.test.ts`.  Evidence: the chapter bar
shows for the node; the five salts x two families exit 0 natively; AAD
rows equal `meissner_q_curves/expected` and
`bromley_gamma_hamer_wu/expected`; the WASM bundle answers `model
meissner`.

**S2 -- chapter 3 (parameter sets).**  Owns
`electrolyteParameterSets{Lesson.ts,Tool.tsx,Data.ts}` and tests.
Evidence: states A, B, C and Davies at the seven NaCl molalities equal
section 2.2 to 1e-4 relative; the two `[chemistry]` sentences found by
name; the `variationOf` records are generated from the catalogue file's
raw text (no coefficient typed).  Section 5 left as designed until R3;
no Bromley curve until R1.

**S3 -- chapter 4 (temperature).**  Owns
`electrolyteTemperature{Lesson.ts,Tool.tsx,Data.ts}` and tests; moves the
pair-count test.  Evidence: the nine KCl AAD values of D5; the
`[pair-span]` sentence present for Ca-Cl at 60 °C and absent at 25 °C; the
gypsum-anhydrite table of 2.3 with the swap between 40 and 60 °C; counts
equal a fresh count of the directory.

**S4 -- chapter 5 (side by side).**  Owns
`electrolyteSideBySide{Lesson.ts,Tool.tsx,Data.ts}` and tests.  Evidence:
the three states of the shipped case reproduce its `sbs_*` rows; the RO
recoveries are read from the two `expected` files; the selection table is
recomputed in the test from the same runs.

**S5 -- closing.**  Owns the three edits to `electrolyteModelsLesson.ts`
(D2) and its tests, `electrolyteSectionOneNumber.test.ts` (section 5),
`BRAIN.md` row "EduTools and GUI" and "WHAT CHANGED LAST", `BACKLOG.tsv`
C704, the Guide's node paragraph.  Evidence: the one-number test, the full
`--gui` run, the PDF.  The architect lists what the student SEES twice
(Pitzer gamma, the CaCl2 differences, gypsum 0.01505, the recoveries) and
checks each (rule §2).

S2, S3, S4 depend only on S1 and can run in parallel (three builders,
within the laptop's budget); S5 is last.  A reviewer reads S1 against this
design before S2-S4 start.

## 9. Scratch cases behind the numbers (to reproduce)

All copy `constant/thermoPhysPropDict` and `system/controlDict` from the
named shipped case and replace `system/propsDict`.

* Grid of 2.1 (base `meissner_q_curves`): for each salt, T in 298.15,
  333.15, 373.15, 423.15 and model in pitzerHMW, bromley, meissner:
  `{ name ..; type ionActivity; model M; cation C; anion A; temperature T;
  molality { from 0.5; to 6.0; n 12; } output { file ..csv; } }`.  60
  operations, one run, exit 0.
* KCl of D5: the same with `molality { from 0.5; to 4.5; n 9; }` and
  `validation { dataset "constant/experiments/snipes1975_kcl_<T>K.dat"; }`
  (files from `bromley_kcl_temperature_anchor`); read `gamma_AAD_pct`,
  `gamma_nMeas` 3.
* Gypsum of 2.2 (base `pitzer_vs_bromley_side_by_side`): `{ type speciate;
  temperature 298.15; analyticalTotals { Ca 0.2 mol/kg; SO4 0.2 mol/kg; Na
  n mol/kg; Cl n mol/kg; } pH 7.0; equilibrate { minerals ( gypsum ); } }`
  for n in 0, 0.5, 1, 2, 3, 4, 6; states A and B with the case-carried
  `variationOf` records described in 2.2; Davies / Bromley / Meissner by
  changing `aqueousProperties.activityCoefficients.model`.
* Temperature of 2.3: totals 0.05 mol/kg, `minerals ( gypsum anhydrite )`,
  T in 283.15 ... 423.15.

For the builder: the solubility is read as total minus `n_gypsum`, both
per kg of water.  Measured: totals of 0.05 and of 0.2 mol/kg give the same
0.015054 at 25 °C in pure water (`n_gypsum` 0.0349460 and 0.1849460), so
the excess does not move the number; S2 repeats that check at 3 mol/kg
NaCl and, if the two differ by more than 1e-4 relative, asks Main for the
dissolved total as a diagnostic instead of working around it.

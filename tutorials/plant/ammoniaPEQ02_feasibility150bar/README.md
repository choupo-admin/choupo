# Ammonia, 1200 t/day — feasibility study, 150 bar loop

**Illustrated design stage: FEL-2** (feasibility; FEL-2 in a three-stage
numbering, FEL 2 *Preliminary Design* in the five-phase one). The PEQ
2026-27 ammonia plant as it is studied at the **feasibility stage**.
The stage, what it decides and the simulation fidelity it uses are set out
in
[`docs/design/how-a-process-design-is-staged.md`](../../../docs/design/how-a-process-design-is-staged.md)
§2.3, and the EduTool *Front-End Loading* draws them.

**The estimate class is the author's statement, not the stage's.**
`system/postDict` declares `estimateClass 4` (AACE 18R-97, −30 % / +50 %):
that is the author's statement of how far this project is defined, which is
the standard's PRIMARY characteristic. It does not follow automatically from
the design stage illustrated or from the model used — a feasibility study of
a poorly defined project is a Class 5 estimate whatever its arithmetic.

```bash
source /path/to/Choupo/etc/bashrc
runCase -f .
```

It is rung 2 of the ammonia sequence, which the common entry
[`ammoniaRoutes01_screening`](../ammoniaRoutes01_screening) maps in full:

| rung | case | illustrated design stage | converter | exchangers | what it decides |
|---|---|---|---|---|---|
| 1 | [`ammoniaRoutes01_screening`](../ammoniaRoutes01_screening) | FEL-1, screening | none — overall equations at full conversion | none | which production routes deserve a study |
| 2 | **this case** | FEL-2, feasibility, 150 bar | one Gibbs reactor 5 K short of equilibrium | **duties only**, each bought from a utility; areas on an assumed U | is it feasible; the gross margin with the energy priced |
| 2 | [`ammoniaPEQ02_feasibility50bar`](../ammoniaPEQ02_feasibility50bar) | FEL-2, an exploratory alternative | the same, at 400 °C and 50 bar — a catalyst hypothesis | the same | what a low-pressure loop would change, *if* a catalyst allowed it |
| 3 | [`ammoniaPEQ03_basicDesign`](../ammoniaPEQ03_basicDesign) | FEL-3, basic design (process side) | three adiabatic catalyst beds on a rate law, volumes solved | every exchanger designed (Kern) | what exactly is built |

## Why 150 and 50 bar are two cases and not one swept case

[`ammoniaPEQ02_feasibility50bar`](../ammoniaPEQ02_feasibility50bar) is the SAME study at
another loop pressure, and a student should meet it that way. It is kept as a
second case, not folded into an `outerDict` sweep of this one, because the
two flowsheets differ in more than a number (measured on the two folders,
DEV.md 4c C302): at 50 bar the make-up needs ONE compression stage (the
Intercooler and MakeupComp2, and the streams `Makeup67`, `Makeup67Cool` and
`Makeup150`, do not exist; `MakeupHot` does), the converter runs at 400 °C
and not 460 °C with a 320 °C feed, the separator sits at 47 bar, the recycle
tear is seeded at another pressure, and the two compressors are specified by
SHAFT POWER, so each pressure needs its powers re-tuned by running the case
(a sweep would have to solve them at every point). A pressure sweep cannot
change a topology, so the two stay two, side by side, each with its own golden.

## What it is derived from, and the one thing that differs

It was derived from the base case
[`ammoniaPEQ_baseCase`](../ammoniaPEQ_baseCase) as it stood while its
converter was one Gibbs reactor (the base case has carried three kinetic beds
since DEV.md 4c C440, which is rung 3's converter): the same feeds
(project base data v2), the same property package and records, the same
utility records — the case-local HP-steam credit included — the same
compressors, loop pressure, separation, purge and let-down, and the same
Gibbs converter at 460 °C, 5 K short of equilibrium, whose heat is declared
as HP steam raised. Read the base case's README for all of that.

**What differs is the feed/effluent exchanger: there is none.** At this
stage no exchanger network exists yet, so:

* the loop gas is heated to the base data's 380 °C converter inlet by a
  **duty**, `FeedPreheater`, and
* the converter effluent is cooled from 460 °C to 72 °C by a **duty**,
  `EffluentCooler` (72 °C keeps the sensible cooling apart from the
  condensation that the `WaterCooler` carries; it is an author-set split
  point).

Each duty is served by the cheapest catalogue utility that can take it
(the engine's allocation, DEV.md 4c C52): the preheater by molten salt
(`hitecSalt`), the effluent cooler by cooling water. The single recycle
cut is the separator vapour (`system/solverDict`).

Douglas's hierarchy, for orientation: this case covers the input-output
structure, the recycle structure and the separation of the product (his
levels 2-4) with a heat-exchanger network left as **targets** (level 5).

## What the run shows

Every number below is read off a run of this case; the golden
(`expected`) is the authority on all of them.

| | |
|---|---|
| ammonia produced | 1180.3 t/day |
| converter outlet | 19.70 % NH₃ at 460 °C, 150 bar |
| recycle / make-up | 13 378 / 5 880 kmol/h (ratio 2.28) |
| hydrogen converted per pass | 29.7 % (2 928 kmol/h NH₃ made from 14 802 kmol/h H₂ in the converter feed) |
| converter heat, raised as HP steam | 30.94 MW (18.05 kg/s of steam) |
| feed preheat (bought) | 60.86 MW of molten salt |
| effluent cooling (to cooling water) | 59.17 MW |
| refrigeration (−20 °C) | 20.24 MW |
| compression | 13.67 MW, 278 kWh/t |
| plant first law | closes to 9.0 kW (0.004 %) |

### The gross margin

The economics pass publishes the margin a feasibility study is decided on,
before any capital (`grossMargin_RM`, `grossMargin_RM_UT`, DEV.md 4c C57):

| | M EUR/yr |
|---|---|
| revenue R (ammonia at 0.530 EUR/kg) | 206.09 |
| raw materials C_RM (H₂ at 2.0 EUR/kg, N₂ at 0.0175 EUR/kg) | 145.87 |
| **R − C_RM** — the margin of stage 1 | **60.23** |
| utilities C_UT, of which: | 32.42 |
| · electricity for the four compressors | 11.35 |
| · molten salt for the feed preheater | 26.40 |
| · ammonia refrigeration for the chiller | 9.41 |
| · cooling water | 0.92 |
| · LP steam on two flash drums | 0.03 |
| · HP steam raised by the converter (a **credit**) | −15.69 |
| **R − C_RM − C_UT** — the margin with the energy priced | **27.82** |

Hydrogen is priced **as the base case prices it**, as a purchased raw
material at the 2.0 EUR/kg ACER gives as the average cost of CONVENTIONAL
hydrogen in the EU in 2025, made from natural gas by steam methane reforming
without carbon capture (cited in `constant/economics`; the source says "a
bit higher than 2 EUR/kg", states a cost, and that the plant pays it at its
fence is the case's reading). The appraisal is that of a **conventional
ammonia plant that buys its hydrogen**: the hydrogen plant, its natural gas
and its capital are outside this battery limit, inside that price. The same
report's cost of renewable hydrogen, around 8 EUR/kg (7 to 10), was this
case's base price until 2026-12-05; it is now a named comparison, read
against the break-even below.

The margin with the energy is an **upper bound**, and the run says so: the
`StorageFlash` must cool to −35 °C and the coldest catalogue utility boils
at −33.3 °C, so that 0.74 MW is listed as unserved, as in the base case.
Every price is a cited public figure (`constant/economics`): the ammonia is
sold at the EU's 2025 import unit value of conventional ammonia (0.530
EUR/kg), the hydrogen bought at ACER's 2.0 EUR/kg. At those prices **both
margins are positive** (60.2 and 27.8 M EUR/yr; the hydrogen costs 0.36 EUR
per kg of ammonia, 68 % of its price) — and the plant still does not pay,
because a margin is not a cost of manufacture: see the capital and the
break-even below. With hydrogen at 8 EUR/kg the first margin was −360 M
EUR/yr, negative before any energy was bought.

### The pinch: what the next stage can recover

`system/postDict` runs the pinch pass on the duties (`reports/pinch/`):

| | |
|---|---|
| heating the flowsheet buys today | 60.95 MW (the preheater, and 0.09 MW on two flash drums) |
| **minimum heating, Q_H,min** | **0** |
| minimum cooling, Q_C,min | 40.36 MW (against 101.3 MW cooled today) |
| pinch | at the hot end: 733.15 K hot / 723.15 K cold, ΔT_min 10 K |

The converter effluent is hot enough to preheat the converter's own feed
entirely: the 26.40 M EUR/yr of molten salt is the duty a process-to-process
match can carry instead. That match is the feed/effluent exchanger the
basic-design case installs, and the margin it reaches is that case's.

The reaction heat is **not** in the pinch population: the pass reads a
unit's generic duty `Q`, a Gibbs reactor publishes only `Q_kW`, and a
reaction heat is not a stream segment (`src/postProcessing/PinchPass.H`,
METHOD HYPOTHESES). It is served by the declared steam generation instead.

### The capital, for orientation

Sized on assumed U values (the base case's own, from before its
exchangers were designed) and costed by Turton, the fixed capital is
42.0 M EUR and the NPV **−201.5 M EUR** at the base case's appraisal knobs
(it was −3 325 M EUR with hydrogen at 8 EUR/kg). The estimate is Class 4
(−30 % / +50 %). There is no IRR and no payback: the margin with the energy
is positive, but the cost of manufacture, COM_d = 0.180 FCI + 2.73 C_OL +
1.23 (C_RM + C_UT) = 229.9 M EUR/yr, is above the 206.1 M EUR/yr of sales.

### The break-even: what hydrogen may cost, and what a renewable feed needs

`system/postDict` declares `breakEven { price ( ProductNH3 H2Feed ); }`, and
the run prints the two prices at which the NPV reaches zero, every other
price held:

| | NPV = 0 at | declared | |
|---|---|---|---|
| ammonia, the minimum selling price | 0.617 EUR/kg | 0.530 | 16 % above the market |
| hydrogen, the highest price the plant can bear | 1.613 EUR/kg | 2.0 | 19 % below the cited conventional cost |

Two readings. **Bought at its cited cost, even fossil hydrogen does not pay
here**: the plant needs it 0.39 EUR/kg cheaper — which is why ammonia plants
make their own hydrogen from natural gas inside the battery limit instead of
buying it at another producer's full cost. **And a renewable feed needs
support of about 6.4 EUR per kg of hydrogen**: ACER's cost of renewable
hydrogen, around 8 EUR/kg, less the 1.61 this plant can bear (5.4 to 8.4
over ACER's 7 to 10 range). That figure is a run output and a subtraction,
not a forecast.

### The sensitivity: which input decides

`system/postDict` ends with a `sensitivity {}` block (DEV.md 4c C68): the
economics pass moves each input **alone** to two ends and prices the same
converged run again, through the same cash flow — a tornado, printed sorted
by NPV swing and written to `reports/economics/sensitivity.csv`. The FCI's
ends are the declared accuracy band itself (`relative accuracyBand;`), so
the −30 % / +50 % finally reaches the NPV. The three **prices' ends are
cited** (ammonia 0.380 to 0.692
EUR/kg, the lowest and highest monthly EU import unit value of 2025 in the
base price's own Eurostat dataset, June and November; hydrogen 1.7 to 3.9,
the range of the cost of hydrogen from natural gas without carbon capture
that the same ACER report quotes from the IEA's hydrogen tracker (p. 50) —
another estimator's range around the 2.0 base, for which the report prints
no range of its own;
nitrogen 0.0159 to 0.0175, OIES Table 2's six "Present" values), each with
its arithmetic in `constant/economics`, where figures of another kind (a US
FOB estimate, a nine-month 2026 value, an auction's average offtake price,
the cost of renewable hydrogen) are context and not ends. The
three utility bills ±20 %, the discount rate 8 % / 12 % and the stream
factor 0.85 / 0.95 are the customary round figures, not cited.

| input (low / high end) | NPV at low | NPV at high | swing |
|---|---|---|---|
| H₂ price (1.7 / 3.9 EUR/kg) | −45.30 | −1 190.51 | 1 145.22 |
| NH₃ price (0.380 / 0.692 EUR/kg) | −548.30 | **+173.12** | 721.42 |
| molten-salt bill, `hitecSalt` (×0.8 / ×1.2) | −161.92 | −241.01 | 79.09 |
| **FCI, the accuracy band** (29.42 / 63.05 M EUR) | −176.73 | −242.69 | 65.96 |
| HP-steam credit, `steamGenerationHP` (×0.8 / ×1.2) | −224.97 | −177.96 | 47.01 |
| electricity bill (×0.8 / ×1.2) | −184.46 | −218.47 | 34.01 |
| discount rate (8 % / 12 %) | −216.69 | −188.59 | 28.11 |
| stream factor (0.85 / 0.95) | −196.50 | −206.43 | 9.92 |
| N₂ price (0.0159 / 0.0175 EUR/kg) | −197.70 | −201.56 | 3.86 |

M EUR; the base NPV is −201.46 M EUR. What it teaches:

* **The two prices decide, the capital does not.** The hydrogen range
  swings the NPV by 1.15 G EUR — seventeen times the whole
  −30 / +50 % capital band (66 M EUR) — and the ammonia range by 0.72 G EUR,
  eleven times. At this stage a better capital estimate cannot rescue or sink
  the project; the margin R − C_RM can. The capital band also moves the NPV
  about twice as far as the capital itself (66 M EUR for a 33.6 M EUR spread
  of FCI), because 0.180 FCI rides inside COM_d every year.
* **One input flips the sign: the ammonia price.** At the highest monthly
  import value of 2025 (0.692 EUR/kg) the NPV is +173 M EUR, with an IRR of
  41.7 % and a discounted payback of 2.9 years; the minimum selling price
  is 0.617 EUR/kg (the break-even above). The low end of the hydrogen range
  (1.7 EUR/kg) does not: it leaves −45 M EUR, the break-even being 1.613.
  A reading across this table would not give those two prices exactly,
  because the tax credit on losses changes slope where the plant starts to
  pay tax; the `breakEven` block solves them. Both prices moving together is
  a different question — a one-at-a-time sensitivity does not ask it, by
  construction.
* **Two bars point the "wrong" way, and both say the same thing.** A higher
  discount rate makes the NPV *less* negative, and more hours on stream make
  it *worse*: at the base prices the cost of manufacture exceeds the sales
  on every hour the plant runs (R − COM_d = −23.8 M EUR/yr), so discounting
  those losses harder, or running fewer hours, helps. Both bars are small
  now (28 and 10 M EUR), under the capital band's.
* **The molten-salt bill outranks the capital band** — the 26.4 M EUR/yr
  that the pinch says a feed/effluent match can avoid (the basic-design
  case installs it), a sum larger than the whole yearly loss.

It is a **sensitivity, not an uncertainty analysis**: no probability is
attached to any end, and inputs that move together in a market (the
hydrogen and the electricity prices) are moved one at a time. The table's
own header says so. And the NPV includes the engine's assumed tax credit on
losses (43.6 M EUR of it here: the base case's README says what that
reading assumes).

## What this case does NOT claim

* **No heat-exchanger network.** The pinch gives targets; the matches,
  their areas and their cost are the next stage's.
* **No reactor size.** A Gibbs reactor has no volume; the converter vessel
  is sized on an assumed space velocity, as in the base case.
* **No kinetics.** The 5 K approach says what an equilibrium-limited
  converter would deliver at 460 °C, not what a catalyst bed does.
* **No exchanger geometry.** Every area is A = Q/(U·LMTD) on an author-set U.
* Everything the base case lists as not in it (the purge scrubber, the
  let-down gas recovery, the cooling-water, refrigeration and steam
  systems as equipment) is not here either.

## History

* **The U values of system/postDict.** They are the same numbers the base case
  declared for its exchangers before those were designed (git history of
  `tutorials/plant/ammoniaPEQ_baseCase/system/postDict`, DEV.md 4c C44
  slice 1), plus two new ones (the EffluentCooler and the FeedPreheater).

The EduTools chapter *How chemical companies compete* (`chemical-competition`) runs this case eight times as eight producers of one product, under two scalar overrides (the price of the hydrogen bought and the scale of the plant), and live at the market price of its cost curve.

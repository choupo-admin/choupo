# Ammonia, 1200 t/day — feasibility study, 50 bar loop: an exploratory alternative

**Illustrated design stage: FEL-2** — the SAME stage as
[`ammoniaPEQ02_feasibility150bar`](../ammoniaPEQ02_feasibility150bar)
(read that README first), not a further one. It is an **exploratory
alternative** of that study: the synthesis loop moved from **150 to 50 bar**,
the speculation the feasibility stage allows —
*what would this plant earn if a catalyst approached equilibrium at 400 °C
and 50 bar?*

**THE CATALYST IS A HYPOTHESIS, and the whole case rests on it.** No rate law
in this tree supports a converter that approaches equilibrium at 400 °C and
50 bar (the section below says why); the case assumes one exists. Its
`estimateClass 4` is, as in the 150 bar case, the author's statement of how
far the project is defined, not a consequence of the model or the stage.

```bash
source /path/to/Choupo/etc/bashrc
runCase -f .
```

## Read this before quoting anything from this case

**An equilibrium model says what the plant would earn IF a catalyst
approached equilibrium at the temperature declared. It does not say that
such a catalyst exists.** The converter here is a Gibbs reactor at 400 °C,
5 K short of equilibrium: the case assumes an activity no rate law in this
tree supports. The only ammonia kinetics Choupo carries — Dyson & Simon
(1968), used by [`ammoniaPEQ03_basicDesign`](../ammoniaPEQ03_basicDesign) and
[`ammoniaReactor04_kineticSizing`](../ammoniaReactor04_kineticSizing) — are for an
**iron** catalyst and were fitted over 150-300 atm; nothing here extends
them to 50 bar. Ruthenium-based catalysts are reported to be far more
active than iron and to run at lower pressures (down to 90 bar in the
source that record retrieved), but no rate expression for one has been
read into this project
([`how-a-process-design-is-staged.md`](../../../docs/design/how-a-process-design-is-staged.md)
§3.5 records what could and could not be established). Which catalyst, if
any, delivers this converter is the question this case cannot answer.

## What moved, and only this

| | 150 bar case | this case |
|---|---|---|
| make-up compression | 30 → 67 → 150 bar, two intercooled stages | 30 → 50.4 bar, **one** stage (`Intercooler` and `MakeupComp2` removed) |
| converter | 460 °C, 150 bar | 400 °C, 50 bar (both 5 K short of equilibrium) |
| feed preheat | to 380 °C | to 320 °C (80 K below the outlet, as at 150 bar — author-set) |
| separator | 140 bar, −20 °C | 47 bar, −20 °C (the 150 bar case's 10/150 loop pressure drop, scaled — author-set) |
| compressor powers | the base case's | re-tuned by running the case: `MakeupComp1` 3227 kW, `RecycleComp` 1211 kW |

Everything else — feeds, package, utilities, prices, purge fraction,
let-down, sizing rules — is the 150 bar case's. Because the electrolyser
already delivers hydrogen at 30 bar, the make-up needs one short stage
instead of two.

## What the run shows, beside the 150 bar case

Every number is read off a run of each case; each case's golden is the
authority on its own numbers.

| | 150 bar | **50 bar** |
|---|---|---|
| ammonia produced | 1183.8 t/day | 1183.7 t/day |
| converter outlet NH₃ | 19.70 % | **15.07 %** |
| hydrogen converted per pass | 29.3 % | **19.4 %** |
| recycle / make-up (mol/mol) | 2.33 | **4.26** |
| NH₃ in the recycle gas | 2.56 % | **5.16 %** |
| purge | 11.6 kmol/h | 21.3 kmol/h |
| compression | 13.67 MW, 277 kWh/t | **6.55 MW, 133 kWh/t** |
| · make-up compressors | 10.71 MW | 3.23 MW |
| · recycle compressor | 0.85 MW | 1.21 MW |
| refrigeration (−20 °C) | 21.55 MW | **32.45 MW** |
| converter heat, raised as HP steam | 30.72 MW | 21.96 MW |
| feed preheat (bought) | 62.01 MW, molten salt | 83.66 MW, hot oil (`dowthermA`) |
| plant first law | 1.8 kW | 0.08 kW |

The consequences the run shows, in order:

* **The equilibrium falls with the pressure**, so the per-pass conversion
  falls (29.3 → 19.4 % of the hydrogen), even at a converter 60 K cooler.
* **So the recycle grows** (2.33 → 4.26 mol per mol of make-up), and with
  it the gas the loop must heat, cool and recompress.
* **The separation gets harder.** At −20 °C ammonia's vapour pressure is a
  larger share of 47 bar than of 140 bar, so the recycle gas carries more
  than twice the ammonia fraction (3.7 times the ammonia flow) and the
  chiller removes 51 % more heat.
* **Compression halves**, almost all of it in the make-up: the loop now
  sits close to the electrolyser's own 30 bar.
* **Less steam is raised**: the converter releases less heat at a lower
  temperature (the credit stays above the steam's 252 °C plus 10 K).

## The gross margin

| M EUR/yr | 150 bar | **50 bar** |
|---|---|---|
| revenue R (ammonia at 0.530 EUR/kg) | 206.09 | 206.09 |
| raw materials C_RM (H₂ at 2.0, N₂ at 0.0175 EUR/kg) | 145.87 | 145.87 |
| **R − C_RM** | **60.23** | **60.22** |
| electricity | 11.35 | 5.44 |
| heating the converter feed | 26.40 | 23.74 |
| ammonia refrigeration | 9.76 | 14.61 |
| cooling water and LP steam | 0.94 | 1.21 |
| HP steam raised (credit) | −15.69 | −11.22 |
| C_UT | 32.77 | 33.78 |
| **R − C_RM − C_UT** | **27.46** | **26.44** |

R − C_RM does not move: the products and the raw materials are the same
molecules. What moves is the energy, and at the cited prices the
compression saved is paid back by refrigeration and lost steam: the
unintegrated margin is 1.0 M EUR/yr **lower** at 50 bar (both margins are
positive with hydrogen at the 2.0 EUR/kg cost of conventional hydrogen, and
neither plant pays: see the 150 bar case). Both margins are
upper bounds for the same reason (the `StorageFlash`'s −35 °C duty, which
no catalogue utility serves).

**The pinch moves the comparison.** At 50 bar, as at 150, the minimum
heating is **zero** (pinch at the hot end, 673.15 / 663.15 K) and the
minimum cooling is 43.31 MW, against 84.07 MW of heating and 127.4 MW of
cooling bought today. Once the feed is preheated by the effluent — which
the targets say is possible at both pressures — the heating bill leaves
both columns, and what remains is electricity, refrigeration and steam:
the comparison a group should make with the basic-design stage in hand,
not this one.

The fixed capital, sized on assumed U values and costed by Turton, is
36.0 M EUR against 42.1 M EUR at 150 bar (a 55 bar g design pressure, one
compressor fewer, carbon steel wherever the 700 K rule allows; the run's
equipment table itemises it); the NPV is −199.4 M EUR
against −204.3 M EUR. Class 4 is −30 % / +50 %: those two capitals are inside
each other's band, so at this stage they **cannot** decide between the two
pressures — the point the *Front-End Loading* EduTool draws.

**The sensitivity says the same, with numbers.** `system/postDict` ends
with the same `sensitivity {}` block as the 150 bar case (DEV.md 4c C68;
the FCI's ends are the declared accuracy band, the three prices' ends
are cited, as in the 150 bar case — ammonia 0.380 / 0.692 (monthly EU import
unit values of 2025), hydrogen 1.7 / 3.9 (the range of the cost of hydrogen
from natural gas without carbon capture that the ACER report quotes, around
the 2.0 base), nitrogen 0.0159 /
0.0175 EUR/kg; the three utility bills ±20 %, discount
rate 8 % / 12 % and stream factor 0.85 / 0.95 are round figures). Its tornado
(`reports/economics/sensitivity.csv`), M EUR, base NPV −199.38, beside the
150 bar swings:

| input (low / high end) | NPV at low | NPV at high | swing | swing at 150 bar |
|---|---|---|---|---|
| H₂ price (1.7 / 3.9 EUR/kg) | −43.22 | −1 188.44 | 1 145.22 | 1 145.22 |
| NH₃ price (0.380 / 0.692 EUR/kg) | −546.21 | **+175.19** | 721.41 | 721.42 |
| hot-oil bill, `dowthermA` (×0.8 / ×1.2) | −163.82 | −234.95 | 71.13 | 79.09 (molten salt) |
| **FCI, the accuracy band** (25.17 / 53.93 M EUR) | −178.23 | −234.65 | 56.42 | 66.05 |
| HP-steam credit (×0.8 / ×1.2) | −216.19 | −182.58 | 33.61 | 47.01 |
| discount rate (8 % / 12 %) | −215.07 | −186.13 | 28.95 | 28.73 |
| electricity bill (×0.8 / ×1.2) | −191.24 | −207.53 | 16.29 | 34.01 |
| stream factor (0.85 / 0.95) | −193.85 | −204.92 | 11.07 | 10.22 |
| N₂ price (0.0159 / 0.0175 EUR/kg) | −195.62 | −199.48 | 3.86 | 3.86 |

The two alternatives differ in NPV by **4.9 M EUR** — less than every bar
of either tornado but the nitrogen price's (3.86 M EUR) — and the inputs that
dominate both (the hydrogen and ammonia prices) move the two loops by the
same amount to within 0.02 M EUR, because the same molecules are bought and
sold. So nothing a price does can rank the two pressures; what differs is
only what each loop buys: half the electricity swing (less compression), a
smaller steam credit (−11.22 against −15.69 M EUR/yr in the margin table
above), and a capital band whose own swing (56.4 M EUR) is eleven times the
difference. As at 150 bar, one input flips the NPV's sign, the ammonia price
(+175 M EUR at 0.692 EUR/kg, IRR 44.5 %); the low end of the hydrogen range
does not (−43 M EUR at 1.7 EUR/kg), and the discount-rate and
stream-factor bars point the "wrong" way because the cost of manufacture
exceeds the sales on every hour the plant runs.

**The break-even** (`breakEven { price ( ProductNH3 H2Feed ); }`): the NPV
reaches zero with ammonia at 0.616 EUR/kg (0.618 at 150 bar) or with
hydrogen at 1.617 EUR/kg (1.608 at 150 bar), every other price held. Against
ACER's cost of renewable hydrogen, around 8 EUR/kg, a renewable feed would
need about 6.4 EUR of support per kg of hydrogen at either pressure.

The NPV includes the engine's assumed tax credit on
losses (43.7 M EUR here). A sensitivity, not an uncertainty analysis: no probability is attached to
any end.

## What this case does NOT claim

* **That a catalyst exists** that approaches equilibrium at 400 °C and 50
  bar, or at what volume. See the first section.
* Anything the 150 bar feasibility case does not claim (no network, no
  reactor size, no kinetics, no exchanger geometry; read its README).
* A loop pressure drop: the 3 bar at the separator is an author-set scaling
  of the base case's, not a hydraulic calculation. A real low-pressure loop
  moves three times the gas volume per mole, and its pressure drop would be
  larger.

## History

* **The U values of system/postDict.** They are the same numbers the base case
  declared for its exchangers before those were designed (git history of
  `tutorials/plant/ammoniaPEQ_baseCase/system/postDict`, DEV.md 4c C44
  slice 1), plus two new ones (the EffluentCooler and the FeedPreheater).

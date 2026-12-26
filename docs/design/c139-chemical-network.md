# C139: a chapter on the chemical network: recipes, coupled products, parks and what travels

Status: design, 2026-12-25.  EduTools only; no engine change, no shipped case change.  ONE chapter (no second one needed).
Tool id `chemical-network`, title "Chemical network", placed in tree 6 "Costs and risk" right after `chemical-competition`.
Every number below is from a run made today (scratch copies under `/tmp/claude-0/s/399902235431/scratchpad/c139/run/`), from hand
arithmetic shown, or from a public source fetched today and named.

## The engineering question

A PVC producer needs 100 000 t of chlorine a year.  Nobody will ship it: 94 % of European chlorine is used on the site that makes it.
So a cell room is built, and with every tonne of chlorine come 1.128 t of caustic soda and 28 kg of hydrogen, wanted or not.  What must
the caustic sell for?  What happens the year its buyer leaves?  And where should the cell room stand: beside the PVC plant, or beside cheap
electricity, with the chlorine traveling as something else?

## Bad news first (what in the brief is wrong or cannot be done)

1. **There is no electrolysis cell in the engine.**  `src/unitOperations/electrochem/` holds only electrodialysis.  A `conversionReactor`
   closes the cell's mass and elements (run below) but refuses the energy balance: NaCl and NaOH as molecular components carry no enthalpy
   datum.  The cell's electricity is therefore Faraday arithmetic on a voltage read from the EU reference document, not an engine number.
2. **The engine's optimizer cannot solve a co-product network as a case.**  Measured: `optim18_pooling_two_optima` (7 variables, linear
   objective, 4 constraints) converges with its KKT certificate in 6 iterations, so a network of mixers and splitters IS solvable.  But a
   chemical network needs (a) a unit that sends each product of a reactor to a different stream, and none is shipped (only the user-op
   tutorial `userOp02_component_splitter`), and (b) a price on ONE component of a stream, and a response is only `F`, `F_mass`, `T`, `P`,
   `vf`, `x_<c>`, `w_<c>` (`src/outerDriver/ResponseExtractor.cpp:106-131`), with `weightedSum` linear in responses
   (`OptimizationDriver.cpp:363`).  The network of the page is a linear arithmetic of the page, stated as such; link `minlp` for what an
   optimizer adds.
3. **No shipped plant of the chain carries prices.**  `aniline01_gas_phase`, `acetonePlant`, `hda`, `aceticAcid02_plant` have no
   economics block.  The engine gives RECIPES (tonnes, MWh per tonne of product, closed balances); every euro is page arithmetic on public
   unit values.  (The one priced chain link, hydrogen to ammonia, already lives in `chemical-competition`: it is linked, not repeated.)
4. **Freight rates by product have no public, citable source that I could read.**  Freights on the page are SYNTHETIC bands, called so.
   What IS public and strong: how much of each product actually crosses the EU border (Eurostat), which shows the same thing without a
   freight tariff.
5. **"Propylene with ethylene" cannot be run for naphtha** (a lumped feed).  The engine speaks only for ethane
   (`cracking01_ethane_sundaram_froment`); the naphtha slate is the routes record's ASSUMED band (`data/standards/routes/feedstocks.dat`).
6. **A see-saw of chlorine against caustic prices is NOT in the public yearly data** (both rose in 2022 with electricity).  The chapter
   teaches what the data do show: only the SUM is tied to cost.
7. The hydrogen link of the engine's "park" is small in money (about 0.2 M EUR/y); the steam link is three times larger.  The chapter says
   so; it does not inflate the park.

## What already has a home (linked, never explained again)

| idea | home | what this chapter adds |
|---|---|---|
| routes, stoichiometric floor, yield band, chains, forced co-product LISTED | `tree-of-chemistry` (sections 3 to 5; "a forced co-product is listed, never sold or credited") | the co-product PRICED; recipes measured on whole plants |
| cost curve, marginal producer, delivered cost, import parity, netback, vertical integration | `chemical-competition` (its section 9 says a shared site "is a different object, the economics of a chemical network, which this chapter leaves out") | that object |
| spread over one feedstock, offtake, a plant that failed | `sines-pta` | the spread of every link of a chain, six years |
| margin chain to shelf | `site-process-price` | nothing; one link |
| steam levels and their cost in work; pinch | `utilities-heat-quality`, `pinch-composite`, `heat-exchanger-network` | steam crossing the fence between two plants |
| cost of manufacture, break-even | `plant-running-cost` | nothing; linked from section 5 |
| demand, pathways, patents | `demand-forecast`, `declared-pathways`, `patent-expiry` | nothing |

## Measured on the engine (native runs of today, scratch copies, `choupoSolve .` in each copy)

**Recipes of four shipped plants** (`reports/balances/massBalance.csv`, `energyBalance_byUnit.csv`, `converged/`):

| plant (case) | product, kg/h | main feed, t per t of product (stoichiometric floor) | second feed | co-products that must leave | heat and power |
|---|---|---|---|---|---|
| `plant/hda` | benzene 7777.3 made | toluene 1.1847 (1.1796) | H2 27.66 kg/t fed, 25.81 reacted | methane 205.4 kg/t (to fuel) | reactor 20 502 kW in, flash 21 799 kW out |
| `plant/aniline01_gas_phase` | aniline product 12 261.7 | nitrobenzene 1.3482 (1.3220) | H2 68.82 kg/t (66.3) | steam at 11 bar 4.515 t/t (55.36 t/h, 37 422 kW); water 0.39 t/t | hot oil 38 355 kW, cooler 20 501 kW, compressor 600 kW (48.9 kWh/t) |
| `plant/acetonePlant` | acetone sold 1547.7 (made 1974.8) | isopropanol 1.035 per t made | none | H2 34.71 kg per t made (68.55 kg/h) | vaporizer 760 kW, reactor 829 kW at 623 K, reboilers 982 + 126 kW |
| `plant/ammoniaPEQ02_feasibility150bar` | ammonia | H2 0.1803 (0.1776) | N2 | none | (in `chemicalCompetitionTable.json`) |

Mass closes at 100.0000 % (hda, acetone) and 99.9998 % (aniline; 0.124 kg/h, molar masses of the records).

**The cell as a balance** (scratch case made from `steady/reactors/conversion01_hda`: components NaCl, water, Cl2, H2, NaOH; reaction
2 NaCl + 2 H2O -> Cl2 + H2 + 2 NaOH; feed 2 kmol/h NaCl + 20 kmol/h water; conversion 1): out Cl2 70.906 kg/h, NaOH 79.994, H2 2.016;
in NaCl 116.88, water used 36.03.  Elements Cl, H, Na, O close at 100.0000 %.  Per tonne of chlorine: **1.1282 t NaOH, 28.43 kg H2,
1.648 t salt**.  Second route: molar masses 2 x 39.997 / 70.906 = 1.1282.  The EU reference document gives 1.070 to 1.128 in practice.
The energy report is refused by name (finding 1).

**Ethane cracked once through** (`steady/reactors/cracking01_ethane_sundaram_froment`): conversion 59.1 %; per kg of ethylene: propylene
0.0087 kg, hydrogen 0.0758, methane 0.0424, butadiene 0.0381; ethylene 0.841 kg per kg of ethane converted.  The routes record's naphtha
band gives 0.38 to 0.61 kg of propylene per kg of ethylene (0.13-0.17 over 0.28-0.34, assumed bands).  Factor of about fifty.

**The optimizer**: `steady/optimisation/optim18_pooling_two_optima`, CONVERGED, KKT satisfied, objective 266.692, 6 iterations.

## Public numbers (fetched 2026-12-25; the recorder stores them with the query, the page shows year and flag)

Eurostat PRODCOM, dataset DS-059358 "Sold production, exports and imports", reporter EU27_2020 (API
`ec.europa.eu/eurostat/api/comext/dissemination/statistics/1.0/data/DS-059358?product=<code>&reporter=EU27_2020&time=<year>`).
Unit value = sold production value / sold quantity, EUR/t.  Flag R = Eurostat rounded the figure (often to one digit), E = estimated;
"sold" leaves out what a site uses itself.  Trade is extra-EU only.

| product (code) | 2019 | 2021 | 2022 | 2023 | 2024 | 2023: sold, kt | exports + imports as % of sold (2023) |
|---|---|---|---|---|---|---|---|
| chlorine (20132111) | 160 R | 261 R | 303 R | 333 R | 214 R | 2400 R | 1.2 |
| caustic soda lye, per t NaOH (20132527) | 379 | 364 E | 777 E | 615 E | 445 E | 5822 | 23 |
| 1,2-dichloroethane (20141353) | 250 R | 200 R | 440 R | 300 R | 267 R | 600 R | 58 |
| vinyl chloride (20141371) | 397 | 450 R | 750 R | 750 R | 857 R | 400 R | 50 |
| PVC (20163010) | 702 R | 1047 | 1373 E | 1079 E | 910 E | 4052 | 43 |
| ethylene (20141130) | 727 | 655 R | 907 E | 767 E | 748 | 7615 | 14 |
| propylene (20141140) | 689 | 697 E | 870 | 672 E | 645 | 8352 | 4.2 |
| benzene (20141223) | 547 | 699 | 921 E | 747 E | 771 | 5118 | 17 |
| toluene (20141225) | 555 R | 640 R | 892 E | 792 | 692 | 902 | 24 |
| aniline (20144151) | 948 E | 1222 | 1987 | 1250 R | 1466 | 400 R | 87 |
| acetone (20146211) | 383 | 856 E | 546 E | 490 E | 451 E | 882 | 24 |
| methanol (20142210) | 499 R | 250 R | 408 R | 200 R | 375 R | 1000 R | 629 (imports 5944 kt) |
| ammonia, per t N (20151075) | 355 R | 400 R | 1167 R | 600 R | 593 R | 2000 R | not reported |
| urea, per t N (20153130) | 525 R | 802 E | 1691 E | 912 E | 827 E | 1520 | 217 (imports 2940 kt N) |
| sulfuric acid, per t H2SO4 (20132434) | 57 R | 59 E | 106 E | 72 E | 76 E | 10 461 | not reported |
| hydrogen, per 1000 m3 (20111150) | 120 R | 195 E | 450 R | 247 R | 231 R | 8.1e9 m3 | 0.1 |

Eurostat energy prices, EU27, without taxes, mean of the two half-years (EUR/MWh): electricity, band IF 70-150 GWh (`nrg_pc_205`):
59.1 (2019), 54.5, 77.6, 169.5 (2022), 145.9 (2023), 111.0 (2024).  Natural gas, band I5, gross calorific value (`nrg_pc_203`):
20.2 (2019), 15.7, 33.3, 85.8 (2022), 53.9, 40.8, 41.2 (2025).

EU reference document on chlor-alkali production (Brinkmann et al., JRC, 2014; PDF read today from the Spanish PRTR mirror, the JRC site
was down): membrane cells use 2300 to 3000 kWh (AC) per tonne of chlorine, median about 2600 (section 3.3.4.3.4); caustic to 50 wt-%
takes 0.4 to 1.5 t of steam per tonne, median 0.7; "in 2012 ... approximately 94 % were used on the same or adjacent sites"; in 2010 imports
8.9 kt and exports 32 kt against 9999 kt produced; chlorine travels "as EDC, VCM and PVC"; by pipe "typically over distances <= 10 km";
the median plant vented 9 % of its hydrogen in 2010 and one vented 53 % (Table 3.27, 64 plants), "no customers".

Hand arithmetic used below.  Reversible cell: 2 F x 2.186 V / 70.906 g = 1.653 MWh per t of chlorine (standard potentials 1.358 and
-0.828 V); the median plant uses 2.6, a factor 1.57.  Methane to hydrogen floor (CH4 + 2 H2O -> CO2 + 4 H2): 1.989 kg/kg, 30.67 kWh of gas
(gross) per kg of hydrogen.  Hydrogen burned: 39.38 kWh/kg (gross).  Urea: 0.5672 t of ammonia per tonne.

## Sections (each: one idea, one example from the tables, one figure that is read)

**1. A plant is a recipe.**  Image first: a kitchen card, "for 1 t of aniline: 1.348 t of nitrobenzene, 69 kg of hydrogen; gives 4.5 t of
steam".  The floor of `tree-of-chemistry` says what chemistry demands; the recipe says what a plant with purges, losses and heat really
takes.  Example 1: aniline, floor 1.3220 against recipe 1.3482: the 2.0 % is the aniline lost in waste water and heavies.  Figure 1: four
recipe cards drawn as bars to scale per tonne of product (feeds left, product and co-products right, heat and power below).  Read: every
bar is from a closed balance; what the bars do NOT show is capital.  Symbol: a_ij, tonnes of i per tonne of j.

**2. A price walks down a chain.**  Hand example before the formula: if hydrogen rises by 1 EUR/kg, ammonia needs 0.180 kg of it, so its
cost rises by 0.18 EUR/kg, and urea needs 0.567 t of ammonia, so +0.102 EUR/kg.  The factors multiply.  Then the general form for a
network: cost c_j = sum_i a_ij p_i + v_j (v_j: everything that is not a network product, EUR/t), solved in order along the chain.
Example 2 (a test against history): gas rose 20.2 -> 85.8 EUR/MWh from 2019 to 2022.  Floor chain: x 30.67 kWh/kg = +2.01 EUR/kg H2;
x 0.1803 = +363 EUR/t ammonia; x 0.567 = +206 EUR/t urea.  Sold unit values moved +668 (292 -> 960 EUR/t NH3) and +544 (245 -> 789 EUR/t
urea).  The cost walk explains 54 % and 38 % of the two moves; the rest is margin (the marginal producer: link `chemical-competition`) and the real plant's
gas use above the floor.  Figure 2: the chain as boxes with the factor on each arrow and two bars under each box (cost walk, observed
move).  Read: the walk is a floor of the move, not a forecast.  CONTROL A: gas price (recorded years 2019-2025 plus a free slider),
margins of every link recomputed by the page formula.

**3. The spread: what a link keeps.**  Spread = product price - sum a_ij p_i.  Example 3: aniline over benzene at the floor 0.8388 t/t:
489 (2019), 636, 1215 (2022), 623, 819 EUR/t.  Example 4, the surprise, checked two ways: toluene to benzene by hydrodealkylation.  The
recipe takes 1.1847 t of toluene; at sold unit values the toluene alone costs 658, 758, 1057, 938, 820 EUR against benzene at 547, 699,
921, 747, 771: the link is under water by 111, 59, 136, 191, 49 EUR/t in all five years (the floor 1.1796 gives 934 against 747 in 2023).
With methane at fuel value (+0.205 t) and hydrogen bought it stays negative in 2023.  Meaning: a route can exist in the network and be
switched off; it runs only when its spread opens, so it CAPS the benzene price at about 1.18 x toluene + costs.  Figure 3: spreads of four
links by year as small multiples.  Read: sign and size; NOT read: profit (no capital, no fixed cost; link `plant-running-cost`).

**4. Two products from one current.**  The cell balance run: 1 : 1.128 : 0.028.  No setting changes the ratio (it is 2 electrons).  So
cost belongs to the PAIR (the electrochemical unit), and the page defines it once.  Example 5: 2023, 333 + 1.128 x 615 = 1027 EUR per
unit; electricity 2.6 MWh x 145.9 = 379 EUR, 37 %; in 2019, 588 and 154 (26 %); 2022, 1179 and 441.  Equation: p_Cl + 1.128 p_NaOH >=
c_unit.  Cost fixes one line in the (p_Cl, p_NaOH) plane; the two markets choose the point on it.  Figure 4: that plane, the cost line of
each year (2019, 2022, 2023, 2024) and the observed point of each year.  Read: every point lies above its line; the points do not slide
along one line (no see-saw in yearly data; said plainly).  Allocation of cost between the two is a convention, never a fact.

**5. Take the buyer away.**  CONTROL B, the chapter's main action: the caustic price from 800 down to 0 EUR/t (and a switch "chlorine
buyer stops").  Example 6: with caustic at 0, chlorine must carry 379 EUR/t of electricity alone in 2023, above its sold value of 333:
the pair is under water before salt, steam and capital.  Example 7: with the chlorine buyer gone there is nothing to decide: chlorine is
not stored and not shipped (94 % used on site), so the cell stops and the caustic customer loses supply.  The same on the hydrogen side:
the median plant vented 9 %, one 53 %, for want of a neighbor.  And on the cracker: ethane makes 9 kg of propylene per tonne of ethylene,
naphtha about 400 to 600; a region that moves to ethane loses its propylene and must make it on purpose.  Figure 5: margin of the pair
against caustic price for three electricity prices, with the break-even marked.  Read: slope is exactly 1.128; NOT shown: what the PVC
chain earns behind the chlorine.

**6. Across the fence: a park as a balance.**  Three shipped plants placed side by side, at their shipped sizes, nothing scaled:
hydrogen header (acetone makes 68.5 kg/h; aniline needs 843.8, hda 215.1: the neighbor covers 6.5 % of the demand), steam header
(aniline raises 37 422 kW as 11 bar steam and uses 1083 kW itself; the acetone plant's vaporizer and two reboilers, all below 390 K, need
1868 kW: 5.0 %), fuel header (hda sends out 1650 kg/h of methane, about 25.4 MW gross, 1650.2 x 15.42 kWh/kg).  Example 8: value of the two links for the acetone
plant at 2025 gas (41.2 EUR/MWh): hydrogen as fuel is worth 39.38 x 0.0412 = 1.62 EUR/kg, as a chemical about 2.0 (the cited value of
`chemical-competition`), so the pipe earns 0.38 x 548 t/y = 0.21 M EUR/y; steam taken instead of fired (boiler 90 %) saves 16 600 MWh of
gas, 0.68 M EUR/y; together about 15 % of the plant's 6.1 M EUR of sales at 490 EUR/t.  Lessons with numbers: the sizes do not match
(6.5 % and 5.0 %), so a park is DESIGNED as a set, and each link makes one plant's stop the other's problem.  Figure 6: the three plants
with three headers, arrow widths to scale, surplus and deficit written on each header.  Read: every header's balance; NOT included: pipe
cost, the purification of the hydrogen (finding 3), reliability.  Links: `utilities-heat-quality` (what 11 bar steam is worth),
`pinch-composite` (heat inside one plant first).  Published cases of parks exist (Jacobsen 2006); none is recomputed here.

**7. What travels.**  Image: a tanker of sulfuric acid at 72 EUR/t cannot pay a 40 EUR/t voyage (SYNTHETIC freight); aniline at
1250 EUR/t does not notice it.  Ratio f = freight / value.  Then the state of the cargo, from the component records: hydrogen boils at
20 K, methane 112 K, ethylene 169 K, propylene 225 K, chlorine 239 K, ammonia 240 K, vinyl chloride 259 K; dichloroethane 357 K and
methanol 338 K are liquids in a plain tank.  Example 9: share of sold production that crosses the EU border (2023): hydrogen 0.1 %,
chlorine 1.2 %, propylene 4.2 %, ethylene 14 %, caustic 23 %, PVC 43 %, dichloroethane 58 %, aniline 87 %, methanol 629 %.  Chlorine
does not travel; its liquid and solid children do.  Figure 7: trade share (log axis) against normal boiling point, one dot per product,
dot area by unit value.  Read: gases left and low, liquids right and high; the exception to name: ethylene, cold and still traded (14 %),
because 7.6 Mt of demand sit beside coasts with terminals; and sulfuric acid, a liquid that stays home because it is cheap.  Link
`chemical-competition` section 11 for delivered cost and netback (not repeated).

**8. Where to build.**  The opening question answered as a comparison of three placements for 100 kt/y of chlorine, by the page's
arithmetic on the tables: (a) cell beside the PVC plant, caustic sold nearby; (b) the same, caustic buyer lost; (c) cell where
electricity is 50 EUR/MWh cheaper, chlorine sent as dichloroethane.  Example 10: (c) saves 2.6 x 50 = 130 EUR per tonne of chlorine;
1 t of chlorine is 1.396 t of dichloroethane (98.96/70.906); so the move pays while freight is below 130/1.396 = 93 EUR per tonne of
dichloroethane, less the ethylene that must then be at the cell.  Then the world pattern in one paragraph, on the trade table only:
methanol and urea are made where gas is cheap and imported (5.9 Mt against 1.0 Mt sold in the EU); chlorine, hydrogen and most ethylene
are made where they are used.  Figure 8: the three placements as stacked bars, EUR per tonne of chlorine.  Limits follow.

## Controls (two, both over recorded tables and stated page formulas, no physics in TypeScript)

A. Feedstock price (gas, or toluene, or electricity; one selector, one slider with the six recorded years as marks): margins of every
   link along the chain.  B. Co-product buyer (caustic price slider; switches "chlorine buyer stops", "hydrogen neighbor leaves").

## Problems (with worked solutions)

1. Benzene rises 200 EUR/t.  By how much does the cost of aniline rise at the floor and at the plant's recipe (through nitrobenzene,
   78.11/123.11 = 0.6345 t/t x 1.3482)?  Answer: floor 0.8388 x 200 = 168; recipe 0.6345 x 1.3482 x 200 = 171 EUR/t, before the
   nitration yield.
2. Electricity at 111 EUR/MWh, chlorine transferred at 214 EUR/t (2024).  Least caustic price that pays electricity plus 150 EUR of other
   costs per unit?  (2.6 x 111 + 150 - 214)/1.128 = 199 EUR/t.  Observed 445.
3. The aniline plant doubles.  Which header of the park changes sign?  None: hydrogen stays in deficit (need 1688 against 68.5 kg/h),
   steam stays in surplus; the student must show both balances.
4. A product worth 300 EUR/t and one worth 1250 EUR/t, same freight of 60 EUR/t (synthetic), same cost advantage of 15 % abroad.  Which
   one is imported?  45 < 60: no; 187.5 > 60: yes.

## Quiz of seven (right answer; why each wrong one tempts)

1. Chlorine price doubles; cost of the cell unchanged.  The caustic price a producer can accept: falls (right); "rises too" tempts
   because both rose in 2022; "unchanged" tempts by treating two products as two plants.
2. Which number fixes the caustic-to-chlorine ratio?  Two electrons per Cl2 (right); voltage, current density, brine strength tempt
   because they do change the electricity.
3. Hydrogen +1 EUR/kg: urea cost rises by about 0.10 EUR/kg (right); 0.18 forgets the second factor; 1.0 forgets both; 0.57 forgets the first.
4. A link with a negative spread every year: is switched off and caps a price (right); "the data are wrong", "it is subsidized", "the
   recipe is wrong" tempt because a shipped flowsheet looks like a running plant.
5. Chlorine crosses the EU border at 1 % and dichloroethane at 58 % because of state and hazard of the cargo (right); "chlorine is
   cheap" (333 against 300 EUR/t: it is not cheaper), "nobody needs chlorine abroad", "tariffs".
6. The acetone plant's hydrogen covers 6.5 % of the neighbor's need.  The park still pays the neighbor's full hydrogen plant minus 6.5 %
   of its gas (right); "the neighbor needs no hydrogen plant", "the link is worthless", "the acetone plant should be scaled 15 times" (its
   market decides its size).
7. With the caustic buyer gone and no storage, the chlorine output must fall or the caustic be sold at any price (right); "chlorine
   output is unaffected", "the cell makes less caustic per tonne", "caustic can be vented".

## Recorder plan

`bin/curate/c139_network_rows.py` -> `gui/src/ui/methods/chemicalNetworkTable.json`; `--check` re-runs the five fast cases and compares
the stored Eurostat rows by hash (no network in `--check`; a `--refresh-public` flag fetches and stamps the date).
* Runs (copies in a temporary folder): `plant/hda`, `plant/acetonePlant`, `steady/reactors/cracking01_ethane_sundaram_froment` (seconds
  each); `plant/aniline01_gas_phase` (the slow one: 9 min by this session's clock with other work on the machine; run once, last); the
  cell balance written by the recorder from `conversion01_hda` (five components, one reaction, `0/feed` and `0/product`); hydrogen per
  kilogram of ammonia READ from `chemicalCompetitionTable.json` (one home).  Boiling points by `choupoProps` (`bubbleT` of each pure at
  1 atm) rather than copied from the records.
* Public rows: 16 PRODCOM products x 6 years, two energy series, each with dataset, code, flag and fetch date; the BREF values typed once
  with page and section.  Routes record bands read from `data/standards/routes/feedstocks.dat` by the recorder, not copied.
* Page arithmetic lives in `chemicalNetworkFacts.ts`: products of factors, spreads, the pair's line, header balances, shares.

## Theory Guide section

`sec:chemical-network-recipes-and-pairs`: (1) recipe a_ij from a closed balance, against the floor nu_i M_i / (nu_j M_j) x 1/y as the
`conversionReactor` evaluates it (`src/unitOperations/reactor/ConversionReactor.cpp`, extent xi = X n_lim / |nu_lim|); (2) cost walk
c_j = sum_i a_ij p_i + v_j and its matrix form c = (I - A^T)^-1 v for a network without price-setting co-products; (3) the pair
constraint p_1 + r p_2 >= c_unit with r = nu_2 M_2 / (nu_1 M_1), why allocation is a convention; (4) Faraday: w = z F U / (M eta),
reversible 1.653 MWh/t; (5) header balance of a park; (6) f = freight/value and the break-even freight of example 10.  States that the
engine prices one plant (`EconomicsPass`) and that every network price is page arithmetic.  EduTools Guide section, `docs/ai`, PDFs.

## References (verified today; none invented)

* Stadtherr, M. A.; Rudd, D. F. (1976). Systems study of the petrochemical industry. Chem. Eng. Sci. 31, 1019-1028.
  doi 10.1016/0009-2509(76)87022-4 (Crossref record; the paper not read: cite for the idea of the industry as one linear network).
* Chertow, M. R. (2000). Industrial symbiosis: literature and taxonomy. Annu. Rev. Energy Environ. 25, 313-337.
  doi 10.1146/annurev.energy.25.1.313 (Crossref record).
* Jacobsen, N. B. (2006). Industrial symbiosis in Kalundborg, Denmark: a quantitative assessment of economic and environmental aspects.
  J. Ind. Ecol. 10(1-2), 239-255. doi 10.1162/108819806775545411 (Crossref record; names a public site, no company named on the page).
* Ehrenfeld, J.; Gertler, N. (1997). Industrial ecology in practice: the evolution of interdependence at Kalundborg. J. Ind. Ecol. 1(1),
  67-79. doi 10.1162/jiec.1997.1.1.67 (Crossref record).
* Brinkmann, T.; Giner Santonja, G.; Schorcht, F.; Roudier, S.; Delgado Sancho, L. (2014). Best Available Techniques (BAT) Reference
  Document for the Production of Chlor-alkali. JRC91156 (READ: sections 1.4, 3.3.4.3.4, Table 3.27).
* Eurostat DS-059358, `nrg_pc_205`, `nrg_pc_203` (READ through the public API; reuse allowed with the source named).
* Already in `lessonReferences.json` and reused with their exact wording: Williamson (1999), Lieberman (1991), Ren, Patel, Blok (2006).

## Limits the page states

Unit values are not prices: yearly means of what was SOLD, rounded or estimated where flagged, and blind to what sites use themselves
(most chlorine and hydrogen).  Recipes are those of four teaching flowsheets, not of running plants.  No capital, no fixed cost, no
contract appears in a spread.  Freight is synthetic.  The park is three plants that happen to be shipped: nobody designed them as a set.
The cost walk is linear: no substitution, no change of route when a price moves.  The cell's electricity is the median of a 2014 survey.

## Risks

* PRODCOM rounding (R) makes chlorine, vinyl chloride, methanol and ammonia unit values coarse (chlorine 2023 is 800/2400 M): the page
  must print the flag and never give more than two digits for them.  Eurostat revises: the recorder stamps the date; a gate on the hash.
* The toluene/benzene finding rests on unit values of different sellers; it is checked two ways and holds in five years of five, but the
  text must say "at sold unit values", not "the route loses money".
* Example 8 mixes a 2025 gas price with shipped plant sizes and a cited hydrogen value from another chapter: keep both read from one home.
* `aniline01_gas_phase` is slow and its steam surplus exists only because the case has no feed-effluent exchange (finding 4).
* Temptation to draw the whole industry: eight sections, three chains, one pair, one park.  Nothing else.

## Engine findings (numbers; nothing fixed)

1. `conversionReactor` on NaCl/NaOH: "energy balance cannot close: component(s) 'NaCl', 'NaOH' have no enthalpy datum"; duty not
   reported.  No electrolysis unit exists; a cell's power cannot come from the engine.
2. No shipped unit splits a stream by component and no response is a component flow, so a priced co-product network is not a case
   (`ResponseExtractor.cpp:106-131`).  Cell mass closure 100.0013 % (6 g/h on 477 kg/h, molar masses of the records).
3. `acetonePlant`: the absorber recovers 9.7 % of the acetone in the gas (`recovery_acetone` 0.0972); 416 kg/h of acetone, 21 % of what the
   reactor makes, leaves in `offgas`, which is 80 % acetone by mass (H2 68.3 kg/h of 522.5).  The README's "85 % of Luyben" is mostly this.
4. `aniline01_gas_phase`: 38 355 kW of hot oil in and 37 422 kW of steam out with no exchange between them (the case names it as a weak
   point): its "steam export" is an artifact of the flowsheet.
5. `acetonePlant` C1: reboiler 981.8 kW against its own envelope 1130.5 kW (the run's advisory; constant molar overflow).
6. `hda`: 14.4 kg/h of hydrogen and 1650 kg/h of methane leave with no fuel credit possible in the case (no economics block in any of
   the four plants).

## As built, 2026-12-25

What the build changed or measured differently from the note above.  All public figures were fetched again on this date; the designer's local copy
had no 2023.

* **Reference year 2024, not 2023.**  Eurostat's rounding base is the half-width of the true range.  Chlorine of 2023 is 800 +- 400 M EUR over
  2400 +- 600 kt, 133 to 667 EUR/t: it says nothing.  A unit value whose range is wider than a factor of two is refused by the page.  Chlorine is
  usable in 2019 (160), 2021 (260), 2022 (300) and 2024 (210); 2020 has no value.
* **Electricity of the largest band.**  100 kt/y of chlorine takes 260 GWh, which is band IG (150 GWh and more), not IF.  2024: 103.4 EUR/MWh, 269 EUR
  per tonne of chlorine; the note's 379 against 333 of 2023 became 269 against 210 of 2024, and the conclusion holds over the whole range of 210.
* **Trade over total production, not over sold production.**  Half of the chlorine and 84 % of the vinyl chloride are never sold.  Chlorine 0.44 %,
  dichloroethane 13 % (note: 1.2 and 58), aniline 27 % (87), PVC 38 % (43).
* **"Sulfuric acid stays home because it is cheap" is false**: 28 % crosses the border at about 76 EUR/t.  The section now uses it as the third reason:
  a coupled product travels at any price.  Ammonia and chlorine boil at the same temperature and trade 19 and 0.4 %: the boiling point is no law.
* **Recipes per tonne in the product stream**: toluene 1.1987 (note 1.1847, per tonne made), isopropanol 1.352, steam of the aniline plant's own
  columns 8.2 MW (note 1.1).
* **The park.**  Architect's correction 1: the steam surplus is a property of the drawing (37.4 MW raised, 38.4 MW of hot oil bought).  Direct
  exchange leaves nothing; an upper bound for 11 bar steam after the feed above 457 K and the plant's columns is 7.9 MW.  The benzene plant has the
  same shape (20.5 in, 21.8 out).  The acetone plant loses 416 kg/h of acetone in its hydrogen gas, worth more than both links: the second case of
  "first inside the fence".  The fuel header was dropped.
* **The walk of the price** is held against history on two products: the feed gas explains 42 % of the rise of ammonia and 42 % of that of urea
  from 2019 to 2022, and the factor 0.567 carries the whole rise of ammonia into urea (545 against 549 EUR/t).
* Four placements instead of three: with and without the caustic buyer at both places.  The buyer is worth 502 EUR/t, the cheap electricity 74 after the
  synthetic freight.
* The aniline plant is not re-run: its recipe is read from the shipped `expected` record, which carries every number needed.
* References: Stadtherr and Rudd 1976, Chertow 2000, Ehrenfeld and Gertler 1997 and Jacobsen 2006 matched on Crossref, not read.  The EU reference
  document was read in the sections quoted.
* Rejected alternative: a price index in place of unit values.  An index has no euro per tonne, so no recipe can be multiplied by it.

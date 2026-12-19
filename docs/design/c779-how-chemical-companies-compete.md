# C779 -- how chemical companies compete: one plant, eight producers, one price

Design, 2026-12-19.  Item C779 of `BACKLOG.tsv` (Vítor, 2026-12-19: the
students "parecem raposas criadas em cativeiro e que não sabem como funciona
o mundo lá fora").  An EduTool chapter, handbook tone, engineer's point of
view: the industry cost curve and who sets the price, the capacity cycle,
commodity against specialty, integration and contracts, licensing and
patents, barriers to entry.  The row's rule: a statement with no engine
number carries a verified reference or is not written.

This design decides: the plant behind the cost curve and what it prints
under overrides (measured), what ten existing chapters already teach and
where this one links, the steps with the row behind each number, the two
charts, the knobs, the homes, the references (each verified or struck), the
slices -- the FIRST of which ships a live cost curve and cycle from one
builder -- and what the engine lane (Main) is asked.

Every number below was measured on 2026-12-19 with the primary binary
(`/home/user/choupo/choupoSolve`, banner commit bcdd916e82) on scratch copies
of `tutorials/plant/ammoniaPEQ02_feasibility150bar` edited by the scalar
substitutions section 10 lists, or read from a shipped golden `expected`
named with its row.  "Designer's arithmetic" marks a ratio or difference of
mine.  The design writes no economics and moves no number.

## 0. Bad news first

1. **The engine knows one plant, not an industry.**  No case holds several
   producers of one product, and no capacity of any real producer is in the
   repository.  The cost curve of this chapter is therefore built from ONE
   shipped flowsheet run eight times under scalar overrides (hydrogen cost,
   scale), each producer's width being the engine's own annual production.
   The eight-producer "industry" is a declared construction, said on the
   page in one sentence (rule M-4); what is real in it is every cost, and
   every hydrogen cost is a cited figure already in the case's provenance.
2. **"Route" is inside a price.**  The requested difference of ROUTE exists
   in the engine only as the price of the hydrogen bought at the fence: the
   electrolyser and the reformer are outside the battery limit
   (`constant/economics` header of the case).  The curve shows natural-gas
   hydrogen without capture (1.7, 2.0, 3.9 EUR/kg), with capture (2.8), an
   auction offtake (4.95) and renewable hydrogen (8.0), all from the one
   public report the case cites (ACER 2025, pp. 26, 40, 50).  The 50 bar
   sibling case is a speculation about a catalyst and is NOT a producer.
   `route-screening` screens routes by thermodynamics
   (`steady/reactors/screen01_methanol_routes`), with no cost; the olefins
   cases are three property comparisons (`props/compare/olefins0{1,2,3}`):
   neither carries an economics run.  LOCATION as a utility price was not
   measured (no scalar key: the electricity price is a catalogue record,
   moved only by `sensitivity { utility.electricity }` as a relative band).
3. **On cited European numbers nobody on the curve earns the cost of
   capital at the public price.**  The declared market price, 0.530 EUR/kg
   (Eurostat import unit value, 2025), lies between the cash cost (0.5247)
   and the full cost (0.5496) of the cheapest producer and below the cash
   cost of the other seven.  That is a finding the page states (step 5), not
   a defect; the producers that make 0.530 possible are outside the cited
   set, and no number for them is written.
4. **Scale barely moves this plant's cost.**  Sixteen times the capacity
   lowers the cash cost by 7 % (0.6234 to 0.5807 EUR/kg, designer's
   arithmetic on two runs); the hydrogen price from 1.7 to 8.0 raises it
   3.7 times.  The capital exponent measured on the case is 0.71 to 0.83
   (0.77 over 16x), not 0.6.  The chapter teaches what the run says: in a
   plant whose variable cost is 94 % of its yearly cost (table 2.6), the
   feedstock decides and scale is second order.  Labour does not move with
   scale at all (`C_OL` is the same 1 114 403 EUR/yr in the five runs: the
   Turton operator count reads the number of units, not their size).
5. **A capacity knob is eleven scalars.**  The compressors are specified by
   shaft power and the tear by flows: scaling the plant moves three feed
   flows, four `W_shaft` and four tear seeds together.  It runs (0.25x to 4x
   converged), but it is a generator's job, not a slider's.  Scale is in the
   RECORDED table; the live knobs are prices and the operating rate.
6. **The engine's "variable" and "cash" costs are Turton's.**  Variable =
   `1.23 (C_RM + C_UT + C_WT)`, cash = `COM_d` (no depreciation), full = the
   break-even price at NPV = 0 (`src/postProcessing/EconomicsPass.cpp`, the
   break-even block printed on every run).  A trade publication's "cash
   cost" has its own perimeter; `sines-pta` quotes one (`sinesPtaLesson.ts:424`)
   and the page keeps the two apart by name.
7. **Take-or-pay and formula pricing are not in the grammar.**  Revenue is
   price times production; no clause decouples them.  The chapter shows the
   two RISKS a contract moves (volume: the operating rate; feedstock price:
   a product price that follows it) as two families of runs, and asks Main
   for the clauses (requests E2, E3).  The indexed price is an INPUT the
   page computes from a declared pass-through, never a result.
8. **Five of the thirteen steps rest on references, not runs** (five
   forces, generic strategies, experience curve, pre-emptive capacity,
   transaction costs).  Nineteen records were verified today (section 7);
   three candidates are struck.  No page of any of them was read: the
   chapter cites each for what its title and abstract state and no more.
9. **No industry example with numbers is written** beyond what `sines-pta`
   already holds from documents (a spread below the cash cost of most
   producers).  The titanium dioxide and petrochemical histories are named
   only through their verified records.
10. No screen was seen; the WASM engine was not run on the overridden case
    (`front-end-loading` reads the same case); PDFs not rebuilt.
11. The header of `tutorials/plant/ammoniaPEQ_baseCase/constant/economics`
    carries result numbers ("about 1.69 EUR/kg", "0.1803 x 2.0 = 0.36"): a
    header carries no result (builder brief, section 1).  Reported (E5).

## 1. The principle, as rules a builder can check

A company is a plant on a curve: an engineer who can size the plant must
be able to place it among the others and say who sets the price.

* **M-1  One plant, eight producers.**  Every producer is
  `plant/ammoniaPEQ02_feasibility150bar` under overrides, in ONE generated
  table (`chemicalCompetitionTable.json`, generator with `--check`); each
  hydrogen cost is a figure of the case's own `provenance` and the table
  carries its source sentence.  A test holds producer C (no override) equal
  to the case's golden rows.
* **M-2  Three costs, three questions.**  Variable cost per kg (below it
  the plant stops), cash cost per kg (below it the plant loses cash every
  year), full cost per kg (below it nobody builds).  Each is an engine row
  or ONE page ratio in one function marked `page`.
* **M-3  The price is read, never typed.**  The price of the constructed
  market is the cash cost of the marginal producer, looked up on the table
  by one `page` function; the public price is the case's declared price.
* **M-4  The construction is declared once**, where the curve first
  appears: eight plants, their widths the engine's annual production, no
  real company behind any of them.
* **M-5  No second derivation.**  Cost of manufacture, NPV, break-even,
  sensitivity, the six-tenths rule, patents and the PTA appraisal are marks
  to their homes (section 5).
* **M-6  A statement without an engine number carries a `lessonReferences`
  key of section 7 or is not written.**  No sentence states what a named
  company did.

## 2. What the engine gives (measured)

The case: `tutorials/plant/ammoniaPEQ02_feasibility150bar` (ammonia,
1200 t/day, hydrogen and nitrogen bought at the fence; 733 golden rows;
0.5 s native per run, eight runs in 4 s).  The larger
`ammoniaPEQ_baseCase` takes 76 s and is not the witness.

Shipped golden rows of the case (producer C): `kpi economics`
`productionCostPerKg 0.591202486397`, `breakEven_price_ProductNH3
0.61715210251`, `breakEven_price_H2Feed 1.61287693274`,
`breakEven_operating_variable 219285918.681`, `breakEven_operating_fixed
15277400.9153`, `C_RM 145868073.947`, `C_UT 32413160.7528`, `FCI
42028905.8397`, `NPV -201518105.272`, `sens_price_ProductNH3_NPV_low
-548356734.752` (0.380), `sens_price_ProductNH3_NPV_high 173067614.567`
(0.692).

### 2.1 The eight producers (scratch runs; cost in EUR per kg of ammonia)

Annual production = 13.7007 kg/s x 7884 h x 3600 (the run's revenue line
and `streamFactor`); variable = `breakEven_operating_variable` / annual
production (page ratio); cash = `productionCostPerKg`; full =
`breakEven_price_ProductNH3`.  Sorted by cash cost.

| id | hydrogen, EUR/kg (source in the case) | scale | capacity, kt/yr | cumulative | variable | cash | full | FCI, M EUR | NPV at 0.530, M EUR |
|---|---|---|---|---|---|---|---|---|---|
| A | 1.7 (IEA low, methane, no capture; ACER p. 50) | 1 | 388.9 | 388.9 | 0.4974 | 0.5247 | 0.5496 | 42.0 | -45 |
| B | 2.0 (ACER p. 40, conventional, 2025) | 4 | 1555.4 | 1944.3 | 0.5639 | 0.5807 | 0.6026 | 128.0 | -672 |
| C | 2.0 (the case as shipped) | 1 | 388.9 | 2333.2 | 0.5639 | 0.5912 | 0.6172 | 42.0 | -202 |
| D | 2.0 | 0.25 | 97.2 | 2430.4 | 0.5639 | 0.6234 | 0.6571 | 15.2 | -73 |
| E | 2.8 (reforming with capture; ACER p. 40) | 1 | 388.9 | 2819.2 | 0.7413 | 0.7686 | 0.7973 | 42.0 | -618 |
| F | 3.9 (IEA high; ACER p. 50) | 1 | 388.9 | 3208.1 | 0.9852 | 1.0125 | 1.0449 | 42.0 | -1191 |
| G | 4.95 (auction offtake; ACER p. 26) | 1 | 388.9 | 3596.9 | 1.2180 | 1.2453 | 1.2813 | 42.0 | -1737 |
| H | 8.0 (renewable; ACER p. 40) | 1 | 388.9 | 3985.8 | 1.8942 | 1.9215 | 1.9679 | 42.0 | -3325 |

Also measured: hydrogen at 7 and 10 (cash 1.6998, 2.3649); scale 0.5 and 2
at hydrogen 2.0 (cash 0.6027, 0.5845; FCI 24.96, 71.92 M EUR).  The cash
cost is linear in the hydrogen price (slope 0.2217 EUR/kg per EUR/kg,
designer's arithmetic; the hydrogen bought is 0.1802 kg per kg of ammonia
and Turton's factor is 1.23).  The break-even hydrogen price does not move
with the hydrogen price (1.6129 in every run of scale 1) and moves with
scale (1.435 at 0.25x, 1.677 at 4x).

### 2.2 Scale (hydrogen 2.0)

| scale | FCI, M EUR | exponent to the next | cash | full |
|---|---|---|---|---|
| 0.25 | 15.21 | 0.714 | 0.6234 | 0.6571 |
| 0.5 | 24.96 | 0.752 | 0.6027 | 0.6319 |
| 1 | 42.03 | 0.775 | 0.5912 | 0.6172 |
| 2 | 71.92 | 0.832 | 0.5845 | 0.6080 |
| 4 | 127.99 | (0.768 over 16x) | 0.5807 | 0.6026 |

### 2.3 Operating rate (`streamFactor`, hydrogen 1.7)

| rate | cash | full | NPV at 0.530, M EUR | NPV at 0.692, M EUR |
|---|---|---|---|---|
| 0.5 | 0.5465 | 0.5881 | -74.7 | 133.4 |
| 0.6 | 0.5383 | 0.5736 | -67.3 | 182.4 |
| 0.7 | 0.5325 | 0.5633 | -59.9 | 231.4 |
| 0.8 | 0.5281 | 0.5556 | -52.6 | 280.3 |
| 0.9 | 0.5247 | 0.5496 | -45.4 | 329.2 |
| 0.95 | 0.5233 | 0.5471 | -41.7 | -- |

The engine's `streamFactor` scales production, raw materials and utilities
together; the fixed part does not move.  At a price under the full cost a
lower rate LOSES LESS only when the price is under the variable cost; here
(0.530 above 0.4974) every extra tonne still helps.

### 2.4 Price of the product (the cycle; golden rows of C, and A)

C at hydrogen 2.0: NPV -548.4 M EUR at 0.380, -201.5 at 0.530, +173.1 at
0.692 (IRR 41.7 %) -- the two ends are the lowest and highest MONTHLY import
unit value of 2025 (June, November; the case's provenance).  A at hydrogen
1.7: -392.2, -45.4, +329.2 (IRR 69.5 %), and +810.2 at 0.900.  NPV is linear
in the price (slope 2312 M EUR per EUR/kg for C, designer's arithmetic).

### 2.5 A price that follows the feedstock (base: hydrogen 1.7, product 0.692)

Indexed price = 0.692 + 0.18025 (h - 1.7): the pass-through of the
hydrogen bought per kg of ammonia (input computed by the page).

| hydrogen | NPV, fixed price | NPV, indexed price | indexed price |
|---|---|---|---|
| 1.7 | 329.2 | 329.2 | 0.692 |
| 2.0 | 173.1 | 298.1 | 0.74607 |
| 2.8 | -243.4 | 215.1 | 0.89027 |
| 3.9 | -816.0 | 100.9 | 1.08855 |

The indexed NPV still falls: the pass-through covers the hydrogen and not
the 0.23 Turton lays on it.  The page says which party carries the rest.

### 2.6 Commodity against specialty (golden rows, no run)

| case | variable, M EUR/yr | fixed, M EUR/yr | variable share | cash per kg | operating break-even |
|---|---|---|---|---|---|
| ammonia C | 219.29 | 15.28 | 0.935 | 0.5912 | none at 0.530 |
| `batch/plant/apalutamide01_tablets` | 8.46 | 18.84 | 0.310 | 2352.26 | 0.396 |
| `batch/plant/donepezil01_tablets` | 1.14 | 16.68 | 0.064 | 342.61 | 1.204 |

Rows `breakEven_operating_{variable,fixed,fraction}`, `productionCostPerKg`;
shares are designer's arithmetic.  The tablets' prices are the cases' own
declarations and are named as such.

## 3. What the neighbours already teach (link, never repeat)

| chapter | holds | this chapter does |
|---|---|---|
| `plant-running-cost` | cost of manufacture, cash flow, NPV, three break-evens (`plantRunLesson.ts`, step 5), sensitivity (step 6), FOB/CIF and apparent consumption (step 7); homes `operating-cost`, `cash-flow`, `net-present-value`, `discount-rate`, `break-even` | marks; never derives |
| `plant-cost` | fixed capital, `six-tenths-rule`, `capital-cost` | marks; sets the measured 0.77 beside the rule |
| `economics-errors` | eight errors | seeAlso |
| `economics-from-zero` (C525, being built) | the three statements | seeAlso once it is live |
| `front-end-loading` | the same ammonia family by stage | one sentence and a mark; shares the case, so one-number test |
| `demand-forecast` | the demand side, capacity factor | step 6 links: demand is the line this chapter draws |
| `sines-pta` | one commodity plant appraised from documents; a spread below the cash cost of most producers (`sinesPtaLesson.ts:424, 608`); "seven questions before signing" (`:536`) | steps 6 and 13 link; the questions are not rewritten |
| `patent-expiry`, `ip-strategy` | price erosion after exclusivity, patent against secret, licences and pools (`ipStrategyLesson.ts:464`) | step 11 links |
| `product-to-investment` | `production-capacity`, `economic-potential` | marks |
| `route-screening`, `site-process-price`, `campaign-plan` | routes by thermodynamics; site ranking; the shared batch line | seeAlso |

C139 (economics of the chemical network and industrial parks) is a ROADMAP
item: step 9 names the shared site as the subject of a chapter to come and
writes nothing more.

## 4. The chapter

Tool id `chemical-competition`; label "Competition"; title "How chemical
companies compete"; blurb "Cost curve, marginal producer, capacity cycle,
contracts and barriers to entry." (twelve words).  Place: branch 6, node
`economics` ("Costs and risk"), after `demand-forecast` and before
`patent-expiry` (demand, then supply and price, then exclusivity); the
node's intro count moves from nine to ten.  No new node.

Steps (K1 ships 1-6; K2 7-10; K3 11-13):

1. **The same product, eight producers.**  Table 2.1 from the generated
   table; the declaration of M-4; what differs (hydrogen cost with its
   source sentence, scale) and what is the same (flowsheet, prices of
   everything else).  Home `commodity-chemical` (a product bought on
   specification from any producer: an operational definition, stated
   without a reference).
2. **Three costs of one producer.**  Producer C, golden rows of 2: the
   variable, cash and full cost and the question each answers (M-2).
   Homes `cash-cost` (terms: cash cost, variable cost named inside it).
   Marks `break-even`, `operating-cost`.
3. **The cost curve and who sets the price.**  CHART 1: steps of width =
   capacity and height = cash cost, sorted; a second, lighter outline at
   the full cost; a vertical demand line; the horizontal price at the
   marginal producer's cash cost.  KNOB demand, 300 to 3900 kt/yr, default
   2300 (page lookup; with all eight producers the marginal producer is C).
   Homes `cost-curve`, `marginal-producer`.
4. **Who earns and who closes.**  For each producer the margin over cash
   cost and over full cost at the price of step 3 (page differences on the
   table); LIVE RUN: producer C priced at the price of step 3 (override of
   the product `price`), the engine's NPV and IRR beside it.  Producers
   right of the demand line do not run; a producer between its variable and
   its cash cost runs and loses.
5. **The public price on the curve.**  The case's declared 0.530 EUR/kg
   with its provenance sentence drawn as a second horizontal line; bad news
   3 as the page's statement; the break-even hydrogen price of C (1.6129)
   as the price under which a buyer of hydrogen pays.
6. **Capacity arrives in lumps.**  TOGGLE "producer B starts" (1555 kt/yr,
   64 % of the capacity of the other seven, designer's arithmetic): at a
   demand of 2300 the marginal producer goes from H (1.9215) to C (0.5912)
   and the industry operating rate from 0.946 to 0.577 (page ratios).
   CHART 2: price and the margin of C against the industry operating rate
   as the demand knob sweeps.  The NPV of C at the two prices by two live
   runs; beside them the two golden ends of a real year (-548.4 and +173.1
   M EUR at 0.380 and 0.692).  Homes `operating-rate`, `capacity-cycle`.
   Links: `demand-forecast`, `sines-pta`.  Why capacity is added in large
   units: Lieberman 1987b, Gilbert & Lieberman 1987.
7. **What decides the cost: feedstock, then scale.**  Table 2.2; the
   measured exponent beside `six-tenths-rule`; table 2.1's span.  LIVE KNOB
   hydrogen price of C, 1.5 to 10 EUR/kg (one override; cash and full cost
   and the break-even move, the break-even hydrogen price stays).
   Reference for plant scale in chemicals: Haldi & Whitcomb 1967,
   Lieberman 1987c.
8. **Commodity against specialty.**  Table 2.6: where the cost sits; cost
   leadership (scale, feedstock, integration, location) against
   differentiation (performance in the customer's process, qualification,
   price on value): Porter 1980.  Home `specialty-chemical`.  seeAlso
   `campaign-plan`.  What the engine does not price (qualification, value
   in use) is stated as the limit of the table, with the reference.
9. **Integration.**  The case's own finding (a plant buying hydrogen at a
   cited cost does not pay; the break-even hydrogen price) as the engineer's
   form of make-or-buy; backward and forward integration and the shared
   site defined; Williamson (reprint record), Lieberman 1991; C139 named.
   Home `vertical-integration`.
10. **Contracts: who carries which risk.**  Two families of runs on the
    base of 2.5: volume (table 2.3, column 0.692: NPV 133 to 329 M EUR
    between rates 0.5 and 0.9) and feedstock price (table 2.5, fixed
    against indexed).  LIVE KNOBS operating rate 0.5 to 0.95, pass-through
    0 to 1.23 x 0.18025.  Take-or-pay moves the first risk to the buyer,
    a formula price the second: Masten & Crocker 1985, Joskow 1987.  Homes
    `take-or-pay`, `formula-pricing`.
11. **Licensing, patents and generics.**  A licence as a row: the royalty
    of `economics04` (`royalty_total 1153484.39826`, `royalty_years 6`,
    golden); links to `ip-strategy` and `patent-expiry`; licensing in the
    chemical industry: Arora 1997, Arora & Fosfuri 2003.
12. **Barriers to entry.**  The capital (FCI rows), scale, access to the
    feedstock (step 7), the experience curve (Lieberman 1984), capacity
    built ahead of demand (Spence 1977, Dixit 1980, Lieberman 1987a,
    Ghemawat 1984), the five forces as the checklist that holds them
    (Porter 1979).  Homes `barrier-to-entry`, `experience-curve`.
13. **Questions an engineer asks of a strategy.**  Ten questions, each
    ending in the step and the row that answers it (where is this plant on
    the curve; who is the marginal producer and what moves that producer's
    cost; which capacity is announced; how much of the cost is feedstock;
    who carries the volume and the price risk; what a licence costs per kg;
    what the plant is worth at the bottom of the cycle).  The seven
    questions of `sines-pta` are linked, not repeated.

Quiz (six, keys computed from the table): the marginal producer at a given
demand; the price after B starts; which producers run at a loss between
variable and cash cost; the cash cost of C at hydrogen 2.8 by the measured
slope against the table's E; variable share of two cases; which risk an
indexed price leaves with the seller.  Four open problems with worked
solutions on table rows.  Limits section: bad news 1, 2, 3, 6, 7, 8.

## 5. Homes (checked against `generated/conceptLinks.json`, 159 concepts)

EXIST and are marked only: `break-even`, `operating-cost`, `cash-flow`,
`net-present-value`, `discount-rate` (`plant-running-cost`); `capital-cost`,
`six-tenths-rule` (`plant-cost`); `production-capacity`,
`economic-potential` (`product-to-investment`).

NEW, homed here (none of these ids or terms exists today): `cost-curve`,
`marginal-producer`, `cash-cost`, `operating-rate`, `capacity-cycle`,
`commodity-chemical` (K1); `specialty-chemical`, `vertical-integration`,
`take-or-pay`, `formula-pricing` (K2); `barrier-to-entry`, `experience-curve` (K3).
Other senses to pin with a written reason: "operating rate" against
`demand-forecast`'s capacity factor and the engine's `streamFactor` (the
card says: the fraction of the nameplate capacity in use, of a plant or of
an industry); "cash cost" in the quotations of `sines-pta` (another
perimeter, bad news 6).  Marks in the neighbours (K3): `sines-pta`,
`demand-forecast`, `plant-running-cost` step 5, `plant-cost`,
`patent-expiry`, `front-end-loading`, `product-to-investment`.

## 6. Cases to build

None for K1 to K3: every producer is the shipped case under overrides and
the generator records them.  The generated table is the one new artefact
(`bin/curate/c779_cost_curve.py`, built-engine kind, precedent
`c733_packing_runs.py` at `bin/curate/generated_artefacts.py:128-131`).

## 7. References (bibliographic records verified 2026-12-19; no page read)

Verified on Crossref by DOI:
* Lieberman 1984, "The Learning Curve and Pricing in the Chemical
  Processing Industries", RAND J. Econ. 15(2) 213, 10.2307/2555676.
* Lieberman 1987a, "Excess Capacity as a Barrier to Entry: An Empirical
  Appraisal", J. Ind. Econ. 35(4) 607, 10.2307/2098590.
* Lieberman 1987b, "Postentry Investment and Market Structure in the
  Chemical Processing Industries", RAND J. Econ. 18(4) 533, 10.2307/2555640.
* Lieberman 1987c, "Market Growth, Economies of Scale, and Plant Size in
  the Chemical Processing Industries", J. Ind. Econ. 36(2) 175,
  10.2307/2098411.
* Lieberman 1991, "Determinants of Vertical Integration: An Empirical
  Test", J. Ind. Econ. 39(5) 451, 10.2307/2098455.
* Gilbert & Lieberman 1987, "Investment and Coordination in Oligopolistic
  Industries", RAND J. Econ. 18(1) 17, 10.2307/2555532.
* Ghemawat 1984, "Capacity Expansion in the Titanium Dioxide Industry",
  J. Ind. Econ. 33(2) 145, 10.2307/2098506.
* Spence 1977, "Entry, Capacity, Investment and Oligopolistic Pricing",
  Bell J. Econ. 8(2) 534, 10.2307/3003302.
* Dixit 1980, "The Role of Investment in Entry-Deterrence", Econ. J.
  90(357) 95, 10.2307/2231658.
* Haldi & Whitcomb 1967, "Economies of Scale in Industrial Plants",
  J. Polit. Econ. 75(4) 373-385, 10.1086/259293.
* Arora 1997, "Patents, licensing, and market structure in the chemical
  industry", Research Policy 26(4-5) 391-403,
  10.1016/S0048-7333(97)00014-0.
* Arora & Fosfuri 2003, "Licensing the market for technology", J. Econ.
  Behav. Organ. 52(2) 277-295, 10.1016/S0167-2681(03)00002-7.
* Williamson, "The Vertical Integration of Production: Market Failure
  Considerations", as reprinted in Firms, Markets, and Hierarchies (Oxford
  University Press, 1999) 17-31, 10.1093/oso/9780195119510.003.0002.  The
  1971 journal record was not verified and is not cited.
* Chandler 2005, Shaping the Industrial Century (Harvard University
  Press), 10.4159/9780674029378 -- optional, for the history only.

Verified on public bibliographic pages (web search, general queries):
* Porter 1979, "How Competitive Forces Shape Strategy", Harvard Business
  Review 57(2) 137-145 (publisher's reprint index; no DOI).
* Masten & Crocker 1985, "Efficient Adaptation in Long-Term Contracts:
  Take-or-Pay Provisions for Natural Gas", Am. Econ. Rev. 75(5) 1083-1093
  (EconPapers record of the journal; OSTI abstract).
* Joskow 1987, "Contract Duration and Relationship-Specific Investments:
  Empirical Evidence from Coal Markets", Am. Econ. Rev. 77(1) 168-185
  (IDEAS and EconPapers records of the journal).
* Porter 1980, Competitive Strategy: Techniques for Analyzing Industries
  and Competitors (Free Press); chapter 2 "Generic Competitive Strategies"
  (table of contents seen through a secondary copy; the first edition's
  ISBN was not found: the builder confirms on a library catalogue or cites
  the 1998 printing, ISBN 0-684-84148-7).
* Arora, Landau & Rosenberg (eds.) 1998, Chemicals and Long-Term Economic
  Growth (Wiley, ISBN 0471182478; library catalogue) -- optional.

STRUCK (not verified to a primary record today): Williamson 1971 in the
American Economic Review; Spitz 1988, Petrochemicals: The Rise of an
Industry (only two reviews of it were found); any textbook of industrial
organisation for the supply curve (the curve is built from runs and needs
none).  The two public price sources (ACER 2025; Eurostat DS-045409) are
the case's provenance and are quoted from it, not re-read.

## 8. Slices

Review first, in parallel with K1 (the row asks for an independent review;
K1 holds engine numbers only and does not wait for it).

* **R0 (Fable, reviewer, short).**  Challenge sections 2 and 4 against the
  code: the three cost definitions against `EconomicsPass.cpp`; the
  construction of M-4; whether step 5's sentence is supported by the
  provenance text; the reference list against M-6.
* **K1 (Sonnet, tonight; the first live version: steps 1-6).**
  Owns: `bin/curate/c779_cost_curve.py` (+ `generated_artefacts.py` row,
  `REUSE.toml`), `gui/src/ui/methods/chemicalCompetition{Table.json,Facts.ts,
  Lesson.ts}`, `ChemicalCompetitionTool.tsx`,
  `gui/tests/chemicalCompetition.test.ts`, and the registrations of the
  builder brief section 3.  The generator runs the eight producers of 2.1
  and the grids of 2.2-2.4 on temporary copies (never in `tutorials/`),
  records per run the override list, `kg_s`, the kpi rows named in 2 and
  the source sentence of each hydrogen cost read from the case's
  `provenance`.  Live: `useMethodRun` on the case with the product `price`
  (occurrence 1 of `constant/economics`) overridden.  Acceptance: producer
  C of the table equals the case's golden rows (test); chart 1 redraws on
  the demand knob and the price shown equals the table's cash cost of the
  marginal producer (test, at three demands: 300, 2300, 3900); the toggle
  of step 6 reproduces H -> C; the live NPV of C at 0.692 equals golden
  `sens_price_ProductNH3_NPV_high`; knob domains declared
  (`check_lesson_knob_domains.py`); six homes; quiz of three; Theory Guide
  subsection with `\label{sec:chemical-competition}` (the three costs and
  the marginal-producer rule as implemented by the page function, validity,
  the references K1 uses: Lieberman 1987b, Gilbert & Lieberman 1987), the
  theory link, EduTools Guide section, catalogue "read by", `docs/ai`,
  BRAIN line with WEAK; gates and tests of the brief, section 4.  If the
  budget ends before the documentation, the chapter stays `planned` with
  `fedBy` and K1b finishes it; nothing half-registered.
* **K2 (Sonnet; steps 7-10).**  Tables 2.2, 2.3, 2.5 (generator extended),
  2.6 (golden rows of the two tablet cases read by the generator), the live
  knobs hydrogen price, operating rate and pass-through (three scalar
  overrides: `price` occurrences 1 and 2, `streamFactor` in
  `system/postDict`), homes `specialty-chemical`, `vertical-integration`,
  `take-or-pay`, `formula-pricing`, references of those steps in
  `lessonReferences.json`.  Acceptance: the indexed-price run at hydrogen
  3.9 returns the table's NPV; one-number test with `front-end-loading`
  for every number of the case both pages show; the measured exponent is
  computed by the page function from two table rows.
* **K3 (Sonnet; steps 11-13, quiz, problems, marks).**  The royalty row,
  the reference steps, the ten questions, the full quiz and four problems,
  marks in the seven neighbours, debt rows with reasons, Guides completed.
  Acceptance: every sentence of steps 8-12 without a table number ends in a
  reference key of section 7 (`check_lesson_references`,
  `check_lesson_prose_citations`); no company named.
* The architect: PDFs, WASM check of the overridden case in the browser, a
  screen read by Vítor.

## 9. Requests to Main (engine lane)

* **E1.**  `kpi economics` rows `variableCostPerKg` and `annualProductMass`
  beside `productionCostPerKg`, so the variable cost is an engine row and
  not a page ratio.
* **E2.**  A take-or-pay clause on a product or raw-material stream (a
  minimum paid fraction of the nameplate), so that revenue below a declared
  operating rate is a run and not an argument.
* **E3.**  A formula price (`price` of one stream as a base plus a declared
  coefficient times another stream's price), read by `sensitivity {}`, so
  that the feedstock end moves both.
* **E4.**  `sensitivity { utility.electricity { absolute ... } }` or a
  scalar key for a case's electricity price, for LOCATION as a producer's
  difference.
* **E5.**  Result numbers in the header of
  `tutorials/plant/ammoniaPEQ_baseCase/constant/economics` (bad news 11).
* **E6 (roadmap, not a request).**  A second route to the same product
  with its own flowsheet and cited prices (reforming inside the battery
  limit) would make "route" a run; it belongs with C139.

None blocks K1 to K3.

## 10. What stays out

Real producers' capacities and names; a forecast of any price; a cycle in
time (the page moves demand and capacity by hand: no dynamics of
investment); game-theoretic models of entry (cited, not derived);
exchange rates, freight and tariffs (`plant-running-cost` step 7 holds
FOB/CIF); the 50 bar speculation; taxes and financing of a company
(`economics-from-zero`); the industrial park (C139).

## 11. Measurement record

Scratch copies under the session scratchpad (`c779/`), each a copy of the
shipped case with these substitutions and nothing else: hydrogen price =
the second `price` of `constant/economics`; product price = the first;
`streamFactor` in `system/postDict`; scale f = `H2` of `0/H2Feed` (4410 f
kmol/h), `N2` and `Ar` of `0/N2Feed` (1469.853 f, 0.147 f), the four
`W_shaft` (850, 5200, 5510, 2110 kW, times f) and the four flows of
`0/Recycle` (times f).  Forty-eight runs, all exit 0.  Cross-checks
against goldens: the unedited copy reproduces `productionCostPerKg`,
`breakEven_price_ProductNH3` and `NPV` of the shipped `expected`; the runs
at 0.380 and 0.692 reproduce `sens_price_ProductNH3_NPV_{low,high}`.

## 12. Self-review against the code

* The three costs: the log of the case prints "FIXED F = 0.180 FCI + 2.73
  C_OL + depreciation", "VARIABLE V = 1.23 (C_RM + C_UT + C_WT)", "COM_d
  (total) ... [depreciation NOT included]" and "(3) PRICE ... NPV = 0";
  `plantRunLesson.ts` step 5 states the same split.  M-2 holds.  The fixed
  cash part per kg (cash minus variable, 0.0273 for C) is NOT F per kg (F
  holds depreciation): the page function must not present it as F.
* The overrides exist as scalar knobs: `ScalarOverride` with `occurrence`
  (`gui/src/case/methodRun.ts:66-87`) and the precedent
  `econOverrides` (`plantRunEngine.ts:51-58`) that rewrites the first
  `price` of `constant/economics`.  In this case's file the first two
  `price` keys are the product and the hydrogen (lines 76 and 90); the word
  "price" also appears in header comments, which the matcher must skip (the
  precedent file has the same shape; K1 verifies by a test on the applied
  text, not by eye).
* `streamFactor` appears twice in `system/postDict` (the declaration at
  line 164 and the `sensitivity` entry at 235, which carries no bare
  number): whether the matcher sees one or two was not tested; K2 passes
  `occurrence: 1` if it refuses.
* Step 6's two prices are OFF the range the golden sensitivity covers
  (0.380 to 0.692): the NPV at 1.9215 is a live run, not an extrapolated
  row; nothing in the table is extrapolated.
* Weak points I could not close: the WASM run time of the case under
  overrides; whether the generator belongs to the `build` kind of
  `generated_artefacts.py` on the cloud lane (it needs the built engine);
  the first-edition record of Porter 1980; the industry operating rate of
  step 6 is a ratio on a constructed industry and must never be set beside
  a real one.
* Rejected: a new multi-producer case (it would be the same flowsheet
  eight times in `tutorials/`, eight sets of goldens for one table); the
  76 s base case as witness; a cost curve drawn from typed industry data;
  the 50 bar case as a "route"; an NPV by the page's own linear formula in
  place of a run.

## Architect's decisions (2026-12-19/20)

1. K1 starts now, in parallel with R0 (it carries engine numbers only).
2. The eight "producers" are a declared teaching construction and the page
   says so in its first step and in a limit: one plant model, eight sets of
   cited hydrogen costs and scales.
3. GEOGRAPHY enters as a step of its own in K2 (Vítor, 19-12: "sabes como se
   gere a estratégia de competição geográfica?"): the DELIVERED cost of a
   producer in a market is its cash cost at the gate (engine) plus freight and
   duty (declared inputs of the page, origin `assumption`, each a knob with a
   stated range and, where a public figure exists and is verified, a
   reference); a producer's natural market is where its delivered cost is
   below the others'; the price of a region that imports is the IMPORT PARITY
   (the marginal exporter's delivered cost) and of a region that exports the
   EXPORT PARITY (netback); products that travel badly (low value per tonne,
   hazardous) have regional markets and plants near the customer, products
   that travel well have one world price; building at the feedstock and
   shipping the product against building at the market; pipelines, terminals
   and swaps; trade measures named with references only.  Two regions, the
   same eight producers split between them, one freight knob: the curve of
   each region is redrawn and the page shows who serves which market.  Homes:
   `delivered-cost`, `import-parity`, `netback`.  E4 (an electricity price key)
   stays a request to Main; until it lands location differs by hydrogen cost
   and freight only.
4. Take-or-pay and formula pricing are shown as the two families of runs the
   design measured; E2 and E3 go to Main.
5. The first-edition record of Porter 1980 not being found, the chapter cites
   the edition whose record was verified.

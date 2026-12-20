# C1000 -- how chemical companies compete: one plant, eight producers, one price

Design, 2026-12-19.  Item C1000 of `BACKLOG.tsv` (Vítor, 2026-12-19: the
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
exchange rates and every trade measure beyond one freight per tonne and ONE ad valorem duty on the customs value, both declared inputs of the page in the
geography step (K2; `plant-running-cost` step 7 holds the FOB/CIF relation and is marked, not reprinted; insurance, terminal and export duty stay out); the 50 bar speculation; taxes and financing of a company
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

## Independent review (2026-12-20)

Reviewer: R0, independent of the designer.  Worktree on
`claude/choupo-simulator-new-session-s494v2` at 586377a6b5.  Primary
binary, scratch copies only.  Re-run: producers A (H2 1.7), C (shipped)
and H (H2 8.0), each at product prices 0.380 / 0.530 / 0.692, plus scale
0.25 and 4 at H2 2.0 by the eleven substitutions of section 11.  Twenty
runs in all, every one exit 0.  Every number in sections 2.1, 2.2 and 2.4
that these runs touch reproduces to the printed digits: cash 0.5247 /
0.5912 / 1.9215; full 0.5496 / 0.6172 / 1.9679; NPV A -392.2 / -45.4 /
+329.2 (IRR 69.52 %); NPV C -548.4 / -201.5 / +173.1 (IRR 41.69 %); NPV H
-3671.7 / -3324.8 / -2950.3 M EUR; scale 4: FCI 127.99 M EUR, cash 0.5807,
full 0.6026; scale 0.25: 15.21, 0.6234, 0.6571; `C_OL` 1 114 402.72 in
both.  The arithmetic of section 0 item 3, the cumulative widths, 0.946,
0.577 and "64 %" all check.  What follows is about meaning, not digits.

### A. Findings that affect K1 (steps 1-6): relay first

**S1-1: "operating rate" is two different ratios in K1.**  The widths of
table 2.1 are the annual production at `streamFactor 0.90`, i.e. 7884 h
(section 2.1; `system/postDict:164`).  They are not the nameplate.  The
card that section 5 proposes defines operating rate as "the fraction of
the nameplate capacity in use".  By that card, the industry rates of step
6 are 2300/(2430.4/0.9) = 0.852 and 2300/(3985.8/0.9) = 0.519, not 0.946
and 0.577.  Each producer's cost is also computed at 0.9.  K1 must pick
one definition before it writes the toggle test:
(a) widths = nameplate (production / streamFactor), and every cost stays
"at 90 % on stream"; or
(b) widths = the run's production, and the card says "fraction of the
available production (nameplate times on-stream factor)".
Either is defensible.  Shipping both is not.

**S1-2: demand above capacity is undefined in the page function.**  The
demand knob runs from 300 to 3900 kt/yr.  With B off (the step-6 toggle),
capacity is 2430.4 kt/yr, so every demand from 2430 to 3900 finds no
marginal producer.  The lookup must return "short of capacity".  For
that case, chart 1 draws no price line and chart 2 ends at operating rate
1.  Write the sentence: the price then rises above the last cash cost
until demand gives way or imports arrive.  Two more rules:
- At an exact boundary (demand = a cumulative width), the convention is
  the lower producer.
- The three-demand test of section 8 also runs with B off at 3900.

**S2-1: two horizons are presented as one price rule.**  M-3 sets the
price at the marginal producer's CASH cost.  Step 4 then says "a producer
between its variable and its cash cost runs and loses".  If such
producers keep running, the short-run floor is the marginal plant's
VARIABLE cost, not its cash cost.  In the trough of step 6, C is marginal
with 33 kt of spare capacity (2333.2 - 2300).  Competition with spare
capacity pushes the price toward C's variable cost (0.5639), not its
cash cost (0.5912).

The page should say: over weeks the price can fall to the variable cost
of the marginal plant; over a year a plant that does not recover its
cash cost is idled or closed, so the cash-cost curve is the floor of the
medium term.  Chart 1 should draw both outlines, variable and cash, and
the price lookup should be named "medium-term".  This keeps the brief's
rule (the curve on cash cost) and removes the contradiction.

**S2-2: what the engine's "cash" and "variable" rows contain.**
- Cash = `productionCostPerKg` = COM_d / annual product mass
  (`EconomicsPass.cpp:324, 1872-1874`; the log prints "COM_d (total) ...
  [depreciation NOT included]").  So cash = 0.180 FCI + 2.73 C_OL +
  1.23 (C_RM + C_UT + C_WT).  It has no depreciation and no return.
  Calling it the cash cost is right.
- Full = `breakEven_price_ProductNH3`.  This is the price at NPV = 0: 10 %
  discount, 21 % tax, straight-line depreciation over 9 years.  Right.

However, Turton's 1.23 and 2.73 are not "variable" and "labour".  They
carry the general expenses priced as fractions of COM: patents and
royalties 0.03 COM, distribution and selling 0.11 COM, R&D 0.05 COM, and
1/(1-0.19) = 1.235.  (This is the reviewer's reading of Turton et al.,
Table 8.2; the builder checks the table before printing the split.)

Consequences:
- The engine's "variable" 0.5639 for C is the direct variable cost
  (C_RM + C_UT + C_WT)/m = 0.4585, plus 23 % of it as selling, R&D and
  royalty.
- That 0.4585 is designer's arithmetic: 0.5639/1.23 = (145.868 + 32.413)
  M EUR / 388.86 kt.
- The cost to stop a plant ("below it the plant stops", M-2) is the
  direct variable cost, not 1.23 times it.
- A trade cost curve's cash cost is usually a plant-gate cost.  The
  engine's includes selling and R&D.

K1 must name the rows as what they are.  The variable row is "Turton's
variable group, 1.23 (C_RM + C_UT + C_WT)", with the direct part (C_RM,
C_UT, C_WT are golden rows) shown inside it, or the architect decides
which of the two is the step-2 "variable cost" (decision D-1).  The cash
cost is "COM_d: every cash cost of making and selling, without
depreciation and return on capital".

Two more facts about these rows:
- `C_UT` is NET of a declared HP-steam credit (`C_UT_credit`
  -15 692 124).
- The run prints two lower bounds: one duty unpriced, so "the utility
  bill below is a LOWER BOUND ... COM_d, NPV, IRR inherit that", and the
  refrigerated tank is priced as an atmospheric one.

So every cash cost on the curve is a lower bound, and the step-2 limit
says so in one sentence.

**S2-3: the capital part is the synthesis loop's only, and K1 must not
teach that capital barely matters.**  The FCI is 42.0 M EUR for about
389 kt/yr.  The hydrogen and nitrogen plants are outside the battery
limit (bad news 2).  So FCI/revenue = 42.0/206.1 = 0.20, and full minus
cash for C is 0.026 EUR/kg (designer's arithmetic on table 2.1).  An
integrated ammonia plant carries the reformer or electrolyser in its own
capital.  Here that capital is inside the bought hydrogen price: the
cited 1.7-3.9 are "full LCOH" (ACER p. 50, in the case's provenance).

Three effects on K1:
1. The cash cost of these eight producers contains another company's
   capital charge and margin, inside the hydrogen price.
2. The gap between the two outlines of chart 1 is unrepresentatively
   thin.
3. A small price premium gives an enormous return: 0.692 against a full
   cost of 0.617 gives an IRR of 41.7 % (golden).

Step 2 or step 3 must say, once: the eight producers are merchant buyers
of hydrogen; the capital of making hydrogen is inside its price; an
integrated producer carries it as its own fixed capital, so its cash cost
is lower and the gap to its full cost wider.  Without this sentence the
step-6 cycle (whose cause is capital intensity: Lieberman 1987b, Gilbert
& Lieberman 1987) sits on a plant with almost no capital.

**S2-4: step 6 prices whole lifetimes as if they were cycle years.**
- "The NPV of C at the two prices by two live runs" holds 1.9215 EUR/kg,
  a peak price, for every year of the project.  The IRR follows from
  that.
- The two golden ends, -548.4 and +173.1 M EUR, are the lowest and
  highest MONTH of 2025, each held for the life (provenance `method`).

The cycle's own quantity is the year's cash margin at each price: (price
- cash cost) x annual production.  That is page arithmetic on table rows
and no NPV formula.  The NPVs may stay, each labelled "if this price held
for the plant's life".  The golden pair is labelled "the cheapest and the
dearest month of 2025, held for the life".  Otherwise a student reads a
+173 M EUR project out of one good month.

**S2-5: step 5 needs a qualified sentence.**  Bad news 3 is arithmetically
true: 0.5247 < 0.530 < 0.5496, and every other cash cost is above 0.530.
As written ("nobody on the curve earns the cost of capital at the public
price"), it lets a student conclude that the ammonia industry loses
money.  The case's own provenance contradicts that reading:
- 0.530 is the EU's IMPORT UNIT VALUE, a customs (CIF) value at the
  border, before duty and terminal costs.  It is the price at which
  producers outside the EU deliver profitably enough to keep shipping.
- The provenance's own context row puts the US Gulf FOB price at 0.439
  EUR/kg in 2025 (USGS).
- The eight producers buy hydrogen at a cost that includes the hydrogen
  maker's capital and, per ACER footnote 61 as the case quotes it, may or
  may not include CO2 allowances (0.54-0.77 EUR/kg H2).
- The loss years' NPV includes a group tax credit (43.7 M EUR of C's
  NPV, `taxCreditOnLoss_NPV`).

Proposed page sentence, every number from the case's provenance or
table:

> At the EU's 2025 import price only producer A covers its cash cost and
> none covers its full cost.  The eight are a construction of merchant
> buyers of hydrogen in Europe, each paying a full cost of hydrogen that
> includes the capital and margin of the plant that made it.  The import
> price is set by producers who make their own hydrogen from natural gas,
> mostly outside the EU, and deliver to the border at 0.530 EUR/kg.  What
> the curve shows is that these eight sit high on the world's curve, not
> that ammonia is made at a loss.

The clause "mostly outside the EU" needs a reference (M-6).  Without one
it is cut to "producers outside this construction".  The step-5 break-even
hydrogen price (1.6129) is "at the declared ammonia price 0.530".

**S2-6: labour and scale.**  `C_OL` is the same at 0.25x and 4x (rerun):
N_OL = sqrt(6.29 + 31.7 P^2 + 0.23 N_np) counts equipment, not size (log
line "N_OL = sqrt(...) = 3.01/shift").  This is a property of Turton's
method, not a finding about plants.  Bad news 4's "Labour does not move
with scale at all" becomes "in Turton's labour estimate, which counts the
units and not their size, ...".  This touches K1 because producers B and
D are scale producers on chart 1.

**S3-1 (K1).**  `cash-cost` must not carry "variable cost" as a TERM
(section 5, "variable cost named inside it").  That would mark every
"variable cost" in `plant-running-cost`, and in `economics-from-zero`
once built, as a link to the cash cost.  Either no term, or a home
`variable-cost` (decision D-1).

**S3-2 (K1).**  sines-pta's quoted "cash cost" (`sinesPtaLesson.ts:424,
608, 899`) is the SAME concept, with another perimeter.  It should be a
mark, not an `other-sense` row.  `plantCostLesson.ts:227` ("days of cash
cost held as minimum cash") is COM_d itself and is marked too.

**S3-3 (K1, D2).**  Step 2 must not print COM_d = 0.180 FCI + 2.73 C_OL +
1.23(...) or V = 1.23(...).  Those are the equations of the
`operating-cost` home (`plantRunLesson.ts:61`) and the `break-even` home
(`:181`), and D2 would flag them.  Mark the homes and show the numbers.

### B. Findings for K2 and K3

**S2-7: the scale exponent is partly the cost correlations' range, not
plants.**
- At 4x, four exchangers lie outside Turton's area range [10, 1000] m2
  (Chiller 4721, EffluentCooler 2810, FeedPreheater 2678, WaterCooler
  2641; "cost EXTRAPOLATED").
- At 0.25x the recycle compressor (212.5 kW) is below [450, 3e4] kW and
  LetdownHP is below range.
- The exchanger log-quadratic bends upward when extrapolated, which is
  where the 0.832 of the 2x-4x interval comes from.  A designer would
  install parallel shells.

The table may show 0.71-0.83 only with: "two ends of this range rest on
costs extrapolated outside the correlations' sizes (named in the run)".
The six-tenths comparison must also say that the "plant" here is the
synthesis loop without its hydrogen plant, so "scale is second order"
holds for this battery limit only (S2-3).  Haldi & Whitcomb 1967 (DOI
verified) is the reference for whole plants.

**S2-8: the indexed-price lesson is an artefact of Turton's
percentages.**  Section 2.5 says the pass-through "covers the hydrogen
and not the 0.23 Turton lays on it".  That 0.23 is selling, R&D and
royalty priced as fractions of COM (S2-2).  Real selling expenses do not
rise with the hydrogen price.  At pass-through 1.23 x 0.18025 the NPV is
flat by construction.  The page must say the residual exposure at
pass-through 0.18025 is the estimate's allocation, not a cost a seller
carries.  Otherwise the "which party carries the rest" sentence teaches
the method's artefact as a commercial fact.

**S2-9: what the operating-rate family shows about take-or-pay.**  It
shows the seller's EXPOSURE to volume: `streamFactor` scales revenue,
raw materials and utilities together.  It does not show the clause.
Under take-or-pay, revenue is floored at the minimum paid quantity while
the variable cost follows actual production.

In THIS case the natural take-or-pay sits on the FEED side.  Over-the-
fence supply of hydrogen and nitrogen is the textbook place for it, and
there it moves the volume risk TO the ammonia plant: the plant pays for
gas it does not take.  The page must say which side each clause protects.
It must not label the 133-329 M EUR band "take-or-pay"; it is "the volume
risk the clause would reallocate".

Masten & Crocker 1985 (AER 75(5) 1083-1093, verified) is about a gas
buyer and producer; cite it for the mechanism, not for ammonia.  E2 stays
the way to make it a run.

**S2-10: the geography step (architect's decision 3).**
1. Section 10 still says "exchange rates, freight and tariffs" stay out.
   Decision 3 brings two of them in.  Section 10 is rewritten in the
   same commit that writes K2's brief.
2. Duty is AD VALOREM on the customs (CIF) value, not an additive EUR/kg:
   delivered = (FOB + freight + insurance) x (1 + duty) + terminal and
   inland costs.  The duty must be dated and its partner regime named.
   - For CN 2814 10 00 the EU conventional rate is 5.5 %.
   - It was suspended 16-12-2022 to 17-06-2023 (Regulation (EU)
     2022/2465).
   - It is suspended again under a tariff quota from 2026.  The reviewer
     saw this in secondary sources only; Official Journal not read.
   - Preferential origins enter at zero, and Russia and Belarus are
     excluded from the suspension.
   - So "duty" is a declared assumption with a range including 0, and
     its reference is TARIC or the regulation, verified before use.
3. Freight per TONNE is the right first model, because it is what makes
   low-value products regional.  `plant-running-cost` step 7 already
   prints P_CIF = P_FOB (1 + phi + nu) with freight as a FRACTION of FOB
   (`plantRunLesson.ts:237`).  The geography step marks it (D2: never
   reprints it) and says why it uses a per-tonne freight.
4. Import parity at the importer = marginal exporter's FOB + freight +
   insurance + duty + terminal.  Export parity (netback) at the exporter's
   gate = destination price - freight - insurance - terminal (- export
   duty).
5. With two regions, one freight and inelastic demands, the equilibrium
   is a transport problem.  Two separate lookups are wrong whenever trade
   flows.  The page function must:
   - solve it (a scan over the traded quantity on the two merit orders
     suffices);
   - hold |p1 - p2| <= freight, with equality when trade flows;
   - be tested on a hand case with trade, without trade, and at the
     freight that switches it.
6. Sanity check of the arithmetic the page implies, from the case's own
   provenance: US Gulf FOB 2025 = 450 USD/short ton / 907.185 kg /
   1.12998 USD/EUR = 0.4390 EUR/kg (matches the provenance); EU import
   unit value 0.530 (CIF, before duty).  The difference, 0.091 EUR/kg, is
   NOT a freight figure (different origins, mix and contracts) and must
   not be presented as one.  Illustration: producer A exporting with an
   assumed 0.05 EUR/kg freight and 5.5 % duty delivers duty-paid at
   (0.5247 + 0.05) x 1.055 = 0.606 EUR/kg.
7. "Products that travel badly have regional markets" is a reference
   statement (M-6).  Ammonia itself is shipped worldwide in refrigerated
   carriers, so the page must not use ammonia as the example of a
   regional product without a source.

**S3-4.**  Step 4's closure rule needs a short qualifier: idling,
mothballing and closure differ, and closure also depends on the expected
recovery.  "Runs" and "closes" are the page's model, said once.

**S3-5.**  Producer B at 4x is 4735 t/day (4 x 1183.7).  Whether a single
train of that size exists is not claimed; it is a construction.  Say
"four trains' worth" or keep it as one plant explicitly unreal.

**S3-6.**  Step 11's royalty of `economics04` sits on top of Turton's
0.03 COM allowance for patents and royalties inside 1.23 (S2-2).  Flag
this as a possible double count in the step's limit, or ask Main (E7)
whether a declared `royalty {}` removes the allowance.

### C. Homes, D1/D2, references, the row

- **Homes** (`generated/conceptLinks.json`, 161 concepts at this sha):
  - None of `cost-curve`, `marginal-producer`, `cash-cost`,
    `operating-rate`, `capacity-cycle`, `commodity-chemical`,
    `specialty-chemical`, `vertical-integration`, `take-or-pay`,
    `formula-pricing`, `barrier-to-entry`, `experience-curve`,
    `delivered-cost`, `import-parity` or `netback` exists, and no term of
    any concept contains these words.
  - The marked homes exist as section 5 says: `break-even`,
    `operating-cost`, `cash-flow`, `net-present-value`, `discount-rate` in
    `plant-running-cost`; `capital-cost` and `six-tenths-rule` in
    `plant-cost`; `production-capacity` and `economic-potential` in
    `product-to-investment`.
  - No collision with C525's new homes (`income-statement`, `ebitda`,
    `taxable-income`, `cash-flow-statement`, `balance-sheet`,
    `retained-earnings`, `equity-return`, `depreciation`,
    `working-capital`, `internal-rate-of-return`, `payback-time`).
  - `demand-forecast` and `sines-pta` home nothing today.
  - `sines-pta` already quotes "import price parity protection"
    (`sinesPtaLesson.ts:427`) and a merchant discount for freight
    (`:317`).  Both become marks of `import-parity` and `netback` in K3.
- **D1:** no step title of section 4 folds to a concept name.  The
  geography step must not be titled "Delivered cost" or "Netback".
- **D2:** see S3-3 and S2-10 item 3.
- **References** (sample of eight checked today, generic queries):
  - On Crossref by DOI, title, authors, journal, volume, issue and first
    page match section 7: Lieberman 1987b (10.2307/2555640), Lieberman
    1991 (10.2307/2098455), Gilbert & Lieberman 1987 (10.2307/2555532),
    Ghemawat 1984 (10.2307/2098506), Spence 1977 (10.2307/3003302),
    Haldi & Whitcomb 1967 (10.1086/259293; issue "4, Part 1"), Arora 1997
    (10.1016/S0048-7333(97)00014-0).
  - Masten & Crocker 1985 (AER 75(5) 1083-1093) matches the EconPapers
    record of the journal.
  - No attribution error was found.  The records are plausible for what
    each step cites them for, on title and abstract only, as the design
    says.
- **The row (C1000):** "o engenheiro que sabe dimensionar a fábrica tem de
  saber porque é que ela ganha ou perde dinheiro contra as outras".  The
  design answers it with a live curve and a cycle on engine numbers, which
  is the right instrument.  The risk to the row is the opposite of
  captivity: a student leaves with wrong lessons about the world outside.
  If S2-3, S2-5 and S2-8 are not corrected, those lessons are:
  - capital barely matters;
  - the European ammonia business loses money;
  - a feedstock-indexed contract leaves the seller exposed by 23 %.

  With them corrected, the chapter teaches what the row asks.

### Architect's decisions needed

- **D-1** (K1, now): which row is step 2's "variable cost":
  - Turton's group 1.23 (C_RM + C_UT + C_WT) (0.5639 for C), named as
    such; or
  - the direct (C_RM + C_UT + C_WT)/m (0.4585), with the 23 % shown as
    general expenses.

  Reviewer's recommendation: the direct one for "below it the plant
  stops", with E1 asking Main for both rows.
- **D-2** (K1, now): widths and operating rate on the nameplate or on the
  90 %-on-stream production (S1-1).  Recommendation: production, card
  reworded.  It is the run's own number and keeps the widths equal to the
  revenue line.
- **D-3** (K1, now): the price rule's horizon (S2-1).  Recommendation:
  draw variable and cash outlines, price lookup named "medium-term" on
  cash cost, one sentence on the short run.
- **D-4** (K1): the step-5 sentence of S2-5, and whether "mostly outside
  the EU" gets a reference or is cut.
- **D-5** (K2): whether the geography step's duty is one declared ad
  valorem knob (0-5.5 %, TARIC dated) or is left out with freight only.
  Also confirm section 10 is rewritten.
- **D-6** (K2): whether table 2.2 ships with the extrapolation caveat
  (S2-7) or only the in-range interval (0.5x-1x-2x, exponents 0.752 and
  0.775).
- **D-7** (Main): add E7 (royalty block against Turton's 0.03 COM
  allowance, S3-6) and extend E1 with `directVariableCostPerKg`.

## Architect's decisions on the independent review (2026-12-20)

Every recommendation of the review is accepted.
- D-1: step 2's variable cost is the DIRECT cost (C_RM + C_UT + C_WT) / mass, page arithmetic on engine rows; `productionCostPerKg` is named the cash cost of manufacture and the page says that Turton's factor carries general expenses and that the utility bill is a lower bound (S2-2): every cash cost on the curve is a lower bound, said once.
- D-2: the operating rate is on PRODUCTION at the declared stream factor, and the card says so (S1-1).
- S1-2: the page function returns "short of capacity" above the total capacity, has a stated convention on a boundary, and is tested with B off at the top of the demand knob.
- D-3: both outlines are drawn (direct variable cost and cash cost); the price read on the cash-cost curve is named the medium-term price, the variable-cost outline the short-run floor.
- S2-3: one sentence says why capital looks small HERE (the plant is the synthesis loop; the hydrogen plant's capital is inside the bought hydrogen price).
- S2-4: step 6 shows the YEAR's cash margin at each price; an NPV appears only labelled "if this price held for the plant's life".
- D-4 / S2-5: the finding of step 5 is written with the review's qualifying sentence (0.530 is an import customs value set by producers making hydrogen from gas; these eight buy hydrogen at its full cost; the NPV includes the group tax credit); "mostly outside the EU" is cut.
- S2-6: "labour does not move with scale" is stated as a property of the costing method.
- D-6 / S2-7: only the in-range exponents are shown; the extrapolated ends are named as extrapolated by the engine's own warning.
- S2-8: the indexed-price step does not present Turton's percentage allocation as an exposure of the seller.
- S2-9: take-or-pay is shown where it lives in this case, on the hydrogen and nitrogen bought over the fence; the operating-rate family is called volume exposure.
- D-5 / S2-10: geography: freight per tonne and ONE ad valorem duty knob on the customs value, a dated assumption whose range includes zero; the two-region equilibrium is solved as a transport problem (the regional price gap never exceeds freight; tested); the P_CIF relation is marked in `plant-running-cost`, not reprinted; ammonia is not called a regional product; section 10 is rewritten by K2.
- D-7: E7 (royalty against Turton's allowance) and E1 extended (a direct variable cost row) go to Main.
- S3 accepted (terms of `cash-cost`; sines-pta's two mentions become marks; step 2 prints no COM_d or V equation).

# C525 -- the economic analysis from zero: the books of one plant, one change at a time

Design, 2026-12-19.  Item C525 of `BACKLOG.tsv` (Vítor, 2026-11-25): an
EduTool for a student with no experience -- working capital, balance sheet,
income statement, cash flow, depreciation, tax, net present value, internal
rate of return, payback, sensitivity; ONE plant with the engine's numbers,
one change at a time, and the questions an engineer of 50 would ask.  The
row's note: "the real accounts already exist (C524); first the script for
Vítor to read".

This design decides: the plant, what the engine prints for it (measured),
what four existing chapters already teach and where this one stops, the
steps with the row behind each number, the knobs with the measured answer of
each, the questions, the cases to build, the homes, the slices, and what the
engine lane (Main) owes.

Every number below was measured on 2026-12-19 with the primary binary
(`/home/user/choupo/choupoSolve`, banner commit 41360cebb, NOT the tip of
this tree) on scratch copies of shipped cases edited as section 10 lists, or
read from a shipped golden `expected` named with its row.  "Designer's
arithmetic" marks a difference or ratio of mine.  The design writes no
accounting and moves no number.

## 0. Bad news first

1. **Most of the row's list is already taught, on the same plant.**
   * `plant-running-cost` (`gui/src/ui/methods/plantRunLesson.ts`): cost of
     manufacture (`:47`), labour (`:77`), depreciation (`:102`), cash flow,
     NPV, IRR and payback (`:125`), three break-evens (`:163`), sensitivity
     (`:193`), price levels (`:218`); it runs
     `steady/economics/economics04_building_royalty_breakeven` live with the
     knobs discount rate, tax rate, price and project life
     (`plantRunEngine.ts:43-60`).
   * `plant-cost` (`plantCostLesson.ts`): fixed capital and estimate class
     (`:55`), working capital (`:207`, `:400`), the loan schedule (`:235`).
   * `economics-errors` (`economicsErrorsLesson.ts:51-238`): eight errors
     against the engine's cash flow, working capital and the discount rate
     among them.
   * `sines-pta` (`sinesPtaLesson.ts:536`): "Conclusion: questions to ask
     before signing".
   * `product-to-investment` (being written; `docs/design/c747-entry-chapters.md`
     section 2, P9): the order of the decisions, the economic potential, NPV
     and cash flow BY LINK.
   What NO chapter teaches is the plant's BOOKS (C524): the income
   statement, the balance sheet and the cash-flow statement tied to the
   appraisal.  Searched: "income statement" 0 lesson modules, "retained
   earnings" 0, "balance sheet" 1 (`sinesPtaLesson.ts`, about another
   company's documents); `gui/src/case/plantBooks.ts` reads the books for
   the case viewer's report only.  **The chapter is therefore the three
   statements read from zero, with every other item of the row reached as a
   ROW of a statement and deepened by link** (rule Z-4).  A second
   derivation of NPV or of the cost of manufacture is not written.
2. **No economic concept has a home yet.**  `generated/conceptLinks.json`
   (118 concepts) holds one economics id, `six-tenths-rule`.  C747's slice X2
   (`c747-entry-chapters.md:914`: `capital-cost`, `operating-cost` in
   `plant-cost`; `net-present-value`, `cash-flow`, `break-even`,
   `discount-rate` in `plant-running-cost`) is not landed.  This chapter
   marks those ids and so waits for X2 (section 5).
3. **The smallest plant that prints everything prints three things as
   zeros.**  `economics04` (one spray dryer, 0.48 s native, 359 golden rows)
   is the smallest case with the appraisal, the three statements, three
   working-capital methods and three break-evens.  On it:
   * the utility bill is zero (`kpi economics C_UT 0`): the drying air
     enters at 473.15 K as a boundary stream priced 0 EUR/kg
     (`constant/economics:47`, "ambient air; its heating is not priced
     here").  A plant whose books show no energy teaches the wrong habit;
   * the working capital is one undivided line (0.15 of the fixed capital:
     `Working capital (undivided)` 612 576; stock, receivables and payables
     rows all 0), and the run says "itemised build-up: NOT computed";
   * liabilities are zero in every year (no loan, no payables).
   The itemised working capital and the loan each need a block the case does
   not declare, and a block cannot be appended by a knob (`AppendOverride`
   adds one line at the end of a dict, `gui/src/case/methodRun.ts:116-119`,
   not inside `economics {}`).  **Two sibling cases are needed** (section 2,
   the ladder), each differing from the one before by ONE block.
4. **Depreciation is straight-line only.**  Any other word is replaced with
   a printed notice (`src/postProcessing/EconomicsPass.cpp:2995-3009`,
   "not implemented (only straightLine) -- using straightLine").  The
   chapter moves the depreciable LIFE, not the method.
5. **A loan cannot start from nothing.**  `financing { debtFraction 0; }` is
   refused ("must lie strictly between 0 and 1 ... 0 is no loan (delete the
   block)").  The loan is a rung of the ladder, not a knob from zero.
6. **Two construction years need a schedule the knob cannot write.**
   `constructionPeriod 2;` alone is refused ("no capitalSchedule is declared
   ... an even split would be a policy nobody chose").  Construction
   schedule, ramp-up and start-up cost stay with `economics03_startup_years`
   and its chapter (`plantRunEngine.ts:44`); this chapter links.
7. **The books pay no dividend and price no inflation.**  Cash accumulates to
   19 313 753 EUR in year 10 on a paid-in capital of 4 696 412 (rows
   `kpi books closingCash`, `shareCapitalPaidIn`); the choice and its reason
   are in `docs/design/plant-books.md:70-71`.  No occurrence of "inflation"
   or "escalat" exists in `EconomicsPass.cpp` (searched).  Both are answers
   to questions of section 3, stated as what the engine does.
8. **The plant is a teaching plant and the page must say so.**  Powder at
   20 EUR/kg and liquor at 1.50 EUR/kg are "author-set teaching assumption"
   (`reports/economics/prices.csv`, column `origin`); the building is
   3 318 160 of the 4 083 837 EUR of fixed capital (`building_inFCI`, `FCI`:
   81 %, designer's arithmetic); 11.49 operating positions
   (`operatingPositions`) run a dryer that makes 40.64 kg/h of powder; the
   internal rate of return is 37.66 %.  An engineer of 50 asks about each;
   section 3 answers with the row, not with a defence.
9. **Three knobs of this chapter already exist on `plant-running-cost`**
   (discount rate, tax rate, price) on the same case.  One quantity, one
   value: the defaults and the base results must be read from the same run
   by both chapters (rule Z-5 and its test).
10. The header of `economics03_startup_years/system/postDict` carries result
    numbers ("NPV is 77 991 866 EUR", "read off it on 2026-10-25"); a header
    carries no result (builder brief, section 1).  Not this chapter's case;
    reported to Main (request F4).
11. No screen was seen; the WASM bundle was not run; land (measured, section
    10) and the start-up years are out of the first version.

## 1. The principle, as rules a builder can check

A student with no experience learns the money of a plant by watching one
plant's three statements for ten years and changing one thing.

* **Z-1  One plant, three rungs.**  R0 `economics04_building_royalty_breakeven`
  (shipped), R1 = R0 + an itemised `workingCapital {}` block (and a
  `sensitivity {}` block, which by the engine's own statement moves no
  number: `EconomicsPass.cpp:2361-2362`), R2 = R1 + a `financing {}` block.
  A test holds every account R1 does not touch equal between R0 and R1, and
  every PROJECT number equal between R1 and R2 (the engine's own rule, gate
  `check_debt_financing`).
* **Z-2  One change at a time.**  A step has at most one knob; the page
  shows the base run and the changed run side by side and marks the accounts
  that moved, by a difference computed in one `page` function from the two
  results.  No account is described as moving in prose.
* **Z-3  A row before a formula.**  Each term is first a named row of a
  statement, with the label and the `help` sentence the ENGINE publishes
  (`economics.books.{incomeStatement,balanceSheet,cashFlowStatement}[].{key,
  label,help,values}` of the result), then, where a formula exists, a link
  to its home.  The lesson types no account name and no account definition.
* **Z-4  No second derivation.**  The cost of manufacture, the discounting
  sum, the break-even relations and the cost of the equipment are links to
  `plant-running-cost` and `plant-cost` (homes of slice X2).
* **Z-5  One number with the neighbours.**  NPV, IRR, payback, FCI, working
  capital and the break-even price of R0 are read from the same run as
  `plant-running-cost`; `<id>OneNumber.test.ts` holds them equal and holds
  the three shared knob defaults to `ECON_DEFAULTS` (`plantRunEngine.ts:48`).
* **Z-6  The identities are the engine's.**  Assets = liabilities + equity,
  closing cash = the balance sheet's cash, statement flows = the appraisal's
  cash flow: the page prints the engine's `checks` (`worstError`,
  `worstIdentity`, `worstYear`) for the base AND for every changed run.
* **Z-7  A question is answered by a row or declared open.**  Each question
  of section 3 names the row that answers it, or says which input of the
  case is an assumption, or that the engine does not price it.

## 2. The chapter: `economics-from-zero`

* Tool id `economics-from-zero` (not in `registry.ts`: zero hits); title
  "The books of a plant, from zero"; label "From zero"; blurb within twelve
  words.
* **Place in the tree**: node `economics`, "Costs and risk"
  (`gui/src/ui/methods/curriculumTree.ts:562-573`), FIRST child, before
  `front-end-loading`: it assumes nothing, and every later chapter of the
  node deepens one of its rows.  The branch entry `product-to-investment`
  (`:511`) links to it from its last step ("money in time, by link").
* Theory Guide: a `\subsection` with `\label{sec:economics-from-zero}` under
  `ch:economics` (`docs/theoryGuide.tex:50689`) that points to
  `sec:plant-books` (`:50854`) and adds the reading order only.

### What the engine prints for R0 (shipped golden and report files)

`reports/economics/`: `cashFlow.csv` (one row per year: investment, revenue,
operating cost, royalty, depreciation, taxable income, tax, after-tax profit,
cash flow, discount factor, discounted and cumulative discounted cash flow;
then a summary block), `incomeStatement.csv` (16 accounts),
`balanceSheet.csv` (20), `cashFlowStatement.csv` (21), `prices.csv` (every
price with its origin), `cashFlow.ods`; with a `sensitivity {}` block also
`sensitivity.csv`; with `financing {}` also `financing.csv` (seen on
economics03).  The result carries the same as `economics.cashFlow`,
`economics.books`, `economics.workingCapital`, `economics.breakEvenPrices`,
`economics.priceOrigins`.  Golden rows `kpi economics <key>`:

| key | value | | key | value |
|---|---|---|---|---|
| `revenue` | 6 408 246.66 | | `FCI` | 4 083 836.85 |
| `C_RM` | 1 182 632.29 | | `WC` | 612 575.53 |
| `C_OL` | 675 637.33 | | `TCI` | 4 696 412.38 |
| `C_UT` | 0 | | `NPV` | 6 951 107.17 |
| `COM_d` | 4 034 218.26 | | `IRR` | 0.376570 |
| `grossMargin_RM` | 5 225 614.37 | | `paybackYears` | 3.1393 |
| `royalty_total` | 1 153 484.40 (6 years) | | `breakEven_price_powder` | 15.4337 |
| `building_inFCI` | 3 318 160 | | `breakEven_operating_fraction` | 0.6371 |
| `WCm_sales` / `WCm_fixedCapital` | 640 824.67 / 816 767.37 | | `breakEven_npv_fraction` | 0.7027 |

Income statement, year 1 (`incomeStatement.csv`): revenue 6 408 246.66,
variable cost 1 454 637.71, gross margin 4 953 608.95, fixed operating cost
2 579 580.55, royalty 192 247.40, EBITDA 2 181 781.00, depreciation
453 759.65, EBIT 1 728 021.35, interest 0, tax 362 884.48, profit after tax
1 365 136.86.  Year 10: royalty 0 (expired after year 6), depreciation 0
(nine years), profit after tax 1 875 482.43.

Balance sheet (`balanceSheet.csv`): year 0 fixed assets 4 083 836.85,
working capital 612 575.53, total assets 4 696 412.38 = share capital; year 1
net fixed assets 3 630 077.20, cash 1 818 896.51, retained earnings
1 365 136.86, total 6 061 549.25; year 10 (after the wind-up) cash
19 313 752.93 = share capital 4 696 412.38 + retained earnings
14 617 340.55.  `kpi books balanceError` 1.93e-16.

Cash-flow statement, year 1: profit after tax 1 365 136.86 + depreciation
453 759.65 = cash from operations 1 818 896.51 = the appraisal's cash flow
of the year (the engine's own check row, difference 0.00).

### The ladder (scratch, section 10)

| rung | one block added | what moved | what did not |
|---|---|---|---|
| R0 | -- | -- | -- |
| R1 | `workingCapital { rawMaterialStock 30 day; receivables 30 day; payables 30 day; minimumCash 15 day; }` | WC 612 575.53 -> 692 495.00 (receivables 526 705.20, raw-material stock 97 202.65, minimum cash 165 789.79, payables -97 202.65; `WCm_itemised`); TCI 4 776 331.85; total assets of year 0 4 873 534.50 against share capital 4 776 331.85 (the payables are the first liability); NPV 6 902 000.1; IRR 0.369884; payback 3.2037; break-even price 15.4173 | every row of the income statement; FCI |
| R2 | `financing { debtFraction 0.5; basis fixedCapital; rate 0.06; graceYears 0; termYears 8; repayment annuity; equityDiscountRate 0.12; ... }` | loan drawn 2 041 918.4, share capital 2 734 413.4; year 1 interest 122 515, tax 362 884 -> 337 156, net profit 1 365 137 -> 1 268 350; `equity_NPV` 6 421 053.6 (at 12 %), `equity_IRR` 0.552660; interest paid in all 588 659.64; closing cash 16 886 713; books basis `equity` | NPV 6 902 000.1, IRR 0.369884, payback, break-even price: the PROJECT |

The `sensitivity {}` block on R0 (seven inputs; `sensitivity.csv`, NPV swing
in EUR, largest first): powder price -20/+20 %: 862 006 to 13 040 208 (swing
12 178 202); FCI over the declared band -30/+50 %: 9 195 031 to 3 211 234
(5 983 797); stream factor 0.80/0.95: 3 897 399; labour rate -20/+20 %:
3 581 415; feed price -20/+20 %: 2 824 446; discount rate 0.08/0.12:
2 084 110; tax rate 0.15/0.30: 1 670 531.  No end flips the sign of the NPV
(column `NPVsignFlip` empty).

### The knobs (each one scalar; the run answered at the value shown)

| knob (file, key) | rung | base -> tried | accounts that moved (measured) |
|---|---|---|---|
| `depreciableLife` (`system/postDict`) | R0 | 9 -> 5 | year 1 depreciation 453 760 -> 816 767, tax 362 884 -> 286 653, net profit 1 365 137 -> 1 078 361, cash from operations 1 818 897 -> 1 895 128; NPV 6 951 107 -> 7 052 533; IRR 0.3766 -> 0.3878; closing cash of year 10 UNCHANGED 19 313 753 |
| `taxRate` | R0 | 0.21 -> 0.30 | tax 362 884 -> 518 406; NPV -> 5 948 788; IRR -> 0.3405; break-even price -> 15.5897 |
| `discountRate` | R0 | 0.10 -> 0.15 | NPV -> 4 747 531; payback 3.1393 -> 3.5226; break-even price -> 16.1764; IRR UNCHANGED 0.376570; every row of the three statements unchanged |
| `discountRate` | R0 | -> 0.376570472717 (the IRR) | NPV 0.166 EUR; payback 10.0000 (the project life) |
| powder `price` (`constant/economics`, first `price`) | R0 | 20 -> 15.4337383186 (the break-even price) | NPV -1.2e-5 EUR, IRR 0.1000000 = the discount rate, payback: none; year 1 net profit still 243 974 |
| `workingCapital` (the fraction) | R0 | 0.15 -> 0.25 | WC 1 020 959; share capital 5 104 796; NPV -> 6 700 173; IRR -> 0.3446; net profit unchanged |
| `salvageFraction` | R0 | 0 -> 0.10 | NPV -> 7 075 492; closing cash 19 636 376; years 1 to 9 unchanged |
| `receivables` (days) | R1 | 30 -> 60 | WC 692 495 -> 1 219 200; NPV 6 902 000 -> 6 578 363; IRR 0.3699 -> 0.3308; net profit UNCHANGED 1 365 137 |
| `rate` of the loan | R2 | 0.06 -> 0.09 | year 1 interest 122 515 -> 183 773; `equity_NPV` 6 421 054 -> 6 267 901; `equity_IRR` 0.5527 -> 0.5422; project NPV unchanged |
| `debtFraction` | R2 | 0.5 -> 0.7 | share capital 2 734 413 -> 1 917 646; `equity_IRR` -> 0.7271; `equity_NPV` -> 6 618 742; closing cash 15 883 929; project NPV unchanged |

Refusals to show as results (rule of C588's RC-3 applies here too):
`debtFraction 0` and `constructionPeriod 2` without a schedule (bad news 5,
6).  The domain of each knob and its corners are K1's first act
(`check_lesson_knob_domains.py`).

### The steps (twelve)

Each step: the row(s), the one change, the question it prepares.  Marks
`{@id|text}` to the homes of section 4.

**1. One plant, one year.**  What is sold and what is bought in a year:
revenue 6 408 247; raw materials 1 182 632, labour 675 637, utilities 0
(bad news 3, stated: the hot air arrives priced at zero).  Prices with their
origin from `priceOrigins`.  Mark `economic-potential` (P9's home) on the
gross margin over raw materials 5 225 614.  No formula.

**2. What is paid once.**  Fixed capital 4 083 837 (the building 3 318 160
of it), working capital 612 576, total 4 696 412: the owners pay it at year
0, and it is the whole balance sheet of year 0.  Mark `capital-cost`; link
to `plant-cost`.  NEW HOME `balance-sheet` is opened here in its simplest
state: two assets, one line of equity.

**3. The income statement of year 1.**  The eleven rows from revenue to
profit after tax, each with the engine's `help`.  NEW HOMES
`income-statement`, `ebitda`.  Mark `operating-cost` (the fixed and variable
split is linked to `plant-running-cost`, not re-derived).

**4. Depreciation: a cost nobody pays in the year.**  Knob `depreciableLife`
9 -> 5: profit falls by 286 776, tax falls by 76 231, the cash from
operations RISES by 76 231 (designer's arithmetic on the rows above; the
page computes them), the NPV rises by 101 425 and the cash of year 10 is the
same to the euro.  NEW HOME `depreciation` (see section 4 for the home's
place).  Predict first: does a shorter life make the plant worth more or
less?

**5. Tax.**  Taxable income = EBIT less interest; knob `taxRate`.  NEW HOME
`taxable-income`.  The engine's convention on a loss year (`taxOnLoss`
credit by default, `EconomicsPass.cpp:1752-1755`) in one sentence with the
row `economics.taxOnLoss`; this plant has no loss year (`lossYears`).

**6. The cash-flow statement: profit is not cash.**  Profit after tax plus
depreciation = cash from operations; investing; financing; closing cash =
the balance sheet's cash.  The engine's check row against the appraisal.
NEW HOME `cash-flow-statement`.  Mark `cash-flow`.

**7. The balance sheet, year by year.**  Net fixed assets fall by the
depreciation, cash rises by the cash flow, retained earnings by the net
profit; assets = liabilities + equity in every year (the engine's
`checks`).  The last year is after the wind-up.  NEW HOME
`retained-earnings`.  A chart: stacked assets against stacked liabilities
and equity over the eleven years.

**8. Working capital (rung R1).**  The one undivided line becomes four:
stock, receivables, minimum cash, less payables; three methods side by side
(692 495 itemised, 640 825 as 0.10 of sales, 816 767 as 0.20 of fixed
capital; R0 used 0.15: 612 576).  Knob `receivables` 30 -> 60 days: the
working capital nearly doubles, the profit does not move, the NPV falls by
323 638.  Mark `working-capital`; link to `plant-cost` step "Working
capital" and to `economics-errors` step "Working capital".

**9. Money in time.**  The discounted cash flow of each year and its running
sum, from `economics.cashFlow`; knob `discountRate`: the NPV moves, no row
of the three statements moves.  Marks `net-present-value`, `discount-rate`;
link to `plant-running-cost` for the sum.

**10. Internal rate of return and payback.**  The knob set to the IRR: the
NPV is 0.17 EUR and the payback is the project's life.  The IRR does not
move with the discount rate.  Simple payback 2.25 years
(`economics.simplePayback`) against discounted 3.14.

**11. Break-even: profitable and worth nothing.**  The price knob set to the
engine's break-even price: the NPV is zero, the IRR equals the discount
rate, and the income statement still shows a net profit of 243 974 in year
1.  Mark `break-even`.  The other two break-evens by link.

**12. A loan (rung R2), then the tornado.**  The balance sheet gains a
liability; interest lowers the tax; the project's NPV does not move and the
owners' does (`equity_NPV`, `equity_IRR` 55.3 % against the project's
37.0 %); knobs `rate` and `debtFraction`.  NEW HOME `equity-return`
("leverage" as a term).  Then the engine's seven sensitivity bars, read from
`sensitivity.csv` of R1, with its own caption ("A SENSITIVITY, NOT AN
UNCERTAINTY ANALYSIS").  Link to `plant-running-cost` step "Sensitivity".

A closing section, not a step: the questions of section 3.

### Quiz (six) and problems (four)

Quiz, keys computed from rows: (1) which statement shows the loan; (2) a
shorter depreciable life moves the NPV which way; (3) the discount rate
moves which rows of the income statement; (4) at the break-even price the
profit is positive, zero or negative; (5) doubling the customers' days moves
the profit or the capital; (6) a loan moves which of the two NPVs.

Problems with worked solutions on rows: (P1) rebuild the balance sheet of
year 2 from that of year 1 and the income statement; (P2) from the cash-flow
table recover the NPV with the printed discount factors and compare with the
engine's (the test holds them to the table's rounding); (P3) LIVE: find the
tax rate at which the payback passes four years; (P4) the tornado: which
single input, at its declared bad end, leaves the smallest NPV, and what
that NPV is.

## 3. The questions an engineer of 50 would ask

Each is on the page with its answer's source (Z-7).

| question | answered by |
|---|---|
| Where is the energy bill? | row `C_UT` 0; `constant/economics:47` (bad news 3); with the heater of section 6 (F1): 37 499 EUR/yr and NPV -225 234 on R1 (measured, section 10) |
| Who says the powder sells at 20 EUR/kg? | `priceOrigins`: an author-set teaching assumption; the break-even price 15.43; the bar "price -20 %" leaves 862 006 |
| Does it sell all it makes, every year, from year 1? | `streamFactor` 0.90 of the hours, all production sold, no ramp-up on this plant; `economics03` has the ramp-up; `demand-forecast` has the market |
| Why is the plant mostly a building? | `building_inFCI` 3 318 160 of `FCI` 4 083 837 |
| Twelve people for one dryer? | `operatingPositions` 11.49, `operatorsPerShift` 2.55; the run's advisory that `particulateSteps` is not declared; link to `plant-running-cost` step "Operating labour" |
| How good is the capital number? | estimate class 4, band -30/+50 % (`accLo`, `accHi`); NPV 9 195 031 to 3 211 234 |
| What happens to 19 million of cash? | the books pay no dividend (`docs/design/plant-books.md:70`) |
| Where is the stock of product? | `WC_productStock` 0 and `WC_processInventory` 0 on R1: the engine values held inventory of declared tanks, and this flowsheet declares none (`economics.workingCapital.assets[].rule`) |
| Is the tax on a loss year really a credit? | `taxOnLoss`; none occurs here |
| Prices in ten years? | constant prices; the engine prices no inflation (bad news 7) |
| What if the licence is not renewed, or costs more? | the royalty rows of years 1 to 6 and year 7; `royalty.rate` is a sensitivity input (`EconomicsPass.cpp:2426-2434`) |
| Is 37.7 % believable? | not answered by the engine: the page says the three inputs it is most exposed to (the tornado) and that all three are assumptions |
| What is the plant worth if it must be sold in year 5? | NOT printed: the balance sheet's net fixed assets of year 5 is a book value, not a price; said so |

## 4. Homes of concepts

Checked against `generated/conceptLinks.json`: none of the ids exists.
Mentions counted in the lesson modules today.

New, in this chapter:

| id | step | terms | modules mentioning today |
|---|---|---|---|
| `income-statement` | 3 | "income statement" | 0 |
| `ebitda` | 3 | "EBITDA" | 1 |
| `taxable-income` | 5 | "taxable income" | 2 |
| `cash-flow-statement` | 6 | "cash-flow statement" | 0 |
| `balance-sheet` | 2 (defined), 7 | "balance sheet" | 1 |
| `retained-earnings` | 7 | "retained earnings" | 0 |
| `equity-return` | 12 | "equity", "leverage", "owners' return" | not counted: K2 measures the terms before declaring |

New, in a neighbour, by `defines` only (no prose rewritten; rule L8 checked
by the builder for each sentence):

| id | home | terms | modules |
|---|---|---|---|
| `depreciation` | `plant-running-cost` step "Depreciation: straight line and asset classes" (`plantRunLesson.ts:102`) | "depreciation" | 4 |
| `working-capital` | `plant-cost` step "Working capital" (`plantCostLesson.ts:207`) | "working capital" | 5 |
| `internal-rate-of-return`, `payback-time` | `plant-running-cost` step 4 (`:125`) | "internal rate of return", "payback" | 2, 2 |

Marked, homed by C747's slice X2: `capital-cost`, `operating-cost`,
`net-present-value`, `cash-flow`, `break-even`, `discount-rate`; by P9:
`economic-potential`.  If X2 has declared `internal-rate-of-return` or
`payback-time` under another id, that id is used and the row above is void.

## 5. Slices

House rules of C747 section 5 and of the builder brief apply.  Sonnet
builds; reviews are Fable (Opus if Fable is out).

| slice | content | owns | waits |
|---|---|---|---|
| R0 | independent review of THIS document against the code and the runs of section 10; and the SCRIPT for Vítor (the row asks for it first): sections 2 "The steps" and 3 as one page in Portuguese, sent before any building | this file | nothing |
| K0 | two cases: `steady/economics/economics05_books_working_capital` (R1: economics04's files, the itemised block, a `sensitivity {}` block of the seven inputs of section 2) and `economics05b_books_with_loan` (R2: R1 + `financing {}`); `choupo-record` skill first; headers with no result number; READMEs with run markers; goldens by `bin/runTests --record`; closures gated; `source` and `reason` of every declared term written as author-set teaching assumptions; Tutorials Guide rows, catalogue, `docs/ai`, manifest | the two case directories | R0 |
| K1 | the chapter, steps 1 to 7 on R0: `economicsFromZero{Lesson,Facts}.ts`, the tool (a statement table component that renders `books` rows with the engine's labels and `help`, base and changed side by side, Z-2's difference), knobs `depreciableLife`, `taxRate`, each in `DOMAINS` with corners run; registry, workspace, tree, homes of steps 2 to 7, Theory Guide and EduTools Guide sections, BRAIN, BACKLOG progress; the one-number test Z-5 | the chapter's modules; shared files as C747 3.3 | R0, C747 X2 |
| K2 | steps 8 to 12 on R1 and R2, the remaining knobs, the tornado, section 3 as the closing section, quiz, problems, the neighbour `defines` of section 4, marks in `plant-cost`, `plant-running-cost`, `economics-errors`, `product-to-investment`, `sines-pta` | same modules; four neighbour lessons | K1, K0 |

Acceptance beyond the nine of C747 and the four of CLAUDE.md paragraph 3:

1. Z-1 to Z-7, each with a test.  The report lists every number the reader
   sees with its case and row, every number seen twice, and every account
   whose label or help is the engine's.
2. No account name, account value or definition of an account is a literal
   in the lesson module.
3. K1's first act: repeat the R0 runs of section 10 on the primary binary
   and report differences; K0's: reproduce R1 and R2's numbers or report the
   cause of a difference (the `source`/`reason` strings of scratch were
   placeholders and move no number).
4. After K1 the chapter is complete on an all-equity plant; K2 extends it.

## 6. Requests to Main (engine lane; none is built by this design)

| id | request | why | blocks |
|---|---|---|---|
| F1 | decision: should the teaching plant buy its heat?  Measured on R1: a `heater` (Q 73.4 kW) before the dryer, fed with ambient air at 293.15 K and allocated `steamHP`, gives `C_UT` 37 498.83 EUR/yr, `COM_d` 4 080 342, NPV 6 676 766, IRR 0.3616, break-even price 15.5668, books `worstError` 3.9e-16.  It is a new flowsheet (a third case) and the heater was not sized or costed in the scratch run | bad news 3 | nothing: the chapter states the zero |
| F2 | a depreciation method besides `straightLine`, or the notice turned into a refusal (today another word is replaced, announced) | bad news 4 | nothing |
| F3 | product and in-process stock for a plant that declares no tank (a days-of-sales rule), or the `rule` sentence shown as is | section 3 | nothing |
| F4 | `economics03_startup_years/system/postDict`: result numbers out of the header | bad news 10 | nothing |
| F5 | a resale value distinct from the book value, if Main wants the "sold in year 5" question answered | section 3 | nothing |

## 7. Risks

* X2 lands with other ids or homes: section 4's second and third tables are
  re-read against the generated file by K1 before any `defines`.
* Vítor's reading of the script (R0) may move the order of the steps: K1
  starts after it.
* The engine's `label` and `help` strings become user-visible text of a
  lesson: `check_lesson_absence_claims` and the reader-address rule
  (`noReaderAddress.test.ts`) read lesson FILES, not engine strings; if a
  help sentence breaks a lesson rule the builder reports it to Main and does
  not rewrite it in TypeScript.
* A re-record of economics04 moves the numbers of two chapters at once: Z-5
  is the test that keeps them one.

## 8. What stays out

The cost of the equipment and of the building (plant-cost); the cost of
manufacture's three-term form and the crew (plant-running-cost); the
construction schedule, ramp-up and start-up cost (economics03); land (it
adds a year -1 and a non-depreciated asset: measured, section 10, left for a
later step); inflation, exchange rates and price levels
(plant-running-cost step "Price levels"); uncertainty analysis; a company's
accounts beyond one plant (several plants, dividends, deferred tax,
carry-forward of losses: `docs/design/plant-books.md:68-96` lists what the
books do not do); national charts of accounts.

## 9. Decisions (the architect's; R0 may overturn with evidence)

1. The chapter is the three statements from zero; everything else in the row
   is a row of a statement plus a link.
2. The plant is economics04's, in three rungs; two new cases.
3. One knob per step, scalar only; the two structural changes are rungs.
4. First child of the node "Costs and risk".
5. The script for Vítor comes before K0 and K1 (the row's own order).

Rejected alternatives: a chapter that derives NPV, the cost of manufacture
and the break-even again "from zero" (three chapters already do, on this
plant: bad news 1); economics03 as the plant (eleven units, 4.4 s, an
ammonia loop a first reader cannot hold in the head); one case declaring
everything at neutral values so that every change is a knob (the engine
refuses a loan of zero, and a land block at price zero adds an empty year
-1 to every table: measured); adding blocks by a knob (no override kind
writes inside `economics {}`); the air heater in the first version (a new
flowsheet: request F1).

## 10. The measurement, reproducible

Scratch copies of `tutorials/steady/economics/economics04_building_royalty_breakeven`,
`source etc/bashrc` of the primary checkout, `choupoSolve`; KPIs and books
read from the result block of the log (`kpis.economics`, `economics.books`).
All four shipped economics cases were run first: economics01 (0.34 s, 104
golden rows) and economics02 (0.34 s, 138) write the cash flow, the three
statements and the prices but declare no break-even and no working-capital
methods; economics03 (4.4 s, 396 rows, the eleven-unit ammonia plant) adds
`financing.csv` and `sensitivity.csv`; economics04 (0.48 s, 359 rows, one
unit) is the smallest with the three break-evens and the three
working-capital methods.

| run | edit (one `sed` on `system/postDict` unless said) | exit |
|---|---|---|
| R0 knobs | `depreciableLife 9` -> `5`; `taxRate 0.21` -> `0.30`; `discountRate 0.10` -> `0.15`, -> `0.376570472717`; `workingCapital 0.15` -> `0.25`; `salvageFraction 0.0` -> `0.10`; `constant/economics` first `price 20.0` -> `15.4337383186` | 0 each |
| sensitivity | after `refuseOnMissingPrice 1;`: `sensitivity { FCI { relative accuracyBand; } price.powder { relative ( -0.20 0.20 ); } price.feed { relative ( -0.20 0.20 ); } discountRate { absolute ( 0.08 0.12 ); } taxRate { absolute ( 0.15 0.30 ); } streamFactor { absolute ( 0.80 0.95 ); } labourRate { relative ( -0.20 0.20 ); } }` | 0; base KPIs unchanged |
| R1 | the line `workingCapital 0.15;` replaced by the block of section 2 | 0 |
| R1 knob | `receivables 30 day` -> `60 day` | 0 |
| R2 | R1 + the `financing {}` block of section 2 (scratch `source "x"; reason "y";`) | 0 |
| R2 knobs | `rate 0.06` -> `0.09`; `debtFraction 0.5` -> `0.7` | 0 |
| refusals | `debtFraction 0.0`; `constructionPeriod 2` | 2 each, sentences in bad news 5, 6 |
| land | R1 + `land { price 80; ... }`: land 844 800 = 80 EUR/m2 x 10 560 m2 (the layout's plot), a year -1 in every table, NPV 6 298 427, IRR 0.2955; with `price 0` the year -1 column exists and is zero | 0 |
| others | R1 + `startupCostFraction 0.10`: year 1 tax 277 124, net profit 1 042 514, NPV 6 608 706 | 0 |
| F1 | R1 + a `heater` unit (`Q 73.4 kW`, outlet 473.16 K) fed by a new boundary stream `ambientAir` (293.15 K), the price entry `dryingAir` renamed | 0 |

## 11. Review (the designer's own, against the code, 2026-12-19)

* `PlantBooks.H` (the three statements, six identities), `EconomicsPass.cpp`
  `:2361-2412` (sensitivity grammar and its "no re-solve"), `:2426-2447`
  (the inputs a sensitivity may move), `:2995-3009` (depreciation),
  `:4602-4649` (the working-capital methods): opened.
* `gui/src/case/methodRun.ts:85-122` (three of the four override kinds and the union),
  `plantRunEngine.ts:14-60`: opened.  The step titles of the four existing
  chapters were read by `grep`; their BODIES were not read, so "already
  taught" in bad news 1 is by title and by the header of `plantRunEngine.ts`.
  R0 reads the bodies.
* NOT verified: that the WASM bundle writes `economics.books` (the case
  viewer reads it, `gui/src/case/plantBooks.ts`, so it is expected); the
  occurrence index a ScalarOverride needs for `rate` (the key also appears
  in `royalty { rate 0.03; }`) and for `price`; `financing.csv` on R2 (seen
  only on economics03's file list); P9's text (not written yet; read as its
  brief); any screen.
* Differences and ratios in sections 2 and 3 are the designer's arithmetic
  on printed rows and are recomputed by the page.

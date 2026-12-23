/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/


/*---------------------------------------------------------------------------*\
  Operating cost, cash flow and break-even of a plant -- the chapter, as DATA
  (commission C212, item B; a handbook chapter since C535).  Pinned by
  tests/plantRun.test.ts.

  SOURCES.  The relations are those the engine evaluates
  (src/postProcessing/EconomicsPass.cpp, `appraise` and the break-even block),
  in the form its run prints them; the engine's own output cites Turton et al.
  (Analysis, Synthesis and Design of Chemical Processes, 5th ed.) Eq. 7.5 for
  the fixed capital and Eq. 8.1 for COM_d.  The factors of the itemised cost
  are pointers to Peters, Timmerhaus & West (Plant Design and Economics for
  Chemical Engineers, 5th ed., 2003, ch. 6): a factor is declared with its
  source, and the chapter ships no range of its own.  The illustrative plant of
  the sections and every number not marked as the engine's are round numbers.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const PLANT_RUN_OPENING =
  "The annual cost of manufacture of a plant, \\(K\\), together with the revenue \\(R\\), gives the taxable income and the cash flow \\(\\mathrm{CF}_j\\) of each year \\(j\\); "
  + "discounted at the rate \\(i\\), the flows sum to the net present value, \\(\\mathrm{NPV}=\\sum_j \\mathrm{CF}_j(1+i)^{-j}\\). "
  + "The internal rate of return is the rate at which the NPV is zero, the discounted payback is the year at which the running sum of discounted flows reaches zero, "
  + "and a break-even is the fraction of the capacity, or the selling price, at which the appraisal returns zero. "
  + "The figure below is the engine's appraisal of one spray-drying plant: its cash flow and the running sum of its discounted flows. "
  + "The sections that follow give the cost of manufacture, the operating labour, depreciation, the cash flow, the break-even, the one-at-a-time sensitivity "
  + "and the arithmetic of price levels. Every number is the engine's run, this chapter's arithmetic on it, a reference, or a value set by the reader, and is marked as such.";

export const PLANT_RUN_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Cost of manufacture: the itemised sum and the three-term form",
    defines: [
      { id: "operating-cost", name: "Operating cost",
        terms: ["operating cost", "cost of manufacture"] },
    ],
    body: "The operating cost of a plant, its cost of manufacture, is what is paid to make the product for a year, before the plant itself is paid for. It is grouped as direct costs "
      + "(raw materials, which follow from the mass balance and the price and never from a percentage; labour; supervision; utilities; maintenance; operating "
      + "supplies; royalties; catalysts and solvents; laboratory), indirect costs (the plant overhead), fixed costs (depreciation, local taxes, insurance, rent) "
      + "and general expenses (administration, distribution and selling, research); the cost of borrowing is added at the end. Every line outside the mass balance "
      + "is a factor times a base, and the factor is declared with its source: the table in Example 2 gives, for each, the book that tabulates it (Peters, "
      + "Timmerhaus & West, 2003, ch. 6) and no value. Selling and research are fractions of the cost itself, \\(T=A+sT+rT\\), so \\(T\\) is solved, not summed. "
      + "As the engine evaluates it, the cost of manufacture without depreciation has three terms, a fraction of the fixed capital, a multiple of the labour bill "
      + "and a multiple of the bills of materials and utilities (Turton et al., Eq. 8.1). The two forms group the same bills differently, and the difference is "
      + "read term by term. The engine sets the waste-treatment term to zero and says so in its run.",
    formula: String.raw`T=\frac{A}{1-s-r}\qquad \mathrm{COM}_d=0.180\,I+2.73\,C_{OL}+1.23\,(C_{RM}+C_{UT}+C_{WT})`,
    where: [
      { sym: "T", means: "cost of production: every line below, depreciation included, financing not", unit: "million EUR per year" },
      { sym: "A", means: "the sum of every line that is not itself a fraction of T", unit: "million EUR per year" },
      { sym: "s", means: "distribution and selling, as a fraction of T" },
      { sym: "r", means: "research and development, as a fraction of T" },
      { sym: "\\mathrm{COM}_d", means: "the engine's cost of manufacture without depreciation", unit: "million EUR per year" },
      { sym: "I", means: "fixed capital investment", unit: "million EUR" },
      { sym: "C_{OL}", means: "cost of operating labour: the hired crew times the wage", unit: "million EUR per year" },
      { sym: "C_{RM}", means: "cost of raw materials, from the mass balance times the price", unit: "million EUR per year" },
      { sym: "C_{UT}", means: "cost of utilities", unit: "million EUR per year" },
      { sym: "C_{WT}", means: "cost of waste treatment; the engine sets it to zero", unit: "million EUR per year" },
    ],
    derivation: [
      { step: "Selling and research are charged as fractions of the cost itself", eq: String.raw`T=A+sT+rT` },
      { step: "Solving for T", eq: String.raw`T=\frac{A}{1-s-r}` },
    ],
  },
  {
    n: 2,
    title: "Operating labour: crew from shifts and hours",
    body: "A post that must be staffed during every hour the plant runs needs more than one person, because one person is paid for about 1960 h a year "
      + "(49 weeks of 40 h, the engine's default). The post is staffed for the shifts worked on the days the plant operates; the hours of the post divided by "
      + "the hours of one person, rounded up, give the people per post. Round the clock, 8760 h, that is 4.47 per post; the engine takes 4.5 for every plant. "
      + "As the engine evaluates it, the operators per shift are Turton's correlation in the number of particulate-solids steps \\(P\\) and of non-particulate "
      + "processing steps \\(N_{np}\\) (or a crew declared in the case), the positions are 4.5 times that number, and the labour bill is the positions times the "
      + "loaded wage times the paid hours. The wage is the cost of an hour paid.",
    formula: String.raw`\begin{aligned}&H_{post}=n_{s}\,h_{s}\,D\qquad N_{hired}=\left\lceil N_{shift}\,\frac{H_{post}}{H_{op}}\right\rceil\\[4pt]&C_{OL}=N_{hired}\,w\,H_{op}\qquad N_{OL}=\left(6.29+31.7\,P^{2}+0.23\,N_{np}\right)^{1/2}\end{aligned}`,
    where: [
      { sym: "H_{post}", means: "hours a year a post must be staffed", unit: "hour per year" },
      { sym: "n_{s}", means: "shifts worked per day" },
      { sym: "h_{s}", means: "hours in a shift", unit: "hour" },
      { sym: "D", means: "days a year the plant operates", unit: "day per year" },
      { sym: "N_{hired}", means: "operators on the payroll" },
      { sym: "N_{shift}", means: "operators needed on duty during a shift" },
      { sym: "H_{op}", means: "hours one operator is paid for in a year", unit: "hour per year" },
      { sym: "w", means: "loaded wage per hour paid", unit: "EUR per hour" },
      { sym: "C_{OL}", means: "cost of operating labour", unit: "EUR per year" },
      { sym: "N_{OL}", means: "operators per shift from Turton's correlation, as the engine prints it" },
      { sym: "P", means: "particulate-solids processing steps" },
      { sym: "N_{np}", means: "non-particulate processing steps, a value the case declares (default 7 in the engine)" },
    ],
  },
  {
    n: 3,
    title: "Depreciation: straight line and asset classes",
    defines: [
      { id: "depreciation", name: "Depreciation", terms: ["depreciation", "depreciable life"] },
    ],
    body: "Depreciation is not a payment. It is the part of the cost of the plant that the tax rules allow to be charged to each year; charged to the year it "
      + "lowers the {@taxable-income|taxable income}, and the cash flow takes the depreciation back because it was never paid. Different assets are written off over different "
      + "lives (engineering and start-up in a few years, equipment in about ten, buildings in decades, the last two possibly with a residual value), set by the "
      + "tax rules of a country and a year. Writing the whole plant off over one life changes when the tax is saved and not the total: the sooner the shield, "
      + "the larger its present value at a positive discount rate. As the engine evaluates it, depreciation is the fixed capital over one depreciable life, "
      + "straight line, charged in the years up to that life (which may be shorter than the project life); any other method named in a case is announced as not "
      + "implemented and straight line is used.",
    formula: String.raw`d_{j}=\sum_{k}\frac{I_{k}\,(1-\rho_{k})}{L_{k}}\;[\,j\le L_{k}\,]\qquad \mathrm{PV}_{shield}=\sum_{j}\frac{t\,d_{j}}{(1+i)^{j}}`,
    where: [
      { sym: "d_{j}", means: "depreciation charged in year j", unit: "million EUR per year" },
      { sym: "k", means: "an asset class" },
      { sym: "I_{k}", means: "cost of the assets of class k", unit: "million EUR" },
      { sym: "\\rho_{k}", means: "residual value of class k, as a fraction of its cost" },
      { sym: "L_{k}", means: "depreciation life of class k", unit: "year" },
      { sym: "j", means: "year, counted from the start of operation" },
      { sym: "\\mathrm{PV}_{shield}", means: "present value of the tax saved by depreciating", unit: "million EUR" },
      { sym: "t", means: "tax rate on taxable income" },
      { sym: "i", means: "discount rate" },
    ],
  },
  {
    n: 4,
    title: "Cash flow, net present value, internal rate of return and payback",
    defines: [
      { id: "cash-flow", name: "Cash flow", terms: ["cash flow"] },
      { id: "net-present-value", name: "Net present value", terms: ["net present value", "NPV"] },
      { id: "discount-rate", name: "Discount rate", terms: ["discount rate"] },
      { id: "internal-rate-of-return", name: "Internal rate of return", terms: ["internal rate of return", "IRR"] },
      { id: "payback-time", name: "Payback time", terms: ["payback", "payback time"] },
    ],
    body: "In each operating year the cash flow is the revenue less the cost of manufacture and the depreciation, taxed, with the depreciation, "
      + "which was not paid, added back. The capital goes out before the first year and the {@working-capital|working capital} at start-up; the working capital, and the "
      + "salvage after tax, return in the last year. Discounting every flow to the start-up instant and summing gives the NPV; the rate at which it is zero is "
      + "the IRR; the discounted payback is the year in which the running sum of the discounted flows turns positive. The discount rate is declared: it can be "
      + "built from components (a risk-free rate and a premium) that multiply and do not add, and in current prices inflation is a further factor. "
      + "As the engine evaluates it, year 0 is the end of construction; capital leaves at the end of each construction year in the declared fractions of the "
      + "fixed capital, so an outflow at \\(j<0\\) is compounded to start-up by the same factor \\((1+i)^{-j}\\); the working capital is invested in full at year 0; "
      + "a loss year's tax is a credit unless the case declares otherwise; a ramp-up, a start-up cost and a royalty window enter the year they belong to; a loan "
      + "changes the equity view and leaves the project NPV unchanged.",
    formula: String.raw`\begin{aligned}&\mathrm{CF}_{j}=(R_{j}-K_{j}-d_{j})(1-t)+d_{j}\qquad \mathrm{NPV}=\sum_{j=-N_c+1}^{n}\frac{\mathrm{CF}_{j}}{(1+i)^{j}}\\[4pt]&\mathrm{CF}_{n}=\mathrm{CF}^{\mathrm{op}}_{n}+W+\sigma\,I\,(1-t)\qquad 1+i=(1+T_{1})(1+T_{2})\end{aligned}`,
    where: [
      { sym: "\\mathrm{CF}_{n}", means: "after-tax cash flow of the last year n, with working capital and salvage returned", unit: "million EUR" },
      { sym: "\\mathrm{CF}^{\\mathrm{op}}_{n}", means: "after-tax cash flow of the last year from operation alone", unit: "million EUR" },
      { sym: "G_{j}", means: "taxable income of year j: revenue less cost of manufacture less depreciation", unit: "million EUR per year" },
      { sym: "\\mathrm{CF}_{j}", means: "after-tax cash flow of year j; negative for the capital outflows of the construction years j <= 0", unit: "million EUR per year" },
      { sym: "R_{j}", means: "revenue of operating year j", unit: "million EUR per year" },
      { sym: "K_{j}", means: "cost of manufacture of year j, without depreciation and financing (royalty and start-up cost included)", unit: "million EUR per year" },
      { sym: "d_{j}", means: "depreciation charged in year j", unit: "million EUR per year" },
      { sym: "t", means: "tax rate on taxable income" },
      { sym: "\\mathrm{NPV}", means: "net present value at the discount rate, referred to start-up", unit: "million EUR" },
      { sym: "N_c", means: "years of construction" },
      { sym: "n", means: "project life", unit: "year" },
      { sym: "i", means: "discount rate" },
      { sym: "W", means: "working capital, invested at start-up and recovered at the end", unit: "million EUR" },
      { sym: "\\sigma", means: "salvage value recovered at the end, as a fraction of the fixed capital" },
      { sym: "I", means: "fixed capital investment", unit: "million EUR" },
      { sym: "T_{1}", means: "first component of the discount rate, for example the risk-free rate" },
      { sym: "T_{2}", means: "second component, for example the risk premium; inflation when the flows are in current prices" },
    ],
    derivation: [
      { step: "Taxable income of year j: revenue less cost less depreciation", eq: String.raw`G_{j}=R_{j}-K_{j}-d_{j}` },
      { step: "Profit after tax at rate t; depreciation, never paid, is added back", eq: String.raw`\mathrm{CF}_{j}=G_{j}(1-t)+d_{j}=(R_{j}-K_{j})(1-t)+t\,d_{j}` },
      { step: "Each flow is brought to start-up by (1 + i) to the power of minus its year", eq: String.raw`\mathrm{NPV}=\sum_{j}\mathrm{CF}_{j}\,(1+i)^{-j}` },
    ],
  },
  {
    n: 5,
    title: "Break-even: the operating, NPV and price answers",
    defines: [
      { id: "break-even", name: "Break-even", terms: ["break-even", "break even"] },
    ],
    body: "Some costs do not move with the quantity made (the crew, maintenance, depreciation, taxes); others do (raw materials, utilities, catalysts, a royalty on "
      + "sales). Sales and total cost drawn against the fraction of the capacity sold cross at the operating break-even, the fraction below which the plant loses "
      + "money. Three break-evens exist and they differ: the operating one on the total cost, the one at which the NPV is zero for the fraction of the "
      + "capacity sold, and the one at which the NPV is zero for the selling price. The last two use the same revenue and costs as the NPV, so putting the "
      + "break-even back into the appraisal must return zero. As the engine evaluates it, with a `breakEven {}` block declared, the fixed part is "
      + "\\(F=0.180\\,I+2.73\\,C_{OL}+d\\) and the variable part \\(V=1.23\\,(C_{RM}+C_{UT}+C_{WT})\\) at full production, with the revenue net of a royalty on sales; "
      + "the start-up cost, the ramp-up, the tax and the capital charge are outside the operating answer. The NPV answer and the price answer are found by "
      + "pricing the appraisal again with only that quantity moved. Because the NPV is linear in the selling price, the price answer follows from two appraisals.",
    formula: String.raw`x^{*}=\frac{F}{S-V}\qquad F=C(0)\qquad V=C(1)-C(0)\qquad p^{*}=p-\frac{\mathrm{NPV}}{b}`,
    where: [
      { sym: "a", means: "net present value at a selling price of zero, the intercept of NPV(p) = a + b p", unit: "million EUR" },
      { sym: "x^{*}", means: "operating break-even: the fraction of the design production at which sales equal the total cost" },
      { sym: "F", means: "the part of the total cost that does not move with the quantity: the cost at zero sales", unit: "million EUR per year" },
      { sym: "S", means: "sales at full capacity", unit: "million EUR per year" },
      { sym: "V", means: "the part of the total cost that grows from zero to full capacity", unit: "million EUR per year" },
      { sym: "C(x)", means: "total cost of production when a fraction x of the capacity is sold", unit: "million EUR per year" },
      { sym: "p^{*}", means: "selling price at which the NPV is zero, every other input held", unit: "EUR per kg" },
      { sym: "p", means: "declared selling price", unit: "EUR per kg" },
      { sym: "\\mathrm{NPV}", means: "net present value at the price p", unit: "million EUR" },
      { sym: "b", means: "change of the NPV per unit of selling price; constant, because the NPV is linear in the price", unit: "million EUR per (EUR per kg)" },
    ],
    derivation: [
      { step: "Total cost at the fraction x is linear in x; sales are proportional to x", eq: String.raw`C(x)=F+V\,x\qquad \text{sales}=S\,x` },
      { step: "Sales equal cost where", eq: String.raw`S\,x^{*}=F+V\,x^{*}\;\Rightarrow\;x^{*}=\frac{F}{S-V}` },
      { step: "NPV linear in p: NPV(p) = a + b p, zero at p*", eq: String.raw`a+b\,p^{*}=0\;\Rightarrow\;p^{*}=p-\frac{\mathrm{NPV}}{b}` },
    ],
  },
  {
    n: 6,
    title: "Sensitivity: one input at a time",
    body: "One input is moved at a time by the same relative amount, for example 10 %, and the NPV is read at each end; the bars, sorted, form the tornado. "
      + "The elasticity puts the bars in one unit, the relative change of the NPV for a relative change of the input, so that inputs of different kinds (a price, "
      + "a capital, a rate) are ranked together. A cost input of about a tenth of the cost of production or more can decide a project; one of two per cent "
      + "cannot. For the selling price the elasticity follows from the break-even price alone: the NPV is linear in the price and zero at \\(p^{*}\\), so "
      + "\\(E_p=p/(p-p^{*})\\). As the engine evaluates it, a `sensitivity {}` block moves the declared inputs one at a time on the converged flowsheet, through the "
      + "same cash-flow arithmetic, and publishes the inputs in order of the NPV swing. The block attaches no probability to any end and is not an uncertainty "
      + "analysis; inputs move together in reality and a tornado does not.",
    formula: String.raw`E_{x}=\frac{\mathrm{NPV}(x_{0}(1+\delta))-\mathrm{NPV}(x_{0}(1-\delta))}{2\,\delta\;\mathrm{NPV}(x_{0})}\qquad E_{p}=\frac{p}{p-p^{*}}`,
    where: [
      { sym: "E_{x}", means: "elasticity of the NPV to the input x: per cent of NPV per per cent of x" },
      { sym: "x_{0}", means: "the value of the input in the base case" },
      { sym: "\\delta", means: "the relative step, for example 0.10 for 10 %" },
      { sym: "\\mathrm{NPV}(x)", means: "net present value when the input has the value x and everything else is as in the base case", unit: "million EUR" },
      { sym: "E_{p}", means: "elasticity of the NPV to the selling price" },
      { sym: "p", means: "selling price in the base case", unit: "EUR per kg" },
      { sym: "p^{*}", means: "selling price at which the NPV is zero", unit: "EUR per kg" },
    ],
    derivation: [
      { step: "NPV linear in p and zero at p*", eq: String.raw`\mathrm{NPV}(p)=b\,(p-p^{*})` },
      { step: "Elasticity (p / NPV) times the slope b", eq: String.raw`E_{p}=\frac{p}{b\,(p-p^{*})}\,b=\frac{p}{p-p^{*}}` },
    ],
  },
  {
    n: 7,
    title: "Price levels, currency and market arithmetic",
    body: "A price or a cost quoted for another year is brought to the price level of the year of the analysis by the ratio of a price index now to the index "
      + "in the year of the quotation (for equipment, a plant-cost index declared with its source). A figure in another currency is multiplied by a declared, dated "
      + "rate. The market a plant can supply is first estimated from the apparent consumption, production plus imports minus exports; customs data are often "
      + "FOB (free on board, at the exporter's port) and the buyer pays CIF (cost, insurance, freight), so a declared uplift for freight and insurance is added "
      + "before a comparison with a delivered price. The unit {@gross-margin|gross margin}, the price less the raw-material cost per unit, is the first check that a product "
      + "is worth making. The volume forecast is the subject of the demand-forecast chapter.",
    formula: String.raw`P_{now}=P_{x}\,\frac{J_{now}}{J_{x}}\qquad A=Q+M-X\qquad P_{CIF}=P_{FOB}\,(1+\phi+\nu)\qquad g=p-\frac{C_{RM}}{N}`,
    where: [
      { sym: "P_{now}", means: "a price or cost brought to the price level of the year of the analysis" },
      { sym: "P_{x}", means: "the price or cost as quoted in year x" },
      { sym: "J_{now}", means: "price index in the year of the analysis" },
      { sym: "J_{x}", means: "price index in the year of the quotation" },
      { sym: "A", means: "apparent consumption of the market", unit: "tonne per year" },
      { sym: "Q", means: "domestic production", unit: "tonne per year" },
      { sym: "M", means: "imports", unit: "tonne per year" },
      { sym: "X", means: "exports", unit: "tonne per year" },
      { sym: "P_{CIF}", means: "price delivered, with cost, insurance and freight" },
      { sym: "P_{FOB}", means: "price free on board at the exporter's port" },
      { sym: "\\phi", means: "freight, as a fraction of the FOB price; declared" },
      { sym: "\\nu", means: "insurance, as a fraction of the FOB price; declared" },
      { sym: "g", means: "unit gross margin", unit: "EUR per unit" },
      { sym: "p", means: "selling price", unit: "EUR per unit" },
      { sym: "C_{RM}", means: "raw-material bill of the year", unit: "EUR per year" },
      { sym: "N", means: "units sold in the year", unit: "unit per year" },
    ],
  },
];

export const PLANT_RUN_QUIZ: readonly QuizQuestion[] = [
  {
    id: "crew-hired",
    q: "A plant needs 6 operators on duty and works 3 shifts of 8 h on 330 days. One operator is paid 1960 h a year. How many operators are on the payroll?",
    options: [
      "6, the number on duty in a shift",
      "18, three crews of six",
      "36, to cover sickness",
      "25: the posts are staffed 7920 h a year, 7920/1960 = 4.04 people per post, 6 x 4.04 = 24.2, rounded up",
    ],
    correct: 3,
    feedback: "The crew follows from the hours a post must be covered and the hours one person works, not from the number of shifts. Round the clock, "
      + "8760 h, it would be 4.47 per post; the engine takes 4.5.",
    steps: [2],
    origins: ["assumption"],
  },
  {
    id: "turton-vs-itemised",
    q: "The itemised cost without depreciation and the engine's COM_d come out 6 million apart on the same plant. What is the right conclusion?",
    options: [
      "One of them has an error and must be corrected",
      "The itemised one is always the larger",
      "COM_d includes depreciation and the itemised one does not",
      "They group the same bills differently: the engine charges a fixed fraction of the capital, multiples of the labour and of the bills, and has no waste term; the difference is read term by term",
    ],
    correct: 3,
    feedback: "COM_d is 0.180 I + 2.73 C_OL + 1.23 (C_RM + C_UT + C_WT) and excludes depreciation; the factors stand for what the itemised lines add up to on a "
      + "typical plant. Neither is more correct; Example 2 sets each term of one against the group of lines it stands for.",
    steps: [1],
  },
  {
    id: "dep-classes",
    q: "A plant is written off over classes (3, 10 and 25 years) instead of one 10-year straight line. At a positive discount rate, what changes?",
    options: [
      "The total depreciated changes",
      "Nothing: the tax saved is the same",
      "When the tax is saved changes, so the present value of the tax shield changes; the total depreciated up to the residuals does not",
      "The NPV before tax changes",
    ],
    correct: 2,
    feedback: "Depreciation moves tax between years. Money saved earlier is worth more, so the order matters at i > 0. The engine writes the whole plant off "
      + "over one life, straight line.",
    steps: [3],
  },
  {
    id: "index",
    q: "A cost of 10 in a year when the index was 400 is brought to a year when it is 500. What is the new cost?",
    options: ["8", "10", "12.5", "50"],
    correct: 2,
    feedback: "cost x index_now / index_then = 10 x 500/400 = 12.5. The ratio the wrong way round lowers a cost that has risen.",
    steps: [7],
  },
  {
    id: "npv-small",
    q: "A project spends 100 at year 0 and returns 60 at the end of each of years 1 and 2. At a discount rate of 10 %, what is the NPV?",
    options: ["+20.0, the undiscounted sum", "-4.13", "+10.0", "+4.13"],
    correct: 3,
    feedback: "NPV = -100 + 60/1.10 + 60/1.10^2 = -100 + 54.55 + 49.59 = +4.13. The undiscounted sum, +20, ignores the time value; the IRR of this "
      + "project is slightly above 13 %, where the NPV falls to zero.",
    steps: [4],
  },
  {
    id: "break-even-fraction",
    q: "A plant has a fixed cost F = 3.0 million EUR per year, a variable cost V = 1.5 at full capacity and sales S = 6.2 at full capacity. What is the operating break-even?",
    options: ["0.48, F/S", "0.64, F/(S - V)", "0.97, (F + V)/S", "0.52, V/(S - F)"],
    correct: 1,
    feedback: "x* = F/(S - V) = 3.0/(6.2 - 1.5) = 0.638. F/S = 0.484 leaves out the variable cost that every unit sold carries; (F + V)/S = 0.726 is the "
      + "cost of full capacity over its sales, not a fraction.",
    steps: [5],
  },
  {
    id: "price-linear",
    q: "The NPV of a plant is 5.0 million EUR at a selling price of 20 EUR/kg and 2.0 million EUR at 18 EUR/kg, every other input held. At what price is the NPV zero?",
    options: ["16.7 EUR/kg", "14.0 EUR/kg", "18.0 EUR/kg", "12.0 EUR/kg"],
    correct: 0,
    feedback: "The NPV is linear in the price, with slope b = (5.0 - 2.0)/(20 - 18) = 1.5 million EUR per EUR/kg, so p* = 20 - 5.0/1.5 = 16.67 EUR/kg. "
      + "The elasticity at 20 EUR/kg is p/(p - p*) = 20/3.33 = 6.",
    steps: [5, 6],
  },
];

export const PLANT_RUN_LIMITS: readonly LessonLimit[] = [
  {
    id: "illustrations",
    title: "Illustrative plant and starting values",
    body: "The plant of the itemised sections, its prices, wages, tax rate and discount rate are round numbers chosen to show the arithmetic. The factors of "
      + "the cost of production carry a pointer to the book that tabulates them and no range: a range recalled and not checked against the book would be "
      + "falsely sourced. The engine's coefficients carry the file of the engine in which they are set. The textbook equations are cited as the engine's own "
      + "output cites them; the chapter's arithmetic reproduces the engine's relations and is not a second source.",
  },
  {
    id: "engine",
    title: "Scope of the engine's appraisal",
    body: "The engine computes Turton's three-term cost of manufacture, a crew from a correlation or a declaration, straight-line depreciation over one life, "
      + "the cash flow with a construction schedule, a ramp-up, a start-up cost, a royalty window and a loan, NPV, IRR, paybacks, a one-at-a-time sensitivity, "
      + "and, when the case declares them, the break-evens, a building cost from the rooms' areas and the working capital by three methods. "
      + "The itemised cost of production and depreciation by asset class are the chapter's arithmetic only.",
  },
  {
    id: "not-advice",
    title: "Tax rules, royalties and risk",
    body: "Depreciation lives, tax rates and royalties are set by the rules and contracts that apply to the project, which a chapter cannot know; the "
      + "arithmetic is not financial or legal advice. A tornado moves one input at a time and attaches no probability to any of them: it ranks levers and "
      + "does not measure risk.",
  },
];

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
  Errors in the economics of a plant -- the chapter, as DATA
  (commission C210, synthesis item E7; a handbook chapter since C535).
  Pinned by tests/economicsErrors.test.ts.

  The mistakes are error CLASSES met in earlier design reports; no product,
  group or report is named.  The arithmetic is standard (present value,
  straight-line depreciation, tax on taxable income); the guard of each class
  is read from the engine and held to its source by the test.

  SOURCES.  Turton, Shaeiwitz, Bhattacharyya & Whiting, Analysis, Synthesis
  and Design of Chemical Processes, 5th ed. (2018): ch. 8 (cost of
  manufacture, Eq. 8.1), ch. 9 (engineering economic analysis: time value of
  money, depreciation, taxation), ch. 10 (profitability analysis: NPV, DCFROR,
  working capital); Peters, Timmerhaus & West, Plant Design and Economics for
  Chemical Engineers, 5th ed. (2003); Towler & Sinnott, Chemical Engineering
  Design, 2nd ed. (2012), ch. 9 (economic evaluation of projects).  The
  relations are those the engine evaluates (src/postProcessing/EconomicsPass.cpp).
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const ECON_ERRORS_OPENING =
  "The economics of a plant is a chain of standard relations: the quantity sold times the price gives the revenue, the cost of manufacture and the depreciation are deducted, "
  + "tax is charged on what is left, the depreciation is added back, and the yearly cash flows \\(C_j\\) are discounted at the rate \\(i\\) to the net present value, "
  + "\\(\\mathrm{NPV}=\\sum_j C_j(1+i)^{-j}\\). A relation of the chain is rarely wrong; what is put into it is, and a figure of the wrong unit, year or basis is as plausible as the right one. "
  + "Eight recurring errors are set out here, each as the wrong and the right calculation on the same inputs: a quantity sold that exceeds the production, a break-even computed on another revenue than the NPV's, "
  + "tax charged on sales, a royalty outside its patent window, one of three working capitals chosen for its result, a discount rate read as the cause of an IRR, a utility bill in the wrong unit, "
  + "and a cost per square metre without a declaration. The figure below is the appraisal of one spray-drying plant by the engine, with the NPV drawn against the discount rate; "
  + "the sections that follow set each error against the engine's printed numbers for that plant and state what the engine checks and what is left to the author. "
  + "Every number is the engine's run, this chapter's arithmetic on it, a reference, or a value set by the reader, and is marked as such.";

export const ECON_ERRORS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Quantity sold",
    body: "A plant makes at most its design production \\(Q\\), and a market buys at most its demand \\(D\\), of which a new entrant wins a share \\(s\\). "
      + "The quantity that can be sold is the smaller of the two. Two errors recur: the quantity is multiplied by a factor chosen so that the plant is full "
      + "(the factor is an assumption about the market and carries no information about the plant), and a series in thousands of packs is read as millions, which multiplies "
      + "every revenue by 1000 and, because the revenue then dwarfs the investment, yields an absurd return. A quantity above \\(Q\\) is impossible whatever the market. "
      + "As the engine evaluates it, the quantity is never an input: the revenue of the year is the mass flow of each priced product stream, which the mass balance fixes, "
      + "times its price times the operating hours \\(H=f_s\\cdot 8760\\), and a ramp-up fraction of a year multiplies it and is confined to the interval from 0 to 1.",
    formula: String.raw`N=\min\!\big(Q,\;D\,s\big)\qquad \varphi_{\mathrm{fill}}=\frac{Q}{D\,s}\qquad R=3600\,\dot m\,p\,H\qquad H=f_{s}\cdot 8760`,
    where: [
      { sym: "N", means: "quantity the plant can sell", unit: "million packs per year" },
      { sym: "Q", means: "design production of the plant", unit: "million packs per year" },
      { sym: "D", means: "demand of the market for the product", unit: "million packs per year" },
      { sym: "s", means: "share of that demand the plant can win" },
      { sym: "\\varphi_{\\mathrm{fill}}", means: "factor by which the share would have to be multiplied to fill the plant: an assumption to be argued, not applied" },
      { sym: "R", means: "revenue of the year at full production", unit: "EUR per year" },
      { sym: "\\dot m", means: "mass flow of the product stream, from the mass balance", unit: "kg per second" },
      { sym: "p", means: "price of the product", unit: "EUR per kg" },
      { sym: "H", means: "operating hours of the year", unit: "hour per year" },
      { sym: "f_{s}", means: "stream factor: the fraction of the 8760 hours of a year in which the plant operates" },
    ],
  },
  {
    n: 2,
    title: "Break-even and net present value on one revenue",
    body: "The {@break-even|break-even} is the quantity at which the project just pays for itself. When the {@net-present-value|NPV} is computed at one price and the break-even at another "
      + "(a price from a different table, year or packaging), the two statements concern two different plants: the NPV can be strongly positive while the break-even "
      + "states that the plant must sell more than it sells. The test is one line: the break-even put back into the NPV returns zero. "
      + "In the simple chain below, a plant that pays \\(I\\) at year 0 and earns the after-tax {@cash-flow|cash flow} \\(C\\) in each of \\(L\\) years has the NPV \\(-I+C\\,a\\), "
      + "where \\(a\\) is the present value of one unit paid at the end of each year; setting the NPV to zero and solving for the quantity gives \\(N^{*}\\). "
      + "As the engine evaluates it, the chain is longer (construction years, ramp-up, {@working-capital|working capital}, royalty window, tax credit on a loss), so a break-even is found by pricing "
      + "the whole appraisal again with only the quantity, or only the price, moved, and the NPV there is zero by construction. Because the NPV is linear in the price, "
      + "the price at which it is zero is \\(p^{*}=p-\\mathrm{NPV}/b\\), with \\(b\\) the change of the NPV per unit of price.",
    formula: String.raw`\begin{aligned}&C=\big[(p-v)N-F-d\big](1-t)+d\qquad \mathrm{NPV}=-I+C\,a\\[4pt]&a=\frac{1-(1+i)^{-L}}{i}\qquad N^{*}=\frac{\left(\dfrac{I}{a}-d\right)\dfrac{1}{1-t}+F+d}{p-v}\end{aligned}`,
    where: [
      { sym: "C", means: "annual after-tax cash flow", unit: "million EUR per year" },
      { sym: "p", means: "price per pack", unit: "EUR per pack" },
      { sym: "v", means: "variable cost per pack", unit: "EUR per pack" },
      { sym: "N", means: "quantity sold", unit: "million packs per year" },
      { sym: "F", means: "fixed annual costs, depreciation excluded", unit: "million EUR per year" },
      { sym: "d", means: "annual depreciation, straight line: the investment over the depreciable life", unit: "million EUR per year" },
      { sym: "t", means: "tax rate on taxable income" },
      { sym: "\\mathrm{NPV}", means: "net present value at the {@discount-rate|discount rate}", unit: "million EUR" },
      { sym: "I", means: "fixed capital investment, paid at year 0", unit: "million EUR" },
      { sym: "a", means: "present value factor of L equal yearly payments at the discount rate" },
      { sym: "i", means: "discount rate" },
      { sym: "L", means: "project life", unit: "year" },
      { sym: "N^{*}", means: "quantity at which the NPV is zero, at the price p", unit: "million packs per year" },
      { sym: "p^{*}", means: "price at which the NPV is zero, every other input held", unit: "EUR per pack" },
      { sym: "b", means: "change of the NPV per unit of price; constant, because the NPV is linear in the price", unit: "million EUR per (EUR per pack)" },
    ],
    derivation: [
      { step: "Annual cash flow: profit after tax on the {@taxable-income|taxable income}, with the {@depreciation|depreciation}, which is not paid, added back", eq: String.raw`C=\big[(p-v)N-F-d\big](1-t)+d` },
      { step: "NPV of the outlay at year 0 and L equal yearly flows", eq: String.raw`\mathrm{NPV}=-I+C\,a` },
      { step: "Zero NPV requires the cash flow to repay the outlay over the annuity", eq: String.raw`C=\frac{I}{a}\;\Rightarrow\;(p-v)N^{*}-F-d=\left(\frac{I}{a}-d\right)\frac{1}{1-t}` },
      { step: "Solving for the quantity", eq: String.raw`N^{*}=\frac{\left(\dfrac{I}{a}-d\right)\dfrac{1}{1-t}+F+d}{p-v}` },
    ],
  },
  {
    n: 3,
    title: "Tax on taxable income",
    body: "A company pays tax on what is left after the {@operating-cost|cost of manufacture} and the depreciation of the plant have been deducted from the sales. "
      + "Charging the rate on the sales takes tax on money that was never profit: at a rate of 21 % it takes a fifth of the sales whatever the margin, which on a margin of "
      + "twenty or thirty per cent is most or all of the operating profit, and the cash flow and the NPV fall by the whole difference. The depreciation is deducted for tax but is not a cash payment, "
      + "so it returns to the cash flow. As the engine evaluates it, the taxable income of each year is the revenue less the cost of manufacture, the depreciation, "
      + "the royalty and any start-up cost; the tax is the rate times it, and a loss year earns a credit at the same rate unless the case declares otherwise; "
      + "the cash-flow table writes the taxable income and the tax of every year.",
    formula: String.raw`T=t\,\big(S-K-d\big)\qquad C=S-K-T`,
    where: [
      { sym: "T", means: "tax paid in the year", unit: "million EUR per year" },
      { sym: "t", means: "tax rate on taxable income" },
      { sym: "S", means: "sales of the year: the price times the quantity", unit: "million EUR per year" },
      { sym: "K", means: "cost of manufacture of the year, depreciation excluded", unit: "million EUR per year" },
      { sym: "d", means: "depreciation charged in the year", unit: "million EUR per year" },
      { sym: "C", means: "after-tax cash flow of the year", unit: "million EUR per year" },
    ],
    derivation: [
      { step: "Profit after tax at rate t on the taxable income; the depreciation is added back because it was never paid", eq: String.raw`C=(S-K-d)(1-t)+d` },
      { step: "Expanding, the cash flow is the sales less the cost less the tax", eq: String.raw`C=S-K-t\,(S-K-d)=S-K-T` },
    ],
  },
  {
    n: 4,
    title: "Royalty window",
    body: "A royalty is a payment for the right to use a protected invention. Once the patent has expired nothing is owed, and a generic plant designed for the day of expiry owes "
      + "none; charging it over the whole life of the project subtracts a cost that does not exist. The opposite error is as frequent: a royalty at a given rate looks like "
      + "an ordinary cost, but if the patent is in force and no licence is held, the product cannot lawfully be sold and no royalty line repairs that. The royalty is the sales times the "
      + "rate, in the years in which a licence that is held applies, and its present value is that of an annuity of \\(E\\) years. "
      + "As the engine evaluates it, a `royalty {}` block carries a rate, a basis, the last operating year \\(E\\) that carries it, and a source and a reason; "
      + "the royalty is a cost of manufacture deducted before the tax, charged in years 1 to \\(E\\), and a block without \\(E\\) is refused.",
    formula: String.raw`R_j=r\,S_j\quad (j\le E),\qquad R_j=0\quad (j>E)\qquad \mathrm{PV}=\sum_{j=1}^{E}\frac{r\,S_j}{(1+i)^{j}}`,
    where: [
      { sym: "R_j", means: "royalty paid in operating year j", unit: "million EUR per year" },
      { sym: "r", means: "royalty rate on net sales, from the licence held" },
      { sym: "S_j", means: "net sales of operating year j", unit: "million EUR per year" },
      { sym: "j", means: "operating year, 1 to the project life" },
      { sym: "E", means: "last operating year in which the licensed patent is in force; 0 when it expired before the launch" },
      { sym: "\\mathrm{PV}", means: "present value of the royalties, before the tax they save", unit: "million EUR" },
      { sym: "i", means: "discount rate" },
    ],
  },
  {
    n: 5,
    title: "Three rules for the working capital",
    body: "The money tied up in running the plant (raw material in stock, customers who have not yet paid, cash kept for wages, less what suppliers have not yet been paid) "
      + "is the {@working-capital|working capital}. Three rules are in use: a fraction of the fixed capital, a fraction of the annual sales, and a build-up from days of stock, receivables, cash and payables. "
      + "They answer one question with numbers that can differ by a large factor, and choosing the rule for its result is a choice about the result. "
      + "The capital is invested at the start and recovered at the end of the project, so it costs the NPV only its time value, \\(W\\,[1-(1+i)^{-L}]\\), and the size of the sum matters "
      + "less than the cash it ties up in the meantime. As the engine evaluates it, the appraisal uses one method, a fraction of the fixed capital by default or the build-up "
      + "when `workingCapital {}` is declared as a block with all four periods and their units; the declared fractions of the sales and of the fixed capital are printed beside "
      + "the method used, with the ratio of the largest to the smallest.",
    formula: String.raw`W_{\mathrm{F}}=\beta\,F\qquad W_{\mathrm{S}}=\alpha\,S\qquad W_{\mathrm{i}}=\frac{d_{\mathrm{r}}M+d_{\mathrm{s}}S+d_{\mathrm{k}}K-d_{\mathrm{y}}M}{365}\qquad \Delta\mathrm{NPV}=-W\big[1-(1+i)^{-L}\big]`,
    where: [
      { sym: "W_{\\mathrm{F}}", means: "working capital as a fraction of the fixed capital", unit: "million EUR" },
      { sym: "W_{\\mathrm{S}}", means: "working capital as a fraction of the annual sales", unit: "million EUR" },
      { sym: "W_{\\mathrm{i}}", means: "itemised working capital: days of stock, receivables and cash, less payables (the product stock of the plant-cost build-up is not used here)", unit: "million EUR" },
      { sym: "\\beta", means: "fraction of the fixed capital" },
      { sym: "\\alpha", means: "fraction of the annual sales" },
      { sym: "F", means: "fixed capital investment", unit: "million EUR" },
      { sym: "S", means: "annual sales", unit: "million EUR per year" },
      { sym: "K", means: "annual cost of manufacture, depreciation excluded", unit: "million EUR per year" },
      { sym: "M", means: "annual purchases of raw material", unit: "million EUR per year" },
      { sym: "d_{\\mathrm{r}}", means: "days of raw material held in stock", unit: "day" },
      { sym: "d_{\\mathrm{s}}", means: "days of sales that customers still owe", unit: "day" },
      { sym: "d_{\\mathrm{k}}", means: "days of cost of manufacture kept as cash", unit: "day" },
      { sym: "d_{\\mathrm{y}}", means: "days of raw-material purchases not yet paid to suppliers", unit: "day" },
      { sym: "W", means: "the working capital of the method adopted", unit: "million EUR" },
      { sym: "\\Delta\\mathrm{NPV}", means: "change of the NPV caused by the working capital, invested at year 0 and recovered at the end of year L", unit: "million EUR" },
      { sym: "i", means: "discount rate" },
      { sym: "L", means: "project life", unit: "year" },
    ],
    derivation: [
      { step: "Outflow W at year 0, inflow W at the end of year L", eq: String.raw`\Delta\mathrm{NPV}=-W+W(1+i)^{-L}` },
      { step: "Collecting the terms", eq: String.raw`\Delta\mathrm{NPV}=-W\big[1-(1+i)^{-L}\big]` },
    ],
  },
  {
    n: 6,
    title: "Discount rate and internal rate of return",
    body: "The discount rate is the return required on the money, at the risk of this plant, because the money could earn that elsewhere; it is declared before the calculation and enters the NPV. "
      + "The {@internal-rate-of-return|internal rate of return} is another quantity: the rate at which the NPV of this cash flow is zero. It is a property of the cash flow and does not depend on the rate declared. "
      + "An IRR of several hundred per cent therefore states that the cash flow is enormous next to the investment, which is almost always a scale error upstream (the section on the quantity sold), "
      + "and not a consequence of the rate. A discount rate of 40 to 80 % has its own effect: it discounts the later years to almost nothing, and any rate above the IRR makes the NPV negative. "
      + "As the engine evaluates it, the IRR is found by bisection and Newton on the cash-flow table; above 200 % a warning prints that the appraisal may be mis-scaled, "
      + "and a cumulative cash flow that changes sign more than once flags that the IRR may not be unique, so that the NPV is the figure to use.",
    formula: String.raw`\mathrm{NPV}(i)=\sum_{j=0}^{L}\frac{C_j}{(1+i)^{j}}\qquad \mathrm{NPV}(i^{\mathrm{IRR}})=0`,
    where: [
      { sym: "\\mathrm{NPV}(i)", means: "net present value at the discount rate i", unit: "million EUR" },
      { sym: "i", means: "discount rate: a requirement declared by the author" },
      { sym: "C_j", means: "cash flow at the end of year j; the investment, negative, at j = 0", unit: "million EUR" },
      { sym: "L", means: "project life", unit: "year" },
      { sym: "i^{\\mathrm{IRR}}", means: "internal rate of return: the rate at which this cash flow has zero NPV, a result" },
    ],
  },
  {
    n: 7,
    title: "Units of a utility bill",
    body: "A price is quoted per unit (per kilowatt-hour, per gigajoule, per cubic metre, per litre) and the quantity is measured in another. A number of litres multiplied by a price per cubic metre "
      + "is wrong by a factor of 1000; a quantity in gigajoules multiplied by a price per kilowatt-hour is wrong by a factor of 278. The bill is the quantity converted into the unit "
      + "of the price, times the price, and a quantity of energy cannot be priced per unit of volume. The conversion goes through the SI base unit, joule or cubic metre. "
      + "As the engine evaluates it, the utility cost of a record is a bare number in EUR per GJ, and the bill of a unit is its duty in watts converted to GJ per hour times that cost.",
    formula: String.raw`B=\frac{q\,f_q}{f_p}\,c`,
    where: [
      { sym: "B", means: "the bill", unit: "EUR" },
      { sym: "q", means: "the quantity, as measured, in its own unit" },
      { sym: "f_q", means: "the quantity's unit expressed in the SI base unit (joule or cubic metre)" },
      { sym: "f_p", means: "the unit the price is quoted per, expressed in the same SI base unit" },
      { sym: "c", means: "the price, per its unit", unit: "EUR per priced unit" },
    ],
  },
  {
    n: 8,
    title: "Unit cost of a building",
    body: "A cost per square metre depends on what the square metre is: a classified clean room with its air handling, a warehouse or an office; on the year; and on whether services and fit-out "
      + "are included. Two reports quoting 200 and 1000 EUR per square metre for \"the building\" differ by a factor of five and cannot be compared, because neither states what it covers. "
      + "A unit cost is a declaration with its year, its source and the reason it describes this building. The total is the area times the declared unit cost, and the spread between two declarations "
      + "is the size of the question the report has to answer. As the engine evaluates it, a `buildings {}` block prices each room grade per square metre, with a source and a reason; "
      + "the area is the sum of the declared rooms' floor areas (a lower bound, since walls and corridors not listed as rooms are not counted), and a price without its source and reason is refused.",
    formula: String.raw`C_{\mathrm{b}}=\sum_{g}A_{g}\,u_{g}`,
    where: [
      { sym: "C_{\\mathrm{b}}", means: "building cost", unit: "EUR" },
      { sym: "g", means: "a room grade (class of cleanliness and services)" },
      { sym: "A_{g}", means: "floor area of the rooms of grade g", unit: "m2" },
      { sym: "u_{g}", means: "declared unit cost of grade g, with its year, source and reason", unit: "EUR per m2" },
    ],
  },
  {
    n: 9,
    title: "Coverage of the engine's guards",
    body: "The engine refuses a few quantities that are arithmetically impossible (a ramp-up above 1, two homes for the year's hours, a royalty without an end, a price without a source). "
      + "It announces a few (an IRR above 200 %, an IRR that may not be unique). It evaluates its own chain once, in one place, and writes the lines that a hand calculation can be compared with. "
      + "For a break-even computed by hand, the choice of a working-capital method, the size of the discount rate, a royalty window declared against the wrong patent and a unit cost "
      + "it applies no judgement, and the check belongs to the author. A consistent run proves that the engine's chain is consistent; it does not prove that the inputs are those of the plant described.",
  },
];

export const ECON_ERRORS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "sold-min",
    q: "A plant produces 14 million packs a year. The market it can win is 8 million. A report sells 14 million \"to fill the plant\". What is wrong with the quantity?",
    options: [
      "Nothing: a plant is built to be filled",
      "The price should be lowered by 1.75",
      "The sold quantity is set by the smaller of the plant and the market; filling the plant would need a factor of 14/8 = 1.75 on the market share, an assumption to be argued, not a quantity to book",
      "The plant should be 8 times bigger",
    ],
    correct: 2,
    feedback: "What can be sold is the smaller of the plant's production and the market's share, here 8 million packs a year. "
      + "The factor that would make the market fill the plant, 14/8 = 1.75, is an assumption about the market and is shown and argued.",
    steps: [1],
  },
  {
    id: "tax-base",
    q: "Sales are 30 million, cost of manufacture 20 million, depreciation 3 million, tax rate 21 %. How much is the tax?",
    options: [
      "2.1 million (21 % of the operating margin 10)",
      "1.47 million (21 % of the taxable income 7)",
      "6.3 million (21 % of sales)",
      "0, depreciation is not deductible",
    ],
    correct: 1,
    feedback: "The taxable income is 30 - 20 - 3 = 7; 21 % of it is 1.47. The rate on sales gives 6.3, more than four times as much.",
    steps: [3],
  },
  {
    id: "irr-rate",
    q: "A report discounts at 60 % and obtains an IRR of 400 %. What does the IRR state about the 60 %?",
    options: [
      "Nothing: the IRR is independent of the rate declared; 400 % states that the cash flow is large against the investment, which points to a scale error upstream",
      "That 60 % was too low",
      "That 60 % produced the 400 %",
      "That the NPV is negative",
    ],
    correct: 0,
    feedback: "The IRR is the rate at which this cash flow has zero NPV and is independent of the rate declared. An IRR far above any plausible "
      + "return is a symptom to be traced to the inputs; the engine prints a warning above 200 %.",
    steps: [6],
  },
  {
    id: "units-bill",
    q: "A pump uses 500 kW for 6000 hours. The tariff is 0.10 EUR per kWh. A report multiplies 10 800 (the energy in GJ) by 0.10. By what factor is the bill wrong?",
    options: [
      "278: one GJ is 277.8 kWh, so the report is low by that factor",
      "1000",
      "3.6",
      "None: the energy is in GJ",
    ],
    correct: 0,
    feedback: "The energy is 3 000 000 kWh, so the bill is 300 000 EUR; 10 800 x 0.10 gives 1080 EUR. The quantity is converted into the "
      + "unit of the price before it is multiplied.",
    steps: [7],
  },
  {
    id: "break-even-quantity",
    q: "A plant has I = 30 million EUR, F = 6 million EUR per year, a variable cost of 1.1 EUR per pack, a price of 3.0 EUR per pack, a tax rate of 21 %, "
      + "straight-line depreciation over 10 years, a life of 10 years and a discount rate of 10 %. At what quantity is the NPV zero?",
    options: ["4.74 million packs per year, (F + d)/(p - v)", "5.99 million packs per year", "7.85 million packs per year", "15.8 million packs per year"],
    correct: 1,
    feedback: "With d = 3 and a = 6.1446: (I/a - d)/(1 - t) = (4.882 - 3)/0.79 = 2.383; N* = (2.383 + 6 + 3)/1.9 = 5.99 million packs per year. "
      + "The accounting break-even (F + d)/(p - v) = 9/1.9 = 4.74 leaves out the return on the capital.",
    steps: [2],
  },
  {
    id: "royalty-pv",
    q: "A royalty of 8 % on sales of 30 million EUR per year is owed for the first 3 years of a 10-year project. At a discount rate of 10 %, what is its present value?",
    options: ["5.97 million EUR", "14.75 million EUR, the royalty charged in all 10 years", "7.20 million EUR, the undiscounted sum", "2.40 million EUR"],
    correct: 0,
    feedback: "The royalty is 0.08 x 30 = 2.4 million EUR per year; the factor of 3 yearly payments at 10 % is 2.4869, so PV = 2.4 x 2.4869 = 5.97 million EUR. "
      + "Charged in all 10 years it would be 2.4 x 6.1446 = 14.75 million EUR, of which more than half does not exist.",
    steps: [4],
  },
  {
    id: "working-capital-build",
    q: "Annual sales are 80, the cost of manufacture 35 and the raw-material purchases 20 million EUR. The stock is 120 days of raw material, the receivables 90 days of sales, "
      + "the cash 30 days of the cost of manufacture and the payables 30 days of raw material. What is the working capital of the build-up?",
    options: ["19.7 million EUR, the receivables alone", "27.5 million EUR", "30.8 million EUR, with the payables added", "20.0 million EUR, 25 % of the sales"],
    correct: 1,
    feedback: "Stock 20 x 120/365 = 6.58; receivables 80 x 90/365 = 19.73; cash 35 x 30/365 = 2.88; payables 20 x 30/365 = 1.64 are subtracted: "
      + "6.58 + 19.73 + 2.88 - 1.64 = 27.53 million EUR, against 20.0 (a quarter of the sales) and 2.7 (15 % of a fixed capital of 18).",
    steps: [5],
  },
];

export const ECON_ERRORS_LIMITS: readonly LessonLimit[] = [
  {
    id: "illustrations",
    title: "Illustrative plants and starting values",
    body: "The plant of the editable examples, its costs and its prices are round numbers chosen to show each error; none is a market study, a vendor quotation or a result of the engine. "
      + "The relations of the editable examples are the standard ones for a year-end discounted cash flow with straight-line depreciation, no inflation, no financing and no construction period. "
      + "The numbers marked as the engine's are those of the bundled spray-drying plant, whose prices, rates and fractions are author-set teaching assumptions. "
      + "Chapter and equation numbers of the cited textbooks follow the contents of the editions named in the references; the chapter's arithmetic reproduces the engine's relations and is not a second source.",
  },
  {
    id: "guards",
    title: "Scope of the engine's guards",
    body: "Each guard cites the engine source it was read from. A class marked as unchecked means that the engine has no such check today, not that the error is unimportant. "
      + "The eight classes are those met in earlier design reports and are not the list of every possible error.",
  },
  {
    id: "not-advice",
    title: "Tax rules, licences and risk",
    body: "Whether a royalty is owed, a licence is held or a patent is in force is a legal question that this chapter cannot answer. A discount rate is a judgement of risk that the chapter displays "
      + "and does not derive.",
  },
];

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


/*---------------------------------------------------------------------------*\
  The chapter "The books of a plant, from zero", as DATA (tool id
  `economics-from-zero`; BACKLOG C525, design docs/design/c525-economics-from-zero.md).

  THE TASK, in one sentence: read the money of one plant, year by year, in the
  three statements an accountant keeps (the income statement, the cash-flow
  statement and the balance sheet), and change one thing at a time to see which
  rows move.

  THE LADDER.  One plant in three rungs, each rung one block more than the one
  before: r0 (the plant with its working capital as one undivided line), r1
  (the working capital itemised) and r2 (a loan).  A step names its rung; the
  plant changes under the reader once per rung.

  NO ENGINE NUMBER, ACCOUNT NAME OR ACCOUNT DEFINITION IS TYPED HERE.  Each
  account is drawn from the rows the engine publishes (key, label, help).  The
  concepts of capital cost, operating cost, cash flow, net present value,
  discount rate and break-even are marked and homed in the neighbouring chapters
  of the node; the cost of manufacture, the discounting sum and the cost of
  the equipment are links, never a second derivation.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const EFZ_OPENING = "A plant earns money in a year and spends it in the same year, and the owners ask what was left.  "
  + "Three statements answer, each from a different side.  The income statement adds what was sold and subtracts what it cost to "
  + "make and sell it; the cash-flow statement follows the cash itself; the balance sheet lists what the plant owns and what it "
  + "owes at the end of each year.  The chapter reads the three on one small plant, a spray dryer making a powder, for ten years, "
  + "with every number taken from a run of the engine.  Each step changes one thing and shows which rows move and which stay.  "
  + "The same plant is the ladder of three runs: the first keeps the working capital as one line, the second itemises it, the third adds a loan.";

/** Which rung each step runs on (named in the step's data, as the review of the design asked). */
export const EFZ_RUNG: Readonly<Record<number, "r0" | "r1" | "r2">> = { 1: "r0", 2: "r0", 3: "r0", 4: "r0", 5: "r0", 6: "r0", 7: "r0" };

export const EFZ_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One plant, one year",
    body: "A year of operation has two kinds of money: what the plant sells and what it buys to make it.  The case declares a "
      + "price for every stream that crosses the boundary and the engine prints where each price came from; here all are "
      + "assumptions of a teaching case.  Revenue is the product's flow, in the hours of operation of the year, times its price.  "
      + "The bills of the year are the raw materials, the operators and the utilities.  The revenue less the raw materials is the "
      + "{@economic-potential|economic potential}: the most the process could pay for everything else.  The table lists the bills as the run "
      + "prints them.  The utility bill is zero because the hot drying air enters the boundary as a stream priced at zero: the heat "
      + "that makes it hot is outside the books of this plant, and the chapter keeps the plant as the case declares it.",
    note: "A zero utility bill is a statement about the case, not about dryers.  Where the energy is bought, the same page shows a "
      + "larger operating cost and a lower net present value.",
  },
  {
    n: 2,
    title: "What is paid once",
    defines: [
      { id: "balance-sheet", name: "Balance sheet",
        terms: ["balance sheet", "balance sheets"] },
    ],
    body: "Before the first sale the owners pay for the plant: the fixed capital, which buys the equipment, the building and their "
      + "installation, and the working capital, the money tied up so that the plant can operate.  Their sum is the total capital.  "
      + "This is a {@capital-cost|capital cost}: spent once, at the end of construction, which the books call year 0.  The first "
      + "balance sheet is the list of what the plant owns on that day, with the two ways the money came: the plant and the working "
      + "capital on the left, the owners' share capital on the right.  The two sides are equal because the owners' money is all "
      + "there is.  The table reads the capital from the appraisal and then the same numbers as rows of the balance sheet.",
    note: "In this rung the working capital is one undivided line; the step on working capital splits it into stock, receivables, "
      + "cash and what is owed to suppliers.",
  },
  {
    n: 3,
    title: "The income statement of a year",
    defines: [
      { id: "income-statement", name: "Income statement",
        terms: ["income statement", "income statements", "profit and loss account"] },
      { id: "ebitda", name: "EBITDA",
        terms: ["EBITDA"] },
    ],
    body: "The income statement of a year starts from revenue and takes charges off one after another until what is left belongs to "
      + "the owners.  The variable cost follows production; the fixed cost is paid whatever is produced, and it is an "
      + "{@operating-cost|operating cost} built by the rule of the neighbouring chapter.  The royalty is a licence fee paid in the years of a patent window.  "
      + "The line after these is EBITDA, the earnings before interest, tax and depreciation: the cash the operation earns before the "
      + "owners' and the state's shares are taken.  Depreciation, interest and tax follow, in that order, to the profit after tax.  "
      + "The table gives every account the engine publishes, with the engine's own sentence for it, for three years: the first year "
      + "of operation, the first year after the royalty window and the last.",
    note: "Years run from the first operating year; year 0 is the end of construction and its income statement is empty.",
  },
  {
    n: 4,
    title: "Depreciation: a cost nobody pays in the year",
    body: "The plant was paid for once, at year 0, and it serves for years.  The income statement spreads that payment over the "
      + "depreciable life: each year it charges a share of the fixed capital as a cost, though no cash leaves that year.  Shorten the "
      + "life and each year's charge grows.  The profit falls, the tax falls with it, and the cash that remains after the tax is the "
      + "profit plus the depreciation, which rises.  The two runs below differ in one number, the depreciable life; the table marks "
      + "the rows that moved.  The cash at the end of the last year is the same in both: the choice of life moves the timing of the tax, "
      + "not the total paid in the ten years.",
    note: "The engine writes off by the straight-line rule only.  Another rule named in the case is replaced by the straight line "
      + "and the engine prints a notice; the page quotes it from a recorded run.",
  },
  {
    n: 5,
    title: "Tax",
    defines: [
      { id: "taxable-income", name: "Taxable income",
        terms: ["taxable income"] },
    ],
    body: "The state taxes the profit before tax, which is the EBIT less the interest paid.  This is the "
      + "{@taxable-income|taxable income}: depreciation lowers it and the loan's interest lowers it, the principal of a loan does not.  "
      + "The tax rate applies to it.  Raise the rate and the tax grows by the same proportion, the profit after tax falls, and every "
      + "row above the tax line in the income statement stays where it was.  A year with a negative taxable income earns a credit "
      + "in the engine's default reading, which assumes the owner has other profit to set the loss against; the appraisal prints the "
      + "count of such years, and the count for this plant is zero.",
    note: "The rate is the case's declaration; the same knob is the one of the neighbouring chapter on operating cost and cash flow, "
      + "and the base results of the two chapters come from the same run.",
  },
  {
    n: 6,
    title: "The cash-flow statement: profit is not cash",
    defines: [
      { id: "cash-flow-statement", name: "Cash-flow statement",
        terms: ["cash-flow statement", "cash flow statement", "cash-flow statements"] },
    ],
    body: "Profit is an opinion of the accounts and cash is a fact of the bank.  The cash-flow statement starts from the profit after "
      + "tax, adds back the depreciation, which was charged and never paid, and so reaches the cash from operations.  Then come the "
      + "money spent on the plant and the working capital, the money the owners and any lender put in, and the closing cash of the "
      + "year.  This is the {@cash-flow|cash flow} of the appraisal seen from the books: the engine publishes one check row that "
      + "compares the statement's flows with the appraisal's cash flow of the year, and the table prints it for the shown years.  The "
      + "closing cash is the cash of the balance sheet, the next step.",
    formula: String.raw`\mathrm{CFO}_t = \mathrm{NI}_t + D_t`,
    where: [
      { sym: "\\mathrm{CFO}_t", means: "Cash from operations of year t.", unit: "EUR" },
      { sym: "\\mathrm{NI}_t", means: "Profit after tax of year t.", unit: "EUR" },
      { sym: "D_t", means: "Depreciation charged in year t, added back because no cash left.", unit: "EUR" },
      { sym: "t", means: "Index of the year of operation.", unit: "-" },
    ],
    note: "The books pay no dividend: the cash stays in the plant and accumulates.  What an owner would do with it is outside the plant's accounts.",
  },
  {
    n: 7,
    title: "The balance sheet, year by year",
    defines: [
      { id: "retained-earnings", name: "Retained earnings",
        terms: ["retained earnings"] },
    ],
    body: "At the end of every year the balance sheet lists what the plant owns and what it owes.  The book value of the plant falls by "
      + "each year's depreciation, the cash rises by the cash that remained, and the {@retained-earnings|retained earnings} rise by the "
      + "year's net profit; the share capital is what the owners paid in and stays.  The two sides stay equal in every year, and the "
      + "engine prints the worst difference it found and the year of it.  The last year is shown after the wind-up: the plant is "
      + "sold at its salvage value and the working capital is recovered.  The chart stacks what the plant owns beside what funds it, "
      + "for each year.",
    formula: String.raw`A_t = L_t + E_t`,
    where: [
      { sym: "A_t", means: "Total assets at the end of year t.", unit: "EUR" },
      { sym: "L_t", means: "Total liabilities at the end of year t.", unit: "EUR" },
      { sym: "E_t", means: "Total equity at the end of year t: share capital plus retained earnings.", unit: "EUR" },
      { sym: "t", means: "Index of the year.", unit: "-" },
    ],
    note: "The book value of a year is a bookkeeping figure, not a price at which the plant could be sold.",
  },
];

export const EFZ_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "teaching-plant",
    title: "A teaching plant",
    body: "Every price, day count and fraction of the case is an author-set teaching assumption, printed as such by the engine.  "
      + "The returns are those of the assumptions, which is why the chapter reads rows and moves one number at a time.",
  },
  {
    id: "one-plant",
    title: "One plant, constant prices",
    body: "The books are those of one plant on constant prices, without dividends, deferred tax or carry-forward of losses.  "
      + "Inflation, exchange rates and price levels are the subject of the neighbouring chapter on operating cost.",
  },
];

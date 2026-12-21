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
  The chapter "From product to investment", as DATA (tool id
  `product-to-investment`, the entry chapter of branch 6 "Synthesis, design and
  economics of processes"; BACKLOG C747, design docs/design/c747-entry-chapters.md
  P9).

  THE TASK, in one sentence: state the order in which the decisions of a process
  are taken and the one quantity each fixes (the product and its capacity, the
  economic potential, the hierarchy of the design decisions), and read them on
  one appraised plant, with the capital and the operating cost, the cash flow and
  the net present value linked to their homes.

  The chapter FOUNDS three concepts: production-capacity, economic-potential and
  decision-hierarchy.  It LINKS capital-cost and operating-cost (homes in the
  chapters on the capital cost and on the running cost), net-present-value,
  cash-flow, discount-rate and break-even (home: the running cost), and the
  boundary and the basis of the first branch.  It re-derives none of them.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  One live run stands under it,
  read by productToInvestmentFacts.ts: steady/economics/economics01_esterification_dcf.
  The numbers typed below are the DATA OF THE PROBLEMS, which are on plants that
  appear nowhere else.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };
import type { MethodToolId } from "./registry.js";

export const P2I_OPENING = "A plant is decided in an order.  The product and the quantity of it come first, because every later "
  + "figure is a multiple of them.  The raw materials the product needs and the prices of both give the first test, made before "
  + "any equipment exists: whether the value of what is sold exceeds the cost of what is bought.  Only then do the route, the "
  + "recycle structure, the separation and the use of heat follow, each fixing a smaller amount of money than the one before.  "
  + "What is bought once, the capital, and what is paid every year, the operating cost, are two lists with two homes, and the "
  + "decision to invest is made on both, in time.  The chapter reads this order on one appraised plant and sends each line of "
  + "it to the chapter that treats it.";

export const P2I_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The product, the capacity and the time on stream",
    defines: [
      { id: "production-capacity", name: "Production capacity",
        terms: ["production capacity"] },
    ],
    body: "A plant, seen from outside, is the {@system-boundary|boundary} of the first branch with two lists across it: what is "
      + "bought and what is sold, on the {@basis-of-calculation|basis} of one year.  The product is the stream the plant exists "
      + "to sell.  The production capacity is the quantity of that product made in a year: the mass flow of the product stream "
      + "multiplied by the hours in which the plant runs.  The hours are the stream factor, the fraction of the 8760 hours of a "
      + "year in which the plant is on stream, the rest being maintenance and cleaning.  The engine takes the hours from the "
      + "case, prints where they came from, and multiplies every hourly flow, of raw material, of utility and of product, by "
      + "them, so that one number fixes the size of every annual figure that follows.  The plant read here feeds a mixture of "
      + "ethanol and acetic acid to a reactor, a heater and a flash drum.  The vapour of the drum is the one stream the case "
      + "prices as a product; the liquid of the drum leaves the boundary as a second product stream with no price declared.  "
      + "The mass of the feed equals the mass of the two streams that leave, which the page forms.",
    formula: String.raw`M_{\mathrm{y}}=3600\,\dot m\,f\,H_{0}\qquad f=\frac{H}{H_{0}}`,
    where: [
      { sym: "M_{\\mathrm{y}}", means: "annual quantity of a stream", unit: "kg per year" },
      { sym: "\\dot m", means: "mass flow of the stream while the plant runs", unit: "kg/s" },
      { sym: "f", means: "stream factor: the fraction of the year on stream" },
      { sym: "H_{0}", means: "hours in a year", unit: "h" },
      { sym: "H", means: "hours on stream in a year", unit: "h" },
    ],
    note: "The mass flows, the hours and the place the hours came from are the engine's; the stream factor and the annual quantities "
      + "are the page's arithmetic on them (marked page).  The sum of the two product streams is compared with the feed by the page.",
  },
  {
    n: 2,
    title: "Input-output structure and the economic potential",
    defines: [
      { id: "economic-potential", name: "Economic potential",
        terms: ["economic potential"] },
    ],
    body: "Before any equipment is chosen a process is a box with raw materials entering and products leaving, and the first "
      + "economic test needs only the two lists and their prices.  The economic potential is the value of the products sold in "
      + "a year less the cost of the raw materials bought in the same year.  A process whose potential is negative loses money on "
      + "its materials alone, and each decision taken afterwards, the reactor, the separation, the heat exchangers, adds cost to "
      + "that figure and never removes it: a negative potential ends the route at this level, and a positive one only lets it pass to the next.  The engine prints the potential as "
      + "the {@gross-margin|gross margin} before any capital, the revenue less the raw-material bill, and a second margin that also takes "
      + "the utility bill.  In mass terms the potential is positive only when the mass of priced product made from each unit of mass "
      + "of feed exceeds the ratio of the price of the feed to the price of the product; the page forms both numbers from the "
      + "run, the first from two flows and the second from two prices.",
    formula: String.raw`\mathrm{EP}=R-C_{\mathrm{RM}}\qquad \frac{\dot m_{\mathrm{p}}}{\dot m_{\mathrm{f}}}>\frac{p_{\mathrm{f}}}{p_{\mathrm{p}}}`,
    where: [
      { sym: "\\mathrm{EP}", means: "economic potential, before any capital, labour or utility", unit: "million EUR per year" },
      { sym: "R", means: "revenue: the priced products times their prices, over the hours on stream", unit: "million EUR per year" },
      { sym: "C_{\\mathrm{RM}}", means: "cost of raw materials: the feeds times their prices, over the hours on stream", unit: "million EUR per year" },
      { sym: "\\dot m_{\\mathrm{p}}", means: "mass flow of the priced product", unit: "kg/s" },
      { sym: "\\dot m_{\\mathrm{f}}", means: "mass flow of the priced feed", unit: "kg/s" },
      { sym: "p_{\\mathrm{p}}", means: "price of the product", unit: "EUR/kg" },
      { sym: "p_{\\mathrm{f}}", means: "price of the feed", unit: "EUR/kg" },
    ],
    derivation: [
      { step: "Revenue and raw-material cost are the flow times the price times the hours of a year, for one priced product and one priced feed", eq: String.raw`R=3600\,f\,H_{0}\,p_{\mathrm{p}}\,\dot m_{\mathrm{p}}\qquad C_{\mathrm{RM}}=3600\,f\,H_{0}\,p_{\mathrm{f}}\,\dot m_{\mathrm{f}}` },
      { step: "The potential is positive when revenue exceeds the cost; the common factor cancels", eq: String.raw`p_{\mathrm{p}}\,\dot m_{\mathrm{p}}>p_{\mathrm{f}}\,\dot m_{\mathrm{f}}` },
    ],
    note: "The revenue, the raw-material bill and both margins are the engine's, from its own printed lines; the bill formed again "
      + "from the flow, the price and the hours, and the two ratios, are the page's.  The two forms of the bill agree.",
  },
  {
    n: 3,
    title: "The hierarchy of decisions",
    defines: [
      { id: "decision-hierarchy", name: "Hierarchy of decisions",
        terms: ["hierarchy of decisions", "decision hierarchy"] },
    ],
    body: "The decisions of a design are taken in an order, and the order follows the size of the money each one moves.  The hierarchy "
      + "of decisions starts with the route and the input-output structure, which fix the raw materials and the products; then the "
      + "recycle structure, which fixes how much of the feed to the reactor is fresh and how much returns; then the separation, which "
      + "fixes how the streams are split into products; and last the energy integration, which fixes how much heat and cold is bought.  "
      + "A decision at a lower level works on a number smaller than the one above it, so an error at the top cannot be recovered "
      + "below.  The first table of the example lists the annual amounts of money of the plant read here, from the same run, from the "
      + "largest down; in this case the order of the decisions is the order of the numbers.  For another plant the capital can outrank "
      + "the utilities, and the order is then a guide to where to look first.  The second table is the map of the branch: each line is "
      + "a decision, what it fixes, and the chapter that treats it.",
    note: "The annual money of each level is the engine's (raw materials and utilities) or the page's (the fixed "
      + "capital spread evenly over the project life, and each amount as a fraction of the raw-material bill).",
  },
  {
    n: 4,
    title: "What is bought once and what is paid every year",
    body: "Two lists of money stand under every appraisal.  The {@capital-cost|capital cost} is paid once, before the plant runs: "
      + "the fixed capital of the equipment and its installation, and the {@working-capital|working capital} that a running plant keeps tied up.  "
      + "The {@operating-cost|operating cost} is paid every year the plant runs, whatever the capital: raw materials, utilities, "
      + "labour, maintenance and the other lines of the cost of manufacture.  The two are estimated by different methods in different "
      + "chapters, and each has its own home; the engine prints both in one block, and the page shows them side by side.  Their ratio "
      + "says where the weight of the decision lies: when one year of operation costs many times the capital, the verdict is "
      + "settled by the operating cost, and a refinement of the capital estimate cannot change it.",
    formula: String.raw`\theta=\frac{C_{\mathrm{OP}}}{C_{\mathrm{TCI}}}`,
    where: [
      { sym: "\\theta", means: "annual operating cost as a multiple of the total capital investment" },
      { sym: "C_{\\mathrm{OP}}", means: "annual cost of manufacture without {@depreciation|depreciation}", unit: "million EUR per year" },
      { sym: "C_{\\mathrm{TCI}}", means: "total capital investment: fixed plus working capital", unit: "million EUR" },
    ],
    leadsTo: {
      tool: "plant-cost",
      toolLabel: "Capital cost",
      stepTitle: "Fixed capital, working capital and the estimate class",
      body: "That chapter builds the fixed capital from the purchased cost of each item and states the class of the estimate and the band around it.",
    },
    note: "The capital and the operating cost are the engine's (its appraisal block); the multiple is the page's.",
  },
  {
    n: 5,
    title: "Money in time: the investment decision",
    body: "The two lists meet in the {@cash-flow|cash flow} of each year: what the plant earns less what it costs, after tax, with the "
      + "capital going out before the first year.  The {@net-present-value|net present value} adds the flows after discounting each to "
      + "the start of operation at the {@discount-rate|discount rate}, and the sign of the sum is the decision: positive, the plant "
      + "earns more than the rate asked of it; negative, less.  The {@break-even|break-even} names the fraction of the capacity, or "
      + "the price, at which the sum is zero.  These are the subject of the chapter on the running cost, and are linked here and not "
      + "derived.  The table reads the verdict of the plant under the page: the value of the sum, the rate and the life it was "
      + "computed with, whether an {@internal-rate-of-return|internal rate of return} exists, and the {@payback-time|payback}.  The engine's own sentence on the loss years is "
      + "quoted, because the tax rule it announces moves the sum by the amount the page forms.",
    leadsTo: {
      tool: "economics-from-zero",
      toolLabel: "Economics from zero",
      stepTitle: "One plant, one year",
      body: "That chapter builds the three statements of one plant, then the cash flow, the net present value, the internal rate of return and the payback from them, one change at a time.",
    },
    note: "The sum, the rate, the life, the internal rate, the payback and the credit are the engine's; the sum without the credit is the page's difference of two engine numbers.",
  },
];

/** One line of the map of the branch: a decision, what it fixes and the chapters that treat it. */
export interface P2IVariant { id: string; question: string; answer: string; chapters: readonly MethodToolId[] }

export const P2I_VARIANTS: readonly P2IVariant[] = [
  { id: "route", question: "Which route makes the product",
    answer: "Fixes the raw materials, the products and so the economic potential; routes are screened cheapest filter first.",
    chapters: ["route-screening"] },
  { id: "recycle", question: "How much returns to the reactor",
    answer: "Fixes the fresh feed against the reactor feed, and with it the size of every unit after the reactor.",
    chapters: ["limiting-reactant"] },
  { id: "separation", question: "How the streams are split into products",
    answer: "Fixes the purity of each product and the heat the separation needs; distillation and the other contacting operations.",
    chapters: ["column-system", "phase-contact"] },
  { id: "energy", question: "How much heat and cold is bought",
    answer: "Fixes the utility bill by exchanging heat between the streams of the plant.",
    chapters: ["pinch-composite"] },
  { id: "capital", question: "What the plant costs to build",
    answer: "Fixes the fixed and the working capital and the band of the estimate.",
    chapters: ["plant-cost", "front-end-loading"] },
  { id: "running", question: "What the plant costs to run, and whether it pays",
    answer: "Fixes the operating cost, the cash flow, the net present value and the break-even.",
    chapters: ["plant-running-cost"] },
];

export const P2I_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "teaching-plant",
    title: "The plant is a teaching size",
    body: "The case sizes its reactor, heater and drum for a feed that the equipment of the case handles easily, and the capital "
      + "that results is a small fraction of one year of raw materials; the table of the chapter prints the fraction.  A plant of "
      + "that proportion shows the order of the decisions plainly and is not a plant to be built.",
  },
  {
    id: "case-prices",
    title: "The prices are the case's",
    body: "Each price is read from the case, with the kind the engine prints beside it (published, quoted or assumed) and its "
      + "origin.  The chapter reads them as declared and forecasts none; a different year or market moves the potential in "
      + "proportion to the price.",
  },
  {
    id: "one-priced-product",
    title: "One priced product",
    body: "The case prices the vapour stream of the drum and leaves the liquid stream with no price.  The potential read here is "
      + "that of the case as declared: selling the liquid as well, or recycling it, is a different input-output structure with a "
      + "different potential.",
  },
  {
    id: "loss-credit",
    title: "A loss year earns a tax credit",
    body: "The engine's default treats the tax of a loss year as a credit, on the assumption that the owner has other profit to set "
      + "it against, and says so in its log.  The net present value of the chapter includes that credit, and the page forms the "
      + "value without it.",
  },
  {
    id: "class-4",
    title: "A class 4 estimate",
    body: "The appraisal is an early estimate: the band of its class is printed beside the capital, and no figure of the plant is "
      + "a quotation.  The potential of the second step is the least affected, since it uses no capital.",
  },
  {
    id: "page-arithmetic",
    title: "Products, ratios and differences on the page",
    body: "The stream factor, the annual quantities, the bill formed again from flow, price and hours, the two ratios of the "
      + "second step, the annualised capital, the multiples and the value without the credit are the page's arithmetic on the "
      + "engine's numbers, marked so.  They test the engine's numbers against the definitions, and nothing more.",
  },
];

export const P2I_PROBLEM_DATA = {
  capacity: { mdot: 4.5, f: 0.92, price: 2.2 },
  potential: { feed: { mdot: 10, price: 0.6 }, product: { mdot: 3.2, price: 1.8 }, by: { mdot: 5.5, price: 0.1 }, f: 0.9 },
  money: { fixed: 18, wcFraction: 0.15, operating: 7.2, revenue: 9.0 },
} as const;

export interface P2IProblem { n: number; title: string; statement: string }
const D = P2I_PROBLEM_DATA;
export const P2I_PROBLEMS: readonly P2IProblem[] = [
  {
    n: 1, title: "A capacity from a flow",
    statement: `A plant makes ${D.capacity.mdot} kg/s of a product while it runs, and runs for ${D.capacity.f} of the year.  `
      + `Calculate the hours on stream, the annual production in tonnes and the annual revenue at ${D.capacity.price} EUR/kg.  `
      + "Say what the revenue becomes if a shutdown of three weeks is added to the maintenance already counted.",
  },
  {
    n: 2, title: "Does the route pay before any equipment",
    statement: `A route takes ${D.potential.feed.mdot} kg/s of a raw material at ${D.potential.feed.price} EUR/kg and gives `
      + `${D.potential.product.mdot} kg/s of a product sold at ${D.potential.product.price} EUR/kg and ${D.potential.by.mdot} kg/s of a `
      + `by-product sold at ${D.potential.by.price} EUR/kg, over a stream factor of ${D.potential.f}.  Calculate the economic potential `
      + "in million EUR per year, and the product flow at which the potential is zero with the by-product held.  Say which of the two "
      + "streams carries the decision.",
  },
  {
    n: 3, title: "The two lists of money",
    statement: `A plant has a fixed capital of ${D.money.fixed} million EUR and a working capital of ${D.money.wcFraction * 100} % of it.  `
      + `Its operating cost without depreciation is ${D.money.operating} million EUR per year and its revenue ${D.money.revenue} million EUR per year.  `
      + "Calculate the total capital investment, the multiple of the capital that one year of operation costs, and the number of years "
      + "the yearly margin needs to repay the total capital, before tax and interest.  Say what the multiple says about which list the decision rests on.",
  },
];

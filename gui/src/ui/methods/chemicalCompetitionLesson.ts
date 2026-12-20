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
  The chapter "How chemical companies compete", as DATA (tool id
  `chemical-competition`; BACKLOG C779, design
  docs/design/c779-how-chemical-companies-compete.md, slice K1: steps 1-6;
  K2 adds steps 7-10 and K3 steps 11-13).

  NO RESULT NUMBER IS TYPED HERE: every cost, capacity and price on the page
  is a row of a run recorded in chemicalCompetitionTable.json (or a live run)
  and is drawn in a card by ChemicalCompetitionTool.tsx.  The prose gives the
  reason and the limit; the numbers stand beside it.  A statement without an
  engine number carries a verified reference (rule M-6), listed under the
  chapter, and names no company.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const COMPETITION_OPENING = "A plant is built by an engineer and survives or closes in a market of other plants.  The question of the "
  + "chapter is the one an engineer who can size a plant is able to answer: where does this plant stand among the others, and who sets the "
  + "price?  The chapter takes one flowsheet of ammonia, run eight times as eight producers that differ in the cost of the hydrogen they buy "
  + "and in their scale, sorts them by cash cost, and reads the price of the market off the producer that the demand reaches last.  Every cost "
  + "is a row of an engine run; the construction of the industry is declared, and the page says so where it begins.";

export const COMPETITION_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The same product, eight producers",
    defines: [
      { id: "commodity-chemical", name: "Commodity chemical",
        terms: ["commodity chemical", "commodity chemicals"] },
    ],
    body: "A commodity chemical is a product bought on specification from any producer that meets it: ammonia that meets the specification is "
      + "ammonia, and a buyer's choice between two sellers is a choice of price and delivery.  The chapter takes the flowsheet of the "
      + "feasibility stage of the green-ammonia family, which buys hydrogen and nitrogen at the fence of the plant, and runs it eight times.  "
      + "The eight runs are a TEACHING CONSTRUCTION: one plant model, eight sets of a hydrogen cost and a scale, and no company stands "
      + "behind any of them.  What is real in the construction is each cost, which is an engine row; every hydrogen cost is a figure of the "
      + "case's own provenance, and the sentence that carries it is printed beside the producer.  The producers differ in two scalars only, "
      + "the price of the hydrogen bought and the scale of the plant (the feeds, the four compressor powers and the tear seed of the recycle "
      + "move together); the flowsheet and every other price are the same.  The width of a producer on the curve is the engine's annual "
      + "production of its plant at the declared stream factor, not a nameplate capacity.",
  },
  {
    n: 2,
    title: "Three costs of one producer",
    defines: [
      { id: "cash-cost", name: "Cash cost",
        terms: ["cash cost", "cash costs"],
        not: ["quotations of a trade publication, whose cash cost has its own perimeter"] },
    ],
    body: "One plant has three costs per kilogram, and each answers a different question.  The direct cost of the raw materials, utilities "
      + "and waste is the page's quotient of three rows of the engine by the annual production; below it every kilogram sold loses money "
      + "and the plant is better closed, so it is the short-run floor.  The cash cost is the engine's {@operating-cost|cost of "
      + "manufacture} without depreciation per kilogram, its row `productionCostPerKg`; it adds the fixed cost of running the plant and "
      + "the general expenses that the costing method applies as a factor on the direct cost, and below it the plant loses cash every "
      + "year, although it may run for a time.  The price that covers the cash cost of the last plant needed is the medium-term price of "
      + "this chapter.  The full cost is the price at which the plant's {@net-present-value|net present value} is zero, the engine's price "
      + "{@break-even|break-even}; below it nobody builds the plant.  Producer C, the case as shipped, shows the three on engine rows of its {@cash-flow|cash flow} appraisal.  "
      + "The utility bill of the case is a lower bound of what the plant would pay, so every cash cost on the curve is a lower bound too, "
      + "and this is said once, here.  The part of the cash cost that is not the direct cost is not the fixed cost of the appraisal, which "
      + "also holds depreciation.  A trade publication's cash cost has its own perimeter, and the two are kept apart by name.  The capital "
      + "of the plant looks small beside its yearly cost because the plant is the synthesis loop: the capital of the plant that makes "
      + "the hydrogen is inside the price paid for the hydrogen.  Labour does not grow with the scale of the plant in this costing method, "
      + "which counts the pieces of equipment and not their size.",
    formula: String.raw`v_k = \frac{C_{\mathrm{RM},k} + C_{\mathrm{UT},k} + C_{\mathrm{WT},k}}{Q_k}, \qquad v_k \le c_k \le f_k`,
    where: [
      { sym: "k", means: "A producer of the curve." },
      { sym: "v_k", means: "Direct variable cost of the producer per kilogram, the short-run floor.", unit: "EUR/kg" },
      { sym: "C_{\\mathrm{RM},k}", means: "Yearly cost of the raw materials of producer k, an engine row.", unit: "EUR/yr" },
      { sym: "C_{\\mathrm{UT},k}", means: "Yearly cost of the utilities of producer k, an engine row.", unit: "EUR/yr" },
      { sym: "C_{\\mathrm{WT},k}", means: "Yearly cost of waste treatment of producer k, an engine row (the engine prices none here).", unit: "EUR/yr" },
      { sym: "Q_k", means: "Annual production of the producer at the declared stream factor, the engine's revenue over the product price.", unit: "kt/yr" },
      { sym: "c_k", means: "Cash cost per kilogram, the engine's row of the cost of manufacture without depreciation per kilogram.", unit: "EUR/kg" },
      { sym: "f_k", means: "Full cost per kilogram, the engine's break-even price of the product.", unit: "EUR/kg" },
    ],
    leadsTo: {
      tool: "plant-running-cost",
      toolLabel: "Operating cost and cash flow",
      stepTitle: "Break-even: the operating, NPV and price answers",
      body: "That chapter derives the cost of manufacture and the three break-evens of the plant.",
    },
  },
  {
    n: 3,
    title: "The cost curve and who sets the price",
    defines: [
      { id: "cost-curve", name: "Cost curve",
        terms: ["cost curve", "supply curve", "cost curves"] },
      { id: "marginal-producer", name: "Marginal producer",
        terms: ["marginal producer", "marginal producers"] },
    ],
    body: "A cost curve sorts the producers by cash cost, lowest first, and draws each as a step: the width is its annual production and the height its "
      + "cash cost.  The steps stand side by side, so the horizontal axis is the running sum of the capacities, the production the industry "
      + "can deliver at or below a cost.  The demand is a vertical line.  The producer the line crosses is the marginal producer: the last "
      + "plant needed, whose cash cost is the lowest price at which it keeps running.  In this construction the price of the market is that "
      + "cash cost, looked up on the table and never typed.  Producers to the left of the line run, producers to the right stay closed, and a "
      + "demand beyond the last step lies past what the curve can supply.  Two more outlines mark each producer: the direct variable cost, the short-run floor below which a plant is "
      + "better closed, and the full cost, the height at which a plant earns the cost of capital.  The price read on the cash-cost steps is "
      + "the medium-term price; in the short run a plant runs while the price stays above its floor.  The demand knob moves the line along the curve; the price follows the "
      + "marginal producer, in steps.",
    formula: String.raw`k^{*} = \min\Big\{k : \sum_{j \le k} Q_j \ge Q_\mathrm{dem}\Big\}, \qquad p = c_{k^{*}}`,
    where: [
      { sym: "k^{*}", means: "The marginal producer: the first producer, in order of cash cost, at which the running sum of capacities reaches the demand." },
      { sym: "j", means: "Index of a producer, counted from the lowest cash cost." },
      { sym: "Q_j", means: "Annual production of producer j.", unit: "kt/yr" },
      { sym: "Q_\\mathrm{dem}", means: "Demand of the market, the knob of the page.", unit: "kt/yr" },
      { sym: "c_{k^{*}}", means: "Cash cost of the marginal producer.", unit: "EUR/kg" },
      { sym: "p", means: "Price of the constructed market.", unit: "EUR/kg" },
    ],
  },
  {
    n: 4,
    title: "Who earns and who closes",
    body: "At the price of step 3 each producer on the left of the demand line has a margin over its cash cost and one over its full cost, "
      + "both page differences of the table's rows.  The marginal producer stands at zero margin over its cash cost by construction, and the "
      + "producers to its left earn more.  The margin over the full cost decides whether a plant repays its capital: a producer between its "
      + "cash cost and its full cost covers its running cost and not the {@capital-cost|capital}, and the live run below shows what that means "
      + "in a {@net-present-value|net present value}.  The run is the engine's: the case of producer C with its product price replaced by "
      + "the price of step 3.  A producer between its floor and its cash cost still runs while it loses cash; below its floor it stops.  "
      + "\"Runs\" and \"closes\" are the page's model: idling, mothballing and closure differ, and a closure also depends on how "
      + "the market is expected to turn.",
    formula: String.raw`m_k = p - c_k, \qquad M_k = p - f_k`,
    where: [
      { sym: "m_k", means: "Margin of producer k over its cash cost.", unit: "EUR/kg" },
      { sym: "M_k", means: "Margin of producer k over its full cost: positive only where the producer repays its capital.", unit: "EUR/kg" },
      { sym: "p", means: "Price of the constructed market, from step 3.", unit: "EUR/kg" },
      { sym: "c_k", means: "Cash cost of producer k.", unit: "EUR/kg" },
      { sym: "f_k", means: "Full cost of producer k.", unit: "EUR/kg" },
    ],
  },
  {
    n: 5,
    title: "The public price on the curve",
    body: "The case declares the price of ammonia from a public source: the import unit value of the European Union in a calendar year, "
      + "with the sentence of the case's provenance printed beside it.  It is a customs value, not a price at the gate and not a contract "
      + "price.  Drawn as a second horizontal line on the curve, it lies between the cash cost and the full cost of the cheapest producer "
      + "and below the cash cost of the others, so no producer of the curve earns its full cost at that price.  The page states this as a "
      + "finding of the construction and not as a statement about the industry, for three reasons: the public price is an import customs "
      + "value set by producers that make their hydrogen from gas, whereas these eight buy hydrogen at its full cost; the producers that make "
      + "the public price possible are outside the cited set, and no figure is written for them; and the net present value of the case "
      + "includes the tax credit of the group on losses.  The break-even hydrogen price of producer C, the engine's row, is the price of "
      + "hydrogen at which this plant's net present value reaches zero at the declared product price; a buyer of hydrogen pays more than it "
      + "at a loss.  Reading the public price against the curve is the engineer's form of the question whether a project is worth its "
      + "capital ({@discount-rate|discount rate}).",
    leadsTo: {
      tool: "sines-pta",
      toolLabel: "Case study",
      stepTitle: "Break-even spread",
      body: "That chapter appraises one commodity plant from documents and finds the spread at which it repays its capital.",
    },
  },
  {
    n: 6,
    title: "Capacity arrives in lumps",
    defines: [
      { id: "operating-rate", name: "Operating rate",
        terms: ["operating rate", "industry operating rate"],
        not: ["the capacity factor of a forecast demand", "the engine's `streamFactor` of one plant"] },
      { id: "capacity-cycle", name: "Capacity cycle",
        terms: ["capacity cycle", "capacity cycles"] },
    ],
    body: "A capacity cycle is made of lumps: a producer does not add capacity by the kilogram, a plant of an efficient size enters at once, and the lump moves the industry along "
      + "the curve.  Empirical studies of the chemical processing industries relate the size of the plants added to the growth of the market "
      + "and find investment after entry to be a matter of the structure of the industry (Lieberman 1987b); models of oligopolistic industries "
      + "show how the timing of a lump is coordinated among producers (Gilbert and Lieberman 1987).  The toggle starts producer B, the "
      + "largest on the curve: at a given demand the marginal producer falls from the last and dearest plant to a cheaper one, the price of "
      + "the constructed market falls with it, and the industry operating rate, the demand over the production of the industry at the declared stream factor, falls too.  "
      + "The second chart sweeps the demand and shows the price and the margin of producer C against that rate, before and after the lump.  "
      + "Producer C is then priced at the market price of each case by a live run, and the card shows the cash margin of its year at "
      + "each price; a net present value appears only as the value the plant would have if that price held for its whole life.  Beside "
      + "them stand the two ends of a real year of the case's price, the lowest and the highest monthly import unit value.  The cycle is this: a plant is built when the "
      + "price is high, the capacity arrives in a lump, the rate falls and the price with it, and the producers that cannot cover their "
      + "cash cost close.  The page moves the demand and the capacity by hand and runs no time.  The "
      + "{@production-capacity|capacity} of a plant and the {@economic-potential|economic potential} of its product are the earlier "
      + "chapter's ground; the demand line is the forecast's.",
    formula: String.raw`u = \min\Big(1, \frac{Q_\mathrm{dem}}{\sum_j Q_j}\Big)`,
    where: [
      { sym: "u", means: "Industry operating rate: the demand over the production of the industry at the declared stream factor." },
      { sym: "Q_\\mathrm{dem}", means: "Demand of the market.", unit: "kt/yr" },
      { sym: "Q_j", means: "Annual production of producer j at the declared stream factor.", unit: "kt/yr" },
    ],
    leadsTo: {
      tool: "demand-forecast",
      toolLabel: "Demand",
      stepTitle: "Capacity factor and the sold quantity",
      body: "That chapter forecasts the demand that this chapter draws as a line, and defines a capacity factor of one plant.",
    },
  },
];

export const COMPETITION_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "construction",
    title: "The industry is a teaching construction",
    body: "The eight producers are one plant model run under eight sets of a cited hydrogen cost and a scale.  No company stands behind a "
      + "producer, the capacities are the engine's own annual productions and carry no real market, and the industry operating rate of "
      + "step 6 is a ratio on this construction: it is never set beside a real industry's.",
  },
  {
    id: "route",
    title: "A route is inside a price",
    body: "The difference of route between producers is the price of the hydrogen bought at the fence: the electrolyser and the reformer "
      + "lie outside the battery limit of the case.  The curve shows hydrogen from methane without capture, with capture, an auction "
      + "offtake and renewable hydrogen, each from the one public report the case cites.  Location as a utility price moves no producer.",
  },
  {
    id: "costs",
    title: "Cost terms are the appraisal's",
    body: "The direct variable cost is the page's quotient of three engine rows, the cash cost is the engine's cost of manufacture without "
      + "depreciation per kilogram, and the full cost is the break-even price at a net present value of zero.  The utility bill is a lower "
      + "bound, so every cash cost is one.  A trade publication's cash cost has its own perimeter and is a different number.  The scale of a "
      + "plant moves its cost little in this flowsheet, whose variable cost is nearly all of its yearly cost; the capital grows with the "
      + "scale by an exponent the table measures, and the {@six-tenths-rule|six-tenths rule} is a rule of thumb beside it.",
  },
  {
    id: "public",
    title: "The finding of step 5 is about the construction",
    body: "That no producer of the curve earns its full cost at the public price is a reading of eight constructed plants on cited costs, "
      + "with a net present value that includes the tax credit of the group.  It says nothing about the producers outside the set, whose costs the case does not cite, and nothing about a forecast price.",
  },
  {
    id: "references",
    title: "What the two sources support",
    body: "The two references of step 6 are cited for what their titles and abstracts state; no page of either was read for the chapter.",
  },
];

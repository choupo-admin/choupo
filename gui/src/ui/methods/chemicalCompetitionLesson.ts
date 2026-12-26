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
  `chemical-competition`; BACKLOG C1000, design
  docs/design/c779-how-chemical-companies-compete.md, slice K1: steps 1-6;
  slice K2 steps 7-11 (the geography step is 11), slice K3 steps 12-14).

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
    body: "One plant has three costs per kilogram, and each answers a different question.  The direct variable cost is the bills of the raw materials, utilities "
      + "and waste for one kilogram, which every run prints; below it every kilogram sold loses money "
      + "and the plant is better closed, so it is the short-run floor.  The cash cost is the engine's {@operating-cost|cost of "
      + "manufacture} without {@depreciation|depreciation} per kilogram; it adds the fixed cost of running the plant and "
      + "the general expenses that the costing method applies as a factor on the direct cost, and below it the plant loses cash every "
      + "year, although it may run for a time.  The price that covers the cash cost of the last plant needed is the medium-term price of "
      + "this chapter.  The full cost is the price at which the plant's {@net-present-value|net present value} is zero, the engine's price "
      + "{@break-even|break-even}; below it nobody builds the plant.  Producer C, the case as shipped, shows the three on engine rows of its {@cash-flow|cash flow} appraisal.  "
      + "The utility bill of the case is a lower bound of what the plant would pay, so every cash cost on the curve is a lower bound too, "
      + "and this is said once, here.  The part of the cash cost that is not the direct cost is not the fixed cost of the appraisal, which "
      + "also holds depreciation.  A trade publication's cash cost has its own perimeter, and the two are kept apart by name.  The capital "
      + "of the plant looks small beside its yearly cost because the plant is the synthesis loop: the capital of the plant that makes "
      + "the hydrogen is inside the price paid for the hydrogen.  Labor does not grow with the scale of the plant in this costing method, "
      + "which counts the pieces of equipment and not their size.  The second table builds the cash cost from the bills by hand and sets the "
      + "result beside the row of the run.",
    formula: String.raw`v_k = \frac{C_{\mathrm{RM},k} + C_{\mathrm{UT},k} + C_{\mathrm{WT},k}}{Q_k}, \qquad v_k \le c_k \le f_k`,
    where: [
      { sym: "k", means: "A producer of the curve." },
      { sym: "v_k", means: "Direct variable cost of the producer per kilogram, the short-run floor, printed by the run as its bills per kg.", unit: "EUR/kg" },
      { sym: "C_{\\mathrm{RM},k}", means: "Yearly cost of the raw materials of producer k, an engine row.", unit: "EUR/yr" },
      { sym: "C_{\\mathrm{UT},k}", means: "Yearly cost of the utilities of producer k, an engine row.", unit: "EUR/yr" },
      { sym: "C_{\\mathrm{WT},k}", means: "Yearly cost of waste treatment of producer k, an engine row (the engine prices none here).", unit: "EUR/yr" },
      { sym: "Q_k", means: "Annual production of the producer at the declared stream factor, an engine row.", unit: "kt/yr" },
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
  {
    n: 7,
    title: "What decides the cost: feedstock, then scale",
    body: "Two things set the cost of a plant before any market does: what its feedstock costs and how large it is.  In this flowsheet the feedstock is the "
      + "hydrogen bought at the fence.  The cash cost follows the hydrogen price along a straight line, whose slope is the hydrogen bought per kilogram of "
      + "product times the factor the costing method puts on the raw-material bill (both engine rows), and the hydrogen price at which the plant's "
      + "{@net-present-value|net present value} reaches zero stays where it is when the hydrogen price moves.  The knob below runs producer C at each "
      + "hydrogen price of the recorded grid; the card prints the live run and the recorded row side by side.  The electricity is moved in its own unit, and "
      + "it is second to the hydrogen.  The scale of a plant moves its capital by an exponent: "
      + "the page forms it from the fixed capital of two engine runs, and beside the {@six-tenths-rule|six-tenths rule} of thumb the exponent that the costing "
      + "method gives is larger.  Two reasons are on the card.  The engine announces, run by run, the cost correlations it evaluates outside their fitted "
      + "sizes, and each scale carries its own list; the exponent over two scales is read through those lists, never as a property of plants.  And the plant of this "
      + "chapter is the synthesis loop: the capital of the plant that makes the hydrogen is inside the price paid for it, so the capital of the loop is the small "
      + "part of the cost and the scale is second order for this battery limit only.  Whole plants have been measured by economists, who report capital against "
      + "capacity over many plants and products (Haldi and Whitcomb 1967), and the growth of a market has been related to the size of the plants built in the "
      + "chemical processing industries (Lieberman 1987c).  The labor line of the appraisal does not move with the scale: the costing method counts the pieces "
      + "of equipment and not their size, which is a property of the method and says nothing about operators in a real plant.",
    formula: String.raw`n_{ab} = \frac{\ln\left(I_b / I_a\right)}{\ln\left(s_b / s_a\right)}, \qquad \frac{\mathrm{d}c}{\mathrm{d}h} = \phi \, \frac{\mathrm{d}C_{\mathrm{RM}}/\mathrm{d}h}{Q}`,
    where: [
      { sym: "n_{ab}", means: "Capital exponent between two scales: the fixed capital grows as the scale to this power." },
      { sym: "I_a", means: "Fixed capital of the plant at the first scale, an engine row.", unit: "M EUR" },
      { sym: "I_b", means: "Fixed capital of the plant at the second scale, an engine row.", unit: "M EUR" },
      { sym: "s_a", means: "First scale of the plant relative to the shipped case, applied to the feeds, the shaft powers and the tear seed together." },
      { sym: "s_b", means: "Second scale of the plant relative to the shipped case." },
      { sym: "c", means: "Cash cost per kilogram of product, the engine's row.", unit: "EUR/kg" },
      { sym: "h", means: "Price of the hydrogen bought at the fence.", unit: "EUR/kg" },
      { sym: "\\phi", means: "Factor the costing method puts on the raw-material bill (its general expenses)." },
      { sym: "C_{\\mathrm{RM}}", means: "Yearly raw-material bill, an engine row.", unit: "EUR/yr" },
      { sym: "Q", means: "Annual production of the plant.", unit: "kt/yr" },
    ],
    leadsTo: {
      tool: "plant-cost",
      toolLabel: "Plant cost",
      stepTitle: "Purchased cost as a function of size",
      body: "That chapter derives the {@design-heuristic|rule of thumb} that this step sets beside the exponent of the costing method.",
    },
  },
  {
    n: 8,
    title: "Commodity against specialty",
    defines: [
      { id: "specialty-chemical", name: "Specialty chemical",
        terms: ["specialty chemical", "specialty chemicals", "specialty product"],
        not: ["a commodity bought on specification from any producer"] },
    ],
    body: "A specialty chemical is bought for what it does in the customer's process and is qualified by that customer, so its price rests on that performance and on the "
      + "cost of changing supplier more than on the cash cost of the cheapest producer.  Where the cost sits is the engine's own answer: the variable share of the "
      + "yearly cost, the quotient of two rows of the same costing method, is large for the commodity of this chapter, where the feedstock decides, and "
      + "small for the tablets of two plant cases, where the fixed cost decides.  The two cost structures call for two strategies, which the literature names cost leadership "
      + "and differentiation (Porter 1980): the first is won on feedstock, scale and the cost curve of the earlier steps, the second on performance, qualification "
      + "and the service the customer values.  The tablets' prices are the plant cases' own declarations and stand for no market.  What the table leaves unpriced is the "
      + "qualification of a supplier and the value in use; the chapter names them with the reference and writes no number for them.  A shared line that serves "
      + "several products by campaigns is the subject of a chapter of its own.",
    formula: String.raw`\sigma = \frac{V}{V + F}`,
    where: [
      { sym: "\\sigma", means: "Variable share of the yearly cost of the appraisal." },
      { sym: "V", means: "Variable part of the yearly cost in the break-even appraisal of the engine (raw materials, utilities and the general expenses the method applies to them).", unit: "EUR/yr" },
      { sym: "F", means: "Fixed part of the yearly cost in the same appraisal (it holds depreciation).", unit: "EUR/yr" },
    ],
    leadsTo: {
      tool: "campaign-plan",
      toolLabel: "Campaign plan",
      stepTitle: "Several products: campaign order and directional cleans",
      body: "That chapter plans the products that share one batch line, the plant form a specialty producer often runs.",
    },
  },
  {
    n: 9,
    title: "Integration",
    defines: [
      { id: "vertical-integration", name: "Vertical integration",
        terms: ["vertical integration", "backward integration", "forward integration", "integrated producer"],
        not: ["a shared site of several plants served by common utilities"] },
    ],
    body: "Vertical integration is backward when a producer makes what it would otherwise buy, and forward when it makes what its customers would otherwise make; the "
      + "boundary of the firm is drawn where making costs less than buying once the cost of a market transaction is counted (Williamson 1999), and the "
      + "determinants of integration have been tested empirically on chemical products (Lieberman 1991).  The engineer's form of the question is make or "
      + "buy for the feedstock.  The plant of this chapter buys hydrogen at the fence, so the capital and the risk of the hydrogen plant sit with the seller and "
      + "come back to the buyer inside the price.  The break-even hydrogen price of the plant is the highest price at which the plant, at the declared product "
      + "price, still repays its capital; a producer whose hydrogen costs more than that is paying for a feedstock the plant cannot afford, and making the "
      + "hydrogen inside the fence is worth its capital only below it.  The table sets each producer's hydrogen cost beside that price (a page difference of two "
      + "engine rows).  A site where several plants share utilities and feedstocks is a different object, the economics of a "
      + "{@chemical-network|chemical network}, which has a chapter of its own.",
    leadsTo: {
      tool: "plant-running-cost",
      toolLabel: "Operating cost and cash flow",
      stepTitle: "Break-even: the operating, NPV and price answers",
      body: "That chapter derives the three break-evens, among them the break-even price of a feedstock that this step reads.",
    },
  },
  {
    n: 10,
    title: "Contracts: who carries which risk",
    defines: [
      { id: "take-or-pay", name: "Take-or-pay",
        terms: ["take-or-pay", "take or pay"],
        not: ["the volume exposure of a seller whose plant runs below its capacity"] },
      { id: "formula-pricing", name: "Formula pricing",
        terms: ["formula pricing", "formula price", "indexed price"] },
    ],
    body: "A contract reallocates a risk and removes none.  Two risks reach a plant: the volume it sells and the price of what it buys or sells.  The first family of runs "
      + "moves the operating rate of the plant, the engine's stream factor, at two product prices: the spread of the net present value over the rates is the "
      + "volume exposure of the seller, the risk a clause would reallocate.  A take-or-pay clause obliges a buyer to pay for a minimum quantity whether or not it "
      + "takes it.  In this case the natural place for it is the feed side: the hydrogen and the nitrogen are supplied over the fence, and there the clause moves the "
      + "volume risk to the ammonia plant, which pays for gas it does not take.  The card forms that cost on the engine's raw-material bill at each operating rate "
      + "(a page arithmetic, shown in EUR per year and per kilogram); the engine itself runs no clause.  The mechanism is documented for a gas buyer and a producer "
      + "(Masten and Crocker 1985) and for coal contracts (Joskow 1987); the chapter cites them for the mechanism and not for ammonia.  The second family "
      + "uses formula pricing: a formula price quotes the product from the cost of its feedstock, a base price plus a share of the hydrogen cost per kilogram of product times the rise of the hydrogen "
      + "price.  A copy of the case declares that formula as the price of the product, and one sensitivity on the hydrogen price moves the two together.  A share of one covers the hydrogen alone.  A share above one is not a commercial term: the costing method applies a "
      + "factor of general expenses to the raw-material bill, an allocation of the estimate, so the net present value that stays flat at that share shows how the method "
      + "allocates and shows no cost carried by a seller.",
    formula: String.raw`p(h) = p_0 + s \, \gamma \, (h - h_0), \qquad P_{\mathrm{paid}} = \max\left(C_{\mathrm{RM}}(u),\; m \, C_{\mathrm{RM}}(u_0)\right)`,
    where: [
      { sym: "p(h)", means: "Product price quoted by the formula at a hydrogen price.", unit: "EUR/kg" },
      { sym: "p_0", means: "Base product price at the base hydrogen price h_0, the highest monthly import unit value of the case.", unit: "EUR/kg" },
      { sym: "s", means: "Share of the hydrogen cost passed through to the price: one covers the hydrogen alone." },
      { sym: "\\gamma", means: "Hydrogen bought per kilogram of product, an engine ratio.", unit: "kg/kg" },
      { sym: "h", means: "Hydrogen price at the fence.", unit: "EUR/kg" },
      { sym: "h_0", means: "Base hydrogen price of the family.", unit: "EUR/kg" },
      { sym: "P_{\\mathrm{paid}}", means: "Yearly feed bill under a take-or-pay clause.", unit: "EUR/yr" },
      { sym: "C_{\\mathrm{RM}}(u)", means: "Yearly raw-material bill of the engine at the operating rate u.", unit: "EUR/yr" },
      { sym: "u", means: "Operating rate of the plant, the engine's stream factor." },
      { sym: "u_0", means: "Operating rate declared in the case, the one the clause refers to." },
      { sym: "m", means: "Minimum share of the feed bill at the declared rate that the clause makes the plant pay." },
    ],
  },
  {
    n: 11,
    title: "Which market a plant serves",
    defines: [
      { id: "delivered-cost", name: "Delivered cost",
        terms: ["delivered cost", "delivered costs", "duty-paid cost"],
        not: ["the CIF price of customs data, a declared uplift on a FOB value"] },
      { id: "import-parity", name: "Import parity",
        terms: ["import parity", "import price parity"] },
      { id: "netback", name: "Netback",
        terms: ["netback", "export parity"] },
    ],
    body: "A cost curve is drawn for one market, and a product crosses a border when it is cheaper there than what is made there.  The cost of a producer in a market "
      + "other than its own is its cash cost at the gate, from the engine, plus what it costs to bring the product: freight per tonne and one ad valorem duty on the "
      + "customs value, both declared inputs of the page and assumptions, because the engine holds neither.  The duty is a teaching round number whose range includes "
      + "zero: a real duty depends on the product, the origin and the date.  The page splits the eight producers between two regions, a construction declared for "
      + "the chapter: the four with the cheapest hydrogen in region 1, the four dearest in region 2.  Freight per tonne is the first model because it is what "
      + "makes a product regional: when freight is large against the price, the prices of two regions can stay far apart, and when it is small they cannot.  With "
      + "two regions, one freight and demands that do not react to price, the equilibrium is a transport problem, and two separate cost-curve lookups would be "
      + "wrong whenever trade flows.  The page function moves product from the exporter to the importer one kilotonne at a time while the delivered cost of the next unit "
      + "is below the cost of the local unit it displaces.  The price of the importing region is then the larger of its own marginal cost and the import parity, the delivered "
      + "cost of the marginal exporter; the price at the exporter's gate is the netback of that price.  The regional price gap stays within freight and duty "
      + "(equal to them when imports set the price), and it can exceed them when the exporter's capacity is used up.  A public customs value is a CIF figure "
      + "and its freight is not read from the gap between two prices of different origins.",
    formula: String.raw`d_k = (c_k + \tau)(1 + \delta), \qquad p_\mathrm{net} = \frac{P}{1 + \delta} - \tau`,
    where: [
      { sym: "d_k", means: "Duty-paid delivered cost of producer k in the other region.", unit: "EUR/kg" },
      { sym: "c_k", means: "Cash cost of producer k at the gate, an engine row.", unit: "EUR/kg" },
      { sym: "\\tau", means: "Freight per kilogram, the knob in EUR per tonne divided by one thousand.", unit: "EUR/kg" },
      { sym: "\\delta", means: "Ad valorem duty on the customs value (cash cost plus freight), an assumption of the page." },
      { sym: "p_\\mathrm{net}", means: "Netback: what an exporter keeps at its gate from a duty-paid price in the importing region.", unit: "EUR/kg" },
      { sym: "P", means: "Duty-paid price in the importing region.", unit: "EUR/kg" },
    ],
    leadsTo: {
      tool: "plant-running-cost",
      toolLabel: "Operating cost and cash flow",
      stepTitle: "Price levels, currency and market arithmetic",
      body: "That chapter holds the FOB and CIF relation of customs data, in which freight is a fraction of the FOB value; this step uses freight per tonne.",
    },
  },
  {
    n: 12,
    title: "Licensing, patents and generics",
    body: "A license turns a process into a payment: the owner of the technology is paid by the producer that runs it, and a technology that is licensed "
      + "widely lowers the barrier to entry of its own market.  The chemical industry is the standard case of a patent that is licensed, and the licensing of "
      + "its processes has been studied on its market structure (Arora 1997) and in the economics of the market for technology (Arora and Fosfuri 2003).  One "
      + "row of the engine shows a license as a cost: a plant case that declares a royalty as a share of sales for a window of years, after which nothing is paid.  "
      + "That row is a royalty line the appraisal adds on its own.  The costing method of the chapter's flowsheet carries a general allowance for patents and "
      + "royalties inside its factor, so a case that declares a royalty holds both unless the engine is told that the declared line replaces the allowance; "
      + "the page names the possible double count and leaves it open.  The royalty of the card belongs to a powder plant, and no royalty of ammonia is "
      + "implied.  What happens to a price when the exclusivity ends is the subject of the chapter on patent expiry.",
    leadsTo: {
      tool: "patent-expiry",
      toolLabel: "Patent expiry",
      stepTitle: "Generic price ratio",
      body: "That chapter follows the price and the volume after a patent ends and generic producers enter.",
    },
  },
  {
    n: 13,
    title: "Barriers to entry",
    defines: [
      { id: "barrier-to-entry", name: "Barrier to entry",
        terms: ["barrier to entry", "barriers to entry", "entry barrier"] },
      { id: "experience-curve", name: "Experience curve",
        terms: ["experience curve", "learning curve"],
        not: ["the capital exponent of a plant scale"] },
    ],
    body: "A barrier to entry is anything that makes a new producer carry a higher cost or a higher risk than the producers already in the market.  The "
      + "chapter has met four.  Capital: the fixed capital of the plant is an engine row, and the lump of step 6 asks for several times the capital of the shipped "
      + "plant.  Scale: the cost per kilogram falls with the scale, a little in this flowsheet.  Access to the feedstock: the whole cost curve is a price of "
      + "hydrogen.  Experience: an experience curve is the fall of unit cost with cumulative output, an effect measured on the chemical processing industries (Lieberman 1984).  A fifth, "
      + "capacity built ahead of demand, is a decision of the incumbent: capacity installed before it is needed changes what an entrant expects the price to be "
      + "once it enters (Spence 1977, Dixit 1980); it has been tested on chemical products (Lieberman 1987a) and followed in the capacity expansion of one "
      + "titanium dioxide industry (Ghemawat 1984).  The five forces that bear on an industry, of which the threat of entry is one, are a checklist that holds all of these "
      + "(Porter 1979).  The engine puts one number on the barrier: the band between the price at which an incumbent keeps running, its cash cost, and the price at which "
      + "an entrant builds, its full cost, a page difference of two engine rows.",
    formula: String.raw`g_k = f_k - c_k`,
    where: [
      { sym: "g_k", means: "Entry band of producer k: the price rise an entrant at its scale needs over an incumbent's running price.", unit: "EUR/kg" },
      { sym: "f_k", means: "Full cost of the entrant, the engine's price break-even.", unit: "EUR/kg" },
      { sym: "c_k", means: "Cash cost of an incumbent of the same plant, an engine row.", unit: "EUR/kg" },
    ],
  },
  {
    n: 14,
    title: "Questions an engineer asks of a strategy",
    body: "A strategy is read by the questions it answers.  The table pairs each of ten questions with the step that treats it and the row of the page that answers "
      + "it, or declares it open.  The seven questions of the case study of a commodity plant are linked, not repeated.",
    leadsTo: {
      tool: "sines-pta",
      toolLabel: "Case study",
      stepTitle: "Conclusion: questions to ask before signing",
      body: "That chapter lists the seven questions a buyer puts to the appraisal of one commodity plant.",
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
    body: "The difference of route between producers is the price of the hydrogen bought at the fence: the electrolyzer and the reformer "
      + "lie outside the battery limit of the case.  The curve shows hydrogen from methane without capture, with capture, an auction "
      + "offtake and renewable hydrogen, each from the one public report the case cites.  Location as a utility price moves no producer.",
  },
  {
    id: "costs",
    title: "Cost terms are the appraisal's",
    body: "The direct variable cost is the engine's bills per kilogram, the cash cost is the engine's cost of manufacture without "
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
    title: "What the sources support",
    body: "Every reference of the chapter is cited for what its title and abstract state; the bibliographic records were checked and no page of any was read for the chapter.  "
      + "The mechanism of a clause is taken from the studies of gas and coal contracts and is not a statement about ammonia.",
  },
  {
    id: "scale",
    title: "Scale is read through the costing method",
    body: "The capital exponent is the one the engine's cost correlations give for this flowsheet, some of them evaluated outside their fitted sizes at every scale run (the card names "
      + "them from the engine's own announcements); the plant is the synthesis loop, so the whole-plant exponents of the literature are another quantity.",
  },
  {
    id: "contracts",
    title: "Contracts are shown as risks",
    body: "The operating-rate family shows the volume exposure of the seller.  The feed-side take-or-pay cost is the page's arithmetic on the engine's raw-material bill, and the "
      + "formula price is a clause a copy of the case declares, never a result.  A share of the hydrogen cost above one is an allocation of the costing method and a commercial term of no seller.",
  },
  {
    id: "geography",
    title: "The regions are a construction",
    body: "The split of the eight producers between two regions, the freight and the duty are declared inputs of the page, and the demands do not react to price.  The equilibrium "
      + "holds the exporter's merit order as fungible: the units it ships are its marginal units.  Insurance, terminal and inland costs and the export duty are not in the delivered cost, "
      + "and a customs value is not read as a freight.  Whether a given product travels is a fact of the product and its market, not of this model.",
  },
  {
    id: "licence",
    title: "A royalty row is a line of one appraisal",
    body: "The royalty of the card belongs to a powder plant of another case, and the possible double count with the costing method's own allowance is left open.",
  },
];

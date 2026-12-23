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
  sinesPtaLesson -- the PROSE of "Economic appraisal and project risk:
  lessons from the Sines PTA plant" (DEV.md 4c C143; a handbook chapter since
  C535): the sections, the risks the documents record with the conditions
  recommended and what the documents say followed, the conclusion (seven
  questions to ask of a project before signing, and the engineer's statement),
  the limits and the problems.

  ONE THREAD (C778, Vitor 2026-12-19): what was decided, on which numbers,
  what went wrong, and which method of the chapter puts a number on each.
  The first section tells the case and defines the four terms in words; every
  section opens with the sentence it establishes and ends on the next one.

  ONE RECORD IS THE SOURCE: docs/design/the-sines-pta-plant-appraisal-and-
  project-risk.md.  Every quotation below is in that record, at the page
  given, and tests/sinesPta.test.ts requires each original to be present
  there verbatim -- a quotation the record does not carry is one nobody read
  back.

  THE READING DISCIPLINE, which the chapter states and this file follows: a
  RISK IDENTIFIED, a CONDITION RECOMMENDED, a DECISION TAKEN and a LATER
  OUTCOME are four different facts, each with its own date and document.
  The chapter shows each one where a document records it and never presumes a
  link between them that no document states.

  THE RELATIONS are the appraisal's own (sinesPta.ts `appraise`), a pre-tax
  discounted cash flow of the kind that the standard design-economics texts
  develop (Turton et al., Analysis, Synthesis, and Design of Chemical
  Processes, 5th ed., the chapters on engineering economic analysis and on
  profitability analysis; Towler and Sinnott, Chemical Engineering Design,
  2nd ed., the chapter on the economic evaluation of projects).  The engine
  evaluates a discounted cash flow of its own (src/postProcessing/
  EconomicsPass.cpp); it has no spread, no captive customer and no merchant
  share, which are this chapter's arithmetic and are marked as such.

  QUOTATIONS FROM PORTUGUESE AND SPANISH DOCUMENTS ARE IN THE ORIGINAL WITH
  AN ENGLISH TRANSLATION BESIDE THEM; the translations are this chapter's.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** A quotation in the language of its document, with its translation. */
export interface Quote {
  original: string;
  english: string;
  source: string;
}

export const SINES_TITLE = "Economic appraisal and project risk: lessons from "
  + "the Sines PTA plant";

/** The chapter's first paragraph: its summary. */
export const SINES_OPENING = "In 2007-2008 the decision was taken to build at Sines, Portugal, a "
  + "world-scale plant for purified terephthalic acid (PTA), the raw "
  + "material of polyester.  The plant started later than planned, its main "
  + "customer became insolvent in the year after the start-up, production "
  + "stopped for lack of feedstock, and the assets were sold in 2017 for "
  + "EUR 28 M; a parliamentary inquiry commission estimated the losses of "
  + "the bank that financed the project at no less than EUR 400 M.  The "
  + "chapter asks the question an engineer faces before such a decision: "
  + "which numbers decide whether a commodity plant pays, and what do they "
  + "show when they are moved?  It answers with one calculation, built a "
  + "piece at a time: the spread between the price of the product and the "
  + "cost of the feedstock, the capital and what it includes, the contract "
  + "that places the output, the net present value \\(\\mathrm{NPV}\\) of the "
  + "cash flows, the break-even spread \\(s^{*}\\) at which that value is "
  + "zero, and a tornado that ranks the inputs.  The calculation is a "
  + "simplified, pre-tax, unfinanced teaching scenario on two documented "
  + "inputs and labelled assumptions; it is neither the business plan, "
  + "which is not public, nor a valuation of the historical project.  The "
  + "public documents then show which risks were written down at the "
  + "decision and what happened afterwards, each statement with its source "
  + "and its status, and the conclusion turns the case into seven questions "
  + "to ask of any project before signing.";

/** The scope, stated once and soberly. */
export const SINES_SCOPE = "An economic and pedagogical analysis, without "
  + "determination of individual responsibilities.  Statements about "
  + "institutions are sourced and attributed like any other.";

/** The institutional note. */
export const SINES_INSTITUTIONAL_NOTE = "This educational material is published "
  + "within the independent Choupo project.  The analysis and interpretations "
  + "are the author's and do not represent an official position of Instituto "
  + "Superior Técnico or Universidade de Lisboa.";

export const SINES_STEPS: readonly LessonStep[] = [
  //  The step numbers are identities (the problems and the tests name them),
  //  not positions: the array is in the order the chapter is read.
  {
    n: 13,
    title: "The decision, the outcome and the question",
    body: "A decision to build a plant is taken on a few numbers; this section "
      + "states which ones they were at Sines and what became of each.  What "
      + "was decided: from 2008 a plant designed for 700 000 t/yr of purified "
      + "terephthalic acid (PTA) was built at Sines, Portugal, by Artlant, a "
      + "company of the PET producer La Seda de Barcelona (LSB), and financed "
      + "by the public bank Caixa Geral de Depósitos (CGD), which also became a "
      + "shareholder.  On which numbers: an investment of EUR 425 M in the "
      + "financing proposal of November 2008 (CPI-2019 p. 309); the purchase of "
      + "the whole output by LSB for its own PET plants (CPI-2019 p. 288); and "
      + "a margin over the feedstock, paraxylene, whose assumed value is in a "
      + "business plan that is not public.  What went wrong: PTA production "
      + "began in March 2012, against an end of construction planned for 2010 "
      + "(CPI-2019 pp. 310, 320); LSB filed for insolvency in June 2013 "
      + "(LSB-2014 p. 8); the plant stopped in October 2013 for lack of "
      + "paraxylene (CPI-2019 p. 321); and its assets were sold in November "
      + "2017 for EUR 28 M (CPI-2019 p. 322).  What was on record before the "
      + "decision: in 2008 the bank's own risk department had written of an "
      + "offtake contract that was not secured, of the customer's credit, of "
      + "the volatility of the feedstock price and of competition from Asia "
      + "(CPI-2019 pp. 303, 312).  The question follows: which calculation ties "
      + "the capacity, the capital, the customer and the margin into one "
      + "result, and what does it show when each of them is moved?  That "
      + "calculation is a discounted {@cash-flow|cash flow}, and the figure below is this "
      + "chapter's own, on two documented inputs and labelled assumptions.  "
      + "Four terms carry it.  The spread is the price of the product less the "
      + "cost of the raw materials in a tonne of it.  The merchant share is the "
      + "fraction of the output that no contract places and that is sold on the "
      + "open market.  The {@net-present-value|net present value} (NPV) is the sum of all the cash "
      + "flows of the project, each brought back to the date of the decision.  "
      + "The {@break-even|break-even} spread is the spread at which the NPV is zero.  The "
      + "next five sections build them in that order, with the {@capital-cost|capital cost} "
      + "between the spread and the merchant share; two more move them (a "
      + "tornado with downside cases, and the market behind the spread); three "
      + "read the record (the risks written down in 2008, the chronology, the "
      + "loss figures); and the conclusion turns the whole into the questions "
      + "to ask of a project before signing.",
  },
  {
    n: 1,
    title: "Spread over the feedstock",
    body: "The margin of a commodity plant is a difference of two prices, the "
      + "spread, and it is the first number to establish because every later "
      + "one is multiplied by it.  "
      + " PTA is made from paraxylene (PX), which the inquiry report "
      + "describes as a by-product of fuel refining (CPI-2019 p. 288), and it "
      + "is \"the basic building block for all forms of polyester\": PET "
      + "packaging resin, films and synthetic fibres (EC-2007).  With "
      + "monoethylene glycol (MEG) it makes PET.  About 0.85 t of PTA goes into a "
      + "tonne of PET, and PTA is about 80 % of PET's production cost "
      + "(LSB-2012 p. 36); a US investigation gives 850 g of PTA and 350 g of "
      + "MEG per kilogram of resin, and PTA and MEG together as over 75 % of "
      + "its cost (USITC-4604 p. V-1).  The same registration document adds: "
      + "\"El precio de PTA está indexado al precio del paraxileno\" (the price "
      + "of PTA is indexed to the price of paraxylene; LSB-2012 p. 36).  When "
      + "the product price moves with the feedstock, the product price, the "
      + "feedstock cost and the conversion cost are analysed together, and "
      + "the spread between the first two is the central measure of the "
      + "margin.  Producers publish it: Indorama Ventures (IVL) reports an "
      + "\"industry spread\" defined as \"Selling price less raw material "
      + "consumption\", per tonne, for Asia and for the West (IVL-AR2015 PDF "
      + "p. 98).  What the plant keeps per tonne is the spread less its own "
      + "conversion cost \\(c_v\\) (the energy, catalyst and chemicals that turn "
      + "the feedstock into the product), and the annual cash flow follows by "
      + "multiplying by the tonnes sold (Example 1, and the relation of the "
      + "section on net present value).  The spread fixes what a tonne earns; "
      + "the next section fixes what the plant that makes the tonnes costs.",
    formula: String.raw`s = p_\mathrm{PTA} - c_\mathrm{RM}`,
    where: [
      { sym: "s", means: "the industry spread", unit: "US$/t" },
      { sym: "p_\\mathrm{PTA}", means: "the selling price of PTA", unit: "US$/t" },
      { sym: "c_\\mathrm{RM}", means: "the raw materials consumed per tonne of "
        + "PTA, paraxylene first", unit: "US$/t" },
    ],
  },
  {
    n: 2,
    title: "Capital cost and its perimeter",
    body: "A capital cost means nothing until its perimeter is stated: the list "
      + "of what the figure includes.  "
      + " The plant was designed for 700 000 t/yr with technology licensed "
      + "from Invista (LSB-2012 pp. 29, 37), a capacity LSB expected, in 2012, "
      + "to reach in the second year of production (LSB-2012 p. 44).  Its "
      + "capital cost was stated seven times in the documents read, from "
      + "about EUR 360 M in 2007 to EUR 462.056 M of gross investments in "
      + "progress in 2012.  Those figures have different perimeters -- an "
      + "approximate total cost in a state-aid press release, a budget, the "
      + "investment of a financing offer, a total of uses that includes opex "
      + "and financing costs, an estimated total project cost, and gross "
      + "assets under construction -- so the table keeps each value with its "
      + "perimeter and this chapter draws no ratio between them.  The conclusion "
      + "that the investment exceeded the budget is the inquiry report's: \"O "
      + "investimento para construção e operação da fábrica foi superior ao "
      + "orçamentado\" (the investment for building and operating the plant "
      + "exceeded the budget; CPI-2019 p. 319).  An unfinanced appraisal takes "
      + "the capital of its own perimeter, the investment only, and discounts "
      + "it from the years in which it is spent (Example 2).  With the margin "
      + "per tonne and the capital in hand, what remains is the number of "
      + "tonnes sold and who buys them.",
  },
  {
    n: 3,
    title: "Offtake and merchant share",
    body: "A contract places the output only as far as it obliges the buyer; the "
      + "tonnes it does not place are merchant tonnes, sold on the open market, "
      + "and their fraction of the production is the merchant share "
      + "\\(\\varphi_\\mathrm{m}\\).  The buyer bound by the contract is the "
      + "captive customer.  "
      + " The investment assumed contracts for the purchase of the whole "
      + "output by LSB for its PET plants (CPI-2019 p. 288).  The "
      + "project-finance terms of November 2008 included a purchase contract "
      + "by LSB at a price allowing a minimum {@ebitda|EBITDA}, the earnings before "
      + "interest, tax, {@depreciation|depreciation} and amortisation (CPI-2019 p. 311).  The "
      + "contract signed in 2010 obliges LSB to buy, and the plant company to "
      + "sell, an annual quantity of PTA negotiated by written offer, which "
      + "\"puede ascender hasta 450.000 toneladas anuales\" (may reach up to "
      + "450 000 tonnes a year) while LSB is a shareholder, at variable prices "
      + "linked to a market index, to 2030 (LSB-2012 pp. 29, 183; LSB-2014 "
      + "pp. 122-123).  The figure is a maximum, not a guaranteed purchase.  The "
      + "same accounts say the contract \"no establece explícitamente "
      + "penalizaciones\" (does not explicitly set penalties) if LSB buys "
      + "less than the annual offer, and that it is subject to Portuguese "
      + "commercial law; LSB nevertheless booked a provision of EUR 43.061 M "
      + "in 2013 against a claim by the plant company under it (LSB-2014 "
      + "pp. 122-123).  So the absence of an explicit penalty does not mean an "
      + "absence of obligations or legal consequences.  At nominal capacity, "
      + "35.7 % of the output, a merchant share of 0.357, was outside the "
      + "contract's maximum even with "
      + "LSB buying all of it -- and that share is not the whole commercial "
      + "risk: the volume inside the maximum was set year by year, at a "
      + "{@formula-pricing|market-indexed price}, by a customer whose own credit was a risk "
      + "(section on risks recorded).  LSB's four PET plants, 560 000 t/yr nominal, needed "
      + "470 000 t of PTA a year (LSB-2012 p. 37), which is the 0.85 ratio of "
      + "the section on the spread at work: 0.85 × 560 = 476.  The appraisal "
      + "of this chapter sells the captive volume and the merchant volume at "
      + "the same spread, the merchant tonne at a discount \\(d\\); the "
      + "merchant share fixes how many tonnes bear that discount.",
    formula: String.raw`\varphi_\mathrm{m} = 1 - \frac{\min(Q_\mathrm{c},\, P)}{P}`,
    where: [
      { sym: "\\varphi_\\mathrm{m}", means: "the merchant share: the fraction "
        + "of production the captive volume does not take", unit: "-" },
      { sym: "Q_\\mathrm{c}", means: "the volume the captive customer takes",
        unit: "kt/yr" },
      { sym: "P", means: "the production", unit: "kt/yr" },
    ],
    derivation: [
      { step: "At nominal capacity and the contract's maximum (this chapter's "
          + "calculation):",
        eq: String.raw`\varphi_\mathrm{m} = 1 - \frac{450}{700} = 0.357` },
      { step: "Against the whole need of the customer's PET plants instead:",
        eq: String.raw`\varphi_\mathrm{m} = 1 - \frac{470}{700} = 0.329` },
      { step: "In the appraisal, production in year 2 is 90 % of "
          + "capacity, 630 kt, so the same 450 kt leave a smaller share "
          + "(an assumption of the model, not a documented figure):",
        eq: String.raw`\varphi_\mathrm{m} = 1 - \frac{450}{630} = 0.286` },
    ],
  },
  {
    n: 4,
    title: "Net present value of the simplified appraisal",
    body: "The net present value joins the three preceding sections into one "
      + "number, in M EUR at the date of the decision: a positive value means "
      + "that the project returns more than the capital put into it at the "
      + "{@discount-rate|discount rate} chosen, a negative one that it returns less.  Money "
      + "received later is worth less than money in hand, so the cash flow of a "
      + "later year is multiplied by a discount factor smaller than one, which "
      + "falls with the discount rate \\(i\\) and with the number of years.  The "
      + "appraisal is simplified, pre-tax and unfinanced, simple enough to do "
      + "by "
      + "hand: the capital is spent during construction; each operating year "
      + "earns the spread less the conversion cost on every tonne, loses a "
      + "discount on every merchant tonne, pays its fixed costs, and is "
      + "discounted to the decision.  The captive customer may stop buying "
      + "after a stated operating year, and then its tonnes are merchant tonnes too.  "
      + "Two inputs are documented (the capacity, and the capital of the "
      + "November 2008 proposal); every other one is an assumption, labelled "
      + "as such.  The appraisal is not a reconstruction of the business "
      + "plan, which is not public, and not an estimate of the historical "
      + "project's value: being unfinanced, it cannot say whether the project "
      + "could service its debt.  It is the shape of an analysis, on numbers "
      + "that can be defended or changed.  The cash flows of the operating "
      + "years are discounted to the decision at the rate \\(i\\) (Turton et "
      + "al., the chapters on engineering economic analysis and on "
      + "profitability analysis; Towler and Sinnott, the chapter on the "
      + "economic evaluation of projects).  The engine's own cash flow adds "
      + "tax, depreciation and {@working-capital|working capital} to this skeleton (the "
      + "{@operating-cost|operating cost}, cash flow and break-even chapter).  The NPV at the "
      + "spread as set is one point; the next section finds the spread at "
      + "which it changes sign.",
    formula: String.raw`\mathrm{NPV} = -\sum_{j=1}^{N_\mathrm{c}}\frac{C/N_\mathrm{c}}{(1+i)^{j}} + \sum_{k=1}^{N}\frac{\mathrm{CF}_k}{(1+i)^{N_\mathrm{c}+D+k}}`,
    where: [
      { sym: "\\mathrm{CF}", means: "the cash flow of every operating year when it is the same each year", unit: "M EUR/yr" },
      { sym: "a_{N}", means: "the annuity factor of N years at the rate i", unit: "yr" },
      { sym: "\\mathrm{NPV}", means: "the net present value at the decision, "
        + "before tax and without financing", unit: "M EUR" },
      { sym: "N_\\mathrm{c}", means: "the planned construction period", unit: "yr" },
      { sym: "C", means: "the capital cost, spent in equal parts at the end of "
        + "each construction year (a stated policy)", unit: "M EUR" },
      { sym: "i", means: "the discount rate", unit: "-" },
      { sym: "j", means: "the construction year", unit: "-" },
      { sym: "N", means: "the operating life", unit: "yr" },
      { sym: "\\mathrm{CF}_k", means: "the cash flow of operating year k "
        + "(below)", unit: "M EUR" },
      { sym: "D", means: "the delay of the start-up beyond the plan; it only "
        + "shifts the operating years", unit: "yr" },
      { sym: "k", means: "the operating year", unit: "-" },
      { sym: "P_k", means: "the production in operating year k", unit: "kt" },
      { sym: "c_v", means: "the conversion cost beyond the raw materials "
        + "(energy, catalyst, chemicals)", unit: "US$/t" },
      { sym: "V_{\\mathrm{m},k}", means: "the merchant volume of year k: what "
        + "the captive customer does not take", unit: "kt" },
      { sym: "d", means: "the discount on a merchant tonne (freight, price to "
        + "win the sale)", unit: "US$/t" },
      { sym: "X", means: "the exchange rate", unit: "US$/EUR" },
      { sym: "F", means: "the fixed costs", unit: "M EUR/yr" },
      { sym: "s", means: "the industry spread", unit: "US$/t" },
    ],
    derivation: [
      { step: "Each operating year: the production \\(P_k\\) (\\(Q\\,u_1\\) in the first "
          + "year, \\(Q\\,u\\) after), of which \\(V_{\\mathrm{m},k}\\) is merchant; a kilotonne times "
          + "US$ per tonne is \\(10^{-3}\\) M US$, divided by the exchange rate:",
        eq: String.raw`\mathrm{CF}_k = \frac{10^{-3}\left[P_k\,(s - c_v) - V_{\mathrm{m},k}\, d\right]}{X} - F` },
      { step: "Operating year \\(k\\) falls at the time \\(N_\\mathrm{c} + D + k\\) on the clock "
          + "that starts at the decision; the capital leaves at the times "
          + "\\(1, \\dots, N_\\mathrm{c}\\).  In the case of one construction year, no delay and "
          + "a constant cash flow \\(\\mathrm{CF}\\), the sum over the operating years is an "
          + "annuity of \\(a_N\\), discounted one more year:",
        eq: String.raw`\mathrm{NPV} = \frac{-C + \mathrm{CF}\,a_N}{1+i}, \qquad a_N = \frac{1-(1+i)^{-N}}{i}` },
    ],
  },
  {
    n: 5,
    title: "Break-even spread",
    body: "The break-even spread answers the question of what would have to be "
      + "true: it is the constant spread at which the project neither gains nor "
      + "loses, and it can be compared with what the market has paid.  "
      + " The cash flow of each year is linear in the spread, so the NPV is "
      + "a straight line in a constant spread: \\(\\mathrm{NPV}(s) = "
      + "\\mathrm{NPV}(0) + b\\,s\\), the slope \\(b\\) being the "
      + "discounted tonnes sold per unit of spread.  The constant spread at "
      + "which the NPV is zero is therefore exact: the value of the line at "
      + "\\(s = 0\\) divided by its slope.  It can be set beside spreads observed "
      + "elsewhere, which is what makes it useful, with two cautions.  "
      + "First, a break-even close to a historical average does not mean "
      + "the average is needed every year: the spread varies, and with a "
      + "varying spread what decides the NPV is the time sequence of the "
      + "cash flows, discounted (a bad first year weighs more than a bad "
      + "last year).  Second, the published spreads in the chart are later "
      + "information, of other regions: none of them was available at the "
      + "2007-2008 decision, and none is the Sines plant's own realised "
      + "spread.  The engine's cash flow has the same structure with the "
      + "selling price in place of the spread, and Example 6 sets the two "
      + "beside each other on a bundled case; that case is a stand-in, not "
      + "the Sines plant.",
    formula: String.raw`s^{*} = -\frac{\mathrm{NPV}(s = 0)}{b}, \qquad b = \sum_{k=1}^{N}\frac{10^{-3}\,P_k}{X\,(1+i)^{N_\mathrm{c}+D+k}}`,
    where: [
      { sym: "s^{*}", means: "the constant break-even spread, at which \\(\\mathrm{NPV} = 0\\)",
        unit: "US$/t" },
      { sym: "\\mathrm{NPV}", means: "the net present value of the previous section", unit: "M EUR" },
      { sym: "s", means: "the industry spread", unit: "US$/t" },
      { sym: "b", means: "the slope of the NPV in the spread", unit: "M EUR per US$/t" },
      { sym: "N", means: "the operating life", unit: "yr" },
      { sym: "k", means: "the operating year", unit: "-" },
      { sym: "P_k", means: "the production in year k", unit: "kt" },
      { sym: "X", means: "the exchange rate", unit: "US$/EUR" },
      { sym: "i", means: "the discount rate", unit: "-" },
      { sym: "N_\\mathrm{c}", means: "the construction period", unit: "yr" },
      { sym: "D", means: "the delay", unit: "yr" },
    ],
    derivation: [
      { step: "The spread enters the cash flow of year \\(k\\) only through the "
          + "term \\(P_k\\,s\\), so its coefficient in the NPV is the discounted sum "
          + "of \\(10^{-3}\\,P_k/X\\); every other term does not depend on \\(s\\):",
        eq: String.raw`\mathrm{NPV}(s) = \mathrm{NPV}(0) + b\,s` },
      { step: "Setting the NPV to zero:",
        eq: String.raw`s^{*} = -\frac{\mathrm{NPV}(0)}{b}` },
    ],
  },
  {
    n: 6,
    title: "Sensitivity and downside cases",
    body: "A tornado shows which single input can change the sign of the NPV, and "
      + "a downside case shows what one named event costs; together they say "
      + "where the decision is fragile.  "
      + " A tornado moves one input at a time between two ends, every other "
      + "input at its set value, and ranks the inputs by how far they move "
      + "the NPV; it is a sensitivity and not an uncertainty analysis, since "
      + "the ends are not equally likely and the inputs are not independent.  "
      + "Downside cases of the kind the documents discuss are scenarios of "
      + "the same appraisal: the project-finance terms asked for a "
      + "pessimistic scenario with debt service supported only by sales to "
      + "LSB (CPI-2019 p. 311); the table of Example 7 evaluates the customer "
      + "stopping after operating year 2, a start-up two years late, a "
      + "spread at the 2014 Asian figure and a whole output sold as merchant "
      + "tonnes.  In this model a merchant tonne earns the spread less the "
      + "conversion cost and less the discount \\(d\\), so a customer that "
      + "stops buying costs \\(d\\) on each of its tonnes and no volume; a "
      + "case in which the volume is lost is a case of lower utilisation.  The "
      + "input at the top of the tornado is the one whose range has to be "
      + "justified first; the next section examines the market that sets one "
      + "of the inputs, the spread.",
  },
  {
    n: 7,
    title: "Regional spreads and the market",
    body: "The spread is set by a market, and the spread of one region stays "
      + "above that of another only by the cost of bringing the product in: the "
      + "capacity built elsewhere, the freight and the exchange rate are "
      + "therefore inputs of the appraisal.  "
      + " At the decision, the documents record the risk in general terms.  "
      + "In January 2008 the bank's risk department wrote that \"Previa-se "
      + "concorrência futura dos mercados asiáticos\" (future competition from "
      + "Asian markets was foreseen; CPI-2019 p. 303), and in November 2008 it "
      + "cited an increase of non-European competition, eased by an exchange "
      + "rate unfavourable to the euro, \"conforme referido pelo consultor do "
      + "projecto\" (as the project's consultant had stated; CPI-2019 p. 312).  "
      + "Later, IVL's annual reports describe what happened: supply added far "
      + "beyond demand after the margins of 2010-2011, Asian spreads falling "
      + "\"below the cash cost of the large majority of the industry\" "
      + "(IVL-AR2013 p. 14), and Western spreads staying higher because "
      + "producers there could \"demand fixed cost plus margins\" with "
      + "\"{@import-parity|import price parity} protection\" (IVL-AR2014 PDF p. 21).  IVL's "
      + "published West spread was more than twice the Asian one in every "
      + "year from 2014 to 2017 -- but it is a 50:50 North America : Europe "
      + "index, not the Sines plant's realised spread, and it was published "
      + "from 2015 on.  How a regional premium can narrow is worth stating "
      + "precisely: more Asian capacity may press down the prices at which "
      + "exports are offered; freight and the exchange rate change what an "
      + "import costs; each is a separate input of a scenario.  In 2025 the "
      + "plant's later owner listed \"competition from low-cost PTA imports\" "
      + "among its reasons for selling it (IVL-SET-2025).  No open "
      + "year-by-year series of Asian PTA capacity was found, so none is drawn.  "
      + "Example 8 sets the break-even spread of the appraisal beside the "
      + "published figures, as retrospective scenarios.",
  },
  {
    n: 8,
    title: "Risks recorded and conditions recommended",
    body: "The inputs on which the appraisal turns (the offtake, the customer's "
      + "credit, the feedstock, the spread) were each written down as a risk by "
      + "the lender's own risk department in 2008; this section reads those "
      + "records, and the sections before it give the method that puts a number "
      + "on each.  "
      + " CGD's risk department wrote opinions on the operation from 2008 "
      + "on; the inquiry report and the audit document them.  In January 2008 "
      + "its opinion on a first bridge loan was \"Desfavorável\" "
      + "(unfavourable); later ones were \"Condicionado\" (conditional) and, "
      + "on some approvals from 2011 to 2016, \"mantendo sempre a opinião "
      + "desfavorável a aumentos de exposição\" (always keeping its "
      + "unfavourable opinion on increases of exposure; CPI-2019 pp. 302-303, "
      + "321-322).  Each card below separates four things: the risk as a "
      + "document records it, with its date; the condition recommended, if "
      + "one is recorded; what the documents record about the decision or "
      + "response; and what happened later.  Where a document records a "
      + "response, it is quoted -- the inquiry report states, for instance, "
      + "that the structured-finance department \"incorporou o espírito das "
      + "sugestões da DGR\" (incorporated the spirit of the risk department's "
      + "suggestions; CPI-2019 p. 313).  A risk documented at the time shows "
      + "that it was identified; it does not show that the size of the later "
      + "losses or the later course of the market was foreseeable, and the "
      + "cards do not suggest it.  The last line of each card names the "
      + "corresponding appraisal concept.",
  },
  {
    n: 9,
    title: "Chronology of the project",
    body: "After the decision, three inputs of the appraisal took values that a "
      + "favourable case does not contain: the start-up came later than "
      + "planned, the customer stopped paying and then failed, and the "
      + "feedstock supply was interrupted.  "
      + " Production activities began in December 2011 and PTA production in "
      + "March 2012; the November 2008 proposal had planned the end of "
      + "construction for 2010 (CPI-2019 pp. 310, 320).  The plant stopped for "
      + "technical problems within weeks; its customer LSB was declared "
      + "insolvent in July 2013; it stopped again in October 2013 for lack of "
      + "paraxylene; it held EUR 50 M of receivables on LSB \"de PTA vendido e "
      + "não pago\" (for PTA sold and not paid; CPI-2019 p. 321); it entered a "
      + "revitalisation process in 2014 whose refinancing agreement the court "
      + "approved in 2015 (LSB-2014 p. 13); and its assets were sold in "
      + "November 2017.  The table gives each event with its date and its "
      + "source, by period.",
  },
  {
    n: 14,
    title: "Four prices and values of the same assets",
    body: "The sale of 2017 and what followed give four different prices and "
      + "values of the same assets, and they are not interchangeable.  The asset price: EUR 28 M for the plant "
      + "company's assets (CPI-2019 p. 322), EUR 42.5 M in the buyer's "
      + "accounts with the adjacent utility's assets (IVL-AR2017 PDF p. 224).  "
      + "The buyer's accounting value: a provisional fair value of the net "
      + "assets acquired of THB 4 503.5 M against a consideration of THB "
      + "1 640.6 M, and so a gain on bargain purchase of THB 2 862.9 M, with "
      + "the independent appraiser's report not yet completed (IVL-AR2017 PDF "
      + "pp. 112, 224).  That gain is an accounting result of a provisional "
      + "valuation; by itself it does not show where the difference came "
      + "from.  One possible reading is that the assets were worth more to a "
      + "buyer with its own PTA and PET business -- the buyer wrote that it "
      + "expected the purchase to enhance its PTA leadership in Europe and "
      + "secure the plant's energy supply (IVL-AR2017 PDF p. 224) -- and the "
      + "documents read do not decide it.  The impairment: the buyer impaired "
      + "the assets in 2024.  The share price: in April 2025 it sold 100 % of "
      + "the quotas of its own Portuguese subsidiary, which operated the "
      + "plant, for EUR 100 000, the purchaser assuming its future "
      + "obligations; the plant had ceased operation about two years before "
      + "(IVL-SET-2025).",
  },
  {
    n: 10,
    title: "Loss and price figures, each with its definition",
    body: "How much was lost depends on the definition: each figure measures a "
      + "different thing, and this section keeps each one with its definition.  "
      + ""
      + " The table below gives ten figures from the documents, each with "
      + "what it measures and its status.  They overlap and must not be added: "
      + "the facilities of 2010 are inside the exposure of 2014, which was "
      + "restructured into the exposure of 2015, part of which was impaired; "
      + "the gross involvement adds equity and loans to two companies over the "
      + "whole period; an impairment is an accounting recognition, a realised "
      + "loss is a different number, and a price is neither.  The figure "
      + "usually quoted is the parliamentary inquiry commission's own "
      + "estimate: \"O envolvimento global da CGD neste projeto, resultou em "
      + "perdas de pelo menos EUR 400M\" (CGD's overall involvement in this "
      + "project resulted in losses of at least EUR 400 M; CPI-2019 p. 323).  "
      + "It is attributed to that commission and given here as its estimate, "
      + "not as this chapter's.  The rule is the one of "
      + "the capital cost in the section on capital cost: a number without its definition is not a "
      + "result.",
  },
  {
    n: 11,
    title: "Conclusion: questions to ask before signing",
    body: "The case reduces to seven questions that can be put to any project "
      + "before capital is committed.  None is specific to PTA and none needs a "
      + "simulator: they are the questions that decide whether a simulation is "
      + "worth building.  Each is stated below as an action, with what the "
      + "documents of this case record about it and the section whose method "
      + "answers it.",
  },
  {
    n: 15,
    title: "Saying that the numbers do not support a project",
    body: "An appraisal serves a decision only if its result is stated.  The "
      + "engineer who has built the cash flow knows which inputs are documented "
      + "and which are assumed, and how far each can move before the net "
      + "present value changes sign; with that knowledge comes the duty to "
      + "report it.  When the break-even lies outside what the market has paid, "
      + "when no firm contract places the output, or when the result turns on "
      + "an input that nobody in the project controls, the statement owed is "
      + "that the numbers do not support the project as proposed.  It is made "
      + "in writing, before the commitment, with the calculation, its inputs "
      + "and their sources attached, and with the conditions under which the "
      + "answer would change.  Such a statement is not a judgement on the "
      + "persons who propose the project, and it needs no certainty about the "
      + "future; it needs the evidence in hand, shown while it can still change "
      + "the decision.  In the documents of this case the risks were written "
      + "down in 2008.  A risk that is written down changes a project only when "
      + "a number is attached to it and the decision is held to that number, "
      + "and attaching the number is the engineer's part.",
  },
  {
    n: 12,
    title: "The documents and their reach",
    body: "Every statement of this chapter rests on public documents of unequal "
      + "reach, and none of them is the business plan.  The full business plan "
      + "is not public, and the documents show that analyses were made: a "
      + "viability assessment of the project was available at the initial "
      + "concession (EY-final p. 154), the bank's risk department issued "
      + "written opinions, and the project-finance terms asked for a "
      + "pessimistic scenario (CPI-2019 p. 311).  What the documents allow is "
      + "narrower and still useful: to see which risks were recorded, which "
      + "conditions were recommended, what the documents say was decided, and "
      + "what happened later -- four different facts, each dated and sourced, "
      + "with no link between them presumed where no document states one.  "
      + "The sources are of different reach: a parliamentary inquiry report, "
      + "an audit of management acts, a company's filings and accounts, and a "
      + "later owner's reports; the table says what each one is and "
      + "where to read it.",
  },
];

/** One question of the conclusion: what to ask of a project before signing,
 *  as an action, with what the documents of this case record about it and
 *  the sections (LessonBlock ids of SinesPtaTool) whose method answers it. */
export interface DecisionQuestion {
  id: string;
  question: string;
  action: string;
  inThisCase: string;
  sections: readonly string[];
}

export const SINES_QUESTIONS: readonly DecisionQuestion[] = [
  {
    id: "margin",
    question: "What is the margin made of, and what moves it?",
    action: "Write the margin per tonne as the spread less the conversion cost, "
      + "name the market that sets each of the two prices, and obtain the "
      + "history and the range of the spread before any single value of it is "
      + "used.",
    inThisCase: "The price of PTA is indexed to that of paraxylene (LSB-2012 p. 36), "
      + "and the risk opinion of January 2008 recorded the volatility of "
      + "raw-material prices (CPI-2019 p. 303); the spreads published later for "
      + "Asia fell below the cash cost of most producers (IVL-AR2013 p. 14).",
    sections: ["spread", "market"],
  },
  {
    id: "capital",
    question: "What does the capital figure include?",
    action: "Ask for the perimeter of every capital figure, compare only figures of "
      + "the same perimeter, and take into the appraisal the one that matches "
      + "its own: the investment alone when the appraisal is unfinanced.",
    inThisCase: "Seven capital figures were stated between 2007 and 2012, with "
      + "different perimeters; the conclusion that the investment exceeded the "
      + "budget is the inquiry report's (CPI-2019 p. 319).",
    sections: ["capital"],
  },
  {
    id: "offtake",
    question: "Who buys how much, at what price, for how long, and what follows if "
      + "they buy less?",
    action: "Read the contract itself: separate a firm quantity from a maximum, "
      + "find the price formula, the term and the consequence of a shortfall, "
      + "compute the merchant share, and examine the buyer's accounts as a "
      + "lender would.",
    inThisCase: "The investment assumed the purchase of the whole output by one "
      + "customer (CPI-2019 p. 288); the contract signed in 2010 set a maximum, "
      + "at market-indexed prices, with no explicit penalty (LSB-2014 pp. "
      + "122-123); the customer filed for insolvency in June 2013 (LSB-2014 p. "
      + "8).",
    sections: ["offtake"],
  },
  {
    id: "return",
    question: "What does the project return at the date of the decision, and on which "
      + "inputs?",
    action: "Build the discounted cash flow by hand before trusting a model of it, "
      + "state its perimeter (before or after tax, with or without financing), "
      + "and mark every input as documented or assumed.",
    inThisCase: "The business plan is not public; in the appraisal of this chapter two "
      + "inputs are documented, the capacity and the capital, and every other "
      + "one is an assumption, labelled as such.",
    sections: ["npv"],
  },
  {
    id: "break-even",
    question: "What would have to be true for the project to pay?",
    action: "Compute the break-even value of the input that carries the margin, "
      + "here the spread, and set it beside the values the market has paid; "
      + "report a break-even outside the observed range as a result, and do not "
      + "adjust the other inputs until it falls inside.",
    inThisCase: "Example 8 sets the break-even spread of the teaching scenario beside "
      + "the spreads published later for Asia and for the West; none of those "
      + "figures was available at the decision, and the spread assumed in the "
      + "business plan is not in the documents read.",
    sections: ["break-even"],
  },
  {
    id: "tornado",
    question: "Which single input changes the sign of the result?",
    action: "Draw the tornado, read its longest bars, and for each of them ask who "
      + "controls that input and which contract, guarantee or design choice "
      + "bounds it; then state the downside cases in advance and evaluate each "
      + "one.",
    inThisCase: "The financing terms of November 2008 asked for a pessimistic scenario "
      + "with debt service supported only by sales to the customer (CPI-2019 p. "
      + "311); the documents read do not give the scenario itself.",
    sections: ["sensitivity"],
  },
  {
    id: "conditions",
    question: "Which risks are already written down, and what was done with each "
      + "condition attached to them?",
    action: "List every risk identified together with the condition recommended for "
      + "it, and before each commitment of capital check, condition by "
      + "condition, whether it was met, waived in writing or left open; keep "
      + "one customer, one lender and one feedstock source in view as three "
      + "single points of failure.",
    inThisCase: "The risk opinions of 2008 recorded the offtake, the customer's credit, "
      + "the feedstock and the competition, with conditions; the inquiry report "
      + "concludes that construction advanced while the necessary due "
      + "diligences were running (CPI-2019 p. 322).",
    sections: ["risks", "chronology"],
  },
];

/** A recorded statement: what a document says, quoted where it can be, with
 *  the date of the statement and a plain-English note beside it. */
export interface Recorded {
  when: string;
  quotes: readonly Quote[];
  note: string;
}

/** One risk, read as four separate facts. */
export interface RiskCard {
  n: number;
  title: string;
  /** The risk, as a document records it. */
  identified: Recorded;
  /** The condition recommended, where one is recorded; null when the
   *  passages read record none. */
  condition: Recorded | null;
  /** What the documents record about the decision or response. */
  decision: Recorded;
  /** What happened later; dated, and later information. */
  later: string;
  /** The corresponding appraisal concept. */
  concept: string;
}

export const SINES_RISKS: readonly RiskCard[] = [
  {
    n: 1,
    title: "Offtake",
    identified: {
      when: "November 2008, the risk department's opinion",
      quotes: [
        { original: "contrato (não assegurado) de off take (compra de 100% da produção)",
          english: "an offtake contract (not secured) for the purchase of 100 % of the output",
          source: "CPI-2019 p. 312" },
      ],
      note: "Sales, as planned, depended on LSB honouring that contract.",
    },
    condition: {
      when: "November 2008, the same opinion",
      quotes: [
        { original: "Existência de contratos firmes de off take, a preços fixos",
          english: "firm offtake contracts at fixed prices",
          source: "CPI-2019 p. 313" },
      ],
      note: "One of the conditions on which the opinion made the bank's "
        + "participation depend.",
    },
    decision: {
      when: "November 2008",
      quotes: [
        { original: "As condições foram aprovadas pela DSF, que incorporou o espírito das sugestões da DGR, apesar dos diversos riscos mencionados",
          english: "the conditions were approved by the structured-finance "
            + "department, which incorporated the spirit of the risk "
            + "department's suggestions, despite the various risks mentioned",
          source: "CPI-2019 p. 313" },
      ],
      note: "The approved project-finance terms included a purchase contract "
        + "by LSB at a price allowing a minimum EBITDA (CPI-2019 p. 311).",
    },
    later: "The contract signed in 2010 set an annual quantity by written "
      + "offer, up to 450 kt/yr, at market-indexed prices (LSB-2012 pp. 29, "
      + "183; LSB-2014 pp. 122-123).",
    concept: "Offtake security and customer concentration: appraise on the "
      + "volume contracted and on what the contract obliges; treat the rest as "
      + "a merchant share priced at the market.",
  },
  {
    n: 2,
    title: "The customer's credit",
    identified: {
      when: "January and November 2008, the risk department's opinions",
      quotes: [
        { original: "Risco de incumprimento da LSB",
          english: "risk of default by LSB", source: "CPI-2019 p. 312" },
        { original: "O desconhecimento da \u201csituação real de risco e de mercado\u201d da LSB",
          english: "lack of knowledge of LSB's \"real risk and market situation\"",
          source: "CPI-2019 p. 312" },
      ],
      note: "In January 2008 the opinion recorded that LSB had grown by "
        + "acquisitions whose consolidation was not complete, so that its "
        + "consolidated position was hard to assess; a net profit of EUR "
        + "2.9 M on EUR 645 M of sales in 2006; and EUR 605 M of financial "
        + "debt (CPI-2019 pp. 302-303).  In November 2008 the lack of "
        + "knowledge was because audit reports on the group's half-year "
        + "accounts were not available; the same opinion noted, as a possible "
        + "mitigant, a merger then under negotiation between LSB and Indorama "
        + "Ventures, which could bring synergies (CPI-2019 p. 312).",
    },
    condition: {
      when: "January and November 2008",
      quotes: [],
      note: "In January 2008: involvement only after effective knowledge of "
        + "the group's certified financial position, preferably as a project "
        + "finance (CPI-2019 p. 303).  In November 2008: a cross default with "
        + "LSB's debt, and the entry of a new partner in LSB (Indorama "
        + "Ventures, with at least one third of the capital) (CPI-2019 p. 313).",
    },
    decision: {
      when: "November 2008",
      quotes: [
        { original: "Não ficou estabelecida a condição de entrada do parceiro INDORAMA",
          english: "the condition of the entry of the partner INDORAMA was not established",
          source: "CPI-2019 p. 313" },
      ],
      note: "The inquiry report also notes that the plant company's financing "
        + "depended on covenants of LSB's own financings (CPI-2019 p. 287).",
    },
    later: "LSB filed for insolvency in June 2013 (LSB-2014 p. 8); in 2014 "
      + "the plant company held EUR 50 M of receivables on it for PTA sold and "
      + "not paid (CPI-2019 p. 321).",
    concept: "Counterparty credit risk: the customer's balance sheet is an "
      + "input of the appraisal, with a case in which it stops buying and "
      + "paying; where customer and sponsor are the same group, their risks "
      + "move together.",
  },
  {
    n: 3,
    title: "Feedstock",
    identified: {
      when: "November 2008, the risk department's opinion",
      quotes: [
        { original: "o paraxileno, matéria prima do PTA, era uma commodity (produto não diferenciável) transacionada no mercado, com uma volatilidade elevada do preço",
          english: "paraxylene, the raw material of PTA, was a commodity traded on "
            + "the market, with high price volatility",
          source: "CPI-2019 p. 312" },
      ],
      note: "Listed as the raw-material supply risk.",
    },
    condition: null,
    decision: {
      when: "—",
      quotes: [],
      note: "In 2012 the LSB registration document counted a strategic "
        + "connection with a paraxylene producer in Portugal among the "
        + "plant's strengths (LSB-2012 p. 37).  No condition on the feedstock "
        + "is recorded in the passages read.",
    },
    later: "Before start-up an additional credit line of up to EUR 50 M was "
      + "requested to guarantee payment for paraxylene purchases (CPI-2019 "
      + "p. 320); production stopped on 9 October 2013 \"por falta de "
      + "matéria-prima\" (for lack of raw material; CPI-2019 p. 321).",
    concept: "Feedstock security and working capital: a supply arrangement, "
      + "the working capital to buy the feedstock, and an interruption case.",
  },
  {
    n: 4,
    title: "Competition and the exchange rate",
    identified: {
      when: "January and November 2008, the risk department's opinions",
      quotes: [
        { original: "Previa-se concorrência futura dos mercados asiáticos",
          english: "future competition from Asian markets was foreseen (January 2008)",
          source: "CPI-2019 p. 303" },
        { original: "aumento da concorrência extra-europeia [...] onde uma taxa de câmbio desfavorável ao euro facilita a entrada de concorrentes asiáticos, conforme referido pelo consultor do projecto",
          english: "increasing non-European competition, where an exchange rate "
            + "unfavourable to the euro eases the entry of Asian competitors, as "
            + "the project's consultant had stated (November 2008)",
          source: "CPI-2019 p. 312" },
      ],
      note: "The November 2008 passage attributes the point to the project's "
        + "own consultant: a market study was part of the file.",
    },
    condition: null,
    decision: {
      when: "—",
      quotes: [],
      note: "No condition specific to this risk is recorded in the passages read.",
    },
    later: "The Asian spread was 87 US$/t in 2014 (IVL-AR2015); IVL attributed "
      + "the higher Western spreads to import price parity (IVL-AR2014 PDF "
      + "p. 21) -- see the section on regional spreads and the market.",
    concept: "Market capacity and import costs: the capacity pipeline, the "
      + "cost of imports and the exchange rate are inputs of the scenarios.",
  },
  {
    n: 5,
    title: "Volatility and a minimum EBITDA",
    identified: {
      when: "January 2008, the risk department's opinion",
      quotes: [
        { original: "volatilidade do preço das matérias primas",
          english: "volatility of raw-material prices", source: "CPI-2019 p. 303" },
      ],
      note: "Together with consolidation in the sector favouring larger operators.",
    },
    condition: {
      when: "November 2008",
      quotes: [
        { original: "Apresentação de garantia bancária que cobrisse o diferencial entre o EBITDA real e o EBITDA mínimo para o serviço da dívida",
          english: "a bank guarantee covering the difference between the actual "
            + "EBITDA and the minimum EBITDA for debt service",
          source: "CPI-2019 p. 313" },
      ],
      note: "A condition of the November 2008 opinion.",
    },
    decision: {
      when: "November 2008",
      quotes: [
        { original: "Cenário pessimista que assegurasse o serviço da dívida suportado apenas em vendas à LSB",
          english: "a pessimistic scenario ensuring debt service supported only "
            + "by sales to LSB",
          source: "CPI-2019 p. 311" },
      ],
      note: "One of the project-finance terms the proposal set out; the "
        + "documents read do not give the scenario itself.",
    },
    later: "IVL reported Asian oversupply weakening spreads in 2012 "
      + "(IVL-AR2012 PDF p. 83), and spreads below the cash cost of most of "
      + "the industry in 2013 (IVL-AR2013 p. 14).",
    concept: "Volatility and downside cases: the break-even spread beside the "
      + "observed spreads, a varying spread, and a pessimistic case stated in "
      + "advance.",
  },
  {
    n: 6,
    title: "The project-finance structure",
    identified: {
      when: "an unfavourable opinion of the risk department, recorded by the "
        + "auditor under the restructuring of the operation; the passage does "
        + "not date it",
      quotes: [
        { original: "(ausência de contratos com entidades externas ao Grupo que permitissem assegurar a estabilidade de cash flows para suportar o serviço da dívida) não se enquadram com uma estrutura de project finance",
          english: "(the absence of contracts with entities outside the group "
            + "able to secure stable cash flows for debt service) does not fit "
            + "a project-finance structure",
          source: "EY-final p. 154" },
      ],
      note: "The same passage records the department's view that the risk had "
        + "worsened against its previous assessment, with a larger investment, "
        + "a larger financing, a larger firm underwriting by the bank and a "
        + "worse view of the overall risk of the involvement with the "
        + "shareholder.",
    },
    condition: null,
    decision: {
      when: "the auditor's summary",
      quotes: [],
      note: "For the initial concession the auditor marks that the risk "
        + "department's conditions were not shown to have been accommodated, "
        + "writing that no information was made available that would allow "
        + "it to verify that they were (EY-final pp. 115, 154).  The inquiry "
        + "report, on the November 2008 opinion, records that the "
        + "structured-finance department incorporated the spirit of the "
        + "suggestions (CPI-2019 p. 313).  The two documents are quoted as "
        + "they stand.",
    },
    later: "The auditor's own observation: \"O projeto de produção assentava "
      + "essencialmente no escoamento da produção para o principal acionista. "
      + "Tal não se veio a verificar por diversas vicissitudes não só "
      + "relacionadas com questões técnicas do projeto, mas do próprio "
      + "acionista que declarou insolvência em 2013\" (the production project "
      + "rested essentially on selling the output to the main shareholder; "
      + "that did not happen, for various reasons related not only to "
      + "technical questions of the project but to the shareholder itself, "
      + "which declared insolvency in 2013; EY-final p. 154).",
    concept: "Project finance repays its debt from the project's own cash "
      + "flows, so the appraisal assesses their robustness, the "
      + "counterparties, the contracts and the guarantees; contracts with "
      + "related parties call for attention to concentration and to "
      + "correlated risks.",
  },
  {
    n: 7,
    title: "The lender's concentration",
    identified: {
      when: "January and November 2008",
      quotes: [],
      note: "The project-finance offer of January 2008 had the bank "
        + "underwrite one third of the financing (CPI-2019 p. 301); the "
        + "November 2008 proposal, 100 % pending a syndicate (CPI-2019 p. 309).",
    },
    condition: {
      when: "November 2008, the risk department's opinion",
      quotes: [
        { original: "devendo ficar com o máximo de 1/3 do valor financiado após sindicação",
          english: "to keep at most one third of the amount financed after syndication",
          source: "CPI-2019 p. 313" },
      ],
      note: "",
    },
    decision: {
      when: "November 2008 to 2010",
      quotes: [],
      note: "Banks were approached for a syndicate, and \"o sindicato bancário "
        + "não se veio a materializar\" (the bank syndicate did not "
        + "materialise; CPI-2019 p. 309).  In 2010 the bank's venture fund "
        + "took 19 % of the plant company (CPI-2019 p. 318).",
    },
    later: "The inquiry report's conclusion: the bank \"viu-se forçada a "
      + "deter a totalidade do projeto, sendo, no fim, o seu único "
      + "financiador\" (found itself forced to hold the whole project, being, "
      + "in the end, its sole financier; CPI-2019 p. 323).  The auditor's "
      + "statement, about the bank's shareholding in LSB: by keeping and "
      + "raising it while lending to LSB and to a subsidiary, \"a CGD foi "
      + "considerada um credor subordinado\" (CGD was considered a "
      + "subordinated creditor; EY-final p. 189).  The audit does not say by "
      + "whom or for which claims, and this chapter does not generalise it.",
    concept: "Concentration of the lender's exposure, and the position of a "
      + "lender that is also a shareholder of the borrower's group: in this "
      + "case, the auditor records, it affected how the bank's claims were "
      + "classified.",
  },
  {
    n: 8,
    title: "Stage gates",
    identified: {
      when: "January 2008",
      quotes: [],
      note: "The project-finance offer was conditional on technical, legal and "
        + "audit due diligence (CPI-2019 p. 301), and the risk department "
        + "asked that the bridge financing imply no firm underwriting "
        + "commitment while the project was still in due diligence (CPI-2019 "
        + "p. 304).",
    },
    condition: null,
    decision: {
      when: "2008-2010",
      quotes: [],
      note: "Five bridge loans financed construction until the project "
        + "finance was contracted in 2010 (CPI-2019 p. 322).",
    },
    later: "During the due diligence, soil contamination was detected "
      + "(CPI-2019 p. 314).  The inquiry report's conclusion: \"permitiu-se o "
      + "avanço da construção da fábrica enquanto decorriam as due diligences "
      + "necessárias\" (the construction of the plant was allowed to advance "
      + "while the necessary due diligences were running; CPI-2019 p. 322).  "
      + "The auditor records the mortgage on the surface right as not "
      + "executed, \"tendo o valor da mesma sido alvo de uma desvalorização, "
      + "devido a problemas ambientais\" (its value having been written down, "
      + "owing to environmental problems; EY-final p. 154).",
    concept: "Stage gates: capital is committed after the due diligence that a stage "
      + "gate calls for, not while it is still running.",
  },
];

/** IVL's words about the cycle (the section on regional spreads), all of them later information. */
export const SINES_MARKET_QUOTES: readonly Quote[] = [
  { original: "Continuing oversupply of PTA in Asia, which is weakening spreads "
      + "across the value chain in the region and is marginally impacting the "
      + "western markets, in particular the South European markets for PET",
    english: "", source: "IVL-AR2012 PDF p. 83" },
  { original: "massive over-compensation of supply following the terrific spike "
      + "that occurred when cotton prices went through the roof in 2010-2011",
    english: "", source: "IVL-AR2013 p. 14" },
  { original: "we saw PTA spreads fall to below the cash cost of the large "
      + "majority of the industry",
    english: "", source: "IVL-AR2013 p. 14" },
  { original: "in Europe and North America spreads remained at an acceptable "
      + "level due to their ability to demand fixed cost plus margins and with "
      + "import price parity protection",
    english: "", source: "IVL-AR2014 PDF p. 21" },
];

export const SINES_LIMITS: readonly LessonLimit[] = [
  { id: "not-the-plan",
    title: "Business plan and historical valuation",
    body: "The business plan is not public; no document read gives its "
      + "conversion cost, fixed costs, assumed spread, discount rate or cash "
      + "flows.  The appraisal is an illustrative teaching scenario on two "
      + "documented inputs and labelled assumptions; its NPV and break-even "
      + "are not statements about the real project." },
  { id: "pre-tax",
    title: "Tax, financing and working capital",
    body: "Taxes and depreciation, financing and debt service, working "
      + "capital (the feedstock bought before the product is paid for) and "
      + "receivables lie outside the appraisal, so it cannot conclude on "
      + "the project's capacity to service its debt -- the question a project "
      + "finance turns on.  How taxes and working capital would move the "
      + "break-even depends on the tax treatment, on timing and on whether "
      + "the working capital is recovered at the end; the chapter does not "
      + "presume the direction." },
  { id: "delay",
    title: "Start-up delay",
    body: "In this model a later start-up moves the operating years later and "
      + "changes nothing else; the costs a real delay brings (interest during "
      + "construction, a longer team on site, prices that move meanwhile) are "
      + "included only when they are added to the inputs." },
  { id: "merchant-tonnes",
    title: "Merchant tonnes sold in full",
    body: "A merchant tonne is sold at the spread less the discount d; the "
      + "model keeps the whole volume sold.  A customer that stops buying "
      + "therefore costs the discount on its tonnes and no volume, and a "
      + "case in which the volume itself is lost is represented by a lower "
      + "utilisation." },
  { id: "one-spread",
    title: "Constant spread",
    body: "The spread is constant over the life; the published series shows "
      + "it is not.  The tornado moves it between two published figures of "
      + "2014, which are retrospective scenarios; a cycle is not drawn." },
  { id: "engine-stand-in",
    title: "Engine case as a stand-in",
    body: "The engine computes a discounted cash flow, a break-even price and "
      + "a one-at-a-time sensitivity, and none of a spread, a captive "
      + "customer or a merchant share.  Example 6 runs a bundled "
      + "spray-drying case with its tax rate set to zero and reads the linear "
      + "dependence of its NPV on the selling price; that plant is a "
      + "stand-in for the structure of the relation, not the Sines plant, and "
      + "its price is not a spread." },
  { id: "periods",
    title: "Information available at the decision",
    body: "The capital of November 2008 and the risk opinions of 2008 "
      + "were available at the decision.  The supply contract (2010), LSB's "
      + "registration document (2012), IVL's spreads and market statements "
      + "(2013-2018) and everything after start-up were not.  The chapter "
      + "labels later information as later; a retrospective scenario is not "
      + "a judgement on what could have been known." },
  { id: "no-capacity-series",
    title: "Asian capacity series",
    body: "No open year-by-year series of Asian PTA capacity for 2008-2016 "
      + "was found, and a third party's chart inside a producer's report is "
      + "not reproduced.  The capacity argument is carried by the producer's "
      + "own words." },
  { id: "scope",
    title: "Scope",
    body: SINES_SCOPE + "  The documents cited discuss more than economics; "
      + "this chapter uses what bears on the economic analysis, and reports the "
      + "conditions, responses and conclusions found next to each passage it "
      + "selects." },
  { id: "unconfirmed",
    title: "Items not confirmed",
    body: "How the EUR 520 M exposure of 2014 became EUR 351 M in 2015 is not "
      + "broken down in the documents read; no insolvency declaration of the "
      + "plant company in 2017 was found in them; and the date of the "
      + "risk-department opinion the auditor records under the restructuring "
      + "(card 6) is not given.  None of these is stated here as a fact." },
  { id: "texts",
    title: "Textbook citations",
    body: "The discounted-cash-flow relations are those of the standard "
      + "design-economics texts, cited by chapter (Turton et al., 5th ed., "
      + "engineering economic analysis and profitability analysis; Towler "
      + "and Sinnott, 2nd ed., economic evaluation of projects); the "
      + "derivations of the chapter are written out and carry no equation "
      + "number of those books." },
];

export const SINES_QUIZ: readonly QuizQuestion[] = [
  {
    id: "spread", steps: [1],
    q: "PTA sells at 880 US$/t and the raw materials consumed per tonne cost "
      + "650 US$/t; the conversion cost beyond them is 60 US$/t.  What is "
      + "the spread, and what does a plant producing 630 kt/yr keep per year "
      + "before fixed costs?",
    options: [
      "Spread 820 US$/t; 516.6 M US$/yr",
      "Spread 230 US$/t; 107.1 M US$/yr, from a margin of 170 US$/t",
      "Spread 230 US$/t; 144.9 M US$/yr, the spread on every tonne",
      "Spread 170 US$/t; 107.1 M US$/yr",
    ],
    correct: 1,
    feedback: "The spread is the selling price less the raw materials "
      + "consumed, 880 - 650 = 230 US$/t.  The plant keeps the spread less "
      + "its conversion cost, 230 - 60 = 170 US$/t, on every tonne: "
      + "170 x 630 kt = 107.1 M US$ per year.  The price less the conversion "
      + "cost alone (820 US$/t) leaves the feedstock out.",
    origins: ["assumption"],
  },
  {
    id: "perimeter", steps: [2, 4],
    q: "The capital of 425 M EUR excludes opex (12) and financing costs "
      + "(97); the total of uses is 534.  An unfinanced appraisal spends the "
      + "425 M EUR in two equal parts at the ends of years 1 and 2 and "
      + "discounts at 8 %.  What is the present value of the capital?",
    options: [
      "534 M EUR, the total of uses",
      "364.4 M EUR, 425 discounted two years",
      "378.9 M EUR, 212.5/1.08 + 212.5/1.08²",
      "425 M EUR, undiscounted",
    ],
    correct: 2,
    feedback: "The appraisal takes the capital of its own perimeter, the "
      + "investment of 425 M EUR, and discounts each half from the year it "
      + "is spent: 212.5/1.08 + 212.5/1.08² = 196.8 + 182.2 = 378.9 M EUR.  "
      + "Discounting the whole sum two years gives 364.4, which treats half "
      + "of it as spent a year later than it is; 534 mixes the perimeter of "
      + "the uses of funds with that of the appraisal.",
    origins: ["reference", "assumption"],
  },
  {
    id: "merchant-share", steps: [3],
    q: "A plant produces 630 kt in a year and its captive customer takes at "
      + "most 450 kt.  What is the merchant share, and what does it become "
      + "if the customer's PET plants need 470 kt?",
    options: [
      "0.357, and 0.329",
      "0.286, and 0.254",
      "0.286, and 0.329",
      "0.714, and 0.746",
    ],
    correct: 1,
    feedback: "The captive volume is the smaller of the customer's take and "
      + "the production: 1 - 450/630 = 0.286, and 1 - 470/630 = 0.254.  The "
      + "shares 0.357 and 0.329 are those of nominal capacity, 700 kt; "
      + "0.714 is the captive share.",
    origins: ["assumption"],
  },
  {
    id: "breakeven", steps: [4, 5],
    q: "In the appraisal the NPV is -180 M EUR at a constant spread of "
      + "120 US$/t and +60 M EUR at 200 US$/t, every other input fixed.  "
      + "What is the break-even spread?",
    options: [
      "160 US$/t, the mean of the two spreads",
      "150 US$/t",
      "140 US$/t",
      "180 US$/t, where the straight line through the two points crosses zero",
    ],
    correct: 3,
    feedback: "The NPV is a straight line in a constant spread.  The slope "
      + "is (60 + 180)/(200 - 120) = 3 M EUR per US$/t, and the line is zero "
      + "at 120 + 180/3 = 180 US$/t.  The mean of the two spreads is not "
      + "the zero of the line unless the two NPVs are equal and opposite.  "
      + "A break-even close to a historical average spread does not mean "
      + "that average is needed in every year, since the discounted time "
      + "sequence of the cash flows decides the NPV.",
    origins: ["assumption"],
  },
  {
    id: "customer-stops", steps: [4, 6],
    q: "In the appraisal a merchant tonne is sold at the spread less a "
      + "discount of 30 US$/t, at an exchange rate of 1.3 US$/EUR.  By how "
      + "much does the annual cash flow fall when a captive customer taking "
      + "450 kt/yr stops buying and its tonnes become merchant tonnes?",
    options: [
      "13.5 M EUR/yr",
      "58.5 M EUR/yr",
      "0, the spread is unchanged",
      "10.4 M EUR/yr",
    ],
    correct: 3,
    feedback: "Each of the 450 kt now bears the discount: 450 kt x 30 "
      + "US$/t = 13.5 M US$, and 13.5/1.3 = 10.4 M EUR per year.  13.5 "
      + "omits the exchange rate; the spread does not change, but the "
      + "discount applies.  The model keeps the whole volume sold, so "
      + "the loss of the volume itself is a separate case.",
    origins: ["assumption"],
  },
  {
    id: "npv-annuity", steps: [4],
    q: "A plant costs 300 M EUR, spent in one construction year, and "
      + "returns a constant 40 M EUR/yr for 15 operating years, the first "
      + "falling one year after the capital.  At a discount rate of 8 %, "
      + "what is the NPV at the decision?",
    options: [
      "300 M EUR, 40 x 15 - 300",
      "39.2 M EUR, (-300 + 40 x 8.559)/1.08",
      "42.4 M EUR, -300 + 40 x 8.559",
      "-277.8 M EUR, the capital alone",
    ],
    correct: 1,
    feedback: "The annuity factor of 15 years at 8 % is 8.559, so the "
      + "operating cash flows are worth 40 x 8.559 = 342.4 M EUR one year "
      + "before the first of them; the capital leaves at t = 1 and the "
      + "first cash flow arrives at t = 2, so NPV = (-300 + 342.4)/1.08 = "
      + "39.2 M EUR.  Subtracting the capital from the annuity without "
      + "the extra year of discounting gives 42.4.  The undiscounted sum "
      + "is 300 M EUR, which is the NPV at a rate of zero.",
    origins: ["assumption"],
  },
  {
    id: "regional-spread", steps: [5, 7],
    q: "An appraisal has a break-even spread of 150 US$/t and an NPV slope "
      + "of 2.4 M EUR per US$/t.  IVL's Asian spread of 2014 was 87 US$/t.  "
      + "What is the NPV at that constant spread, and why is the result "
      + "not the plant's own?",
    options: [
      "-151.2 M EUR; the Asian figure is later information of another "
        + "region, published from 2015 on, and not the plant's realised spread",
      "+151.2 M EUR; the Asian figure is below the break-even",
      "-360 M EUR; the NPV at zero spread",
      "-151.2 M EUR; the Asian figure is a spot price for paraxylene",
    ],
    correct: 0,
    feedback: "The NPV is a straight line through zero at the break-even: "
      + "2.4 x (87 - 150) = -151.2 M EUR.  The West index of 231 US$/t "
      + "would give +194.4 M EUR.  Both are retrospective scenarios: a "
      + "regional index blends producers other than Sines and was "
      + "published after the 2007-2008 decision, so it can be set beside "
      + "a break-even but is not the plant's realised margin.",
    origins: ["reference", "assumption"],
  },
];
